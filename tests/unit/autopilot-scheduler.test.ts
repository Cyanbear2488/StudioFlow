import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { Workspace } from '../../src/main/app/context'
import { AutopilotScheduler, type SchedulerDeps } from '../../src/main/autopilot/scheduler'
import { ArtifactRepository } from '../../src/main/db/artifacts'
import { AutopilotRepository } from '../../src/main/db/autopilot'
import { ChannelRepository } from '../../src/main/db/channels'
import { openDatabase } from '../../src/main/db/database'
import { IdeaRepository } from '../../src/main/db/ideas'
import { VideoRepository } from '../../src/main/db/videos'
import { dataPaths } from '../../src/main/services/paths'
import { AutopilotSettingsSchema } from '../../src/shared/autopilot'
import { AppError } from '../../src/shared/result'
import { tempDir } from './helpers'

let cleanups: (() => void)[] = []
afterEach(() => {
  const pending = cleanups.reverse()
  cleanups = []
  pending.forEach((c) => c())
})

/** Horloge simulée : 11 décembre 2026, 17:55 à Paris. */
function setup(opts: { suggest?: SchedulerDeps['suggest']; claudeAllowed?: boolean; write?: SchedulerDeps['writeScript'] } = {}) {
  const t = tempDir()
  const { db } = openDatabase(join(t.dir, 'db.sqlite'), { backupDir: t.dir })
  cleanups.push(() => {
    try {
      db.close()
    } catch {
      /* déjà fermée */
    }
    t.cleanup()
  })
  const ws: Workspace = { paths: dataPaths(t.dir), db, channels: new ChannelRepository(db), ideas: new IdeaRepository(db), videos: new VideoRepository(db), artifacts: new ArtifactRepository(db) }
  const clock = { now: Date.parse('2026-12-11T16:55:00Z') }
  const repo = new AutopilotRepository(db, () => new Date(clock.now))
  const state = { paused: false, writes: 0, woken: 0 }
  const channel = ws.channels.create({ name: 'Histoires du soir', settings: { tone: 'doux, mystérieux', audience: 'adultes', excludedTopics: ['politique'] } })
  const deps: SchedulerDeps = {
    ws,
    repo,
    now: () => clock.now,
    globallyPaused: () => state.paused,
    claudeAllowed: () => opts.claudeAllowed ?? true,
    claudeReady: async () => true,
    suggest: opts.suggest,
    writeScript:
      opts.write ??
      (async (r) => {
        state.writes++
        return { title: `Texte pour ${r.idea}`.slice(0, 100), sentences: ['Première phrase de la doublure.', 'Deuxième phrase de la doublure.'], shots: null, extras: null }
      }),
    resolveSkill: () => null,
    wakeProduction: () => {
      state.woken++
    },
    onChange: () => {}
  }
  const scheduler = new AutopilotScheduler(deps)
  return { ws, repo, clock, state, channel, scheduler }
}

const settings = (patch: object = {}) => AutopilotSettingsSchema.parse({ times: ['18:00'], ...patch })

describe('Autopilot (horloge simulée, doublure de Claude, aucun appel réel)', () => {
  it('remplit la réserve sur accord sans doubler une suggestion', async () => {
    const s = setup({ suggest: async () => ['Un phare qui compte les bateaux disparus', 'Un phare qui compte les bateaux disparus'] })
    s.repo.save(s.channel.id, true, settings({ autoIdeas: true }))
    s.clock.now = Date.parse('2026-12-11T17:01:00Z')
    await s.scheduler.tick()
    expect(s.ws.ideas.listByChannel(s.channel.id)).toHaveLength(1)
    expect(s.state.woken).toBe(1)
  })
  it('produit la meilleure idée au créneau, une seule fois, sans publier', async () => {
    const s = setup()
    s.ws.ideas.create({ channelId: s.channel.id, topic: 'La politique des chats' }) // sujet exclu : jamais choisi
    s.ws.ideas.create({ channelId: s.channel.id, topic: 'Un phare qui compte les bateaux disparus' })
    s.repo.save(s.channel.id, true, settings())
    await s.scheduler.tick()
    expect(s.state.writes).toBe(0) // 17:55 : pas encore l'heure

    s.clock.now = Date.parse('2026-12-11T17:01:00Z') // 18:01 à Paris
    await Promise.all([s.scheduler.tick(), s.scheduler.tick(), s.scheduler.tick()]) // concurrence
    await s.scheduler.tick()
    expect(s.state.writes).toBe(1)
    const [run] = s.repo.listRuns(s.channel.id)
    expect(run!.state).toBe('started')
    expect(run!.slotLocal).toBe('2026-12-11 18:00')
    expect(run!.message).toMatch(/rien n’est publié/)
    const video = s.ws.videos.get(run!.videoId!)
    expect(video.title).toContain('Un phare')
    expect(video.settings.voiceMode).toBe('silent')
    expect(s.state.woken).toBe(1)
  })

  it('après une longue veille : les créneaux manqués ne sont pas rejoués en masse', async () => {
    const s = setup()
    s.ws.ideas.create({ channelId: s.channel.id, topic: 'Le marchand de brouillard' })
    s.repo.save(s.channel.id, true, settings({ times: ['09:00', '18:00'] }))
    s.clock.now = Date.parse('2026-12-14T08:10:00Z') // lundi 09:10, trois jours plus tard
    await s.scheduler.tick()
    const runs = s.repo.listRuns(s.channel.id)
    expect(runs.filter((r) => r.state === 'started')).toHaveLength(1)
    expect(runs.find((r) => r.state === 'started')!.slotLocal).toBe('2026-12-14 09:00')
    // Vendredi 18:00, samedi 09:00 et 18:00, dimanche 09:00 et 18:00 : notés, non rejoués.
    expect(runs.filter((r) => r.state === 'missed').map((r) => r.slotLocal).sort()).toEqual(['2026-12-11 18:00', '2026-12-12 09:00', '2026-12-12 18:00', '2026-12-13 09:00', '2026-12-13 18:00'])
    expect(s.state.writes).toBe(1)
  })

  it('au-delà du délai de grâce, même le dernier créneau est sauté', async () => {
    const s = setup()
    s.ws.ideas.create({ channelId: s.channel.id, topic: 'Le marchand de brouillard' })
    s.repo.save(s.channel.id, true, settings({ graceMinutes: 30 }))
    s.clock.now = Date.parse('2026-12-11T18:00:00Z') // 19:00, une heure de retard
    await s.scheduler.tick()
    expect(s.repo.listRuns(s.channel.id).map((r) => r.state)).toEqual(['missed'])
    expect(s.state.writes).toBe(0)
  })

  it('coupure globale : rien ne démarre ; les créneaux en attente sont arrêtés', async () => {
    const s = setup()
    s.ws.ideas.create({ channelId: s.channel.id, topic: 'Le marchand de brouillard' })
    s.repo.save(s.channel.id, true, settings())
    s.state.paused = true
    s.clock.now = Date.parse('2026-12-11T17:01:00Z')
    await s.scheduler.tick()
    expect(s.repo.listRuns(s.channel.id)).toEqual([])
    expect(s.state.writes).toBe(0)
  })

  it('Claude non autorisé : décision demandée, rien de produit', async () => {
    const s = setup({ claudeAllowed: false })
    s.ws.ideas.create({ channelId: s.channel.id, topic: 'Le marchand de brouillard' })
    s.repo.save(s.channel.id, true, settings())
    s.clock.now = Date.parse('2026-12-11T17:01:00Z')
    await s.scheduler.tick()
    const [run] = s.repo.listRuns(s.channel.id)
    expect(run!.state).toBe('waiting_user')
    expect(run!.message).toMatch(/Réglages › Claude/)
    expect(s.ws.videos.listByChannel(s.channel.id)).toEqual([])
  })

  it('sans idée : action requise', async () => {
    const s = setup()
    s.repo.save(s.channel.id, true, settings())
    s.clock.now = Date.parse('2026-12-11T17:01:00Z')
    await s.scheduler.tick()
    expect(s.repo.listRuns(s.channel.id)[0]!.message).toMatch(/Aucune idée/)
  })

  it('panne de Claude : nouvelle tentative bornée puis échec, l’idée reste à produire', async () => {
    let calls = 0
    const s = setup({
      write: async () => {
        calls++
        throw new AppError({ code: 'claude.timeout', message: 'Claude n’a pas répondu.', kept: 'Rien n’a été produit.', action: 'Réessaie.' })
      }
    })
    const idea = s.ws.ideas.create({ channelId: s.channel.id, topic: 'Le marchand de brouillard' })
    s.repo.save(s.channel.id, true, settings({ maxAttempts: 2 }))
    s.clock.now = Date.parse('2026-12-11T17:01:00Z')
    await s.scheduler.tick()
    expect(s.repo.listRuns(s.channel.id)[0]!.state).toBe('retry')
    s.clock.now += 5 * 60_000
    await s.scheduler.tick()
    expect(calls).toBe(1) // pas avant 10 min
    s.clock.now += 6 * 60_000
    await s.scheduler.tick()
    const [run] = s.repo.listRuns(s.channel.id)
    expect(calls).toBe(2)
    expect(run!.state).toBe('failed')
    expect(run!.message).toMatch(/Plafond de 2 tentative/)
    expect(s.ws.ideas.listByChannel(s.channel.id).find((i) => i.id === idea.id)!.status).toBe('draft')
  })

  it('budget ElevenLabs : synthèse acceptée dans le budget, puis suspension au-delà (aucune bascule payante)', async () => {
    const s = setup()
    s.ws.ideas.create({ channelId: s.channel.id, topic: 'Le marchand de brouillard' })
    s.ws.ideas.create({ channelId: s.channel.id, topic: 'Un phare qui compte les bateaux disparus' })
    s.repo.save(s.channel.id, true, settings({ times: ['18:00', '20:00'], voiceMode: 'elevenlabs', voiceId: 'voix-incluse', voiceName: 'George', monthlyCharacterBudget: 80 }))
    s.clock.now = Date.parse('2026-12-11T17:01:00Z')
    await s.scheduler.tick()
    s.clock.now = Date.parse('2026-12-11T19:01:00Z')
    await s.scheduler.tick()
    const runs = s.repo.listRuns(s.channel.id).reverse()
    expect(runs.map((r) => r.state)).toEqual(['started', 'waiting_user'])
    expect(runs[0]!.characters).toBe(63)
    expect(s.ws.videos.get(runs[0]!.videoId!).settings.voiceMode).toBe('elevenlabs')
    expect(runs[1]!.characters).toBe(0)
    expect(runs[1]!.message).toMatch(/Budget mensuel ElevenLabs atteint/)
    expect(runs[1]!.videoId).toBeNull()
  })

  it('arrêt brutal pendant l’écriture : le créneau est repris, jamais doublé', async () => {
    const s = setup()
    s.ws.ideas.create({ channelId: s.channel.id, topic: 'Le marchand de brouillard' })
    s.repo.save(s.channel.id, true, settings())
    const run = s.repo.reserve(s.channel.id, '2026-12-11 18:00', '2026-12-11T17:00:00.000Z', 'queued')!
    s.repo.update(run.id, { state: 'writing' })
    s.clock.now = Date.parse('2026-12-11T17:05:00Z')
    s.scheduler.start() // redémarrage
    await s.scheduler.tick()
    const runs = s.repo.listRuns(s.channel.id)
    expect(runs).toHaveLength(1)
    expect(runs[0]!.state).toBe('started')
    expect(s.state.writes).toBe(1)
  })
})

describe('budget réservé et relance d’un créneau', () => {
  it('deux réservations ne dépassent jamais le budget ; relance seulement des créneaux arrêtés', () => {
    const t = tempDir()
    const { db } = openDatabase(join(t.dir, 'db.sqlite'), { backupDir: t.dir })
    cleanups.push(() => {
      db.close()
      t.cleanup()
    })
    const channels = new ChannelRepository(db)
    const ch = channels.create({ name: 'Budget' })
    const repo = new AutopilotRepository(db, () => new Date('2026-12-11T16:55:00Z'))
    const a = repo.reserve(ch.id, '2026-12-11 18:00', '2026-12-11T17:00:00.000Z', 'queued')!
    const b = repo.reserve(ch.id, '2026-12-11 19:00', '2026-12-11T18:00:00.000Z', 'queued')!
    expect(repo.reserveCharacters(a.id, ch.id, 700, 1000)).toBe(true)
    expect(repo.reserveCharacters(b.id, ch.id, 400, 1000)).toBe(false)
    expect(repo.charactersThisMonth(ch.id)).toBe(700)
    repo.releaseCharacters(a.id)
    expect(repo.charactersThisMonth(ch.id)).toBe(0)
    expect(repo.retryNow(b.id)).toBe(false) // encore en attente : rien à relancer
    repo.update(b.id, { state: 'waiting_user', message: 'Action requise' })
    expect(repo.retryNow(b.id)).toBe(true)
    expect(repo.dueRetries('2026-12-11T17:00:00Z').map((r) => r.id)).toEqual([b.id])
  })
})
