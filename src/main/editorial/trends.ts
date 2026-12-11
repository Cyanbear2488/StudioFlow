import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Trend, TrendReport } from '@shared/trends'

/**
 * Sources de tendances branchables, gratuites et sans clé :
 * - Google Trends (flux RSS public des recherches en hausse par pays) ;
 * - Viral Hunter (corpus de vidéos concurrentes déjà collecté par le module du propriétaire : out/hunter).
 * Les textes reçus sont des données ; ils ne sont jamais exécutés ni suivis comme consignes.
 */

const decode = (s: string) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim()

export function parseGoogleTrendsRss(xml: string): Trend[] {
  const out: Trend[] = []
  for (const item of xml.match(/<item>[\s\S]*?<\/item>/g) ?? []) {
    const tag = (name: string) => {
      const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(item)
      return m ? decode(m[1]!) : null
    }
    const title = tag('title')
    if (!title) continue
    out.push({ source: 'google-trends', title: title.slice(0, 200), volume: tag('ht:approx_traffic'), url: tag('link'), at: tag('pubDate') })
    if (out.length >= 25) break
  }
  return out
}

export async function googleTrends(geo: string, fetchImpl: typeof fetch = fetch, signal?: AbortSignal): Promise<Trend[]> {
  const res = await fetchImpl(`https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`, { headers: { 'User-Agent': 'StudioFlow' }, signal })
  if (!res.ok) throw new Error(`Google Trends a répondu ${res.status}`)
  return parseGoogleTrendsRss(await res.text())
}

/** Lecture défensive du corpus Viral Hunter (format libre : titre/légende + vues). */
export function readHunter(folder: string): Trend[] {
  const file = [join(folder, 'videos.json'), join(folder, 'out', 'hunter', 'videos.json')].find(existsSync)
  if (!file) throw new Error(`videos.json introuvable dans ${folder}`)
  const raw = JSON.parse(readFileSync(file, 'utf8')) as unknown
  const list = (Array.isArray(raw) ? raw : ((raw as { videos?: unknown[] }).videos ?? [])) as Record<string, unknown>[]
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  return list
    .map((v) => {
      const views = num(v.views) ?? num(v.playCount) ?? num(v.videoPlayCount) ?? num(v.viewCount)
      return {
        trend: {
          source: 'viral-hunter' as const,
          title: (str(v.title) ?? str(v.caption) ?? str(v.text) ?? str(v.description) ?? '').slice(0, 200),
          volume: views !== null ? `${views.toLocaleString('fr-FR')} vues` : null,
          url: str(v.url) ?? str(v.webVideoUrl),
          at: str(v.createdAt) ?? str(v.timestamp) ?? str(v.date)
        },
        views: views ?? 0
      }
    })
    .filter((x) => x.trend.title)
    .sort((a, b) => b.views - a.views)
    .slice(0, 25)
    .map((x) => x.trend)
}

export async function collectTrends(opts: { geo: string | null; hunterFolder: string | null; fetchImpl?: typeof fetch; now?: () => Date }): Promise<TrendReport> {
  const sources: TrendReport['sources'] = []
  const trends: Trend[] = []
  if (opts.geo) {
    try {
      const t = await googleTrends(opts.geo, opts.fetchImpl ?? fetch, AbortSignal.timeout(15_000))
      trends.push(...t)
      sources.push({ id: 'google-trends', ok: true, detail: `${t.length} recherche(s) en hausse (${opts.geo})` })
    } catch (e) {
      sources.push({ id: 'google-trends', ok: false, detail: `Google Trends indisponible : ${(e as Error).message}. Les autres sources sont utilisées.` })
    }
  }
  if (opts.hunterFolder) {
    try {
      const t = readHunter(opts.hunterFolder)
      trends.push(...t)
      sources.push({ id: 'viral-hunter', ok: true, detail: `${t.length} vidéo(s) concurrente(s) les plus vues` })
    } catch (e) {
      sources.push({ id: 'viral-hunter', ok: false, detail: `Corpus Viral Hunter illisible : ${(e as Error).message}.` })
    }
  }
  return { trends, sources, fetchedAt: (opts.now?.() ?? new Date()).toISOString() }
}
