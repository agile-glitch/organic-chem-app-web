# `agilesynth/` — the AgileSynth showcase, with AgileCHEM running live behind it

`index.html` is AgileSynth's showcase page (`site/index.html` and `site/shots/` in agile-glitch/AgileSynth, copied
here unchanged apart from the hooks below), laid over AgileCHEM's own **Sketcher**, **Draw** and **Molecule** apps,
running live in the background on propranolol, the molecule the showcase follows.

* `live.css` — the fixed layer the apps run in, the page's sections as panels over it, the gaps between them as
  windows onto the app, and the dock (bottom right) that picks the app.
* `live.js` — each app is `../app.html?embed=<app>` in a frame of that layer (as on the home screen, `js/shell.js`),
  started on propranolol (Draw gets the two-step route from 1-naphthol). The app behind the page follows the section
  being read (its `data-app`) until the dock picks one. **Try it live** hides the page so the app can be used; Esc or
  **Back to the tour** brings it back. A hand-off between apps (Sketcher's "Send to Molecule" …) opens the other app
  behind the page.

Serve the repository (`python tools/serve.py`) and open http://localhost:8000/agilesynth/. The page needs the rest of
the repository beside it (`../app.html`, `js/`, `data/`, `vendor/`): published with GitHub Pages from this repository
it works as it is.

When AgileSynth's `site/index.html` changes, copy it here again and put back: the `live.css` link, the `#stage` layer
after `<body>`, the topbar's **Try it live** button, `<div class="tour">` round the hero, sections and footer,
`data-app` on the hero and each section, the `.window` gaps, the dock, the footer line, and the `live.js` script.
