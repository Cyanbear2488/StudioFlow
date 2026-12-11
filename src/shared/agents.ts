import { z } from 'zod'
import type { StepId, StepStatus } from './production'

/**
 * Rôles décrits dans AGENTS.md. Un rôle n'est pas une session Claude : il peut être assuré par un contrôle
 * déterministe, par Claude de façon ciblée, ou rester inactif. L'écran Agents dit lequel, sans enjoliver.
 */
export type AgentRole = 'director' | 'researcher' | 'writer' | 'critic' | 'producer' | 'reviewer' | 'publisher'

export interface AgentDefinition {
  role: AgentRole
  name: string
  mission: string
  /** Qui l'assure réellement aujourd'hui dans StudioFlow. */
  performedBy: string
  /** Étapes de production dont ce rôle produit les livrables. */
  steps: StepId[]
  active: boolean
}

export const AGENTS: AgentDefinition[] = [
  {
    role: 'director',
    name: 'Director',
    mission: 'Planifier les étapes de la vidéo et les validations requises.',
    performedBy: 'Planificateur local : ordre fixe Texte → Voix → Scènes → Montage → Vérification → Export, reprise après arrêt.',
    steps: [],
    active: true
  },
  {
    role: 'researcher',
    name: 'Researcher',
    mission: 'Proposer un angle, les sources consultées et les incertitudes.',
    performedBy: 'Inactif : aucune recherche n’est faite. Le texte part de ton idée seule.',
    steps: [],
    active: false
  },
  {
    role: 'writer',
    name: 'Writer',
    mission: 'Écrire le script découpé, avec accroche et conclusion.',
    performedBy: 'Claude Code (transfert manuel ou lancement automatique autorisé) ou toi.',
    steps: ['script'],
    active: true
  },
  {
    role: 'critic',
    name: 'Critic',
    mission: 'Signaler contradictions, répétitions et corrections ciblées du script.',
    performedBy: 'Inactif : la relecture passe par « Demander à Claude » dans les versions.',
    steps: [],
    active: false
  },
  {
    role: 'producer',
    name: 'Producer',
    mission: 'Fabriquer voix, scènes, fichiers source et rendu.',
    performedBy: 'ElevenLabs (voix, après ton accord), style Essentiel ou page de scène écrite par Claude, FFmpeg.',
    steps: ['voice', 'scenes', 'render'],
    active: true
  },
  {
    role: 'reviewer',
    name: 'Reviewer',
    mission: 'Contrôler le MP4 : format, durée, flux, décodage, écran noir, texte coupé. Corriger au plus deux fois.',
    performedBy: 'Contrôles déterministes (ffprobe, décodage complet, analyse d’images, mesure du texte).',
    steps: ['check'],
    active: true
  },
  {
    role: 'publisher',
    name: 'Publisher',
    mission: 'Préparer métadonnées et reçus par plateforme autorisée.',
    performedBy: 'Export local uniquement : la publication est désactivée, aucun compte n’est connecté.',
    steps: ['export'],
    active: true
  }
]

export const STEP_ROLE: Record<StepId, AgentRole> = {
  script: 'writer',
  voice: 'producer',
  scenes: 'producer',
  render: 'producer',
  check: 'reviewer',
  export: 'publisher'
}

export const AgentJournalEntrySchema = z.object({
  at: z.string(),
  role: z.enum(['director', 'researcher', 'writer', 'critic', 'producer', 'reviewer', 'publisher']),
  step: z.enum(['script', 'voice', 'scenes', 'render', 'check', 'export']).nullable(),
  kind: z.enum(['deliverable', 'correction', 'decision', 'failure']),
  summary: z.string().max(4000),
  files: z.array(z.string()).max(200).default([]),
  knownCost: z.object({ provider: z.string(), units: z.number(), unit: z.string() }).nullable().default(null),
  reused: z.boolean().default(false)
})
export type AgentJournalEntry = z.infer<typeof AgentJournalEntrySchema>

export interface VideoAgentReport {
  videoId: string
  title: string
  version: number
  status: string
  steps: StepStatus[]
  entries: AgentJournalEntry[]
}
