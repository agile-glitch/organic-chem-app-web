# `agilesynth/` — the AgileSynth showcase (the site's front page), with AgileCHEM running live behind it

The showcase is the repository's front page, `../index.html`: AgileSynth's showcase page (`site/index.html` in
agile-glitch/AgileSynth, its text unchanged), with three sections added — **Everything in it** (`#features`: every page
of the program and the measurement or source behind it), **Why trust it, and why use it** (`#trust`) and **Sources**
(`#sources`) — laid over AgileCHEM's own **Sketcher**, **Draw** and **Molecule** apps, running live in the background
on propranolol, the molecule the showcase follows. This folder holds its parts; `index.html` here only forwards to the
front page.

* `shots/` — AgileSynth's screenshots (`site/shots/`).
* `live.css` — the fixed layer the apps run in, the page's sections as panels over it, the gaps between them as
  windows onto the app, the app switcher at the top right (Sketcher · Draw · Molecule, **Try it live**, **All apps**),
  and the feature cards.
* `live.js` — each app is `app.html?embed=<app>` in a frame of that layer (as on the home screen, `apps.html`,
  `js/shell.js`), started on propranolol (Draw gets the two-step route from 1-naphthol). The app behind the page follows
  the section being read (its `data-app`) until the switcher picks one. **Try it live** hides the page so the app can
  be used under the top bar, which keeps the switcher; Esc or **Back to the tour** brings the page back. A hand-off
  between apps (Sketcher's "Send to Molecule" …) opens the other app behind the page.

Serve the repository (`python tools/serve.py`) and open http://localhost:8000/. Published with GitHub Pages from this
repository it works as it is.

When AgileSynth's `site/index.html` changes, copy it to `../index.html` again and put back: the redirect script at the
top of `<head>` (old `index.html#<app>` addresses go to `apps.html`), `agilesynth/` before `live.css`, `live.js` and
`shots/`, the `#stage` layer after `<body>`, the top bar's app switcher (`.apps`, id `dock`) and its extra nav links,
`<div class="tour">` round the hero, sections and footer, `data-app` on the hero and each section, the section id
`drawing` (not `draw`, which is the Draw app's old address), the `.window` gaps, the three added sections, the footer
line, and the `live.js` script. The figures in the added sections come from AgileSynth's `README.md`, `DATA_LICENCES.md`
and `docs/*_evaluation.md`, `docs/*_coverage.md`, `docs/LOGD_audit.md`, `docs/VENDOR_index.md`: check them there too.
