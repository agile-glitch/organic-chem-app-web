# `agilesynth/` — the AgileSynth showcase (the site's front page)

The showcase is the repository's front page, `../index.html`: AgileSynth's showcase page (`site/index.html` in
agile-glitch/AgileSynth, its text unchanged), with three sections added — **Everything in it** (`#features`: every page
of the program and the measurement or source behind it), **Why trust it, and why use it** (`#trust`) and **Sources**
(`#sources`) — laid over AgileCHEM's own **Sketcher**, **Draw** and **Molecule** apps, running live in the background
on propranolol, the molecule the showcase follows. This folder holds its parts; `index.html` here only forwards to the
front page.

* `shots/` — AgileSynth's screenshots (`site/shots/`).
* `front.css` — the buttons, the **Apps** button at the top right (through to `../apps.html`), and the feature cards.
  Nothing is embedded in the page: the showcase is static, and AgileCHEM is reached only through that button.

Serve the repository (`python tools/serve.py`) and open http://localhost:8000/. Published with GitHub Pages from this
repository it works as it is.

When AgileSynth's `site/index.html` changes, copy it to `../index.html` again and put back: the redirect script at the
top of `<head>` (old `index.html#<app>` addresses go to `apps.html`), `agilesynth/` before `front.css` and `shots/`,
the top bar's **Apps** button (`.apps`) and its extra nav links, the section id `drawing` (not `draw`, which is the
Draw app's old address), the three added sections and the footer line. Drop anything the upstream page has for a live
app: no `#stage` layer, no `.window` gaps, no `data-app` attributes, no `.tour` wrapper. The figures in the added sections come from AgileSynth's `README.md`, `DATA_LICENCES.md`
and `docs/*_evaluation.md`, `docs/*_coverage.md`, `docs/LOGD_audit.md`, `docs/VENDOR_index.md`: check them there too.
