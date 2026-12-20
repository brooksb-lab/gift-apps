// Marsh Light: "Identify a bird". Her photo never leaves the phone.
// Google's bird photo model (birdid/, Apache 2.0) runs here in the page. Its guesses are then
// weighed by what is recorded in Palm Beach County (birds.js) and in which month.
// The files are about 7 MB, fetched once when she first opens the Birds tab, then kept for use with no signal.
(function(){
const B = window.Base, { $, esc, toast } = B;
const DIR = 'birdid/', STORE = 'marsh-light-birdid-1', SIZE = 224; // STORE is also named in sw.js
const COUNTY = new Map((window.BIRDS || []).map(b => [b[1], b]));
let ready = null, run, inp, out, labels, pad;

async function file(name){
  const url = new URL(DIR + name, location.href).href;
  let c = null; try { c = await caches.open(STORE); } catch(e){}
  const hit = c && await c.match(url); if (hit) return hit;
  const r = await fetch(url); if (!r.ok) throw new Error(name + ' ' + r.status);
  if (c) try { await c.put(url, r.clone()); } catch(e){}
  return r;
}
const FILES = ['engine.js', 'engine.wasm', 'birds.tflite', 'labels.json'];
let kept = null;
const keep = () => kept = kept || Promise.all(FILES.map(file)).catch(() => { kept = null; });
function load(){
  return ready = ready || (async () => {
    if (kept) await kept; // already downloading: don't fetch twice
    const [js, wasm, model, lab] = await Promise.all(FILES.map(file));
    if (!window.tflite_web_api_ModuleFactory){
      const src = URL.createObjectURL(new Blob([await js.text()], { type: 'text/javascript' }));
      await new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('engine')); document.head.appendChild(s); });
      URL.revokeObjectURL(src);
    }
    const M = await window.tflite_web_api_ModuleFactory({ wasmBinary: await wasm.arrayBuffer() });
    const buf = new Uint8Array(await model.arrayBuffer()), at = M._malloc(buf.length);
    M.HEAPU8.set(buf, at);
    const r = M.TFLiteWebModelRunner.CreateFromBufferAndOptions(at, buf.length, { numThreads: 1, enableProfiling: false, maxProfilingBufferEntries: 1 });
    if (!r.ok()) throw new Error(r.errorMessage());
    run = r.value(); inp = run.GetInputs().get(0); out = run.GetOutputs().get(0);
    labels = await lab.json();
    pad = document.createElement('canvas'); pad.width = pad.height = SIZE;
  })().catch(e => { ready = null; throw e; });
}

/* ---------- guesses ---------- */
// Box: { x, y, s } is a square in the photo's own pixels. Returns the model's score per label, 0 to 1.
function look(img, box){
  const g = pad.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#808080'; g.fillRect(0, 0, SIZE, SIZE);
  g.drawImage(img, box.x, box.y, box.s, box.s, 0, 0, SIZE, SIZE);
  const d = g.getImageData(0, 0, SIZE, SIZE).data, a = inp.data();
  for (let i = 0, j = 0; i < d.length; i += 4){ a[j++] = d[i]; a[j++] = d[i + 1]; a[j++] = d[i + 2]; }
  if (!run.Infer()) throw new Error('infer');
  return Float32Array.from(out.data(), v => v / 255);
}
// A bird recorded here often, in this month, counts for more. One never recorded here barely counts.
function weight(sci, month){
  const c = COUNTY.get(sci); if (!c) return 0.02;
  return (0.05 + (+String(c[4])[month] || 0) / 9) * Math.pow(c[3], 0.25) / 3;
}
function rank(scores, month){
  const sum = new Map(); let total = 0;
  scores.forEach(o => o.forEach((v, i) => { const l = labels[i]; if (!l || !v) return; const w = v * weight(l[1], month); total += w; const e = sum.get(l[1]); if (e) e.w += w; else sum.set(l[1], { n: l[0], sci: l[1], w }); }));
  return [...sum.values()].sort((a, b) => b.w - a.w).slice(0, 3).map(e => ({ n: e.n, sci: e.sci, p: e.w / total }));
}
const tighter = (b, k) => ({ x: b.x + b.s * (1 - k) / 2, y: b.y + b.s * (1 - k) / 2, s: b.s * k });
const classify = (img, box, month) => rank([look(img, box), look(img, tighter(box, 0.8))], month);

/* ---------- her photo ---------- */
// When and where it was taken, from the photo's own tags (JPEG), so an old photo isn't logged as today.
function tags(buf){
  const v = new DataView(buf), r = {};
  try {
    if (v.getUint16(0) !== 0xFFD8) return r;
    let p = 2;
    while (p < v.byteLength - 10 && v.getUint16(p) !== 0xFFE1){ if (v.getUint8(p) !== 0xFF) return r; p += 2 + v.getUint16(p + 2); }
    if (v.getUint32(p + 4) !== 0x45786966) return r;
    const t = p + 10, le = v.getUint16(t) === 0x4949, u16 = o => v.getUint16(t + o, le), u32 = o => v.getUint32(t + o, le);
    const dir = o => { const m = {}; for (let i = 0, n = u16(o); i < n; i++){ const e = o + 2 + i * 12; m[u16(e)] = e; } return m; };
    const a = dir(u32(4));
    if (a[0x8769]){
      const x = dir(u32(a[0x8769] + 8))[0x9003];
      if (x){ const o = u32(x + 8); let s = ''; for (let i = 0; i < 16; i++) s += String.fromCharCode(v.getUint8(t + o + i));
        const m = s.match(/^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d)/); if (m && +m[1] > 1990){ r.date = m[1] + '-' + m[2] + '-' + m[3]; r.time = m[4]; } }
    }
    if (a[0x8825]){
      const q = dir(u32(a[0x8825] + 8));
      const deg = (e, ref) => { const o = u32(e + 8), n = i => u32(o + i * 8) / (u32(o + i * 8 + 4) || 1); return (n(0) + n(1) / 60 + n(2) / 3600) * (/[SW]/.test(String.fromCharCode(v.getUint8(t + ref + 8))) ? -1 : 1); };
      if (q[1] && q[2] && q[3] && q[4]){ const la = deg(q[2], q[1]), lo = deg(q[4], q[3]); if (isFinite(la) && isFinite(lo) && (la || lo)){ r.lat = +la.toFixed(5); r.lon = +lo.toFixed(5); } }
    }
  } catch(e){}
  return r;
}
async function photo(f){
  const url = URL.createObjectURL(f), im = new Image();
  try {
    im.src = url; await im.decode();
    const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
function pickPhoto(){
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
  i.style.display = 'none'; document.body.appendChild(i); // iOS drops the event if the input isn't on the page
  i.onchange = () => { const f = i.files[0]; i.remove(); if (f) open(f); };
  i.oncancel = () => i.remove();
  load().catch(() => {});
  i.click();
}

/* ---------- the sheet ---------- */
// Words matched to how often each level was right when tested on 200 county photos
// (Dec 2026): 96%, 70%, 58% and 29% right. Its first guess was right on 153, one of its three on 171.
const sure = p => p >= 0.9 ? 'Very likely' : p >= 0.7 ? 'Likely' : p >= 0.4 ? 'Maybe' : 'A guess';
async function open(f){
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>Which bird is it?</h2><div class="meta" id="idmsg">Looking…</div></div>' + B.X + '</div>' +
    '<div class="idframe"><canvas id="idc"></canvas><div class="idscan" id="idscan"></div></div>' +
    '<input type="range" class="idzoom" id="idz" min="0" max="100" value="0" aria-label="Zoom">' +
    '<div id="idres"></div>');
  const cv = $('#idc'), msg = $('#idmsg'), here = () => document.body.contains(cv);
  let img, meta = {};
  try { img = await photo(f); } catch(e){ if (here()) msg.textContent = 'That photo wouldn\'t open. Try another one.'; return; }
  try { meta = tags(await f.slice(0, 262144).arrayBuffer()); } catch(e){}
  if (!here()) return;
  const month = meta.date ? +meta.date.slice(5, 7) - 1 : new Date().getMonth();
  const full = Math.min(img.width, img.height), least = Math.min(full, Math.max(48, full * 0.08));
  let box = { x: (img.width - full) / 2, y: (img.height - full) / 2, s: full };
  const px = cv.width = cv.height = Math.round(Math.min(cv.clientWidth || 340, 480) * Math.min(3, devicePixelRatio || 1));
  const draw = () => cv.getContext('2d').drawImage(img, box.x, box.y, box.s, box.s, 0, 0, px, px);
  const clamp = () => { box.s = Math.max(least, Math.min(full, box.s)); box.x = Math.max(0, Math.min(img.width - box.s, box.x)); box.y = Math.max(0, Math.min(img.height - box.s, box.y)); };
  const z = $('#idz'), toZ = () => z.value = full > least ? 100 * Math.log(full / box.s) / Math.log(full / least) : 0;
  const zoomTo = (s, fx, fy) => { s = Math.max(least, Math.min(full, s)); box.x += (box.s - s) * fx; box.y += (box.s - s) * fy; box.s = s; clamp(); draw(); };
  draw();
  try { await load(); } catch(e){
    console.warn('Bird ID:', e);
    if (here()){ $('#idscan').remove(); msg.textContent = navigator.onLine === false ? 'Needs a signal the first time. After that it works anywhere.' : 'Bird ID couldn\'t start on this phone.'; results([]); }
    return;
  }
  await new Promise(r => setTimeout(r, 60)); // let the photo paint first
  if (!here()) return;

  function results(top){
    const el = $('#idres'); if (!el) return;
    const log = (n, sci) => window.MLSight.openForm({ species: n || '', sci: sci || '', date: meta.date, time: meta.time, lat: meta.lat, lon: meta.lon, fromPhoto: !!meta.date, shot: true });
    el.innerHTML = top.map((t, i) => { const c = COUNTY.get(t.sci);
      return '<div class="idrow' + (i ? '' : ' first') + '">' + (c && c[5] ? '<img src="' + esc(c[5].replace('/medium.', '/square.')) + '" alt="" onerror="this.style.visibility=\'hidden\'">' : '<span class="noimg"></span>') +
        '<span class="tx"><b>' + esc(t.n) + '</b><small>' + sure(t.p) + (c ? '' : ' · not usually around here') + '</small><i><u style="width:' + Math.round(t.p * 100) + '%"></u></i></span>' +
        '<button class="btn' + (i ? '' : ' pri') + '" data-i="' + i + '">Log it</button></div>'; }).join('') +
      '<div class="acts"><button class="btn" id="idnew">Another photo</button><button class="btn" id="idnone">Type the name</button></div>' +
      '<div class="note">Works without a signal. Your photo stays on this phone. It can be wrong, so compare before you log it.</div>';
    el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => log(top[+b.dataset.i].n, top[+b.dataset.i].sci));
    el.querySelector('#idnew').onclick = pickPhoto;
    el.querySelector('#idnone').onclick = () => log();
  }
  const judge = () => {
    if (!here()) return;
    try {
      const top = classify(img, box, month);
      msg.textContent = top.length && top[0].p >= 0.4 ? 'Drag or pinch so the bird fills the frame.' : 'Not sure yet. Pinch in until the bird fills the frame.';
      results(top);
    } catch(e){ console.warn('Bird ID:', e); msg.textContent = 'Something went wrong. Try another photo.'; }
  };
  let t = 0; const soon = () => { clearTimeout(t); t = setTimeout(judge, 180); };
  $('#idscan').remove(); toZ(); judge();

  // One finger moves the photo, two fingers zoom. The slider does the same for one hand.
  const on = new Map();
  cv.addEventListener('touchstart', e => e.stopPropagation(), { passive: true }); // don't let the sheet drag too
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); on.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); };
  cv.onpointermove = e => {
    const was = on.get(e.pointerId); if (!was) return;
    const w = cv.clientWidth, now = { x: e.offsetX, y: e.offsetY }, other = [...on].find(([id]) => id !== e.pointerId);
    if (other){
      const o = other[1], d0 = Math.hypot(was.x - o.x, was.y - o.y), d1 = Math.hypot(now.x - o.x, now.y - o.y);
      if (d0 > 8 && d1 > 8) zoomTo(box.s * d0 / d1, (now.x + o.x) / 2 / w, (now.y + o.y) / 2 / w);
    } else { box.x -= (now.x - was.x) * box.s / w; box.y -= (now.y - was.y) * box.s / w; clamp(); draw(); }
    on.set(e.pointerId, now); toZ(); soon();
  };
  cv.onpointerup = cv.onpointercancel = e => on.delete(e.pointerId);
  z.oninput = () => { zoomTo(full * Math.pow(least / full, z.value / 100), 0.5, 0.5); soon(); };
}

window.MLId = { pickPhoto, open, keep, _test: { load, classify, tags } };
})();
