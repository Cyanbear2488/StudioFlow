import { useEffect, useState } from 'react'
import type { Quota, VoiceStatus } from '@shared/production'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, Card, ErrorBox, Field, StatusLine, TextInput } from '../components/ui'

/** Clé ElevenLabs : chiffrée par le coffre Windows, jamais réaffichée. */
export function VoiceSettings() {
  const [status, setStatus] = useState<VoiceStatus | null>(null)
  const [key, setKey] = useState('')
  const [quota, setQuota] = useState<Quota | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  useEffect(() => {
    call('voice:status').then(setStatus).catch((e) => setError(errorInfo(e)))
  }, [])

  const act = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(errorInfo(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <h2 className="mb-2 text-xl font-semibold">Voix · ElevenLabs</h2>
      <p className="mb-3 text-sm text-muted">Facultatif. Sans clé, les vidéos sont produites en test muet. La clé est chiffrée par Windows (DPAPI) et n’apparaît ni dans la base, ni dans les journaux, ni dans les exports.</p>
      {status && (
        <StatusLine state={status.hasKey ? 'ok' : 'warn'}>
          <p className="text-sm">{status.hasKey ? 'Clé enregistrée.' : 'Aucune clé enregistrée.'}</p>
          {!status.encryptionAvailable && <p className="text-xs text-danger">Chiffrement Windows indisponible : impossible d’enregistrer une clé.</p>}
        </StatusLine>
      )}
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="min-w-72 flex-1">
          <Field label="Nouvelle clé API">
            <TextInput type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} aria-label="Clé API ElevenLabs" />
          </Field>
        </div>
        <Button variant="primary" busy={busy} disabled={key.trim().length < 10} onClick={() => act(async () => { setStatus(await call('voice:setKey', { key })); setKey('') })}>
          Enregistrer
        </Button>
        {status?.hasKey && (
          <>
            <Button busy={busy} onClick={() => act(async () => setQuota(await call('voice:quota')))}>
              Tester la connexion
            </Button>
            <Button variant="ghost" onClick={() => act(async () => { setStatus(await call('voice:removeKey')); setQuota(null) })}>
              Supprimer la clé
            </Button>
          </>
        )}
      </div>
      {quota && (
        <p className="mt-3 text-sm text-success" role="status">
          Connexion réussie · {quota.used.toLocaleString('fr-FR')} / {quota.limit.toLocaleString('fr-FR')} caractères utilisés
          {quota.resetAt && ` · réinitialisation le ${new Date(quota.resetAt).toLocaleDateString('fr-FR')}`}
        </p>
      )}
      <div className="mt-3">
        <ErrorBox error={error} />
      </div>
    </Card>
  )
}
