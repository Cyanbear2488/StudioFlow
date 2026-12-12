import { suggestIdeas } from './adapters/claudeAssist'
import { join } from 'node:path'
import { app, BrowserWindow, Menu, Notification, Tray, nativeImage, powerMonitor, shell } from 'electron'
import { AppContext } from './app/context'
import { makeHandle, registerIpc } from './ipc/handlers'
import { registerProductionIpc } from './ipc/productionHandlers'
import { handleMediaProtocol, registerMediaScheme } from './media/protocol'
import { getEncoders, selectedEncoder, toolAvailability } from './services/diagnostics'
import { registerClaudeIpc } from './ipc/claudeHandlers'
import { registerSkillIpc } from './ipc/skillHandlers'
import { SkillRegistry } from './skills/registry'
import { AppError } from '@shared/result'
import { ProductionRunner } from './production/runner'
import { makeSkillSceneAccess, makeStyleAccess } from './production/skillAccess'
import { WriterRegistry } from './writers/registry'
import { claudeSceneWriter } from './production/skillScene'
import { claudeStatus, runClaudeJson } from './adapters/claude'
import { writeReviewedScript } from './writing/pipeline'
import { profileFor } from './skills/profiles'
import { AutopilotScheduler } from './autopilot/scheduler'
import { AutopilotRepository } from './db/autopilot'
import { registerAutopilotIpc } from './ipc/autopilotHandlers'
import { readFileSync } from 'node:fs'
import { ElevenLabsClient } from './production/voice'
import { SecretStore } from './services/secrets'
import { log } from './log/logger'
import { ConfigStore } from './services/config'
import { trayIconDataUrl } from './tray/icon'
import { registerStartupIpc, STARTUP_ARG } from './ipc/startupHandlers'

// Profil isolé pour les tests e2e (aucune donnée réelle touchée).
if (process.env.STUDIOFLOW_USER_DATA) app.setPath('userData', process.env.STUDIOFLOW_USER_DATA)

const devUrl = process.env.ELECTRON_RENDERER_URL
const rendererFile = join(__dirname, '../renderer/index.html')
const isTrustedSender = (url: string) =>
  devUrl ? url.startsWith(devUrl) : url.startsWith('file://') && decodeURIComponent(url).replaceAll('\\', '/').includes('/renderer/index.html')

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
let runner: ProductionRunner | null = null
let skills: SkillRegistry | null = null
let autopilot: { repo: AutopilotRepository; scheduler: AutopilotScheduler; timer: NodeJS.Timeout } | null = null

registerMediaScheme()

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => showWindow())
  void app.whenReady().then(start)
}

/** Doublure de Claude pour l'assistant et les suggestions en e2e (réponses fixes), ignorée dans l'application empaquetée. */
const e2eAssist = process.env.STUDIOFLOW_E2E === '1' && !app.isPackaged && process.env.STUDIOFLOW_E2E_ASSIST === '1'
const fakeAssistRunner = async (_cmd: string, _args: readonly string[], opts: { stdin?: string | Buffer } = {}) => {
  const suggestions = String(opts.stdin ?? '').includes('trois idées')
  const structured_output = suggestions
    ? { ideas: [1, 2, 3].map((n) => ({ topic: `Idée de doublure numéro ${n}`, why: 'Réponse fixe de test, aucun appel à Claude.' })) }
    : { answer: 'Réponse de doublure : je propose de noter cette idée puis d’ouvrir l’écran Idées.', actions: [{ type: 'note_idea', topic: 'Le phare qui compte les bateaux' }, { type: 'open_view', view: 'ideas' }] }
  return { code: 0, stdout: JSON.stringify({ is_error: false, structured_output }), stderr: '', timedOut: false, cancelled: false, notFound: false, elapsedMs: 1 }
}

/** Doublure de Claude pour l'Autopilot en e2e (texte fixe, aucun appel), ignorée dans l'application empaquetée. */
const e2eAutopilot = process.env.STUDIOFLOW_E2E === '1' && !app.isPackaged && process.env.STUDIOFLOW_E2E_AUTOPILOT === '1'

/** Doublure de page de scène pour les tests e2e, ignorée dans l'application empaquetée. */
const e2eScene = process.env.STUDIOFLOW_E2E === '1' && !app.isPackaged ? process.env.STUDIOFLOW_E2E_SCENE : undefined

/** Contraintes narratives du profil d'exécution du Skill, pour le scénariste et le critique. */
function withConstraints<T extends { dir: string } | null>(skill: T, paths: { skills: string }): T {
  if (!skill) return skill
  try {
    const { profile } = profileFor(skill.dir, join(paths.skills, 'profils'))
    return { ...skill, constraints: profile.narrative || null }
  } catch {
    return skill // profil invalide : signalé à l'étape Scènes, pas ici
  }
}

function start(): void {
  Menu.setApplicationMenu(null)
  const config = new ConfigStore(app.getPath('userData'))
  const ctx = new AppContext(config, app.getVersion())
  const secrets = new SecretStore(app.getPath('userData'))
  const elevenlabs = new ElevenLabsClient(() => secrets.get('elevenlabs'))
  const broadcast = (videoId: string, message?: string) => {
    for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('production:changed', { videoId, message: message ?? null })
  }
  ctx.onWorkspaceChange((ws) => {
    runner?.stop()
    runner = null
    skills = null
    if (autopilot) clearInterval(autopilot.timer)
    autopilot?.scheduler.shutdown()
    autopilot = null
    if (!ws) return
    skills = new SkillRegistry(ws.db, ws.paths, toolAvailability)
    runner = new ProductionRunner({
      db: ws.db,
      paths: ws.paths,
      videos: ws.videos,
      artifacts: ws.artifacts,
      voice: elevenlabs,
      encoder: async () => selectedEncoder(await getEncoders(ws.paths.temp)),
      onChange: broadcast,
      skillScene: makeSkillSceneAccess({
        resolve: (id, style) => {
          if (!skills) throw new AppError({ code: 'workspace.missing', message: 'Registre de Skills indisponible.', kept: 'Rien n’a été lancé.', action: 'Relance StudioFlow.' })
          return skills.resolve(id, style)
        },
        unattended: () => e2eScene !== undefined || ctx.config.get().claudeUnattended,
        status: e2eScene !== undefined ? async () => ({ installed: true, version: 'doublure', loggedIn: true, authMethod: null, plan: null }) : claudeStatus,
        // Doublure de test (jamais dans l'application empaquetée) : la page vient d'un fichier, sans appel à Claude.
        writer: e2eScene !== undefined ? async () => readFileSync(e2eScene, 'utf8') : claudeSceneWriter(runClaudeJson)
      }),
      styleScene: makeStyleAccess({
        unattended: () => e2eScene !== undefined || ctx.config.get().claudeUnattended,
        status: e2eScene !== undefined ? async () => ({ installed: true, version: 'doublure', loggedIn: true, authMethod: null, plan: null }) : claudeStatus,
        writer: e2eScene !== undefined ? async () => readFileSync(e2eScene, 'utf8') : claudeSceneWriter(runClaudeJson)
      }),
      writer: (id) => (id ? new WriterRegistry(ws.paths.writers).get(id) : null),
      skillInfo: (id) => (skills ? skills.info(id) : null),
      // Lancement automatique d'un Skill complet : réglage global ET accord par vidéo (vérifié par le runner).
      claudeUnattended: () => ctx.config.get().claudeUnattended,
      channelBrief: (channelId) => {
        const c = ws.channels.get(channelId)
        return { name: c.name, tone: c.settings.tone, characters: c.settings.characters, rules: c.settings.rules }
      }
    })
    runner.start()

    const repo = new AutopilotRepository(ws.db)
    const scheduler = new AutopilotScheduler({
      ws,
      repo,
      now: () => Date.now(),
      globallyPaused: () => ctx.config.get().automationPaused,
      claudeAllowed: () => e2eAutopilot || ctx.config.get().claudeUnattended,
      claudeReady: e2eAutopilot ? async () => true : async () => {
        const st = await claudeStatus()
        return st.installed && st.loggedIn
      },
      suggest: e2eAutopilot ? async () => [] : async (context, signal) =>
        (await suggestIdeas(join(ws.paths.claude, 'idees-' + Date.now()), context, '', undefined, signal)).map(i => i.topic),
      writeScript: e2eAutopilot
        ? async (r) => ({ title: `Autopilot : ${r.idea}`.slice(0, 120), sentences: ['Ce texte vient d’une doublure de test.', 'Aucun appel à Claude n’a été fait.'], shots: null, extras: null })
        : async (r, signal) => (await writeReviewedScript(join(ws.paths.claude, `autopilot-${new Date().toISOString().replace(/[:.]/g, '-')}`), r, { signal })).script,
      resolveSkill: (id, style) => (id && skills ? withConstraints(skills.resolve(id, style), ws.paths) : null),
      resolveWriter: (id) => (id ? new WriterRegistry(ws.paths.writers).get(id) : null),
      wakeProduction: () => runner?.wake(),
      onChange: (channelId) => {
        for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('autopilot:changed', { channelId })
      }
    })
    scheduler.start()
    // Vérification chaque minute (5 s en e2e) et au réveil du PC ; aucun rattrapage en masse.
    const timer = setInterval(() => void scheduler.tick(), e2eAutopilot ? 5_000 : 60_000)
    autopilot = { repo, scheduler, timer }
    void scheduler.tick()
  })
  powerMonitor.on('resume', () => void autopilot?.scheduler.tick())
  const saved = config.get().dataDir
  if (saved) {
    try {
      ctx.openWorkspace(saved)
    } catch (error) {
      // L'écran Bienvenue réapparaît ; le dossier précédent n'est pas modifié.
      log('error', `Ouverture du dossier de données impossible : ${saved}`, error)
    }
  }
  const handle = makeHandle(isTrustedSender)
  registerIpc(ctx, handle)
  registerProductionIpc(ctx, handle, {
    claudeUnattended: () => e2eScene !== undefined || ctx.config.get().claudeUnattended,
    runner: () => {
      if (!runner) throw new Error('Aucun espace de travail ouvert.')
      return runner
    },
    secrets,
    elevenlabs
  })
  const requireSkills = () => {
    if (!skills) throw new AppError({ code: 'workspace.missing', message: 'Aucun dossier de données n’est configuré.', kept: 'Rien n’a été modifié.', action: 'Termine l’écran Bienvenue.' })
    return skills
  }
  registerClaudeIpc(ctx, handle, (id, style) => (id ? withConstraints(requireSkills().resolve(id, style), ctx.requireWorkspace().paths) : null), e2eAssist ? { assistRunner: fakeAssistRunner } : {})
  registerStartupIpc(handle)
  registerSkillIpc(ctx, handle, requireSkills)
  const requireAutopilot = () => {
    if (!autopilot) throw new AppError({ code: 'workspace.missing', message: 'Aucun dossier de données n’est configuré.', kept: 'Rien n’a été modifié.', action: 'Termine l’écran Bienvenue.' })
    return autopilot
  }
  registerAutopilotIpc(ctx, handle, { repo: () => requireAutopilot().repo, scheduler: () => requireAutopilot().scheduler })
  handleMediaProtocol(ctx)
  createTray(config)
  createWindow(config)
  app.on('before-quit', () => {
    quitting = true
    ctx.close()
  })
}

function createWindow(config: ConfigStore): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'StudioFlow',
    backgroundColor: '#09090B',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false
    }
  })
  const win = mainWindow
  win.once('ready-to-show', () => {
    // Lancé avec Windows : reste dans la zone de notification ; l'Autopilot tourne sans fenêtre.
    if (process.env.STUDIOFLOW_HIDDEN !== '1' && !process.argv.includes(STARTUP_ARG)) win.show()
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!isTrustedSender(url)) e.preventDefault()
  })
  // Fermer la fenêtre réduit dans la zone de notification ; Quitter (menu de l'icône) arrête vraiment.
  win.on('close', (e) => {
    if (quitting || process.env.STUDIOFLOW_E2E === '1') return
    e.preventDefault()
    win.hide()
    if (!config.get().trayNoticeShown && Notification.isSupported()) {
      new Notification({
        title: 'StudioFlow reste ouvert',
        body: 'Les travaux en cours continuent. Clic droit sur l’icône StudioFlow puis « Quitter » pour arrêter.'
      }).show()
      config.update({ trayNoticeShown: true })
    }
  })
  if (devUrl) void win.loadURL(devUrl)
  else void win.loadFile(rendererFile)
}

function showWindow(): void {
  if (!mainWindow) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function createTray(_config: ConfigStore): void {
  tray = new Tray(nativeImage.createFromDataURL(trayIconDataUrl))
  tray.setToolTip('StudioFlow')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Ouvrir StudioFlow', click: showWindow },
      { type: 'separator' },
      {
        label: 'Quitter',
        click: () => {
          quitting = true
          app.quit()
        }
      }
    ])
  )
  tray.on('click', showWindow)
}

app.on('window-all-closed', () => {
  if (quitting || process.env.STUDIOFLOW_E2E === '1') app.quit()
})
