export interface WordTime {
  text: string
  start: number
  end: number
}

export interface Segment {
  index: number
  text: string
  start: number
  end: number
  /** Mots minutés sur l'alignement réel de la voix ; absent : répartition proportionnelle à l'affichage. */
  words?: WordTime[]
}

export interface Timeline {
  segments: Segment[]
  duration: number
  source: 'estimated' | 'voice'
}

const LEAD_IN = 0.3
const TAIL = 0.8
const GAP = 0.25

export { splitScript } from '@shared/production'

export const countWords = (s: string) => s.split(/\s+/).filter(Boolean).length

/** Durées estimées pour un test muet (environ 2,6 mots par seconde, minimum 1,8 s par phrase). */
export function estimateTimeline(sentences: string[]): Timeline {
  let t = LEAD_IN
  const segments = sentences.map((text, index) => {
    const d = Math.max(1.8, countWords(text) / 2.6 + 0.4)
    const seg = { index, text, start: round(t), end: round(t + d) }
    t += d + GAP
    return seg
  })
  return { segments, duration: round((segments.at(-1)?.end ?? LEAD_IN) + TAIL), source: 'estimated' }
}

/** Durées issues de la voix : débuts et fins de phrases mesurés, plus une courte respiration finale. */
export function voiceTimeline(sentences: string[], bounds: { start: number; end: number }[], audioDuration: number, words?: (WordTime[] | null)[]): Timeline {
  const segments = sentences.map((text, index) => {
    const w = words?.[index]
    return { index, text, start: round(bounds[index]?.start ?? 0), end: round(bounds[index]?.end ?? 0), ...(w?.length ? { words: w.map((x) => ({ text: x.text, start: round(x.start), end: round(x.end) })) } : {}) }
  })
  return { segments, duration: round(Math.max(audioDuration, segments.at(-1)?.end ?? 0) + 0.5), source: 'voice' }
}

const round = (n: number) => Math.round(n * 1000) / 1000

const srtTime = (s: number) => {
  const ms = Math.round(s * 1000)
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`
}

export function toSrt(t: Timeline): string {
  return t.segments.map((s, i) => `${i + 1}\n${srtTime(s.start)} --> ${srtTime(s.end)}\n${s.text}\n`).join('\n')
}
