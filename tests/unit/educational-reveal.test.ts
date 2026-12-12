import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { collectHandoff, prepareHandoff, type ScriptRequest } from '../../src/main/adapters/claude'
import { WriterRegistry } from '../../src/main/writers/registry'
import { checkStoryboard, EDUCATIONAL_REVEAL_ID, parseStoryboard, storyboardToScript, type Storyboard } from '../../src/shared/educationalReveal'
import { tempDir } from './helpers'

const ESSAIS = join(__dirname, '../../essais/educational-reveal')
const load = (name: string): Storyboard => JSON.parse(readFileSync(join(ESSAIS, name), 'utf8')) as Storyboard
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const READY = ['01-tuyau-gele.json', '02-roues-train.json', '03-tour-pise.json', '05-pomme-de-pin.json']

let cleanups: (() => void)[] = []
afterEach(() => {
  cleanups.forEach((c) => c())
  cleanups = []
})
function dir(): string {
  const t = tempDir()
  cleanups.push(t.cleanup)
  return t.dir
}

describe('Scripteur educational-reveal : storyboards factuels', () => {
  it('les cinq concepts respectent le schéma', () => {
    const files = readdirSync(ESSAIS).filter((f) => f.endsWith('.json'))
    expect(files).toHaveLength(5)
    for (const f of files) {
      const r = parseStoryboard(load(f))
      expect(r.ok, f).toBe(true)
    }
  })

  it.each(READY)('%s est prêt : chronologie, assets et sources sans blocage', (f) => {
    const r = parseStoryboard(load(f))
    if (!r.ok) throw new Error(r.errors.join('\n'))
    expect(r.issues.filter((i) => i.severity === 'bloquant')).toEqual([])
    expect(r.blocking).toBe(false)
  })

  it('un concept needs_review reste bloqué', () => {
    const r = parseStoryboard(load('04-comet-coins.json'))
    if (!r.ok) throw new Error(r.errors.join('\n'))
    expect(r.storyboard.status).toBe('needs_review')
    expect(r.storyboard.review_reasons.length).toBeGreaterThan(0)
    expect(r.blocking).toBe(true)
  })
})

describe('Contrôles du validateur', () => {
  const base = () => clone(load('01-tuyau-gele.json'))
  const codes = (sb: Storyboard) => checkStoryboard(sb).filter((i) => i.severity === 'bloquant').map((i) => i.code)

  it('cas sans source : bloqué', () => {
    const sb = base()
    sb.claims = []
    expect(codes(sb)).toContain('source')
    const noUrl = base()
    noUrl.claims = noUrl.claims.map((c) => ({ ...c, source_urls: [] }))
    expect(codes(noUrl)).toContain('source')
  })

  it('affirmation à vérifier avec statut ready : bloqué', () => {
    const sb = base()
    sb.claims[0]!.status = 'needs_verification'
    expect(codes(sb)).toContain('statut')
  })

  it('trou, chevauchement et fin incorrecte', () => {
    const gap = base()
    gap.shots[1]!.start_s += 0.5
    expect(codes(gap)).toContain('chronologie')
    const end = base()
    end.duration_s += 1
    expect(codes(end)).toContain('chronologie')
  })

  it('asset inconnu', () => {
    const sb = base()
    sb.shots[0]!.asset_ids.push('fantome')
    expect(codes(sb)).toContain('asset')
  })

  it('score sous 7 avec statut ready', () => {
    const sb = base()
    sb.quality_scores.clarity = 6
    expect(codes(sb)).toContain('qualite')
  })

  it('demande hors moteur signalée en conseil (négations ignorées)', () => {
    const sb = base()
    sb.shots[2]!.motion_prompt_en = 'image-to-video of the glass freezing'
    const issues = checkStoryboard(sb).filter((i) => i.code === 'moteur')
    expect(issues.some((i) => i.shot === 's03' && i.severity === 'conseil')).toBe(true)
    expect(checkStoryboard(base()).filter((i) => i.code === 'moteur' && /logo|réelle/.test(i.message))).toEqual([])
  })

  it('schéma strict : identifiant et champs inconnus refusés', () => {
    expect(parseStoryboard({ ...base(), scriptwriter_id: 'autre' }).ok).toBe(false)
    expect(parseStoryboard({ ...base(), extra: 1 }).ok).toBe(false)
    const missing = base() as Partial<Storyboard>
    delete missing.claims
    expect(parseStoryboard(missing).ok).toBe(false)
  })
})

describe('Conversion vers le format commun des scripteurs', () => {
  it('une phrase par plan parlé, rôles et notes de vérification', () => {
    const sb = load('03-tour-pise.json')
    const c = storyboardToScript(sb)
    expect(c.sentences).toHaveLength(sb.shots.filter((s) => s.spoken_text.trim()).length)
    expect(c.shots[0]!.beat).toBe('hook')
    expect(c.shots.at(-1)!.beat).toBe('chute')
    expect(c.shots.every((s) => s.visual.length <= 600 && s.text === c.sentences[c.shots.indexOf(s)])).toBe(true)
    expect(c.extras.factNotes[0]).toMatch(/^\[Vérifié\] .+ — https:\/\//)
    expect(c.extras.review?.approved).toBe(true)
  })

  it('un storyboard needs_review arrive non validé (voix et Skill bloqués sans choix explicite)', () => {
    const c = storyboardToScript(load('04-comet-coins.json'))
    expect(c.extras.review?.approved).toBe(false)
    expect(c.extras.review?.reasons.length).toBeGreaterThan(0)
  })
})

describe('Intégration StudioFlow', () => {
  it('le scripteur est intégré sans retirer les autres', () => {
    const reg = new WriterRegistry(join(dir(), 'scripteurs'))
    const ids = reg.list().map((w) => w.id)
    expect(ids).toEqual(['recit', 'absurde-machines', EDUCATIONAL_REVEAL_ID])
    const w = reg.get(EDUCATIONAL_REVEAL_ID)
    expect(w).toMatchObject({ defaultSeconds: 60, wordsPerSecond: 2.3, reversalAt: 0.8, hookMaxWords: 12, sceneFormat: 'short', builtin: true })
    expect(w.visualGuide).toBeTruthy()
  })

  it('le transfert manuel dépose le schéma et reprend un storyboard (dossier avec espaces et accents)', () => {
    const d = join(dir(), 'transfert')
    const reg = new WriterRegistry(join(d, 'vide'))
    const req: ScriptRequest = { channelName: 'Essai', language: 'fr', tone: 'clair', audience: 'curieux', rules: '', excludedTopics: [], idea: 'tuyau gelé', targetSeconds: 60, writer: reg.get(EDUCATIONAL_REVEAL_ID), skill: null }
    const h = prepareHandoff(d, req)
    expect(existsSync(join(d, 'schema-storyboard.json'))).toBe(true)
    expect(readFileSync(h.instructions, 'utf8')).toContain('schema-storyboard.json')
    writeFileSync(join(d, 'script.json'), JSON.stringify(load('01-tuyau-gele.json')), 'utf8')
    const s = collectHandoff(d)
    expect(s.sentences[0]).toBe('Ce tuyau a gelé ici… mais il a éclaté là.')
    expect(s.shots).toHaveLength(s.sentences.length)
    expect(s.extras?.review?.approved).toBe(true)
  })

  it('un storyboard invalide est refusé avec un message en français, le fichier est gardé', () => {
    const d = dir()
    writeFileSync(join(d, 'script.json'), JSON.stringify({ ...load('01-tuyau-gele.json'), shots: [] }), 'utf8')
    expect(() => collectHandoff(d)).toThrow(/Storyboard educational-reveal invalide/)
    expect(existsSync(join(d, 'script.json'))).toBe(true)
  })
})
