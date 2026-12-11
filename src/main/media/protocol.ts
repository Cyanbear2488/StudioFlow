import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { net, protocol } from 'electron'
import type { AppContext } from '../app/context'
import { isInside } from '../services/paths'

export const MEDIA_SCHEME = 'studioflow-media'

/** À appeler avant app.whenReady(). */
export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([{ scheme: MEDIA_SCHEME, privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } }])
}

/** Sert en lecture seule les médias du dossier de données, et rien d'autre. */
export function handleMediaProtocol(ctx: AppContext): void {
  protocol.handle(MEDIA_SCHEME, (request) => {
    const root = ctx.workspace?.paths.root
    const path = decodeURIComponent(new URL(request.url).pathname.replace(/^\//, ''))
    if (!root || !isInside(root, path) || !existsSync(path)) return new Response('Introuvable', { status: 404 })
    return net.fetch(pathToFileURL(path).toString(), { headers: request.headers })
  })
}
