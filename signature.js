// The name signs itself the first time you scroll down to it: "Darren Lau" is written
// out in a script hand with a flourish underneath, then settles into the Crimson Pro heading.
// Plays once per page load. Skipped if reduced motion is on or the name is already on
// screen when the page loads.
(() => {
  const h1 = document.querySelector('#about h1');
  if (!h1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const NAME = h1.textContent.trim();
  const SCRIPT = '"Mrs Saint Delafield", cursive';
  const SVGNS = 'http://www.w3.org/2000/svg';
  const ease = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  const easeOut = u => 1 - Math.pow(1 - u, 3);

  const css = document.createElement('style');
  css.textContent = `
    #about h1 { position: relative; }
    #about h1 .ch { display: inline-block; white-space: pre; }
    #about h1.sig-wait .ch { opacity: 0; }
    #about h1 + .role { transition: opacity 0.8s ease 0.3s; }
    #about h1.sig-wait + .role { opacity: 0; transition: none; }
    #about h1.sig-settle .ch { animation: sig-ch 0.7s cubic-bezier(.2,.7,.2,1) both; }
    @keyframes sig-ch { from { opacity: 0; filter: blur(6px); transform: translateY(3px); } to { opacity: 1; filter: none; transform: none; } }
    svg.sig { position: absolute; left: -0.06em; top: 0; width: 1px; height: 1px; overflow: visible; pointer-events: none; }
    svg.sig text { font-family: ${SCRIPT}; fill: #fff; stroke: #fff; stroke-width: 0.6; }
    svg.sig .swash { fill: none; stroke: #fff; stroke-width: 1.4; stroke-linecap: round; }
    svg.sig.out { transition: opacity 0.6s ease, filter 0.6s ease, transform 0.6s ease; opacity: 0; filter: blur(5px); transform: translateY(-4px); }
  `;
  document.head.appendChild(css);

  // Split the heading into letters so they can settle in one by one.
  h1.setAttribute('aria-label', NAME);
  h1.textContent = '';
  [...NAME].forEach((c, i) => {
    const s = document.createElement('span');
    s.className = 'ch'; s.setAttribute('aria-hidden', 'true');
    s.textContent = c; s.style.animationDelay = `${i * 35}ms`;
    h1.appendChild(s);
  });

  // Wait until orb.js has put its full-screen spacer above the info (it does so on
  // DOMContentLoaded), then decide. Already on screen (reload mid-page): just show the name.
  let played = false;
  function init() {
    if (h1.getBoundingClientRect().top < innerHeight * 0.85) return;
    h1.classList.add('sig-wait');
    addEventListener('scroll', check, { passive: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(init));
  else setTimeout(init);

  function check() {
    if (played || h1.getBoundingClientRect().top > innerHeight * 0.75) return;
    played = true;
    removeEventListener('scroll', check);
    play();
  }

  async function play() {
    const F = parseFloat(getComputedStyle(h1).fontSize);
    try { await document.fonts.load(`${Math.round(F * 2)}px ${SCRIPT}`); } catch (_) {}
    if (!document.fonts.check(`${Math.round(F * 2)}px ${SCRIPT}`)) return settle(null);

    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'sig'); svg.setAttribute('aria-hidden', 'true');
    const id = 'sig' + Math.random().toString(36).slice(2, 7);
    svg.innerHTML = `
      <defs>
        <linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/>
        </linearGradient>
        <mask id="${id}m" maskUnits="userSpaceOnUse" x="-50" y="-200" width="4000" height="600">
          <rect x="-50" y="-200" height="600" width="0" fill="url(#${id}g)"/>
        </mask>
      </defs>
      <text mask="url(#${id}m)"></text>
      <path class="swash"/>`;
    const text = svg.querySelector('text');
    text.textContent = NAME;
    text.setAttribute('font-size', (F * 2).toFixed(1));
    text.setAttribute('y', (F * 0.98).toFixed(1));
    h1.appendChild(svg);

    let bb = text.getBBox();
    // keep the signature (and its flourish) inside the column on narrow screens
    const fit = h1.clientWidth / (bb.width * 1.12);
    if (fit < 1) {
      text.setAttribute('font-size', (F * 2 * fit).toFixed(1));
      text.setAttribute('y', (F * 0.98 * (0.5 + fit / 2)).toFixed(1));
      bb = text.getBBox();
    }
    const wipe = svg.querySelector('rect'), grad = svg.querySelector('linearGradient');
    // Flourish: from under the "D", a long shallow stroke that kicks up past the "u".
    const x0 = bb.x + bb.width * 0.08, x1 = bb.x + bb.width * 1.06;
    const yb = bb.y + bb.height * 0.86;
    const swash = svg.querySelector('.swash');
    swash.setAttribute('d',
      `M ${x0} ${yb + F * 0.08} C ${x0 + bb.width * 0.35} ${yb + F * 0.22}, ` +
      `${x0 + bb.width * 0.75} ${yb + F * 0.06}, ${x1} ${yb - F * 0.28}`);
    const len = swash.getTotalLength();
    swash.style.strokeDasharray = len; swash.style.strokeDashoffset = len;

    const EDGE = F * 0.9, WRITE = 1500, FLOURISH = 450;
    const t0 = performance.now();
    function frame(now) {
      const t = now - t0;
      // the pen moves a little unevenly, like a real hand
      const u = Math.min(1, t / WRITE);
      const w = ease(u) * 0.92 + u * 0.08;
      const x = bb.x - 4 + w * (bb.width + EDGE + 8);
      wipe.setAttribute('width', Math.max(0, x + 50));
      grad.setAttribute('x1', x - EDGE); grad.setAttribute('x2', x);
      const v = Math.max(0, Math.min(1, (t - WRITE * 0.85) / FLOURISH));
      swash.style.strokeDashoffset = len * (1 - easeOut(v));
      if (t < WRITE * 0.85 + FLOURISH) requestAnimationFrame(frame);
      else setTimeout(() => settle(svg), 550);
    }
    requestAnimationFrame(frame);
  }

  function settle(svg) {
    h1.classList.remove('sig-wait');
    h1.classList.add('sig-settle');
    if (svg) { svg.classList.add('out'); setTimeout(() => svg.remove(), 700); }
  }
})();
