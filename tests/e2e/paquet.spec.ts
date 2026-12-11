import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'

// Démarrage de l'application empaquetée (après npm run dist:win), sans l'installer.
const exe = resolve(__dirname, '../../release/win-unpacked/StudioFlow.exe')

test.skip(!existsSync(exe), 'Application empaquetée absente : lancer npm run dist:win')

test('l’application empaquetée démarre, ouvre SQLite et rend une vidéo', async () => {
  test.setTimeout(180_000)
  const root = mkdtempSync(join(tmpdir(), 'StudioFlow paquet é '))
  try {
    const app = await electron.launch({
      executablePath: exe,
      env: { ...process.env, STUDIOFLOW_USER_DATA: join(root, 'profil'), STUDIOFLOW_E2E: '1', STUDIOFLOW_HIDDEN: '1', ELECTRON_RENDERER_URL: '' }
    })
    const page = await app.firstWindow()
    await page.getByLabel('Chemin du dossier de données').fill(join(root, 'Données'))
    await page.getByRole('button', { name: 'Utiliser ce dossier' }).click()
    await page.getByPlaceholder('Histoires du soir').fill('Chaîne paquet')
    await page.getByRole('button', { name: 'Créer la chaîne' }).click()
    await page.getByRole('button', { name: 'Réglages' }).click()
    await page.getByRole('button', { name: 'Lancer l’essai muet' }).click()
    await expect(page.getByTestId('render-result')).toContainText('120 images', { timeout: 150_000 })
    // Démarrage avec Windows proposé dans l'application installée (non activé ici : cela modifierait le registre).
    await expect(page.getByRole('checkbox', { name: /Lancer StudioFlow à l’ouverture de session Windows/ })).toBeEnabled()
    await app.close()
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 })
  }
})
