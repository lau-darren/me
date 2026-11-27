// Pixel spacetime: an 8-bit background for the info page.
//
// A faint lattice of spacetime is bent by planets (gravitational lensing: every pixel
// samples the grid from a point pushed away from each mass, so lines bow in toward it).
// Planets only ever live in the side margins, never over the text column. They wander
// on their own, spin, and react when clicked:
//   - any planet: darts away from the cursor, spins up, and its gravity briefly surges
//     (the warp around it deepens) as it sends out a gravitational wave
//   - the ringed giant: also captures a new moon
//   - the binary pair: spirals in, chirping faster and faster, merges with a big wave,
//     then slowly drifts apart again
// Clicking empty space sends out your own ripple that glints like water.
(() => {
  const CELL = 5;          // screen px per "8-bit" pixel
  const G = 9;             // grid spacing, in 8-bit pixels
  const COLUMN = 310;      // half-width (screen px) of the keep-out zone around the text
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const cv = document.createElement('canvas');
  cv.id = 'spacetime';
  cv.setAttribute('aria-hidden', 'true');
  const style = document.createElement('style');
  style.textContent = `#spacetime { position: fixed; left: 0; top: 0; z-index: 0; pointer-events: none;
    image-rendering: pixelated; image-rendering: crisp-edges; }`;
  document.head.appendChild(style);

  let ctx, lw, lh, img, buf;
  function resize() {
    lw = Math.max(1, Math.ceil(innerWidth / CELL)); lh = Math.max(1, Math.ceil(innerHeight / CELL));
    cv.width = lw; cv.height = lh;
    cv.style.width = lw * CELL + 'px'; cv.style.height = lh * CELL + 'px';
    img = ctx.createImageData(lw, lh);
    buf = new Uint32Array(img.data.buffer);
  }

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
  const white = a => ((Math.min(255, a * 255) | 0) << 24 | 0xffffff) >>> 0;
  // pixel in a colour [r,g,b] (ImageData is little-endian ABGR)
  const tint = (a, c) => ((Math.min(255, a * 255) | 0) << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0;
  const mixWhite = (c, k) => c.map(v => Math.round(v + (255 - v) * k));
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------- bodies ----------
  // kind: 'wander' roams a margin lane; 'moon' orbits a parent; 'bin' is half of a binary.
  const bodies = [];
  function mk(o) {
    const b = Object.assign({ x: -999, y: -999, vx: 0, vy: 0, tx: 0, ty: 0, ttl: 0, pulse: 0, glow: 0,
      spin: rand(0, 6), spinBase: rand(0.25, 0.6), spinBoost: 0, seed: Math.random(), hidden: true, placed: false }, o);
    b.m0 = b.m;
    b.rgb = hex(b.col || '#ffffff');
    bodies.push(b);
    return b;
  }
  const giant = mk({ kind: 'wander', lane: 'R', r: 10, m: 130, ring: true, reach: 24, skin: 'bands', speed: 5, col: '#e9c88f' });
  mk({ kind: 'moon', parent: giant, r: 2, m: 8, rad: 20, w: 0.6, ang: 0, tilt: 0.35, skin: 'plain', col: '#d8d4cc' });
  mk({ kind: 'wander', lane: 'L', r: 7, m: 80, skin: 'craters', speed: 8, col: '#d98b6c' });
  mk({ kind: 'wander', lane: 'L', r: 4, m: 34, ring: true, reach: 8, skin: 'ice', speed: 12, col: '#9fd3e6' });
  mk({ kind: 'wander', lane: 'L', r: 3, m: 20, skin: 'plain', speed: 17, col: '#c3abe6' });
  mk({ kind: 'wander', lane: 'R', r: 4, m: 30, skin: 'craters', speed: 14, col: '#a9d3a0' });
  mk({ kind: 'wander', lane: 'R', r: 2, m: 10, skin: 'plain', speed: 22, col: '#eeb1c4' });
  // the binary: an invisible barycentre that wanders, with two stars orbiting it
  const bary = mk({ kind: 'wander', lane: 'L', r: 11, m: 0, invisible: true, speed: 7,
    rad: 7, ang: 0, merging: false, merged: 0, nextChirp: 2 });
  const binA = mk({ kind: 'bin', parent: bary, side: 0, r: 3, m: 26, skin: 'plain', col: '#ffe4a8' });
  const binB = mk({ kind: 'bin', parent: bary, side: 1, r: 3, m: 26, skin: 'plain', col: '#b9d2ff' });

  // ---------- ripples (gravitational waves) ----------
  const ripples = [];
  const SPEED = 50, WIDTH = 5, LIFE = 3.2;
  function addRipple(x, y, amp) { ripples.push({ x, y, amp, t0: t }); if (ripples.length > 10) ripples.shift(); }

  // ---------- motion ----------
  function laneBounds(b) {
    const mid = lw / 2, col = COLUMN / CELL, pad = (b.reach || b.r) + 2;   // reach covers rings and moons
    return b.lane === 'L' ? [pad, mid - col - pad] : [mid + col + pad, lw - pad];
  }
  function step(dt) {
    for (const b of bodies) {
      b.pulse = Math.max(0, b.pulse - dt * 0.7);
      b.glow = Math.max(0, b.glow - dt * 1.5);
      b.spinBoost *= Math.pow(0.25, dt);
      b.spin += (b.spinBase + b.spinBoost) * dt;
      b.m = b.m0 * (1 + 2.2 * b.pulse);

      if (b.kind === 'wander') {
        const [x0, x1] = laneBounds(b), y1 = lh - ((b.reach || b.r) * 0.6 + 2);
        // a page can clear the top of the left lane (e.g. for a qubit orb there)
        const clearTop = b.lane === 'L' ? (+document.documentElement.dataset.orbclear || 0) / CELL + (b.reach || b.r) : 0;
        const y0 = Math.max((b.reach || b.r) * 0.6 + 2, clearTop);
        b.hidden = x1 <= x0;               // margin too narrow (phones): this planet sits out
        if (b.hidden) continue;
        if (!b.placed) { b.x = rand(x0, x1); b.y = rand(y0, y1); b.placed = true; }
        b.ttl -= dt;
        if (b.ttl <= 0 || b.tx < x0 || b.tx > x1 || b.ty < y0 || Math.hypot(b.tx - b.x, b.ty - b.y) < 3) {
          b.tx = rand(x0, x1); b.ty = rand(y0, y1); b.ttl = rand(3, 8);
        }
        // swim toward a wandering target, like a fish
        const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy) || 1;
        const acc = b.speed * 1.4;
        b.vx += dx / d * acc * dt; b.vy += dy / d * acc * dt;
        // a little sideways wobble keeps the paths organic
        b.vx += Math.sin(t * 1.3 + b.seed * 20) * b.speed * 0.3 * dt;
        b.vy += Math.cos(t * 1.1 + b.seed * 30) * b.speed * 0.3 * dt;
        // keep clear of each other
        for (const o of bodies) {
          if (o === b || o.kind !== 'wander' || o.hidden) continue;
          const ex = b.x - o.x, ey = b.y - o.y, e = Math.hypot(ex, ey) || 1, min = b.r + o.r + 8;
          if (e < min) { b.vx += ex / e * (min - e) * 6 * dt; b.vy += ey / e * (min - e) * 6 * dt; }
        }
        // soft walls: the text column and the screen edges push back hard
        if (b.x < x0) b.vx += (x0 - b.x) * 14 * dt;
        if (b.x > x1) b.vx -= (b.x - x1) * 14 * dt;
        if (b.y < y0) b.vy += (y0 - b.y) * 14 * dt;
        if (b.y > y1) b.vy -= (b.y - y1) * 14 * dt;
        const lim = b.speed * (1.5 + 5 * b.pulse), sp = Math.hypot(b.vx, b.vy);
        if (sp > lim) { b.vx *= lim / sp; b.vy *= lim / sp; }
        b.vx *= 1 - 0.6 * dt; b.vy *= 1 - 0.6 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
        // never let anything sit over the text, even mid-flight
        b.x = Math.min(Math.max(b.x, x0 - 1), x1 + 1);
      }
    }
    // moons and binaries follow their parents
    for (const b of bodies) {
      if (b.kind === 'moon') {
        b.hidden = b.parent.hidden; b.ang += b.w * dt;
        b.x = b.parent.x + Math.cos(b.ang) * b.rad;
        b.y = b.parent.y + Math.sin(b.ang) * b.rad * b.tilt;
      }
    }
    stepBinary(dt);
  }

  function stepBinary(dt) {
    const B = bary;
    if (B.merging) {
      B.rad -= B.rad * dt * 1.6;                       // inspiral
      if (B.rad < 1.4) { B.merging = false; B.merged = 3.5; addRipple(B.x, B.y, 2); binA.glow = 1; binA.pulse = 1; }
    } else if (B.merged > 0) {
      B.merged -= dt;
    } else {
      B.rad += (7 - B.rad) * dt * 0.5;                 // drift apart again
    }
    const w = 1.3 * Math.pow(7 / Math.max(B.rad, 1), 1.5);
    B.ang += w * dt;
    // gravitational waves: faint and slow normally, a rising chirp while merging
    B.nextChirp -= dt;
    if (B.nextChirp <= 0 && !B.hidden) {
      addRipple(B.x, B.y, B.merging ? 0.6 : 0.3);
      B.nextChirp = B.merging ? Math.max(0.12, Math.PI / w) : 2.6;
    }
    const merged = B.merged > 0;
    binA.r = merged ? 4 : 3; binA.m0 = merged ? 52 : 26;
    for (const s of [binA, binB]) {
      s.hidden = B.hidden || (merged && s === binB);
      const a = B.ang + s.side * Math.PI, rr = merged ? 0 : B.rad;
      s.x = B.x + Math.cos(a) * rr; s.y = B.y + Math.sin(a) * rr * 0.8;
    }
  }

  // ---------- interaction ----------
  function bodyAt(px, py) {
    let best = null, bd = Infinity;
    for (const b of bodies) {
      if (b.hidden || b.invisible) continue;
      const d = Math.hypot(px - b.x, py - b.y);
      if (d < b.r + 4 && d < bd) { best = b; bd = d; }
    }
    return best;
  }
  function poke(b, px, py) {
    const target = b.kind === 'wander' ? b : b.kind === 'bin' ? bary : b.parent;
    const dx = target.x - px, dy = target.y - py, d = Math.hypot(dx, dy) || 1;
    target.vx += dx / d * 45; target.vy += dy / d * 45;          // dart away
    target.ttl = 0;
    b.pulse = 1; b.glow = 1; b.spinBoost = 7;
    addRipple(b.x, b.y, 1.4);
    if (b === giant || b.parent === giant) {                      // capture a new moon
      const moons = bodies.filter(o => o.kind === 'moon');
      if (moons.length >= 4) bodies.splice(bodies.indexOf(moons[0]), 1);
      mk({ kind: 'moon', parent: giant, r: Math.random() < 0.5 ? 1 : 2, m: 6, rad: rand(13, 22),
        w: rand(0.4, 1.1) * (Math.random() < 0.5 ? -1 : 1), ang: rand(0, 6), tilt: rand(0.25, 0.6), skin: 'plain', glow: 1,
        col: ['#d8d4cc', '#c9b8a0', '#b8c8d8'][Math.floor(rand(0, 3))] });
    }
    if (b.kind === 'bin' && !bary.merging && bary.merged <= 0) { bary.merging = true; bary.nextChirp = 0; }
  }

  addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('a, button, .qubit')) return;
    // no ripples from clicks on the text: anywhere in the text column (or the calm band behind it)
    const main = document.querySelector('main'), r = main && main.getBoundingClientRect();
    if (r && e.clientX >= r.left && e.clientX <= r.right) return;
    if (Math.abs(e.clientX - innerWidth / 2) < COLUMN) return;
    const px = e.clientX / CELL, py = e.clientY / CELL, b = bodyAt(px, py);
    if (b) poke(b, px, py); else addRipple(px, py, 1);
    if (reduceMotion) requestAnimationFrame(frame);
  });
  addEventListener('pointermove', e => {
    const over = !e.target.closest('a, button, .qubit') && bodyAt(e.clientX / CELL, e.clientY / CELL);
    document.documentElement.style.cursor = over ? 'pointer' : '';
  });

  // ---------- render ----------
  function calmAt(i) {   // the grid is quieter behind the text column
    const half = 300 / CELL, edge = 70 / CELL;
    return 0.3 + 0.7 * Math.min(1, Math.max(0, (Math.abs(i - lw / 2) - half) / edge));
  }
  function put(x, y, a, c) { if (x >= 0 && y >= 0 && x < lw && y < lh) buf[y * lw + x] = c ? tint(a, c) : white(a); }

  let t = 0, last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    for (let i = ripples.length - 1; i >= 0; i--) if (t - ripples[i].t0 > LIFE) ripples.splice(i, 1);
    step(dt);

    // ripples jostle planets as their wavefront passes
    for (const rp of ripples) {
      const R = (t - rp.t0) * SPEED, decay = 1 - (t - rp.t0) / LIFE;
      for (const b of bodies) {
        if (b.kind !== 'wander' || b.hidden) continue;
        const dx = b.x - rp.x, dy = b.y - rp.y, d = Math.hypot(dx, dy) || 1;
        if (d < 2) continue;
        const w = Math.exp(-(((d - R) / WIDTH) ** 2)) * rp.amp * decay;
        b.vx += dx / d * w * 220 * dt / Math.sqrt(b.m0 + 10); b.vy += dy / d * w * 220 * dt / Math.sqrt(b.m0 + 10);
      }
    }

    // spacetime lattice, lensed by every mass and rippled by every wave
    const masses = bodies.filter(b => !b.hidden && b.m > 0);
    const rs = ripples.map(rp => ({ x: rp.x, y: rp.y, R: (t - rp.t0) * SPEED, k: rp.amp * (1 - (t - rp.t0) / LIFE) }));
    let idx = 0;
    for (let j = 0; j < lh; j++) {
      for (let i = 0; i < lw; i++, idx++) {
        const calm = calmAt(i);
        let qx = i, qy = j, flash = 0, well = 0;
        for (let n = 0; n < masses.length; n++) {
          const b = masses[n], vx = i - b.x, vy = j - b.y, r2 = vx * vx + vy * vy;
          const f = b.m / (r2 + 30);
          qx += vx * f; qy += vy * f;
          well += b.m / (r2 + 60);
        }
        for (let n = 0; n < rs.length; n++) {
          const r = rs[n], vx = i - r.x, vy = j - r.y, d = Math.sqrt(vx * vx + vy * vy) || 1;
          const s = (d - r.R) / WIDTH, env = Math.exp(-s * s) * r.k;
          if (env < 0.01) continue;
          const disp = Math.sin(s * 2.4) * env * 3.2;
          qx += vx / d * disp; qy += vy / d * disp;
          flash += env;
        }
        const mx = ((qx % G) + G) % G, my = ((qy % G) + G) % G;
        const onX = mx < 1, onY = my < 1;
        // lines brighten as they're pulled into a well, so the curvature reads clearly
        const boost = 1 + Math.min(1.6, well * 1.4);
        let a = (onX && onY ? 0.15 : (onX || onY) ? 0.06 : 0) * calm * boost;
        const h = hash(Math.floor(qx * 0.7), Math.floor(qy * 0.7));
        if (h < 0.0035) a = Math.max(a, (0.18 + 0.14 * Math.sin(t * 1.7 + h * 9e4)) * calm);
        if (flash > bayer(i, j) * 1.6) a = Math.max(a, (0.1 + flash * 0.45) * (0.5 + 0.5 * calm));
        buf[idx] = a > 0 ? white(a) : 0;
      }
    }

    for (const b of bodies) if (!b.hidden && !b.invisible) drawBody(b);
    ctx.putImageData(img, 0, 0);
    if (!reduceMotion) requestAnimationFrame(frame);
  }

  function drawBody(b) {
    const cx = Math.round(b.x), cy = Math.round(b.y), r = b.r;
    const lit = mixWhite(b.rgb, b.glow * 0.7), ringCol = mixWhite(b.rgb, 0.35);
    const ring = b.ring ? { a: r * 1.95, b: r * 0.42 } : null;
    const drawRing = front => {
      if (!ring) return;
      for (let y = -Math.ceil(ring.b) - 1; y <= ring.b + 1; y++) for (let x = -Math.ceil(ring.a) - 1; x <= ring.a + 1; x++) {
        const e = (x / ring.a) ** 2 + (y / ring.b) ** 2;
        if (e < 0.62 || e > 1) continue;
        if ((y >= 0) !== front) continue;
        if (!front && x * x + y * y <= r * r) continue;   // hidden behind the planet
        if (bayer(cx + x, cy + y) < 0.7) put(cx + x, cy + y, (e > 0.8 ? 0.5 : 0.32) + b.glow * 0.3, ringCol);
      }
    };
    drawRing(false);
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d2 = x * x + y * y;
      if (d2 > r * r + r * 0.3) continue;
      const nz = Math.sqrt(Math.max(0, r * r - d2)) / r, nx = x / r, ny = y / r;
      const light = Math.max(0, -0.55 * nx - 0.5 * ny + 0.67 * nz);
      // surface features turn with the planet's spin
      const lon = Math.atan2(nx, nz) + b.spin, lat = Math.asin(Math.max(-1, Math.min(1, ny)));
      let surf = 1;
      if (b.skin === 'bands') surf = Math.sin(lat * 7 + 0.7 * Math.sin(lon * 2)) < -0.35 ? 0.55 : 1;
      else if (b.skin === 'craters') surf = Math.sin(lon * 3 + b.seed * 10) * Math.sin(lat * 4 + b.seed * 7) > 0.5 ? 0.45 : 1;
      else if (b.skin === 'ice') surf = Math.abs(ny) > 0.55 ? 1.4 : Math.sin(lon * 4) > 0.6 ? 0.6 : 1;
      const shade = light * surf + b.glow * 0.6;
      const th = bayer(cx + x, cy + y);
      put(cx + x, cy + y, shade > th ? 0.8 + b.glow * 0.2 : shade > th * 0.45 ? 0.26 : 0.04, lit);
    }
    drawRing(true);
  }

  function start() {
    document.body.prepend(cv);
    ctx = cv.getContext('2d');
    resize();
    addEventListener('resize', resize);
    requestAnimationFrame(frame);
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
