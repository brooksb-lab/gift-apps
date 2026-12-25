// News for both apps, from public RSS and Atom feeds (no keys).
// usage: node scripts/fetch-news.mjs marsh-light|disc-golf > <app>/news.json
// Runs in every deploy (daily). Keeps only a headline, one line, a date, the feed's own picture and the link.
// A source that can't be reached keeps its stories from the live list, so one bad feed never empties the page.
const APP = process.argv[2];
const LIVE = process.env.FALLBACK_URL || 'https://brooks-gifts.vercel.app/' + APP + '/news.json';

const WILD = /\b(birds?|birding|birders?|wildlife|manatees?|sea turtles?|turtles?|gators?|alligators?|crocodiles?|panthers?|(black )?bears?|herons?|egrets?|spoonbills?|storks?|cranes?|ibis|flaming(o|oes|os)|pelicans?|eagles?|ospreys?|owls?|hawks?|falcons?|kites?|vultures?|woodpeckers?|scrub-?jays?|ducks?|shorebirds?|terns?|plovers?|buntings?|warblers?|hummingbirds?|sparrows?|rookery|nesting|migrat(ion|ory|ing)|dolphins?|whales?|sharks?|manta rays?|stingrays?|otters?|bobcats?|coyotes?|deer|foxes|iguanas?|pythons?|snakes?|tortoises?|frogs?|butterfl(y|ies)|monarchs?|pollinators?|everglades|wetlands?|marsh(es)?|refuges?|preserves?|wildflowers?|springs)\b/i;
// Dec 25: Marsh Light is now about getting outdoors and shooting generally, not only birds.
const OUTDOOR = /\b(landscapes?|nature|outdoors?|national parks?|state parks?|hik(e|es|ing)|trails?|sunrise|sunset|golden hour|blue hour|milky way|astrophotography|night sky|stars?|eclipse|aurora|macro|seascapes?|beaches|coast(al)?|wetlands?|swamps?|springs?|kayak|camping|wildflowers?|butterfl(y|ies)|insects?)\b/i;
const FLORIDA = /\b(florida|everglades|palm beach|miami|keys|okeechobee|tampa|sarasota|orlando|big cypress|sanibel|loxahatchee|jupiter|boynton|delray|merritt island|canaveral)\b/i;
const GRIM = /\b(murder|homicide|shooting|shot dead|stabb|arrest|sexual|suicide|overdose|lawsuits?|sues?|suing|killed|killing|hunt(s|ing|ers?)?|seaquarium)\b/i;
const SALE = /\b(sales?|deals?|doorbuster|giveaway|gift cards?|coupon|discount|% off|shipping deadlines?|prize draw|black friday|cyber monday)\b/i;

// GRIM also drops hunting and court stories: this is a page to enjoy over coffee.
// cat: the filter it lands under. keep(item) decides if a story belongs. max: most stories from one source.
const SOURCES = {
  'marsh-light': [
    // Audubon's chapters share one feed: national stories and Florida's stay, other states' go.
    { name: 'Audubon', url: 'https://www.audubon.org/rss.xml', cat: 'birds', max: 5, series: /festival/i, keep: x => /^\/(florida\/)?(news|magazine|birds|press-room)\b/.test(new URL(x.url).pathname) },
    { name: 'BirdWatching', url: 'https://www.birdwatchingdaily.com/feed/', cat: 'birds', max: 8 },
    { name: 'American Birding Association', url: 'https://www.aba.org/feed/', cat: 'birds', max: 5 },
    { name: 'WLRN', url: 'https://www.wlrn.org/environment.rss', cat: 'florida', max: 6, keep: x => WILD.test(x.title + ' ' + x.sum) },
    { name: 'WUSF', url: 'https://www.wusf.org/environment.rss', cat: 'florida', max: 5, keep: x => WILD.test(x.title + ' ' + x.sum) },
    { name: 'WGCU', url: 'https://www.wgcu.org/section/environment.rss', cat: 'florida', max: 5, days: 75, keep: x => WILD.test(x.title + ' ' + x.sum) },
    { name: 'Outdoor Photographer', url: 'https://www.outdoorphotographer.com/feed/', cat: 'photo', max: 5, days: 60, keep: x => !SALE.test(x.title) },
    { name: 'Nature TTL', url: 'https://www.naturettl.com/feed/', cat: 'photo', max: 4, days: 60 },
    { name: 'Florida State Parks', url: 'https://www.floridastateparks.org/rss.xml', cat: 'florida', max: 4, days: 60 },
    { name: 'National Parks Traveler', url: 'https://www.nationalparkstraveler.org/rss.xml', cat: 'florida', max: 3, days: 30, keep: x => FLORIDA.test(x.title + ' ' + x.sum) },
    { name: 'Audubon Everglades', url: 'https://www.auduboneverglades.org/feed/', cat: 'birds', max: 4, days: 60 },
    { name: 'Everglades National Park', url: 'https://www.nps.gov/feeds/getNewsRSS.htm?id=ever', cat: 'florida', max: 3, keep: x => /everglades/i.test(x.title) },
    // Launches she can watch from the coast: Florida pads only, not Texas or California.
    { name: 'Spaceflight Now', url: 'https://spaceflightnow.com/feed/', cat: 'space', max: 6, days: 30, keep: x => /canaveral|kennedy|cape|florida|space coast|falcon|starliner|artemis|new glenn|vulcan|atlas v|blue origin|ula\b/i.test(x.title + ' ' + x.sum) && !/starbase|boca chica|vandenberg|texas/i.test(x.title) },
    { name: 'PetaPixel', url: 'https://petapixel.com/feed/', cat: 'photo', max: 5, keep: x => WILD.test(x.title) || OUTDOOR.test(x.title) },
    { name: 'Photography Life', url: 'https://photographylife.com/feed', cat: 'photo', max: 5, days: 60, keep: x => WILD.test(x.title + ' ' + x.sum) || OUTDOOR.test(x.title) || /telephoto|teleconverter|[4-8]00mm/i.test(x.title) },
    { name: 'Fstoppers', url: 'https://fstoppers.com/rss.xml', cat: 'photo', max: 4, keep: x => WILD.test(x.title) || OUTDOOR.test(x.title) },
    { name: 'DPReview', url: 'https://www.dpreview.com/feeds/news.xml', cat: 'photo', max: 4, keep: x => WILD.test(x.title) || OUTDOOR.test(x.title) || /telephoto|teleconverter|[4-8]00mm/i.test(x.title) },
  ],
  'disc-golf': [
    { name: 'PDGA', url: 'https://www.pdga.com/frontpage/feed', cat: 'news', max: 8, days: 60 },
    { name: 'Disc Golf Pro Tour', url: 'https://www.dgpt.com/feed/', cat: 'news', max: 8, days: 60 },
    { name: 'Ultiworld Disc Golf', url: 'https://discgolf.ultiworld.com/feed/', cat: 'news', max: 6, days: 45 },
    { name: 'Discraft', url: 'https://www.discraft.com/blog/feed', cat: 'discs', max: 3, days: 60 },
    { name: 'MVP Disc Sports', url: 'https://mvpdiscsports.com/feed/', cat: 'discs', max: 3, days: 60 },
    { name: 'JomezPro', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCmGyCEbHfY91NFwHgioNLMQ', cat: 'video', max: 6 },
    { name: 'DGPT video', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCw0WzNn6m2Na6ZW7rKqWI3g', cat: 'video', max: 5 },
    { name: 'Gatekeeper Media', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UC9a1V9evArQaHOlkqeY63Iw', cat: 'video', max: 5 },
    { name: 'Innova', url: 'https://www.innovadiscs.com/feed/', cat: 'discs', max: 5 },
    { name: 'Dynamic Discs', url: 'https://www.dynamicdiscs.com/blogs/news.atom', cat: 'discs', max: 4, days: 60 },
    { name: 'Infinite Discs', url: 'https://infinitediscs.com/blog/feed/', cat: 'discs', max: 4, days: 60 },
  ],
}[APP];
if (!SOURCES){ console.error('usage: fetch-news.mjs marsh-light|disc-golf'); process.exit(1); }

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: ', ', hellip: '…' };
const unent = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => { if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m; const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; });
const raw = s => { const c = String(s || '').match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/); return c ? c[1] : unent(String(s || '')); };
const text = s => unent(unent(raw(s).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '))).replace(/\s+/g, ' ').trim();
const tag = (x, ...names) => { for (const n of names){ const m = x.match(new RegExp('<' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + n + '>')); if (m) return m[1]; } return ''; };
const https = u => { try { const v = new URL(unent(String(u || '').trim())); if (v.protocol !== 'https:') return ''; [...v.searchParams.keys()].forEach(k => /^utm_/.test(k) && v.searchParams.delete(k)); return v.href; } catch(e){ return ''; } };
const cut = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '').replace(/[,;:.\s]+$/, '') + '…';

function parse(xml, src){
  return (xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/g) || []).map(x => {
    const link = (x.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/) || x.match(/<link[^>]*href="([^"]+)"/) || [])[1] || raw(tag(x, 'link'));
    const body = tag(x, 'description', 'summary', 'media:description'), inner = raw(body) + raw(tag(x, 'content:encoded', 'content'));
    const img = (x.match(/<media:thumbnail[^>]*url="([^"]+)"/) || x.match(/<media:content[^>]*url="([^"]+\.(?:jpe?g|png|webp)[^"]*)"/i) || x.match(/<enclosure[^>]*url="([^"]+\.(?:jpe?g|png|webp)[^"]*)"/i) || inner.match(/<img[^>]*src="([^"]+)"/i) || [])[1];
    const sum = text(body).replace(/\s*The post .* appeared first on .*$/i, '').replace(/\s*(Continue reading|Read more)\b.*$/i, '');
    return { title: cut(text(tag(x, 'title')), 140), url: https(link), at: Date.parse(text(tag(x, 'pubDate', 'published', 'dc:date', 'updated')).replace(/ E[SD]T$/, m => m === ' EST' ? ' -0500' : ' -0400')), sum: cut(sum, 170), img: https(img), src: src.name, cat: src.cat };
  });
}
const now = Date.now(), DAY = 864e5;
const fresh = (x, src) => x.at > now - (src.days || 45) * DAY && x.at < now + DAY / 2;
async function grab(src){
  const r = await fetch(src.url, { headers: { 'User-Agent': 'gift-apps newsfeed', Accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.5' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('answered ' + r.status);
  const body = await r.text(), xs = parse(body, src);
  if (!xs.length) throw new Error('no stories, answered ' + r.status + ' ' + (r.headers.get('content-type') || '') + ', ' + body.length + ' characters: ' + body.replace(/\s+/g, ' ').slice(0, 160));
  return xs.filter(x => x.title && x.url && x.at && fresh(x, src) && !/\/shorts\/|#shorts/i.test(x.url + x.title) && !GRIM.test(x.title) && !SALE.test(x.title) && (!src.keep || src.keep(x)))
    .map(x => (APP === 'marsh-light' && FLORIDA.test(x.title + ' ' + x.sum) && x.cat !== 'photo' && x.cat !== 'space' ? { ...x, cat: 'florida' } : x)).filter((x, i, xs) => !src.series || !src.series.test(x.title) || xs.findIndex(y => src.series.test(y.title)) === i).slice(0, src.max); // a series counts once
}
let live; // the list on the site now, read once and only if a source fails
const kept = async src => { live ||= fetch(LIVE, { signal: AbortSignal.timeout(15000) }).then(r => r.ok ? r.json() : { items: [] }).catch(() => ({ items: [] })); return ((await live).items || []).filter(x => x.src === src.name && fresh(x, src)); };

const log = [];
const got = await Promise.all(SOURCES.map(async src => {
  try { const xs = await grab(src); log.push(src.name + ' ' + xs.length); return xs; }
  catch(e){ const xs = await kept(src); log.push(src.name + ' FAILED (' + e.message + '), kept ' + xs.length); return xs; }
}));
// The same story posted twice by one site: the address is the same but for a -2 on the end, or nearly every word of the title matches.
const slug = u => { try { return new URL(u).pathname.replace(/\/+$/, '').replace(/-\d$/, '').toLowerCase(); } catch(e){ return u; } };
const words = t => new Set(t.toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 2));
const alike = (a, b) => { const A = words(a), C = words(b), n = [...A].filter(w => C.has(w)).length; return Math.min(A.size, C.size) >= 4 && n / Math.max(A.size, C.size) >= .8 && String(a.match(/\d+/g)) === String(b.match(/\d+/g)); };
const again = (x, y) => x.src === y.src && (slug(x.url).length > 12 && slug(x.url) === slug(y.url) && new URL(x.url).search === new URL(y.url).search || alike(x.title, y.title));
const seen = new Set();
const items = got.flat().sort((a, b) => b.at - a.at).filter(x => { const k = x.title.toLowerCase().replace(/\W+/g, ''); return !seen.has(k) && !seen.has(x.url) && seen.add(k) && seen.add(x.url); })
  .filter((x, i, xs) => !xs.slice(0, i).some(y => again(x, y))).slice(0, 40);
process.stdout.write(JSON.stringify({ fetched: new Date().toISOString(), sources: SOURCES.map(s => s.name), items }) + '\n');
console.error(APP + ' news: ' + items.length + ' stories. ' + log.join(', '));
