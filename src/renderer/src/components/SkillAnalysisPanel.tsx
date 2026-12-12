import { useState } from 'react'
import type { SkillAnalysis } from '@shared/skills'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, ErrorBox } from './ui'

const ORIGIN = { personnel: 'profil personnel', livre: 'profil livré avec StudioFlow', generique: 'profil générique' } as const

/** Analyse des capacités d'un Skill, conflits avec StudioFlow et profil d'exécution proposé. */
export function SkillAnalysisPanel({ skillId }: { skillId: string }) {
  const [a, setA] = useState<SkillAnalysis | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppErrorInfo | null>(null)
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      const info = errorInfo(e)
      if (info.code === 'profile.exists') setConfirm(true)
      setError(info)
    } finally {
      setBusy(false)
    }
  }
  const tech = a ? Object.entries(a.tech).filter(([, v]) => v).map(([k]) => k) : []
  return (
    <div className="mt-3 border-t border-line pt-3 text-sm" data-testid="skill-analysis">
      {!a ? (
        <Button variant="ghost" busy={busy} onClick={() => run(async () => setA(await call('skills:analyze', { id: skillId })))}>Analyser les capacités</Button>
      ) : (
        <div className="flex flex-col gap-2">
          <p>
            <span className="font-medium">Exécution :</span> {ORIGIN[a.profileOrigin]}. Technologies : {tech.length ? tech.join(', ') : 'aucune détectée'}.
            {a.produces.ownVoice ? ' Prévoit sa propre voix.' : ''}
            {a.produces.music ? ' Fait son propre mixage.' : ''}
          </p>
          {a.conflicts.length ? (
            <ul className="flex flex-col gap-1" aria-label="Incompatibilités">
              {a.conflicts.map((c, i) => (
                <li key={i} className="rounded-[9px] border border-warn/40 bg-warn/10 p-2 text-xs">
                  <span className="font-semibold">{c.problem}</span> {c.solution}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted">Aucune incompatibilité détectée.</p>
          )}
          {a.profileOrigin !== 'personnel' && (
            <div className="flex flex-wrap items-center gap-2">
              <Button busy={busy} onClick={() => run(async () => setSaved((await call('skills:saveProfile', { id: skillId, overwrite: confirm })).file))}>
                {confirm ? 'Remplacer le profil personnel' : 'Créer mon profil pour ce Skill'}
              </Button>
              <span className="text-xs text-muted">Fichier JSON modifiable ; il prime sur le profil livré ou générique.</span>
            </div>
          )}
          {saved && <p className="text-xs">Profil enregistré : {saved}</p>}
        </div>
      )}
      <ErrorBox error={error} />
    </div>
  )
}
