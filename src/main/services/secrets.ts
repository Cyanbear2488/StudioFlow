import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { safeStorage } from 'electron'
import { AppError } from '@shared/result'
import { registerSecret } from '../log/redact'

export type SecretName = 'elevenlabs'

/**
 * Secrets chiffrés par le coffre Windows (DPAPI, via safeStorage d'Electron),
 * stockés hors de SQLite, des journaux et des exports, dans le profil utilisateur.
 */
export class SecretStore {
  private readonly dir: string
  constructor(userDataDir: string) {
    this.dir = join(userDataDir, 'coffre')
  }

  private file(name: SecretName) {
    return join(this.dir, `${name}.bin`)
  }

  available(): boolean {
    return safeStorage.isEncryptionAvailable()
  }

  has(name: SecretName): boolean {
    return existsSync(this.file(name))
  }

  set(name: SecretName, value: string): void {
    if (!this.available())
      throw new AppError({
        code: 'secret.unavailable',
        message: 'Le chiffrement Windows (DPAPI) n’est pas disponible pour cette session.',
        kept: 'Aucune clé n’a été enregistrée.',
        action: 'Ouvre une session Windows normale (pas un compte invité) puis réessaie.'
      })
    mkdirSync(this.dir, { recursive: true })
    const tmp = `${this.file(name)}.tmp`
    writeFileSync(tmp, safeStorage.encryptString(value))
    renameSync(tmp, this.file(name))
    registerSecret(value)
  }

  get(name: SecretName): string | null {
    if (!this.has(name) || !this.available()) return null
    try {
      const value = safeStorage.decryptString(readFileSync(this.file(name)))
      registerSecret(value)
      return value
    } catch {
      return null
    }
  }

  remove(name: SecretName): void {
    rmSync(this.file(name), { force: true })
  }
}
