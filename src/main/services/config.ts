import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { z } from 'zod'

const ConfigSchema = z.object({
  dataDir: z.string().nullable().default(null),
  trayNoticeShown: z.boolean().default(false),
  /** Lancement de Claude Code sans surveillance : désactivé tant que le propriétaire ne l'active pas. */
  claudeUnattended: z.boolean().default(false),
  /** Coupure globale de l'automatisation (Autopilot de toutes les chaînes). */
  automationPaused: z.boolean().default(false)
})
export type AppConfig = z.infer<typeof ConfigSchema>

/** Petite configuration locale (aucun secret) dans le dossier utilisateur d'Electron. */
export class ConfigStore {
  private readonly file: string
  private value: AppConfig

  constructor(userDataDir: string) {
    this.file = join(userDataDir, 'studioflow-config.json')
    this.value = this.read()
  }

  private read(): AppConfig {
    try {
      return ConfigSchema.parse(JSON.parse(readFileSync(this.file, 'utf8')))
    } catch {
      return ConfigSchema.parse({})
    }
  }

  get(): AppConfig {
    return this.value
  }

  update(patch: Partial<AppConfig>): AppConfig {
    this.value = ConfigSchema.parse({ ...this.value, ...patch })
    mkdirSync(dirname(this.file), { recursive: true })
    const tmp = `${this.file}.tmp`
    writeFileSync(tmp, JSON.stringify(this.value, null, 2), 'utf8')
    renameSync(tmp, this.file)
    return this.value
  }
}
