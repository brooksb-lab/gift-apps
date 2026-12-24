// Dad's PDGA profile for Chains' Career page: current rating, membership, career totals and events he's registered for.
// Runs in the deploy (every 6 hours). The PDGA number comes from the PDGA_NUMBER repo variable, not the code.
// Reads one public page. If PDGA can't be reached or the page changed, the live player.json is kept.
const NUM = (process.env.PDGA_NUMBER || '').trim();
const LIVE = process.env.PLAYER_URL || 'https://brooksb-lab.github.io/gift-apps/disc-golf/player.json';
const UA = { 'User-Agent': 'gift-apps player (github.com/brooksb-lab/gift-apps)' };
const MON = { jan:1, feb:2, mar:3, apr:4, may:5, jun:6, jul:7, aug:8, sep:9, oct:10, nov:11, dec:12 };
const pad = n => String(n).padStart(2, '0');
const day = s => { const m = String(s || '').match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})/); return m && MON[m[2].toLowerCase()] ? m[3] + '-' + pad(MON[m[2].toLowerCase()]) + '-' + pad(m[1]) : null; };
const text = h => h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();
async function get(url){
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error(r.status + ' ' + url);
  return r;
}
async function kept(why){
  try { const j = await (await get(LIVE)).json(); console.error('player: ' + why + ', kept the live file'); return j; }
  catch(e){ console.error('player: ' + why + ', no live file either'); return { fetched: null, player: NUM }; }
}
// Pure: the page's HTML in, the profile out. Exported for scripts/check.mjs.
export function parse(html, num){
  const t = text(html);
  const rating = t.match(/Current Rating:\s*(\d{3,4})\s*\(as of ([^)]+)\)/i);
  if (!rating) return null;
  const member = t.match(/Membership Status:\s*([A-Za-z ]+?)\s*\((?:until|through|expired?)?\s*([^)]+)\)/i);
  const num_ = re => { const m = t.match(re); return m ? +m[1] : null; };
  // Events he has signed up for: the links in the Upcoming Events part of the page, if there is one.
  const up = [], at = html.search(/Upcoming Events/i);
  if (at >= 0){
    const part = html.slice(at, at + 12000), stop = part.slice(20).search(/<h[1-3][\s>]|class="[^"]*(?:year-|results|player-results)/i);
    for (const m of (stop > 0 ? part.slice(0, stop + 20) : part).matchAll(/href="(?:https:\/\/www\.pdga\.com)?\/tour\/event\/(\d+)"[^>]*>([\s\S]*?)<\/a>/g))
      if (!up.some(x => x.id === m[1])) up.push({ id: m[1], name: text(m[2]).slice(0, 120), url: 'https://www.pdga.com/tour/event/' + m[1] });
  }
  return { fetched: new Date().toISOString(), player: num, rating: +rating[1], ratingDate: day(rating[2]),
    member: member ? member[1].trim().slice(0, 20) : null, memberUntil: member ? day(member[2]) : null,
    cls: (t.match(/Classification:\s*(Amateur|Professional)/i) || [])[1] || null,
    events: num_(/Career Events:\s*(\d+)/i), wins: num_(/Career Wins:\s*(\d+)/i), upcoming: up.slice(0, 20) };
}
if (import.meta.url === 'file://' + process.argv[1]){
  let out;
  if (!NUM) out = await kept('no PDGA_NUMBER');
  else {
    try { out = parse(await (await get('https://www.pdga.com/player/' + encodeURIComponent(NUM))).text(), NUM) || await kept('no rating on the page'); }
    catch(e){ out = await kept('PDGA failed (' + e.message + ')'); }
  }
  process.stdout.write(JSON.stringify(out) + '\n');
  if (out.rating) console.error('player: rated ' + out.rating + ' as of ' + out.ratingDate + ', ' + (out.upcoming || []).length + ' upcoming');
}
