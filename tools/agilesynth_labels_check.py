#!/usr/bin/env python3
"""Do the page's AgileSynth labels (js/agilesynth_labels.js, js/molinfo.js 'oxidationAS', js/reactions.js with
AgileSynth's tables) say what AgileSynth's own Python says? Runs AgileSynth's labels/ modules on exactly the atoms,
bonds, H and 3D model the page used (tools/agilesynth_labels_export.js), label type by label type:

    node tools/agilesynth_labels_export.js http://localhost:8000/app.html 300 > build/as_labels.json
    python tools/agilesynth_labels_check.py AGILESYNTH_FOLDER build/as_labels.json [--show 20]

oxidation, pKa (AgileSynth's checked placement, as its Molecule page shows it), Taft σ*/Es and E-state are compared as
text; the steric hindrance number on the same 3D model as numbers (and as the whole number drawn).
Known difference: the measured pKa values. The page reads the IUPAC Digitized pKa Dataset v2.4 (data/pka.js, keyed
by RDKit SMILES), AgileSynth v2.4a (keyed by its own structure key), so a molecule measured in one only can differ.
"""
import json, os, sys


def parse_molblock(mb):
    L = mb.split('\n')
    na, nb = int(L[3][0:3]), int(L[3][3:6])
    atoms, bonds = [], []
    for k in range(na):
        l = L[4 + k]
        atoms.append({'el': l[31:34].strip(), 'x': float(l[0:10]), 'y': float(l[10:20]), 'charge': 0, 'iso': 0, 'rad': 0})
    for k in range(nb):
        l = L[4 + na + k]
        a, b, o = int(l[0:3]) - 1, int(l[3:6]) - 1, int(l[6:9])
        st = int(l[9:12]) if len(l) >= 12 and l[9:12].strip() else 0
        bonds.append({'a': a, 'b': b, 'order': o, 'stereo': st})
    for l in L[4 + na + nb:]:
        if l.startswith('M  CHG') or l.startswith('M  ISO') or l.startswith('M  RAD'):
            f = l.split()[3:]
            key = {'CHG': 'charge', 'ISO': 'iso', 'RAD': 'rad'}[l[3:6]]
            for t in range(0, len(f), 2): atoms[int(f[t]) - 1][key] = int(f[t + 1])
    return atoms, bonds


def main():
    AS, path = sys.argv[1], sys.argv[2]
    show = int(sys.argv[sys.argv.index('--show') + 1]) if '--show' in sys.argv else 10
    sys.path.insert(0, os.path.join(AS, 'labels'))
    import agiles_chem as C, agiles_labels as LB, agiles_effects as E, agiles_estate as ES, agiles_steric as ST
    data = json.load(open(path, encoding='utf-8'))
    tally = {k: [0, 0, 0] for k in ('oxidation', 'pka', 'taft', 'estate', 'steric', 'steric_drawn')}   # same atoms, atoms, molecules differing
    worst = {k: [] for k in tally}
    maxd = 0.0
    for m in data:
        if 'error' in m: continue
        atoms, bonds = parse_molblock(m['molblock'])
        n, hp = m['n'], m['hparents']
        mol = C.Mol(atoms, bonds, [hp.count(i) for i in range(n)])
        N = n + len(hp)
        ls = LB.label_set(mol, hp)['labels']
        key = E.structure_key(mol, cip=ls['cip'][:n])
        mine = {'oxidation': ls['oxidation'], 'taft': ls['taft'], 'pka': E.pka_details(mol, key, N, checked=True)[0]}
        rec = {'atoms': [{'el': a['el']} for a in atoms], 'bonds': [{'a': b['a'], 'b': b['b']} for b in bonds], 'nh': n, 'nH': len(hp), 'parents': hp}
        vals = ES.compute(rec)[0]
        mine['estate'] = [(ES.text(v) or '').replace('-', '−') for v in vals]
        for k in ('oxidation', 'pka', 'taft', 'estate'):
            a, b = [t or '' for t in m['labels'][k]], [t.strip() if t else '' for t in mine[k]]
            same = sum(1 for x, y in zip(a, b) if x == y)
            tally[k][0] += same; tally[k][1] += len(b)
            if same != len(b) or len(a) != len(b):
                tally[k][2] += 1
                if len(worst[k]) < show:
                    worst[k].append((m['smiles'], [(i, x, y) for i, (x, y) in enumerate(zip(a, b)) if x != y][:6]))
        if m.get('coords') and m['labels'].get('steric'):
            c = m['coords']
            xyz = [(c[3 * i], c[3 * i + 1], c[3 * i + 2]) for i in range(len(m['els']))]
            v, _ = ST.atom_values(m['els'], xyz, [tuple(p) for p in m['bonds3d']])
            pv = m['labels']['steric']
            same = sum(1 for x, y in zip(pv, v) if (x is None) == (y is None) and (x is None or abs(x - y) < 1e-6))
            drawn = sum(1 for x, y in zip(pv, v) if (x is None and y is None) or (x is not None and y is not None and int(x + 0.5) == int(y + 0.5)))
            for x, y in zip(pv, v):
                if x is not None and y is not None: maxd = max(maxd, abs(x - y))
            tally['steric'][0] += same; tally['steric'][1] += len(v); tally['steric'][2] += same != len(v)
            tally['steric_drawn'][0] += drawn; tally['steric_drawn'][1] += len(v); tally['steric_drawn'][2] += drawn != len(v)
            if same != len(v) and len(worst['steric']) < show:
                worst['steric'].append((m['smiles'], [(i, x, y) for i, (x, y) in enumerate(zip(pv, v)) if (x is None) != (y is None) or (x is not None and abs(x - y) >= 1e-6)][:4]))
    mols = sum(1 for m in data if 'error' not in m)
    print(f'{mols} molecules')
    for k, (s, t, d) in tally.items():
        print(f'  {k:13s} {s:6d} of {t:6d} atoms the same ({100 * s / max(t, 1):.2f} %), {d} molecules with a difference')
    print(f'  steric: largest difference {maxd:.2e}')
    for k, w in worst.items():
        for smi, diffs in w:
            print(f'  [{k}] {smi}: ' + '; '.join(f'atom {i + 1}: page {x!r}, AgileSynth {y!r}' for i, x, y in diffs))


if __name__ == '__main__':
    main()
