import { useEffect, useState } from 'react'
import type { Channel } from '@shared/contracts'
import { VIDEO_STATUS_LABELS, type VideoStatus } from '@shared/production'
import type { AppErrorInfo } from '@shared/result'
import { AUDIENCE_METRICS, type ChannelStats } from '@shared/stats'
import { call, errorInfo } from '../api'
import { Card, ErrorBox, PageTitle } from '../components/ui'
import { PerformancePanel } from '../components/PerformancePanel'

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '—')

/** Statistiques : production réelle mesurée localement ; audience « indisponible » sans compte connecté. */
export function StatsView({ channel }: { channel: Channel }) {
  const [stats, setStats] = useState<ChannelStats | null>(null)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  useEffect(() => {
    call('stats:channel', { channelId: channel.id })
      .then(setStats)
      .catch((e) => setError(errorInfo(e)))
  }, [channel.id])

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageTitle title="Statistiques" subtitle={`Chaîne : ${channel.name}${stats ? ` · calculées le ${new Date(stats.computedAt).toLocaleString('fr-FR')}` : ''}`} />
      <ErrorBox error={error} />

      <Card>
        <h2 className="text-lg font-semibold">Audience</h2>
        <ul className="mt-2 flex flex-col gap-1 text-sm" aria-label="Mesures d’audience">
          {AUDIENCE_METRICS.map((m) => (
            <li key={m} className="flex justify-between gap-4 border-b border-line py-1 last:border-0">
              <span>{m}</span>
              <span className="text-muted">indisponible</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">
          Ces mesures viennent des plateformes. Aucune n’est connectée et la publication est désactivée : rien n’est collecté ni estimé. Une recommandation automatique demandera au moins six vidéos publiées depuis 48 heures.
        </p>
      </Card>

      <PerformancePanel channelId={channel.id} />

      {stats === null ? (
        <p className="text-sm text-muted">Chargement…</p>
      ) : (
        <>
          <Card>
            <h2 className="text-lg font-semibold">Production (mesurée sur ce PC)</h2>
            <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4" aria-label="Production">
              <dt className="text-muted">Versions</dt>
              <dd>{stats.videos}</dd>
              <dt className="text-muted">Prêtes</dt>
              <dd>{stats.byStatus.ready ?? 0}</dd>
              <dt className="text-muted">Première</dt>
              <dd>{date(stats.firstVideoAt)}</dd>
              <dt className="text-muted">Dernière</dt>
              <dd>{date(stats.lastVideoAt)}</dd>
            </dl>
            {stats.videos > 0 && (
              <p className="mt-2 text-sm">
                {Object.entries(stats.byStatus)
                  .map(([s, n]) => `${VIDEO_STATUS_LABELS[s as VideoStatus] ?? s} : ${n}`)
                  .join(' · ')}
              </p>
            )}
          </Card>
          <Card>
            <h2 className="text-lg font-semibold">Par style</h2>
            {stats.byStyle.length === 0 ? (
              <p className="mt-1 text-sm text-muted">Aucune vidéo.</p>
            ) : (
              <table className="mt-2 w-full text-sm" aria-label="Résultats de production par style">
                <thead className="text-left text-muted">
                  <tr>
                    <th className="font-normal">Style</th>
                    <th className="font-normal">Versions</th>
                    <th className="font-normal">Prêtes</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.byStyle.map((s) => (
                    <tr key={s.style}>
                      <td>{s.style}</td>
                      <td>{s.total}</td>
                      <td>{s.ready}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          <Card>
            <h2 className="text-lg font-semibold">Voix et coûts connus</h2>
            <p className="mt-1 text-sm">
              Test muet : {stats.byVoice.silent} · ElevenLabs : {stats.byVoice.elevenlabs}
            </p>
            <p className="mt-1 text-sm">
              Caractères ElevenLabs facturés : <strong>{stats.elevenlabsCharacters.thisMonth}</strong> ce mois-ci (UTC), {stats.elevenlabsCharacters.total} au total. Une narration réutilisée n’est pas comptée.
            </p>
            <p className="mt-1 text-xs text-muted">L’usage du forfait Claude n’est pas mesuré par StudioFlow (aucun compteur fourni par Claude Code).</p>
          </Card>
        </>
      )}
    </div>
  )
}
