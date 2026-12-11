import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import type { Skill } from '@shared/skills'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, ErrorBox } from './ui'
import { HandoffBox, type Handoff } from './HandoffBox'
import { WriterSelect } from './WriterSelect'
import type { WrittenScript } from '@shared/claude'
import { NICHES } from '@shared/niches'

export interface SkillChoice {
  skillId: string | null
  styleId: string | null
}

interface Props {
  channelId: string
  idea: string
  choice: SkillChoice
  onChoice: (c: SkillChoice) => void
  /** Scripteur choisi pour cette vidéo (null : celui de la chaîne). */
  writerId: string | null
  onWriter: (id: string | null) => void
  /** Texte écrit, avec le scripteur réellement utilisé. */
  onScript: (script: WrittenScript, writerId: string | null) => void
}

/** Choix du Skill et du style, puis écriture du texte par Claude (automatique si autorisé, sinon transfert). */
export function ClaudeWriter({ channelId, idea, choice, onChoice, writerId, onWriter, onScript }: Props) {
  const [skills, setSkills] = useState<Skill[]>([])
  const [handoff, setHandoff] = useState<Handoff | null>(null)
  const [handoffWriter, setHandoffWriter] = useState<string | null>(null)
  const [nicheId, setNicheId] = useState<string | null>(null)
  const [seriesName, setSeriesName] = useState('')
  const [seriesPart, setSeriesPart] = useState('1')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  useEffect(() => {
    call('skills:list')
      .then((list) => setSkills(list.filter((s) => s.state === 'approved')))
      .catch((e) => setError(errorInfo(e)))
  }, [])

  const skill = skills.find((s) => s.id === choice.skillId) ?? null

  const write = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await call('claude:writeScript', { channelId, idea, skillId: choice.skillId, styleId: choice.styleId, writerId, nicheId, series: seriesName.trim() ? { name: seriesName.trim().slice(0, 80), part: Math.min(99, Math.max(1, Math.round(Number(seriesPart)) || 1)) } : null })
      if (r.mode === 'done') onScript(r, r.writerId)
      else {
        setHandoff(r)
        setHandoffWriter(r.writerId)
      }
    } catch (e) {
      setError(errorInfo(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Niche</span>
        <select aria-label="Niche de la vidéo" className="rounded-[9px] border border-line bg-bg px-3 py-2" value={nicheId ?? ''} onChange={(e) => setNicheId(e.target.value || null)}>
          <option value="">Celle de la chaîne</option>
          {NICHES.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-1 flex-col gap-1 text-sm">
          <span className="font-medium">Série (facultatif)</span>
          <input aria-label="Nom de la série" className="rounded-[9px] border border-line bg-bg px-3 py-2" value={seriesName} maxLength={80} placeholder="Vide : vidéo seule" onChange={(e) => setSeriesName(e.target.value)} />
        </label>
        <label className="flex w-24 flex-col gap-1 text-sm">
          <span className="font-medium">Partie</span>
          <input aria-label="Numéro de partie" type="number" min={1} max={99} className="rounded-[9px] border border-line bg-bg px-3 py-2" value={seriesPart} disabled={!seriesName.trim()} onChange={(e) => setSeriesPart(e.target.value)} />
        </label>
      </div>
      {seriesName.trim() && <p className="text-xs text-muted">Fin coupée au pire moment, « La suite demain », et les grandes lignes des 3 parties suivantes dans l’export.</p>}
      <WriterSelect value={writerId} onChange={onWriter} emptyLabel="Celui de la chaîne" onError={setError} />
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Skill</span>
          <select aria-label="Skill" className="rounded-[9px] border border-line bg-bg px-3 py-2" value={choice.skillId ?? ''} onChange={(e) => onChoice({ skillId: e.target.value || null, styleId: null })}>
            <option value="">Aucun (récit simple)</option>
            {skills.map((s) => (
              <option key={s.id} value={s.id}>
                {s.manifest.name} · {(s.manifest.revision ?? s.manifest.digest).slice(0, 7)}
              </option>
            ))}
          </select>
        </label>
        {skill && (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Style</span>
            <select aria-label="Style du Skill" className="max-w-72 rounded-[9px] border border-line bg-bg px-3 py-2" value={choice.styleId ?? ''} onChange={(e) => onChoice({ ...choice, styleId: e.target.value || null })}>
              <option value="">Choisir…</option>
              {skill.manifest.styles.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {skill && (
        <p className="text-xs text-muted">
          Le Skill fait la vidéo selon sa propre méthode (moteur « Skill complet ») ; ses contraintes narratives sont données au scénariste et au critique. Aucun style ne sera substitué.
        </p>
      )}
      <div>
        <Button onClick={write} busy={busy} disabled={idea.trim().length < 3}>
          <Sparkles size={16} aria-hidden /> Écrire le texte avec Claude
        </Button>
      </div>
      {handoff && (
        <HandoffBox
          handoff={handoff}
          onError={setError}
          onScript={(script) => {
            onScript(script, handoffWriter)
            setHandoff(null)
          }}
        />
      )}
      <ErrorBox error={error} />
    </div>
  )
}
