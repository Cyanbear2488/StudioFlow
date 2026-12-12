import { existsSync } from 'node:fs'
import { delimiter, join } from 'node:path'

/**
 * Chemin de Claude Code. Sous Windows, Node ne lance pas un « claude.cmd » (raccourci npm) sans shell,
 * et StudioFlow n'utilise jamais de shell : on cherche donc le vrai programme claude.exe.
 * Ordre : variable STUDIOFLOW_CLAUDE, claude.exe dans le PATH, installation officielle (~\.local\bin),
 * paquet npm global (le .exe livré à côté du raccourci claude.cmd). Sinon « claude » (Linux, macOS).
 * Relu à chaque appel : une installation faite pendant que l'app tourne est vue au prochain « Revérifier ».
 */
export function claudeBin(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform, exists: (p: string) => boolean = existsSync): string {
  const forced = env.STUDIOFLOW_CLAUDE?.trim()
  if (forced && exists(forced)) return forced
  if (platform !== 'win32') return 'claude'
  const path = (env.Path ?? env.PATH ?? '').split(delimiter).map((d) => d.trim().replace(/^"|"$/g, '')).filter(Boolean)
  const npmExe = (dir: string) => join(dir, 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe')
  const candidates = [
    ...path.map((d) => join(d, 'claude.exe')),
    ...(env.USERPROFILE ? [join(env.USERPROFILE, '.local', 'bin', 'claude.exe')] : []),
    ...(env.APPDATA ? [npmExe(join(env.APPDATA, 'npm'))] : []),
    ...path.filter((d) => exists(join(d, 'claude.cmd'))).map(npmExe)
  ]
  return candidates.find((c) => exists(c)) ?? 'claude'
}
