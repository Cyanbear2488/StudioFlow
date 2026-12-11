import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { LANGUAGES, type Channel, type Idea } from '@shared/contracts'
import { VIDEO_STATUS_LABELS, mediaUrl, type Video } from '@shared/production'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, Card, ErrorBox, PageTitle } from '../components/ui'

export function HomeView({ channel, onCreate, onOpenVideo }: { channel: Channel; onCreate: () => void; onOpenVideo: (id: string) => void }) {
  const [ideas, setIdeas] = useState<Idea[] | null>(null)
  const [videos, setVideos] = useState<Video[] | null>(null)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  useEffect(() => {
    let alive = true
    const load = () =>
      Promise.all([call('ideas:list', { channelId: channel.id }), call('videos:list', { channelId: channel.id })])
        .then(([i, v]) => {
          if (!alive) return
          setIdeas(i)
          setVideos(v)
        })
        .catch((e) => alive && setError(errorInfo(e)))
    void load()
    const off = window.studioflow.on('production:changed', ({ message }) => {
      if (!message) void load()
    })
    return () => {
      alive = false
      off()
    }
  }, [channel.id])

  const latest = videos?.[0] ?? null
  const pending = ideas?.filter((i) => i.status === 'draft') ?? null

  return (
    <div className="flex flex-col gap-6">
      <PageTitle
        title={channel.name}
        subtitle={`${LANGUAGES[channel.language]} · mode manuel · export local`}
        actions={
          <Button variant="primary" onClick={onCreate}>
            <Plus size={18} aria-hidden /> Créer une vidéo
          </Button>
        }
      />
      <ErrorBox error={error} />
      <Card>
        <h2 className="mb-3 text-xl font-semibold">Dernière vidéo</h2>
        {latest ? (
          <div className="flex flex-wrap items-start gap-5">
            <div className="aspect-[9/16] w-40 overflow-hidden rounded-[14px] border border-line bg-black">
              {latest.outputs.thumbnail && <img src={mediaUrl(latest.outputs.thumbnail)} alt="" className="h-full w-full object-cover" />}
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-lg font-semibold">{latest.title}</p>
              <p className="text-sm text-muted">
                Version {latest.version} · {VIDEO_STATUS_LABELS[latest.status]}
              </p>
              <Button onClick={() => onOpenVideo(latest.id)}>Ouvrir la production</Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">Aucune vidéo produite pour cette chaîne pour l’instant.</p>
        )}
      </Card>
      {videos && videos.length > 1 && (
        <Card>
          <h2 className="mb-3 text-xl font-semibold">Bibliothèque</h2>
          <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(170px,230px))]" aria-label="Vidéos">
            {videos.map((v) => (
              <li key={v.id}>
                <button onClick={() => onOpenVideo(v.id)} className="flex w-full flex-col gap-2 text-left">
                  <span className="block aspect-[9/16] w-full overflow-hidden rounded-[14px] border border-line bg-black">
                    {v.outputs.thumbnail && <img src={mediaUrl(v.outputs.thumbnail)} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span className="line-clamp-2 text-sm font-medium">{v.title}</span>
                  <span className="text-xs text-muted">
                    v{v.version} · {VIDEO_STATUS_LABELS[v.status]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <h2 className="mb-3 text-xl font-semibold">Idées en attente</h2>
        {pending === null ? (
          <p className="text-sm text-muted">Chargement…</p>
        ) : pending.length === 0 ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-muted">{ideas?.length ? 'Toutes les idées sont en production ou terminées.' : 'Cette chaîne n’a encore aucune idée. Commence par en noter une.'}</p>
            <Button onClick={onCreate}>Noter une idée</Button>
          </div>
        ) : (
          <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(170px,230px))]" aria-label="Idées">
            {pending.map((idea) => (
              <li key={idea.id} className="flex aspect-[9/16] flex-col justify-between rounded-[14px] border border-line bg-bg p-4">
                <p className="line-clamp-6 text-sm">{idea.topic}</p>
                <p className="text-xs text-muted">
                  Brouillon · {new Date(idea.createdAt).toLocaleDateString('fr-FR')}
                  {idea.alreadyCovered && <span className="block text-warn">Sujet déjà noté</span>}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
