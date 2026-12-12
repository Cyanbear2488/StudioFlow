import { randomBytes } from 'node:crypto'
import { cpSync, createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { Requirement, Skill, SkillImportInput, SkillManifest, SkillState } from '@shared/skills'
import { AppError } from '@shared/result'
import type { Db } from '../db/database'
import { transaction } from '../db/database'
import type { DataPaths } from '../services/paths'
import { assertNoLinks, extractZip } from './archive'
import { contentRoot, inspectSkill } from './inspect'

const MAX_DOWNLOAD = 500 * 1024 ** 2

const REQUIREMENT_HELP: Record<string, string> = {
  bash: 'Installe Git pour Windows (Git Bash) ; WSL n’a aucune distribution sur ce poste.',
  python: 'Installe Python 3.12 depuis python.org (l’alias Microsoft Store ne suffit pas).',
  node: 'Installe Node.js LTS.',
  ffmpeg: 'Installe FFmpeg (winget install Gyan.FFmpeg).',
  git: 'Installe Git pour Windows.',
  remotion: 'Projet Remotion à créer avec npm dans un dossier dédié (non automatisé).',
  playwright: 'StudioFlow utilise son propre moteur de capture ; le rendu natif du Skill n’est pas encore pris en charge.'
}

interface SkillRow {
  id: string
  source: string
  revision: string | null
  digest: string
  manifest: string
  approval_state: string
  created_at: string
}

export const slugify = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'skill'

/** Analyse une URL GitHub : https://github.com/proprio/depot[/tree/ref]. */
export function parseGitHubUrl(url: string): { owner: string; repo: string; ref: string | null } {
  const m = url.match(/^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?:\/tree\/([^?#]+))?\/?$/)
  if (!m)
    throw new AppError({ code: 'skill.url', message: 'Adresse GitHub non reconnue.', kept: 'Rien n’a été téléchargé.', action: 'Utilise une adresse du type https://github.com/proprio/depot.' })
  return { owner: m[1]!, repo: m[2]!, ref: m[3] ?? null }
}

export class SkillRegistry {
  constructor(
    private readonly db: Db,
    private readonly paths: DataPaths,
    private readonly tools: () => Promise<Record<string, boolean>>,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  private inspectionDir() {
    const d = join(this.paths.skills, '_inspection', randomBytes(6).toString('hex'))
    mkdirSync(d, { recursive: true })
    return d
  }

  async import(input: SkillImportInput): Promise<Skill> {
    const zone = this.inspectionDir()
    try {
      let source: string
      let revision: string | null = null
      if (input.kind === 'folder') {
        if (!existsSync(input.path) || !statSync(input.path).isDirectory())
          throw new AppError({ code: 'skill.folder', message: 'Ce dossier n’existe pas.', kept: 'Rien n’a été importé.', action: 'Choisis le dossier qui contient SKILL.md.' })
        // Copie sans suivre les liens : un lien vers l'extérieur est refusé ensuite.
        cpSync(input.path, join(zone, 'contenu'), { recursive: true, dereference: false, verbatimSymlinks: true, filter: (s) => !/[\\/](node_modules|\.git)([\\/]|$)/.test(s) })
        assertNoLinks(join(zone, 'contenu'))
        source = `dossier:${input.path}`
      } else if (input.kind === 'zip') {
        await extractZip(input.path, join(zone, 'contenu'))
        source = `zip:${input.path}`
      } else {
        const gh = parseGitHubUrl(input.url)
        revision = await this.resolveCommit(gh.owner, gh.repo, gh.ref)
        const zip = join(zone, 'source.zip')
        await this.download(`https://codeload.github.com/${gh.owner}/${gh.repo}/zip/${revision}`, zip)
        await extractZip(zip, join(zone, 'contenu'))
        rmSync(zip, { force: true })
        source = `https://github.com/${gh.owner}/${gh.repo}`
      }
      const manifest = inspectSkill(join(zone, 'contenu'), source, revision)
      if (!manifest.entry)
        throw new AppError({ code: 'skill.no_entry', message: 'Aucun SKILL.md trouvé : ce n’est pas un Skill Claude.', kept: 'Rien n’a été installé.', action: 'Vérifie que tu importes le bon dossier ou la bonne archive.' })
      const existing = this.db.prepare('SELECT id FROM skills WHERE digest = ?').get(manifest.digest) as { id: string } | undefined
      if (existing) return this.get(existing.id)
      const slug = slugify(manifest.name)
      const tag = (revision ?? manifest.digest).slice(0, 12)
      const id = `${slug}@${tag}`
      const dest = join(this.paths.skills, slug, tag)
      rmSync(dest, { recursive: true, force: true })
      mkdirSync(join(this.paths.skills, slug), { recursive: true })
      renameSync(join(zone, 'contenu'), dest)
      const isFirst = !(this.db.prepare("SELECT 1 FROM skills WHERE id LIKE ? || '@%'").get(slug) as unknown)
      this.db
        .prepare('INSERT INTO skills (id, source, revision, digest, manifest, approval_state, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(id, source, revision, manifest.digest, JSON.stringify(manifest), isFirst ? 'approved' : 'inspected', new Date().toISOString())
      return this.get(id)
    } finally {
      rmSync(zone, { recursive: true, force: true, maxRetries: 3 })
    }
  }

  private async resolveCommit(owner: string, repo: string, ref: string | null): Promise<string> {
    const res = await this.fetchImpl(`https://api.github.com/repos/${owner}/${repo}/commits/${encodeURIComponent(ref ?? 'HEAD')}`, {
      headers: { 'User-Agent': 'StudioFlow', Accept: 'application/vnd.github+json' }
    }).catch((e: Error) => {
      throw new AppError({ code: 'skill.network', message: `GitHub injoignable (${e.message}).`, kept: 'Rien n’a été téléchargé.', action: 'Vérifie la connexion ou importe un ZIP.' })
    })
    if (!res.ok)
      throw new AppError({ code: 'skill.github', message: `GitHub a répondu ${res.status} pour ${owner}/${repo}.`, kept: 'Rien n’a été téléchargé.', action: 'Vérifie l’adresse, la branche, ou importe un ZIP.' })
    const j = (await res.json()) as { sha?: string }
    if (!j.sha || !/^[0-9a-f]{40}$/.test(j.sha)) throw new AppError({ code: 'skill.github', message: 'Révision GitHub introuvable.', kept: 'Rien n’a été téléchargé.', action: 'Réessaie.' })
    return j.sha
  }

  private async download(url: string, dest: string): Promise<void> {
    const res = await this.fetchImpl(url, { headers: { 'User-Agent': 'StudioFlow' } })
    if (!res.ok || !res.body) throw new AppError({ code: 'skill.download', message: `Téléchargement impossible (${res.status}).`, kept: 'Rien n’a été installé.', action: 'Réessaie plus tard.' })
    let seen = 0
    const guard = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, ctrl) {
        seen += chunk.byteLength
        if (seen > MAX_DOWNLOAD) ctrl.error(new AppError({ code: 'skill.too_big', message: 'Archive trop volumineuse (plus de 500 Mo).', kept: 'Rien n’a été installé.', action: 'Importe un ZIP allégé.' }))
        else ctrl.enqueue(chunk)
      }
    })
    await pipeline(Readable.fromWeb(res.body.pipeThrough(guard) as never), createWriteStream(dest))
  }

  private row(id: string): SkillRow {
    const r = this.db.prepare('SELECT * FROM skills WHERE id = ?').get(id) as SkillRow | undefined
    if (!r) throw new AppError({ code: 'skill.not_found', message: `Skill introuvable (${id}).`, kept: 'Aucune donnée modifiée.', action: 'Recharge la liste des Skills.' })
    return r
  }

  dirOf(id: string): string {
    const [slug, tag] = id.split('@')
    const m = JSON.parse(this.row(id).manifest) as SkillManifest
    return join(this.paths.skills, slug!, tag!, ...(m.root ? [m.root] : []))
  }

  private async toSkill(r: SkillRow): Promise<Skill> {
    const manifest = JSON.parse(r.manifest) as SkillManifest
    const tools = await this.tools()
    const requirements: Requirement[] = manifest.needs.map((n) => ({ id: n, label: n, available: tools[n] === true, help: REQUIREMENT_HELP[n] ?? '' }))
    return {
      id: r.id,
      slug: r.id.split('@')[0]!,
      state: r.approval_state as SkillState,
      manifest,
      dir: this.dirOf(r.id),
      importedAt: r.created_at,
      readiness: requirements.every((q) => q.available) ? 'ready' : 'setup_required',
      requirements
    }
  }

  async get(id: string): Promise<Skill> {
    return this.toSkill(this.row(id))
  }

  async list(): Promise<Skill[]> {
    const rows = this.db.prepare('SELECT * FROM skills ORDER BY id, created_at').all() as unknown as SkillRow[]
    return Promise.all(rows.map((r) => this.toSkill(r)))
  }

  /** Choisit la version par défaut d'un Skill ; les autres versions restent conservées. */
  setDefault(id: string): void {
    const slug = id.split('@')[0]!
    this.row(id)
    transaction(this.db, () => {
      this.db.prepare("UPDATE skills SET approval_state = 'inspected' WHERE id LIKE ? || '@%' AND approval_state = 'approved'").run(slug)
      this.db.prepare("UPDATE skills SET approval_state = 'approved' WHERE id = ?").run(id)
    })
  }

  setBlocked(id: string, blocked: boolean): void {
    this.row(id)
    this.db.prepare('UPDATE skills SET approval_state = ? WHERE id = ?').run(blocked ? 'blocked' : 'inspected', id)
  }

  /** Skill à exécuter en entier (moteur « Skill complet ») : dossier, révision, empreinte. Refuse un Skill bloqué. */
  info(id: string): { id: string; dir: string; revision: string | null; digest: string } {
    const r = this.row(id)
    if (r.approval_state === 'blocked')
      throw new AppError({ code: 'skill.blocked', message: 'Ce Skill est bloqué.', kept: 'Rien n’a été lancé.', action: 'Débloque-le dans l’écran Skills ou choisis-en un autre.' })
    return { id, dir: this.dirOf(id), revision: r.revision, digest: r.digest }
  }

  /** Contexte transmis à Claude : dossier, guide d'entrée et guide du style choisi. */
  resolve(id: string | null, styleId: string | null): { name: string; dir: string; guide: string | null; style: string | null } | null {
    if (!id) return null
    const r = this.row(id)
    if (r.approval_state === 'blocked')
      throw new AppError({ code: 'skill.blocked', message: 'Ce Skill est bloqué.', kept: 'Rien n’a été lancé.', action: 'Débloque-le dans l’écran Skills ou choisis-en un autre.' })
    const m = JSON.parse(r.manifest) as SkillManifest
    const dir = this.dirOf(id)
    const style = m.styles.find((s) => s.id === styleId) ?? null
    return { name: m.name, dir, guide: m.entry ? join(dir, m.entry) : null, style: style?.guide ? join(dir, style.guide) : null }
  }
}

export { contentRoot }
