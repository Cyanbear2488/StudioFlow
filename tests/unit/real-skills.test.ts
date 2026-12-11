import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { openDatabase } from '../../src/main/db/database'
import { SkillRegistry } from '../../src/main/skills/registry'
import { toolAvailability } from '../../src/main/services/diagnostics'
import { dataPaths, ensureDataDirs } from '../../src/main/services/paths'
import { tempDir } from './helpers'

// Service réel (GitHub, gratuit, lecture seule) : désactivé par défaut. STUDIOFLOW_REAL_SKILLS=1 pour l'activer.
describe.skipIf(process.env.STUDIOFLOW_REAL_SKILLS !== '1')('import réel des deux dépôts de référence', () => {
  it('importe et inspecte Lemo Opuscar et Claude Animated Shorts', async () => {
    const t = tempDir()
    const paths = dataPaths(join(t.dir, 'données'))
    ensureDataDirs(paths)
    const { db } = openDatabase(paths.database, { backupDir: paths.backups })
    try {
      const reg = new SkillRegistry(db, paths, toolAvailability)
      for (const url of ['https://github.com/lemomo-ai/lemo-opuscar', 'https://github.com/mromidev/claude-animated-shorts']) {
        const s = await reg.import({ kind: 'github', url })
        const m = s.manifest
        console.log(
          JSON.stringify({ id: s.id, revision: m.revision, kind: m.kind, entry: m.entry, files: m.files, mo: Math.round(m.bytes / 1e6), styles: m.styles.length, scripts: m.scripts, needs: m.needs, missing: s.requirements.filter((r) => !r.available).map((r) => r.id), downloads: m.downloads.slice(0, 5), licenses: m.licenses.length })
        )
        expect(m.entry).toBeTruthy()
      }
    } finally {
      db.close()
      t.cleanup()
    }
  }, 600_000)
})
