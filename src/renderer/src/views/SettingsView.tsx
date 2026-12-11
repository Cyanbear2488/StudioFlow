import { useEffect, useState } from 'react'
import { Film, FolderOpen } from 'lucide-react'
import type { AppState, RenderTestResult } from '@shared/contracts'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, Card, ErrorBox, PageTitle, StatusLine } from '../components/ui'
import { DiagnosticsPanel } from './DiagnosticsPanel'
import { VoiceSettings } from './VoiceSettings'
import { ClaudeSettings } from './ClaudeSettings'
import { StartupSettings } from './StartupSettings'

export function SettingsView({ state }: { state: AppState }) {
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number; phase: string } | null>(null)
  const [result, setResult] = useState<RenderTestResult | null>(null)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  useEffect(() => window.studioflow.on('render:progress', setProgress), [])

  const openPath = async (path: string) => {
    try {
      await call('app:openPath', { path })
    } catch (e) {
      setError(errorInfo(e))
    }
  }

  const renderTest = async () => {
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      setResult(await call('render:test', { title: 'Essai de rendu StudioFlow', subtitle: 'Vidéo verticale 1080 × 1920, sans son.', seconds: 4 }))
    } catch (e) {
      setError(errorInfo(e))
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageTitle title="Réglages" subtitle={`StudioFlow ${state.version}`} />
      <Card>
        <h2 className="mb-2 text-xl font-semibold">Données</h2>
        <p className="mb-3 text-sm text-muted break-all">{state.dataDir}</p>
        {state.dataDir && (
          <Button onClick={() => openPath(state.dataDir!)}>
            <FolderOpen size={18} aria-hidden /> Ouvrir le dossier
          </Button>
        )}
      </Card>
      <ClaudeSettings />
      <StartupSettings />
      <VoiceSettings />
      <Card>
        <h2 className="mb-3 text-xl font-semibold">Diagnostic du poste</h2>
        <DiagnosticsPanel />
      </Card>
      <Card>
        <h2 className="mb-2 text-xl font-semibold">Essai technique de rendu</h2>
        <p className="mb-3 text-sm text-muted">Produit une vidéo muette de 4 s en 1080 × 1920 avec la chaîne de rendu réelle (capture de scène puis FFmpeg), puis la contrôle.</p>
        <Button variant="primary" onClick={renderTest} busy={busy}>
          <Film size={18} aria-hidden /> Lancer l’essai muet
        </Button>
        {progress && (
          <p className="mt-3 text-sm text-muted" aria-live="polite">
            {progress.phase} : {progress.done} / {progress.total}
          </p>
        )}
        <div className="mt-3">
          <ErrorBox error={error} />
        </div>
        {result && (
          <div className="mt-4 flex flex-col gap-3" data-testid="render-result">
            <p className="text-sm">
              {result.frames} images, {result.durationS.toFixed(1)} s, encodeur {result.encoder}, terminé en {(result.totalMs / 1000).toFixed(1)} s.
            </p>
            <ul className="flex flex-col gap-1">
              {result.checks.map((c) => (
                <li key={c.label}>
                  <StatusLine state={c.passed ? 'ok' : 'error'}>
                    <span className="text-sm font-medium">{c.label}</span> <span className="text-xs text-muted">{c.detail}</span>
                  </StatusLine>
                </li>
              ))}
            </ul>
            <div className="flex gap-3">
              <Button onClick={() => openPath(result.outputPath)}>Lire la vidéo</Button>
              <Button variant="ghost" onClick={() => openPath(result.folder)}>
                <FolderOpen size={16} aria-hidden /> Ouvrir le dossier
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
