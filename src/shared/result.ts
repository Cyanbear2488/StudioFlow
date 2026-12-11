/**
 * Erreur présentable à l'utilisateur : chaque erreur dit ce qui a été conservé
 * et l'action possible (règle CLAUDE.md).
 */
export interface AppErrorInfo {
  code: string
  message: string
  kept: string
  action: string
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: AppErrorInfo }

export class AppError extends Error {
  readonly info: AppErrorInfo
  constructor(info: AppErrorInfo) {
    super(info.message)
    this.name = 'AppError'
    this.info = info
  }
}

export const ok = <T>(data: T): Result<T> => ({ ok: true, data })
