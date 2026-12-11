import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'

/**
 * Installation réelle (désactivée par défaut, modifie le profil Windows de l'utilisateur courant) :
 * installateur NSIS silencieux dans un dossier de test, profil et données vierges, production, redémarrage,
 * réinstallation par-dessus, désinstallation. Les données doivent survivre à tout cela.
 * STUDIOFLOW_INSTALL_TEST=1 après npm run dist:win.
 */
const setup = resolve(__dirname, '../../release/StudioFlow-Setup-0.1.0-x64.exe')
test.skip(process.env.STUDIOFLOW_INSTALL_TEST !== '1' || !existsSync(setup), 'test d’installation désactivé')

const root = mkdtempSync(join(tmpdir(), 'StudioFlow installation é à '))
const installDir = join(root, 'Programme StudioFlow é')
const userData = join(root, 'profil vierge')
const dataDir = join(root, 'Données de démo à é')
const exe = join(installDir, 'StudioFlow.exe')

function install(): void {
  // NSIS : /D doit être le dernier argument, sans guillemets.
  const r = spawnSync(setup, ['/S', `/D=${installDir}`], { timeout: 300_000, windowsVerbatimArguments: true })
  expect(r.status, `installateur : code ${r.status}`).toBe(0)
  expect(existsSync(exe)).toBe(true)
}

async function launch(): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({ executablePath: exe, env: { ...process.env, STUDIOFLOW_USER_DATA: userData, STUDIOFLOW_E2E: '1', STUDIOFLOW_HIDDEN: '1', ELECTRON_RENDERER_URL: '' } })
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  return { app, page }
}

test.describe.configure({ mode: 'serial' })

test.afterAll(() => {
  // Désinstallation de secours si un test a échoué avant, puis nettoyage des données de démonstration.
  const uninstaller = join(installDir, 'Uninstall StudioFlow.exe')
  if (existsSync(uninstaller)) spawnSync(uninstaller, ['/S'], { timeout: 120_000 })
  try {
    rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 })
  } catch (e) {
    console.warn(`Nettoyage incomplet de ${root} : ${(e as Error).message}`)
  }
})

test('installation silencieuse, premier lancement sur profil vierge et vidéo produite', async () => {
  test.setTimeout(600_000)
  install()
  const reg = spawnSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', '/s', '/f', 'StudioFlow', '/d'], { encoding: 'utf8' })
  expect(reg.stdout).toMatch(/DisplayName\s+REG_SZ\s+StudioFlow/)
  console.log(`Installé dans ${installDir}`)

  const { app, page } = await launch()
  await expect(page.getByRole('heading', { name: 'Bienvenue dans StudioFlow' })).toBeVisible()
  await page.getByLabel('Chemin du dossier de données').fill(dataDir)
  await page.getByRole('button', { name: 'Utiliser ce dossier' }).click()
  await page.getByPlaceholder('Histoires du soir').fill('Histoires du soir')
  await page.getByRole('button', { name: 'Créer la chaîne' }).click()
  await page.getByRole('button', { name: 'Nouvelle vidéo' }).click()
  await page.getByLabel('Titre de la vidéo').fill('Essai d’installation')
  await page.getByLabel('Texte de la narration').fill('Une ville où chaque mensonge change la couleur du ciel.\nCe soir, le ciel est violet.')
  await page.getByRole('button', { name: 'Lancer le brouillon vidéo' }).click()
  await expect(page.locator('[data-step="export"]')).toHaveAttribute('data-state', 'completed', { timeout: 300_000 })
  await app.close()
})

test('redémarrage puis réinstallation par-dessus : données conservées', async () => {
  test.setTimeout(600_000)
  for (const phase of ['redémarrage', 'réinstallation']) {
    if (phase === 'réinstallation') install()
    const { app, page } = await launch()
    // StudioFlow rouvre la dernière vue (ici la production terminée) : on vérifie la chaîne puis la bibliothèque.
    await expect(page.getByLabel('Chaîne active')).toContainText('Histoires du soir')
    await page.getByRole('button', { name: 'Bibliothèque' }).click()
    await expect(page.getByRole('list', { name: 'Vidéos de la bibliothèque' })).toContainText('Essai d’installation')
    await app.close()
    console.log(`${phase} : données conservées`)
  }
})

test('désinstallation : programme retiré, données et profil intacts', async () => {
  test.setTimeout(300_000)
  spawnSync(join(installDir, 'Uninstall StudioFlow.exe'), ['/S'], { timeout: 120_000 })
  // Le désinstalleur NSIS se recopie puis rend la main : on attend la disparition du programme.
  await expect.poll(() => existsSync(exe), { timeout: 120_000, intervals: [1_000] }).toBe(false)
  expect(existsSync(join(dataDir, 'studioflow.sqlite'))).toBe(true)
  expect(readdirSync(join(dataDir, 'chaines'), { recursive: true }).some((f) => String(f).endsWith('.mp4'))).toBe(true)
  expect(existsSync(join(userData, 'studioflow-config.json'))).toBe(true)
  const reg = spawnSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', '/s', '/f', 'StudioFlow', '/d'], { encoding: 'utf8' })
  expect(reg.stdout ?? '').not.toMatch(/DisplayName\s+REG_SZ\s+StudioFlow/)
})
