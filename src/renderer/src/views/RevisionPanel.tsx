import { useEffect, useState } from 'react'
import { STEP_LABELS, splitScript, type RevisionPlan, type Video } from '@shared/production'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, Card, ErrorBox, Field, TextArea, TextInput } from '../components/ui'
import { HandoffBox, type Handoff } from '../components/HandoffBox'
import { Sparkles } from 'lucide-react'
import { alignShots, type Shot } from '@shared/writers'

/**
 * « Que veux-tu modifier ? » : la consigne peut être confiée à Claude (le texte proposé reste modifiable)
 * ou appliquée directement sur le texte.
 * Chaque correction crée une nouvelle version ; les étapes à refaire et le coût sont affichés avant.
 */
export function RevisionPanel({ video, onCreated }: { video: Video; onCreated: (id: string) => void }) {
  const [text, setText] = useState(video.script.join('\n'))
  const [note, setNote] = useState('')
  const [plan, setPlan] = useState<RevisionPlan | null>(null)
  const [approved, setApproved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppErrorInfo | null>(null)
  const [asking, setAsking] = useState(false)
  const [handoff, setHandoff] = useState<Handoff | null>(null)
  /** Détails proposés par Claude avec le nouveau texte (alignés sur les phrases, perdus si la phrase change). */
  const [proposed, setProposed] = useState<(Shot | null)[] | null>(null)
  const script = splitScript(text)
  const shots = proposed ? alignShots(script, proposed) : null
  const key = JSON.stringify([script, shots])

  useEffect(() => {
    if (script.length === 0) return
    const t = setTimeout(() => {
      const [s, sh] = JSON.parse(key) as [string[], (Shot | null)[] | null]
      call('videos:planRevision', { id: video.id, script: s, shots: sh })
        .then((p) => {
          setPlan(p)
          setApproved(false)
        })
        .catch((e) => setError(errorInfo(e)))
    }, 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, video.id])

  const unchanged = JSON.stringify(script) === JSON.stringify(video.script)

  const askClaude = async () => {
    setAsking(true)
    setError(null)
    try {
      const r = await call('claude:reviseScript', { videoId: video.id, instruction: note })
      if (r.mode === 'done') {
        setText(r.sentences.join('\n'))
        setProposed(r.shots)
      }
      else setHandoff(r)
    } catch (e) {
      setError(errorInfo(e))
    } finally {
      setAsking(false)
    }
  }

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      const v = await call('videos:revise', { id: video.id, script, shots, changeNote: note, approvedCharacters: plan && plan.billableCharacters > 0 && approved ? plan.billableCharacters : undefined })
      onCreated(v.id)
    } catch (e) {
      setError(errorInfo(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <h2 className="mb-3 text-xl font-semibold">Que veux-tu modifier ?</h2>
      <div className="flex flex-col gap-4">
        <Field label="Consigne ou note de version" hint="Confie la consigne à Claude, ou modifie toi-même le texte ci-dessous.">
          <div className="flex flex-wrap gap-2">
            <div className="min-w-64 flex-1">
              <TextInput aria-label="Note de version" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Raccourcis la première phrase" maxLength={300} />
            </div>
            <Button busy={asking} disabled={note.trim().length < 3} onClick={askClaude}>
              <Sparkles size={16} aria-hidden /> Demander à Claude
            </Button>
          </div>
        </Field>
        {handoff && (
          <HandoffBox
            handoff={handoff}
            onError={setError}
            onScript={(r) => {
              setText(r.sentences.join('\n'))
              setProposed(r.shots)
              setHandoff(null)
            }}
          />
        )}
        <Field label="Texte de la nouvelle version" hint="Une phrase par ligne. Les phrases modifiées seront comparées à la version actuelle.">
          <TextArea aria-label="Texte de la nouvelle version" value={text} onChange={(e) => setText(e.target.value)} rows={6} />
        </Field>
        {plan && !unchanged && (
          <p className="text-sm text-muted" data-testid="revision-plan">
            À refaire : {plan.redo.map((s) => STEP_LABELS[s]).join(', ')}.{plan.reuse.length > 0 && ` Réutilisé : ${plan.reuse.map((s) => STEP_LABELS[s]).join(', ')}.`}{' '}
            {plan.billableCharacters > 0 ? `Coût voix : ${plan.billableCharacters} caractères.` : 'Aucun coût.'}
          </p>
        )}
        {plan && plan.billableCharacters > 0 && !unchanged && (
          <label className="flex items-start gap-2 rounded-[9px] border border-warn/40 bg-warn/10 p-3 text-sm">
            <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} className="mt-1" />
            J’accepte une nouvelle synthèse de {plan.billableCharacters} caractères.
          </label>
        )}
        <ErrorBox error={error} />
        <div>
          <Button variant="primary" busy={busy} onClick={submit} disabled={unchanged || script.length === 0 || (plan !== null && plan.billableCharacters > 0 && !approved)}>
            Créer la version {video.version + 1}
          </Button>
        </div>
      </div>
    </Card>
  )
}
