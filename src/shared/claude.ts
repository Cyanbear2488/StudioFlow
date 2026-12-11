import { z } from 'zod'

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
  targetSeconds: z.number().int().min(10).max(120).default(45),
  skillId: z.string().max(120).nullable().default(null),
  styleId: z.string().max(120).nullable().default(null)
})
export type WriteScriptInput = z.input<typeof WriteScriptSchema>

/** Consigne libre du propriétaire sur une version existante (« Raccourcis la première phrase »). */
export const ReviseScriptSchema = z.object({
  videoId: z.string().regex(/^[a-z0-9-]{8,64}$/),
  instruction: z.string().trim().min(3, 'Décris la modification en quelques mots.').max(300)
})
export type ReviseScriptInput = z.input<typeof ReviseScriptSchema>

export type WriteScriptResult =
  | { mode: 'done'; title: string; sentences: string[] }
  | { mode: 'handoff'; dir: string; instructions: string; command: string }
