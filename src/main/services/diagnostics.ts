import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { statfs } from 'node:fs/promises'
import os from 'node:os'
import type { Diagnostics, EncoderStatus, ToolStatus } from '@shared/contracts'
import { FFMPEG, FFPROBE, firstLine, testEncoders, toolVersion } from '../adapters/ffmpeg'
import { run } from '../process/run'
import { claudeBin } from '../adapters/claudeBin'

let encoderCache: EncoderStatus[] | null = null

/**
 * Git Bash n'est pas ajouté au PATH par l'installateur de Git pour Windows :
 * on le cherche à son emplacement habituel. Le « bash.exe » de System32 (WSL) n'est pas retenu.
 */
export function bashCommand(env: NodeJS.ProcessEnv = process.env): string {
  const roots = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Programs')].filter((r): r is string => !!r)
  for (const root of roots) {
    const candidate = join(root, 'Git', 'bin', 'bash.exe')
    if (existsSync(candidate)) return candidate
  }
  return 'bash'
}

export function selectedEncoder(encoders: EncoderStatus[]): EncoderStatus['id'] | null {
  return encoders.find((e) => e.id === 'h264_amf' && e.works)?.id ?? encoders.find((e) => e.works)?.id ?? null
}

export async function getEncoders(tempDir: string, refresh = false): Promise<EncoderStatus[]> {
  if (!encoderCache || refresh) {
    mkdirSync(tempDir, { recursive: true })
    encoderCache = await testEncoders(tempDir)
  }
  return encoderCache
}

export async function probeTool(id: string, label: string, command: string, args: string[], required: boolean, missingHelp: string): Promise<ToolStatus> {
  const r = await run(command, args, { timeoutMs: 20_000 })
  const line = firstLine(r.stdout) || firstLine(r.stderr)
  // L'alias Microsoft Store de python.exe répond sans être un vrai interpréteur.
  const found = !r.notFound && r.code === 0 && !/Microsoft Store|was not found/i.test(line)
  return { id, label, found, version: found ? line.slice(0, 120) : null, required, detail: found ? 'Disponible.' : missingHelp }
}

export async function runDiagnostics(dataDir: string | null, tempDir: string): Promise<Diagnostics> {
  const [ffmpeg, ffprobe] = await Promise.all([toolVersion(FFMPEG), toolVersion(FFPROBE)])
  const tools: ToolStatus[] = [
    {
      id: 'ffmpeg',
      label: 'FFmpeg',
      found: ffmpeg.found,
      version: ffmpeg.found ? ffmpeg.line.replace(/ Copyright.*/, '') : null,
      required: true,
      detail: ffmpeg.found ? 'Disponible.' : 'Requis pour le rendu. Installe-le avec « winget install Gyan.FFmpeg » puis relance StudioFlow.'
    },
    {
      id: 'ffprobe',
      label: 'ffprobe',
      found: ffprobe.found,
      version: ffprobe.found ? ffprobe.line.replace(/ Copyright.*/, '') : null,
      required: true,
      detail: ffprobe.found ? 'Disponible.' : 'Requis pour vérifier les vidéos. Il est fourni avec FFmpeg.'
    },
    ...(await Promise.all([
      probeTool('claude', 'Claude Code', claudeBin(), ['--version'], false, 'Nécessaire pour les Skills. Installe Claude Code (claude.exe) et connecte-toi avec ton compte. Si « claude --version » marche dans PowerShell mais pas ici, donne le chemin de claude.exe dans la variable STUDIOFLOW_CLAUDE (commande « where.exe claude » pour le trouver).'),
      probeTool('git', 'Git', 'git', ['--version'], false, 'Facultatif : sert à importer un Skill par URL. Un ZIP ou un dossier reste possible.'),
      probeTool('python', 'Python 3', 'python', ['--version'], false, 'Demandé par les scripts audio des deux Skills étudiés. Installe Python 3.12 depuis python.org.'),
      probeTool('bash', 'Bash (Git Bash)', bashCommand(), ['--version'], false, 'Demandé par les scripts .sh de Lemo Opuscar. Installe Git pour Windows (Git Bash).')
    ]))
  ]

  let freeDiskGb: number | null = null
  if (dataDir) {
    try {
      const s = await statfs(dataDir)
      freeDiskGb = Math.round(((s.bavail * s.bsize) / 1024 ** 3) * 10) / 10
    } catch {
      freeDiskGb = null
    }
  }

  const encoders = ffmpeg.found ? await getEncoders(tempDir) : []
  return {
    checkedAt: new Date().toISOString(),
    os: `${os.type()} ${os.release()} ${os.arch()}`,
    ramGb: Math.round(os.totalmem() / 1024 ** 3),
    cpu: os.cpus()[0]?.model.trim() ?? 'inconnu',
    dataDir,
    freeDiskGb,
    tools,
    encoders,
    selectedEncoder: selectedEncoder(encoders)
  }
}

let toolCache: { at: number; value: Record<string, boolean> } | null = null

/** Disponibilité des outils demandés par les Skills (mise en cache 5 minutes). */
export async function toolAvailability(): Promise<Record<string, boolean>> {
  if (toolCache && Date.now() - toolCache.at < 300_000) return toolCache.value
  const probes: [string, string, string[]][] = [
    ['bash', bashCommand(), ['--version']],
    ['python', 'python', ['--version']],
    ['node', 'node', ['--version']],
    ['git', 'git', ['--version']],
    ['ffmpeg', FFMPEG, ['-version']]
  ]
  const results = await Promise.all(probes.map(([id, cmd, args]) => probeTool(id, id, cmd, args, false, '')))
  const value: Record<string, boolean> = Object.fromEntries(results.map((r) => [r.id, r.found]))
  value.remotion = false
  value.playwright = false
  toolCache = { at: Date.now(), value }
  return value
}