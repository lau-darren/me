// The homepage intro: a full-screen qubit you can play with (hover to steer, drag to
// rotate) until you click. Then it π-pulses, collapses to a point and the page fades in.
// Needs qubit.js.
(() => {
  if (!window.Qubit) return;
  const root = document.documentElement;
  // Skip it if the visitor has already seen it this visit, followed a link straight to a
  // section, or prefers reduced motion.
  let show = !matchMedia('(prefers-reduced-motion: reduce)').matches && !location.hash;
  try { if (sessionStorage.getItem('intro-seen')) show = false; } catch (_) {}
  if (!show) return;
  root.classList.add('q-intro');

  const css = document.createElement('style');
  css.textContent = `
    .q-full { position: fixed; inset: 0; z-index: 11; }
    .q-full canvas { display: block; width: 100%; height: 100%; touch-action: none; cursor: pointer; }
    #q-veil { position: fixed; inset: 0; z-index: 10; background: #000; }
    .q-hint { position: fixed; left: 0; right: 0; bottom: 64px; z-index: 12; text-align: center; pointer-events: none;
      font: 10px/2 ui-monospace, "SF Mono", Menlo, monospace; letter-spacing: 0.14em; text-transform: uppercase;
      color: rgba(255,255,255,0.45); transition: opacity .4s; }
    .q-cap { position: fixed; top: 24px; left: 24px; z-index: 12; pointer-events: none; transition: opacity .4s;
      font: 10px/1.6 ui-monospace, "SF Mono", Menlo, monospace; letter-spacing: 0.14em; text-transform: uppercase;
      color: rgba(255,255,255,0.45); }
    @media (max-width: 600px) { .q-cap { top: 16px; left: 16px; } }
    .q-hint b { font-weight: 400; color: #fff; animation: q-blink 2.4s ease-in-out infinite; }
    @keyframes q-blink { 50% { opacity: 0.35; } }
    main { transition: opacity .7s ease, transform .7s ease; }
    .q-intro main { opacity: 0; transform: translateY(8px); }
  `;
  document.head.appendChild(css);

  function start() {
    const box = document.createElement('div');
    box.className = 'q-full';
    box.innerHTML = '<canvas class="qubit" aria-hidden="true"></canvas>';
    const veil = document.createElement('div'); veil.id = 'q-veil';
    const hint = document.createElement('div'); hint.className = 'q-hint';
    hint.innerHTML = 'hover — steer &nbsp;·&nbsp; drag — rotate<br><b>click to enter</b>';
    const cap = document.createElement('div'); cap.className = 'q-cap';
    cap.textContent = 'a Hopf-fibration qubit';
    document.body.append(veil, box, hint, cap);
    const q = Qubit(box.firstChild, { radius: 0.3, labels: true, font: 11 });
    q.clickToMeasure = false;               // a click enters instead
    root.style.overflow = 'hidden';         // the page stays put until you enter

    let started = false, down = null;
    const go = async () => {
      if (started) return; started = true;
      try { sessionStorage.setItem('intro-seen', '1'); } catch (_) {}
      q.interactive = false; hint.style.opacity = 0; cap.style.opacity = 0;
      await q.piPulse(700);
      // collapse to a single point, then reveal the page
      const t0 = performance.now(), D = 600;
      await new Promise(done => {
        const tick = now => {
          const u = Math.min(1, (now - t0) / D);
          q.zoom = 1 - (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
          if (u < 1) requestAnimationFrame(tick); else done();
        };
        requestAnimationFrame(tick);
      });
      box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' });
      root.classList.remove('q-intro'); root.style.overflow = '';
      await veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'ease-in', fill: 'forwards' }).finished;
      box.remove(); veil.remove(); hint.remove(); cap.remove();
      q.stop();
    };
    // a click (not a drag) anywhere enters; Enter or Space works from the keyboard
    addEventListener('pointerdown', e => { if (!started) down = [e.clientX, e.clientY]; });
    addEventListener('pointerup', e => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) go();
      down = null;
    });
    addEventListener('keydown', e => { if (!started && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(); } });
  }

  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
