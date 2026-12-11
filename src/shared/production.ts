import { cleanSpeech } from './emotions'
import { z } from 'zod'
import { ShotSchema, WriterExtrasSchema } from './writers'

export const STEPS = ['script', 'voice', 'scenes', 'render', 'check', 'export'] as const
export type StepId = (typeof STEPS)[number]

export const STEP_LABELS: Record<StepId, string> = {
  script: 'Texte',
  voice: 'Voix',
  scenes: 'Scènes',
  render: 'Montage',
  check: 'Vérification',
  export: 'Export'
}

export type JobState = 'queued' | 'running' | 'waiting_user' | 'waiting_quota' | 'paused' | 'failed' | 'completed' | 'cancelled'

export const JOB_STATE_LABELS: Record<JobState, string> = {
  queued: 'En attente',
  running: 'En cours',
  waiting_user: 'Action requise',
  waiting_quota: 'Quota atteint',
  paused: 'En pause',
  failed: 'Échec',
  completed: 'Terminé',
  cancelled: 'Annulé'
}

export type VideoStatus = 'draft' | 'producing' | 'waiting_user' | 'ready' | 'failed' | 'cancelled'

export const VIDEO_STATUS_LABELS: Record<VideoStatus, string> = {
  draft: 'Brouillon',
  producing: 'En production',
  waiting_user: 'Action requise',
  ready: 'Prête',
  failed: 'Échec',
  cancelled: 'Annulée'
}

export const VoiceModeSchema = z.enum(['silent', 'elevenlabs'])
export type VoiceMode = z.infer<typeof VoiceModeSchema>

/**
 * Moteur de rendu des scènes, choisi explicitement (version 1, 2026-12-11).
 * - essentiel : page intégrée, sans Claude ni dépendance.
 * - page-claude : page animée écrite par Claude d'après le STYLE.md d'un Skill ou le guide visuel du scripteur.
 * - scene-3d : moteur intégré Remotion + Three.js, mise en scène propre à l'histoire (storyboard).
 * - guide : MP4 muet produit hors de StudioFlow avec le Skill puis vérifié (fichier guidé).
 * - natif : adaptateur dédié à un Skill (cartoon-3d-short) : atelier Remotion + brief, Claude Code exécute le Skill.
 * Les vidéos antérieures (booléens cinema / guidedRender) sont lues sans réécriture de la base : voir resolveEngine.
 */
export const ENGINES = ['essentiel', 'page-claude', 'scene-3d', 'guide', 'natif'] as const
export const EngineSchema = z.enum(ENGINES)
export type Engine = z.infer<typeof EngineSchema>
export const ENGINE_VERSION = 1
/**
 * Moteurs maison figés (vision 0.3.1 : StudioFlow orchestre les Skills, il ne fabrique pas ses propres rendus).
 * Ils restent lisibles et relançables pour les vidéos existantes, mais ne sont plus proposés par défaut.
 */
export const FROZEN_ENGINES: readonly Engine[] = ['scene-3d', 'page-claude']

export const ENGINE_LABELS: Record<Engine, string> = {
  essentiel: 'Essentiel (aperçu technique)',
  'page-claude': 'Page animée par Claude (figé)',
  'scene-3d': 'Scène 3D intégrée (figée)',
  guide: 'Fichier guidé (tu lances le Skill toi-même)',
  natif: 'Skill complet (Claude Code exécute le Skill)'
}

/** Moteur d'une vidéo, y compris pour les vidéos enregistrées avant le choix explicite. */
export function resolveEngine(s: { engine?: Engine | null; skillId?: string | null; cinema?: boolean; guidedRender?: boolean }): Engine {
  if (s.engine) return s.engine
  if (s.skillId) return s.guidedRender ? 'guide' : 'page-claude'
  return s.cinema ? 'scene-3d' : 'essentiel'
}

export const VideoSettingsSchema = z.object({
  styleId: z.literal('essentiel').default('essentiel'),
  voiceMode: VoiceModeSchema.default('silent'),
  voiceId: z.string().max(120).nullable().default(null),
  voiceName: z.string().max(200).nullable().default(null),
  modelId: z.string().max(120).nullable().default(null),
  language: z.string().max(8).default('fr'),
  /** Skill et style (version épinglée) : guident l'écriture et, si Claude est autorisé, le rendu natif des scènes. */
  skillId: z.string().max(140).nullable().default(null),
  /** Moteur choisi ; absent sur les vidéos antérieures (déduit par resolveEngine). */
  engine: EngineSchema.optional(),
  engineVersion: z.number().int().min(1).optional(),
  /** Moteur natif : accord explicite pour que StudioFlow lance lui-même Claude Code sur le Skill (abonnement, long). */
  autoSkillRun: z.boolean().optional(),
  /** Niche de la vidéo (codes narratifs), copiée de la chaîne si absente. */
  nicheId: z.string().max(40).nullable().optional(),
  /** Anciens indicateurs (0.3), conservés en lecture et tenus cohérents avec engine. */
  cinema: z.boolean().optional(),
  guidedRender: z.boolean().optional(),
  skillStyleId: z.string().max(120).nullable().default(null),
  fps: z.literal(30).default(30),
  /** Scripteur qui a écrit le texte (copie au moment de la création). */
  writerId: z.string().max(60).nullable().default(null),
  /** Découpage détaillé par phrase (rôle, voix balisée, plans) ; une phrase modifiée perd son détail. */
  shots: z.array(ShotSchema.nullable()).max(40).nullable().default(null),
  /** Variantes de hook, légende, vérification des chiffres : exportées avec la vidéo. */
  extras: WriterExtrasSchema.nullable().default(null)
})
export type VideoSettings = z.infer<typeof VideoSettingsSchema>

const sentence = z.string().trim().min(1).max(400).refine(s => cleanSpeech(s).length > 0, 'Ajoute du texte après la balise.')
export const ScriptSchema = z.array(sentence).min(1, 'Le texte doit contenir au moins une phrase.').max(40, 'Le texte est limité à 40 phrases.')

const id = z.string().regex(/^[a-z0-9-]{8,64}$/)

export const VideoCreateSchema = z.object({
  channelId: id,
  ideaId: id.nullable().default(null),
  title: z.string().trim().min(1, 'Donne un titre à la vidéo.').max(120),
  script: ScriptSchema,
  settings: VideoSettingsSchema.partial().default({}),
  /** Le propriétaire lance malgré un script refusé par l'agent critique (choix explicite, gardé dans le journal). */
  overrideReview: z.boolean().default(false)
})
export type VideoCreateInput = z.input<typeof VideoCreateSchema>

export const VideoReviseSchema = z.object({
  id,
  script: ScriptSchema,
  /** Détails proposés par Claude pour le nouveau texte ; absent : ceux du parent, pour les phrases inchangées. */
  shots: z.array(ShotSchema.nullable()).max(40).nullable().optional(),
  changeNote: z.string().trim().max(300).default('')
})
export type VideoReviseInput = z.input<typeof VideoReviseSchema>

export const VideoRefSchema = z.object({ id })
export const VideoListSchema = z.object({ channelId: id })

export interface StepStatus {
  step: StepId
  state: JobState
  attempt: number
  message: string
  reused: boolean
  updatedAt: string
}

export interface VideoOutputs {
  folder: string
  exportFolder: string | null
  mp4: string | null
  thumbnail: string | null
  audio: string | null
}

export interface Video {
  id: string
  channelId: string
  ideaId: string | null
  version: number
  parentId: string | null
  /** Identifiant de la première version : regroupe toutes les versions. */
  rootId: string
  title: string
  status: VideoStatus
  script: string[]
  changeNote: string
  settings: VideoSettings
  steps: StepStatus[]
  outputs: VideoOutputs
  createdAt: string
  updatedAt: string
}

/** Résultat structuré commun à chaque étape (AGENTS.md › Coordination). */
export interface StepReport {
  status: 'completed' | 'waiting_user' | 'failed'
  files: string[]
  observations: string[]
  knownCost: { provider: string; units: number; unit: string } | null
  reused: boolean
  next: string
}

export function mediaUrl(path: string): string {
  return `studioflow-media://local/${encodeURIComponent(path)}`
}

export interface RevisionPlan {
  redo: StepId[]
  reuse: StepId[]
  billableCharacters: number
}

export interface VoiceInfo {
  id: string
  name: string
  labels: Record<string, string>
  previewUrl: string | null
  category: string | null
  /** Vrai si le compte est gratuit et que la voix vient de la bibliothèque : l'API la refuse (402). */
  requiresPaidPlan: boolean
}

export interface Quota {
  used: number
  limit: number
  resetAt: string | null
}

export interface VoiceStatus {
  encryptionAvailable: boolean
  hasKey: boolean
}

/** Découpe un texte libre en phrases (une ligne = une phrase, sinon ponctuation forte). */
export function splitScript(text: string): string[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const out: string[] = []
  for (const line of lines) {
    // Fin de phrase : . ! ? ou … suivis d'une majuscule, d'une balise ou de la fin de ligne.
    // « 80 000 tonnes… et c'est » reste une seule phrase (pause dite, pas une fin).
    const parts = line.split(/(?<=[.!?…]["»”)]*)\s+(?=[\p{Lu}«"\[(¿¡\d])/u).map((x) => x.trim()).filter(Boolean)
    for (const part of parts) {
      // Une balise seule (« [laughs] ») se rattache à la phrase précédente : jamais de phrase sans texte.
      if (!cleanSpeech(part) && out.length) out[out.length - 1] = `${out[out.length - 1]} ${part}`
      else out.push(part)
    }
  }
  // Balise seule en tête de script : rattachée à la phrase suivante.
  while (out.length > 1 && !cleanSpeech(out[0]!)) out.splice(0, 2, `${out[0]} ${out[1]}`)
  return out
}

/** Caractères facturés par ElevenLabs : phrases jointes par une espace. */
export const joinedText = (sentences: string[]) => sentences.join(' ')