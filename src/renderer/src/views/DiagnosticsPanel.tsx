import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import type { Diagnostics } from '@shared/contracts'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, ErrorBox, StatusLine } from '../components/ui'

export function DiagnosticsPanel({ compact }: { compact?: boolean }) {
  const [diag, setDiag] = useState<Diagnostics | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  const runCheck = async () => {
    setBusy(true)
    setError(null)
    try {
      setDiag(await call('diagnostics:run'))
    } catch (e) {
      setError(errorInfo(e))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void runCheck()
  }, [])

  return (
    <div className="flex flex-col gap-3">
      {busy && !diag && <p className="text-sm text-muted">Vérification des outils et essai des encodeurs…</p>}
      <ErrorBox error={error} />
      {diag && (
        <>
          <ul className="flex flex-col gap-2" aria-label="Outils">
            {diag.tools.map((t) => (
              <li key={t.id}>
                <StatusLine state={t.found ? 'ok' : t.required ? 'error' : 'warn'}>
                  <p className="text-sm">
                    <span className="font-medium">{t.label}</span>
                    {t.version && <span className="text-muted"> · {t.version}</span>}
                    {!t.required && !t.found && <span className="text-muted"> · facultatif</span>}
                  </p>
                  {!t.found && <p className="text-xs text-muted">{t.detail}</p>}
                </StatusLine>
              </li>
            ))}
          </ul>
          <ul className="flex flex-col gap-2" aria-label="Encodeurs">
            {diag.encoders.map((e) => (
              <li key={e.id}>
                <StatusLine state={e.works ? 'ok' : 'warn'}>
                  <p className="text-sm">
                    <span className="font-medium">Encodeur {e.label}</span>
                    {diag.selectedEncoder === e.id && <span className="text-accent"> · sélectionné</span>}
                  </p>
                  <p className="text-xs text-muted">{e.detail}</p>
                </StatusLine>
              </li>
            ))}
          </ul>
          {!compact && (
            <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted">Système</dt>
              <dd>{diag.os}</dd>
              <dt className="text-muted">Processeur</dt>
              <dd>{diag.cpu}</dd>
              <dt className="text-muted">Mémoire</dt>
              <dd>{diag.ramGb} Go</dd>
              <dt className="text-muted">Espace libre</dt>
              <dd>{diag.freeDiskGb === null ? 'indisponible' : `${diag.freeDiskGb} Go`}</dd>
            </dl>
          )}
          <div>
            <Button variant="ghost" onClick={runCheck} busy={busy}>
              <RefreshCw size={16} aria-hidden /> Revérifier
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
