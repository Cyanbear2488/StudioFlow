import { STEPS, VideoCreateSchema, type RevisionPlan, VideoReviseSchema, VideoSettingsSchema, type StepId, type Video, type VideoCreateInput, type VideoReviseInput } from '@shared/production'
import { AppError } from '@shared/result'
import type { Workspace } from '../app/context'
import { videoDirs } from '../services/paths'
import { joinedText } from './voice'
import type { JobDetail } from '../db/videos'

/** Vérifie l'accord explicite sur le coût connu avant toute synthèse facturée. */
function assertApproved(voiceMode: string, script: string[], approvedCharacters: number | undefined, reusable: boolean) {
  if (voiceMode !== 'elevenlabs' || reusable) return
  const chars = joinedText(script).length
  if (approvedCharacters !== chars)
    throw new AppError({
      code: 'cost.not_approved',
      message: `La synthèse ElevenLabs consommera ${chars} caractères et n’a pas été approuvée.`,
      kept: 'Rien n’a été lancé ni facturé.',
      action: 'Confirme le coût affiché puis relance.'
    })
}

export function createVideo(ws: Workspace, raw: VideoCreateInput & { approvedCharacters?: number }): Video {
  const input = VideoCreateSchema.parse(raw)
  const channel = ws.channels.get(input.channelId)
  const settings = VideoSettingsSchema.parse({ ...input.settings, language: channel.language })
  if (settings.voiceMode === 'elevenlabs' && !settings.voiceId)
    throw new AppError({ code: 'voice.no_voice', message: 'Choisis une voix ElevenLabs, ou passe en test muet.', kept: 'Ton texte est conservé dans le formulaire.', action: 'Sélectionne une voix.' })
  assertApproved(settings.voiceMode, input.script, raw.approvedCharacters, false)
  return ws.videos.create({
    channelId: channel.id,
    ideaId: input.ideaId,
    parentId: null,
    version: 1,
    title: input.title,
    script: input.script,
    changeNote: 'Version initiale',
    snapshot: {
      settings,
      channel: { name: channel.name, language: channel.language, tone: channel.settings.tone, audience: channel.settings.audience, rules: channel.settings.rules }
    },
    folderFor: (id) => videoDirs(ws.paths, channel.id, id, 1).base
  })
}

export function planRevision(ws: Workspace, id: string, script: string[]): RevisionPlan {
  const parent = ws.videos.get(id)
  const sameText = JSON.stringify(parent.script) === JSON.stringify(script)
  // Le texte détermine la voix ; la voix détermine scènes, montage, vérification et export.
  const redo: StepId[] = sameText ? ['scenes', 'render', 'check', 'export'] : ['script', 'voice', 'scenes', 'render', 'check', 'export']
  const voiceBillable = !sameText && parent.settings.voiceMode === 'elevenlabs'
  return { redo, reuse: STEPS.filter((s) => !redo.includes(s)), billableCharacters: voiceBillable ? joinedText(script).length : 0 }
}

export function reviseVideo(ws: Workspace, raw: VideoReviseInput & { approvedCharacters?: number }): Video {
  const input = VideoReviseSchema.parse(raw)
  const parent = ws.videos.get(input.id)
  const plan = planRevision(ws, parent.id, input.script)
  assertApproved(parent.settings.voiceMode, input.script, raw.approvedCharacters, plan.billableCharacters === 0)
  const snap = ws.videos.getSnapshot(parent.id)
  const version = ws.videos.nextVersion(parent.rootId)
  return ws.videos.create({
    channelId: parent.channelId,
    ideaId: parent.ideaId,
    parentId: parent.id,
    rootId: parent.rootId,
    version,
    title: parent.title,
    script: input.script,
    changeNote: input.changeNote || 'Texte modifié',
    snapshot: { settings: snap.settings, channel: snap.channel },
    folderFor: () => videoDirs(ws.paths, parent.channelId, parent.rootId, version).base
  })
}

/** Réponse incertaine après une synthèse facturée : pas de nouvelle tentative sans vérification explicite. */
export function assertRetryAllowed(voiceDetail: JobDetail, confirmUncertain?: boolean): void {
  if (voiceDetail.error?.code === 'voice.uncertain' && !confirmUncertain)
    throw new AppError({
      code: 'voice.uncertain_confirm',
      message: 'La synthèse précédente a peut-être été facturée (connexion coupée pendant l’envoi).',
      kept: 'Rien n’a été relancé.',
      action: 'Vérifie l’historique ElevenLabs, puis confirme la reprise : elle refacturera le texte.'
    })
}
