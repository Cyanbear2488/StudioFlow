import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { redact } from '../log/redact'

export interface RunOptions {
  cwd?: string
  timeoutMs?: number
  signal?: AbortSignal
  /** Données envoyées sur l'entrée standard puis fermée. */
  stdin?: string | Buffer
  maxOutputBytes?: number
  env?: NodeJS.ProcessEnv
}

export interface RunResult {
  code: number | null
  stdout: string
  stderr: string
  timedOut: boolean
  cancelled: boolean
  notFound: boolean
  elapsedMs: number
}

/** Termine le processus et tous ses descendants (Windows : taskkill /T). */
export function killTree(child: ChildProcess): void {
  if (child.pid === undefined || child.exitCode !== null) return
  if (process.platform === 'win32') {
    const result = spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, timeout: 2500 })
    if (result.status !== 0 && child.exitCode === null) {
      console.warn('Arrêt Windows incomplet, tentative directe', result.error?.message ?? result.status)
      child.kill('SIGKILL')
    }
  } else {
    child.kill('SIGKILL')
  }
}

/**
 * Lance un exécutable avec des arguments structurés. Jamais de shell :
 * aucun texte utilisateur n'est interprété comme une commande.
 */
export function run(command: string, args: readonly string[], options: RunOptions = {}): Promise<RunResult> {
  const started = Date.now()
  const max = options.maxOutputBytes ?? 2_000_000
  return new Promise((resolve) => {
    let stdout = ''
    let stderr = ''
    let timedOut = false
    let cancelled = false
    let settled = false
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env ?? process.env,
      shell: false,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe']
    })
    const finish = (code: number | null, notFound = false) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', onAbort)
      resolve({
        code,
        stdout: redact(stdout),
        stderr: redact(stderr),
        timedOut,
        cancelled,
        notFound,
        elapsedMs: Date.now() - started
      })
    }
    const onAbort = () => {
      cancelled = true
      killTree(child)
    }
    const timer = options.timeoutMs
      ? setTimeout(() => {
          timedOut = true
          killTree(child)
        }, options.timeoutMs)
      : undefined
    if (options.signal?.aborted) onAbort()
    else options.signal?.addEventListener('abort', onAbort)

    child.stdout.on('data', (d: Buffer) => {
      if (stdout.length < max) stdout += d.toString('utf8')
    })
    child.stderr.on('data', (d: Buffer) => {
      if (stderr.length < max) stderr += d.toString('utf8')
    })
    child.on('error', (err: NodeJS.ErrnoException) => finish(null, err.code === 'ENOENT'))
    child.on('close', (code) => finish(code))
    child.stdin.on('error', () => undefined)
    if (options.stdin !== undefined) child.stdin.end(options.stdin)
    else child.stdin.end()
  })
}
