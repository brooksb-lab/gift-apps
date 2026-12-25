/* ---------- weather through the apps' own site ----------
   On the live site, Open-Meteo requests go to api/wx.js first (cached at Vercel's edge for everyone), and straight to
   Open-Meteo only if that fails. So a phone or car browser that can't reach Open-Meteo still gets a forecast. Dec 25. */
(function(){
  if (!/(^|\.)vercel\.app$/.test(location.hostname)) return;
  const go = window.fetch.bind(window);
  window.fetch = function(input, init){
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const m = /^https:\/\/(api|archive-api)\.open-meteo\.com(\/v1\/(?:forecast|archive)\?.*)$/.exec(url);
    if (!m) return go(input, init);
    const direct = () => go(input, init);
    return go('/api/wx?h=' + m[1] + '&q=' + encodeURIComponent(m[2]), init)
      .then(r => r.ok ? r : direct(), e => (init && init.signal && init.signal.aborted) ? Promise.reject(e) : direct());
  };
})();

// Shared base: small UI kit and date helpers. Plain script, exposes window.Base.
(function(){
const B = window.Base = window.Base || {};

B.$ = s => document.querySelector(s);
B.$$ = s => Array.from(document.querySelectorAll(s));
B.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
B.newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);

/* ---------- dates ---------- */
B.MS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
B.MF = ['January','February','March','April','May','June','July','August','September','October','November','December'];
B.ML = ['J','F','M','A','M','J','J','A','S','O','N','D'];
B.ymd = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
B.parse = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
// One small remembered setting on this phone. Keys carry the app's prefix.
B.lget = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
B.lset = (k, v) => { try { localStorage.setItem(k, v); } catch(e){} };
B.today = () => B.ymd(new Date());
B.fmtDay = (s, long) => B.parse(s).toLocaleDateString('en-US', long ? {weekday:'long',month:'long',day:'numeric'} : {weekday:'short',month:'short',day:'numeric'});
B.fmtRange = e => {
  const a = B.parse(e.start);
  if (!e.end || e.end === e.start) return a.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
  const b = B.parse(e.end);
  return B.MS[a.getMonth()]+' '+a.getDate()+' to '+(a.getMonth()===b.getMonth() ? '' : B.MS[b.getMonth()]+' ')+b.getDate();
};
B.nextSaturday = () => { const d = new Date(); d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7)); return B.ymd(d); };
B.miles = (a, b) => {
  const R = 3958.8, r = Math.PI/180;
  const dLat = (b.lat-a.lat)*r, dLon = (b.lon-a.lon)*r;
  const h = Math.sin(dLat/2)**2 + Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.sqrt(h));
};
B.directions = (lat, lon, query) => 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query || (lat.toFixed(5)+','+lon.toFixed(5)));

/* ---------- toast ---------- */
// toast('Saved') or toast('Removed', { action: 'Undo', run: fn }). With an action it stays 5 seconds.
B.toast = (msg, opt) => {
  const t = B.$('#toast');
  t.textContent = '';
  const span = document.createElement('span'); span.textContent = msg; t.appendChild(span);
  t.classList.toggle('act', !!(opt && opt.run));
  if (opt && opt.run){
    const b = document.createElement('button'); b.textContent = opt.action || 'Undo';
    b.onclick = () => { t.classList.remove('on'); clearTimeout(B.toast.t); opt.run(); };
    t.appendChild(b);
  }
  t.classList.add('on');
  clearTimeout(B.toast.t); B.toast.t = setTimeout(() => t.classList.remove('on'), opt && opt.run ? 5000 : 2800);
};
// The one way things are removed in both apps: gone right away, with 5 seconds to undo.
B.removeWithUndo = (store, col, id, what, after) => {
  const keep = store.get(col, id);
  if (!store.remove(col, id)) return false;
  if (after) after();
  B.toast((what ? what + ' removed' : 'Removed'), { action: 'Undo', run: () => { store.restore(col, keep); B.toast('Back again'); if (after) after(); } });
  return true;
};
// A Home Screen app can stay open for days. When the date changes, reload the next time
// it comes to the front with no card open, so "today" and the month are always right.
B.watchDay = ymdNow => {
  const start = ymdNow();
  const check = () => {
    if (document.visibilityState !== 'visible' || ymdNow() === start) return;
    if (document.querySelector('#sheet.on, .game.on')) return;
    location.reload();
  };
  document.addEventListener('visibilitychange', check);
  setInterval(check, 60000);
  // Also reload when a newer build is live, so an app left open never stays on an old version.
  const mine = (window.APP_CONFIG || {}).version;
  let lastLook = 0;
  const look = async () => {
    if (!mine || document.visibilityState !== 'visible' || Date.now() - lastLook < 5 * 60000) return;
    lastLook = Date.now();
    try {
      const t = await (await fetch('../config.js?t=' + Date.now(), { cache: 'no-store' })).text();
      const m = t.match(/"version":"([^"]+)"/);
      if (m && m[1] !== mine && !document.querySelector('#sheet.on, .game.on')) location.reload();
    } catch(e){}
  };
  document.addEventListener('visibilitychange', look);
  setInterval(look, 5 * 60000);
};

/* ---------- bottom sheet ---------- */
const X = '<button class="x" data-close aria-label="Close"><svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 2l10 10M12 2 2 12"/></svg></button>';
B.X = X;
// Search box over a sheet's list: hides rows that don't match, and group titles left with nothing under them.
B.findBox = ph => '<input class="find" id="find" type="search" placeholder="'+ph+'" autocomplete="off" autocorrect="off" aria-label="'+ph+'">';
B.wireFind = root => {
  const inp = root.querySelector('#find'); if (!inp) return;
  const none = document.createElement('div'); none.className = 'nofind'; none.textContent = 'Nothing by that name'; none.hidden = true; inp.after(none);
  inp.oninput = () => {
    const words = inp.value.toLowerCase().split(/\s+/).filter(Boolean); let hits = 0;
    root.querySelectorAll('.list').forEach(l => {
      let n = 0; l.querySelectorAll('.row').forEach(r => { const t = r.textContent.toLowerCase(), ok = words.every(w => t.includes(w)); r.style.display = ok ? '' : 'none'; if (ok) n++; });
      hits += n; l.style.display = n ? '' : 'none'; const g = l.previousElementSibling; if (g && g.classList.contains('grp')) g.style.display = n ? '' : 'none';
    });
    none.hidden = hits > 0;
  };
};
B.sheet = {
  onClose: null,
  init(){
    const sheet = B.$('#sheet'), sbody = B.$('#sbody'), scrim = B.$('#scrim');
    scrim.onclick = () => B.sheet.close();
    document.addEventListener('keydown', e => { if (e.key === 'Escape') B.sheet.close(); });
    sbody.addEventListener('click', e => { if (e.target.closest('[data-close]')) B.sheet.close(); });
    let y0 = null, dy = 0, last = 0, lastT = 0, v = 0;
    sheet.addEventListener('touchstart', e => { if (sbody.scrollTop > 0 || e.target.closest('input,textarea,select')) return; y0 = last = e.touches[0].clientY; lastT = e.timeStamp; v = dy = 0; sheet.style.transition = 'none'; }, {passive:true});
    sheet.addEventListener('touchmove', e => { if (y0 == null) return; const y = e.touches[0].clientY, dt = e.timeStamp - lastT; if (dt > 0) v = (y - last) / dt; last = y; lastT = e.timeStamp; dy = Math.max(0, y - y0); B.$('#scrim').style.opacity = dy ? Math.max(0, 1 - dy / sheet.offsetHeight) : ''; sheet.style.transform = 'translateY('+dy+'px)'; }, {passive:true});
    sheet.addEventListener('touchend', () => { if (y0 == null) return; sheet.style.transition = ''; B.$('#scrim').style.opacity = ''; if (dy > 110 || (dy > 24 && v > .5)) B.sheet.close(); else sheet.style.transform = ''; y0 = null; });
  },
  open(html, after){
    const sheet = B.$('#sheet'), sbody = B.$('#sbody'), fresh = !sheet.classList.contains('on');
    sbody.innerHTML = html; sbody.scrollTop = 0; sheet.style.transform = '';
    sheet.classList.add('on'); B.$('#scrim').classList.add('on'); document.body.classList.add('sheeton');
    if (after) after(sbody);
    if (fresh) B.enter(sbody);
  },
  isOpen(){ return B.$('#sheet').classList.contains('on'); },
  close(){
    const sheet = B.$('#sheet');
    sheet.classList.remove('on'); B.$('#scrim').classList.remove('on'); document.body.classList.remove('sheeton'); sheet.style.transform = '';
    const f = B.sheet.onClose; if (f) f();
  },
};

/* ---------- two-step confirm button ---------- */
B.confirmTap = (btn, label, fn) => {
  btn.onclick = () => {
    if (!btn.dataset.ok){ btn.dataset.ok = 1; btn.textContent = label || 'Tap again to confirm'; return; }
    fn();
  };
};

/* ---------- motion ---------- */
B.calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// A page or sheet arriving: its parts rise in one after another, numbers count up. Only on arrival, never on a redraw.
B.enter = el => {
  if (B.calm()) return;
  el.classList.remove('enter'); el.offsetWidth; el.classList.add('enter');
  clearTimeout(el._en); el._en = setTimeout(() => el.classList.remove('enter'), 1500);
  B.countUp(el);
};
B.countUp = el => el.querySelectorAll('[data-count]').forEach(n => {
  const to = +n.dataset.count; if (!to || B.calm()) return; const t0 = performance.now();
  const tick = t => { const k = Math.min(1, Math.max(0, (t - t0) / 900)); n.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))).toLocaleString(); if (k < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});

/* ---------- tabs ---------- */
B.tabs = {
  onSwitch: null,
  init(){
    B.$$('.tab[data-tab]').forEach(t => t.onclick = () => { B.sheet.close(); B.tabs.go(t.dataset.tab); });
    const nav = B.$('.tabs'); if (nav){ const p = document.createElement('i'); p.className = 'tabpill'; nav.prepend(p); }
    requestAnimationFrame(B.tabs.pill); window.addEventListener('resize', B.tabs.pill);
  },
  pill(){ // the soft shape behind the current tab, gliding from one to the next
    const t = B.$('.tab.on'), p = B.$('.tabpill'); if (!t || !p) return;
    p.style.transform = 'translateX(' + (t.offsetLeft + t.offsetWidth / 2 - 30) + 'px)'; p.classList.add('on');
  },
  go(id){
    const same = B.tabs.current() === id, order = B.$$('.tab[data-tab]').map(t => t.dataset.tab);
    const v = document.getElementById(id);
    if (!same && v){ v.style.setProperty('--from', (order.indexOf(id) > order.indexOf(B.tabs.current()) ? 1 : -1) * 26 + 'px'); v.style.transition = 'none'; v.offsetWidth; v.style.transition = ''; }
    B.$$('.view').forEach(v => v.classList.toggle('off', v.id !== id));
    B.$$('.tab').forEach(t => t.classList.toggle('on', t.dataset.tab === id));
    B.tabs.pill();
    if (B.tabs.onSwitch) B.tabs.onSwitch(id);
    if (!same && v) B.enter(v);
  },
  current(){ const v = B.$$('.view').find(v => !v.classList.contains('off')); return v && v.id; },
};

/* ---------- files: share sheet out, file picker in ---------- */
// Must be called straight from a tap: iOS only opens the share sheet inside a user gesture.
B.shareFile = (filename, text, title) => {
  const file = new File([text], filename, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })){
    return navigator.share({ files: [file], title }).then(() => true, e => { if (e && e.name !== 'AbortError') B.download(file); return false; });
  }
  B.download(file); return Promise.resolve(true);
};
B.download = file => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
};
B.pickFile = () => new Promise(res => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json,text/plain';
  i.onchange = () => { const f = i.files && i.files[0]; if (!f) return res(null); f.text().then(res, () => res(null)); };
  i.click();
});

/* ---------- offline + install ---------- */
B.registerSW = path => {
  if (!('serviceWorker' in navigator) || (location.protocol !== 'https:' && location.hostname !== 'localhost')) return;
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register(path, { updateViaCache: 'none' }).then(reg => {
    // A Home Screen app can stay open for days: look for a new version each time it comes back.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  // A new version took over: load it, but never in the middle of a card, a form or a game.
  let fresh = false;
  const swap = () => { if (fresh && !document.querySelector('.sheet.on, #sheet.on, .game.on')) location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had || fresh) return; fresh = true; swap(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') swap(); });
  setInterval(swap, 30000);
};
B.isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
B.isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// In Safari on an iPhone, a one-time card that shows how to put the app on the Home Screen.
// The Home Screen app keeps its own saved data, apart from the Safari tab, so it says to use that one.
B.homeScreenTip = (ns, name) => {
  const ios = B.isIOS();
  let seen = false; try { seen = !!localStorage.getItem(ns + ':a2hs'); } catch(e){}
  if (!ios || B.isStandalone() || seen) return;
  setTimeout(() => {
    const el = document.createElement('div'); el.className = 'a2hs';
    el.innerHTML = '<button class="x" aria-label="Close"><svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 2l10 10M12 2 2 12"/></svg></button>'+
      '<b>Put ' + B.esc(name) + ' on your Home Screen</b><p>Tap <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg> Share below, then <b>Add to Home Screen</b>. From then on, open it from the Home Screen.</p>';
    el.querySelector('.x').onclick = () => { try { localStorage.setItem(ns + ':a2hs', '1'); } catch(e){} el.classList.remove('on'); setTimeout(() => el.remove(), 400); };
    document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('on'));
  }, 1500);
};
})();
