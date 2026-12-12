import { cleanSpeech } from '@shared/emotions'
import type { Db } from '../db/database'
import { AnalyticsRepository } from './analytics'
import { hookFamily, type EditorialMemory, type PerformanceGroup } from '@shared/memory'
import type { VideoPerformance } from '@shared/analytics'
import { RECIPE } from '@shared/recipe'

/**
 * Mémoire éditoriale d'une chaîne, calculée à partir des données locales réelles (vidéos, verdicts du critique,
 * mesures saisies ou relevées). Elle survit à un changement de Skill, de scripteur ou de voix : elle appartient à la chaîne.
 * Elle est donnée au scénariste comme DONNÉES (jamais comme consignes).
 */
export function channelMemory(db: Db, channelId: string): EditorialMemory {
  const perf = new AnalyticsRepository(db).performances(channelId)
  const recent = perf.slice(0, 15).map((p) => ({ title: p.title, hook: cleanSpeech(p.hook) }))
  // Règles d'or : rien n'est jugé sous 100 vues (hasard).
  const withData = perf.filter((p) => p.retention !== null || p.opening !== null)
  const judged = withData.filter((p) => (p.views ?? 0) >= RECIPE.minViewsToJudge)
  const measured = judged.filter((p) => p.retention !== null).sort((a, b) => b.retention! - a.retention!)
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
  return { recent, winners, losers, recurringIssues, measured: measured.length, report: performanceReport(judged), tooEarly: withData.length - judged.length }
}

/**
 * Comparaisons mesurées. Les débuts se comparent entre eux (restés à 3 s, par famille de hook) et le reste à part
 * (temps regardé, par niche, Skill, scripteur). Seules les vidéos de 100 vues ou plus comptent, et un groupe
 * doit réunir 3 vidéos avant de conclure.
 */
export function performanceReport(perf: VideoPerformance[]): PerformanceGroup[] {
  const groups = new Map<string, { dimension: PerformanceGroup['dimension']; value: string; metric: PerformanceGroup['metric']; sum: number; n: number }>()
  const add = (dimension: PerformanceGroup['dimension'], value: string | null, metric: PerformanceGroup['metric'], x: number | null) => {
    if (!value || x === null) return
    const k = `${dimension}:${value}`
    const g = groups.get(k) ?? { dimension, value, metric, sum: 0, n: 0 }
    g.sum += x
    g.n += 1
    groups.set(k, g)
  }
  for (const p of perf) {
    if ((p.views ?? 0) < RECIPE.minViewsToJudge) continue
    add('niche', p.niche, 'retention', p.retention)
    add('skill', p.skill, 'retention', p.retention)
    add('scripteur', p.writer, 'retention', p.retention)
    add('hook', hookFamily(cleanSpeech(p.hook)), 'ouverture', p.opening)
  }
  return [...groups.values()]
    .filter((g) => g.n >= RECIPE.minVideosToConclude)
    .map((g) => ({ dimension: g.dimension, value: g.value, metric: g.metric, videos: g.n, retention: Math.round((g.sum / g.n) * 10) / 10 }))
    .sort((a, b) => b.retention - a.retention)
}

/** Version compacte pour le bloc de données du scénariste (vide si la chaîne n'a encore rien produit). */
export function memoryForWriter(m: EditorialMemory): Record<string, unknown> | null {
  if (!m.recent.length) return null
  return {
    deja_traites: m.recent.map((r) => `${r.title} — ${r.hook}`),
    ...(m.winners.length ? { hooks_qui_retiennent: m.winners.map((w) => `${w.hook} (rétention ${w.retention} %)`) } : {}),
    ...(m.losers.length ? { hooks_qui_decrochent: m.losers.map((w) => `${w.hook} (rétention ${w.retention} %)`) } : {}),
    ...(m.recurringIssues.length ? { reproches_frequents_du_critique: m.recurringIssues.map((r) => `${r.issue} (${r.count} fois)`) } : {}),
    ...(m.report.length ? { comparaisons_mesurees: m.report.slice(0, 8).map((g) => `${g.dimension} ${g.value} : ${g.metric === 'ouverture' ? 'restés à 3 s' : 'temps regardé'} ${g.retention} % sur ${g.videos} vidéos`) } : {}),
    mesures_disponibles: m.measured
  }
}
