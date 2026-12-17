// Shared base: cloud backup through Firebase Firestore. No accounts.
// Each app's data sits under a private code, e.g. "heron-maple-cove-4729".
// Any device with the code (typed once, or opened from a link with ?k=CODE)
// sees and edits the same data. What's on the phone uploads first (store.connect).
// The Firebase web config comes from ../config.js (APP_CONFIG.firebase), written at deploy.
(function(){
const B = window.Base = window.Base || {};
const SDK = 'https://www.gstatic.com/firebasejs/11.10.0/';
const WORDS = ('acorn amber anchor aspen basil bay beach birch bloom bluff bramble breeze brook canyon cardinal cedar cliff clover coral cove crane creek cypress daisy dawn delta dove dune eagle egret elm fern finch fjord flint frost gecko glade grove gull harbor hazel heron hickory holly iris island ivy jade jasmine juniper kestrel kite lagoon lark laurel lily lotus magnolia mallard mango maple marsh meadow mesa mint moss oak ocean orchid osprey otter owl palm pecan pebble pelican pine plover pond poppy prairie quail rain raven reed ridge river robin rose sage sand shell shore sparrow spruce stone sun swan teal thistle tide trail tulip valley violet willow wren').split(' ');

let fb = null;
async function sdk(){
  if (fb) return fb;
  const [appMod, fsMod] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-firestore.js')]);
  fb = { appMod, fsMod };
  return fb;
}

B.cloud = {
  newCode(){
    const r = new Uint32Array(4); crypto.getRandomValues(r);
    const w = i => WORDS[r[i] % WORDS.length];
    return [w(0), w(1), w(2), String(1000 + r[3] % 9000)].join('-');
  },
  clean(code){ return String(code || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); },
  valid(code){ return /^[a-z]+-[a-z]+-[a-z]+-\d{4}$/.test(code); },
  // "eagle-cliff-pine-6470" read out loud: "eagle cliff pine 6470". Typing it with spaces works too.
  spoken(code){ return String(code || '').replace(/-/g, ' '); },
  versionLine(){ const v = (window.APP_CONFIG || {}).version; return v ? '<div class="note ver">Version '+B.esc(v)+'</div>' : ''; },

  // Returns a controller for one app's store: { status, code, start(code), link(), onStatus }
  setup(store, { app, ns, base }){
    const KEY = ns + ':cloud';
    const cfg = (window.APP_CONFIG || {}).firebase;
    const ctl = {
      available: !!(cfg && cfg.projectId),
      code: null, status: 'off', error: '', onStatus: null,
      link(){ return (base || location.origin + location.pathname) + '?k=' + ctl.code; },
      async start(code){
        code = B.cloud.clean(code);
        if (!B.cloud.valid(code)) throw new Error('That code doesn\'t look right');
        if (!ctl.available) throw new Error('Backup isn\'t set up yet');
        ctl.code = code;
        try { localStorage.setItem(KEY, code); } catch(e){}
        return connect();
      },
    };
    const set = (s, e) => { ctl.status = s; ctl.error = e || ''; if (ctl.onStatus) try { ctl.onStatus(s); } catch(x){} };
    async function connect(){
      if (store.isConnected()) return true;
      if (navigator.onLine === false){ set('offline'); return false; } // the 'online' listener connects later
      set('connecting');
      try {
        const { appMod, fsMod } = await sdk();
        const fa = appMod.getApps().find(a => a.name === app) || appMod.initializeApp(cfg, app);
        let db;
        try { db = fsMod.initializeFirestore(fa, { ignoreUndefinedProperties: true }); } catch(e){ db = fsMod.getFirestore(fa); }
        if (cfg.emulator) try { fsMod.connectFirestoreEmulator(db, 'localhost', cfg.emulator); } catch(e){} // local testing only
        const space = app + '-' + ctl.code;
        const adapter = {
          id: space,
          async push(col, records){
            for (let i = 0; i < records.length; i += 400){
              const batch = fsMod.writeBatch(db);
              records.slice(i, i + 400).forEach(r => batch.set(fsMod.doc(db, 'spaces', space, col, r.id), r));
              await batch.commit();
            }
          },
          subscribe(col, onRecords){
            return fsMod.onSnapshot(fsMod.collection(db, 'spaces', space, col),
              snap => { onRecords(snap.docs.map(d => d.data())); if (ctl.status !== 'on') set('on'); },
              err => set('error', err.code || err.message));
          },
        };
        await store.connect(adapter);
        set('on');
        return true;
      } catch(e){
        set(navigator.onLine === false ? 'offline' : 'error', e.code || e.message);
        return false;
      }
    }
    // A link with ?k=CODE turns backup on with that code, then the code leaves the address bar.
    const u = new URL(location.href), fromLink = B.cloud.clean(u.searchParams.get('k'));
    if (fromLink){
      u.searchParams.delete('k');
      history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
    }
    let saved = null; try { saved = localStorage.getItem(KEY); } catch(e){}
    ctl.code = B.cloud.valid(fromLink) ? fromLink : B.cloud.valid(saved) ? saved : null;
    if (ctl.code){
      try { localStorage.setItem(KEY, ctl.code); } catch(e){}
      if (ctl.available) connect();
    }
    window.addEventListener('online', () => { if (ctl.code && ctl.available && !store.isConnected()) connect(); });
    return ctl;
  },

  // The backup block for an app's "Send to Brooks" sheet. el gets the HTML; wiring is done here.
  render(el, ctl, rerender){
    if (!ctl.available){ el.innerHTML = ''; return; }
    const esc = B.esc;
    if (!ctl.code){
      el.innerHTML = '<div class="grp" style="margin-top:4px">Cloud backup</div>'+
        '<p class="p">Keep everything safe online, the same on every phone, car or computer you use.</p>'+
        '<div class="acts" style="margin-top:0"><button class="btn pri" id="cbon">Turn on backup</button><button class="btn" id="cbhave">Type a code</button></div>';
      el.querySelector('#cbon').onclick = async () => {
        el.querySelector('#cbon').textContent = 'Turning on…';
        try { await ctl.start(B.cloud.newCode()); } catch(e){ B.toast(e.message); }
        rerender();
      };
      el.querySelector('#cbhave').onclick = () => {
        el.querySelector('.acts').outerHTML = '<label class="field"><span>Your code</span><input id="cbcode" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="heron maple cove 4729"></label>'+
          '<div class="acts" style="margin-top:0"><button class="btn pri" id="cbgo">Connect</button></div>';
        el.querySelector('#cbgo').onclick = async () => {
          try { await ctl.start(el.querySelector('#cbcode').value); B.toast('Connected'); } catch(e){ B.toast(e.message); }
          rerender();
        };
      };
      return;
    }
    const st = { on: 'Backed up. Changes save online right away.', connecting: 'Connecting…',
      offline: 'No signal. Saved on this phone; it backs up when you\'re online.', error: 'Couldn\'t reach the backup. Saved on this phone for now.' }[ctl.status] || 'Saved on this phone.';
    el.innerHTML = '<div class="grp">Cloud backup</div>'+
      '<p class="p">'+st+'</p>'+
      '<div class="tip codebox"><b>Your code</b><div class="code">'+esc(B.cloud.spoken(ctl.code))+'</div>'+
      'On another phone, open the app from its Home Screen icon, tap Backup, then Type a code. On a computer or in the car, the link works too.</div>'+
      '<div class="acts"><button class="btn" id="cblink">Send the code</button></div>';
    el.querySelector('#cblink').onclick = () => {
      const url = ctl.link(), words = B.cloud.spoken(ctl.code);
      const text = 'Backup code: ' + words + '\nIn the app on a phone: Backup, Type a code. On a computer or in the car, open this link:';
      if (navigator.share) navigator.share({ title: document.title, text, url }).catch(() => {});
      else { navigator.clipboard && navigator.clipboard.writeText(text + ' ' + url); B.toast('Code and link copied'); }
    };
    if (ctl.status === 'error' || ctl.status === 'offline'){
      el.querySelector('.acts').insertAdjacentHTML('beforeend', '<button class="btn" id="cbretry">Try again</button>');
      el.querySelector('#cbretry').onclick = async () => { await ctl.start(ctl.code).catch(() => {}); rerender(); };
    }
  },
};
})();
