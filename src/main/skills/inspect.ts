import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, extname, join, relative } from 'node:path'
import type { SkillManifest, SkillStyle } from '@shared/skills'

const MAX_SCAN_BYTES = 400_000

/** Lit l'en-tête YAML simple (name, description) d'un SKILL.md. */
export function frontmatter(text: string): Record<string, string> {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  const out: Record<string, string> = {}
  for (const line of m?.[1]?.split(/\r?\n/) ?? []) {
    const kv = line.match(/^([A-Za-z_-]+):\s*(.*)$/)
    if (kv) out[kv[1]!] = kv[2]!.replace(/^["']|["']$/g, '')
  }
  return out
}

function listFiles(root: string): string[] {
  return (readdirSync(root, { recursive: true, encoding: 'utf8' }) as string[]).filter((p) => statSync(join(root, p)).isFile()).map((p) => p.replaceAll('\\', '/'))
}

/** Si l'archive contient un seul dossier racine (cas des ZIP GitHub), on l'utilise. */
export function contentRoot(dir: string): string {
  const entries = readdirSync(dir)
  if (entries.length === 1 && statSync(join(dir, entries[0]!)).isDirectory()) return join(dir, entries[0]!)
  return dir
}

function findEntry(root: string, files: string[]): { entry: string; kind: 'plugin' | 'skill' } | null {
  const market = join(root, '.claude-plugin', 'marketplace.json')
  if (existsSync(market)) {
    try {
      const m = JSON.parse(readFileSync(market, 'utf8')) as { plugins?: { source?: string }[] }
      for (const p of m.plugins ?? []) {
        const src = (p.source ?? '').replace(/^\.\//, '')
        const hit = files.find((f) => f.startsWith(`${src}/skills/`) && f.endsWith('/SKILL.md'))
        if (hit) return { entry: hit, kind: 'plugin' }
      }
    } catch {
      // manifeste illisible : on cherche SKILL.md normalement
    }
  }
  if (files.includes('SKILL.md')) return { entry: 'SKILL.md', kind: 'skill' }
  const nested = files.filter((f) => f.endsWith('/SKILL.md')).sort((a, b) => a.split('/').length - b.split('/').length)[0]
  return nested ? { entry: nested, kind: 'skill' } : null
}

function findStyles(root: string, files: string[], entry: string, name: string): SkillStyle[] {
  const styles: SkillStyle[] = []
  for (const f of files.filter((p) => /^styles\/[^/]+\/style\.json$/.test(p))) {
    try {
      const j = JSON.parse(readFileSync(join(root, f), 'utf8')) as { slug?: string; en?: string; line?: string; category_en?: string }
      const dir = dirname(f)
      styles.push({
        id: j.slug ?? basename(dir),
        name: j.en ?? basename(dir),
        description: [j.category_en, j.line].filter(Boolean).join(' · '),
        guide: files.includes(`${dir}/STYLE.md`) ? `${dir}/STYLE.md` : null,
        poster: files.includes(`${dir}/poster.jpg`) ? `${dir}/poster.jpg` : null
      })
    } catch {
      // style.json illisible : ignoré et signalé par son absence
    }
  }
  if (styles.length === 0) styles.push({ id: 'defaut', name, description: 'Style unique décrit par SKILL.md', guide: entry, poster: null })
  return styles.sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

function scanText(root: string, files: string[], exts: string[]): string {
  let text = ''
  for (const f of files.filter((p) => exts.includes(extname(p).toLowerCase()) || basename(p) === 'SKILL.md')) {
    if (text.length > MAX_SCAN_BYTES * 10) break
    try {
      text += `\n${readFileSync(join(root, f), 'utf8').slice(0, MAX_SCAN_BYTES)}`
    } catch {
      // fichier illisible : ignoré
    }
  }
  return text
}

/** Inspection statique : aucun fichier du Skill n'est exécuté. */
export function inspectSkill(dir: string, source: string, revision: string | null): SkillManifest {
  const root = contentRoot(dir)
  const files = listFiles(root)
  const hash = createHash('sha256')
  let bytes = 0
  for (const f of [...files].sort()) {
    const data = readFileSync(join(root, f))
    bytes += data.length
    hash.update(f).update('\0').update(data)
  }
  const found = findEntry(root, files)
  const fm = found ? frontmatter(readFileSync(join(root, found.entry), 'utf8')) : {}
  const name = fm.name || basename(root)
  const byExt = (e: string[]) => files.filter((f) => e.includes(extname(f).toLowerCase()))
  const shell = byExt(['.sh', '.bash'])
  const python = byExt(['.py'])
  const node = byExt(['.js', '.mjs', '.cjs', '.ts', '.tsx'])
  const text = scanText(root, files, ['.sh', '.py', '.mjs', '.js', '.md'])
  const needs = new Set<string>()
  if (shell.length) needs.add('bash')
  if (python.length || files.some((f) => /^requirements.*\.txt$/.test(basename(f)))) needs.add('python')
  if (node.length || files.includes('package.json')) needs.add('node')
  if (/\bffmpeg\b/i.test(text)) needs.add('ffmpeg')
  if (/\bgit (clone|pull|fetch)\b/.test(text)) needs.add('git')
  if (/remotion/i.test(text)) needs.add('remotion')
  if (/playwright/i.test(text)) needs.add('playwright')
  const downloads = [...new Set(text.match(/https?:\/\/[^\s"')<>`]+/g) ?? [])].filter((u) => /\.(zip|tar\.gz|tgz|onnx|bin|whl)$|github\.com\/[^/]+\/[^/]+(\.git)?$|releases\/download/.test(u)).slice(0, 30)
  return {
    name,
    description: fm.description ?? '',
    source,
    revision,
    digest: hash.digest('hex'),
    kind: found?.kind ?? 'unknown',
    entry: found?.entry ?? null,
    root: relative(dir, root).replaceAll('\\', '/'),
    files: files.length,
    bytes,
    licenses: files.filter((f) => /^(LICENSE|LICENCE|COPYING)/i.test(basename(f)) || f.startsWith('LICENSES/')).slice(0, 30),
    scripts: { shell: shell.length, python: python.length, node: node.length },
    needs: [...needs].sort(),
    downloads,
    styles: findStyles(root, files, found?.entry ?? 'SKILL.md', name),
    capabilities: { formats: ['9:16'], externalVoice: 'unknown', partialRender: 'unknown', unattended: 'unknown', verified: false }
  }
}
