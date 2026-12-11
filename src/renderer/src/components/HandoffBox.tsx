import { Copy, FolderOpen } from 'lucide-react'
import type { WriteScriptResult } from '@shared/claude'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button } from './ui'

export type Handoff = Extract<WriteScriptResult, { mode: 'handoff' }>

/** Transfert manuel vers Claude Code : dossier, commande à lancer, puis collecte de script.json. */
export function HandoffBox({ handoff, onScript, onError }: { handoff: Handoff; onScript: (title: string, sentences: string[]) => void; onError: (e: AppErrorInfo | null) => void }) {
  const collect = async () => {
    onError(null)
    try {
      const r = await call('claude:collect', { dir: handoff.dir })
      onScript(r.title, r.sentences)
    } catch (e) {
      onError(errorInfo(e))
    }
  }
  return (
    <div className="rounded-[9px] border border-line bg-bg p-3 text-sm" data-testid="claude-handoff">
      <p className="font-medium">Transfert vers Claude Code</p>
      <p className="mt-1 text-muted">Le lancement automatique est désactivé (Réglages › Claude). Ouvre ce dossier dans un terminal et lance :</p>
      <code className="mt-2 block rounded bg-surface px-2 py-1 text-xs break-all">{handoff.command}</code>
      <p className="mt-1 text-xs text-muted break-all">{handoff.dir}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="ghost" onClick={() => void navigator.clipboard.writeText(handoff.command)}>
          <Copy size={16} aria-hidden /> Copier la commande
        </Button>
        <Button variant="ghost" onClick={() => void call('app:openPath', { path: handoff.dir }).catch((e) => onError(errorInfo(e)))}>
          <FolderOpen size={16} aria-hidden /> Ouvrir le dossier
        </Button>
        <Button onClick={collect}>Récupérer le texte</Button>
      </div>
    </div>
  )
}
