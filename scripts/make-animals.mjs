// Makes marsh-light/animals.js: Florida animals she's likely to photograph, with a photo and credit each.
// Names are ours; photos are iNaturalist's default photo, only where the licence allows showing it. Run by hand.
const LIST = {
  reptile: ['American Alligator|Alligator mississippiensis','American Crocodile|Crocodylus acutus','Loggerhead Sea Turtle|Caretta caretta','Green Sea Turtle|Chelonia mydas','Leatherback Sea Turtle|Dermochelys coriacea','Gopher Tortoise|Gopherus polyphemus','Florida Softshell Turtle|Apalone ferox','Peninsula Cooter|Pseudemys peninsularis','Florida Red-bellied Cooter|Pseudemys nelsoni','Green Iguana|Iguana iguana','Brown Basilisk|Basiliscus vittatus','Green Anole|Anolis carolinensis','Brown Anole|Anolis sagrei','Burmese Python|Python bivittatus','Black Racer|Coluber constrictor','Florida Cottonmouth|Agkistrodon conanti','Florida Water Snake|Nerodia fasciata'],
  mammal: ['West Indian Manatee|Trichechus manatus','Bottlenose Dolphin|Tursiops truncatus','River Otter|Lontra canadensis','Bobcat|Lynx rufus','Florida Panther|Puma concolor','White-tailed Deer|Odocoileus virginianus','Raccoon|Procyon lotor','Marsh Rabbit|Sylvilagus palustris','Gray Squirrel|Sciurus carolinensis','Fox Squirrel|Sciurus niger','Nine-banded Armadillo|Dasypus novemcinctus','Black Bear|Ursus americanus','Coyote|Canis latrans','Gray Fox|Urocyon cinereoargenteus','Virginia Opossum|Didelphis virginiana','Wild Hog|Sus scrofa'],
  bug: ['Monarch|Danaus plexippus','Zebra Longwing|Heliconius charithonia','Gulf Fritillary|Dione vanillae','Atala|Eumaeus atala','Giant Swallowtail|Heraclides cresphontes','White Peacock|Anartia jatrophae','Queen Butterfly|Danaus gilippus','Halloween Pennant|Celithemis eponina','Eastern Pondhawk|Erythemis simplicicollis','Golden Silk Spider|Trichonephila clavipes','Eastern Lubber Grasshopper|Romalea microptera','Polka-dot Wasp Moth|Syntomeida epilais'],
  frog: ['Green Treefrog|Dryophytes cinereus','Cuban Treefrog|Osteopilus septentrionalis','Southern Leopard Frog|Lithobates sphenocephalus'],
  sea: ['Spotted Eagle Ray|Aetobatus narinari','Blacktip Shark|Carcharhinus limbatus','Florida Gar|Lepisosteus platyrhincus','Atlantic Ghost Crab|Ocypode quadrata','Blue Land Crab|Cardisoma guanhumi'],
};
const out = [];
for (const [g, xs] of Object.entries(LIST)) for (const x of xs){
  const [n, sci] = x.split('|');
  const j = await (await fetch('https://api.inaturalist.org/v1/taxa?per_page=5&q=' + encodeURIComponent(sci), { headers: { 'User-Agent': 'gift-apps animal list' } })).json();
  const t = (j.results || []).find(r => r.name === sci) || (j.results || []).find(r => r.matched_term === sci), p = t && t.default_photo;
  const ok = p && p.license_code && !/nd/.test(p.license_code);
  out.push([n, sci, g, t ? t.id : 0, ok ? p.medium_url : '', ok ? p.attribution : '']);
  if (!t || !ok) console.error('no', t ? 'photo' : 'match', n);
  await new Promise(r => setTimeout(r, 700));
}
console.log('// Florida animals for sightings and goals. Made by scripts/make-animals.mjs.\n// [common, scientific, group, iNat id, photo, credit]\nwindow.ANIMALS = [\n' + out.map(o => '  ' + JSON.stringify(o)).join(',\n') + '\n];');
