import { z } from 'zod'
import type { Shot, WriterExtras } from './writers'

export interface ClaudeInfo {
  installed: boolean
  version: string | null
  loggedIn: boolean
  authMethod: string | null
  plan: string | null
  unattendedEnabled: boolean
}

export const WriteScriptSchema = z.object({
  channelId: z.string().regex(/^[a-z0-9-]{8,64}$/),
  idea: z.string().trim().min(3, 'Décris ton idée en quelques mots.').max(500),
  targetSeconds: z.number().int().min(10).max(120).optional(),
  skillId: z.string().max(120).nullable().default(null),
  styleId: z.string().max(120).nullable().default(null),
  /** Scripteur choisi ; null = celui de la chaîne, sinon le récit simple. */
  writerId: z.string().max(60).nullable().default(null),
  /** Niche choisie ; null = celle de la chaîne. */
  nicheId: z.string().max(40).nullable().default(null),
  /** Épisode d'une série (fin suspendue, « la suite demain », 3 parties suivantes esquissées). */
  series: z.object({ name: z.string().trim().min(1).max(80), part: z.number().int().min(1).max(99) }).nullable().default(null)
})
export type WriteScriptInput = z.input<typeof WriteScriptSchema>

/** Consigne libre du propriétaire sur une version existante (« Raccourcis la première phrase »). */
export const ReviseScriptSchema = z.object({
  videoId: z.string().regex(/^[a-z0-9-]{8,64}$/),
  instruction: z.string().trim().min(3, 'Décris la modification en quelques mots.').max(300)
})
export type ReviseScriptInput = z.input<typeof ReviseScriptSchema>

/** Texte écrit par Claude, avec le découpage détaillé du scripteur s'il existe. */
export interface WrittenScript {
  title: string
  sentences: string[]
  shots: Shot[] | null
  extras: WriterExtras | null
}

export type WriteScriptResult =
  | ({ mode: 'done'; writerId: string | null; review: ScriptReview | null } & WrittenScript)
  | { mode: 'handoff'; writerId: string | null; dir: string; instructions: string; command: string }

/** Rapport de l'agent critique (scores sur 10 par critère, relectures successives). */
export interface ScriptReview {
  approved: boolean
  /** Appels Claude faits pour ce script (écritures + critiques). */
  calls: number
  rounds: {
    round: number
    scores: Record<string, number>
    mean: number
    ok: boolean
    reasons: string[]
    summary: string
    bestHook: number
    bestHookWhy: string
    corrections: string[]
    factRisks: string[]
    issues: { code: string; severity: 'bloquant' | 'conseil'; message: string; sentence: number | null }[]
  }[]
}
