import { useState } from 'react'
import { VIDEO_STATUS_LABELS, mediaUrl, type Video } from '@shared/production'
import { Button, Card } from '../components/ui'

/** Historique des versions et comparaison côte à côte (texte et vidéo). */
export function VersionCompare({ versions, current, onOpen }: { versions: Video[]; current: Video; onOpen: (id: string) => void }) {
  const others = versions.filter((v) => v.id !== current.id)
  const [otherId, setOtherId] = useState(current.parentId ?? others[0]?.id ?? '')
  const other = versions.find((v) => v.id === otherId)
  const [left, right] = other && other.version < current.version ? [other, current] : [current, other]

  return (
    <Card>
      <h2 className="mb-3 text-xl font-semibold">Versions</h2>
      <ul className="mb-4 flex flex-col gap-1 text-sm" aria-label="Historique des versions">
        {versions.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center gap-2">
            <button className={`underline-offset-2 hover:underline ${v.id === current.id ? 'font-semibold text-accent' : ''}`} onClick={() => onOpen(v.id)}>
              Version {v.version}
            </button>
            <span className="text-muted">
              · {VIDEO_STATUS_LABELS[v.status]} · {v.changeNote} · {new Date(v.createdAt).toLocaleString('fr-FR')}
            </span>
          </li>
        ))}
      </ul>
      <label className="mb-3 flex items-center gap-2 text-sm">
        Comparer avec
        <select aria-label="Version à comparer" className="rounded-[9px] border border-line bg-bg px-2 py-1" value={otherId} onChange={(e) => setOtherId(e.target.value)}>
          {others.map((v) => (
            <option key={v.id} value={v.id}>
              Version {v.version}
            </option>
          ))}
        </select>
      </label>
      {left && right && (
        <div className="grid gap-4 sm:grid-cols-2" data-testid="version-compare">
          {[left, right].map((v) => {
            const peer = v === left ? right : left
            return (
              <div key={v.id} className="flex flex-col gap-2">
                <p className="text-sm font-semibold">Version {v.version}</p>
                {v.outputs.mp4 ? (
                  <video src={mediaUrl(v.outputs.mp4)} controls preload="metadata" className="aspect-[9/16] w-full max-w-[230px] rounded-[9px] bg-black" />
                ) : (
                  <p className="text-xs text-muted">Pas encore de vidéo.</p>
                )}
                <ol className="list-decimal pl-5 text-sm">
                  {v.script.map((s, i) => (
                    <li key={i} className={peer.script[i] !== s ? 'rounded bg-accent/20 px-1' : ''}>
                      {s}
                    </li>
                  ))}
                </ol>
                <Button variant="ghost" onClick={() => onOpen(v.id)}>
                  Ouvrir
                </Button>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
