import type { ChannelStats } from '@shared/stats'
import type { Db } from './database'

/**
 * Statistiques de production calculées sur les données locales réelles. Les mesures d'audience (vues, rétention)
 * exigent une plateforme connectée : elles sont renvoyées absentes, jamais estimées.
 */
export function channelStats(db: Db, channelId: string, now: Date = new Date()): ChannelStats {
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()
  const byStatus = db.prepare('SELECT status, COUNT(*) AS n FROM videos WHERE channel_id = ? GROUP BY status').all(channelId) as unknown as { status: string; n: number }[]
  const rows = db.prepare('SELECT settings_snapshot, status, created_at FROM videos WHERE channel_id = ?').all(channelId) as unknown as { settings_snapshot: string; status: string; created_at: string }[]

  const styles = new Map<string, { total: number; ready: number }>()
  const voices = { silent: 0, elevenlabs: 0 }
  let first: string | null = null
  let last: string | null = null
  for (const r of rows) {
    let settings: { voiceMode?: string; skillId?: string | null; skillStyleId?: string | null } = {}
    try {
      settings = (JSON.parse(r.settings_snapshot) as { settings?: typeof settings }).settings ?? {}
    } catch {
      /* instantané illisible : compté comme style intégré */
    }
    const style = settings.skillId && settings.skillStyleId ? `${settings.skillStyleId} (${settings.skillId.split('@')[0]})` : 'Essentiel (intégré)'
    const s = styles.get(style) ?? { total: 0, ready: 0 }
    s.total++
    if (r.status === 'ready') s.ready++
    styles.set(style, s)
    if (settings.voiceMode === 'elevenlabs') voices.elevenlabs++
    else voices.silent++
    if (!first || r.created_at < first) first = r.created_at
    if (!last || r.created_at > last) last = r.created_at
  }

  const usage = (since: string | null) =>
    Number(
      (
        db
          .prepare(
            `SELECT COALESCE(SUM(u.units), 0) AS n FROM usage_events u JOIN jobs j ON j.id = u.job_id JOIN videos v ON v.id = j.video_id
             WHERE v.channel_id = ? AND u.provider = 'elevenlabs' AND (? IS NULL OR u.recorded_at >= ?)`
          )
          .get(channelId, since, since) as { n: number }
      ).n
    )

  return {
    channelId,
    computedAt: now.toISOString(),
    videos: rows.length,
    byStatus: Object.fromEntries(byStatus.map((b) => [b.status, Number(b.n)])),
    byStyle: [...styles.entries()].map(([style, s]) => ({ style, total: s.total, ready: s.ready })).sort((a, b) => b.total - a.total),
    byVoice: voices,
    elevenlabsCharacters: { total: usage(null), thisMonth: usage(monthStart) },
    firstVideoAt: first,
    lastVideoAt: last
  }
}
