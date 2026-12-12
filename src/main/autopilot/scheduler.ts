import { nicheById } from '@shared/niches'
import { channelMemory, memoryForWriter } from '../editorial/memory'
import { expressive, suggestTone } from '@shared/emotions'
import type { ChannelContext } from '../adapters/claudeAssist'
import { slotsBetween, type AutopilotSettings, type AutopilotRun } from '@shared/autopilot'
import { rankIdeas, type PastTopic } from '@shared/ideaRanking'
import { billableCharacters, type WriterProfile } from '@shared/writers'
import { AppError } from '@shared/result'
import type { Workspace } from '../app/context'
import type { AutopilotRepository } from '../db/autopilot'
import { log } from '../log/logger'
import type { ScriptRequest, ScriptResponse } from '../adapters/claude'
import { createVideo } from '../production/service'

const RETRY_DELAY_MS = 10 * 60_000

export interface SchedulerDeps {
  ws: Workspace
  repo: AutopilotRepository
  now: () => number
  /** Coupure globale (Réglages ou barre latérale) : rien ne démarre tant qu'elle est active. */
  globallyPaused: () => boolean
  /** L'Autopilot ne lance Claude que si le propriétaire a autorisé le lancement automatique. */
  claudeAllowed: () => boolean
  claudeReady: () => Promise<boolean>
  suggest?: (context: ChannelContext, signal: AbortSignal) => Promise<string[]>
  writeScript: (request: ScriptRequest, signal: AbortSignal) => Promise<ScriptResponse>
  resolveSkill: (skillId: string | null, styleId: string | null) => ScriptRequest['skill']
  /** Scripteur de la chaîne ; absent ou null : récit simple. */
  resolveWriter?: (writerId: string | null) => WriterProfile | null
  wakeProduction: () => void
  onChange: (channelId: string) => void
}

/**
 * Planificateur local de l'Autopilot. Un seul passage à la fois ; chaque créneau est réservé par une clé unique.
 * Après une veille, seuls les créneaux encore dans le délai de grâce sont exécutés, et seulement le plus récent ;
 * les autres sont notés « manqués ». Ne publie jamais : la vidéo prête reste dans la bibliothèque.
 */
export class AutopilotScheduler {
  private ticking: Promise<void> | null = null
  private abort: AbortController | null = null
  private closed = false

  constructor(private readonly deps: SchedulerDeps) {}

  start(): void {
    const n = this.deps.repo.recoverInterrupted(new Date(this.deps.now()).toISOString())
    if (n > 0) log('info', `Autopilot : ${n} créneau(x) interrompu(s) remis en nouvelle tentative`)
  }

  /** Lance un passage s'il n'y en a pas déjà un ; renvoie la promesse du passage en cours. */
  tick(): Promise<void> {
    if (!this.ticking)
      this.ticking = this.pass().finally(() => {
        this.ticking = null
      })
    return this.ticking
  }

  /** Coupure immédiate : interrompt l'écriture en cours et arrête les créneaux non lancés. */
  stopAll(): number {
    this.abort?.abort()
    return this.deps.repo.stopPending()
  }

  /** Fermeture de l'application ou du dossier : interrompt sans rien écrire ; la reprise se fera au prochain démarrage. */
  shutdown(): void {
    this.closed = true
    this.abort?.abort()
  }

  private async pass(): Promise<void> {
    const { repo } = this.deps
    if (this.closed || this.deps.globallyPaused()) return
    const now = this.deps.now()
    const nowIso = new Date(now).toISOString()
    const toRun: AutopilotRun[] = []

    for (const ch of repo.enabledChannels()) {
      const from = ch.checkedUntil ? Date.parse(ch.checkedUntil) : now
      const due = slotsBetween(ch.settings, ch.timezone, from, now)
      repo.setCheckedUntil(ch.channelId, nowIso)
      if (due.length === 0) continue
      const latest = due.at(-1)!
      for (const slot of due) {
        const late = now - slot.at > ch.settings.graceMinutes * 60_000
        if (slot === latest && !late) {
          const run = repo.reserve(ch.channelId, slot.local, new Date(slot.at).toISOString(), 'queued')
          if (run) toRun.push(run)
        } else {
          repo.reserve(
            ch.channelId,
            slot.local,
            new Date(slot.at).toISOString(),
            'missed',
            late ? `Manqué de plus de ${ch.settings.graceMinutes} min (PC éteint ou en veille). Non rattrapé.` : 'Un créneau plus récent l’a remplacé. Non rattrapé.'
          )
        }
      }
      this.deps.onChange(ch.channelId)
    }
    toRun.push(...repo.dueRetries(nowIso))

    for (const run of toRun) {
      if (this.closed || this.deps.globallyPaused()) break
      await this.execute(run)
    }
  }

  private async execute(run: AutopilotRun): Promise<void> {
    const { repo, ws } = this.deps
    const settings = repo.getSettings(run.channelId)
    const attempts = run.attempts + 1
    const finish = (state: AutopilotRun['state'], message: string, extra: Parameters<AutopilotRepository['update']>[1] = { state }) => {
      repo.update(run.id, { ...extra, state, message, attempts })
      log(state === 'failed' ? 'warn' : 'info', `Autopilot ${run.slotLocal} : ${message}`)
      this.deps.onChange(run.channelId)
    }

    try {
      const channel = ws.channels.get(run.channelId)
      // 1. Idée la mieux classée, jamais un sujet exclu ni un doublon.
      const ideas = ws.ideas.listByChannel(channel.id)
      const videos = ws.videos.listByChannel(channel.id)
      const past: PastTopic[] = [
        ...ideas.filter((i) => i.status === 'done' || i.status === 'in_production').map((i) => ({ text: i.topic, ideaId: i.id })),
        ...videos.filter((v) => v.version === 1).map((v) => ({ text: v.title, ideaId: v.ideaId }))
      ]
      let pick = rankIdeas(ideas.filter((i) => i.status === 'draft'), channel.settings, past).find((r) => r.score > 0)
      if (!pick && settings.autoIdeas && this.deps.suggest && this.deps.claudeAllowed() && await this.deps.claudeReady()) {
        this.abort = new AbortController()
        const signal = this.abort.signal
        const topics = await this.deps.suggest({
          name: channel.name, language: channel.language, tone: channel.settings.tone,
          audience: channel.settings.audience, rules: channel.settings.rules,
          excludedTopics: channel.settings.excludedTopics, knownTopics: ideas.map(i => i.topic)
        }, signal)
        this.abort = null
        if (signal.aborted || this.closed || this.deps.globallyPaused()) return finish('stopped', 'Recherche interrompue.')
        const known = new Set(ws.ideas.listByChannel(channel.id).map(i => i.topic.trim().toLowerCase()))
        for (const topic of topics.slice(0, 3)) {
          const key = topic.trim().toLowerCase()
          if (known.has(key)) continue
          known.add(key)
          ws.ideas.create({ channelId: channel.id, topic })
        }
        pick = rankIdeas(ws.ideas.listByChannel(channel.id).filter(i => i.status === 'draft'), channel.settings, past).find(r => r.score > 0)
      }
      if (!pick) return finish('waiting_user', 'Aucune idée à produire. Note des idées dans l’écran Idées ; le prochain créneau les utilisera.')

      // 2. Texte : Claude seulement si le propriétaire a autorisé le lancement automatique.
      if (!this.deps.claudeAllowed())
        return finish('waiting_user', `Le lancement automatique de Claude est désactivé (Réglages › Claude) : l’idée « ${pick.idea.topic} » attend un texte. Rien n’a été produit.`, { state: 'waiting_user', ideaId: pick.idea.id })
      if (!(await this.deps.claudeReady())) return this.retryOrFail(run, attempts, settings, 'Claude Code est absent ou non connecté.', pick.idea.id)

      repo.update(run.id, { state: 'writing', ideaId: pick.idea.id, attempts, message: `Claude écrit le texte de « ${pick.idea.topic} ».` })
      this.deps.onChange(run.channelId)
      this.abort = new AbortController()
      const script = await this.deps.writeScript(
        {
          channelName: channel.name,
          language: channel.language,
          tone: channel.settings.tone,
          audience: channel.settings.audience,
          rules: channel.settings.rules,
          characters: channel.settings.characters,
          excludedTopics: channel.settings.excludedTopics,
          idea: pick.idea.topic,
          writer: this.deps.resolveWriter?.(channel.settings.writerId) ?? null,
          niche: nicheById(channel.settings.nicheId),
          memory: memoryForWriter(channelMemory(ws.db, channel.id)),
          targetSeconds: settings.targetSeconds,
          skill: this.deps.resolveSkill(channel.settings.skillId, channel.settings.styleId)
        },
        this.abort.signal
      )
      this.abort = null
      if (this.deps.globallyPaused()) return finish('stopped', 'Automatisation coupée pendant l’écriture : texte non utilisé.')
      // Critique indépendant : un script refusé n'entraîne ni voix ni rendu.
      const review = script.extras?.review
      if (review && !review.approved)
        return finish('waiting_user', `Le critique n’a pas validé le texte de « ${pick.idea.topic} » (${review.mean}/10 après ${review.rounds} relecture(s)). Rien n’a été facturé. Rapport : ${review.report ?? 'dossier Claude'}.`, { state: 'waiting_user', ideaId: pick.idea.id })

      // 3. Voix : payante seulement dans le budget mensuel configuré. Un texte déjà balisé par le scripteur est gardé tel quel.
      const shots = script.shots ?? null
      const narration = settings.expressiveVoice && settings.voiceMode === 'elevenlabs' && !expressive(script.sentences)
        ? script.sentences.map((s, i) => { const tagged = suggestTone(s, i); return tagged.length <= 400 ? tagged : s }) : script.sentences
      const chars = billableCharacters(narration)
      const voiceMode = settings.voiceMode
      if (voiceMode === 'elevenlabs') {
        const used = repo.charactersThisMonth(run.channelId)
        if (!settings.voiceId) {
          return finish('waiting_user', 'Choisis une voix ElevenLabs avant le prochain créneau.', { state: 'waiting_user', ideaId: pick.idea.id })
        } else if (used + chars > settings.monthlyCharacterBudget || !repo.reserveCharacters(run.id, run.channelId, chars, settings.monthlyCharacterBudget)) {
          return finish('waiting_user', 'Budget mensuel ElevenLabs atteint. Idée conservée, aucun rendu muet.', { state: 'waiting_user', ideaId: pick.idea.id })
        }
      }
      const billable = voiceMode === 'elevenlabs'
      let video
      try {
        video = createVideo(ws, {
        channelId: channel.id,
        ideaId: pick.idea.id,
        title: script.title,
        script: narration,
        settings: {
          voiceMode,
          voiceId: billable ? settings.voiceId : null,
          voiceName: billable ? settings.voiceName : null,
          // Avec un Skill : exécution complète, brief prêt et commande donnée (pas de lancement de plusieurs heures sans accord par vidéo).
          engine: channel.settings.skillId ? 'natif' : 'essentiel',
          skillId: channel.settings.skillId,
          skillStyleId: channel.settings.styleId,
          writerId: this.deps.resolveWriter?.(channel.settings.writerId)?.id ?? null,
          shots,
          extras: script.extras ?? null
        },
        // Accord donné à l'avance par le budget que le propriétaire a configuré pour l'Autopilot.
        approvedCharacters: billable ? chars : undefined
      })
      } catch (e) {
        repo.releaseCharacters(run.id)
        throw e
      }
      this.deps.wakeProduction()
      finish('started', `Vidéo « ${script.title} » lancée (${billable ? `voix ${settings.voiceName ?? ''}, ${chars} caractères dans le budget` : 'test muet'}). Elle restera dans la bibliothèque : rien n’est publié.`, {
        state: 'started',
        videoId: video.id,
        characters: billable ? chars : 0
      })
    } catch (error) {
      this.abort = null
      if (this.closed) return
      if ((error as Error).name === 'AbortError' || this.deps.globallyPaused()) return finish('stopped', 'Automatisation coupée par le propriétaire.')
      const message = error instanceof AppError ? `${error.info.message} ${error.info.kept}` : (error as Error).message
      this.retryOrFail(run, attempts, settings, message, null)
    }
  }

  private retryOrFail(run: AutopilotRun, attempts: number, settings: AutopilotSettings, reason: string, ideaId: string | null): void {
    const { repo } = this.deps
    if (attempts < settings.maxAttempts) {
      const at = new Date(this.deps.now() + RETRY_DELAY_MS).toISOString()
      repo.update(run.id, { state: 'retry', attempts, nextAttemptAt: at, message: `${reason} Nouvelle tentative ${attempts + 1}/${settings.maxAttempts} dans 10 min.`, ...(ideaId ? { ideaId } : {}) })
    } else {
      repo.update(run.id, { state: 'failed', attempts, message: `${reason} Plafond de ${settings.maxAttempts} tentative(s) atteint : l’idée reste à produire.`, ...(ideaId ? { ideaId } : {}) })
    }
    log('warn', `Autopilot ${run.slotLocal} : ${reason}`)
    this.deps.onChange(run.channelId)
  }
}
