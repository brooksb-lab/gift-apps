// Shared base: named loadouts. A loadout is a saved set of things from the library (gear, discs)
// that loads onto the list for an outing or a round in one tap. Each one is a record in the app's own
// collection, id 'lo_…', fields { lo: 1, n: name, items: [ids], ord }, so backup, cloud and files carry it.
(function(){
const B = window.Base = window.Base || {};
const { esc } = B;

// Save several records with one write and one change event, so loading a set doesn't redraw forty times.
B.putMany = (store, col, list) => store.putMany ? store.putMany(col, list) : list.every(x => store.put(col, x.id, x.fields));

/* o: { store, col, word ('loadout'), things ('gear'), items: () => [{ id, n, sub }], current: () => Set of ids on the list now,
        apply(ids, name), changed() } */
B.loadouts = function(o){
  const isLo = r => r && (r.lo || String(r.id).startsWith('lo_'));
  const all = () => o.store.all(o.col).filter(isLo).map(r => ({ id: r.id, n: String(r.n || '').slice(0, 40) || 'Untitled', items: Array.isArray(r.items) ? r.items.map(String) : [], ord: +r.ord || 0 })).sort((a, b) => a.ord - b.ord || a.n.localeCompare(b.n));
  const live = l => { const have = new Set(o.items().map(x => x.id)); return l.items.filter(id => have.has(id)); };
  const same = (a, b) => a.size === b.size && [...a].every(x => b.has(x));
  const W = o.word || 'loadout', Wc = W[0].toUpperCase() + W.slice(1);

  function chips(){
    const ls = all(), cur = o.current();
    return '<div class="lolab"><span>' + Wc + 's</span>' + (ls.length ? '<button class="lomore" data-loedit>Edit</button>' : '') + '</div><div class="lorow">' +
      ls.map(l => { const ids = live(l); return '<button class="lochip' + (ids.length && same(new Set(ids), cur) ? ' on' : '') + '" data-lo="' + esc(l.id) + '"><b>' + esc(l.n) + '</b><small>' + ids.length + ' ' + (ids.length === 1 ? 'thing' : 'things') + '</small></button>'; }).join('') +
      '<button class="lochip add" data-losave>' + (cur.size ? (o.saveText || '+ Save this list') : '+ New ' + W) + '</button></div>';
  }
  function bind(el){
    el.querySelectorAll('[data-lo]').forEach(b => b.onclick = () => { const l = all().find(x => x.id === b.dataset.lo); if (l) o.apply(new Set(live(l)), l.n); });
    const s = el.querySelector('[data-losave]'); if (s) s.onclick = () => o.current().size ? nameSheet() : edit(null);
    const e = el.querySelector('[data-loedit]'); if (e) e.onclick = list;
  }
  const newRec = (n, items) => { const id = 'lo_' + B.newId(), ord = all().reduce((m, l) => Math.max(m, l.ord), 0) + 1; return o.store.put(o.col, id, { lo: 1, n: n.slice(0, 40), items, ord }) ? id : null; };
  // Name the list as it is now, then it's one tap from then on.
  function nameSheet(){
    const ids = [...o.current()];
    B.sheet.open('<div class="shead"><div style="flex:1"><h2>Save as a ' + W + '</h2><div class="meta">' + ids.length + ' ' + (ids.length === 1 ? 'thing' : 'things') + ', as ' + (o.now || 'the list is now') + '</div></div>' + B.X + '</div>' +
      '<form class="loform" id="lof"><input class="loname" id="lon" maxlength="40" placeholder="' + esc(o.ph || 'Name it') + '" aria-label="Name" autocomplete="off" enterkeyhint="done"><button class="btn pri">Save</button></form>',
      b => { const i = b.querySelector('#lon'); setTimeout(() => i.focus(), 300);
        b.querySelector('#lof').onsubmit = e => { e.preventDefault(); const n = i.value.trim(); if (!n){ i.focus(); return; } if (newRec(n, ids)){ B.sheet.close(); B.toast(n + ' saved'); o.changed(); } }; });
  }
  function list(){
    const ls = all();
    B.sheet.open('<div class="shead"><div style="flex:1"><h2>' + Wc + 's</h2><div class="meta">Tap one to rename it or change what\'s in it</div></div>' + B.X + '</div>' +
      '<div class="lolist">' + ls.map(l => '<button class="lorowb" data-le="' + esc(l.id) + '"><span><b>' + esc(l.n) + '</b><small>' + live(l).length + ' things</small></span><i>›</i></button>').join('') + '</div>' +
      '<div class="acts"><button class="btn" id="lonew">+ New ' + W + '</button></div>',
      b => { b.querySelectorAll('[data-le]').forEach(x => x.onclick = () => edit(x.dataset.le)); b.querySelector('#lonew').onclick = () => edit(null); });
  }
  // One loadout: its name and a switch for each thing in the library. Every change is saved as it's made.
  function edit(id){
    if (!id){ id = newRec('New ' + W, []); if (!id) return; o.changed(); }
    const l = all().find(x => x.id === id); if (!l) return;
    const inIt = new Set(l.items), xs = o.items();
    B.sheet.open('<div class="shead"><div style="flex:1"><h2>' + esc(l.n) + '</h2><div class="meta" id="lometa">' + live(l).length + ' things</div></div>' + B.X + '</div>' +
      '<input class="loname" id="lon" maxlength="40" value="' + esc(l.n) + '" aria-label="Name" autocomplete="off" enterkeyhint="done">' +
      '<div class="lolist">' + (xs.length ? xs.map(x => '<label class="rowf lopick"><span><b>' + esc(x.n) + '</b>' + (x.sub ? '<small>' + esc(x.sub) + '</small>' : '') + '</span><input type="checkbox" class="sw" data-li="' + esc(x.id) + '"' + (inIt.has(x.id) ? ' checked' : '') + '></label>').join('') : '<p class="empty">Add ' + esc(o.things || 'things') + ' first, then pick them here.</p>') + '</div>' +
      '<div class="acts"><button class="btn pri" id="louse">Use it now</button><button class="btn warn" id="lodel">Delete</button></div>',
      b => {
        const nm = b.querySelector('#lon'); let t = 0;
        nm.oninput = () => { clearTimeout(t); t = setTimeout(() => { const v = nm.value.trim(); if (v){ o.store.put(o.col, id, { n: v.slice(0, 40) }); b.querySelector('h2').textContent = v; o.changed(); } }, 300); };
        b.querySelectorAll('[data-li]').forEach(c => c.onchange = () => { c.checked ? inIt.add(c.dataset.li) : inIt.delete(c.dataset.li); o.store.put(o.col, id, { items: [...inIt] }); b.querySelector('#lometa').textContent = inIt.size + ' things'; o.changed(); });
        b.querySelector('#louse').onclick = () => { const cur = all().find(x => x.id === id); B.sheet.close(); if (cur) o.apply(new Set(live(cur)), cur.n); };
        b.querySelector('#lodel').onclick = () => { B.sheet.close(); B.removeWithUndo(o.store, o.col, id, l.n, o.changed); };
      });
  }
  return { all, chips, bind, edit, isLo };
};
})();
