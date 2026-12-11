import { z } from 'zod'
import type { SkillProfile } from './skillProfile'

export interface SkillStyle {
  id: string
  name: string
  description: string
  /** Chemin relatif du guide de style (STYLE.md ou SKILL.md). */
  guide: string | null
  poster: string | null
}

/** Contrat interne (SKILLS_SYSTEM.md), rempli par inspection statique. */
export interface SkillManifest {
  name: string
  description: string
  source: string
  revision: string | null
  digest: string
  kind: 'plugin' | 'skill' | 'unknown'
  entry: string | null
  root: string
  files: number
  bytes: number
  licenses: string[]
  scripts: { shell: number; python: number; node: number }
  needs: string[]
  downloads: string[]
  styles: SkillStyle[]
  capabilities: { formats: string[]; externalVoice: 'unknown' | boolean; partialRender: 'unknown' | boolean; unattended: 'unknown' | boolean; verified: boolean }
}

export type SkillState = 'inspected' | 'approved' | 'blocked'

export const SKILL_STATE_LABELS: Record<SkillState, string> = { inspected: 'Inspecté', approved: 'Version par défaut', blocked: 'Bloqué' }

export interface Requirement {
  id: string
  label: string
  available: boolean
  help: string
}

export interface Skill {
  id: string
  slug: string
  state: SkillState
  manifest: SkillManifest
  dir: string
  importedAt: string
  /** « Configuration requise » si un outil manque ; jamais « Testé » sans essai réel. */
  readiness: 'ready' | 'setup_required'
  requirements: Requirement[]
}

export const SkillImportSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('folder'), path: z.string().min(3).max(1024) }),
  z.object({ kind: z.literal('zip'), path: z.string().min(3).max(1024) }),
  z.object({ kind: z.literal('github'), url: z.string().url().max(300) })
])
export type SkillImportInput = z.infer<typeof SkillImportSchema>

/** Analyse des capacités d'un Skill (lecture seule) et profil d'exécution proposé. */
export interface SkillAnalysis {
  name: string
  tech: { remotion: boolean; three: boolean; python: boolean; bash: boolean; ffmpeg: boolean; html: boolean }
  produces: { ownVoice: boolean; wantsWords: boolean; music: boolean; captions: boolean; englishOnly: boolean; resolution: string | null }
  /** Incompatibilités avec StudioFlow, chacune avec une solution qui garde le résultat attendu. */
  conflicts: { problem: string; solution: string; override: string | null }[]
  /** Profil utilisé aujourd'hui : personnel, livré avec StudioFlow ou générique. */
  profileOrigin: 'personnel' | 'livre' | 'generique'
  proposed: SkillProfile
}
