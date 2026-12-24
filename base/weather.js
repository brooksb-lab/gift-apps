// Shared base: weather and light for a planned day.
// Forecast from Open-Meteo (free, no key), up to 15 days out.
// Sunrise and sunset are worked out on the phone for any date, so they show
// even months ahead and with no signal.
(function(){
const B = window.Base = window.Base || {};
const rad = Math.PI/180;

function sunUTC(date, lat, lon){
  const [y,m,d] = date.split('-').map(Number);
  const jd = Date.UTC(y, m-1, d, 12)/864e5 + 2440587.5;
  const n = Math.round(jd - 2451545.0);
  const Js = n - lon/360;
  const M = (357.5291 + 0.98560028*Js) % 360;
  const C = 1.9148*Math.sin(M*rad) + 0.02*Math.sin(2*M*rad) + 0.0003*Math.sin(3*M*rad);
  const L = (M + C + 180 + 102.9372) % 360;
  const Jt = 2451545.0 + Js + 0.0053*Math.sin(M*rad) - 0.0069*Math.sin(2*L*rad);
  const sd = Math.sin(L*rad)*Math.sin(23.4397*rad), cd = Math.cos(Math.asin(sd));
  const cw = (Math.sin(-0.833*rad) - Math.sin(lat*rad)*sd)/(Math.cos(lat*rad)*cd);
  if (cw < -1 || cw > 1) return null;
  const w = Math.acos(cw)/rad;
  const ms = J => (J - 2440587.5)*864e5;
  return { rise: ms(Jt - w/360), set: ms(Jt + w/360) };
}

function guessTz(lat, lon){
  if (lat > 24 && lat < 50 && lon < -66 && lon > -125){
    if (lon > -87.5) return 'America/New_York';
    if (lon > -101.5) return 'America/Chicago';
    if (lon > -114.5) return 'America/Denver';
    return 'America/Los_Angeles';
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
const cacheGet = k => { try { return JSON.parse(localStorage.getItem('wx:'+k)); } catch(e){ return null; } };
const cacheSet = (k, v) => { try { localStorage.setItem('wx:'+k, JSON.stringify(v)); } catch(e){} };
const keyFor = (lat, lon) => lat.toFixed(2)+','+lon.toFixed(2);

async function getJSON(url, ms){
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms || 8000);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); }
  finally { clearTimeout(t); }
}

const LABELS = [[0,'Clear'],[1,'Mostly clear'],[2,'Partly cloudy'],[3,'Overcast'],[45,'Fog'],[48,'Fog'],
  [51,'Light drizzle'],[53,'Drizzle'],[55,'Drizzle'],[56,'Freezing drizzle'],[57,'Freezing drizzle'],
  [61,'Light rain'],[63,'Rain'],[65,'Heavy rain'],[66,'Freezing rain'],[67,'Freezing rain'],
  [71,'Light snow'],[73,'Snow'],[75,'Heavy snow'],[77,'Snow'],[80,'Showers'],[81,'Showers'],[82,'Heavy showers'],
  [85,'Snow showers'],[86,'Snow showers'],[95,'Thunderstorms'],[96,'Thunderstorms'],[99,'Thunderstorms']];
const label = c => (LABELS.find(x => x[0] === c) || [0,''])[1];

async function timezone(lat, lon){
  const k = 'tz:'+keyFor(lat, lon);
  const hit = cacheGet(k); if (hit) return hit;
  try {
    const j = await getJSON('https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&timezone=auto&forecast_days=1&daily=sunrise', 6000);
    if (j && j.timezone){ cacheSet(k, j.timezone); return j.timezone; }
  } catch(e){}
  return guessTz(lat, lon);
}

B.weather = {
  // Sunrise and sunset for any day and place, as times in ms. Null where the sun doesn't rise or set.
  sun: sunUTC,
  // The place's time zone name (cached), for hours like sunrise in local time.
  tz: timezone,
  async forDay(lat, lon, date){
    const out = { date, sun: null, fc: null, tooFar: false, past: false, offline: false };
    const days = Math.round((B.parse(date) - B.parse(B.today()))/864e5);
    out.past = days < 0; out.tooFar = days > 15;
    const tz = await timezone(lat, lon);
    const s = sunUTC(date, lat, lon);
    if (s){
      const f = ms => new Date(ms).toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit', timeZone: tz });
      out.sun = { rise: f(s.rise), set: f(s.set), amEnd: f(s.rise + 36e5), pmStart: f(s.set - 36e5) };
    }
    if (out.past || out.tooFar) return out;
    const k = 'fc:'+keyFor(lat, lon)+':'+date;
    const hit = cacheGet(k);
    if (hit && Date.now() - hit.at < 3*36e5){ out.fc = hit.fc; return out; }
    try {
      const j = await getJSON('https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+
        '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant'+
        '&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&start_date='+date+'&end_date='+date);
      const d = j && j.daily;
      if (d && d.time && d.time.length){
        out.fc = { label: label(d.weather_code[0]), code: d.weather_code[0], hi: Math.round(d.temperature_2m_max[0]), lo: Math.round(d.temperature_2m_min[0]),
          pop: d.precipitation_probability_max[0], wind: Math.round(d.wind_speed_10m_max[0]), gust: Math.round(d.wind_gusts_10m_max[0]),
          dir: d.wind_direction_10m_dominant ? d.wind_direction_10m_dominant[0] : null };
        cacheSet(k, { at: Date.now(), fc: out.fc });
      }
    } catch(e){
      if (hit) out.fc = hit.fc; else out.offline = true;
    }
    return out;
  },
  // Hour by hour for one day, local time: [{ h, t, wind, gust, dir, pop, code }]. null if offline or too far out.
  async hours(lat, lon, date){
    const days = Math.round((B.parse(date) - B.parse(B.today()))/864e5);
    if (days < 0 || days > 15) return null;
    const k = 'hr:'+keyFor(lat, lon)+':'+date;
    const hit = cacheGet(k);
    if (hit && Date.now() - hit.at < 3*36e5) return hit.hours;
    try {
      const j = await getJSON('https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+
        '&hourly=temperature_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation_probability,weather_code'+
        '&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&start_date='+date+'&end_date='+date);
      const H = j && j.hourly;
      if (!H || !H.time) return hit ? hit.hours : null;
      const hours = H.time.map((t, i) => ({ h: +t.slice(11, 13), t: Math.round(H.temperature_2m[i]), wind: Math.round(H.wind_speed_10m[i]),
        gust: Math.round(H.wind_gusts_10m[i]), dir: H.wind_direction_10m[i], pop: H.precipitation_probability[i], code: H.weather_code[i], label: label(H.weather_code[i]) }));
      cacheSet(k, { at: Date.now(), hours });
      return hours;
    } catch(e){ return hit ? hit.hours : null; }
  },
  compass(deg){ return deg == null ? '' : ['N','NE','E','SE','S','SW','W','NW'][Math.round(((deg % 360) + 360) % 360 / 45) % 8]; },
  // A ready-made block for a card. extra(w) can add an app-specific line.
  html(w, extra){
    let h = '<div class="wx">';
    if (w.fc){
      h += '<div class="wx-top"><span class="wx-temp">'+w.fc.hi+'°<small> / '+w.fc.lo+'°</small></span><span class="wx-lbl">'+B.esc(w.fc.label)+'</span></div>'+
        '<div class="wx-row"><span>Rain '+(w.fc.pop == null ? '?' : w.fc.pop)+'%</span><span>Wind '+w.fc.wind+' mph'+(w.fc.gust > w.fc.wind + 5 ? ', gusts '+w.fc.gust : '')+'</span></div>';
    } else if (w.tooFar){
      h += '<div class="wx-note">The forecast shows up about two weeks before.</div>';
    } else if (w.offline){
      h += '<div class="wx-note">No signal for the forecast right now.</div>';
    }
    if (w.sun && !w.past) h += '<div class="wx-row"><span>Sunrise '+w.sun.rise+'</span><span>Sunset '+w.sun.set+'</span></div>';
    if (extra) h += extra(w) || '';
    return h + '</div>';
  },
};
})();
