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
B.sheet = {
  onClose: null,
  init(){
    const sheet = B.$('#sheet'), sbody = B.$('#sbody'), scrim = B.$('#scrim');
    scrim.onclick = () => B.sheet.close();
    document.addEventListener('keydown', e => { if (e.key === 'Escape') B.sheet.close(); });
    sbody.addEventListener('click', e => { if (e.target.closest('[data-close]')) B.sheet.close(); });
    let y0 = null, dy = 0;
    sheet.addEventListener('touchstart', e => { if (sbody.scrollTop > 0 || e.target.closest('input,textarea,select')) return; y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none'; }, {passive:true});
    sheet.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); sheet.style.transform = 'translateY('+dy+'px)'; }, {passive:true});
    sheet.addEventListener('touchend', () => { if (y0 == null) return; sheet.style.transition = ''; if (dy > 110) B.sheet.close(); else sheet.style.transform = ''; y0 = null; });
  },
  open(html, after){
    const sheet = B.$('#sheet'), sbody = B.$('#sbody');
    sbody.innerHTML = html; sbody.scrollTop = 0; sheet.style.transform = '';
    sheet.classList.add('on'); B.$('#scrim').classList.add('on');
    if (after) after(sbody);
  },
  isOpen(){ return B.$('#sheet').classList.contains('on'); },
  close(){
    const sheet = B.$('#sheet');
    sheet.classList.remove('on'); B.$('#scrim').classList.remove('on'); sheet.style.transform = '';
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

/* ---------- tabs ---------- */
B.tabs = {
  onSwitch: null,
  init(){ B.$$('.tab[data-tab]').forEach(t => t.onclick = () => { B.sheet.close(); B.tabs.go(t.dataset.tab); }); },
  go(id){
    B.$$('.view').forEach(v => v.classList.toggle('off', v.id !== id));
    B.$$('.tab').forEach(t => t.classList.toggle('on', t.dataset.tab === id));
    if (B.tabs.onSwitch) B.tabs.onSwitch(id);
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
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register(path).catch(() => {});
};
B.isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// In Safari on an iPhone, a one-time card that shows how to put the app on the Home Screen.
// The Home Screen app keeps its own saved data, apart from the Safari tab, so it says to use that one.
B.homeScreenTip = (ns, name) => {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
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
