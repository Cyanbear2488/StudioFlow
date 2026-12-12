import { useEffect, useState, type FormEvent } from 'react'
import { PLATFORMS, type Platform, type VideoPerformance } from '@shared/analytics'
import type { EditorialMemory } from '@shared/memory'
import type { PublishStatus } from '@shared/publication'
import { ANALYTICS_RULES } from '@shared/recipe'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, Card, ErrorBox, Field, TextInput } from './ui'

const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')))

/** Performances saisies par le propriétaire (aucune plateforme connectée) et mémoire éditoriale de la chaîne. */
export function PerformancePanel({ channelId }: { channelId: string }) {
  const [data, setData] = useState<{ videos: VideoPerformance[]; memory: EditorialMemory } | null>(null)
  const [videoId, setVideoId] = useState('')
  const [platform, setPlatform] = useState<Platform>('youtube')
  const empty = { url: '', views: '', retention3s: '', avgViewPercent: '', viewedPercent: '', shares: '', subscribersGained: '' }
  const [form, setForm] = useState(empty)
  const [publish, setPublish] = useState<PublishStatus[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppErrorInfo | null>(null)
  const load = () => call('analytics:performances', { channelId }).then(setData).catch((e) => setError(errorInfo(e)))
  useEffect(() => {
    void load()
  }, [channelId])
  useEffect(() => {
    call('publish:status', null).then(setPublish).catch(() => setPublish([]))
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await call('analytics:record', { videoId, platform, url: form.url.trim() || null, views: num(form.views), retention3s: num(form.retention3s), subscribersGained: num(form.subscribersGained), avgViewPercent: num(form.avgViewPercent), viewedPercent: num(form.viewedPercent), shares: num(form.shares) })
      setForm(empty)
      await load()
    } catch (err) {
      setError(errorInfo(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <h2 className="text-lg font-semibold">Performances et mémoire de la chaîne</h2>
      <p className="mt-1 text-xs text-muted">Relève les chiffres dans l’app de chaque plateforme (48 h après publication). Ils nourrissent la mémoire éditoriale que le scénariste lit avant d’écrire.</p>
      <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-3" aria-label="Saisir des performances">
        <Field label="Vidéo">
          <select aria-label="Vidéo mesurée" required className="rounded-[9px] border border-line bg-bg px-3 py-2 text-sm" value={videoId} onChange={(e) => setVideoId(e.target.value)}>
            <option value="">Choisir…</option>
            {data?.videos.map((v) => <option key={v.videoId} value={v.videoId}>{v.title}</option>)}
          </select>
        </Field>
        <Field label="Plateforme">
          <select aria-label="Plateforme" className="rounded-[9px] border border-line bg-bg px-3 py-2 text-sm" value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}>
            {Object.entries(PLATFORMS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        <Field label="Lien de la publication"><TextInput type="url" placeholder="https://…" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} /></Field>
        <Field label="Vues"><TextInput inputMode="numeric" value={form.views} onChange={(e) => setForm({ ...form, views: e.target.value })} /></Field>
        <Field label="Restés à 3 s (%)"><TextInput inputMode="decimal" value={form.retention3s} onChange={(e) => setForm({ ...form, retention3s: e.target.value })} /></Field>
        <Field label="Durée moyenne regardée (%)"><TextInput inputMode="decimal" value={form.avgViewPercent} onChange={(e) => setForm({ ...form, avgViewPercent: e.target.value })} /></Field>
        <Field label="Regardées vs balayées (% regardées)"><TextInput inputMode="decimal" value={form.viewedPercent} onChange={(e) => setForm({ ...form, viewedPercent: e.target.value })} /></Field>
        <Field label="Partages"><TextInput inputMode="numeric" value={form.shares} onChange={(e) => setForm({ ...form, shares: e.target.value })} /></Field>
        <Field label="Abonnés gagnés"><TextInput inputMode="numeric" value={form.subscribersGained} onChange={(e) => setForm({ ...form, subscribersGained: e.target.value })} /></Field>
        <div className="sm:col-span-3"><Button type="submit" busy={busy} disabled={!videoId}>Noter la publication / la mesure</Button></div>
      </form>
      <ErrorBox error={error} />
      {data && (
        <>
          <ul className="mt-4 flex flex-col gap-1 text-sm" aria-label="Performances par vidéo">
            {data.videos.filter((v) => v.latest.length).map((v) => (
              <li key={v.videoId} className="flex justify-between gap-4 border-b border-line py-1 last:border-0">
                <span className="truncate">{v.title} <span className="text-xs text-muted">· {v.niche ?? 'sans niche'} · {v.skill ?? 'sans Skill'}{v.criticMean !== null ? ` · critique ${v.criticMean}/10` : ''}</span></span>
                <span>{v.retention !== null ? `rétention ${v.retention} %` : 'rétention inconnue'} · {v.latest.map((m) => `${PLATFORMS[m.platform]} ${m.views ?? '?'} vues`).join(' · ')}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 text-sm" data-testid="editorial-memory">
            <p className="font-medium">Mémoire éditoriale ({data.memory.measured} vidéo(s) mesurée(s))</p>
            {data.memory.winners.length ? <p className="text-xs">Hooks qui retiennent : {data.memory.winners.map((w) => `« ${w.hook} » (${w.retention} %)`).join(' · ')}</p> : <p className="text-xs text-muted">Pas encore de mesure : le scénariste évite seulement les sujets et hooks déjà traités.</p>}
            {data.memory.report.length > 0 ? (
              <ul className="mt-2 text-xs" aria-label="Rapport de performance">
                {data.memory.report.slice(0, 8).map((g) => <li key={`${g.dimension}:${g.value}`}>{g.dimension} « {g.value} » : {g.metric === 'ouverture' ? 'restés à 3 s' : 'temps regardé'} {g.retention} % en moyenne sur {g.videos} vidéos</li>)}
              </ul>
            ) : (
              <p className="mt-1 text-xs text-muted">Rapport comparatif : il faut 3 vidéos de 100 vues ou plus dans un même groupe (niche, Skill, scripteur ou type de hook).</p>
            )}
            {data.memory.tooEarly > 0 && <p className="text-xs text-muted">{data.memory.tooEarly} vidéo(s) sous 100 vues (ou vues non relevées) : pas encore jugées.</p>}
            <ul className="mt-2 list-disc pl-5 text-xs text-muted" aria-label="Règles de lecture">
              {ANALYTICS_RULES.map((r) => <li key={r}>{r}</li>)}
            </ul>
            {data.memory.recurringIssues.length > 0 && <p className="text-xs">Reproches fréquents du critique : {data.memory.recurringIssues.map((r) => `${r.issue} (${r.count})`).join(' · ')}</p>}
          </div>
        </>
      )}
      {publish.length > 0 && (
        <div className="mt-4 text-sm" data-testid="publish-status">
          <p className="font-medium">Publication automatique</p>
          <p className="text-xs text-muted">Chaque export contient un dossier publication/ avec titre, légende et hashtags par plateforme, à copier à la main. Rien n’est envoyé sans compte branché ni ton accord.</p>
          <ul className="mt-1 flex flex-col gap-1 text-xs">
            {publish.map((p) => (
              <li key={p.platform}>
                <span className="font-medium">{p.label}</span> : {p.connected ? 'connecté' : 'non connecté'}{!p.connected && ` · il faut : ${p.needs.join(' ; ')}`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}
