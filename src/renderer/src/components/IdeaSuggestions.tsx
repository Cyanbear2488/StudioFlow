import { useEffect, useState } from 'react'
import type { IdeaSuggestion } from '@shared/assistant'
import type { ClaudeInfo } from '@shared/claude'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, ErrorBox } from './ui'

/** Trois suggestions sur demande (Claude, forfait du propriétaire). Choisir une suggestion remplit l'idée, sans rien lancer. */
export function IdeaSuggestions({ channelId, hint, onPick }: { channelId: string; hint: string; onPick: (topic: string) => void }) {
  const [claude, setClaude] = useState<ClaudeInfo | null>(null)
  const [ideas, setIdeas] = useState<IdeaSuggestion[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  useEffect(() => {
    call('claude:status').then(setClaude).catch(() => setClaude(null))
  }, [])

  const suggest = async () => {
    setBusy(true)
    setError(null)
    try {
      setIdeas(await call('claude:suggestIdeas', { channelId, hint }))
    } catch (e) {
      setError(errorInfo(e))
    } finally {
      setBusy(false)
    }
  }

  const allowed = claude?.unattendedEnabled ?? false
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={suggest} busy={busy} disabled={!allowed}>
          Proposer 3 idées
        </Button>
        <span className="text-xs text-muted">
          {allowed ? 'Claude propose trois idées adaptées à la chaîne, différentes de celles déjà notées (forfait Claude, environ une minute).' : 'Active le lancement automatique de Claude (Réglages › Claude) pour obtenir des suggestions.'}
        </span>
      </div>
      <ErrorBox error={error} />
      {ideas && (
        <ul className="flex flex-col gap-2" aria-label="Suggestions d’idées">
          {ideas.map((s) => (
            <li key={s.topic} className="flex flex-wrap items-start gap-3 rounded-[9px] border border-line p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.topic}</p>
                <p className="text-muted">{s.why}</p>
              </div>
              <Button type="button" onClick={() => onPick(s.topic)}>
                Utiliser
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
