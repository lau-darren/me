// Temporary font picker for choosing a typeface. Shared by index.html and info.html;
// the choice is remembered across both pages. Delete this file and its <script> tags
// once a font is chosen, then hard-code the winner's values into the CSS variables.
(() => {
  // Every option sets the whole page: name, body text and the small labels
  // (nav, section titles, dates). Only the |ψ⟩ readout stays monospaced.
  const FONTS = [
    { id: 'smokum', label: 'Smokum + Caprasimo', display: '"Smokum", serif', family: '"Caprasimo", serif', displayWeight: 400,
      vars: 'normal', labelSize: '11px', labelTrack: '0.08em', labelCase: 'uppercase', titleScale: 1.5 },
    { id: 'caprasimo', label: 'Caprasimo', family: '"Caprasimo", serif', displayWeight: 400,
      vars: 'normal', labelSize: '11px', labelTrack: '0.08em', labelCase: 'uppercase' },
    { id: 'fraunces', label: 'Fraunces', family: '"Fraunces", serif', displayWeight: 600,
      vars: '"SOFT" 100, "WONK" 1', labelSize: '11px', labelTrack: '0.1em', labelCase: 'uppercase' },
    { id: 'bricolage', label: 'Bricolage', family: '"Bricolage Grotesque", sans-serif', displayWeight: 600,
      vars: 'normal', labelSize: '11px', labelTrack: '0.1em', labelCase: 'uppercase' },
    { id: 'young', label: 'Young Serif', family: '"Young Serif", serif', displayWeight: 400,
      vars: 'normal', labelSize: '11px', labelTrack: '0.1em', labelCase: 'uppercase' },
    { id: 'indie', label: 'Indie Flower', family: '"Indie Flower", cursive', displayWeight: 400,
      vars: 'normal', labelSize: '15px', labelTrack: '0.02em', labelCase: 'lowercase', bodySize: '18px' },
    { id: 'sreda', label: 'Sreda', family: '"Sreda", serif', displayWeight: 400,
      vars: 'normal', labelSize: '11px', labelTrack: '0.1em', labelCase: 'uppercase' },
  ];

  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Caprasimo&family=Fraunces:opsz,wght,SOFT,WONK@9..144,300..700,0..100,0..1&family=Bricolage+Grotesque:opsz,wght@12..96,300..700&family=Young+Serif&family=Indie+Flower&family=Smokum&display=swap';
  document.head.appendChild(link);

  let current = 'smokum';
  try { current = localStorage.getItem('font-choice-v2') || current; } catch (_) {}

  function apply(id) {
    const f = FONTS.find(x => x.id === id) || FONTS[0];
    current = f.id;
    const s = document.documentElement.style;
    s.setProperty('--display', f.display || f.family);
    s.setProperty('--title-scale', f.titleScale || 1);
    s.setProperty('--display-weight', f.displayWeight);
    s.setProperty('--serif', f.family);
    s.setProperty('--serif-vars', f.vars);
    s.setProperty('--label', f.family);
    s.setProperty('--label-size', f.labelSize);
    s.setProperty('--label-track', f.labelTrack);
    s.setProperty('--label-case', f.labelCase);
    s.setProperty('--body-size', f.bodySize || '15px');
    try { localStorage.setItem('font-choice-v2', f.id); } catch (_) {}
    document.querySelectorAll('.fontpick button').forEach(b => b.classList.toggle('on', b.dataset.id === f.id));
  }
  apply(current);

  const css = document.createElement('style');
  css.textContent = `
    .fontpick { position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); z-index: 20;
      display: flex; align-items: baseline; gap: 14px; padding: 8px 14px; border-radius: 999px;
      background: rgba(0,0,0,0.75); border: 1px solid rgba(255,255,255,0.14); backdrop-filter: blur(6px);
      font: 10px/1 ui-monospace, "SF Mono", Menlo, monospace; letter-spacing: 0.12em; text-transform: uppercase;
      color: rgba(255,255,255,0.45); white-space: nowrap; }
    .fontpick button { background: none; border: 0; padding: 0; cursor: pointer; color: rgba(255,255,255,0.5);
      font-size: 14px; letter-spacing: 0; text-transform: none; line-height: 1; }
    .fontpick button:hover { color: #fff; }
    .fontpick button.on { color: #fff; text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 1px; }
    @media (max-width: 760px) { .fontpick { gap: 10px; padding: 7px 10px; } canvas ~ .fontpick { bottom: 112px; }
      .fontpick > span { display: none; } .fontpick button { font-size: 12px; } }
  `;
  document.head.appendChild(css);

  function build() {
    const bar = document.createElement('div');
    bar.className = 'fontpick';
    bar.innerHTML = '<span>type</span>' + FONTS.map(f =>
      `<button data-id="${f.id}" title="${f.label}" style="font-family:${(f.display || f.family).replace(/"/g, "'")};font-variation-settings:${f.vars.replace(/"/g, "'")}">${f.label}</button>`).join('');
    bar.addEventListener('click', e => { const b = e.target.closest('button'); if (b) apply(b.dataset.id); });
    bar.addEventListener('pointerdown', e => e.stopPropagation());
    document.body.appendChild(bar);
    apply(current);
  }
  if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);
})();
