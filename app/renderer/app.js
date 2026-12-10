// CREATEEZ dashboard. The app guides, fills and saves. The user presses Enter, selects copy and downloads in ChatGPT.
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const api = window.createez;
const wv = $('#gpt');

let project = null;
const attach = new Set();        // image paths to attach to the next ChatGPT message
let job = freshJob();

function freshJob() {
  return { step: 1, type: null, topic: '', copy: '', imagePath: null, presetId: null, format: null, passMark: null, variations: 3, startedAt: Date.now(), benchSent: false, picked: new Set(), refineTarget: null };
}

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
  $('#pageTitle').textContent = { create: 'Create', gallery: 'Gallery', canvas: 'Canvas', library: 'Library', brand: 'Brand kit' }[name];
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

// Runs INSIDE the ChatGPT page: puts text in the message box and attaches images with a normal paste.
// It never presses send. The user reviews and presses Enter.
function fillChatGPT(text, files) {
  const box = document.querySelector('#prompt-textarea') ||
    document.querySelector('form [contenteditable="true"], [data-type="unified-composer"] [contenteditable="true"]') ||
    document.querySelector('textarea[name="prompt"]') || document.querySelector('textarea');
  if (!box) return 'nobox';
  box.focus();
  const isField = box.tagName === 'TEXTAREA';
  const current = () => (isField ? box.value : box.innerText) || '';
  const probe = text.slice(0, 25);
  const paste = (dt) => box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  if (isField) {
    box.setSelectionRange(box.value.length, box.value.length);
    document.execCommand('insertText', false, text);
    if (!current().includes(probe)) {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, text);
      box.dispatchEvent(new Event('input', { bubbles: true }));
    }
  } else {
    const t = new DataTransfer(); t.setData('text/plain', text); paste(t);
    if (!current().includes(probe)) document.execCommand('insertText', false, text);
  }
  if (!current().includes(probe)) return 'notext';
  if (files.length) {
    const d = new DataTransfer();
    for (const f of files) {
      const bin = atob(f.b64); const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      d.items.add(new File([bytes], f.name, { type: f.mime }));
    }
    paste(d);
  }
  return 'ok';
}

async function sendToChatGPT(text, paths = []) {
  setGpt(true);
  if (wv.isLoading()) await new Promise((r) => wv.addEventListener('did-stop-loading', r, { once: true }));
  await new Promise((r) => setTimeout(r, 350));
  const files = await api.readImages([...new Set(paths)]);
  let res = 'error';
  try { res = await wv.executeJavaScript(`(${fillChatGPT.toString()})(${JSON.stringify(text)}, ${JSON.stringify(files)})`, true); }
  catch (err) { console.log('send failed', err); }
  wv.focus();
  if (res === 'ok') toast(files.length ? `Ready in ChatGPT with ${files.length} image(s). Check it and press Enter.` : 'Ready in ChatGPT. Check it and press Enter.');
  else { await api.copy(text); toast("Couldn't reach ChatGPT's box. Copied: press Ctrl+V there."); }
  return res === 'ok';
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
$('#sendRefine').onclick = () => {
  const change = $('#refineText').value.trim();
  if (!change) return toast('Type what to change.');
  const files = [...attach];
  if (job.refineTarget) files.unshift(job.refineTarget);
  sendToChatGPT(fill(project.prompts.refine, {
    target: job.refineTarget ? '(the attached image)' : 'I picked',
    change,
    attachments_line: attach.size ? `Also attached: ${attach.size} sketch/reference image(s) as a guide.` : '',
  }), files);
  $('#refineText').value = '';
};
$('#newJob').onclick = () => {
  job = freshJob();
  job.presetId = project.presets[0]?.id || null;
  attach.clear();
  ['#topicText', '#copyInput', '#imageCopy', '#approvedCopy', '#refineText'].forEach((s) => ($(s).value = ''));
  $$('#inputType .choice').forEach((x) => x.classList.remove('active'));
  ['topic', 'copy', 'image'].forEach((t) => $(`#in-${t}`).classList.add('hidden'));
  setRefImage(null);
  $('#refineBox').classList.add('hidden');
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
    ? results.map((i) => tile(i, [['pick', job.picked.has(i.path) ? '★ Picked' : 'Pick'], ['refine', 'Refine'], ['paint', 'Paint'], ['attach', attachLabel(i.path)]],
      (job.picked.has(i.path) ? 'picked ' : '') + (attach.has(i.path) ? 'sel' : ''))).join('')
    : '<p class="empty">Waiting for downloads from ChatGPT…</p>';
  // Gallery
  $('#galleryGrid').innerHTML = outputs.length
    ? outputs.map((i) => tile(i, [['paint', 'Paint'], ['attach', attachLabel(i.path)], ['asref', 'Use as reference'], ['delete', 'Delete']], attach.has(i.path) ? 'sel' : '')).join('')
    : '<p class="empty">Images you download in ChatGPT show up here.</p>';
  // Library
  const lib = await api.listImages(libSub);
  $('#libGrid').innerHTML = lib.length
    ? lib.map((i) => tile(i, [['attach', attachLabel(i.path)], ['paint', 'Paint'], ['delete', 'Delete']], attach.has(i.path) ? 'sel' : '')).join('')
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
  if (act === 'attach') { attach.has(p) ? attach.delete(p) : attach.add(p); toast(attach.has(p) ? 'Attached to the next ChatGPT message' : 'Removed'); renderAttach(); refreshImages(); }
  else if (act === 'paint') paint(p);
  else if (act === 'pick') { job.picked.has(p) ? job.picked.delete(p) : job.picked.add(p); refreshImages(); }
  else if (act === 'refine') {
    job.refineTarget = p;
    $('#refineBox').classList.remove('hidden');
    $('#refineTarget').textContent = '(this image will be attached)';
    $('#refineText').focus();
  }
  else if (act === 'asref') { $('#newJob').click(); $('[data-v=image]').click(); setRefImage(p); showPage('create'); toast('Set as reference image. Add copy if you have it, then Continue.'); }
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

// ---------- canvas ----------
async function paint(p) {
  showPage('canvas');
  const layers = await api.sketchLayers(p);
  if (layers) { await Sketch.loadLayers(layers); }
  else { const [img] = await api.readImages([p]); if (img) await Sketch.openImage(`data:${img.mime};base64,${img.b64}`, 'Base image'); }
  $('#sketchName').value = p.split(/[\\/]/).pop().replace(/\.\w+$/, '') + '-edit';
  toast('Paint on it: every stroke is a new layer.');
}
$('#newCanvas').onclick = () => {
  if (!Sketch.isEmpty() && !confirm('Start a new blank canvas? Unsaved layers will be lost.')) return;
  const [w, h] = $('#canvasSize').value.split('x').map(Number);
  Sketch.newCanvas(w, h);
};
async function saveSketch() {
  if (Sketch.isEmpty()) { toast('Draw something first.'); return null; }
  const p = await api.saveSketch({ name: $('#sketchName').value || 'sketch', ...Sketch.exportData() });
  toast('Saved to Library › Sketches (with layers)');
  refreshImages();
  return p;
}
$('#saveSketch').onclick = saveSketch;
$('#useSketch').onclick = async () => {
  const p = await saveSketch(); if (!p) return;
  attach.add(p);
  renderAttach();
  toast('Sketch attached. It goes with your next ChatGPT message.');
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
