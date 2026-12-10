// CREATEEZ – main process
// Dashboard (guided steps, gallery, canvas, brand kit, library) + a hidden ChatGPT drawer.
// The app only fills, saves and shows. The user presses Enter, selects copy and clicks download in ChatGPT.

const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, session, nativeImage, webContents } = require('electron');
const os = require('os');
const path = require('path');
const fs = require('fs');
const AdmZip = require('adm-zip');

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

  // App defaults first (so a brand pack needs no prompts/ folder), then the project's own templates override them.
  project.prompts = {};
  const defaultPrompts = path.join(bundledProjectsDir(), 'Litovation.createez', 'prompts');
  if (fs.existsSync(defaultPrompts)) for (const f of fs.readdirSync(defaultPrompts).filter((f) => f.endsWith('.md'))) project.prompts[path.basename(f, '.md')] = fs.readFileSync(path.join(defaultPrompts, f), 'utf8');
  const promptDir = path.join(dir, 'prompts');
  if (fs.existsSync(promptDir)) {
    for (const f of fs.readdirSync(promptDir).filter((f) => f.endsWith('.md'))) {
      project.prompts[path.basename(f, '.md')] = fs.readFileSync(path.join(promptDir, f), 'utf8');
    }
  }

  // Brand pack conventions (see docs/BRAND-PACK.md): styles/<id>/style.md with their own benchmarks,
  // characters/<id>/ with an identity master, logo/, research.md. All optional; found by folder, no config needed.
  const rel = (p) => (p ? path.resolve(dir, p) : null);
  const imagesIn = (d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort().map((f) => path.join(d, f)) : []);
  const styleDir = path.join(dir, 'styles');
  if (fs.existsSync(styleDir)) {
    for (const id of fs.readdirSync(styleDir).sort()) {
      const sd = path.join(styleDir, id);
      if (!fs.statSync(sd).isDirectory()) continue;
      const mdFile = ['style.md', `${id}.md`].map((f) => path.join(sd, f)).find((f) => fs.existsSync(f)) || fs.readdirSync(sd).filter((f) => f.endsWith('.md')).map((f) => path.join(sd, f))[0];
      if (!mdFile) continue;
      const { meta, body } = parseFrontmatter(fs.readFileSync(mdFile, 'utf8'));
      project.presets.push({ id, name: meta.name || id, description: meta.description || '', skill: (meta.skill || '').replace(/^\$/, ''), body,
        character: meta.character || '', text: meta.text || '', role: meta.role || '', format: meta.format || '',
        benchmarks: [...imagesIn(path.join(sd, 'benchmarks')), ...imagesIn(sd)].slice(0, 3) });
    }
  }
  const presetDirOk = fs.existsSync(presetDir);
  const legacyMeta = (f) => parseFrontmatter(fs.readFileSync(path.join(presetDir, f), 'utf8')).meta;
  if (presetDirOk) for (const f of fs.readdirSync(presetDir).filter((f) => f.endsWith('.md'))) {
    const pr = project.presets.find((x) => x.id === path.basename(f, '.md')); const m = legacyMeta(f);
    if (!pr) continue;
    pr.character = m.character || ''; pr.text = m.text || ''; pr.role = m.role || ''; pr.format = m.format || '';
    pr.benchmarks = (m.benchmark || m.benchmarks || '').split(',').map((x) => x.trim()).filter(Boolean).map(rel).filter((x) => fs.existsSync(x));
  }

  project.presets.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
  const charDir = path.join(dir, 'characters');
  project.characters = [];
  if (fs.existsSync(charDir)) for (const id of fs.readdirSync(charDir).sort()) {
    const cd = path.join(charDir, id);
    if (!fs.statSync(cd).isDirectory()) continue;
    const imgs = imagesIn(cd);
    const master = imgs.find((f) => /master/i.test(path.basename(f))) || imgs[0];
    const md = fs.readdirSync(cd).find((f) => f.endsWith('.md'));
    const spec = md ? parseFrontmatter(fs.readFileSync(path.join(cd, md), 'utf8')) : { meta: {}, body: '' };
    if (master) project.characters.push({ id, name: spec.meta.name || id, master, spec: spec.body });
  }

  const logoDir = path.join(dir, 'logo');
  const logos = fs.existsSync(logoDir) ? fs.readdirSync(logoDir).filter((f) => IMAGE_EXT.test(f)).sort().map((f) => path.join(logoDir, f)) : [];
  const pick = (re) => logos.filter((f) => re.test(path.basename(f)));
  const onDark = pick(/dark|white|reverse|negative/i), onLight = logos.filter((f) => !onDark.includes(f));
  const pngFirst = (a) => a.find((f) => /\.png$/i.test(f)) || a[0] || null;
  const svgFirst = (a) => a.find((f) => /\.svg$/i.test(f)) || a[0] || null;
  project.logo = { attach: !!project.logo?.attach, light: pngFirst(onLight), dark: pngFirst(onDark), showLight: svgFirst(onLight), showDark: svgFirst(onDark),
    all: logos.filter((f) => /\.(png|jpe?g|webp)$/i.test(f)) };   // every raster version: sent together, ChatGPT picks the one that fits

  const research = path.join(dir, 'research.md');
  project.research = fs.existsSync(research) ? fs.readFileSync(research, 'utf8') : '';

  for (const sub of SUBS) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  fs.mkdirSync(path.join(dir, 'brand'), { recursive: true });
  currentProjectDir = dir;
  project.brandDocs = listBrandDocs();
  project.dir = dir;
  saveSettings({ lastProject: dir });
  // Skills: the names in project.json plus every skill zip in chatgpt/skills/ (so the pack's skills always show up).
  const skillDir = path.join(dir, 'chatgpt', 'skills');
  const zipped = fs.existsSync(skillDir) ? fs.readdirSync(skillDir).filter((f) => /\.zip$/i.test(f)).map((f) => path.basename(f, path.extname(f))) : [];
  project.skills = [...new Set([...(Array.isArray(project.skills) ? project.skills : []), ...zipped].map((k) => String(k).trim()).filter(Boolean))];
  return project;
}

// ---- settings (last opened project) ----
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function loadSettings() { try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch { return {}; } }
function saveSettings(patch) { try { fs.writeFileSync(settingsFile(), JSON.stringify({ ...loadSettings(), ...patch }, null, 2)); } catch {} }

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
    icon: path.join(__dirname, 'assets', 'icon.png'),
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

// Logged in? Ask chatgpt.com's own session endpoint with the user's cookies (a cookie alone can outlive a logout).
// Returns true / false, or null when it can't tell (then the dashboard checks the page itself).
let authState = null;
async function checkAuth() {
  try {
    const res = await session.fromPartition(PARTITION).fetch('https://chatgpt.com/api/auth/session', { headers: { accept: 'application/json' }, cache: 'no-store' });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return null;
    const j = await res.json();
    return !!(j && (j.user || j.accessToken));
  } catch { return null; }
}
async function refreshAuth() {
  const s = await checkAuth();
  if (s !== null && s !== authState) { authState = s; if (mainWindow) mainWindow.webContents.send('auth-changed', s); }
  return s;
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
  let authTimer = null;
  ses.cookies.on('changed', (_e, cookie) => {
    if (!/chatgpt\.com$/.test(cookie.domain.replace(/^\./, ''))) return;
    clearTimeout(authTimer); authTimer = setTimeout(refreshAuth, 1200);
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

ipcMain.handle('project:loadDefault', () => {
  const last = loadSettings().lastProject;
  if (last && fs.existsSync(path.join(last, 'project.json'))) { try { return loadProject(last); } catch {} }
  return loadProject(defaultProjectDir());
});

ipcMain.handle('project:open', async () => {
  const res = await dialog.showOpenDialog(mainWindow, { title: 'Open a .createez project folder', properties: ['openDirectory'] });
  if (res.canceled || !res.filePaths[0]) return null;
  return loadProject(res.filePaths[0]);
});

ipcMain.handle('auth:status', () => refreshAuth());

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
      const m = /^data:(image\/[\w.+-]+);base64,(.+)$/.exec(url);
      if (m) {   // images ChatGPT shows from memory (blob:) arrive as data URLs
        const ext = m[1].includes('png') ? '.png' : m[1].includes('webp') ? '.webp' : m[1].includes('gif') ? '.gif' : '.jpg';
        const p = path.join(dir, `img-${String(i + 1).padStart(2, '0')}${ext}`);
        fs.writeFileSync(p, Buffer.from(m[2], 'base64'));
        out.push({ url: url.slice(0, 64) + url.length, path: p });
        continue;
      }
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

ipcMain.handle('link:litovation', () => shell.openExternal('https://litovation.in/'));
ipcMain.handle('file:open', (_e, p) => { if (insideProject(p)) shell.openPath(p); });

ipcMain.handle('folder:open', (_e, sub) => {
  if (!currentProjectDir) return;
  if (sub === 'chatgpt') { const d = path.join(currentProjectDir, 'chatgpt'); fs.mkdirSync(d, { recursive: true }); return shell.openPath(d); }
  shell.openPath(sub ? subDir(sub) : currentProjectDir);
});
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

// ---------- brand packs: a zipped .createez project (see docs/BRAND-PACK.md) ----------
const packsHome = () => path.join(app.getPath('documents'), 'CREATEEZ');
function safeEntry(name) { const n = name.replace(/\\/g, '/'); return !(n.startsWith('/') || /^[a-z]:/i.test(n) || n.split('/').includes('..')); }

ipcMain.handle('pack:import', async () => {
  const res = await dialog.showOpenDialog(mainWindow, { title: 'Import a brand pack (.zip)', filters: [{ name: 'Brand pack', extensions: ['zip'] }], properties: ['openFile'] });
  if (res.canceled || !res.filePaths[0]) return null;
  const file = path.basename(res.filePaths[0]);
  const listOf = (z) => z.getEntries().filter((e) => !e.isDirectory && !/(^|\/)(__MACOSX|\.DS_Store)/.test(e.entryName));
  const manifestsOf = (list) => list.filter((e) => /(^|\/)project\.json$/i.test(e.entryName)).sort((a, b) => a.entryName.split('/').length - b.entryName.split('/').length);
  let entries = listOf(new AdmZip(res.filePaths[0]));
  let manifests = manifestsOf(entries);
  // A pack zip wrapped inside another zip (e.g. zipped again after download): open the inner one.
  if (!manifests.length) {
    for (const inner of entries.filter((e) => /\.zip$/i.test(e.entryName))) {
      try { const list = listOf(new AdmZip(inner.getData())); const m = manifestsOf(list); if (m.length) { entries = list; manifests = m; break; } } catch {}
    }
  }
  if (entries.some((e) => !safeEntry(e.entryName))) throw new Error('This zip has unsafe file paths. Not imported.');
  if (!manifests.length) {
    if (entries.some((e) => /(^|\/)SKILL\.md$/i.test(e.entryName))) throw new Error(`${file} is a skill, not a brand pack. Use "Add style / skill" instead.`);
    if (entries.some((e) => /(^|\/)style\.md$|(^|\/)character\.md$/i.test(e.entryName))) throw new Error(`${file} is a style or character. Use "Add style / skill" instead.`);
    throw new Error(`${file} is not a CREATEEZ brand pack (no project.json inside). Pick the brand pack zip (e.g. Yuptel-brand-pack.zip), or build one from the template.`);
  }
  // The pack root is the folder holding the shallowest project.json.
  const root = manifests[0].entryName.replace(/project\.json$/i, '');
  let meta = {}; try { meta = JSON.parse(manifests[0].getData().toString('utf8')); } catch { throw new Error('project.json in the zip is not valid JSON.'); }
  const name = String(meta.name || path.basename(root.replace(/\/$/, '')) || 'Brand').replace(/\.createez$/i, '').replace(/[^\w\- ]+/g, '').trim() || 'Brand';
  let target = path.join(packsHome(), `${name}.createez`);
  if (fs.existsSync(target)) {
    const { response } = await dialog.showMessageBox(mainWindow, { type: 'question', buttons: ['Update it', 'Import as a copy', 'Cancel'], defaultId: 0, cancelId: 2,
      message: `${name} already exists.`, detail: 'Update: files from the pack replace the same files in your project. Your outputs, sketches and anything not in the pack stay.\nCopy: a new separate project.' });
    if (response === 2) return null;
    if (response === 1) target = uniquePath(packsHome(), `${name}.createez`);
  }
  fs.mkdirSync(target, { recursive: true });
  for (const e of entries) {
    if (!e.entryName.startsWith(root)) continue;
    const out = path.resolve(target, e.entryName.slice(root.length));
    if (!out.startsWith(path.resolve(target) + path.sep)) continue;
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, e.getData());
  }
  const proj = loadProject(target);
  proj.importedFrom = res.filePaths[0];
  return proj;
});

ipcMain.handle('pack:export', async (_e, { includeOutputs } = {}) => {
  if (!currentProjectDir) return null;
  const name = path.basename(currentProjectDir).replace(/\.createez$/i, '');
  const res = await dialog.showSaveDialog(mainWindow, { title: 'Export brand pack', defaultPath: path.join(app.getPath('documents'), `${name}-brand-pack.zip`), filters: [{ name: 'Zip', extensions: ['zip'] }] });
  if (res.canceled || !res.filePath) return null;
  const zip = new AdmZip();
  const skip = new Set(['.inbox', 'node_modules', ...(includeOutputs ? [] : ['outputs'])]);
  const walk = (d, relDir) => {
    for (const f of fs.readdirSync(d)) {
      if (skip.has(f) && !relDir) continue;
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) walk(p, path.posix.join(relDir, f));
      else zip.addLocalFile(p, path.posix.join(`${name}.createez`, relDir));
    }
  };
  walk(currentProjectDir, '');
  zip.writeZip(res.filePath);
  shell.showItemInFolder(res.filePath);
  return res.filePath;
});

ipcMain.handle('pack:template', async () => {
  const src = app.isPackaged ? path.join(process.resourcesPath, 'brand-pack-template') : path.join(__dirname, '..', 'brand-pack-template');
  const res = await dialog.showSaveDialog(mainWindow, { title: 'Save the brand pack template', defaultPath: path.join(app.getPath('documents'), 'CREATEEZ-brand-pack-template.zip'), filters: [{ name: 'Zip', extensions: ['zip'] }] });
  if (res.canceled || !res.filePath) return null;
  const zip = new AdmZip(); zip.addLocalFolder(src); zip.writeZip(res.filePath);
  shell.showItemInFolder(res.filePath);
  return res.filePath;
});

ipcMain.handle('project:saveSettings', (_e, patch) => {   // logo.attach, defaults.text
  if (!currentProjectDir) return false;
  const manifest = path.join(currentProjectDir, 'project.json');
  const data = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  for (const [k, v] of Object.entries(patch || {})) data[k] = { ...(data[k] || {}), ...v };
  fs.writeFileSync(manifest, JSON.stringify(data, null, 2) + '\n');
  return true;
});
ipcMain.handle('research:save', (_e, text) => {
  if (!currentProjectDir) return false;
  fs.writeFileSync(path.join(currentProjectDir, 'research.md'), String(text ?? ''));
  return true;
});

// ---------- reusable parts: add a style, a ChatGPT skill or a character (zip) to the open pack ----------
function unzipToTemp(zipPath) {
  const zip = new AdmZip(zipPath);
  const entries = zip.getEntries().filter((e) => !e.isDirectory && !/(^|\/)(__MACOSX|\.DS_Store)/.test(e.entryName));
  if (entries.some((e) => !safeEntry(e.entryName))) throw new Error('This zip has unsafe file paths.');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'createez-'));
  for (const e of entries) { const out = path.resolve(tmp, e.entryName); if (!out.startsWith(tmp + path.sep)) continue; fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, e.getData()); }
  return tmp;
}
function findFile(dir, re, depth = 0) {
  if (depth > 3) return null;
  const items = fs.readdirSync(dir);
  const hit = items.find((f) => re.test(f)); if (hit) return path.join(dir, hit);
  for (const f of items) { const p = path.join(dir, f); if (fs.statSync(p).isDirectory()) { const r = findFile(p, re, depth + 1); if (r) return r; } }
  return null;
}
const slugId = (x) => String(x || 'part').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'part';
ipcMain.handle('pack:addPart', async () => {
  if (!currentProjectDir) return null;
  const res = await dialog.showOpenDialog(mainWindow, { title: 'Add a style, ChatGPT skill or character (.zip)', filters: [{ name: 'Zip', extensions: ['zip'] }], properties: ['openFile'] });
  if (res.canceled || !res.filePaths[0]) return null;
  const tmp = unzipToTemp(res.filePaths[0]);
  try {
    const styleMd = findFile(tmp, /^style\.md$/i), skillMd = findFile(tmp, /^SKILL\.md$/), charMd = findFile(tmp, /^character\.md$/i);
    let kind, id;
    if (styleMd) {
      const src = path.dirname(styleMd); id = slugId(path.basename(src)); kind = 'style';
      fs.cpSync(src, path.join(currentProjectDir, 'styles', id), { recursive: true });
    } else if (skillMd) {
      // A ChatGPT skill folder (SKILL.md + assets): becomes a style that calls the skill, with its images as benchmarks.
      const src = path.dirname(skillMd);
      const { meta } = parseFrontmatter(fs.readFileSync(skillMd, 'utf8'));
      id = slugId(meta.name || path.basename(src)); kind = 'skill';
      const dest = path.join(currentProjectDir, 'styles', id);
      fs.mkdirSync(path.join(dest, 'benchmarks'), { recursive: true });
      const imgs = []; const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(png|jpe?g|webp)$/i.test(f)) imgs.push(p); } }; walk(src);
      imgs.sort((a, b) => (/master|approved|palette|style/i.test(path.basename(b)) ? 1 : 0) - (/master|approved|palette|style/i.test(path.basename(a)) ? 1 : 0));
      imgs.slice(0, 2).forEach((f, i) => fs.copyFileSync(f, path.join(dest, 'benchmarks', `${i}-${path.basename(f)}`)));
      fs.writeFileSync(path.join(dest, 'style.md'), `---\nname: ${(meta.name || id).replace(/-/g, ' ')}\ndescription: ${(meta.description || 'ChatGPT skill').split('.')[0]}\nskill: ${meta.name || id}\ntext: free\nrole: STYLE only: colours, characters, line, detail and finish; do not copy its scenes, people or text\n---\nFollow the $${meta.name || id} skill for this style. Use the attached benchmark for finish only.\n`);
      const skills = path.join(currentProjectDir, 'chatgpt', 'skills'); fs.mkdirSync(skills, { recursive: true });
      fs.copyFileSync(res.filePaths[0], uniquePath(skills, path.basename(res.filePaths[0])));
    } else if (charMd) {
      const src = path.dirname(charMd); id = slugId(path.basename(src)); kind = 'character';
      fs.cpSync(src, path.join(currentProjectDir, 'characters', id), { recursive: true });
    } else throw new Error('No style.md, SKILL.md or character.md in this zip.');
    const project = loadProject(currentProjectDir);
    project.added = { kind, id };
    return project;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

// ChatGPT skill zips that come with the pack (to install in ChatGPT itself).
ipcMain.handle('pack:skills', () => {
  if (!currentProjectDir) return [];
  const dir = path.join(currentProjectDir, 'chatgpt'); const out = [];
  const walk = (d) => { if (!fs.existsSync(d)) return; for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.zip$/i.test(f)) out.push(p); } };
  walk(dir);
  return out;
});
ipcMain.handle('pack:setupText', () => {
  if (!currentProjectDir) return '';
  for (const f of ['chatgpt/FIRST-MESSAGE.txt', 'chatgpt/first-message.md', 'FIRST-MESSAGE.txt']) { const p = path.join(currentProjectDir, f); if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8'); }
  return '';
});

// Attach files to ChatGPT's message box (its own upload field), on the user's click. Used to send the brand pack zip.
ipcMain.handle('chat:attachFiles', async (_e, wcId, files) => {
  const wc = webContents.fromId(wcId);
  if (!wc || !/^https:\/\/([a-z0-9-]+\.)*chatgpt\.com\//.test(wc.getURL())) return false;
  const ok = files.filter((f) => fs.existsSync(f));
  if (!ok.length) return false;
  const dbg = wc.debugger;
  try {
    if (!dbg.isAttached()) dbg.attach('1.3');
    const { root } = await dbg.sendCommand('DOM.getDocument', { depth: -1, pierce: true });
    const { nodeIds } = await dbg.sendCommand('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'input[type="file"]' });
    if (!nodeIds.length) return false;
    await dbg.sendCommand('DOM.setFileInputFiles', { nodeId: nodeIds[0], files: ok });
    return true;
  } catch (err) { console.log('attach failed', err.message); return false; }
  finally { try { dbg.detach(); } catch {} }
});
