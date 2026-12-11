import { existsSync, mkdirSync } from 'node:fs'
import { app, BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import { z, ZodError } from 'zod'
import {
  ChannelInputSchema,
  ChannelRefSchema,
  ChannelUpdateSchema,
  IdeaInputSchema,
  IdeaListSchema,
  IdeaSetStatusSchema,
  InitializeSchema,
  OpenPathSchema,
  RenderTestSchema,
  type AppState
} from '@shared/contracts'
import type { IpcApi, IpcChannel } from '@shared/ipc'
import { AppError, type Result } from '@shared/result'
import type { AppContext } from '../app/context'
import { log } from '../log/logger'
import { runDiagnostics } from '../services/diagnostics'
import { channelImagesDir, isInside } from '../services/paths'
import { loadSceneImages } from '../production/sceneImages'
import { runRenderTest } from '../services/renderTest'

type Handler<C extends IpcChannel> = (input: IpcApi[C]['input'], event: IpcMainInvokeEvent) => Promise<IpcApi[C]['output']> | IpcApi[C]['output']

function toError(error: unknown): Result<never> {
  if (error instanceof AppError) return { ok: false, error: error.info }
  if (error instanceof ZodError)
    return {
      ok: false,
      error: {
        code: 'input.invalid',
        message: error.issues.map((i) => i.message).join(' ; '),
        kept: 'Rien n’a été enregistré ; ta saisie reste dans le formulaire.',
        action: 'Corrige le champ indiqué puis réessaie.'
      }
    }
  log('error', 'Erreur inattendue', error)
  return {
    ok: false,
    error: {
      code: 'internal',
      message: `Erreur inattendue : ${(error as Error)?.message ?? String(error)}`,
      kept: 'Les données déjà enregistrées sont intactes (opération annulée).',
      action: 'Réessaie. Si l’erreur persiste, consulte le journal dans le dossier « journaux ».'
    }
  }
}

export type Handle = <C extends IpcChannel>(channel: C, schema: z.ZodType | null, fn: Handler<C>) => void

export function makeHandle(isTrustedSender: (url: string) => boolean): Handle {
  return <C extends IpcChannel>(channel: C, schema: z.ZodType | null, fn: Handler<C>) => {
    ipcMain.handle(channel, async (event, raw: unknown) => {
      if (!isTrustedSender(event.senderFrame?.url ?? '')) {
        log('warn', `Appel IPC refusé depuis une origine inconnue : ${channel}`)
        return toError(new AppError({ code: 'ipc.origin', message: 'Origine non autorisée.', kept: 'Aucune action effectuée.', action: 'Aucune.' }))
      }
      try {
        const input = (schema ? schema.parse(raw) : undefined) as IpcApi[C]['input']
        return { ok: true, data: await fn(input, event) }
      } catch (error) {
        return toError(error)
      }
    })
  }
}

export function registerIpc(ctx: AppContext, handle: Handle): void {

  const state = (): AppState => ({
    version: ctx.version,
    configured: ctx.workspace !== null,
    dataDir: ctx.workspace?.paths.root ?? null,
    platform: process.platform
  })

  handle('app:getState', null, state)

  handle('app:chooseDataDir', null, async (_i, event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const options = {
      title: 'Choisir le dossier de données StudioFlow',
      defaultPath: app.getPath('documents'),
      properties: ['openDirectory', 'createDirectory'] as Array<'openDirectory' | 'createDirectory'>
    }
    const r = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return r.canceled ? null : (r.filePaths[0] ?? null)
  })

  handle('app:initialize', InitializeSchema, ({ dataDir }) => {
    ctx.openWorkspace(dataDir)
    ctx.config.update({ dataDir })
    log('info', 'Dossier de données configuré')
    return state()
  })

  handle('app:openPath', OpenPathSchema, async ({ path }) => {
    const ws = ctx.requireWorkspace()
    if (!isInside(ws.paths.root, path) || !existsSync(path))
      throw new AppError({
        code: 'path.refused',
        message: 'Ce chemin est hors du dossier StudioFlow ou n’existe plus.',
        kept: 'Aucun fichier n’a été ouvert.',
        action: 'Ouvre le dossier de données depuis Réglages.'
      })
    const err = await shell.openPath(path)
    if (err)
      throw new AppError({ code: 'path.open_failed', message: `Windows n’a pas pu ouvrir le chemin : ${err}`, kept: 'Le fichier est intact.', action: 'Ouvre-le manuellement depuis l’Explorateur.' })
    return true as const
  })

  handle('diagnostics:run', null, () => runDiagnostics(ctx.workspace?.paths.root ?? null, ctx.workspace?.paths.temp ?? app.getPath('temp')))

  handle('channels:list', null, () => ctx.requireWorkspace().channels.list())
  handle('channels:create', ChannelInputSchema, (input) => ctx.requireWorkspace().channels.create(input))
  handle('channels:update', ChannelUpdateSchema, ({ id, patch }) => ctx.requireWorkspace().channels.update(id, patch))
  handle('channels:duplicate', ChannelRefSchema, ({ id }) => ctx.requireWorkspace().channels.duplicate(id))
  /** Dossier des images de la chaîne (créé au besoin) et images retenues pour les pages de scène. */
  handle('channels:imagesFolder', ChannelRefSchema, ({ id }) => {
    const ws = ctx.requireWorkspace()
    ws.channels.get(id)
    const folder = channelImagesDir(ws.paths, id)
    mkdirSync(folder, { recursive: true })
    return { folder, images: loadSceneImages(folder).images.map((i) => i.name) }
  })

  handle('ideas:list', IdeaListSchema, ({ channelId }) => ctx.requireWorkspace().ideas.listByChannel(channelId))
  handle('ideas:create', IdeaInputSchema, (input) => {
    const ws = ctx.requireWorkspace()
    ws.channels.get(input.channelId) // erreur explicite si la chaîne n'existe pas
    return ws.ideas.create(input)
  })
  handle('ideas:setStatus', IdeaSetStatusSchema, ({ id, status }) => ctx.requireWorkspace().ideas.setStatus(id, status))

  handle('render:test', RenderTestSchema, (input, event) =>
    runRenderTest(ctx.requireWorkspace().paths, input, (done, total, phase) => {
      if (!event.sender.isDestroyed()) event.sender.send('render:progress', { done, total, phase })
    })
  )
}
