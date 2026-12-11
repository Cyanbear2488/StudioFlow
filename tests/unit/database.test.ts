import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it } from 'vitest'
import { ChannelRepository } from '../../src/main/db/channels'
import { openDatabase } from '../../src/main/db/database'
import { IdeaRepository, ideaFingerprint } from '../../src/main/db/ideas'
import { LATEST_VERSION } from '../../src/main/db/migrations'
import { AppError } from '../../src/shared/result'
import { tempDir } from './helpers'

let cleanups: (() => void)[] = []
afterEach(() => {
  const pending = cleanups.reverse()
  cleanups = []
  pending.forEach((c) => c())
})

function setup() {
  const t = tempDir()
  const report = openDatabase(join(t.dir, 'studioflow.sqlite'), { backupDir: join(t.dir, 'sauvegardes') })
  cleanups.push(() => {
    try {
      report.db.close()
    } catch {
      /* déjà fermée */
    }
    t.cleanup()
  })
  return { ...t, ...report, channels: new ChannelRepository(report.db), ideas: new IdeaRepository(report.db) }
}

describe('base de données', () => {
  it('crée le schéma sur une base vide sans sauvegarde inutile', () => {
    const s = setup()
    expect(s.fromVersion).toBe(0)
    expect(s.toVersion).toBe(LATEST_VERSION)
    expect(s.backupPath).toBeNull()
    expect(Number((s.db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number }).foreign_keys)).toBe(1)
  })

  it('persiste les données après fermeture et réouverture (redémarrage)', () => {
    const s = setup()
    const ch = s.channels.create({ name: 'Histoires du soir', language: 'fr' })
    s.ideas.create({ channelId: ch.id, topic: 'Une ville où chaque mensonge change la couleur du ciel' })
    s.db.close()
    const again = openDatabase(join(s.dir, 'studioflow.sqlite'), { backupDir: join(s.dir, 'sauvegardes') })
    cleanups.push(() => again.db.close())
    expect(new ChannelRepository(again.db).list().map((c) => c.name)).toEqual(['Histoires du soir'])
    expect(new IdeaRepository(again.db).listByChannel(ch.id)).toHaveLength(1)
  })

  it('sauvegarde la base avant une migration et annule une migration défectueuse', () => {
    const t = tempDir()
    cleanups.push(t.cleanup)
    const file = join(t.dir, 'studioflow.sqlite')
    const backupDir = join(t.dir, 'sauvegardes d’été')
    const v1 = [{ version: 1, name: 'un', sql: "CREATE TABLE notes (x TEXT); INSERT INTO notes VALUES ('gardé');" }]
    openDatabase(file, { backupDir, migrations: v1 }).db.close()

    const broken = [...v1, { version: 2, name: 'cassée', sql: 'CREATE TABLE autre (y); SELECT * FROM table_inexistante;' }]
    expect(() => openDatabase(file, { backupDir, migrations: broken })).toThrow(/sauvegarde|mise à jour/)
    expect(readdirSync(backupDir)).toHaveLength(1)
    const check = new DatabaseSync(file)
    expect(Number((check.prepare('PRAGMA user_version').get() as { user_version: number }).user_version)).toBe(1)
    expect(check.prepare("SELECT name FROM sqlite_master WHERE name = 'autre'").get()).toBeUndefined()
    check.close()

    const good = [...v1, { version: 2, name: 'deux', sql: 'ALTER TABLE notes ADD COLUMN y TEXT;' }]
    const r = openDatabase(file, { backupDir, migrations: good })
    r.db.close()
    expect(r.backupPath && existsSync(r.backupPath)).toBeTruthy()
    const saved = new DatabaseSync(r.backupPath!)
    expect(saved.prepare('SELECT x FROM notes').get()).toEqual({ x: 'gardé' })
    saved.close()
  })

  it('refuse une base créée par une version plus récente sans la modifier', () => {
    const t = tempDir()
    cleanups.push(t.cleanup)
    const file = join(t.dir, 'studioflow.sqlite')
    const db = new DatabaseSync(file)
    db.exec(`PRAGMA user_version = ${LATEST_VERSION + 5}`)
    db.close()
    expect(() => openDatabase(file, { backupDir: t.dir })).toThrow(AppError)
  })
})

describe('chaînes', () => {
  it('isole les idées entre deux chaînes', () => {
    const s = setup()
    const a = s.channels.create({ name: 'Histoires du soir', language: 'fr', settings: { tone: 'doux' } })
    const b = s.channels.create({ name: 'Science express', language: 'en', settings: { tone: 'rapide' } })
    s.ideas.create({ channelId: a.id, topic: 'Le ciel qui change de couleur' })
    s.ideas.create({ channelId: b.id, topic: 'Why bridges sway' })
    expect(s.ideas.listByChannel(a.id).map((i) => i.topic)).toEqual(['Le ciel qui change de couleur'])
    expect(s.ideas.listByChannel(b.id).map((i) => i.topic)).toEqual(['Why bridges sway'])
    expect(s.channels.get(a.id).settings.tone).toBe('doux')
    expect(s.channels.get(b.id).language).toBe('en')
  })

  it('refuse un nom en double, sans tenir compte de la casse', () => {
    const s = setup()
    s.channels.create({ name: 'Histoires du soir' })
    expect(() => s.channels.create({ name: 'HISTOIRES DU SOIR' })).toThrow(/existe|déjà/)
  })

  it('duplique les réglages sans activer l’automatisation', () => {
    const s = setup()
    const a = s.channels.create({ name: 'Contes', settings: { tone: 'doux', excludedTopics: ['politique'] } })
    const copy = s.channels.duplicate(a.id)
    const copy2 = s.channels.duplicate(a.id)
    expect(copy.name).toBe('Contes (copie)')
    expect(copy2.name).toBe('Contes (copie 2)')
    expect(copy.settings.excludedTopics).toEqual(['politique'])
    expect(copy.automationEnabled).toBe(false)
    expect(s.ideas.listByChannel(copy.id)).toEqual([])
  })

  it('met à jour partiellement les réglages', () => {
    const s = setup()
    const a = s.channels.create({ name: 'Contes', settings: { tone: 'doux', audience: 'adultes' } })
    const u = s.channels.update(a.id, { settings: { tone: 'drôle' } as never })
    expect(u.settings.tone).toBe('drôle')
    expect(u.settings.audience).toBe('adultes')
  })
})

describe('idées', () => {
  it('reconnaît un sujet déjà noté malgré casse, accents et ponctuation', () => {
    expect(ideaFingerprint('Une ville où chaque MENSONGE…')).toBe(ideaFingerprint('une ville ou chaque mensonge'))
    const s = setup()
    const ch = s.channels.create({ name: 'Contes' })
    const first = s.ideas.create({ channelId: ch.id, topic: 'Le ciel menteur' })
    const second = s.ideas.create({ channelId: ch.id, topic: 'le ciel  MENTEUR !' })
    expect(first.alreadyCovered).toBe(false)
    expect(second.alreadyCovered).toBe(true)
  })

  it('refuse une idée trop courte', () => {
    const s = setup()
    const ch = s.channels.create({ name: 'Contes' })
    expect(() => s.ideas.create({ channelId: ch.id, topic: 'a' })).toThrow()
  })

  it('archive, marque comme traitée puis remet à produire ; refuse une idée inconnue', () => {
    const s = setup()
    const ch = s.channels.create({ name: 'Contes' })
    const idea = s.ideas.create({ channelId: ch.id, topic: 'Le phare qui compte les bateaux' })
    expect(s.ideas.setStatus(idea.id, 'archived').status).toBe('archived')
    expect(s.ideas.setStatus(idea.id, 'done').status).toBe('done')
    expect(s.ideas.setStatus(idea.id, 'draft').status).toBe('draft')
    expect(() => s.ideas.setStatus('inconnue-0000', 'done')).toThrow(AppError)
  })
})
