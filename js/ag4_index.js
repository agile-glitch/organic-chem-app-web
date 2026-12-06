/* The AG4 index: every one of the 4,735,254 entries of the AgileCHEM library, as AgileSynth holds them
   (labels/ag4_index.py there), read from data/ag4/ (written by tools/ag4_web_build.py). Each entry has its name and other
   names, InChIKey, SMILES, formula, kind, CAS number and ChEBI, ChEMBL, PubChem and UniProt ids. The files are small gzip
   files fetched only when wanted, so a search costs one or two fetches of a few tens of kB.

     AG4.find(text)      → Promise<[entry]>  a name (exact, any case), an InChIKey or its first block, a CAS number,
                                             CHEBI:15365, CHEMBL25, CID 2244 (or "pubchem 2244"), a UniProt accession,
                                             "entry 1234"; [] when nothing is found
     AG4.suggest(prefix, n) → Promise<[{name, id}]>   names that start with prefix (for a search box's list)
     AG4.entry(id)       → Promise<entry|null>
     AG4.byInchikey(key) → Promise<[entry]>  the entries of that structure (the full key; else the first block)
     AG4.meta()          → Promise<meta>     counts and the kinds
   entry: {id, name, inchikey, smiles, formula, kind, cas, chebi ('CHEBI:…'), chembl ('CHEMBL…'), pubchem, uniprot, also[]}

   The AG4 codes themselves (12 GB) are not in AgileSynth's repository and are not used here: what the Molecule tab
   shows for an entry is worked out from its SMILES, as AgileSynth does for an entry whose code is not imported. */
(() => {
  'use strict';
  const BASE = (() => {
    const s = document.currentScript && document.currentScript.src;
    return s ? new URL('../data/ag4/', s).href : 'data/ag4/';
  })();
  let metaP = null;
  const cache = new Map();          // url → Promise<string[]> (lines)
  const MAX_CACHE = 64;

  function meta() {
    if (!metaP) metaP = fetch(BASE + 'meta.json').then(r => { if (!r.ok) throw new Error('the AG4 index is not on this site (data/ag4/meta.json: ' + r.status + ')'); return r.json(); });
    return metaP;
  }
  async function gunzip(buf) {
    const b = new Uint8Array(buf);
    if (!(b[0] === 0x1f && b[1] === 0x8b)) return new TextDecoder().decode(b);       // a server that already took the gzip off
    if (typeof DecompressionStream === 'function') {
      const s = new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'));
      return await new Response(s).text();
    }
    throw new Error('this browser cannot unpack the AG4 index (no DecompressionStream)');
  }
  function lines(url) {
    if (cache.has(url)) return cache.get(url);
    const p = fetch(url).then(r => { if (!r.ok) throw new Error(url + ': ' + r.status); return r.arrayBuffer(); })
      .then(gunzip).then(t => t.split('\n').filter(Boolean));
    p.catch(() => cache.delete(url));
    cache.set(url, p);
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
    return p;
  }
  const pad = n => String(n).padStart(4, '0');
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  // the file of a key index whose first key is the last one ≤ key
  function fileFor(first, key) {
    let lo = 0, hi = first.length - 1, at = 0;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (cmp(first[m], key) <= 0) { at = m; lo = m + 1; } else hi = m - 1; }
    return at;
  }
  // every id filed under key in index k (a key can sit at the end of one file and the start of the next)
  async function idsFor(k, key) {
    const M = await meta(), ix = M.index[k];
    if (!ix || !ix.first.length) return [];
    let f = fileFor(ix.first, key);
    if (f > 0 && ix.first[f] === key) f--;      // the same key may also end the file before
    const out = [];
    for (; f < ix.first.length && cmp(ix.first[f], key) <= 0; f++) {
      for (const ln of await lines(`${BASE}ix/${k}/${pad(f)}.bin`)) {
        const t = ln.indexOf('\t'), kk = ln.slice(0, t);
        if (kk === key) out.push(+ln.slice(t + 1));
      }
    }
    return [...new Set(out)];
  }
  async function prefixIn(k, prefix, n) {
    const M = await meta(), ix = M.index[k];
    if (!ix || !ix.first.length) return [];
    let f = fileFor(ix.first, prefix);
    if (f > 0 && ix.first[f].startsWith(prefix)) f--;
    const out = [];
    for (; f < ix.first.length && out.length < n; f++) {
      if (cmp(ix.first[f], prefix) > 0 && !ix.first[f].startsWith(prefix)) break;
      for (const ln of await lines(`${BASE}ix/${k}/${pad(f)}.bin`)) {
        const t = ln.indexOf('\t'), kk = ln.slice(0, t);
        if (kk.startsWith(prefix)) { out.push([kk, +ln.slice(t + 1)]); if (out.length >= n) break; }
      }
    }
    return out;
  }
  async function entry(id) {
    const M = await meta();
    id = +id;
    if (!(id >= 1 && id <= M.entries)) return null;
    const ls = await lines(`${BASE}rec/${pad(Math.floor((id - 1) / M.per))}.bin`);
    const ln = ls[(id - 1) % M.per];
    if (!ln) return null;
    const f = ln.split('\t');
    return { id, name: f[0], inchikey: f[1], smiles: f[2], formula: f[3], kind: M.kinds[+f[4]] || '', cas: f[5],
      chebi: f[6] ? 'CHEBI:' + f[6] : '', chembl: f[7] ? 'CHEMBL' + f[7] : '', pubchem: f[8], uniprot: f[9],
      also: f[10] ? f[10].split('\x1f') : [] };
  }
  const entries = ids => Promise.all(ids.slice(0, 50).map(entry)).then(es => es.filter(Boolean));
  const normName = s => s.trim().toLowerCase().replace(/\s+/g, ' ');

  async function find(text) {
    const q = String(text || '').trim();
    if (!q) return [];
    let m;
    if ((m = q.match(/^entry\s+(\d+)$/i))) return entries([+m[1]]);
    if (/^[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(q)) return entries(await idsFor('inchikey', q));
    if (/^[A-Z]{14}$/.test(q)) return entries((await prefixIn('inchikey', q + '-', 50)).map(h => h[1]));
    if (/^\d{2,7}-\d\d-\d$/.test(q)) return entries(await idsFor('cas', q));
    if ((m = q.match(/^chebi:\s*(\d+)$/i))) return entries(await idsFor('chebi', m[1]));
    if ((m = q.match(/^chembl\s*(\d+)$/i))) return entries(await idsFor('chembl', m[1]));
    if ((m = q.match(/^(?:cid|pubchem)[\s:]*(\d+)$/i))) return entries(await idsFor('pubchem', m[1]));
    if (/^([OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9]([A-Z][A-Z0-9]{2}[0-9]){1,2})$/.test(q)) {
      const u = await idsFor('uniprot', q); if (u.length) return entries(u);
    }
    return entries(await idsFor('name', normName(q)));
  }
  async function suggest(prefix, n = 12) {
    const p = normName(prefix || '');
    if (p.length < 2) return [];
    const hits = await prefixIn('name', p, n * 4), seen = new Set(), out = [];
    for (const [name, id] of hits) { if (seen.has(id)) continue; seen.add(id); out.push({ name, id }); if (out.length >= n) break; }
    return out;
  }
  async function byInchikey(key) {
    if (!key) return [];
    const full = await idsFor('inchikey', key);
    return entries(full.length ? full : (await prefixIn('inchikey', key.slice(0, 15), 50)).map(h => h[1]));
  }
  window.AG4 = { find, suggest, entry, byInchikey, meta, BASE };
})();
