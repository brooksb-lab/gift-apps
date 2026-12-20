// Opening animation player. Each app's splash.js gives it a draw(c, W, H, t) for a canvas (so Safari can't cut a moving
// shape at an edge) and the moves for its wordmark. Everything runs off one clock that never jumps when the app is busy
// loading. A tap skips it. Reduce Motion gets the finished picture. base.css fades the splash out if this never runs.
window.Splash = { T: Math.PI*2, clamp: x => Math.max(0, Math.min(1, x)), seg: (t, a, b) => Math.max(0, Math.min(1, (t-a)/(b-a))),
  out: x => 1 - Math.pow(1-x, 3), outQ: x => 1 - Math.pow(1-x, 5), io: x => x < .5 ? 4*x*x*x : 1 - Math.pow(-2*x + 2, 3)/2,
  run({ draw, word, end, speed = 1.25 }){
    const el = document.querySelector('.splash'), cv = el && el.querySelector('canvas'); if (!cv) return;
    const W = el.clientWidth, H = el.clientHeight, dpr = Math.min(3, devicePixelRatio || 1), c = cv.getContext('2d');
    cv.width = W*dpr; cv.height = H*dpr;
    const paint = t => { c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1; draw(c, W, H, t); };
    let t = 0, last = 0, gone = false, over = false;
    const leave = () => { if (gone) return; gone = true; el.classList.add('done'); setTimeout(() => { over = true; el.remove(); }, 520); };
    addEventListener('pointerdown', leave, { once:true, passive:true });
    setTimeout(leave, 5000);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches){ paint(60.3); setTimeout(leave, 900); return; }
    const moves = word(el.querySelector('.wm')).map(([n, frames, delay, duration, easing]) => { const a = n.animate(frames, { delay, duration, easing, fill:'both' }); a.pause(); return a; });
    const step = now => {
      if (over) return;
      if (last) t += Math.min(.05, (now-last)/1000)*speed; last = now;
      paint(t); moves.forEach(a => { a.currentTime = t*1000; });
      if (t > end) leave();
      requestAnimationFrame(step);
    };
    paint(0); requestAnimationFrame(step);
  } };
