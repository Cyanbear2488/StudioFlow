import { randomUUID } from 'node:crypto'
import { AutopilotSettingsSchema, type AutopilotRun, type AutopilotSettings, type RunState } from '@shared/autopilot'
import type { Db } from './database'
import { transaction } from './database'

interface RunRow {
  id: string
  channel_id: string
  slot_local: string
  slot_at: string
  state: string
  attempts: number
  idea_id: string | null
  video_id: string | null
  characters: number
  message: string
  updated_at: string
}

const toRun = (r: RunRow): AutopilotRun => ({
  id: r.id,
  channelId: r.channel_id,
  slotLocal: r.slot_local,
  slotAt: r.slot_at,
  state: r.state as RunState,
  attempts: r.attempts,
  ideaId: r.idea_id,
  videoId: r.video_id,
  characters: r.characters,
  message: r.message,
  updatedAt: r.updated_at
})

export interface AutopilotChannel {
  channelId: string
  timezone: string
  settings: AutopilotSettings
  checkedUntil: string | null
}

/** Réglages et créneaux de l'Autopilot. La clé unique (chaîne, créneau local) interdit toute double exécution. */
export class AutopilotRepository {
  constructor(private readonly db: Db, private readonly now: () => Date = () => new Date()) {}

  getSettings(channelId: string): AutopilotSettings {
    const row = this.db.prepare('SELECT settings FROM autopilot WHERE channel_id = ?').get(channelId) as { settings: string } | undefined
    return AutopilotSettingsSchema.parse(row ? JSON.parse(row.settings) : {})
  }

  isEnabled(channelId: string): boolean {
    const row = this.db.prepare('SELECT automation_enabled FROM channels WHERE id = ?').get(channelId) as { automation_enabled: number } | undefined
    return row?.automation_enabled === 1
  }

  /** Activer part de maintenant : aucun créneau passé n'est rattrapé au moment de l'activation. */
  save(channelId: string, enabled: boolean, settings: AutopilotSettings): void {
    const now = this.now().toISOString()
    transaction(this.db, () => {
      const wasEnabled = this.isEnabled(channelId)
      this.db
        .prepare(
          `INSERT INTO autopilot (channel_id, settings, checked_until, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(channel_id) DO UPDATE SET settings = excluded.settings, updated_at = excluded.updated_at,
             checked_until = CASE WHEN ? THEN excluded.checked_until ELSE autopilot.checked_until END`
        )
        .run(channelId, JSON.stringify(AutopilotSettingsSchema.parse(settings)), now, now, enabled && !wasEnabled ? 1 : 0)
      this.db.prepare('UPDATE channels SET automation_enabled = ?, updated_at = ? WHERE id = ?').run(enabled ? 1 : 0, now, channelId)
    })
  }

  enabledChannels(): AutopilotChannel[] {
    const rows = this.db
      .prepare('SELECT c.id, c.timezone, a.settings, a.checked_until FROM channels c JOIN autopilot a ON a.channel_id = c.id WHERE c.automation_enabled = 1')
      .all() as unknown as { id: string; timezone: string; settings: string; checked_until: string | null }[]
    return rows.map((r) => ({ channelId: r.id, timezone: r.timezone, settings: AutopilotSettingsSchema.parse(JSON.parse(r.settings)), checkedUntil: r.checked_until }))
  }

  setCheckedUntil(channelId: string, iso: string): void {
    this.db.prepare('UPDATE autopilot SET checked_until = ? WHERE channel_id = ?').run(iso, channelId)
  }

  /** Réserve un créneau. Renvoie null s'il est déjà réservé (autre tick, autre instance, reprise après veille). */
  reserve(channelId: string, slotLocal: string, slotAt: string, state: 'queued' | 'missed', message = ''): AutopilotRun | null {
    const id = randomUUID()
    const now = this.now().toISOString()
    const res = this.db
      .prepare(
        'INSERT OR IGNORE INTO autopilot_runs (id, channel_id, unique_key, slot_local, slot_at, state, message, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(id, channelId, `${channelId}|${slotLocal}`, slotLocal, slotAt, state, message, now, now)
    return Number(res.changes) === 1 ? this.get(id) : null
  }

  get(id: string): AutopilotRun {
    return toRun(this.db.prepare('SELECT * FROM autopilot_runs WHERE id = ?').get(id) as unknown as RunRow)
  }

  update(id: string, patch: { state: RunState; message?: string; ideaId?: string | null; videoId?: string | null; characters?: number; attempts?: number; nextAttemptAt?: string | null }): AutopilotRun {
    const cur = this.db.prepare('SELECT * FROM autopilot_runs WHERE id = ?').get(id) as unknown as RunRow & { next_attempt_at: string | null }
    this.db
      .prepare('UPDATE autopilot_runs SET state = ?, message = ?, idea_id = ?, video_id = ?, characters = ?, attempts = ?, next_attempt_at = ?, updated_at = ? WHERE id = ?')
      .run(
        patch.state,
        patch.message ?? cur.message,
        patch.ideaId !== undefined ? patch.ideaId : cur.idea_id,
        patch.videoId !== undefined ? patch.videoId : cur.video_id,
        patch.characters ?? cur.characters,
        patch.attempts ?? cur.attempts,
        patch.nextAttemptAt !== undefined ? patch.nextAttemptAt : cur.next_attempt_at,
        this.now().toISOString(),
        id
      )
    return this.get(id)
  }

  /** Créneaux à retenter dont l'heure est venue. */
  /** Relance d'un créneau à la demande du propriétaire (après une action requise, un échec, un arrêt ou un créneau manqué). */
  retryNow(runId: string): boolean {
    const r = this.db
      .prepare("UPDATE autopilot_runs SET state = 'retry', attempts = 0, next_attempt_at = ?, characters = 0, message = 'Relancé par le propriétaire.', updated_at = ? WHERE id = ? AND state IN ('waiting_user', 'failed', 'stopped', 'missed')")
      .run(this.now().toISOString(), this.now().toISOString(), runId)
    return Number(r.changes) > 0
  }

  dueRetries(nowIso: string): AutopilotRun[] {
    const rows = this.db.prepare("SELECT * FROM autopilot_runs WHERE state = 'retry' AND next_attempt_at <= ? ORDER BY slot_at").all(nowIso) as unknown as RunRow[]
    return rows.map(toRun)
  }

  /** Après un arrêt brutal, un créneau resté « en écriture » ou « en attente » est rendu à la nouvelle tentative. */
  recoverInterrupted(nowIso: string): number {
    const res = this.db
      .prepare("UPDATE autopilot_runs SET state = 'retry', next_attempt_at = ?, message = 'Interrompu par un arrêt de StudioFlow : nouvelle tentative.', updated_at = ? WHERE state IN ('queued', 'writing')")
      .run(nowIso, nowIso)
    return Number(res.changes)
  }

  /** Arrêt global : les créneaux non encore lancés sont arrêtés (les vidéos déjà lancées ne sont pas touchées). */
  stopPending(): number {
    const now = this.now().toISOString()
    const res = this.db
      .prepare("UPDATE autopilot_runs SET state = 'stopped', message = 'Automatisation coupée par le propriétaire.', updated_at = ? WHERE state IN ('queued', 'writing', 'retry')")
      .run(now)
    return Number(res.changes)
  }

  /** Caractères ElevenLabs engagés par l'Autopilot de cette chaîne depuis le début du mois (UTC). */
  charactersThisMonth(channelId: string): number {
    const d = this.now()
    const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString()
    const row = this.db
      .prepare("SELECT COALESCE(SUM(characters), 0) AS n FROM autopilot_runs WHERE channel_id = ? AND state IN ('started', 'reserved') AND updated_at >= ?")
      .get(channelId, start) as { n: number }
    return Number(row.n)
  }

  /**
   * Réserve des caractères ElevenLabs dans le budget mensuel, en une transaction : deux créneaux ne peuvent pas
   * dépasser le budget ensemble. Renvoie false (rien réservé) si le budget ne suffit pas.
   */
  reserveCharacters(runId: string, channelId: string, chars: number, budget: number): boolean {
    return transaction(this.db, () => {
      if (this.charactersThisMonth(channelId) + chars > budget) return false
      this.db.prepare("UPDATE autopilot_runs SET state = 'reserved', characters = ?, updated_at = ? WHERE id = ?").run(chars, this.now().toISOString(), runId)
      return true
    })
  }

  /** Libère une réservation qui n'a pas abouti (aucune vidéo créée). */
  releaseCharacters(runId: string): void {
    this.db.prepare("UPDATE autopilot_runs SET characters = 0 WHERE id = ? AND state = 'reserved'").run(runId)
  }

  listRuns(channelId: string, limit = 30): AutopilotRun[] {
    const rows = this.db.prepare('SELECT * FROM autopilot_runs WHERE channel_id = ? ORDER BY slot_at DESC LIMIT ?').all(channelId, limit) as unknown as RunRow[]
    return rows.map(toRun)
  }
}
