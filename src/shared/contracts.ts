import { z } from 'zod'

const id = z.string().regex(/^[a-z0-9-]{8,64}$/, 'Identifiant invalide')
const text = (max: number) => z.string().trim().max(max)

export const ChannelSettingsSchema = z.object({
  audience: text(300).default(''),
  tone: text(300).default(''),
  characters: text(2000).default(''),
  rules: text(4000).default(''),
  excludedTopics: z.array(text(200)).max(100).default([]),
  skillId: z.string().max(120).nullable().default(null),
  styleId: z.string().max(120).nullable().default(null),
  voiceId: z.string().max(120).nullable().default(null),
  /** Scripteur par défaut de la chaîne (méthode de sa niche). */
  writerId: z.string().max(60).nullable().default(null),
  /** Niche de la chaîne (codes narratifs), indépendante du scripteur, de la voix et du Skill. */
  nicheId: z.string().max(40).nullable().default(null),
  /** Tendances : pays Google Trends (ex. FR), null = source coupée. */
  trendsGeo: z.string().regex(/^[A-Z]{2}$/).nullable().default(null),
  /** Dossier du corpus Viral Hunter (vidéos concurrentes), null = source coupée. */
  hunterFolder: z.string().max(400).nullable().default(null),
  /** Durée visée par défaut pour cette chaîne (s), null = celle du scripteur. TikTok Creator Rewards : plus d'une minute. */
  targetSeconds: z.number().int().min(10).max(120).nullable().default(null)
})
export type ChannelSettings = z.infer<typeof ChannelSettingsSchema>

export const LANGUAGES = { fr: 'Français', en: 'Anglais', es: 'Espagnol', de: 'Allemand', it: 'Italien' } as const
export type Language = keyof typeof LANGUAGES

export const ChannelInputSchema = z.object({
  name: text(80).min(1, 'Le nom de la chaîne est obligatoire'),
  language: z.enum(Object.keys(LANGUAGES) as [Language, ...Language[]]).default('fr'),
  timezone: z.string().min(1).max(64).default('Europe/Paris'),
  settings: ChannelSettingsSchema.default(ChannelSettingsSchema.parse({}))
})
export type ChannelInput = z.input<typeof ChannelInputSchema>

export interface Channel {
  id: string
  name: string
  language: Language
  timezone: string
  settings: ChannelSettings
  automationEnabled: boolean
  createdAt: string
  updatedAt: string
}

export const ChannelUpdateSchema = z.object({ id, patch: ChannelInputSchema.partial() })
export const ChannelRefSchema = z.object({ id })

export const IdeaStatusSchema = z.enum(['draft', 'in_production', 'done', 'archived'])
export type IdeaStatus = z.infer<typeof IdeaStatusSchema>

export const IdeaInputSchema = z.object({
  channelId: id,
  topic: text(500).min(3, 'Décris ton idée en quelques mots (3 caractères minimum)')
})
export type IdeaInput = z.input<typeof IdeaInputSchema>

export interface Idea {
  id: string
  channelId: string
  topic: string
  fingerprint: string
  status: IdeaStatus
  alreadyCovered: boolean
  createdAt: string
}

export const IdeaListSchema = z.object({ channelId: id })
export const IdeaSetStatusSchema = z.object({ id, status: z.enum(['draft', 'done', 'archived']) })
export type IdeaSetStatusInput = z.infer<typeof IdeaSetStatusSchema>

export interface AppState {
  version: string
  configured: boolean
  dataDir: string | null
  platform: string
}

export const InitializeSchema = z.object({
  dataDir: z.string().min(3).max(260)
})

export const OpenPathSchema = z.object({ path: z.string().min(1).max(1024) })

export interface ToolStatus {
  id: string
  label: string
  found: boolean
  version: string | null
  required: boolean
  detail: string
}

export interface EncoderStatus {
  id: 'h264_amf' | 'libx264'
  label: string
  tested: boolean
  works: boolean
  elapsedMs: number | null
  detail: string
}

export interface Diagnostics {
  checkedAt: string
  os: string
  ramGb: number
  cpu: string
  dataDir: string | null
  freeDiskGb: number | null
  tools: ToolStatus[]
  encoders: EncoderStatus[]
  selectedEncoder: EncoderStatus['id'] | null
}

export const RenderTestSchema = z.object({
  title: text(120).min(1),
  subtitle: text(300).default(''),
  seconds: z.number().min(1).max(15).default(4)
})
export type RenderTestInput = z.input<typeof RenderTestSchema>

export interface MediaCheck {
  label: string
  passed: boolean
  detail: string
  /** Conseil de contrôle qualité : signalé, sans bloquer l'export. */
  advisory?: boolean
}

export interface RenderTestResult {
  outputPath: string
  folder: string
  encoder: string
  width: number
  height: number
  durationS: number
  frames: number
  captureMs: number
  totalMs: number
  checks: MediaCheck[]
}
