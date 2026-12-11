import { useEffect, useState } from 'react'
import type { StartupInfo } from '@shared/ipc'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Card, ErrorBox } from '../components/ui'

/** Démarrage avec Windows : StudioFlow s'ouvre dans la zone de notification, pour que l'Autopilot puisse tourner. */
export function StartupSettings() {
  const [info, setInfo] = useState<StartupInfo | null>(null)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  useEffect(() => {
    call('app:getStartup')
      .then(setInfo)
      .catch((e) => setError(errorInfo(e)))
  }, [])

  const toggle = async (enabled: boolean) => {
    setError(null)
    try {
      setInfo(await call('app:setStartup', { enabled }))
    } catch (e) {
      setError(errorInfo(e))
    }
  }

  return (
    <Card>
      <h2 className="mb-2 text-xl font-semibold">Démarrage</h2>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={info?.enabled ?? false} disabled={!info?.available} onChange={(e) => toggle(e.target.checked)} />
        <span>
          Lancer StudioFlow à l’ouverture de session Windows, réduit dans la zone de notification. Utile pour que l’Autopilot produise aux heures prévues ; il ne publie rien.
        </span>
      </label>
      {info?.reason && <p className="mt-2 text-xs text-muted">{info.reason}</p>}
      <ErrorBox error={error} />
    </Card>
  )
}
