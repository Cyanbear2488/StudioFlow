import { join } from 'node:path'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { ArtifactRepository } from '../../src/main/db/artifacts'
import { ChannelRepository } from '../../src/main/db/channels'
import { openDatabase } from '../../src/main/db/database'
import { IdeaRepository } from '../../src/main/db/ideas'
import { VideoRepository } from '../../src/main/db/videos'
import { createVideo } from '../../src/main/production/service'
import { ProductionRunner } from '../../src/main/production/runner'
import { dataPaths } from '../../src/main/services/paths'
import type { Workspace } from '../../src/main/app/context'
import type { VoiceProvider } from '../../src/main/production/voice'

vi.mock('../../src/main/render/offscreen', () => ({ renderPage: vi.fn() }))

// Essai réel, désactivé par défaut : Claude Code exécute un vrai Skill (consomme l'abonnement, aucune voix ElevenLabs).
// STUDIOFLOW_REAL_SKILL_RUN=1, STUDIOFLOW_SKILL_DIR=<dossier du Skill>, STUDIOFLOW_ESSAI_DIR=<dossier de sortie conservé>.
const on = process.env.STUDIOFLOW_REAL_SKILL_RUN === '1' && !!process.env.STUDIOFLOW_SKILL_DIR && !!process.env.STUDIOFLOW_ESSAI_DIR

describe.skipIf(!on)('Skill complet réel (test muet)', () => {
  it('brief → Claude Code exécute le Skill → rendu vérifié et exporté', async () => {
    const root = process.env.STUDIOFLOW_ESSAI_DIR!
    mkdirSync(root, { recursive: true })
    const paths = dataPaths(root)
    const { db } = openDatabase(join(root, 'db.sqlite'), { backupDir: root })
    const ws: Workspace = { paths, db, channels: new ChannelRepository(db), ideas: new IdeaRepository(db), videos: new VideoRepository(db), artifacts: new ArtifactRepository(db) }
    const ch = ws.channels.create({ name: 'Essai Skill', language: 'fr' })
    const script = [
      'Pour casser une noix, il vaut mieux un casse-noix.',
      'Plutôt que la plus grande presse hydraulique du monde.',
      'Elle pousse avec la force de quatre-vingt mille tonnes.',
      'La noix est cassée. La table aussi. Et le sol en dessous.'
    ]
    const v = createVideo(ws, { channelId: ch.id, title: 'La noix et la presse géante', script, settings: { engine: 'natif', skillId: 'essai@local', voiceMode: 'silent', autoSkillRun: true } })
    const runner = new ProductionRunner({
      db, paths, videos: ws.videos, artifacts: ws.artifacts, voice: { synthesize: vi.fn() } as unknown as VoiceProvider, encoder: async () => 'libx264', onChange: (_id, m) => m && console.log(m),
      skillInfo: (id) => ({ id, dir: process.env.STUDIOFLOW_SKILL_DIR!, revision: 'local', digest: 'local' }),
      claudeUnattended: () => true,
      channelBrief: () => ({ name: 'Essai Skill', tone: 'absurde, rythmé', characters: '', rules: '' })
    })
    runner.start()
    const step = (s: string) => ws.videos.get(v.id).steps.find((x) => x.step === s)!
    const finished = () => step('export').state === 'completed' || ws.videos.get(v.id).steps.some((x) => x.state === 'failed' || x.state === 'waiting_user')
    await vi.waitFor(() => expect(finished()).toBe(true), { timeout: 4 * 3600_000, interval: 5000 })
    runner.stop()
    console.log('Scènes :', step('scenes').state, step('scenes').message)
    const ateliers = join(paths.root, 'ateliers')
    for (const a of readdirSync(ateliers)) for (const b of readdirSync(join(ateliers, a, 'briefs'))) {
      try { console.log('Consommation :', readFileSync(join(ateliers, a, 'briefs', b, 'consommation.json'), 'utf8')) } catch { /* pas de mesure */ }
    }
    expect(step('scenes').state).toBe('completed')
  }, 4 * 3600_000 + 60_000)
})
