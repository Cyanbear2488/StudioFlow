// Rendu du moteur intégré : node render.cjs <brief.json> <sortie.mp4>
// Écrit sur la sortie standard des lignes JSON {"progress":0..1,"etaS":n} pour l'interface.
const { bundle } = require('@remotion/bundler')
const { renderMedia, selectComposition } = require('@remotion/renderer')
const path = require('node:path'), fs = require('node:fs'), os = require('node:os')

function findBrowser() {
  const candidates = [process.env.STUDIOFLOW_BROWSER]
  for (const k of ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA']) {
    if (!process.env[k]) continue
    candidates.push(path.join(process.env[k], 'Google/Chrome/Application/chrome.exe'), path.join(process.env[k], 'Microsoft/Edge/Application/msedge.exe'))
  }
  candidates.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
  return candidates.find((p) => p && path.isAbsolute(p) && fs.existsSync(p))
}

async function main() {
  const [input, output] = process.argv.slice(2)
  const props = JSON.parse(fs.readFileSync(input, 'utf8'))
  const browserExecutable = findBrowser()
  if (!browserExecutable) throw Error('Chrome ou Edge requis (ou variable STUDIOFLOW_BROWSER).')
  // Le paquet est construit dans le dossier temporaire de l'utilisateur, jamais dans Program Files.
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studioflow-cinema-'))
  const started = Date.now()
  try {
    const serveUrl = await bundle({ entryPoint: path.join(__dirname, 'scene.jsx'), rootDir: __dirname, enableCaching: false, outDir })
    const gl = process.env.STUDIOFLOW_GL || (process.platform === 'win32' ? 'angle' : 'swangle')
    const options = { serveUrl, inputProps: props, browserExecutable, chromiumOptions: { gl }, timeoutInMilliseconds: 90000 }
    const composition = await selectComposition({ ...options, id: 'Night' })
    let last = -1
    await renderMedia({
      ...options, composition, codec: 'h264', pixelFormat: 'yuv420p', muted: true, concurrency: 1, outputLocation: output, overwrite: true,
      onProgress: ({ progress }) => {
        const pct = Math.floor(progress * 100)
        if (pct === last) return
        last = pct
        const elapsed = (Date.now() - started) / 1000
        const etaS = progress > 0.02 ? Math.round(elapsed / progress - elapsed) : null
        process.stdout.write(JSON.stringify({ progress, etaS }) + '\n')
      }
    })
    process.stdout.write(JSON.stringify({ done: true, gl, elapsedS: Math.round((Date.now() - started) / 1000) }) + '\n')
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true })
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1 })
