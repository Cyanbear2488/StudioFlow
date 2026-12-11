import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { redact } from './redact'

type Level = 'info' | 'warn' | 'error'

let logDir: string | null = null
const early: string[] = []

export function setLogDir(dir: string): void {
  mkdirSync(dir, { recursive: true })
  logDir = dir
  for (const line of early.splice(0)) write(line)
}

function write(line: string): void {
  if (!logDir) {
    early.push(line)
    return
  }
  try {
    appendFileSync(join(logDir, `studioflow-${line.slice(0, 10)}.log`), `${line}\n`, 'utf8')
  } catch {
    // Le journal ne doit jamais interrompre l'application.
  }
}

export function log(level: Level, message: string, extra?: unknown): void {
  const detail = extra === undefined ? '' : ` ${extra instanceof Error ? extra.stack ?? extra.message : JSON.stringify(extra)}`
  const line = redact(`${new Date().toISOString()} [${level}] ${message}${detail}`)
  if (process.env.NODE_ENV !== 'test') console[level === 'info' ? 'log' : level](line)
  write(line)
}
