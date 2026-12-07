// The homepage qubit. The page opens on the full-screen orb, which you can play with
// (hover to steer, drag to rotate, click to measure). Scrolling glides it into the left
// half while the info rises in on the right; after that, scrolling spins it
// and swings the state arm around.
// On phones there's no room beside the text, so it floats up and away instead.
// Needs qubit.js.
(() => {
  if (!window.Qubit) return;
  const ease = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  const clamp01 = x => Math.max(0, Math.min(1, x));

  // "html main" so these win over the page's own main { } rules, which load later
  const css = document.createElement('style');
  css.textContent = `
    canvas.qubit { position: fixed; inset: 0; width: 100vw; height: 100vh; display: block; z-index: 0; touch-action: pan-y; }
    .q-cap { position: fixed; top: 24px; left: 24px; z-index: 3; pointer-events: none;
      font: 12px/1.6 var(--serif); letter-spacing: 0.12em; text-transform: uppercase; color: rgba(255,255,255,0.45); }
    .q-hint { position: fixed; left: 0; right: 0; bottom: 48px; z-index: 3; text-align: center; pointer-events: none;
      font: 12px/2 var(--serif); letter-spacing: 0.12em; text-transform: uppercase; color: rgba(255,255,255,0.45); }
    .q-hint b { font-weight: 400; color: #fff; }
    .q-spacer { height: 100vh; }
    html main { margin: 0 0 0 50vw; width: min(560px, 50vw - 56px); padding: 0 0 48px; }
    html main #about { padding-top: 18vh; }
    @media (max-width: 700px) {
      .q-cap { top: 16px; left: 16px; }
      html main { margin: 0 auto; width: auto; padding: 0 16px 40px; }
      html main #about { padding-top: 0; }
    }
  `;
  document.head.appendChild(css);

  function start() {
    const cv = document.createElement('canvas'); cv.className = 'qubit'; cv.setAttribute('aria-hidden', 'true');
    const cap = document.createElement('div'); cap.className = 'q-cap'; cap.textContent = 'a Hopf-fibration qubit';
    const hint = document.createElement('div'); hint.className = 'q-hint';
    hint.innerHTML = 'hover — steer &nbsp;·&nbsp; drag — rotate &nbsp;·&nbsp; click — measure<br><b>scroll ↓</b>';
    const spacer = document.createElement('div'); spacer.className = 'q-spacer';
    document.body.prepend(cv);
    document.body.append(cap, hint);
    document.querySelector('main').before(spacer);
    const q = Qubit(cv, { radius: 0.3, labels: true, font: 15, family: '"Crimson Pro", Georgia, serif' });
    const mobile = matchMedia('(max-width: 700px)');
    let lastScroll = -1e9;
    addEventListener('scroll', () => { lastScroll = performance.now(); }, { passive: true });

    function tick() {
      const W = innerWidth, H = innerHeight;
      const p = ease(clamp01(scrollY / (H * 0.85)));
      const R0 = 0.3 * Math.min(W, H);
      if (mobile.matches) {
        q.setCenter(0.5, 0.5 - 0.75 * p);
        q.setRadius(R0 / Math.min(W, H));
        cv.style.opacity = 1 - clamp01((p - 0.6) / 0.4);
      } else {
        const R1 = Math.min(0.155 * W, 0.28 * H);
        q.setCenter(0.5 - 0.25 * p, 0.5);
        q.setRadius((R0 + (R1 - R0) * p) / Math.min(W, H));
        cv.style.opacity = 1;
      }
      q.spin = scrollY * 0.0025;          // scrolling turns the orb…
      // …and swings the state arm along a wandering path. The path stays in the upper
      // two-thirds of the sphere: near |1⟩ the state's own Hopf ring balloons off-screen.
      if (performance.now() - lastScroll < 700) {
        const u = scrollY / H;
        const theta = Math.PI * (0.38 + 0.2 * Math.sin(2.1 * u + 1) + 0.08 * Math.sin(5.3 * u));
        const phi = 0.6 + 2.6 * u + 1.2 * Math.sin(1.7 * u);
        q.drive = [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];
      } else q.drive = null;               // stop scrolling and it goes back to precessing
      cap.style.opacity = hint.style.opacity = 1 - clamp01(p * 3);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
