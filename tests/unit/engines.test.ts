import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ArtifactRepository } from '../../src/main/db/artifacts'
import { ChannelRepository } from '../../src/main/db/channels'
import { openDatabase } from '../../src/main/db/database'
import { IdeaRepository } from '../../src/main/db/ideas'
import { VideoRepository } from '../../src/main/db/videos'
import { createVideo } from '../../src/main/production/service'
import { ProductionRunner } from '../../src/main/production/runner'
import { checkEngine, findBrowser } from '../../src/main/production/engines'
import { dataPaths } from '../../src/main/services/paths'
import { resolveEngine } from '../../src/shared/production'
import type { Workspace } from '../../src/main/app/context'
import type { VoiceProvider } from '../../src/main/production/voice'
import { tempDir } from './helpers'

vi.mock('../../src/main/render/offscreen', () => ({ renderPage: vi.fn() }))

let cleanups: (() => void)[] = []
afterEach(() => {
  cleanups.reverse().forEach((c) => c())
  cleanups = []
  delete process.env.STUDIOFLOW_CINEMA_DIR
})

function workspace(): Workspace {
  const t = tempDir()
  const paths = dataPaths(t.dir)
  const { db } = openDatabase(join(t.dir, 'db.sqlite'), { backupDir: t.dir })
  cleanups.push(() => {
    try { db.close() } catch { /* déjà fermée */ }
    t.cleanup()
  })
  return { paths, db, channels: new ChannelRepository(db), ideas: new IdeaRepository(db), videos: new VideoRepository(db), artifacts: new ArtifactRepository(db) }
}

describe('choix explicite du moteur', () => {
  it('lit les vidéos 0.3 sans réécrire la base', () => {
    expect(resolveEngine({})).toBe('essentiel')
    expect(resolveEngine({ cinema: true })).toBe('scene-3d')
    expect(resolveEngine({ skillId: 's' })).toBe('page-claude')
    expect(resolveEngine({ skillId: 's', guidedRender: true })).toBe('guide')
    expect(resolveEngine({ engine: 'essentiel', cinema: true })).toBe('essentiel')
  })

  it('enregistre le moteur et sa version, refuse le fichier guidé sans Skill et l’adaptateur natif', () => {
    const ws = workspace()
    const ch = ws.channels.create({ name: 'Essai', language: 'fr' })
    const v = createVideo(ws, { channelId: ch.id, title: 'T', script: ['Une phrase.'], settings: { engine: 'scene-3d' } })
    expect(v.settings).toMatchObject({ engine: 'scene-3d', engineVersion: 1, cinema: true, guidedRender: false })
    expect(() => createVideo(ws, { channelId: ch.id, title: 'T', script: ['Une phrase.'], settings: { engine: 'guide' } })).toThrow(/Skill/)
    expect(() => createVideo(ws, { channelId: ch.id, title: 'T', script: ['Une phrase.'], settings: { engine: 'natif' } })).toThrow(/Skill/)
  })

  it('script refusé par le critique : aucune génération coûteuse sans choix explicite', () => {
    const ws = workspace()
    const ch = ws.channels.create({ name: 'Essai', language: 'fr' })
    const extras = { hooks: [], caption: '', factNotes: [], review: { approved: false, mean: 5.2, rounds: 3, reasons: ['hook 4/10'], report: null } }
    const script = ['Une phrase.']
    const base = { channelId: ch.id, title: 'T', script, settings: { voiceMode: 'elevenlabs' as const, voiceId: 'v', extras }, approvedCharacters: script.join(' ').length }
    expect(() => createVideo(ws, base)).toThrow(/critique n’a pas validé.*5\.2\/10.*hook 4\/10/)
    expect(createVideo(ws, { ...base, overrideReview: true }).settings.extras?.review?.approved).toBe(false)
    // test muet sans Skill : rien de coûteux, pas de blocage
    expect(createVideo(ws, { ...base, settings: { extras } }).id).toBeTruthy()
  })

  it('nomme les dépendances manquantes de la scène 3D', () => {
    const none = checkEngine('scene-3d', { root: '/nulle-part', env: {}, exists: () => false })
    expect(none.ok).toBe(false)
    expect(none.missing.join(' | ')).toMatch(/render\.cjs.*remotion.*Chrome ou Microsoft Edge/)
    const all = checkEngine('scene-3d', { root: '/r', env: { STUDIOFLOW_BROWSER: '/b/chrome' }, exists: () => true })
    expect(all).toEqual({ ok: true, missing: [] })
    expect(findBrowser({ LOCALAPPDATA: 'C:\\Users\\Élodie Martin\\AppData\\Local' }, (p) => p.includes('msedge'))).toMatch(/msedge\.exe$/)
    expect(checkEngine('essentiel', { exists: () => false }).ok).toBe(true)
  })

  it('scène 3D indisponible : refus à l’étape Voix, aucune synthèse facturée', async () => {
    const ws = workspace()
    const t = tempDir()
    cleanups.push(t.cleanup)
    mkdirSync(join(t.dir, 'cinema'))
    writeFileSync(join(t.dir, 'cinema', 'render.cjs'), '')
    process.env.STUDIOFLOW_CINEMA_DIR = join(t.dir, 'cinema') // modules absents
    const ch = ws.channels.create({ name: 'Essai', language: 'fr' })
    const script = ['[excited] Une phrase.']
    const v = createVideo(ws, { channelId: ch.id, title: 'T', script, settings: { engine: 'scene-3d', voiceMode: 'elevenlabs', voiceId: 'v' }, approvedCharacters: script.join(' ').length })
    const synthesize = vi.fn()
    const runner = new ProductionRunner({ db: ws.db, paths: ws.paths, videos: ws.videos, artifacts: ws.artifacts, voice: { synthesize } as unknown as VoiceProvider, encoder: async () => 'libx264', onChange: () => undefined })
    runner.start()
    await vi.waitFor(() => expect(ws.videos.get(v.id).steps.find((s) => s.step === 'voice')?.state).toBe('failed'), { timeout: 5000 })
    expect(synthesize).not.toHaveBeenCalled()
    expect(ws.videos.get(v.id).steps.find((s) => s.step === 'voice')?.message).toMatch(/module remotion.*rien n’a été facturé/s)
    runner.stop()
  })
})
