import { mkdirSync } from 'node:fs'
import { AppError } from '@shared/result'
import { ArtifactRepository } from '../db/artifacts'
import { ChannelRepository } from '../db/channels'
import { openDatabase, type Db } from '../db/database'
import { IdeaRepository } from '../db/ideas'
import { VideoRepository } from '../db/videos'
import { log, setLogDir } from '../log/logger'
import { ConfigStore } from '../services/config'
import { dataPaths, ensureDataDirs, type DataPaths } from '../services/paths'

export interface Workspace {
  paths: DataPaths
  db: Db
  channels: ChannelRepository
  ideas: IdeaRepository
  videos: VideoRepository
  artifacts: ArtifactRepository
}

/** État de l'application : la configuration locale et l'espace de travail ouvert. */
export class AppContext {
  workspace: Workspace | null = null
  private listeners: ((ws: Workspace | null) => void)[] = []

  constructor(readonly config: ConfigStore, readonly version: string) {}

  onWorkspaceChange(listener: (ws: Workspace | null) => void): void {
    this.listeners.push(listener)
  }

  openWorkspace(dataDir: string): Workspace {
    this.close()
    try {
      mkdirSync(dataDir, { recursive: true })
    } catch (error) {
      throw new AppError({
        code: 'workspace.unwritable',
        message: `Impossible de créer le dossier de données « ${dataDir} » (${(error as NodeJS.ErrnoException).code ?? 'erreur'}).`,
        kept: 'Aucun fichier n’a été créé ni modifié.',
        action: 'Choisis un dossier sur lequel tu as les droits d’écriture.'
      })
    }
    const paths = dataPaths(dataDir)
    ensureDataDirs(paths)
    setLogDir(paths.logs)
    const report = openDatabase(paths.database, { backupDir: paths.backups })
    if (report.backupPath) log('info', `Base sauvegardée avant migration : ${report.backupPath}`)
    if (report.fromVersion !== report.toVersion) log('info', `Schéma migré de ${report.fromVersion} vers ${report.toVersion}`)
    const db = report.db
    this.workspace = {
      paths,
      db,
      channels: new ChannelRepository(db),
      ideas: new IdeaRepository(db),
      videos: new VideoRepository(db),
      artifacts: new ArtifactRepository(db)
    }
    for (const l of this.listeners) l(this.workspace)
    return this.workspace
  }

  requireWorkspace(): Workspace {
    if (!this.workspace)
      throw new AppError({
        code: 'workspace.missing',
        message: 'Aucun dossier de données n’est configuré.',
        kept: 'Rien n’a été enregistré.',
        action: 'Termine l’écran Bienvenue en choisissant un dossier.'
      })
    return this.workspace
  }

  close(): void {
    if (this.workspace) for (const l of this.listeners) l(null)
    try {
      this.workspace?.db.close()
    } catch {
      // déjà fermée
    }
    this.workspace = null
  }
}
