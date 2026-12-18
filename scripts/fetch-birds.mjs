// One-time: Palm Beach County birds from iNaturalist (no key), written to marsh-light/birds.js.
// Run by hand when the list should be refreshed:  node scripts/fetch-birds.mjs > marsh-light/birds.js
// Each bird: [common name, scientific name, iNat taxon id, records, months, photo, photo credit]
// months is 12 digits, Jan to Dec, 0 to 9: how present it is that month compared with its best month,
// after dividing by all bird records that month (so busy birding months don't look like migration).
const PLACE = 1754, MIN = 5, UA = { 'User-Agent': 'gift-apps bird list (github.com/brooksb-lab/gift-apps)' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function j(url){
  for (let i = 0; i < 4; i++){
    const r = await fetch(url, { headers: UA });
    if (r.ok) return r.json();
    await sleep(3000 * (i + 1));
  }
  throw new Error('failed ' + url);
}
const hist = async q => {
  const d = await j('https://api.inaturalist.org/v1/observations/histogram?place_id=' + PLACE + '&quality_grade=research&interval=month_of_year&' + q);
  return Array.from({ length: 12 }, (_, i) => d.results.month_of_year[i + 1] || 0);
};

const all = await hist('iconic_taxa=Aves');
const sc = await j('https://api.inaturalist.org/v1/observations/species_counts?place_id=' + PLACE + '&iconic_taxa=Aves&quality_grade=research&per_page=500&locale=en');
const list = sc.results.filter(x => x.taxon.rank === 'species' && x.count >= MIN && x.taxon.preferred_common_name);
const out = [];
for (const x of list){
  await sleep(1100);
  const t = x.taxon, h = await hist('taxon_id=' + t.id);
  const rate = h.map((n, i) => all[i] ? n / all[i] : 0), top = Math.max(...rate) || 1;
  const months = rate.map(r => Math.round(r / top * 9)).join('');
  const ph = t.default_photo && t.default_photo.license_code ? t.default_photo : null;
  out.push([t.preferred_common_name, t.name, t.id, x.count, months, ph ? ph.medium_url : '', ph ? ph.attribution : '']);
  if (process.env.DEBUG) console.error(out.length, '/', list.length, t.preferred_common_name, months);
}
process.stdout.write('// Palm Beach County birds from iNaturalist research-grade records, fetched ' + new Date().toISOString().slice(0, 10) + '.\n' +
  '// Made by scripts/fetch-birds.mjs. [common, scientific, iNat id, records, months Jan..Dec 0-9, photo, credit]\n' +
  'window.BIRDS = [\n' + out.map(r => '  ' + JSON.stringify(r)).join(',\n') + '\n];\n');
