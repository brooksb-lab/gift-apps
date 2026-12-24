// First open: a short setup walkthrough, then a spotlight tour of the real screen. Both replay from the Backup sheet.
// The app gives the pages and the tour stops; this file draws them. Shown once per install, never over saved data.
(function(){
const B = window.Base, esc = B.esc;
const key = ns => ns + ':intro';
const mark = ns => { try { localStorage.setItem(key(ns), '1'); } catch(e){} };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

B.intro = {
  seen: ns => { try { return !!localStorage.getItem(key(ns)); } catch(e){ return true; } },

  // Runs setup on the very first open. Skips, and remembers, when there's already saved data.
  // In a Safari tab on an iPhone it waits: the Home Screen app keeps its own data, so setup belongs there.
  first({ ns, hasData, run }){
    if (B.intro.seen(ns)) return;
    if (hasData()) return mark(ns);
    if (B.isIOS() && !B.isStandalone()) return;
    const go = () => document.querySelector('.splash') ? setTimeout(go, 200) : run();
    setTimeout(go, 300);
  },

  /* Setup pages. Each page: { art, tall, title, text, body, mount(el, api), pri: { t, run(api) }, sec: { t, run(api) } }.
     api: next(), done(), el, setPri(t, run), say(text). */
  setup({ ns, pages, onDone }){
    pages = pages.filter(Boolean);
    document.querySelector('#intro')?.remove();
    const root = document.createElement('div'); root.id = 'intro'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
    root.innerHTML = '<div class="itop"><button class="iskip">Skip</button></div><div class="ipages"></div>'+
      '<div class="ifoot"><div class="idots">'+pages.map(() => '<i></i>').join('')+'</div><button class="btn pri ipri"></button><button class="isec"></button></div>';
    document.body.appendChild(root);
    const box = root.querySelector('.ipages'), pri = root.querySelector('.ipri'), sec = root.querySelector('.isec'), dots = root.querySelectorAll('.idots i');
    let i = -1, cur = null, finished = false;
    const finish = how => {
      if (finished) return; finished = true; mark(ns);
      root.classList.remove('on'); setTimeout(() => root.remove(), reduced() ? 10 : 420);
      if (onDone) onDone(how);
    };
    const api = {
      next: () => i < pages.length - 1 ? show(i + 1) : finish('done'),
      done: how => finish(how || 'done'),
      setPri: (t, run) => { pri.textContent = t; pri.onclick = () => (run || api.next)(api); },
      say: t => { const s = cur && cur.querySelector('.isay'); if (s){ s.textContent = t; s.classList.add('on'); } }
    };
    function show(n){
      const p = pages[n], back = n < i, old = cur; i = n;
      const el = document.createElement('section'); el.className = 'ipage' + (back ? ' back' : '') + (p.tall ? ' tall' : '');
      el.innerHTML = (p.art ? '<div class="iart">'+p.art+'</div>' : '')+'<h1>'+esc(p.title)+'</h1>'+(p.text ? '<p class="itext">'+esc(p.text)+'</p>' : '')+
        (p.body || '')+'<p class="isay" aria-live="polite"></p>';
      box.appendChild(el); cur = el; api.el = el;
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
      if (old){ old.classList.remove('in'); old.classList.add(back ? 'outr' : 'out'); setTimeout(() => old.remove(), 600); }
      dots.forEach((d, k) => d.classList.toggle('on', k === n));
      api.setPri(p.pri ? p.pri.t : 'Next', p.pri && p.pri.run);
      sec.hidden = !p.sec; if (p.sec){ sec.textContent = p.sec.t; sec.onclick = () => (p.sec.run || api.next)(api); }
      root.querySelector('.iskip').style.visibility = n === pages.length - 1 ? 'hidden' : '';
      if (p.mount) p.mount(el, api);
    }
    root.querySelector('.iskip').onclick = () => finish('skip');
    show(0);
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('on')));
    return api;
  },

  /* Spotlight tour on the real screen. Each stop: { el: selector, title, text, pad, round }. No el: a card in the middle. */
  tour({ stops, onDone }){
    stops = stops.filter(s => { const t = s.el && document.querySelector(s.el); return !s.el || (t && t.getClientRects().length); }); // hidden ones too: some buttons need the map
    if (!stops.length) return;
    document.querySelector('#tour')?.remove();
    const root = document.createElement('div'); root.id = 'tour'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
    root.innerHTML = '<div class="tspot"></div><div class="tcard"><div class="tn"></div><h3></h3><p></p>'+
      '<div class="tacts"><button class="tskip">Skip tour</button><button class="btn pri tnext">Next</button></div></div>';
    document.body.appendChild(root);
    const spot = root.querySelector('.tspot'), card = root.querySelector('.tcard'), next = root.querySelector('.tnext');
    let i = 0, ended = false, last = '', timer = 0, settle = 0;
    const end = () => { if (ended) return; ended = true; clearInterval(timer); clearTimeout(settle); root.classList.remove('on'); setTimeout(() => root.remove(), 400); if (onDone) onDone(); };
    /* The ring is drawn inside #tour and measured from it, so whatever shifts the page on an iPhone shifts both.
       It is measured again while the stop is up: a bar or card that is still moving gets followed to where it lands. */
    function place(){
      const s = stops[i], t = s.el && document.querySelector(s.el), o = root.getBoundingClientRect(), W = o.width, H = o.height;
      if (!t){ last = ''; spot.style.cssText = 'left:'+W/2+'px;top:'+H/2+'px;width:0;height:0'; card.style.top = card.style.bottom = ''; card.classList.add('mid'); return; }
      const r = t.getBoundingClientRect(), pad = s.pad == null ? 6 : s.pad;
      const x = Math.max(4, r.left - o.left - pad), y = Math.max(4, r.top - o.top - pad), w = Math.min(W - 4, r.right - o.left + pad) - x, h = Math.min(H - 4, r.bottom - o.top + pad) - y;
      const at = [x, y, w, h, W, H].map(Math.round).join(); if (at === last) return; last = at;
      const rad = Math.min(h / 2, s.round || (parseFloat(getComputedStyle(t).borderTopLeftRadius) || 14) + pad);
      Object.assign(spot.style, { left: x+'px', top: y+'px', width: w+'px', height: h+'px', borderRadius: rad+'px' });
      const below = y + h / 2 < H / 2;
      card.style.top = below ? (y + h + 16)+'px' : ''; card.style.bottom = below ? '' : (H - y + 16)+'px';
      card.classList.remove('mid');
    }
    function show(n){
      i = n; const s = stops[n]; last = ''; root.dataset.at = s.el || ''; spot.classList.add('go'); clearTimeout(settle); settle = setTimeout(() => { spot.classList.remove('go'); last = ''; place(); }, 420);
      card.classList.remove('in'); void card.offsetWidth;
      card.querySelector('.tn').textContent = (n + 1)+' of '+stops.length;
      card.querySelector('h3').textContent = s.title; card.querySelector('p').textContent = s.text;
      next.textContent = n === stops.length - 1 ? 'Done' : 'Next';
      root.querySelector('.tskip').style.visibility = n === stops.length - 1 ? 'hidden' : '';
      place(); card.classList.add('in');
      next.focus({ preventScroll: true });
    }
    const go = () => i < stops.length - 1 ? show(i + 1) : end();
    next.onclick = e => { e.stopPropagation(); go(); };
    root.querySelector('.tskip').onclick = e => { e.stopPropagation(); end(); };
    root.addEventListener('click', e => { if (!card.contains(e.target)) go(); });
    timer = setInterval(place, 120);
    show(0);
    requestAnimationFrame(() => root.classList.add('on'));
  },

  // Glyphs for setup pages and lists.
  ART: (() => { const g = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
    return { here: g('<path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>'),
      cloud: g('<path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.4 9.1 4.7 4.7 0 0 0 7 18.5z"/><path d="M9.5 13.5l2 2 3.5-4"/>'),
      star: g('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>'),
      spark: g('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>'),
      plus: g('<path d="M12 5v14M5 12h14"/>'), drag: g('<path d="M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3"/>'),
      list: g('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'), cal: g('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
      camera: g('<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>'), wind: g('<path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/>'),
      bag: g('<path d="M6 8h12l-1 12H7z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'), trophy: g('<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7"/>') }; })(),
  list: items => '<ul class="ilist">'+items.map(([ic, b, s]) => '<li><span class="ic">'+B.intro.ART[ic]+'</span><span><b>'+esc(b)+'</b><small>'+esc(s)+'</small></span></li>').join('')+'</ul>',

  // Rows for the Backup sheet. The app wires #hwtour and #hwsetup.
  rows: () => '<div class="grp">Help</div><div class="rows">'+
    '<button class="rowb" id="hwtour"><span><b>Show me around</b><small>A quick tour of the main screen</small></span></button>'+
    '<button class="rowb" id="hwsetup"><span><b>Run setup again</b><small>Location, backup and the basics</small></span></button></div>',

  // Asks for location once, with the reason already given on the page. Calls back either way.
  askLocation(api, okText, noText){
    if (!navigator.geolocation){ api.say(noText); return setTimeout(api.next, 900); }
    api.setPri('Asking…', () => {});
    navigator.geolocation.getCurrentPosition(() => { api.say(okText); setTimeout(api.next, 700); },
      () => { api.say(noText); setTimeout(api.next, 1400); }, { timeout: 12000, maximumAge: 600000 });
  },

  // The backup page body: turns cloud backup on with a new code, or says it's already on.
  backupPage(cloud, art){
    if (!cloud || !cloud.available) return null;
    const on = () => '<div class="tip codebox"><b>Backup is on</b><div class="code">'+esc(B.cloud.spoken(cloud.code))+'</div>Your code. It\'s also in Backup any time.</div>';
    return { art, title: 'Keep it safe', text: 'Back up everything you add, so nothing is lost if the phone is. It\'s free and there\'s no account.',
      body: '<div class="ibk">'+(cloud.code ? on() : '')+'</div>',
      pri: cloud.code ? { t: 'Next' } : { t: 'Turn on backup', run: async api => {
        api.setPri('Turning on…', () => {});
        try { await cloud.start(B.cloud.newCode()); api.el.querySelector('.ibk').innerHTML = on(); api.setPri('Next'); }
        catch(e){ api.say('Couldn\'t turn it on right now. You can do it later in Backup.'); api.setPri('Next'); }
      } },
      sec: cloud.code ? null : { t: 'Later' } };
  }
};
})();
