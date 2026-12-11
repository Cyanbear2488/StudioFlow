import { useState, type FormEvent } from 'react'
import type { Channel, Idea } from '@shared/contracts'
import { joinedText, splitScript, type Video } from '@shared/production'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from '../api'
import { Button, Card, ErrorBox, Field, PageTitle, TextArea, TextInput } from '../components/ui'
import { VoicePicker, type VoiceChoice } from '../components/VoicePicker'
import { ClaudeWriter, type SkillChoice } from '../components/ClaudeWriter'
import { IdeaSuggestions } from '../components/IdeaSuggestions'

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
  const [skill, setSkill] = useState<SkillChoice>({ skillId: template?.settings.skillId ?? null, styleId: template?.settings.skillStyleId ?? null })
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<AppErrorInfo | null>(null)

  const sentences = splitScript(scriptText)
  const chars = joinedText(sentences).length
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
        settings: { voiceMode: voice.mode, voiceId: voice.voiceId, voiceName: voice.voiceName, skillId: skill.skillId, skillStyleId: skill.styleId },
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
      <PageTitle title="Nouvelle vidéo" subtitle={`Chaîne : ${channel.name} · style Essentiel (intégré)`} />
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
              onScript={(t, s) => {
                setTitle(t)
                setScriptText(s.join('\n'))
              }}
            />
            <Field label="Titre de la vidéo">
              <TextInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Le ciel des menteurs" maxLength={120} />
            </Field>
            <Field
              label="Texte de la narration"
              hint={`Une phrase par ligne. ${sentences.length} phrase(s), ${chars} caractères.`}
            >
              <TextArea value={scriptText} onChange={(e) => setScriptText(e.target.value)} rows={8} placeholder={'Dans la ville de Lumen, le ciel ne ment jamais.\nChaque mensonge le teinte d’une couleur nouvelle.'} />
            </Field>
            <VoicePicker value={voice} onChange={(v) => { setVoice(v); setApproved(false) }} />
            {billable && (
              <label className="flex items-start gap-2 rounded-[9px] border border-warn/40 bg-warn/10 p-3 text-sm">
                <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} className="mt-1" />
                <span>
                  J’accepte une synthèse ElevenLabs facturée sur mon compte : <strong>{chars} caractères</strong> (coût connu, débité de mon quota). Une narration identique déjà produite sera réutilisée sans nouveau coût.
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
