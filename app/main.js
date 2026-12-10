// CREATEEZ – main process
// Dashboard (guided steps, gallery, canvas, brand kit, library) + a hidden ChatGPT drawer.
// The app only fills, saves and shows. The user presses Enter, selects copy and clicks download in ChatGPT.

const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, session, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

const PARTITION = 'persist:chatgpt';
const SUBS = ['outputs', 'references', 'benchmarks', 'sketches'];
const PLAN_EXT = /\.(md|markdown|csv|tsv|txt|json)$/i;
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|svg)$/i;
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };

let mainWindow;
let currentProjectDir = null;

// ---------- project ----------

function bundledProjectsDir() {
  return app.isPackaged ? path.join(process.resourcesPath, 'projects') : path.join(__dirname, '..', 'projects');
}

function defaultProjectDir() {
  const name = 'Litovation.createez';
  if (!app.isPackaged) return path.join(bundledProjectsDir(), name);
  // Installed app: projects live in Documents/CREATEEZ. Copy in any bundled files the user doesn't have yet
  // (never overwrites their own edits), so updates can add new prompts and folders.
  const target = path.join(app.getPath('documents'), 'CREATEEZ', name);
  const source = path.join(bundledProjectsDir(), name);
  fs.cpSync(source, target, { recursive: true, force: false, errorOnExist: false });
  updatePrompts(source, target);
  return target;
}

// When an app update ships better prompts, replace the project's prompts once (the old ones are kept in a backup folder).
function updatePrompts(source, target) {
  try {
    const bundled = JSON.parse(fs.readFileSync(path.join(source, 'project.json'), 'utf8'));
    const manifest = path.join(target, 'project.json');
    const mine = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    if ((mine.promptsVersion || 0) >= (bundled.promptsVersion || 0)) return;
    const promptDir = path.join(target, 'prompts');
    if (fs.existsSync(promptDir)) fs.cpSync(promptDir, path.join(target, `prompts-old-v${mine.promptsVersion || 1}`), { recursive: true });
    fs.cpSync(path.join(source, 'prompts'), promptDir, { recursive: true, force: true });
    mine.promptsVersion = bundled.promptsVersion;
    fs.writeFileSync(manifest, JSON.stringify(mine, null, 2) + '\n');
  } catch (err) { console.log('prompt update skipped', err.message); }
}

function parseFrontmatter(raw) {
  const meta = {};
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { meta, body: raw.trim() };
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: m[2].trim() };
}

function loadProject(dir) {
  const manifest = path.join(dir, 'project.json');
  if (!fs.existsSync(manifest)) throw new Error(`No project.json in ${dir}`);
  const project = JSON.parse(fs.readFileSync(manifest, 'utf8'));

  const presetDir = path.join(dir, 'presets');
  project.presets = fs.existsSync(presetDir)
    ? fs.readdirSync(presetDir).filter((f) => f.endsWith('.md')).sort().map((f) => {
        const { meta, body } = parseFrontmatter(fs.readFileSync(path.join(presetDir, f), 'utf8'));
        return { id: path.basename(f, '.md'), name: meta.name || path.basename(f, '.md'), description: meta.description || '', skill: (meta.skill || '').replace(/^\$/, ''), body };
      })
    : [];

  project.prompts = {};
  const promptDir = path.join(dir, 'prompts');
  if (fs.existsSync(promptDir)) {
    for (const f of fs.readdirSync(promptDir).filter((f) => f.endsWith('.md'))) {
      project.prompts[path.basename(f, '.md')] = fs.readFileSync(path.join(promptDir, f), 'utf8');
    }
  }

  for (const sub of SUBS) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  fs.mkdirSync(path.join(dir, 'brand'), { recursive: true });
  currentProjectDir = dir;
  project.brandDocs = listBrandDocs();
  project.dir = dir;
  return project;
}

// ---- brand documents (guidelines, tone docs, PDFs…) in <project>/brand ----
const TEXT_DOC = /\.(md|markdown|txt|json|csv)$/i;
function listBrandDocs() {
  if (!currentProjectDir) return [];
  const dir = path.join(currentProjectDir, 'brand');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => !f.startsWith('.')).sort().map((f) => {
    const p = path.join(dir, f);
    const isText = TEXT_DOC.test(f);
    return { name: f, path: p, isText, size: fs.statSync(p).size, text: isText ? fs.readFileSync(p, 'utf8') : null };
  });
}

// ---- image naming: the dashboard says what is being made; saved images are numbered under that name ----
let naming = { prefix: 'image', slot: 'img' };   // e.g. { prefix: 'carousel-02', slot: 'slide' }
function nextImageName(ext) {
  const dir = subDir('outputs');
  const taken = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.startsWith(naming.prefix + '_' + naming.slot + '-')).length : 0;
  return `${naming.prefix}_${naming.slot}-${String(taken + 1).padStart(2, '0')}${ext.toLowerCase()}`;
}

const subDir = (sub) => path.join(currentProjectDir, SUBS.includes(sub) ? sub : 'outputs');

function listImages(sub) {
  if (!currentProjectDir) return [];
  const dir = subDir(sub);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => IMAGE_EXT.test(f))
    .map((f) => ({ name: f, path: path.join(dir, f), mtime: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
}

function uniquePath(dir, name) {
  let target = path.join(dir, name);
  const ext = path.extname(name), stem = path.basename(name, ext);
  for (let n = 1; fs.existsSync(target); n++) target = path.join(dir, `${stem}-${n}${ext}`);
  return target;
}

const insideProject = (p) => currentProjectDir && path.resolve(p).startsWith(path.resolve(currentProjectDir) + path.sep);

// ---------- window ----------

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600, height: 960, minWidth: 1200, minHeight: 720,
    backgroundColor: '#07070a',
    title: 'CREATEEZ',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
    },
  });
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

function isLoggedInCookie(c) {
  return /chatgpt\.com$/.test(c.domain.replace(/^\./, '')) && /next-auth\.session-token/.test(c.name);
}

function setupChatSession() {
  const ses = session.fromPartition(PARTITION);
  ses.setUserAgent(ses.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?createez-portal\/\S+/, ''));

  // Images downloaded in ChatGPT go straight into the project's outputs and show up in the dashboard.
  // Downloads from ChatGPT: images -> outputs (shown in the dashboard); content plans (.md/.csv/.txt/.json) -> bulk.
  ses.on('will-download', (_e, item) => {
    if (!currentProjectDir) return;
    const original = item.getFilename();
    const isPlan = PLAN_EXT.test(original);
    const outDir = isPlan ? path.join(currentProjectDir, 'bulk') : subDir('outputs');
    fs.mkdirSync(outDir, { recursive: true });
    // Images are named by the app after what's being made (e.g. carousel-02_slide-03.png), so it knows where they belong.
    const name = isPlan ? original : nextImageName(path.extname(original) || '.png');
    const savePath = uniquePath(outDir, name);
    item.setSavePath(savePath);
    item.once('done', (_ev, state) => {
      if (state !== 'completed' || !mainWindow) return;
      mainWindow.webContents.send(isPlan ? 'plan-downloaded' : 'outputs-changed', savePath);
    });
  });

  // ChatGPT may use the microphone (its dictation button), the clipboard (its copy buttons) and fullscreen.
  const CHATGPT = /^https:\/\/([a-z0-9-]+\.)*chatgpt\.com(\/|$)/;
  const ALLOWED = new Set(['media', 'clipboard-sanitized-write', 'fullscreen']);
  ses.setPermissionRequestHandler((wc, permission, cb, details) => cb(ALLOWED.has(permission) && CHATGPT.test(details.requestingUrl || wc.getURL() || '')));
  ses.setPermissionCheckHandler((_wc, permission, origin) => ALLOWED.has(permission) && CHATGPT.test(origin || ''));

  // Tell the dashboard when the user logs in or out, so it can tuck ChatGPT away after login.
  ses.cookies.on('changed', (_e, cookie, _cause, removed) => {
    if (isLoggedInCookie(cookie) && mainWindow) mainWindow.webContents.send('auth-changed', !removed);
  });
}

app.on('web-contents-created', (_e, contents) => {
  if (contents.getType() !== 'webview') return;
  contents.setWindowOpenHandler(() => ({
    action: 'allow',
    overrideBrowserWindowOptions: { width: 1200, height: 850, backgroundColor: '#07070a', webPreferences: { partition: PARTITION } },
  }));
});

// ---------- IPC ----------

ipcMain.handle('project:loadDefault', () => loadProject(defaultProjectDir()));

ipcMain.handle('project:open', async () => {
  const res = await dialog.showOpenDialog(mainWindow, { title: 'Open a .createez project folder', properties: ['openDirectory'] });
  if (res.canceled || !res.filePaths[0]) return null;
  return loadProject(res.filePaths[0]);
});

ipcMain.handle('auth:status', async () => {
  const cookies = await session.fromPartition(PARTITION).cookies.get({});
  return cookies.some(isLoggedInCookie);
});

ipcMain.handle('images:list', (_e, sub) => listImages(sub));

ipcMain.handle('images:add', (_e, sub, filePaths) => {
  if (!currentProjectDir) return [];
  const dir = subDir(sub);
  const added = [];
  for (const p of filePaths) {
    if (!IMAGE_EXT.test(p)) continue;
    const target = uniquePath(dir, path.basename(p));
    fs.copyFileSync(p, target);
    added.push(target);
  }
  return added;
});

ipcMain.handle('naming:set', (_e, n) => { naming = { prefix: String(n.prefix || 'image').replace(/[^\w\-]+/g, '-'), slot: String(n.slot || 'img').replace(/[^\w\-]+/g, '-') }; return true; });

// "Get images": on the user's click, fetch the chosen ChatGPT images (with the user's own login) into a
// temporary inbox, so the picker can show them; only the ones the user ticks are saved.
ipcMain.handle('inbox:fetch', async (_e, urls) => {
  if (!currentProjectDir) return [];
  const dir = path.join(currentProjectDir, '.inbox');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const ses = session.fromPartition(PARTITION);
  const out = [];
  for (const [i, url] of urls.slice(0, 40).entries()) {
    try {
      const res = await ses.fetch(url);
      if (!res.ok) continue;
      const type = res.headers.get('content-type') || '';
      if (!type.startsWith('image/')) continue;
      const ext = type.includes('png') ? '.png' : type.includes('webp') ? '.webp' : type.includes('gif') ? '.gif' : '.jpg';
      const p = path.join(dir, `img-${String(i + 1).padStart(2, '0')}${ext}`);
      fs.writeFileSync(p, Buffer.from(await res.arrayBuffer()));
      out.push({ url, path: p });
    } catch (err) { console.log('fetch failed', err.message); }
  }
  return out;
});
ipcMain.handle('inbox:save', (_e, paths) => {
  if (!currentProjectDir) return [];
  const saved = [];
  for (const p of paths) {
    if (!insideProject(p) || !fs.existsSync(p)) continue;
    const target = uniquePath(subDir('outputs'), nextImageName(path.extname(p)));
    fs.renameSync(p, target);
    saved.push(target);
  }
  fs.rmSync(path.join(currentProjectDir, '.inbox'), { recursive: true, force: true });
  return saved;
});

ipcMain.handle('images:delete', (_e, p) => {
  if (insideProject(p) && IMAGE_EXT.test(p)) fs.rmSync(p, { force: true });
  return true;
});

// Base64 for attaching in ChatGPT and for loading into the canvas. Only files inside the open project.
ipcMain.handle('images:read', (_e, filePaths) => filePaths
  .filter((p) => insideProject(p) && IMAGE_EXT.test(p) && fs.existsSync(p))
  .map((p) => ({ name: path.basename(p), path: p, mime: MIME[path.extname(p).toLowerCase()] || 'image/png', b64: fs.readFileSync(p).toString('base64') })));

// Canvas: save the flattened PNG (used as a reference) plus the layers, so the sketch can be reopened and edited.
ipcMain.handle('sketch:save', (_e, { name, pngDataUrl, layers, width, height }) => {
  if (!currentProjectDir) return null;
  const dir = subDir('sketches');
  const safe = (name || 'sketch').replace(/[^\w\- ]+/g, '').trim() || 'sketch';
  const pngPath = uniquePath(dir, `${safe}.png`);
  fs.writeFileSync(pngPath, Buffer.from(pngDataUrl.split(',')[1], 'base64'));
  fs.writeFileSync(pngPath.replace(/\.png$/, '.layers.json'), JSON.stringify({ width, height, layers }));
  return pngPath;
});

ipcMain.handle('sketch:layers', (_e, pngPath) => {
  const json = String(pngPath).replace(/\.png$/i, '.layers.json');
  if (!insideProject(json) || !fs.existsSync(json)) return null;
  return JSON.parse(fs.readFileSync(json, 'utf8'));
});

ipcMain.handle('brand:save', (_e, { brand, skills }) => {
  if (!currentProjectDir) return false;
  const manifest = path.join(currentProjectDir, 'project.json');
  const data = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  data.brand = brand;
  data.skills = skills;
  fs.writeFileSync(manifest, JSON.stringify(data, null, 2) + '\n');
  return true;
});
ipcMain.handle('brand:docs', () => listBrandDocs());
ipcMain.handle('brand:addDocs', (_e, filePaths) => {
  if (!currentProjectDir) return [];
  const dir = path.join(currentProjectDir, 'brand');
  for (const p of filePaths) if (fs.existsSync(p) && fs.statSync(p).isFile()) fs.copyFileSync(p, uniquePath(dir, path.basename(p)));
  return listBrandDocs();
});
ipcMain.handle('brand:saveDoc', (_e, name, text) => {
  if (!currentProjectDir) return [];
  const safe = path.basename(String(name || 'brand-notes.md')).replace(/[^\w\-. ]+/g, '') || 'brand-notes.md';
  const p = path.join(currentProjectDir, 'brand', TEXT_DOC.test(safe) ? safe : safe + '.md');
  fs.writeFileSync(p, text ?? '');
  return listBrandDocs();
});
ipcMain.handle('brand:deleteDoc', (_e, p) => {
  if (insideProject(p) && path.dirname(path.resolve(p)) === path.resolve(currentProjectDir, 'brand')) fs.rmSync(p, { force: true });
  return listBrandDocs();
});
// Bulk content plans in <project>/bulk
ipcMain.handle('bulk:list', () => {
  if (!currentProjectDir) return [];
  const dir = path.join(currentProjectDir, 'bulk');
  fs.mkdirSync(dir, { recursive: true });
  return fs.readdirSync(dir).filter((f) => PLAN_EXT.test(f))
    .map((f) => ({ name: f, path: path.join(dir, f), mtime: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
});
ipcMain.handle('bulk:read', (_e, p) => (insideProject(p) && PLAN_EXT.test(p) && fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null));
ipcMain.handle('bulk:add', (_e, filePaths) => {
  if (!currentProjectDir) return [];
  const dir = path.join(currentProjectDir, 'bulk');
  fs.mkdirSync(dir, { recursive: true });
  const added = [];
  for (const p of filePaths) if (PLAN_EXT.test(p) && fs.existsSync(p)) { const t = uniquePath(dir, path.basename(p)); fs.copyFileSync(p, t); added.push(t); }
  return added;
});
ipcMain.handle('bulk:save', (_e, name, text) => {
  if (!currentProjectDir) return null;
  const safe = (String(name || 'plan').replace(/[^\w\- ]+/g, '').trim() || 'plan') + '.md';
  const p = uniquePath(path.join(currentProjectDir, 'bulk'), safe);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text ?? '');
  return p;
});

ipcMain.handle('file:open', (_e, p) => { if (insideProject(p)) shell.openPath(p); });

ipcMain.handle('folder:open', (_e, sub) => { if (currentProjectDir) shell.openPath(sub ? subDir(sub) : currentProjectDir); });
ipcMain.handle('clipboard:write', (_e, text) => { clipboard.writeText(text); return true; });
ipcMain.handle('clipboard:read', () => clipboard.readText());
ipcMain.handle('clipboard:image', (_e, p) => {
  if (!insideProject(p) || !IMAGE_EXT.test(p) || !fs.existsSync(p)) return false;
  const img = nativeImage.createFromPath(p);
  if (img.isEmpty()) return false;
  clipboard.writeImage(img);
  return true;
});

// ---------- lifecycle ----------

app.whenReady().then(() => {
  setupChatSession();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
