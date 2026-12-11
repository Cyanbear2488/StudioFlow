import { z } from 'zod'
import { cleanSpeech, expressive, voiceModel } from './emotions'
import { StageSchema } from './storyboard'

/**
 * Scripteurs : profils d'écriture par niche (méthode, structure, voix, rendu visuel).
 * Un profil est un fichier Markdown avec un en-tête « clé: valeur » entre deux lignes « --- ».
 * Les profils intégrés sont livrés avec StudioFlow ; les profils personnels vivent dans
 * <dossier de données>/scripteurs/*.md et peuvent être modifiés dans n'importe quel éditeur.
 */

export const BEATS = ['hook', 'relance', 'corps', 'chute', 'boucle'] as const
export type Beat = (typeof BEATS)[number]

export const BEAT_LABELS: Record<Beat, string> = {
  hook: 'Hook',
  relance: 'Relance',
  corps: 'Corps',
  chute: 'Chute',
  boucle: 'Boucle'
}

export const SceneFormatSchema = z.enum(['short', 'libre'])
export type SceneFormat = z.infer<typeof SceneFormatSchema>

const writerId = z.string().regex(/^[a-z0-9-]{2,60}$/, 'Identifiant de scripteur invalide (minuscules, chiffres, tirets).')

export const WriterProfileSchema = z.object({
  id: writerId,
  name: z.string().trim().min(1).max(80),
  niche: z.string().trim().max(200).default(''),
  description: z.string().trim().max(400).default(''),
  /** Durée visée par défaut et bornes acceptées (secondes). */
  defaultSeconds: z.number().int().min(10).max(120).default(30),
  minSeconds: z.number().int().min(5).max(120).default(15),
  maxSeconds: z.number().int().min(10).max(180).default(60),
  /** Débit de référence pour estimer la longueur du texte. */
  wordsPerSecond: z.number().min(1).max(5).default(2.5),
  /** Un nouveau plan toutes les N secondes (consigne donnée à la page de scène en format short). */
  shotSeconds: z.number().min(0.5).max(10).default(1.5),
  /** Balises d'émotion ElevenLabs entre crochets (eleven_v3 uniquement). */
  voiceTags: z.boolean().default(false),
  /** Modèle ElevenLabs conseillé ; null = celui de la vidéo ou le défaut de StudioFlow. */
  voiceModel: z.string().max(80).nullable().default(null),
  sceneFormat: SceneFormatSchema.default('libre'),
  /** Recette de rétention par défaut (src/shared/recipe.ts) : « recette: non » pour la couper, ou ajuster ses valeurs. */
  recette: z.boolean().default(true),
  hookMaxWords: z.number().int().min(4).max(30).nullable().default(null),
  reversalAt: z.number().min(0.3).max(0.9).nullable().default(null),
  /** Méthode d'écriture (corps du fichier, avant « ## Style visuel »). */
  method: z.string().trim().min(20).max(20_000),
  /** Guide visuel : permet le rendu par Claude sans Skill installé (section « ## Style visuel »). */
  visualGuide: z.string().trim().max(20_000).nullable().default(null)
})
export type WriterProfile = z.infer<typeof WriterProfileSchema>

export interface WriterInfo extends WriterProfile {
  builtin: boolean
  /** Fichier du profil personnel (null pour un profil intégré). */
  file: string | null
  /** Vrai si un profil personnel remplace un profil intégré du même identifiant. */
  overridesBuiltin: boolean
}

export const DEFAULT_WRITER_ID = 'recit'

/** Détail d'une phrase : rôle dans la structure, texte dit (avec balises) et ce qu'on voit. */
export const ShotSchema = z.object({
  text: z.string().trim().min(1).max(400),
  beat: z.enum(BEATS).catch('corps'),
  voice: z.string().trim().min(1).max(600),
  visual: z.string().trim().max(600).default(''),
  /** Mise en scène proposée pour le moteur intégré (décor, caméra, action, objet, effet). */
  stage: StageSchema.nullable().default(null)
})
export type Shot = z.infer<typeof ShotSchema>

/** Livrables annexes d'un scripteur : variantes de hook, légende de publication, vérification des chiffres. */
export const WriterExtrasSchema = z.object({
  hooks: z.array(z.string().trim().min(1).max(300)).max(5).default([]),
  caption: z.string().trim().max(2200).default(''),
  factNotes: z.array(z.string().trim().min(1).max(400)).max(20).default([]),
  /** Hashtags proposés par le scénariste (sans #, 5 au plus). */
  hashtags: z.array(z.string().trim().regex(/^[\p{L}\p{N}_]{2,40}$/u)).max(5).default([]),
  /** Série : partie et grandes lignes des 3 parties suivantes (écrites avant de publier la première). */
  series: z.object({ name: z.string().trim().min(1).max(80), part: z.number().int().min(1).max(99) }).nullable().default(null),
  nextParts: z.array(z.string().trim().min(1).max(300)).max(3).default([]),
  /** Verdict de l'agent critique (résumé gardé avec la vidéo ; rapport complet dans le dossier de travail). */
  review: z
    .object({ approved: z.boolean(), mean: z.number().min(0).max(10), rounds: z.number().int().min(1).max(5), reasons: z.array(z.string().max(400)).max(20), report: z.string().max(500).nullable().default(null) })
    .nullable()
    .default(null)
})
export type ReviewSummary = NonNullable<z.infer<typeof WriterExtrasSchema>['review']>
export type WriterExtras = z.infer<typeof WriterExtrasSchema>

const norm = (s: string) => cleanSpeech(s).replace(/[\s\u00a0]+/g, ' ').trim().toLowerCase()

/**
 * Détails encore valables pour un texte donné : une phrase modifiée (révision manuelle) perd son détail,
 * les autres le gardent, même si seule une balise d'émotion a changé. Toujours de la même longueur que le texte.
 */
export function alignShots(script: string[], shots: readonly (Shot | null)[] | null | undefined): (Shot | null)[] {
  return script.map((text, i) => {
    const s = shots?.[i]
    return s && norm(s.text) === norm(text) ? s : null
  })
}

/**
 * Narration à placer dans le script : la version balisée du scripteur quand elle dit les mêmes mots
 * que la phrase, sinon la phrase. Les balises vivent ensuite dans le script (source unique, éditable).
 */
export function narrationFromShots(sentences: string[], shots: readonly (Shot | null)[] | null | undefined): string[] {
  return sentences.map((text, i) => {
    const v = shots?.[i]?.voice
    return v && v !== text && norm(v) === norm(text) && v.length <= 400 ? v : text
  })
}

/** Lecture d'un profil Markdown à en-tête simple. Lève une erreur lisible si le profil est invalide. */
export function parseWriterMarkdown(source: string, fallbackId?: string): WriterProfile {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text)
  if (!m) throw new Error('En-tête « --- » manquant en début de fichier.')
  const head: Record<string, unknown> = {}
  for (const line of m[1]!.split('\n')) {
    const kv = /^\s*([A-Za-z][\w]*)\s*:\s*(.*?)\s*$/.exec(line)
    if (!kv) continue
    const [, key, raw] = kv as unknown as [string, string, string]
    const v = raw.replace(/^["'](.*)["']$/, '$1')
    if (/^(true|false|oui|non)$/i.test(v)) head[key] = /^(true|oui)$/i.test(v)
    else if (/^-?\d+(\.\d+)?$/.test(v)) head[key] = Number(v)
    else if (/^(null|aucun)$/i.test(v)) head[key] = null
    else head[key] = v
  }
  const body = m[2]!
  const split = /^##\s+Style visuel\s*$/im.exec(body)
  const method = (split ? body.slice(0, split.index) : body).trim()
  const visualGuide = split ? body.slice(split.index + split[0].length).trim() || null : null
  return WriterProfileSchema.parse({ id: fallbackId, ...head, method, visualGuide })
}

/** Écriture inverse (copie personnelle d'un profil). */
export function writerToMarkdown(p: WriterProfile): string {
  const head = [
    `id: ${p.id}`,
    `name: ${p.name}`,
    `niche: ${p.niche}`,
    `description: ${p.description}`,
    `defaultSeconds: ${p.defaultSeconds}`,
    `minSeconds: ${p.minSeconds}`,
    `maxSeconds: ${p.maxSeconds}`,
    `wordsPerSecond: ${p.wordsPerSecond}`,
    `shotSeconds: ${p.shotSeconds}`,
    `voiceTags: ${p.voiceTags}`,
    `voiceModel: ${p.voiceModel ?? 'null'}`,
    `sceneFormat: ${p.sceneFormat}`,
    `recette: ${p.recette}`,
    ...(p.hookMaxWords !== null ? [`hookMaxWords: ${p.hookMaxWords}`] : []),
    ...(p.reversalAt !== null ? [`reversalAt: ${p.reversalAt}`] : [])
  ]
  return `---\n${head.join('\n')}\n---\n\n${p.method}\n${p.visualGuide ? `\n## Style visuel\n\n${p.visualGuide}\n` : ''}`
}

/**
 * Texte réellement envoyé à ElevenLabs et modèle utilisé : le script tel quel (balises comprises).
 * Une balise reconnue impose eleven_v3 ; jamais de modèle qui la prononcerait.
 */
export function voiceInput(script: string[], modelId: string | null): { spoken: string[]; modelId: string | null; tagged: boolean } {
  const tagged = expressive(script)
  return { spoken: script, modelId: voiceModel(script, modelId), tagged }
}

/** Caractères facturés : texte envoyé (balises comprises), phrases jointes par une espace. */
export const billableCharacters = (script: string[]) => script.join(' ').length
