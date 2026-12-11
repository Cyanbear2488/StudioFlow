import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'
import electronPath from 'electron'

/**
 * Essai réel, désactivé par défaut : Claude Code (forfait du propriétaire) écrit la page de scène
 * d'un style de Skill réel, puis StudioFlow la rend hors ligne. Aucun envoi public.
 * STUDIOFLOW_REAL_CLAUDE=1, STUDIOFLOW_SKILL_ZIP=<archive du Skill>, STUDIOFLOW_SKILL_STYLE=<style>.
 */
test.skip(process.env.STUDIOFLOW_REAL_CLAUDE !== '1' || !process.env.STUDIOFLOW_SKILL_ZIP, 'essai réel désactivé')

test('style de Skill réel rendu nativement à partir d’une page écrite par Claude', async () => {
  test.setTimeout(45 * 60_000)
  const root = mkdtempSync(join(tmpdir(), 'StudioFlow réel é '))
  const userData = join(root, 'profil')
  const dataDir = join(root, 'Données')
  mkdirSync(userData, { recursive: true })
  // Le propriétaire a autorisé le lancement automatique pour cet essai.
  writeFileSync(join(userData, 'studioflow-config.json'), JSON.stringify({ dataDir, trayNoticeShown: true, claudeUnattended: true }))
  const app = await electron.launch({
    executablePath: electronPath as unknown as string,
    args: [resolve(__dirname, '../../out/main/index.js')],
    env: { ...process.env, STUDIOFLOW_USER_DATA: userData, STUDIOFLOW_HIDDEN: '1', ELECTRON_RENDERER_URL: '' }
  })
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  const invoke = (channel: string, input?: unknown) =>
    page.evaluate(
      async ([c, i]) => {
        const bridge = (globalThis as unknown as { studioflow: { invoke: (c: string, i?: unknown) => Promise<{ ok: boolean; data?: unknown; error?: unknown }> } }).studioflow
        const r = await bridge.invoke(c, i)
        if (!r.ok) throw new Error(JSON.stringify(r.error))
        return r.data as unknown
      },
      [channel, input] as const
    )
  const channel = (await invoke('channels:create', { name: 'Histoires du soir', language: 'fr', settings: { tone: 'doux, mystérieux', audience: 'adultes' } })) as { id: string }
  const skill = (await invoke('skills:import', { kind: 'zip', path: process.env.STUDIOFLOW_SKILL_ZIP })) as { id: string }
  const video = (await invoke('videos:create', {
    channelId: channel.id,
    title: 'La ville au ciel menteur',
    script: [
      'Dans cette ville, le ciel ne ment jamais.',
      'Chaque mensonge le teinte d’une couleur nouvelle.',
      'Un soir, le ciel devient rouge sang.',
      'Personne n’avoue.',
      'Seule une vieille femme lève les yeux, et sourit.',
      'Qu’ici, personne ne ment : c’est le plus vieux mensonge de la ville.'
    ],
    settings: { voiceMode: 'silent', skillId: skill.id, skillStyleId: process.env.STUDIOFLOW_SKILL_STYLE ?? 'woodcut' }
  })) as { id: string }

  let last = ''
  await expect
    .poll(
      async () => {
        const v = (await invoke('videos:get', { id: video.id })) as { status: string; steps: { step: string; state: string; message: string }[] }
        last = JSON.stringify(v.steps.map((s) => [s.step, s.state, s.message]))
        return v.status
      },
      { timeout: 40 * 60_000, intervals: [10_000] }
    )
    .toMatch(/ready|failed|waiting_user/)
  console.log(`Données : ${root}`)
  console.log(last)
  await app.close()
  expect(last).toContain('page écrite par Claude')
  expect(last).toContain('"export","completed"')
})
