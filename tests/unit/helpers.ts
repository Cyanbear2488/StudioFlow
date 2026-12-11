import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Dossier temporaire isolé dont le nom contient espaces et accents (chemins Windows réels). */
export function tempDir(): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), 'StudioFlow essai é à '))
  return {
    dir,
    cleanup: () => {
      try {
        rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
      } catch (e) {
        throw new Error(`${(e as Error).message} :: ${JSON.stringify(readdirSync(dir, { recursive: true }))}`, { cause: e })
      }
    }
  }
}
