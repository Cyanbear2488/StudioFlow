import { z } from 'zod'

/**
 * Autopilot de production, par chaîne. Désactivé par défaut. Il produit des vidéos dans la bibliothèque
 * locale ; il ne publie jamais (la publication est une autorisation distincte, non disponible).
 */

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Heure au format HH:MM')

export const AutopilotSettingsSchema = z.object({
  cinema: z.boolean().optional(),
  expressiveVoice: z.boolean().optional(),
  autoIdeas: z.boolean().optional(),
  cadence: z.enum(['daily', 'weekdays', 'weekly']).default('daily'),
  /** Jour pour la cadence hebdomadaire : 1 = lundi … 7 = dimanche. */
  weekday: z.number().int().min(1).max(7).default(1),
  times: z.array(time).min(1).max(4).default(['18:00']),
  voiceMode: z.enum(['silent', 'elevenlabs']).default('silent'),
  voiceId: z.string().max(120).nullable().default(null),
  voiceName: z.string().max(200).nullable().default(null),
  /** Plafond mensuel de caractères ElevenLabs que l'Autopilot peut engager seul. 0 = aucune synthèse payante. */
  monthlyCharacterBudget: z.number().int().min(0).max(1_000_000).default(0),
  /** Tentatives d'écriture du texte par créneau (réseau ou Claude indisponible). */
  maxAttempts: z.number().int().min(1).max(3).default(2),
  /** Un créneau manqué (PC en veille ou éteint) n'est rattrapé que dans ce délai ; au-delà il est sauté. */
  graceMinutes: z.number().int().min(5).max(240).default(30),
  targetSeconds: z.number().int().min(15).max(90).default(45)
})
export type AutopilotSettings = z.infer<typeof AutopilotSettingsSchema>

export const RUN_STATES = ['queued', 'writing', 'retry', 'reserved', 'started', 'waiting_user', 'failed', 'missed', 'stopped'] as const
export type RunState = (typeof RUN_STATES)[number]

export const RUN_STATE_LABELS: Record<RunState, string> = {
  queued: 'En attente',
  writing: 'Écriture du texte',
  retry: 'Nouvelle tentative prévue',
  reserved: 'Budget voix réservé',
  started: 'Vidéo lancée',
  waiting_user: 'Action requise',
  failed: 'Échec',
  missed: 'Créneau manqué (sauté)',
  stopped: 'Arrêté'
}

export interface AutopilotRun {
  id: string
  channelId: string
  slotLocal: string
  slotAt: string
  state: RunState
  attempts: number
  ideaId: string | null
  videoId: string | null
  characters: number
  message: string
  updatedAt: string
}

export interface AutopilotView {
  channelId: string
  enabled: boolean
  globallyPaused: boolean
  settings: AutopilotSettings
  timezone: string
  nextSlots: { local: string; at: string }[]
  budgetUsed: number
  runs: AutopilotRun[]
}

export const AutopilotSaveSchema = z.object({
  channelId: z.string().regex(/^[a-z0-9-]{8,64}$/),
  enabled: z.boolean(),
  settings: AutopilotSettingsSchema
})
export type AutopilotSaveInput = z.input<typeof AutopilotSaveSchema>

// ——— Créneaux dans le fuseau de la chaîne, sans bibliothèque externe ———

interface LocalParts {
  y: number
  m: number
  d: number
  h: number
  mi: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()
function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    formatters.set(tz, f)
  }
  return f
}

export function localParts(utcMs: number, tz: string): LocalParts {
  const p = Object.fromEntries(formatter(tz).formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]))
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour) % 24, mi: Number(p.minute) }
}

/** Décalage du fuseau à cet instant, en millisecondes. */
function offsetAt(utcMs: number, tz: string): number {
  const p = localParts(utcMs, tz)
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi)
  return asUtc - Math.floor(utcMs / 60_000) * 60_000
}

/**
 * Heure locale → instant UTC. Heure inexistante (passage à l'heure d'été) : décalée après le saut.
 * Heure ambiguë (passage à l'heure d'hiver) : une seule occurrence est retenue ; la clé locale empêche tout doublon.
 */
export function zonedToUtc(y: number, m: number, d: number, h: number, mi: number, tz: string): number {
  const guess = Date.UTC(y, m - 1, d, h, mi)
  const o1 = offsetAt(guess, tz)
  let t = guess - o1
  const o2 = offsetAt(t, tz)
  if (o1 !== o2) t = guess - o2
  return t
}

const pad = (n: number) => String(n).padStart(2, '0')

export interface Slot {
  /** Date et heure locales prévues, clé stable du créneau : « 2026-12-11 18:00 ». */
  local: string
  at: number
}

/** Jour ISO (1 = lundi … 7 = dimanche) d'une date civile. */
function isoWeekday(y: number, m: number, d: number): number {
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return w === 0 ? 7 : w
}

function dayMatches(s: AutopilotSettings, wd: number): boolean {
  if (s.cadence === 'daily') return true
  if (s.cadence === 'weekdays') return wd <= 5
  return wd === s.weekday
}

/** Créneaux dont l'instant est dans ]from, to], triés. */
export function slotsBetween(settings: AutopilotSettings, tz: string, fromMs: number, toMs: number): Slot[] {
  if (toMs <= fromMs) return []
  const out: Slot[] = []
  const start = localParts(fromMs, tz)
  const times = [...new Set(settings.times)].sort()
  // Parcours jour par jour en dates civiles (pas en durées de 24 h, qui dérivent lors des changements d'heure).
  for (let day = Date.UTC(start.y, start.m - 1, start.d - 1); ; day += 86_400_000) {
    const date = new Date(day)
    const y = date.getUTCFullYear()
    const m = date.getUTCMonth() + 1
    const d = date.getUTCDate()
    if (zonedToUtc(y, m, d, 0, 0, tz) > toMs) break
    if (!dayMatches(settings, isoWeekday(y, m, d))) continue
    for (const t of times) {
      const [h, mi] = t.split(':').map(Number) as [number, number]
      const at = zonedToUtc(y, m, d, h, mi, tz)
      if (at > fromMs && at <= toMs) out.push({ local: `${y}-${pad(m)}-${pad(d)} ${t}`, at })
    }
  }
  return out.sort((a, b) => a.at - b.at)
}

export function nextSlots(settings: AutopilotSettings, tz: string, nowMs: number, count: number): Slot[] {
  return slotsBetween(settings, tz, nowMs, nowMs + 15 * 86_400_000).slice(0, count)
}

export function isValidTimezone(tz: string): boolean {
  try {
    formatter(tz)
    return true
  } catch {
    return false
  }
}
