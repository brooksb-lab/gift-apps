// Upcoming launches from Cape Canaveral and Kennedy Space Center, for Marsh Light.
// Source: The Space Devs Launch Library 2 (free, no key, about 15 calls an hour).
// Runs in every deploy (daily) and writes JSON to stdout. If the API can't be reached,
// reuses the launches.json that is live now, dropping launches already past.
const API = 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/?location__ids=12,27&limit=40&mode=normal&hide_recent_previous=true';
const LIVE = process.env.FALLBACK_URL || 'https://brooksb-lab.github.io/gift-apps/marsh-light/launches.json';
const get = async url => {
  const r = await fetch(url, { headers: { 'User-Agent': 'gift-apps launch list' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(url.split('?')[0] + ' ' + r.status);
  return r.json();
};
const cut = (s, n) => String(s || '').trim().slice(0, n);
const onCape = l => /canaveral|kennedy/i.test((l.pad && l.pad.location && l.pad.location.name) || '');

async function build(){
  const j = await get(API);
  return (j.results || []).filter(onCape).map(l => ({
    id: cut(l.id, 40),
    name: cut(l.mission && l.mission.name || l.name, 90),
    rocket: cut(l.rocket && l.rocket.configuration && (l.rocket.configuration.name || l.rocket.configuration.full_name), 40),
    who: cut(l.launch_service_provider && l.launch_service_provider.name, 60),
    net: l.net, winEnd: l.window_end || null,
    prec: cut(l.net_precision && l.net_precision.name, 20), // Second, Minute, Hour, Day, Month, Quarter 1, Half 1, Year...
    status: cut(l.status && l.status.abbrev, 12), statusName: cut(l.status && l.status.name, 40),
    pad: cut(l.pad && l.pad.name, 60), padLat: +(l.pad && l.pad.latitude) || null, padLon: +(l.pad && l.pad.longitude) || null,
    orbit: cut(l.mission && l.mission.orbit && l.mission.orbit.name, 40),
    about: cut(l.mission && l.mission.description, 400),
    url: l.slug ? 'https://spacelaunchnow.me/launch/' + l.slug + '/' : '',
  })).filter(l => l.id && l.net);
}

let launches = null, note = '';
try { launches = await build(); } catch(e){ note = 'Launch Library failed: ' + e.message; }
if (!launches){
  try {
    const live = await get(LIVE), now = Date.now();
    launches = (live.launches || []).filter(l => Date.parse(l.winEnd || l.net) > now - 6 * 36e5);
    process.stdout.write(JSON.stringify({ fetched: live.fetched, launches }) + '\n');
    console.error(note + '; kept the live list (' + launches.length + ')');
    process.exit(0);
  } catch(e){ launches = []; note += '; no live list either'; }
}
process.stdout.write(JSON.stringify({ fetched: new Date().toISOString(), launches }) + '\n');
console.error((note ? note + '; ' : '') + launches.length + ' Cape launches');
