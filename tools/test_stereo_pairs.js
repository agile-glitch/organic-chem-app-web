// node tools/test_stereo_pairs.js [--extended]
const assert = require('node:assert/strict');
global.window = global;
if (process.argv.includes('--extended')) require('../data/library_more.js');
require('../js/chem.js');
require('../js/moldraw.js');

let molecules = 0, centers = 0;
for (const { name, smiles } of Chem.MOL_LIBRARY.filter(m => m.smiles.includes('@'))) {
  const g = Chem.parseSmiles(smiles);
  // The parser already lays out each compound. Also exercise Clean on the core library.
  if (!process.argv.includes('--extended')) MolDraw.layoutKeepingStereo(g);
  const before = JSON.stringify(g), picture = MolDraw.withStereoPairs(g);
  assert.equal(JSON.stringify(g), before, name + ' source graph changed');
  molecules++;
  for (const a of g.atoms.filter(a => a.chiralParity != null)) {
    const msg = name + ' atom ' + a.id;
    const marks = picture.bonds.filter(b => b.narrow === a.id && b.stereo);
    assert.deepEqual(marks.map(b => b.stereo === 'dash' ? 'hash' : b.stereo).sort(), ['hash', 'wedge'], msg);
    // Compare in the same neighbour order, replacing the implicit H in place.
    const order = Chem.canonicalStereoOrder(g, a.id);
    const parity = Chem.geometricParity(g, a.id, order);
    assert.notEqual(parity, null, msg);
    if (order[0].kind === 'H') {
      const hb = marks.find(b => b.b >= g.nextId);
      assert.equal(picture.atoms.find(x => x.id === hb?.b)?.element, 'H', msg);
      order[0] = { kind: 'atom', id: hb.b };
    }
    assert.equal(Chem.geometricParity(picture, a.id, order), parity, msg);
    centers++;
  }
}
assert.ok(centers > 0);
console.log('Paired marks and unchanged parity at ' + centers + ' centers in ' + molecules + ' molecules');
for (const smiles of ['CCC(C)(Br)CO', 'CC(O)C(=O)O', 'C/C=C/C']) {
  const g = Chem.parseSmiles(smiles);
  assert.deepEqual(MolDraw.withStereoPairs(g), g, smiles);
}

// Sketcher imports carry the bond marks without the parser's parity metadata.
// Clean must preserve both the ordinary carbon and the other marked centers.
for (const smiles of ['C[C@H](O)C[P@@](=O)(F)Cl', 'C[C@H](O)[C@@H]1CC[C@@H](C)CC1']) {
  const g = Chem.parseSmiles(smiles);
  const marked = g.atoms.filter(a => a.chiralParity != null);
  const parity = a => Chem.geometricParity(g, a.id, Chem.canonicalStereoOrder(g, a.id));
  const before = marked.map(parity);
  g.atoms.forEach(a => { delete a.chiralParity; });
  MolDraw.layoutKeepingStereo(g);
  assert.deepEqual(marked.map(parity), before, smiles);
  const picture = MolDraw.withStereoPairs(g);
  assert.equal(picture.bonds.filter(b => b.stereo).length, 2 * marked.length);
  assert.ok(picture.bonds.every(b => !b.stereo || b.order === 1));
}
