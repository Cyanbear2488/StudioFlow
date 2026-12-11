import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test'
import electronPath from 'electron'
import { resolve } from 'node:path'

/**
 * Démonstration complète du MASTER_PROMPT, en réel et d'une traite, sur le profil du propriétaire
 * (PAYANT : ElevenLabs ; forfait Claude). Désactivée par défaut. Rien n'est publié.
 * Chaîne « Histoires du soir » → Skill Lemo Opuscar, style woodcut → idée → texte par Claude → voix ElevenLabs
 * → fenêtre fermée pendant la production puis retrouvée → MP4 → « Raccourcis la première phrase » → v2 → comparaison → dossier.
 * STUDIOFLOW_REAL_DEMO=1, STUDIOFLOW_REAL_PROFILE=<userData>. Plafond STUDIOFLOW_REAL_VOICE_MAX (défaut 900 caractères).
 */
test.skip(process.env.STUDIOFLOW_REAL_DEMO !== '1' || !process.env.STUDIOFLOW_REAL_PROFILE, 'démonstration réelle désactivée')

type Bridge = { studioflow: { invoke: (c: string, i?: unknown) => Promise<{ ok: boolean; data?: unknown; error?: unknown }> } }
type V = { id: string; title: string; status: string; version: number; script: string[]; outputs: { mp4: string | null; audio: string | null; exportFolder: string | null }; steps: { step: string; state: string; message: string }[] }

const IDEA = 'Une ville où chaque mensonge change la couleur du ciel'

test('démonstration complète réelle, d’une traite', async () => {
  test.setTimeout(90 * 60_000)
  const max = Number(process.env.STUDIOFLOW_REAL_VOICE_MAX ?? 900)
  const app: ElectronApplication = await electron.launch({
    executablePath: electronPath as unknown as string,
    args: [resolve(__dirname, '../../out/main/index.js')],
    env: { ...process.env, STUDIOFLOW_USER_DATA: process.env.STUDIOFLOW_REAL_PROFILE ?? '', STUDIOFLOW_HIDDEN: '1', ELECTRON_RENDERER_URL: '' }
  })
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  const invoke = <T>(channel: string, input?: unknown) =>
    page.evaluate(
      async ([c, i]) => {
        const r = await (globalThis as unknown as Bridge).studioflow.invoke(c, i)
        if (!r.ok) throw new Error(JSON.stringify(r.error))
        return r.data as unknown
      },
      [channel, input] as const
    ) as Promise<T>
  const log = (m: string) => console.log(`[${new Date().toLocaleTimeString('fr-FR')}] ${m}`)
  const waitDone = async (id: string) => {
    let v!: V
    await expect.poll(async () => (v = await invoke<V>('videos:get', { id })).status, { timeout: 40 * 60_000, intervals: [10_000] }).toMatch(/ready|failed|waiting_user/)
    log(`v${v.version} ${v.status} ${JSON.stringify(v.steps.map((s) => [s.step, s.state, s.message.slice(0, 160)]))}`)
    return v
  }

  const claudeBefore = await invoke<{ unattendedEnabled: boolean }>('claude:status')
  try {
    // 1. Chaîne, Skill et style.
    const channels = await invoke<{ id: string; name: string }[]>('channels:list')
    const channel = channels.find((c) => c.name === 'Histoires du soir') ?? (await invoke<{ id: string }>('channels:create', { name: 'Histoires du soir', language: 'fr' }))
    const skills = await invoke<{ id: string; state: string; styles?: { id: string }[] }[]>('skills:list')
    const skill = skills.find((s) => s.id.startsWith('lemo-opuscar@') && s.state === 'approved') ?? skills.find((s) => s.id.startsWith('lemo-opuscar@'))
    expect(skill, 'Skill Lemo Opuscar importé').toBeTruthy()
    log(`Chaîne « Histoires du soir », Skill ${skill!.id}, style woodcut`)

    // 2. Texte écrit par Claude selon le style (lancement automatique autorisé pour cette démonstration seulement).
    await invoke('claude:setUnattended', { enabled: true })
    const written = await invoke<{ mode: string; title: string; sentences: string[] }>('claude:writeScript', { channelId: channel.id, idea: IDEA, targetSeconds: 20, skillId: skill!.id, styleId: 'woodcut' })
    expect(written.mode).toBe('done')
    const chars = written.sentences.join(' ').length
    log(`Texte de Claude : « ${written.title} », ${written.sentences.length} phrases, ${chars} caractères`)
    expect(chars).toBeLessThan(max / 2)

    // 3. Voix ElevenLabs incluse et lancement du brouillon avec accord sur le coût affiché.
    const voices = await invoke<{ id: string; name: string; requiresPaidPlan: boolean }[]>('voice:voices')
    const voice = voices.find((v) => !v.requiresPaidPlan && /George/.test(v.name)) ?? voices.find((v) => !v.requiresPaidPlan)!
    const v1 = await invoke<V>('videos:create', {
      channelId: channel.id,
      title: written.title,
      script: written.sentences,
      settings: { voiceMode: 'elevenlabs', voiceId: voice.id, voiceName: voice.name, skillId: skill!.id, skillStyleId: 'woodcut' },
      approvedCharacters: chars
    })
    log(`Brouillon lancé avec la voix ${voice.name} (${chars} caractères acceptés)`)

    // 4. Fermer la fenêtre pendant la production, puis la retrouver.
    await expect.poll(async () => (await invoke<V>('videos:get', { id: v1.id })).steps.find((s) => s.step === 'voice')?.state, { timeout: 5 * 60_000 }).toBe('completed')
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close())
    const hidden = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.isVisible()))
    log(`Fenêtre fermée : StudioFlow reste ouvert en zone de notification (fenêtres visibles : ${JSON.stringify(hidden)})`)
    await page.waitForTimeout(20_000)
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.show())
    const during = await invoke<V>('videos:get', { id: v1.id })
    log(`Fenêtre retrouvée : production toujours en cours (${during.status}, ${during.steps.filter((s) => s.state === 'completed').length}/6 étapes)`)

    // 5. Voix et vidéo verticale.
    const done1 = await waitDone(v1.id)
    expect(done1.status).toBe('ready')
    expect(done1.outputs.audio).toBeTruthy()
    expect(done1.steps.find((s) => s.step === 'scenes')?.message).toContain('page écrite par Claude')

    // 6. « Raccourcis la première phrase » par Claude, puis nouvelle version avec accord sur le coût.
    const revised = await invoke<{ mode: string; title: string; sentences: string[] }>('claude:reviseScript', { videoId: v1.id, instruction: 'Raccourcis la première phrase' })
    expect(revised.mode).toBe('done')
    log(`Révision : « ${done1.script[0]} » → « ${revised.sentences[0]} »`)
    const plan = await invoke<{ billableCharacters: number; redo: string[]; reuse: string[] }>('videos:planRevision', { id: v1.id, script: revised.sentences })
    log(`Plan : refaire ${plan.redo.join(', ')} ; réutiliser ${plan.reuse.join(', ') || 'rien'} ; ${plan.billableCharacters} caractères facturés`)
    expect(chars + plan.billableCharacters).toBeLessThanOrEqual(max)
    const v2 = await invoke<V>('videos:revise', { id: v1.id, script: revised.sentences, changeNote: 'Raccourcis la première phrase', approvedCharacters: plan.billableCharacters || undefined })
    const done2 = await waitDone(v2.id)
    expect(done2.status).toBe('ready')

    // 7. Comparaison des versions et dossier de sortie.
    const versions = await invoke<V[]>('videos:versions', { id: v2.id })
    log(`Versions : ${versions.map((v) => `v${v.version} ${v.status} ${v.outputs.mp4}`).join(' | ')}`)
    expect(versions.map((v) => v.version).sort()).toEqual([1, 2])
    await invoke('app:openPath', { path: done2.outputs.exportFolder })
    log(`Dossier de sortie ouvert : ${done2.outputs.exportFolder}`)
  } finally {
    await invoke('claude:setUnattended', { enabled: claudeBefore.unattendedEnabled }).catch(() => {})
    await app.evaluate(({ app: a }) => a.quit()).catch(() => {})
  }
})
