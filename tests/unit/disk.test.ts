import { describe, expect, it } from 'vitest'
import { diskFullError, ensureFreeSpace, freeBytes } from '../../src/main/services/disk'
import { AppError } from '../../src/shared/result'
import { tempDir } from './helpers'

describe('disque plein (doublure de statfs)', () => {
  it('refuse de démarrer sous le seuil et explique ce qui est conservé', () => {
    const almostFull = () => ({ bavail: 100, bsize: 4096 }) // 400 Ko
    try {
      ensureFreeSpace('D:\\Données StudioFlow', 1024 ** 3, almostFull)
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(AppError)
      const info = (e as AppError).info
      expect(info.code).toBe('disk.low')
      expect(info.message).toMatch(/0,0 Go libres, 1,0 Go nécessaires/)
      expect(info.kept).toMatch(/conservés/)
    }
    expect(() => ensureFreeSpace('D:\\x', 1024 ** 3, () => ({ bavail: 10n ** 9n, bsize: 4096n }))).not.toThrow()
  })

  it('mesure réelle sur un dossier avec espaces et accents, et lecteur illisible toléré', () => {
    const t = tempDir()
    try {
      expect(freeBytes(t.dir)).toBeGreaterThan(0)
    } finally {
      t.cleanup()
    }
    expect(() =>
      ensureFreeSpace('\\\\serveur\\partage', 1024 ** 3, () => {
        throw new Error('EPERM')
      })
    ).not.toThrow()
  })

  it('traduit ENOSPC en message utile, ignore les autres erreurs', () => {
    expect(diskFullError(Object.assign(new Error('write'), { code: 'ENOSPC' }))?.info.code).toBe('disk.full')
    expect(diskFullError(Object.assign(new Error('write'), { code: 'EACCES' }))).toBeNull()
  })
})
