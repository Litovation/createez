// CREATEEZ Canvas: a small layered paint editor.
// Every brush stroke or fill creates a new layer. Layers can be hidden, moved, reordered,
// recoloured, merged, faded and deleted. Images open as a locked-in base layer you paint over.
(function () {
  const $ = (s) => document.querySelector(s);
  const board = $('#board');
  const ctx = board.getContext('2d');

  let W = 1080, H = 1350;
  let layers = [];        // bottom → top: { id, name, cv, x, y, visible, opacity }
  let activeId = null;
  let tool = 'brush';
  let seq = 0;
  let drawing = null;     // current stroke/move state
  let pins = [];          // numbered comments: { n, x, y, text }
  let onChange = () => {};
  let onPinsChange = () => {};

  const makeCanvas = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const active = () => layers.find((l) => l.id === activeId);
  const color = () => $('#brushColor').value;
  const size = () => +$('#brushSize').value;
  const brushAlpha = () => +$('#brushOpacity').value / 100;

  function addLayer(name, cv = makeCanvas(), opts = {}) {
    const layer = { id: ++seq, name, cv, x: opts.x || 0, y: opts.y || 0, visible: opts.visible ?? true, opacity: opts.opacity ?? 1 };
    const i = layers.findIndex((l) => l.id === activeId);
    // New layers go above the selected one (or on top).
    if (opts.atTop || i < 0) layers.push(layer); else layers.splice(i + 1, 0, layer);
    activeId = layer.id;
    return layer;
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    for (const l of layers) {
      if (!l.visible) continue;
      ctx.globalAlpha = l.opacity;
      ctx.drawImage(l.cv, l.x, l.y);
    }
    ctx.globalAlpha = 1;
    const r = Math.max(16, Math.round(Math.min(W, H) * 0.022));
    for (const p of pins) {
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#8b7cf6'; ctx.fill();
      ctx.lineWidth = Math.max(3, r * 0.18); ctx.strokeStyle = '#ffffff'; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = `700 ${Math.round(r * 1.1)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(p.n), p.x, p.y + 1);
    }
  }

  function renderPanel() {
    const list = $('#layerList');
    list.innerHTML = '';
    if (!layers.length) { list.innerHTML = '<p class="empty">Draw on the canvas: each stroke becomes a layer.</p>'; }
    [...layers].reverse().forEach((l) => {
      const row = document.createElement('div');
      row.className = 'layer' + (l.id === activeId ? ' active' : '') + (l.visible ? '' : ' off');
      const th = makeCanvas(72, 90);
      const tctx = th.getContext('2d');
      const s = Math.min(72 / W, 90 / H);
      tctx.drawImage(l.cv, l.x * s, l.y * s, l.cv.width * s, l.cv.height * s);
      const eye = document.createElement('button');
      eye.className = 'eye'; eye.title = 'Show / hide'; eye.textContent = l.visible ? '◉' : '○';
      eye.onclick = (e) => { e.stopPropagation(); l.visible = !l.visible; render(); renderPanel(); };
      const name = document.createElement('span'); name.textContent = l.name;
      row.append(eye, th, name);
      row.onclick = () => { activeId = l.id; renderPanel(); };
      row.ondblclick = () => { const n = prompt('Layer name', l.name); if (n) { l.name = n; renderPanel(); } };
      list.append(row);
    });
    const a = active();
    $('#layerOpacity').value = a ? Math.round(a.opacity * 100) : 100;
    onChange();
  }

  function toCanvasXY(e) {
    const r = board.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }

  // ---- pointer ----
  board.addEventListener('pointerdown', (e) => {
    board.setPointerCapture(e.pointerId);
    const p = toCanvasXY(e);
    if (tool === 'brush') {
      const l = addLayer(`Stroke ${seq + 1}`);
      const c = l.cv.getContext('2d');
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.strokeStyle = color(); c.lineWidth = size(); c.globalAlpha = brushAlpha();
      // Draw the stroke on a scratch canvas so overlapping segments don't build up alpha.
      drawing = { kind: 'brush', layer: l, scratch: makeCanvas(), pts: [p] };
      drawStroke(drawing);
    } else if (tool === 'eraser') {
      const l = active();
      if (!l) return;
      drawing = { kind: 'eraser', layer: l, last: p };
      erase(l, p, p);
    } else if (tool === 'move') {
      const l = active();
      if (!l) return;
      drawing = { kind: 'move', layer: l, start: p, ox: l.x, oy: l.y };
    } else if (tool === 'comment') {
      const n = (pins.at(-1)?.n || 0) + 1;
      pins.push({ n, x: Math.round(p.x), y: Math.round(p.y), text: '' });
      render(); onPinsChange(n);
    } else if (tool === 'fill') {
      const l = addLayer(`Fill ${seq + 1}`);
      const c = l.cv.getContext('2d');
      c.globalAlpha = brushAlpha(); c.fillStyle = color(); c.fillRect(0, 0, W, H);
      render(); renderPanel();
    }
  });

  board.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const p = toCanvasXY(e);
    if (drawing.kind === 'brush') { drawing.pts.push(p); drawStroke(drawing); }
    else if (drawing.kind === 'eraser') { erase(drawing.layer, drawing.last, p); drawing.last = p; }
    else if (drawing.kind === 'move') {
      drawing.layer.x = Math.round(drawing.ox + p.x - drawing.start.x);
      drawing.layer.y = Math.round(drawing.oy + p.y - drawing.start.y);
      render();
    }
  });

  const end = () => { if (drawing) { drawing = null; renderPanel(); } };
  board.addEventListener('pointerup', end);
  board.addEventListener('pointercancel', end);

  function drawStroke(d) {
    const s = d.scratch.getContext('2d');
    s.clearRect(0, 0, W, H);
    s.lineCap = 'round'; s.lineJoin = 'round'; s.strokeStyle = color(); s.lineWidth = size();
    s.beginPath();
    s.moveTo(d.pts[0].x, d.pts[0].y);
    if (d.pts.length === 1) s.lineTo(d.pts[0].x + 0.01, d.pts[0].y);
    for (let i = 1; i < d.pts.length; i++) {
      const a = d.pts[i - 1], b = d.pts[i];
      s.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
    s.stroke();
    const c = d.layer.cv.getContext('2d');
    c.clearRect(0, 0, W, H);
    c.globalAlpha = brushAlpha();
    c.drawImage(d.scratch, 0, 0);
    c.globalAlpha = 1;
    render();
  }

  function erase(l, a, b) {
    const c = l.cv.getContext('2d');
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.lineCap = 'round'; c.lineWidth = size();
    c.beginPath(); c.moveTo(a.x - l.x, a.y - l.y); c.lineTo(b.x - l.x + 0.01, b.y - l.y); c.stroke();
    c.restore();
    render();
  }

  // ---- layer actions ----
  function move(dir) {
    const i = layers.findIndex((l) => l.id === activeId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= layers.length) return;
    [layers[i], layers[j]] = [layers[j], layers[i]];
    render(); renderPanel();
  }
  $('#layerUp').onclick = () => move(1);
  $('#layerDown').onclick = () => move(-1);
  $('#layerDelete').onclick = () => {
    const i = layers.findIndex((l) => l.id === activeId);
    if (i < 0) return;
    layers.splice(i, 1);
    activeId = layers[Math.min(i, layers.length - 1)]?.id ?? null;
    render(); renderPanel();
  };
  $('#layerRecolor').onclick = () => {
    const l = active(); if (!l) return;
    const c = l.cv.getContext('2d');
    c.save(); c.globalCompositeOperation = 'source-in'; c.fillStyle = color(); c.fillRect(0, 0, l.cv.width, l.cv.height); c.restore();
    render(); renderPanel();
  };
  $('#layerMerge').onclick = () => {
    const i = layers.findIndex((l) => l.id === activeId);
    if (i < 1) return;
    const top = layers[i], below = layers[i - 1];
    const merged = makeCanvas();
    const m = merged.getContext('2d');
    m.globalAlpha = below.opacity; if (below.visible) m.drawImage(below.cv, below.x, below.y);
    m.globalAlpha = top.opacity; if (top.visible) m.drawImage(top.cv, top.x, top.y);
    Object.assign(below, { cv: merged, x: 0, y: 0, opacity: 1, visible: true });
    layers.splice(i, 1);
    activeId = below.id;
    render(); renderPanel();
  };
  $('#layerOpacity').oninput = (e) => { const l = active(); if (l) { l.opacity = e.target.value / 100; render(); } };
  $('#undoLayer').onclick = () => { layers.pop(); activeId = layers.at(-1)?.id ?? null; render(); renderPanel(); };

  document.querySelectorAll('.tool').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
  function setTool(t) {
    tool = t;
    document.querySelectorAll('.tool').forEach((x) => x.classList.toggle('active', x.dataset.tool === t));
    board.style.cursor = t === 'move' ? 'move' : t === 'comment' ? 'copy' : 'crosshair';
  }
  document.addEventListener('keydown', (e) => {
    if (!document.querySelector('#page-canvas.active') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); $('#undoLayer').click(); }
    else if (e.key === 'b') setTool('brush'); else if (e.key === 'e') setTool('eraser'); else if (e.key === 'v') setTool('move'); else if (e.key === 'c') setTool('comment');
  });

  // ---- public API ----
  function newCanvas(w, h) {
    W = w; H = h; board.width = W; board.height = H;
    layers = []; activeId = null; seq = 0; pins = [];
    render(); renderPanel(); onPinsChange();
  }

  function loadImage(src) {
    return new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = rej; img.src = src; });
  }

  // Open an image as the base layer; canvas takes the image's size (capped at 2048px on the long side).
  async function openImage(dataUrl, name = 'Image') {
    const img = await loadImage(dataUrl);
    const s = Math.min(1, 2048 / Math.max(img.width, img.height));
    newCanvas(Math.round(img.width * s), Math.round(img.height * s));
    const cv = makeCanvas();
    cv.getContext('2d').drawImage(img, 0, 0, W, H);
    addLayer(name, cv);
    render(); renderPanel();
  }

  async function loadLayers(data) {
    newCanvas(data.width, data.height);
    for (const l of data.layers) {
      const img = await loadImage(l.src);
      const cv = makeCanvas(img.width, img.height);
      cv.getContext('2d').drawImage(img, 0, 0);
      addLayer(l.name, cv, { x: l.x, y: l.y, visible: l.visible, opacity: l.opacity, atTop: true });
    }
    pins = (data.pins || []).map((p) => ({ ...p }));
    render(); renderPanel(); onPinsChange();
  }

  function exportData() {
    render();
    return {
      width: W, height: H,
      pngDataUrl: board.toDataURL('image/png'),
      layers: layers.map((l) => ({ name: l.name, x: l.x, y: l.y, visible: l.visible, opacity: l.opacity, src: l.cv.toDataURL('image/png') })),
      pins: pins.map((p) => ({ ...p })),
    };
  }

  // Where a pin sits, in words (for the message to ChatGPT).
  function where(p) {
    const col = p.x < W / 3 ? 'left' : p.x > (2 * W) / 3 ? 'right' : 'centre';
    const row = p.y < H / 3 ? 'top' : p.y > (2 * H) / 3 ? 'bottom' : 'middle';
    return row === 'middle' && col === 'centre' ? 'centre' : `${row} ${col}`.replace('middle ', '');
  }

  window.Sketch = {
    newCanvas, openImage, loadLayers, exportData,
    isEmpty: () => layers.length === 0 && pins.length === 0,
    hasMarks: () => layers.some((l) => l.visible && l.name !== 'Base image'),
    pins: () => pins.map((p) => ({ ...p, where: where(p) })),
    setPinText: (n, text) => { const p = pins.find((x) => x.n === n); if (p) p.text = text; },
    removePin: (n) => { pins = pins.filter((x) => x.n !== n); pins.forEach((p, i) => (p.n = i + 1)); render(); onPinsChange(); },
    clearPins: () => { pins = []; render(); onPinsChange(); },
    onChange: (cb) => { onChange = cb; },
    onPinsChange: (cb) => { onPinsChange = cb; },
  };
  newCanvas(W, H);
})();
