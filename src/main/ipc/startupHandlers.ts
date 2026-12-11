import { app } from 'electron'
import { z } from 'zod'
import type { StartupInfo } from '@shared/ipc'
import { log } from '../log/logger'
import type { Handle } from './handlers'

/** Argument ajouté au lancement automatique : la fenêtre reste cachée dans la zone de notification. */
export const STARTUP_ARG = '--au-demarrage'

function info(): StartupInfo {
  if (!app.isPackaged)
    return { available: false, enabled: false, reason: 'Disponible seulement dans l’application installée (en mode développement, Windows lancerait Electron et non StudioFlow).' }
  const s = app.getLoginItemSettings({ args: [STARTUP_ARG] })
  return { available: true, enabled: s.openAtLogin, reason: null }
}

export function registerStartupIpc(handle: Handle): void {
  handle('app:getStartup', null, info)
  handle('app:setStartup', z.object({ enabled: z.boolean() }), ({ enabled }) => {
    if (!app.isPackaged) return info()
    app.setLoginItemSettings({ openAtLogin: enabled, args: [STARTUP_ARG] })
    log('info', `Démarrage avec Windows ${enabled ? 'activé' : 'désactivé'} par le propriétaire`)
    return info()
  })
}
