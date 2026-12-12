import { ENGINE_VERSION, resolveEngine, STEPS, VideoCreateSchema, type RevisionPlan, VideoReviseSchema, VideoSettingsSchema, type StepId, type Video, type VideoCreateInput, type VideoReviseInput } from '@shared/production'
import { AppError } from '@shared/result'
import type { Workspace } from '../app/context'
import { videoDirs } from '../services/paths'
import { alignShots, billableCharacters, type Shot } from '@shared/writers'
import type { JobDetail } from '../db/videos'

/** Vérifie l'accord explicite sur le coût connu avant toute synthèse facturée. */
function assertApproved(voiceMode: string, chars: number, approvedCharacters: number | undefined, reusable: boolean) {
  if (voiceMode !== 'elevenlabs' || reusable) return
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
  settings.nicheId ??= channel.settings.nicheId
  if (settings.voiceMode === 'elevenlabs' && !settings.voiceId)
    throw new AppError({ code: 'voice.no_voice', message: 'Choisis une voix ElevenLabs, ou passe en test muet.', kept: 'Ton texte est conservé dans le formulaire.', action: 'Sélectionne une voix.' })
  const shots = settings.shots ? alignShots(input.script, settings.shots) : null
  settings.shots = shots
  // Choix explicite et versionné du moteur ; les anciens indicateurs restent cohérents pour la lecture.
  const engine = resolveEngine(settings)
  if (engine === 'guide' && !settings.skillId)
    throw new AppError({ code: 'engine.needs_skill', message: 'Le fichier guidé suit les consignes d’un Skill : choisis un Skill ou un autre moteur.', kept: 'Ton texte est conservé dans le formulaire.', action: 'Sélectionne un Skill, ou choisis Essentiel pour un aperçu technique.' })
  if (engine === 'natif' && !settings.skillId)
    throw new AppError({ code: 'engine.needs_skill', message: 'Le moteur « Skill complet » exécute un Skill : choisis le Skill de cette vidéo.', kept: 'Ton texte est conservé dans le formulaire.', action: 'Sélectionne le Skill, ou choisis un autre moteur.' })
  Object.assign(settings, { engine, engineVersion: ENGINE_VERSION, cinema: engine === 'scene-3d', guidedRender: engine === 'guide' })
  // Agent critique : un script refusé ne part pas en génération coûteuse (voix ElevenLabs ou exécution d'un Skill) sans choix explicite.
  const review = settings.extras?.review
  const costly = settings.voiceMode === 'elevenlabs' || engine === 'natif'
  if (review && !review.approved && costly && !input.overrideReview)
    throw new AppError({
      code: 'script.review_rejected',
      message: `Le critique n’a pas validé ce script (moyenne ${review.mean}/10${review.reasons.length ? ` ; ${review.reasons.slice(0, 3).join(' ; ')}` : ''}).`,
      kept: 'Ton texte est conservé dans le formulaire. Rien n’a été lancé ni facturé.',
      action: 'Fais réécrire le texte, corrige-le à la main, ou coche « Lancer malgré l’avis du critique ».'
    })
  assertApproved(settings.voiceMode, billableCharacters(input.script), raw.approvedCharacters, false)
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

/** Détails du nouveau texte : ceux proposés, sinon ceux du parent pour les phrases inchangées. */
function revisedShots(parentShots: readonly (Shot | null)[] | null, script: string[], proposed?: readonly (Shot | null)[] | null): (Shot | null)[] | null {
  const shots = alignShots(script, proposed ?? parentShots)
  return shots.some(Boolean) ? shots : null
}

export function planRevision(ws: Workspace, id: string, script: string[]): RevisionPlan {
  const parent = ws.videos.get(id)
  const sameText = JSON.stringify(parent.script) === JSON.stringify(script)
  // Le texte détermine la voix ; la voix détermine scènes, montage, vérification et export.
  const redo: StepId[] = sameText ? ['scenes', 'render', 'check', 'export'] : ['script', 'voice', 'scenes', 'render', 'check', 'export']
  const voiceBillable = !sameText && parent.settings.voiceMode === 'elevenlabs'
  return { redo, reuse: STEPS.filter((s) => !redo.includes(s)), billableCharacters: voiceBillable ? billableCharacters(script) : 0 }
}

export function reviseVideo(ws: Workspace, raw: VideoReviseInput & { approvedCharacters?: number }): Video {
  const input = VideoReviseSchema.parse(raw)
  const parent = ws.videos.get(input.id)
  const plan = planRevision(ws, parent.id, input.script)
  assertApproved(parent.settings.voiceMode, plan.billableCharacters, raw.approvedCharacters, plan.billableCharacters === 0)
  const snap = ws.videos.getSnapshot(parent.id)
  const settings = { ...snap.settings, shots: revisedShots(parent.settings.shots, input.script, input.shots) }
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
    snapshot: { settings, channel: snap.channel },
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
