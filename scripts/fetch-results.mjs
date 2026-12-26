// Dad's tournament results for Chains' Career page, from public PDGA event pages.
// Runs in the deploy. The PDGA number comes from the PDGA_NUMBER repo variable, not the code.
// Checks Florida events that ended in the last 60 days; events already checked are kept in
// the live results.json and not fetched again. PDGA asks crawlers for 10 s between pages.
const NUM = (process.env.PDGA_NUMBER || '').trim();
const LIVE = process.env.RESULTS_URL || 'https://brooks-gifts.vercel.app/disc-golf/results.json';
const UA = { 'User-Agent': 'gift-apps results (github.com/brooksb-lab/gift-apps)' };
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
const MON = { jan:1, feb:2, mar:3, apr:4, may:5, jun:6, jul:7, aug:8, sep:9, oct:10, nov:11, dec:12 };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const text = h => h.replace(/<[^>]+>/g, ' ').replace(/&middot;/g, '·').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();
async function get(url){
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 25000);
  try { const r = await fetch(url, { headers: UA, signal: c.signal }); if (!r.ok) throw new Error(r.status + ' ' + url); return r; }
  finally { clearTimeout(t); }
}

import { readFileSync, writeFileSync } from 'node:fs';
let more = false;
const stopAt = Date.now() + (+process.env.RESULTS_BUDGET_MIN || 1e6) * 60000;
const SF = process.env.RESULTS_STATE_FILE; let st = { queue: {}, checked: [] };
let prev = { results: [], checked: [] };
try { prev = await (await get(LIVE)).json(); } catch(e){}
const out = { fetched: new Date().toISOString(), player: NUM, results: prev.results || [], checked: prev.checked || [] };
if (!NUM){ process.stdout.write(JSON.stringify(out) + '\n'); console.error('results: no PDGA_NUMBER, kept ' + out.results.length); process.exit(0); }

try {
  // Normally Florida, the last 60 days. The backfill workflow sets RESULTS_PLAN to a list of "STATES:from:to" parts
  // ("FL:2025-01-01:2025-12-31", "GA,AL:...", "ALL:..." for every state), worked through in order across runs.
  // The ids each part's search found, and every event already read, are kept in RESULTS_STATE_FILE (not shipped).
  const today = new Date();
  const plan = (process.env.RESULTS_PLAN || ('FL:' + (process.env.RESULTS_FROM || ymd(new Date(Date.now() - 60 * 864e5))) + ':' + (process.env.RESULTS_TO || ''))).trim().split(/\s+/);
  if (SF){ try { st = JSON.parse(readFileSync(SF, 'utf8')); } catch(e){} }
  const seen = new Set([...out.checked, ...(st.checked || [])]);
  const ids = [];
  for (const part of plan){
    const [states, f, t] = part.split(':');
    if (Date.now() > stopAt){ more = true; break; }
    if (st.queue[part]){ st.queue[part].forEach(id => { if (!ids.includes(id)) ids.push(id); }); continue; }
    const from = new Date(f + 'T00:00:00Z'), to = t ? new Date(t + 'T00:00:00Z') : today, all = states === 'ALL';
    const sq = all ? '' : states.split(',').map(x => 'State%5B%5D=' + x).join('&') + '&';
    const step = all ? 7 : 31, got = [];
    for (let a = new Date(from); a <= to; a = new Date(+a + step * 864e5)){
      const b = new Date(Math.min(to, +a + (step - 1) * 864e5));
      for (let page = 0; page < 80; page++){
        if (Date.now() > stopAt) break;
        let html; try { html = await (await get('https://www.pdga.com/tour/search?' + sq + 'date_filter%5Bmin%5D%5Bdate%5D=' + ymd(a) + '&date_filter%5Bmax%5D%5Bdate%5D=' + ymd(b) + (page ? '&page=' + page : ''))).text(); }
        catch(e){ console.error('results: search page failed ' + e.message); break; }
        const found = [...new Set([...html.matchAll(/\/tour\/event\/(\d+)/g)].map(m => m[1]))];
        found.forEach(id => { if (!got.includes(id)) got.push(id); });
        await sleep(10000);
        if (!found.length || !html.includes('page=' + (page + 1))) break;
      }
    }
    if (Date.now() > stopAt){ more = true; console.error('results: out of time while searching ' + part); break; }
    if (SF){ st.queue[part] = got; writeFileSync(SF, JSON.stringify(st)); }
    got.forEach(id => { if (!ids.includes(id)) ids.push(id); });
    console.error('results: ' + part + ' has ' + got.length + ' events');
  }
  console.error('results: ' + ids.length + ' events in the plan, ' + ids.filter(i => !seen.has(i)).length + ' not checked yet');
  for (const id of ids){
    if (seen.has(id)) continue;
    if (Date.now() > stopAt){ console.error('results: out of time, the rest wait for the next run'); more = true; break; }
    await sleep(10000);
    let html; try { html = await (await get('https://www.pdga.com/tour/event/' + id)).text(); } catch(e){ continue; }
    const dm = html.match(/tournament-date"><strong>Date<\/strong>:\s*([^<]+)</);
    const d = dm ? dm[1].trim() : '';
    // "20-Nov to 22-Nov-2026" or "19-Dec-2026"
    const m = d.match(/(\d+)-([A-Za-z]{3})(?:-(\d{4}))?(?: to (\d+)-([A-Za-z]{3})-(\d{4}))?/);
    if (!m) continue;
    const y = m[6] || m[3], end = m[4] ? `${m[6]}-${pad(MON[m[5].toLowerCase()])}-${pad(m[4])}` : `${y}-${pad(MON[m[2].toLowerCase()])}-${pad(m[1])}`;
    const start = `${y}-${pad(MON[m[2].toLowerCase()])}-${pad(m[1])}`;
    // Only mark an event checked once it has results, so one that ended yesterday is looked at again.
    const hasResults = /class="results/.test(html);
    if (end >= ymd(today) || !hasResults) continue;
    out.checked.push(id); seen.add(id); if (SF) st.checked.push(id);
    const row = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(x => x[1]).find(r => new RegExp('class="pdga-number">' + NUM + '<').test(r));
    if (!row) continue;
    // His division: the last division heading before his row, and how many played it.
    const at = html.indexOf(row);
    const heads = [...html.slice(0, at).matchAll(/<h3 class="division" id="([^"]+)">([\s\S]*?)<\/h3>/g)];
    const h = heads[heads.length - 1];
    const cell = c => (row.match(new RegExp('class="' + c + '[^"]*"[^>]*>([\\s\\S]*?)</td>')) || [])[1];
    const rounds = [...row.matchAll(/class="round"[^>]*>([\s\S]*?)<\/td>\s*<td class="round-rating"[^>]*>([\s\S]*?)<\/td>/g)].map(x => ({ s: parseInt(text(x[1]), 10) || null, r: parseInt(text(x[2]), 10) || null }));
    const title = text((html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').replace(/\s*\|\s*Professional Disc Golf Association$/, '');
    const loc = text((html.match(/tournament-location"><strong>Location<\/strong>:([\s\S]*?)<\/li>/) || [])[1] || '');
    out.results.push({ id, name: title, url: 'https://www.pdga.com/tour/event/' + id, start, end, city: loc.split(',')[0],
      div: h ? h[1] : '', divName: h ? text(h[2]).replace(/\(\d+\)/, '').trim() : '', field: h ? parseInt((h[2].match(/\((\d+)\)/) || [])[1], 10) || null : null,
      place: parseInt(text(cell('place') || ''), 10) || null, rel: parseInt(text(cell('par') || ''), 10), total: parseInt(text(cell('total') || ''), 10) || null,
      rating: parseInt(text(cell('player-rating') || ''), 10) || null, rounds, prize: text(cell('prize') || '') || null });
    console.error('found result: ' + title);
  }
} catch(e){ console.error('results: PDGA check failed, kept the live list: ' + e.message); }
out.checked = out.checked.slice(-6000);
if (SF){ writeFileSync(SF, JSON.stringify(st)); if (more) writeFileSync(SF + '.more', '1'); }
out.results.sort((a, b) => b.start.localeCompare(a.start));
process.stdout.write(JSON.stringify(out) + '\n');
console.error('results: ' + out.results.length + ' (' + out.results.filter(r => r.place === 1).length + ' wins), events checked ' + out.checked.length);
