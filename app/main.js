// CREATEEZ Portal – main process
// Left: project panel (brand kit, style presets, brief builder, outputs)
// Right: ChatGPT, loaded in an embedded window with its own saved login.

const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, session } = require('electron');
const path = require('path');
const fs = require('fs');

const PARTITION = 'persist:chatgpt';
let mainWindow;
let currentProjectDir = null;

// ---------- project helpers ----------

function defaultProjectDir() {
  const name = 'Litovation.createez';
  if (!app.isPackaged) return path.join(__dirname, '..', 'projects', name);
  // Installed app: keep projects in Documents/CREATEEZ (writable, easy to find and share).
  // On first run, copy the bundled sample project there.
  const target = path.join(app.getPath('documents'), 'CREATEEZ', name);
  if (!fs.existsSync(target)) fs.cpSync(path.join(process.resourcesPath, 'projects', name), target, { recursive: true });
  return target;
}

// Tiny frontmatter parser for preset .md files: ---\nkey: value\n---\nbody
function parsePreset(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const meta = {};
  let body = raw;
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (m) {
    for (const line of m[1].split(/\r?\n/)) {
      const i = line.indexOf(':');
      if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
    body = m[2];
  }
  return { id: path.basename(file, '.md'), name: meta.name || path.basename(file, '.md'), description: meta.description || '', skill: (meta.skill || '').replace(/^\$/, ''), body: body.trim() };
}

function loadProject(dir) {
  const manifest = path.join(dir, 'project.json');
  if (!fs.existsSync(manifest)) throw new Error(`No project.json in ${dir}`);
  const project = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  const presetDir = path.join(dir, 'presets');
  project.presets = fs.existsSync(presetDir)
    ? fs.readdirSync(presetDir).filter(f => f.endsWith('.md')).sort().map(f => parsePreset(path.join(presetDir, f)))
    : [];
  const wf = path.join(dir, 'workflow.md');
  project.workflow = fs.existsSync(wf) ? fs.readFileSync(wf, 'utf8') : '';
  for (const sub of ['outputs', 'references']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  currentProjectDir = dir;
  project.dir = dir;
  return project;
}

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|svg)$/i;
function listImages(sub) {
  if (!currentProjectDir) return [];
  const dir = path.join(currentProjectDir, sub);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => IMAGE_EXT.test(f))
    .map(f => ({ name: f, path: path.join(dir, f), mtime: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
}

function uniquePath(dir, name) {
  let target = path.join(dir, name);
  const ext = path.extname(name), stem = path.basename(name, ext);
  for (let n = 1; fs.existsSync(target); n++) target = path.join(dir, `${stem}-${n}${ext}`);
  return target;
}

// ---------- window ----------

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 950,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#0d0d12',
    title: 'CREATEEZ',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
    },
  });
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

function setupChatSession() {
  const ses = session.fromPartition(PARTITION);
  // Present as the plain Chromium it is (drop the "Electron/x" token some sites reject).
  ses.setUserAgent(ses.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?createez-portal\/\S+/, ''));

  // Anything downloaded from ChatGPT goes straight into the open project's outputs folder.
  ses.on('will-download', (_e, item) => {
    if (!currentProjectDir) return;
    const outDir = path.join(currentProjectDir, 'outputs');
    fs.mkdirSync(outDir, { recursive: true });
    item.setSavePath(uniquePath(outDir, item.getFilename()));
    item.once('done', (_ev, state) => {
      if (state === 'completed' && mainWindow) mainWindow.webContents.send('outputs-changed');
    });
  });
}

// Popups from ChatGPT (sign-in windows, Pinterest/reference links) open as in-app windows
// sharing the same login session, so everything stays inside the portal.
app.on('web-contents-created', (_e, contents) => {
  if (contents.getType() !== 'webview') return;
  contents.setWindowOpenHandler(() => ({
    action: 'allow',
    overrideBrowserWindowOptions: {
      width: 1200, height: 850, backgroundColor: '#0d0d12',
      webPreferences: { partition: PARTITION },
    },
  }));
});

// ---------- IPC ----------

ipcMain.handle('project:loadDefault', () => loadProject(defaultProjectDir()));

ipcMain.handle('project:open', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Open a .createez project folder',
    properties: ['openDirectory'],
  });
  if (res.canceled || !res.filePaths[0]) return null;
  return loadProject(res.filePaths[0]);
});

ipcMain.handle('images:list', (_e, sub) => listImages(sub === 'references' ? 'references' : 'outputs'));

ipcMain.handle('images:add', (_e, sub, filePaths) => {
  if (!currentProjectDir) return [];
  const dir = path.join(currentProjectDir, sub === 'references' ? 'references' : 'outputs');
  fs.mkdirSync(dir, { recursive: true });
  const added = [];
  for (const p of filePaths) {
    if (!IMAGE_EXT.test(p)) continue;
    const target = uniquePath(dir, path.basename(p));
    fs.copyFileSync(p, target);
    added.push(target);
  }
  return added;
});

// Read project images as base64 so they can be attached in ChatGPT. Only files inside the open project.
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
ipcMain.handle('images:read', (_e, filePaths) => {
  if (!currentProjectDir) return [];
  const root = path.resolve(currentProjectDir) + path.sep;
  return filePaths
    .map((p) => path.resolve(p))
    .filter((p) => p.startsWith(root) && IMAGE_EXT.test(p) && fs.existsSync(p))
    .map((p) => ({ name: path.basename(p), mime: MIME[path.extname(p).toLowerCase()] || 'image/png', b64: fs.readFileSync(p).toString('base64') }));
});

ipcMain.handle('folder:open', (_e, sub) => {
  if (currentProjectDir) shell.openPath(sub ? path.join(currentProjectDir, sub) : currentProjectDir);
});

ipcMain.handle('clipboard:write', (_e, text) => { clipboard.writeText(text); return true; });

// ---------- lifecycle ----------

app.whenReady().then(() => {
  setupChatSession();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
