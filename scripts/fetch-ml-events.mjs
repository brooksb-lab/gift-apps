// Live outdoor and photo events for Marsh Light's Calendar: bird walks, field trips, festivals, talks and nature
// programs from Florida groups that publish their calendar through The Events Calendar's public JSON feed
// (/wp-json/tribe/events/v1/events, made for other sites and apps to read). The hand-picked festivals in
// marsh-light/data.js stay; the app merges these in and drops repeats.
// Runs in the 6-hourly data job. A site that doesn't answer is skipped; if none answer, the live list is kept.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {}; vm.createContext(ctx);
vm.runInContext(readFileSync(new URL('../marsh-light/data.js', import.meta.url), 'utf8') + ';this.SPOTS=SPOTS;', ctx);
const SPOTS = ctx.SPOTS;
const LIVE = process.env.FALLBACK_URL || 'https://brooks-gifts.vercel.app/marsh-light/events.json';
const UA = { 'User-Agent': 'gift-apps events (github.com/brooksb-lab/gift-apps)', Accept: 'application/json' };
// Palm Beach first, then the rest of South and Central Florida, then statewide festivals.
const SITES = [
  { name: 'Audubon Everglades', host: 'www.auduboneverglades.org' },
  { name: 'South Florida Audubon', host: 'southfloridaaudubon.org' },
  { name: 'Tropical Audubon', host: 'tropicalaudubon.org' },
  { name: 'Audubon of Martin County', host: 'audubonmartin.org' },
  { name: 'Florida Birding Trail', host: 'floridabirdingtrail.com' },
  { name: 'Grassy Waters Preserve', host: 'grassywaterspreserve.org' },
  { name: 'Green Cay Nature Center', host: 'www.greencaynaturecenter.org' },
];
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…' };
const unent = s => String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] !== '#' ? (ENT[e.toLowerCase()] ?? m) : String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)));
const text = h => unent(String(h || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const STOP = new Set(['the','and','park','state','nature','center','preserve','national','wildlife','refuge','area','beach','county','florida','of','at','nwr','sp','stormwater','treatment','river','district','park']);
const words = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 3 && !STOP.has(w));
// A spot counts when two of its name's words (or its one distinctive word) show up in the venue or title.
function spotFor(where, title){
  const w = new Set(words(where + ' ' + title));
  for (const s of SPOTS){ const sw = [...new Set(words(s.name + ' ' + (s.short || '')))]; const hit = sw.filter(x => w.has(x)).length; if (hit >= Math.min(2, sw.length) && hit) return s.id; }
  return '';
}
async function get(url){
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 20000);
  try { const r = await fetch(url, { headers: UA, signal: c.signal }); if (!r.ok) throw new Error(r.status + ' ' + url); return r; } finally { clearTimeout(t); }
}
const today = new Date(), until = new Date(Date.now() + 160 * 864e5), out = [], seen = new Set();
let answered = 0;
for (const site of SITES){
  let url = 'https://' + site.host + '/wp-json/tribe/events/v1/events?per_page=50&start_date=' + ymd(today) + '&end_date=' + ymd(until), n = 0;
  try {
    for (let page = 0; url && page < 4; page++){
      const j = await (await get(url)).json(); if (!Array.isArray(j.events)) throw new Error('not an events feed');
      for (const e of j.events){
        const name = text(e.title).slice(0, 120), start = String(e.start_date || '').slice(0, 10), end = String(e.end_date || '').slice(0, 10);
        if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(start)) continue;
        const v = e.venue && !Array.isArray(e.venue) ? e.venue : null, desc = text(e.description || '').slice(0, 600);
        const online = /\b(zoom|virtual|webinar|online|livestream)\b/i.test(name + ' ' + desc) && !v;
        const where = v ? [text(v.venue), text(v.city)].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', ') : online ? 'Online' : site.name;
        const key = name.toLowerCase().replace(/[^a-z0-9]/g, '') + start; if (seen.has(key)) continue; seen.add(key);
        const link = /^https:\/\//.test(e.url || '') ? e.url : '';
        if (!link) continue;
        out.push({ id: 'lv' + site.host.split('.').slice(-2, -1)[0].slice(0, 10) + '-' + e.id, name, start, end: end && end !== start ? end : undefined,
          time: e.all_day ? '' : String(e.start_date || '').slice(11, 16), where, spot: spotFor(where, name), url: link, src: site.name });
        n++;
      }
      url = /^https:\/\//.test(j.next_rest_url || '') ? j.next_rest_url : '';
    }
    answered++; console.error('ml events: ' + site.name + ' ' + n);
  } catch(e){ console.error('ml events: ' + site.name + ' skipped (' + e.message + ')'); }
}
if (!answered){
  try { const live = await (await get(LIVE)).json(); process.stdout.write(JSON.stringify(live) + '\n'); console.error('ml events: no site answered, kept the live list'); process.exit(0); }
  catch(e){}
}
out.sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
process.stdout.write(JSON.stringify({ fetched: new Date().toISOString(), events: out }) + '\n');
console.error('ml events: ' + out.length + ' from ' + answered + ' sites');
