import { randomUUID } from 'node:crypto'
import { STEPS, VideoSettingsSchema, type JobState, type StepId, type StepStatus, type Video, type VideoSettings, type VideoStatus } from '@shared/production'
import { AppError } from '@shared/result'
import type { Db } from './database'
import { transaction } from './database'

interface VideoRow {
  id: string
  channel_id: string
  idea_id: string | null
  version: number
  parent_id: string | null
  settings_snapshot: string
  title: string
  status: string
  script: string
  change_note: string
  created_at: string
  updated_at: string
}

interface JobRow {
  id: string
  video_id: string
  step: string
  state: string
  attempt: number
  lease_until: string | null
  detail: string
  updated_at: string
}

export interface Snapshot {
  rootId: string
  settings: VideoSettings
  channel: { name: string; language: string; tone: string; audience: string; rules: string }
  outputs: { folder: string; exportFolder: string | null; mp4: string | null; thumbnail: string | null; audio: string | null }
  /** Corrections automatiques déjà appliquées à cette version et échelle du texte. */
  correction?: { autoCorrections: number; fontScale: number; lastIssue?: string | null }
}

export interface JobDetail {
  message?: string
  inputsHash?: string
  reused?: boolean
  error?: { message: string; kept: string; action: string; code?: string }
}

const notFound = (id: string) =>
  new AppError({ code: 'video.not_found', message: `Vidéo introuvable (${id}).`, kept: 'Aucune donnée modifiée.', action: 'Recharge la bibliothèque.' })

export class VideoRepository {
  constructor(private readonly db: Db, private readonly now: () => Date = () => new Date()) {}

  private stamp() {
    return this.now().toISOString()
  }

  private snapshot(row: VideoRow): Snapshot {
    const raw = JSON.parse(row.settings_snapshot) as Snapshot
    return { ...raw, settings: VideoSettingsSchema.parse(raw.settings ?? {}) }
  }

  private toVideo(row: VideoRow): Video {
    const snap = this.snapshot(row)
    return {
      id: row.id,
      channelId: row.channel_id,
      ideaId: row.idea_id,
      version: row.version,
      parentId: row.parent_id,
      rootId: snap.rootId,
      title: row.title,
      status: row.status as VideoStatus,
      script: JSON.parse(row.script) as string[],
      changeNote: row.change_note,
      settings: snap.settings,
      steps: this.steps(row.id),
      outputs: snap.outputs,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }
  }

  private row(id: string): VideoRow {
    const row = this.db.prepare('SELECT * FROM videos WHERE id = ?').get(id) as VideoRow | undefined
    if (!row) throw notFound(id)
    return row
  }

  get(id: string): Video {
    return this.toVideo(this.row(id))
  }

  getSnapshot(id: string): Snapshot {
    return this.snapshot(this.row(id))
  }

  /** Bibliothèque : toutes chaînes, plus récentes d'abord (borné pour rester rapide). */
  listAll(limit = 500): Video[] {
    const rows = this.db.prepare('SELECT * FROM videos ORDER BY created_at DESC, version DESC LIMIT ?').all(limit) as unknown as VideoRow[]
    return rows.map((r) => this.toVideo(r))
  }

  listByChannel(channelId: string): Video[] {
    const rows = this.db.prepare('SELECT * FROM videos WHERE channel_id = ? ORDER BY created_at DESC, version DESC').all(channelId) as unknown as VideoRow[]
    return rows.map((r) => this.toVideo(r))
  }

  versions(rootId: string): Video[] {
    const rows = this.db.prepare("SELECT * FROM videos WHERE json_extract(settings_snapshot, '$.rootId') = ? ORDER BY version").all(rootId) as unknown as VideoRow[]
    return rows.map((r) => this.toVideo(r))
  }

  create(args: {
    channelId: string
    ideaId: string | null
    parentId: string | null
    rootId?: string
    version: number
    title: string
    script: string[]
    changeNote: string
    snapshot: Omit<Snapshot, 'rootId' | 'outputs'>
    folderFor: (videoId: string) => string
  }): Video {
    const id = randomUUID()
    const stamp = this.stamp()
    const snap: Snapshot = {
      ...args.snapshot,
      rootId: args.rootId ?? id,
      outputs: { folder: args.folderFor(id), exportFolder: null, mp4: null, thumbnail: null, audio: null }
    }
    transaction(this.db, () => {
      this.db
        .prepare(
          `INSERT INTO videos (id, channel_id, idea_id, version, parent_id, settings_snapshot, title, status, script, change_note, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'producing', ?, ?, ?, ?)`
        )
        .run(id, args.channelId, args.ideaId, args.version, args.parentId, JSON.stringify(snap), args.title, JSON.stringify(args.script), args.changeNote, stamp, stamp)
      const insert = this.db.prepare(
        `INSERT INTO jobs (id, video_id, step, state, attempt, unique_key, detail, updated_at) VALUES (?, ?, ?, 'queued', 0, ?, '{}', ?)`
      )
      for (const step of STEPS) insert.run(randomUUID(), id, step, `${id}:${step}`, stamp)
      if (args.ideaId) this.db.prepare("UPDATE ideas SET status = 'in_production' WHERE id = ?").run(args.ideaId)
    })
    return this.get(id)
  }

  nextVersion(rootId: string): number {
    const r = this.db.prepare("SELECT MAX(version) AS v FROM videos WHERE json_extract(settings_snapshot, '$.rootId') = ?").get(rootId) as { v: number | null }
    return (r.v ?? 0) + 1
  }

  setStatus(id: string, status: VideoStatus): void {
    this.db.prepare('UPDATE videos SET status = ?, updated_at = ? WHERE id = ?').run(status, this.stamp(), id)
    if (status === 'ready') this.db.prepare("UPDATE ideas SET status = 'done' WHERE id = (SELECT idea_id FROM videos WHERE id = ?)").run(id)
  }

  /** Accord donné après coup pour lancer le Skill automatiquement (case « Lancer Claude Code automatiquement »). */
  allowSkillRun(id: string): void {
    const snap = this.getSnapshot(id)
    snap.settings = { ...snap.settings, autoSkillRun: true }
    this.db.prepare('UPDATE videos SET settings_snapshot = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(snap), this.stamp(), id)
  }

  setCorrection(id: string, correction: NonNullable<Snapshot['correction']>): void {
    const snap = this.getSnapshot(id)
    snap.correction = correction
    this.db.prepare('UPDATE videos SET settings_snapshot = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(snap), this.stamp(), id)
  }

  /** Remet des étapes en attente (correction) en conservant une note. */
  requeue(videoId: string, steps: StepId[], note: string): void {
    transaction(this.db, () => {
      for (const s of steps) this.setJob(videoId, s, 'queued', { message: note })
      this.setStatus(videoId, 'producing')
    })
  }

  setOutputs(id: string, patch: Partial<Snapshot['outputs']>): void {
    const snap = this.getSnapshot(id)
    snap.outputs = { ...snap.outputs, ...patch }
    this.db.prepare('UPDATE videos SET settings_snapshot = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(snap), this.stamp(), id)
  }

  // ——— Tâches durables ———

  steps(videoId: string): StepStatus[] {
    const rows = this.db.prepare('SELECT * FROM jobs WHERE video_id = ?').all(videoId) as unknown as JobRow[]
    return STEPS.map((step) => {
      const r = rows.find((j) => j.step === step)
      const detail = r ? (JSON.parse(r.detail) as JobDetail) : {}
      return {
        step,
        state: (r?.state ?? 'queued') as JobState,
        attempt: r?.attempt ?? 0,
        message: detail.error ? `${detail.error.message} Conservé : ${detail.error.kept} À faire : ${detail.error.action}` : (detail.message ?? ''),
        reused: detail.reused ?? false,
        updatedAt: r?.updated_at ?? ''
      }
    })
  }

  jobDetail(videoId: string, step: StepId): JobDetail {
    const r = this.db.prepare('SELECT detail FROM jobs WHERE video_id = ? AND step = ?').get(videoId, step) as { detail: string } | undefined
    return r ? (JSON.parse(r.detail) as JobDetail) : {}
  }

  /**
   * Réserve la prochaine étape exécutable, dans une transaction, avec une expiration.
   * Une étape n'est exécutable que si toutes les précédentes sont terminées.
   */
  claimNext(leaseMs: number): { videoId: string; step: StepId; attempt: number } | null {
    return transaction(this.db, () => {
      const candidates = this.db
        .prepare(
          `SELECT j.video_id, j.step, j.attempt FROM jobs j JOIN videos v ON v.id = j.video_id
           WHERE j.state = 'queued' AND v.status = 'producing' ORDER BY v.created_at, v.id`
        )
        .all() as unknown as { video_id: string; step: StepId; attempt: number }[]
      for (const c of candidates) {
        const index = STEPS.indexOf(c.step)
        const states = this.steps(c.video_id)
        if (states.slice(0, index).every((s) => s.state === 'completed')) {
          const lease = new Date(this.now().getTime() + leaseMs).toISOString()
          this.db
            .prepare("UPDATE jobs SET state = 'running', attempt = attempt + 1, lease_until = ?, updated_at = ? WHERE video_id = ? AND step = ?")
            .run(lease, this.stamp(), c.video_id, c.step)
          return { videoId: c.video_id, step: c.step, attempt: c.attempt + 1 }
        }
      }
      return null
    })
  }

  renewLease(videoId: string, step: StepId, leaseMs: number): void {
    const lease = new Date(this.now().getTime() + leaseMs).toISOString()
    this.db.prepare("UPDATE jobs SET lease_until = ? WHERE video_id = ? AND step = ? AND state = 'running'").run(lease, videoId, step)
  }

  setJob(videoId: string, step: StepId, state: JobState, detail: JobDetail): void {
    this.db
      .prepare('UPDATE jobs SET state = ?, detail = ?, lease_until = NULL, updated_at = ? WHERE video_id = ? AND step = ?')
      .run(state, JSON.stringify(detail), this.stamp(), videoId, step)
  }

  /** Au démarrage : les étapes « en cours » dont la réservation a expiré repassent en attente. */
  recoverExpired(): number {
    const r = this.db
      .prepare("UPDATE jobs SET state = 'queued', lease_until = NULL, updated_at = ? WHERE state = 'running' AND (lease_until IS NULL OR lease_until < ?)")
      .run(this.stamp(), this.stamp())
    return Number(r.changes)
  }

  /** Arrêt volontaire : les étapes en cours sont remises en attente pour reprise au prochain lancement. */
  suspendRunning(): void {
    this.db.prepare("UPDATE jobs SET state = 'queued', lease_until = NULL, updated_at = ? WHERE state = 'running'").run(this.stamp())
  }

  cancel(videoId: string): void {
    transaction(this.db, () => {
      this.db
        .prepare("UPDATE jobs SET state = 'cancelled', lease_until = NULL, updated_at = ? WHERE video_id = ? AND state IN ('queued','running','waiting_user','paused','failed')")
        .run(this.stamp(), videoId)
      this.setStatus(videoId, 'cancelled')
    })
  }

  /** Relance après échec ou annulation : seules les étapes non terminées sont refaites. */
  retry(videoId: string): void {
    transaction(this.db, () => {
      this.db
        .prepare("UPDATE jobs SET state = 'queued', detail = '{}', updated_at = ? WHERE video_id = ? AND state <> 'completed'")
        .run(this.stamp(), videoId)
      this.setStatus(videoId, 'producing')
    })
  }
}
