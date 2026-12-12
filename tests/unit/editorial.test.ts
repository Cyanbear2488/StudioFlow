import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ArtifactRepository } from '../../src/main/db/artifacts'
import { ChannelRepository } from '../../src/main/db/channels'
import { openDatabase } from '../../src/main/db/database'
import { IdeaRepository } from '../../src/main/db/ideas'
import { VideoRepository } from '../../src/main/db/videos'
import { createVideo } from '../../src/main/production/service'
import { AnalyticsRepository } from '../../src/main/editorial/analytics'
import { channelMemory, memoryForWriter } from '../../src/main/editorial/memory'
import { buildScriptPrompt } from '../../src/main/adapters/claude'
import { dataPaths } from '../../src/main/services/paths'
import { retentionScore } from '../../src/shared/analytics'
import type { Workspace } from '../../src/main/app/context'
import { tempDir } from './helpers'

let cleanups: (() => void)[] = []
afterEach(() => {
  cleanups.reverse().forEach((c) => c())
  cleanups = []
})

function workspace(): Workspace {
  const t = tempDir()
  const { db } = openDatabase(join(t.dir, 'db.sqlite'), { backupDir: t.dir })
  cleanups.push(() => {
    db.close()
    t.cleanup()
  })
  return { paths: dataPaths(t.dir), db, channels: new ChannelRepository(db), ideas: new IdeaRepository(db), videos: new VideoRepository(db), artifacts: new ArtifactRepository(db) }
}

describe('performances et mémoire éditoriale', () => {
  it('mesures saisies, rétention réelle, mémoire indépendante du Skill, donnée au scénariste comme données', () => {
    const ws = workspace()
    const ch = ws.channels.create({ name: 'Essai', language: 'fr', settings: { nicheId: 'science' } })
    const review = (mean: number, reasons: string[]) => ({ hooks: [], caption: '', factNotes: [], review: { approved: mean >= 7.5, mean, rounds: 1, reasons, report: null } })
    const vids = [
      createVideo(ws, { channelId: ch.id, title: 'Noix', script: ['[excited] Cette noix a battu une presse.'], settings: { extras: review(8, []) } }),
      createVideo(ws, { channelId: ch.id, title: 'Tomate', script: ['Une tomate contre la Bagger.'], settings: { skillId: 'autre@x', engine: 'guide', extras: review(6, ['hook 5/10']) } }),
      createVideo(ws, { channelId: ch.id, title: 'Grue', script: ['La grue qui pêche.'], settings: { extras: review(6.5, ['hook 4/10']) } })
    ]
    const a = new AnalyticsRepository(ws.db)
    a.record({ videoId: vids[0]!.id, platform: 'youtube', views: 12000, avgViewPercent: 92, viewedPercent: 78 })
    a.record({ videoId: vids[1]!.id, platform: 'tiktok', views: 300, avgViewPercent: 31 })
    expect(retentionScore([{ avgViewPercent: 120, viewedPercent: 80 }])).toBe(90)
    const perf = a.performances(ch.id)
    expect(perf.find((p) => p.title === 'Noix')).toMatchObject({ retention: 85, niche: 'science', criticMean: 8 })
    expect(perf.find((p) => p.title === 'Grue')?.retention).toBeNull()

    const m = channelMemory(ws.db, ch.id)
    expect(m.winners[0]).toMatchObject({ hook: 'Cette noix a battu une presse.', retention: 85 })
    expect(m.recurringIssues).toEqual([{ issue: 'hook', count: 2 }])
    const block = memoryForWriter(m)!
    const prompt = buildScriptPrompt({ channelName: 'Essai', language: 'fr', tone: '', audience: '', rules: '', excludedTopics: [], idea: 'x', targetSeconds: 30, skill: null, memory: block }, 'headless')
    expect(prompt).toMatch(/<donnees>[\s\S]*hooks_qui_retiennent[\s\S]*<\/donnees>/)
    expect(prompt).toContain('ne répète ni un sujet ni un hook déjà traité')
  })

  it('aucune mesure inventée : chaîne vide → pas de mémoire', () => {
    const ws = workspace()
    const ch = ws.channels.create({ name: 'Vide', language: 'fr' })
    expect(memoryForWriter(channelMemory(ws.db, ch.id))).toBeNull()
    expect(() => new AnalyticsRepository(ws.db).record({ videoId: 'inconnue-0000', platform: 'youtube', views: 1 })).toThrow(/introuvable/)
  })
})
