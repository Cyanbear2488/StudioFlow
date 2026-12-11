import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { RenderTestSchema, type RenderTestInput, type RenderTestResult } from '@shared/contracts'
import { AppError } from '@shared/result'
import { verifyVideo } from '../adapters/ffmpeg'
import { renderPage } from '../render/offscreen'
import { titleCardHtml } from '../render/titleCard'
import { getEncoders, selectedEncoder } from './diagnostics'
import type { DataPaths } from './paths'

const WIDTH = 1080
const HEIGHT = 1920
const FPS = 30
let busy = false

/**
 * Essai technique de rendu (test muet) : page de scène intégrée → images → FFmpeg → contrôle.
 * Le MP4 est écrit sous un nom provisoire puis renommé seulement s'il passe les contrôles.
 */
export async function runRenderTest(
  paths: DataPaths,
  rawInput: RenderTestInput,
  onProgress: (done: number, total: number, phase: string) => void
): Promise<RenderTestResult> {
  if (busy)
    throw new AppError({
      code: 'render.busy',
      message: 'Un rendu est déjà en cours.',
      kept: 'Le rendu en cours continue normalement.',
      action: 'Attends la fin du rendu actuel puis relance l’essai.'
    })
  busy = true
  const started = Date.now()
  try {
    const input = RenderTestSchema.parse(rawInput)
    const encoders = await getEncoders(paths.temp)
    const encoder = selectedEncoder(encoders)
    if (!encoder)
      throw new AppError({
        code: 'render.no_encoder',
        message: 'Aucun encodeur H.264 ne fonctionne (h264_amf et libx264 ont échoué ou FFmpeg est absent).',
        kept: 'Aucun fichier n’a été produit.',
        action: 'Installe FFmpeg (winget install Gyan.FFmpeg) puis relance le diagnostic.'
      })

    const folder = join(paths.diagnostics, `essai-rendu-${new Date().toISOString().replace(/[:.]/g, '-')}`)
    mkdirSync(folder, { recursive: true })
    const htmlFile = join(folder, 'scene.html')
    writeFileSync(htmlFile, titleCardHtml({ ...input, width: WIDTH, height: HEIGHT }), 'utf8')
    const partial = join(folder, 'essai.partiel.mp4')
    const final = join(folder, 'essai.mp4')

    onProgress(0, 1, 'Capture des images')
    const stats = await renderPage({
      htmlFile,
      outFile: partial,
      width: WIDTH,
      height: HEIGHT,
      fps: FPS,
      encoder,
      onProgress: (done, total) => onProgress(done, total, 'Capture des images')
    })
    onProgress(1, 1, 'Vérification')
    const { checks } = await verifyVideo(partial, { width: WIDTH, height: HEIGHT, durationS: stats.durationS, expectAudio: false })
    if (checks.some((c) => !c.passed)) {
      const failed = checks.filter((c) => !c.passed).map((c) => `${c.label} : ${c.detail}`).join(' ; ')
      throw new AppError({
        code: 'render.check_failed',
        message: `La vidéo produite ne passe pas les contrôles (${failed}).`,
        kept: `Le fichier défectueux est conservé pour analyse : ${partial}`,
        action: 'Relance l’essai ; si le défaut persiste, change d’encodeur dans le diagnostic.'
      })
    }
    // Dossier horodaté neuf : on ne remplace jamais un fichier existant.
    if (existsSync(final)) throw new Error(`Fichier déjà présent : ${final}`)
    renameSync(partial, final)
    return {
      outputPath: final,
      folder,
      encoder,
      width: WIDTH,
      height: HEIGHT,
      durationS: stats.durationS,
      frames: stats.frames,
      captureMs: stats.captureMs,
      totalMs: Date.now() - started,
      checks
    }
  } finally {
    busy = false
  }
}
