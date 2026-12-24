// Who has signed up in each division of the Florida PDGA events in Chains, for the MA60 filter.
// Reads the events.json this deploy just wrote (path in argv[2]) and the PDGA event pages.
// PDGA lists a division on an event page once someone registers in it ("MA60 · Mixed Amateur 60+ (3)").
// PDGA asks crawlers for 10 s between pages, so each run reads at most MAX pages and keeps the rest
// from the live divisions.json: soon events are read again after a day, later ones after a week.
// Writes JSON to stdout: { fetched, events: { <id>: { at, d: { MA60: 3, ... } } } }.
import { readFileSync } from 'node:fs';
const LIVE = process.env.DIVISIONS_URL || 'https://brooksb-lab.github.io/gift-apps/disc-golf/divisions.json';
const UA = { 'User-Agent': 'gift-apps event list (github.com/brooksb-lab/gift-apps)' };
const MAX = +(process.env.DIV_PAGES || 15), REACH = 180, DAY = 864e5;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const text = h => h.replace(/<[^>]+>/g, ' ').replace(/&middot;|&#0*183;/g, '·').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();
async function get(url){
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 25000);
  try { const r = await fetch(url, { headers: UA, signal: c.signal }); if (!r.ok) throw new Error(r.status + ' ' + url); return r; }
  finally { clearTimeout(t); }
}
// "<h3 class="division" id="MA60">MA60 · Mixed Amateur 60+ (3)</h3>" -> { MA60: 3 }
export function parseDivisions(html){
  const d = {};
  // Any h3 whose text reads like a division heading, with or without the class and id the results pages use.
  for (const m of html.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/g)){
    const t = text(m[1]), x = t.match(/^([A-Z]{2,4}\d{0,2})\s*·\s*.+?\((\d+)\)$/);
    if (x) d[x[1]] = (d[x[1]] || 0) + (+x[2] || 0);
  }
  return d;
}
async function main(){
  const today = new Date().toISOString().slice(0, 10);
  let events = [];
  try { events = JSON.parse(readFileSync(process.argv[2] || 'disc-golf/events.json', 'utf8')).events || []; } catch(e){ console.error('divisions: no events.json: ' + e.message); }
  let prev = {};
  try { prev = (await (await get(LIVE)).json()).events || {}; } catch(e){}
  const out = {};
  // Only PDGA events (numeric ids) within the longest drive filter, soonest first.
  const pdga = events.filter(e => /^\d+$/.test(e.id) && (e.end || e.start) >= today && (e.drive || 999) <= REACH).sort((a, b) => a.start.localeCompare(b.start));
  const due = e => { const p = prev[e.id]; if (!p || !p.at) return true; const age = Date.now() - Date.parse(p.at), soon = Date.parse(e.start) - Date.now() < 30 * DAY; return age > (soon ? 1 : 7) * DAY; };
  pdga.forEach(e => { if (prev[e.id]) out[e.id] = prev[e.id]; });
  let read = 0, failed = 0;
  for (const e of pdga.filter(due)){
    if (read >= MAX) break;
    if (read) await sleep(10000);
    read++;
    try { out[e.id] = { at: new Date().toISOString(), d: parseDivisions(await (await get('https://www.pdga.com/tour/event/' + e.id)).text()) }; }
    catch(err){ failed++; }
  }
  process.stdout.write(JSON.stringify({ fetched: new Date().toISOString(), events: out }) + '\n');
  console.error('divisions: ' + Object.keys(out).length + ' events, read ' + read + ' pages' + (failed ? ', ' + failed + ' failed' : '') + ', MA60 at ' + Object.values(out).filter(x => x.d && x.d.MA60).length);
}
if (import.meta.url === 'file://' + process.argv[1]) main();
