// node tools/browser_stereo.js http://localhost:8000/app.html
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.argv[2] || 'http://localhost:8000/app.html';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  try {
    const p = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(new URL('apps.html#draw', base).href);
    const frame = p.frames().find(f => new URL(f.url()).searchParams.get('embed') === 'draw');
    const version = await p.evaluate(() => APP_VERSION.version);
    assert.equal(new URL(frame.url()).searchParams.get('v'), version);
    assert.equal(await frame.evaluate(() => APP_VERSION.version), version);
    await frame.locator('.dr-bar button', { hasText: 'Molecule box' }).first().click();
    const { x, y } = await frame.locator('.dr-scroll svg').boundingBox();
    await p.mouse.move(x + 60, y + 80);
    await p.mouse.down();
    await p.mouse.move(x + 300, y + 240, { steps: 4 });
    await p.mouse.up();
    await frame.click('.dr-dlg [data-sketch]');
    // Manually drawn Br wedge and methyl hash on the same atom.
    const smiles = await frame.evaluate(() => {
      const atoms = [[46,123],[86,100],[126,123],[166,100],[206,77],[166,54,'Br'],[206,123],[206,169,'O']]
        .map(([x, y, element = 'C'], i) => ({ x, y, element, id: i + 1, charge: 0 }));
      const bonds = [[1,2],[2,3],[3,4],[4,5,'hash'],[4,6,'wedge'],[4,7],[7,8]]
        .map(([a, b, stereo]) => ({ a, b, order: 1, ...(stereo ? { stereo, narrow: a } : {}) }));
      Sketcher.graph = { atoms, bonds, nextId: 9 };
      return Sketcher.smiles();
    });
    await frame.click('.dr-send [data-send]');
    const sent = await frame.evaluate(() => {
      const box = Draw.items[0];
      return { smiles: box.smiles, marks: box.lay.bonds.filter(b => b.stereo).map(b => [b.narrow, b.b, b.stereo]),
        wedges: box.g.querySelectorAll('polygon').length, hashes: box.g.querySelectorAll('line[stroke-width="1.6"]').length };
    });
    assert.deepEqual(sent, { smiles, marks: [[4, 5, 'hash'], [4, 6, 'wedge']], wedges: 1, hashes: 7 });
    console.log('Send to Draw preserves both chosen bonds');

    // Check the actual PDF image. On the methyl bond's axis each hash
    // should intersect black ink, and each midpoint should be white.
    const [start, end, pageWidth] = await frame.evaluate(() => {
      const box = Draw.items[0];
      return [box.atomPoint(4), box.atomPoint(5), Draw.PAGE.w];
    });
    const [download] = await Promise.all([p.waitForEvent('download'), frame.getByText('Export PDF', { exact: true }).click()]);
    const pdf = require('node:fs').readFileSync(await download.path());
    const image = /\/Subtype \/Image \/Width (\d+) .*?\/FlateDecode \/Length (\d+) >>\nstream\n/.exec(pdf.toString('latin1'));
    assert.ok(image, 'expected a lossless PDF page');
    const offset = image.index + image[0].length, width = Number(image[1]);
    const rgb = require('node:zlib').inflateSync(pdf.subarray(offset, offset + Number(image[2])));
    const ink = t => {
      const pos = axis => Math.floor((start[axis] + t * (end[axis] - start[axis])) * width / pageWidth);
      return rgb[3 * (pos('y') * width + pos('x'))] < 128;
    };
    for (let i = 1; i <= 7; i++) {
      assert.ok(ink(i / 7), 'missing PDF hash ' + i);
      assert.ok(!ink((i - 0.5) / 7), 'unexpected solid PDF bond');
    }
    console.log('PDF preserves all seven methyl hash strokes and gaps');

    await p.goto(base + '#draw');
    for (const [s, count] of [[smiles, 1], ['C[C@H](Br)[C@@H](Cl)C', 2], ['C[C@H](O)C(O)C', 1], ['CC(O)C(=O)O', 0]]) {
      const seen = await p.evaluate(s => {
        const box = new Draw.MoleculeBox();
        box.setMolecule(s);
        box.render();
        Sketcher.graph = Chem.parseSmiles(s);
        const sketch = document.querySelector('#sketchSvg');
        return [box.g.querySelectorAll('polygon').length, box.g.querySelectorAll('line[stroke-width="1.6"]').length / 7,
          sketch.querySelectorAll('.wedge').length, sketch.querySelectorAll('.bond:has(.hash)').length];
      }, s);
      assert.deepEqual(seen, Array(4).fill(count), s);
    }
    console.log('Sketcher and Draw show one pair per specified center');

    await p.click('.tab[data-page=mol]');
    await p.fill('#molInput', 'C[C@H](O)C(=O)O');
    await p.click('#molShow');
    await p.waitForSelector('#mol2d .mv-2d-bonds polygon');
    for (const showH of [false, true]) {
      if (showH) await p.click('#molShowH');
      const seen = await p.evaluate(() => {
        const root = document.querySelector('#mol2d'), cs = MolView._debug.state.cs;
        const model = MolView._debug.state.showH2d ? cs.drawH : cs.draw;
        return [root.querySelectorAll('.mv-2d-bonds g:has(polygon)').length,
          root.querySelectorAll('.mv-2d-bonds g:has(line[stroke-linecap="butt"])').length,
          root.querySelectorAll('[data-hit]').length === model.N + model.M];
      });
      assert.deepEqual(seen, [1, 1, true], 'Show H ' + showH);
    }
    assert.deepEqual(errors, []);
    console.log('Molecule view preserves pairs and record indices with Show H off and on');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
