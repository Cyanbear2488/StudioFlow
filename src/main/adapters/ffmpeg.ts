import { join } from 'node:path'
import type { EncoderStatus, MediaCheck } from '@shared/contracts'
import { run } from '../process/run'

export const FFMPEG = 'ffmpeg'
export const FFPROBE = 'ffprobe'

export function firstLine(text: string): string {
  return text.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() ?? ''
}

export async function toolVersion(command: string, args: string[] = ['-version']) {
  const r = await run(command, args, { timeoutMs: 15_000 })
  const line = firstLine(r.stdout) || firstLine(r.stderr)
  return { found: !r.notFound && r.code === 0, line, notFound: r.notFound }
}

const ENCODERS: { id: EncoderStatus['id']; label: string; args: string[] }[] = [
  { id: 'h264_amf', label: 'AMD AMF (GPU)', args: ['-c:v', 'h264_amf', '-quality', 'quality', '-rc', 'cqp', '-qp_i', '18', '-qp_p', '20'] },
  { id: 'libx264', label: 'libx264 (CPU)', args: ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18'] }
]

export function encoderArgs(id: EncoderStatus['id']): string[] {
  return ENCODERS.find((e) => e.id === id)?.args ?? ENCODERS[1]!.args
}

/** Teste réellement chaque encodeur sur un extrait vertical de 2 s, dans un dossier temporaire StudioFlow. */
export async function testEncoders(tempDir: string): Promise<EncoderStatus[]> {
  const results: EncoderStatus[] = []
  for (const enc of ENCODERS) {
    const out = join(tempDir, `essai-encodeur-${enc.id}.mp4`)
    const r = await run(
      FFMPEG,
      ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=2', ...enc.args, '-pix_fmt', 'yuv420p', out],
      { timeoutMs: 60_000 }
    )
    const works = r.code === 0 && (await probe(out))?.video?.width === 1080
    results.push({
      id: enc.id,
      label: enc.label,
      tested: !r.notFound,
      works,
      elapsedMs: r.notFound ? null : r.elapsedMs,
      detail: r.notFound
        ? 'FFmpeg introuvable.'
        : works
          ? `Extrait 1080×1920 de 2 s encodé en ${r.elapsedMs} ms.`
          : `Échec : ${firstLine(r.stderr) || `code ${r.code}`}`
    })
  }
  return results
}

export interface ProbeInfo {
  durationS: number
  formatName: string
  video: { codec: string; width: number; height: number; frames: number | null; fps: number | null } | null
  audio: { codec: string; sampleRate: number; channels: number } | null
}

interface RawProbe {
  format?: { duration?: string; format_name?: string }
  streams?: {
    codec_type?: string
    codec_name?: string
    width?: number
    height?: number
    nb_frames?: string
    avg_frame_rate?: string
    sample_rate?: string
    channels?: number
  }[]
}

export async function probe(file: string): Promise<ProbeInfo | null> {
  const r = await run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], { timeoutMs: 30_000 })
  if (r.code !== 0) return null
  const raw = JSON.parse(r.stdout) as RawProbe
  const v = raw.streams?.find((s) => s.codec_type === 'video')
  const a = raw.streams?.find((s) => s.codec_type === 'audio')
  const fps = (rate?: string) => {
    const [n, d] = (rate ?? '').split('/').map(Number)
    return n && d ? n / d : null
  }
  return {
    durationS: Number(raw.format?.duration ?? 0),
    formatName: raw.format?.format_name ?? '',
    video: v
      ? { codec: v.codec_name ?? '', width: v.width ?? 0, height: v.height ?? 0, frames: v.nb_frames ? Number(v.nb_frames) : null, fps: fps(v.avg_frame_rate) }
      : null,
    audio: a ? { codec: a.codec_name ?? '', sampleRate: Number(a.sample_rate ?? 0), channels: a.channels ?? 0 } : null
  }
}

export interface VerifyExpectation {
  width: number
  height: number
  durationS: number
  expectAudio: boolean
}

/** Contrôle technique : format, durée, flux attendus, décodage complet et image noire prolongée. */
export async function verifyVideo(file: string, expected: VerifyExpectation): Promise<{ info: ProbeInfo | null; checks: MediaCheck[] }> {
  const info = await probe(file)
  const checks: MediaCheck[] = []
  if (!info || !info.video) {
    checks.push({ label: 'Lecture des métadonnées', passed: false, detail: 'ffprobe ne trouve aucun flux vidéo.' })
    return { info, checks }
  }
  checks.push({
    label: 'Format vertical',
    passed: info.video.width === expected.width && info.video.height === expected.height,
    detail: `${info.video.width}×${info.video.height} (attendu ${expected.width}×${expected.height}), codec ${info.video.codec}`
  })
  const drift = Math.abs(info.durationS - expected.durationS)
  checks.push({ label: 'Durée', passed: drift <= 0.15, detail: `${info.durationS.toFixed(2)} s (attendu ${expected.durationS.toFixed(2)} s)` })
  checks.push({
    label: 'Flux audio',
    passed: expected.expectAudio === (info.audio !== null),
    detail: info.audio ? `${info.audio.codec} ${info.audio.sampleRate} Hz` : 'Aucun flux audio (test muet)'
  })
  const decode = await run(FFMPEG, ['-hide_banner', '-v', 'error', '-i', file, '-f', 'null', '-'], { timeoutMs: 120_000 })
  const decodeErrors = decode.stderr.split(/\r?\n/).filter((l) => l.trim())
  checks.push({
    label: 'Décodage complet',
    passed: decode.code === 0 && decodeErrors.length === 0,
    detail: decode.code === 0 && decodeErrors.length === 0 ? 'Toutes les images se décodent sans erreur.' : firstLine(decodeErrors.join('\n')) || `code ${decode.code}`
  })
  const black = await run(FFMPEG, ['-hide_banner', '-i', file, '-vf', 'blackdetect=d=1:pix_th=0.05', '-an', '-f', 'null', '-'], { timeoutMs: 120_000 })
  const blackLines = black.stderr.split(/\r?\n/).filter((l) => l.includes('black_start'))
  checks.push({
    label: 'Écran noir prolongé',
    passed: blackLines.length === 0,
    detail: blackLines.length === 0 ? 'Aucune séquence noire de plus d’une seconde.' : `${blackLines.length} séquence(s) noire(s) détectée(s).`
  })
  return { info, checks }
}
