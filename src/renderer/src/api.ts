import type { IpcApi, IpcChannel } from '@shared/ipc'
import type { AppErrorInfo } from '@shared/result'

export class UiError extends Error {
  constructor(readonly info: AppErrorInfo) {
    super(info.message)
  }
}

/** Appelle le processus principal et lève une UiError explicite en cas d'échec. */
export async function call<C extends IpcChannel>(
  channel: C,
  ...input: IpcApi[C]['input'] extends void ? [] : [IpcApi[C]['input']]
): Promise<IpcApi[C]['output']> {
  const result = await window.studioflow.invoke(channel, ...input)
  if (!result.ok) throw new UiError(result.error)
  return result.data
}

export function errorInfo(error: unknown): AppErrorInfo {
  if (error instanceof UiError) return error.info
  return {
    code: 'ui',
    message: error instanceof Error ? error.message : String(error),
    kept: 'Les données enregistrées sont intactes.',
    action: 'Réessaie ; si le problème persiste, relance StudioFlow.'
  }
}
