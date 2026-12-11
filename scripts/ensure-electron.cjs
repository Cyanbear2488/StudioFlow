// Electron 45 ne télécharge plus son binaire à l'installation (et les npm récents bloquent les scripts
// d'installation des dépendances). Ce script le télécharge s'il manque ; il ne fait rien s'il est déjà là.
const { existsSync, readFileSync } = require('node:fs')
const { join } = require('node:path')
const { spawnSync } = require('node:child_process')

const dir = join(__dirname, '..', 'node_modules', 'electron')
if (!existsSync(join(dir, 'install.js'))) {
  console.error('Electron absent de node_modules : lance d’abord « npm ci ».')
  process.exit(1)
}
const pathFile = join(dir, 'path.txt')
const installed = existsSync(pathFile) && existsSync(join(dir, 'dist', readFileSync(pathFile, 'utf8').trim()))
if (installed) process.exit(0)
console.log('Téléchargement du binaire Electron (une seule fois, ~100 Mo)…')
const r = spawnSync(process.execPath, [join(dir, 'install.js')], { stdio: 'inherit' })
if (r.status !== 0) {
  console.error('Échec du téléchargement d’Electron. Rien n’a été modifié dans tes données. Vérifie la connexion puis relance « npm run dev ».')
  process.exit(r.status ?? 1)
}
