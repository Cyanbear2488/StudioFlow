import { useEffect, useState } from 'react'
import type { ClaudeInfo } from '@shared/claude'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Card, ErrorBox, StatusLine } from '../components/ui'

export function ClaudeSettings() {
  const [info, setInfo] = useState<ClaudeInfo | null>(null)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  useEffect(() => {
    call('claude:status').then(setInfo).catch((e) => setError(errorInfo(e)))
  }, [])

  const toggle = async (enabled: boolean) => {
    setError(null)
    try {
      setInfo(await call('claude:setUnattended', { enabled }))
    } catch (e) {
      setError(errorInfo(e))
    }
  }

  return (
    <Card>
      <h2 className="mb-2 text-xl font-semibold">Claude Code</h2>
      {!info ? (
        <p className="text-sm text-muted">Vérification du client Claude Code…</p>
      ) : (
        <div className="flex flex-col gap-3">
          <StatusLine state={info.installed && info.loggedIn ? 'ok' : 'warn'}>
            <p className="text-sm">
              {info.installed ? `Claude Code ${info.version ?? ''}` : 'Claude Code introuvable'}
              {info.installed && (info.loggedIn ? ` · connecté (${info.authMethod ?? 'méthode inconnue'}, forfait ${info.plan ?? 'inconnu'})` : ' · non connecté')}
            </p>
            {info.installed && !info.loggedIn && <p className="text-xs text-muted">Connecte-toi toi-même dans un terminal : claude auth login. StudioFlow ne lit jamais tes identifiants.</p>}
          </StatusLine>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={info.unattendedEnabled} disabled={!info.installed || !info.loggedIn} onChange={(e) => void toggle(e.target.checked)} />
            <span>
              Autoriser StudioFlow à lancer Claude Code (un appel à la fois).
              <span className="block text-xs text-muted">
                Écriture des textes et critique : sans outil d’écriture ni de commande. Skills (moteur « Skill complet ») : seulement pour les vidéos où tu as coché « Lancer Claude Code automatiquement » ou cliqué « Lancer le Skill maintenant » ; Claude travaille alors dans l’atelier du Skill avec les outils listés dans son profil. Usage imputé à ton forfait, sans facturation supplémentaire. Désactivé : StudioFlow prépare un dossier et une consigne à ouvrir toi-même dans Claude Code.
              </span>
            </span>
          </label>
        </div>
      )}
      <div className="mt-3">
        <ErrorBox error={error} />
      </div>
    </Card>
  )
}
