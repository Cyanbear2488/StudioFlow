import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { Channel, Idea, IdeaStatus } from '@shared/contracts'
import { rankIdeas, type PastTopic, type RankedIdea } from '@shared/ideaRanking'
import type { Video } from '@shared/production'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, Card, ErrorBox, Field, PageTitle, TextInput } from '../components/ui'

const STATUS_LABELS: Record<IdeaStatus, string> = { draft: 'À produire', in_production: 'En production', done: 'Déjà traitée', archived: 'Archivée' }
type Filter = 'draft' | 'treated' | 'archived'
type Sort = 'score' | 'subject' | 'date'

const pct = (x: number) => `${Math.round(x * 100)} %`

/**
 * Idées de la chaîne active : classement local (nouveauté, adéquation), raisons affichées, sujets traités marqués.
 * Aucune IA ni aucun coût : le classement ne prédit pas la viralité.
 */
export function IdeasView({ channel, onProduce }: { channel: Channel; onProduce: (idea: Idea) => void }) {
  const [ideas, setIdeas] = useState<Idea[] | null>(null)
  const [videos, setVideos] = useState<Video[]>([])
  const [topic, setTopic] = useState('')
  const [filter, setFilter] = useState<Filter>('draft')
  const [sort, setSort] = useState<Sort>('score')
  const [error, setError] = useState<AppErrorInfo | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [i, v] = await Promise.all([call('ideas:list', { channelId: channel.id }), call('videos:list', { channelId: channel.id })])
      setIdeas(i)
      setVideos(v)
    } catch (e) {
      setError(errorInfo(e))
    }
  }, [channel.id])

  useEffect(() => {
    setIdeas(null)
    void load()
  }, [load])

  const ranked = useMemo(() => {
    if (!ideas) return null
    const past: PastTopic[] = [
      ...ideas.filter((i) => i.status === 'done' || i.status === 'in_production').map((i) => ({ text: i.topic, ideaId: i.id })),
      ...videos.filter((v) => v.version === 1).map((v) => ({ text: v.title, ideaId: v.ideaId }))
    ]
    return rankIdeas(ideas, channel.settings, past)
  }, [ideas, videos, channel.settings])

  const shown = useMemo(() => {
    if (!ranked) return null
    const keep = (r: RankedIdea) =>
      filter === 'draft' ? r.idea.status === 'draft' : filter === 'archived' ? r.idea.status === 'archived' : r.idea.status === 'done' || r.idea.status === 'in_production'
    const list = ranked.filter(keep)
    if (sort === 'subject') return [...list].sort((a, b) => a.subject.localeCompare(b.subject, 'fr') || b.score - a.score)
    if (sort === 'date') return [...list].sort((a, b) => b.idea.createdAt.localeCompare(a.idea.createdAt))
    return list
  }, [ranked, filter, sort])

  const add = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      const idea = await call('ideas:create', { channelId: channel.id, topic })
      setTopic('')
      setNotice(idea.alreadyCovered ? `« ${idea.topic} » est notée, mais une idée identique existe déjà dans cette chaîne.` : `« ${idea.topic} » est notée.`)
      setFilter('draft')
      await load()
    } catch (err) {
      setError(errorInfo(err))
    }
  }

  const setStatus = async (idea: Idea, status: 'draft' | 'done' | 'archived') => {
    setError(null)
    try {
      await call('ideas:setStatus', { id: idea.id, status })
      setNotice(`« ${idea.topic} » : ${STATUS_LABELS[status].toLowerCase()}.`)
      await load()
    } catch (err) {
      setError(errorInfo(err))
    }
  }

  const count = (f: Filter) =>
    ideas?.filter((i) => (f === 'draft' ? i.status === 'draft' : f === 'archived' ? i.status === 'archived' : i.status === 'done' || i.status === 'in_production')).length ?? 0

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageTitle title="Idées" subtitle={`Chaîne : ${channel.name} · classement local, sans IA ni coût`} />
      <Card>
        <form onSubmit={add} className="flex flex-wrap items-end gap-3">
          <div className="min-w-72 flex-1">
            <Field label="Nouvelle idée">
              <TextInput value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={500} placeholder="Une ville où chaque mensonge change la couleur du ciel" />
            </Field>
          </div>
          <Button type="submit" variant="primary" disabled={topic.trim().length < 3}>
            Noter l’idée
          </Button>
        </form>
        {notice && (
          <p role="status" className="mt-3 text-sm text-muted">
            {notice}
          </p>
        )}
      </Card>
      <ErrorBox error={error} />

      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Filtrer les idées" className="flex gap-1">
          {(['draft', 'treated', 'archived'] as const).map((f) => (
            <Button key={f} role="tab" aria-selected={filter === f} variant={filter === f ? 'primary' : 'ghost'} onClick={() => setFilter(f)}>
              {f === 'draft' ? 'À produire' : f === 'treated' ? 'Déjà traitées' : 'Archivées'} ({count(f)})
            </Button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-2 text-sm">
          Trier par
          <select aria-label="Trier par" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-[9px] border border-line bg-bg px-3 py-2 text-sm">
            <option value="score">Recommandation</option>
            <option value="subject">Sujet</option>
            <option value="date">Date</option>
          </select>
        </label>
      </div>

      <p className="text-xs text-muted">
        Recommandation = 65 % nouveauté (écart avec les sujets déjà traités de la chaîne) + 35 % adéquation (mots communs avec le public, le ton, les personnages et les règles). Un sujet exclu met la note à zéro. Ce classement ne prédit pas la viralité.
      </p>

      {shown === null ? (
        <p className="text-sm text-muted">Chargement…</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted">{filter === 'draft' ? 'Aucune idée à produire. Note-en une ci-dessus.' : 'Aucune idée dans cette catégorie.'}</p>
      ) : (
        <ol className="flex flex-col gap-3" aria-label="Idées classées">
          {shown.map((r) => (
            <li key={r.idea.id}>
              <Card className={r.excluded ? 'border-danger/60' : ''}>
                <div className="flex flex-wrap items-start gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{r.idea.topic}</p>
                    <p className="mt-1 text-xs text-muted">
                      Sujet : {r.subject} · {STATUS_LABELS[r.idea.status]} · notée le {new Date(r.idea.createdAt).toLocaleDateString('fr-FR')}
                    </p>
                    <ul className="mt-2 list-disc pl-5 text-sm" aria-label="Raisons">
                      {r.reasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-semibold" aria-label={`Recommandation ${r.score} sur 100`}>
                      {r.score}
                    </p>
                    <p className="text-xs text-muted">
                      nouveauté {pct(r.novelty)} · adéquation {pct(r.fit)}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {r.idea.status === 'draft' && (
                    <>
                      <Button variant="primary" onClick={() => onProduce(r.idea)}>
                        Produire cette idée
                      </Button>
                      <Button onClick={() => setStatus(r.idea, 'done')}>Marquer comme traitée</Button>
                      <Button variant="ghost" onClick={() => setStatus(r.idea, 'archived')}>
                        Archiver
                      </Button>
                    </>
                  )}
                  {(r.idea.status === 'done' || r.idea.status === 'archived') && <Button onClick={() => setStatus(r.idea, 'draft')}>Remettre à produire</Button>}
                </div>
              </Card>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
