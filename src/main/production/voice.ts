import { cleanSpeech, tagRanges, voiceModel } from '@shared/emotions'
import { writeFileSync, renameSync } from 'node:fs'
import type { Quota, VoiceInfo } from '@shared/production'
import { joinedText } from '@shared/production'
import { AppError } from '@shared/result'
import { voiceTimeline, type Timeline, type WordTime } from './timeline'

export interface SynthesisRequest {
  /** Phrases dites, balises d'émotion comprises (retirées des sous-titres). */
  sentences: string[]
  voiceId: string | null
  modelId: string | null
  language: string
  outFile: string
  signal: AbortSignal
}

export interface SynthesisResult {
  timeline: Timeline
  characters: number
  /** Vrai si l'alignement renvoyé ne correspondait pas au texte : minutage proportionnel. */
  approximateTiming?: boolean
}

export interface VoiceProvider {
  synthesize(req: SynthesisRequest): Promise<SynthesisResult>
}

export type { Quota, VoiceInfo }
export { joinedText }

export type Fetch = typeof fetch

export const ELEVENLABS_BASE = 'https://api.elevenlabs.io'
/** Modèle par défaut : multilingue, français pris en charge (documentation consultée le 2026-12-11). */
export const DEFAULT_MODEL = 'eleven_multilingual_v2'
/** Voix utilisables via l'API sur un compte gratuit ; les voix ajoutées depuis la bibliothèque exigent un abonnement payant (réponse 402 constatée le 2026-12-11). */
const OWN_CATEGORIES = new Set(['premade', 'cloned', 'generated'])

/** Débuts et fins de chaque phrase à partir de l'alignement caractère par caractère. */
export function sentenceBounds(sentences: string[], alignment: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] }) {
  const bounds: { start: number; end: number }[] = []
  let offset = 0
  const n = alignment.characters.length
  for (const s of sentences) {
    const first = Math.min(offset, n - 1)
    const last = Math.min(offset + Array.from(s).length - 1, n - 1)
    bounds.push({ start: alignment.character_start_times_seconds[first] ?? 0, end: alignment.character_end_times_seconds[last] ?? 0 })
    offset += Array.from(s).length + 1
  }
  return bounds
}

/**
 * Minutage de secours quand l'alignement renvoyé ne reproduit pas exactement le texte envoyé
 * (normalisation, balises retirées ou non) : chaque phrase reçoit la part de l'alignement
 * proportionnelle à sa longueur. L'audio facturé est conservé ; le minutage est signalé approximatif.
 */
export function proportionalBounds(lines: string[], alignment: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] }) {
  const n = alignment.characters.length
  const lengths = lines.map((l) => Array.from(l).length + 1)
  const total = lengths.reduce((a, b) => a + b, 0) || 1
  let acc = 0
  return lengths.map((len) => {
    const first = Math.min(n - 1, Math.floor((acc / total) * n))
    acc += len
    const last = Math.min(n - 1, Math.max(first, Math.ceil((acc / total) * n) - 2))
    return { start: alignment.character_start_times_seconds[first] ?? 0, end: alignment.character_end_times_seconds[last] ?? 0 }
  })
}

/**
 * Mots minutés à partir de l'alignement caractère par caractère, balises reconnues exclues.
 * `lines` doit reproduire exactement le texte aligné (phrases jointes par une espace).
 */
export function wordTimes(lines: string[], alignment: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] }): WordTime[][] {
  let offset = 0
  return lines.map((line) => {
    const chars = Array.from(line)
    const masked = tagRanges(line)
    const words: WordTime[] = []
    let i = 0
    while (i < chars.length) {
      if (/\s/.test(chars[i]!) || masked.some(([a, b]) => i >= a && i < b)) { i++; continue }
      let j = i
      while (j < chars.length && !/\s/.test(chars[j]!) && !masked.some(([a, b]) => j >= a && j < b)) j++
      const start = alignment.character_start_times_seconds[offset + i]
      const end = alignment.character_end_times_seconds[offset + j - 1]
      if (start !== undefined && end !== undefined) words.push({ text: chars.slice(i, j).join(''), start, end })
      i = j
    }
    offset += chars.length + 1
    return words
  })
}

const missingKey = () =>
  new AppError({
    code: 'voice.no_key',
    message: 'Aucune clé ElevenLabs n’est enregistrée.',
    kept: 'Le texte et les étapes précédentes sont conservés.',
    action: 'Ajoute ta clé dans Réglages › Voix, ou relance en test muet.'
  })

function httpError(status: number, body: string): AppError {
  const kept = 'Le texte est conservé. Aucune nouvelle tentative facturée n’a été faite.'
  if (status === 401)
    return new AppError({ code: 'voice.unauthorized', message: 'ElevenLabs refuse la clé (401).', kept, action: 'Vérifie ou remplace la clé dans Réglages › Voix.' })
  if (status === 402 && /paid_plan_required|library voices/i.test(body))
    return new AppError({
      code: 'voice.paid_plan_required',
      message: 'Cette voix vient de la bibliothèque ElevenLabs : un compte gratuit ne peut pas l’utiliser via l’API (402). Rien n’a été facturé.',
      kept,
      action: 'Choisis une voix marquée « incluse » (voix par défaut d’ElevenLabs), passe à un abonnement payant, ou relance en test muet.'
    })
  if (status === 429 || /quota/i.test(body))
    return new AppError({ code: 'voice.quota', message: 'Quota ElevenLabs atteint ou trop de requêtes.', kept, action: 'Attends la réinitialisation du quota, ou relance en test muet.' })
  return new AppError({ code: 'voice.http', message: `ElevenLabs a répondu ${status} : ${body.slice(0, 200)}`, kept, action: 'Réessaie plus tard ou relance en test muet.' })
}

/** Codes réseau où la requête n'a pas pu partir : rien n'a été envoyé, donc rien facturé. */
const NOT_SENT = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'ENETDOWN', 'UND_ERR_CONNECT_TIMEOUT'])

/**
 * Hors ligne (requête non partie) : reprise sans risque. Coupure après envoi d'une synthèse facturée :
 * issue incertaine, la reprise exige de vérifier l'historique ElevenLabs et de confirmer.
 */
export function networkError(error: unknown, billable: boolean): AppError {
  const e = error as Error & { cause?: { code?: string } }
  const code = e.cause?.code ?? (e as { code?: string }).code ?? ''
  if (NOT_SENT.has(code))
    return new AppError({
      code: 'voice.offline',
      message: `Pas de connexion à ElevenLabs (${code}) : la requête n’est pas partie, rien n’a été facturé.`,
      kept: 'Le texte et les étapes précédentes sont conservés.',
      action: 'Reconnecte-toi à Internet puis clique sur Reprendre, ou relance en test muet.'
    })
  if (!billable)
    return new AppError({ code: 'voice.network', message: `Connexion à ElevenLabs interrompue (${e.name === 'TimeoutError' ? 'délai dépassé' : code || e.message}).`, kept: 'Rien n’a été facturé (appel gratuit).', action: 'Vérifie la connexion puis réessaie.' })
  return new AppError({
    code: 'voice.uncertain',
    message: `La connexion a été coupée pendant la synthèse (${e.name === 'TimeoutError' ? 'délai dépassé' : code || e.message}) : ElevenLabs a peut-être facturé ces caractères.`,
    kept: 'Le texte est conservé. Aucune nouvelle tentative n’a été faite.',
    action: 'Vérifie l’historique ElevenLabs (elevenlabs.io › History), puis confirme la reprise : une nouvelle synthèse sera facturée.'
  })
}

export class ElevenLabsClient implements VoiceProvider {
  constructor(
    private readonly getKey: () => string | null,
    private readonly fetchImpl: Fetch = fetch,
    private readonly base = ELEVENLABS_BASE,
    private readonly timeoutMs = 180_000
  ) {}

  private async request(path: string, init: RequestInit = {}, billable = false): Promise<Response> {
    const key = this.getKey()
    if (!key) throw missingKey()
    let res: Response
    const timeout = AbortSignal.timeout(this.timeoutMs)
    const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout
    try {
      res = await this.fetchImpl(`${this.base}${path}`, { ...init, signal, headers: { 'xi-api-key': key, 'Content-Type': 'application/json', ...(init.headers ?? {}) } })
    } catch (error) {
      // Annulation par le propriétaire : rien à expliquer de plus.
      if (init.signal?.aborted) throw error
      throw networkError(error, billable)
    }
    if (!res.ok) throw httpError(res.status, await res.text().catch(() => ''))
    return res
  }

  async quota(): Promise<Quota> {
    const j = (await (await this.request('/v1/user/subscription')).json()) as { character_count: number; character_limit: number; next_character_count_reset_unix?: number | null }
    return { used: j.character_count, limit: j.character_limit, resetAt: j.next_character_count_reset_unix ? new Date(j.next_character_count_reset_unix * 1000).toISOString() : null }
  }

  /** Palier d'abonnement (free, starter…) ; null si inconnu. */
  async tier(): Promise<string | null> {
    const j = (await (await this.request('/v1/user/subscription')).json()) as { tier?: string | null }
    return j.tier ?? null
  }

  async voices(): Promise<VoiceInfo[]> {
    const free = (await this.tier()) === 'free'
    const out: VoiceInfo[] = []
    let token: string | null = null
    for (let page = 0; page < 10; page++) {
      const q = new URLSearchParams({ page_size: '100', include_total_count: 'false' })
      if (token) q.set('next_page_token', token)
      const j = (await (await this.request(`/v2/voices?${q}`)).json()) as {
        voices: { voice_id: string; name: string; category?: string | null; labels?: Record<string, string>; preview_url?: string | null }[]
        has_more: boolean
        next_page_token?: string | null
      }
      out.push(
        ...j.voices.map((v) => ({
          id: v.voice_id,
          name: v.name,
          labels: v.labels ?? {},
          previewUrl: v.preview_url ?? null,
          category: v.category ?? null,
          requiresPaidPlan: free && !OWN_CATEGORIES.has(v.category ?? '')
        }))
      )
      if (!j.has_more || !j.next_page_token) break
      token = j.next_page_token
    }
    return out
  }

  async synthesize(req: SynthesisRequest): Promise<SynthesisResult> {
    if (!req.voiceId)
      throw new AppError({ code: 'voice.no_voice', message: 'Aucune voix choisie.', kept: 'Le texte est conservé.', action: 'Choisis une voix pour cette vidéo.' })
    const text = joinedText(req.sentences)
    const res = await this.request(`/v1/text-to-speech/${encodeURIComponent(req.voiceId)}/with-timestamps?output_format=mp3_44100_128`, {
      method: 'POST',
      body: JSON.stringify({ text, model_id: voiceModel(req.sentences, req.modelId ?? DEFAULT_MODEL) }),
      signal: req.signal
    }, true)
    const j = (await res.json()) as {
      audio_base64: string
      alignment?: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] } | null
    }
    if (!j.audio_base64 || !j.alignment)
      throw new AppError({ code: 'voice.bad_response', message: 'Réponse ElevenLabs incomplète (audio ou horodatage manquant).', kept: 'Le texte est conservé.', action: 'Réessaie ou change de modèle.' })
    const tmp = `${req.outFile}.partiel`
    writeFileSync(tmp, Buffer.from(j.audio_base64, 'base64'))
    renameSync(tmp, req.outFile)
    const spoken = req.sentences.map(cleanSpeech)
    const aligned = j.alignment.characters.join('')
    const lines = aligned === text ? req.sentences : spoken
    const audioEnd = j.alignment.character_end_times_seconds.at(-1) ?? 0
    if (!aligned.length || !(audioEnd > 0))
      throw new AppError({ code: 'voice.uncertain', message: 'Horodatage vide après synthèse.', kept: 'Audio conservé sur disque (déjà facturé).', action: 'Contrôle la piste avant toute nouvelle facturation.' })
    // Texte normalisé par le fournisseur (nombres, apostrophes…) : minutage proportionnel, audio conservé.
    const exact = aligned === joinedText(lines)
    const bounds = exact ? sentenceBounds(lines, j.alignment) : proportionalBounds(spoken, j.alignment)
    return { timeline: voiceTimeline(spoken, bounds, audioEnd, exact ? wordTimes(lines, j.alignment) : undefined), characters: text.length, approximateTiming: !exact }
  }
}
