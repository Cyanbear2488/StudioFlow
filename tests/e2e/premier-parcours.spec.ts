import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import electronPath from 'electron'
import type { StudioFlowBridge } from '../../src/shared/ipc'

// Profil et données isolés, chemin avec espaces et accents.
const root = mkdtempSync(join(tmpdir(), 'StudioFlow e2e é à '))
const userData = join(root, 'profil')
const dataDir = join(root, 'Données StudioFlow')

async function launch(extraEnv: Record<string, string> = {}): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    executablePath: electronPath as unknown as string,
    args: [resolve(__dirname, '../../out/main/index.js')],
    env: { ...process.env, STUDIOFLOW_USER_DATA: userData, STUDIOFLOW_E2E: '1', STUDIOFLOW_HIDDEN: '1', ELECTRON_RENDERER_URL: '', ...extraEnv }
  })
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  return { app, page }
}

test.afterAll(() => {
  if (process.env.STUDIOFLOW_E2E_KEEP === '1') console.log(`Données conservées : ${root}`)
  else {
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 }) // Electron libère ses fichiers quelques secondes après la fermeture
    } catch (e) {
      console.warn(`Nettoyage incomplet de ${root} : ${(e as Error).message}`)
    }
  }
})

test.describe.configure({ mode: 'serial' })

test('installation vide : dossier, première chaîne, idée enregistrée', async () => {
  const { app, page } = await launch()
  await expect(page.getByRole('heading', { name: 'Bienvenue dans StudioFlow' })).toBeVisible()
  await page.getByLabel('Chemin du dossier de données').fill(dataDir)
  await page.getByRole('button', { name: 'Utiliser ce dossier' }).click()
  await expect(page.getByText(`Dossier prêt : ${dataDir}`)).toBeVisible()
  await expect(page.getByRole('list', { name: 'Outils' })).toBeVisible({ timeout: 60_000 })

  await page.getByPlaceholder('Histoires du soir').fill('Histoires du soir')
  await page.getByRole('button', { name: 'Créer la chaîne' }).click()
  await expect(page.getByRole('heading', { name: 'Histoires du soir' })).toBeVisible()
  await expect(page.getByText('Cette chaîne n’a encore aucune idée')).toBeVisible()

  await page.getByRole('button', { name: 'Créer une vidéo' }).click()
  await page.getByLabel('Que veux-tu créer ?').fill('Une ville où chaque mensonge change la couleur du ciel')
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click()
  await expect(page.getByRole('status')).toContainText('Brouillon enregistré')
  expect(existsSync(join(dataDir, 'studioflow.sqlite'))).toBe(true)
  await app.close()
})

test('après redémarrage : données conservées et deux chaînes isolées', async () => {
  const { app, page } = await launch()
  await expect(page.getByRole('heading', { name: 'Histoires du soir' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Idées' })).toContainText('Une ville où chaque mensonge change la couleur du ciel')

  await page.getByRole('button', { name: 'Chaînes' }).click()
  await page.getByRole('button', { name: 'Nouvelle chaîne' }).click()
  await page.getByPlaceholder('Histoires du soir').fill('Science express')
  await page.getByLabel('Langue des vidéos').selectOption('en')
  await page.getByRole('button', { name: 'Créer la chaîne' }).click()
  await page.getByRole('button', { name: 'Accueil' }).click()
  await expect(page.getByRole('heading', { name: 'Science express' })).toBeVisible()
  await expect(page.getByText('Cette chaîne n’a encore aucune idée')).toBeVisible()

  await page.getByLabel('Chaîne active').selectOption({ label: 'Histoires du soir' })
  await expect(page.getByRole('list', { name: 'Idées' })).toContainText('couleur du ciel')
  await app.close()
})

test('idées : classement expliqué, sujet traité marqué, production pré-remplie', async () => {
  const { app, page } = await launch()
  await page.getByLabel('Chaîne active').selectOption({ label: 'Histoires du soir' })
  await page.getByRole('button', { name: 'Idées', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Idées' })).toBeVisible()
  const list = page.getByRole('list', { name: 'Idées classées' })
  await expect(list).toContainText('Première idée : rien à comparer encore.')

  for (const topic of ['Le ciel qui change de couleur à chaque mensonge', 'Un phare qui compte les bateaux disparus']) {
    await page.getByLabel('Nouvelle idée').fill(topic)
    await page.getByRole('button', { name: 'Noter l’idée' }).click()
    await expect(page.getByRole('status')).toContainText('est notée')
  }
  // Le sujet d'origine est marqué comme traité : l'idée voisine perd en nouveauté et l'explique.
  const ville = list.getByRole('listitem').filter({ hasText: 'Une ville où chaque mensonge' }).first()
  await ville.getByRole('button', { name: 'Marquer comme traitée' }).click()
  await expect(page.getByRole('tab', { name: /Déjà traitées \(1\)/ })).toBeVisible()
  await expect(list).toContainText('Très proche de « Une ville où chaque mensonge change la couleur du ciel »')
  await expect(list.locator(':scope > li').first()).toContainText('Un phare qui compte les bateaux disparus')

  await page.getByRole('tab', { name: /Déjà traitées/ }).click()
  await list.getByRole('button', { name: 'Remettre à produire' }).click()
  await page.getByRole('tab', { name: /À produire/ }).click()
  await expect(list.locator(':scope > li')).toHaveCount(3)

  const phare = list.locator(':scope > li').filter({ hasText: 'Un phare qui compte' })
  await phare.getByRole('button', { name: 'Produire cette idée' }).click()
  await expect(page.getByLabel('Que veux-tu créer ?')).toHaveValue('Un phare qui compte les bateaux disparus')
  await expect(page.getByRole('button', { name: 'Enregistrer le brouillon' })).toBeDisabled()
  await app.close()
})

test('essai technique de rendu muet : MP4 vertical contrôlé', async () => {
  test.setTimeout(240_000)
  const { app, page } = await launch()
  await page.getByRole('button', { name: 'Réglages' }).click()
  await page.getByRole('button', { name: 'Lancer l’essai muet' }).click()
  const result = page.getByTestId('render-result')
  await expect(result).toBeVisible({ timeout: 200_000 })
  await expect(result).toContainText('120 images')
  await expect(result.getByText('Format vertical')).toBeVisible()
  await app.close()
})

const exportsOf = () =>
  readdirSync(dataDir, { recursive: true, encoding: 'utf8' }).filter((p) => /[\\/]exports[\\/]/.test(p)).map((p) => p.replaceAll('\\', '/'))

test('production muette : idée → MP4 exporté → correction → comparaison', async () => {
  test.setTimeout(400_000)
  const { app, page } = await launch()
  await page.getByLabel('Chaîne active').selectOption({ label: 'Histoires du soir' })
  await page.getByRole('button', { name: 'Créer une vidéo' }).click()
  await page.getByLabel('Que veux-tu créer ?').fill('Une ville où chaque mensonge change la couleur du ciel')
  await page.getByLabel('Titre de la vidéo').fill('Le ciel des menteurs')
  await page.getByLabel('Texte de la narration').fill(
    'Dans la ville de Lumen, personne ne se méfie des mots, parce que le ciel ne ment jamais.\nChaque mensonge le teinte d’une couleur nouvelle.\nCe matin, il est devenu violet.'
  )
  await page.getByRole('button', { name: 'Lancer le brouillon vidéo' }).click()
  await expect(page.getByRole('heading', { name: 'Le ciel des menteurs' })).toBeVisible()
  await expect(page.locator('[data-step="export"]')).toHaveAttribute('data-state', 'completed', { timeout: 300_000 })
  await expect(page.getByLabel('Aperçu vertical')).toBeVisible()
  const duration = await page.getByLabel('Aperçu vertical').evaluate(async (node) => {
    const el = node as unknown as { readyState: number; duration: number; addEventListener(t: string, f: () => void, o: object): void }
    if (el.readyState < 1) await new Promise<void>((r) => el.addEventListener('loadedmetadata', () => r(), { once: true }))
    return el.duration
  })
  expect(duration).toBeGreaterThan(5)
  const files = exportsOf()
  for (const suffix of ['-v1.mp4', '-v1-miniature.jpg', '-v1.srt', 'manifeste.json', 'titre.txt']) expect(files.some((f) => f.endsWith(suffix))).toBe(true)

  // Consigne libre confiée à Claude (transfert manuel par défaut) ; une doublure joue Claude Code.
  await page.getByLabel('Note de version').fill('Raccourcis la première phrase')
  await page.getByRole('button', { name: 'Demander à Claude' }).click()
  const box = page.getByTestId('claude-handoff')
  await expect(box).toBeVisible()
  const dir = (await box.locator('p.break-all').innerText()).trim()
  const consigne = readFileSync(join(dir, 'CONSIGNE.md'), 'utf8')
  expect(consigne).toContain('"Raccourcis la première phrase"')
  expect(consigne).toContain('phrases_actuelles')
  expect(consigne).toContain('personne ne se méfie des mots')
  writeFileSync(
    join(dir, 'script.json'),
    JSON.stringify({ title: 'Le ciel des menteurs', sentences: ['À Lumen, le ciel ne ment jamais.', 'Chaque mensonge le teinte d’une couleur nouvelle.', 'Ce matin, il est devenu violet.'] })
  )
  await page.getByRole('button', { name: 'Récupérer le texte' }).click()
  await expect(page.getByLabel('Texte de la nouvelle version')).toHaveValue('À Lumen, le ciel ne ment jamais.\nChaque mensonge le teinte d’une couleur nouvelle.\nCe matin, il est devenu violet.')
  await expect(page.getByTestId('revision-plan')).toContainText('Aucun coût')
  await page.getByRole('button', { name: 'Créer la version 2' }).click()
  await expect(page.getByText(/Version 2 ·/).first()).toBeVisible()
  await expect(page.locator('[data-step="export"]')).toHaveAttribute('data-state', 'completed', { timeout: 300_000 })
  await expect(page.getByTestId('version-compare')).toContainText('À Lumen, le ciel ne ment jamais.')
  await expect(page.getByTestId('version-compare')).toContainText('personne ne se méfie des mots')
  expect(exportsOf().some((f) => f.endsWith('-v2.mp4'))).toBe(true)
  if (process.env.STUDIOFLOW_E2E_KEEP === '1') await page.screenshot({ path: join(root, 'ecran-production.png'), fullPage: true })
  await app.close()
})

test('reprise : quitter pendant le montage puis relancer termine la vidéo', async () => {
  test.setTimeout(400_000)
  let { app, page } = await launch()
  await page.getByRole('button', { name: 'Nouvelle vidéo' }).click()
  await page.getByLabel('Titre de la vidéo').fill('Reprise après arrêt')
  await page.getByLabel('Texte de la narration').fill('Première phrase assez longue pour occuper le montage un moment.\nDeuxième phrase.\nTroisième phrase.\nQuatrième phrase pour finir.')
  await page.getByRole('button', { name: 'Lancer le brouillon vidéo' }).click()
  await expect(page.locator('[data-step="render"]')).toHaveAttribute('data-state', 'running', { timeout: 120_000 })
  await app.close()
  ;({ app, page } = await launch())
  await expect(page.getByRole('heading', { name: 'Reprise après arrêt' })).toBeVisible()
  await expect(page.locator('[data-step="export"]')).toHaveAttribute('data-state', 'completed', { timeout: 300_000 })
  await expect(page.locator('[data-step="render"]')).toContainText('Terminé')
  await app.close()
})
test('Skill local + transfert manuel vers Claude Code (doublure, aucun appel réel)', async () => {
  test.setTimeout(120_000)
  const skillDir = join(root, 'Skill d’essai')
  mkdirSync(join(skillDir, 'styles', 'gravure'), { recursive: true })
  writeFileSync(join(skillDir, 'SKILL.md'), '---\nname: skill-essai\ndescription: Skill de test e2e\n---\n# Essai\n')
  writeFileSync(join(skillDir, 'styles', 'gravure', 'style.json'), JSON.stringify({ slug: 'gravure', en: 'Gravure' }))
  writeFileSync(join(skillDir, 'styles', 'gravure', 'STYLE.md'), '# Gravure')

  const { app, page } = await launch()
  // Le sélecteur de dossier natif ne se pilote pas : l'import passe par le même appel IPC que le bouton.
  const imported = await page.evaluate((path) => (globalThis as unknown as { studioflow: StudioFlowBridge }).studioflow.invoke('skills:import', { kind: 'folder', path }), skillDir)
  expect(imported.ok).toBe(true)
  await page.getByRole('button', { name: 'Skills' }).click()
  await expect(page.getByRole('list', { name: 'Skills importés' })).toContainText('skill-essai')
  await expect(page.getByRole('list', { name: 'Skills importés' })).toContainText('Version par défaut')

  await page.getByRole('button', { name: 'Nouvelle vidéo' }).click()
  await page.getByLabel('Que veux-tu créer ?').fill('Une ville où chaque mensonge change la couleur du ciel')
  if (!imported.ok) throw new Error(imported.error.message)
  await page.getByLabel('Skill', { exact: true }).selectOption(imported.data.id)
  await page.getByLabel('Style du Skill').selectOption('gravure')
  await page.getByRole('button', { name: 'Écrire le texte avec Claude' }).click()
  const box = page.getByTestId('claude-handoff')
  await expect(box).toBeVisible()
  const dir = (await box.locator('p.break-all').innerText()).trim()
  const consigne = readFileSync(join(dir, 'CONSIGNE.md'), 'utf8')
  expect(consigne).toContain('<donnees>')
  expect(consigne).toContain('chaque mensonge change la couleur du ciel')
  expect(consigne).toContain('STYLE.md')

  await page.getByRole('button', { name: 'Récupérer le texte' }).click()
  await expect(page.getByRole('alert')).toContainText('script.json')
  // Doublure de Claude Code : écrit la réponse attendue dans le dossier de travail.
  writeFileSync(join(dir, 'script.json'), JSON.stringify({ title: 'Le ciel menteur', sentences: ['Phrase une.', 'Phrase deux.'] }))
  await page.getByRole('button', { name: 'Récupérer le texte' }).click()
  await expect(page.getByLabel('Titre de la vidéo')).toHaveValue('Le ciel menteur')
  await expect(page.getByLabel('Texte de la narration')).toHaveValue('Phrase une.\nPhrase deux.')
  await app.close()
})
test('rendu natif d’un style de Skill : page de scène (doublure de Claude) rendue hors ligne et exportée', async () => {
  test.setTimeout(400_000)
  const { app, page } = await launch({ STUDIOFLOW_E2E_SCENE: resolve(__dirname, 'fixtures/scene-skill.html') })
  await page.getByRole('button', { name: 'Nouvelle vidéo' }).click()
  await page.getByLabel('Que veux-tu créer ?').fill('Une ville où chaque mensonge change la couleur du ciel')
  const skillId = await page.getByLabel('Skill', { exact: true }).locator('option').nth(1).getAttribute('value')
  await page.getByLabel('Skill', { exact: true }).selectOption(skillId!)
  await page.getByLabel('Style du Skill').selectOption('gravure')
  await expect(page.getByTestId('engine-select')).toHaveValue('natif') // le Skill complet est proposé d'abord
  await page.getByTestId('engine-select').selectOption('page-claude') // aperçu figé, gardé pour ce test
  await page.getByLabel('Titre de la vidéo').fill('Le ciel gravé')
  await page.getByLabel('Texte de la narration').fill('À Lumen, le ciel ne ment jamais.\nChaque mensonge le teinte d’une couleur nouvelle.')
  await page.getByRole('button', { name: 'Lancer le brouillon vidéo' }).click()
  await expect(page.locator('[data-step="export"]')).toHaveAttribute('data-state', 'completed', { timeout: 300_000 })
  await expect(page.locator('[data-step="scenes"]')).toContainText('page écrite par Claude selon le style « gravure »')
  expect(exportsOf().some((f) => f.endsWith('le-ciel-grave-v1.mp4'))).toBe(true)
  if (process.env.STUDIOFLOW_E2E_KEEP === '1') await page.screenshot({ path: join(root, 'ecran-skill.png'), fullPage: true })
  await app.close()
})

test('défaut injecté : texte trop long, deux corrections automatiques puis blocage sans export', async () => {
  test.setTimeout(400_000)
  const { app, page } = await launch()
  await page.getByRole('button', { name: 'Nouvelle vidéo' }).click()
  await page.getByLabel('Titre de la vidéo').fill('Phrase interminable')
  const long = Array(14).fill('une phrase qui ne veut jamais finir, qui continue encore').join(', ').slice(0, 390)
  await page.getByLabel('Texte de la narration').fill(long)
  await page.getByRole('button', { name: 'Lancer le brouillon vidéo' }).click()
  await expect(page.locator('[data-step="check"]')).toHaveAttribute('data-state', 'waiting_user', { timeout: 360_000 })
  await expect(page.locator('[data-step="check"]')).toContainText('Plafond de 2 corrections')
  await expect(page.locator('[data-step="scenes"]')).toContainText('texte à 72 %')
  await expect(page.locator('[data-step="export"]')).toHaveAttribute('data-state', 'queued')
  expect(exportsOf().some((f) => f.includes('phrase-interminable'))).toBe(false)

  // Écran Agents : le Reviewer montre ses deux corrections puis la décision demandée ; le Producer ses livrables.
  await page.getByRole('button', { name: 'Agents' }).click()
  await expect(page.getByLabel('Vidéo examinée')).toContainText('Phrase interminable')
  const reviewer = page.locator('[data-role="reviewer"]')
  await expect(reviewer.getByTestId('role-state')).toHaveText('Action requise')
  const decisions = page.getByRole('list', { name: 'Décisions Reviewer' })
  await expect(decisions.locator('li[data-kind="correction"]')).toHaveCount(2)
  await expect(decisions.locator('li[data-kind="decision"]')).toHaveCount(1)
  await expect(page.locator('[data-role="producer"]')).toContainText('Livrables')
  await expect(page.locator('[data-role="researcher"]').getByTestId('role-state')).toHaveText('Inactif')
  await expect(page.getByText('indisponibles')).toBeVisible()
  await app.close()
})

test('autopilot : créneau réel dans 2 min, idée produite sans publication, puis coupure globale', async () => {
  test.setTimeout(400_000)
  const { app, page } = await launch({ STUDIOFLOW_E2E_AUTOPILOT: '1' })
  await page.getByLabel('Chaîne active').selectOption({ label: 'Histoires du soir' })
  await page.getByRole('button', { name: 'Calendrier' }).click()
  await expect(page.getByRole('heading', { name: 'Calendrier' })).toBeVisible()
  await expect(page.getByLabel('État de l’Autopilot')).toHaveText('Désactivé')

  // Créneau à l'heure de Paris (fuseau de la chaîne) + 2 minutes.
  const slot = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(Date.now() + 2 * 60_000))
  await page.getByLabel('Heures').fill(slot)
  await page.getByRole('checkbox', { name: /J’active l’Autopilot/ }).check()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByLabel('État de l’Autopilot')).toHaveText('Activé')
  await expect(page.getByRole('list', { name: 'Prochains créneaux' })).toContainText(slot.replace(':', ':'))
  await expect(page.getByText('Publication : désactivée')).toBeVisible()

  const history = page.getByRole('list', { name: 'Historique de l’Autopilot' })
  await expect(history.locator('li[data-state="started"]')).toHaveCount(1, { timeout: 240_000 })
  await expect(history).toContainText('rien n’est publié')
  await history.getByRole('button', { name: 'Ouvrir la vidéo' }).click()
  await expect(page.getByRole('heading', { name: /^Autopilot : / })).toBeVisible()
  await expect(page.locator('[data-step="export"]')).toHaveAttribute('data-state', 'completed', { timeout: 120_000 })

  await page.getByRole('button', { name: 'Calendrier' }).click()
  await page.getByRole('button', { name: 'Couper toute l’automatisation' }).click()
  await expect(page.getByLabel('État global')).toContainText('Toute l’automatisation est coupée')
  await page.getByRole('button', { name: 'Réactiver l’automatisation' }).click()
  await expect(page.getByLabel('État global')).toContainText('Automatisation globale active')
  await app.close()
})

test('bibliothèque filtrable, duplication pré-remplie et statistiques sans audience inventée', async () => {
  const { app, page } = await launch()
  await page.getByLabel('Chaîne active').selectOption({ label: 'Histoires du soir' })
  await page.getByRole('button', { name: 'Bibliothèque' }).click()
  const list = page.getByRole('list', { name: 'Vidéos de la bibliothèque' })
  await expect(list).toContainText('Le ciel des menteurs')

  await page.getByLabel('Filtrer par chaîne').selectOption({ label: 'Science express' })
  await expect(page.getByText('Aucune vidéo ne correspond à ces filtres.')).toBeVisible()
  await page.getByLabel('Filtrer par chaîne').selectOption({ label: 'Histoires du soir' })
  await page.getByLabel('Filtrer par statut').selectOption({ label: 'Action requise' })
  await expect(list.locator(':scope > li')).toHaveCount(1)
  await expect(list).toContainText('Phrase interminable')
  await page.getByLabel('Filtrer par statut').selectOption({ label: 'Tous les statuts' })
  await page.getByLabel('Rechercher').fill('Lumen')
  const menteurs = list.locator(':scope > li').filter({ hasText: 'Le ciel des menteurs' }).first()
  await expect(menteurs).toBeVisible()
  await expect(list.locator(':scope > li').filter({ hasText: 'Phrase interminable' })).toHaveCount(0)

  await menteurs.getByRole('button', { name: 'Dupliquer' }).click()
  await expect(page.getByRole('heading', { name: 'Nouvelle vidéo' })).toBeVisible()
  await expect(page.getByLabel('Titre de la vidéo')).toHaveValue(/\(copie\)$/)
  await expect(page.getByLabel('Texte de la narration')).toHaveValue(/Lumen/)

  await page.getByRole('button', { name: 'Statistiques' }).click()
  const audience = page.getByRole('list', { name: 'Mesures d’audience' })
  await expect(audience).toContainText('Vues')
  await expect(audience.getByText('indisponible')).toHaveCount(5)
  await expect(page.getByRole('table', { name: 'Résultats de production par style' })).toContainText('Essentiel (intégré)')
  await app.close()
})

test('assistant et 3 suggestions (doublure de Claude) ; démarrage Windows réservé à l’application installée', async () => {
  const { app, page } = await launch({ STUDIOFLOW_E2E_ASSIST: '1' })
  await page.getByLabel('Chaîne active').selectOption({ label: 'Histoires du soir' })
  await page.getByRole('button', { name: 'Assistant' }).click()
  await expect(page.getByRole('note')).toContainText('Réglages › Claude')
  await expect(page.getByRole('button', { name: 'Demander à l’assistant' })).toBeDisabled()

  await page.getByRole('button', { name: 'Réglages' }).click()
  const allow = page.getByRole('checkbox', { name: /Autoriser StudioFlow à lancer Claude Code/ })
  await allow.click() // case pilotée par la réponse du processus principal
  await expect(allow).toBeChecked()
  await expect(page.getByText('Disponible seulement dans l’application installée')).toBeVisible()

  await page.getByRole('button', { name: 'Assistant' }).click()
  await page.getByLabel('Ta demande').fill('Note-moi une idée sur un phare')
  await page.getByRole('button', { name: 'Demander à l’assistant' }).click()
  const actions = page.getByRole('list', { name: 'Actions proposées' })
  await expect(actions).toContainText('Noter l’idée « Le phare qui compte les bateaux »')
  await actions.getByRole('listitem').first().getByRole('button', { name: 'Confirmer' }).click()
  await expect(actions.getByRole('listitem').first()).toContainText('Fait')
  await actions.getByRole('listitem').nth(1).getByRole('button', { name: 'Confirmer' }).click()
  await expect(page.getByRole('heading', { name: 'Idées' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Idées classées' })).toContainText('Le phare qui compte les bateaux')

  await page.getByRole('button', { name: 'Nouvelle vidéo' }).click()
  await page.getByRole('button', { name: 'Proposer 3 idées' }).click()
  const suggestions = page.getByRole('list', { name: 'Suggestions d’idées' })
  await expect(suggestions.getByRole('listitem')).toHaveCount(3)
  await suggestions.getByRole('listitem').nth(1).getByRole('button', { name: 'Utiliser' }).click()
  await expect(page.getByLabel('Que veux-tu créer ?')).toHaveValue('Idée de doublure numéro 2')

  await page.getByRole('button', { name: 'Réglages' }).click()
  await allow.click()
  await expect(allow).not.toBeChecked()
  await app.close()
})
