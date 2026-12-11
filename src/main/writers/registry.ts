import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_WRITER_ID, parseWriterMarkdown, writerToMarkdown, type WriterInfo } from '@shared/writers'
import { AppError } from '@shared/result'
import { log } from '../log/logger'
import { BUILTIN_WRITERS } from './builtin'

const MAX_FILE = 64 * 1024

export interface WriterIssue {
  file: string
  message: string
}

/**
 * Registre des scripteurs : profils intégrés + profils personnels du dossier de données.
 * Les fichiers sont relus à chaque appel : une modification dans un éditeur est prise en compte sans redémarrer.
 * Un profil personnel est une donnée : il ne change ni budget, ni autorisation, ni destination.
 */
export class WriterRegistry {
  constructor(private readonly dir: string) {}

  private builtins(): WriterInfo[] {
    return BUILTIN_WRITERS.map((md) => ({ ...parseWriterMarkdown(md), builtin: true, file: null, overridesBuiltin: false }))
  }

  /** Profils personnels lisibles, et fichiers refusés avec leur raison. */
  scan(): { writers: WriterInfo[]; issues: WriterIssue[] } {
    const writers: WriterInfo[] = []
    const issues: WriterIssue[] = []
    if (!existsSync(this.dir)) return { writers, issues }
    for (const name of readdirSync(this.dir).sort()) {
      if (!name.toLowerCase().endsWith('.md')) continue
      const file = join(this.dir, name)
      try {
        const raw = readFileSync(file, 'utf8')
        if (raw.length > MAX_FILE) throw new Error('fichier trop volumineux (64 Ko au plus)')
        const p = parseWriterMarkdown(raw, name.slice(0, -3).toLowerCase().replace(/[^a-z0-9-]+/g, '-'))
        writers.push({ ...p, builtin: false, file, overridesBuiltin: false })
      } catch (error) {
        const message = error instanceof Error ? error.message.split('\n')[0]!.slice(0, 200) : 'illisible'
        issues.push({ file, message })
        log('warn', `Scripteur ignoré (${name}) : ${message}`)
      }
    }
    return { writers, issues }
  }

  list(): WriterInfo[] {
    const own = this.scan().writers
    const ids = new Set(own.map((w) => w.id))
    const builtins = this.builtins()
    const builtinIds = new Set(builtins.map((b) => b.id))
    return [
      ...builtins.filter((b) => !ids.has(b.id)),
      ...own.map((w) => ({ ...w, overridesBuiltin: builtinIds.has(w.id) }))
    ]
  }

  /** Profil demandé, sinon le profil par défaut (jamais d'échec : la production continue). */
  get(id: string | null | undefined): WriterInfo {
    const all = this.list()
    return all.find((w) => w.id === id) ?? all.find((w) => w.id === DEFAULT_WRITER_ID) ?? all[0]!
  }

  /** Copie un profil dans le dossier personnel pour le modifier ; ne remplace jamais un fichier existant. */
  duplicate(id: string): WriterInfo {
    const src = this.list().find((w) => w.id === id)
    if (!src)
      throw new AppError({ code: 'writer.missing', message: 'Ce scripteur n’existe plus.', kept: 'Aucun fichier n’a été créé.', action: 'Rafraîchis la liste des scripteurs.' })
    mkdirSync(this.dir, { recursive: true })
    let n = 1
    let newId = `${src.id}-perso`
    while (existsSync(join(this.dir, `${newId}.md`)) || this.list().some((w) => w.id === newId)) newId = `${src.id}-perso-${++n}`
    const file = join(this.dir, `${newId}.md`)
    writeFileSync(file, writerToMarkdown({ ...src, id: newId, name: `${src.name} (perso)`.slice(0, 80) }), { encoding: 'utf8', flag: 'wx' })
    return { ...parseWriterMarkdown(readFileSync(file, 'utf8')), builtin: false, file, overridesBuiltin: false }
  }
}
