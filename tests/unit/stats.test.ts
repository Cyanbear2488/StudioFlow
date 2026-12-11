import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { Workspace } from '../../src/main/app/context'
import { ArtifactRepository } from '../../src/main/db/artifacts'
import { ChannelRepository } from '../../src/main/db/channels'
import { openDatabase } from '../../src/main/db/database'
import { IdeaRepository } from '../../src/main/db/ideas'
import { channelStats } from '../../src/main/db/stats'
import { VideoRepository } from '../../src/main/db/videos'
import { createVideo } from '../../src/main/production/service'
import { dataPaths } from '../../src/main/services/paths'
import { tempDir } from './helpers'

let cleanup: (() => void) | null = null
afterEach(() => {
  cleanup?.()
  cleanup = null
})

function workspace(): Workspace {
  const t = tempDir()
  const { db } = openDatabase(join(t.dir, 'db.sqlite'), { backupDir: t.dir })
  cleanup = () => {
    db.close()
    t.cleanup()
  }
  return { paths: dataPaths(t.dir), db, channels: new ChannelRepository(db), ideas: new IdeaRepository(db), videos: new VideoRepository(db), artifacts: new ArtifactRepository(db) }
}

describe('statistiques de production', () => {
  it('compte par statut, style et voix ; caractères facturés par chaîne ; aucune donnée d’audience inventée', () => {
    const ws = workspace()
    const a = ws.channels.create({ name: 'Histoires du soir' })
    const b = ws.channels.create({ name: 'Science express' })
    const script = ['Une première phrase.', 'Une seconde phrase.']
    const v1 = createVideo(ws, { channelId: a.id, title: 'Muette', script, settings: { voiceMode: 'silent' } })
    const v2 = createVideo(ws, { channelId: a.id, title: 'Parlée', script, settings: { voiceMode: 'elevenlabs', voiceId: 'voix', skillId: 'lemo@abc', skillStyleId: 'woodcut' }, approvedCharacters: 40 })
    createVideo(ws, { channelId: b.id, title: 'Autre chaîne', script, settings: { voiceMode: 'silent' } })
    ws.videos.setStatus(v1.id, 'ready')
    const job = ws.db.prepare("SELECT id FROM jobs WHERE video_id = ? AND step = 'voice'").get(v2.id) as { id: number }
    ws.db.prepare("INSERT INTO usage_events (job_id, provider, units, recorded_at) VALUES (?, 'elevenlabs', 40, ?)").run(job.id, '2026-12-11T10:00:00.000Z')
    ws.db.prepare("INSERT INTO usage_events (job_id, provider, units, recorded_at) VALUES (?, 'elevenlabs', 100, ?)").run(job.id, '2026-11-02T10:00:00.000Z')

    const s = channelStats(ws.db, a.id, new Date('2026-12-11T12:00:00Z'))
    expect(s.videos).toBe(2)
    expect(s.byStatus.ready).toBe(1)
    expect(s.byStyle).toEqual(
      expect.arrayContaining([
        { style: 'Essentiel (intégré)', total: 1, ready: 1 },
        { style: 'woodcut (lemo)', total: 1, ready: 0 }
      ])
    )
    expect(s.byVoice).toEqual({ silent: 1, elevenlabs: 1 })
    expect(s.elevenlabsCharacters).toEqual({ total: 140, thisMonth: 40 })
    expect(Object.keys(s)).not.toContain('views')
    expect(channelStats(ws.db, b.id).elevenlabsCharacters.total).toBe(0)
  })
})
