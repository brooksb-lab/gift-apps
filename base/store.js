// Shared base: local-first store. Everything lives on the phone first.
// Records: { id, updated, deleted?, ...data }. Deletes are kept as tombstones so a
// file import or a later cloud sync never brings a removed item back.
// Newest `updated` wins on every merge.
(function(){
const B = window.Base = window.Base || {};

B.createStore = function({ app, ns, collections }){
  const KEY = ns + ':data:v2';
  let data = read();
  let listeners = [];
  let cloud = null;

  function read(){
    let d = {};
    try { d = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch(e){ d = {}; }
    collections.forEach(c => { if (!d[c] || typeof d[c] !== 'object') d[c] = {}; });
    if (!d.device) d.device = B.newId();
    return d;
  }
  function write(){
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch(e){ B.toast && B.toast('Storage is full'); return false; }
  }
  function emit(){ listeners.forEach(f => { try { f(); } catch(e){ console.error(e); } }); }
  function valid(r){ return r && typeof r === 'object' && typeof r.id === 'string' && r.id.length < 80; }
  function mergeOne(col, r){
    if (!valid(r)) return 0;
    const cur = data[col][r.id];
    const u = +r.updated || 0;
    if (cur && (+cur.updated || 0) >= u) return 0;
    data[col][r.id] = Object.assign({}, r, { updated: u });
    return cur ? 2 : 1;
  }

  // Ask Safari not to clear our storage. Home Screen apps are already exempt from the 7-day rule.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  const store = {
    device: data.device,
    onChange(f){ listeners.push(f); },
    all(col){ return Object.values(data[col]).filter(r => !r.deleted); },
    get(col, id){ const r = data[col][id]; return r && !r.deleted ? r : null; },
    count(col){ return store.all(col).length; },
    put(col, id, fields){
      id = id || B.newId();
      const r = Object.assign({}, data[col][id] || {}, fields, { id, updated: Date.now() });
      delete r.deleted;
      data[col][id] = r;
      if (!write()) return null;
      emit();
      if (cloud) cloud.push(col, [r]).catch(() => {});
      return id;
    },
    remove(col, id){
      if (!data[col][id]) return true;
      const r = { id, deleted: true, updated: Date.now() };
      data[col][id] = r;
      if (!write()) return false;
      emit();
      if (cloud) cloud.push(col, [r]).catch(() => {});
      return true;
    },

    /* ---------- one file with everything added on this phone ---------- */
    exportData(extra){
      const out = { app, format: 1, exported: new Date().toISOString(), device: data.device };
      collections.forEach(c => out[c] = Object.values(data[c]));
      return Object.assign(out, extra || {});
    },
    importData(obj){
      if (!obj || typeof obj !== 'object') throw new Error('not a file from this app');
      if (obj.app !== app) throw new Error('this file is from a different app');
      const tally = {};
      collections.forEach(c => {
        tally[c] = { added: 0, updated: 0 };
        (Array.isArray(obj[c]) ? obj[c] : []).forEach(r => {
          const k = mergeOne(c, r);
          if (k === 1 && !r.deleted) tally[c].added++;
          if (k === 2) tally[c].updated++;
        });
      });
      write(); emit();
      if (cloud) collections.forEach(c => cloud.push(c, Object.values(data[c])).catch(() => {}));
      return tally;
    },

    /* ---------- later: cloud sync. Uploads what's on the phone first, then listens. ----------
       adapter = {
         push(col, records) -> Promise         // upsert, tombstones included
         subscribe(col, onRecords) -> unsubscribe  // onRecords(records) with every remote record
       } */
    async connect(adapter){
      for (const c of collections) await adapter.push(c, Object.values(data[c]));
      cloud = adapter;
      collections.forEach(c => adapter.subscribe(c, recs => {
        let changed = 0;
        recs.forEach(r => { if (mergeOne(c, r)) changed++; });
        if (changed){ write(); emit(); }
      }));
      return true;
    },
    isConnected(){ return !!cloud; },
  };
  return store;
};
})();
