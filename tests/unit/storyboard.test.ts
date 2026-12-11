import { describe, expect, it } from 'vitest'
import { buildStoryboard, StoryboardSchema, storyboardVariety, type BoardInput } from '../../src/shared/storyboard'
import { cinemaProgressText, parseCinemaLine } from '../../src/main/production/steps'
import { wordTimes } from '../../src/main/production/voice'
import { ScriptResponseSchema } from '../../src/main/adapters/claude'

const tomate: BoardInput[] = [
  { text: 'Pour couper une tomate, il vaut mieux un couteau.', beat: 'hook', visual: 'Une tomate sur une table de cuisine' },
  { text: 'Plutôt que la Bagger 293, la plus grande pelleteuse du monde.', beat: 'relance', visual: 'La roue-pelle apparaît sur le chantier' },
  { text: 'Elle mesure 96 mètres de haut.', beat: 'corps' },
  { text: 'Et la tomate tombe… écrasée !', beat: 'chute' },
  { text: 'Alors, couteau ou Bagger ?', beat: 'boucle' }
]

describe('storyboard propre à chaque histoire', () => {
  it('est valide, reproductible et suit le récit (objets, décors, chute qui tombe)', () => {
    const a = buildStoryboard('Tomate contre Bagger', tomate)
    expect(StoryboardSchema.safeParse(a).success).toBe(true)
    expect(buildStoryboard('Tomate contre Bagger', tomate)).toEqual(a)
    expect(a.shots).toHaveLength(5)
    expect(a.props.map((p) => p.kind)).toEqual(expect.arrayContaining(['fruit', 'machine']))
    expect(a.shots[0]!.set).toBe('piece')
    expect(a.shots[1]!.set).toBe('chantier')
    expect(a.shots[3]!.action).toBe('tombe')
    expect(a.props.find((p) => p.id === a.shots[3]!.subject)?.kind).toBe('fruit')
    expect(a.shots[4]!.set).toBe(a.shots[0]!.set) // la boucle revient au début
    expect(a.props.find((p) => p.kind === 'machine')!.scale).toBeGreaterThanOrEqual(5)
  })

  it('jamais deux plans consécutifs avec le même angle, même sur 40 phrases', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ text: `Phrase numéro ${i} avec une voiture 🚗 et des accents éàù.` }))
    const b = buildStoryboard('Un titre très long '.repeat(6), many)
    expect(storyboardVariety(b).repeatedCameras).toBe(0)
    expect(storyboardVariety(b).cameras).toBeGreaterThan(3)
  })

  it('deux histoires différentes donnent des mises en scène différentes', () => {
    const espace = buildStoryboard('Fusée', [{ text: 'Une fusée décolle vers la lune.' }, { text: 'Elle explose en plein vol !' }])
    const neige = buildStoryboard('Hiver', [{ text: 'Il neige sur la montagne.' }, { text: 'Le bonhomme saute dans la neige.' }])
    expect(espace.shots[0]!.set).toBe('espace')
    expect(espace.shots[1]!.action).toBe('explose')
    expect(neige.shots[0]!.set).toBe('neige')
    expect(neige.shots[1]!.action).toBe('saute')
    expect(espace.seed).not.toBe(neige.seed)
  })

  it('les propositions du scripteur priment sur la déduction', () => {
    const b = buildStoryboard('T', [{ text: 'Une phrase banale.', stage: { set: 'plage', camera: 'plongee', action: 'vole', prop: 'balle', effect: 'confettis' } }])
    expect(b.shots[0]).toMatchObject({ set: 'plage', camera: 'plongee', action: 'vole', effect: 'confettis', source: 'scripteur' })
    expect(b.props[0]!.kind).toBe('balle')
  })

  it('refuse un storyboard incohérent', () => {
    const b = buildStoryboard('T', tomate)
    expect(StoryboardSchema.safeParse({ ...b, shots: [{ ...b.shots[0]!, subject: 'inconnu' }] }).success).toBe(false)
    expect(StoryboardSchema.safeParse({ ...b, shots: [b.shots[1]!, b.shots[0]!] }).success).toBe(false)
  })

  it('le scripteur peut proposer une mise en scène ; une valeur inconnue est ignorée', () => {
    const r = ScriptResponseSchema.parse({
      title: 'T',
      sentences: ['Une.', 'Deux.'],
      shots: [
        { beat: 'hook', voice: 'Une.', visual: '', stage: { set: 'foret', camera: 'drone', action: 'saute' } },
        { beat: 'chute', voice: 'Deux.', visual: '' }
      ]
    })
    expect(r.shots?.[0]?.stage).toEqual({ set: 'foret', camera: undefined, action: 'saute', prop: undefined, effect: undefined })
    expect(r.shots?.[1]?.stage).toEqual({})
  })
})

describe('progression du rendu 3D', () => {
  it('lit les lignes de progression et ignore le reste', () => {
    expect(parseCinemaLine('{"progress":0.5,"etaS":90}')).toEqual({ progress: 0.5, etaS: 90 })
    expect(parseCinemaLine('{"done":true,"gl":"angle","elapsedS":40}')).toEqual({ done: true, gl: 'angle', elapsedS: 40 })
    expect(parseCinemaLine('Detected differing memory amounts')).toBeNull()
    expect(cinemaProgressText(0.5, 90)).toBe('Remotion · animation 3D 50 % · environ 2 min restantes')
    expect(cinemaProgressText(0.02, null)).toBe('Remotion · animation 3D 2 %')
  })
})

describe('mots minutés sur l’alignement réel', () => {
  it('exclut les balises et suit les points de code (accents, emojis)', () => {
    const lines = ['[excited] Énorme 🚜 !', 'Fin.']
    const text = lines.join(' ')
    const chars = Array.from(text)
    const words = wordTimes(lines, { characters: chars, character_start_times_seconds: chars.map((_, i) => i), character_end_times_seconds: chars.map((_, i) => i + 1) })
    expect(words[0]!.map((w) => w.text)).toEqual(['Énorme', '🚜', '!'])
    expect(words[0]![0]!.start).toBe(10)
    expect(words[1]![0]).toEqual({ text: 'Fin.', start: chars.length - 4, end: chars.length })
  })
})
