/* The AgileCHEM apps running live behind the AgileSynth showcase (agilesynth/index.html).
   Each app is ../app.html?embed=<app> in a frame of the fixed layer under the page (the same frames the home screen,
   index.html / js/shell.js, opens), made when first wanted and kept. Every app starts on propranolol, the molecule the
   showcase follows. Which app is behind the page follows the section being read (a section's data-app) until a dock
   button picks one. "Try it live" hides the page so the app can be used; Esc or "Back to the tour" brings it back.
   A hand-off from one app to another (Sketcher's "Send to Molecule", ...) arrives here, as it would at the home screen,
   and opens the other app behind the page with the same call. */
(() => {
  'use strict';
  const APPS = { sketcher: 'Sketcher', draw: 'Draw', mol: 'Molecule', retro: 'Retrosynthesis', reactions: 'Reactions',
    simulate: 'Simulate', possib: 'Possibilities', valid: 'Validation' };
  const NAME = 'propranolol', SMILES = 'CC(C)NCC(O)COC1=CC=CC2=CC=CC=C21';
  const APP_URL = new URL('../app.html', document.currentScript.src).href;   // this script is in agilesynth/
  const $ = s => document.querySelector(s);
  const stage = $('#stage'), dock = $('#dock'), hint = $('#hintLive'), liveName = $('#liveName');
  const open = {};               // app -> {frame, ready, queue[]}
  let current = null, pinned = false, hintTimer = 0;

  /* ---------- the frames ---------- */
  function frameFor(app) {
    if (open[app]) return open[app];
    const t = open[app] = { frame: document.createElement('iframe'), ready: false, seeded: false, queue: [] };
    t.frame.title = APPS[app] + ' (AgileCHEM, live)';
    t.frame.src = `${APP_URL}?embed=${app}#${app}`;
    t.frame.setAttribute('tabindex', '-1');
    stage.appendChild(t.frame);
    return t;
  }

  /* the molecule each app starts with; the app's scripts may still be starting when the frame says it has loaded */
  function seed(app, t, tries = 0) {
    if (t.seeded) return;
    const w = t.frame.contentWindow;
    try {
      if (app === 'sketcher' && w.Sketcher && w.Chem) w.Sketcher.load(w.Chem.parseSmiles(SMILES), NAME);
      else if (app === 'mol' && w.MolView) { const box = w.document.getElementById('molInput'); if (box) box.value = NAME; w.MolView.show(SMILES); }
      else if (app === 'draw' && w.Draw && w.Draw.MoleculeBox) drawScheme(w.Draw);
      else if (app === 'sketcher' || app === 'mol' || app === 'draw') { if (tries < 40) setTimeout(() => seed(app, t, tries + 1), 250); return; }
      t.seeded = true;
    } catch (e) { console.warn('AgileSynth showcase: could not start', app, 'on', NAME, e); t.seeded = true; }
  }

  /* Draw: the two-step textbook route to propranolol, from 1-naphthol; each piece placed by the size it came out at */
  function drawScheme(D) {
    if (D.items.length) return;
    const x0 = ((D.PAGE && D.PAGE.margin) || 60) + 10, GAP = 24, ARROW = 110;
    const box = it => it.bbox();
    const text = (s, size, bold) => { const t = new D.TextBox(s); if (size) t.size = size; t.bold = !!bold; D.addItem(t); t.render(); return t; };
    const place = (it, x, y) => { it.x = x; it.y = y; it.render(); return it; };
    const mol = (smi, w, h) => { const b = new D.MoleculeBox(w, h); D.addItem(b); b.setMolecule(smi); b.render(); return b; };
    const under = (t, b, y) => place(t, b.x + (box(b).w - box(t).w) / 2, y);
    place(text('Propranolol in two steps, from 1-naphthol', 22, true), x0, 70);
    const top = 130, H = 200;
    const steps = [['OC1=CC=CC2=CC=CC=C21', '1-naphthol', 170], ['C1OC1COC1=CC=CC2=CC=CC=C21', 'the glycidyl ether', 220], [SMILES, 'propranolol', 260]];
    const reagents = ['epichlorohydrin, NaOH', 'isopropylamine'];
    let x = x0;
    const boxes = steps.map(([smi, , w], i) => {
      const b = place(mol(smi, w, H), x, top);
      x += box(b).w;
      if (i < reagents.length) {
        const mid = top + H / 2;
        const r = text(reagents[i], 13);
        place(r, x + GAP + (ARROW - box(r).w) / 2, mid - box(r).h - 8);
        const ar = new D.ArrowItem('forward', { x: x + GAP, y: mid }, { x: x + GAP + ARROW, y: mid }); D.addItem(ar); ar.render();
        x += 2 * GAP + ARROW;
      }
      return b;
    });
    const low = Math.max(...boxes.map(b => box(b).y + box(b).h)) + 12;
    boxes.forEach((b, i) => under(text(steps[i][1], 15, i === 2), b, low));
    if (D.clearSelection) D.clearSelection();
  }

  function deliver(t) {
    if (!t.ready) return;
    while (t.queue.length) t.frame.contentWindow.postMessage(Object.assign({ agilechem: true, type: 'call' }, t.queue.shift()), '*');
  }

  window.addEventListener('message', e => {
    const d = e.data;
    if (!d || !d.agilechem) return;
    const app = Object.keys(open).find(a => open[a].frame.contentWindow === e.source);
    if (!app) return;
    const t = open[app];
    if (d.type === 'ready') { t.ready = true; seed(app, t); deliver(t); }
    else if (d.type === 'open' && APPS[d.app]) {
      // the app asked for another one: show it behind the page with the call, and let the visitor use it
      pinned = true;
      const to = show(d.app);
      to.seeded = true;            // it is being given a molecule of its own
      to.queue.push({ api: d.api, fn: d.fn, args: d.args });
      deliver(to);
      setLive(true);
    }
  });

  function show(app) {
    const t = frameFor(app);
    if (current !== app) {
      current = app;
      Object.keys(open).forEach(a => open[a].frame.classList.toggle('active', a === app));
      dock.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.app === app)));
      if (liveName) liveName.textContent = APPS[app];
      document.querySelectorAll('[data-live-name]').forEach(el => { el.textContent = APPS[app]; });
    }
    return t;
  }

  /* ---------- reading and using ---------- */
  function setLive(on) {
    const bar = document.querySelector('.topbar');
    if (bar) document.documentElement.style.setProperty('--bar-h', bar.getBoundingClientRect().bottom + 'px');
    document.body.classList.toggle('live', on);
    document.querySelectorAll('[data-live-toggle]').forEach(b => { b.textContent = on ? 'Back to the tour' : 'Try it live'; b.setAttribute('aria-pressed', String(on)); });
    const t = open[current];
    if (on && t) {
      t.frame.removeAttribute('tabindex');
      try { t.frame.contentWindow.focus(); } catch (e) { /* not ready yet */ }
      hint.classList.add('show'); clearTimeout(hintTimer); hintTimer = setTimeout(() => hint.classList.remove('show'), 3500);
    } else {
      Object.values(open).forEach(o => o.frame.setAttribute('tabindex', '-1'));
      hint.classList.remove('show');
    }
  }
  document.querySelectorAll('[data-live-toggle]').forEach(b => b.addEventListener('click', () => setLive(!document.body.classList.contains('live'))));
  document.querySelectorAll('[data-try]').forEach(b => b.addEventListener('click', () => { pinned = true; show(b.dataset.try); setLive(true); }));
  dock.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => { pinned = true; show(b.dataset.app); }));
  // Esc reaches this page only when focus is here; inside an app's frame it is the app's own key (it is same-origin,
  // so listen there too, without stopping the app from using it)
  const onKey = e => { if (e.key === 'Escape' && document.body.classList.contains('live') && !e.defaultPrevented) setLive(false); };
  document.addEventListener('keydown', onKey);
  stage.addEventListener('load', e => { try { e.target.contentWindow.addEventListener('keydown', onKey); } catch (x) { /* another origin */ } }, true);

  /* ---------- the section being read picks the app ---------- */
  const sections = [...document.querySelectorAll('[data-app]')].filter(el => !el.closest('#dock'));
  if ('IntersectionObserver' in window) {
    const seen = new Map();
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => seen.set(en.target, en.isIntersecting ? en.intersectionRatio : 0));
      if (pinned || document.body.classList.contains('live')) return;
      let best = null, r = 0;
      seen.forEach((v, el) => { if (v > r) { r = v; best = el; } });
      if (best && APPS[best.dataset.app]) show(best.dataset.app);
    }, { rootMargin: '-35% 0px -35% 0px', threshold: [0, 0.01, 0.25, 0.5, 1] });
    sections.forEach(s => io.observe(s));
  }

  show('sketcher');
  // the other two of the dock load once the first has had its turn, so switching to them is instant
  window.addEventListener('load', () => setTimeout(() => { frameFor('mol'); frameFor('draw'); }, 1500));
  window.AgileSynthLive = { show, setLive, get current() { return current; } };
})();
