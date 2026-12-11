import { randomUUID } from 'node:crypto'
import {
  ChannelInputSchema,
  ChannelSettingsSchema,
  type Channel,
  type ChannelInput,
  type Language
} from '@shared/contracts'
import { AppError } from '@shared/result'
import type { Db } from './database'

interface ChannelRow {
  id: string
  name: string
  language: string
  timezone: string
  settings: string
  automation_enabled: number
  created_at: string
  updated_at: string
}

const toChannel = (row: ChannelRow): Channel => ({
  id: row.id,
  name: row.name,
  language: row.language as Language,
  timezone: row.timezone,
  settings: ChannelSettingsSchema.parse(JSON.parse(row.settings)),
  automationEnabled: row.automation_enabled === 1,
  createdAt: row.created_at,
  updatedAt: row.updated_at
})

const notFound = (id: string) =>
  new AppError({
    code: 'channel.not_found',
    message: `La chaîne demandée est introuvable (${id}).`,
    kept: 'Aucune donnée n’a été modifiée.',
    action: 'Recharge la liste des chaînes.'
  })

export class ChannelRepository {
  constructor(private readonly db: Db, private readonly now: () => Date = () => new Date()) {}

  list(): Channel[] {
    const rows = this.db.prepare('SELECT * FROM channels ORDER BY created_at, name').all() as unknown as ChannelRow[]
    return rows.map(toChannel)
  }

  get(id: string): Channel {
    const row = this.db.prepare('SELECT * FROM channels WHERE id = ?').get(id) as ChannelRow | undefined
    if (!row) throw notFound(id)
    return toChannel(row)
  }

  create(input: ChannelInput): Channel {
    const data = ChannelInputSchema.parse(input)
    this.assertUniqueName(data.name)
    const id = randomUUID()
    const stamp = this.now().toISOString()
    this.db
      .prepare(
        'INSERT INTO channels (id, name, language, timezone, settings, automation_enabled, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)'
      )
      .run(id, data.name, data.language, data.timezone, JSON.stringify(data.settings), stamp, stamp)
    return this.get(id)
  }

  update(id: string, patch: Partial<ChannelInput>): Channel {
    const current = this.get(id)
    const merged = ChannelInputSchema.parse({
      name: patch.name ?? current.name,
      language: patch.language ?? current.language,
      timezone: patch.timezone ?? current.timezone,
      settings: { ...current.settings, ...(patch.settings ?? {}) }
    })
    if (merged.name.toLocaleLowerCase('fr') !== current.name.toLocaleLowerCase('fr')) this.assertUniqueName(merged.name)
    this.db
      .prepare('UPDATE channels SET name = ?, language = ?, timezone = ?, settings = ?, updated_at = ? WHERE id = ?')
      .run(merged.name, merged.language, merged.timezone, JSON.stringify(merged.settings), this.now().toISOString(), id)
    return this.get(id)
  }

  /** Copie les réglages éditoriaux uniquement : ni secrets, ni statistiques, ni automatisation. */
  duplicate(id: string): Channel {
    const source = this.get(id)
    let name = `${source.name} (copie)`
    for (let n = 2; this.nameExists(name); n++) name = `${source.name} (copie ${n})`
    return this.create({ name, language: source.language, timezone: source.timezone, settings: source.settings })
  }

  private nameExists(name: string): boolean {
    const rows = this.db.prepare('SELECT name FROM channels').all() as unknown as { name: string }[]
    const wanted = name.toLocaleLowerCase('fr')
    return rows.some((r) => r.name.toLocaleLowerCase('fr') === wanted)
  }

  private assertUniqueName(name: string): void {
    if (this.nameExists(name))
      throw new AppError({
        code: 'channel.duplicate_name',
        message: `Une chaîne s’appelle déjà « ${name} ».`,
        kept: 'La chaîne existante n’a pas été modifiée.',
        action: 'Choisis un autre nom ou ouvre la chaîne existante.'
      })
  }
}
