import { join } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { ArtifactRepository, hashInputs } from '../../src/main/db/artifacts'
import { ChannelRepository } from '../../src/main/db/channels'
import { openDatabase } from '../../src/main/db/database'
import { IdeaRepository } from '../../src/main/db/ideas'
import { VideoRepository } from '../../src/main/db/videos'
import { createVideo, planRevision, reviseVideo } from '../../src/main/production/service'
import { estimateTimeline, toSrt, voiceTimeline } from '../../src/main/production/timeline'
import { ElevenLabsClient, sentenceBounds } from '../../src/main/production/voice'
import { dataPaths } from '../../src/main/services/paths'
import type { Workspace } from '../../src/main/app/context'
import { splitScript } from '../../src/shared/production'
import { tempDir } from './helpers'

let cleanups: (() => void)[] = []
afterEach(() => {
  const pending = cleanups.reverse()
  cleanups = []
  pending.forEach((c) => c())
})

function workspace(): Workspace {
  const t = tempDir()
  const paths = dataPaths(t.dir)
  const { db } = openDatabase(join(t.dir, 'db.sqlite'), { backupDir: t.dir })
  cleanups.push(() => {
    try {
      db.close()
    } catch {
      /* déjà fermée */
    }
    t.cleanup()
  })
  return { paths, db, channels: new ChannelRepository(db), ideas: new IdeaRepository(db), videos: new VideoRepository(db), artifacts: new ArtifactRepository(db) }
}

const SCRIPT = ['Dans la ville de Lumen, le ciel ne ment jamais.', 'Chaque mensonge le teinte d’une couleur nouvelle.']

describe('texte et minutage', () => {
  it('découpe un texte en phrases', () => {
    expect(splitScript('Première phrase. Deuxième ! Troisième ?')).toEqual(['Première phrase.', 'Deuxième !', 'Troisième ?'])
    expect(splitScript('Ligne un\nLigne deux')).toEqual(['Ligne un', 'Ligne deux'])
    // Balise finale rattachée, points de suspension = pause (pas une fin de phrase).
    expect(splitScript("80 000 tonnes… et c'est ta dent qui casse. [laughs]")).toEqual(["80 000 tonnes… et c'est ta dent qui casse. [laughs]"])
    expect(splitScript('Ton casse-noix plie… la noix ne bouge pas. [excited] Alors tu essaies.')).toEqual(['Ton casse-noix plie… la noix ne bouge pas.', '[excited] Alors tu essaies.'])
    expect(splitScript('[laughs]\nLa noix casse.')).toEqual(['[laughs] La noix casse.'])
  })
  it('estime des durées croissantes et produit un SRT valide', () => {
    const t = estimateTimeline(SCRIPT)
    expect(t.segments[0]!.start).toBeLessThan(t.segments[1]!.start)
    expect(t.duration).toBeGreaterThan(t.segments[1]!.end)
    expect(toSrt(t)).toMatch(/^1\n00:00:00,300 --> 00:00:0\d,\d{3}\nDans la ville/)
  })
  it('déduit les bornes de phrases de l’alignement caractère par caractère', () => {
    const text = 'Ab. Cd.'
    const chars = [...text]
    const alignment = { characters: chars, character_start_times_seconds: chars.map((_, i) => i * 0.1), character_end_times_seconds: chars.map((_, i) => i * 0.1 + 0.1) }
    const b = sentenceBounds(['Ab.', 'Cd.'], alignment)
    expect(b[0]).toEqual({ start: 0, end: expect.closeTo(0.3) })
    expect(b[1]!.start).toBeCloseTo(0.4)
    expect(voiceTimeline(['Ab.', 'Cd.'], b, 0.7).duration).toBeCloseTo(1.2)
  })
})

describe('tâches durables', () => {
  it('exécute les étapes dans l’ordre et reprend une étape interrompue', () => {
    const ws = workspace()
    const ch = ws.channels.create({ name: 'Contes' })
    const v = createVideo(ws, { channelId: ch.id, title: 'Ciel', script: SCRIPT })
    expect(v.steps.map((s) => s.state)).toEqual(Array(6).fill('queued'))
    const first = ws.videos.claimNext(60_000)
    expect(first?.step).toBe('script')
    // L'étape suivante ne peut pas démarrer tant que « script » n'est pas terminée.
    expect(ws.videos.claimNext(60_000)).toBeNull()
    // Arrêt brutal : la réservation expire, l'étape est reprise au démarrage.
    ws.db.prepare("UPDATE jobs SET lease_until = '2000-01-01T00:00:00.000Z' WHERE state = 'running'").run()
    expect(ws.videos.recoverExpired()).toBe(1)
    const again = ws.videos.claimNext(60_000)
    expect(again).toEqual({ videoId: v.id, step: 'script', attempt: 2 })
    ws.videos.setJob(v.id, 'script', 'completed', {})
    expect(ws.videos.claimNext(60_000)?.step).toBe('voice')
  })

  it('annule puis reprend sans refaire les étapes terminées', () => {
    const ws = workspace()
    const ch = ws.channels.create({ name: 'Contes' })
    const v = createVideo(ws, { channelId: ch.id, title: 'Ciel', script: SCRIPT })
    ws.videos.claimNext(60_000)
    ws.videos.setJob(v.id, 'script', 'completed', {})
    ws.videos.cancel(v.id)
    expect(ws.videos.get(v.id).status).toBe('cancelled')
    expect(ws.videos.claimNext(60_000)).toBeNull()
    ws.videos.retry(v.id)
    expect(ws.videos.get(v.id).steps[0]!.state).toBe('completed')
    expect(ws.videos.claimNext(60_000)?.step).toBe('voice')
  })

  it('garde une copie des paramètres de la chaîne au moment de la création', () => {
    const ws = workspace()
    const ch = ws.channels.create({ name: 'Contes', settings: { tone: 'doux' } })
    const v = createVideo(ws, { channelId: ch.id, title: 'Ciel', script: SCRIPT })
    ws.channels.update(ch.id, { settings: { tone: 'nerveux' } as never })
    expect(ws.videos.getSnapshot(v.id).channel.tone).toBe('doux')
  })
})

describe('versions et coûts', () => {
  it('refuse une synthèse facturée sans accord explicite', () => {
    const ws = workspace()
    const ch = ws.channels.create({ name: 'Contes' })
    const base = { channelId: ch.id, title: 'Ciel', script: SCRIPT, settings: { voiceMode: 'elevenlabs' as const, voiceId: 'voix-1' } }
    expect(() => createVideo(ws, base)).toThrow(/approuvée/)
    expect(() => createVideo(ws, { ...base, approvedCharacters: 3 })).toThrow(/approuvée/)
    const chars = SCRIPT.join(' ').length
    expect(createVideo(ws, { ...base, approvedCharacters: chars }).settings.voiceMode).toBe('elevenlabs')
  })

  it('une correction crée une nouvelle version et annonce les étapes à refaire', () => {
    const ws = workspace()
    const ch = ws.channels.create({ name: 'Contes' })
    const v1 = createVideo(ws, { channelId: ch.id, title: 'Ciel', script: SCRIPT, settings: { voiceMode: 'elevenlabs', voiceId: 'v' }, approvedCharacters: SCRIPT.join(' ').length })
    const shorter = ['Lumen ne ment jamais.', SCRIPT[1]!]
    const plan = planRevision(ws, v1.id, shorter)
    expect(plan.redo).toContain('voice')
    expect(plan.billableCharacters).toBe(shorter.join(' ').length)
    expect(() => reviseVideo(ws, { id: v1.id, script: shorter })).toThrow(/approuvée/)
    const v2 = reviseVideo(ws, { id: v1.id, script: shorter, changeNote: 'Raccourcis la première phrase', approvedCharacters: plan.billableCharacters })
    expect(v2.version).toBe(2)
    expect(v2.parentId).toBe(v1.id)
    expect(v2.rootId).toBe(v1.id)
    expect(ws.videos.versions(v1.rootId).map((v) => v.version)).toEqual([1, 2])
    expect(ws.videos.get(v1.id).script).toEqual(SCRIPT) // l'ancienne version est intacte
    expect(planRevision(ws, v1.id, SCRIPT)).toMatchObject({ billableCharacters: 0, reuse: ['script', 'voice'] })
  })

  it('retrouve un résultat réutilisable seulement si le fichier est intact', async () => {
    const ws = workspace()
    const ch = ws.channels.create({ name: 'Contes' })
    const v = createVideo(ws, { channelId: ch.id, title: 'Ciel', script: SCRIPT })
    const file = join(ws.paths.root, 'voix.mp3')
    writeFileSync(file, 'audio')
    const h = hashInputs({ a: 1 })
    await ws.artifacts.add(v.id, 'voice', file, h)
    expect(await ws.artifacts.findReusable(ch.id, 'voice', h)).not.toBeNull()
    const other = ws.channels.create({ name: 'Autre' })
    expect(await ws.artifacts.findReusable(other.id, 'voice', h)).toBeNull()
    writeFileSync(file, 'altéré')
    expect(await ws.artifacts.findReusable(ch.id, 'voice', h)).toBeNull()
  })
})

describe('ElevenLabs (doublure, aucun appel réseau)', () => {
  const okFetch = (body: unknown, status = 200) =>
    (async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })) as unknown as typeof fetch

  it('signale l’absence de clé sans appel réseau', async () => {
    let called = false
    const client = new ElevenLabsClient(() => null, (async () => {
      called = true
      return new Response('{}')
    }) as unknown as typeof fetch)
    await expect(client.quota()).rejects.toThrow(/clé/)
    expect(called).toBe(false)
  })

  it('traduit 401 et quota épuisé en erreurs explicites', async () => {
    await expect(new ElevenLabsClient(() => 'cle-de-test-123', okFetch('{"detail":"invalid"}', 401)).voices()).rejects.toThrow(/401/)
    await expect(new ElevenLabsClient(() => 'cle-de-test-123', okFetch('{"detail":{"status":"quota_exceeded"}}', 401)).voices()).rejects.toThrow()
    await expect(new ElevenLabsClient(() => 'cle-de-test-123', okFetch('{"detail":"too many"}', 429)).voices()).rejects.toThrow(/Quota/)
  })

  it('compte gratuit : voix de bibliothèque signalées et refus 402 expliqué', async () => {
    const routes = (async (url: string) =>
      String(url).includes('/v1/user/subscription')
        ? new Response(JSON.stringify({ tier: 'free', character_count: 0, character_limit: 10000 }))
        : new Response(
            JSON.stringify({
              voices: [
                { voice_id: 'a', name: 'Incluse', category: 'premade' },
                { voice_id: 'b', name: 'Bibliothèque', category: 'professional' }
              ],
              has_more: false
            })
          )) as unknown as typeof fetch
    const voices = await new ElevenLabsClient(() => 'cle-de-test-123', routes).voices()
    expect(voices.map((v) => [v.name, v.requiresPaidPlan])).toEqual([
      ['Incluse', false],
      ['Bibliothèque', true]
    ])
    const refus = '{"detail":{"type":"payment_required","code":"paid_plan_required","message":"Free users cannot use library voices via the API."}}'
    await expect(new ElevenLabsClient(() => 'cle-de-test-123', okFetch(refus, 402)).quota()).rejects.toThrow(/bibliothèque.*Rien n’a été facturé/)
  })

  it('écrit l’audio et calcule le minutage par phrase', async () => {
    const ws = workspace()
    const text = SCRIPT.join(' ')
    const chars = [...text]
    let sentBody = ''
    let sentKey = ''
    const fake = (async (_url: string, init: RequestInit) => {
      sentBody = String(init.body)
      sentKey = (init.headers as Record<string, string>)['xi-api-key'] ?? ''
      return new Response(
        JSON.stringify({
          audio_base64: Buffer.from('ID3faux-mp3').toString('base64'),
          alignment: { characters: chars, character_start_times_seconds: chars.map((_, i) => i * 0.05), character_end_times_seconds: chars.map((_, i) => i * 0.05 + 0.05) }
        })
      )
    }) as unknown as typeof fetch
    const out = join(ws.paths.root, 'voix.mp3')
    const r = await new ElevenLabsClient(() => 'cle-de-test-123', fake).synthesize({ sentences: SCRIPT, voiceId: 'voix', modelId: null, language: 'fr', outFile: out, signal: new AbortController().signal })
    expect(readFileSync(out, 'utf8')).toBe('ID3faux-mp3')
    expect(JSON.parse(sentBody)).toEqual({ text, model_id: 'eleven_multilingual_v2' })
    expect(sentKey).toBe('cle-de-test-123')
    expect(r.characters).toBe(text.length)
    expect(r.timeline.segments[1]!.start).toBeCloseTo((SCRIPT[0]!.length + 1) * 0.05)
  })
})
