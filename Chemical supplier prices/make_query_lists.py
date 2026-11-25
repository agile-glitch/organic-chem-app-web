"""Read the app's compound library (read-only) and write the search lists for the marketplaces.

Outputs in query_lists/:
  library_compounds.csv   every library line: source, name, SMILES, formula, CAS, other names
  cas_list.txt            unique CAS numbers (one per line) - for CAS list/batch searches
  smiles_list.txt         unique SMILES of entries without a CAS - for SMILES list/batch searches
  cas_batches/, smiles_batches/   the same lists cut into chunks of BATCH lines (sites cap a paste)
"""
import csv, re, sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
OUT = Path(__file__).resolve().parent / "query_lists"
BATCH = int(sys.argv[1]) if len(sys.argv) > 1 else 500
CAS_RE = re.compile(r"^\d{2,7}-\d{2}-\d$")

def cas_ok(c):
    if not CAS_RE.match(c):
        return False
    d = c.replace("-", "")
    return sum(int(x) * (i + 1) for i, x in enumerate(reversed(d[:-1]))) % 10 == int(d[-1])

def lines(path, var):
    text = path.read_text(encoding="utf-8")
    m = re.search(var + r"\s*=\s*`(.*?)`", text, re.S)
    return [l for l in m.group(1).splitlines() if l.count("|") >= 6]

rows = []
for src, path, var in [("js/chem.js", REPO / "js/chem.js", "MOL_LIBRARY_RAW"),
                       ("data/library_more.js", REPO / "data/library_more.js", "MOL_LIBRARY_MORE")]:
    for l in lines(path, var):
        name, smi, key, formula, tags, other, cas = l.split("|")[:7]
        rows.append(dict(source=src, name=name, smiles=smi, key=key, formula=formula,
                         cas=cas.strip(), other_names=other))

OUT.mkdir(exist_ok=True)
with open(OUT / "library_compounds.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0]))
    w.writeheader(); w.writerows(rows)

cas, bad = [], []
for r in rows:
    for c in re.split(r"[;,\s]+", r["cas"]):
        if c:
            (cas if cas_ok(c) else bad).append(c)
cas = list(dict.fromkeys(cas))
smiles = list(dict.fromkeys(r["smiles"] for r in rows if not r["cas"] and r["smiles"]))

def write(name, items):
    (OUT / f"{name}.txt").write_text("\n".join(items) + "\n", encoding="utf-8")
    d = OUT / f"{name.split('_')[0]}_batches"; d.mkdir(exist_ok=True)
    for old in d.glob("*.txt"): old.unlink()
    for i in range(0, len(items), BATCH):
        (d / f"{name.split('_')[0]}_{i // BATCH + 1:03d}.txt").write_text("\n".join(items[i:i + BATCH]) + "\n", encoding="utf-8")

write("cas_list", cas); write("smiles_list", smiles)
print(f"library lines: {len(rows)}  (chem.js {sum(r['source']=='js/chem.js' for r in rows)}, "
      f"library_more.js {sum(r['source']!='js/chem.js' for r in rows)})")
print(f"unique valid CAS: {len(cas)}  invalid CAS strings skipped: {len(bad)} {bad[:10]}")
print(f"unique SMILES without CAS: {len(smiles)}  batches of {BATCH}")
