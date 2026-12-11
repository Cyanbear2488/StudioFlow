import { useCallback, useEffect, useState } from 'react'
import { Copy, FolderOpen, RefreshCw } from 'lucide-react'
import type { WriterInfo } from '@shared/writers'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button } from './ui'

interface Props {
  value: string | null
  onChange: (id: string | null) => void
  /** Libellé de l'option vide (« Celui de la chaîne », « Aucun »…). */
  emptyLabel: string
  onError: (e: AppErrorInfo | null) => void
  /** Affiche les actions de gestion (dupliquer, ouvrir le dossier). */
  manage?: boolean
}

/** Choix du scripteur (méthode d'écriture de la niche), avec copie personnelle modifiable. */
export function WriterSelect({ value, onChange, emptyLabel, onError, manage = false }: Props) {
  const [writers, setWriters] = useState<WriterInfo[]>([])
  const [folder, setFolder] = useState<string | null>(null)
  const [issues, setIssues] = useState<{ file: string; message: string }[]>([])
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(() => {
    call('writers:list')
      .then((r) => {
        setWriters(r.writers)
        setFolder(r.folder)
        setIssues(r.issues)
      })
      .catch((e) => onError(errorInfo(e)))
  }, [onError])

  useEffect(load, [load])

  const current = writers.find((w) => w.id === value) ?? null

  const duplicate = async () => {
    if (!current) return
    onError(null)
    try {
      const copy = await call('writers:duplicate', { id: current.id })
      setNotice(`Copie créée : ${copy.file ?? copy.id}. Modifie-la dans ton éditeur, puis clique sur Rafraîchir.`)
      load()
      onChange(copy.id)
    } catch (e) {
      onError(errorInfo(e))
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Scripteur</span>
        <select aria-label="Scripteur" className="max-w-96 rounded-[9px] border border-line bg-bg px-3 py-2" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">{emptyLabel}</option>
          {writers.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
              {w.builtin ? '' : ' · perso'}
            </option>
          ))}
        </select>
      </label>
      {current && (
        <p className="text-xs text-muted" data-testid="writer-summary">
          {current.description || current.niche} Durée visée : {current.defaultSeconds} s.{current.voiceTags ? ' Voix avec balises d’émotion (eleven_v3).' : ''}
          {current.sceneFormat === 'short' ? ` Mise en scène short : un plan toutes les ${current.shotSeconds} s.` : ''}
          {current.visualGuide ? ' Style visuel propre (rendu par Claude sans Skill).' : ''}
        </p>
      )}
      {manage && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" onClick={duplicate} disabled={!current}>
            <Copy size={16} aria-hidden /> Créer une copie modifiable
          </Button>
          <Button type="button" variant="ghost" disabled={!folder} onClick={() => folder && void call('app:openPath', { path: folder }).catch((e) => onError(errorInfo(e)))}>
            <FolderOpen size={16} aria-hidden /> Dossier des scripteurs
          </Button>
          <Button type="button" variant="ghost" onClick={load}>
            <RefreshCw size={16} aria-hidden /> Rafraîchir
          </Button>
        </div>
      )}
      {notice && (
        <p role="status" className="text-xs text-success">
          {notice}
        </p>
      )}
      {issues.length > 0 && (
        <ul className="text-xs text-warn">
          {issues.map((i) => (
            <li key={i.file}>
              Scripteur ignoré ({i.file}) : {i.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
