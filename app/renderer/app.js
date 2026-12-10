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

// Runs INSIDE the ChatGPT page: clicks ChatGPT's own dictation button (start) or its accept button (stop).
function chatgptMic(action) {
  const buttons = [...document.querySelectorAll('form button, [data-type="unified-composer"] button, button')];
  const label = (b) => `${b.getAttribute('aria-label') || ''} ${b.title || ''} ${b.dataset.testid || ''}`;
  const find = (re, not) => buttons.find((b) => re.test(label(b)) && !(not && not.test(label(b))));
  const btn = action === 'start'
    ? find(/dictat|speech[- ]?to[- ]?text/i, /voice mode|stop|submit/i)
    : find(/submit dictation|stop dictation|done dictat|accept/i) || find(/dictat/i);
  if (!btn) return 'nomic';
  btn.click();
  return 'ok';
}

async function sendToChatGPT(text, paths = [], { send = true } = {}) {
  setGpt(true);
  if (wv.isLoading()) await new Promise((r) => wv.addEventListener('did-stop-loading', r, { once: true }));
  await new Promise((r) => setTimeout(r, 350));
  const files = await api.readImages([...new Set(paths)]);
  let res = 'error';
  try { res = await wv.executeJavaScript(`(${fillChatGPT.toString()})(${JSON.stringify(text)}, ${JSON.stringify(files)}, ${send})`, true); }
  catch (err) { console.log('send failed', err); }
  if (res === 'sent' || res === 'filled') {
    toast(res === 'sent' ? 'Sent to ChatGPT.' : 'Ready in ChatGPT. Press Enter there.');
    attach.clear(); renderAttach(); refreshImages();   // attachments go with one message only
    return true;
  }
  await api.copy(text);
  toast("Couldn't reach ChatGPT's box. Copied: press Ctrl+V there.");
  return false;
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

function renderBrand() {
  const b = project.brand || {};
  const list = (a) => (a?.length ? `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="empty">–</p>');
  $('#brandView').innerHTML = `
    <div class="card"><h3>Colours</h3><div class="swatches">${(b.colors || []).map((c) => `<div class="swatch" data-hex="${esc(c.hex)}"><i style="background:${esc(c.hex)}"></i>${esc(c.name)} <span class="muted">${esc(c.hex)}</span></div>`).join('')}</div></div>
    <div class="card"><h3>Fonts</h3>Headline: <b>${esc(b.fonts?.headline)}</b><br/>Body: <b>${esc(b.fonts?.body)}</b></div>
    <div class="card"><h3>Tone</h3>${esc(b.tone)}</div>
    <div class="card"><h3>Do</h3>${list(b.dos)}</div>
    <div class="card"><h3>Don't</h3>${list(b.donts)}</div>
    <div class="card"><h3>Skills</h3>${list(project.skills)}</div>`;
}
$('#brandView').addEventListener('click', (e) => {
  const s = e.target.closest('.swatch'); if (s) { api.copy(s.dataset.hex); toast(`Copied ${s.dataset.hex}`); }
});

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
$('#askCopy').onclick = () => {
  const text = fill(project.prompts.copy, {
    project: project.name, topic: job.topic, format: $('#format').value,
    tone: project.brand?.tone || '', notes: '',
  });
  sendToChatGPT(text);
};
$('#approveCopy').onclick = () => {
  const c = $('#approvedCopy').value.trim();
  if (!c) return toast('Bring in or type the copy first.');
  job.copy = c; goStep(3);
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
    brand,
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

// Drop zones
function wireDrop(zone, onFiles) {
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', async (e) => { e.preventDefault(); zone.classList.remove('over'); await onFiles([...e.dataTransfer.files]); });
}
$$('.drop[data-sub]').forEach((z) => wireDrop(z, async (files) => { await api.addImages(z.dataset.sub, files); refreshImages(); toast('Saved to project'); }));
wireDrop($('#refDrop'), async (files) => { const added = await api.addImages('references', files.slice(0, 1)); if (added[0]) setRefImage(added[0]); });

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
  const ok = await sendToChatGPT(editMessage(), [p]);
  if (ok) { $('#editNote').value = ''; micUsed = false; $('#micBtn').classList.remove('live'); job.startedAt = Math.min(job.startedAt, Date.now()); }
}
$('#sendEdit').onclick = sendEdit;
$('#editNote').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendEdit(); } });

// Mic: presses ChatGPT's own dictation button. Press again to finish; then Send edit / Enter sends everything.
$('#micBtn').onclick = async () => {
  const live = $('#micBtn').classList.contains('live');
  setGpt(true);
  let res = 'nomic';
  try { res = await wv.executeJavaScript(`(${chatgptMic.toString()})(${JSON.stringify(live ? 'stop' : 'start')})`, true); } catch {}
  if (res !== 'ok') return toast("Couldn't find ChatGPT's mic button. Log in, or use the mic in ChatGPT directly.");
  $('#micBtn').classList.toggle('live', !live);
  if (!live) { micUsed = true; toast('Listening in ChatGPT… press the mic again when done.'); }
  else toast('Got it. Add pins or notes if you like, then press Enter to send.');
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
