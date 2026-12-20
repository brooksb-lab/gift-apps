// Shared base: find a place by name with Google Places API (New), through the Maps
// JavaScript library the map already loads (same key, same website restriction).
// Typing in a name field shows suggestions near home; picking one fills in the name,
// town, address and exact spot. With no key or no signal the field is a plain text box.
(function(){
const B = window.Base = window.Base || {};
let lib = null, token = null;

async function places(key){
  if (lib) return lib;
  const g = await B.loadMaps(key);
  lib = await g.maps.importLibrary('places');
  return lib;
}
const townOf = comps => {
  const pick = t => (comps || []).find(c => (c.types || []).includes(t));
  const c = pick('locality') || pick('postal_town') || pick('sublocality') || pick('administrative_area_level_3') || pick('administrative_area_level_2');
  return c ? (c.longText || c.long_name || '') : '';
};
const stateOf = comps => { const c = (comps || []).find(c => (c.types || []).includes('administrative_area_level_1')); return c ? (c.shortText || c.short_name || '') : ''; };

/* Suggestions for what's typed, closest to `near` first. Returns [{ pred, main, sub }]. */
B.placesSuggest = async function(key, text, near){
  const P = await places(key);
  if (!token) token = new P.AutocompleteSessionToken();
  const req = { input: text, sessionToken: token, includedRegionCodes: ['us'], language: 'en-US' };
  if (near) { req.locationBias = { center: { lat: near.lat, lng: near.lon }, radius: 50000 }; req.origin = { lat: near.lat, lng: near.lon }; }
  const { suggestions } = await P.AutocompleteSuggestion.fetchAutocompleteSuggestions(req);
  return (suggestions || []).map(s => s.placePrediction).filter(Boolean).slice(0, 5).map(p => ({
    pred: p, main: p.mainText ? p.mainText.text : p.text.text, sub: p.secondaryText ? p.secondaryText.text : '',
    miles: p.distanceMeters != null ? p.distanceMeters / 1609.34 : null,
  }));
};
/* Full details for a picked suggestion. Ends the session, so Google bills it as one search. */
B.placesDetails = async function(sugg){
  const place = sugg.pred.toPlace();
  await place.fetchFields({ fields: ['displayName', 'formattedAddress', 'location', 'types', 'addressComponents', 'websiteURI', 'nationalPhoneNumber'] });
  token = null;
  const comps = place.addressComponents || [];
  const town = townOf(comps), st = stateOf(comps);
  return {
    name: place.displayName || sugg.main, address: place.formattedAddress || '',
    town: st && st !== 'FL' && town ? town + ', ' + st : town,
    lat: +place.location.lat().toFixed(5), lon: +place.location.lng().toFixed(5),
    types: place.types || [], web: place.websiteURI || '', phone: place.nationalPhoneNumber || '',
  };
};

/* Wire a text input to a suggestion list.
   opts: { input, list, key, near, onPick(details), onError(msg) } */
B.placeSearch = function(opts){
  const { input, list } = opts;
  if (!opts.key){ list.innerHTML = ''; return; }
  let timer = null, seq = 0, dead = false, warned = false;
  const clear = () => { list.innerHTML = ''; };
  input.setAttribute('autocomplete', 'off');
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 3 || dead){ seq++; clear(); return; }
    timer = setTimeout(async () => {
      const my = ++seq;
      try {
        const xs = await B.placesSuggest(opts.key, q, opts.near);
        if (my !== seq) return;
        list.innerHTML = xs.map((x, i) => '<button type="button" data-i="'+i+'"><span><b>'+B.esc(x.main)+'</b><small>'+B.esc(x.sub)+'</small></span>'+
          (x.miles != null ? '<em>'+(x.miles < 10 ? x.miles.toFixed(1) : Math.round(x.miles))+' mi</em>' : '')+'</button>').join('');
        list.querySelectorAll('button').forEach(b => b.onclick = async () => {
          seq++; list.innerHTML = '<div class="sugwait">Getting the details…</div>';
          try { const d = await B.placesDetails(xs[+b.dataset.i]); clear(); opts.onPick(d); }
          catch(e){ clear(); if (opts.onError) opts.onError('Couldn\'t get that place. Set it on the map instead.'); console.warn('Places details:', e); }
        });
      } catch(e){
        if (my !== seq) return;
        clear();
        // Google refusing the key won't fix itself, so stop asking. A dropped signal might: try again on the next letter, but say so once.
        const refused = /PERMISSION_DENIED|API_KEY|not authorized|are blocked|has not been used|disabled/i.test(String(e && (e.message || e)) + ' ' + (e && e.code || ''));
        if (refused) dead = true;
        if (opts.onError && (refused || !warned)) opts.onError(refused ? 'Place search isn\'t available right now. You can still set it on the map.' : 'Place search needs a signal. You can still set it on the map.');
        warned = true;
        console.warn('Places search:', e);
      }
    }, 280);
  });
};
})();
