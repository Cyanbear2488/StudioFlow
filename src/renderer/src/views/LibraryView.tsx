import { useEffect, useMemo, useState } from 'react'
import { FolderOpen } from 'lucide-react'
import type { Channel } from '@shared/contracts'
import { VIDEO_STATUS_LABELS, mediaUrl, type Video, type VideoStatus } from '@shared/production'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, Card, ErrorBox, PageTitle, TextInput } from '../components/ui'

type Period = 'all' | '7' | '30' | '90'
const select = 'rounded-[9px] border border-line bg-bg px-3 py-2 text-sm'
const DAY = 86_400_000

/** Bibliothèque : toutes les versions, filtrées par chaîne, date et statut. Lire, comparer et corriger se font depuis Production. */
export function LibraryView({
  channels,
  current,
  onOpenVideo,
  onDuplicate
}: {
  channels: Channel[]
  current: Channel | null
  onOpenVideo: (id: string) => void
  onDuplicate: (video: Video) => void
}) {
  const [videos, setVideos] = useState<Video[] | null>(null)
  const [channelId, setChannelId] = useState<string>(current?.id ?? 'all')
  const [status, setStatus] = useState<VideoStatus | 'all'>('all')
  const [period, setPeriod] = useState<Period>('all')
  const [query, setQuery] = useState('')
  const [error, setError] = useState<AppErrorInfo | null>(null)

  useEffect(() => {
    call('videos:listAll')
      .then(setVideos)
      .catch((e) => setError(errorInfo(e)))
  }, [])

  const names = useMemo(() => new Map(channels.map((c) => [c.id, c.name])), [channels])
  const shown = useMemo(() => {
    if (!videos) return null
    const since = period === 'all' ? 0 : Date.now() - Number(period) * DAY
    const q = query.trim().toLowerCase()
    return videos.filter(
      (v) =>
        (channelId === 'all' || v.channelId === channelId) &&
        (status === 'all' || v.status === status) &&
        Date.parse(v.createdAt) >= since &&
        (!q || v.title.toLowerCase().includes(q) || v.script.join(' ').toLowerCase().includes(q))
    )
  }, [videos, channelId, status, period, query])

  const openFolder = async (v: Video) => {
    setError(null)
    try {
      await call('app:openPath', { path: v.outputs.exportFolder ?? v.outputs.folder })
    } catch (e) {
      setError(errorInfo(e))
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="Bibliothèque" subtitle="Toutes les versions produites, sur ce PC. Rien n’est publié." />
      <ErrorBox error={error} />
      <div className="flex flex-wrap items-end gap-3" role="search" aria-label="Filtres de la bibliothèque">
        <select aria-label="Filtrer par chaîne" className={select} value={channelId} onChange={(e) => setChannelId(e.target.value)}>
          <option value="all">Toutes les chaînes</option>
          {channels.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select aria-label="Filtrer par statut" className={select} value={status} onChange={(e) => setStatus(e.target.value as VideoStatus | 'all')}>
          <option value="all">Tous les statuts</option>
          {(Object.keys(VIDEO_STATUS_LABELS) as VideoStatus[]).map((s) => (
            <option key={s} value={s}>
              {VIDEO_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <select aria-label="Filtrer par date" className={select} value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
          <option value="all">Toutes les dates</option>
          <option value="7">7 derniers jours</option>
          <option value="30">30 derniers jours</option>
          <option value="90">90 derniers jours</option>
        </select>
        <div className="min-w-56 flex-1">
          <TextInput aria-label="Rechercher" placeholder="Rechercher un titre ou un mot du texte" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      {shown === null ? (
        <p className="text-sm text-muted">Chargement…</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted">{videos?.length ? 'Aucune vidéo ne correspond à ces filtres.' : 'Aucune vidéo produite pour l’instant.'}</p>
      ) : (
        <>
          <p className="text-sm text-muted" aria-live="polite">
            {shown.length} version(s)
          </p>
          <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(190px,240px))]" aria-label="Vidéos de la bibliothèque">
            {shown.map((v) => (
              <li key={v.id}>
                <Card className="flex h-full flex-col gap-2 p-3">
                  <button onClick={() => onOpenVideo(v.id)} className="block aspect-[9/16] w-full overflow-hidden rounded-[10px] border border-line bg-black" aria-label={`Ouvrir ${v.title}`}>
                    {v.outputs.thumbnail && <img src={mediaUrl(v.outputs.thumbnail)} alt="" className="h-full w-full object-cover" />}
                  </button>
                  <p className="line-clamp-2 text-sm font-medium">{v.title}</p>
                  <p className="text-xs text-muted">
                    {names.get(v.channelId) ?? 'Chaîne supprimée'} · v{v.version} · {VIDEO_STATUS_LABELS[v.status]}
                    <br />
                    {new Date(v.createdAt).toLocaleDateString('fr-FR')} · {v.settings.voiceMode === 'silent' ? 'test muet' : `voix ${v.settings.voiceName ?? ''}`}
                  </p>
                  <div className="mt-auto flex flex-wrap gap-2">
                    <Button onClick={() => onOpenVideo(v.id)}>Ouvrir</Button>
                    <Button variant="ghost" onClick={() => onDuplicate(v)} disabled={!names.has(v.channelId)}>
                      Dupliquer
                    </Button>
                    <Button variant="ghost" onClick={() => openFolder(v)} aria-label={`Ouvrir le dossier de ${v.title}`} title="Ouvrir le dossier">
                      <FolderOpen size={16} aria-hidden />
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
