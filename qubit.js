// Reusable Hopf-fibration qubit, drawn into any <canvas>. The canvas is sized by CSS;
// the orb fills it. Same physics and look as the front page orb.
//
//   const q = Qubit(canvas, { radius: 0.3, labels: true, readout: el, compact: false });
//   q.restTheta = 1.2;   // when idle, precess at this polar angle (null = keep current)
//   q.note = 'Experience'; // extra text for the compact readout
//   await q.piPulse();   // Rabi-flip the state by π
//   q.setCenter(0.25, 0.5); q.setRadius(0.2);   // move/resize the orb inside its canvas
//   q.spin = 1.2;        // extra rotation of the view about the vertical axis (e.g. from scrolling)
//   q.drive = [x, y, z]; // while set, the state follows this point (null = back to normal)
(() => {
  window.Qubit = function (canvas, opts = {}) {
    const o = Object.assign({ cx: 0.5, cy: 0.5, radius: 0.3, labels: true, readout: null, compact: false, backdrop: false, font: 11 }, opts);
    const ctx = canvas.getContext('2d');
    let W = 1, H = 1, DPR = 1, R = 1, cx = 0, cy = 0;
    function resize() {
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, canvas.clientWidth); H = Math.max(1, canvas.clientHeight);
      canvas.width = W * DPR; canvas.height = H * DPR;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      R = Math.min(W, H) * o.radius; cx = W * o.cx; cy = H * o.cy;
    }
    new ResizeObserver(resize).observe(canvas);
    resize();

    const api = { restTheta: null, note: '', zoom: 1, spin: 0, drive: null, opts: o };
    let running = true;
    api.stop = () => { running = false; };
    api.setRadius = r => { o.radius = r; R = Math.min(W, H) * r; };
    api.setCenter = (fx, fy) => { o.cx = fx; o.cy = fy; cx = W * fx; cy = H * fy; };
    api.setLabels = (on, font) => { o.labels = on; if (font) o.font = font; };

    // ---------- camera ----------
    let yaw = -0.6, pitch = 0.32, yawV = 0, pitchV = 0;
    function view(x, y, z) {
      const c = Math.cos(yaw + api.spin), s = Math.sin(yaw + api.spin);
      const x1 = x * c - y * s, y1 = x * s + y * c;
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      return [x1, z * cp + y1 * sp, -y1 * cp + z * sp];
    }
    function unview(vx, vy, d) {
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const z = vy * cp + d * sp, y1 = vy * sp - d * cp;
      const c = Math.cos(yaw + api.spin), s = Math.sin(yaw + api.spin);
      return [vx * c + y1 * s, -vx * s + y1 * c, z];
    }
    function project(x, y, z) {
      const [vx, vy, d] = view(x, y, z);
      const s = 1 / (1 - d * 0.18) * R * api.zoom;
      return [cx + vx * s, cy - vy * s, d];
    }

    // ---------- state ----------
    const clamp01 = x => Math.max(0, Math.min(1, x));
    const ease = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    function normalize(v) { const l = Math.hypot(...v) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; }
    function rotate(v, a, ang) {
      const c = Math.cos(ang), s = Math.sin(ang), d = v[0] * a[0] + v[1] * a[1] + v[2] * a[2];
      const x = [a[1] * v[2] - a[2] * v[1], a[2] * v[0] - a[0] * v[2], a[0] * v[1] - a[1] * v[0]];
      return [0, 1, 2].map(i => v[i] * c + x[i] * s + a[i] * d * (1 - c));
    }
    const psi = normalize([0.55, 0.35, 0.76]), target = psi.slice();
    let mouse = null, lastMove = 0, dragging = false, dragDist = 0, last = null;
    let collapsed = 0, outcome = null, flash = 0, pulse = null;

    api.piPulse = (ms = 650) => new Promise(done => {
      let axis = [-psi[1], psi[0], 0];
      if (Math.hypot(...axis) < 1e-3) axis = [1, 0, 0];
      pulse = { t0: performance.now(), ms, psi0: psi.slice(), axis: normalize(axis), done };
    });
    api.measure = () => {
      outcome = Math.random() < (1 + psi[2]) / 2 ? 0 : 1;
      target[0] = 0; target[1] = 0; target[2] = outcome === 0 ? 1 : -1;
      collapsed = 1.6; flash = 1;
    };
    api.interactive = true; api.clickToMeasure = true;

    function local(e) { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    // Hovering maps onto the front hemisphere, but |1⟩ (or |0⟩, once the orb is dragged)
    // can sit just behind the rim, out of reach. So near a pole or its label, lock onto it.
    function nearPole(px, py) {
      for (const z of [1, -1]) {
        const a = project(0, 0, z), b = project(0, 0, z * 1.34);
        const ex = b[0] - a[0], ey = b[1] - a[1];
        const t = clamp01(((px - a[0]) * ex + (py - a[1]) * ey) / (ex * ex + ey * ey || 1));
        if (Math.hypot(px - a[0] - t * ex, py - a[1] - t * ey) < 0.14 * R) return z;
      }
      return 0;
    }
    function steerTo(px, py) {
      const pole = nearPole(px, py);
      if (pole) { target[0] = 0; target[1] = 0; target[2] = pole; return; }
      let vx = (px - cx) / R, vy = -(py - cy) / R;
      const r = Math.hypot(vx, vy);
      if (r > 1) { vx /= r; vy /= r; }
      const w = unview(vx, vy, Math.sqrt(Math.max(0, 1 - vx * vx - vy * vy)));
      target[0] = w[0]; target[1] = w[1]; target[2] = w[2]; normalize(target);
    }
    canvas.addEventListener('pointerdown', e => {
      if (!api.interactive) return;
      dragging = true; dragDist = 0; last = [e.clientX, e.clientY];
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      if (!api.interactive) return;
      mouse = local(e); lastMove = performance.now();
      if (dragging) {
        const dx = e.clientX - last[0], dy = e.clientY - last[1];
        dragDist += Math.abs(dx) + Math.abs(dy);
        if (dragDist > 6) { yawV = dx * 0.006; pitchV = dy * 0.006; }
        last = [e.clientX, e.clientY];
      }
    });
    canvas.addEventListener('pointerup', () => { if (dragging && dragDist <= 6 && !pulse && api.clickToMeasure) api.measure(); dragging = false; });
    canvas.addEventListener('pointerleave', () => { mouse = null; });

    // ---------- drawing ----------
    const LV = 16, AMAX = 0.95;
    const newLayers = () => Array.from({ length: LV }, () => new Path2D());
    function seg(L, a, b, alpha) {
      if (alpha <= 0.01) return;
      const li = Math.min(LV - 1, Math.floor(alpha / AMAX * LV));
      L[li].moveTo(a[0], a[1]); L[li].lineTo(b[0], b[1]);
    }
    function strokeLayers(L, lw) {
      ctx.lineWidth = lw;
      for (let i = 0; i < LV; i++) { ctx.strokeStyle = `rgba(255,255,255,${(i + 0.5) / LV * AMAX})`; ctx.stroke(L[i]); }
    }
    const depthA = d => 0.07 + clamp01((d + 1) / 2) * 0.55;
    function dot(p, size, alpha) { ctx.fillStyle = `rgba(255,255,255,${alpha})`; ctx.fillRect(p[0] - size / 2, p[1] - size / 2, size, size); }

    const HS = 0.5, HOPF = [];
    [[0.2, 12], [0.42, 22]].forEach(([lat, n], li) => {
      for (let i = 0; i < n; i++) HOPF.push([lat * Math.PI, (i / n) * Math.PI * 2 + li * 0.4]);
    });
    function fiberPoint(theta, phi, chi) {
      const c = Math.cos(theta / 2), s = Math.sin(theta / 2);
      const den = 1 - s * Math.sin(phi + chi);
      if (den < 0.03) return null;
      const k = HS / den;
      return [c * Math.cos(chi) * k, c * Math.sin(chi) * k, s * Math.cos(phi + chi) * k];
    }
    function drawFiber(L, theta, phi, M, w, maxR) {
      let prevP = null;
      for (let j = 0; j <= M; j++) {
        const q = fiberPoint(theta, phi, j / M * Math.PI * 2);
        if (!q || Math.hypot(...q) > maxR) { prevP = null; continue; }
        const p = project(...q);
        if (prevP) seg(L, prevP, p, depthA((p[2] + prevP[2]) / 2) * w);
        prevP = p;
      }
    }
    function drawHopf(now) {
      ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.arc(cx, cy, R * api.zoom, 0, Math.PI * 2); ctx.stroke();
      const L = newLayers(), dots = [], tphase = now * 0.0004;
      for (let i = 0; i < HOPF.length; i++) {
        const [th, ph] = HOPF[i];
        const n = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
        const d2 = (n[0] - psi[0]) ** 2 + (n[1] - psi[1]) ** 2 + (n[2] - psi[2]) ** 2;
        const w = (0.35 + 1.1 * Math.exp(-d2 / 0.3)) * (1 + flash * 0.8);
        drawFiber(L, th, ph, 110, w, 2.2);
        const q = fiberPoint(th, ph, tphase + i * 0.7);
        if (q) dots.push([project(...q), w]);
      }
      strokeLayers(L, 0.65);
      for (const [p, w] of dots) { const f = (p[2] + 1) / 2; dot(p, 1 + f * 1.4, Math.min(1, (0.2 + f * 0.8) * w)); }
      const theta = Math.acos(Math.max(-1, Math.min(1, psi[2]))), phi = Math.atan2(psi[1], psi[0]);
      const Lp = newLayers();
      drawFiber(Lp, theta, phi, 200, 1.6, 3);
      strokeLayers(Lp, 1.3);
      const q = fiberPoint(theta, phi, tphase * 2.5);
      if (q && Math.hypot(...q) < 3) dot(project(...q), 4, 1);
    }

    let prev = performance.now();
    function frame(now) {
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      yaw += yawV; pitch += pitchV;
      pitch = Math.max(-1.2, Math.min(1.2, pitch));
      yawV *= dragging ? 0.5 : 0.94; pitchV *= dragging ? 0.5 : 0.9;
      yaw += dt * 0.06;

      if (pulse) {
        const u = clamp01((now - pulse.t0) / pulse.ms);
        const p = rotate(pulse.psi0, pulse.axis, Math.PI * ease(u));
        for (let i = 0; i < 3; i++) { psi[i] = p[i]; target[i] = p[i]; }
        flash = Math.max(flash, 0.7 * Math.sin(Math.PI * u));
        if (u >= 1) { const d = pulse.done; pulse = null; d(); }
      } else if (collapsed > 0) {
        collapsed -= dt; if (collapsed <= 0) outcome = null;
      } else if (api.drive && !dragging) {
        for (let i = 0; i < 3; i++) target[i] = api.drive[i];
        normalize(target);
      } else if (mouse && !dragging && now - lastMove < 2500) {
        steerTo(mouse[0], mouse[1]);
      } else if (!dragging) {
        // Larmor precession about z, optionally pinned to a polar angle
        let phi = Math.atan2(target[1], target[0]) + dt * 0.7;
        let theta = api.restTheta != null ? api.restTheta : Math.acos(Math.max(-1, Math.min(1, target[2])));
        if (api.restTheta != null && Math.hypot(target[0], target[1]) < 1e-3) phi = yaw;
        target[0] = Math.sin(theta) * Math.cos(phi); target[1] = Math.sin(theta) * Math.sin(phi); target[2] = Math.cos(theta);
      }
      const k = 1 - Math.pow(0.0015, dt);
      if (!pulse) for (let i = 0; i < 3; i++) psi[i] += (target[i] - psi[i]) * k;
      normalize(psi);
      flash = Math.max(0, flash - dt * 1.5);

      ctx.clearRect(0, 0, W, H);
      if (o.backdrop) {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 2.1);
        g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(0.7, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
      drawHopf(now);

      const axis = (v, alpha, dash) => {
        const a = project(-v[0] * 1.18, -v[1] * 1.18, -v[2] * 1.18), b = project(v[0] * 1.18, v[1] * 1.18, v[2] * 1.18);
        ctx.setLineDash(dash); ctx.strokeStyle = `rgba(255,255,255,${alpha})`; ctx.lineWidth = 0.6;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      };
      axis([0, 0, 1], 0.5, [2, 4]); axis([1, 0, 0], 0.18, [2, 6]); axis([0, 1, 0], 0.18, [2, 6]);
      ctx.setLineDash([]);

      if (o.labels) {
        ctx.font = `${o.font}px ${o.family || 'ui-monospace, "SF Mono", Menlo, monospace'}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const label = (txt, v, alpha) => { const p = project(...v); ctx.fillStyle = `rgba(255,255,255,${alpha})`; ctx.fillText(txt, p[0], p[1]); };
        label('|0⟩', [0, 0, 1.34], outcome === 0 ? 1 : 0.8);
        label('|1⟩', [0, 0, -1.34], outcome === 1 ? 1 : 0.8);
        label('|+⟩', [1.32, 0, 0], 0.3);
        label('|+i⟩', [0, 1.32, 0], 0.3);
      }

      const or = project(0, 0, 0), tip = project(psi[0], psi[1], psi[2]), foot = project(psi[0], psi[1], 0);
      ctx.setLineDash([1.5, 3]); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(or[0], or[1]); ctx.lineTo(foot[0], foot[1]); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(or[0], or[1]); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(tip[0], tip[1], 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(255,255,255,${0.25 + 0.2 * Math.sin(now * 0.004)})`;
      ctx.beginPath(); ctx.arc(tip[0], tip[1], 9 + flash * 30, 0, Math.PI * 2); ctx.stroke();
      ctx.fillRect(or[0] - 1.5, or[1] - 1.5, 3, 3);

      if (o.readout) {
        const theta = Math.acos(Math.max(-1, Math.min(1, psi[2])));
        let phi = Math.atan2(psi[1], psi[0]); if (phi < 0) phi += Math.PI * 2;
        const a0 = Math.cos(theta / 2), a1 = Math.sin(theta / 2), p0 = a0 * a0;
        const eq = `|ψ⟩ = ${a0.toFixed(2)}|0⟩ + e<sup>i·${phi.toFixed(2)}</sup>${a1.toFixed(2)}|1⟩`;
        o.readout.innerHTML = o.compact
          ? `${eq}<br>${outcome !== null ? `measured → |${outcome}⟩` : (api.note || `P(0) ${p0.toFixed(2)}`)}`
          : `<b>${eq}</b><br>θ ${theta.toFixed(3)} &nbsp; φ ${phi.toFixed(3)}<br>P(0) ${p0.toFixed(2)}` +
            (outcome !== null ? `<br><b>measured → |${outcome}⟩</b>` : '<br>&nbsp;');
      }
      if (running) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return api;
  };
})();
