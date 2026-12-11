import type { TrendReport } from './trends'
import type { Metric, MetricInput, VideoPerformance } from './analytics'
import type { PublishStatus } from './publication'
import type { EditorialMemory } from './memory'
import type {
  AppState,
  Channel,
  ChannelInput,
  Diagnostics,
  Idea,
  IdeaInput,
  IdeaSetStatusInput,
  RenderTestInput,
  RenderTestResult
} from './contracts'
import type { Quota, RevisionPlan, Video, VideoCreateInput, VideoReviseInput, VoiceInfo, VoiceStatus } from './production'
import type { ClaudeInfo, WriteScriptInput, ReviseScriptInput, WriteScriptResult, WrittenScript } from './claude'
import type { Shot, WriterInfo } from './writers'
import type { Skill, SkillAnalysis, SkillImportInput } from './skills'
import type { Result } from './result'
import type { VideoAgentReport } from './agents'
import type { ChannelStats } from './stats'
import type { AssistantAskInput, AssistantReply, IdeaSuggestion, SuggestIdeasInput } from './assistant'
import type { AutopilotSaveInput, AutopilotView } from './autopilot'

/** Démarrage avec Windows (application installée seulement). */
export interface StartupInfo {
  available: boolean
  enabled: boolean
  reason: string | null
}

/** Carte complète des appels autorisés entre l'interface et le processus principal. */
export interface IpcApi {
  'app:getState': { input: void; output: AppState }
  'app:chooseDataDir': { input: void; output: string | null }
  'app:initialize': { input: { dataDir: string }; output: AppState }
  'app:openPath': { input: { path: string }; output: true }
  'diagnostics:run': { input: void; output: Diagnostics }
  'channels:list': { input: void; output: Channel[] }
  'channels:create': { input: ChannelInput; output: Channel }
  'channels:update': { input: { id: string; patch: Partial<ChannelInput> }; output: Channel }
  'channels:duplicate': { input: { id: string }; output: Channel }
  'ideas:list': { input: { channelId: string }; output: Idea[] }
  'ideas:create': { input: IdeaInput; output: Idea }
  'ideas:setStatus': { input: IdeaSetStatusInput; output: Idea }
  'render:test': { input: RenderTestInput; output: RenderTestResult }
  'videos:list': { input: { channelId: string }; output: Video[] }
  'videos:get': { input: { id: string }; output: Video }
  'videos:listAll': { input: void; output: Video[] }
  'stats:channel': { input: { channelId: string }; output: ChannelStats }
  'analytics:record': { input: MetricInput; output: Metric }
  'analytics:performances': { input: { channelId: string }; output: { videos: VideoPerformance[]; memory: EditorialMemory } }
  'publish:status': { input: null; output: PublishStatus[] }
  'agents:reports': { input: { channelId: string }; output: VideoAgentReport[] }
  'autopilot:get': { input: { channelId: string }; output: AutopilotView }
  'autopilot:save': { input: AutopilotSaveInput; output: AutopilotView }
  'autopilot:stopAll': { input: void; output: { paused: boolean; stopped: number } }
  'autopilot:resumeAll': { input: void; output: { paused: boolean; stopped: number } }
  'autopilot:retryRun': { input: { channelId: string; runId: string }; output: AutopilotView }
  'videos:versions': { input: { id: string }; output: Video[] }
  'videos:create': { input: VideoCreateInput & { approvedCharacters?: number }; output: Video }
  'videos:planRevision': { input: { id: string; script: string[]; shots?: (Shot | null)[] | null }; output: RevisionPlan }
  'videos:revise': { input: VideoReviseInput & { approvedCharacters?: number }; output: Video }
  'production:cancel': { input: { id: string }; output: Video }
  'production:retry': { input: { id: string; confirmUncertain?: boolean; runSkillNow?: boolean }; output: Video }
  'voice:status': { input: void; output: VoiceStatus }
  'voice:setKey': { input: { key: string }; output: VoiceStatus }
  'voice:removeKey': { input: void; output: VoiceStatus }
  'voice:voices': { input: void; output: VoiceInfo[] }
  'voice:quota': { input: void; output: Quota }
  'claude:status': { input: void; output: ClaudeInfo }
  'claude:setUnattended': { input: { enabled: boolean }; output: ClaudeInfo }
  'claude:writeScript': { input: WriteScriptInput; output: WriteScriptResult }
  'claude:collect': { input: { dir: string }; output: WrittenScript }
  'writers:list': { input: void; output: { writers: WriterInfo[]; issues: { file: string; message: string }[]; folder: string } }
  'writers:duplicate': { input: { id: string }; output: WriterInfo }
  'channels:imagesFolder': { input: { id: string }; output: { folder: string; images: string[] } }
  'claude:reviseScript': { input: ReviseScriptInput; output: WriteScriptResult }
  'claude:suggestIdeas': { input: SuggestIdeasInput; output: IdeaSuggestion[] }
  'trends:list': { input: { channelId: string }; output: TrendReport }
  'assistant:ask': { input: AssistantAskInput; output: AssistantReply }
  'app:getStartup': { input: void; output: StartupInfo }
  'app:setStartup': { input: { enabled: boolean }; output: StartupInfo }
  'app:chooseFile': { input: { kind: 'zip' }; output: string | null }
  'skills:list': { input: void; output: Skill[] }
  'skills:import': { input: SkillImportInput; output: Skill }
  'skills:setDefault': { input: { id: string }; output: Skill[] }
  'skills:setBlocked': { input: { id: string; blocked: boolean }; output: Skill[] }
  'skills:analyze': { input: { id: string }; output: SkillAnalysis }
  'skills:saveProfile': { input: { id: string; overwrite: boolean }; output: { file: string } }
}

export type IpcChannel = keyof IpcApi

export const IPC_CHANNELS = [
  'app:getState',
  'app:chooseDataDir',
  'app:initialize',
  'app:openPath',
  'diagnostics:run',
  'channels:list',
  'channels:create',
  'channels:update',
  'channels:duplicate',
  'ideas:list',
  'ideas:create',
  'ideas:setStatus',
  'render:test',
  'videos:list',
  'videos:get',
  'videos:listAll',
  'stats:channel',
  'analytics:record',
  'analytics:performances',
  'publish:status',
  'agents:reports',
  'autopilot:get',
  'autopilot:save',
  'autopilot:stopAll',
  'autopilot:resumeAll',
  'autopilot:retryRun',
  'videos:versions',
  'videos:create',
  'videos:planRevision',
  'videos:revise',
  'production:cancel',
  'production:retry',
  'voice:status',
  'voice:setKey',
  'voice:removeKey',
  'voice:voices',
  'voice:quota',
  'claude:status',
  'claude:setUnattended',
  'claude:writeScript',
  'claude:collect',
  'writers:list',
  'writers:duplicate',
  'channels:imagesFolder',
  'claude:reviseScript',
  'claude:suggestIdeas',
  'trends:list',
  'assistant:ask',
  'app:getStartup',
  'app:setStartup',
  'app:chooseFile',
  'skills:list',
  'skills:import',
  'skills:setDefault',
  'skills:setBlocked',
  'skills:analyze',
  'skills:saveProfile'
] as const satisfies readonly IpcChannel[]

/** Événements poussés par le processus principal. */
export interface IpcEvents {
  'render:progress': { done: number; total: number; phase: string }
  'production:changed': { videoId: string; message: string | null }
  'autopilot:changed': { channelId: string }
}
export type IpcEvent = keyof IpcEvents
export const IPC_EVENTS = ['render:progress', 'production:changed', 'autopilot:changed'] as const satisfies readonly IpcEvent[]

export interface StudioFlowBridge {
  invoke<C extends IpcChannel>(
    channel: C,
    ...input: IpcApi[C]['input'] extends void ? [] : [IpcApi[C]['input']]
  ): Promise<Result<IpcApi[C]['output']>>
  on<E extends IpcEvent>(event: E, listener: (payload: IpcEvents[E]) => void): () => void
}
