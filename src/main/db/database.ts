import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { AppError } from '@shared/result'
import { MIGRATIONS, type Migration } from './migrations'

export type Db = DatabaseSync

export interface OpenOptions {
  /** Dossier où placer les sauvegardes prises avant migration. */
  backupDir: string
  now?: () => Date
  /** Remplaçable dans les tests uniquement. */
  migrations?: Migration[]
}

export interface OpenReport {
  db: Db
  fromVersion: number
  toVersion: number
  backupPath: string | null
}

const sqlString = (value: string) => `'${value.replaceAll("'", "''")}'`

export function openDatabase(file: string, options: OpenOptions): OpenReport {
  const migrations = options.migrations ?? MIGRATIONS
  const LATEST_VERSION = migrations.at(-1)?.version ?? 0
  const db = new DatabaseSync(file)
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;')
  const fromVersion = Number((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version)

  if (fromVersion > LATEST_VERSION) {
    db.close()
    throw new AppError({
      code: 'db.too_new',
      message: `La base de données a été créée par une version plus récente de StudioFlow (schéma ${fromVersion}).`,
      kept: 'Le fichier de base est intact, rien n’a été modifié.',
      action: 'Installe la dernière version de StudioFlow puis relance-la.'
    })
  }

  let backupPath: string | null = null
  if (fromVersion > 0 && fromVersion < LATEST_VERSION) {
    mkdirSync(options.backupDir, { recursive: true })
    const stamp = (options.now?.() ?? new Date()).toISOString().replace(/[:.]/g, '-')
    backupPath = join(options.backupDir, `studioflow-v${fromVersion}-${stamp}.sqlite`)
    db.exec(`VACUUM INTO ${sqlString(backupPath)}`)
  }

  for (const migration of migrations) {
    if (migration.version <= fromVersion) continue
    try {
      db.exec('BEGIN IMMEDIATE')
      db.exec(migration.sql)
      db.exec(`PRAGMA user_version = ${migration.version}`)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      db.close()
      throw new AppError({
        code: 'db.migration_failed',
        message: `La mise à jour de la base (« ${migration.name} ») a échoué : ${(error as Error).message}`,
        kept: backupPath
          ? `Une sauvegarde complète a été faite avant la mise à jour : ${backupPath}`
          : 'La base est restée dans son état précédent (transaction annulée).',
        action: 'Relance StudioFlow. Si l’erreur persiste, transmets ce message et le journal.'
      })
    }
  }
  return { db, fromVersion, toVersion: LATEST_VERSION, backupPath }
}

export function transaction<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
