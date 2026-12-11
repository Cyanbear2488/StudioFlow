import { emotions, expressive, suggestTone, cleanSpeech } from '@shared/emotions'
import { useState, type FormEvent } from 'react'
import type { Channel, Idea } from '@shared/contracts'
import { ENGINE_LABELS, resolveEngine, splitScript, type Engine, type Video } from '@shared/production'
import { alignShots, BEAT_LABELS, billableCharacters, type Shot, type WriterExtras } from '@shared/writers'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, Card, ErrorBox, Field, PageTitle, TextArea, TextInput } from '../components/ui'
import { VoicePicker, type VoiceChoice } from '../components/VoicePicker'
import { ClaudeWriter, type SkillChoice } from '../components/ClaudeWriter'
import { IdeaSuggestions } from '../components/IdeaSuggestions'

const ENGINE_HINTS: Record<Engine, string> = {
  essentiel: 'Page simple intégrée : aucun Claude, aucune dépendance.',
  'page-claude': 'Claude écrit une page animée d’après le style du Skill ou le guide visuel du scripteur (vérifié avant la voix).',
  'scene-3d': 'Décors, personnages et actions en 3D propres à cette histoire. Chrome ou Edge requis ; vérifié avant la voix.',
  guide: 'Après la voix, produis le MP4 muet avec ton Skill puis relance Scènes. StudioFlow vérifie et assemble.',
  natif: 'Pas encore disponible.'
}

export function NewVideoView({
  channel,
  onStarted,
  fromIdea = null,
  template = null
}: {
  channel: Channel
  onStarted: (videoId: string) => void
  fromIdea?: Idea | null
  /** « Dupliquer » depuis la bibliothèque : texte et réglages repris, lancement soumis aux mêmes accords. */
  template?: Video | null
}) {
  const [topic, setTopic] = useState(fromIdea?.topic ?? '')
  /** L'idée choisie dans l'écran Idées est réutilisée telle quelle, sans doublon. */
  const sameIdea = fromIdea !== null && topic.trim() === fromIdea.topic
  const [title, setTitle] = useState(template ? `${template.title} (copie)`.slice(0, 120) : '')
  const [scriptText, setScriptText] = useState(template ? template.script.join('\n') : '')
  const [voice, setVoice] = useState<VoiceChoice>(
    template ? { mode: template.settings.voiceMode, voiceId: template.settings.voiceId, voiceName: template.settings.voiceName ?? null } : { mode: 'silent', voiceId: null, voiceName: null }
  )
  const [approved, setApproved] = useState(false)
  const [engineChoice, setEngineChoice] = useState<Engine | null>(template ? resolveEngine(template.settings) : null)
  const [skill, setSkill] = useState<SkillChoice>({ skillId: template?.settings.skillId ?? null, styleId: template?.settings.skillStyleId ?? null })
  const [writerChoice, setWriterChoice] = useState<string | null>(template?.settings.writerId ?? null)
  /** Découpage du scripteur pour le texte écrit par Claude (conservé pour les phrases non modifiées). */
  const [written, setWritten] = useState<{ writerId: string | null; shots: (Shot | null)[] | null; extras: WriterExtras | null }>({
    writerId: template?.settings.writerId ?? null,
    shots: template?.settings.shots ?? null,
    extras: template?.settings.extras ?? null
  })
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  // Moteurs proposés : la page animée et le fichier guidé exigent un Skill (ou un guide visuel de scripteur pour la page).
  const engineOptions: Engine[] = skill.skillId ? ['page-claude', 'guide', 'scene-3d', 'essentiel'] : ['scene-3d', 'page-claude', 'essentiel']
  const engine: Engine = engineChoice && engineOptions.includes(engineChoice) ? engineChoice : engineOptions[0]!
  const sentences = splitScript(scriptText)
  const shots = written.shots ? alignShots(sentences, written.shots) : null
  const chars = billableCharacters(sentences)
  const tagged = expressive(sentences)
  const billable = voice.mode === 'elevenlabs'

  const saveIdea = async () => {
    setError(null)
    try {
      const idea = await call('ideas:create', { channelId: channel.id, topic })
      setNotice(`Brouillon enregistré : « ${idea.topic} »${idea.alreadyCovered ? ' — une idée identique existe déjà dans cette chaîne.' : ''}`)
      return idea
    } catch (e) {
      setError(errorInfo(e))
      return null
    }
  }

  const start = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const idea = sameIdea ? fromIdea : topic.trim().length >= 3 ? await call('ideas:create', { channelId: channel.id, topic }) : null
      const video = await call('videos:create', {
        channelId: channel.id,
        ideaId: idea?.id ?? null,
        title: title.trim() || topic.trim(),
        script: sentences,
        settings: {
          engine,
          voiceMode: voice.mode,
          voiceId: voice.voiceId,
          voiceName: voice.voiceName,
          skillId: skill.skillId,
          skillStyleId: skill.styleId,
          writerId: written.writerId,
          shots: shots && shots.some(Boolean) ? shots : null,
          extras: written.extras
        },
        approvedCharacters: billable && approved ? chars : undefined
      })
      onStarted(video.id)
    } catch (err) {
      setError(errorInfo(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageTitle title="Nouvelle vidéo" subtitle={`Chaîne : ${channel.name} · ${ENGINE_LABELS[engine]}${skill.skillId ? ` · ${skill.styleId ?? 'Skill sélectionné'}` : ''}`} />
      <form onSubmit={start} className="flex flex-col gap-6">
        <Card>
          <div className="flex flex-col gap-4">
            <Field label="Que veux-tu créer ?" hint="Une phrase suffit. L’idée est enregistrée dans cette chaîne uniquement.">
              <TextArea value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Une ville où chaque mensonge change la couleur du ciel" maxLength={500} />
            </Field>
            <div>
              <Button type="button" onClick={saveIdea} disabled={topic.trim().length < 3 || sameIdea}>
                Enregistrer le brouillon
              </Button>
            </div>
            <IdeaSuggestions channelId={channel.id} hint={topic} onPick={setTopic} />
            {notice && (
              <p role="status" className="text-sm text-success">
                {notice}
              </p>
            )}
          </div>
        </Card>
        <Card>
          <div className="flex flex-col gap-4">
            <ClaudeWriter
              channelId={channel.id}
              idea={topic}
              choice={skill}
              onChoice={setSkill}
              writerId={writerChoice}
              onWriter={setWriterChoice}
              onScript={(r, usedWriter) => {
                setTitle(r.title)
                setApproved(false)
                setScriptText(r.sentences.join('\n'))
                setWritten({ writerId: usedWriter, shots: r.shots, extras: r.extras })
              }}
            />
            <Field label="Titre de la vidéo">
              <TextInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Le ciel des menteurs" maxLength={120} />
            </Field>
            <Field
              label="Texte de la narration"
              hint={`Une phrase par ligne. ${sentences.length} phrase(s), ${chars} caractères.`}
            >
              <TextArea value={scriptText} onChange={(e) => { setApproved(false); setScriptText(e.target.value) }} rows={8} placeholder={'Dans la ville de Lumen, le ciel ne ment jamais.\nChaque mensonge le teinte d’une couleur nouvelle.'} />
            </Field>
            {sentences.length > 0 && <details className="rounded-xl border border-line p-3 text-sm">
              <summary className="cursor-pointer">Direction de voix · {expressive(sentences) ? 'Eleven v3' : 'Émotions par phrase'}</summary>
              <p className="my-2 text-xs text-muted">Les balises comptent dans la demande vocale et sont masquées dans les sous-titres. Le résultat varie selon la voix.</p>
              <Button onClick={() => { setApproved(false); setScriptText(sentences.map(suggestTone).join('\n')) }}>Suggérer des émotions</Button>
              {sentences.map((line, i) => <label key={i} className="my-2 flex items-center gap-3">
                <select aria-label={'Émotion phrase ' + (i+1)} className="rounded bg-bg p-2" value={Object.keys(emotions).find(k => line.includes('['+k+']')) ?? ''}
                  onChange={e => { setApproved(false); setScriptText(sentences.map((s,j) => i === j ? (e.target.value ? '['+e.target.value+'] ' : '') + cleanSpeech(s) : s).join('\n')) }}>
                  <option value="">Naturel</option>
                  {Object.entries(emotions).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
                </select><span>{cleanSpeech(line)}</span>
              </label>)}
            </details>}
            <Field label="Moteur de rendu des scènes" hint={ENGINE_HINTS[engine]}>
              <select aria-label="Moteur de rendu" data-testid="engine-select" className="w-full rounded-[9px] border border-line bg-bg p-2 text-sm" value={engine} onChange={(e) => setEngineChoice(e.target.value as Engine)}>
                {engineOptions.map((id) => <option key={id} value={id}>{ENGINE_LABELS[id]}</option>)}
              </select>
            </Field>
            {shots && shots.some(Boolean) && (
              <details className="rounded-[9px] border border-line bg-bg p-3 text-sm" data-testid="script-breakdown">
                <summary className="cursor-pointer font-medium">Découpage du scripteur ({shots.filter(Boolean).length} phrase(s))</summary>
                <ol className="mt-2 flex flex-col gap-2">
                  {sentences.map((t, i) => (
                    <li key={i} className="text-xs">
                      <span className="font-semibold">{shots[i] ? BEAT_LABELS[shots[i].beat] : 'Modifiée'}</span> · {cleanSpeech(t)}
                      {shots[i]?.visual && <span className="block text-muted">À l’écran : {shots[i].visual}</span>}
                    </li>
                  ))}
                </ol>
                {written.extras?.hooks.length ? (
                  <p className="mt-2 text-xs">
                    <span className="font-semibold">Hooks à tester :</span> {written.extras.hooks.join(' · ')}
                  </p>
                ) : null}
                {written.extras?.factNotes.length ? (
                  <p className="mt-2 text-xs text-warn">
                    <span className="font-semibold">Chiffres à vérifier :</span> {written.extras.factNotes.join(' · ')}
                  </p>
                ) : null}
              </details>
            )}
            <VoicePicker value={voice} onChange={(v) => { setVoice(v); setApproved(false) }} />
            {billable && (
              <label className="flex items-start gap-2 rounded-[9px] border border-warn/40 bg-warn/10 p-3 text-sm">
                <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} className="mt-1" />
                <span>
                  J’accepte une synthèse ElevenLabs {tagged ? 'Eleven v3 avec émotions (balises comprises)' : 'Multilingual v2'} facturée sur mon compte : <strong>{chars} caractères</strong> (coût connu, débité de mon quota). Une narration identique déjà produite sera réutilisée sans nouveau coût.
                </span>
              </label>
            )}
          </div>
        </Card>
        <ErrorBox error={error} />
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            variant="primary"
            busy={busy}
            disabled={sentences.length === 0 || !(title.trim() || topic.trim()) || (billable && (!approved || !voice.voiceId))}
          >
            Lancer le brouillon vidéo
          </Button>
          <span className="text-xs text-muted">Export local uniquement. Rien n’est publié.</span>
        </div>
      </form>
    </div>
  )
}
