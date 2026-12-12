import { useCallback, useEffect, useRef, useState } from 'react'
import { RUN_STATE_LABELS, type AutopilotSettings, type AutopilotView } from '@shared/autopilot'
import type { ClaudeInfo } from '@shared/claude'
import type { Channel } from '@shared/contracts'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, Card, ErrorBox, Field, PageTitle, TextInput } from '../components/ui'
import { VoicePicker } from '../components/VoicePicker'

const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
const select = 'rounded-[9px] border border-line bg-bg px-3 py-2 text-sm'

const when = (iso: string, tz: string) =>
  new Date(iso).toLocaleString('fr-FR', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

/** Calendrier : créneaux de production de l'Autopilot, historique et coupure globale. La publication reste désactivée. */
export function CalendarView({ channel, onOpenVideo }: { channel: Channel; onOpenVideo: (id: string) => void }) {
  const [view, setView] = useState<AutopilotView | null>(null)
  const [draft, setDraft] = useState<AutopilotSettings | null>(null)
  const [enabled, setEnabled] = useState(false)
  const [timesText, setTimesText] = useState('')
  const [claude, setClaude] = useState<ClaudeInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  const apply = (v: AutopilotView) => {
    setView(v)
    setDraft(v.settings)
    setEnabled(v.enabled)
    setTimesText(v.settings.times.join(', '))
  }

  // Le formulaire n'est rempli qu'une fois : un rafraîchissement (créneau exécuté) n'écrase pas une saisie en cours.
  const initialized = useRef(false)
  const load = useCallback(async () => {
    try {
      const v = await call('autopilot:get', { channelId: channel.id })
      setView(v)
      if (!initialized.current) {
        initialized.current = true
        setDraft(v.settings)
        setEnabled(v.enabled)
        setTimesText(v.settings.times.join(', '))
      }
    } catch (e) {
      setError(errorInfo(e))
    }
  }, [channel.id])

  useEffect(() => {
    void load()
    call('claude:status').then(setClaude).catch(() => setClaude(null))
    return window.studioflow.on('autopilot:changed', ({ channelId }) => {
      if (channelId === channel.id) void load()
    })
  }, [channel.id, load])

  const save = async () => {
    if (!draft) return
    setBusy(true)
    setError(null)
    try {
      const times = timesText
        .split(/[,;\s]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (/^\d:\d\d$/.test(t) ? `0${t}` : t))
      apply(await call('autopilot:save', { channelId: channel.id, enabled, settings: { ...draft, times } }))
      setNotice(enabled ? 'Autopilot activé : les créneaux ci-dessous produiront des vidéos dans la bibliothèque, sans publication.' : 'Autopilot désactivé pour cette chaîne.')
    } catch (e) {
      setError(errorInfo(e))
    } finally {
      setBusy(false)
    }
  }

  const toggleGlobal = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = view?.globallyPaused ? await call('autopilot:resumeAll') : await call('autopilot:stopAll')
      setNotice(r.paused ? `Toute l’automatisation est coupée${r.stopped ? ` (${r.stopped} créneau(x) arrêté(s))` : ''}. Les vidéos déjà lancées continuent ; annule-les depuis Production si besoin.` : 'Automatisation réactivée. Les créneaux passés pendant la coupure ne sont pas rattrapés.')
      await load()
    } catch (e) {
      setError(errorInfo(e))
    } finally {
      setBusy(false)
    }
  }

  if (!view || !draft) return <p className="text-sm text-muted">Chargement…</p>
  const set = (patch: Partial<AutopilotSettings>) => setDraft({ ...draft, ...patch })

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageTitle title="Calendrier" subtitle={`Chaîne : ${channel.name} · fuseau ${view.timezone}`} />

      <Card className={view.globallyPaused ? 'border-warn/60' : ''}>
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex-1 text-sm" role="status" aria-label="État global">
            {view.globallyPaused ? 'Toute l’automatisation est coupée. Aucun créneau ne démarre.' : 'Automatisation globale active. Seules les chaînes où l’Autopilot est activé produisent seules.'}
          </p>
          <Button variant={view.globallyPaused ? 'primary' : 'secondary'} busy={busy} onClick={toggleGlobal}>
            {view.globallyPaused ? 'Réactiver l’automatisation' : 'Couper toute l’automatisation'}
          </Button>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Autopilot de production</h2>
        <p className="mt-1 text-sm text-muted">
          À chaque créneau, StudioFlow prend l’idée la mieux classée de l’écran Idées, fait écrire le texte par Claude, puis lance la production. La vidéo prête reste dans la bibliothèque : <strong>rien n’est publié</strong>. Un créneau manqué
          (PC éteint ou en veille) n’est rattrapé que dans le délai de grâce, jamais en masse.
        </p>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={draft.autoIdeas ?? false} onChange={(e) => set({ autoIdeas: e.target.checked })} />
          Demander trois idées à Claude quand la réserve est vide (consomme du quota)
        </label>
        <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.expressiveVoice ?? false} onChange={e => set({ expressiveVoice: e.target.checked })} />Émotions automatiques · Eleven v3 (balises comprises dans le budget)</label>
        {claude && !claude.unattendedEnabled && (
          <p className="mt-2 text-sm text-warn">
            Le lancement automatique de Claude est désactivé (Réglages › Claude) : chaque créneau s’arrêtera sur « Action requise » sans rien produire.
          </p>
        )}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Cadence">
            <select aria-label="Cadence" className={select} value={draft.cadence} onChange={(e) => set({ cadence: e.target.value as AutopilotSettings['cadence'] })}>
              <option value="daily">Tous les jours</option>
              <option value="weekdays">Du lundi au vendredi</option>
              <option value="weekly">Une fois par semaine</option>
            </select>
          </Field>
          {draft.cadence === 'weekly' && (
            <Field label="Jour">
              <select aria-label="Jour" className={select} value={draft.weekday} onChange={(e) => set({ weekday: Number(e.target.value) })}>
                {WEEKDAYS.map((d, i) => (
                  <option key={d} value={i + 1}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Heures (HH:MM, 4 au plus)" hint={`Heure locale de la chaîne (${view.timezone}).`}>
            <TextInput aria-label="Heures" value={timesText} onChange={(e) => setTimesText(e.target.value)} placeholder="18:00, 08:30" />
          </Field>
          <Field label="Délai de grâce (minutes)" hint="Au-delà, un créneau manqué est sauté.">
            <TextInput aria-label="Délai de grâce" type="number" min={5} max={240} value={draft.graceMinutes} onChange={(e) => set({ graceMinutes: Number(e.target.value) })} />
          </Field>
          <Field label="Tentatives par créneau" hint="Si Claude ou le réseau échoue ; 10 min entre deux essais.">
            <TextInput aria-label="Tentatives par créneau" type="number" min={1} max={3} value={draft.maxAttempts} onChange={(e) => set({ maxAttempts: Number(e.target.value) })} />
          </Field>
          <Field label="Durée visée (secondes)">
            <TextInput aria-label="Durée visée" type="number" min={15} max={90} value={draft.targetSeconds} onChange={(e) => set({ targetSeconds: Number(e.target.value) })} />
          </Field>
        </div>
        <div className="mt-4">
          <VoicePicker
            value={{ mode: draft.voiceMode, voiceId: draft.voiceId, voiceName: draft.voiceName }}
            onChange={(v) => set({ voiceMode: v.mode, voiceId: v.voiceId, voiceName: v.voiceName })}
          />
        </div>
        {draft.voiceMode === 'elevenlabs' && (
          <div className="mt-3 max-w-sm">
            <Field label="Budget mensuel ElevenLabs de l’Autopilot (caractères)" hint={`Engagé ce mois-ci : ${view.budgetUsed}. Au-delà, le créneau est suspendu : aucune synthèse payante sans budget.`}>
              <TextInput aria-label="Budget mensuel" type="number" min={0} value={draft.monthlyCharacterBudget} onChange={(e) => set({ monthlyCharacterBudget: Number(e.target.value) })} />
            </Field>
          </div>
        )}
        <label className="mt-4 flex items-start gap-2 text-sm">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="mt-1" />
          <span>
            J’active l’Autopilot pour « {channel.name} ». Je sais qu’il utilise mon forfait Claude à chaque créneau
            {draft.voiceMode === 'elevenlabs' ? ` et jusqu’à ${draft.monthlyCharacterBudget} caractères ElevenLabs par mois` : ''}, sans rien publier.
          </span>
        </label>
        <div className="mt-3 flex items-center gap-3">
          <Button variant="primary" busy={busy} onClick={save}>
            Enregistrer
          </Button>
          <span className="text-sm text-muted" aria-label="État de l’Autopilot">
            {view.enabled ? 'Activé' : 'Désactivé'}
          </span>
        </div>
        {notice && (
          <p className="mt-3 text-sm text-muted" role="status">
            {notice}
          </p>
        )}
      </Card>
      <ErrorBox error={error} />

      <Card>
        <h2 className="text-lg font-semibold">Prochains créneaux</h2>
        {!view.enabled ? (
          <p className="mt-1 text-sm text-muted">Autopilot désactivé : aucun créneau prévu.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1 text-sm" aria-label="Prochains créneaux">
            {view.nextSlots.map((s) => (
              <li key={s.local}>
                <span className="font-medium">Production</span> · {when(s.at, view.timezone)}
                {view.globallyPaused ? ' · suspendu (coupure globale)' : ''}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted">Publication : désactivée. Aucun compte n’est connecté ; une vidéo prête reste dans la bibliothèque et dans son dossier d’export.</p>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Historique</h2>
        {view.runs.length === 0 ? (
          <p className="mt-1 text-sm text-muted">Aucun créneau exécuté pour l’instant.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-3 text-sm" aria-label="Historique de l’Autopilot">
            {view.runs.map((r) => (
              <li key={r.id} data-state={r.state} className="border-b border-line pb-2 last:border-0">
                <p>
                  <span className="font-medium">{r.slotLocal}</span> · {RUN_STATE_LABELS[r.state]}
                  {r.attempts > 1 ? ` · ${r.attempts} tentatives` : ''}
                </p>
                <p className="text-muted">{r.message}</p>
                {r.videoId && (
                  <Button className="mt-1" onClick={() => onOpenVideo(r.videoId!)}>
                    Ouvrir la vidéo
                  </Button>
                )}
                {['waiting_user', 'failed', 'stopped', 'missed'].includes(r.state) && (
                  <Button className="mt-1" variant="ghost" onClick={() => call('autopilot:retryRun', { channelId: channel.id, runId: r.id }).then(setView).catch((e) => setError(errorInfo(e)))}>
                    Relancer ce créneau
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
