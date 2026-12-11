import { useEffect, useState } from 'react'
import { AGENTS, type AgentDefinition, type AgentJournalEntry, type VideoAgentReport } from '@shared/agents'
import type { Channel } from '@shared/contracts'
import { JOB_STATE_LABELS, STEP_LABELS, VIDEO_STATUS_LABELS, type JobState, type VideoStatus } from '@shared/production'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, Card, ErrorBox, PageTitle } from '../components/ui'

const KIND_LABELS: Record<AgentJournalEntry['kind'], string> = {
  deliverable: 'Livrable',
  correction: 'Correction automatique',
  decision: 'Décision demandée',
  failure: 'Échec'
}

const ANALYSIS = ['Radar', 'Hook', 'Trend', 'Analyst', 'Strategist']

/** État d'un rôle pour une version : le pire état parmi ses étapes, sinon celui de la vidéo (Director). */
function roleState(agent: AgentDefinition, report: VideoAgentReport | null): string {
  if (!agent.active) return 'Inactif'
  if (!report) return 'Aucune vidéo'
  if (agent.role === 'director') return VIDEO_STATUS_LABELS[report.status as VideoStatus] ?? report.status
  const states = report.steps.filter((s) => agent.steps.includes(s.step)).map((s) => s.state)
  const order: JobState[] = ['failed', 'waiting_user', 'waiting_quota', 'running', 'paused', 'queued', 'cancelled', 'completed']
  const worst = order.find((o) => states.includes(o))
  return worst ? JOB_STATE_LABELS[worst] : '—'
}

const time = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })

/** Missions, états, livrables, décisions et corrections, lus depuis le journal de chaque version. */
export function AgentsView({ channel, onOpenVideo }: { channel: Channel; onOpenVideo: (id: string) => void }) {
  const [reports, setReports] = useState<VideoAgentReport[] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  useEffect(() => {
    setReports(null)
    call('agents:reports', { channelId: channel.id })
      .then((r) => {
        setReports(r)
        setSelected(r[0]?.videoId ?? null)
      })
      .catch((e) => setError(errorInfo(e)))
  }, [channel.id])

  const report = reports?.find((r) => r.videoId === selected) ?? null

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <PageTitle title="Agents" subtitle={`Chaîne : ${channel.name} · rôles décrits dans AGENTS.md, un seul appel Claude à la fois`} />
      <ErrorBox error={error} />
      {reports === null ? (
        <p className="text-sm text-muted">Chargement…</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            Vidéo
            <select
              aria-label="Vidéo examinée"
              value={selected ?? ''}
              onChange={(e) => setSelected(e.target.value)}
              className="rounded-[9px] border border-line bg-bg px-3 py-2 text-sm"
              disabled={reports.length === 0}
            >
              {reports.length === 0 && <option value="">Aucune vidéo dans cette chaîne</option>}
              {reports.map((r) => (
                <option key={r.videoId} value={r.videoId}>
                  {r.title} · v{r.version} · {VIDEO_STATUS_LABELS[r.status as VideoStatus] ?? r.status}
                </option>
              ))}
            </select>
          </label>
          {report && <Button onClick={() => onOpenVideo(report.videoId)}>Ouvrir la production</Button>}
        </div>
      )}

      <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]" aria-label="Rôles">
        {AGENTS.map((agent) => {
          const entries = report?.entries.filter((e) => e.role === agent.role) ?? []
          const deliverables = entries.filter((e) => e.kind === 'deliverable')
          const decisions = entries.filter((e) => e.kind !== 'deliverable')
          return (
            <li key={agent.role} data-role={agent.role}>
              <Card className={`h-full ${agent.active ? '' : 'opacity-70'}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-lg font-semibold">{agent.name}</h2>
                  <span className="text-xs text-muted" data-testid="role-state">
                    {roleState(agent, report)}
                  </span>
                </div>
                <p className="mt-1 text-sm">{agent.mission}</p>
                <p className="mt-1 text-xs text-muted">Assuré par : {agent.performedBy}</p>
                {agent.role === 'director' && report && (
                  <ol className="mt-3 flex flex-wrap gap-1 text-xs" aria-label="Plan des étapes">
                    {report.steps.map((s) => (
                      <li key={s.step} className="rounded-[6px] border border-line px-2 py-0.5">
                        {STEP_LABELS[s.step]} · {JOB_STATE_LABELS[s.state]}
                      </li>
                    ))}
                  </ol>
                )}
                {deliverables.length > 0 && (
                  <div className="mt-3">
                    <h3 className="text-sm font-medium">Livrables</h3>
                    <ul className="mt-1 flex flex-col gap-1 text-xs">
                      {deliverables.map((e, i) => (
                        <li key={i}>
                          <span className="text-muted">
                            {time(e.at)} · {e.step ? STEP_LABELS[e.step] : ''}
                            {e.reused ? ' · réutilisé' : ''}
                            {e.knownCost ? ` · coût connu : ${e.knownCost.units} ${e.knownCost.unit} (${e.knownCost.provider})` : ''}
                          </span>
                          <span className="block break-words">{e.summary}</span>
                          {e.files.length > 0 && <span className="block text-muted">{e.files.length} fichier(s)</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {decisions.length > 0 && (
                  <div className="mt-3">
                    <h3 className="text-sm font-medium">Décisions et corrections</h3>
                    <ul className="mt-1 flex flex-col gap-1 text-xs" aria-label={`Décisions ${agent.name}`}>
                      {decisions.map((e, i) => (
                        <li key={i} data-kind={e.kind}>
                          <span className={e.kind === 'failure' ? 'text-danger' : 'text-warn'}>
                            {KIND_LABELS[e.kind]} · {time(e.at)}
                          </span>
                          <span className="block break-words">{e.summary}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {agent.active && report && entries.length === 0 && agent.role !== 'director' && (
                  <p className="mt-3 text-xs text-muted">Aucun rapport enregistré pour cette version (vidéo antérieure au journal ou étape pas encore faite).</p>
                )}
              </Card>
            </li>
          )
        })}
      </ul>

      <Card>
        <h2 className="text-lg font-semibold">Analyse par chaîne</h2>
        <p className="mt-1 text-sm">
          {ANALYSIS.join(', ')} : <strong>indisponibles</strong>. Aucune statistique n’est accessible, car la publication est désactivée et aucun compte n’est connecté.
          Rien n’est estimé à partir de données absentes.
        </p>
      </Card>
    </div>
  )
}
