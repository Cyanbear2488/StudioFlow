import { z } from 'zod'

export const PLATFORMS = { youtube: 'YouTube Shorts', tiktok: 'TikTok', instagram: 'Instagram Reels' } as const
export type Platform = keyof typeof PLATFORMS

/** Mesures relevées par le propriétaire (saisie manuelle tant qu'aucune plateforme n'est connectée). Champs absents : inconnus. */
export const MetricInputSchema = z.object({
  videoId: z.string().regex(/^[a-z0-9-]{8,64}$/),
  platform: z.enum(Object.keys(PLATFORMS) as [Platform, ...Platform[]]),
  url: z.string().url().max(400).nullable().default(null),
  measuredAt: z.string().datetime().optional(),
  views: z.number().int().min(0).nullable().default(null),
  /** Durée moyenne regardée, en % de la vidéo. */
  avgViewPercent: z.number().min(0).max(400).nullable().default(null),
  /** YouTube « regardées » vs « balayées » : part regardée, en %. */
  viewedPercent: z.number().min(0).max(100).nullable().default(null),
  likes: z.number().int().min(0).nullable().default(null),
  shares: z.number().int().min(0).nullable().default(null),
  comments: z.number().int().min(0).nullable().default(null),
  followers: z.number().int().min(0).nullable().default(null),
  note: z.string().max(500).default('')
})
export type MetricInput = z.input<typeof MetricInputSchema>
export type Metric = z.infer<typeof MetricInputSchema> & { measuredAt: string; source: 'manuel' | 'plateforme' }

export interface VideoPerformance {
  videoId: string
  title: string
  hook: string
  niche: string | null
  writer: string | null
  skill: string | null
  criticMean: number | null
  latest: Metric[]
  /** Score de rétention 0–100 (moyenne des mesures disponibles), null si aucune. */
  retention: number | null
}

/** Rétention estimée à partir des mesures réelles disponibles seulement. */
export function retentionScore(m: Pick<Metric, 'avgViewPercent' | 'viewedPercent'>[]): number | null {
  const xs = m.flatMap((x) => [x.avgViewPercent !== null ? Math.min(100, x.avgViewPercent) : null, x.viewedPercent]).filter((x): x is number => x !== null)
  return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null
}
