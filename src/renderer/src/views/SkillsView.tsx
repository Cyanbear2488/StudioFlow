import { useEffect, useState } from 'react'
import { Download, FileArchive, FolderOpen } from 'lucide-react'
import { SKILL_STATE_LABELS, type Skill } from '@shared/skills'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, Card, ErrorBox, PageTitle, StatusLine, TextInput } from '../components/ui'
import { SkillAnalysisPanel } from '../components/SkillAnalysisPanel'

export function SkillsView() {
  const [skills, setSkills] = useState<Skill[] | null>(null)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  useEffect(() => {
    call('skills:list').then(setSkills).catch((e) => setError(errorInfo(e)))
  }, [])

  const act = async (label: string, fn: () => Promise<Skill[] | Skill | null>) => {
    setBusy(label)
    setError(null)
    try {
      const r = await fn()
      if (Array.isArray(r)) setSkills(r)
      else if (r) setSkills(await call('skills:list'))
    } catch (e) {
      setError(errorInfo(e))
    } finally {
      setBusy(null)
    }
  }

  const importFolder = () =>
    act('folder', async () => {
      const path = await call('app:chooseDataDir')
      return path ? call('skills:import', { kind: 'folder', path }) : null
    })
  const importZip = () =>
    act('zip', async () => {
      const path = await call('app:chooseFile', { kind: 'zip' })
      return path ? call('skills:import', { kind: 'zip', path }) : null
    })

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <PageTitle title="Skills" subtitle="Import inspecté sans exécution. Chaque production épingle la version utilisée." />
      <Card>
        <h2 className="mb-3 text-xl font-semibold">Importer un Skill</h2>
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-80 flex-1">
            <TextInput value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://github.com/proprio/depot" aria-label="Adresse GitHub du Skill" />
          </div>
          <Button variant="primary" busy={busy === 'github'} disabled={!url.startsWith('https://github.com/')} onClick={() => act('github', () => call('skills:import', { kind: 'github', url: url.trim() }))}>
            <Download size={16} aria-hidden /> Importer depuis GitHub
          </Button>
          <Button busy={busy === 'zip'} onClick={importZip}>
            <FileArchive size={16} aria-hidden /> ZIP…
          </Button>
          <Button busy={busy === 'folder'} onClick={importFolder}>
            <FolderOpen size={16} aria-hidden /> Dossier…
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted">Chemins absolus, traversées, liens et archives de plus de 2 Go sont refusés. Aucun script n’est lancé à l’import.</p>
        <div className="mt-3">
          <ErrorBox error={error} />
        </div>
      </Card>
      {skills?.length === 0 && <p className="text-sm text-muted">Aucun Skill importé. Le style intégré « Essentiel » reste disponible.</p>}
      <ul className="flex flex-col gap-4" aria-label="Skills importés">
        {skills?.map((s) => (
          <li key={s.id}>
            <Card className={s.state === 'approved' ? 'border-accent/60' : ''}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {s.manifest.name} <span className="text-sm font-normal text-muted">· {SKILL_STATE_LABELS[s.state]}</span>
                  </p>
                  <p className="text-xs text-muted break-all">
                    {s.manifest.source} · révision {(s.manifest.revision ?? 'locale').slice(0, 12)} · empreinte {s.manifest.digest.slice(0, 12)} · {s.manifest.files} fichiers ·{' '}
                    {Math.round(s.manifest.bytes / 1e6)} Mo
                  </p>
                  <p className="mt-1 line-clamp-3 text-sm">{s.manifest.description}</p>
                </div>
                <div className="flex gap-2">
                  {s.state !== 'approved' && s.state !== 'blocked' && (
                    <Button onClick={() => act('def', () => call('skills:setDefault', { id: s.id }))}>Utiliser cette version</Button>
                  )}
                  <Button variant="ghost" onClick={() => act('block', () => call('skills:setBlocked', { id: s.id, blocked: s.state !== 'blocked' }))}>
                    {s.state === 'blocked' ? 'Débloquer' : 'Bloquer'}
                  </Button>
                </div>
              </div>
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <div>
                  <p className="text-sm font-medium">Chaîne complète du Skill : {s.readiness === 'ready' ? 'outils présents (non exécutée)' : 'configuration requise'}</p>
                  <p className="mb-1 text-xs text-muted">Aucun script n’est lancé à l’import. Avec le moteur « Skill complet », Claude Code exécute le Skill dans un atelier dédié, sur ton accord.</p>
                  <ul className="flex flex-col gap-1">
                    {s.requirements.map((r) => (
                      <li key={r.id}>
                        <StatusLine state={r.available ? 'ok' : 'warn'}>
                          <span className="text-sm">{r.label}</span>
                          {!r.available && <span className="block text-xs text-muted">{r.help}</span>}
                        </StatusLine>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="text-sm">
                  <p className="mb-1 font-medium">Contenu inspecté</p>
                  <p className="text-muted">
                    Scripts : {s.manifest.scripts.shell} shell, {s.manifest.scripts.python} Python, {s.manifest.scripts.node} JavaScript. Licences : {s.manifest.licenses.length}. Téléchargements annoncés : {s.manifest.downloads.length}.
                  </p>
                  <p className="mt-1 text-muted">
                    {s.manifest.styles.length} style(s) : {s.manifest.styles.slice(0, 8).map((st) => st.name).join(', ')}
                    {s.manifest.styles.length > 8 ? '…' : ''}
                  </p>
                </div>
              </div>
              <SkillAnalysisPanel skillId={s.id} />
            </Card>
          </li>
        ))}
      </ul>
    </div>
  )
}
