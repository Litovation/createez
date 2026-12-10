// CREATEEZ dashboard. One click on a CREATEEZ button = one message filled and sent in ChatGPT.
// No loops, no unattended chains, nothing read back by script: images come in through the user's downloads.
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const api = window.createez;
const wvMain = $('#gpt');        // normal work: ChatGPT in Work mode
const wvBulk = $('#gptBulk');    // bulk runs: its own Codex chat
let wv = wvMain;                 // the chat that sends, mic and "Get images" act on

let project = null;
const attach = new Set();        // image paths to attach to the next ChatGPT message
let job = freshJob();

function freshJob() {
  return { step: 1, type: null, topic: '', copy: '', imagePath: null, presetId: null, format: null, passMark: null, variations: 3, startedAt: Date.now(), benchSent: false, picked: new Set() };
}
let editSource = null;   // image being edited in the Edit studio
let micUsed = false;

// ---------- helpers ----------
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2400);
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fileUrl = (p) => 'file://' + p.split(/[\\/]/).map(encodeURIComponent).join('/').replace(/^\/?([A-Za-z])%3A/, '/$1:') + '?v=' + Date.now() % 1e6;
const fill = (tpl, vars) => (tpl || '').replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '').replace(/\n{3,}/g, '\n\n').trim();
const EXP_ID = '__experiment';
// Experiment: a random new direction. Every style's benchmark is the quality bar only; nothing may look like them.
function experimentPreset() {
  const bench = [];
  for (const x of project?.presets || []) if (x.benchmarks?.[0]) bench.push(x.benchmarks[0]);
  for (const g of generalBench) if (bench.length < 6 && !bench.includes(g)) bench.push(g);
  return {
    id: EXP_ID, name: 'Experiment', experiment: true,
    description: 'Random new direction. Benchmarks are the bar only; must beat all of them.',
    benchmarks: bench.slice(0, 6), character: project?.characters?.[0]?.id || '', text: '',
    role: 'QUALITY BAR ONLY. Do not copy or imitate its layout, scene, composition, props, colour arrangement, characters, type, text or numbers. The new design must look like none of these images and be clearly more professional and polished than every one of them.',
    body: [
      '- Invent a fresh concept and composition of your own that is NOT in any benchmark: a different layout, camera angle, scene and visual idea.',
      '- Stay on brand: brand colours, fonts, tone and every brand rule still apply.',
      '- Quality: premium agency level. Better craft, light, materials, typography spacing and finish than the best benchmark. Never plainer, flatter or more cluttered.',
      '- Before you output, check: does it resemble any benchmark? Is any benchmark better? If yes to either, redesign it first.',
    ].join('\n'),
  };
}
const preset = () => (job.presetId === EXP_ID ? experimentPreset() : project.presets.find((p) => p.id === job.presetId));

// ---------- pages ----------
function showPage(name) {
  $$('.rail-btn[data-page]').forEach((b) => b.classList.toggle('active', b.dataset.page === name));
  $$('.page').forEach((p) => p.classList.toggle('active', p.id === `page-${name}`));
  $('#pageTitle').textContent = { create: 'Create', gallery: 'Gallery', canvas: 'Edit studio', bulk: 'Bulk', library: 'Library', brand: 'Brand kit' }[name];
  if (name === 'gallery' || name === 'library' || name === 'create' || name === 'bulk') refreshImages();
  if (name === 'bulk') renderPlanFiles();
}
$$('.rail-btn[data-page]').forEach((b) => b.addEventListener('click', () => showPage(b.dataset.page)));

// ---------- ChatGPT drawer ----------
function setGpt(open) {
  document.body.classList.toggle('gpt-open', open);
  $('#gptToggleTop').textContent = open ? 'Hide ChatGPT' : 'Open ChatGPT';
}
const gptOpen = () => document.body.classList.contains('gpt-open');
$('#gptEdge').onclick = () => setGpt(!gptOpen());
$('#gptToggleTop').onclick = () => setGpt(!gptOpen());
$('#hideGpt').onclick = () => setGpt(false);
$('#back').onclick = () => wv.canGoBack() && wv.goBack();
$('#reload').onclick = () => wv.reload();
$('#home').onclick = () => { wv.loadURL('https://chatgpt.com/'); workDone = false; codexOn = false; };

// Which chat is in front: Work (normal designs) or Bulk · Codex. Both keep running full-size underneath.
function useChat(which) {
  wv = which === 'bulk' ? wvBulk : wvMain;
  wvMain.classList.toggle('hidden-wv', wv !== wvMain);
  wvBulk.classList.toggle('hidden-wv', wv !== wvBulk);
  $$('#chatTabs button').forEach((b) => b.classList.toggle('active', b.dataset.chat === which));
}
$$('#chatTabs button').forEach((b) => b.onclick = () => { useChat(b.dataset.chat); if (b.dataset.chat === 'bulk') ensureCodex(true); });

// Normal chat runs in ChatGPT's "Work" mode (not "Chat"). One real click on the Work switch, once per page load.
let workDone = false;
function pgWorkSwitch() {
  const els = [...document.querySelectorAll('button, [role="tab"], [role="radio"], [role="option"]')].filter((b) => b.offsetParent);
  const w = els.find((b) => (b.innerText || '').trim() === 'Work');
  if (!w) return null;
  const on = ['aria-selected', 'aria-pressed', 'aria-checked'].some((a) => w.getAttribute(a) === 'true') || /^(active|on|checked)$/.test(w.dataset.state || '');
  const r = w.getBoundingClientRect();
  return { on, x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
async function ensureWorkMode() {
  if (workDone || wv !== wvMain) return;
  try {
    const w = await inPage(pgWorkSwitch);
    if (!w) return;                       // no switch on this screen (e.g. inside an existing chat)
    if (!w.on) { realClick(w.x, w.y); await sleep(500); }
    workDone = true;
  } catch {}
}
wvMain.addEventListener('did-navigate', () => { workDone = false; });

let loggedIn = null;   // null = not known yet
// Getting started: four things to do once, ticked off live. Hidden when all done.
async function renderSetup() {
  if (!project) return;
  const [bench, outs] = await Promise.all([api.listImages('benchmarks'), api.listImages('outputs')]);
  const b = project.brand || {};
  const steps = [
    ['gpt', 'Log in to ChatGPT', 'Once. It hides itself after.', loggedIn],
    ['brand', 'Check your brand kit', 'Colours, fonts, tone, guidelines.', !!(b.colors?.length && b.tone)],
    ['bench', 'Add 2–3 benchmark designs', 'Your quality bar. Library › Benchmarks.', bench.length > 0],
    ['make', 'Make your first design', 'Follow the steps on the left.', outs.length > 0],
  ];
  const done = steps.filter((x) => x[3]).length;
  $('#setup').innerHTML = done === steps.length ? '' : `<h3>Getting started · ${done}/${steps.length}</h3><div class="setup-list">${steps.map(([k, t, d, ok]) =>
    `<button class="setup-item ${ok ? 'ok' : ''}" data-setup="${k}"><i>${ok ? '✓' : ''}</i><span><b>${t}</b><small>${d}</small></span></button>`).join('')}</div>`;
}
$('#setup').addEventListener('click', (e) => {
  const k = e.target.closest('[data-setup]')?.dataset.setup;
  if (k === 'gpt') { useChat('main'); setGpt(true); }
  else if (k === 'brand') showPage('brand');
  else if (k === 'bench') { showPage('library'); setLib('benchmarks'); }
  else if (k === 'make') goStep(1);
});

function setLoggedIn(on) {
  loggedIn = on; renderSetup();
  $('#gptStatus').classList.toggle('on', on);
  $('#gptStatus span').textContent = on ? 'ChatGPT connected' : 'Log in to ChatGPT';
}
// Login state comes from ChatGPT's own session check; if that can't tell, from the page (profile button vs "Log in").
function pgLoggedIn() {
  if (document.querySelector('[data-testid="accounts-profile-button"], [data-testid="profile-button"]')) return true;
  const els = [...document.querySelectorAll('button, a')].filter((b) => b.offsetParent);
  if (els.some((b) => /^(log in|sign up)/i.test((b.innerText || '').trim()))) return false;
  return null;
}
function applyAuth(on) {
  const was = loggedIn;
  if (on === was) return;
  setLoggedIn(on);
  if (on && was === false && gptOpen()) { toast('Logged in. ChatGPT is tucked away on the right.'); setTimeout(() => setGpt(false), 1500); }
  if (on) setTimeout(maybeShowSetup, 1800);
  if (!on && was === true) toast('You are logged out of ChatGPT. Click "Log in to ChatGPT" at the top to log in again.');
}
let authTimer = null;
async function checkAuthNow() {
  let st = null;
  try { st = await api.authStatus(); } catch {}
  if (st === null || st === undefined) { try { st = await wvMain.executeJavaScript(`(${pgLoggedIn.toString()})()`); } catch {} }
  if (st === true || st === false) applyAuth(st);
  return st;
}
api.onAuthChanged((on) => applyAuth(on));
wvMain.addEventListener('did-stop-loading', () => { clearTimeout(authTimer); authTimer = setTimeout(checkAuthNow, 1500); });
$('#gptStatus').addEventListener('click', () => { if (!loggedIn) { useChat('main'); setGpt(true); } });

// Runs INSIDE the ChatGPT page: puts text in the message box, attaches images with a normal paste,
// and (when the user's click asked for it) presses send once uploads are done.
async function fillChatGPT(text, files, autoSend) {
  const box = document.querySelector('#prompt-textarea') ||
    document.querySelector('form [contenteditable="true"], [data-type="unified-composer"] [contenteditable="true"]') ||
    document.querySelector('textarea[name="prompt"]') || document.querySelector('textarea');
  if (!box) return 'nobox';
  box.focus();
  const isField = box.tagName === 'TEXTAREA';
  const current = () => (isField ? box.value : box.innerText) || '';
  const probe = text.slice(0, 25);
  const paste = (dt) => box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  if (text) {
    if (isField) {
      box.setSelectionRange(box.value.length, box.value.length);
      document.execCommand('insertText', false, (box.value ? '\n\n' : '') + text);
      if (!current().includes(probe)) {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, (box.value ? box.value + '\n\n' : '') + text);
        box.dispatchEvent(new Event('input', { bubbles: true }));
      }
    } else {
      const sel = window.getSelection(); sel.selectAllChildren(box); sel.collapseToEnd();
      const t = new DataTransfer(); t.setData('text/plain', text); paste(t);
      if (!current().includes(probe)) document.execCommand('insertText', false, text);
    }
    if (!current().includes(probe)) return 'notext';
  }
  if (files.length) {
    const d = new DataTransfer();
    for (const f of files) {
      const bin = atob(f.b64); const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      d.items.add(new File([bytes], f.name, { type: f.mime }));
    }
    paste(d);
  }
  if (!autoSend) return 'filled';
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(files.length ? 1500 : 300);
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {           // wait for image uploads to finish
    const btn = document.querySelector('#composer-submit-button, button[data-testid="send-button"], form button[aria-label*="Send" i]');
    if (btn && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true') { btn.click(); return 'sent'; }
    await wait(400);
  }
  return 'filled';
}

// ---- Real input into ChatGPT ----
// ChatGPT ignores scripted text and clicks, so each user click on a CREATEEZ button becomes real keyboard,
// paste and mouse input in the ChatGPT pane: type the message, paste the images, press send. One click = one message.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const inPage = (fn, ...args) => wv.executeJavaScript(`(${fn.toString()})(${args.map((a) => JSON.stringify(a)).join(',')})`, true);

// In page: focus the message box and put the caret at the end.
function pgFocusComposer() {
  const box = document.querySelector('#prompt-textarea') ||
    document.querySelector('form [contenteditable="true"], [data-type="unified-composer"] [contenteditable="true"]') ||
    document.querySelector('textarea[name="prompt"]') || document.querySelector('textarea');
  if (!box) return null;
  box.focus();
  if (box.tagName === 'TEXTAREA') box.setSelectionRange(box.value.length, box.value.length);
  else { const s = window.getSelection(); s.selectAllChildren(box); s.collapseToEnd(); }
  return { text: (box.tagName === 'TEXTAREA' ? box.value : box.innerText) || '' };
}
// In page: where is the send button and can it be pressed yet (uploads finished)?
function pgSendButton() {
  const b = document.querySelector('#composer-submit-button, button[data-testid="send-button"], form button[aria-label*="Send" i]');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { enabled: !b.disabled && b.getAttribute('aria-disabled') !== 'true', x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
// In page: find ChatGPT's dictation (mic) button, or the button that finishes dictation.
function pgMicButton(action) {
  const label = (b) => `${b.getAttribute('aria-label') || ''} ${b.title || ''} ${b.dataset.testid || ''}`;
  const all = [...document.querySelectorAll('button')].filter((b) => b.offsetParent);
  const pick = (re, not) => all.find((b) => re.test(label(b)) && !(not && not.test(label(b))));
  const b = action === 'start'
    ? pick(/dictat|speech.?to.?text|microphone/i, /voice mode|start voice|stop|submit/i)
    : pick(/submit dictation|stop dictation|stop recording|done/i) || pick(/dictat/i);
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

// In page: did ChatGPT take the message? (box empty again, or a stop button / new user turn appeared)
function pgWasSent() {
  const box = document.querySelector('#prompt-textarea') ||
    document.querySelector('form [contenteditable="true"], [data-type="unified-composer"] [contenteditable="true"]') ||
    document.querySelector('textarea[name="prompt"]') || document.querySelector('textarea');
  const text = box ? ((box.tagName === 'TEXTAREA' ? box.value : box.innerText) || '').trim() : '';
  const stop = document.querySelector('button[data-testid="stop-button"], button[aria-label*="Stop" i]');
  return !text || !!stop;
}
// In page: last resort, click the send button / submit the form by script.
function pgSubmitScripted() {
  const b = document.querySelector('#composer-submit-button, button[data-testid="send-button"], form button[aria-label*="Send" i]');
  if (b && !b.disabled) { b.click(); return 'clicked'; }
  const f = (document.querySelector('#prompt-textarea') || document.querySelector('textarea'))?.closest('form');
  if (f) { f.requestSubmit(); return 'submitted'; }
  return 'none';
}

function realClick(x, y) {
  x = Math.round(x); y = Math.round(y);
  wv.focus();
  wv.sendInputEvent({ type: 'mouseMove', x, y });
  wv.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
  wv.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
}
function realKey(keyCode, modifiers = []) {
  wv.focus();
  wv.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
  if (keyCode === 'Enter') wv.sendInputEvent({ type: 'char', keyCode: '\r' });
  wv.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
}
// In page: select everything in the message box (so a real Backspace clears old drafts).
function pgSelectAllComposer() {
  const box = document.querySelector('#prompt-textarea') ||
    document.querySelector('form [contenteditable="true"], [data-type="unified-composer"] [contenteditable="true"]') ||
    document.querySelector('textarea[name="prompt"]') || document.querySelector('textarea');
  if (!box) return false;
  box.focus();
  if (box.tagName === 'TEXTAREA') box.setSelectionRange(0, box.value.length);
  else window.getSelection().selectAllChildren(box);
  return true;
}

// ChatGPT stays full-size under the dashboard (an overlay, never minimised), so it can be typed into without opening it.
async function ensureChatReady() {
  if (wv.isLoading()) await new Promise((r) => wv.addEventListener('did-stop-loading', r, { once: true }));
  wv.focus();
  await ensureWorkMode();
}

async function sendToChatGPT(text, paths = [], { send = true, clear = true, chat = 'main', files = [] } = {}) {
  useChat(chat);
  setBusy(true);
  try {
    await ensureChatReady();
    let before = await inPage(pgFocusComposer);
    for (let i = 0; !before && i < 25; i++) { await sleep(400); before = await inPage(pgFocusComposer); }   // page may still be drawing
    if (!before) throw new Error('nobox');
    if (clear && before.text.trim()) {          // remove an old draft (but keep fresh dictation when asked)
      await inPage(pgSelectAllComposer); realKey('Backspace'); await sleep(150);
      before = await inPage(pgFocusComposer);
    }

    // 0. Files (e.g. the brand pack zip) go in through ChatGPT's own upload field.
    if (files.length && !(await api.attachFiles(wv.getWebContentsId(), files))) {
      setGpt(true); toast('Drag the zip into ChatGPT yourself, then press send.');
    }
    // 1. Type the message (real text input).
    if (text) {
      await wv.insertText((before.text.trim() ? '\n\n' : '') + text);
      await sleep(150);
      const after = await inPage(pgFocusComposer);
      if (!after || !after.text.includes(text.slice(0, 20))) {
        // Fallback: the older scripted fill.
        const r = await inPage(fillChatGPT, text, [], false);
        if (r !== 'filled') throw new Error('notext');
      }
    }

    // 2. Paste each image (real paste from the clipboard).
    const imgs = [...new Set(paths)];
    for (const p of imgs) {
      if (!(await api.copyImage(p))) continue;
      await inPage(pgFocusComposer);
      wv.paste();
      await sleep(700);
    }
    if (imgs.length) await api.copy(text || '');   // leave the message text on the clipboard, not the last image

    if (!send) { toast('Ready in ChatGPT. Press Enter there.'); return true; }

    // 3. Press send once it's enabled (waits for image uploads, up to 2 min).
    const t0 = Date.now();
    let btn = await inPage(pgSendButton);
    while ((!btn || !btn.enabled) && Date.now() - t0 < 120000) { await sleep(400); btn = await inPage(pgSendButton); }
    // Try each way of sending until the message box empties (= ChatGPT took the message).
    const attempts = [
      async () => { if (btn && btn.enabled) realClick(btn.x, btn.y); },
      async () => { await inPage(pgFocusComposer); realKey('Enter'); },
      async () => { await inPage(pgSubmitScripted); },
    ];
    let sent = false;
    for (const attempt of attempts) {
      await sleep(250);
      btn = await inPage(pgSendButton);
      await attempt();
      for (let i = 0; i < 10 && !sent; i++) { await sleep(200); sent = await inPage(pgWasSent); }
      if (sent) break;
    }
    if (!sent) { setGpt(true); toast('The message is in ChatGPT but did not send. Press Enter there.'); return true; }

    toast('Sent to ChatGPT.');
    attach.clear(); renderAttach(); refreshImages();   // attachments go with one message only
    return true;
  } catch (err) {
    console.log('send failed', err && (err.stack || err.message || err));
    await api.copy(text);
    setGpt(true);
    toast("Couldn't reach ChatGPT's box. Copied: press Ctrl+V and Enter there.");
    return false;
  } finally { setBusy(false); }
}

// Buttons show "Sending…" while a message goes out, so a second click can't send twice.
const SEND_BUTTONS = ['#askCopy', '#findRefs', '#generate', '#sendEdit', '#askPlan', '#sendNext'];
function setBusy(on) {
  for (const id of SEND_BUTTONS) {
    for (const b of id === '#sendNext' ? $$('[data-send-item], #sendNext') : [$(id)]) { if (!b) continue;
    if (on) { b.dataset.label = b.dataset.label || b.textContent; b.textContent = 'Sending…'; b.disabled = true; }
    else if (b.dataset.label) { b.textContent = b.dataset.label; b.disabled = false; }
  } }
}

// The user selects text in ChatGPT, then clicks: we bring that selection in (like a copy button).
async function grabSelection() {
  let text = '';
  try { text = await wv.executeJavaScript('window.getSelection().toString()'); } catch {}
  text = (text || '').trim();
  if (!text) { setGpt(true); toast('Select the copy text in ChatGPT first, then click again.'); return; }
  $('#approvedCopy').value = text;
  if (job.step !== 2) goStep(2);
  toast('Copy brought in. Edit it if needed, then approve.');
}
$('#grabCopy').onclick = grabSelection;
$('#grabCopy2').onclick = grabSelection;

// ---------- project ----------
function renderProject() {
  $('#projectName').textContent = project.name;
  document.title = `CREATEEZ · ${project.name}`;
  job.presetId = job.presetId || project.presets[0]?.id || null;
  $('#passMark').value = job.passMark ?? project.passMark ?? 80;
  $('#passVal').textContent = `${$('#passMark').value}%`;
  renderPresets();
  renderBrand();
  renderPack();
  if (typeof renderBulkPresets === 'function' && $('#bulkPreset')) renderBulkPresets();
  refreshImages();
  renderJob();
}

function renderPresets() {
  const all = [...project.presets, experimentPreset()];
  $('#presets').innerHTML = all.map((p) =>
    `<button class="preset ${p.experiment ? 'exp' : ''} ${p.id === job.presetId ? 'active' : ''}" data-id="${esc(p.id)}"><b>${p.experiment ? '✦ ' : ''}${esc(p.name)}</b><small>${esc(p.description)}</small></button>`).join('');
}
$('#presets').addEventListener('click', (e) => {
  const b = e.target.closest('.preset'); if (!b) return;
  job.presetId = b.dataset.id; job.useChar = null; job.textMode = null; renderPresets(); renderBench(); syncTextMode(); renderJob();
});

// ---------- brand pack: import / export / template, and what the pack holds ----------
function switchProject(p) {
  project = p; job = freshJob(); job.presetId = p.presets[0]?.id || null; attach.clear(); plan = null;
  renderProject(); renderQueue(); goStep(1); toast(`Opened ${p.name}`);
}
function renderPack() {
  const l = project.logo || {};
  const show = l.showDark || l.dark || l.showLight || l.light;   // the dashboard is dark: prefer the on-dark logo
  $('#projectLogo').classList.toggle('hidden', !show);
  if (show) $('#projectLogo').src = fileUrl(show);
  $('#packLogo').innerHTML = show ? `<img src="${fileUrl(show)}" />` : '<span class="muted">No logo yet: add logo/ to the pack</span>';
  const st = project.presets.filter((x) => x.benchmarks?.length).length;
  $('#packStats').textContent = [
    `${project.presets.length} style${project.presets.length === 1 ? '' : 's'}${st ? ` (${st} with own benchmarks)` : ''}`,
    `${(project.characters || []).length} character${(project.characters || []).length === 1 ? '' : 's'}`,
    `${(project.brandDocs || []).filter((d) => d.isText).length} rule file(s)`,
    project.research?.trim() ? 'Pinterest rules set' : 'no Pinterest rules',
    l.light || l.dark ? 'logo ✓' : 'no logo',
  ].join(' · ');
  $('#packStyles').innerHTML = [
    ...(project.characters || []).map((c) => `<div class="pack-item"><img src="${fileUrl(c.master)}" /><span><b>${esc(c.name)}</b><small>Character master</small></span></div>`),
    ...project.presets.map((x) => `<div class="pack-item">${x.benchmarks?.[0] ? `<img src="${fileUrl(x.benchmarks[0])}" />` : '<i></i>'}<span><b>${esc(x.name)}</b><small>${esc(x.description || 'Style')}${x.character ? ' · with character' : ''}${x.text === 'free' ? ' · no text' : ''}</small></span></div>`),
  ].join('');
  $('#researchText').value = project.research || '';
}
$('#importPack').onclick = async () => {
  try { const p = await api.importPack(); if (p) { switchProject(p); showPage('brand'); toast(`Brand pack imported: ${p.name}`); } }
  catch (err) { toast(String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); }
};
$('#exportPack').onclick = async () => { const f = await api.exportPack({ includeOutputs: false }); if (f) toast('Brand pack exported (without outputs).'); };
$('#packTemplate').onclick = async () => { const f = await api.packTemplate(); if (f) toast('Template saved. Fill it in, zip it, then Import.'); };
$('#saveResearch').onclick = async () => { project.research = $('#researchText').value; await api.saveResearch(project.research); renderPack(); toast('Pinterest rules saved.'); };

// ---------- first-run setup: brand pack in, introduced to ChatGPT once ----------
const setupState = () => JSON.parse(localStorage.getItem('setup') || '{}');
const saveSetup = (patch) => localStorage.setItem('setup', JSON.stringify({ ...setupState(), ...patch }));
function maybeShowSetup() {
  if (setupState().seen || !loggedIn || !$('#setupBox').classList.contains('hidden')) return;
  openSetup(true);
}
function openSetup(intro) {
  $('#setupIntro').classList.toggle('hidden', !intro);
  $('#setupSteps').classList.toggle('hidden', !!intro);
  $('#setupBox').classList.remove('hidden');
  renderSetupSteps();
}
async function renderSetupSteps() {
  const st = setupState();
  const skills = project ? await api.packSkills() : [];
  const mark = (id, ok, text) => { const li = $(id); li.classList.toggle('ok', !!ok); li.querySelector('i').textContent = ok ? '✓' : li.dataset.n || li.querySelector('i').textContent; if (text != null) li.querySelector('small').textContent = text; };
  ['#su-login', '#su-pack', '#su-send', '#su-skills'].forEach((id, i) => { $(id).dataset.n = String(i + 1); });
  mark('#su-login', loggedIn, loggedIn ? 'Connected' : 'Log in once in the ChatGPT panel');
  mark('#su-pack', st.packZip || st.packChosen, st.packZip ? st.packZip.split(/[\\/]/).pop() : `Using ${project?.name || '-'} (or choose a brand .zip)`);
  mark('#su-send', st.sent, st.sent ? 'Sent. Read ChatGPT\'s checklist' : null);
  mark('#su-skills', st.skillsDone, skills.length ? `${skills.length} skill file(s) in the pack` : 'None in this pack: skip');
  $('#suSkills').textContent = skills.length ? 'Show' : 'Skip';
}
$('#openSetup').onclick = () => openSetup(false);
$('#setupSkip').onclick = () => { saveSetup({ seen: true }); $('#setupBox').classList.add('hidden'); toast('You can run setup any time: Setup, bottom left.'); };
$('#setupStart').onclick = () => openSetup(false);
$('#setupClose').onclick = () => { saveSetup({ seen: true }); $('#setupBox').classList.add('hidden'); };
$('#setupDone').onclick = () => { saveSetup({ seen: true, done: true }); $('#setupBox').classList.add('hidden'); showPage('create'); toast('All set. Start with Create.'); };
$('#suLogin').onclick = () => { $('#setupBox').classList.add('hidden'); useChat('main'); setGpt(true); toast('Log in, then click Setup (bottom left) to continue.'); };
$('#suPack').onclick = async () => {
  try {
    const p = await api.importPack();
    if (p) { switchProject(p); saveSetup({ packZip: p.importedFrom, packChosen: true, sent: false }); }
  } catch (err) { toast(String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); }
  renderSetupSteps();
};
$('#suSend').onclick = async () => {
  if (!loggedIn) return toast('Log in to ChatGPT first.');
  const st = setupState();
  const own = (await api.setupText()).trim();
  const msg = own ? `${own}\n\n(Sent by CREATEEZ setup for ${project.name}.)` : fill(project.prompts.setup, baseVars());
  useChat('main');
  wvMain.loadURL('https://chatgpt.com/'); workDone = false;
  await new Promise((r) => wvMain.addEventListener('did-stop-loading', r, { once: true }));
  await sleep(2000);
  const ok = await sendToChatGPT(msg, [], { files: st.packZip ? [st.packZip] : [] });
  if (ok) { saveSetup({ sent: true, packChosen: true }); toast('Sent. ChatGPT replies with a checklist.'); }
  renderSetupSteps();
};
$('#suSkills').onclick = async () => {
  const skills = await api.packSkills();
  if (!skills.length) { saveSetup({ skillsDone: true }); return renderSetupSteps(); }
  api.openFolder('chatgpt');
  useChat('main'); setGpt(true);
  $('#setupBox').classList.add('hidden');
  toast('In ChatGPT: Plugins › Skills › Add › Upload, pick each zip from the folder. Then Setup › Done.');
  saveSetup({ skillsDone: true });
};
$('#addPart').onclick = async () => {
  try {
    const p = await api.addPart();
    if (p) { const a = p.added; switchProject(p); showPage('brand'); toast(a.kind === 'skill' ? `Skill added as style "${a.id}". Install its zip in ChatGPT too (Setup › step 4).` : `${a.kind[0].toUpperCase() + a.kind.slice(1)} "${a.id}" added.`); }
  } catch (err) { toast(String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); }
};

// ---------- brand kit (editable) ----------
function renderBrand() {
  const b = project.brand || {};
  const colorRow = (c = { name: '', hex: '#888888' }) => `
    <div class="color-row"><input type="color" value="${esc(c.hex)}" /><input class="c-name" value="${esc(c.name)}" placeholder="Name" />
    <input class="c-hex" value="${esc(c.hex)}" /><button class="x-btn" title="Remove">✕</button></div>`;
  $('#brandView').innerHTML = `
    <div class="card"><h3>Colours</h3><div id="colorRows">${(b.colors || []).map(colorRow).join('')}</div>
      <button class="btn ghost sm" id="addColor">+ Add colour</button></div>
    <div class="card"><h3>Fonts</h3>
      <label class="lbl first">Headline</label><input id="fontHead" value="${esc(b.fonts?.headline)}" />
      <label class="lbl">Body</label><input id="fontBody" value="${esc(b.fonts?.body)}" /></div>
    <div class="card"><h3>Tone of voice</h3><textarea id="brandTone" rows="6">${esc(b.tone)}</textarea></div>
    <div class="card"><h3>Do <span class="muted">· one per line</span></h3><textarea id="brandDos" rows="6">${esc((b.dos || []).join('\n'))}</textarea></div>
    <div class="card"><h3>Don't <span class="muted">· one per line</span></h3><textarea id="brandDonts" rows="6">${esc((b.donts || []).join('\n'))}</textarea></div>
    <div class="card"><h3>Skills <span class="muted">· one per line</span></h3><textarea id="brandSkills" rows="6">${esc((project.skills || []).join('\n'))}</textarea></div>`;
  $('#addColor').onclick = () => { $('#colorRows').insertAdjacentHTML('beforeend', colorRow()); };
  renderDocs();
}
$('#brandView').addEventListener('input', (e) => {
  const row = e.target.closest('.color-row'); if (!row) return;
  if (e.target.type === 'color') row.querySelector('.c-hex').value = e.target.value;
  if (e.target.classList.contains('c-hex') && /^#[0-9a-f]{6}$/i.test(e.target.value)) row.querySelector('input[type=color]').value = e.target.value;
});
$('#brandView').addEventListener('click', (e) => { if (e.target.closest('.color-row .x-btn')) e.target.closest('.color-row').remove(); });

const lines = (sel) => $(sel).value.split('\n').map((x) => x.trim()).filter(Boolean);
$('#saveBrand').onclick = async () => {
  const brand = {
    colors: [...$$('.color-row')].map((r) => ({ name: r.querySelector('.c-name').value.trim(), hex: r.querySelector('.c-hex').value.trim() })).filter((c) => c.name || c.hex),
    fonts: { headline: $('#fontHead').value.trim(), body: $('#fontBody').value.trim() },
    tone: $('#brandTone').value.trim(),
    dos: lines('#brandDos'),
    donts: lines('#brandDonts'),
  };
  const skills = lines('#brandSkills');
  await api.saveBrand({ brand, skills });
  project.brand = brand; project.skills = skills;
  toast('Brand kit saved');
};

// Documents
let openDoc = null;
async function renderDocs(docs) {
  project.brandDocs = docs || (await api.brandDocs());
  $('#docList').innerHTML = project.brandDocs.length ? project.brandDocs.map((d) => `
    <button class="doc ${openDoc === d.path ? 'active' : ''}" data-path="${esc(d.path)}"><svg viewBox="0 0 24 24"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v5h6"/></svg>
      <span>${esc(d.name)}<small>${d.isText ? 'Text · used in prompts' : 'File · click to open'} · ${Math.max(1, Math.round(d.size / 1024))} KB</small></span></button>`).join('')
    : '<p class="empty">No documents yet.</p>';
}
function showDoc(d) {
  openDoc = d ? d.path : null;
  $('#docEditor').classList.toggle('hidden', !d);
  if (d) { $('#docName').value = d.name; $('#docText').value = d.text || ''; }
  renderDocs(project.brandDocs);
}
$('#docList').addEventListener('click', (e) => {
  const b = e.target.closest('.doc'); if (!b) return;
  const d = project.brandDocs.find((x) => x.path === b.dataset.path);
  if (d.isText) showDoc(d); else api.openFile(d.path);
});
$('#newDoc').onclick = () => { showDoc({ name: 'new-notes.md', path: null, text: '# Notes\n\n' }); $('#docText').focus(); };
$('#saveDoc').onclick = async () => {
  const name = $('#docName').value.trim() || 'notes.md';
  if (openDoc && !openDoc.endsWith(name)) await api.deleteBrandDoc(openDoc);   // renamed
  const docs = await api.saveBrandDoc(name, $('#docText').value);
  const saved = docs.find((d) => d.name === name || d.name === name + '.md');
  openDoc = saved?.path || null;
  renderDocs(docs); toast('Document saved');
};
$('#deleteDoc').onclick = async () => {
  if (!openDoc) return showDoc(null);
  if (!confirm('Delete this document?')) return;
  const docs = await api.deleteBrandDoc(openDoc);
  showDoc(null); renderDocs(docs);
};

$('#openProject').onclick = async () => {
  try { const p = await api.openProject(); if (p) switchProject(p); }
  catch (err) { toast(err.message); }
};

// ---------- steps ----------
function goStep(n) {
  job.step = n;
  $$('.step').forEach((s) => s.classList.toggle('hidden', +s.dataset.step !== n));
  $$('#stepper button').forEach((b) => {
    const s = +b.dataset.step;
    b.classList.toggle('current', s === n);
    b.classList.toggle('done', s < n);
  });
  if (n === 2) {
    const fromTopic = job.type === 'topic';
    $('#copyFromTopic').classList.toggle('hidden', !fromTopic);
    $('#copyLockedNote').classList.toggle('hidden', fromTopic);
    if (!fromTopic && job.copy) $('#approvedCopy').value = job.copy;
  }
  if (n === 3) renderBench();
  if (n === 4) { renderAttach(); syncTextMode(); }
  if (n === 5) refreshImages();
  renderJob();
  $('.step-area').scrollIntoView({ block: 'start' });
}
$('#stepper').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const s = +b.dataset.step;
  if (s <= job.step || (s === 5)) goStep(s);
});
$$('[data-back]').forEach((b) => (b.onclick = () => goStep(+b.dataset.back)));

// Step 1
$$('#inputType .choice').forEach((b) => b.addEventListener('click', () => {
  job.type = b.dataset.v;
  $$('#inputType .choice').forEach((x) => x.classList.toggle('active', x === b));
  ['topic', 'copy', 'image'].forEach((t) => $(`#in-${t}`).classList.toggle('hidden', t !== job.type));
  renderJob();
}));

function setRefImage(p) {
  job.imagePath = p;
  $('#refImageThumb').innerHTML = p ? `<div class="t"><img src="${fileUrl(p)}" /><button class="x" title="Remove">✕</button></div>` : '';
  renderJob();
}
$('#refImageThumb').addEventListener('click', (e) => { if (e.target.closest('.x')) setRefImage(null); });

$('#toStep2').onclick = () => {
  if (!job.type) return toast('Pick one: scenario, copy or reference image.');
  if (job.type === 'topic') {
    job.topic = $('#topicText').value.trim();
    if (!job.topic) return toast('Describe the scenario or topic first.');
    goStep(2);
  } else if (job.type === 'copy') {
    job.copy = $('#copyInput').value.trim();
    if (!job.copy) return toast('Paste the copy first.');
    goStep(3); // copy is locked: no copy step needed
  } else {
    if (!job.imagePath) return toast('Drop the reference image first.');
    job.copy = $('#imageCopy').value.trim();
    goStep(3);
  }
};

// Step 2
// While waiting for copy, watch the clipboard: when the user clicks ChatGPT's copy icon under an option,
// that text drops straight into "Approved copy". Only runs on this step, for up to 15 minutes.
let clipWatch = null;
function stopClipWatch() { clearInterval(clipWatch); clipWatch = null; $('#copyWatchNote').classList.add('hidden'); }
async function startClipWatch() {
  stopClipWatch();
  let last = (await api.readClipboard()) || '';
  const until = Date.now() + 15 * 60 * 1000;
  $('#copyWatchNote').classList.remove('hidden');
  clipWatch = setInterval(async () => {
    if (job.step !== 2 || Date.now() > until) return stopClipWatch();
    const now = ((await api.readClipboard()) || '').trim();
    if (!now || now === last) return;
    last = now;
    if (now.length > 1200 || /^Write social media copy/.test(now)) return;   // ignore our own prompt / huge pastes
    $('#approvedCopy').value = now;
    toast('Copy brought in from ChatGPT. Approve it, or copy another option.');
  }, 700);
}
$('#askCopy').onclick = async () => {
  const text = fill(project.prompts.copy, {
    ...baseVars(), project: project.name, topic: job.topic, format: $('#format').value,
    tone: project.brand?.tone || '', notes: '',
  });
  if (await sendToChatGPT(text)) startClipWatch();
};
$('#approveCopy').onclick = () => {
  const c = $('#approvedCopy').value.trim();
  if (!c) return toast('Bring in or type the copy first.');
  job.copy = c; stopClipWatch(); goStep(3);
};

// Step 3
$('#passMark').oninput = (e) => { job.passMark = +e.target.value; $('#passVal').textContent = `${e.target.value}%`; renderJob(); };
$('#format').onchange = () => { job.format = $('#format').value; renderJob(); };

let benchImages = [];
async function renderBench() {
  generalBench = (await api.listImages('benchmarks')).map((i) => i.path);
  const p = preset();
  benchImages = job.type === 'image' && job.imagePath ? [{ path: job.imagePath }] : styleBench(p).map((path) => ({ path }));
  $('#benchNote').textContent = job.type === 'image' ? 'your reference image: we beat it'
    : p?.experiment ? `${benchImages.length} shown for you only: not sent, so ChatGPT invents something new`
    : p?.benchmarks?.length ? `${benchImages.length} from the ${p.name} style` : `${benchImages.length} from Library › Benchmarks`;
  const chars = project.characters || [];
  $('#charOpt').classList.toggle('hidden', !chars.length);
  const ch = chars.length ? (chars.find((c) => c.id === p?.character) || chars[0]) : null;
  $('#charName').textContent = ch ? ch.name : '';
  $('#useChar').checked = !!activeCharacter();
  $('#logoOpt').classList.toggle('hidden', !logoAvailable());
  $('#useLogo').checked = !!(job.useLogo ?? project.logo?.attach);
  $('#benchThumbs').innerHTML = benchImages.length
    ? benchImages.map((i) => `<div class="t"><img src="${fileUrl(i.path)}" /></div>`).join('')
    : '<p class="empty">No benchmark mockups yet. Add your best references in Library › Benchmarks.</p>';
}
const logoAvailable = () => [project?.logo?.light, project?.logo?.dark].some((f) => f && RASTER.test(f));
$('#useChar').onchange = (e) => { job.useChar = e.target.checked; renderJob(); };
$('#useLogo').onchange = (e) => { job.useLogo = e.target.checked; api.saveSettings({ logo: { attach: e.target.checked } }); project.logo.attach = e.target.checked; };
$('#textMode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; job.textMode = b.dataset.t; syncTextMode(); renderJob(); });
function syncTextMode() { const m = textModeFor(preset()); $$('#textMode button').forEach((x) => x.classList.toggle('active', x.dataset.t === m)); }
function benchmarkLine() {
  if (job.type === 'image') return 'The attached reference image is the benchmark. Create something clearly better than it.';
  if (preset()?.experiment) return 'Experiment: no benchmark images are attached on purpose. Invent something new that looks like none of this brand\'s past posts and is more professional than all of them.';
  if (ownRefs()) return 'My references lead the layout and look (no benchmark images this time). Finish it at top agency quality, better than the references.';

  if (benchImages.length) return 'The attached benchmark image(s) set the quality bar.';
  return 'No benchmark images attached: aim for top-tier Pinterest / Behance quality for this style.';
}
// Copy as quoted lines, one per line, so the image model renders each exactly once (see the prompting playbook).
const textSpec = (copy) => String(copy || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => `"${l.replace(/"/g, '\u201d')}"`).join('\n')
  || '(No copy given: keep text minimal and invent no details.)';
function baseVars() {
  const p = preset();
  const b = project.brand || {};
  const brand = [
    b.colors?.length ? '- Colours: ' + b.colors.map((c) => `${c.name} ${c.hex}`).join(', ') : '',
    b.fonts ? `- Fonts: headline ${b.fonts.headline}; body ${b.fonts.body}` : '',
    b.tone ? `- Tone: ${b.tone}` : '',
    b.dos?.length ? '- Do: ' + b.dos.join('; ') : '',
    b.donts?.length ? "- Don't: " + b.donts.join('; ') : '',
  ].filter(Boolean).join('\n');
  const docs = (project.brandDocs || []).filter((d) => d.isText && d.text?.trim());
  let guide = docs.map((d) => `--- ${d.name} ---\n${d.text.trim()}`).join('\n\n');
  if (guide.length > 6000) guide = guide.slice(0, 6000) + '\n…(trimmed)';
  return {
    project: project.name,
    copy: job.copy || '(No copy given: keep text minimal and invent no details.)',
    text_spec: textSpec(job.copy),
    text_block: textBlock(job.copy, textModeFor(p)),
    text_rule: textModeFor(p) === 'free'
      ? 'No text and no logo in the artwork: render no letters, words, numbers or logos; leave clean space for the quoted lines, which are added later in layout with the logo.'
      : 'Text is exact and verbatim: render each quoted line once, in order, spelled exactly as written, drawn INSIDE the image in the same image generation (never a text-free image with text added later by code or editing; this overrides any earlier "no text" rule). No other words, no labels like "HEADLINE" or "CTA", no duplicate text, no watermark.',
    character_block: (() => { const c = activeCharacter(); return c ? `CHARACTER: ${c.name} (the CHARACTER MASTER image is the identity lock)\n${c.spec || ''}\nKeep the identity exactly. Do not redesign the character.`.trim() : ''; })(),
    research_rules: project.research?.trim() ? `\nRESEARCH RULES (follow these when searching and scoring):\n${project.research.trim()}\n` : '',
    refs_line: (job.refsPicked && !preset()?.experiment ? `- Layout: use the Pinterest references you picked earlier in this chat (they passed ${$('#passMark').value}%). They are the layout source.\n` : '') + `- Quality bar: ${benchmarkLine()}`,
    text_details: textModeFor(p) === 'free'
      ? '- Keep the planned copy area clean, calm and big enough for the lines above.'
      : '- Clear hierarchy: headline, then subline, then details, then CTA. Text 100% readable at phone size.',
    format: $('#format').value,
    preset_name: p ? p.name : 'No style',
    preset_rules: p ? p.body : '-',
    skill_line: p?.skill ? `- Use the skill **$${p.skill}** for this style.` : '',
    passmark: $('#passMark').value,
    benchmark_line: benchmarkLine(),
    variations: job.variations,
    copy_skills: (project.skills || []).length ? `Use these skills for the copy: ${project.skills.map((k) => '$' + k).join(', ')}.` : '',
    brand: guide ? `${brand}\n\nBRAND GUIDELINES (from the brand documents):\n${guide}` : brand,
  };
}
$('#findRefs').onclick = async () => {
  await renderBench();
  const ok = await sendToChatGPT(fill(project.prompts.refs, baseVars()), designFiles({ refsOnly: true }).map((x) => x.path));
  if (ok) job.benchSent = true;
};
$('#refsOk').onclick = () => { job.refsPicked = true; renderJob(); goStep(4); };
$('#skipRefs').onclick = () => { job.refsPicked = false; renderJob(); goStep(4); };

// Step 4
$('#variations').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  job.variations = +b.dataset.v;
  $$('#variations button').forEach((x) => x.classList.toggle('active', x === b));
  renderJob();
});
function renderAttach() {
  const items = [...attach];
  $('#attachThumbs').innerHTML = items.length
    ? items.map((p) => `<div class="t"><img src="${fileUrl(p)}" /><button class="x" data-p="${esc(p)}" title="Remove">✕</button></div>`).join('')
    : '<p class="empty">Nothing attached. Optional: sketch on the Canvas or pick images in Gallery / Library.</p>';
  renderJob();
}
$('#attachThumbs').addEventListener('click', (e) => { const x = e.target.closest('.x'); if (x) { attach.delete(x.dataset.p); renderAttach(); refreshImages(); } });

// ---- Which images go with a message, in order, and what each one is for (playbook: name every image's role) ----
let generalBench = [];   // Library › Benchmarks (used when a style has no benchmarks of its own)
const RASTER = /\.(png|jpe?g|webp)$/i;
function activeCharacter() {
  const chars = project?.characters || [];
  if (!chars.length) return null;
  const p = preset();
  const wanted = p?.character && !/^(none|no|false)$/i.test(p.character);
  const on = job.useChar ?? !!wanted;
  if (!on) return null;
  return chars.find((c) => c.id === p?.character || c.name.toLowerCase() === String(p?.character || '').toLowerCase()) || chars[0];
}
const styleBench = (p) => (p?.experiment ? p.benchmarks : p?.benchmarks?.length ? p.benchmarks.slice(0, 2) : generalBench.slice(0, 3));
function logoFiles() {
  const l = project?.logo || {};
  if (!(job.useLogo ?? l.attach)) return [];
  const all = l.all?.length ? l.all : [l.light, l.dark].filter(Boolean);
  const kind = (f) => (/dark|white|reverse|negative/i.test(f.split(/[\\/]/).pop()) ? 'for dark backgrounds'
    : /light/i.test(f.split(/[\\/]/).pop()) ? 'for light backgrounds' : 'alternative version');
  return all.filter((f) => RASTER.test(f)).map((f) => [f, `official logo ${kind(f)}`]);
}
// One logo, the one that stands out on its background.
function logoRule(files) {
  if (!files.some((x) => /official logo/.test(x.role))) return '';
  return '\n- LOGO: use exactly ONE of the logo images, the one with the strongest contrast against the area behind it (light or pastel area: the light-background logo; dark or purple area: the dark-background logo). It must be clearly readable at phone size: never low contrast, never yellow on pastel, never dark on dark.';
}
// The user's own references (attached images, or Pinterest picks earlier in the chat) lead the layout.
// Then the zip's benchmark images are NOT attached, so ChatGPT isn't torn between two sets of images.
const ownRefs = () => attach.size > 0 || !!job.refsPicked;
function designFiles({ bulk = false, refsOnly = false } = {}) {
  const list = [];
  const add = (path, role) => { if (path && !list.some((x) => x.path === path)) list.push({ path, role }); };
  const p = preset();
  const ch = refsOnly ? null : activeCharacter();
  if (ch) add(ch.master, `CHARACTER MASTER for ${ch.name}: keep the identity exactly (face, silhouette, outfit, colours, proportions). Do not redesign the character.`);
  if (!bulk && job.type === 'image' && job.imagePath) add(job.imagePath, 'the reference design: make a clearly better design with the same purpose. Do not copy it.');
  else if (!p?.experiment && (bulk || refsOnly || !ownRefs())) for (const b of styleBench(p)) add(b, p?.experiment ? `BENCHMARK, ${p.role}` : p?.role ? `STYLE benchmark for ${p.name}: ${p.role}` : 'benchmark: the quality bar for layout and finish. Match or beat it; do not copy its content, text or numbers.');
  // No text = no logo either.
  if (!refsOnly && textModeFor(p) !== 'free') for (const [f, what] of logoFiles()) add(f, `${what}: place it inside the image in this same generation, as close to the original as possible (no recolouring or distortion).`);
  if (!bulk && !refsOnly) for (const a of attach) add(a, 'my sketch / reference: follow its layout and composition, not its rough look.');
  return list;
}
function rolesText(list) {
  if (!list.length) return '- No images attached.';
  const out = []; let i = 0;
  while (i < list.length) {
    let j = i; while (j + 1 < list.length && list[j + 1].role === list[i].role) j++;
    out.push(`- ${i === j ? `Image ${i + 1}` : `Images ${i + 1}-${j + 1}`} = ${list[i].role}`);
    i = j + 1;
  }
  return out.join('\n');
}
// Text mode: exact copy rendered in the image, or no text (space left for the copy, added later in layout).
const textModeFor = (p) => job.textMode || p?.text || project?.defaults?.text || 'exact';
function textBlock(copy, mode) {
  if (mode === 'free') return `TEXT AND LOGO: none. Render no letters, words, numbers or logos in the artwork (the logo is added later too). Leave clean, calm space for this copy, which is added later in layout:\n${textSpec(copy)}`;
  return `TEXT (exact, verbatim; render each line once, in this order, spelled exactly as written). Draw the text${logoFiles().length ? ' and the logo' : ''} INSIDE the image, in this same image generation. Do not make a text-free image and do not add text or logo afterwards with code, Python or editing. This overrides any earlier "no text" or "add copy later" rule.\n${textSpec(copy)}\nNo other words. Never print labels like "HEADLINE" or "CTA". No duplicate text, no watermark, no invented dates, prices or facts.`;
}
function generateMessage() {
  const vars = baseVars();
  const files = designFiles();
  vars.image_roles = rolesText(files) + logoRule(files) + (files.length > 1
    ? '\n- If images disagree: the character master decides the character; my references decide layout and composition; the brand kit decides colours and type. Never copy text or numbers from any image.'
    : '');
  vars.attachments_line = '';
  return fill(project.prompts.generate, vars);
}
$('#previewPrompt').onclick = () => { const t = $('#genPrompt'); t.value = generateMessage(); t.classList.toggle('hidden'); };
// Exact copy with no copy would send an empty spec: stop and say what to do.
function copyMissing() {
  if (textModeFor(preset()) !== 'exact' || String(job.copy || '').trim()) return false;
  toast('Exact copy is on, but there is no copy. Add it in step 2, or switch to "No text".');
  return true;
}
$('#generate').onclick = async () => {
  if (copyMissing()) return;
  const text = $('#genPrompt').classList.contains('hidden') ? generateMessage() : $('#genPrompt').value;
  const ok = await sendToChatGPT(text, designFiles().map((x) => x.path));
  if (ok) { job.startedAt = job.startedAt || Date.now(); goStep(5); }
};

// Step 5
$('#newJob').onclick = () => {
  job = freshJob();
  job.presetId = project.presets[0]?.id || null;
  attach.clear();
  ['#topicText', '#copyInput', '#imageCopy', '#approvedCopy'].forEach((s) => ($(s).value = ''));
  $$('#inputType .choice').forEach((x) => x.classList.remove('active'));
  ['topic', 'copy', 'image'].forEach((t) => $(`#in-${t}`).classList.add('hidden'));
  setRefImage(null);
  renderPresets(); goStep(1); refreshImages();
};

function renderJob() {
  if (!project) return;
  const typeName = { topic: 'Scenario', copy: 'Copy (locked)', image: 'Reference image' }[job.type] || '–';
  const rows = [
    ['Input', typeName],
    ['Topic', job.type === 'topic' ? job.topic : ''],
    ['Copy', job.copy],
    ['Style', preset()?.name],
    ['Format', $('#format').value.split(' (')[0]],
    ['Pass mark', `${$('#passMark').value}%`],
    ['Variations', job.variations],
    ['Text', textModeFor(preset()) === 'free' ? 'No text, no logo (space left)' : 'Exact copy'],
    ['Layout from', job.type === 'image' ? 'Your reference image' : ownRefs() ? 'Your references (benchmarks not sent)' : preset()?.experiment ? 'New idea (no benchmarks sent)' : 'Style benchmarks'],
    ['Character', activeCharacter()?.name || ''],
    ['Attached', attach.size ? `${attach.size} image(s)` : ''],
  ].filter(([, v]) => v);
  $('#jobSummary').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('');
}

// ---------- images ----------
function tile(i, actions, extraClass = '') {
  return `<div class="tile ${extraClass}" data-path="${esc(i.path)}"><img src="${fileUrl(i.path)}" loading="lazy" title="${esc(i.name)}" />
    <div class="acts">${actions.map(([a, label]) => `<button data-act="${a}">${label}</button>`).join('')}</div></div>`;
}
const attachLabel = (p) => (attach.has(p) ? '✓ Attached' : '+ Attach');

let libSub = 'benchmarks';
async function refreshImages() {
  if (!project) return;
  renderSetup();
  const outputs = await api.listImages('outputs');
  // Latest
  $('#latestOutputs').innerHTML = outputs.slice(0, 9).map((i) => `<img src="${fileUrl(i.path)}" data-zoom="${esc(i.path)}" />`).join('') || '<p class="empty">Nothing yet.</p>';
  // Job results: images downloaded since this job started
  const results = outputs.filter((i) => i.mtime >= job.startedAt - 1000);
  $('#jobResults').innerHTML = results.length
    ? results.map((i) => tile(i, [['pick', job.picked.has(i.path) ? '★ Picked' : 'Pick'], ['paint', 'Edit'], ['attach', attachLabel(i.path)]],
      (job.picked.has(i.path) ? 'picked ' : '') + (attach.has(i.path) ? 'sel' : ''))).join('')
    : '<p class="empty">Waiting for downloads from ChatGPT…</p>';
  // Gallery
  $('#galleryGrid').innerHTML = outputs.length
    ? outputs.map((i) => tile(i, [['paint', 'Edit'], ['attach', attachLabel(i.path)], ['asref', 'Use as reference'], ['delete', 'Delete']], attach.has(i.path) ? 'sel' : '')).join('')
    : '<p class="empty">Images you download in ChatGPT show up here.</p>';
  // Library
  const lib = await api.listImages(libSub);
  $('#libGrid').innerHTML = lib.length
    ? lib.map((i) => tile(i, [['attach', attachLabel(i.path)], ['paint', 'Edit'], ['delete', 'Delete']], attach.has(i.path) ? 'sel' : '')).join('')
    : '<p class="empty">Empty. Drop images above.</p>';
}

document.addEventListener('click', async (e) => {
  const zoom = e.target.closest('[data-zoom], .tile img');
  if (zoom && !e.target.closest('.acts')) {
    const p = zoom.dataset.zoom || zoom.closest('.tile').dataset.path;
    $('#lbImg').src = fileUrl(p); $('#lightbox').classList.remove('hidden'); return;
  }
  const btn = e.target.closest('.tile .acts button'); if (!btn) return;
  const p = btn.closest('.tile').dataset.path;
  const act = btn.dataset.act;
  if (act === 'attach') { attach.has(p) ? attach.delete(p) : attach.add(p); toast(attach.has(p) ? 'Attached to your next new design' : 'Removed'); renderAttach(); refreshImages(); }
  else if (act === 'paint') paint(p);
  else if (act === 'pick') { job.picked.has(p) ? job.picked.delete(p) : job.picked.add(p); refreshImages(); }
  else if (act === 'asref') { $('#newJob').click(); document.querySelector('#inputType [data-v=image]').click(); setRefImage(p); showPage('create'); toast('Set as reference image. Add copy if you have it, then Continue.'); }
  else if (act === 'delete') { if (confirm('Delete this image from the project?')) { await api.deleteImage(p); attach.delete(p); refreshImages(); } }
});
$('#lightbox').onclick = () => $('#lightbox').classList.add('hidden');

// Library tabs
const LIB_HINT = {
  benchmarks: 'Your quality bar. ChatGPT scores Pinterest references against these mockups and only keeps ones that pass.',
  references: 'Any images you want to reuse as references.',
  sketches: 'Canvas sketches. Paint opens them with their layers.',
};
function setLib(sub) {
  libSub = sub;
  $$('#libTabs button').forEach((b) => b.classList.toggle('active', b.dataset.sub === sub));
  $('#libDrop').dataset.sub = sub;
  $('#libHint').textContent = LIB_HINT[sub];
  refreshImages();
}
$('#libTabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setLib(b.dataset.sub); });
$('#libFolder').onclick = () => api.openFolder(libSub);
$$('[data-folder]').forEach((b) => (b.onclick = () => api.openFolder(b.dataset.folder)));

// Drop zones: drag files in, or click to browse.
function wireDrop(zone, onFiles, { accept = 'image/*', multiple = true } = {}) {
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', async (e) => { e.preventDefault(); zone.classList.remove('over'); await onFiles([...e.dataTransfer.files]); });
  zone.addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = accept; input.multiple = multiple;
    input.onchange = () => input.files.length && onFiles([...input.files]);
    input.click();
  });
}
$$('.drop[data-sub]').forEach((z) => wireDrop(z, async (files) => { await api.addImages(z.dataset.sub, files); refreshImages(); toast('Saved to project'); }));
wireDrop($('#refDrop'), async (files) => { const added = await api.addImages('references', files.slice(0, 1)); if (added[0]) setRefImage(added[0]); }, { multiple: false });
wireDrop($('#docDrop'), async (files) => { const docs = await api.addBrandDocs(files); renderDocs(docs); toast('Added to brand documents'); }, { accept: '' });

api.onOutputsChanged(() => { refreshImages(); toast('New image saved to your dashboard'); });

// ---------- edit studio ----------
async function paint(p) {
  showPage('canvas');
  const layers = await api.sketchLayers(p);
  if (layers) await Sketch.loadLayers(layers);
  else { const [img] = await api.readImages([p]); if (img) await Sketch.openImage(`data:${img.mime};base64,${img.b64}`, 'Base image'); }
  editSource = p;
  $('#sketchName').value = p.split(/[\\/]/).pop().replace(/\.\w+$/, '') + '-edit';
  $('#editNote').value = '';
  toast('Paint on it or drop comment pins, then Send edit.');
}

function renderPins(focusN) {
  const pins = Sketch.pins();
  $('#pinCount').textContent = pins.length ? `(${pins.length})` : '';
  $('#pinList').innerHTML = pins.length ? pins.map((p) => `
    <div class="pin" data-n="${p.n}"><b>${p.n}</b><textarea rows="2" placeholder="What should change here?">${esc(p.text)}</textarea><button title="Remove">✕</button><small>${esc(p.where)}</small></div>`).join('')
    : '<p class="empty">No comments yet.</p>';
  if (focusN) { setSide('comments'); $(`.pin[data-n="${focusN}"] textarea`)?.focus(); }
}
Sketch.onPinsChange(renderPins);
$('#pinList').addEventListener('input', (e) => { const row = e.target.closest('.pin'); if (row) Sketch.setPinText(+row.dataset.n, e.target.value); });
$('#pinList').addEventListener('click', (e) => { if (e.target.closest('button')) Sketch.removePin(+e.target.closest('.pin').dataset.n); });

function setSide(which) {
  $$('#sideTabs button').forEach((b) => b.classList.toggle('active', b.dataset.side === which));
  $('#side-comments').classList.toggle('hidden', which !== 'comments');
  $('#side-layers').classList.toggle('hidden', which !== 'layers');
}
$('#sideTabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setSide(b.dataset.side); });

$('#newCanvas').onclick = () => {
  if (!Sketch.isEmpty() && !confirm('Start a new blank canvas? Unsaved work will be lost.')) return;
  const [w, h] = $('#canvasSize').value.split('x').map(Number);
  Sketch.newCanvas(w, h); editSource = null;
};
async function saveSketch(silent) {
  if (Sketch.isEmpty()) { toast('Draw or comment first.'); return null; }
  const p = await api.saveSketch({ name: $('#sketchName').value || 'sketch', ...Sketch.exportData() });
  if (!silent) toast('Saved to Library › Sketches (with layers)');
  refreshImages();
  return p;
}
$('#saveSketch').onclick = () => saveSketch();
$('#useSketch').onclick = async () => {
  const p = await saveSketch(true); if (!p) return;
  attach.add(p); renderAttach();
  toast('Attached to your next new design (Create › Generate).');
};

function editMessage() {
  const pins = Sketch.pins().filter((p) => p.text.trim());
  const note = $('#editNote').value.trim();
  return fill(project.prompts.edit, {
    marks_line: Sketch.hasMarks() ? '- The areas I marked in colour (change only inside them).' : '',
    pins_block: pins.length ? pins.map((p) => `- Pin ${p.n} (${p.where}): ${p.text.trim()}`).join('\n') : '',
    note_line: note ? `- ${note}` : '',
    voice_line: micUsed ? '- What I said by voice (in this message).' : '',
  });
}
async function sendEdit() {
  const pinsWithText = Sketch.pins().filter((p) => p.text.trim()).length;
  if (Sketch.isEmpty() && !editSource) return toast('Open an image first: Gallery or Results › Edit.');
  if (!pinsWithText && !$('#editNote').value.trim() && !micUsed && !Sketch.hasMarks()) return toast('Add a comment, a note or a mark first.');
  if (Sketch.pins().some((p) => !p.text.trim())) return toast('Some pins have no comment yet.');
  const p = await saveSketch(true); if (!p) return;
  const ok = await sendToChatGPT(editMessage(), [p], { clear: !micUsed });
  if (ok) { $('#editNote').value = ''; micUsed = false; $('#micBtn').classList.remove('live'); $('#micBtn span').textContent = 'Dictate'; job.startedAt = Math.min(job.startedAt, Date.now()); }
}
$('#sendEdit').onclick = sendEdit;
$('#editNote').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendEdit(); } });

// Mic: clicks ChatGPT's own mic (a real click, so the browser allows the microphone).
// Click again to finish dictating; then Send edit / Enter sends everything.
$('#micBtn').onclick = async () => {
  const live = $('#micBtn').classList.contains('live');
  await ensureChatReady();
  if (!live) await inPage(pgFocusComposer);
  const pos = await inPage(pgMicButton, live ? 'stop' : 'start');
  if (!pos) return toast("Couldn't find ChatGPT's mic button. Make sure you're logged in.");
  realClick(pos.x, pos.y);
  $('#micBtn').classList.toggle('live', !live);
  $('#micBtn span').textContent = live ? 'Dictate' : 'Stop';
  if (!live) { micUsed = true; toast('Mic is on in ChatGPT. Speak, then press the mic again.'); }
  else toast('Got it. Press Enter (or Send edit) to send.');
};


// ---------- small modal confirm ----------
function confirmBox(title, text, yes = 'Continue') {
  return new Promise((resolve) => {
    $('#confirmTitle').textContent = title; $('#confirmText').textContent = text; $('#confirmYes').textContent = yes;
    $('#confirmBox').classList.remove('hidden');
    const done = (v) => { $('#confirmBox').classList.add('hidden'); resolve(v); };
    $('#confirmYes').onclick = () => done(true); $('#confirmNo').onclick = () => done(false);
  });
}

// ---------- Get images: the user clicks, the app reads the images on the ChatGPT page, the user ticks, the app saves ----------
// In page: the generated images in this chat (big ones only, newest last, no duplicates).
async function pgCollectImages() {
  const seen = new Set(), out = [];
  const nodes = [...document.querySelectorAll('img')];
  for (const img of nodes) {
    const src = img.currentSrc || img.src || '';
    if (!src || seen.has(src)) continue;
    const r = img.getBoundingClientRect();
    const big = Math.max(img.naturalWidth || 0, img.naturalHeight || 0) >= 256 || (!img.complete && Math.max(r.width, r.height) >= 120);
    if (!big) continue;
    if (/^https:/.test(src) && !/oaiusercontent|chatgpt\.com|openai|oaistatic/.test(src)) continue;
    if (/^https:/.test(src)) { seen.add(src); out.push(src); continue; }
    if (/^(blob|data):/.test(src)) {
      try {
        const b = await (await fetch(src)).blob();
        const d = await new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(b); });
        seen.add(src); out.push(d);
      } catch {}
    }
  }
  return out;
}
const savedUrls = new Set(JSON.parse(localStorage.getItem('savedUrls') || '[]'));
let pickerItems = [];
async function getImages(chat) {
  if (chat) useChat(chat);
  if (!project) return;
  let urls = [];
  try { urls = await inPage(pgCollectImages); } catch {}
  if (!urls.length) { setGpt(true); return toast('No finished images in this chat yet. If one is still drawing, wait until it is done, then try again.'); }
  urls = urls.slice(-40);
  toast(`Loading ${urls.length} image${urls.length > 1 ? 's' : ''}…`);
  const items = await api.inboxFetch(urls);
  if (!items.length) return toast("Couldn't load the images. Try again when they've finished.");
  pickerItems = items.map((it) => ({ ...it, on: !savedUrls.has(it.url), saved: savedUrls.has(it.url) }));
  const name = currentNaming();
  $('#pickerSub').textContent = `${items.length} found in the ${wv === wvBulk ? 'Bulk · Codex' : 'Work'} chat. Saved as ${name.prefix}_${name.slot}-01, -02…`;
  renderPicker();
  $('#picker').classList.remove('hidden');
}
function renderPicker() {
  $('#pickerGrid').innerHTML = pickerItems.map((it, i) =>
    `<label class="pick ${it.on ? 'on' : ''}"><input type="checkbox" data-i="${i}" ${it.on ? 'checked' : ''} /><img src="${fileUrl(it.path)}" />${it.saved ? '<em>saved before</em>' : ''}</label>`).join('');
  const n = pickerItems.filter((x) => x.on).length;
  $('#pickerSave').textContent = n ? `Save ${n} selected` : 'Save selected';
  $('#pickerSave').disabled = !n;
}
$('#pickerGrid').addEventListener('change', (e) => { const i = +e.target.dataset.i; if (pickerItems[i]) { pickerItems[i].on = e.target.checked; renderPicker(); } });
$('#pickerAll').onclick = () => { const all = pickerItems.every((x) => x.on); pickerItems.forEach((x) => x.on = !all); renderPicker(); };
$('#pickerClose').onclick = () => $('#picker').classList.add('hidden');
$('#pickerSave').onclick = async () => {
  const chosen = pickerItems.filter((x) => x.on);
  await api.setNaming(currentNaming());
  const saved = await api.inboxSave(chosen.map((x) => x.path));
  chosen.forEach((x) => savedUrls.add(x.url));
  localStorage.setItem('savedUrls', JSON.stringify([...savedUrls].slice(-500)));
  $('#picker').classList.add('hidden');
  toast(`Saved ${saved.length} image${saved.length === 1 ? '' : 's'}.`);
  refreshImages(); renderQueue();
};
$('#getImages').onclick = () => getImages();
$('#getImagesResults').onclick = () => getImages('main');
$('#openGptResults').onclick = () => { useChat('main'); setGpt(true); };
$('#getImagesBulk').onclick = () => getImages('bulk');

// What the next saved images are called. Bulk: after the item last sent. Otherwise: after the project and design type.
const slug = (x) => String(x || '').toLowerCase().replace(/\.[a-z]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'design';
let bulkNaming = null;
function currentNaming() {
  if (wv === wvBulk && bulkNaming) return bulkNaming;
  return { prefix: `${slug(project?.name)}-${slug(job.format || 'design')}`, slot: 'v' };
}

// ---------- Model for the bulk chat: GPT-6.2 Sol by default ----------
const MODEL_DEFAULT = 'GPT-6.2 Sol';
let bulkModel = localStorage.getItem('bulkModel') || MODEL_DEFAULT;
let modelApplied = null;
$('#bulkModel').value = bulkModel;
$('#bulkModel').onchange = async (e) => {
  const v = e.target.value;
  if (/astra/i.test(v)) {
    const ok = await confirmBox('Switch to GPT-6.2 Astra?', 'Astra uses up your ChatGPT limits much faster than GPT-6.2 Sol. For bulk runs Sol is recommended. Continue anyway?', 'Use Astra');
    if (!ok) { e.target.value = bulkModel; return; }
  }
  bulkModel = v; localStorage.setItem('bulkModel', v);
  await ensureCodex(false);
  await applyModel(true);
};
// In page: the model picker button (its text shows the model, e.g. "GPT-6.2 Sol").
function pgModelButton() {
  const bs = [...document.querySelectorAll('button, [role="combobox"]')].filter((b) => b.offsetParent);
  const b = bs.find((x) => /GPT-?\d/i.test(x.innerText || '') && !/^(ChatGPT|Codex)\b/.test((x.innerText || '').trim()) && (x.innerText || '').length < 40) ||
    bs.find((x) => /model/i.test(x.getAttribute('aria-label') || '') || /model-switcher/i.test(x.dataset.testid || ''));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { text: (b.innerText || '').trim(), x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
// In page: the menu entry for a model name.
function pgModelItem(name) {
  const items = [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="option"], [role="radio"], [role="menu"] button, [role="listbox"] *')].filter((x) => x.offsetParent);
  const n = name.toLowerCase();
  const it = items.find((x) => (x.innerText || '').trim().toLowerCase().startsWith(n)) || items.find((x) => (x.innerText || '').toLowerCase().includes(n));
  if (!it) return null;
  const r = it.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
async function applyModel(loud) {
  const prev = wv; useChat('bulk');
  try {
    if (wvBulk.isLoading()) await new Promise((r) => wvBulk.addEventListener('did-stop-loading', r, { once: true }));
    const btn = await inPage(pgModelButton);
    if (!btn) { if (loud) toast(`Couldn't find the model picker. Choose ${bulkModel} in the Bulk chat yourself.`); return false; }
    if (btn.text.toLowerCase().includes(bulkModel.toLowerCase())) { modelApplied = bulkModel; if (loud) toast(`${bulkModel} is on.`); return true; }
    realClick(btn.x, btn.y); await sleep(600);
    const it = await inPage(pgModelItem, bulkModel);
    if (!it) { realKey('Escape'); if (loud) { setGpt(true); toast(`Pick ${bulkModel} in the menu yourself.`); } return false; }
    realClick(it.x, it.y); await sleep(500);
    modelApplied = bulkModel;
    if (loud) toast(`Switched the Bulk chat to ${bulkModel}.`);
    return true;
  } catch { return false; } finally { if (prev === wvMain && !gptOpen()) useChat('main'); }
}
wvBulk.addEventListener('did-navigate', () => { modelApplied = null; });

// The Bulk chat runs in Codex: the app opens ChatGPT's top-left switcher ("ChatGPT ▾") and picks "Codex", with real clicks.
let codexOn = false;
function pgProductSwitch() {
  const els = [...document.querySelectorAll('button, [role="button"], [role="combobox"]')].filter((b) => b.offsetParent);
  const b = els.find((x) => { const r = x.getBoundingClientRect(); return r.top < 140 && /^(ChatGPT|Codex)\b/.test((x.innerText || '').trim()) && (x.innerText || '').trim().length < 24; });
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { text: (b.innerText || '').trim(), x: r.left + r.width / 2, y: r.top + r.height / 2, url: location.href };
}
function pgMenuEntry(name) {
  const els = [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="option"], [role="menu"] a, [role="menu"] button, [role="menu"] div, [data-radix-popper-content-wrapper] *')].filter((x) => x.offsetParent);
  const it = els.find((x) => (x.innerText || '').trim().split('\n')[0].trim() === name);
  if (!it) return null;
  const r = it.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
async function ensureCodex(loud) {
  if (codexOn) return true;
  const prev = wv; wv = wvBulk;
  try {
    if (wvBulk.isLoading()) await new Promise((r) => wvBulk.addEventListener('did-stop-loading', r, { once: true }));
    let sw = await inPage(pgProductSwitch);
    if (sw && (/^Codex/.test(sw.text) || /\/codex/.test(sw.url))) return (codexOn = true);
    if (!sw) { if (loud) { setGpt(true); toast('Switch the Bulk chat to Codex: top-left "ChatGPT ▾" › Codex.'); } return false; }
    realClick(sw.x, sw.y); await sleep(600);
    const it = await inPage(pgMenuEntry, 'Codex');
    if (!it) { realKey('Escape'); if (loud) { setGpt(true); toast('Pick Codex in the top-left menu yourself.'); } return false; }
    realClick(it.x, it.y); await sleep(1500);
    if (wvBulk.isLoading()) await new Promise((r) => wvBulk.addEventListener('did-stop-loading', r, { once: true }));
    await sleep(800);
    sw = await inPage(pgProductSwitch);
    codexOn = !sw || /^Codex/.test(sw.text) || /\/codex/.test(sw.url);
    if (loud) toast(codexOn ? 'Bulk chat switched to Codex.' : 'Check the Bulk chat is on Codex (top-left menu).');
    return codexOn;
  } catch { return false; } finally { wv = prev; }
}
wvBulk.addEventListener('did-navigate', (e) => { if (!/\/codex/.test(e.url)) codexOn = false; });

// ---------- Bulk: a plan (.md or .csv) becomes a queue; one click sends one carousel / post / story ----------
const TYPE_ORDER = { carousel: 0, post: 1, story: 2 };
let plan = null;   // { file, name, items: [{ key, type, n, title, slides: [text], status }] }

function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  const sep = text.split('\n')[0].includes('\t') && !text.split('\n')[0].includes(',') ? '\t' : ',';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
function parsePlan(text, fileName) {
  const items = [];
  const add = (type, n, title) => { const it = { type, n: n || items.filter((x) => x.type === type).length + 1, title: (title || '').trim(), slides: [] }; items.push(it); return it; };
  let name = fileName.replace(/\.[a-z]+$/i, '');
  if (/\.(csv|tsv)$/i.test(fileName) || (!/^\s*#/m.test(text) && /^[^\n]*type[^\n]*[,\t]/i.test(text))) {
    const rows = parseCSV(text);
    const head = rows.shift().map((h) => h.trim().toLowerCase());
    const col = (...names) => head.findIndex((h) => names.some((n) => h.includes(n)));
    const cT = col('type', 'format'), cTi = col('title', 'topic', 'name'), cS = col('slide'), cC = col('copy', 'text', 'line', 'content');
    const groups = new Map();
    for (const r of rows) {
      const type = /story/i.test(r[cT]) ? 'story' : /post|single/i.test(r[cT]) ? 'post' : 'carousel';
      const title = cTi >= 0 ? r[cTi] : '';
      const key = type + '|' + title;
      if (!groups.has(key)) groups.set(key, add(type, 0, title));
      const copy = (cC >= 0 ? r[cC] : r.filter((_, i) => i !== cT && i !== cTi && i !== cS).join('\n')).replace(/\\n/g, '\n').trim();
      if (copy) groups.get(key).slides.push(copy);
    }
  } else {
    let cur = null, slide = null;
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      let m;
      if ((m = line.match(/^#\s+(.+)/))) { name = m[1].replace(/\.md$/i, '').trim(); continue; }
      if ((m = line.match(/^#{2}\s*\**\s*(carousel|post|story)\s*(\d+)?\s*[:.\-–—]?\s*(.*?)\**$/i))) { cur = add(m[1].toLowerCase(), +m[2] || 0, m[3]); slide = null; continue; }
      if (!cur) continue;
      if ((m = line.match(/^#{3,}\s*\**\s*slide\s*(\d+)?/i))) { slide = cur.slides.push('') - 1; continue; }
      if (/^```/.test(line)) continue;
      if (!line && slide === null) continue;
      const clean = line.replace(/^[-*]\s+/, '');
      if (slide === null) { slide = cur.slides.push('') - 1; }
      cur.slides[slide] = (cur.slides[slide] ? cur.slides[slide] + '\n' : '') + clean;
    }
    items.forEach((it) => { it.slides = it.slides.map((x) => x.trim()).filter(Boolean); });
  }
  items.forEach((it) => { if (it.type !== 'carousel') it.slides = [it.slides.join('\n')]; it.key = `${it.type}-${String(it.n).padStart(2, '0')}`; it.status = 'todo'; });
  items.sort((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || a.n - b.n);
  return { name, items: items.filter((it) => it.slides.some(Boolean)) };
}

const planState = (file) => JSON.parse(localStorage.getItem('plan:' + file) || '{}');
function savePlanState() {
  if (!plan) return;
  const st = { started: plan.started, items: {} };
  plan.items.forEach((it) => { st.items[it.key] = { status: it.status, slides: it.slides }; });
  localStorage.setItem('plan:' + plan.file, JSON.stringify(st));
}
async function loadPlan(file) {
  const text = await api.bulkRead(file);
  if (text == null) return toast("Couldn't read that plan.");
  const parsed = parsePlan(text, file.split(/[\\/]/).pop());
  if (!parsed.items.length) return toast('No carousels, posts or stories found. Use "## Carousel 1: Title" and "### Slide 1" headings, or a CSV with type, title, slide, copy columns.');
  const st = planState(file);
  parsed.items.forEach((it) => { const s = st.items?.[it.key]; if (s) { it.status = s.status; if (s.slides?.length) it.slides = s.slides; } });
  plan = { file, ...parsed, started: !!st.started };
  localStorage.setItem('lastPlan', file);
  renderQueue(); renderPlanFiles();
  showPage('bulk');
}
async function renderPlanFiles() {
  if (!project) return;
  const files = await api.bulkList();
  $('#planFiles').innerHTML = files.length
    ? files.map((f) => `<button class="plan-file ${plan && plan.file === f.path ? 'active' : ''}" data-plan="${esc(f.path)}">${esc(f.name)}</button>`).join('')
    : '<p class="empty">No plans yet.</p>';
}
$('#planFiles').addEventListener('click', (e) => { const b = e.target.closest('[data-plan]'); if (b) loadPlan(b.dataset.plan); });

const TYPE_LABEL = { carousel: 'Carousel', post: 'Post', story: 'Story' };
const SIZE = { carousel: '4:5 (1080×1350)', post: '4:5 (1080×1350)', story: '9:16 (1080×1920)' };
const itemPrefix = (it) => `${slug(plan.name)}_${it.key}`;

async function renderQueue() {
  if (!plan) { $('#planTitle').textContent = 'No plan loaded'; $('#planStats').textContent = ''; $('#queue').innerHTML = '<p class="empty">Load a plan on the left. Carousels come first, then posts, then stories.</p>'; return; }
  const c = (t) => plan.items.filter((x) => x.type === t).length;
  const done = plan.items.filter((x) => x.status === 'sent').length;
  $('#planTitle').textContent = plan.name;
  $('#planStats').textContent = [c('carousel') && `${c('carousel')} carousels`, c('post') && `${c('post')} posts`, c('story') && `${c('story')} stories`].filter(Boolean).join(' · ') + ` · ${done}/${plan.items.length} sent`;
  const outputs = project ? await api.listImages('outputs') : [];
  const next = plan.items.find((x) => x.status !== 'sent');
  $('#queue').innerHTML = `<div class="queue-bar"><span class="hint">${next ? `Next: ${TYPE_LABEL[next.type]} ${next.n}${next.title ? ' · ' + esc(next.title) : ''}` : 'All sent. Use Get images to bring them in.'}</span>
      ${next ? `<button class="btn primary" id="sendNext">Send next</button>` : ''}</div>` +
    plan.items.map((it, i) => {
      const imgs = outputs.filter((o) => o.name.startsWith(itemPrefix(it) + '_')).sort((a, b) => a.name.localeCompare(b.name));
      const slides = it.slides.map((t, j) => `<div class="slide"><span class="mini-lbl">${it.type === 'carousel' ? `Slide ${j + 1}` : 'Copy'}</span><textarea rows="${Math.min(4, t.split('\n').length + 1)}" data-item="${i}" data-slide="${j}">${esc(t)}</textarea></div>`).join('');
      return `<div class="q-item ${it.status} ${it === next ? 'next' : ''}">
        <div class="q-head"><div><b>${TYPE_LABEL[it.type]} ${it.n}</b>${it.title ? ` <span>${esc(it.title)}</span>` : ''}
          <small>${it.type === 'carousel' ? `${it.slides.length} slides · ` : ''}${SIZE[it.type]}</small></div>
          <div class="row-end tight"><span class="badge ${it.status}">${it.status === 'sent' ? `Sent · ${imgs.length} saved` : 'To do'}</span>
          <button class="btn sm ${it === next ? 'primary' : ''}" data-send-item="${i}">${it.status === 'sent' ? 'Send again' : 'Send'}</button></div></div>
        <div class="slides">${slides}</div>
        ${imgs.length ? `<div class="q-imgs">${imgs.map((o) => `<img src="${fileUrl(o.path)}" data-zoom="${esc(o.path)}" title="${esc(o.name)}" />`).join('')}</div>` : ''}
      </div>`;
    }).join('');
}
$('#queue').addEventListener('input', (e) => {
  const t = e.target; if (!t.dataset.item) return;
  plan.items[+t.dataset.item].slides[+t.dataset.slide] = t.value; savePlanState();
});
$('#queue').addEventListener('click', (e) => {
  if (e.target.id === 'sendNext') { const i = plan.items.findIndex((x) => x.status !== 'sent'); if (i >= 0) sendItem(i); }
  const b = e.target.closest('[data-send-item]'); if (b) sendItem(+b.dataset.sendItem);
});

function itemText(it, mode = 'exact') {
  const tb = (t) => (mode === 'free' ? `NO TEXT and NO LOGO in the artwork; leave clean space for:\n${textSpec(t)}` : `TEXT (exact, render once each, drawn inside the image in this same generation; no text added later by code):\n${textSpec(t)}`);
  const head = `${TYPE_LABEL[it.type]} ${it.n}${it.title ? `: ${it.title}` : ''}, ${SIZE[it.type]}.`;
  if (it.type === 'carousel') {
    return `${head}\nMake ${it.slides.length} SEPARATE images, one per slide, in order. Same layout system on every slide.\n\n` +
      it.slides.map((t, j) => `SLIDE ${j + 1} of ${it.slides.length}, ${tb(t)}`).join('\n\n');
  }
  return `${head}\nOne image. ${tb(it.slides[0])}`;
}
async function sendItem(i) {
  const it = plan.items[i];
  const pr = project.presets.find((p) => p.id === $('#bulkPreset').value) || project.presets[0];
  const prevPreset = job.presetId, prevText = job.textMode; job.presetId = pr?.id; job.textMode = bulkTextMode;
  generalBench = (await api.listImages('benchmarks')).map((i) => i.path);
  const firstFiles = !plan.started ? designFiles({ bulk: true }) : [];
  const vars = { ...baseVars(), item: itemText(it, textModeFor(pr)), image_roles: rolesText(firstFiles) + logoRule(firstFiles) };
  job.presetId = prevPreset; job.textMode = prevText;
  const first = !plan.started;
  const msg = fill(project.prompts[first ? 'bulk-start' : 'bulk-item'], vars);
  bulkNaming = { prefix: itemPrefix(it), slot: it.type === 'carousel' ? 'slide' : 'v' };
  await api.setNaming(bulkNaming);
  useChat('bulk');
  await ensureCodex(true);
  if (modelApplied !== bulkModel) await applyModel(false);
  const ok = await sendToChatGPT(msg, firstFiles.map((x) => x.path), { chat: 'bulk' });
  if (ok) { it.status = 'sent'; plan.started = true; savePlanState(); renderQueue(); toast(`${TYPE_LABEL[it.type]} ${it.n} sent. When it's done, click Get images.`); }
}

// Plan sources
$$('#bulkSrcTabs button').forEach((b) => b.onclick = () => {
  $$('#bulkSrcTabs button').forEach((x) => x.classList.toggle('active', x === b));
  $('#src-have').classList.toggle('hidden', b.dataset.src !== 'have');
  $('#src-plan').classList.toggle('hidden', b.dataset.src !== 'plan');
});
$('#usePaste').onclick = async () => {
  const text = $('#planPaste').value.trim();
  if (!text) return toast('Paste the content first.');
  const name = (text.match(/^#\s+(.+)/m)?.[1] || `plan-${new Date().toISOString().slice(0, 10)}`).replace(/\.md$/i, '');
  const p = await api.bulkSave(name, text);
  $('#planPaste').value = '';
  loadPlan(p);
};
$('#askPlan').onclick = async () => {
  const brief = $('#planBrief').value.trim();
  if (!brief) return toast('Write a short brief first.');
  const n = (id) => Math.max(0, +$(id).value || 0);
  const counts = [n('#nCar') && `${n('#nCar')} carousels of ${n('#nSlides')} slides each`, n('#nPost') && `${n('#nPost')} single posts`, n('#nStory') && `${n('#nStory')} stories`].filter(Boolean).join(', ');
  if (!counts) return toast('Ask for at least one carousel, post or story.');
  const file_name = `${slug(project.name)}-plan-${new Date().toISOString().slice(0, 10)}`;
  const msg = fill(project.prompts['bulk-plan'], { ...baseVars(), brief, counts, file_name, tone: project.brand?.tone || '' });
  useChat('bulk');
  await ensureCodex(true);
  if (modelApplied !== bulkModel) await applyModel(false);
  const ok = await sendToChatGPT(msg, [], { chat: 'bulk' });
  if (ok) toast('Asked for the plan. Click the .md file in ChatGPT when it appears and it loads here.');
};
api.onPlanDownloaded((p) => { toast('Plan downloaded.'); loadPlan(p); });
api.onOutputsChanged(() => { if (plan) renderQueue(); });
wireDrop($('#planDrop'), async (files) => { const added = await api.bulkAdd(files); if (added[0]) loadPlan(added[0]); else toast('Use a .md, .csv or .txt file.'); }, { accept: '.md,.markdown,.csv,.tsv,.txt' });

function renderBulkPresets() {
  $('#bulkPreset').innerHTML = project.presets.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  bulkTextMode = null; syncBulkText();
}

// ---------- boot ----------
(async () => {
  try {
    project = await api.loadDefaultProject();
    renderProject();
    renderBulkPresets();
    goStep(1);
    setLib('benchmarks');
    const st = await checkAuthNow();
    if (st === false) { setGpt(true); toast('Log in to ChatGPT once. It hides itself after.'); }
    if (st === true) setTimeout(maybeShowSetup, 800);
    renderQueue();
    const last = localStorage.getItem('lastPlan');
    if (last && (await api.bulkRead(last)) != null) { await loadPlan(last); showPage('create'); }
  } catch (err) { toast(err.message); }
})();
$('#saveBrand').addEventListener('click', () => setTimeout(renderSetup, 800));

// Top bar credit: CREATEEZ by Litovation opens the website in the normal browser.
$('#byLit').addEventListener('click', (e) => { e.preventDefault(); api.openSite(); });

// Bulk text: exact copy in the images, or no text (space left). Starts from the style's default; a click overrides it.
let bulkTextMode = null;
function bulkStyle() { return project?.presets.find((p) => p.id === $('#bulkPreset').value) || project?.presets[0]; }
function syncBulkText() {
  const m = bulkTextMode || bulkStyle()?.text || project?.defaults?.text || 'exact';
  $$('#bulkText button').forEach((x) => x.classList.toggle('active', x.dataset.t === m));
}
$('#bulkText').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; bulkTextMode = b.dataset.t; syncBulkText(); });
$('#bulkPreset').addEventListener('change', () => { bulkTextMode = null; syncBulkText(); });
