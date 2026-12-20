// Shared base: the news list. Each app's news.json is written by scripts/fetch-news.mjs in every (daily) deploy.
// A story here is a headline, one line, a date and the source's own picture. Tapping opens the source's site.
// The app passes its storage prefix and filter names, and styles the cards in its theme.css.
(function(){
const B = window.Base, esc = B.esc;
let ns = '', cats = [], list = [], at = 0, got = 0, onLoad = () => {};
const https = u => /^https:\/\//.test(u || '') ? String(u) : '';
function clean(x){
  if (!x || !x.title || !https(x.url) || !(+x.at > 0)) return null;
  return { title: String(x.title).slice(0, 160), url: https(x.url), at: +x.at, sum: String(x.sum || '').slice(0, 200), img: https(x.img), src: String(x.src || '').slice(0, 40), cat: String(x.cat || '') };
}
async function load(){
  let j = null;
  try { const r = await fetch('news.json'); if (r.ok) j = await r.json(); } catch(e){}
  if (j && Array.isArray(j.items) && j.items.length){ got = Date.now(); try { localStorage.setItem(ns + 'news', JSON.stringify(j)); } catch(e){} }
  else { try { j = JSON.parse(localStorage.getItem(ns + 'news')); } catch(e){ j = null; } }
  list = ((j && Array.isArray(j.items) && j.items) || []).map(clean).filter(Boolean).sort((a, b) => b.at - a.at);
  at = Date.parse(j && j.fetched) || 0;
  onLoad();
}
function when(t){
  const d = B.ymd(new Date(t)), now = new Date(), y = new Date(now); y.setDate(y.getDate() - 1);
  return d === B.ymd(now) ? 'Today' : d === B.ymd(y) ? 'Yesterday' : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
// Newest first, but one from each kind in turn, so a busy source doesn't fill a short strip.
function mix(n){
  const q = cats.map(c => list.filter(x => x.cat === c[0])), out = [];
  while (out.length < n && q.some(a => a.length)) q.forEach(a => { if (a.length && out.length < n) out.push(a.shift()); });
  return out;
}
const play = '<svg class="nplay" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
// size: 'lead' (big picture), 'tile' (for a strip) or 'line' (small picture beside the words).
const card = (x, size) => '<a class="ncard n' + size + (x.img ? '' : ' nopic') + '" href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">' +
  '<span class="npic">' + (x.img ? '<img src="' + esc(x.img) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.closest(\'.ncard\').classList.add(\'nopic\');this.remove()">' : '') + (x.cat === 'video' ? play : '') + '</span>' +
  '<span class="nt"><span class="nk">' + esc(x.src) + ' · ' + when(x.at) + '</span><b>' + esc(x.title) + '</b>' + (x.sum && size !== 'tile' ? '<span class="ns">' + esc(x.sum) + '</span>' : '') + '</span></a>';
const of = cat => cat === 'all' ? list : list.filter(x => x.cat === cat);
// The whole feed: filters, a lead story with a picture (this week's from the app's first filter if there is one), then the rest.
function feed(cat){
  const xs = of(cat), top = cat === 'all' && xs.find(x => x.img && x.cat === cats[0][0] && x.at > Date.now() - 7 * 864e5), lead = top || xs.find(x => x.img), rest = xs.filter(x => x !== lead);
  return '<div class="nfil" role="group" aria-label="Filter the news">' + [['all', 'All']].concat(cats).filter(c => c[0] === 'all' || of(c[0]).length).map(c => '<button data-nc="' + c[0] + '" aria-pressed="' + (c[0] === cat) + '">' + c[1] + '</button>').join('') + '</div>' +
    (lead ? card(lead, 'lead') : '') + '<div class="nlines">' + rest.map(x => card(x, 'line')).join('') + '</div>' +
    (xs.length ? '' : '<div class="empty">The news needs a signal the first time. It stays on your phone after that.</div>') +
    '<div class="note">' + (list.length ? 'From ' + esc([...new Set(list.map(x => x.src))].join(', ')) + '. Stories open on their own sites.' + (at ? ' Updated ' + B.fmtDay(B.ymd(new Date(at))) + '.' : '') : '') + '</div>';
}
function wire(root, pick){ root.querySelectorAll('[data-nc]').forEach(b => b.onclick = () => pick(b.dataset.nc)); }
B.news = { init(o){ ns = o.ns; cats = o.cats; onLoad = o.onLoad || onLoad; load();
  // Left open since yesterday: look again when she or he comes back to it.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - got > 36e5) load(); }); },
  all: () => list, mix, card, feed, wire };
})();
