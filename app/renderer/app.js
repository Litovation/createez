// CREATEEZ dashboard. One click on a CREATEEZ button = one message filled and sent in ChatGPT.
// No loops, no unattended chains, nothing read back by script: images come in through the user's downloads.
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const api = window.createez;
const wv = $('#gpt');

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
const preset = () => project.presets.find((p) => p.id === job.presetId);

// ---------- pages ----------
function showPage(name) {
  $$('.rail-btn[data-page]').forEach((b) => b.classList.toggle('active', b.dataset.page === name));
  $$('.page').forEach((p) => p.classList.toggle('active', p.id === `page-${name}`));
  $('#pageTitle').textContent = { create: 'Create', gallery: 'Gallery', canvas: 'Edit studio', library: 'Library', brand: 'Brand kit' }[name];
  if (name === 'gallery' || name === 'library' || name === 'create') refreshImages();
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
$('#home').onclick = () => wv.loadURL('https://chatgpt.com/');

function setLoggedIn(on) {
  $('#gptStatus').classList.toggle('on', on);
  $('#gptStatus span').textContent = on ? 'ChatGPT connected' : 'Log in to ChatGPT';
}
api.onAuthChanged((on) => {
  setLoggedIn(on);
  if (on && gptOpen()) { toast('Logged in. ChatGPT is tucked away on the right.'); setTimeout(() => setGpt(false), 1500); }
});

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

async function ensureChatReady() {
  setGpt(true);
  await sleep(300);   // let the drawer slide in so ChatGPT has its real size
  if (wv.isLoading()) await new Promise((r) => wv.addEventListener('did-stop-loading', r, { once: true }));
  wv.focus();
}

async function sendToChatGPT(text, paths = [], { send = true, clear = true } = {}) {
  setBusy(true);
  try {
    await ensureChatReady();
    let before = await inPage(pgFocusComposer);
    if (!before) throw new Error('nobox');
    if (clear && before.text.trim()) {          // remove an old draft (but keep fresh dictation when asked)
      await inPage(pgSelectAllComposer); realKey('Backspace'); await sleep(150);
      before = await inPage(pgFocusComposer);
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
    const files = [...new Set(paths)];
    for (const p of files) {
      if (!(await api.copyImage(p))) continue;
      await inPage(pgFocusComposer);
      wv.paste();
      await sleep(700);
    }
    if (files.length) await api.copy(text || '');   // leave the message text on the clipboard, not the last image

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
    if (!sent) { toast('The message is in ChatGPT but did not send. Press Enter there.'); return true; }

    toast('Sent to ChatGPT.');
    attach.clear(); renderAttach(); refreshImages();   // attachments go with one message only
    return true;
  } catch (err) {
    console.log('send failed', err);
    await api.copy(text);
    toast("Couldn't reach ChatGPT's box. Copied: press Ctrl+V and Enter there.");
    return false;
  } finally { setBusy(false); }
}

// Buttons show "Sending…" while a message goes out, so a second click can't send twice.
const SEND_BUTTONS = ['#askCopy', '#findRefs', '#generate', '#sendEdit'];
function setBusy(on) {
  for (const id of SEND_BUTTONS) {
    const b = $(id); if (!b) continue;
    if (on) { b.dataset.label = b.dataset.label || b.textContent; b.textContent = 'Sending…'; b.disabled = true; }
    else if (b.dataset.label) { b.textContent = b.dataset.label; b.disabled = false; }
  }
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
  refreshImages();
  renderJob();
}

function renderPresets() {
  $('#presets').innerHTML = project.presets.map((p) =>
    `<button class="preset ${p.id === job.presetId ? 'active' : ''}" data-id="${esc(p.id)}"><b>${esc(p.name)}</b><small>${esc(p.description)}</small></button>`).join('')
    || '<p class="empty">No styles yet. Add .md files to the project\'s presets folder.</p>';
}
$('#presets').addEventListener('click', (e) => {
  const b = e.target.closest('.preset'); if (!b) return;
  job.presetId = b.dataset.id; renderPresets(); renderJob();
});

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
  try { const p = await api.openProject(); if (p) { project = p; job = freshJob(); attach.clear(); renderProject(); goStep(1); toast(`Opened ${p.name}`); } }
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
  if (n === 4) renderAttach();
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
    project: project.name, topic: job.topic, format: $('#format').value,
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
  benchImages = job.type === 'image' && job.imagePath ? [{ path: job.imagePath }] : (await api.listImages('benchmarks')).slice(0, 8);
  $('#benchNote').textContent = job.type === 'image' ? 'your reference image: we beat it' : `${benchImages.length} mockup(s) from Library › Benchmarks`;
  $('#benchThumbs').innerHTML = benchImages.length
    ? benchImages.map((i) => `<div class="t"><img src="${fileUrl(i.path)}" /></div>`).join('')
    : '<p class="empty">No benchmark mockups yet. Add your best references in Library › Benchmarks.</p>';
}
function benchmarkLine() {
  if (job.type === 'image') return 'The attached reference image is the benchmark. Create something clearly better than it.';
  if (benchImages.length) return `The ${benchImages.length} attached benchmark mockup(s) set the quality bar.`;
  return 'No benchmark images attached: aim for top-tier Pinterest / Behance quality for this style.';
}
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
    format: $('#format').value,
    preset_name: p ? p.name : 'No style',
    preset_rules: p ? p.body : '-',
    skill_line: p?.skill ? `- Use the skill **$${p.skill}** for this style.` : '',
    passmark: $('#passMark').value,
    benchmark_line: benchmarkLine(),
    variations: job.variations,
    brand: guide ? `${brand}\n\nBRAND GUIDELINES (from the brand documents):\n${guide}` : brand,
  };
}
$('#findRefs').onclick = async () => {
  await renderBench();
  const ok = await sendToChatGPT(fill(project.prompts.refs, baseVars()), benchImages.map((i) => i.path));
  if (ok) job.benchSent = true;
};
$('#refsOk').onclick = () => goStep(4);
$('#skipRefs').onclick = () => goStep(4);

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

function generateMessage() {
  const files = [...attach];
  const vars = baseVars();
  vars.attachments_line = files.length ? `- Attached: ${files.length} sketch/reference image(s). Follow their layout and composition as a guide.` : '';
  return fill(project.prompts.generate, vars);
}
$('#previewPrompt').onclick = () => { const t = $('#genPrompt'); t.value = generateMessage(); t.classList.toggle('hidden'); };
$('#generate').onclick = async () => {
  const text = $('#genPrompt').classList.contains('hidden') ? generateMessage() : $('#genPrompt').value;
  const files = [...attach];
  if (!job.benchSent) files.unshift(...(job.type === 'image' && job.imagePath ? [job.imagePath] : benchImages.map((i) => i.path)));
  const ok = await sendToChatGPT(text, files);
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
    marks_line: Sketch.hasMarks() ? 'The coloured marks I drew on it show the areas to change.' : '',
    pins_block: pins.length ? 'Numbered pins on the image:\n' + pins.map((p) => `${p.n}. (${p.where}) ${p.text.trim()}`).join('\n') : '',
    note_line: note ? `Change: ${note}` : '',
    voice_line: micUsed ? 'My spoken note is also in this message.' : '',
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

// ---------- boot ----------
(async () => {
  try {
    project = await api.loadDefaultProject();
    renderProject();
    goStep(1);
    setLib('benchmarks');
    const loggedIn = await api.authStatus();
    setLoggedIn(loggedIn);
    if (!loggedIn) { setGpt(true); toast('Log in to ChatGPT once. It hides itself after.'); }
  } catch (err) { toast(err.message); }
})();
