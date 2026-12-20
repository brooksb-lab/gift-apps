// Turns Google's label list for the bird photo model into marsh-light/birdid/labels.json:
// one [name, scientific] per model output, using the county names in birds.js where they match.
// Run: node scripts/make-bird-labels.mjs path/to/inat_bird_labels.txt > marsh-light/birdid/labels.json
import fs from 'node:fs';
globalThis.window = {};
await import('../marsh-light/birds.js');
// Birds renamed since the model was made: old scientific name -> today's.
const RENAMED = { 'Bubulcus ibis': 'Ardea ibis', 'Tyto alba': 'Tyto furcata', 'Numenius phaeopus': 'Numenius hudsonicus', 'Setophaga petechia': 'Setophaga aestiva',
  'Picoides borealis': 'Leuconotopicus borealis', 'Aratinga acuticaudata': 'Thectocercus acuticaudatus', 'Aratinga leucophthalma': 'Psittacara leucophthalmus', 'Caprimulgus carolinensis': 'Antrostomus carolinensis', 'Caprimulgus vociferus': 'Antrostomus vociferus' };
const norm = s => s.toLowerCase().replace(/[^a-z]/g, '');
const sci = new Map(window.BIRDS.map(b => [b[1], b])), com = new Map(window.BIRDS.map(b => [norm(b[0]), b]));
const out = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(line => {
  const m = line.match(/^(\S+ \S+)(.*?) \((.*)\)$/);
  if (!m || line.includes('×')) return null; // background, hybrids
  const s = RENAMED[m[1]] || m[1], b = sci.get(s) || com.get(norm(m[3]));
  return b ? [b[0], b[1]] : [m[3], s];
});
process.stdout.write(JSON.stringify(out));
