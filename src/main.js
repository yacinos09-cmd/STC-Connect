// STC 3.0 - Client de bureau (Windows / macOS)
// Affiche l'écran d'accueil STC, lit l'adresse du serveur dans config.txt,
// puis ouvre l'application hébergée sur le serveur.

const { app, BrowserWindow, Menu, ipcMain, shell, net, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const APP_NAME = 'STC 3.0';
const SPLASH_MIN_MS = 2200;      // durée minimale d'affichage du logo
const CONNECT_TIMEOUT_MS = 6000; // délai max pour joindre le serveur
const DEFAULT_SERVER = 'http://192.168.1.10:8000';

app.setName(APP_NAME);

let mainWindow = null;
let serverUrl = null;
let onAppPage = false;

// ------------------------------------------------------------------
//  config.txt
// ------------------------------------------------------------------

// Emplacements possibles de config.txt :
//  - Windows : à côté de STC 3.0.exe (ou de la version portable)
//  - Mac     : à côté de « STC 3.0.app »
//  - partout : dossier de données de l'utilisateur (toujours modifiable)
// Si plusieurs existent, le plus récemment modifié est utilisé.
function preferredConfigPath() {
  if (process.env.PORTABLE_EXECUTABLE_DIR) {
    return path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'config.txt');
  }
  if (!app.isPackaged) return path.resolve(__dirname, '..', 'config.txt');
  if (process.platform === 'win32') return path.join(path.dirname(process.execPath), 'config.txt');
  return userConfigPath();
}

function candidateConfigPaths() {
  const list = [preferredConfigPath()];
  if (process.platform === 'darwin' && app.isPackaged) {
    // .../STC 3.0.app/Contents/MacOS/STC 3.0 -> dossier qui contient le .app
    list.push(path.resolve(path.dirname(process.execPath), '..', '..', '..', 'config.txt'));
  }
  list.push(userConfigPath());
  return [...new Set(list.map((p) => path.resolve(p)))];
}

function userConfigPath() {
  return path.join(app.getPath('userData'), 'config.txt');
}

function findConfigFile() {
  let best = null;
  let bestTime = -1;
  for (const p of candidateConfigPaths()) {
    try {
      const st = fs.statSync(p);
      if (st.isFile() && st.mtimeMs > bestTime) { best = p; bestTime = st.mtimeMs; }
    } catch (_) { /* absent */ }
  }
  return best;
}

function normalizeUrl(raw) {
  let s = String(raw || '').trim().replace(/^["']|["']$/g, '');
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
  try {
    const u = new URL(s);
    return u.origin + (u.pathname === '/' ? '' : u.pathname.replace(/\/$/, ''));
  } catch (_) {
    return null;
  }
}

function parseConfig(text) {
  for (const line of text.split(/\r?\n/)) {
    const l = line.trim();
    if (!l || l.startsWith('#') || l.startsWith(';')) continue;
    const m = l.match(/^(serveur|server|adresse|url)\s*[=:]\s*(.+)$/i);
    const value = m ? m[2] : (l.includes('=') ? null : l);
    const url = normalizeUrl(value);
    if (url) return url;
  }
  return null;
}

function readServerUrl() {
  const file = findConfigFile();
  if (!file) return { url: null, file: null };
  try {
    return { url: parseConfig(fs.readFileSync(file, 'utf8')), file };
  } catch (_) {
    return { url: null, file };
  }
}

function configTemplate(url) {
  return [
    '# ============================================================',
    '#  STC 3.0 - Fichier de configuration',
    '# ============================================================',
    "#  Indiquez ci-dessous l'adresse du serveur STC.",
    '#  Exemples :  serveur=http://192.168.1.10:8000',
    '#              serveur=192.168.1.10:8000',
    '#  Les lignes qui commencent par # sont ignorées.',
    '# ============================================================',
    '',
    `serveur=${url}`,
    ''
  ].join('\r\n');
}

// Enregistre l'adresse dans le config.txt utilisé (ou à l'emplacement
// préféré) ; si le dossier est protégé, dans le dossier utilisateur.
function saveServerUrl(url) {
  const targets = [findConfigFile() || preferredConfigPath(), userConfigPath()];
  for (const t of targets) {
    try {
      fs.mkdirSync(path.dirname(t), { recursive: true });
      let content;
      if (fs.existsSync(t)) {
        const old = fs.readFileSync(t, 'utf8');
        const re = /^(\s*(serveur|server|adresse|url)\s*[=:]).*$/im;
        content = re.test(old) ? old.replace(re, `serveur=${url}`) : configTemplate(url);
      } else {
        content = configTemplate(url);
      }
      fs.writeFileSync(t, content, 'utf8');
      return t;
    } catch (_) { /* dossier protégé : on essaie le suivant */ }
  }
  return null;
}

// ------------------------------------------------------------------
//  Connexion au serveur
// ------------------------------------------------------------------

async function isServerReachable(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONNECT_TIMEOUT_MS);
  try {
    const res = await net.fetch(url, { signal: controller.signal, cache: 'no-store' });
    return res.status > 0; // toute réponse HTTP = serveur joignable
  } catch (_) {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function sendToSplash(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed() && !onAppPage) {
    mainWindow.webContents.send(channel, payload);
  }
}

async function connect({ minSplash = true } = {}) {
  const started = Date.now();
  const cfg = readServerUrl();
  serverUrl = cfg.url;

  if (!serverUrl) {
    if (minSplash) await wait(SPLASH_MIN_MS);
    sendToSplash('splash:error', {
      reason: 'noconfig',
      url: DEFAULT_SERVER,
      configFile: cfg.file || preferredConfigPath()
    });
    return;
  }

  sendToSplash('splash:status', { state: 'connecting', url: serverUrl });
  const ok = await isServerReachable(serverUrl);
  const elapsed = Date.now() - started;
  if (minSplash && elapsed < SPLASH_MIN_MS) await wait(SPLASH_MIN_MS - elapsed);

  if (ok) {
    sendToSplash('splash:status', { state: 'opening', url: serverUrl });
    await wait(350);
    onAppPage = true;
    mainWindow.loadURL(serverUrl);
  } else {
    sendToSplash('splash:error', {
      reason: 'unreachable',
      url: serverUrl,
      configFile: cfg.file || preferredConfigPath()
    });
  }
}

function showSplash(opts = {}) {
  onAppPage = false;
  mainWindow.loadFile(path.join(__dirname, 'splash.html')).then(() => {
    if (opts.settings) {
      const cfg = readServerUrl();
      sendToSplash('splash:error', {
        reason: 'settings',
        url: cfg.url || DEFAULT_SERVER,
        configFile: cfg.file || preferredConfigPath()
      });
    } else {
      connect({ minSplash: opts.minSplash !== false });
    }
  });
}

// ------------------------------------------------------------------
//  Fenêtre principale
// ------------------------------------------------------------------

function isSameServer(target) {
  try {
    return serverUrl && new URL(target).origin === new URL(serverUrl).origin;
  } catch (_) {
    return false;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: APP_NAME,
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  // Garder le titre « STC 3.0 » même si la page en définit un autre
  mainWindow.on('page-title-updated', (e, title) => {
    e.preventDefault();
    mainWindow.setTitle(title && onAppPage ? `${APP_NAME} — ${title}` : APP_NAME);
  });

  // Liens externes -> navigateur par défaut ; liens du serveur -> fenêtre STC
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSameServer(url) || url === 'about:blank') {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1100, height: 800, title: APP_NAME, autoHideMenuBar: true,
          webPreferences: { contextIsolation: true, nodeIntegration: false }
        }
      };
    }
    if (/^(https?|mailto|tel):/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (onAppPage && !isSameServer(url) && /^https?:/i.test(url)) {
      e.preventDefault();
      shell.openExternal(url);
    }
  });

  // Perte de connexion pendant l'utilisation -> retour à l'écran d'accueil
  mainWindow.webContents.on('did-fail-load', (_e, code, _desc, _url, isMainFrame) => {
    if (onAppPage && isMainFrame && code !== -3 /* ABORTED */) {
      showSplash({ minSplash: false });
    }
  });

  showSplash();
}

// ------------------------------------------------------------------
//  Menu
// ------------------------------------------------------------------

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{
      label: APP_NAME,
      submenu: [
        { role: 'about', label: `À propos de ${APP_NAME}` },
        { type: 'separator' },
        { role: 'hide', label: `Masquer ${APP_NAME}` },
        { role: 'hideOthers', label: 'Masquer les autres' },
        { role: 'unhide', label: 'Tout afficher' },
        { type: 'separator' },
        { role: 'quit', label: `Quitter ${APP_NAME}` }
      ]
    }] : []),
    {
      label: 'Fichier',
      submenu: [
        { label: 'Accueil', accelerator: 'CmdOrCtrl+Shift+H', click: () => onAppPage && serverUrl ? mainWindow.loadURL(serverUrl) : showSplash() },
        { label: 'Se reconnecter au serveur', accelerator: 'CmdOrCtrl+Shift+R', click: () => showSplash({ minSplash: false }) },
        { type: 'separator' },
        { label: "Changer l'adresse du serveur…", accelerator: 'CmdOrCtrl+,', click: () => showSplash({ settings: true }) },
        { label: 'Ouvrir le dossier de config.txt', click: openConfigFolder },
        { type: 'separator' },
        { label: 'Imprimer…', accelerator: 'CmdOrCtrl+P', click: () => mainWindow.webContents.print() },
        ...(isMac ? [] : [{ type: 'separator' }, { role: 'quit', label: 'Quitter' }])
      ]
    },
    {
      label: 'Édition',
      submenu: [
        { role: 'undo', label: 'Annuler' },
        { role: 'redo', label: 'Rétablir' },
        { type: 'separator' },
        { role: 'cut', label: 'Couper' },
        { role: 'copy', label: 'Copier' },
        { role: 'paste', label: 'Coller' },
        { role: 'selectAll', label: 'Tout sélectionner' }
      ]
    },
    {
      label: 'Affichage',
      submenu: [
        { label: 'Précédent', accelerator: isMac ? 'Cmd+[' : 'Alt+Left', click: () => mainWindow.webContents.navigationHistory.canGoBack() && mainWindow.webContents.navigationHistory.goBack() },
        { label: 'Suivant', accelerator: isMac ? 'Cmd+]' : 'Alt+Right', click: () => mainWindow.webContents.navigationHistory.canGoForward() && mainWindow.webContents.navigationHistory.goForward() },
        { role: 'reload', label: 'Actualiser' },
        { type: 'separator' },
        { role: 'zoomIn', label: 'Agrandir' },
        { role: 'zoomOut', label: 'Réduire' },
        { role: 'resetZoom', label: 'Taille normale' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Plein écran' },
        { role: 'toggleDevTools', label: 'Outils de développement' }
      ]
    },
    {
      label: 'Aide',
      submenu: [
        {
          label: `À propos de ${APP_NAME}`,
          click: () => dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: APP_NAME,
            message: `${APP_NAME} — Service Technico-Commercial`,
            detail: `Version ${app.getVersion()}\nServeur : ${serverUrl || 'non configuré'}\nConfiguration : ${findConfigFile() || preferredConfigPath()}`
          })
        }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function openConfigFolder() {
  let file = findConfigFile();
  if (!file) file = saveServerUrl(DEFAULT_SERVER);
  if (file) shell.showItemInFolder(file);
}

// ------------------------------------------------------------------
//  Échanges avec l'écran d'accueil
// ------------------------------------------------------------------

ipcMain.handle('splash:info', () => ({ version: app.getVersion(), platform: process.platform }));
ipcMain.handle('splash:retry', () => { connect({ minSplash: false }); return true; });
ipcMain.handle('splash:save', (_e, raw) => {
  const url = normalizeUrl(raw);
  if (!url) return { ok: false, message: 'Adresse invalide. Exemple : 192.168.1.10:8000' };
  const file = saveServerUrl(url);
  if (!file) return { ok: false, message: "Impossible d'écrire le fichier config.txt." };
  connect({ minSplash: false });
  return { ok: true, file };
});
ipcMain.handle('splash:openConfig', () => { openConfigFolder(); return true; });
ipcMain.handle('splash:quit', () => app.quit());

// ------------------------------------------------------------------
//  Démarrage
// ------------------------------------------------------------------

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    app.setAboutPanelOptions({ applicationName: APP_NAME, applicationVersion: app.getVersion(), copyright: 'STC - Service Technico-Commercial' });
    buildMenu();
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });

  app.on('window-all-closed', () => app.quit());
}
