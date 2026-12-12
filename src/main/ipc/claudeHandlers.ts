import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { z } from 'zod'
import { ReviseScriptSchema, WriteScriptSchema, type ClaudeInfo, type WriteScriptResult } from '@shared/claude'
import { AppError } from '@shared/result'
import type { AppContext } from '../app/context'
import { claudeStatus, collectHandoff, prepareHandoff, type ScriptRequest } from '../adapters/claude'
import { writeReviewedScript } from '../writing/pipeline'
import { nicheById } from '@shared/niches'
import { channelMemory, memoryForWriter } from '../editorial/memory'
import { collectTrends } from '../editorial/trends'
import type { TrendReport } from '@shared/trends'
import type { Channel } from '@shared/contracts'
import { askAssistant, suggestIdeas, type AssistantContext } from '../adapters/claudeAssist'
import { AssistantAskSchema, SuggestIdeasSchema } from '@shared/assistant'
import type { run } from '../process/run'
import { log } from '../log/logger'
import { isInside } from '../services/paths'
import type { Handle } from './handlers'
import { WriterRegistry } from '../writers/registry'
import { alignShots } from '@shared/writers'

export type SkillResolver = (skillId: string | null, styleId: string | null) => ScriptRequest['skill']

export interface ClaudeIpcOptions {
  /** Doublure e2e (jamais dans l'application empaquetée) : remplace le binaire Claude pour l'assistant et les suggestions. */
  assistRunner?: typeof run
}

export function registerClaudeIpc(ctx: AppContext, handle: Handle, resolveSkill: SkillResolver, options: ClaudeIpcOptions = {}): void {
  const info = async (): Promise<ClaudeInfo> => ({ ...(await claudeStatus()), unattendedEnabled: ctx.config.get().claudeUnattended })

  handle('claude:status', null, info)
  handle('claude:setUnattended', z.object({ enabled: z.boolean() }), async ({ enabled }) => {
    ctx.config.update({ claudeUnattended: enabled })
    log('info', `Lancement de Claude Code sans surveillance ${enabled ? 'activé' : 'désactivé'} par le propriétaire`)
    return info()
  })

  /** Transfert manuel par défaut ; lancement direct seulement si le propriétaire l'a autorisé et que Claude est connecté. */
  const dispatch = async (request: ScriptRequest): Promise<WriteScriptResult> => {
    const ws = ctx.requireWorkspace()
    const dir = join(ws.paths.claude, `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomBytes(3).toString('hex')}`)
    if (!ctx.config.get().claudeUnattended) return { mode: 'handoff', writerId: request.writer?.id ?? null, ...prepareHandoff(dir, request) }
    const status = await claudeStatus()
    if (!status.installed || !status.loggedIn) {
      log('warn', 'Claude Code indisponible ou non connecté : transfert manuel proposé')
      return { mode: 'handoff', writerId: request.writer?.id ?? null, ...prepareHandoff(dir, request) }
    }
    // Scénariste puis critique indépendant (révisions bornées) : rien de coûteux ne part sans ce rapport.
    const { script, review } = await writeReviewedScript(dir, request)
    return { mode: 'done', writerId: request.writer?.id ?? null, ...script, review }
  }
  const writers = () => new WriterRegistry(ctx.requireWorkspace().paths.writers)

  handle('claude:reviseScript', ReviseScriptSchema, async ({ videoId, instruction }) => {
    const ws = ctx.requireWorkspace()
    const video = ws.videos.get(videoId)
    const snap = ws.videos.getSnapshot(videoId)
    return dispatch({
      channelName: snap.channel.name,
      language: snap.channel.language,
      tone: snap.channel.tone,
      audience: snap.channel.audience,
      rules: snap.channel.rules,
      excludedTopics: [],
      idea: video.title,
      targetSeconds: 45,
      writer: snap.settings.writerId ? writers().get(snap.settings.writerId) : null,
      niche: nicheById(ws.channels.get(video.channelId).settings.nicheId),
      skill: resolveSkill(snap.settings.skillId ?? null, snap.settings.skillStyleId ?? null),
      revision: { instruction, title: video.title, sentences: video.script, shots: alignShots(video.script, video.settings.shots) }
    })
  })

  handle('claude:writeScript', WriteScriptSchema, async (input) => {
    const ws = ctx.requireWorkspace()
    const channel = ws.channels.get(input.channelId)
    const writerId = input.writerId ?? channel.settings.writerId
    const writer = writerId ? writers().get(writerId) : null
    const request: ScriptRequest = {
      channelName: channel.name,
      language: channel.language,
      tone: channel.settings.tone,
      audience: channel.settings.audience,
      rules: channel.settings.rules,
      characters: channel.settings.characters,
      excludedTopics: channel.settings.excludedTopics,
      idea: input.idea,
      writer,
      niche: nicheById(input.nicheId ?? channel.settings.nicheId),
      series: input.series ?? null,
      memory: memoryForWriter(channelMemory(ws.db, channel.id)),
      targetSeconds: input.targetSeconds ?? channel.settings.targetSeconds ?? writer?.defaultSeconds ?? 45,
      skill: resolveSkill(input.skillId ?? null, input.styleId ?? null)
    }
    return dispatch(request)
  })

  /** Suggestions et assistant : appel direct uniquement, avec le lancement automatique autorisé par le propriétaire. */
  const requireDirect = async (kept: string) => {
    if (!ctx.config.get().claudeUnattended)
      throw new AppError({ code: 'claude.unattended_off', message: 'Cette fonction lance Claude Code directement, ce que tu n’as pas autorisé.', kept, action: 'Active « Autoriser StudioFlow à lancer Claude Code » dans Réglages › Claude, puis réessaie.' })
    if (options.assistRunner) return
    const st = await claudeStatus()
    if (!st.installed || !st.loggedIn)
      throw new AppError({ code: 'claude.missing', message: 'Claude Code est absent ou non connecté.', kept, action: 'Connecte Claude Code (claude auth login) puis réessaie.' })
  }
  const workDir = (prefix: string) => join(ctx.requireWorkspace().paths.claude, `${prefix}-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomBytes(3).toString('hex')}`)
  const channelContext = (channelId: string) => {
    const ws = ctx.requireWorkspace()
    const channel = ws.channels.get(channelId)
    return {
      channel,
      base: {
        name: channel.name,
        language: channel.language,
        tone: channel.settings.tone,
        audience: channel.settings.audience,
        rules: channel.settings.rules,
        excludedTopics: channel.settings.excludedTopics,
        knownTopics: ws.ideas.listByChannel(channelId).map((i) => i.topic),
        niche: nicheById(channel.settings.nicheId),
        memory: memoryForWriter(channelMemory(ws.db, channelId))
      }
    }
  }

  // Tendances : mises en cache 1 h par chaîne (aucune source payante, aucune clé).
  const trendCache = new Map<string, { at: number; report: TrendReport }>()
  const trendsFor = async (channel: Channel): Promise<TrendReport> => {
    const key = `${channel.id}:${channel.settings.trendsGeo}:${channel.settings.hunterFolder}`
    const hit = trendCache.get(key)
    if (hit && Date.now() - hit.at < 3600_000) return hit.report
    const report = options.assistRunner ? { trends: [], sources: [], fetchedAt: new Date().toISOString() } : await collectTrends({ geo: channel.settings.trendsGeo, hunterFolder: channel.settings.hunterFolder })
    trendCache.set(key, { at: Date.now(), report })
    return report
  }
  handle('trends:list', z.object({ channelId: z.string().regex(/^[a-z0-9-]{8,64}$/) }), async ({ channelId }) => trendsFor(ctx.requireWorkspace().channels.get(channelId)))

  handle('claude:suggestIdeas', SuggestIdeasSchema, async ({ channelId, hint }) => {
    const { base, channel } = channelContext(channelId)
    await requireDirect('Les idées existantes sont conservées ; rien n’a été ajouté.')
    const trends = (await trendsFor(channel)).trends
    return suggestIdeas(workDir('suggestions'), { ...base, trends }, hint ?? '', options.assistRunner)
  })

  handle('assistant:ask', AssistantAskSchema, async ({ channelId, request }) => {
    const ws = ctx.requireWorkspace()
    const { channel, base } = channelContext(channelId)
    await requireDirect('Rien n’a été modifié.')
    const context: AssistantContext = {
      ...base,
      recentVideos: ws.videos.listByChannel(channelId).slice(0, 10).map((v) => ({ title: v.title, status: v.status, version: v.version })),
      autopilotEnabled: channel.automationEnabled,
      automationPaused: ctx.config.get().automationPaused
    }
    return askAssistant(workDir('assistant'), request, context, options.assistRunner)
  })

  handle('writers:list', null, () => {
    const reg = writers()
    return { writers: reg.list(), issues: reg.scan().issues, folder: ctx.requireWorkspace().paths.writers }
  })
  handle('writers:duplicate', z.object({ id: z.string().min(2).max(60) }), ({ id }) => writers().duplicate(id))

  handle('claude:collect', z.object({ dir: z.string().min(3).max(1024) }), ({ dir }) => {
    const ws = ctx.requireWorkspace()
    if (!isInside(ws.paths.claude, dir))
      throw new AppError({ code: 'path.refused', message: 'Ce dossier n’est pas un dossier de travail Claude de StudioFlow.', kept: 'Rien n’a été lu.', action: 'Relance la demande depuis Nouvelle vidéo.' })
    return collectHandoff(dir)
  })
}
