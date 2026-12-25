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
    // Memory only keeps a change once it's saved on the phone. If the save fails, it's rolled back.
    put(col, id, fields){
      id = id || B.newId();
      const prev = data[col][id];
      const r = Object.assign({}, prev || {}, fields, { id, updated: Date.now() });
      delete r.deleted;
      data[col][id] = r;
      if (!write()){ if (prev) data[col][id] = prev; else delete data[col][id]; return null; }
      emit();
      if (cloud) cloud.push(col, [r]).catch(() => {});
      return id;
    },
    // Several records with one save and one change event. All or nothing: if the save fails, every one is rolled back.
    putMany(col, list){
      const prev = {}, recs = [], t = Date.now();
      list.forEach(x => { const id = x.id || B.newId(); if (!(id in prev)) prev[id] = data[col][id]; const r = Object.assign({}, data[col][id] || {}, x.fields, { id, updated: t }); delete r.deleted; data[col][id] = r; recs.push(r); });
      if (!recs.length) return true;
      if (!write()){ Object.keys(prev).forEach(id => { if (prev[id]) data[col][id] = prev[id]; else delete data[col][id]; }); return false; }
      emit();
      if (cloud) cloud.push(col, recs).catch(() => {});
      return true;
    },
    remove(col, id){
      const prev = data[col][id];
      if (!prev) return true;
      const r = { id, deleted: true, updated: Date.now() };
      data[col][id] = r;
      if (!write()){ data[col][id] = prev; return false; }
      emit();
      if (cloud) cloud.push(col, [r]).catch(() => {});
      return true;
    },
    // Put a record back exactly as given (no merge with what's there), with a fresh time.
    // The AI console's undo uses this so a change it made leaves no stray fields behind.
    replace(col, id, fields){
      if (!id) return null;
      const prev = data[col][id];
      const r = Object.assign({}, fields, { id, updated: Date.now() });
      delete r.deleted;
      data[col][id] = r;
      if (!write()){ if (prev) data[col][id] = prev; else delete data[col][id]; return null; }
      emit();
      if (cloud) cloud.push(col, [r]).catch(() => {});
      return id;
    },
    // Undo a remove: put back what was there, with a fresh time so it wins every merge.
    restore(col, rec){
      if (!rec || !rec.id) return null;
      const f = Object.assign({}, rec); delete f.deleted; delete f.updated;
      return store.put(col, rec.id, f);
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
    // Only records changed since the last good upload to this backup go up. A new code starts at 0,
    // so everything goes up once. Each mark is set only after its upload worked.
    async connect(adapter){
      const space = adapter.id || 'cloud';
      data.synced = data.synced || {};
      const mark = data.synced[space] = data.synced[space] || {};
      for (const c of collections){
        const since = +mark[c] || 0, started = Date.now();
        const recs = Object.values(data[c]).filter(r => (+r.updated || 0) > since);
        if (recs.length) await adapter.push(c, recs);
        mark[c] = started; write();
      }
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
