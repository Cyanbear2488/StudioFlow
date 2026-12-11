import { cleanSpeech } from '@shared/emotions'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { StepId, StepReport, Video } from '@shared/production'
import { AppError } from '@shared/result'
import { FFMPEG, firstLine, verifyVideo, probe } from '../adapters/ffmpeg'
import type { ArtifactRepository } from '../db/artifacts'
import { hashInputs } from '../db/artifacts'
import type { Snapshot, VideoRepository } from '../db/videos'
import { run } from '../process/run'
import { renderPage } from '../render/offscreen'
import type { EncoderStatus } from '@shared/contracts'
import { essentielHtml } from './styles/essentiel'
import { estimateTimeline, toSrt, type Timeline } from './timeline'
import type { VoiceProvider } from './voice'
import { alignShots, voiceInput, type WriterProfile } from '@shared/writers'
import { loadSceneImages } from './sceneImages'
import { buildStoryboard, storyboardVariety, type Storyboard } from '@shared/storyboard'
import { composeSceneHtml, SCENE_PROMPT_VERSION, validateSceneHtml, type SceneRequest, type SkillSceneAccess } from './skillScene'

/** Storyboard du moteur intégré pour cette vidéo (texte nettoyé, plans du scripteur, rythme des coupes). */
export function cinemaStoryboard(ctx: Pick<StepContext, 'video' | 'writer'>): Storyboard {
  const shots = alignShots(ctx.video.script, ctx.video.settings.shots)
  return buildStoryboard(ctx.video.title, ctx.video.script.map((t, i) => ({ text: cleanSpeech(t), beat: shots[i]?.beat ?? null, visual: shots[i]?.visual ?? null, stage: shots[i]?.stage ?? null })), { cutSeconds: ctx.writer?.shotSeconds ?? 1.5 })
}

export function describeBoard(b: Storyboard): string {
  const v = storyboardVariety(b)
  const own = b.shots.filter((s) => s.source === 'scripteur').length
  return `${b.shots.length} plan(s), ${v.sets} décor(s), ${v.cameras} angle(s), ${v.actions} action(s)${own ? `, ${own} proposé(s) par le scripteur` : ''}`
}

export function parseCinemaLine(line: string): { progress: number; etaS: number | null; done?: false } | { done: true; gl?: string; elapsedS?: number } | null {
  try {
    const j = JSON.parse(line) as Record<string, unknown>
    if (j.done === true) return { done: true, gl: typeof j.gl === 'string' ? j.gl : undefined, elapsedS: typeof j.elapsedS === 'number' ? j.elapsedS : undefined }
    if (typeof j.progress === 'number') return { progress: Math.min(1, Math.max(0, j.progress)), etaS: typeof j.etaS === 'number' ? j.etaS : null }
  } catch {
    /* ligne de journal ordinaire */
  }
  return null
}

export function cinemaProgressText(progress: number, etaS: number | null): string {
  const eta = etaS === null ? '' : etaS >= 60 ? ` · environ ${Math.round(etaS / 60)} min restantes` : ` · environ ${Math.max(1, etaS)} s restantes`
  return `Remotion · animation 3D ${Math.round(progress * 100)} %${eta}`
}

/** Contrôle bloquant : porte la liste des contrôles en échec pour décider d'une correction. */
export class CheckFailure extends AppError {
  constructor(readonly failedChecks: string[], info: ConstructorParameters<typeof AppError>[0]) {
    super(info)
  }
}

export const WIDTH = 1080
export const HEIGHT = 1920

export interface StepContext {
  video: Video
  snapshot: Snapshot
  dir: { base: string; sources: string; temp: string; renders: string; exports: string }
  videos: VideoRepository
  artifacts: ArtifactRepository
  voice: VoiceProvider
  encoder: EncoderStatus['id']
  signal: AbortSignal
  progress: (message: string) => void
  /** Rendu natif du style de Skill choisi ; null si aucun Skill n'est choisi. */
  skillScene?: SkillSceneAccess | null
  /** Scripteur de la vidéo : format de scène et rythme des plans. */
  writer?: WriterProfile | null
  /** Dossier des images de la chaîne (mascotte, objets), injectées dans les pages écrites par Claude. */
  channelImages?: string
}

interface SceneMeta {
  kind: 'essentiel' | 'skill' | 'external'
  inputsHash: string | null
}

const report = (files: string[], observations: string[], next: string, extra: Partial<StepReport> = {}): StepReport => ({
  status: 'completed',
  files,
  observations,
  knownCost: null,
  reused: false,
  next,
  ...extra
})

/** Écrit dans un fichier provisoire puis renomme : un fichier final n'est jamais à moitié écrit. */
function writeAtomic(path: string, content: string): void {
  const tmp = `${path}.partiel`
  writeFileSync(tmp, content, 'utf8')
  renameSync(tmp, path)
}

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T

interface VoiceFile {
  mode: 'silent' | 'elevenlabs'
  timeline: Timeline
  audioFile: string | null
  voiceName: string | null
}

export async function runStep(step: StepId, ctx: StepContext): Promise<StepReport> {
  for (const d of Object.values(ctx.dir)) mkdirSync(d, { recursive: true })
  switch (step) {
    case 'script':
      return scriptStep(ctx)
    case 'voice':
      return voiceStep(ctx)
    case 'scenes':
      return scenesStep(ctx)
    case 'render':
      return renderStep(ctx)
    case 'check':
      return checkStep(ctx)
    case 'export':
      return exportStep(ctx)
  }
}

function scriptStep(ctx: StepContext): StepReport {
  const file = join(ctx.dir.sources, 'script.json')
  writeAtomic(file, JSON.stringify({ title: ctx.video.title, sentences: ctx.video.script }, null, 2))
  const words = ctx.video.script.join(' ').split(/\s+/).filter(Boolean).length
  return report([file], [`${ctx.video.script.length} phrase(s), ${words} mots.`], 'Voix')
}

async function voiceStep(ctx: StepContext): Promise<StepReport> {
  const file = join(ctx.dir.sources, 'voice.json')
  const { settings } = ctx.video
  if (settings.voiceMode === 'silent') {
    const timeline = estimateTimeline(ctx.video.script.map(cleanSpeech))
    writeAtomic(file, JSON.stringify({ mode: 'silent', timeline, audioFile: null, voiceName: null } satisfies VoiceFile, null, 2))
    return report([file], [`Test muet : durées estimées (${timeline.duration.toFixed(1)} s). Aucune voix synthétisée, aucun coût.`], 'Scènes')
  }

  const vi = voiceInput(ctx.video.script, settings.modelId)
  const inputs = { provider: 'elevenlabs', voiceId: settings.voiceId, modelId: vi.modelId, language: settings.language, script: ctx.video.script }
  const inputsHash = hashInputs(inputs)
  const audioFile = join(ctx.dir.sources, 'voix.mp3')
  const cached = await ctx.artifacts.findReusable(ctx.video.channelId, 'voice', inputsHash)
  let timeline: Timeline
  let reused = false
  let approximate = false
  let cost: StepReport['knownCost'] = null
  if (cached) {
    // Mêmes texte, voix et modèle : on réutilise la narration sans seconde facturation.
    copyFileSync(cached.path, audioFile)
    const cachedMeta = join(cached.path, '..', 'voice.json')
    timeline = readJson<VoiceFile>(cachedMeta).timeline
    reused = true
  } else {
    ctx.progress(`Synthèse vocale ElevenLabs${vi.tagged ? ` (${vi.modelId}, balises d’émotion)` : ''}`)
    const result = await ctx.voice.synthesize({ sentences: ctx.video.script, voiceId: settings.voiceId, modelId: vi.modelId, language: settings.language, outFile: audioFile, signal: ctx.signal })
    timeline = result.timeline
    approximate = Boolean(result.approximateTiming)
    cost = { provider: 'ElevenLabs', units: result.characters, unit: 'caractères' }
  }
  writeAtomic(file, JSON.stringify({ mode: 'elevenlabs', timeline, audioFile, voiceName: settings.voiceName } satisfies VoiceFile, null, 2))
  if (!reused) await ctx.artifacts.add(ctx.video.id, 'voice', audioFile, inputsHash)
  ctx.videos.setOutputs(ctx.video.id, { audio: audioFile })
  return report(
    [audioFile, file],
    [
      reused ? 'Narration identique déjà produite : réutilisée, aucun nouveau coût.' : `Narration synthétisée (${timeline.duration.toFixed(1)} s, modèle ${vi.modelId ?? 'par défaut'}).`,
      ...(approximate ? ['Minutage approximatif : ElevenLabs a renvoyé un texte normalisé. Audio conservé ; sous-titres à contrôler.'] : [])
    ],
    'Scènes',
    { reused, knownCost: cost }
  )
}

async function scenesStep(ctx: StepContext): Promise<StepReport> {
  const voice = readJson<VoiceFile>(join(ctx.dir.sources, 'voice.json'))
  const html = join(ctx.dir.temp, 'scene.html')
  const metaFile = join(ctx.dir.temp, 'scene-meta.json')
  const fontScale = ctx.snapshot.correction?.fontScale ?? 1
  const srt = join(ctx.dir.sources, 'sous-titres.srt')
  writeAtomic(srt, toSrt(voice.timeline))
  const scale = fontScale < 1 ? `, texte à ${Math.round(fontScale * 100)} %` : ''
  const access = ctx.skillScene ?? null

  const cinema = ctx.video.settings.cinema && !ctx.video.settings.skillId
  if (cinema || (ctx.video.settings.guidedRender && ctx.video.settings.skillId)) {
    const source = join(ctx.dir.sources, 'scene-skill.mp4')
    const brief = join(ctx.dir.sources, 'rendu-skill.json')
    // Storyboard propre à l'histoire : propositions du scripteur, complétées par déduction locale (sans coût).
    const board = cinema ? cinemaStoryboard(ctx) : null
    if (board) writeAtomic(join(ctx.dir.sources, 'storyboard.json'), JSON.stringify(board, null, 2))
    writeAtomic(brief, JSON.stringify({
      skill: ctx.video.settings.skillId, style: ctx.video.settings.skillStyleId,
      title: ctx.video.title, timeline: voice.timeline, width: WIDTH, height: HEIGHT,
      fps: 30, output: 'scene-skill.mp4',
      ...(board ? { storyboard: board } : {}),
      instructions: 'Rendu vertical H.264 sans audio avec les sous-titres du fichier SRT. Respecter les temps du script.'
    }, null, 2))
    let renderInfo: { gl?: string; elapsedS?: number } = {}
    if (cinema) {
      const root = process.resourcesPath && existsSync(join(process.resourcesPath, 'cinema', 'render.cjs'))
        ? join(process.resourcesPath, 'cinema') : join(__dirname, '..', '..', 'cinema')
      ctx.progress('Remotion · préparation de la scène 3D')
      const result = await run(process.execPath, [join(root, 'render.cjs'), brief, source], {
        cwd: root, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, timeoutMs: 3600000, signal: ctx.signal, group: true,
        onLine: (line) => {
          const msg = parseCinemaLine(line)
          if (msg?.done) renderInfo = msg
          else if (msg) ctx.progress(cinemaProgressText(msg.progress, msg.etaS))
        }
      })
      if (result.code !== 0 || result.cancelled || result.timedOut)
        throw new AppError({ code: 'cinema.failed', message: (result.cancelled ? 'Rendu 3D annulé. ' : result.timedOut ? 'Rendu 3D trop long (plus d’une heure). ' : 'Rendu 3D interrompu. ') + result.stderr.slice(-500),
          kept: 'Script, narration et storyboard conservés.', action: 'Vérifie Chrome ou Edge, la mémoire et le disque puis relance Scènes.' })
    }
    const info = existsSync(source) ? await probe(source) : null
    if (!info?.video || info.audio || info.video.codec !== 'h264' || info.video.width !== WIDTH ||
        info.video.height !== HEIGHT || info.video.fps !== 30 || !Number.isFinite(info.durationS) ||
        Math.abs(info.durationS - voice.timeline.duration) > 0.15)
      throw new AppError({ code: 'skill.external', message: 'Rendu attendu dans ' + source + ' · consignes dans rendu-skill.json.',
        kept: 'Texte et narration conservés.', action: 'Dépose le MP4 H.264 muet 1080 × 1920 à 30 i/s puis relance Scènes.' })
    copyFileSync(source, join(ctx.dir.temp, 'guided.mp4'))
    writeAtomic(metaFile, JSON.stringify({ kind: 'external', inputsHash: null }))
    const notes = cinema && board
      ? [`Animation 3D vérifiée : ${describeBoard(board)}.`, renderInfo.gl ? `Rendu ${renderInfo.gl === 'angle' ? 'avec accélération graphique (ANGLE)' : `logiciel (${renderInfo.gl})`} en ${renderInfo.elapsedS ?? '?'} s.` : '', 'Contrôle visuel recommandé : regarde les images de contrôle.'].filter(Boolean)
      : ['Rendu externe vérifié. Contrôle visuel manuel requis.']
    return report([source, brief, srt, ...(board ? [join(ctx.dir.sources, 'storyboard.json')] : [])], notes, 'Montage')
  }
  if (ctx.video.settings.skillId && !access?.ok)
    throw new AppError({ code: 'skill.unavailable', message: 'Style demandé indisponible.', kept: 'Sources conservées.', action: 'Vérifie le Skill.' })
  if (access?.ok) {
    const shots = alignShots(ctx.video.script, ctx.video.settings.shots).map((s) => (s ? { beat: s.beat, visual: s.visual } : null))
    const images = ctx.channelImages ? loadSceneImages(ctx.channelImages) : { images: [], skipped: [] }
    const req: SceneRequest = {
      title: ctx.video.title,
      language: ctx.video.settings.language,
      timeline: voice.timeline,
      width: WIDTH,
      height: HEIGHT,
      fontScale,
      style: access.style,
      previousIssue: ctx.snapshot.correction?.lastIssue ?? null,
      format: ctx.writer?.sceneFormat ?? 'libre',
      shotSeconds: ctx.writer?.shotSeconds ?? 1.5,
      shots,
      images: images.images
    }
    const guideHash = access.style.skillId.startsWith('scripteur:') ? hashInputs({ guide: readFileSync(access.style.styleGuide, 'utf8') }) : null
    const inputsHash = hashInputs({
      v: SCENE_PROMPT_VERSION,
      skill: access.style.skillId,
      style: access.style.styleId,
      guideHash,
      title: req.title,
      timeline: req.timeline,
      fontScale,
      format: req.format,
      shotSeconds: req.shotSeconds,
      shots,
      images: images.images.map((i) => [i.name, i.dataUrl.length, hashInputs(i.dataUrl)])
    })
    const imageNote = images.images.length ? [`${images.images.length} image(s) de la chaîne fournie(s) à la page.`] : []
    const skippedNote = images.skipped.length ? [`Image(s) ignorée(s) : ${images.skipped.join(' ; ')}.`] : []
    const label = `style « ${access.style.styleId} » du Skill ${access.style.skillName}`
    const cached = await ctx.artifacts.findReusable(ctx.video.channelId, 'scenes', inputsHash)
    if (cached) {
      copyFileSync(cached.path, html)
      writeAtomic(metaFile, JSON.stringify({ kind: 'skill', inputsHash } satisfies SceneMeta))
      return report([html, srt], [`Page de scène déjà validée réutilisée (${label}${scale}).`, ...imageNote], 'Montage', { reused: true })
    }
    ctx.progress(`Claude écrit la page de scène (${label})`)
    const raw = await access.write(join(ctx.dir.temp, `claude-scene-${(ctx.snapshot.correction?.autoCorrections ?? 0) + 1}`), req, ctx.signal)
    const issues = validateSceneHtml(raw)
    if (issues.length > 0)
      throw new CheckFailure(['Page de scène'], {
        code: 'scene.invalid',
        message: `La page de scène écrite par Claude a été refusée : ${issues.join(', ')}.`,
        kept: 'Le texte, la voix et la réponse de Claude sont conservés ; rien n’a été exécuté.',
        action: 'Relance l’étape Scènes ou choisis le style intégré Essentiel.'
      })
    writeAtomic(html, composeSceneHtml(raw, req))
    writeAtomic(metaFile, JSON.stringify({ kind: 'skill', inputsHash } satisfies SceneMeta))
    return report(
      [html, srt],
      [`${voice.timeline.segments.length} scène(s), page écrite par Claude selon le ${label}${scale}${req.format === 'short' ? `, format short (plan toutes les ${req.shotSeconds} s)` : ''}. Usage imputé au forfait Claude.`, ...imageNote, ...skippedNote],
      'Montage'
    )
  }

  writeAtomic(html, essentielHtml({ title: ctx.video.title, timeline: voice.timeline, width: WIDTH, height: HEIGHT, fontScale }))
  writeAtomic(metaFile, JSON.stringify({ kind: 'essentiel', inputsHash: null } satisfies SceneMeta))
  return report([html, srt], [`${voice.timeline.segments.length} scène(s), style Essentiel, ${voice.timeline.duration.toFixed(1)} s${scale}.`], 'Montage')
}

const sceneMeta = (ctx: StepContext): SceneMeta => {
  const file = join(ctx.dir.temp, 'scene-meta.json')
  return existsSync(file) ? readJson<SceneMeta>(file) : { kind: 'essentiel', inputsHash: null }
}

async function renderStep(ctx: StepContext): Promise<StepReport> {
  const voice = readJson<VoiceFile>(join(ctx.dir.sources, 'voice.json'))
  const silent = join(ctx.dir.temp, 'image.mp4')
  const final = join(ctx.dir.renders, 'video.mp4')
  const partial = join(ctx.dir.renders, 'video.partiel.mp4')
  rmSync(silent, { force: true })
  const meta = sceneMeta(ctx)
  if (meta.kind === 'external') copyFileSync(join(ctx.dir.temp, 'guided.mp4'), silent)
  const stats = meta.kind === 'external' ? {
    durationS: voice.timeline.duration, frames: Math.round(voice.timeline.duration * 30), probes: [], captureMs: 0
  } : await renderPage({
    htmlFile: join(ctx.dir.temp, 'scene.html'),
    outFile: silent,
    width: WIDTH,
    height: HEIGHT,
    fps: ctx.video.settings.fps,
    encoder: ctx.encoder,
    signal: ctx.signal,
    probeTimes: voice.timeline.segments.map((s) => (s.start + s.end) / 2 + 0.3),
    onProgress: (done, total) => ctx.progress(`Images ${done} / ${total}`)
  }).catch((error: unknown) => {
    // Une page écrite par Claude qui ne se rend pas est un défaut corrigeable (page réécrite, plafond de 2).
    if (meta.kind !== 'skill' || ctx.signal.aborted) throw error
    const detail = error instanceof AppError ? error.info.message : (error as Error).message
    throw new CheckFailure(['Page de scène'], {
      code: 'scene.render_failed',
      message: `La page de scène ne se rend pas : ${detail.slice(0, 300)}`,
      kept: 'Le texte, la voix et la page fautive sont conservés pour examen.',
      action: 'Relance l’étape Scènes ou choisis le style intégré Essentiel.'
    })
  })
  writeAtomic(join(ctx.dir.renders, 'sondes.json'), JSON.stringify(stats.probes, null, 2))

  rmSync(partial, { force: true })
  if (voice.audioFile) {
    ctx.progress('Assemblage image et voix')
    const r = await run(
      FFMPEG,
      ['-hide_banner', '-loglevel', 'error', '-y', '-i', silent, '-i', voice.audioFile, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-af', 'apad', '-t', String(stats.durationS), '-movflags', '+faststart', partial],
      { timeoutMs: 300_000, signal: ctx.signal }
    )
    if (r.code !== 0)
      throw new AppError({
        code: 'render.mux_failed',
        message: `Assemblage de la voix impossible : ${firstLine(r.stderr) || `code ${r.code}`}.`,
        kept: `La piste image (${silent}) et la voix sont conservées.`,
        action: 'Relance l’étape Montage.'
      })
  } else {
    renameSync(silent, partial)
  }
  renameSync(partial, final)
  return report([final], [meta.kind === 'external' ? 'Rendu externe assemblé.' : `${stats.frames} images en ${(stats.captureMs / 1000).toFixed(1)} s, encodeur ${ctx.encoder}.`], 'Vérification')
}

async function checkStep(ctx: StepContext): Promise<StepReport> {
  const voice = readJson<VoiceFile>(join(ctx.dir.sources, 'voice.json'))
  const file = join(ctx.dir.renders, 'video.mp4')
  const { checks } = await verifyVideo(file, {
    width: WIDTH,
    height: HEIGHT,
    durationS: Math.round(voice.timeline.duration * ctx.video.settings.fps) / ctx.video.settings.fps,
    expectAudio: voice.audioFile !== null
  })
  const probes = readJson<{ t: number; overflow: boolean }[]>(join(ctx.dir.renders, 'sondes.json'))
  const cut = probes.filter((p) => p.overflow)
  if (probes.length > 0) checks.push({
    label: 'Texte coupé',
    passed: cut.length === 0,
    detail: cut.length === 0 ? `${probes.length} phrase(s) contrôlée(s), aucun débordement.` : `Débordement à ${cut.map((p) => `${p.t.toFixed(1)} s`).join(', ')}.`
  })

  // Images de contrôle : début, milieu, fin.
  const shots = join(ctx.dir.renders, 'controle')
  mkdirSync(shots, { recursive: true })
  const d = voice.timeline.duration
  for (const [name, t] of [['debut', Math.min(1, d / 4)], ['milieu', d / 2], ['fin', Math.max(0, d - 0.6)]] as const) {
    await run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', t.toFixed(2), '-i', file, '-frames:v', '1', '-vf', 'scale=540:-1', '-q:v', '3', join(shots, `${name}.jpg`)], { timeoutMs: 60_000 })
  }
  writeAtomic(join(ctx.dir.renders, 'controle.json'), JSON.stringify(checks, null, 2))

  const failed = checks.filter((c) => !c.passed)
  if (failed.length > 0 && sceneMeta(ctx).kind === 'skill' && failed.every((c) => c.label === 'Écran noir prolongé'))
    failed.splice(0, failed.length, { label: 'Page de scène', passed: false, detail: `écran noir prolongé (${failed[0]!.detail})` })
  if (failed.length > 0)
    throw new CheckFailure(failed.map((c) => c.label), {
      code: 'check.failed',
      message: `Contrôle bloquant : ${failed.map((c) => `${c.label} (${c.detail})`).join(' ; ')}`,
      kept: `La vidéo est conservée pour examen : ${file}. Elle ne sera ni exportée ni publiée.`,
      action: 'Raccourcis la phrase concernée ou corrige la cause, puis crée une nouvelle version.'
    })
  const meta = sceneMeta(ctx)
  // Seule une page de Skill qui a passé tous les contrôles est mise en cache.
  if (meta.kind === 'skill' && meta.inputsHash) await ctx.artifacts.add(ctx.video.id, 'scenes', join(ctx.dir.temp, 'scene.html'), meta.inputsHash)
  ctx.videos.setOutputs(ctx.video.id, { mp4: file, thumbnail: join(shots, 'debut.jpg') })
  return report([file, join(ctx.dir.renders, 'controle.json')], checks.map((c) => `${c.label} : ${c.detail}`), 'Export')
}

function probesMissing(ctx: StepContext) {
  return readJson<unknown[]>(join(ctx.dir.renders, 'sondes.json')).length === 0
}

async function exportStep(ctx: StepContext): Promise<StepReport> {
  const out = ctx.dir.exports
  if (existsSync(out) && readdirSync(out).length > 0)
    throw new AppError({
      code: 'export.exists',
      message: 'Un export existe déjà pour cette version.',
      kept: `L’export existant est intact : ${out}`,
      action: 'Ouvre le dossier d’export. Pour refaire l’export, crée une nouvelle version.'
    })
  const tmp = `${out}.partiel`
  rmSync(tmp, { recursive: true, force: true })
  mkdirSync(tmp, { recursive: true })
  const slug = ctx.video.title.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60) || 'video'
  const name = `${slug}-v${ctx.video.version}`
  copyFileSync(join(ctx.dir.renders, 'video.mp4'), join(tmp, `${name}.mp4`))
  copyFileSync(join(ctx.dir.renders, 'controle', 'debut.jpg'), join(tmp, `${name}-miniature.jpg`))
  copyFileSync(join(ctx.dir.sources, 'sous-titres.srt'), join(tmp, `${name}.srt`))
  writeFileSync(join(tmp, 'titre.txt'), ctx.video.title, 'utf8')
  const extras = ctx.video.settings.extras
  writeFileSync(join(tmp, 'description.txt'), extras?.caption ? cleanSpeech(extras.caption) : ctx.video.script.map(cleanSpeech).join(' '), 'utf8')
  writeFileSync(join(tmp, 'hashtags.txt'), '', 'utf8')
  if (extras?.hooks.length) writeFileSync(join(tmp, 'hooks-a-tester.txt'), extras.hooks.map((h, i) => `${i + 1}. ${h}`).join('\n') + '\n', 'utf8')
  if (extras?.factNotes.length)
    writeFileSync(join(tmp, 'verification-chiffres.md'), `# Vérification des chiffres (à contrôler avant publication)\n\n${extras.factNotes.map((f) => `- ${f}`).join('\n')}\n`, 'utf8')
  const shots = alignShots(ctx.video.script, ctx.video.settings.shots)
  if (shots.some(Boolean))
    writeFileSync(
      join(tmp, 'decoupage.md'),
      `# Découpage\n\n| # | Rôle | Voix | Ce qu’on voit |\n|---|---|---|---|\n${ctx.video.script.map((t, i) => `| ${i + 1} | ${shots[i]?.beat ?? ''} | ${t.replace(/\|/g, '/')} | ${(shots[i]?.visual ?? '').replace(/\|/g, '/')} |`).join('\n')}\n`,
      'utf8'
    )
  const checks = readJson<unknown>(join(ctx.dir.renders, 'controle.json'))
  const manifest = {
    application: 'StudioFlow',
    createdAt: new Date().toISOString(),
    video: { id: ctx.video.id, version: ctx.video.version, parentId: ctx.video.parentId, title: ctx.video.title, changeNote: ctx.video.changeNote },
    channel: ctx.snapshot.channel.name,
    settings: ctx.video.settings,
    script: ctx.video.script,
    visualReviewRequired: probesMissing(ctx),
    checks,
    notes: [
      'Aucun hashtag généré automatiquement : hashtags.txt est vide.',
      ...(extras?.factNotes.length ? ['Chiffres écrits par Claude : à contrôler avant publication (verification-chiffres.md).'] : []),
      'Rien n’a été publié.'
    ]
  }
  writeFileSync(join(tmp, 'manifeste.json'), JSON.stringify(manifest, null, 2), 'utf8')
  rmSync(out, { recursive: true, force: true }) // dossier vide vérifié plus haut
  renameSync(tmp, out)
  ctx.videos.setOutputs(ctx.video.id, { exportFolder: out, mp4: join(out, `${name}.mp4`), thumbnail: join(out, `${name}-miniature.jpg`) })
  return report(readdirSync(out).map((f) => join(out, f)), ['Export local prêt. Rien n’a été publié.'], 'Aucune')
}
