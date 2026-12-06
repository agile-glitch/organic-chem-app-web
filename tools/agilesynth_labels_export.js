/* The page's AgileSynth labels for a set of molecules, with each molecule's atoms, bonds, H and 3D model, so that
   tools/agilesynth_labels_check.py can run AgileSynth's own Python on exactly the same atoms and compare.
     python tools/serve.py &
     node tools/agilesynth_labels_export.js http://localhost:8000/app.html [N] > build/as_labels.json
   N: how many molecules of the library (every k-th, spread over it; default 300), plus a fixed set of hard cases. */
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8000/app.html', N = +(process.argv[3] || 300);
const HARD = ['CC(C)NCC(O)COC1=CC=CC2=CC=CC=C21', 'c1c[nH]cn1', 'c1cc[nH]c1', 'OC[C@H](O)[C@H]1OC(=O)C(O)=C1O', 'CC=O', 'C1COCCN1',
  'CN1CCOCC1', 'C1CNCCN1', 'CC(=O)Oc1ccccc1C(=O)O', 'N', 'C#N', 'S', 'F', 'CS(=O)(=O)O', 'CP(=O)(O)O', 'NNC(C)=O', 'c1ccc2[nH]ccc2c1',
  'OCCNc1ccccc1', 'CC(=O)c1ccccc1', 'O=C(O)c1ccccc1', '[Na+].CC(=O)[O-]', 'C[N+](C)(C)C', 'O=[N+]([O-])c1ccccc1', 'ClC(Cl)Cl',
  'CC(C)(C)c1cccc(C(C)(C)C)n1', 'CCN(C(C)C)C(C)C', 'C1CN2CCC1CC2', 'OC(=O)CC(O)(CC(=O)O)C(=O)O', 'NCC(=O)O', 'c1ccncc1', 'O=C1CCCCC1',
  'C[Si](C)(C)Cl', 'FC(F)(F)C(=O)O', 'Oc1ccc(Cl)cc1', 'Nc1ccc([N+](=O)[O-])cc1', 'CC(N)=O', 'CSC', 'CC(C)O', 'OO', 'O=S(=O)(O)O'];
(async () => {
  const b = await require('playwright').chromium.launch();
  const p = await b.newPage();
  await p.goto(url);
  await p.waitForFunction(() => window.ASLabels && window.MoleculePka && window.RDKitLoad && window.Chem);
  const out = await p.evaluate(async ({ N, HARD }) => {
    const R = await window.RDKitLoad(), MI = window.MolInfo, E = window.Mol3DEngine;
    const lib = (window.Chem.MOL_LIBRARY || []).map(e => e.smiles).filter(Boolean);
    const step = Math.max(1, Math.floor(lib.length / N)), smis = HARD.concat(lib.filter((_, k) => k % step === 0).slice(0, N));
    const res = [];
    for (const smi of smis) {
      let M = null;
      try {
        M = R.get_mol(smi); if (!M) continue;
        const rec = MI.analyse(R, M), n = rec.n, A = rec.atoms;
        const pka = window.MoleculePka.forMol(R, M, true), eff = window.MoleculeEffects.forMol(R, M, rec, true);
        const NN = A.length, pk = new Array(NN).fill(''), tf = new Array(NN).fill('');
        for (const s_ of (pka || { acid: [] }).acid) for (const a of s_.atoms || [s_.atom]) if (a < NN) pk[a] = 'pKa ' + String(s_.pKa).replace('-', '−') + (s_.hydrate ? ' (hydrate)' : '');
        for (const s_ of (pka || { base: [] }).base) for (const a of s_.atoms || [s_.atom]) if (a < NN) pk[a] = (pk[a] ? pk[a] + ' / ' : '') + 'pKaH ' + String(s_.pKa).replace('-', '−');
        for (const e of eff || []) {
          if (e.fragment === 'F009' || e.atom >= NN || tf[e.atom]) continue;
          const t = e.taft || {}, sg = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2);
          tf[e.atom] = t.sigmaStar == null && t.EsMin == null ? '' : `${t.sigmaStar != null ? sg(t.sigmaStar) : '–'}/${t.EsMin != null ? sg(t.EsMin) : '–'}`;
        }
        const mb = M.get_molblock();
        // a 3D model to measure the steric number on (OpenChemLib + MMFF94, as the Molecule tab builds it)
        let coords = null;
        if (E && n <= 60) {
          try {
            const mb2 = (() => { const m2 = R.get_mol(smi); try { m2.set_new_coords(); return m2.get_molblock(); } finally { m2.delete(); } })();
            await E.ready();
            const r = await E.build(mb2, { k: 3, timeBudgetMs: 3000 }).promise;
            if (r && r.ok && r.conformers.length) coords = Array.from(r.conformers[0].coords);
          } catch (e) { coords = null; }
        }
        const st = coords && coords.length === 3 * NN ? window.ASLabels.steric(rec, coords) : null;
        res.push({ smiles: smi, molblock: mb, n, hparents: A.slice(n).map(a => a.parent), hcount: A.slice(0, n).map(a => a.hCount),
          els: A.map(a => a.el), coords, labels: { oxidation: MI.labelsFor(rec, 'oxidationAS'), pka: pk, taft: tf,
            estate: window.ASLabels.estate(rec).text, steric: st ? st.values.map(v => (v == null ? null : +v.toFixed(6))) : null },
          bonds3d: A.flatMap(a => a.neighbours.filter(e => e.atom > a.index).map(e => [a.index, e.atom])) });
      } catch (e) { res.push({ smiles: smi, error: String(e && e.message || e) }); }
      finally { if (M) M.delete(); }
    }
    return res;
  }, { N, HARD });
  process.stdout.write(JSON.stringify(out));
  await b.close();
})();
