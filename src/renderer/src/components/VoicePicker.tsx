import { useEffect, useState } from 'react'
import type { VoiceInfo, VoiceMode, VoiceStatus } from '@shared/production'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, ErrorBox } from './ui'

export interface VoiceChoice {
  mode: VoiceMode
  voiceId: string | null
  voiceName: string | null
}

/** Choix entre test muet et voix ElevenLabs. Charger la liste des voix est gratuit. */
export function VoicePicker({ value, onChange }: { value: VoiceChoice; onChange: (v: VoiceChoice) => void }) {
  const [status, setStatus] = useState<VoiceStatus | null>(null)
  const [voices, setVoices] = useState<VoiceInfo[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  useEffect(() => {
    call('voice:status').then(setStatus).catch((e) => setError(errorInfo(e)))
  }, [])

  const loadVoices = async () => {
    setBusy(true)
    setError(null)
    try {
      setVoices(await call('voice:voices'))
    } catch (e) {
      setError(errorInfo(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-medium">Voix</legend>
      <label className="flex items-center gap-2 text-sm">
        <input type="radio" name="voice" checked={value.mode === 'silent'} onChange={() => onChange({ mode: 'silent', voiceId: null, voiceName: null })} />
        Test muet (durées estimées, aucun coût)
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="radio" name="voice" disabled={!status?.hasKey} checked={value.mode === 'elevenlabs'} onChange={() => onChange({ ...value, mode: 'elevenlabs' })} />
        Voix ElevenLabs {!status?.hasKey && <span className="text-muted">(ajoute ta clé dans Réglages › Voix)</span>}
      </label>
      {value.mode === 'elevenlabs' && (
        <div className="flex flex-wrap items-center gap-3 pl-6">
          {voices ? (
            <select
              aria-label="Voix ElevenLabs"
              className="rounded-[9px] border border-line bg-bg px-3 py-2 text-sm"
              value={value.voiceId ?? ''}
              onChange={(e) => {
                const v = voices.find((x) => x.id === e.target.value)
                onChange({ mode: 'elevenlabs', voiceId: v?.id ?? null, voiceName: v?.name ?? null })
              }}
            >
              <option value="">Choisir une voix…</option>
              {[...voices]
                .sort((a, b) => Number(a.requiresPaidPlan) - Number(b.requiresPaidPlan))
                .map((v) => (
                  <option key={v.id} value={v.id} disabled={v.requiresPaidPlan}>
                    {v.name}
                    {v.labels.language ? ` · ${v.labels.language}` : ''}
                    {v.requiresPaidPlan ? ' · bibliothèque (abonnement payant requis)' : ''}
                  </option>
                ))}
            </select>
          ) : (
            <Button onClick={loadVoices} busy={busy}>
              Charger mes voix
            </Button>
          )}
        </div>
      )}
      <ErrorBox error={error} />
    </fieldset>
  )
}
