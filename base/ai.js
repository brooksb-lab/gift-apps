// Shared base: the AI console. A small chat Mom or Dad can type (or dictate) into.
// It sees what was on screen when they opened it, and can only propose fixed data changes
// (base/ai-tools.js). Every proposal shows a before and after and waits for Save or a typed yes.
// Every saved change goes in a history with undo and redo, also by typing "undo" or "redo".
// Undo, redo and history work with no signal and with no relay. Asking needs the relay
// (worker/), which holds the Anthropic key; the app never sees it.
(function(){
const B = window.Base = window.Base || {};
const esc = s => B.esc(s);
const CAP = { msgs: 60, log: 120, redo: 40, send: 14 };
const IC = {
  ask: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l1.6 4.6 4.6 1.6-4.6 1.6L12 15.6l-1.6-4.6L5.8 9.4l4.6-1.6z" fill="currentColor"/><path d="M18.4 14.6l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="currentColor" opacity=".7"/></svg>',
  send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V6M6.5 11.5 12 6l5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  x: '<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><path d="M2 2l10 10M12 2 2 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  cam: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13.5" r="3.6" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  hist: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4M12 8v4l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

B.ai = { setup };
// Helpers the app adapters share.
const pad = n => String(n).padStart(2, '0');
B.ai.util = {
  str: (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n || 200),
  num(v, lo, hi){ const n = parseFloat(v); return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : null; },
  date: v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(B.parse(v)) ? v : null,
  time: v => typeof v === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(v) ? pad(+v.split(':')[0]) + ':' + v.split(':')[1] : null,
  nowTime(){ const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); },
  nowLine(){ return new Date().toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' (phone time, Florida)' + ' · today is ' + B.today(); },
  // Where the phone is now, or null after a few seconds.
  here(ms){ return new Promise(res => { if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(p => res({ lat: +p.coords.latitude.toFixed(5), lon: +p.coords.longitude.toFixed(5) }), () => res(null), { enableHighAccuracy: true, timeout: ms || 9000, maximumAge: 60000 }); }); },
  // First Google Places match for a name, closest to home. Null with no key or no signal.
  async find(name, near){
    const key = (window.APP_CONFIG || {}).mapsKey;
    if (!key || !B.placesSuggest || !name) return null;
    try { const xs = await B.placesSuggest(key, name, near); return xs.length ? await B.placesDetails(xs[0]) : null; } catch(e){ return null; }
  },
  // A few lines of weather and light near home, from the app's own cached forecast.
  async weather(lat, lon, days, line){
    const out = [];
    for (let i = 0; i < days; i++){
      const d = new Date(); d.setDate(d.getDate() + i);
      const ds = B.ymd(d);
      try {
        const w = await Promise.race([B.weather.forDay(lat, lon, ds), new Promise(r => setTimeout(() => r(null), 3500))]);
        if (!w) { out.push(ds + ': forecast not loaded'); continue; }
        const f = w.fc, s = w.sun;
        out.push(ds + ' (' + d.toLocaleDateString('en-US', { weekday: 'short' }) + '): ' + (f ? f.label + ', ' + f.hi + '/' + f.lo + 'F, rain ' + f.pop + '%, wind ' + f.wind + ' mph gusts ' + f.gust + (f.dir != null ? ' from ' + B.weather.compass(f.dir) : '') : 'no forecast (offline or too far out)') +
          (s ? '; sunrise ' + s.rise + ', golden hour until ' + s.amEnd + ', evening golden hour from ' + s.pmStart + ', sunset ' + s.set : '') + (line ? line(w, ds) : ''));
      } catch(e){ out.push(ds + ': forecast not loaded'); }
    }
    return out.join('\n');
  },
};
function setup(o){
  const { app, ns, store, adapter } = o;
  const CFG = window.APP_CONFIG || {};
  const relay = String(CFG.aiRelay || '').replace(/\/+$/, '');
  const KEY = ns + ':ai:v1';
  let st = load(), snap = null, busy = false, pending = null, el = null, view = 'chat', photo = null;

  function load(){
    let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch(e){ s = {}; }
    return { msgs: Array.isArray(s.msgs) ? s.msgs : [], log: Array.isArray(s.log) ? s.log : [], redo: Array.isArray(s.redo) ? s.redo : [] };
  }
  function save(){
    st.msgs = st.msgs.slice(-CAP.msgs); st.log = st.log.slice(-CAP.log); st.redo = st.redo.slice(-CAP.redo);
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch(e){}
  }
  const clone = r => r ? JSON.parse(JSON.stringify(r)) : null;
  const strip = r => { const f = Object.assign({}, r); delete f.id; delete f.updated; delete f.deleted; return f; };
  const raw = (col, id) => clone(store.get(col, id));

  /* ---------- what's on screen ---------- */
  // The button hides while a card is open, so a card closed in the last 3 minutes still counts as what they're looking at.
  let lastCard = null;
  function snapshot(){
    const now = snapNow();
    if (!now.sheet && lastCard && Date.now() - lastCard.at < 180000) return Object.assign({}, lastCard, { tab: now.tab, tabName: now.tabName, recent: true, at: new Date() });
    return now;
  }
  function snapNow(){
    const tab = B.tabs && B.tabs.current ? B.tabs.current() : '';
    const on = document.querySelector('.tab.on'), sheetOn = document.body.classList.contains('sheeton');
    const text = n => n ? String(n.innerText || n.textContent || '').replace(/\s+/g, ' ').trim() : '';
    const sb = sheetOn ? document.getElementById('sbody') : null;
    return { tab, tabName: on ? text(on) : tab, sheet: sheetOn, title: sheetOn ? (text(document.querySelector('#sheethead h1,#sheethead h2,#sheethead h3')) || text(sb && sb.querySelector('h1,h2,h3')) || text(document.getElementById('sheethead'))).slice(0, 120) : '',
      sub: sheetOn ? text(document.querySelector('#sheethead .ttl p,#sheethead p')).slice(0, 120) : '',
      text: sb ? text(sb).slice(0, 900) : '', at: new Date() };
  }
  const screenLine = s => s.sheet ? (s.title || 'A card') + (s.recent ? ' (just closed)' : ' (open on ' + s.tabName + ')') : s.tabName;

  /* ---------- history: undo and redo ---------- */
  function record(words, plan, items){
    const c = { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), words: String(words || '').slice(0, 300), label: plan.label, items };
    st.log.push(c); st.redo = []; save(); return c;
  }
  function commit(plan, words){
    const items = [];
    for (const it of plan.items){
      const before = it.id ? raw(it.col, it.id) : null;
      const id = store.put(it.col, it.id || null, it.fields);
      if (!id){ items.reverse().forEach(x => revert(x)); return null; }
      items.push({ col: it.col, id, before, after: raw(it.col, id) });
    }
    const c = record(words, plan, items);
    if (plan.done) try { plan.done(items); } catch(e){ console.error(e); }
    return c;
  }
  function revert(x){ return x.before ? !!store.replace(x.col, x.id, strip(x.before)) : store.remove(x.col, x.id); }
  function changedSince(c){ return c.items.some(x => { const cur = raw(x.col, x.id); return cur && x.after && cur.updated !== x.after.updated && JSON.stringify(strip(cur)) !== JSON.stringify(strip(x.after)); }); }
  function undo(steps, changeId){
    let picked;
    if (changeId){ const c = st.log.find(c => c.id === changeId); picked = c ? [c] : []; }
    else picked = st.log.slice(-Math.max(1, Math.min(20, steps || 1))).reverse();
    if (!picked.length) return st.log.length ? 'I couldn\'t find that change.' : 'There\'s nothing to undo yet.';
    const names = [], edited = [];
    for (const c of picked){
      if (changedSince(c)) edited.push(c.label);
      c.items.slice().reverse().forEach(revert);
      st.log = st.log.filter(x => x !== c); st.redo.push(c); names.push(c.label);
    }
    save();
    return 'Undone: ' + names.join('; ') + '.' + (edited.length ? ' It had been edited since, so those edits are undone too.' : '') + ' Say redo to bring it back.';
  }
  function redo(steps){
    const n = Math.max(1, Math.min(20, steps || 1)), names = [];
    for (let i = 0; i < n && st.redo.length; i++){
      const c = st.redo.pop();
      c.items.forEach(x => { store.replace(x.col, x.id, strip(x.after)); x.after = raw(x.col, x.id); });
      st.log.push(c); names.push(c.label);
    }
    save();
    return names.length ? 'Back again: ' + names.join('; ') + '.' : 'There\'s nothing to redo.';
  }

  /* ---------- words the phone understands by itself ---------- */
  const NUMW = { one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10 };
  function local(t){
    const s = t.toLowerCase().replace(/[.!?,]+$/g, '').trim();
    const num = () => { const m = s.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\b/); return m ? (NUMW[m[1]] || +m[1]) : 1; };
    if (/^(undo|undo (that|it|this|the last( one| change)?|last( one| change)?|my last( change)?|everything you just did)|take (that|it) back|undo (the )?last \S+( changes)?)$/.test(s)) return { undo: /everything/.test(s) ? 0 : num() };
    if (/^undo (the )?(last )?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)( changes| things)?$/.test(s)) return { undo: num() };
    if (/^(redo|redo (that|it|the last( one)?)|put it back|bring it back)$/.test(s)) return { redo: 1 };
    if (/^redo (the )?(last )?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)( changes| things)?$/.test(s)) return { redo: num() };
    if (/^(history|changes|show (me )?(the |my )?changes|what (did|have) you changed?( so far)?|what did you do)$/.test(s)) return { hist: true };
    if (pending && /^(yes|yep|yeah|yes please|save|save it|save that|do it|ok|okay|sure|confirm|go ahead|that'?s right|correct|perfect)$/.test(s)) return { yes: true };
    if (pending && /^(no|nope|cancel|not that|never mind|nevermind|don'?t|stop|wrong)$/.test(s)) return { no: true };
    return null;
  }

  /* ---------- talking to the relay ---------- */
  async function ask(words, image){
    if (!relay) return { text: 'I\'m not switched on yet, so I can\'t answer questions. Undo, redo and your change history already work.' };
    if (navigator.onLine === false) return { text: 'No signal right now. Undo and redo still work, and I can help once you\'re back in range.' };
    const hist = st.msgs.filter(m => m.r === 'u' || m.r === 'a').slice(-CAP.send).map(m => ({ role: m.r === 'u' ? 'user' : 'assistant', text: String(m.send || m.t || '').slice(0, 1500) }));
    let context = '';
    try { context = String(await adapter.context(snap || snapshot(), historyLines()) || '').slice(0, 16000); } catch(e){ console.error(e); }
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 65000);
    try {
      const r = await fetch(relay + '/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ctl.signal,
        body: JSON.stringify(Object.assign({ app, device: store.device, context, messages: hist }, image ? { image: { media_type: 'image/jpeg', data: image } } : {})) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return { text: j.message || 'I couldn\'t answer just now. Try again in a minute.' };
      return { text: String(j.text || ''), actions: Array.isArray(j.actions) ? j.actions : [] };
    } catch(e){
      return { text: e.name === 'AbortError' ? 'That took too long. Try again.' : 'I couldn\'t reach the internet just now. Try again in a minute.' };
    } finally { clearTimeout(timer); }
  }
  const historyLines = () => st.log.slice(-12).reverse().map(c => c.id + ' | ' + new Date(c.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' | ' + c.label).join('\n');

  async function send(text){
    text = String(text || '').trim().slice(0, 1200);
    const pic = photo; if (pic && !text) text = adapter.photoWords || 'Add this from my photo.';
    if (!text || busy) return;
    snap = snap || snapshot(); photo = null; paintPhoto();
    push(pic ? { r: 'u', t: text, img: pic.thumb } : { r: 'u', t: text });
    const L = pic ? null : local(text);
    if (L){
      if (L.yes) return saveAll();
      if (L.no) return dismiss();
      if (L.hist){ push({ r: 'n', t: historyText() }); return; }
      if ('undo' in L){ say(L.undo === 0 ? undoTurn() : undo(L.undo)); return; }
      if ('redo' in L){ say(redo(L.redo)); return; }
    }
    if (pending) dismiss(true);
    busy = true; paint();
    const res = await ask(text, pic && pic.data);
    const plans = [], notes = [];
    for (const a of (res.actions || []).slice(0, 6)){
      if (!a || typeof a.name !== 'string' || !AITools.names(app).includes(a.name)) continue;
      const input = a.input && typeof a.input === 'object' ? a.input : {};
      if (a.name === 'undo_changes'){ notes.push(undo(+input.steps || 1, input.change_id || null)); continue; }
      if (a.name === 'redo_changes'){ notes.push(redo(+input.steps || 1)); continue; }
      try {
        const p = await adapter.build(a.name, input);
        if (p && p.error) notes.push(p.error);
        else if (p && p.items && p.items.length) plans.push(p);
      } catch(e){ console.error(e); notes.push('I couldn\'t set that one up.'); }
    }
    busy = false;
    const said = res.text || (plans.length ? '' : notes.length ? '' : 'Okay.');
    const sendBack = [said, plans.length ? '[proposed: ' + plans.map(p => p.label).join('; ') + ']' : '', notes.join(' ')].filter(Boolean).join(' ');
    if (said || plans.length) push({ r: 'a', t: said, send: sendBack });
    notes.forEach(n => push({ r: 'n', t: n }));
    if (plans.length){ pending = { plans, words: text, at: Date.now() }; push({ r: 'p', plans: plans.map(view1), state: 'open', words: text }); }
    paint();
  }
  // "undo everything you just did": the changes saved from the last proposal.
  function undoTurn(){ const last = st.log[st.log.length - 1]; if (!last) return 'There\'s nothing to undo yet.'; const n = st.log.filter(c => c.words === last.words && c.at > last.at - 120000).length; return undo(n); }
  const view1 = p => ({ label: p.label, rows: (p.rows || []).map(r => [String(r[0]), r[1] == null ? '' : String(r[1]), r[2] == null ? '' : String(r[2])]) });
  function say(t){ push({ r: 'a', t }); }
  function push(m){ m.at = Date.now(); st.msgs.push(m); save(); paint(); }
  function card(){ for (let i = st.msgs.length - 1; i >= 0; i--) if (st.msgs[i].r === 'p') return st.msgs[i]; return null; }
  function saveAll(){
    if (!pending) return;
    const c = card(), saved = [];
    for (const p of pending.plans){ const ch = commit(p, pending.words); if (ch) saved.push(ch); }
    if (c){ c.state = saved.length ? 'saved' : 'failed'; c.ids = saved.map(x => x.id); }
    pending = null; save();
    say(saved.length ? (saved.length === 1 ? 'Saved.' : 'Saved all ' + saved.length + '.') + ' Say undo if that wasn\'t right.' : 'That didn\'t save. Your phone may be out of space.');
    if (saved.length && B.toast) B.toast('Saved');
  }
  function dismiss(quiet){
    const c = card(); if (c && c.state === 'open'){ c.state = 'dropped'; }
    pending = null; save();
    if (!quiet) say('Okay, I left it alone.');
  }
  function historyText(){
    if (!st.log.length) return 'No changes from here yet.';
    return 'Changes I made, newest first:\n' + st.log.slice(-8).reverse().map(c => '• ' + c.label + ' (' + new Date(c.at).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' }) + ')').join('\n') + '\nSay undo, or undo 3.';
  }

  /* ---------- the panel ---------- */
  function build(){
    const btn = document.createElement('button');
    btn.className = 'aibtn'; btn.id = 'aibtn'; btn.type = 'button'; btn.setAttribute('aria-label', 'Ask');
    btn.innerHTML = IC.ask + '<span>Ask</span>';
    btn.onclick = () => open();
    document.body.appendChild(btn);
    el = document.createElement('div');
    el.className = 'ai'; el.id = 'ai'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Ask ' + (o.name || ''));
    el.innerHTML = '<div class="aiscrim"></div><div class="aiw"><header class="aih"><div><b>Ask</b><small id="aion"></small></div>' +
      '<button type="button" class="aihb" id="aihist" aria-label="Changes">' + IC.hist + '</button><button type="button" class="aihb" id="aix" aria-label="Close">' + IC.x + '</button></header>' +
      '<div class="ailog" id="ailog" aria-live="polite"></div><div class="aichips" id="aichips"></div>' +
      '<div class="aiatt" id="aiatt" hidden></div><form class="aiin" id="aiin"><button type="button" class="aicam" id="aicam" aria-label="Add a photo">' + IC.cam + '</button><input type="file" id="aifile" accept="image/*" hidden><textarea id="aitx" rows="1" maxlength="1200" enterkeyhint="send" placeholder="Type, or tap the mic on the keyboard" aria-label="Message"></textarea><button type="submit" aria-label="Send">' + IC.send + '</button></form></div>';
    document.body.appendChild(el);
    const tx = el.querySelector('#aitx'), fi = el.querySelector('#aifile');
    el.querySelector('#aicam').onclick = () => fi.click();
    fi.onchange = async () => { const f = fi.files && fi.files[0]; fi.value = ''; if (!f) return; try { photo = await shrink(f); paintPhoto(); tx.focus({ preventScroll: true }); } catch(e){ push({ r: 'n', t: 'I couldn\'t open that photo. Try another one.' }); } };
    el.querySelector('#aiatt').addEventListener('click', e => { if (e.target.closest('button')){ photo = null; paintPhoto(); } });
    el.querySelector('#aiin').onsubmit = e => { e.preventDefault(); const v = tx.value; tx.value = ''; grow(); send(v); };
    tx.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); el.querySelector('#aiin').requestSubmit(); } });
    const grow = () => { tx.style.height = 'auto'; tx.style.height = Math.min(120, tx.scrollHeight) + 'px'; };
    tx.addEventListener('input', grow);
    el.querySelector('#aix').onclick = close; el.querySelector('.aiscrim').onclick = close;
    el.querySelector('#aihist').onclick = () => { view = view === 'hist' ? 'chat' : 'hist'; paint(); };
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && el.classList.contains('on')) close(); });
    el.querySelector('#ailog').addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'save'){ push({ r: 'u', t: 'Save' }); saveAll(); }
      else if (a === 'drop'){ push({ r: 'u', t: 'Not that' }); dismiss(); }
      else if (a === 'undo'){ say(undo(0, b.dataset.id)); }
      else if (a === 'redo'){ say(redo(1)); }
      else if (a === 'chip'){ send(b.textContent); }
    });
    el.querySelector('#aichips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const t = b.textContent;
      if (/from a photo$/i.test(t)) return fi.click();
      if (/from a link$/i.test(t)){ tx.value = 'Add this: '; grow(); try { tx.focus(); tx.setSelectionRange(tx.value.length, tx.value.length); } catch(_){} return; }
      send(t); });
    // Out of the way: note the card when it closes, hide while typing in a form, and while a page scrolls.
    let wasSheet = false;
    new MutationObserver(() => { const on = document.body.classList.contains('sheeton'); if (on) { const n = snapNow(); if (n.title) lastCard = Object.assign(n, { at: Date.now() }); } else if (wasSheet && lastCard) lastCard.at = Date.now(); wasSheet = on; })
      .observe(document.body, { attributes: true, attributeFilter: ['class'] });
    const field = t => t && t.matches && t.matches('input,textarea,select,[contenteditable]') && !t.closest('#ai');
    document.addEventListener('focusin', e => { if (field(e.target)) document.body.classList.add('aityping'); });
    document.addEventListener('focusout', e => { if (field(e.target)) setTimeout(() => { if (!field(document.activeElement)) document.body.classList.remove('aityping'); }, 120); });
    let st0 = null;
    document.addEventListener('scroll', e => { if (!e.target.classList || !e.target.classList.contains('page')) return; document.body.classList.add('aiscroll'); clearTimeout(st0); st0 = setTimeout(() => document.body.classList.remove('aiscroll'), 700); }, true);
    // Keep the input above the iPhone keyboard.
    if (window.visualViewport){ const fit = () => { el.style.setProperty('--aivh', visualViewport.height + 'px'); el.style.setProperty('--aivt', visualViewport.offsetTop + 'px'); }; visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit); fit(); }
  }
  // A photo goes up as a JPEG no bigger than 1280 px on its long side, so it stays small and quick.
  async function shrink(f){
    const url = URL.createObjectURL(f);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
      const draw = (max, q) => { const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); };
      let big = draw(1280, .82); if (big.length > 1400000) big = draw(1024, .7);
      return { data: big.split(',')[1], thumb: draw(240, .7) };
    } finally { URL.revokeObjectURL(url); }
  }
  function paintPhoto(){
    if (!el) return; const a = el.querySelector('#aiatt'); a.hidden = !photo;
    a.innerHTML = photo ? '<img src="' + photo.thumb + '" alt="Photo to send"><span>Photo ready. Add a few words, or just send.</span><button type="button" aria-label="Remove the photo">' + IC.x + '</button>' : '';
  }
  function open(prefill){
    if (!el) build();
    snap = snapshot(); view = 'chat';
    el.classList.add('on'); document.body.classList.add('aion');
    paint();
    const tx = el.querySelector('#aitx'); if (prefill){ tx.value = prefill; }
    setTimeout(() => { try { tx.focus({ preventScroll: true }); } catch(e){} }, 260);
  }
  function close(){ if (!el) return; el.classList.remove('on'); document.body.classList.remove('aion'); snap = null; const tx = el.querySelector('#aitx'); tx.blur(); }
  function paint(){
    if (!el || !el.classList.contains('on')) return;
    el.querySelector('#aion').textContent = 'Looking at: ' + screenLine(snap || snapshot());
    el.querySelector('#aihist').classList.toggle('on', view === 'hist');
    const log = el.querySelector('#ailog');
    if (view === 'hist'){
      log.innerHTML = '<div class="aihist"><h3>Changes made here</h3>' + (st.log.length ? st.log.slice().reverse().map(c =>
        '<div class="aich"><div><b>' + esc(c.label) + '</b><small>' + esc(new Date(c.at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + (c.words ? ' · “' + esc(c.words.slice(0, 80)) + '”' : '') + '</small></div><button type="button" data-a="undo" data-id="' + esc(c.id) + '">Undo</button></div>').join('') : '<p class="aiempty">Nothing yet. Anything you save from here shows up in this list, and you can undo it.</p>') +
        (st.redo.length ? '<button type="button" class="aired" data-a="redo">Redo ' + esc(st.redo[st.redo.length - 1].label) + '</button>' : '') + '</div>';
      el.querySelector('#aichips').innerHTML = '';
      return;
    }
    const msgs = st.msgs.slice(-30);
    log.innerHTML = (msgs.length ? '' : '<div class="aihi"><p>' + esc(adapter.hello || 'Tell me what you saw or what to change, in your own words.') + '</p><p class="aism">I show you each change before it\'s saved. Say undo any time.</p></div>') +
      msgs.map(m => {
        if (m.r === 'u') return '<div class="aim u">' + (m.img && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.img) ? '<img class="aiimg" src="' + m.img + '" alt="Your photo">' : '') + esc(m.t) + '</div>';
        if (m.r === 'a') return m.t ? '<div class="aim a">' + esc(m.t) + '</div>' : '';
        if (m.r === 'n') return '<div class="aim n">' + esc(m.t).replace(/\n/g, '<br>') + '</div>';
        if (m.r === 'p') return propHtml(m);
        return '';
      }).join('') + (busy ? '<div class="aim a dots"><i></i><i></i><i></i></div>' : '');
    log.scrollTop = log.scrollHeight;
    const chips = busy ? [] : pending ? ['Save', 'Not that'] : (adapter.chips ? adapter.chips(snap || snapshot()) : []).concat(st.log.length ? ['Undo'] : []).slice(0, 4);
    el.querySelector('#aichips').innerHTML = chips.map(c => '<button type="button">' + esc(c) + '</button>').join('');
  }
  function propHtml(m){
    const open = m.state === 'open' && pending;
    return '<div class="aip ' + esc(m.state) + '">' + m.plans.map(p => '<div class="aipc"><b>' + esc(p.label) + '</b>' + (p.rows.length ? '<dl>' + p.rows.map(r =>
      '<div><dt>' + esc(r[0]) + '</dt><dd>' + (r[1] ? '<s>' + esc(r[1]) + '</s>' : '') + (r[1] && r[2] ? ' ' : '') + '<ins>' + esc(r[2] || (r[1] ? 'empty' : '')) + '</ins></dd></div>').join('') + '</dl>' : '') + '</div>').join('') +
      (open ? '<div class="aipb"><button type="button" class="pri" data-a="save">' + (m.plans.length > 1 ? 'Save all ' + m.plans.length : 'Save') + '</button><button type="button" data-a="drop">Not that</button></div>'
        : '<div class="aips">' + (m.state === 'saved' ? 'Saved' + (m.ids && m.ids.some(id => st.log.some(c => c.id === id)) ? ' <button type="button" data-a="undo" data-id="' + esc(m.ids.filter(id => st.log.some(c => c.id === id)).slice(-1)[0]) + '">Undo</button>' : ' · undone') : m.state === 'failed' ? 'Didn\'t save' : 'Not saved') + '</div>') + '</div>';
  }

  // A proposal left open when the app was closed can't be saved later: its plans aren't kept.
  st.msgs.forEach(m => { if (m.r === 'p' && m.state === 'open') m.state = 'dropped'; });
  save();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
  const api = { open, close, send, undo, redo, history: () => st.log.slice(), _test: { local, snapshot, state: () => st, pending: () => pending } };
  B.ai.current = api;
  return api;
}
})();
