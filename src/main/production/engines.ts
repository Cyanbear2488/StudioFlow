import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { ENGINE_LABELS, type Engine } from '@shared/production'
import { AppError } from '@shared/result'

/** Dossier du moteur 3D : ressources de l'installateur, sinon dossier du projet. */
export function cinemaRoot(): string {
  if (process.env.STUDIOFLOW_CINEMA_DIR) return process.env.STUDIOFLOW_CINEMA_DIR
  const packaged = process.resourcesPath ? join(process.resourcesPath, 'cinema') : null
  return packaged && existsSync(join(packaged, 'render.cjs')) ? packaged : join(__dirname, '..', '..', 'cinema')
}

/** Chrome ou Edge utilisés par Remotion (même ordre que cinema/render.cjs). */
export function findBrowser(env: NodeJS.ProcessEnv = process.env, exists: (p: string) => boolean = existsSync): string | null {
  const list = [env.STUDIOFLOW_BROWSER]
  for (const k of ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA']) {
    const base = env[k]
    if (!base) continue
    list.push(join(base, 'Google/Chrome/Application/chrome.exe'), join(base, 'Microsoft/Edge/Application/msedge.exe'))
  }
  list.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
  return list.find((p): p is string => Boolean(p) && exists(p!)) ?? null
}

export interface EngineCheck {
  ok: boolean
  /** Dépendances manquantes, nommées. */
  missing: string[]
}

/**
 * Vérifie, AVANT la voix (donc avant toute dépense), que le moteur choisi peut produire la vidéo.
 * Les moteurs qui dépendent de Claude (page-claude) sont vérifiés par l'accès Skill / style du runner.
 */
export function checkEngine(engine: Engine, opts: { root?: string; env?: NodeJS.ProcessEnv; exists?: (p: string) => boolean } = {}): EngineCheck {
  const exists = opts.exists ?? existsSync
  const missing: string[] = []
  if (engine === 'scene-3d') {
    const root = opts.root ?? cinemaRoot()
    if (!exists(join(root, 'render.cjs'))) missing.push('moteur 3D (cinema/render.cjs)')
    for (const m of ['remotion', '@remotion/renderer', '@remotion/bundler', 'three'])
      if (!exists(join(root, 'node_modules', m, 'package.json'))) missing.push(`module ${m} (npm ci --prefix cinema)`)
    if (!findBrowser(opts.env, exists)) missing.push('Google Chrome ou Microsoft Edge')
  }
  if (engine === 'natif') missing.push('adaptateur natif du Skill (pas encore disponible dans cette version)')
  return { ok: missing.length === 0, missing }
}

export function engineUnavailable(engine: Engine, check: EngineCheck): AppError {
  return new AppError({
    code: 'engine.unavailable',
    message: `${ENGINE_LABELS[engine]} indisponible : ${check.missing.join(', ')}.`,
    kept: 'Le script est conservé. Aucune voix n’a été synthétisée, rien n’a été facturé.',
    action: engine === 'natif' ? 'Choisis un autre moteur (fichier guidé ou page animée).' : 'Installe l’élément manquant ou choisis un autre moteur puis relance.'
  })
}
