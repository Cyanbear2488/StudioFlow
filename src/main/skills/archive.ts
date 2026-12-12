import { existsSync, lstatSync, mkdirSync, readdirSync } from 'node:fs'
import { isAbsolute, join, relative } from 'node:path'
import { AppError } from '@shared/result'
import { run } from '../process/run'

export const LIMITS = { maxEntries: 20_000, maxBytes: 2 * 1024 ** 3 }

/** tar.exe (bsdtar) fourni par Windows 10 et 11 sait lire les ZIP. */
export const TAR = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar'

const refuse = (message: string, action = 'Vérifie l’archive ou importe le dossier du Skill.') =>
  new AppError({ code: 'skill.archive_refused', message, kept: 'Rien n’a été extrait ni installé.', action })

export interface ArchiveEntry {
  path: string
  size: number
  type: 'file' | 'dir' | 'link' | 'other'
}

/**
 * Analyse une ligne de « tar -tv » (format ls). La date dépend de la langue de Windows (« Dec 10 15:02 »,
 * « déc. 10 15:02 », « 10 déc. 2025 »…) : on ne l'interprète pas, on saute ses trois éléments.
 */
export function parseListing(line: string): ArchiveEntry | null {
  const m = line.match(/^([-dlhcbps])[rwxsStT-]{9}\S*\s+\d+\s+\S+\s+\S+\s+(\d+)\s+\S+\s+\S+\s+\S+\s(.+)$/)
  if (!m) return null
  const kind = m[1]
  const type = kind === '-' ? 'file' : kind === 'd' ? 'dir' : kind === 'l' || kind === 'h' ? 'link' : 'other'
  const path = m[3]!.trimStart().replace(/ -> .*$/, '').replace(/ link to .*$/, '')
  return path ? { path, size: Number(m[2]), type } : null
}

/** Refuse chemins absolus, traversées, liens et archives excessives. */
export function validateEntries(entries: ArchiveEntry[]): void {
  if (entries.length === 0) throw refuse('L’archive est vide ou illisible.')
  if (entries.length > LIMITS.maxEntries) throw refuse(`L’archive contient trop de fichiers (${entries.length}, limite ${LIMITS.maxEntries}).`)
  let total = 0
  for (const e of entries) {
    const p = e.path.replaceAll('\\', '/')
    if (p.startsWith('/') || /^[A-Za-z]:/.test(p) || isAbsolute(p)) throw refuse(`Chemin absolu refusé dans l’archive : ${e.path}`)
    if (p.split('/').includes('..')) throw refuse(`Traversée de répertoire refusée dans l’archive : ${e.path}`)
    if (e.type === 'link') throw refuse(`Lien refusé dans l’archive : ${e.path}`)
    if (e.type === 'other') throw refuse(`Type de fichier spécial refusé : ${e.path}`)
    total += e.size
  }
  if (total > LIMITS.maxBytes) throw refuse(`L’archive décompressée dépasserait ${Math.round(total / 1024 ** 3)} Go (limite 2 Go).`)
}

export async function extractZip(zip: string, dest: string): Promise<void> {
  if (!existsSync(TAR)) throw refuse('tar.exe est introuvable sur ce Windows : extraction impossible.', 'Décompresse le ZIP toi-même puis importe le dossier.')
  const list = await run(TAR, ['-tvf', zip], { timeoutMs: 120_000, maxOutputBytes: 50_000_000, env: { ...process.env, LC_ALL: 'C', LANG: 'C' } })
  if (list.code !== 0) throw refuse(`Archive mal formée ou illisible (${list.stderr.split(/\r?\n/)[0] ?? list.code}).`)
  const lines = list.stdout.split(/\r?\n/).filter((l) => l.trim())
  const entries = lines.map(parseListing)
  const bad = lines.find((_, i) => entries[i] === null)
  if (bad !== undefined) throw refuse(`Liste de l’archive non reconnue : import refusé par prudence (ligne : « ${bad.slice(0, 160)} »).`, 'Clone le dépôt avec git ou décompresse le ZIP, puis importe le dossier avec « Dossier… ».')
  validateEntries(entries as ArchiveEntry[])
  mkdirSync(dest, { recursive: true })
  const x = await run(TAR, ['-xf', zip, '-C', dest], { timeoutMs: 600_000 })
  if (x.code !== 0) throw refuse(`Extraction impossible : ${x.stderr.split(/\r?\n/)[0] ?? x.code}`)
  assertNoLinks(dest)
}

/** Contrôle après copie ou extraction : aucun lien et aucun fichier hors du dossier. */
export function assertNoLinks(root: string): void {
  for (const rel of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    const full = join(root, rel)
    const r = relative(root, full)
    if (r.startsWith('..') || isAbsolute(r)) throw refuse(`Fichier hors du dossier : ${rel}`)
    if (lstatSync(full).isSymbolicLink()) throw refuse(`Lien symbolique refusé : ${rel}`)
  }
}
