import { MetricInputSchema } from '@shared/analytics'
import { AnalyticsRepository } from '../editorial/analytics'
import { publishStatuses } from '../publishing/adapters'
import { channelMemory } from '../editorial/memory'
import { z } from 'zod'
import { ScriptSchema, VideoCreateSchema, VideoListSchema, VideoRefSchema, VideoReviseSchema, type VoiceStatus } from '@shared/production'
import { AppError } from '@shared/result'
import type { AppContext } from '../app/context'
import type { ProductionRunner } from '../production/runner'
import { ShotSchema } from '@shared/writers'
import { assertRetryAllowed, createVideo, planRevision, reviseVideo } from '../production/service'
import type { ElevenLabsClient } from '../production/voice'
import { readJournal } from '../production/journal'
import { channelStats } from '../db/stats'
import type { VideoAgentReport } from '@shared/agents'
import type { SecretStore } from '../services/secrets'
import type { Handle } from './handlers'

export interface ProductionDeps {
  runner: () => ProductionRunner
  secrets: SecretStore
  elevenlabs: ElevenLabsClient
  /** Réglages › Claude : lancement de Claude Code sans surveillance autorisé. */
  claudeUnattended: () => boolean
}

const approved = z.object({ approvedCharacters: z.number().int().nonnegative().optional() })

export function registerProductionIpc(ctx: AppContext, handle: Handle, deps: ProductionDeps): void {
  const ws = () => ctx.requireWorkspace()

  handle('videos:list', VideoListSchema, ({ channelId }) => ws().videos.listByChannel(channelId))
  handle('stats:channel', VideoListSchema, ({ channelId }) => {
    ws().channels.get(channelId)
    return channelStats(ws().db, channelId)
  })
  handle('analytics:record', MetricInputSchema, (input) => new AnalyticsRepository(ws().db).record(input))
  handle('analytics:performances', VideoListSchema, ({ channelId }) => {
    ws().channels.get(channelId)
    return { videos: new AnalyticsRepository(ws().db).performances(channelId), memory: channelMemory(ws().db, channelId) }
  })
  handle('publish:status', null, () => publishStatuses())
  handle('videos:listAll', null, () => ws().videos.listAll())
  handle('videos:get', VideoRefSchema, ({ id }) => ws().videos.get(id))
  // Rapports des agents : les 12 versions les plus récentes de la chaîne, lues depuis leur journal.
  handle('agents:reports', VideoListSchema, ({ channelId }) =>
    ws()
      .videos.listByChannel(channelId)
      .slice(0, 12)
      .map((v): VideoAgentReport => ({ videoId: v.id, title: v.title, version: v.version, status: v.status, steps: v.steps, entries: readJournal(v.outputs.folder) }))
  )
  handle('videos:versions', VideoRefSchema, ({ id }) => ws().videos.versions(ws().videos.get(id).rootId))

  handle('videos:create', VideoCreateSchema.and(approved), (input) => {
    const video = createVideo(ws(), input)
    deps.runner().wake()
    return video
  })
  handle('videos:planRevision', z.object({ id: VideoRefSchema.shape.id, script: ScriptSchema, shots: z.array(ShotSchema.nullable()).max(40).nullable().optional() }), ({ id, script }) =>
    planRevision(ws(), id, script)
  )
  handle('videos:revise', VideoReviseSchema.and(approved), (input) => {
    const video = reviseVideo(ws(), input)
    deps.runner().wake()
    return video
  })

  handle('production:cancel', VideoRefSchema, ({ id }) => {
    deps.runner().cancel(id)
    return ws().videos.get(id)
  })
  handle('production:retry', VideoRefSchema.extend({ confirmUncertain: z.boolean().optional(), runSkillNow: z.boolean().optional() }), ({ id, confirmUncertain, runSkillNow }) => {
    const v = ws().videos.get(id)
    if (runSkillNow) {
      if (!deps.claudeUnattended())
        throw new AppError({
          code: 'claude.not_allowed',
          message: 'Le lancement automatique de Claude Code n’est pas autorisé.',
          kept: 'Le brief et la voix sont conservés ; rien n’a été lancé.',
          action: 'Réglages › Claude Code : coche l’autorisation, puis reviens cliquer sur « Lancer le Skill maintenant ». Ou lance la commande affichée à la main.'
        })
      ws().videos.allowSkillRun(id)
    }
    if (v.status === 'ready')
      throw new AppError({ code: 'video.ready', message: 'Cette version est déjà terminée.', kept: 'La vidéo et son export sont intacts.', action: 'Crée une nouvelle version pour la modifier.' })
    assertRetryAllowed(ws().videos.jobDetail(id, 'voice'), confirmUncertain)
    ws().videos.retry(id)
    deps.runner().wake()
    return ws().videos.get(id)
  })

  const status = (): VoiceStatus => ({ encryptionAvailable: deps.secrets.available(), hasKey: deps.secrets.has('elevenlabs') })
  handle('voice:status', null, status)
  handle('voice:setKey', z.object({ key: z.string().trim().min(10, 'Clé trop courte.').max(200) }), ({ key }) => {
    deps.secrets.set('elevenlabs', key)
    return status()
  })
  handle('voice:removeKey', null, () => {
    deps.secrets.remove('elevenlabs')
    return status()
  })
  // Appels gratuits : liste des voix et quota restant.
  handle('voice:voices', null, () => deps.elevenlabs.voices())
  handle('voice:quota', null, () => deps.elevenlabs.quota())
}
