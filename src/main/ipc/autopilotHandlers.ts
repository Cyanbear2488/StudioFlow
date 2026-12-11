import { z } from 'zod'
import { AutopilotSaveSchema, AutopilotSettingsSchema, isValidTimezone, nextSlots, type AutopilotView } from '@shared/autopilot'
import { AppError } from '@shared/result'
import type { AppContext } from '../app/context'
import type { AutopilotScheduler } from '../autopilot/scheduler'
import type { AutopilotRepository } from '../db/autopilot'
import { log } from '../log/logger'
import type { Handle } from './handlers'

export interface AutopilotDeps {
  repo: () => AutopilotRepository
  scheduler: () => AutopilotScheduler
}

const ChannelRef = z.object({ channelId: z.string().regex(/^[a-z0-9-]{8,64}$/) })

export function registerAutopilotIpc(ctx: AppContext, handle: Handle, deps: AutopilotDeps): void {
  const view = (channelId: string): AutopilotView => {
    const channel = ctx.requireWorkspace().channels.get(channelId)
    const repo = deps.repo()
    const settings = repo.getSettings(channelId)
    const tz = isValidTimezone(channel.timezone) ? channel.timezone : 'Europe/Paris'
    return {
      channelId,
      enabled: repo.isEnabled(channelId),
      globallyPaused: ctx.config.get().automationPaused,
      settings,
      timezone: tz,
      nextSlots: nextSlots(settings, tz, Date.now(), 5).map((s) => ({ local: s.local, at: new Date(s.at).toISOString() })),
      budgetUsed: repo.charactersThisMonth(channelId),
      runs: repo.listRuns(channelId)
    }
  }

  handle('autopilot:get', ChannelRef, ({ channelId }) => view(channelId))

  handle('autopilot:save', AutopilotSaveSchema, ({ channelId, enabled, settings }) => {
    ctx.requireWorkspace().channels.get(channelId)
    if (enabled && settings.voiceMode === 'elevenlabs' && !settings.voiceId)
      throw new AppError({ code: 'autopilot.no_voice', message: 'Choisis une voix ElevenLabs pour l’Autopilot, ou le test muet.', kept: 'Les réglages précédents sont conservés.', action: 'Choisis une voix puis enregistre.' })
    deps.repo().save(channelId, enabled, AutopilotSettingsSchema.parse(settings))
    log('info', `Autopilot ${enabled ? 'activé' : 'désactivé'} par le propriétaire pour la chaîne ${channelId}`)
    return view(channelId)
  })

  /** Coupure immédiate de toute l'automatisation, toutes chaînes confondues. */
  handle('autopilot:stopAll', null, () => {
    ctx.config.update({ automationPaused: true })
    const stopped = deps.scheduler().stopAll()
    log('info', `Automatisation globale coupée par le propriétaire (${stopped} créneau(x) arrêté(s))`)
    return { paused: true, stopped }
  })

  handle('autopilot:retryRun', z.object({ channelId: z.string().regex(/^[a-z0-9-]{8,64}$/), runId: z.string().uuid() }), ({ channelId, runId }) => {
    if (!deps.repo().retryNow(runId))
      throw new AppError({ code: 'autopilot.not_retryable', message: 'Ce créneau ne peut pas être relancé (déjà lancé ou en cours).', kept: 'Rien n’a changé.', action: 'Recharge le calendrier.' })
    log('info', `Créneau Autopilot ${runId} relancé par le propriétaire`)
    if (!ctx.config.get().automationPaused) void deps.scheduler().tick()
    return view(channelId)
  })

  handle('autopilot:resumeAll', null, () => {
    ctx.config.update({ automationPaused: false })
    log('info', 'Automatisation globale réactivée par le propriétaire')
    void deps.scheduler().tick()
    return { paused: false, stopped: 0 }
  })
}
