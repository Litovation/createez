const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const api = window.createez;

let project = null;
let presetId = null;
let inputType = 'copy';

// ---------- helpers ----------
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 1800);
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fileUrl = (p) => 'file://' + p.split(/[\\/]/).map(encodeURIComponent).join('/').replace(/^\/?([A-Za-z])%3A/, '/$1:');

// ---------- project ----------
function renderProject() {
  $('#projectName').innerHTML = `Project: <b>${esc(project.name)}</b>`;
  document.title = `CREATEEZ — ${project.name}`;

  // presets
  presetId = project.presets[0]?.id || null;
  $('#presets').innerHTML = project.presets.length
    ? project.presets.map((p) => `<button class="preset" data-id="${esc(p.id)}"><b>${esc(p.name)}</b><small>${esc(p.description)}</small></button>`).join('')
    : '<p class="hint">No presets in this project yet (add .md files to /presets).</p>';
  markPreset();

  // brand kit
  const b = project.brand || {};
  const list = (arr) => (arr?.length ? `<ul>${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="hint">–</p>');
  $('#brandView').innerHTML = `
    <label class="lbl">Colours <span class="muted">— click to copy</span></label>
    <div class="swatches">${(b.colors || []).map((c) => `<div class="swatch" data-hex="${esc(c.hex)}"><i style="background:${esc(c.hex)}"></i>${esc(c.name)} <span class="muted">${esc(c.hex)}</span></div>`).join('')}</div>
    <label class="lbl">Fonts</label>
    <div class="kv">Headline: <b>${esc(b.fonts?.headline)}</b><br/>Body: <b>${esc(b.fonts?.body)}</b></div>
    <label class="lbl">Tone</label><div class="kv">${esc(b.tone)}</div>
    <label class="lbl">Do</label><div class="kv">${list(b.dos)}</div>
    <label class="lbl">Don't</label><div class="kv">${list(b.donts)}</div>
    <label class="lbl">Skills used</label><div class="kv">${list(project.skills)}</div>`;

  refreshImages();
}

function markPreset() {
  $$('.preset').forEach((el) => el.classList.toggle('active', el.dataset.id === presetId));
}

async function refreshImages() {
  for (const [sub, grid] of [['references', '#refsGrid'], ['outputs', '#outGrid']]) {
    const imgs = await api.listImages(sub);
    $(grid).innerHTML = imgs.length
      ? imgs.map((i) => `<img src="${fileUrl(i.path)}" title="${esc(i.name)}" />`).join('')
      : '<p class="empty">Nothing here yet.</p>';
    if (sub === 'outputs') $('#outCount').textContent = imgs.length ? `(${imgs.length})` : '';
  }
}

// ---------- brief ----------
function brandText(b = {}) {
  const lines = [];
  if (b.colors?.length) lines.push('- Colours: ' + b.colors.map((c) => `${c.name} ${c.hex}`).join(', '));
  if (b.fonts) lines.push(`- Fonts: headline ${b.fonts.headline}; body ${b.fonts.body}`);
  if (b.tone) lines.push(`- Tone: ${b.tone}`);
  if (b.dos?.length) lines.push('- Do: ' + b.dos.join('; '));
  if (b.donts?.length) lines.push("- Don't: " + b.donts.join('; '));
  return lines.join('\n');
}

function buildBrief() {
  const preset = project.presets.find((p) => p.id === presetId);
  const copy = $('#copyText').value.trim();
  if (inputType === 'copy' && !copy) { toast('Add the copy first'); $('#copyText').focus(); return; }

  const input = inputType === 'copy'
    ? `Here is the copy to design with (keep wording exactly):\n"""\n${copy}\n"""`
    : `I'm attaching a reference image with this message.${copy ? `\nCopy/context:\n"""\n${copy}\n"""` : ''}\nFirst AUDIT it: what works, what doesn't (layout, hierarchy, typography, colour, readability, composition), and score it out of 10. Then we'll aim for something clearly better.`;

  const notes = $('#notes').value.trim();
  const pin = project.pinterest || {};
  const vars = {
    project: project.name,
    input,
    format: $('#format').value,
    variations: $('#variations').value || '3',
    preset_name: preset ? preset.name : 'No preset',
    preset_rules: preset ? preset.body : '-',
    notes: notes ? `- Notes: ${notes}` : '',
    brand: brandText(project.brand),
    skills: (project.skills || []).join('; ') || 'web search',
    pinterest: [pin.account ? `- Use the Pinterest account: ${pin.account}` : '', pin.note ? `- ${pin.note}` : ''].filter(Boolean).join('\n'),
  };
  const tpl = project.workflow || '{{input}}\n\n{{preset_rules}}';
  const text = tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '').replace(/\n{3,}/g, '\n\n').trim();

  $('#brief').value = text;
  $('#briefBox').classList.remove('hidden');
  $('#brief').scrollIntoView({ behavior: 'smooth' });
}

// ---------- events ----------
$$('.tabs button').forEach((b) => b.addEventListener('click', () => {
  $$('.tabs button').forEach((x) => x.classList.toggle('active', x === b));
  $$('.tab').forEach((t) => t.classList.toggle('active', t.id === `tab-${b.dataset.tab}`));
  if (b.dataset.tab === 'refs' || b.dataset.tab === 'outputs') refreshImages();
}));

$$('#inputType button').forEach((b) => b.addEventListener('click', () => {
  inputType = b.dataset.v;
  $$('#inputType button').forEach((x) => x.classList.toggle('active', x === b));
  $('#imageHint').classList.toggle('hidden', inputType !== 'image');
  $('#copyText').placeholder = inputType === 'copy' ? 'Paste the copy / headline / event details…' : 'Optional: copy or context for the new design…';
}));

$('#presets').addEventListener('click', (e) => {
  const el = e.target.closest('.preset');
  if (el) { presetId = el.dataset.id; markPreset(); }
});

$('#brandView').addEventListener('click', (e) => {
  const s = e.target.closest('.swatch');
  if (s) { api.copy(s.dataset.hex); toast(`Copied ${s.dataset.hex}`); }
});

$('#buildBrief').addEventListener('click', buildBrief);
$('#copyBrief').addEventListener('click', async () => {
  await api.copy($('#brief').value);
  toast('Brief copied — paste it into ChatGPT');
  $('#gpt').focus();
});

$('#openProject').addEventListener('click', async () => {
  try {
    const p = await api.openProject();
    if (p) { project = p; renderProject(); toast(`Opened ${p.name}`); }
  } catch (err) { toast(err.message); }
});

$$('[data-folder]').forEach((b) => b.addEventListener('click', () => api.openFolder(b.dataset.folder)));

$$('.drop').forEach((zone) => {
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', async (e) => {
    e.preventDefault();
    zone.classList.remove('over');
    await api.addImages(zone.dataset.sub, [...e.dataTransfer.files]);
    refreshImages();
    toast('Saved to project');
  });
});

api.onOutputsChanged(() => { refreshImages(); toast('Saved to Outputs'); });

// ChatGPT toolbar
const wv = $('#gpt');
$('#back').onclick = () => wv.canGoBack() && wv.goBack();
$('#fwd').onclick = () => wv.canGoForward() && wv.goForward();
$('#reload').onclick = () => wv.reload();
$('#home').onclick = () => wv.loadURL('https://chatgpt.com/');
const setUrl = (e) => { $('#url').textContent = e.url.replace(/^https?:\/\//, ''); };
wv.addEventListener('did-navigate', setUrl);
wv.addEventListener('did-navigate-in-page', setUrl);

// ---------- boot ----------
api.loadDefaultProject()
  .then((p) => { project = p; renderProject(); })
  .catch((err) => toast(err.message));
