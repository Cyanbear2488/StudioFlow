import { useState, type FormEvent } from 'react'
import { LANGUAGES, type Channel, type ChannelInput, type Language } from '@shared/contracts'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, ErrorBox, Field, TextArea, TextInput } from './ui'
import { WriterSelect } from './WriterSelect'
import { NICHES } from '@shared/niches'
import { FolderOpen } from 'lucide-react'

interface Props {
  initial?: Channel
  submitLabel: string
  onSubmit: (input: ChannelInput) => Promise<void>
  compact?: boolean
}

export function ChannelForm({ initial, submitLabel, onSubmit, compact }: Props) {
  const [name, setName] = useState(initial?.name ?? '')
  const [language, setLanguage] = useState<Language>(initial?.language ?? 'fr')
  const [audience, setAudience] = useState(initial?.settings.audience ?? '')
  const [tone, setTone] = useState(initial?.settings.tone ?? '')
  const [characters, setCharacters] = useState(initial?.settings.characters ?? '')
  const [rules, setRules] = useState(initial?.settings.rules ?? '')
  const [excluded, setExcluded] = useState((initial?.settings.excludedTopics ?? []).join(', '))
  const [writerId, setWriterId] = useState<string | null>(initial?.settings.writerId ?? null)
  const [nicheId, setNicheId] = useState<string | null>(initial?.settings.nicheId ?? null)
  const [trendsGeo, setTrendsGeo] = useState(initial?.settings.trendsGeo ?? '')
  const [hunterFolder, setHunterFolder] = useState(initial?.settings.hunterFolder ?? '')
  const [targetSeconds, setTargetSeconds] = useState(initial?.settings.targetSeconds ? String(initial.settings.targetSeconds) : '')
  const [images, setImages] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit({
        name,
        language,
        settings: {
          ...(initial?.settings ?? { skillId: null, styleId: null, voiceId: null }),
          writerId,
          nicheId,
          trendsGeo: trendsGeo.trim().toUpperCase() || null,
          hunterFolder: hunterFolder.trim() || null,
          targetSeconds: targetSeconds.trim() ? Math.min(120, Math.max(10, Math.round(Number(targetSeconds)))) || null : null,
          audience,
          tone,
          characters,
          rules,
          excludedTopics: excluded.split(',').map((s) => s.trim()).filter(Boolean)
        }
      })
    } catch (err) {
      setError(errorInfo(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom de la chaîne">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Histoires du soir" required maxLength={80} />
        </Field>
        <Field label="Langue des vidéos">
          <select aria-label="Langue des vidéos" className="rounded-[9px] border border-line bg-bg px-3 py-2 text-sm" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
            {Object.entries(LANGUAGES).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {!compact && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Public">
              <TextInput value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="Adultes qui aiment les contes" />
            </Field>
            <Field label="Ton">
              <TextInput value={tone} onChange={(e) => setTone(e.target.value)} placeholder="Doux, mystérieux" />
            </Field>
          </div>
          <Field label="Personnages récurrents">
            <TextArea value={characters} onChange={(e) => setCharacters(e.target.value)} />
          </Field>
          <Field label="Règles éditoriales">
            <TextArea value={rules} onChange={(e) => setRules(e.target.value)} />
          </Field>
          <Field label="Sujets exclus" hint="Séparés par des virgules.">
            <TextInput value={excluded} onChange={(e) => setExcluded(e.target.value)} />
          </Field>
          <Field label="Niche" hint="Codes narratifs de la niche (hooks, relances, pièges, rigueur des chiffres). Indépendant du scripteur, de la voix et du Skill.">
            <select aria-label="Niche" className="rounded-[9px] border border-line bg-bg px-3 py-2 text-sm" value={nicheId ?? ''} onChange={(e) => setNicheId(e.target.value || null)}>
              <option value="">Aucune (rétention générale)</option>
              {NICHES.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
            </select>
          </Field>
          <WriterSelect value={writerId} onChange={setWriterId} emptyLabel="Récit simple (par défaut)" onError={setError} manage />
          <Field label="Durée visée (secondes)" hint="Vide : celle du scripteur. TikTok ne paie (Creator Rewards) que les vidéos de plus d’une minute : vise 65 s si c’est ta plateforme principale. YouTube Shorts : jusqu’à 3 min.">
            <TextInput aria-label="Durée visée de la chaîne" type="number" min={10} max={120} value={targetSeconds} onChange={(e) => setTargetSeconds(e.target.value)} placeholder="45" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tendances Google (pays)" hint="Code pays à 2 lettres, par exemple FR. Vide : source coupée. Gratuit, sans compte.">
              <TextInput aria-label="Pays des tendances" value={trendsGeo} maxLength={2} onChange={(e) => setTrendsGeo(e.target.value)} placeholder="FR" />
            </Field>
            <Field label="Corpus Viral Hunter (vidéos concurrentes)" hint="Dossier contenant videos.json (module Viral Hunter). Vide : source coupée.">
              <TextInput aria-label="Dossier Viral Hunter" value={hunterFolder} onChange={(e) => setHunterFolder(e.target.value)} placeholder="…/shorts-studio/out/hunter" />
            </Field>
          </div>
          {initial && (
            <Field label="Images de la chaîne" hint="Mascotte, objets récurrents : PNG, JPEG ou WebP (12 au plus, 2 Mo chacune). Le nom du fichier décrit l’image, par exemple « mascotte-surprise.png ». Claude les utilise dans les pages de scène.">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={async () => {
                    try {
                      const r = await call('channels:imagesFolder', { id: initial.id })
                      setImages(r.images)
                      await call('app:openPath', { path: r.folder })
                    } catch (err) {
                      setError(errorInfo(err))
                    }
                  }}
                >
                  <FolderOpen size={16} aria-hidden /> Ouvrir le dossier d’images
                </Button>
                {images && <span className="text-xs text-muted">{images.length ? images.join(', ') : 'Aucune image pour l’instant.'}</span>}
              </div>
            </Field>
          )}
        </>
      )}
      <ErrorBox error={error} />
      <div>
        <Button type="submit" variant="primary" busy={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
