// Shared chrome, loaded after core.js by apps that use it: one bar at the bottom that turns into
// whatever comes next, a sheet you can drag, and forms that start with one field.
// It takes over B.sheet, B.tabs and B.toast and keeps how they are called. Looks live in dock.css and each theme.css.
(function(){
const B = window.Base, { $, $$, esc } = B;
const cl = B.clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = B.lerp = (a, b, k) => a + (b - a) * k;

/* ---------- motion ---------- */
B.spring = (a, b, cb, o = {}) => {
  const { k = 300, c = 27, done } = o; let x = a, v = o.v || 0, dead = false, last = 0;
  if (B.calm()){ cb(b, 0); if (done) done(); return { stop(){} }; }
  const f = n => { if (dead) return; let dt = last ? Math.min(.04, (n - last) / 1000) : .016; last = n;
    for (; dt > 0; dt -= .004){ const h = Math.min(dt, .004); v += (k * (b - x) - c * v) * h; x += v * h; }
    if (Math.abs(b - x) < .1 && Math.abs(v) < 4){ cb(b, 0); if (done) done(); return; } cb(x, v); requestAnimationFrame(f); };
  requestAnimationFrame(f); return { stop(){ dead = true; } };
};
B.canvas = cv => { const d = Math.min(3, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return null;
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)){ cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); return { c, w, h }; };

/* ---------- the bar ---------- */
const dock = $('#dock'), pane = p => $('#dock>.pane[data-p=' + p + ']');
let dh = 0, ds = null, state = 'tabs', gone = 0;
B.dock = {
  onShow: null, state: () => state,
  show(p){
    // The pane that leaves is taken out completely once it has faded, so a taller one can't show under the tabs.
    state = p; const nx = pane(p); nx.hidden = false; void nx.offsetHeight;
    $$('#dock>.pane').forEach(x => { x.classList.toggle('on', x === nx); x.inert = x !== nx; });
    clearTimeout(gone); gone = setTimeout(() => $$('#dock>.pane').forEach(x => { x.hidden = x.dataset.p !== state; }), 200);
    const to = pane(p).offsetHeight; if (ds) ds.stop();
    if (!dh){ dh = to; dock.style.height = to + 'px'; }
    else ds = B.spring(dh, to, v => { dh = v; dock.style.height = Math.max(50, v) + 'px'; }, { k: 330, c: 27 });
    dock.dataset.on = p; dimmer(); if (B.dock.onShow) B.dock.onShow(p);
  },
  // Put buttons that are already wired into the bar.
  put(node){ const p = pane('acts'); p.replaceChildren(node); node.classList.add('fresh'); B.dock.show('acts'); },
  acts(xs){ const d = document.createElement('div'); d.className = 'acts'; xs.forEach(x => { const b = document.createElement('button'); b.className = 'btn' + (x.pri ? ' pri' : ''); b.textContent = x.t; b.onclick = x.run; d.append(b); }); B.dock.put(d); },
  // [{ icon, t, s, run }], the last one sits closest to the thumb
  menu(xs, key){ const p = pane('menu'); p.innerHTML = (key || '') + xs.map((x, i) => '<button style="--i:' + (xs.length - i) + '">' + x.icon + '<span><b>' + esc(x.t) + '</b><small>' + esc(x.s) + '</small></span></button>').join('') + '<button class="cancel">Cancel</button>';
    p.querySelectorAll('button').forEach((b, i) => b.onclick = () => { B.dock.show('tabs'); if (xs[i]) xs[i].run(); });
    if (B.sheet.isOpen()) B.sheet.close(); B.dock.show('menu'); },
};
addEventListener('resize', () => { dh = 0; B.dock.show(state); B.tabs.pill(true); if (pos !== 'closed') put(at(pos)); });

/* ---------- the sheet ---------- */
const sheet = $('#sheet'), head = $('#sheethead'), body = $('#sbody'), scrim = $('#scrim'), root = $('#chrome');
let y = 0, pos = 'closed', ss = null, hero = false;
const wide = () => innerWidth >= 760;   // a card opens all the way on a big screen
const H = () => sheet.offsetHeight, at = p => p === 'full' ? 0 : p === 'half' ? (wide() ? 0 : Math.max(0, H() - innerHeight * .6)) : H() + 80;
function dimmer(){ const m = state === 'menu', k = m ? 1 : pos === 'closed' && !sheet.style.visibility ? 0 : cl(1 - y / H(), 0, 1); scrim.style.opacity = k; scrim.classList.toggle('soft', !m); scrim.style.pointerEvents = m || pos !== 'closed' ? 'auto' : 'none'; }
function put(v){ y = v; sheet.style.transform = 'translate3d(0,' + v + 'px,0)'; dimmer(); if (B.sheet.onMove) B.sheet.onMove(v); }
function move(p, v = 0){
  pos = p; if (ss) ss.stop(); sheet.style.visibility = 'visible'; sheet.dataset.at = p;
  ss = B.spring(y, at(p), put, { v, k: p === 'closed' ? 260 : 290, c: p === 'closed' ? 32 : 28, done(){ if (p === 'closed'){ sheet.style.visibility = ''; dimmer(); } } });
}
B.sheet = {
  onClose: null, onMove: null,
  init(){
    scrim.onclick = () => state === 'menu' ? B.dock.show('tabs') : B.sheet.close();
    document.addEventListener('keydown', e => { if (e.key === 'Escape') scrim.onclick(); });
    root.addEventListener('click', e => { if (e.target.closest('[data-close]')) B.sheet.close(); });
    let g = null;
    const down = cy => { if (ss) ss.stop(); g = { y0: cy, s: y, t: performance.now(), l: cy, v: 0 }; };
    const drag = cy => { const n = performance.now(); g.v = lerp(g.v, (cy - g.l) / Math.max(1, n - g.t) * 1000, .5); g.l = cy; g.t = n; let v = g.s + cy - g.y0; if (v < 0) v = -Math.pow(-v, .7); put(v); };
    const up = () => { if (!g) return; const v = performance.now() - g.t > 120 ? 0 : g.v, end = y + v * .18; g = null;
      const c = ['full', 'half', 'closed'].filter(p => p !== 'half' || (hero && at('half') > 60)).sort((a, b) => Math.abs(at(a) - end) - Math.abs(at(b) - end))[0];
      c === 'closed' ? B.sheet.close(v) : move(c, v); };
    // A hairline under the title once the list slides beneath it.
    body.addEventListener('scroll', () => sheet.classList.toggle('scrolled', body.scrollTop > 2), { passive: true });
    head.addEventListener('pointerdown', e => { if (e.target.closest('button,a,input')) return; down(e.clientY); try { head.setPointerCapture(e.pointerId); } catch(_){} });
    head.addEventListener('pointermove', e => { if (g) drag(e.clientY); });
    ['pointerup', 'pointercancel'].forEach(t => head.addEventListener(t, up));
    // Half open, a swipe anywhere moves the card. Fully open, pulling down from the top does.
    let t0 = null;
    body.addEventListener('touchstart', e => { const t = e.touches[0]; t0 = e.touches.length > 1 || e.target.closest('canvas,input[type=range],textarea') ? null : { x: t.clientX, y: t.clientY, m: 0 }; }, { passive: true });
    body.addEventListener('touchmove', e => { if (!t0 || t0.m < 0) return; const t = e.touches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y;
      if (!t0.m){ if (!dx && !dy) return; if (Math.abs(dy) >= Math.abs(dx) && e.cancelable && (pos === 'half' || (dy > 0 && body.scrollTop <= 0))){ t0.m = 1; down(t0.y); } else { t0.m = -1; return; } }
      e.preventDefault(); drag(t.clientY); }, { passive: false });
    ['touchend', 'touchcancel'].forEach(t => body.addEventListener(t, () => { if (t0 && t0.m === 1) up(); t0 = null; }));
  },
  /* html can start with .hero and .shead: they become the handle. A row marked .dk becomes the bar.
     after(root) can find everything, the bar included. opt.tall keeps a form at full height. */
  open(html, after, opt = {}){
    const was = pos !== 'closed', wasHero = hero;
    if (document.activeElement && root.contains(document.activeElement)) document.activeElement.blur();
    body.innerHTML = html; head.replaceChildren(...body.querySelectorAll(':scope>.hero,:scope>.shead'));
    hero = !!head.querySelector('.hero'); sheet.classList.toggle('withhero', hero); sheet.classList.toggle('tall', hero || !!opt.tall);
    const dk = body.querySelector('.dk'); if (!dk) pane('acts').replaceChildren();
    body.scrollTop = 0; sheet.classList.remove('scrolled'); sheet.classList.add('on'); document.body.classList.add('sheeton');
    if (after) after(root);
    if (dk) B.dock.put(dk); else B.dock.show('tabs');
    if (!was) put(H() + 80); else if (y > H()) put(H());
    move(hero ? (was && wasHero ? pos : 'half') : 'full');
    if (!was || opt.enter) B.enter(body);
  },
  isOpen: () => sheet.classList.contains('on'),
  close(v){
    if (document.activeElement && root.contains(document.activeElement)) document.activeElement.blur();
    if (pos !== 'closed'){ sheet.classList.remove('on'); document.body.classList.remove('sheeton'); move('closed', typeof v === 'number' ? v : 0); }
    if (state !== 'tabs') B.dock.show('tabs');
    const f = B.sheet.onClose; if (f) f();
  },
};
// The keyboard covers the bottom of the screen on an iPhone. While he or she types, the bar rides on top of it.
if (window.visualViewport){
  const vv = window.visualViewport, fit = () => { const typing = document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName) && root.contains(document.activeElement);
    const kb = typing && vv.scale < 1.05 ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0; document.documentElement.style.setProperty('--kb', (kb > 80 ? Math.round(kb) : 0) + 'px'); };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); document.addEventListener('focusin', fit);
  document.addEventListener('focusout', () => setTimeout(() => { fit(); if (!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) scrollTo(0, 0); }, 60));
}

// Pills come and go at the bottom left of the map (rain, an open round, drive time). Ask sits above however many there are.
const left = $('.mapfoot .left');
if (left && window.ResizeObserver) new ResizeObserver(() => { const h = left.offsetHeight; document.documentElement.style.setProperty('--askup', (h ? h + 8 : 0) + 'px'); }).observe(left);

/* From the Home Screen, iOS sometimes lays the page out short of the real screen (by the height of the clock area), or leaves it
   shifted after the keyboard closes. Either one shows as a bar along the bottom. --vgap is how much is missing; base/grid.css
   stretches everything pinned to the bottom by it. It is 0 on a page that fits. */
if (B.isStandalone()){
  const ruler = document.createElement('div'); ruler.style.cssText = 'position:fixed;left:0;top:0;width:0;height:100vh;height:100lvh;visibility:hidden;pointer-events:none'; document.body.append(ruler);
  let was = -1;
  const typing = () => /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
  const fit = () => { if (typing()) return; if (scrollY || (window.visualViewport && visualViewport.offsetTop && visualViewport.scale < 1.05)) scrollTo(0, 0);
    const g = Math.round(ruler.offsetHeight - innerHeight), v = g > 0 && g <= 120 ? g : 0; if (v !== was){ was = v; document.documentElement.style.setProperty('--vgap', v + 'px'); } };
  const soon = () => { fit(); setTimeout(fit, 120); setTimeout(fit, 600); };
  ['resize', 'pageshow', 'orientationchange', 'focusout'].forEach(t => addEventListener(t, soon));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); });
  if (window.visualViewport) visualViewport.addEventListener('resize', soon);
  soon();
}

/* ---------- tabs ---------- */
B.tabs.init = () => { scrub(); $$('.tab[data-tab]').forEach(t => t.onclick = () => { B.sheet.close(); B.tabs.go(t.dataset.tab); }); B.dock.show('tabs'); B.tabs.pill(true); if (document.fonts) document.fonts.ready.then(() => B.tabs.pill(true)); };
// The app draws its own mark for the current tab: onMark(x, now) gets its middle.
B.tabs.onMark = null;
// Light or dark follows the phone's setting. onDark(fn) runs fn(isDark) whenever it changes.
const dq = matchMedia('(prefers-color-scheme: dark)');
B.dark = () => dq.matches;
B.onDark = fn => dq.addEventListener ? dq.addEventListener('change', e => fn(e.matches)) : dq.addListener(e => fn(e.matches));
// A soft lens slides under the tab you're on, stretching a little as it goes.
let lx = null, ls = null;
function lens(t, now){
  const bar = t.parentNode; let L = bar.querySelector('.lens'); if (!L){ L = document.createElement('i'); L.className = 'lens'; L.setAttribute('aria-hidden', 'true'); bar.prepend(L); }
  const to = t.offsetLeft + 4, w = t.offsetWidth - 8; if (w <= 0) return; L.style.width = w + 'px'; if (ls) ls.stop();
  if (lx == null || now || B.calm()){ lx = to; L.style.transform = 'translateX(' + to + 'px)'; return; }
  // While it travels it stretches like a drop, and the light on the bar follows it.
  ls = B.spring(lx, to, v => { lx = v; const st = Math.min(.2, Math.abs(to - v) / 320); L.style.transform = 'translateX(' + v + 'px) scale(' + (1 + st) + ',' + (1 + st * .3) + ')'; bar.style.setProperty('--lx', (v + w / 2) + 'px'); }, { k: 300, c: 26 });
  bar.style.setProperty('--lx', (to + w / 2) + 'px');
}
// Press the bar and slide: the lens lifts and follows your finger, and the tab under it opens when you let go.
function scrub(){
  const bar = $('#dock .tabs'); if (!bar || bar.dataset.scrub) return; bar.dataset.scrub = 1;
  let p = null, eat = false;
  const at = x => [...bar.querySelectorAll('.tab[data-tab]')].find(t => { const r = t.getBoundingClientRect(); return x >= r.left && x < r.right; });
  bar.addEventListener('pointerdown', e => { if (!e.target.closest('.tab')) return; p = { x: e.clientX, m: false }; const L = bar.querySelector('.lens'); if (L) L.classList.add('lift'); });
  bar.addEventListener('pointermove', e => { if (!p) return; if (!p.m && Math.abs(e.clientX - p.x) < 10) return; p.m = true; const t = at(e.clientX); if (t) lens(t); });
  const end = e => { if (!p) return; const L = bar.querySelector('.lens'); if (L) L.classList.remove('lift');
    if (p.m && e.type === 'pointerup'){ const t = at(e.clientX); eat = true; setTimeout(() => eat = false, 60); if (t && !t.classList.contains('on')) t.click(); else B.tabs.pill(); }
    else if (p.m) B.tabs.pill(); p = null; };
  bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
  bar.addEventListener('click', e => { if (eat && e.isTrusted){ e.stopPropagation(); e.preventDefault(); } }, true);
}
B.tabs.pill = now => { const t = $('.tab.on'); if (t) lens(t, now === true); if (t && B.tabs.onMark) B.tabs.onMark(t.offsetLeft + t.offsetWidth / 2, now === true); $$('.tab').forEach(x => x.setAttribute('aria-current', x === t ? 'page' : 'false')); };

/* ---------- messages ---------- */
// The app says them in its own top bar when that is in view (B.say returns true). Otherwise the usual pill.
const pill = B.toast;
B.toast = (msg, opt) => { setTimeout(() => { if (B.say && !$('.game.on') && (!B.sheet.isOpen() || hero && pos === 'half') && B.say(msg, opt)) return; pill(msg, opt); }); };

/* ---------- form rows ---------- */
const CHEV = '<svg class="ch" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 4l4 4 4-4"/></svg>';
B.row = (label, val) => '<div class="rowf"><span>' + label + '</span><b>' + val + '</b></div>';
B.fold = (label, val, inner, o = {}) => '<button type="button" class="rowf' + (o.cls ? ' ' + o.cls : '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + ' aria-expanded="' + !!o.open + '"><span>' + label + '</span><b><i class="v">' + val + '</i>' + CHEV + '</b></button><div class="fold' + (o.open ? ' open' : '') + '"' + (o.open ? '' : ' inert') + '><div>' + inner + '</div></div>';
// One line of text behind a row. f is the field it fills in.
B.textRow = (f, label, val, ph, o = {}) => B.fold(label, val ? esc(val) : 'Add', (o.multi ? '<textarea rows="3" ' : '<input ' + (o.num ? 'type="number" inputmode="' + (o.num === true ? 'numeric' : o.num) + '" ' : '')) + 'class="line" data-f="' + f + '" placeholder="' + esc(ph) + '" aria-label="' + esc(label) + '"' + (o.max ? ' maxlength="' + o.max + '"' : '') + (o.multi ? '>' + esc(val || '') + '</textarea>' : ' value="' + esc(val || '') + '" autocapitalize="' + (o.cap || 'sentences') + '">'), { cls: val ? '' : 'none', open: o.open });
// Choices behind a row: opts are [value, words, icon]
B.pickRow = (f, label, opts, cur, none) => { const c = opts.find(o => o[0] === cur); return B.fold(label, c ? (c[2] || '') + esc(c[1]) : none || 'Choose', '<div class="opts' + (opts[0][2] ? '' : ' words') + '" data-f="' + f + '">' + opts.map(o => '<button type="button" data-k="' + esc(String(o[0])) + '" aria-pressed="' + (o === c) + '">' + (o[2] || '') + '<span>' + esc(o[1]) + '</span></button>').join('') + '</div>', { cls: c ? '' : 'none' }); };
const unfold = (r, on) => { r.setAttribute('aria-expanded', on); const f = r.nextElementSibling; f.classList.toggle('open', on); f.inert = !on; return f; };
B.unfold = unfold;
root.addEventListener('click', e => {
  const r = e.target.closest('.rowf[aria-expanded]');
  if (r){ const on = r.getAttribute('aria-expanded') !== 'true', f = unfold(r, on), i = f.querySelector('.line'); if (on && i) i.focus({ preventScroll: true }); if (on) setTimeout(() => f.scrollIntoView({ block: 'nearest', behavior: B.calm() ? 'auto' : 'smooth' }), 380); return; }
  const o = e.target.closest('.opts button');
  if (o){ const box = o.parentNode, row = o.closest('.fold').previousElementSibling; [...box.children].forEach(z => z.setAttribute('aria-pressed', z === o));
    row.querySelector('.v').innerHTML = o.innerHTML; row.classList.remove('none'); setTimeout(() => { if (row.isConnected) unfold(row, false); }, 240);
    box.dispatchEvent(new CustomEvent('choose', { bubbles: true, detail: { f: box.dataset.f, k: o.dataset.k } })); }
});
root.addEventListener('input', e => { const i = e.target; if (!i.matches('.fold .line')) return; const r = i.closest('.fold').previousElementSibling, v = i.value.trim(); r.querySelector('.v').textContent = v || 'Add'; r.classList.toggle('none', !v); });

/* ---------- one field, then the rest fills in ----------
   o: { title, ph, d (what is being filled in), value, picked, search(q) => [{ k, n, s, icon, right }], pick(k, d), free(q) => row or null,
        rows(d) => html once something is picked, start(d) => html before that, wire(rest, F), ready(d) => what is missing or '', save(d), saveText } */
B.findForm = o => {
  const d = o.d, F = { d, picked: !!o.picked };
  B.sheet.open('<div class="shead"><h2>' + esc(o.title) + '</h2>' + B.X + '</div><div class="find1' + (F.picked ? ' got' : '') + '"><input id="fn" value="' + esc(o.value || '') + '" placeholder="' + esc(o.ph) + '" aria-label="' + esc(o.ph) + '" autocomplete="off" autocorrect="off" autocapitalize="words" enterkeyhint="done"></div><div class="res" id="fsug"></div><div class="rest" id="frest"></div>' +
    '<div class="acts dk"><button class="btn" data-close style="flex:.6">Cancel</button><button class="btn pri" id="fsave">' + esc(o.saveText || 'Save') + '</button></div>', bx => {
    const q = s => bx.querySelector(s), inp = F.input = q('#fn'), res = F.results = q('#fsug'), rest = F.rest = q('#frest'), save = q('#fsave'), find = q('.find1');
    F.mark = () => { save.classList.toggle('wait', !!o.ready(d, F)); };
    F.paint = still => { rest.classList.toggle('still', !!still); rest.innerHTML = F.picked ? o.rows(d, F) : o.start ? o.start(d, F) : ''; [...rest.children].forEach((c, i) => c.style.setProperty('--i', i)); find.classList.toggle('got', F.picked); if (o.wire) o.wire(rest, F); F.mark(); };
    F.choose = name => { if (name != null) inp.value = name; inp.blur(); res.innerHTML = ''; F.picked = true; F.paint(); };
    const list = () => { const t = inp.value.trim(), xs = o.search(t), fr = t && o.free ? o.free(t, xs) : null; if (fr) xs.push(fr);
      res.innerHTML = xs.map((x, i) => '<button type="button" style="--i:' + i + '" data-i="' + i + '">' + (x.icon || '') + '<span><b>' + esc(x.n) + '</b>' + (x.s ? '<small>' + esc(x.s) + '</small>' : '') + '</span>' + (x.right ? '<em>' + x.right + '</em>' : '') + '</button>').join('');
      [...res.children].forEach((b, i) => b.onclick = () => { o.pick(xs[i].k, d, F); F.choose(xs[i].name != null ? xs[i].name : xs[i].n); }); };
    F.list = list;
    if (o.search){ inp.addEventListener('input', () => { F.picked = false; list(); F.paint(true); }); inp.addEventListener('focus', () => { if (F.picked) inp.select(); }); if (!F.picked) list(); }
    inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); const b = res.querySelector('button'); o.search && !F.picked && b && inp.value.trim() ? b.click() : inp.blur(); } });
    rest.addEventListener('input', e => { const f = e.target.dataset.f; if (f){ d[f] = e.target.value; if (o.changed) o.changed(f, F); F.mark(); } });
    rest.addEventListener('choose', e => { d[e.detail.f] = e.detail.k; if (o.changed) o.changed(e.detail.f, F); F.mark(); });
    save.onclick = () => { const miss = o.ready(d, F); if (miss){ B.toast(miss); if (o.missing) o.missing(F); return; } o.save(d, save); };
    if (o.mount) o.mount(F); F.paint();
  }, { tall: true, enter: true });
  return F;
};
// The button says so before the form goes away.
B.saved = (btn, then) => { btn.textContent = 'Saved'; btn.classList.add('did'); btn.disabled = true; setTimeout(then, B.calm() ? 0 : 420); };

/* A place: search by name, or stand there, or point at it on the map.
   o: { title, ph, d: { doc, name, lat, lon, addr, ... }, key, near, map (is there one), toMap(), onPick(place, d), rows(d), ready, save } */
B.placeForm = o => {
  const d = o.d, here = F => {
    if (!navigator.geolocation) return B.toast('Location isn\'t available');
    F.rest.querySelectorAll('[data-here] .v,[data-here] b').forEach(x => x.textContent = 'Finding you…');
    navigator.geolocation.getCurrentPosition(p => { d.lat = +p.coords.latitude.toFixed(5); d.lon = +p.coords.longitude.toFixed(5); d.addr = ''; d.here = true; F.picked = true; F.results.innerHTML = ''; if (F.rest.isConnected) F.paint(); },
      () => { B.toast('Couldn\'t get your location'); if (F.rest.isConnected) F.paint(true); }, { enableHighAccuracy: true, timeout: 15000 });
  };
  const tool = (a, t, s, ic) => '<button type="button" class="rowb" ' + a + '>' + ic + '<span><b>' + t + '</b><small>' + s + '</small></span></button>';
  const HERE = '<svg class="ic" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="13" cy="13" r="7"/><path d="M13 2.500v4M13 19.500v4M2.500 13h4M19.500 13h4"/><circle cx="13" cy="13" r="2.600" fill="var(--hot)" stroke="none"/></svg>';
  const MAP = '<svg class="ic" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M13 20S6.500 13.800 6.500 9.200a6.500 6.500 0 0 1 13 0C19.500 13.800 13 20 13 20z"/><path d="M5 23h16"/><circle cx="13" cy="9.200" r="2.200" fill="var(--hot)" stroke="none"/></svg>';
  const tools = () => tool('data-here', 'I\'m here now', 'Uses where you\'re standing', HERE) + (o.map ? tool('data-map', 'Point to it on the map', 'Move the map under the pin', MAP) : '');
  return B.findForm({ ...o, value: d.name, picked: !!(d.doc || d.named || d.lat != null),
    start: () => (d.name.trim().length > 1 ? tool('data-use', 'Use “' + esc(d.name.trim()) + '”', 'Then say where it is', MAP.replace('<path d="M5 23h16"/>', '')) : '') + tools(),
    rows: () => o.rows(d) + B.fold('Where', d.lat == null ? 'Not set yet' : d.addr ? esc(d.addr.replace(/, USA$/, '')) : d.here ? 'Where you are' : 'Set on the map', tools(), { id: 'fwhere', open: d.lat == null, cls: d.lat == null ? 'need' : 'clip' }),
    ready: () => !d.name.trim() && !(o.noName && o.noName(d)) ? 'Give it a name' : d.lat == null ? 'Say where it is first' : '',
    missing: F => { const w = F.rest.querySelector('#fwhere'); if (w && d.lat == null) B.unfold(w, true); else if (!d.name.trim()) F.input.focus(); },
    wire: (rest, F) => { const on = (s, f) => { const b = rest.querySelector(s); if (b) b.onclick = f; };
      on('[data-here]', () => here(F)); on('[data-map]', () => { d.named = true; d.here = false; o.toMap(); }); on('[data-use]', () => { d.named = true; F.choose(d.name.trim()); }); if (o.wire) o.wire(rest, F); },
    mount: F => { F.input.addEventListener('input', () => { d.name = F.input.value; if (!F.picked) F.paint(true); F.mark(); });
      if (o.key) B.placeSearch({ input: F.input, list: F.results, key: o.key, near: o.near, onError: m => B.toast(m), onPick: p => { Object.assign(d, { name: p.name, lat: p.lat, lon: p.lon, addr: p.address, named: true, here: false }); o.onPick(p, d); F.choose(p.name); } }); },
  });
};
})();
