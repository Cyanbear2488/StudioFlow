import { spawn } from 'node:child_process'
import { captureWithRetry } from './retry'
import { BrowserWindow, session } from 'electron'
import type { EncoderStatus } from '@shared/contracts'
import { AppError } from '@shared/result'
import { encoderArgs, FFMPEG } from '../adapters/ffmpeg'
import { killTree } from '../process/run'
import { redact } from '../log/redact'

/**
 * Contrat de page (identique à celui de Lemo Opuscar) :
 *  - window.DUR : durée en secondes ;
 *  - window.render(t) : dessine l'image à l'instant t, sans dépendre de l'horloge réelle.
 */
export interface RenderJob {
  htmlFile: string
  outFile: string
  width: number
  height: number
  fps: number
  encoder: EncoderStatus['id']
  signal?: AbortSignal
  onProgress?: (done: number, total: number) => void
  /** Instants où appeler window.QA() (si la page l'expose) avant le rendu. */
  probeTimes?: number[]
}

export interface RenderStats {
  frames: number
  durationS: number
  captureMs: number
  totalMs: number
  probes: { t: number; overflow: boolean }[]
}

const PARTITION = 'studioflow-render'
let sessionReady = false

function renderSession() {
  const s = session.fromPartition(PARTITION, { cache: false })
  if (!sessionReady) {
    // La page de rendu n'a accès qu'aux fichiers locaux : aucun appel réseau.
    s.webRequest.onBeforeRequest((details, cb) => cb({ cancel: !/^(file|data|blob|devtools):/i.test(details.url) }))
    s.setPermissionRequestHandler((_wc, _perm, cb) => cb(false))
    sessionReady = true
  }
  return s
}

const renderError = (message: string, action: string) =>
  new AppError({ code: 'render.failed', message, kept: 'Les fichiers sources sont conservés ; aucun export n’a été remplacé.', action })

let queue: Promise<unknown> = Promise.resolve()

/** Un seul rendu à la fois (essai et production partagent le GPU et l'encodeur) : les demandes attendent leur tour. */
export function renderPage(job: RenderJob): Promise<RenderStats> {
  const next = queue.then(() => renderPageNow(job))
  queue = next.catch(() => undefined)
  return next
}

async function renderPageNow(job: RenderJob): Promise<RenderStats> {
  const started = Date.now()
  const win = new BrowserWindow({
    show: false,
    width: job.width,
    height: job.height,
    useContentSize: true,
    frame: false,
    enableLargerThanScreen: true,
    webPreferences: {
      offscreen: true,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      session: renderSession(),
      backgroundThrottling: false
    }
  })
  win.webContents.setFrameRate(60)
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  let ff: ReturnType<typeof spawn> | null = null
  try {
    await win.loadFile(job.htmlFile)
    const ready = (await win.webContents.executeJavaScript(
      `(async () => { const t0 = Date.now(); while (window.READY === false && Date.now() - t0 < 30000) await new Promise(r => setTimeout(r, 50)); await document.fonts.ready; return { dur: Number(window.DUR), hasRender: typeof window.render === 'function' } })()`
    )) as { dur: number; hasRender: boolean }
    if (!ready.hasRender || !(ready.dur > 0))
      throw renderError('La page de scène ne respecte pas le contrat de rendu (window.DUR et window.render(t)).', 'Corrige la page de scène ou relance l’étape Scènes.')

    const probes: RenderStats['probes'] = []
    for (const t of job.probeTimes ?? []) {
      const r = (await win.webContents.executeJavaScript(
        `new Promise(r => { window.render(${t}); requestAnimationFrame(() => r(typeof window.QA === 'function' ? window.QA() : { overflow: false })) })`
      )) as { overflow: boolean }
      probes.push({ t, overflow: Boolean(r.overflow) })
    }

    const total = Math.round(ready.dur * job.fps)
    const stderr: string[] = []
    ff = spawn(
      FFMPEG,
      [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-f', 'image2pipe', '-framerate', String(job.fps), '-c:v', 'mjpeg', '-i', '-',
        '-vf', `scale=${job.width}:${job.height}:flags=lanczos,format=yuv420p`,
        ...encoderArgs(job.encoder),
        '-r', String(job.fps), '-movflags', '+faststart', job.outFile
      ],
      { shell: false, windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] }
    )
    const proc = ff
    proc.stderr?.on('data', (d: Buffer) => stderr.push(d.toString('utf8')))
    const closed = new Promise<number | null>((resolve) => {
      proc.on('close', resolve)
      proc.on('error', () => resolve(-1))
    })
    let dead = false
    proc.stdin?.on('error', () => {
      dead = true
    })
    void closed.then(() => {
      dead = true
    })

    const captureStart = Date.now()
    for (let f = 0; f < total; f++) {
      if (job.signal?.aborted) throw renderError('Rendu annulé à ta demande.', 'Relance le rendu quand tu veux.')
      if (dead) break
      await win.webContents.executeJavaScript(
        `new Promise(r => { window.render(${f / job.fps}); requestAnimationFrame(() => requestAnimationFrame(() => r(true))) })`
      )
      const jpeg = (await captureWithRetry(() => win.webContents.capturePage())).toJPEG(95)
      if (!proc.stdin?.write(jpeg)) await Promise.race([new Promise((r) => proc.stdin?.once('drain', r)), closed])
      if (f % 15 === 0 || f === total - 1) job.onProgress?.(f + 1, total)
    }
    const captureMs = Date.now() - captureStart
    proc.stdin?.end()
    const code = await closed
    if (code !== 0)
      throw renderError(
        `L’encodage FFmpeg a échoué (${redact(stderr.join('').trim().split(/\r?\n/)[0] ?? `code ${code}`)}).`,
        'Vérifie l’espace disque et l’encodeur dans Réglages › Diagnostic, puis relance.'
      )
    return { frames: total, durationS: total / job.fps, captureMs, totalMs: Date.now() - started, probes }
  } finally {
    if (ff && ff.exitCode === null) killTree(ff)
    if (!win.isDestroyed()) win.destroy()
  }
}

