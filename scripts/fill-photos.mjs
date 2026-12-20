// Fills in birds and animals that have no photo we may show, or one whose licence forbids changes
// (Goals shows photos in black and white until she gets the shot). Uses the best-voted openly
// licensed iNaturalist photo. Run by hand after fetch-birds.mjs or make-animals.mjs.
import fs from 'node:fs';
for (const f of ['marsh-light/birds.js', 'marsh-light/animals.js']){
  const lines = fs.readFileSync(f, 'utf8').split('\n'); let n = 0;
  for (let i = 0; i < lines.length; i++){
    if (!/^\s*\["/.test(lines[i])) continue;
    const comma = /,$/.test(lines[i]), row = JSON.parse(lines[i].trim().replace(/,$/, '')), P = row.length - 2, C = row.length - 1;
    if (row[P] && !/ND\)/i.test(row[C])) continue;
    try {
      const ask = async name => (await (await fetch('https://api.inaturalist.org/v1/observations?quality_grade=research&photos=true&photo_license=cc0,cc-by,cc-by-nc,cc-by-sa,cc-by-nc-sa&order_by=votes&per_page=10&' + name, { headers: { 'User-Agent': 'gift-apps photo list' } })).json()).results || [];
      const rs = await ask('taxon_name=' + encodeURIComponent(row[1]));
      const o = rs.find(r => r.photos[0] && r.photos[0].license_code && !/nd/.test(r.photos[0].license_code) && r.photos[0].url);
      if (o){ const p = o.photos[0]; row[P] = p.url.replace('/square.', '/medium.'); row[C] = p.attribution; n++;
        const id = typeof row[2] === 'number' ? 2 : 3; if (!row[id]) row[id] = o.taxon.id;
        lines[i] = '  ' + JSON.stringify(row) + (comma ? ',' : ''); } else console.error('still none:', row[0]);
    } catch(e){ console.error(row[0], e.message); }
    await new Promise(r => setTimeout(r, 650));
  }
  fs.writeFileSync(f, lines.join('\n')); console.log(f, 'filled', n);
}
