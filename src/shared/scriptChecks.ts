import { cleanSpeech, KNOWN_TAGS } from './emotions'
import type { Niche } from './niches'
import type { Shot, WriterExtras } from './writers'
import { RECIPE, recipeFor, type RecipeOverrides } from './recipe'

/**
 * Contrôles automatiques d'un script, sans appel à Claude : durée, accroche, tournures génériques,
 * balises, structure, chiffres. Ils alimentent l'agent critique et peuvent bloquer à eux seuls.
 */

export interface ScriptIssue {
  code: 'duree' | 'hook_long' | 'cliche' | 'balise' | 'balises_trop' | 'structure' | 'chiffre_non_source' | 'phrase_longue' | 'contre_pied' | 'phrases_moyennes' | 'fin' | 'fin_coupee' | 'chiffre_retour' | 'appat'
  severity: 'bloquant' | 'conseil'
  message: string
  /** Index de phrase concerné (0 = première), null si global. */
  sentence: number | null
}

/** Tournures qui sonnent « texte généré » en français (et leurs équivalents anglais fréquents). */
export const CLICHES: readonly string[] = [
  'dans un monde où',
  'saviez-vous que',
  'et si je vous disais',
  'et si je te disais',
  'accrochez-vous',
  'accroche-toi',
  'plongeons',
  'plongeons ensemble',
  'au cœur de',
  'un véritable',
  'une véritable',
  'fascinant',
  'incroyable mais vrai',
  'dans cette vidéo',
  'reste jusqu’à la fin',
  'restez jusqu’à la fin',
  'n’oublie pas de t’abonner',
  'n’oubliez pas de vous abonner',
  'en conclusion',
  'en résumé',
  'il est important de noter',
  'force est de constater',
  'à l’ère de',
  'révolutionnaire',
  'un voyage',
  'laissez-moi vous',
  'laisse-moi te',
  'imaginez un instant',
  'in a world where',
  'did you know'
]

const words = (s: string) => cleanSpeech(s).split(/\s+/).filter(Boolean).length
const fold = (s: string) => cleanSpeech(s).toLowerCase().replace(/[’']/g, '’')

export interface CheckOptions {
  targetSeconds: number
  wordsPerSecond: number
  niche?: Niche | null
  /** Scripteur : peut ajuster ou couper la recette de rétention. */
  writer?: RecipeOverrides | null
}

const BAITS = ['commente 1', 'commentez 1', 'partage sinon', 'partagez sinon', 'like si', 'abonne-toi pour', 'abonnez-vous pour']
const VIEWER = /\b(tu|toi|ton|ta|tes|t’|vous|votre|vos)\b|\?/i

export function estimateSeconds(sentences: string[], wordsPerSecond: number): number {
  return sentences.reduce((a, s) => a + words(s), 0) / wordsPerSecond
}

export function checkScript(script: { sentences: string[]; shots: (Shot | null)[] | null; extras: WriterExtras | null }, o: CheckOptions): ScriptIssue[] {
  const issues: ScriptIssue[] = []
  const { sentences } = script
  const secs = estimateSeconds(sentences, o.wordsPerSecond)
  const gap = (secs - o.targetSeconds) / o.targetSeconds
  if (Math.abs(gap) > 0.25)
    issues.push({ code: 'duree', severity: 'bloquant', sentence: null, message: `Durée estimée ${secs.toFixed(0)} s pour ${o.targetSeconds} s visées (${gap > 0 ? '+' : ''}${Math.round(gap * 100)} %).` })
  else if (Math.abs(gap) > 0.12)
    issues.push({ code: 'duree', severity: 'conseil', sentence: null, message: `Durée estimée ${secs.toFixed(0)} s pour ${o.targetSeconds} s visées.` })

  // Les 3 premières secondes : la première phrase doit se dire en ~3 s.
  const recipe = recipeFor(o.writer)
  const hookMax = recipe.enabled ? Math.min(Math.ceil(o.wordsPerSecond * 3.2), recipe.hookMaxWords) : Math.ceil(o.wordsPerSecond * 3.2)
  if (sentences[0] && words(sentences[0]) > hookMax)
    issues.push({ code: 'hook_long', severity: 'bloquant', sentence: 0, message: `Première phrase de ${words(sentences[0])} mots : l’accroche tient en ${hookMax} mots au plus.` })

  sentences.forEach((s, i) => {
    const f = fold(s)
    for (const c of CLICHES) if (f.includes(c.replace(/'/g, '’'))) issues.push({ code: 'cliche', severity: 'bloquant', sentence: i, message: `Tournure générique « ${c} ».` })
    if (words(s) > Math.ceil(o.wordsPerSecond * 6)) issues.push({ code: 'phrase_longue', severity: 'conseil', sentence: i, message: `Phrase de ${words(s)} mots : difficile à suivre à l’oreille.` })
    for (const m of s.matchAll(/\[([^\]]{1,30})\]/g))
      if (!KNOWN_TAGS.includes(m[1]!.toLowerCase())) issues.push({ code: 'balise', severity: 'conseil', sentence: i, message: `Balise « [${m[1]}] » inconnue : elle sera lue telle quelle ou ignorée.` })
  })

  const shouting = sentences.flatMap((s) => cleanSpeech(s).match(/\b[A-ZÀ-Ý]{3,}\b/g) ?? []).filter((w) => !/^(USA|ONU|NASA|UNESCO|SNCF|URSS|ADN|CO2)$/.test(w))
  if (shouting.length > 2)
    issues.push({ code: 'balises_trop', severity: 'conseil', sentence: null, message: `${shouting.length} mots en majuscules : l’emphase s’use, garde-en un ou deux.` })

  const tagged = sentences.filter((s) => /\[[a-z][a-z ]{1,29}\]/i.test(s)).length
  if (sentences.length >= 4 && tagged / sentences.length > 0.6)
    issues.push({ code: 'balises_trop', severity: 'conseil', sentence: null, message: `${tagged} phrases sur ${sentences.length} ont une émotion : trop de balises écrasent le jeu de la voix.` })

  if (script.shots) {
    const beats = new Set(script.shots.map((s) => s?.beat))
    if (!beats.has('hook')) issues.push({ code: 'structure', severity: 'conseil', sentence: 0, message: 'Aucune phrase marquée comme hook.' })
    if (!beats.has('chute')) issues.push({ code: 'structure', severity: 'conseil', sentence: null, message: 'Aucune chute marquée.' })
  }

  const lastSentence = cleanSpeech(sentences.at(-1) ?? '').trim()
  if (lastSentence && /(…|\.\.\.|:|,)$/.test(lastSentence))
    issues.push({ code: 'fin_coupee', severity: 'bloquant', sentence: sentences.length - 1, message: 'La dernière phrase est coupée : termine-la (question complète ou phrase finie).' })

  if (recipe.enabled && sentences.length >= 4) {
    // Contre-pied avant 4 s : une relance (ou à défaut la 2e phrase) doit commencer avant.
    const starts: number[] = []
    sentences.reduce((t, s) => (starts.push(t), t + words(s) / o.wordsPerSecond), 0)
    const relance = script.shots?.findIndex((s) => s?.beat === 'relance') ?? -1
    const at = starts[relance > 0 ? relance : 1] ?? 0
    if (at > RECIPE.counterBeforeSeconds)
      issues.push({ code: 'contre_pied', severity: 'conseil', sentence: relance > 0 ? relance : 1, message: `Le contre-pied arrive vers ${at.toFixed(1)} s : il doit tomber avant ${RECIPE.counterBeforeSeconds} s.` })
    const avg = sentences.reduce((a, s) => a + words(s), 0) / sentences.length
    if (avg > RECIPE.sentenceAvgWordsMax)
      issues.push({ code: 'phrases_moyennes', severity: 'conseil', sentence: null, message: `Phrases de ${avg.toFixed(1)} mots en moyenne : vise 6 à 8 mots, une idée par phrase.` })
    const last = sentences.slice(-2).join(' ')
    if (!VIEWER.test(cleanSpeech(last)))
      issues.push({ code: 'fin', severity: 'conseil', sentence: sentences.length - 1, message: 'La fin ne parle pas au spectateur : termine par une question sur lui ou une raison d’envoyer la vidéo.' })
    // Un chiffre posé tôt et repris à la fin.
    const nums = (s: string) => cleanSpeech(s).match(/\d+([.,]\d+)?/g) ?? []
    const cut = Math.ceil(sentences.length * 0.4)
    const early = new Set(sentences.slice(0, cut).flatMap(nums))
    const late = sentences.slice(-cut).flatMap(nums)
    if (early.size && !late.some((n) => early.has(n)))
      issues.push({ code: 'chiffre_retour', severity: 'conseil', sentence: null, message: 'Un chiffre est posé au début mais ne revient pas à la fin : le reprendre referme la boucle.' })
  }
  sentences.forEach((s, i) => {
    const f = fold(s)
    for (const b of BAITS) if (f.includes(b)) issues.push({ code: 'appat', severity: 'bloquant', sentence: i, message: `Appât « ${b} » : les plateformes montrent moins ces vidéos.` })
  })

  if (o.niche?.chiffres === 'strict') {
    const withNumbers = sentences.findIndex((s) => /\d/.test(s))
    if (withNumbers >= 0 && !(script.extras?.factNotes.length ?? 0))
      issues.push({ code: 'chiffre_non_source', severity: 'bloquant', sentence: withNumbers, message: 'Chiffres sans vérification (factNotes vide) dans une niche où ils doivent être vrais.' })
  }
  return issues
}
