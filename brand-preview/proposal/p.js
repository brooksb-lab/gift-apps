// Proposal page: one native-feeling system per app, the chat edit flow, and the 3D games.
(function(){
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const spring = (a, b, cb, { k = 320, c = 26, done } = {}) => { let x = a, v = 0, last = 0, dead = false;
  if (calm){ cb(b); done && done(); return { stop(){} }; }
  const f = n => { if (dead) return; let dt = last ? Math.min(.04, (n - last) / 1000) : .016; last = n;
    for (; dt > 0; dt -= .004){ const h = Math.min(dt, .004); v += (k * (b - x) - c * v) * h; x += v * h; }
    if (Math.abs(b - x) < .2 && Math.abs(v) < 5){ cb(b); done && done(); return; } cb(x); requestAnimationFrame(f); };
  requestAnimationFrame(f); return { stop(){ dead = true; } }; };

/* ---------- icons: one 24 grid, 1.7 stroke, round ends. Shapes marked f fill in when selected; a marks the accent dot ---------- */
const ic = (d, cls = '') => '<svg class="ic ' + cls + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const IC = {
  marsh: {
    Map: '<path class="f" d="M12 16.4S6.6 11.7 6.6 7.9a5.4 5.4 0 0 1 10.8 0c0 3.8-5.4 8.5-5.4 8.5z"/><path d="M3 20.2q2.25-1.7 4.5 0t4.5 0 4.5 0 4.5 0"/><circle class="a" cx="12" cy="7.9" r="1.9"/>',
    Birds: '<path class="f" d="M4 19c2.3-4.4 5.1-6.4 8.2-7.3 2.1-.7 1.8-2.3 1.1-3.9C12.4 5.4 14 3.8 16 4c1.4.2 2.2.9 2.5 1.8l4.4 1.2-4.6.6c-1.4.5-1.4 1.6-1 3 .7 3.2-.9 5.6-4.4 6.5-3 .7-5.8.5-8.9 1.9z"/><path d="M9.4 22l.7-5M12.6 22l-.3-5.4"/><circle class="a" cx="16.2" cy="6.1" r="1"/>',
    Calendar: '<path d="M3 17h18M6.6 17a5.4 5.4 0 0 1 10.8 0M12 7.8V5M5.8 10.4 4 8.8M18.2 10.4 20 8.8M7 21h10"/><path class="f" d="M9.2 17a2.8 2.8 0 0 1 5.6 0z"/>',
    Goals: '<circle class="f" cx="12" cy="9.4" r="6.4"/><path d="M8 14.6 6.4 21.6l5.6-3 5.6 3-1.6-7"/><circle class="a" cx="12" cy="9.4" r="2.4"/>',
    Plus: '<path d="M12 5v14M5 12h14"/>',
    Camera: '<path d="M3.5 8h4l1.8-3h5.4l1.8 3h4v11.5h-17z"/><circle cx="12" cy="13.6" r="3.7"/><circle class="a" cx="12" cy="13.6" r="1.4"/>',
    Nest: '<path d="M3 12.6c.9 5.2 4.4 7.6 9 7.6s8.1-2.4 9-7.6M3 12.6q9 3.6 18 0"/><ellipse cx="9.6" cy="9.6" rx="2.1" ry="2.8"/><ellipse class="a" cx="14.4" cy="9.6" rx="2.1" ry="2.8"/>',
    Plan: '<path d="M4 5.5h16v15H4zM4 10h16M8.5 3v4M15.5 3v4"/><circle class="a" cx="12" cy="15.2" r="1.8"/>',
    Go: '<path d="M3 11.4 21 3l-8.4 18-2.2-7.4z"/>',
    Sun: '<circle cx="12" cy="12" r="4.4"/><path d="M12 2.6v2.4M12 19v2.4M2.6 12H5M19 12h2.4M5.4 5.4l1.7 1.7M16.9 16.9l1.7 1.7M18.6 5.4l-1.7 1.7M7.1 16.9l-1.7 1.7"/><circle class="a" cx="12" cy="12" r="1.9"/>',
    Layers: '<path d="M12 3 2.8 8.3 12 13.6l9.2-5.3z"/><path d="M2.8 13.2 12 18.5l9.2-5.3"/>',
    Chat: '<path d="M4 5.5h16v11H9.5L5 20.2V16.5H4z"/><circle class="a" cx="9" cy="11" r="1.1"/><circle class="a" cx="12" cy="11" r="1.1"/><circle class="a" cx="15" cy="11" r="1.1"/>',
  },
  chains: {
    Courses: '<path class="f" d="M5.4 2.8h13.2v3.2H5.4z"/><path d="M7 6.2l3.4 7.2M17 6.2l-3.4 7.2M12 6.2v15.6"/><path d="M4.2 13.6h15.6v5H4.2z"/><ellipse class="a" cx="7.6" cy="10" rx="3.6" ry="1.5" transform="rotate(-10 7.6 10)"/>',
    Events: '<path d="M6 2.5v19"/><path class="f" d="M6 4h12.5l-3.6 4.2 3.6 4.2H6z"/><circle class="a" cx="10.6" cy="8.2" r="1.7"/>',
    Career: '<path class="f" d="M3 21v-7.6h4.6V21zM16.4 21v-5.6H21V21zM9.7 21V8.6h4.6V21z"/><circle class="a" cx="12" cy="4.4" r="2"/>',
    Bag: '<circle class="f" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle class="a" cx="12" cy="12" r="1.8"/>',
    Plus: '<path d="M12 5v14M5 12h14"/>',
    Score: '<path d="M4 3h16v18H4zM4 12h16M12 3v18"/><circle class="a" cx="16" cy="7.5" r="1.8"/>',
    Disc: '<ellipse cx="12" cy="11" rx="9.4" ry="4.8"/><path d="M2.6 11v2.3c0 2.7 4.2 4.8 9.4 4.8s9.4-2.1 9.4-4.8V11"/><ellipse class="a" cx="12" cy="11" rx="4.4" ry="1.9"/>',
    Place: '<path d="M12 21.4S4.6 14.8 4.6 9.2a7.4 7.4 0 0 1 14.8 0c0 5.6-7.4 12.2-7.4 12.2z"/><circle class="a" cx="12" cy="9.2" r="2.6"/>',
    Plan: '<path d="M4 5.5h16v15H4zM4 10h16M8.5 3v4M15.5 3v4"/><circle class="a" cx="12" cy="15.2" r="1.8"/>',
    Go: '<path d="M3 11.4 21 3l-8.4 18-2.2-7.4z"/>',
    Wind: '<path d="M2 8.4h11.4a3 3 0 1 0-2.8-4M2 12.8h16a3 3 0 1 1-2.8 4M2 17h6"/><circle class="a" cx="20.2" cy="8.6" r="1.4"/>',
    Layers: '<path d="M12 3 2.8 8.3 12 13.6l9.2-5.3z"/><path d="M2.8 13.2 12 18.5l9.2-5.3"/>',
    Chat: '<path d="M4 5.5h16v11H9.5L5 20.2V16.5H4z"/><circle class="a" cx="9" cy="11" r="1.1"/><circle class="a" cx="12" cy="11" r="1.1"/><circle class="a" cx="15" cy="11" r="1.1"/>',
  },
};

/* ---------- the two apps ---------- */
const APPS = {
  marsh: {
    vars: { '--bg': '#F6F3EA', '--card': '#FBFAF6', '--tx': '#1D2B29', '--mute': '#6B7672', '--soft': '#ECE7DA', '--line2': '#E3DDCF', '--acc': '#D4683F', '--acc2': '#C9822B', '--sel': '#0F4A45', '--glass': '#FBF8F1b8',
      '--ui': 'Figtree,system-ui,sans-serif', '--disp': '400 30px/1.08 Gloock,serif', '--disp-s': '400 19px/1.15 Gloock,serif', '--disp-l': '400 38px/1.05 Gloock,serif', '--disp-xl': '400 64px/1 Gloock,serif' },
    tabs: [['Map', 'Map'], ['Birds', 'Birds'], ['Calendar', 'Calendar'], ['Goals', 'Goals']],
    chip: ['Sun', 'Golden light at 4:32', 'Sunset 5:32 · in season: 14 spots'],
    pins: [[30, 30, 'Green Cay'], [62, 22, 'Wakodahatchee'], [44, 52, 'Snook Islands', 1], [70, 62, 'Loxahatchee'], [22, 70, 'Peaceful Waters', 1], [55, 80, 'Grassy Waters']],
    menu: [['Nest', 'Add a place'], ['Plan', 'Plan an outing'], ['Camera', 'Identify a bird'], ['Birds', 'Log a sighting']],
    sheet: () => '<div class="ttl">Green Cay Wetlands</div><div class="meta">Boynton Beach · 11 min · in season now</div>' +
      '<div class="chips"><span>Roseate spoonbill</span><span>Purple gallinule</span><span>Least bittern</span><span>Wood stork</span></div>' +
      '<div class="acts"><button class="btn">' + ic(IC.marsh.Go) + 'Directions</button><button class="btn pri">Log a sighting</button></div>' +
      '<div class="lab">Best months</div><div class="mon">' + Array.from({ length: 12 }, (_, i) => '<i class="' + ([0, 1, 2, 3, 10, 11].includes(i) ? 'g' : '') + (i === 11 ? ' n' : '') + '"></i>').join('') + '</div><div class="mol">' + 'JFMAMJJASOND'.split('').map(x => '<span>' + x + '</span>').join('') + '</div>' +
      '<div class="rowl">' + ic(IC.marsh.Sun) + '<span>Golden light</span><em>4:32 to 5:32</em></div><div class="rowl">' + ic(IC.marsh.Plan) + '<span>Plan an outing</span><em>Sat is clear</em></div>' +
      '<button class="ask">' + ic(IC.marsh.Chat) + 'Something wrong here? Ask to change it</button>',
    page: { tab: 'Birds', title: 'Birds', html: () => '<div class="big"><b>86</b><span>species on your life list</span></div><div class="seg"><button class="on">Life list</button><button>This month</button><button>Arriving</button></div>' +
      [['Roseate Spoonbill', 'Green Cay · Dec 14', '#E9A2BB', 'Photo'], ['Purple Gallinule', 'Wakodahatchee · Dec 9', '#6C6FC0', 'Photo'], ['Wood Stork', 'Loxahatchee · Dec 2', '#CFCAB9', ''], ['Limpkin', 'Grassy Waters · Nov 30', '#9C7E5B', 'Photo'], ['Great Egret', 'Snook Islands · Nov 28', '#EFEDE5', ''], ['Anhinga', 'Green Cay · Nov 21', '#3E4A44', 'Photo'], ['Tricolored Heron', 'Wakodahatchee · Nov 15', '#6E7F9C', ''], ['Osprey', 'Peaceful Waters · Nov 9', '#7A6352', 'Photo'], ['Snowy Egret', 'Green Cay · Nov 2', '#F2F0EA', ''], ['Painted Bunting', 'Loxahatchee · Oct 30', '#5E9C6A', 'Photo']]
        .map(([n, s, c, p]) => '<div class="sp"><span class="av" style="background:linear-gradient(145deg,' + c + ',#00000022)"></span><span><b>' + n + '</b><small>' + s + '</small></span>' + (p ? '<em>' + ic(IC.marsh.Camera) + '</em>' : '') + '</div>').join('') },
    notes: [
      ['Paper, not slabs', 'Warm off-white everywhere, the map shows through. The dark green moves to small things: the selected tab, the text. One clay accent for the action, gold only for light.'],
      ['Glass that floats', 'The tab bar is a capsule over the map with the + beside it, like iOS 26. A soft lens slides under the tab you pick and the icon fills in. The sky header becomes one glass line: when the light is good and where.'],
      ['Cards with detents', 'Drag a spot card from half to full. Names in Gloock, everything else in Figtree at three sizes, never more.'],
      ['Large titles', 'Scroll a page and its big serif title tucks into a small one in the bar, the way Mail and Photos do.'],
    ],
  },
  chains: {
    vars: { '--bg': '#F3F4EE', '--card': '#FAFAF6', '--tx': '#15201A', '--mute': '#66706A', '--soft': '#E6E9E0', '--line2': '#DDE1D6', '--acc': '#E2622B', '--acc2': '#1F5A3D', '--sel': '#1F5A3D', '--glass': '#F8F9F4b8',
      '--ui': 'Barlow,system-ui,sans-serif', '--disp': '700 34px/1 "Barlow Condensed",sans-serif', '--disp-s': '700 21px/1.1 "Barlow Condensed",sans-serif', '--disp-l': '800 44px/1 "Barlow Condensed",sans-serif', '--disp-xl': '800 72px/1 "Barlow Condensed",sans-serif' },
    tabs: [['Courses', 'Courses'], ['Events', 'Events'], ['Career', 'Career'], ['Bag', 'Bag']],
    chip: ['Wind', 'Calmest 7 to 9 am', 'Wind 8 mph NE now · 44 courses within 2 hrs'],
    pins: [[34, 28, 'John Prince'], [66, 24, 'Okeeheelee'], [48, 50, 'Seacrest', 1], [74, 60, 'Patch Reef'], [24, 66, 'Lake Lytal', 1], [58, 80, 'Carolina']],
    menu: [['Score', 'Keep score'], ['Courses', 'Add a course'], ['Place', 'Add a place'], ['Disc', 'Add a disc']],
    sheet: () => '<div class="ttl">John Prince Park</div><div class="meta">Lake Worth · 9 min · last played Dec 12</div>' +
      '<div class="stats"><div><b>18</b><span>holes</span></div><div><b>−2</b><span>your best</span></div><div><b>8 mph</b><span>wind now</span></div></div>' +
      '<div class="acts"><button class="btn">' + ic(IC.chains.Go) + 'Directions</button><button class="btn pri">Keep score</button></div>' +
      '<div class="rowl">' + ic(IC.chains.Wind) + '<span>Calmest today</span><em>7 to 9 am</em></div><div class="rowl">' + ic(IC.chains.Score) + '<span>Pars</span><em>54 over 18</em></div><div class="rowl">' + ic(IC.chains.Go) + '<span>Send to Tesla</span><em></em></div>' +
      '<button class="ask">' + ic(IC.chains.Chat) + 'Something wrong here? Ask to change it</button>',
    page: { tab: 'Career', title: 'Career', html: () => '<div class="big"><b>Level 7</b><span>Chain Rattler</span></div><div class="seg"><button class="on">Rounds</button><button>Badges</button><button>Events</button></div>' +
      [['John Prince Park', 'Dec 12 · 18 holes', '−2'], ['Okeeheelee', 'Dec 6 · 18 holes', '+1'], ['Seacrest', 'Nov 29 · 9 holes', 'E'], ['Patch Reef', 'Nov 22 · 18 holes', '−4'], ['Lake Lytal', 'Nov 15 · 18 holes', '+3'], ['John Prince Park', 'Nov 8 · 18 holes', '−1'], ['Carolina', 'Nov 1 · 18 holes', 'E'], ['Okeeheelee', 'Oct 25 · 18 holes', '+2'], ['Seacrest', 'Oct 18 · 9 holes', '−1']]
        .map(([n, s, sc]) => '<div class="sp"><span class="av" style="background:linear-gradient(145deg,#2E7A52,#1F5A3D);display:grid;place-items:center;color:#fff;font:800 18px Barlow Condensed">' + sc + '</span><span><b>' + n + '</b><small>' + s + '</small></span></div>').join('') },
    notes: [
      ['Daylight, not night', 'The dark scoreboard goes. Pale fairway paper, deep green for text and the selected tab, disc orange only on the one button that starts something.'],
      ['Glass that floats', 'Same capsule tab bar and + as Marsh Light, so both feel like one family. The wind board shrinks to one glass line: the calmest hours and wind now.'],
      ['Scoreboard type', 'Barlow Condensed for names and numbers, Barlow for the rest. Big numbers where he glances between throws.'],
      ['Large titles', 'Career, Events and Bag open on a big title that tucks into the bar when he scrolls.'],
    ],
  },
};

/* ---------- maps, drawn ---------- */
const MAP = {
  marsh: '<svg viewBox="0 0 375 760" preserveAspectRatio="xMidYMid slice"><rect width="375" height="760" fill="#EDE8DA"/><path d="M290 0h85v760h-120c10-80 40-140 30-230s-40-150-20-260 40-150 25-270z" fill="#BFD6D2"/><path d="M262 0c10 90-14 160-6 250s34 160 18 260-30 170-20 250" fill="none" stroke="#A9C7C2" stroke-width="5"/>' +
    '<g fill="#D3DEC4"><ellipse cx="110" cy="230" rx="70" ry="50"/><ellipse cx="230" cy="170" rx="44" ry="34"/><ellipse cx="80" cy="540" rx="60" ry="46"/><ellipse cx="260" cy="470" rx="40" ry="60"/><ellipse cx="200" cy="610" rx="50" ry="36"/></g>' +
    '<g fill="#C9D9CD"><ellipse cx="112" cy="228" rx="20" ry="12"/><ellipse cx="232" cy="168" rx="16" ry="10"/><ellipse cx="78" cy="538" rx="18" ry="11"/></g>' +
    '<g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"><path d="M0 320h375M0 440h300M180 0v760M70 0c10 200-20 400 10 760"/></g><g fill="none" stroke="#F4E3B6" stroke-width="3"><path d="M0 120h375M240 0v760"/></g></svg>',
  chains: '<svg viewBox="0 0 375 760" preserveAspectRatio="xMidYMid slice"><rect width="375" height="760" fill="#EEEFE8"/><path d="M300 0h75v760h-110c14-90 44-150 34-240s-30-160-12-270 26-160 13-250z" fill="#C3D9DF"/>' +
    '<g fill="#CFE0C3"><rect x="70" y="160" width="120" height="90" rx="30"/><rect x="210" y="130" width="70" height="60" rx="22"/><rect x="40" y="470" width="100" height="80" rx="30"/><rect x="230" y="420" width="60" height="90" rx="24"/><rect x="160" y="580" width="90" height="60" rx="26"/></g>' +
    '<g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"><path d="M0 330h375M0 450h300M190 0v760M60 0c10 200-20 400 10 760"/></g><g fill="none" stroke="#F1DFA8" stroke-width="3"><path d="M0 110h375M250 0v760"/></g></svg>',
};

/* ---------- build a phone ---------- */
function build(root, key, opt = {}){
  const A = APPS[key], I = IC[key];
  root.innerHTML = '<div class="scr"></div>'; const s = root.firstChild; Object.entries(A.vars).forEach(([k, v]) => s.style.setProperty(k, v));
  s.innerHTML = '<div class="island"></div><div class="status"><span>9:41</span><span>●●● ▮</span></div><div class="map">' + MAP[key] + '</div>' +
    A.pins.map(([x, y, n, d], i) => '<button class="pin' + (d ? ' dim' : '') + '" data-i="' + i + '" style="left:' + x + '%;top:' + y + '%"><i></i>' + n + '</button>').join('') +
    '<div class="chip glass">' + ic(I[A.chip[0]]) + '<div class="t"><b>' + A.chip[1] + '</b><span>' + A.chip[2] + '</span></div><button class="r" aria-label="More">' + ic(I.Layers) + '</button></div>' +
    '<div class="mapbtns"><button class="glass" aria-label="Map options">' + ic(I.Layers) + '</button></div>' +
    '<div class="page"><div class="lt">' + A.page.title + '</div>' + A.page.html() + '</div><div class="navb glass">' + A.page.title + '</div>' +
    '<div class="scrim"></div><div class="menu glass">' + A.menu.map(([i, t]) => '<button>' + ic(I[i]) + t + '</button>').join('') + '</div>' +
    '<div class="bar"><div class="tabs glass"><span class="lens"></span>' + A.tabs.map(([i, t], k) => '<button class="tab' + (k ? '' : ' on') + '" data-k="' + k + '">' + ic(I[i]) + t + '</button>').join('') + '</div><button class="plus" aria-label="Add">' + ic(I.Plus) + '</button></div>' +
    '<div class="sheet"><div class="grab"></div><button class="sx" aria-label="Close">×</button><div class="sbody">' + A.sheet() + '</div></div>' +
    '<div class="toast glass"><span></span><button>Undo</button></div>';
  const q = x => $(x, s), lens = q('.lens'), sheet = q('.sheet'), page = q('.page'), navb = q('.navb'), bar = q('.bar'), menu = q('.menu'), scrim = q('.scrim'), plus = q('.plus');
  // the lens follows the tab
  let lx = 0, lsp = null; const tabs = $$('.tab', s);
  const lensTo = (k, now) => { const t = tabs[k], to = t.offsetLeft, w = t.offsetWidth; lens.style.width = w + 'px'; if (lsp) lsp.stop(); if (now){ lx = to; lens.style.transform = 'translateX(' + to + 'px)'; return; }
    const from = lx; lsp = spring(from, to, v => { lx = v; const stretch = 1 + Math.min(.25, Math.abs(to - v) / 300); lens.style.transform = 'translateX(' + v + 'px) scaleX(' + stretch + ')'; }, { k: 260, c: 22 }); };
  requestAnimationFrame(() => lensTo(0, true));
  tabs.forEach((t, k) => t.onclick = () => { tabs.forEach(x => x.classList.toggle('on', x === t)); lensTo(k); closeSheet(); page.classList.toggle('on', A.tabs[k][1] === A.page.tab); if (!page.classList.contains('on')) navb.classList.remove('on'); });
  // big title tucks into the bar
  page.addEventListener('scroll', () => { const y = page.scrollTop, k = Math.min(1, y / 60); $('.lt', page).style.transform = 'scale(' + (1 - k * .25) + ')'; $('.lt', page).style.opacity = 1 - k; navb.classList.toggle('on', y > 50); }, { passive: true });
  // + blooms a glass menu
  const menuOn = on => { menu.classList.toggle('on', on); scrim.classList.toggle('on', on); plus.classList.toggle('open', on); };
  plus.onclick = () => menuOn(!menu.classList.contains('on')); scrim.onclick = () => { menuOn(false); closeSheet(); };
  $$('button', menu).forEach(b => b.onclick = () => { menuOn(false); toast(b.textContent + ' opens here'); });
  // sheet with detents
  const H = () => s.clientHeight - 58, det = () => ({ full: 0, half: H() * .48, closed: H() + 40 });
  let y = 9999, ss = null, pos = 'closed'; const put = v => { y = v; sheet.style.transform = 'translateY(' + v + 'px)'; bar.classList.toggle('hide', v < H() * .9); };
  const go = (p, v0) => { pos = p; if (ss) ss.stop(); ss = spring(y, det()[p], put, { k: 300, c: 28 }); };
  function closeSheet(){ if (pos !== 'closed') go('closed'); $$('.pin', s).forEach(p => p.classList.remove('sel')); }
  put(det().closed);
  $$('.pin', s).forEach(p => p.onclick = () => { $$('.pin', s).forEach(x => x.classList.toggle('sel', x === p)); go('half'); });
  q('.sx').onclick = closeSheet;
  let d = null; const grab = e => { d = { y0: e.clientY, s0: y, t: performance.now(), last: e.clientY }; if (ss) ss.stop(); try { sheet.setPointerCapture(e.pointerId); } catch(_){} };
  sheet.addEventListener('pointerdown', e => { if (e.target.closest('button:not(.grab)')) return; grab(e); });
  sheet.addEventListener('pointermove', e => { if (!d) return; let v = d.s0 + e.clientY - d.y0; if (v < 0) v *= .3; put(v); d.v = (e.clientY - d.last) / Math.max(1, performance.now() - d.t); d.last = e.clientY; d.t = performance.now(); });
  ['pointerup', 'pointercancel'].forEach(t => sheet.addEventListener(t, () => { if (!d) return; const v = d.v || 0, D = det(); d = null; const end = y + v * 220;
    const p = ['full', 'half', 'closed'].sort((a, b) => Math.abs(D[a] - end) - Math.abs(D[b] - end))[0]; p === 'closed' ? closeSheet() : go(p); }));
  q('.ask').onclick = () => { document.getElementById('chat').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); };
  // toast
  let tt = 0; function toast(m){ const t = q('.toast'); $('span', t).textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2200); }
  if (opt.demo) setTimeout(() => { if (pos === 'closed') $$('.pin', s)[0].click(); }, 900);
  return { s, go, toast, closeSheet };
}

/* ---------- section 1 ---------- */
let cur = 'marsh';
function show(key){
  cur = key; build($('#ph'), key, { demo: true });
  $('#notes').innerHTML = APPS[key].notes.map(([h, p]) => '<h3>' + h + '</h3><p>' + p + '</p>').join('');
  const A = APPS[key], v = A.vars;
  $('#sys').innerHTML =
    '<div class="card"><h4>Color</h4><div class="sw">' + [['--bg', 'Paper'], ['--tx', 'Ink'], ['--sel', 'Selected'], ['--acc', 'Action'], ['--acc2', key === 'marsh' ? 'Light' : 'Fairway']].map(([k, n]) => '<div><i style="background:' + v[k] + '"></i><small>' + n + '<br>' + v[k].slice(0, 7) + '</small></div>').join('') + '</div></div>' +
    '<div class="card type"><h4>Type</h4><div class="d" style="font:' + v['--disp'] + '">' + (key === 'marsh' ? 'Green Cay Wetlands' : 'John Prince Park') + '</div><div class="u" style="font-family:' + v['--ui'] + '">' + (key === 'marsh' ? 'Gloock for names, Figtree for everything else. Three sizes.' : 'Barlow Condensed for names and numbers, Barlow for the rest.') + '</div></div>' +
    '<div class="card"><h4>Icons · tap to fill</h4><div class="icons" style="--acc:' + v['--acc'] + '">' + Object.keys(IC[key]).filter(k => !['Plus', 'Layers', 'Go'].includes(k)).slice(0, 8).map(k => '<div>' + ic(IC[key][k]) + k + '</div>').join('') + '</div></div>' +
    '<div class="card"><h4>Motion rules</h4><ul class="rules"><li>Only what your finger moves, moves.</li><li>Springs, never fades alone. Settles in under half a second.</li><li>Glass blurs what\'s under it, so the map stays in view.</li><li>Reduce Motion: everything snaps.</li></ul></div>';
  $$('#sys .icons div').forEach(x => x.onclick = () => $('svg', x).classList.toggle('fill'));
}
const pick = $('#apppick');
const pickTo = b => { $$('button', pick).forEach(x => x.setAttribute('aria-selected', x === b)); const i = $('i', pick); i.style.left = b.offsetLeft + 'px'; i.style.width = b.offsetWidth + 'px'; };
$$('button', pick).forEach(b => b.onclick = () => { pickTo(b); show(b.dataset.a); });

/* ---------- section 2: the chat, played through ---------- */
let run = 0;
async function chat(){
  const me = ++run, wait = ms => new Promise(r => setTimeout(r, calm ? Math.min(ms, 300) : ms)), live = () => me === run;
  const P = build($('#chatph'), 'marsh'), s = P.s;
  s.insertAdjacentHTML('beforeend', '<div class="chat"><div class="hd">' + ic(IC.marsh.Chat) + '<b>Ask Marsh Light<small>About Green Cay Wetlands</small></b><button class="sx" style="position:static">×</button></div><div class="msgs"></div><div class="inp glass"><span>Say what to change</span><i>↑</i></div></div>' +
    '<div class="log"><h4>Changes</h4><div class="who">Mom\'s phone · only you see this</div><div class="ents"></div><button class="rollall">Put everything back to Dec 18</button></div>');
  const ch = $('.chat', s), msgs = $('.msgs', s), inp = $('.inp span', s), log = $('.log', s);
  $('.chat .sx', s).onclick = () => ch.classList.remove('on');
  await wait(700); if (!live()) return; $$('.pin', s)[0].click(); await wait(1300); if (!live()) return;
  $('.ask', s).classList.add('on'); await wait(400); ch.classList.add('on'); await wait(900);
  const said = 'Take the wood storks off Green Cay and add spoonbills, they\'re back.';
  inp.classList.add('t'); for (let i = 1; i <= said.length; i += 2){ if (!live()) return; inp.textContent = said.slice(0, i); await wait(28); } inp.textContent = said; await wait(400);
  inp.textContent = 'Say what to change'; inp.classList.remove('t'); msgs.insertAdjacentHTML('beforeend', '<div class="msg me">' + said + '</div>'); await wait(500);
  msgs.insertAdjacentHTML('beforeend', '<div class="msg ai" id="ty"><span class="typing"><i></i><i></i><i></i></span></div>'); await wait(1500); if (!live()) return;
  $('#ty', s).remove();
  msgs.insertAdjacentHTML('beforeend', '<div class="msg ai">Here\'s the change. Nothing is saved until you say so.</div><div class="diff"><div class="k">Green Cay Wetlands · what you see there</div><p><span class="ad">Roseate spoonbill</span>, purple gallinule, least bittern, <span class="rm">wood stork</span></p><div class="acts"><button class="btn" id="no">Not that</button><button class="btn pri" id="yes">Change it</button></div></div>');
  await wait(1600); if (!live()) return;
  const yes = $('#yes', s); yes.style.transform = 'scale(.94)'; await wait(180); yes.style.transform = ''; $('.diff', s).classList.add('done'); yes.textContent = 'Changed';
  await wait(500); ch.classList.remove('on'); P.toast('Green Cay updated'); $('.chips', s).innerHTML = '<span>Roseate spoonbill</span><span>Purple gallinule</span><span>Least bittern</span>';
  await wait(2600); if (!live()) return;
  // your view
  $('.ents', log).innerHTML = [['Green Cay · what you see there', '− Wood stork  + Roseate spoonbill', 'Mom · today 4:41 pm · "they\'re back"'], ['Sighting · Limpkin', 'Count 1 → 2', 'Mom · Dec 19'], ['Outing · Wakodahatchee', 'Sat Dec 26 → Sun Dec 27', 'Mom · Dec 18']]
    .map(([a, b, c], i) => '<div class="le" data-i="' + i + '"><div class="d"><b>' + a + '</b>' + b + '<br><small>' + c + '</small></div><button>Undo</button></div>').join('');
  $$('.le button', log).forEach(b => b.onclick = () => { const e = b.closest('.le'); const u = e.classList.toggle('undone'); b.textContent = u ? 'Redo' : 'Undo'; });
  log.classList.add('on'); await wait(1800); if (!live()) return;
  const b0 = $('.le button', log); b0.style.transform = 'scale(.92)'; await wait(160); b0.style.transform = ''; b0.click();
}
$('#replay').onclick = chat;

/* ---------- start ---------- */
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { pickTo($('button', pick)); show('marsh');
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && !run){ chat(); } }), { threshold: .3 }); io.observe($('#chatph')); });
window.PP = { build, show, chat };
})();
