import { _electron as electron, expect, test } from '@playwright/test'
import electronPath from 'electron'
import { resolve } from 'node:path'

/**
 * Essai réel PAYANT, désactivé par défaut : synthèse ElevenLabs sur le profil du propriétaire,
 * dont la clé est dans le coffre Windows. Ne lit jamais la clé. Aucun envoi public.
 * STUDIOFLOW_REAL_VOICE=1, STUDIOFLOW_REAL_PROFILE=<dossier userData du propriétaire>.
 * Plafond : STUDIOFLOW_REAL_VOICE_MAX caractères facturés au total (défaut 700).
 */
test.skip(process.env.STUDIOFLOW_REAL_VOICE !== '1' || !process.env.STUDIOFLOW_REAL_PROFILE, 'essai réel payant désactivé')

type Bridge = { studioflow: { invoke: (c: string, i?: unknown) => Promise<{ ok: boolean; data?: unknown; error?: unknown }> } }
type VideoView = { id: string; status: string; version: number; outputPath?: string | null; steps: { step: string; state: string; message: string }[] }

test('voix ElevenLabs réelle sur le scénario principal, puis révision', async () => {
  test.setTimeout(30 * 60_000)
  const max = Number(process.env.STUDIOFLOW_REAL_VOICE_MAX ?? 700)
  const app = await electron.launch({
    executablePath: electronPath as unknown as string,
    args: [resolve(__dirname, '../../out/main/index.js')],
    env: { ...process.env, STUDIOFLOW_USER_DATA: process.env.STUDIOFLOW_REAL_PROFILE ?? '', ELECTRON_RENDERER_URL: '' }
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
  const waitDone = async (id: string) => {
    let v: VideoView | null = null
    await expect
      .poll(async () => (v = await invoke<VideoView>('videos:get', { id })).status, { timeout: 25 * 60_000, intervals: [5_000] })
      .toMatch(/ready|failed|waiting_user|waiting_quota/)
    return v as unknown as VideoView
  }

  const status = await invoke<{ hasKey: boolean }>('voice:status')
  expect(status.hasKey).toBe(true)
  const before = await invoke<{ used: number; limit: number }>('voice:quota')
  console.log(`Quota avant : ${JSON.stringify(before)}`)

  const all = await invoke<{ id: string; name: string; category: string | null; requiresPaidPlan: boolean; labels?: Record<string, string> }[]>('voice:voices')
  console.log(`Catégories : ${JSON.stringify(all.map((v) => [v.name, v.category, v.requiresPaidPlan]))}`)
  const voices = all.filter((v) => !v.requiresPaidPlan)
  expect(voices.length).toBeGreaterThan(0)
  const wanted = process.env.STUDIOFLOW_REAL_VOICE_NAME
  const voice =
    (wanted && voices.find((v) => v.name.toLowerCase().includes(wanted.toLowerCase()))) ||
    voices.find((v) => /narrat|calm|warm/i.test(JSON.stringify(v.labels ?? {}))) ||
    voices[0]
  if (!voice) throw new Error('aucune voix utilisable')
  console.log(`Voix : ${voice.name} (${voices.length} utilisables sur ${all.length})`)

  const channels = await invoke<{ id: string; name: string }[]>('channels:list')
  const channel =
    channels.find((c) => c.name === 'Histoires du soir') ??
    (await invoke<{ id: string }>('channels:create', { name: 'Histoires du soir', language: 'fr', settings: { tone: 'doux, mystérieux', audience: 'adultes' } }))

  const script = [
    'Dans cette ville, chaque mensonge change la couleur du ciel.',
    'Un petit mensonge, et il rosit.',
    'Un gros mensonge, et il vire au violet.',
    'Un soir, le ciel devient rouge sang.',
    'Personne n’avoue.',
    'Seule une vieille femme lève les yeux, et sourit.'
  ]
  const chars = script.join(' ').length
  expect(chars).toBeLessThan(max)
  const v1 = await invoke<VideoView>('videos:create', {
    channelId: channel.id,
    title: 'La ville au ciel menteur',
    script,
    settings: { voiceMode: 'elevenlabs', voiceId: voice.id, voiceName: voice.name },
    approvedCharacters: chars
  })
  const done1 = await waitDone(v1.id)
  console.log(`V1 ${done1.status} ${JSON.stringify(done1.steps.map((s) => [s.step, s.state, s.message]))}`)
  expect(done1.status).toBe('ready')

  // Révision « Raccourcis la première phrase » : seule la différence est facturée si le plan le permet.
  const script2 = ['Ici, chaque mensonge colore le ciel.', ...script.slice(1)]
  const plan = await invoke<{ billableCharacters: number }>('videos:planRevision', { id: v1.id, script: script2 })
  console.log(`Plan de révision : ${plan.billableCharacters} caractères facturés`)
  expect(chars + plan.billableCharacters).toBeLessThanOrEqual(max)
  const v2 = await invoke<VideoView>('videos:revise', {
    id: v1.id,
    script: script2,
    changeNote: 'Raccourcis la première phrase',
    approvedCharacters: plan.billableCharacters > 0 ? plan.billableCharacters : undefined
  })
  const done2 = await waitDone(v2.id)
  console.log(`V2 ${done2.status} ${JSON.stringify(done2.steps.map((s) => [s.step, s.state, s.message]))}`)
  expect(done2.status).toBe('ready')

  const after = await invoke<{ used: number; limit: number }>('voice:quota')
  console.log(`Quota après : ${JSON.stringify(after)} · consommé : ${after.used - before.used}`)
  console.log(`MP4 : ${JSON.stringify([(done1 as unknown as { outputs: unknown }).outputs, (done2 as unknown as { outputs: unknown }).outputs])}`)
  await app.close()
})
