// Marsh Light: Name that bird. South Florida wetland birds, three clues each, hardest first.
// Right on the first clue scores 3, second 2, third 1. Eight birds a round. Best score kept on the phone.
(function(){
const B = window.Base, KEY = 'ml:birdgame', ROUND = 8;
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch(e){ return {}; } };
const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch(e){} };

// c: clues, hardest first. at: spot ids where she can find it. f: a fact for after.
const BIRDS = [
  { n:'Roseate Spoonbill', c:['Sweeps its bill side to side through shallow water to feed.', 'Bald, greenish head on an adult.', 'Pink, with a flat bill shaped like a spoon.'], at:['wako','greencay','ding'], f:'The pink comes from the shrimp and crustaceans it eats.' },
  { n:'Anhinga', c:['Swims with only its snake-like neck above water.', 'Spears fish instead of grabbing them.', 'Perches with wings spread wide to dry them.'], at:['wako','greencay','anhinga'], f:'Its feathers soak up water, which helps it dive but means it has to dry off.' },
  { n:'Purple Gallinule', c:['Walks across lily pads on very long yellow toes.', 'Pale blue shield on its forehead.', 'Purple-blue and green, with a red and yellow bill.'], at:['wako','greencay','lox'], f:'It can climb reeds and shrubs to look for food.' },
  { n:'Limpkin', c:['Its wailing scream at night is a famous swamp sound.', 'Brown with white spots, about the size of a heron.', 'Eats almost nothing but apple snails.'], at:['grassy','lox','corkscrew'], f:'Spreading invasive apple snails have helped limpkins expand north.' },
  { n:'Snail Kite', c:['A hawk with a deeply hooked, slender bill.', 'Males are slate gray with red-orange legs.', 'Endangered, and lives on apple snails in the Everglades.'], at:['lox','grassy','shark'], f:'Florida is the only place in the US where it lives.' },
  { n:'Wood Stork', c:['Feeds by touch, snapping its bill shut in under a 25th of a second.', 'Bald, dark, scaly-looking head.', 'Big white wading bird with black flight feathers and a thick down-curved bill.'], at:['wako','corkscrew','lox'], f:'The only stork that breeds in the United States.' },
  { n:'Great Blue Heron', c:['The largest heron in North America.', 'Stands still for long stretches, then strikes.', 'Tall and gray-blue with a black stripe over the eye.'], at:['wako','greencay','lox'], f:'In South Florida there is also an all-white form, the Great White Heron.' },
  { n:'Great Egret', c:['Its plumes were once worth more than gold by weight.', 'Long black legs and a yellow bill.', 'Tall, all white, stalks fish slowly.'], at:['wako','greencay','peaceful'], f:'It became the symbol of the National Audubon Society.' },
  { n:'Snowy Egret', c:['Stirs the water with one foot to flush out fish.', 'Smaller than the other white egrets, with a slim black bill.', 'All white, black legs and bright yellow feet.'], at:['wako','greencay','ding'], f:'Birders call its feet "golden slippers".' },
  { n:'Tricolored Heron', c:['Often runs and lurches after fish in shallow water.', 'White belly with a slate-blue back.', 'A slim heron in blue, lavender and white.'], at:['wako','greencay','ding'], f:'It used to be called the Louisiana Heron.' },
  { n:'Little Blue Heron', c:['Young birds are all white for their first year.', 'Adults look dark from a distance.', 'Slate blue body, maroon neck, two-toned bill.'], at:['greencay','wako','lox'], f:'Young white birds often feed among Snowy Egrets for safety.' },
  { n:'Reddish Egret', c:['Dances: runs, spins and shades the water with its wings.', 'Pink bill with a black tip.', 'Shaggy rusty head and neck, gray body.'], at:['ding','flamingo','desoto'], f:'The rarest heron in North America.' },
  { n:'Green Heron', c:['Sometimes drops bait on the water to lure fish.', 'Small and hunched, often on a low branch.', 'Chestnut neck, dark green-gray back, yellow-orange legs.'], at:['wako','greencay','peaceful'], f:'One of the few birds known to use tools.' },
  { n:'Black-crowned Night-Heron', c:['Most active at dusk and night.', 'Stocky with short legs and red eyes.', 'Black cap and back, gray wings, white below.'], at:['wako','greencay'], f:'Young birds are brown and streaked and look like a different species.' },
  { n:'White Ibis', c:['Probes mud with a long curved bill to find crayfish.', 'Bright red-pink face and legs.', 'All white with a long down-curved red bill, black wingtips.'], at:['wako','greencay','peaceful'], f:'Flocks of them are a common sight on suburban lawns in South Florida.' },
  { n:'Glossy Ibis', c:['Looks black at a distance, shines in sunlight.', 'Long down-curved bill like its white cousin.', 'Dark chestnut with a green and purple sheen.'], at:['lox','greencay','wako'], f:'Probably crossed the Atlantic from Africa on its own in the 1800s.' },
  { n:'Sandhill Crane', c:['Its rattling call carries for miles.', 'Tall and gray, often walks in pairs.', 'Red forehead patch, sometimes on suburban lawns.'], at:['myakka','lox','circleb'], f:'Florida has its own year-round subspecies.' },
  { n:'Osprey', c:['Can close its nostrils when it dives.', 'Hovers, then plunges feet first into water.', 'Brown above, white below, dark band through the eye. Fish hawk.'], at:['peaceful','ding','macarthur'], f:'It is the only hawk that eats almost nothing but live fish.' },
  { n:'Bald Eagle', c:['Florida has one of the densest nesting populations in the lower 48.', 'Nests are huge and reused for decades.', 'White head and tail, dark brown body, yellow bill.'], at:['lox','ding','apopka'], f:'They nest in Florida in winter, when the rest of the country is cold.' },
  { n:'Red-shouldered Hawk', c:['The loudest, most common hawk around Florida neighborhoods.', 'Its call is a repeated "kee-ah".', 'Rusty chest, banded black and white tail.'], at:['grassy','peaceful','corkscrew'], f:'Blue Jays often imitate its call.' },
  { n:'Black-bellied Whistling-Duck', c:['Perches in trees and nests in cavities.', 'Whistles in flight instead of quacking.', 'Bright pink bill, black belly, long pink legs.'], at:['wako','greencay','apopka'], f:'Once rare in Florida, now common in suburban ponds.' },
  { n:'Mottled Duck', c:['Lives here year round, unlike most ducks.', 'Looks like a darker female mallard.', 'Plain yellow bill, warm brown body, teal wing patch.'], at:['greencay','lox','wako'], f:'Interbreeding with feral mallards is a risk to it.' },
  { n:'Blue-winged Teal', c:['Arrives in fall and winters in Florida marshes.', 'Small dabbling duck.', 'Males have a white crescent in front of the eye.'], at:['lox','greencay','merritt'], f:'One of the first ducks to fly south in fall.' },
  { n:'Common Gallinule', c:['Swims with a bobbing head, like a chicken on water.', 'White stripe along its side.', 'Dark, with a red shield and red bill tipped in yellow.'], at:['wako','greencay','lox'], f:'Used to be called the Common Moorhen.' },
  { n:'American Coot', c:['Lobed toes instead of webbed feet.', 'Gathers in big rafts on open water in winter.', 'Slate black with a white chicken-like bill.'], at:['greencay','lox','wako'], f:'It patters across the water to take off.' },
  { n:'Pied-billed Grebe', c:['Can sink slowly like a submarine.', 'Small brown diving bird, almost no tail.', 'Thick pale bill with a black ring in breeding season.'], at:['wako','greencay'], f:'Its feet sit so far back it can barely walk on land.' },
  { n:'Belted Kingfisher', c:['Rattles loudly as it flies along the water.', 'Hovers before diving headfirst for fish.', 'Blue-gray with a shaggy crest and a big bill.'], at:['peaceful','greencay','corkscrew'], f:'Females are more colorful than males, with a rusty band.' },
  { n:'Black-necked Stilt', c:['Its legs are longer, for its body, than almost any bird.', 'Yips loudly at anything near its nest.', 'Black above, white below, bright pink legs.'], at:['greencay','lox','merritt'], f:'Arrives in spring to nest in shallow marshes.' },
  { n:'Brown Pelican', c:['Plunge dives from the air with its wings tucked.', 'Holds up to three gallons of water in its pouch.', 'Big gray-brown seabird with a huge pouched bill.'], at:['macarthur','ding','flamingo'], f:'It nearly vanished from DDT and is now a recovery story.' },
  { n:'American White Pelican', c:['Fishes in groups, herding fish together.', 'Winters in Florida, does not dive.', 'Huge, white, black flight feathers, orange bill.'], at:['ding','merritt','flamingo'], f:'Its wingspan can reach 9 feet.' },
  { n:'Double-crested Cormorant', c:['Swims low with its bill tilted up.', 'Orange-yellow skin at the base of its bill.', 'Dark diving bird that dries its wings on posts.'], at:['wako','greencay','peaceful'], f:'The crests are only visible in breeding season.' },
  { n:'Boat-tailed Grackle', c:['Males fan a long tail like a keel.', 'Noisy in parking lots and marsh edges.', 'Glossy black males, brown females, yellow eyes.'], at:['wako','greencay','macarthur'], f:'Males perform a puffed-up display with wings shivering.' },
  { n:'Red-winged Blackbird', c:['Sings "conk-la-ree" from a cattail.', 'Females are streaky brown, like a big sparrow.', 'Black male with red and yellow shoulder patches.'], at:['lox','greencay','grassy'], f:'One male may defend several nesting females.' },
  { n:'Painted Bunting', c:['Winters in South Florida, often at feeders.', 'Females are bright lime green.', 'Males are blue, red and green, like a painting.'], at:['greencay','macarthur'], f:'The French name means "nonpareil", without equal.' },
  { n:'Swallow-tailed Kite', c:['Eats and drinks while flying.', 'Returns from South America in late winter.', 'Black and white with a long forked tail.'], at:['corkscrew','grassy','lox'], f:'One of the first migrants back each year, often by late February.' },
  { n:'Barred Owl', c:['Calls "who cooks for you, who cooks for you-all".', 'Dark eyes, no ear tufts.', 'Brown and white barred owl in cypress swamps.'], at:['corkscrew','sixmile','grassy'], f:'It often calls in the middle of the day in swamps.' },
];

let el, st;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const spotName = id => { const s = (window.SPOTS || (typeof SPOTS !== 'undefined' ? SPOTS : [])).find(x => x.id === id); return s ? (s.short || s.name) : null; };

function setup(){
  el = document.createElement('div'); el.className = 'game birds';
  el.innerHTML =
    '<div class="ghead"><button class="x" id="gx" aria-label="Close"><svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 2l10 10M12 2 2 12"/></svg></button>'+
    '<div class="gt">Name that bird</div><div class="gbest" id="gbest"></div></div><div class="gbody" id="gbody"></div>';
  document.body.appendChild(el);
  el.querySelector('#gx').onclick = close;
}
function open(){
  if (!el) setup();
  const s = load();
  st = { list: shuffle(BIRDS.slice()).slice(0, ROUND), i: 0, score: 0, best: s.best || 0, plays: s.plays || 0, got: 0 };
  el.classList.add('on'); document.body.classList.add('gaming');
  q();
}
function close(){ el.classList.remove('on'); document.body.classList.remove('gaming'); }

function q(){
  const b = st.list[st.i];
  const others = shuffle(BIRDS.filter(x => x !== b)).slice(0, 3);
  st.cur = { b, opts: shuffle([b, ...others]), clue: 0, wrong: new Set(), done: false };
  draw();
}
function draw(){
  const { b, opts, clue, wrong, done } = st.cur;
  el.querySelector('#gbest').textContent = st.best ? 'Best ' + st.best : '';
  const dots = st.list.map((_, k) => '<i class="' + (k < st.i ? 'd' : k === st.i ? 'c' : '') + '"></i>').join('');
  let h = '<div class="gprog">' + dots + '</div><div class="gscore"><b>' + st.score + '</b> points</div>';
  h += '<div class="clues">' + b.c.slice(0, done ? 3 : clue + 1).map((t, k) => '<div class="clue"><span>' + (k + 1) + '</span>' + B.esc(t) + '</div>').join('') + '</div>';
  h += '<div class="opts">' + opts.map((o, k) => {
    const cls = done && o === b ? 'right' : wrong.has(o) ? 'wrong' : '';
    return '<button class="opt ' + cls + '" data-k="' + k + '"' + (done || wrong.has(o) ? ' disabled' : '') + '>' + B.esc(o.n) + '</button>';
  }).join('') + '</div>';
  if (done){
    const where = b.at.map(spotName).filter(Boolean).slice(0, 3);
    h += '<div class="gfact">' + B.esc(b.f) + (where.length ? '<div class="gwhere">Look for it at ' + B.esc(where.join(', ')) + '.</div>' : '') + '</div>';
    h += '<button class="btn pri gnext" id="gnext">' + (st.i + 1 < st.list.length ? 'Next bird' : 'See score') + '</button>';
  }
  const body = el.querySelector('#gbody'); body.innerHTML = h;
  body.querySelectorAll('.opt').forEach(btn => btn.onclick = () => pick(opts[+btn.dataset.k]));
  const n = body.querySelector('#gnext'); if (n) n.onclick = next;
}
function pick(o){
  const c = st.cur;
  if (o === c.b){
    const pts = 3 - c.clue; st.score += pts; if (c.clue === 0) st.got++;
    c.done = true; tone(pts);
  } else {
    c.wrong.add(o); tone(0);
    if (c.clue < 2) c.clue++; else c.done = true;
  }
  draw();
}
function next(){
  st.i++;
  if (st.i < st.list.length) return q();
  st.plays++;
  const newBest = st.score > st.best; if (newBest) st.best = st.score;
  save({ best: st.best, plays: st.plays, last: B.today() });
  const max = ROUND * 3;
  const word = st.score >= max - 2 ? 'Expert birder.' : st.score >= max * 0.7 ? 'Sharp eyes.' : st.score >= max * 0.45 ? 'Nice work.' : 'Good practice.';
  el.querySelector('#gbody').innerHTML =
    '<div class="gend"><div class="gbig">' + st.score + '<small> / ' + max + '</small></div><div class="gword">' + (newBest && st.plays > 1 ? 'New best!' : word) + '</div>'+
    '<div class="gsub">' + st.got + ' of ' + ROUND + ' on the first clue</div>'+
    '<button class="btn pri gnext" id="gagain">Play again</button><button class="btn gnext" id="gdone">Done</button></div>';
  el.querySelector('#gagain').onclick = open;
  el.querySelector('#gdone').onclick = close;
  if (newBest) tone(4);
}
function tone(level){
  try {
    const a = tone.a = tone.a || new (window.AudioContext || window.webkitAudioContext)();
    const notes = level === 0 ? [220] : level >= 4 ? [659, 784, 988, 1319] : level === 3 ? [784, 1047, 1319] : [784, 1047];
    notes.forEach((f, i) => {
      const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * 0.08;
      o.type = level === 0 ? 'triangle' : 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.45);
    });
  } catch(e){}
}

window.MLBirds = { open, count: BIRDS.length };
})();
