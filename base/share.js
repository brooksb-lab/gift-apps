// Shared base: share a planned outing or round with friends.
// One tap opens the iPhone share sheet with a Google Maps pin (in the message text) and a
// one-page PDF of the plan: the place, the day and time, the weather and a directions link.
// The PDF is drawn on a canvas in the app's own light colors and fonts, then wrapped in a
// tiny hand-written PDF with tappable links. No library, nothing leaves the phone but the share.
//
// Use: const sh = B.share.plan({...}) when a plan card opens; sh.share() straight from the tap.
// iOS only opens the share sheet inside a tap, so the PDF is made ahead, while the card is open.
(function(){
const B = window.Base = window.Base || {};
const W = 396, H = 612, S = 3; // half letter in points; drawn at 3x for a sharp page on a phone

/* ---------- the app's light colors, whatever mode the phone is in ---------- */
// Reads the custom properties of top-level :root rules (the dark ones sit inside @media), last one wins.
function lightTokens(){
  const want = ['--bg','--card','--ink','--muted','--line','--pri','--pri-tint','--accent','--accent-ink','--btn','--btn-ink','--plus','--plus-ink','--font-display','--font-ui'];
  const out = {};
  for (const sh of Array.from(document.styleSheets)){
    let rules; try { rules = sh.cssRules; } catch(e){ continue; }
    for (const r of Array.from(rules || [])){
      if (!r.style || !r.selectorText || !/(^|,)\s*:root\s*($|,)/.test(r.selectorText)) continue;
      for (const k of want){ const v = r.style.getPropertyValue(k).trim(); if (v) out[k] = v; }
    }
  }
  return out;
}

/* ---------- drawing helpers ---------- */
function rr(ctx, x, y, w, h, r){
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function wrap(ctx, text, maxW, maxLines){
  const words = String(text).split(/\s+/).filter(Boolean), lines = [];
  let cur = '';
  for (const w of words){
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (maxLines && lines.length > maxLines){
    const keep = lines.slice(0, maxLines); let last = keep[maxLines - 1];
    while (last.length && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
    keep[maxLines - 1] = last.replace(/[\s,.;:]+$/, '') + '…'; return keep;
  }
  return lines;
}
const loadImg = src => new Promise(res => { if (!src) return res(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
const fmtTime = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return ((h % 12) || 12) + ':' + String(m).padStart(2, '0') + ' ' + (h < 12 ? 'AM' : 'PM'); };
B.fmtTime = fmtTime;

/* ---------- the page ---------- */
// o: { app, kind, icon, place, area, date, time, note, lat, lon, query, w (B.weather.forDay), hour (the nearest hour of B.weather.hours, or null), extra(w, hour) => [label, value] }
async function draw(o){
  const T = lightTokens(), col = (k, d) => T[k] || d;
  const ink = col('--ink', '#1D2B29'), muted = col('--muted', '#5E6A66'), line = col('--line', '#E3DDCF'), bg = col('--bg', '#F6F3EA'), card = col('--card', '#FBFAF6');
  const pri = col('--pri', '#0F4A45'), tint = col('--pri-tint', '#E6EDE4'), accent = col('--accent-ink', col('--accent', '#8E5212'));
  const btn = col('--btn', col('--plus', pri)), btnInk = col('--btn-ink', col('--plus-ink', '#fff'));
  const disp = col('--font-display', 'Georgia, serif'), ui = col('--font-ui', 'system-ui, sans-serif');
  try { await Promise.race([Promise.all(['600 30px ' + disp, '700 13px ' + ui, '500 13px ' + ui].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 1500))]); } catch(e){}
  const icon = await loadImg(o.icon);

  const cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S;
  const c = cv.getContext('2d'); c.scale(S, S); c.textBaseline = 'alphabetic';
  const M = 30, CW = W - M * 2, links = [];
  c.fillStyle = bg; c.fillRect(0, 0, W, H);

  // header: the app's icon and name, and what this page is
  let y = M;
  if (icon){ c.save(); rr(c, M, y, 26, 26, 6.5); c.clip(); c.drawImage(icon, M, y, 26, 26); c.restore(); }
  c.fillStyle = ink; c.font = '600 15px ' + disp; c.fillText(o.app, M + (icon ? 34 : 0), y + 18);
  c.fillStyle = muted; c.font = '500 11px ' + ui; c.textAlign = 'right'; c.fillText(o.kind, W - M, y + 17); c.textAlign = 'left';
  y += 40; c.fillStyle = line; c.fillRect(M, y, CW, 1);

  // the day and time, then the place
  y += 30;
  const day = B.parse(o.date).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  c.fillStyle = accent; c.font = '700 12px ' + ui;
  const kick = (day + (o.time ? '  ·  ' + fmtTime(o.time) : '')).toUpperCase();
  try { c.letterSpacing = '1px'; } catch(e){}
  c.fillText(kick, M, y);
  try { c.letterSpacing = '0px'; } catch(e){}
  y += 12;
  c.fillStyle = ink; c.font = '600 31px ' + disp;
  for (const l of wrap(c, o.place, CW, 3)){ y += 36; c.fillText(l, M, y); }
  if (o.area){ y += 22; c.fillStyle = muted; c.font = '500 14px ' + ui; c.fillText(wrap(c, o.area, CW, 1)[0], M, y); }
  if (o.note){
    y += 20; c.fillStyle = ink; c.font = '400 14px ' + ui;
    for (const l of wrap(c, o.note, CW, 3)){ y += 20; c.fillText(l, M, y); }
  }

  // weather card
  y += 24;
  const w = o.w || {}, fc = w.fc, hr = o.hour;
  const rows = [];
  if (hr) rows.push(['At ' + fmtTime(o.time).replace(':00', ''), hr.t + '°' + (fc && hr.label === fc.label ? '' : ', ' + hr.label.toLowerCase()) + ', wind ' + hr.wind + ' mph' + (hr.dir != null ? ' ' + B.weather.compass(hr.dir) : '') + (hr.pop != null ? ', rain ' + hr.pop + '%' : '')]);
  if (fc){ rows.push(['Rain', (fc.pop == null ? '?' : fc.pop) + '%']); rows.push(['Wind', fc.wind + ' mph' + (fc.dir != null ? ' ' + B.weather.compass(fc.dir) : '') + (fc.gust > fc.wind + 5 ? ', gusts ' + fc.gust : '')]); }
  if (w.sun) rows.push(['Sun', 'Up ' + w.sun.rise + ', down ' + w.sun.set]);
  const ex = o.extra ? o.extra(w, hr) : ''; if (ex) rows.push(ex);
  const noFc = !fc ? (w.tooFar ? 'The forecast shows up about two weeks before.' : w.offline ? 'No forecast yet. Check again closer to the day.' : '') : '';
  c.font = '500 13px ' + ui;
  const vals = rows.map(([, v]) => wrap(c, v, CW - 112, 2));
  const top = fc ? 58 : noFc ? 40 : 14, ch = top + vals.reduce((n, l) => n + 22 + (l.length - 1) * 17, 0) + 10;
  c.fillStyle = card; rr(c, M, y, CW, ch, 16); c.fill(); c.strokeStyle = line; c.lineWidth = 1; c.stroke();
  let cy = y;
  if (fc){
    c.fillStyle = ink; c.font = '600 34px ' + disp; c.fillText(fc.hi + '°', M + 16, cy + 44);
    const tw = c.measureText(fc.hi + '°').width;
    c.font = '600 14px ' + ui; c.fillText(fc.label, M + 26 + tw, cy + 30);
    c.fillStyle = muted; c.font = '500 12px ' + ui; c.fillText('Low ' + fc.lo + '°', M + 26 + tw, cy + 46);
    c.textAlign = 'right'; c.fillText('Weather', W - M - 16, cy + 26); c.textAlign = 'left';
  } else if (noFc){ c.fillStyle = muted; c.font = '500 13px ' + ui; c.fillText(noFc, M + 16, cy + 26); }
  cy += top;
  rows.forEach(([k], i) => {
    c.fillStyle = muted; c.font = '600 12px ' + ui; c.fillText(k, M + 16, cy + 14);
    c.fillStyle = ink; c.font = '500 13px ' + ui; vals[i].forEach((l, j) => c.fillText(l, M + 96, cy + 14 + j * 17));
    cy += 22 + (vals[i].length - 1) * 17;
  });
  y += ch;

  // getting there: two tappable buttons
  if (o.lat != null){
    y += 22;
    c.fillStyle = muted; c.font = '600 12px ' + ui; c.fillText('Getting there', M, y);
    y += 12;
    const q = o.query || (o.lat.toFixed(5) + ',' + o.lon.toFixed(5));
    const pin = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
    const dir = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(q);
    const bw = (CW - 10) / 2, bh = 42;
    c.fillStyle = btn; rr(c, M, y, bw, bh, 13); c.fill();
    c.fillStyle = btnInk; c.font = '700 14px ' + ui; c.textAlign = 'center'; c.fillText('Open the map', M + bw / 2, y + 26);
    c.fillStyle = tint; rr(c, M + bw + 10, y, bw, bh, 13); c.fill();
    c.fillStyle = pri; c.fillText('Directions', M + bw + 10 + bw / 2, y + 26); c.textAlign = 'left';
    links.push([M, y, bw, bh, pin], [M + bw + 10, y, bw, bh, dir]);
    y += bh + 16;
    c.fillStyle = muted; c.font = '500 11px ' + ui;
    c.fillText(o.lat.toFixed(5) + ', ' + o.lon.toFixed(5) + '  ·  Google Maps', M, y);
  }

  // footer
  c.fillStyle = muted; c.font = '500 10px ' + ui; c.textAlign = 'center';
  c.fillText('Sent from ' + o.app, W / 2, H - 22); c.textAlign = 'left';

  const jpg = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.88));
  return { jpg: new Uint8Array(await jpg.arrayBuffer()), links };
}

/* ---------- a one-page PDF around the picture ---------- */
const pdfStr = s => '(' + String(s).replace(/[\\()]/g, m => '\\' + m).replace(/[^\x20-\x7e]/g, '') + ')';
const pdfText = s => { let h = 'FEFF'; for (const ch of String(s)) { const u = ch.codePointAt(0); if (u > 0xffff){ const v = u - 0x10000; h += (0xd800 + (v >> 10)).toString(16).padStart(4, '0') + (0xdc00 + (v & 0x3ff)).toString(16).padStart(4, '0'); } else h += u.toString(16).padStart(4, '0'); } return '<' + h.toUpperCase() + '>'; };
function pdf(jpg, links, title){
  const enc = new TextEncoder(), parts = [], offs = [];
  let len = 0; const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; put(n + ' 0 obj\n'); if (Array.isArray(body)) body.forEach(put); else put(body); put('\nendobj\n'); };
  const pw = W * S, ph = H * S, content = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q';
  const annIds = links.map((_, i) => 7 + i);
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R' + (annIds.length ? ' /Annots [' + annIds.map(i => i + ' 0 R').join(' ') + ']' : '') + ' >>');
  obj(4, '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
  obj(5, ['<< /Type /XObject /Subtype /Image /Width ' + pw + ' /Height ' + ph + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n', jpg, '\nendstream']);
  obj(6, '<< /Title ' + pdfText(title) + ' /Creator ' + pdfStr('gift-apps') + ' >>');
  links.forEach(([x, y, w, h, url], i) => obj(7 + i, '<< /Type /Annot /Subtype /Link /Rect [' + [x, H - y - h, x + w, H - y].map(n => n.toFixed(1)).join(' ') + '] /Border [0 0 0] /A << /S /URI /URI ' + pdfStr(url) + ' >> >>'));
  const n = 7 + links.length, xref = len;
  let x = 'xref\n0 ' + n + '\n0000000000 65535 f \n';
  for (let i = 1; i < n; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
  put(x + 'trailer\n<< /Size ' + n + ' /Root 1 0 R /Info 6 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(parts, { type: 'application/pdf' });
}

/* ---------- the share ---------- */
const clean = s => String(s).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
B.share = {
  // Starts making the PDF now. Returns { ready, share(), pin() }. Call share() and pin() straight from a tap.
  plan(o){
    const when = B.fmtDay(o.date) + (o.time ? ', ' + fmtTime(o.time) : '');
    const q = o.lat != null ? (o.query || (o.lat.toFixed(5) + ',' + o.lon.toFixed(5))) : '';
    const url = q ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) : '';
    const text = when + ': ' + o.place + (url ? '\n' + url : '');
    const name = clean(o.place + ', ' + B.fmtDay(o.date).replace(',', '')) + '.pdf';
    let file = null;
    const ready = (async () => {
      let w = o.w, hour = null;
      try {
        if (!w && o.lat != null) w = await B.weather.forDay(o.lat, o.lon, o.date);
        if (o.time && o.lat != null){ const hs = await B.weather.hours(o.lat, o.lon, o.date); const h = Math.min(23, +o.time.slice(0, 2) + (+o.time.slice(3, 5) >= 30 ? 1 : 0)); hour = hs ? hs.find(x => x.h === h) || null : null; }
      } catch(e){}
      // If the icon can't be used (a canvas that drew it can't be saved), draw the page without it.
      const { jpg, links } = await draw({ ...o, w: w || {}, hour }).catch(() => draw({ ...o, w: w || {}, hour, icon: null }));
      file = new File([pdf(jpg, links, o.app + ': ' + o.place + ', ' + when)], name, { type: 'application/pdf' });
      return file;
    })().catch(e => { console.warn('plan pdf', e); return null; });
    const fallback = () => {
      if (file) B.download(file);
      const done = () => B.toast(file ? 'PDF saved, map link copied' : 'Map link copied');
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, done); else done();
    };
    return {
      ready, text, url,
      share(){
        if (!file){ B.toast('Getting the plan ready. Try again in a moment.'); return; }
        if (navigator.canShare && navigator.canShare({ files: [file] })){
          navigator.share({ files: [file], text }).catch(e => { if (!e || e.name !== 'AbortError') fallback(); });
        } else if (navigator.share){
          navigator.share({ text: when + ': ' + o.place, url: url || undefined }).catch(e => { if (!e || e.name !== 'AbortError') fallback(); });
          if (file) B.download(file);
        } else fallback();
      },
      // Just the map pin: iMessage shows it as a map preview.
      pin(){
        if (!url) return;
        if (navigator.share) navigator.share({ text: o.place, url }).catch(e => { if (!e || e.name !== 'AbortError') fallback(); });
        else fallback();
      },
    };
  },
};
})();
