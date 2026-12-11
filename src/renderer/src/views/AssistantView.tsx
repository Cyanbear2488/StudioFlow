import { useEffect, useState, type FormEvent } from 'react'
import { ASSISTANT_VIEW_LABELS, type AssistantAction, type AssistantReply, type AssistantView as ViewId } from '@shared/assistant'
import type { ClaudeInfo } from '@shared/claude'
import type { Channel } from '@shared/contracts'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, Card, ErrorBox, Field, PageTitle, TextArea } from '../components/ui'

interface Exchange {
  request: string
  reply: AssistantReply
  done: number[]
}

const describe = (a: AssistantAction) => (a.type === 'note_idea' ? `Noter l’idée « ${a.topic} » dans la chaîne active` : `Ouvrir l’écran ${ASSISTANT_VIEW_LABELS[a.view]}`)

/**
 * Assistant : comprend une demande dans le contexte de la chaîne active et propose des actions sans coût,
 * chacune montrée puis confirmée. Il ne lance ni production, ni dépense, ni changement de réglage.
 */
export function AssistantView({ channel, onNavigate }: { channel: Channel; onNavigate: (view: ViewId) => void }) {
  const [request, setRequest] = useState('')
  const [history, setHistory] = useState<Exchange[]>([])
  const [claude, setClaude] = useState<ClaudeInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  useEffect(() => {
    call('claude:status').then(setClaude).catch(() => setClaude(null))
  }, [])

  const ask = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const reply = await call('assistant:ask', { channelId: channel.id, request })
      setHistory((h) => [{ request, reply, done: [] }, ...h])
      setRequest('')
    } catch (err) {
      setError(errorInfo(err))
    } finally {
      setBusy(false)
    }
  }

  const run = async (index: number, i: number, a: AssistantAction) => {
    setError(null)
    try {
      if (a.type === 'note_idea') await call('ideas:create', { channelId: channel.id, topic: a.topic })
      setHistory((h) => h.map((x, k) => (k === index ? { ...x, done: [...x.done, i] } : x)))
      if (a.type === 'open_view') onNavigate(a.view)
    } catch (err) {
      setError(errorInfo(err))
    }
  }

  const allowed = claude?.unattendedEnabled ?? false

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageTitle title="Assistant" subtitle={`Chaîne active : ${channel.name}`} />
      <Card>
        <p className="text-sm text-muted">
          Périmètre : l’assistant lit le nom, le ton, le public et les sujets exclus de la chaîne active, ses idées et ses 10 dernières vidéos. Il peut proposer de <strong>noter une idée</strong> ou d’<strong>ouvrir un écran</strong> ; chaque action
          attend ta confirmation. Il ne lance aucune production, aucune dépense, ne change aucun réglage et ne publie rien.
        </p>
        <p className="mt-2 text-sm text-muted">Coût : un appel à Claude Code par question, imputé à ton forfait Claude, sans facturation supplémentaire.</p>
        {!allowed && (
          <p className="mt-2 text-sm text-warn" role="note">
            Le lancement automatique de Claude est désactivé : active-le dans Réglages › Claude pour utiliser l’assistant.
          </p>
        )}
        <form onSubmit={ask} className="mt-4 flex flex-col gap-3">
          <Field label="Ta demande">
            <TextArea value={request} onChange={(e) => setRequest(e.target.value)} maxLength={600} rows={3} placeholder="Qu’est-ce que je pourrais produire cette semaine pour cette chaîne ?" />
          </Field>
          <div>
            <Button type="submit" variant="primary" busy={busy} disabled={!allowed || request.trim().length < 3}>
              Demander à l’assistant
            </Button>
          </div>
        </form>
      </Card>
      <ErrorBox error={error} />
      {history.length > 0 && (
        <ol className="flex flex-col gap-4" aria-label="Échanges avec l’assistant">
          {history.map((x, index) => (
            <li key={index}>
              <Card>
                <p className="text-sm text-muted">Toi : {x.request}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm">{x.reply.answer}</p>
                {x.reply.actions.length > 0 && (
                  <ul className="mt-3 flex flex-col gap-2" aria-label="Actions proposées">
                    {x.reply.actions.map((a, i) => (
                      <li key={i} className="flex flex-wrap items-center gap-3 text-sm">
                        <span className="flex-1">{describe(a)} · gratuit</span>
                        {x.done.includes(i) ? (
                          <span className="text-muted">Fait</span>
                        ) : (
                          <Button onClick={() => run(index, i, a)}>Confirmer</Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
