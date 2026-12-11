import { describe, expect, it } from 'vitest'
import { checkScript } from '../../src/shared/scriptChecks'
import { parseWriterMarkdown } from '../../src/shared/writers'
import { recipeFor, recipePrompt, RECIPE } from '../../src/shared/recipe'
import { buildScriptPrompt, hookWords, type ScriptRequest } from '../../src/main/adapters/claude'
import { RETENTION_HINTS } from '../../src/main/production/skillRun'

const req = (extra: Partial<ScriptRequest> = {}): ScriptRequest => ({
  channelName: 'Essai', language: 'fr', tone: '', audience: '', rules: '', excludedTopics: [], idea: 'Le Soleil explose', targetSeconds: 30, writer: null, skill: null, ...extra
})
const check = (sentences: string[], writer: Parameters<typeof recipeFor>[0] = null, wps = 2.5) =>
  checkScript({ sentences, shots: null, extras: null }, { targetSeconds: sentences.join(' ').split(/\s+/).length / wps, wordsPerSecond: wps, writer })
const codes = (s: string[], w: Parameters<typeof recipeFor>[0] = null, wps = 2.5) => check(s, w, wps).map((i) => i.code)

describe('recette de rétention (valeurs par défaut)', () => {
  it('le scénariste reçoit squelette, familles d’accroche et règles d’image', () => {
    const p = buildScriptPrompt(req(), 'headless')
    expect(p).toMatch(/contre-pied .* avant 4 s/)
    expect(p).toMatch(/retournement vers 60 %/)
    expect(p).toMatch(/Règle du monde/)
    expect(p).toMatch(/commence par ce que les gens taperaient dans la recherche/)
    expect(p).not.toMatch(/Série « /)
    expect(buildScriptPrompt(req({ series: { name: 'Le phare', part: 1 } }), 'headless')).toMatch(/La suite demain/)
  })

  it('accroche : 10 mots au plus, sauf si le scripteur coupe la recette', () => {
    expect(hookWords(null)).toBeLessThanOrEqual(RECIPE.hookMaxWords)
    // Voix rapide (4 mots/s) : 12 mots tiennent en 3 s, mais la recette borne l’accroche à 10.
    const long = ['Tu sais ce qui arriverait si le Soleil explosait là maintenant ?', 'D’abord, rien.', 'Huit minutes passent.', 'Et toi, tu fais quoi ?']
    expect(codes(long, null, 4)).toContain('hook_long')
    expect(codes(long, { recette: false, hookMaxWords: null }, 4)).not.toContain('hook_long')
  })

  it('fin tournée vers le spectateur, chiffre qui revient, appâts refusés', () => {
    const flat = ['Le Soleil explose.', 'D’abord, rien.', 'La lumière met 8 minutes.', 'Puis le ciel blanchit.', 'Les océans bouillent.', 'Voilà, c’était tout.']
    const c = codes(flat)
    expect(c).toContain('fin')
    expect(c).toContain('chiffre_retour')
    const good = ['Le Soleil explose.', 'D’abord, rien.', 'La lumière met 8 minutes.', 'Puis le ciel blanchit.', 'Les océans bouillent.', 'Tes 8 dernières minutes, tu en fais quoi ?']
    expect(codes(good)).not.toContain('fin')
    expect(codes(good)).not.toContain('chiffre_retour')
    expect(check([...good.slice(0, 5), 'Commente 1 pour la suite.']).find((i) => i.code === 'appat')?.severity).toBe('bloquant')
  })

  it('un scripteur ajuste la recette dans son en-tête', () => {
    const w = parseWriterMarkdown('---\nid: lent\nname: Lent\nrecette: non\nhookMaxWords: 14\n---\nMéthode d’écriture lente et contemplative.')
    expect(recipeFor(w)).toMatchObject({ enabled: false, hookMaxWords: 14 })
    expect(recipePrompt(recipeFor(w), null)).toEqual([])
  })

  it('le Skill reçoit les repères d’image comme recommandations', () => {
    expect(RETENTION_HINTS.join(' ')).toMatch(/regarde la caméra/)
    expect(RETENTION_HINTS.join(' ')).toMatch(/1 à 4 mots/)
  })
})

describe('révision ciblée', () => {
  it('un critère faible reçoit une consigne précise, une fin coupée bloque', async () => {
    const { revisionInstruction, CRITERIA } = await import('../../src/main/writing/critic')
    const scores = Object.fromEntries(CRITERIA.map((c) => [c, 8])) as Record<string, number>
    scores.fin_spectateur = 4
    const t = revisionInstruction({ scores, bestHook: 0, bestHookWhy: '', corrections: [], factRisks: [], summary: '' }, [], [])
    expect(t).toMatch(/Fin tournée vers le spectateur.*4\/10.*DERNIÈRE phrase/)
    const cut = check(['Pour une noix, oublie la presse.', 'Sur le papier, imbattable.', 'Elle pèse 80 000 tonnes.', 'Et ton pote, lui, choisirait…'])
    expect(cut.find((i) => i.code === 'fin_coupee')?.severity).toBe('bloquant')
  })
})
