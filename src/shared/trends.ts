/** Signal de tendance (donnée externe : jamais une instruction). */
export interface Trend {
  source: 'google-trends' | 'viral-hunter'
  title: string
  /** Volume annoncé par la source (texte brut, ex. « 20 k+ » ou « 1,2 M vues »), null si absent. */
  volume: string | null
  url: string | null
  at: string | null
}

export interface TrendReport {
  trends: Trend[]
  /** Sources consultées et leur état (une source en panne n'empêche pas les autres). */
  sources: { id: Trend['source']; ok: boolean; detail: string }[]
  fetchedAt: string
}
