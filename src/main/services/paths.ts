import { mkdirSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, win32 } from 'node:path'

/** Arborescence de StudioFlow dans le dossier de données choisi. */
export function dataPaths(dataDir: string) {
  return {
    root: dataDir,
    database: join(dataDir, 'studioflow.sqlite'),
    backups: join(dataDir, 'sauvegardes'),
    logs: join(dataDir, 'journaux'),
    temp: join(dataDir, 'temporaire'),
    diagnostics: join(dataDir, 'diagnostics'),
    channels: join(dataDir, 'chaines'),
    skills: join(dataDir, 'skills'),
    claude: join(dataDir, 'claude'),
    /** Scripteurs personnels (profils Markdown modifiables). */
    writers: join(dataDir, 'scripteurs')
  }
}
export type DataPaths = ReturnType<typeof dataPaths>

export function ensureDataDirs(paths: DataPaths): void {
  for (const dir of Object.values(paths)) if (!dir.endsWith('.sqlite')) mkdirSync(dir, { recursive: true })
}

/** Vrai si target est base ou se trouve dans base (après résolution, sans traversée). */
export function isInside(base: string, target: string): boolean {
  // Chemins Windows (« C:\… ») : règles Windows, même quand les tests tournent ailleurs.
  const p = /^[A-Za-z]:[\\/]/.test(base) ? win32 : { relative, resolve, isAbsolute }
  const rel = p.relative(p.resolve(base), p.resolve(target))
  return rel === '' || (!rel.startsWith('..') && !p.isAbsolute(rel))
}

/** Médias rangés par chaîne, vidéo et version ; sources, temporaires, rendus et exports séparés. */
export function videoDirs(paths: DataPaths, channelId: string, videoId: string, version: number) {
  const base = join(paths.channels, channelId, 'videos', videoId, `v${version}`)
  return { base, sources: join(base, 'sources'), temp: join(base, 'temporaire'), renders: join(base, 'rendus'), exports: join(base, 'exports') }
}

/** Images de la chaîne (mascotte, objets) injectées dans les pages de scène écrites par Claude. */
export function channelImagesDir(paths: DataPaths, channelId: string): string {
  return join(paths.channels, channelId, 'images')
}
