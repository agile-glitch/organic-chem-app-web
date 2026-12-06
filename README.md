# Organic chemistry app (website)

The pages AgileCHEM shows inside its window, and that run in any browser (no server): **Sketcher**, **Draw**, **Molecule**, **Retrosynthesis**, **Reactions**, **Simulate**, **Possibilities**, **Validation**, **Tables**.
The front page, `index.html` (https://agile-glitch.github.io/organic-chem-app-web/), is AgileSynth's showcase: every
feature of the program, what each is backed by, and its sources. Nothing runs behind it: one **Apps** button at the
top right leads to AgileCHEM. `apps.html` (or `python tools/serve.py` and visit
http://localhost:8000/apps.html) is the home screen: each app icon opens the app in a tab of its own,
so several can be open at once (Draw1, Draw2, Molecule1 …); a tab is `app.html?embed=<page>` in a frame (`js/shell.js`, `js/app.js`).
`app.html` on its own is the whole app with its original tab bar, and `apps.html#reactions` opens that app on arrival
(the old `index.html#reactions` addresses still lead there).

What is where:

* `index.html` + `agilesynth/` — the front page: AgileSynth's showcase, the whole program broken down, with one **Apps** button at the top right through to AgileCHEM (`agilesynth/front.css`, `shots/`; `agilesynth/` itself forwards to the front page). Nothing runs behind the page.
* `data/ag4/`, `js/ag4_index.js` — the AgileCHEM library as AgileSynth's AG4 index holds it: all 4,735,254 entries (name and other names, InChIKey, SMILES, formula, kind, CAS, ChEBI, ChEMBL, PubChem, UniProt), as small gzip files a search fetches one or two of. The Molecule tab finds a name, CAS number, InChIKey (or its first block), CHEBI:…, CHEMBL…, CID …, a UniProt accession or "entry N" there when its own library and PubChem do not, and lists the entries of the molecule shown ("AgileCHEM library (AG4 index)"). Rebuild with `python tools/ag4_web_build.py AGILESYNTH_FOLDER` (about 300 MB, 4,200 files). The AG4 codes themselves (12 GB) are not in it: what is shown for an entry is worked out from its SMILES.
* `data/agilesynth_labels.js`, `js/agilesynth_labels.js` — the Molecule tab shows AgileSynth's labels by default (the "from" menu beside Labels switches to AgileCHEM's own): oxidation states on the Allen scale, pKa with AgileSynth's corrections and checked rules (v0.27), Taft σ*/Es with its corrections, the steric hindrance number (%Vbur, 0–100, on the lowest MMFF94 conformer) and the Kier–Hall E-state. "How these labels are worked out" beside the molecule gives AgileSynth's method, evidence and references for the label type chosen. AGILES1 codes still store AgileCHEM's own labels (the format is unchanged). Checked against AgileSynth's Python on 190 molecules: oxidation, pKa, Taft, E-state and steric all identical (`tools/agilesynth_labels_export.js`, `tools/agilesynth_labels_check.py`).
* `data/knowledge/`, `js/knowledge.js` — the **Tables** page: AgileSynth's 60 reference tables of chemistry, biochemistry and medicine (337,363 rows: elements, isotopes, bond and formation enthalpies, JANAF, reduction potentials, solvents, protecting groups, structural alerts, ADMET measurements, enzymes, proteins …), each with what it holds, its columns and its sources; find, sort, download, and open a SMILES in the Molecule tab. `python tools/agilesynth_import.py AGILESYNTH_FOLDER` refreshes these and the label tables.
* `tools/README_atlas.md` — the Fragment Atlas (groups understood in their surroundings, learned from 479,000 atom-mapped patent reactions), the interference judgement, reagent and condition
  suggestions, the learned retrosynthesis, the reaction code format, what was measured and the limits. Start here.
* `tools/README_relevance.md`, `tools/README_interferences.md` — the learned reaction predictor (72.0 % top-1 on held-out patents) and the hand-written interference sheet it builds on.
* `docs/AGILES1_format.md` — how to read an AGILES code without the app (give it to a new Claude conversation with a code); `tools/agiles_read.py` is its reader, `AGILES_codes.xlsx` lists example molecules (the library's 6,987 compounds) with their codes and identifiers; every molecule the Molecule tab can show has a code.
* `js/mol_code.js` — AGILES, the Molecule tab's molecule code: Export → "AGILES file (SDF with all labels)" (the 2D MOL block plus every label mode's labels per atom and the bond angles, as SDF data items any SDF reader keeps) or "AGILES code (copy)" (that record DEFLATE-compressed into one `AGILES1:` line; older `ACM1:` codes still read). Pasting the code into the molecule box, or opening the SDF, shows the molecule with the stored labels; a banner lists any label this version works out differently.
* `reaction_rules.xlsx`, `molecule_data.xlsx` — the workbooks: 102 textbook reactions with mechanisms, 205 fragments, 1,200 reagent parts, conditions (now including `concentrated` / `dilute`).
* `data/` — everything the pages load: `learned/` (recorded reactions, templates, the relevance model, recipes per reaction type), `atlas/` (the Fragment Atlas tables), `rxnkb/`, `sources/`.

Checks (all run the real page in a headless browser or the real code in Node):

The browser checks use Playwright: `npm install` once (it goes into `node_modules/`, ignored by git), then
`npx playwright install chromium`. Where Playwright's own Chromium will not start (on one Windows PC it fails with a
"side-by-side configuration" error), point the checks at an installed Chrome:
`CHROMIUM="C:/Program Files/Google/Chrome/Application/chrome.exe" node tools/browser_tests.js …`.

```
python tools/serve.py &
node tools/browser_tests.js    http://localhost:8000/app.html  # the Reactions page's own suite: every workbook reaction + feature cases (231)
node tools/browser_features.js http://localhost:8000/app.html  # Atlas, reagent suggestions, learned retrosynthesis, equation balancer, links between tabs (18)
node tools/atlas_parity.js     http://localhost:8000/app.html --judge   # the page against Python: keys of 3,606 fragment instances, 400 probabilities
node tools/test_rxn_code.js && node tools/test_stoich.js   # reaction code, reagent strengths; exact equation balancing
node tools/test_mol_code.js && node tools/browser_molcode.js http://localhost:8000/app.html   # AGILES molecule code: SDF with every label, AGILES1: paste code, round trip
python tools/agiles_doc.py                                 # docs/AGILES1_format.md (how to read an AGILES code) still matches the code
node tools/agilesynth_labels_export.js http://localhost:8000/app.html 300 > build/as_labels.json && python tools/agilesynth_labels_check.py AGILESYNTH_FOLDER build/as_labels.json   # AgileSynth's labels: the page against AgileSynth's Python
python tools/run_all_checks.py                             # the workbook reactions through RDKit (needs rdkit, openpyxl)
node tools/patent_bench.js run && python tools/patent_bench_grade.py   # 1,000 held-out US patent reactions through the page (tools/patent_bench_report.md)
```
