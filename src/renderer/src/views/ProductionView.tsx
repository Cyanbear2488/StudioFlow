import { useCallback, useEffect, useState } from 'react'
import { Ban, CheckCircle2, Circle, FolderOpen, Loader2, PauseCircle, RotateCcw, XCircle } from 'lucide-react'
import { JOB_STATE_LABELS, STEP_LABELS, VIDEO_STATUS_LABELS, mediaUrl, type JobState, type Video } from '@shared/production'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, Card, ErrorBox, PageTitle } from '../components/ui'
import { RevisionPanel } from './RevisionPanel'
import { VersionCompare } from './VersionCompare'

const ICONS: Record<JobState, typeof Circle> = {
  queued: Circle,
  running: Loader2,
  waiting_user: PauseCircle,
  waiting_quota: PauseCircle,
  paused: PauseCircle,
  failed: XCircle,
  completed: CheckCircle2,
  cancelled: Ban
}
const COLORS: Record<JobState, string> = {
  queued: 'text-muted',
  running: 'text-accent animate-spin',
  waiting_user: 'text-warn',
  waiting_quota: 'text-warn',
  paused: 'text-warn',
  failed: 'text-danger',
  completed: 'text-success',
  cancelled: 'text-muted'
}

export function ProductionView({ videoId, onOpen }: { videoId: string; onOpen: (id: string) => void }) {
  const [video, setVideo] = useState<Video | null>(null)
  const [versions, setVersions] = useState<Video[]>([])
  const [live, setLive] = useState<string | null>(null)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  const load = useCallback(async () => {
    try {
      const v = await call('videos:get', { id: videoId })
      setVideo(v)
      setVersions(await call('videos:versions', { id: videoId }))
    } catch (e) {
      setError(errorInfo(e))
    }
  }, [videoId])

  useEffect(() => {
    void load()
    return window.studioflow.on('production:changed', ({ videoId: id, message }) => {
      if (id !== videoId) return
      setLive(message)
      if (!message || message.endsWith('démarrage')) void load()
    })
  }, [load, videoId])

  const act = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
      await load()
    } catch (e) {
      setError(errorInfo(e))
    }
  }

  if (!video) return <ErrorBox error={error} />
  const busy = video.status === 'producing'

  return (
    <div className="flex flex-col gap-6">
      <PageTitle
        title={video.title}
        subtitle={`Version ${video.version} · ${VIDEO_STATUS_LABELS[video.status]} · ${video.settings.voiceMode === 'silent' ? 'test muet' : `voix ${video.settings.voiceName ?? ''}`}`}
        actions={
          <div className="flex gap-2">
            {busy && (
              <Button onClick={() => act(() => call('production:cancel', { id: video.id }))}>
                <Ban size={16} aria-hidden /> Annuler
              </Button>
            )}
            {(video.status === 'failed' || video.status === 'cancelled' || video.status === 'waiting_user') && (
              <Button onClick={() => act(() => call('production:retry', { id: video.id }))}>
                <RotateCcw size={16} aria-hidden /> Reprendre
              </Button>
            )}
            {video.outputs.exportFolder && (
              <Button variant="primary" onClick={() => act(() => call('app:openPath', { path: video.outputs.exportFolder! }))}>
                <FolderOpen size={16} aria-hidden /> Ouvrir le dossier de sortie
              </Button>
            )}
          </div>
        }
      />
      <ErrorBox error={error} />
      {error?.code === 'voice.uncertain_confirm' && (
        <Card className="border-warn/60">
          <p className="text-sm">Ouvre l’historique de ton compte ElevenLabs. Si la narration y figure déjà, elle a été facturée : tu peux tout de même relancer, mais elle le sera une seconde fois.</p>
          <Button className="mt-2" onClick={() => act(() => call('production:retry', { id: video.id, confirmUncertain: true }))}>
            J’ai vérifié : relancer la synthèse (facturée)
          </Button>
        </Card>
      )}
      {video.steps.some((s) => s.step === 'scenes' && s.state === 'waiting_user' && s.message.startsWith('Brief prêt')) && (
        <Card className="border-accent/60" data-testid="skill-waiting">
          <h2 className="text-lg font-semibold">Le Skill attend ton feu vert</h2>
          <p className="mt-1 text-sm">Le script, la voix et le brief sont prêts. « Lancer le Skill maintenant » demande à Claude Code de faire la vidéo selon la méthode du Skill : ça prend souvent 15 à 30 minutes et consomme ton forfait Claude (mesuré dans consommation.json). Rien n’est publié.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => act(() => call('production:retry', { id: video.id, runSkillNow: true }))}>
              Lancer le Skill maintenant
            </Button>
            <Button onClick={() => act(() => call('production:retry', { id: video.id }))}>J’ai lancé la commande à la main : vérifier le rendu</Button>
          </div>
          <p className="mt-2 text-xs text-muted">Nécessite Réglages › Claude Code › « Autoriser StudioFlow à lancer Claude Code ».</p>
        </Card>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-6">
          <Card>
            <h2 className="mb-3 text-xl font-semibold">Étapes</h2>
            <ol className="flex flex-col gap-3" aria-label="Étapes de production">
              {video.steps.map((s) => {
                const Icon = ICONS[s.state]
                return (
                  <li key={s.step} className="flex items-start gap-3" data-step={s.step} data-state={s.state}>
                    <Icon size={20} className={`mt-0.5 shrink-0 ${COLORS[s.state]}`} aria-hidden />
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {STEP_LABELS[s.step]} · <span className="text-muted">{JOB_STATE_LABELS[s.state]}</span>
                        {s.reused && <span className="text-accent"> · réutilisé</span>}
                      </p>
                      {s.message && <p className={`text-xs ${s.state === 'failed' ? 'text-danger' : 'text-muted'}`}>{s.message}</p>}
                    </div>
                  </li>
                )
              })}
            </ol>
            {busy && live && (
              <p className="mt-3 text-xs text-muted" aria-live="polite">
                {live}
              </p>
            )}
          </Card>
          <Card>
            <h2 className="mb-2 text-xl font-semibold">Texte</h2>
            <ol className="list-decimal pl-5 text-sm">
              {video.script.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </Card>
          {video.status === 'ready' && <RevisionPanel video={video} onCreated={onOpen} />}
          {versions.length > 1 && <VersionCompare versions={versions} current={video} onOpen={onOpen} />}
        </div>
        <div className="flex flex-col gap-3 lg:sticky lg:top-0 lg:self-start">
          <div className="aspect-[9/16] w-full overflow-hidden rounded-[14px] border border-line bg-black">
            {video.outputs.mp4 ? (
              <video key={video.outputs.mp4} src={mediaUrl(video.outputs.mp4)} controls preload="metadata" className="h-full w-full" aria-label="Aperçu vertical" />
            ) : (
              <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted">L’aperçu apparaîtra après la vérification.</div>
            )}
          </div>
          {video.outputs.audio && (
            <audio src={mediaUrl(video.outputs.audio)} controls preload="none" className="w-full" aria-label="Écouter la voix" />
          )}
        </div>
      </div>
    </div>
  )
}
