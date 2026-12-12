import { z } from 'zod'
import { cleanSpeech } from './emotions'
import { BEATS, type Beat, type Shot, type WriterExtras } from './writers'

/**
 * Scripteur « Éducatif à révélation » (educational-reveal) : storyboard JSON autonome v1.0.
 * Le schéma reprend à l'identique celui du SKILL.md fourni par le propriétaire (2026-12-12) ; il ne remplace pas
 * le format commun des scripteurs (title/sentences/shots) : un storyboard est validé ici, puis converti
 * vers ce format pour entrer dans la production existante (voix, Skill complet, QA).
 */
export const EDUCATIONAL_REVEAL_ID = 'educational-reveal'

const AssetSchema = z.strictObject({
  id: z.string(),
  kind: z.enum(['character', 'object', 'location', 'voice', 'other']),
  description: z.string()
})

const StoryShotSchema = z.strictObject({
  id: z.string(),
  start_s: z.number().min(0),
  end_s: z.number().min(0),
  purpose: z.string(),
  visual_action: z.string(),
  image_prompt_en: z.string(),
  motion_prompt_en: z.string(),
  negative_prompt_en: z.string(),
  camera: z.string(),
  asset_ids: z.array(z.string()),
  speaker: z.string(),
  spoken_text: z.string(),
  on_screen_text: z.string(),
  sound_design: z.string(),
  transition: z.string()
})

const ClaimSchema = z.strictObject({
  statement: z.string(),
  status: z.enum(['verified', 'needs_verification', 'hypothetical', 'fiction']),
  source_urls: z.array(z.string())
})

const score = z.number().int().min(0).max(10)

export const StoryboardSchema = z.strictObject({
  version: z.literal('1.0'),
  status: z.enum(['ready', 'needs_review']),
  scriptwriter_id: z.enum([EDUCATIONAL_REVEAL_ID]),
  language: z.string(),
  platform: z.enum(['tiktok', 'reels', 'shorts']),
  mode: z.enum(['discovery', 'rewards_candidate']),
  duration_s: z.number().min(1),
  title: z.string(),
  concept: z.string(),
  selection_reason: z.string(),
  assumptions: z.array(z.string()),
  disclosure: z.string(),
  hook_options: z.array(z.string()).min(3).max(3),
  chosen_hook_index: z.number().int().min(0).max(2),
  assets: z.array(AssetSchema),
  shots: z.array(StoryShotSchema).min(1),
  claims: z.array(ClaimSchema),
  production_notes: z.array(z.string()),
  caption: z.string(),
  hashtags: z.array(z.string()),
  series_state_update: z.record(z.string(), z.unknown()).nullable(),
  ab_test: z.strictObject({ variable: z.string(), variant_a: z.string(), variant_b: z.string(), metric: z.string() }),
  quality_scores: z.strictObject({ hook: score, clarity: score, originality: score, feasibility: score, progression: score, payoff: score, consistency: score }),
  review_reasons: z.array(z.string())
})
export type Storyboard = z.infer<typeof StoryboardSchema>

/** Schéma JSON du storyboard, déposé dans le dossier de transfert manuel. */
export const storyboardJsonSchema = (): object => z.toJSONSchema(StoryboardSchema)
export type StoryShot = Storyboard['shots'][number]

export interface StoryboardIssue {
  code: 'chronologie' | 'asset' | 'source' | 'statut' | 'qualite' | 'duree' | 'hook' | 'moteur'
  /** bloquant : la production ne part pas sans décision du propriétaire ; conseil : à relire. */
  severity: 'bloquant' | 'conseil'
  shot: string | null
  message: string
}

/** Scores qui, sous 7/10, imposent une correction ou needs_review (SKILL.md, « Contrôle final »). */
export const GATED_SCORES = ['originality', 'clarity', 'feasibility', 'progression', 'payoff'] as const
const EPS = 0.01
const words = (s: string) => cleanSpeech(s).split(/\s+/).filter(Boolean).length
const isUrl = (u: string) => /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(u)

/**
 * Ce que le Skill « cartoon-3d-short » (mromidev/claude-animated-shorts, lancé par le moteur Skill complet) sait rendre.
 * Claude code chaque plan en three.js dans Remotion : personnages 2D « bean » sur cartes, monde 3D peint,
 * accessoires dessinés en code (le kit Kenney n'est pas fourni), caméra glissée ou coupée, secousses, flash, flou de profondeur.
 * Pas de génération d'images ni de vidéo : image_prompt_en et motion_prompt_en sont des consignes de mise en scène pour Claude.
 */
export const ENGINE_CAPABILITIES = {
  skill: 'cartoon-3d-short',
  supported: [
    'objets et décors procéduraux 3D (formes simples, matériaux peints)',
    'personnages 2D originaux sur cartes (silhouette « bean », 14 expressions, marche)',
    'caméra : coupe franche, travelling lissé, zoom, changement d’échelle, secousse d’impact, flash blanc',
    'flèches, trajectoires et schémas animés dessinés en code (cartes d’effet ou géométrie)',
    'vue en coupe et vue éclatée procédurales (objet découpé ou pièces écartées)',
    'comparaison A/B en deux plans successifs ou écran partagé',
    'avant/après dans le même décor',
    'un chiffre clé ou un mot-clé court (4 mots au plus) à l’écran, en surcouche (décision du propriétaire, 2026-12-12)'
  ],
  unsupported: [
    'image-to-video et génération d’images (aucun générateur branché)',
    'photos, archives ou vidéos réelles',
    'visage ou voix d’une personne réelle',
    'logos, marques, personnages existants',
    'phrase ou texte long à l’écran (le Skill n’en met pas)',
    'synchronisation labiale'
  ],
  minShotSeconds: 1,
  maxShotSeconds: 6,
  maxOnScreenWords: 4,
  durationRange: [45, 75] as const
} as const

const UNSUPPORTED_PATTERNS: [RegExp, string][] = [
  [/image[- ]to[- ]video|img2vid|video generation|sora|runway|kling|veo\b/i, 'image-to-video non disponible : décrire un mouvement procédural'],
  [/\b(photo(graph)?|archive|stock|real) (footage|image|photo|video)\b|\bnewsreel\b|photorealistic/i, 'pas d’image réelle ni photoréaliste : rendu cartoon procédural'],
  [/\blogo\b|trademark|brand(ed)?\b/i, 'pas de logo ni de marque'],
  [/lip[- ]?sync/i, 'pas de synchronisation labiale']
]

/** Validation complète : structure, chronologie, assets, sources, statut, qualité, adéquation au moteur. */
export function checkStoryboard(sb: Storyboard): StoryboardIssue[] {
  const out: StoryboardIssue[] = []
  const push = (code: StoryboardIssue['code'], severity: StoryboardIssue['severity'], shot: string | null, message: string) => out.push({ code, severity, shot, message })

  // Chronologie : départ à 0, ni trou ni chevauchement, fin exacte.
  const ids = new Set<string>()
  let t = 0
  for (const s of sb.shots) {
    if (ids.has(s.id)) push('chronologie', 'bloquant', s.id, `Identifiant de plan en double : ${s.id}.`)
    ids.add(s.id)
    if (Math.abs(s.start_s - t) > EPS) push('chronologie', 'bloquant', s.id, `${s.id} commence à ${s.start_s} s au lieu de ${t} s (${s.start_s > t ? 'trou' : 'chevauchement'}).`)
    if (s.end_s <= s.start_s) push('chronologie', 'bloquant', s.id, `${s.id} finit avant de commencer.`)
    const len = s.end_s - s.start_s
    if (len > 0 && (len < ENGINE_CAPABILITIES.minShotSeconds || len > ENGINE_CAPABILITIES.maxShotSeconds))
      push('moteur', 'conseil', s.id, `${s.id} dure ${len.toFixed(1)} s : vise ${ENGINE_CAPABILITIES.minShotSeconds} à ${ENGINE_CAPABILITIES.maxShotSeconds} s par plan.`)
    t = s.end_s
  }
  if (Math.abs(t - sb.duration_s) > EPS) push('chronologie', 'bloquant', null, `Le dernier plan finit à ${t} s, la durée annoncée est ${sb.duration_s} s.`)

  // Assets : identifiants uniques et référencés.
  const assetIds = new Set<string>()
  for (const a of sb.assets) {
    if (assetIds.has(a.id)) push('asset', 'bloquant', null, `Asset en double : ${a.id}.`)
    assetIds.add(a.id)
  }
  for (const s of sb.shots) for (const a of s.asset_ids) if (!assetIds.has(a)) push('asset', 'bloquant', s.id, `${s.id} utilise l’asset inconnu « ${a} ».`)

  // Sources : un fait vérifié cite au moins une URL consultée ; un fait à vérifier impose needs_review.
  if (!sb.claims.length) push('source', 'bloquant', null, 'Aucune affirmation listée : un sujet factuel sans source ne passe pas en production.')
  for (const c of sb.claims) {
    if (c.source_urls.some((u) => !isUrl(u))) push('source', 'bloquant', null, `URL invalide pour « ${c.statement.slice(0, 80)} ».`)
    if (c.status === 'verified' && !c.source_urls.length) push('source', 'bloquant', null, `« ${c.statement.slice(0, 80)} » est marqué vérifié sans source.`)
  }
  const unverified = sb.claims.filter((c) => c.status === 'needs_verification')
  if (unverified.length && sb.status === 'ready') push('statut', 'bloquant', null, `${unverified.length} affirmation(s) à vérifier : le statut doit être needs_review.`)
  if (!sb.claims.some((c) => c.status === 'verified')) push('source', 'bloquant', null, 'Aucune affirmation vérifiée avec source.')

  // Statut et raisons.
  if (sb.status === 'ready' && sb.review_reasons.length) push('statut', 'bloquant', null, 'Statut ready alors que review_reasons n’est pas vide.')
  if (sb.status === 'needs_review' && !sb.review_reasons.length) push('statut', 'conseil', null, 'needs_review sans raison : remplir review_reasons.')
  const low = GATED_SCORES.filter((k) => sb.quality_scores[k] < 7)
  if (low.length && sb.status === 'ready') push('qualite', 'bloquant', null, `Scores sous 7/10 (${low.join(', ')}) : corriger ou passer en needs_review.`)

  // Durée parlée : 2 à 2,6 mots/s en français (125-145 mots pour 60 s).
  const spoken = sb.shots.reduce((n, s) => n + words(s.spoken_text), 0)
  const wps = spoken / sb.duration_s
  if (wps < 1.7 || wps > 2.9) push('duree', 'conseil', null, `${spoken} mots pour ${sb.duration_s} s (${wps.toFixed(2)} mots/s) : vise 2,1 à 2,4 mots/s et chronomètre la voix réelle.`)
  if (sb.mode === 'rewards_candidate' && sb.duration_s < 65) push('duree', 'conseil', null, 'Candidat Creator Rewards sous 65 s.')

  // Accroche : l'accroche choisie est dite dans les 3 premières secondes.
  const hook = cleanSpeech(sb.hook_options[sb.chosen_hook_index] ?? '').toLowerCase()
  const opening = cleanSpeech(sb.shots.filter((s) => s.start_s < 3).map((s) => s.spoken_text).join(' ')).toLowerCase()
  if (hook && !opening.includes(hook.slice(0, Math.min(25, hook.length)))) push('hook', 'conseil', sb.shots[0]!.id, 'L’accroche choisie n’est pas dite dans les 3 premières secondes.')

  // Moteur : ce que le Skill complet ne sait pas faire.
  for (const s of sb.shots) {
    // Les négations (« no logo », « without photos ») ne sont pas des demandes.
    const prompts = `${s.image_prompt_en} ${s.motion_prompt_en}`.replace(/\b(no|without|avoid|not|never)\s+[\w-]+(\s+[\w-]+)?/gi, '')
    for (const [re, why] of UNSUPPORTED_PATTERNS) if (re.test(prompts)) push('moteur', 'conseil', s.id, `${s.id} : ${why}.`)
    if (words(s.on_screen_text) > ENGINE_CAPABILITIES.maxOnScreenWords) push('moteur', 'conseil', s.id, `${s.id} : ${words(s.on_screen_text)} mots à l’écran, ${ENGINE_CAPABILITIES.maxOnScreenWords} au plus.`)
  }
  return out
}

export type StoryboardParse =
  | { ok: true; storyboard: Storyboard; issues: StoryboardIssue[]; blocking: boolean }
  | { ok: false; errors: string[] }

/** Lecture tolérante aux erreurs : retourne des messages en français au lieu de lever. */
export function parseStoryboard(raw: unknown): StoryboardParse {
  const r = StoryboardSchema.safeParse(raw)
  if (!r.success) return { ok: false, errors: r.error.issues.slice(0, 12).map((i) => `${i.path.join('.') || 'racine'} : ${i.message}`) }
  const issues = checkStoryboard(r.data)
  const blocking = r.data.status !== 'ready' || issues.some((i) => i.severity === 'bloquant')
  return { ok: true, storyboard: r.data, issues, blocking }
}

/** Reconnaît un storyboard de ce scripteur (pour la reprise d'un script.json écrit à la main ou par Claude Code). */
export const isStoryboard = (raw: unknown): boolean => typeof raw === 'object' && raw !== null && (raw as { scriptwriter_id?: unknown }).scriptwriter_id === EDUCATIONAL_REVEAL_ID

function beatAt(i: number, start: number, duration: number, last: boolean): Beat {
  if (i === 0) return 'hook'
  if (last) return 'chute'
  return start < duration * 0.17 ? 'relance' : 'corps'
}

const CLAIM_LABEL: Record<Storyboard['claims'][number]['status'], string> = {
  verified: 'Vérifié',
  needs_verification: 'À vérifier',
  hypothetical: 'Hypothèse',
  fiction: 'Fiction'
}

/** Plan du storyboard → consigne visuelle StudioFlow (600 caractères au plus, le plus utile d'abord). */
function visualOf(group: StoryShot[]): string {
  const parts = group.map((s) => {
    const bits = [`${s.id} (${s.start_s}–${s.end_s} s) : ${s.visual_action}`, `caméra : ${s.camera}`]
    if (s.on_screen_text.trim()) bits.push(`texte à l’écran : « ${s.on_screen_text.trim()} »`)
    if (s.transition.trim()) bits.push(`transition : ${s.transition}`)
    return bits.join(' ; ')
  })
  const text = parts.join(' | ')
  return text.length <= 600 ? text : `${text.slice(0, 597)}…`
}

export interface ConvertedScript {
  title: string
  sentences: string[]
  shots: Shot[]
  extras: WriterExtras
}

/**
 * Conversion vers le format commun des scripteurs : une phrase par plan parlé ; un plan muet rejoint
 * la phrase précédente (ou suivante au début). Les affirmations deviennent des notes de vérification,
 * et un storyboard bloqué arrive avec un avis « non validé » : la voix et le Skill ne partent pas sans choix explicite.
 */
export function storyboardToScript(sb: Storyboard, issues: StoryboardIssue[] = checkStoryboard(sb)): ConvertedScript {
  const groups: StoryShot[][] = []
  let pending: StoryShot[] = []
  for (const s of sb.shots) {
    if (s.spoken_text.trim()) {
      groups.push([...pending, s])
      pending = []
    } else if (groups.length) groups.at(-1)!.push(s)
    else pending.push(s)
  }
  if (pending.length) groups.push(pending)
  const spokenGroups = groups.filter((g) => g.some((s) => s.spoken_text.trim()))
  const sentences: string[] = []
  const shots: Shot[] = []
  spokenGroups.forEach((g, i) => {
    const voice = g.map((s) => s.spoken_text.trim()).filter(Boolean).join(' ').slice(0, 600)
    const text = cleanSpeech(voice).slice(0, 400)
    sentences.push(text)
    shots.push({ text, beat: beatAt(i, g[0]!.start_s, sb.duration_s, i === spokenGroups.length - 1), voice, visual: visualOf(g), stage: null })
  })
  const blocking = issues.filter((i) => i.severity === 'bloquant')
  const reasons = [...sb.review_reasons, ...blocking.map((i) => i.message)].slice(0, 20).map((x) => x.slice(0, 400))
  const scores = Object.values(sb.quality_scores)
  const mean = Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
  const approved = sb.status === 'ready' && blocking.length === 0
  const extras: WriterExtras = {
    hooks: sb.hook_options.map((h) => cleanSpeech(h).slice(0, 300)).filter(Boolean).slice(0, 5),
    caption: sb.caption.slice(0, 2200),
    factNotes: sb.claims.slice(0, 20).map((c) => `[${CLAIM_LABEL[c.status]}] ${c.statement}${c.source_urls.length ? ` — ${c.source_urls.join(' ; ')}` : ''}`.slice(0, 400)),
    hashtags: sb.hashtags.map((h) => h.replace(/^#/, '').trim()).filter((h) => /^[\p{L}\p{N}_]{2,40}$/u.test(h)).slice(0, 5),
    series: null,
    nextParts: [],
    review: { approved, mean, rounds: 1, reasons, report: null }
  }
  return { title: sb.title.trim().slice(0, 120) || 'Sans titre', sentences, shots, extras }
}

/** Les rôles connus du format commun (pour les tests et l'interface). */
export const STORYBOARD_BEATS: readonly Beat[] = BEATS
