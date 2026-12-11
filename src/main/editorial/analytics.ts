import { randomUUID } from 'node:crypto'
import { MetricInputSchema, openingScore, retentionScore, totalViews, type Metric, type MetricInput, type VideoPerformance } from '@shared/analytics'
import { AppError } from '@shared/result'
import type { Db } from '../db/database'

/**
 * Performances par vidéo. Sans plateforme connectée, les mesures sont saisies par le propriétaire (source « manuel »)
 * dans les tables publications / metrics existantes. Aucune donnée n'est estimée ni inventée.
 */
export class AnalyticsRepository {
  constructor(private readonly db: Db, private readonly now: () => Date = () => new Date()) {}

  record(raw: MetricInput): Metric {
    const m = MetricInputSchema.parse(raw)
    const video = this.db.prepare('SELECT id FROM videos WHERE id = ?').get(m.videoId)
    if (!video) throw new AppError({ code: 'video.not_found', message: 'Vidéo introuvable.', kept: 'Aucune mesure enregistrée.', action: 'Recharge la bibliothèque.' })
    const key = `manuel:${m.platform}:${m.videoId}`
    let pub = this.db.prepare('SELECT id FROM publications WHERE unique_key = ?').get(key) as { id: string } | undefined
    if (!pub) {
      pub = { id: randomUUID() }
      // État « manual » : publiée par le propriétaire hors StudioFlow ; jamais « publié » par StudioFlow.
      this.db.prepare('INSERT INTO publications (id, video_id, account_ref, scheduled_at, remote_id, state, unique_key) VALUES (?, ?, ?, NULL, ?, ?, ?)').run(pub.id, m.videoId, `manuel:${m.platform}`, m.url, 'manual', key)
    } else if (m.url) this.db.prepare('UPDATE publications SET remote_id = ? WHERE id = ?').run(m.url, pub.id)
    const measuredAt = m.measuredAt ?? this.now().toISOString()
    const { videoId: _v, platform: _p, measuredAt: _m, ...values } = m
    this.db.prepare('INSERT INTO metrics (publication_id, measured_at, source, values_json) VALUES (?, ?, ?, ?)').run(pub.id, measuredAt, 'manuel', JSON.stringify(values))
    return { ...m, measuredAt, source: 'manuel' }
  }

  /** Dernière mesure par plateforme pour chaque vidéo de la chaîne. */
  performances(channelId: string): VideoPerformance[] {
    const videos = this.db.prepare("SELECT id, title, settings_snapshot, script, created_at FROM videos WHERE channel_id = ? ORDER BY created_at DESC").all(channelId) as unknown as { id: string; title: string; settings_snapshot: string; script: string; created_at: string }[]
    return videos.map((v) => {
      let snap: { settings?: { writerId?: string | null; skillId?: string | null; nicheId?: string | null; extras?: { review?: { mean?: number } | null } | null } } = {}
      let script: string[] = []
      try {
        snap = JSON.parse(v.settings_snapshot)
        script = JSON.parse(v.script)
      } catch {
        /* instantané illisible : champs vides */
      }
      const rows = this.db
        .prepare(`SELECT p.account_ref, p.remote_id, m.measured_at, m.source, m.values_json FROM metrics m JOIN publications p ON p.id = m.publication_id WHERE p.video_id = ? ORDER BY m.measured_at DESC`)
        .all(v.id) as unknown as { account_ref: string; remote_id: string | null; measured_at: string; source: 'manuel' | 'plateforme'; values_json: string }[]
      const seen = new Set<string>()
      const latest: Metric[] = []
      for (const r of rows) {
        const platform = r.account_ref.split(':')[1] ?? r.account_ref
        if (seen.has(platform)) continue
        seen.add(platform)
        latest.push({ ...(JSON.parse(r.values_json) as Omit<Metric, 'videoId' | 'platform' | 'measuredAt' | 'source'>), videoId: v.id, platform: platform as Metric['platform'], measuredAt: r.measured_at, source: r.source })
      }
      return {
        videoId: v.id,
        title: v.title,
        hook: script[0] ?? '',
        niche: snap.settings?.nicheId ?? null,
        writer: snap.settings?.writerId ?? null,
        skill: snap.settings?.skillId?.split('@')[0] ?? null,
        criticMean: snap.settings?.extras?.review?.mean ?? null,
        latest,
        retention: retentionScore(latest),
        opening: openingScore(latest),
        views: totalViews(latest)
      }
    })
  }
}
