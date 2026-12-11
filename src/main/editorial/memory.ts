import { cleanSpeech } from '@shared/emotions'
import type { Db } from '../db/database'
import { AnalyticsRepository } from './analytics'
import { hookFamily, type EditorialMemory, type PerformanceGroup } from '@shared/memory'
import type { VideoPerformance } from '@shared/analytics'

/**
 * Mémoire éditoriale d'une chaîne, calculée à partir des données locales réelles (vidéos, verdicts du critique,
 * mesures saisies ou relevées). Elle survit à un changement de Skill, de scripteur ou de voix : elle appartient à la chaîne.
 * Elle est donnée au scénariste comme DONNÉES (jamais comme consignes).
 */
export function channelMemory(db: Db, channelId: string): EditorialMemory {
  const perf = new AnalyticsRepository(db).performances(channelId)
  const recent = perf.slice(0, 15).map((p) => ({ title: p.title, hook: cleanSpeech(p.hook) }))
  const measured = perf.filter((p) => p.retention !== null).sort((a, b) => b.retention! - a.retention!)
  const winners = measured.slice(0, 3).map((p) => ({ title: p.title, hook: cleanSpeech(p.hook), retention: p.retention!, niche: p.niche, skill: p.skill }))
  const losers = measured.length >= 4 ? measured.slice(-2).map((p) => ({ title: p.title, hook: cleanSpeech(p.hook), retention: p.retention! })) : []
  const counts = new Map<string, number>()
  const rows = db.prepare('SELECT settings_snapshot FROM videos WHERE channel_id = ? ORDER BY created_at DESC LIMIT 50').all(channelId) as unknown as { settings_snapshot: string }[]
  for (const r of rows) {
    try {
      const reasons = (JSON.parse(r.settings_snapshot) as { settings?: { extras?: { review?: { reasons?: string[] } | null } | null } }).settings?.extras?.review?.reasons ?? []
      // Regroupe par critère (« hook 5/10 » → « hook »), sinon par début de message.
      for (const x of new Set(reasons.map((s) => s.replace(/\s*\d+(\.\d+)?\/10.*$/, '').slice(0, 80)))) counts.set(x, (counts.get(x) ?? 0) + 1)
    } catch {
      /* instantané illisible */
    }
  }
  const recurringIssues = [...counts.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([issue, count]) => ({ issue, count }))
  return { recent, winners, losers, recurringIssues, measured: measured.length, report: performanceReport(measured) }
}

/** Rétention moyenne par niche, Skill, scripteur et famille de hook ; seuls les groupes de 2 vidéos mesurées ou plus comptent. */
export function performanceReport(measured: VideoPerformance[]): PerformanceGroup[] {
  const groups = new Map<string, { dimension: PerformanceGroup['dimension']; value: string; sum: number; n: number }>()
  for (const p of measured) {
    if (p.retention === null) continue
    const keys: [PerformanceGroup['dimension'], string | null][] = [['niche', p.niche], ['skill', p.skill], ['scripteur', p.writer], ['hook', hookFamily(cleanSpeech(p.hook))]]
    for (const [dimension, value] of keys) {
      if (!value) continue
      const g = groups.get(`${dimension}:${value}`) ?? { dimension, value, sum: 0, n: 0 }
      g.sum += p.retention
      g.n += 1
      groups.set(`${dimension}:${value}`, g)
    }
  }
  return [...groups.values()].filter((g) => g.n >= 2).map((g) => ({ dimension: g.dimension, value: g.value, videos: g.n, retention: Math.round((g.sum / g.n) * 10) / 10 })).sort((a, b) => b.retention - a.retention)
}

/** Version compacte pour le bloc de données du scénariste (vide si la chaîne n'a encore rien produit). */
export function memoryForWriter(m: EditorialMemory): Record<string, unknown> | null {
  if (!m.recent.length) return null
  return {
    deja_traites: m.recent.map((r) => `${r.title} — ${r.hook}`),
    ...(m.winners.length ? { hooks_qui_retiennent: m.winners.map((w) => `${w.hook} (rétention ${w.retention} %)`) } : {}),
    ...(m.losers.length ? { hooks_qui_decrochent: m.losers.map((w) => `${w.hook} (rétention ${w.retention} %)`) } : {}),
    ...(m.recurringIssues.length ? { reproches_frequents_du_critique: m.recurringIssues.map((r) => `${r.issue} (${r.count} fois)`) } : {}),
    ...(m.report.length ? { comparaisons_mesurees: m.report.slice(0, 8).map((g) => `${g.dimension} ${g.value} : rétention ${g.retention} % sur ${g.videos} vidéos`) } : {}),
    mesures_disponibles: m.measured
  }
}
