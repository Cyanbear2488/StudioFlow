import { useState } from 'react'
import { FolderOpen } from 'lucide-react'
import type { AppState, Channel } from '@shared/contracts'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { ChannelForm } from '../components/ChannelForm'
import { Button, Card, ErrorBox, Field, TextInput } from '../components/ui'
import { DiagnosticsPanel } from './DiagnosticsPanel'

interface Props {
  state: AppState
  onDone: (channel: Channel) => Promise<void>
  onStateChange: (s: AppState) => void
}

export function WelcomeView({ state, onDone, onStateChange }: Props) {
  const [dir, setDir] = useState(state.dataDir ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  const choose = async () => {
    try {
      const picked = await call('app:chooseDataDir')
      if (picked) setDir(picked)
    } catch (e) {
      setError(errorInfo(e))
    }
  }

  const confirmDir = async () => {
    setBusy(true)
    setError(null)
    try {
      onStateChange(await call('app:initialize', { dataDir: dir }))
    } catch (e) {
      setError(errorInfo(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10">
      <header>
        <h1 className="text-[30px] font-semibold leading-9">Bienvenue dans StudioFlow</h1>
        <p className="mt-2 text-muted">Trois étapes : choisir où ranger tes projets, vérifier les outils, créer ta première chaîne. Aucune connexion sociale n’est nécessaire.</p>
      </header>

      <Card>
        <h2 className="mb-3 text-xl font-semibold">1. Dossier de données</h2>
        <p className="mb-4 text-sm text-muted">La base, les médias, les rendus et les journaux seront rangés ici. Choisis un disque avec de l’espace libre.</p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-72 flex-1">
            <Field label="Chemin du dossier">
              <TextInput value={dir} onChange={(e) => setDir(e.target.value)} placeholder="D:\StudioFlow" aria-label="Chemin du dossier de données" />
            </Field>
          </div>
          <Button onClick={choose}>
            <FolderOpen size={18} aria-hidden /> Parcourir…
          </Button>
          <Button variant="primary" onClick={confirmDir} busy={busy} disabled={dir.trim().length < 3}>
            {state.configured ? 'Changer de dossier' : 'Utiliser ce dossier'}
          </Button>
        </div>
        {state.configured && <p className="mt-3 text-sm text-success">Dossier prêt : {state.dataDir}</p>}
        <div className="mt-3">
          <ErrorBox error={error} />
        </div>
      </Card>

      {state.configured && (
        <>
          <Card>
            <h2 className="mb-3 text-xl font-semibold">2. Outils du poste</h2>
            <DiagnosticsPanel compact />
          </Card>
          <Card>
            <h2 className="mb-3 text-xl font-semibold">3. Première chaîne</h2>
            <ChannelForm compact submitLabel="Créer la chaîne" onSubmit={async (input) => onDone(await call('channels:create', input))} />
          </Card>
        </>
      )}
    </main>
  )
}
