import { resolveEngine, STEP_LABELS, type StepId } from '@shared/production'
import { checkEngine, engineUnavailable } from './engines'
import { profileFor } from '../skills/profiles'
import { AppError } from '@shared/result'
import type { EncoderStatus } from '@shared/contracts'
import type { ArtifactRepository } from '../db/artifacts'
import type { Db } from '../db/database'
import type { VideoRepository } from '../db/videos'
import { log } from '../log/logger'
import { videoDirs, type DataPaths } from '../services/paths'
import { CheckFailure, runStep } from './steps'
import { decideCorrection } from './corrections'
import { diskFullError, ensureFreeSpace } from '../services/disk'
import type { VoiceProvider } from './voice'
import type { ResolvedSkillStyle, SkillSceneAccess } from './skillScene'
import type { WriterProfile } from '@shared/writers'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { channelImagesDir } from '../services/paths'
import { appendJournal } from './journal'
import { STEP_ROLE, type AgentJournalEntry } from '@shared/agents'

const LEASE_MS = 120_000

export interface RunnerDeps {
  db: Db
  paths: DataPaths
  videos: VideoRepository
  artifacts: ArtifactRepository
  voice: VoiceProvider
  encoder: () => Promise<EncoderStatus['id'] | null>
  onChange: (videoId: string, message?: string) => void
  /** Accès au rendu natif d'un style de Skill (autorisation, Skill résolu, rédacteur). */
  skillScene?: (skillId: string, styleId: string) => Promise<SkillSceneAccess>
  /** Rendu par Claude d'un guide visuel qui ne vient pas d'un Skill (scripteur). */
  styleScene?: (style: ResolvedSkillStyle) => Promise<SkillSceneAccess>
  /** Scripteur d'une vidéo (format de scène, rythme des plans, guide visuel). */
  writer?: (writerId: string | null) => WriterProfile | null
  /** Skill importé (adaptateur natif) : dossier, révision et empreinte. */
  skillInfo?: (skillId: string) => { id: string; dir: string; revision: string | null; digest: string } | null
  /** Lancement automatique de Claude autorisé par le propriétaire (Réglages › Claude). */
  claudeUnattended?: () => boolean
  /** Contexte de chaîne pour les briefs natifs. */
  channelBrief?: (channelId: string) => { name: string; tone: string; characters: string; rules: string } | undefined
}

/**
 * Exécution durable : une seule étape à la fois, réservée en base avec expiration renouvelable.
 * Fermer la fenêtre n'arrête rien ; quitter remet l'étape en attente pour reprise.
 */
export class ProductionRunner {
  private current: { videoId: string; step: StepId; abort: AbortController } | null = null
  private looping = false
  private stopped = false
  private stopReason: 'quit' | 'cancel' | null = null

  constructor(private readonly deps: RunnerDeps) {}

  start(): void {
    const recovered = this.deps.videos.recoverExpired()
    if (recovered > 0) log('info', `${recovered} étape(s) interrompue(s) reprise(s) au démarrage`)
    this.wake()
  }

  wake(): void {
    if (this.looping || this.stopped) return
    this.looping = true
    void this.loop().finally(() => {
      this.looping = false
    })
  }

  private async loop(): Promise<void> {
    while (!this.stopped) {
      const job = this.deps.videos.claimNext(LEASE_MS)
      if (!job) return
      await this.execute(job.videoId, job.step)
    }
  }

  private async execute(videoId: string, step: StepId): Promise<void> {
    const { videos } = this.deps
    const abort = new AbortController()
    this.current = { videoId, step, abort }
    this.stopReason = null
    const lease = setInterval(() => videos.renewLease(videoId, step, LEASE_MS), LEASE_MS / 3)
    this.deps.onChange(videoId, `${STEP_LABELS[step]} : démarrage`)
    let versionDir: string | null = null
    const note = (kind: AgentJournalEntry['kind'], summary: string, extra: Partial<AgentJournalEntry> = {}) => {
      if (!versionDir) return
      try {
        appendJournal(versionDir, { at: new Date().toISOString(), role: STEP_ROLE[step], step, kind, summary, files: [], knownCost: null, reused: false, ...extra })
      } catch (e) {
        log('warn', `Journal des agents non écrit pour ${videoId}`, { message: (e as Error).message })
      }
    }
    try {
      if (step !== 'script' && step !== 'check') ensureFreeSpace(this.deps.paths.root)
      const video = videos.get(videoId)
      versionDir = videoDirs(this.deps.paths, video.channelId, video.rootId, video.version).base
      const encoder = step === 'render' ? await this.deps.encoder() : 'libx264'
      if (!encoder)
        throw new AppError({ code: 'render.no_encoder', message: 'Aucun encodeur vidéo disponible.', kept: 'Les étapes précédentes sont conservées.', action: 'Vérifie FFmpeg dans Réglages › Diagnostic puis relance.' })
      const { skillId, skillStyleId } = video.settings
      const dirs = videoDirs(this.deps.paths, video.channelId, video.rootId, video.version)
      const writer = this.deps.writer?.(video.settings.writerId) ?? null
      let skillScene: SkillSceneAccess | null = null
      let nativeSkill: ReturnType<NonNullable<RunnerDeps['skillInfo']>> = null
      // Le moteur est vérifié avant la voix : aucune narration facturée pour rien, aucun moteur de remplacement.
      const engine = resolveEngine(video.settings)
      if (step === 'voice' || step === 'scenes') {
        nativeSkill = engine === 'natif' && skillId ? (this.deps.skillInfo?.(skillId) ?? null) : null
        let profileProblem: string | null = null
        if (nativeSkill) {
          try {
            profileFor(nativeSkill.dir, join(this.deps.paths.skills, 'profils'))
          } catch (e) {
            profileProblem = (e as Error).message
          }
        }
        const check = checkEngine(engine, { skillDir: nativeSkill?.dir ?? null, profileProblem })
        if (!check.ok) throw engineUnavailable(engine, check)
        if (engine === 'page-claude') {
          if (skillId) skillScene = skillStyleId && this.deps.skillScene ? await this.deps.skillScene(skillId, skillStyleId) : null
          else if (writer?.visualGuide && this.deps.styleScene) skillScene = await this.deps.styleScene(writerStyle(dirs.temp, writer))
          if (!skillScene?.ok)
            throw new AppError({ code: 'skill.unavailable', message: skillScene?.reason ?? (skillId ? 'Style du Skill indisponible.' : 'Aucun Skill ni guide visuel de scripteur pour la page animée.'), kept: 'Le script est conservé. Aucune voix synthétisée, aucun style de remplacement.', action: 'Vérifie le style et Claude, ou choisis un autre moteur.' })
          if (step === 'voice') skillScene = null
        }
      }
      const report = await runStep(step, {
        skillScene,
        writer,
        channelImages: channelImagesDir(this.deps.paths, video.channelId),
        skill: nativeSkill,
        ateliers: join(this.deps.paths.root, 'ateliers'),
        skillProfiles: join(this.deps.paths.skills, 'profils'),
        autoSkillRun: video.settings.autoSkillRun === true && (this.deps.claudeUnattended?.() ?? false),
        channelBrief: this.deps.channelBrief?.(video.channelId),
        video,
        snapshot: videos.getSnapshot(videoId),
        dir: dirs,
        videos,
        artifacts: this.deps.artifacts,
        voice: this.deps.voice,
        encoder,
        signal: abort.signal,
        progress: (message) => this.deps.onChange(videoId, `${STEP_LABELS[step]} : ${message}`)
      })
      videos.setJob(videoId, step, 'completed', { message: report.observations.join(' · '), reused: report.reused })
      note('deliverable', report.observations.join(' · '), { files: report.files, knownCost: report.knownCost, reused: report.reused })
      if (report.knownCost)
        this.deps.db
          .prepare("INSERT INTO usage_events (job_id, provider, units, cost, currency, recorded_at) VALUES ((SELECT id FROM jobs WHERE video_id = ? AND step = ?), ?, ?, NULL, NULL, ?)")
          .run(videoId, step, report.knownCost.provider, report.knownCost.units, new Date().toISOString())
      if (step === 'export') videos.setStatus(videoId, 'ready')
    } catch (error) {
      if (this.stopReason === 'quit') {
        videos.suspendRunning()
      } else if (this.stopReason === 'cancel') {
        // L'annulation a déjà mis à jour la base.
      } else {
        const disk = diskFullError(error)
        const info = disk
          ? disk.info
          : error instanceof AppError
            ? error.info
            : { code: 'internal', message: (error as Error).message, kept: 'Les étapes terminées sont conservées.', action: 'Relance la production.' }
        log('error', `Étape ${step} en échec pour ${videoId}`, info)
        if (error instanceof CheckFailure) {
          const snap = videos.getSnapshot(videoId)
          const decision = decideCorrection(snap.correction ?? { autoCorrections: 0, fontScale: 1 }, error.failedChecks, info.message)
          if (decision.kind === 'retry') {
            videos.setCorrection(videoId, decision.next)
            videos.requeue(videoId, decision.redo, decision.note)
            note('correction', `${info.message} → ${decision.note}`)
            log('info', decision.note)
            return
          }
          if (decision.kind === 'ask_user') {
            videos.setJob(videoId, step, 'waiting_user', { error: { message: `${info.message} ${decision.note}`, kept: info.kept, action: info.action } })
            videos.setStatus(videoId, 'waiting_user')
            note('decision', `${info.message} ${decision.note} Décision demandée au propriétaire.`)
            return
          }
        }
        if (info.code === 'skill.waiting') {
          videos.setJob(videoId, step, 'waiting_user', { error: { message: info.message, kept: info.kept, action: info.action, code: info.code } })
          videos.setStatus(videoId, 'waiting_user')
          note('decision', `${info.message} Décision demandée au propriétaire.`)
          return
        }
        const state = info.code === 'voice.quota' ? 'waiting_quota' : 'failed'
        videos.setJob(videoId, step, state, { error: { message: info.message, kept: info.kept, action: info.action, code: info.code } })
        videos.setStatus(videoId, state === 'waiting_quota' ? 'waiting_user' : 'failed')
        note('failure', `${info.message} Conservé : ${info.kept} À faire : ${info.action}`)
      }
    } finally {
      clearInterval(lease)
      this.current = null
      this.deps.onChange(videoId)
    }
  }

  cancel(videoId: string): void {
    this.deps.videos.cancel(videoId)
    if (this.current?.videoId === videoId) {
      this.stopReason = 'cancel'
      this.current.abort.abort()
    }
    this.deps.onChange(videoId)
  }

  /** Quitter : interrompt l'étape en cours et la remet en attente. */
  stop(): void {
    this.stopped = true
    if (this.current) {
      this.stopReason = 'quit'
      this.current.abort.abort()
    }
    this.deps.videos.suspendRunning()
  }
}

/** Guide visuel d'un scripteur écrit en STYLE.md dans le dossier de la version, lisible par Claude (lecture seule). */
function writerStyle(tempDir: string, writer: WriterProfile): ResolvedSkillStyle {
  const dir = join(tempDir, 'style-scripteur')
  mkdirSync(dir, { recursive: true })
  const guide = join(dir, 'STYLE.md')
  writeFileSync(guide, `# Style visuel du scripteur « ${writer.name} »\n\n${writer.visualGuide ?? ''}\n`, 'utf8')
  return { skillId: `scripteur:${writer.id}`, skillName: `scripteur ${writer.name}`, styleId: writer.id, dir, styleGuide: guide, demoDir: null }
}
