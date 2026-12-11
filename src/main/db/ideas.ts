import { createHash, randomUUID } from 'node:crypto'
import { IdeaInputSchema, type Idea, type IdeaInput, type IdeaStatus } from '@shared/contracts'
import { AppError } from '@shared/result'
import type { Db } from './database'

interface IdeaRow {
  id: string
  channel_id: string
  topic: string
  fingerprint: string
  status: string
  created_at: string
  covered: number
}

/** Empreinte insensible à la casse, aux accents et à la ponctuation, pour repérer un sujet déjà traité. */
export function ideaFingerprint(topic: string): string {
  const normalized = topic
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
  return createHash('sha256').update(normalized).digest('hex').slice(0, 24)
}

const SELECT = `
SELECT i.*, EXISTS (
  SELECT 1 FROM ideas o
  WHERE o.channel_id = i.channel_id AND o.fingerprint = i.fingerprint AND o.rowid < i.rowid
) AS covered
FROM ideas i`

const toIdea = (row: IdeaRow): Idea => ({
  id: row.id,
  channelId: row.channel_id,
  topic: row.topic,
  fingerprint: row.fingerprint,
  status: row.status as IdeaStatus,
  alreadyCovered: row.covered === 1,
  createdAt: row.created_at
})

export class IdeaRepository {
  constructor(private readonly db: Db, private readonly now: () => Date = () => new Date()) {}

  /** Les idées sont toujours lues par chaîne : aucune fuite de contexte entre chaînes. */
  listByChannel(channelId: string): Idea[] {
    const rows = this.db
      .prepare(`${SELECT} WHERE i.channel_id = ? ORDER BY i.created_at DESC`)
      .all(channelId) as unknown as IdeaRow[]
    return rows.map(toIdea)
  }

  create(input: IdeaInput): Idea {
    const data = IdeaInputSchema.parse(input)
    const id = randomUUID()
    this.db
      .prepare('INSERT INTO ideas (id, channel_id, topic, fingerprint, status, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, data.channelId, data.topic, ideaFingerprint(data.topic), 'draft', this.now().toISOString())
    return toIdea(this.db.prepare(`${SELECT} WHERE i.id = ?`).get(id) as unknown as IdeaRow)
  }

  /** Changement manuel : archiver, marquer comme traitée ou remettre en brouillon. « En production » reste réservé à la production. */
  setStatus(id: string, status: Exclude<IdeaStatus, 'in_production'>): Idea {
    const row = this.db.prepare(`${SELECT} WHERE i.id = ?`).get(id) as unknown as IdeaRow | undefined
    if (!row)
      throw new AppError({ code: 'idea.not_found', message: 'Idée introuvable.', kept: 'Aucune donnée n’a été modifiée.', action: 'Recharge la liste des idées.' })
    this.db.prepare('UPDATE ideas SET status = ? WHERE id = ?').run(status, id)
    return toIdea(this.db.prepare(`${SELECT} WHERE i.id = ?`).get(id) as unknown as IdeaRow)
  }
}
