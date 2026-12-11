import { z } from 'zod'

/** Écrans que l'assistant peut proposer d'ouvrir (liste fermée). */
export const ASSISTANT_VIEWS = ['home', 'ideas', 'new', 'library', 'agents', 'calendar', 'stats', 'channels', 'skills', 'settings'] as const
export type AssistantView = (typeof ASSISTANT_VIEWS)[number]

export const ASSISTANT_VIEW_LABELS: Record<AssistantView, string> = {
  home: 'Accueil',
  ideas: 'Idées',
  new: 'Nouvelle vidéo',
  library: 'Bibliothèque',
  agents: 'Agents',
  calendar: 'Calendrier',
  stats: 'Statistiques',
  channels: 'Chaînes',
  skills: 'Skills',
  settings: 'Réglages'
}

export type AssistantAction = { type: 'note_idea'; topic: string } | { type: 'open_view'; view: AssistantView }

export interface AssistantReply {
  answer: string
  actions: AssistantAction[]
}

export interface IdeaSuggestion {
  topic: string
  why: string
}

const channelId = z.string().regex(/^[a-z0-9-]{8,64}$/)
export const SuggestIdeasSchema = z.object({ channelId, hint: z.string().trim().max(300).default('') })
export type SuggestIdeasInput = z.input<typeof SuggestIdeasSchema>
export const AssistantAskSchema = z.object({ channelId, request: z.string().trim().min(3, 'Écris ta demande (3 caractères minimum).').max(600) })
export type AssistantAskInput = z.input<typeof AssistantAskSchema>
