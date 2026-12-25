// Chains: the icon set, split-flap digits, and the scoreboard along the top with its drive-time ruler.
(function(){
const B = window.Base, { $, $$, clamp: cl, lerp } = B;
const bold = d => '<svg class="ic" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
const H = 'fill="#DB6538" stroke="none"', F = 'fill="currentColor" stroke="none"';
const IC = {
  Courses:bold('<path d="M6 2.8h14v3.6H6z" '+F+'/><path d="M7.6 7l4 8M18.4 7l-4 8M13 7v18" stroke-width="1.8"/><path d="M4.6 15.2h16.8v5.6H4.6z"/><ellipse cx="8" cy="11" rx="4.6" ry="1.9" '+H+' transform="rotate(-10 8 11)"/>'),
  Events:bold('<path d="M6 2v23"/><path d="M6 4h14l-4 4.6 4 4.6H6z" fill="currentColor"/><circle cx="11" cy="8.6" r="2" '+H+'/>'),
  Career:bold('<path d="M3 24V15h5.6v9zM17.4 24v-6.6H23V24z" '+F+'/><path d="M10.2 24V9h5.6v15z" '+F+'/><circle cx="13" cy="4.6" r="2.6" '+H+'/>'),
  Bag:bold('<circle cx="13" cy="13" r="10"/><circle cx="13" cy="13" r="5.6" stroke-width="1.8"/><circle cx="13" cy="13" r="2" '+H+'/>'),
  Score:bold('<path d="M4 3h18v20H4zM4 13h18M13 3v20"/><circle cx="17.5" cy="8" r="2.2" '+H+'/>'),
  Disc:bold('<ellipse cx="13" cy="12" rx="10.6" ry="5.4"/><path d="M2.4 12v2.6c0 3 4.7 5.4 10.6 5.4s10.6-2.4 10.6-5.4V12"/><ellipse cx="13" cy="12" rx="5" ry="2.2" '+H+'/>'),
  Place:bold('<path d="M13 24S4.6 16.4 4.6 10a8.4 8.4 0 0 1 16.8 0c0 6.4-8.4 14-8.4 14z"/><circle cx="13" cy="10" r="3" '+H+'/>'),
  Wind:bold('<path d="M2 9h13a3.4 3.4 0 1 0-3.2-4.6M2 14h18a3.4 3.4 0 1 1-3.2 4.6"/><circle cx="5" cy="19.6" r="1.9" '+H+'/>'),
  Food:bold('<path d="M7 2v7a3 3 0 0 0 3 3v12M4 2v7a3 3 0 0 0 3 3M10 2v6M19 24V3c-4 2-5 7-4.4 12H19"/>'),
  Shop:bold('<path d="M3 9l2.4-6h15.2L23 9v3H3zM5 12v12h16V12"/><path d="M10 24v-7h6v7" stroke="#DB6538"/>'),
  Stay:bold('<path d="M2.6 5v17M2.6 17.6h20.8V22M23.4 17.6V14a4 4 0 0 0-4-4H11v7.6"/><circle cx="6.8" cy="12.4" r="2" '+H+'/>'),
  Go:bold('<path d="M3 12.4 23 3l-9.4 20-2.4-8.2z" fill="currentColor"/>'),
  Plan:bold('<path d="M3.5 5.500h19v17.500h-19zM3.500 11h19M8.500 2.500v5M17.500 2.500v5"/><circle cx="13" cy="17" r="2.400" '+H+'/>'),
  Car:bold('<path d="M3 20v-6l3-7.500h14l3 7.500v6zM3 14h20M6 20v3M20 20v3"/><circle cx="7.500" cy="17" r="1.500" '+H+'/><circle cx="18.500" cy="17" r="1.500" '+H+'/>'),
  List:bold('<path d="M9 6h14M9 13h14M9 20h14"/><circle cx="4" cy="6" r="2" '+H+'/><circle cx="4" cy="13" r="2" '+H+'/><circle cx="4" cy="20" r="2" '+H+'/>'),
  Layers:bold('<path d="M13 3 2.500 9 13 15l10.500-6z"/><path d="M2.500 15 13 21l10.500-6" stroke="#DB6538"/>'),
  Star:bold('<path d="m13 2.800 3.200 6.600 7.200 1-5.200 5 1.300 7.200L13 19.200l-6.500 3.400 1.300-7.200-5.200-5 7.200-1z" fill="currentColor"/>'),
  Play:bold('<path d="M6 3.500v19L22 13z" fill="currentColor"/>'),
  Edit:bold('<path d="M4 22l1.200-5.600L17.600 4l4.400 4.400L9.600 20.800z"/><path d="M14.500 7l4.500 4.500" stroke="#DB6538"/>'),
  Trash:bold('<path d="M3 7h20M10 7V3h6v4M5.500 7l1.300 16h12.400l1.300-16"/>'),
  Phone:bold('<path d="M8 2.500h10v21H8zM11.500 20h3"/>'), Web:bold('<circle cx="13" cy="13" r="10"/><path d="M3 13h20M13 3c-6 6-6 14 0 20M13 3c6 6 6 14 0 20" stroke-width="1.800"/>'),
};

/* split-flap digits */
const flap = (n = 2) => '<span class="flap" data-v="">'+'<span class="fd" data-c=""><i class="t"><em></em></i><i class="b"><em></em></i></span>'.repeat(n)+'</span>';
function flip(el, val){
  const ds = [...el.querySelectorAll('.fd')], str = String(val).padStart(ds.length, ' ').slice(-ds.length); if (el.dataset.v === str) return; el.dataset.v = str; el.setAttribute('aria-label', String(val)); el.setAttribute('role', 'img');
  ds.forEach((d, i) => { const n = str[i], o = d.dataset.c || ' '; if (n === d.dataset.c) return; d.dataset.c = n; d.querySelectorAll('.ft,.fb').forEach(x => x.remove());
    const t = d.querySelector('.t em'), b = d.querySelector('.b em'); if (B.calm()){ t.textContent = b.textContent = n; return; }
    t.textContent = n; b.textContent = o; const f = document.createElement('i'), g = document.createElement('i'); f.className = 'ft'; g.className = 'b fb';
    const e1 = document.createElement('em'), e2 = document.createElement('em'); e1.textContent = o; e2.textContent = n; f.append(e1); g.append(e2);
    f.style.animationDelay = i * 40 + 'ms'; g.style.animationDelay = i * 40 + 170 + 'ms'; d.append(f, g);
    setTimeout(() => { if (d.dataset.c === n){ b.textContent = n; f.remove(); g.remove(); } }, 560 + i * 40); });
}

/* ---------- the board ---------- */
const el = $('#board'), tape = $('#tape'), wx = B.wx; let bar = null, onNow = null;
el.innerHTML = '<div class="brow"><svg class="compass off" id="compass" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width="2"/><g id="bneedle"><path d="M20 6l5 14h-10z" style="fill:var(--accent)"/><path d="M20 34l-5-14h10z" fill="currentColor" opacity=".25"/></g></svg>' +
  '<span id="bwind"></span><span class="mph">mph</span><span class="bt"><b>' + wx.navHTML + '</b><small class="bt2"></small></span>' + wx.nowHTML + '<span class="skyw"><span class="wxi"></span><b class="skydeg"></b></span></div><div class="hstrip"><i class="knob"></i></div>';
const LO = 10, HI = 120, PX = 7.4, tlab = m => m < 60 ? m + ' min' : Math.floor(m / 60) + ' hr' + (m % 60 ? ' ' + m % 60 : '');
$('#bwind').innerHTML = flap(2);
let val = 30, vs = null, d = null, onRange = () => {}, turn = 0;
const near5 = v => cl(Math.round(v / 5) * 5, LO, HI);
function paint(){
  const n = near5(val); tape.setAttribute('aria-valuenow', n); tape.setAttribute('aria-valuetext', tlab(n));
  const q = B.canvas(tape.firstElementChild); if (!q) return; const { c, w, h } = q;
  const ink = getComputedStyle(tape).color; c.textAlign = 'center'; c.font = '700 15px Barlow, sans-serif';
  for (let m = LO; m <= HI; m += 5){ const x = w / 2 + (m - val) * PX; if (x < -40 || x > w + 40) continue; const big = m % 15 === 0, k = 1 - Math.min(1, Math.abs(x - w / 2) / (w * .56));
    c.globalAlpha = .3 + .7 * k; c.fillStyle = ink; c.fillRect(x - 1.25, h - (big ? 22 : 12) - 8, 2.5, big ? 22 : 12); if (big) c.fillText(tlab(m), x, 22); }
  c.globalAlpha = 1; c.fillStyle = '#DB6538'; c.fillRect(w / 2 - 2, h - 36, 4, 34);
}
function set(v){ val = v; paint(); onRange(v); }
function snap(to, v){ if (vs) vs.stop(); vs = B.spring(val, to, set, { k: 170, c: 24, v }); }
tape.addEventListener('pointerdown', e => { if (vs) vs.stop(); d = { x: e.clientX, v: val, l: e.clientX, t: performance.now(), s: 0 }; try { tape.setPointerCapture(e.pointerId); } catch(_){} });
tape.addEventListener('pointermove', e => { if (!d) return; const n = performance.now(); d.s = lerp(d.s, (e.clientX - d.l) / Math.max(1, n - d.t) * 1000, .4); d.l = e.clientX; d.t = n;
  let v = d.v - (e.clientX - d.x) / PX; if (v < LO) v = LO - Math.pow(LO - v, .6); if (v > HI) v = HI + Math.pow(v - HI, .6); set(v); });
['pointerup', 'pointercancel'].forEach(t => tape.addEventListener(t, () => { if (!d) return; const s = performance.now() - d.t > 120 ? 0 : d.s; d = null; snap(near5(val - s / PX * .22)); }));
tape.addEventListener('keydown', e => { const k = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]; if (k){ e.preventDefault(); snap(near5(val + k)); } });
B.say = (text, o) => !bar || el.classList.contains('off') || B.tabs.current() !== 'mapview' || text.length > (o && o.run ? 26 : 40) ? false : bar.say(text, o);
// One hour of wind on the board. The needle takes the short way round.
function hourPaint(h, w, now){
  flip($('#bwind .flap'), w.none ? '–' : w.wind); $('#compass').classList.toggle('off', !!w.none);
  if (!w.none){ const to = w.dir + 180; turn += ((to - turn) % 360 + 540) % 360 - 180; $('#bneedle').style.transform = 'rotate(' + turn.toFixed(1) + 'deg)'; }
  const pl = wx.place, at = pl.home ? '' : (pl.name.length > 16 ? pl.name.slice(0, 15).trim() + '…' : pl.name) + ' · '; // a course card is open: its wind, by name
  el.querySelector('.bt2').textContent = at + (w.none ? 'No forecast' : now ? new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : wx.time(h));
}
$('#drivepill').onclick = () => DGB.drive(true); $('#drivex').onclick = () => DGB.drive(false);
addEventListener('resize', paint); if (B.onDark) B.onDark(() => requestAnimationFrame(paint)); if (document.fonts) document.fonts.ready.then(paint);

/* the orange disc flies from tab to tab */
const fly = $('#fly'); let bx = 0, fs = null;
const flyOld = (to, now) => {
  const a = bx; if (a === to) return; if (fs) fs.stop(); const at = (x, y, r, s) => fly.style.transform = 'translate('+x+'px,'+y+'px) rotate('+r+'deg) scale('+s+')';
  if (!a || now){ bx = to; at(to, 68, 0, 1); return; }
  const D = to - a; fs = B.spring(0, 100, (p, v) => { const k = p / 100, up = Math.sin(Math.PI * cl(k, 0, 1)); bx = a + D * k; at(bx, 68 - up * 56, cl(v * D / 2600, -28, 28), 1 + .5 * up); }, { k: 120, c: 17 });
};
B.dock.onShow = p => { fly.style.opacity = p === 'tabs' ? 1 : 0; };

window.DGB = { IC, flap, flip, tlab, paint, snap, range: () => val,
  onRange(f){ onRange = f; },
  start(home, now){ wx.start({ home, key: 'dg:wx' }); bar = wx.bar({ el, kind: 'wind', paint: hourPaint, onNow: now, label: w => w.wind + ' miles an hour from the ' + B.weather.compass(w.dir) + ', ' + w.temp + ' degrees' }); },
  hour: () => bar ? bar.hour() : wx.nowH(),
  drive(on){ document.body.classList.toggle('driving', on); $('#drivepill').setAttribute('aria-expanded', on); if (on) requestAnimationFrame(paint); },
  words(a, b){ $('#drivepill b').textContent = a; $('#drivepill span').textContent = b; $('#drivet').textContent = a + ', ' + b; },
  hide(on){ el.classList.toggle('off', on); if (bar) bar.close(); } };
})();
