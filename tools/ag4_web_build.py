#!/usr/bin/env python3
"""AgileSynth's AG4 index (all 4,735,254 entries of the AgileCHEM library) as static files the page can read: data/ag4/.

    python tools/ag4_web_build.py AGILESYNTH_FOLDER     (a copy of agile-glitch/AgileSynth: reads its
                                                         docs/AG4_index_1.sqlite.xz to _3; or give a folder already
                                                         holding idx1.sqlite to idx3.sqlite, unpacked)

The page has no server, so the index is cut into small gzip files (.bin, gunzipped by the page itself with
DecompressionStream, so no server's own compression gets in the way), fetched only when wanted (js/ag4_index.js):

  data/ag4/meta.json          counts, the kinds, and for each key index the first key of each of its files
  data/ag4/rec/NNNN.bin       the entries, PER to a file, in id order: one line per entry, tab-separated:
                              name, InChIKey, SMILES, formula, kind (its number in meta.kinds), CAS, ChEBI, ChEMBL,
                              PubChem, UniProt, other names (separated by U+001F)
  data/ag4/ix/K/NNNN.bin      key index K, sorted by key: "key<TAB>id" lines; K is name (lower case, spaces
                              collapsed; the entry's name and every other name, but not a bare ChEMBL id), inchikey,
                              (searched by prefix for the first block: a structure whatever its stereo), cas, chebi
                              (number), chembl (number), pubchem, uniprot

Standard library only. The AG4 codes themselves (12 GB) are not part of AgileSynth's repository and are not used:
labels are worked out in the page from each entry's SMILES.
"""
import gzip, json, lzma, os, re, shutil, sqlite3, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'ag4')
PER = 2000                     # entries in a rec file
CHUNK = 192 * 1024             # raw bytes of a key-index file (before gzip)
US = '\x1f'


def sources(folder):
    """idx1..3.sqlite, unpacked from AgileSynth's docs/ if need be (into a scratch folder beside OUT)"""
    have = [os.path.join(folder, f'idx{k}.sqlite') for k in (1, 2, 3)]
    if all(os.path.exists(p) for p in have): return have
    tmp = os.path.join(ROOT, 'build', 'ag4_unpacked'); os.makedirs(tmp, exist_ok=True)
    out = []
    for k in (1, 2, 3):
        src = os.path.join(folder, 'docs', f'AG4_index_{k}.sqlite.xz'); dst = os.path.join(tmp, f'idx{k}.sqlite')
        if not os.path.exists(dst):
            print('unpacking', src); sys.stdout.flush()
            with lzma.open(src) as f, open(dst + '.tmp', 'wb') as o: shutil.copyfileobj(f, o, 1 << 22)
            os.replace(dst + '.tmp', dst)
        out.append(dst)
    return out


def clean(v):
    return '' if v is None else str(v).replace('\t', ' ').replace('\n', ' ').replace('\r', ' ').replace(US, ' ')


def norm_name(s):
    return re.sub(r'\s+', ' ', s.strip().lower())


def gz(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f: f.write(gzip.compress(text.encode('utf-8'), 9, mtime=0))


def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    t0 = time.time()
    dbs = sources(sys.argv[1])
    if os.path.exists(OUT): shutil.rmtree(OUT)
    os.makedirs(OUT)
    kinds, kind_no = [], {}
    keys = {k: [] for k in ('name', 'inchikey', 'cas', 'chebi', 'chembl', 'pubchem', 'uniprot')}
    lines, file_no, total = [], 0, 0
    built = None

    def flush():
        nonlocal lines, file_no
        if lines: gz(os.path.join(OUT, 'rec', f'{file_no:04d}.bin'), '\n'.join(lines) + '\n')
        lines = []; file_no += 1

    for db in dbs:
        c = sqlite3.connect(db)
        built = built or dict(c.execute('select item, value from meta')).get('built')
        others = {}
        for name, i in c.execute('select name, id from names'): others.setdefault(i, []).append(name)
        for row in c.execute('select id, name, inchikey, smiles, formula, kind, cas, chebi, chembl, pubchem, uniprot '
                             'from entries order by id'):
            i, name, ik, smi, formula, kind, cas, chebi, chembl, cid, uni = row
            assert i == total + 1, (db, i, total)
            total = i
            if kind not in kind_no: kind_no[kind] = len(kinds); kinds.append(kind)
            also = [n for n in dict.fromkeys(others.get(i, [])) if n and n != name][:25]
            chebi_n = (chebi or '').replace('CHEBI:', ''); chembl_n = (chembl or '').replace('CHEMBL', '')
            lines.append('\t'.join(clean(v) for v in (name, ik, smi, formula, kind_no[kind], cas, chebi_n, chembl_n, cid, uni))
                         + '\t' + US.join(clean(n) for n in also))
            if len(lines) == PER: flush()
            for n in [name] + also:
                if n and not re.fullmatch(r'CHEMBL\d+', n): keys['name'].append((norm_name(clean(n)), i))
            if ik: keys['inchikey'].append((ik, i))
            for k, v in (('cas', cas), ('chebi', chebi_n), ('chembl', chembl_n), ('pubchem', cid), ('uniprot', uni)):
                if v:
                    for part in str(v).replace(';', ',').split(','):
                        part = part.strip()
                        if part: keys[k].append((part, i))
        c.close()
        print(f'{db}: up to entry {total:,} ({time.time() - t0:.0f} s)'); sys.stdout.flush()
    flush()

    index = {}
    for k, pairs in keys.items():
        pairs = sorted(set(pairs))
        first, buf, size, n = [], [], 0, 0
        for key, i in pairs:
            ln = f'{key}\t{i}'
            if size + len(ln) + 1 > CHUNK and buf:
                gz(os.path.join(OUT, 'ix', k, f'{n:04d}.bin'), '\n'.join(buf) + '\n'); n += 1; buf, size = [], 0
            if not buf: first.append(key)
            buf.append(ln); size += len(ln.encode('utf-8')) + 1
        if buf: gz(os.path.join(OUT, 'ix', k, f'{n:04d}.bin'), '\n'.join(buf) + '\n')
        index[k] = {'keys': len(pairs), 'first': first}
        print(f'index {k}: {len(pairs):,} keys in {len(first)} files'); sys.stdout.flush()

    meta = {'format': 'AgileCHEM web AG4 index 1', 'entries': total, 'per': PER, 'files': file_no, 'built': built,
            'source': 'AgileSynth docs/AG4_index_1..3.sqlite.xz (labels/ag4_index.py)', 'kinds': kinds,
            'fields': ['name', 'inchikey', 'smiles', 'formula', 'kind', 'cas', 'chebi', 'chembl', 'pubchem', 'uniprot', 'also'],
            'index': index}
    with open(os.path.join(OUT, 'meta.json'), 'w', encoding='utf-8') as f: json.dump(meta, f, ensure_ascii=False, separators=(',', ':'))
    print(f'done: {total:,} entries, {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
