// Marsh Light's opening: first light. The sun comes up behind the heron, it takes a sip, then breaks into a flock while the
// sun opens onto the map. HERON is also used by sky.js for the drawn spot pictures.
(() => {
  const { T, clamp, seg, out, outQ, io, FPS, lerp, rnd, mixc, grain, TEL, telR, telescope } = Splash;
  const HERON = {"paths":["M196.7 778.7L199.5 777.0L202.7 774.9L206.4 772.6L210.5 769.9L215.0 767.1L219.8 764.0L224.8 760.8L230.2 757.5L235.7 754.2L241.4 750.9L247.1 747.6L253.0 744.4L258.8 741.3L264.6 738.4L270.7 735.6L277.1 732.5L283.9 729.4L290.9 726.3L298.2 723.1L305.6 719.8L313.2 716.6L320.8 713.3L328.4 710.1L336.0 706.9L343.5 703.8L350.9 700.8L358.1 697.8L365.0 695.0L371.6 692.5L378.0 690.1L384.5 687.8L390.8 685.6L397.1 683.5L403.3 681.5L409.5 679.4L415.6 677.3L421.7 675.2L427.8 673.0L433.9 670.7L439.9 668.3L445.9 665.8L451.8 663.1L457.4 660.4L463.0 657.7L468.6 655.0L474.3 652.1L479.9 649.1L485.6 646.0L491.2 642.8L496.9 639.5L502.5 636.0L508.1 632.4L513.7 628.7L519.3 624.9L524.8 620.9L530.0 616.9L534.8 613.1L539.4 609.2L544.0 605.1L548.6 600.9L553.3 596.5L557.9 591.9L562.6 587.2L567.3 582.4L571.9 577.4L576.5 572.4L581.0 567.2L585.6 561.9L590.0 556.4L594.2 551.1L598.0 546.0L601.4 540.9L604.8 535.6L608.1 530.3L611.3 524.9L614.4 519.4L617.4 513.9L620.3 508.3L623.0 502.6L625.7 496.9L628.2 491.1L630.7 485.3L633.0 479.5L635.1 473.7L637.0 468.2L638.6 462.7L640.1 457.3L641.4 451.9L642.6 446.5L643.5 441.1L644.3 435.7L644.9 430.4L645.3 425.0L645.4 419.7L645.4 414.4L645.1 409.2L644.7 404.0L644.0 398.6L643.0 393.0L641.7 387.5L640.2 382.2L638.5 377.2L636.6 372.3L634.7 367.6L632.6 363.0L630.5 358.6L628.3 354.3L626.1 350.1L623.9 346.1L621.7 342.2L619.6 338.4L617.3 334.4L614.7 330.0L611.8 325.6L608.9 321.4L605.9 317.5L603.0 313.7L600.2 310.1L597.4 306.7L594.7 303.3L592.2 300.2L589.9 297.1L587.8 294.2L585.9 291.4L584.3 288.8L582.8 286.1L581.2 282.9L579.5 279.5L577.9 276.1L576.3 272.7L574.9 269.3L573.6 266.0L572.4 262.8L571.4 259.8L570.6 256.8L569.9 254.0L569.4 251.4L569.1 249.0L568.9 246.8L569.0 244.9L569.2 242.9L569.5 240.7L570.0 238.5L570.7 236.2L571.5 233.9L572.5 231.6L573.6 229.3L574.8 227.1L576.1 224.9L577.5 222.9L579.0 220.9L580.5 219.2L582.1 217.6L583.6 216.4L585.1 215.3L586.8 214.4L588.7 213.4L590.8 212.6L593.1 211.8L595.5 211.1L598.0 210.4L600.4 209.9L602.9 209.4L605.3 208.9L607.6 208.5L609.8 208.2L611.7 207.8L613.3 207.5L614.3 207.3L615.4 207.0L616.7 206.7L618.3 206.5L620.3 206.2L622.5 206.1L624.9 205.9L627.6 205.9L630.5 205.9L633.5 206.0L636.7 206.1L640.0 206.2L643.4 206.3L646.7 206.4L649.4 206.3L651.8 206.1L654.2 206.0L656.7 205.8L659.4 205.7L662.1 205.7L665.0 205.8L668.0 205.8L671.2 206.0L674.5 206.2L677.9 206.5L681.5 206.8L685.3 207.2L689.2 207.6L693.1 208.1L697.2 208.7L701.4 209.3L705.7 210.0L710.1 210.7L714.6 211.5L719.1 212.3L723.8 213.1L728.5 213.9L733.2 214.8L738.0 215.6L742.8 216.4L747.7 217.1L752.5 217.8L757.6 218.5L763.1 219.3L768.9 220.0L774.9 220.8L781.0 221.6L787.1 222.3L793.1 223.0L799.0 223.8L804.6 224.4L809.9 225.1L814.8 225.6L819.1 226.2L822.8 226.6L825.8 227.0L826.2 225.0L823.3 224.2L819.7 223.1L815.5 221.9L810.9 220.5L805.8 219.0L800.3 217.4L794.6 215.7L788.8 214.0L782.9 212.2L777.0 210.5L771.2 208.8L765.7 207.2L760.4 205.6L755.5 204.2L750.8 202.8L746.0 201.5L741.3 200.2L736.6 199.0L732.0 197.8L727.4 196.6L722.9 195.5L718.4 194.3L714.1 193.0L709.9 191.8L705.9 190.5L702.0 189.2L698.3 187.8L694.8 186.4L691.7 184.9L688.8 183.2L686.2 181.6L683.7 179.8L681.3 178.0L679.0 176.1L676.8 174.2L674.4 172.3L672.0 170.4L669.4 168.5L666.7 166.7L663.7 164.8L660.5 163.1L657.3 161.6L654.5 160.3L651.8 158.9L648.9 157.4L645.8 156.0L642.5 154.5L639.0 153.0L635.3 151.7L631.4 150.4L627.2 149.3L622.7 148.5L618.0 147.9L613.1 147.6L607.9 147.8L602.7 148.5L598.0 149.5L593.6 150.8L589.3 152.4L585.1 154.3L580.9 156.4L576.9 158.8L572.9 161.3L569.1 164.1L565.3 166.9L561.7 170.0L558.2 173.2L554.8 176.5L551.5 180.1L548.4 183.6L545.6 187.3L543.0 190.9L540.6 194.7L538.3 198.6L536.2 202.6L534.2 206.7L532.3 211.0L530.7 215.3L529.2 219.7L527.9 224.2L526.8 228.8L525.9 233.5L525.3 238.2L525.0 243.1L525.0 248.1L525.3 253.1L525.9 257.9L526.7 262.7L527.7 267.3L528.9 271.9L530.2 276.4L531.6 280.8L533.1 285.2L534.6 289.4L536.2 293.6L537.8 297.7L539.5 301.7L541.2 305.9L543.3 310.4L545.7 315.0L548.2 319.3L550.7 323.5L553.3 327.5L555.8 331.4L558.2 335.1L560.6 338.7L562.8 342.1L564.8 345.5L566.6 348.7L568.2 351.7L569.5 354.6L570.7 357.6L572.0 361.1L573.5 364.8L574.8 368.6L576.1 372.2L577.2 375.8L578.3 379.3L579.1 382.7L579.8 386.0L580.4 389.1L580.7 392.0L580.8 394.7L580.8 397.2L580.5 399.3L580.0 401.4L579.5 403.6L578.8 405.9L578.0 408.2L577.1 410.4L576.1 412.5L575.0 414.6L573.7 416.7L572.3 418.7L570.8 420.7L569.1 422.7L567.3 424.6L565.3 426.6L563.2 428.5L560.9 430.3L558.5 431.8L555.9 433.4L553.0 434.9L549.9 436.5L546.5 438.1L543.0 439.8L539.2 441.5L535.3 443.2L531.3 445.0L527.1 446.9L522.8 448.8L518.5 450.8L514.0 452.9L509.8 454.9L505.7 456.7L501.6 458.3L497.3 460.1L492.8 461.9L488.0 463.8L483.1 465.8L478.0 467.9L472.8 470.2L467.5 472.5L462.1 475.1L456.6 477.8L451.0 480.7L445.4 483.9L440.0 487.1L435.0 490.1L430.1 493.2L425.2 496.4L420.2 499.8L415.1 503.3L409.9 506.9L404.8 510.7L399.5 514.6L394.3 518.7L389.0 522.9L383.8 527.2L378.5 531.7L373.3 536.3L368.2 540.9L363.4 545.6L358.9 550.3L354.4 555.1L349.9 560.0L345.5 565.0L341.1 570.2L336.7 575.5L332.4 580.8L328.0 586.3L323.5 591.9L319.0 597.5L314.4 603.3L309.8 609.1L305.0 615.0L300.3 620.9L295.3 627.1L290.3 633.4L285.1 639.9L279.8 646.6L274.5 653.3L269.2 660.1L263.9 666.8L258.8 673.6L253.7 680.2L248.8 686.8L244.1 693.2L239.6 699.5L235.4 705.6L231.3 711.6L227.4 717.8L223.7 723.9L220.1 730.0L216.7 736.0L213.5 741.9L210.5 747.6L207.7 753.0L205.1 758.1L202.7 762.9L200.5 767.2L198.5 771.1L196.8 774.5L195.3 777.3Z","M590 160C545 150 505 158 452 190C505 176 545 180 578 196Z","M424 655L436 768L420 905M500 615L530 752L522 905","M500 545C430 578 352 640 276 728","M528 566C470 600 400 640 330 706","M540 596C500 628 452 652 396 684"],"fit":{"k":0.9302,"x":513.5,"y":504.3},"sun":424,"water":790,"bars":[[824,34,267.5],[872,26,201.6],[912,18,111.8]]};
  const H6 = HERON.paths.map(d => new Path2D(d));
  function marsh(c, W, H, t, f, opt = {}) {
    const s = Math.min(W * 1.06, H * .56) / 1024, ox = W / 2 - 512 * s, oy = H * .13, HR = HERON, R = HR.sun, F = HR.fit, fx = x => 512 + (x - F.x) * F.k, fy = y => 512 + (y - F.y) * F.k, wl = oy + HR.water * s;
    const k = io(seg(t, .1, 1.5)), warm = seg(t, .4, 1.7);
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, mixc('#0E0812', '#2A1631', warm)); bg.addColorStop(wl / H * .98, mixc('#1A0F21', '#5A3260', warm)); bg.addColorStop(wl / H, mixc('#0B1F22', '#17504C', warm)); bg.addColorStop(1, '#081619');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    const sy = 512 + (1 - k) * 740;
    c.save(); c.beginPath(); c.rect(0, 0, W, wl); c.clip(); c.translate(ox, oy); c.scale(s, s);
    const gl = c.createRadialGradient(512, sy, 340, 512, sy, 900); gl.addColorStop(0, 'rgba(255,164,92,' + .36 * k + ')'); gl.addColorStop(1, 'rgba(255,164,92,0)'); c.fillStyle = gl; c.fillRect(-1200, -1200, 3400, 3400);
    // the sun, cut out like painted paper: a slightly uneven edge that shifts each drawing
    const g = c.createLinearGradient(0, sy - R, 0, sy + R); g.addColorStop(0, '#FFDC85'); g.addColorStop(.5, '#FFA25A'); g.addColorStop(1, '#E9675A'); c.fillStyle = g;
    c.beginPath(); for (let i = 0; i <= 72; i++) { const a = i / 72 * T, rr = R * (1 + .004 * rnd(f, i)); i ? c.lineTo(512 + Math.cos(a) * rr, sy + Math.sin(a) * rr) : c.moveTo(512 + Math.cos(a) * rr, sy + Math.sin(a) * rr); } c.fill();
    c.restore();
    c.save(); c.translate(ox, oy); c.scale(s, s); c.lineCap = 'round';
    // light on the water, in lagoon and coral
    HR.bars.forEach(([y, h, w], i) => { const q = out(seg(t, .75 + i * .14, 1.55 + i * .14)), x = 4 * Math.sin(t * 1.3 + i * 2) + 3 * rnd(f, i + 9), half = (w - h / 2) * q * (1 - .03 * (1 + Math.sin(t * 1.9 + i * 1.4))); if (q <= 0) return; c.globalAlpha = q; c.strokeStyle = ['#F27D5C', '#E86A62', '#C8586E'][i]; c.lineWidth = h; c.beginPath(); c.moveTo(512 + x - half, y); c.lineTo(512 + x + half, y); c.stroke(); });
    [[420, 900], [522, 902]].forEach(([x, y], i) => { for (let j = 0; j < 2; j++) { const a = t - .9 - j * 1.5 - i * .35; if (a < 0) continue; const q = (a % 3) / 3; c.globalAlpha = .55 * (1 - q) * Math.min(1, q * 8); c.strokeStyle = '#9BE6E1'; c.lineWidth = 5; c.beginPath(); c.ellipse(fx(x), WADE + 3 + (y - 900), 18 + 150 * q, 4 + 24 * q, 0, 0, T); c.stroke(); } });
    c.restore();
    if (!opt.noHeron) heronStand(c, W, H, t, 0);
  }
  // where the heron stands on screen, and how big the drawing is
  const heronFrame = (W, H) => { const s = Math.min(W * 1.06, H * .56) / 1024, ox = W / 2 - 512 * s, oy = H * .13, F = HERON.fit; return { s, ox, oy, F }; };
  // the heron as a plain silhouette: legs planted, the body breathes. crouch (0 to 1) bends it down before it jumps
  /* The sip: the heron is a paper cut-out with three pieces (body, lower neck, head) pinned at two joints,
     plus the body tipping forward on the hip. Drawn at 12 a second like the rest, so it moves like stop motion. */
  const HIP = [465, 650], NJ = [606, 430], HJ = [551, 262], SIP = { b: .6, n: 1.35, dy: 40 }, WADE = 842; // WADE: where the water meets its legs, in front of the horizon
  const sm3 = u => u * u * (3 - 2 * u);
  function sipPose(t) {
    // anticipation (a small pull back), down, two little scoops at the water, up with the head tipped back to swallow, settle
    const k = (a, b) => seg(t, a, b);
    let d = 0, hh = 0;
    if (t < 1.95) d = 0;
    else if (t < 2.15) d = -.07 * Math.sin(k(1.95, 2.15) * Math.PI / 2);
    else if (t < 2.62) d = -.07 + 1.07 * sm3(k(2.15, 2.62));
    else if (t < 2.95) { d = 1; hh = .09 * Math.sin(k(2.62, 2.95) * Math.PI * 2) ** 2; }
    else if (t < 3.2) { const u = k(2.95, 3.2); d = 1 - 1.06 * (1 - Math.pow(1 - u, 3)); hh = -.32 * Math.sin(u * Math.PI / 2); }
    else if (t < 3.5) { const u = sm3(k(3.2, 3.5)); d = -.06 * (1 - u); hh = -.32 * (1 - u); }
    // the neck trails the body by a hair, the way a cut-out animator offsets the joints
    const dn = t > 2.15 && t < 2.62 ? Math.min(1, d * 1.04) : d;
    return { b: SIP.b * d, n: SIP.n * dn, h: hh, dy: SIP.dy * Math.max(0, d), dip: t >= 2.6 && t < 3 };
  }
  const rotP = (p, c0, a) => { const x = p[0] - c0[0], y = p[1] - c0[1]; return [c0[0] + x * Math.cos(a) - y * Math.sin(a), c0[1] + x * Math.sin(a) + y * Math.cos(a)]; };
  // clip to one side of the line a-b (side 1 is the side the left-hand normal points to)
  function half(c, a, b, side) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = uy * side, ny = -ux * side, F = 4000;
    c.beginPath(); c.moveTo(a[0] - ux * F, a[1] - uy * F); c.lineTo(b[0] + ux * F, b[1] + uy * F); c.lineTo(b[0] + ux * F + nx * F, b[1] + uy * F + ny * F); c.lineTo(a[0] - ux * F + nx * F, a[1] - uy * F + ny * F); c.closePath(); c.clip();
  }
  const L1 = [[555, 417], [656, 441]], L2 = [[495, 262], [600, 262]];
  function heronStand(c, W, H, t, crouch, o = {}) {
    const { s, ox, oy, F } = heronFrame(W, H), sp = o.lines != null ? { b: 0, n: 0, h: 0, dy: 0 } : sipPose(t);
    c.save();
    if (!o.free) { c.beginPath(); c.rect(-W, -H * 3, W * 3, H * 3 + oy + WADE * s); c.clip(); } // it stands in the water in front of the horizon, so its legs go in below it
    c.translate((o.dx || 0), (o.dy || 0));
    c.translate(ox, oy); c.scale(s, s); c.fillStyle = c.strokeStyle = '#170C1C'; c.lineCap = 'round';
    c.translate(512, 512); c.scale(F.k, F.k); c.translate(-F.x, -F.y);
    c.translate(470, 905); c.rotate(o.rot || 0); c.scale(1, 1 - .07 * crouch); c.translate(-470, -905);
    // legs stay planted; their tops follow the hip as the body tips
    const tA = rotP([424, 655], HIP, sp.b), tB = rotP([500, 615], HIP, sp.b), kb = sp.dy;
    // it sinks a little into its legs to reach the water: the backward-bending joints fold back and down
    c.lineWidth = 15; c.lineJoin = 'round'; c.beginPath(); c.moveTo(tA[0], tA[1] + kb); c.lineTo(436 - kb * .7, 768 + kb * .45); c.lineTo(420, 905); c.moveTo(tB[0], tB[1] + kb); c.lineTo(530 - kb * .7, 752 + kb * .45); c.lineTo(522, 905); c.stroke();
    const br = Math.sin(t * 1.7) * .005; c.translate(460, 660); c.rotate(br + (1 - out(seg(t, .5, 1.6))) * .05 + crouch * .12); c.translate(-460, -660);
    c.translate(0, sp.dy); c.translate(HIP[0], HIP[1]); c.rotate(sp.b); c.translate(-HIP[0], -HIP[1]);
    // body piece, with the wing lines drawing on in lagoon
    c.save(); half(c, L1[0], L1[1], -1); c.fill(H6[0]);
    c.strokeStyle = '#6FD1CC'; [7, 5.5, 4.5].forEach((w, i) => { const q = o.lines != null ? o.lines : out(seg(t, 1 + i * .12, 1.7 + i * .12)); if (!q) return; c.lineWidth = w; c.setLineDash([320 * q, 400]); c.stroke(H6[3 + i]); }); c.setLineDash([]);
    c.restore();
    // lower neck, pinned at the base of the neck
    c.save(); c.translate(NJ[0], NJ[1]); c.rotate(sp.n); c.translate(-NJ[0], -NJ[1]);
    c.save(); half(c, L1[0], L1[1], 1); half(c, L2[0], L2[1], -1); c.fill(H6[0]); c.restore();
    c.beginPath(); c.arc(NJ[0], NJ[1], 31, 0, T); c.fill();
    // head, pinned at the top of the neck
    c.translate(HJ[0], HJ[1]); c.rotate(sp.h); c.translate(-HJ[0], -HJ[1]);
    c.save(); half(c, L2[0], L2[1], 1); c.fill(H6[0]); c.restore();
    // the plume hangs with gravity as the head tips
    c.save(); c.translate(585, 176); c.rotate(-(sp.b + sp.n + sp.h) * .62); c.translate(-585, -176); c.fill(H6[1]); c.restore();
    c.beginPath(); c.arc(HJ[0], HJ[1], 21, 0, T); c.fill();
    c.restore();
    c.restore();
    // where the beak meets the water: small rings in lagoon
    if (o.lines == null && t > 2.6 && t < 3.9) {
      const bk = rotP(rotP([826, 227], NJ, SIP.n), HIP, SIP.b), fx = 512 + (bk[0] - F.x) * F.k, fy = WADE + 4;
      c.save(); c.translate(ox, oy); c.scale(s, s); c.strokeStyle = '#9BE6E1'; c.lineWidth = 4;
      [0, .22].forEach(dl => { const q = clamp((t - 2.66 - dl) / .9); if (q <= 0 || q >= 1) return; c.globalAlpha = .7 * (1 - q); c.beginPath(); c.ellipse(fx, fy, 10 + 110 * q, 3 + 16 * q, 0, 0, T); c.stroke(); });
      c.restore();
    }
  }

  // letter moves, worked out per drawing so they step with the scene
  function moveML(w, t, f) {
    w.querySelectorAll('.l').forEach((n, i) => { const p = outQ(seg(t, .85 + i * .045, 1.45 + i * .045)); n.setAttribute('transform', `translate(${(rnd(f, i) * 1.3).toFixed(2)} ${((1 - p) * 170).toFixed(1)})`); });
    const hz = w.querySelector('.hz'), q = out(seg(t, 1.35, 1.8)); hz.style.strokeDasharray = `${(q * 100).toFixed(1)} 200`; hz.style.strokeDashoffset = `${(-(1 - q) * 46).toFixed(1)}`; hz.style.opacity = q > 0 ? 1 : 0;
    const sr = w.querySelector('.sr'), e = seg(t, 1.6, 2.35), k = 1 - Math.pow(1 - e, 3) + Math.sin(e * Math.PI) * .06; sr.setAttribute('transform', `translate(${(rnd(f, 60) * .8).toFixed(2)} ${((1 - k) * 44).toFixed(1)})`);
  }

  /* Marsh Light's way out: the picture breaks into a flock. Each patch of the frame lifts off as a bird in that patch's color,
     startled outward from the heron in a ripple, each on its own climbing, banking path, wings beating. */
  function flock({ cv, wm, W, H, dpr, scene, END, open, end, freeze: FREEZE }) {
    const mk = () => { const k = document.createElement('canvas'); k.width = cv.width; k.height = cv.height; return k; };
    // the heron alone, as it stands at the end of the opening
    const hc = mk(), hx = hc.getContext('2d'); hx.setTransform(dpr, 0, 0, dpr, 0, 0); heronStand(hx, W, H, END, 0, { lines: 1 });
    // it breaks into a crowd of small birds, each the color of the bit of heron it was
    const cell = 6, cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
    const tiny = document.createElement('canvas'); tiny.width = cols; tiny.height = rows; const tx = tiny.getContext('2d'); tx.imageSmoothingQuality = 'high'; tx.drawImage(hc, 0, 0, cols, rows); const px = tx.getImageData(0, 0, cols, rows).data;
    const hf = heronFrame(W, H), cx = hf.ox + (512 + (520 - hf.F.x) * hf.F.k) * hf.s, cy = hf.oy + (512 + (560 - hf.F.y) * hf.F.k) * hf.s, B = [];
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      const k = (r * cols + q) * 4; if (px[k + 3] < 110) continue;
      const x = q * cell + cell / 2 + (Math.random() - .5) * cell * .6, y = r * cell + cell / 2 + (Math.random() - .5) * cell * .6, d = Math.hypot(x - cx, y - cy), n = B.length;
      const away = Math.atan2(y - cy, x - cx), up = -Math.PI / 2, mixA = .35 + Math.random() * .4;
      const hd = Math.atan2(Math.sin(away) * (1 - mixA) + Math.sin(up) * mixA, Math.cos(away) * (1 - mixA) + Math.cos(up) * mixA) + (Math.random() - .5) * 1.6;
      const late = Math.random() < .02;
      const lag = px[k + 1] > 150; // the wing lines leave as lagoon birds
      B.push({ x, y, ox: x, oy: y, go: late ? .32 + Math.random() * .18 : d / 260 * .3 + Math.random() * .16, hd, turn: (Math.random() - .5) * 1.1, sp: late ? 380 + Math.random() * 160 : 560 + Math.random() * 380,
        sz: 1.1 + Math.random() * .4, grow: Math.random() < .2 ? 2.4 + Math.random() * 1.2 : 1.1 + Math.random() * .6, beat: 4.2 + Math.random() * 1.8, ph: Math.random() * T,
        col: lag ? '#6FD1CC' : '#170C1C', seed: n, gone: false });
    }
    B.sort((a, b) => b.go - a.go);
    const c = cv.getContext('2d'); let t0 = 0, simT = 0;
    const bl = mk(), bc = bl.getContext('2d'), bm = mk(), bmc = bm.getContext('2d');   // birds, and their grain mask
    const op = mk(), oc = op.getContext('2d'), am = mk(), ac = am.getContext('2d');    // background picture, and its opacity
    const dk = mk(), dc = dk.getContext('2d');                                          // the flat rings, grained on their own
    const bird = (x, b, a) => {
      const S = b.s, ph = Math.sin(a), fold = .72 + .28 * Math.cos(a), span = 15 * S * fold, lift = ph * 7 * S, sweep = 3.5 * S;
      x.save(); x.translate(b.cx, b.cy); x.rotate(b.h + Math.PI / 2); x.fillStyle = b.col; x.beginPath();
      x.moveTo(0, -7 * S); x.quadraticCurveTo(1.6 * S, -5 * S, 1.8 * S, -1.5 * S);
      x.quadraticCurveTo(span * .45, -lift * .7 - 4.2 * S, span, -lift + sweep); x.quadraticCurveTo(span * .55, -lift * .35 + 1.2 * S, 1.6 * S, 2.2 * S);
      x.lineTo(3 * S, 7.5 * S); x.lineTo(0, 5.6 * S); x.lineTo(-3 * S, 7.5 * S); x.lineTo(-1.6 * S, 2.2 * S);
      x.quadraticCurveTo(-span * .55, -lift * .35 + 1.2 * S, -span, -lift + sweep); x.quadraticCurveTo(-span * .45, -lift * .7 - 4.2 * S, -1.8 * S, -1.5 * S);
      x.quadraticCurveTo(-1.6 * S, -5 * S, 0, -7 * S); x.fill(); x.restore();
    };
    const sc = mk(); let sf = -1; // the scene, redrawn only for a new drawing; the birds and rings move every frame
    const TO = .22, BG = .42; let gave = false; // the heron scatters first, the background opens a beat later
    for (const b of B) { b.go += TO; b.s = b.sz; b.cx = b.x; b.cy = b.y; }
    // every bird is off the screen by the time the background has fully opened: each one's speed is set so its path,
    // with the same burst and falloff, carries it past the edge (plus room for its curve) inside the time it has
    const LASTGO = Math.max(...B.map(b => b.go)) + .02; // nothing of the heron is left once the last bird has gone
    const OPEN = .42 + (TEL.K - 1) * TEL.gap + TEL.dur, prof = a => (1 - Math.pow(1 - Math.min(1, a / .14), 2)) * (.32 + .68 * Math.exp(-a * 2.1));
    const dist = Tw => { let d = 0; for (let a = 0; a < Tw; a += 1 / 120) d += prof(a) / 120; return d; };
    for (const b of B) { const ch = Math.cos(b.hd), sh = Math.sin(b.hd), tx = ch > 0 ? (W + 40 - b.x) / ch : ch < 0 ? (-40 - b.x) / ch : 1e9, ty = sh > 0 ? (H + 40 - b.y) / sh : sh < 0 ? (-40 - b.y) / sh : 1e9;
      const need = Math.min(tx, ty) * 1.3, Tw = Math.max(.25, OPEN - .04 - b.go); b.sp = Math.max(b.sp, need / dist(Tw)); }
    const sim = until => { while (simT < until) { simT += 1 / 60; const t = simT; for (const b of B) { const a = t - b.go; if (a < 0) continue;
        // a quick burst off the heron, then the speed falls away to an easy glide (never to a stop, so they clear the screen)
        const v = b.sp * prof(a);
        b.hd += b.turn / 60; b.x += Math.cos(b.hd) * v / 60; b.y += Math.sin(b.hd) * v / 60;
        b.s = b.sz * (1 + (b.grow - 1) * Math.min(1, a / .7));
        b.live = !(b.x < -60 || b.x > W + 60 || b.y < -60 || b.y > H + 60); } } };
    // the background: the sun opens like a title sequence, rings of the palette telescoping out from its middle
    const sun = [hf.ox + 512 * hf.s, hf.oy + 512 * hf.s], FAR = Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map(p => Math.hypot(p[0] - sun[0], p[1] - sun[1]))) + 4;
    const RING = ['#FFA25A', '#E9675A', '#5A3260', '#2E8C8A', '#17504C'];
    const grainOwn = (x, cnv, mask, F) => { // grain only where this layer has paint
      mask.setTransform(1, 0, 0, 1, 0, 0); mask.clearRect(0, 0, cnv.width, cnv.height); mask.drawImage(cnv, 0, 0);
      x.setTransform(dpr, 0, 0, dpr, 0, 0); grain(x, W, H, F, .11);
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(mask.canvas, 0, 0); x.globalCompositeOperation = 'source-over'; };
    const drawing = (t, f) => {
      const F = Math.floor(END * FPS) + 1 + f, u = t - BG;
      if (t >= BG && !gave) { gave = true; open(); }
      // background picture, drawn opaque: the live scene (its own grain already in it), with the flat rings on top, grained once
      if (F !== sf) { sf = F; scene(sc.getContext('2d'), END + f / FPS, F, { noHeron: true }); }
      oc.setTransform(1, 0, 0, 1, 0, 0); oc.clearRect(0, 0, op.width, op.height); oc.drawImage(sc, 0, 0);
      for (const x of [dc, ac]) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, op.width, op.height); x.setTransform(dpr, 0, 0, dpr, 0, 0); }
      const r0 = telR(u, 0, FAR);
      if (r0 > 0) { RING.forEach((col, k) => { const rr = telR(u, k, FAR); if (rr <= 0) return; dc.fillStyle = col; dc.beginPath(); dc.arc(sun[0], sun[1], rr + 1, 0, T); dc.fill(); });
        grainOwn(dc, dk, bmc, F); oc.setTransform(1, 0, 0, 1, 0, 0); oc.drawImage(dk, 0, 0); }
      telescope(ac, sun[0], sun[1], u, FAR, W, H, (k, al) => { ac.globalAlpha = al; ac.fillStyle = '#000'; ac.fillRect(-W, -H, W * 3, H * 3); ac.globalAlpha = 1; });
      oc.setTransform(1, 0, 0, 1, 0, 0); oc.globalCompositeOperation = 'destination-in'; oc.drawImage(am, 0, 0); oc.globalCompositeOperation = 'source-over';
      // the heron: what hasn't left yet, and the birds that have
      bc.setTransform(1, 0, 0, 1, 0, 0); bc.clearRect(0, 0, bl.width, bl.height); if (t < LASTGO) bc.drawImage(hc, 0, 0); bc.setTransform(dpr, 0, 0, dpr, 0, 0);
      bc.globalCompositeOperation = 'destination-out'; bc.fillStyle = '#000';
      for (const b of B) if (t >= b.go) { bc.beginPath(); bc.arc(b.ox, b.oy, cell * 1.25, 0, T); bc.fill(); }
      bc.globalCompositeOperation = 'source-over';
      for (const b of B) { if (t < b.go || b.live === false) continue;
        b.cx = b.x + rnd(F, b.seed + 11) * .6; b.cy = b.y + rnd(F, b.seed + 13) * .6; b.h = b.hd + rnd(F, b.seed + 17) * .05;
        bird(bc, b, b.ph + (t - b.go) * b.beat * T); }
      grainOwn(bc, bl, bmc, F);
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.drawImage(op, 0, 0); c.drawImage(bl, 0, 0);
      // the wordmark leaves on the same beat
      const q = clamp((t - TO) / .35), e = 1 - Math.pow(1 - q, 3);
      wm.style.opacity = (1 - e).toFixed(3); wm.style.translate = `calc(-50% + ${(rnd(F, 90) * .6).toFixed(2)}px) ${(-28 * e + rnd(F, 91) * .5).toFixed(1)}px`; wm.style.filter = `blur(${(e * 5).toFixed(1)}px)`;
    };
    let lastF = -1;
    const step = now => {
      if (!t0) t0 = now; const t = (now - t0) / 1000, f = Math.floor(t * FPS);
      if (FREEZE != null) { sim(FREEZE); drawing(FREEZE, Math.floor(FREEZE * FPS)); return; }
      sim(t); drawing(t, f);
      const wide = telR(t - BG, TEL.K - 1, FAR) >= FAR * .999;
      if (!wide || (B.some(b => b.live !== false) && t < OPEN + .3)) requestAnimationFrame(step); else end();
    };
    requestAnimationFrame(step);
  }
  window.HERON = HERON;
  Splash.run({ draw: marsh, move: moveML, exit: flock, end: 3.75 });
})();
