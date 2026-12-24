// Marsh Light: nest log. On one of her own nests she logs each visit (the stage she saw,
// how many eggs or young, a note), and the card works out roughly when to go back.
// Visits live on the nest's own place record as `visits`, so backup and "Send to Brooks" carry them
// with no new collection. Timings are typical Florida numbers and only estimates.
(function(){
const B = window.Base, { esc, fmtDay, parse, ymd } = B;
let C = null;

const STAGES = [
  ['building', 'Building'], ['eggs', 'Eggs or sitting'], ['chicks', 'Chicks'], ['big', 'Big young, near flying'], ['fledged', 'Fledged'], ['empty', 'Empty'],
];
const stageName = k => (STAGES.find(x => x[0] === k) || [k, 'Visit'])[1];
// Days sitting on eggs, days from hatching to first flight, and the months the season usually starts here.
const TIMES = [
  [/osprey/i, 38, 52, 'December to February'],
  [/eagle/i, 35, 75, 'October to December'],
  [/great horned/i, 33, 45, 'November to January'],
  [/barn owl/i, 31, 55, 'any time of year'],
  [/barred owl/i, 30, 42, 'January to March'],
  [/burrowing/i, 28, 42, 'February to May'],
  [/hawk|kite/i, 33, 40, 'February to April'],
  [/stork/i, 30, 55, 'January to March'],
  [/heron|egret|ibis|spoonbill|anhinga|cormorant/i, 27, 50, 'January to April'],
];
const timesFor = bird => { const t = TIMES.find(x => x[0].test(bird || '')); return t ? { inc: t[1], fly: t[2], season: t[3], known: true } : { inc: 30, fly: 45, season: 'next nesting season', known: false }; };
const plus = (d, n) => { const t = parse(d); t.setDate(t.getDate() + n); return ymd(t); };
const days = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);

function clean(list){
  if (!Array.isArray(list)) return [];
  return list.filter(v => v && typeof v.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.d)).slice(-80).map(v => ({
    d: v.d, st: STAGES.some(x => x[0] === v.st) ? v.st : 'empty', n: Math.max(0, Math.min(12, parseInt(v.n, 10) || 0)) || null, note: String(v.note || '').slice(0, 200), at: +v.at || 0,
  })).sort((a, b) => a.d.localeCompare(b.d) || a.at - b.at);
}
// When to go back, from the first time each stage was seen this season.
function advice(s){
  const v = s.visits || [], today = B.today(); if (!v.length) return null;
  const T = timesFor(s.bird), last = v[v.length - 1];
  // This season: back to the last empty or fledged visit that came before a new start.
  let from = 0; v.forEach((x, i) => { if ((x.st === 'empty' || x.st === 'fledged') && v[i + 1] && !['empty', 'fledged'].includes(v[i + 1].st)) from = i + 1; });
  const season = v.slice(from), first = k => season.find(x => x.st === k);
  const about = T.known ? '' : ' (a rough guess, since the bird isn\'t set)';
  if (last.st === 'building') return { go: plus(last.d, 10), why: 'Eggs usually follow a week or two after building' + about + '.' };
  if (last.st === 'eggs'){ const e = first('eggs'), hatch = plus(e.d, T.inc);
    return { go: hatch < today ? plus(today, 3) : hatch, why: (hatch < today ? 'Chicks may have hatched by now. ' : 'Chicks are due around ' + fmtDay(hatch) + ', counting from eggs on ' + fmtDay(e.d) + '. ') + 'Quiet visits only while they sit' + about + '.' }; }
  if (last.st === 'chicks' || last.st === 'big'){ const h = first('chicks') || first('big'), hatchAt = first('chicks') ? h.d : plus(h.d, -Math.round(T.fly * 0.7)), fly = plus(hatchAt, T.fly);
    const best = plus(fly, -14);
    return { go: best < today ? (fly < today ? plus(today, 2) : today) : best, fly, why: fly < today ? 'They may be flying already, so go soon to catch them near the nest' + about + '.' :
      'First flights around ' + fmtDay(fly) + '. The two weeks before are the best for wing stretches and feeding' + about + '.' }; }
  if (last.st === 'fledged') return { go: null, why: 'The young are out. Many come back to this nest ' + (T.known ? T.season : 'next season') + '.' };
  return { go: null, why: 'Check again ' + (T.known ? T.season + ', when this kind usually starts' : 'at the start of next season') + '.' };
}
function block(s){
  if (!s.mine || s.kind !== 'nest') return '';
  const v = (s.visits || []).slice().reverse(), a = advice(s);
  return '<div class="nestlog"><div class="mlabel">Nest log</div>' +
    (a ? '<div class="tip nestgo">' + (a.go ? '<b>Go back ' + (a.go <= B.today() ? 'now' : 'around ' + fmtDay(a.go)) + '.</b> ' : '') + esc(a.why) + '</div>' : '<div class="note" style="margin:0 0 8px;text-align:left">Log each visit and the card works out when to come back.</div>') +
    (v.length ? '<div class="nestv">' + v.slice(0, 12).map((x, i) => '<button class="nv" type="button" data-v="' + (v.length - 1 - i) + '"><span class="nd">' + esc(fmtDay(x.d)) + '</span><span class="ns s-' + x.st + '">' + esc(stageName(x.st)) + (x.n ? ' · ' + x.n : '') + '</span>' + (x.note ? '<small>' + esc(x.note) + '</small>' : '') + '</button>').join('') + '</div>' : '') +
    '<div class="rows"><button class="rowb" id="nestadd">' + (C.icon('Nest') || '') + '<span><b>Log a visit</b><small>What you saw today</small></span></button>' +
    (a && a.go && a.go > B.today() ? '<button class="rowb" id="nestplan">' + (C.icon('Plan') || '') + '<span><b>Plan the next visit</b><small>' + esc(fmtDay(a.go)) + '</small></span></button>' : '') + '</div></div>';
}
function bind(s, root){
  if (!s.mine || s.kind !== 'nest') return;
  const add = root.querySelector('#nestadd'); if (add) add.onclick = () => form(s);
  const pl = root.querySelector('#nestplan'); if (pl) pl.onclick = () => { const a = advice(s); C.planFor(a.go, s.id, 'Nest check: ' + (s.bird || 'nest')); };
  root.querySelectorAll('.nestv .nv').forEach(b => b.onclick = () => form(s, +b.dataset.v));
}
// Log a visit, or change one (i is its place in the saved list).
function form(s, i){
  const list = clean(s.visits), cur = i != null ? list[i] : null, last = list[list.length - 1];
  const d = { d: cur ? cur.d : B.today(), st: cur ? cur.st : last && last.st !== 'fledged' && last.st !== 'empty' ? last.st : 'building', n: cur && cur.n ? String(cur.n) : '', note: cur ? cur.note : '' };
  B.sheet.open('<div class="shead"><h2>' + (cur ? 'Change a visit' : 'Log a visit') + '</h2><div class="meta">' + esc(s.name) + (s.bird ? ', ' + esc(s.bird) : '') + '</div>' + B.X + '</div>' +
    '<label class="rowf"><span>Day</span><input type="date" id="nvd" value="' + esc(d.d) + '" max="' + B.today() + '"></label>' +
    '<div class="mlabel">What you saw</div><div class="nstages">' + STAGES.map(x => '<button type="button" class="chip' + (x[0] === d.st ? ' on' : '') + '" data-st="' + x[0] + '" aria-pressed="' + (x[0] === d.st) + '">' + esc(x[1]) + '</button>').join('') + '</div>' +
    '<label class="rowf"><span>How many eggs or young</span><input class="rin" id="nvn" type="number" inputmode="numeric" min="0" max="12" placeholder="Skip if you couldn\'t see" value="' + esc(d.n) + '"></label>' +
    '<label class="rowf"><span>Note</span><input class="rin" id="nvt" maxlength="200" placeholder="Both adults on the nest, fish delivery at 9" value="' + esc(d.note) + '"></label>' +
    (cur ? '<button class="rowb warn" id="nvdel"><span><b>Remove this visit</b></span></button>' : '') +
    '<div class="acts dk"><button class="btn" id="nvback" style="flex:.6">Back</button><button class="btn pri" id="nvsave">Save</button></div>', b => {
      b.querySelectorAll('.nstages .chip').forEach(x => x.onclick = () => { d.st = x.dataset.st; b.querySelectorAll('.nstages .chip').forEach(y => { y.classList.toggle('on', y === x); y.setAttribute('aria-pressed', y === x); }); });
      b.querySelector('#nvback').onclick = () => C.openSpot(s.id);
      const write = next => {
        const v = clean(next), lastV = v[v.length - 1];
        const status = !lastV ? s.status : ['empty', 'fledged'].includes(lastV.st) ? 'empty' : 'active';
        if (!C.store.put('places', s.doc, { visits: v, status })) return false;
        C.reload(); return true;
      };
      const dl = b.querySelector('#nvdel'); if (dl) dl.onclick = () => { const v = list.slice(); v.splice(i, 1); if (write(v)){ B.toast('Visit removed'); C.openSpot(s.id); } };
      b.querySelector('#nvsave').onclick = () => {
        const day = b.querySelector('#nvd').value;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return B.toast('Pick a day first');
        const rec = { d: day, st: d.st, n: parseInt(b.querySelector('#nvn').value, 10) || null, note: b.querySelector('#nvt').value.trim(), at: Date.now() };
        const v = list.slice(); if (cur) v[i] = rec; else v.push(rec);
        if (!write(v)) return;
        B.toast(cur ? 'Saved' : 'Visit logged');
        C.openSpot(s.id);
      };
    }, { tall: true });
}
// Nest checks that are due, for the calendar: [{ date, spot, text }].
function due(spots){
  return spots.filter(s => s.mine && s.kind === 'nest').map(s => { const a = advice(s); return a && a.go ? { date: a.go, spot: s.id, name: s.name, text: 'Nest check' + (s.bird ? ': ' + s.bird : '') } : null; }).filter(Boolean);
}
window.MLNest = { init(c){ C = c; }, clean, advice, block, bind, form, due, STAGES };
})();
