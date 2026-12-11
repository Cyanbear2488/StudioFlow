import { useState } from 'react'
import { Copy, Pencil, Plus } from 'lucide-react'
import { LANGUAGES, type Channel } from '@shared/contracts'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { ChannelForm } from '../components/ChannelForm'
import { Button, Card, ErrorBox, PageTitle } from '../components/ui'

interface Props {
  channels: Channel[]
  current: Channel | null
  onChanged: (selectId?: string) => Promise<void>
}

export function ChannelsView({ channels, current, onChanged }: Props) {
  const [mode, setMode] = useState<{ kind: 'none' } | { kind: 'create' } | { kind: 'edit'; channel: Channel }>({ kind: 'none' })
  const [error, setError] = useState<AppErrorInfo | null>(null)

  const duplicate = async (id: string) => {
    setError(null)
    try {
      const copy = await call('channels:duplicate', { id })
      await onChanged(copy.id)
    } catch (e) {
      setError(errorInfo(e))
    }
  }

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageTitle
        title="Chaînes"
        subtitle="Chaque chaîne garde ses réglages, ses idées et ses vidéos séparément."
        actions={
          <Button variant="primary" onClick={() => setMode({ kind: 'create' })}>
            <Plus size={18} aria-hidden /> Nouvelle chaîne
          </Button>
        }
      />
      <ErrorBox error={error} />
      {mode.kind !== 'none' && (
        <Card>
          <h2 className="mb-4 text-xl font-semibold">{mode.kind === 'create' ? 'Nouvelle chaîne' : `Modifier « ${mode.channel.name} »`}</h2>
          <ChannelForm
            key={mode.kind === 'edit' ? mode.channel.id : 'new'}
            initial={mode.kind === 'edit' ? mode.channel : undefined}
            submitLabel={mode.kind === 'create' ? 'Créer la chaîne' : 'Enregistrer'}
            onSubmit={async (input) => {
              const saved = mode.kind === 'create' ? await call('channels:create', input) : await call('channels:update', { id: mode.channel.id, patch: input })
              setMode({ kind: 'none' })
              await onChanged(saved.id)
            }}
          />
        </Card>
      )}
      <ul className="flex flex-col gap-3" aria-label="Liste des chaînes">
        {channels.map((c) => (
          <li key={c.id}>
            <Card className={c.id === current?.id ? 'border-accent/60' : ''}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-sm text-muted">
                    {LANGUAGES[c.language]}
                    {c.settings.tone && ` · ${c.settings.tone}`}
                    {' · '}Automatisation désactivée
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="ghost" onClick={() => setMode({ kind: 'edit', channel: c })} aria-label={`Modifier ${c.name}`}>
                    <Pencil size={16} aria-hidden /> Modifier
                  </Button>
                  <Button variant="ghost" onClick={() => duplicate(c.id)} aria-label={`Dupliquer ${c.name}`}>
                    <Copy size={16} aria-hidden /> Dupliquer
                  </Button>
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  )
}
