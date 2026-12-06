/* The labels AgileSynth shows (agile-glitch/AgileSynth, labels/), for the Molecule tab, which shows them by default
   ("AgileSynth's labels"; "AgileCHEM's own" is the other choice). Its constants and tables are AgileSynth's own, read
   from data/agilesynth_labels.js (tools/agilesynth_import.py). Where AgileSynth differs from AgileCHEM:

   - Oxidation state: IUPAC 2016 on Allen's electronegativity scale (P. Karen, Angew. Chem. Int. Ed. 2015, 54, 4716,
     Table 1), Pauling's for a pair Allen's lacks (js/molinfo.js oxidationFrom(..., 'agilesynth')).
   - pKa: AgileSynth's corrections to the site tables (label_corrections.json: 55 site rules from measured parent
     compounds, two fragment fixes) and the placement checks of its v0.27 (checked rules for missing sites, no base
     value on an azole N–H with a pyridine-type N in its ring, a measured value more than 6 units from every site of a
     choice put on no atom, a hydrate's value said so) (js/reactions.js pkaOfMol with these tables).
   - Taft Es of phenyl −2.58 (Hansch & Leo 1979 on Taft's scale; AgileCHEM's table has −1.01).
   - Steric hindrance: a number from 0 (open) to 100 (buried), the percent buried volume (%Vbur, SambVca's definition:
     a 3.5 Å sphere on the atom, the other non-H atoms as balls of Bondi radius × 1.17) on the 3D model; AgileCHEM's
     crowding word ('open', 'hindered' …) is a different measure. steric() below, AgileSynth's agiles_steric.py.
   - E-state (Kier–Hall electrotopological state), an added view: estate() below, AgileSynth's agiles_estate.py,
     in exact arithmetic (BigInt fractions), so one drawing gives one text on every computer.

   window.ASLabels = { data, estate(record), steric(record, coords), stericText(v), band(v, degree), heavyDegree(record, i) }
*/
(() => {
  'use strict';
  const D = window.AGILESYNTH_LABELS || null;
  const H_LIKE = el => el === 'H' || el === 'D' || el === 'T';

  /* ---------------------------------------------------------------- E-state (agiles_estate.py) */
  const period = z => (z <= 2 ? 1 : z <= 10 ? 2 : z <= 18 ? 3 : z <= 36 ? 4 : z <= 54 ? 5 : z <= 86 ? 6 : 7);
  const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) { [a, b] = [b, a % b]; } return a; };
  // a fraction as [num, den] (BigInt, den > 0, reduced)
  const fr = (n, d = 1n) => { if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; return [n / g, d / g]; };
  const add = (a, b) => fr(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
  // 3 decimals, halves away from zero, '-' minus, never '-0.000' (agiles_estate.text)
  function estateText(v) {
    if (!v) return null;
    const neg = v[0] < 0n, num = neg ? -v[0] : v[0], q = num * 1000n;
    let n = q / v[1];
    if ((q - n * v[1]) * 2n >= v[1]) n += 1n;
    const s = `${n / 1000n}.${String(n % 1000n).padStart(3, '0')}`;
    return neg && n ? '-' + s : s;
  }
  /* the E-state of every atom of a Molecule-tab record (js/molinfo.js analyse): {values: [[num, den] | null per atom],
     text: [display text ('10.573', '−0.534') | '' per atom], why: [reason | null]} */
  function estate(record) {
    const A = record.atoms, N = A.length, OUTER = (D && D.estate.outer) || {};
    const zOf = {}; Object.keys(OUTER).forEach((el, k) => { zOf[el] = k + 1; });
    const heavy = A.filter(a => !a.isH && !H_LIKE(a.el)).map(a => a.index), pos = new Map(heavy.map((a, k) => [a, k]));
    const h = heavy.map(() => 0), nb = heavy.map(() => new Set());
    // H: the record's own count (implicit and drawn), as AgileSynth counts a drawn H (or D, T) on its parent
    heavy.forEach((i, k) => { h[k] = A[i].hCount || 0; });
    for (const i of heavy) for (const e of A[i].neighbours) {
      const j = e.atom;
      if (j === i || !pos.has(j)) continue;
      nb[pos.get(i)].add(pos.get(j));
    }
    const els = heavy.map(i => A[i].el), n = heavy.length;
    const I = heavy.map((i, k) => {
      const d = nb[k].size, el = els[k];
      if (!d || !(el in OUTER)) return null;
      const p = BigInt(period(zOf[el]));
      return fr((4n * BigInt(OUTER[el] - h[k]) + p * p) , p * p * BigInt(d));   // ((4/N²)·dv + 1)/d
    });
    const part = new Array(n).fill(-1), bad = new Set();
    for (let s = 0; s < n; s++) {
      if (part[s] >= 0) continue;
      part[s] = s; const todo = [s];
      for (let t = 0; t < todo.length; t++) for (const v of nb[todo[t]]) if (part[v] < 0) { part[v] = s; todo.push(v); }
    }
    for (let k = 0; k < n; k++) if (!(els[k] in OUTER)) bad.add(part[k]);
    const S = new Array(n).fill(null);
    for (let k = 0; k < n; k++) {
      if (!I[k] || bad.has(part[k])) continue;
      const dist = new Map([[k, 0]]), todo = [k];
      for (let t = 0; t < todo.length; t++) for (const v of nb[todo[t]]) if (!dist.has(v)) { dist.set(v, dist.get(todo[t]) + 1); todo.push(v); }
      const byR = new Map();
      for (const [j, dj] of dist) {
        if (j === k || !I[j]) continue;
        const r = dj + 1, c = byR.get(r) || [0n, [0n, 1n]];
        c[0] += 1n; c[1] = add(c[1], I[j]); byR.set(r, c);
      }
      let acc = I[k];
      for (const r of [...byR.keys()].sort((x, y) => x - y)) {
        const [c, s] = byR.get(r), r2 = BigInt(r * r);
        // (c·I_k − Σ I_j) / r²
        const t = add([c * I[k][0], I[k][1]], [-s[0], s[1]]);
        acc = add(acc, fr(t[0], t[1] * r2));
      }
      S[k] = acc;
    }
    const values = new Array(N).fill(null), why = new Array(N).fill('H atom: the E-state is given for non-H atoms (their H are counted in them)');
    heavy.forEach((i, k) => {
      values[i] = S[k];
      why[i] = S[k] ? null : bad.has(part[k]) ? 'an element with no valence-electron count: no E-state in its part of the drawing' : 'no non-H neighbour: the E-state is not defined';
    });
    return { values, why, text: values.map(v => { const t = estateText(v); return t ? t.replace('-', '−') : ''; }) };
  }

  /* ---------------------------------------------------------------- steric hindrance number (agiles_steric.py) */
  const ST = D ? D.steric : { sphere: 3.5, scale: 1.17, mesh: 0.2, radii: {}, other: 2.0, bands: [], degreeBands: {}, degreeWords: [] };
  let GRID = null;
  function grid(h) {
    const n = Math.floor(ST.sphere / h + 1e-9), half = []; let tot = 0;
    for (let ix = -n; ix <= n; ix++) {
      const x = ix * h;
      for (let iy = -n; iy <= n; iy++) {
        const y = iy * h, q = ST.sphere * ST.sphere - x * x - y * y;
        if (q > 0) { const s = Math.sqrt(q); half.push(s); tot += s + s; } else half.push(0);
      }
    }
    return { n, half, tot };
  }
  // %Vbur of the sphere at the origin, balls [[dx, dy, dz, r]] (agiles_steric.buried: the same order of operations)
  function buried(balls) {
    const h = ST.mesh;
    if (!GRID) GRID = grid(h);
    const { n, half, tot } = GRID, m = 2 * n + 1, rows = new Map();
    for (const [dx, dy, dz, r] of balls) {
      const r2 = r * r, i0 = Math.max(-n, Math.ceil((dx - r) / h)), i1 = Math.min(n, Math.floor((dx + r) / h));
      for (let ix = i0; ix <= i1; ix++) {
        const u = ix * h - dx, ex = r2 - u * u;
        if (ex <= 0) continue;
        const s = Math.sqrt(ex), j0 = Math.max(-n, Math.ceil((dy - s) / h)), j1 = Math.min(n, Math.floor((dy + s) / h)), base = (ix + n) * m + n;
        for (let iy = j0; iy <= j1; iy++) {
          const k = base + iy, c = half[k];
          if (c === 0) continue;
          const v = iy * h - dy, w2 = ex - v * v;
          if (w2 <= 0) continue;
          const w = Math.sqrt(w2);
          let lo = dz - w, hi = dz + w;
          if (lo < -c) lo = -c; if (hi > c) hi = c;
          if (lo < hi) { const seg = rows.get(k); if (seg) seg.push([lo, hi]); else rows.set(k, [[lo, hi]]); }
        }
      }
    }
    let bur = 0;
    for (const k of [...rows.keys()].sort((a, b) => a - b)) {
      const seg = rows.get(k);
      if (seg.length === 1) { bur += seg[0][1] - seg[0][0]; continue; }
      seg.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      let [cl, ch] = seg[0];
      for (let t = 1; t < seg.length; t++) {
        const [lo, hi] = seg[t];
        if (lo > ch) { bur += ch - cl; cl = lo; ch = hi; } else if (hi > ch) ch = hi;
      }
      bur += ch - cl;
    }
    return 100 * bur / tot;
  }
  const radius = el => (ST.radii[el] != null ? ST.radii[el] : ST.other);
  /* the steric hindrance number of every atom of a record on a 3D model (coords: x, y, z per record atom, flat):
     {values: [number | null], why: [reason | null]} */
  function steric(record, coords) {
    const A = record.atoms, N = A.length;
    if (!coords || coords.length !== 3 * N) return { values: new Array(N).fill(null), why: new Array(N).fill('no 3D model') };
    const p = [...Array(N).keys()], root = a => { while (p[a] !== a) { p[a] = p[p[a]]; a = p[a]; } return a; };
    for (const a of A) for (const e of a.neighbours) { const ra = root(a.index), rb = root(e.atom); if (ra !== rb) p[Math.max(ra, rb)] = Math.min(ra, rb); }
    const part = A.map(a => root(a.index)), values = [], why = [];
    for (const a of A) {
      const i = a.index;
      if (a.isH || H_LIKE(a.el)) { values.push(null); why.push('H atom: the measure leaves H atoms out, as SambVca does'); continue; }
      const cx = coords[3 * i], cy = coords[3 * i + 1], cz = coords[3 * i + 2], balls = [];
      for (const b of A) {
        const j = b.index;
        if (j === i || b.isH || H_LIKE(b.el) || part[j] !== part[i]) continue;
        const r = radius(b.el) * ST.scale, dx = coords[3 * j] - cx, dy = coords[3 * j + 1] - cy, dz = coords[3 * j + 2] - cz, lim = ST.sphere + r;
        if (dx * dx + dy * dy + dz * dz >= lim * lim) continue;
        balls.push([dx, dy, dz, r]);
      }
      values.push(buried(balls)); why.push(null);
    }
    return { values, why };
  }
  const stericText = v => (v == null ? '' : String(Math.floor(v + 0.5)));        // a whole number, as AgileSynth draws it
  function heavyDegree(record, i) { return record.atoms[i].neighbours.filter(e => !record.atoms[e.atom].isH).length; }
  function band(v, degree) {                       // AgileSynth's own words for a value (agiles_steric.band)
    if (v == null) return null;
    if (degree != null) {
      if (degree <= 0) return ST.degreeWords[0];
      const tops = ST.degreeBands[String(Math.min(degree, 4))] || [];
      for (let k = 0; k < tops.length; k++) if (v < tops[k]) return ST.degreeWords[k];
      return ST.degreeWords[ST.degreeWords.length - 1];
    }
    for (const [top, word] of ST.bands) if (v < top) return word;
    return ST.bands.length ? ST.bands[ST.bands.length - 1][1] : null;
  }

  window.ASLabels = { data: D, estate, estateText, steric, stericText, band, heavyDegree, buried };
})();
