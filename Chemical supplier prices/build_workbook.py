"""Build aggregator_prices.xlsx from the marketplace exports in raw/<marketplace>/.

Run from anywhere:  python build_workbook.py [--old PATH_TO_chemical_supplier_prices.xlsx] [--no-pubchem]

Inputs (all next to this script):
  raw/<marketplace>/*.csv|*.tsv|*.txt|*.xlsx|*.xls   original export files, kept unchanged
  sources_log.csv     one row per marketplace: marketplace,collected,date,problems  (written by hand / by the
                      browser session; becomes the "Sources" sheet together with the row counts found here)
  query_lists/library_compounds.csv   from make_query_lists.py (used to fill a missing name, and to check formulas)
Output:
  aggregator_prices.xlsx   Sources sheet, one sheet per supplier (merged across marketplaces), then the sheets
                           of the earlier workbook (Suppliers, Chem-Impex, Selleck Chemicals) kept as they are; the
                           marketplace suppliers are also added to its Suppliers status sheet
  pubchem_cache.json       PubChem answers, so a rerun asks PubChem only for new CAS numbers

The column names of the exports are matched with the synonym lists in COLUMN_SYNONYMS below; when a marketplace's
export uses a header not listed there, add it to the list (or to MARKETPLACE_OVERRIDES) and rerun.
"""
import argparse, json, re, sys, time, urllib.parse, urllib.request
from datetime import date
from pathlib import Path

import pandas as pd
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

HERE = Path(__file__).resolve().parent
RAW = HERE / "raw"
OUT = HERE / "aggregator_prices.xlsx"
CACHE = HERE / "pubchem_cache.json"
MAX_ROWS = 1_048_576 - 1          # one header row

COLUMNS = ["Name (as listed)", "CAS", "IUPAC name", "SMILES", "Supplier catalog #", "Quantity (pack size)",
           "Price", "Currency", "Stock / lead time", "Marketplace (source)", "Product URL"]

# lower-cased, punctuation-stripped header -> our field. First match wins, in this order.
COLUMN_SYNONYMS = {
    "name": ["name", "product name", "compound name", "chemical name", "molecule name", "title", "productname"],
    "cas": ["cas", "cas number", "cas no", "cas rn", "casrn", "cas registry number", "cas#"],
    "iupac": ["iupac name", "iupac", "iupacname"],
    "smiles": ["smiles", "canonical smiles", "structure smiles", "isomeric smiles"],
    "supplier": ["supplier", "supplier name", "vendor", "vendor name", "company", "manufacturer", "source supplier",
                 "seller", "brand"],
    "catalog": ["supplier catalog number", "supplier catalog", "catalog number", "catalog no", "catalog", "cat no",
                "catalogue number", "vendor code", "vendor id", "supplier code", "supplier id", "product code",
                "product id", "product number", "catalog #", "cat #", "sku"],
    "qty": ["pack size", "packsize", "package size", "pack", "package", "quantity", "qty", "amount", "size",
            "unit size"],
    "unit": ["unit", "units", "measure", "uom", "amount unit", "quantity unit", "measure unit"],
    "price": ["price", "price usd", "price eur", "price gbp", "list price", "unit price", "cost", "price value",
              "catalog price"],
    "currency": ["currency", "price currency", "cur"],
    "stock": ["stock", "availability", "in stock", "lead time", "delivery time", "delivery days", "shipping time",
              "stock status", "available", "delivery", "lead time days", "ships within", "tier"],
    "formula": ["formula", "molecular formula", "mf"],
    "url": ["url", "product url", "link", "product link", "page", "web link"],
    "mp_id": ["chemspace id", "csid", "molport id", "mcule id", "emolecules id", "emol id", "marketplace id", "id"],
}
# per marketplace: {our field: exact header in that marketplace's export}, for headers the synonyms miss
MARKETPLACE_OVERRIDES = {"chemspace": {}, "molport": {}, "emolecules": {}, "mcule": {}}
MARKETPLACE_LABEL = {"chemspace": "ChemSpace", "molport": "MolPort", "emolecules": "eMolecules", "mcule": "Mcule"}
# product page built from the marketplace's own ID when the export has no URL column
URL_TEMPLATES = {
    "chemspace": "https://chem-space.com/{id}",
    "molport": "https://www.molport.com/shop/molecule-link/{id}",
    "mcule": "https://mcule.com/{id}/",
}


def norm_header(h):
    return re.sub(r"[\s_\-\.,:()/]+", " ", str(h).strip().lower()).strip()


def map_columns(df, marketplace):
    found, used = {}, set()
    headers = {norm_header(c): c for c in df.columns}
    for field, exact in MARKETPLACE_OVERRIDES.get(marketplace, {}).items():
        if exact in df.columns:
            found[field] = exact; used.add(exact)
    for field, syns in COLUMN_SYNONYMS.items():
        if field in found:
            continue
        for s in syns:
            c = headers.get(norm_header(s))
            if c is not None and c not in used:
                found[field] = c; used.add(c); break
        else:   # header containing a synonym ("Price, USD (1 g)")
            for nh, c in headers.items():
                if c not in used and any(re.search(rf"\b{re.escape(norm_header(s))}\b", nh) for s in syns[:3]):
                    found[field] = c; used.add(c); break
    return found


def read_any(path):
    suf = path.suffix.lower()
    if suf in (".xlsx", ".xlsm", ".xls"):
        sheets = pd.read_excel(path, sheet_name=None, dtype=str)
        return [(f"{path.name}:{n}", d) for n, d in sheets.items()]
    if suf in (".csv", ".tsv", ".txt", ".gz"):
        sep = "\t" if ".tsv" in path.name.lower() else None
        return [(path.name, pd.read_csv(path, sep=sep, engine="python", dtype=str, encoding_errors="replace"))]
    return []


def clean(v):
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return ""
    s = str(v).strip()
    return "" if s.lower() in ("nan", "none", "null") else s


def to_price(v):
    s = clean(v)
    if not s:
        return None, ""
    cur = ""
    for sym, code in (("$", "USD"), ("€", "EUR"), ("£", "GBP"), ("¥", "JPY"), ("USD", "USD"), ("EUR", "EUR"),
                      ("GBP", "GBP"), ("CHF", "CHF"), ("JPY", "JPY"), ("CNY", "CNY")):
        if sym in s.upper() if sym.isalpha() else sym in s:
            cur = code; break
    num = re.sub(r"[^\d.,]", "", s)
    if "," in num and "." in num:
        num = num.replace(",", "")
    elif num.count(",") == 1 and len(num.split(",")[1]) in (1, 2):
        num = num.replace(",", ".")
    else:
        num = num.replace(",", "")
    try:
        return float(num), cur
    except ValueError:
        return None, cur


def quantity(qty, unit):
    q, u = clean(qty), clean(unit)
    if q and u and not re.search(r"[a-zA-Zµμ]", q):
        return f"{q} {u}"
    return q or u


def rows_from_export(marketplace, label, df, lib_by_cas, lib_by_smiles):
    m = map_columns(df, marketplace)
    if "price" not in m:
        return [], f"{label}: no price column found among {list(df.columns)[:20]}"
    if "supplier" not in m:
        return [], f"{label}: no supplier column found among {list(df.columns)[:20]}"
    out = []
    g = lambda r, f: clean(r.get(m[f])) if f in m else ""
    for r in df.to_dict("records"):
        price, cur_from_price = to_price(r.get(m["price"]))
        supplier = g(r, "supplier")
        if price is None or not supplier:
            continue
        cas, smi = g(r, "cas"), g(r, "smiles")
        lib = lib_by_cas.get(cas) or lib_by_smiles.get(smi) or {}
        url = g(r, "url")
        if not url and g(r, "mp_id") and marketplace in URL_TEMPLATES:
            url = URL_TEMPLATES[marketplace].format(id=urllib.parse.quote(g(r, "mp_id")))
        out.append({
            "supplier": supplier,
            "Name (as listed)": g(r, "name"),
            "CAS": cas or lib.get("cas", ""),
            "IUPAC name": g(r, "iupac"),
            "SMILES": smi,
            "Supplier catalog #": g(r, "catalog"),
            "Quantity (pack size)": quantity(r.get(m["qty"]) if "qty" in m else "", r.get(m["unit"]) if "unit" in m else ""),
            "Price": price,
            "Currency": g(r, "currency") or cur_from_price,
            "Stock / lead time": (f"{g(r, 'stock')} ({m['stock']})" if re.fullmatch(r"[\d.\-– ]+", g(r, "stock")) else g(r, "stock")),
            "Marketplace (source)": MARKETPLACE_LABEL.get(marketplace, marketplace),
            "Product URL": url,
            "_formula": g(r, "formula") or lib.get("formula", ""),
        })
    return out, f"{label}: {len(out)} priced rows (columns used: {m})"


# ---------- PubChem ----------
_last = [0.0]


def pubchem_get(url):
    wait = 0.21 - (time.time() - _last[0])          # at most 5 requests per second
    if wait > 0:
        time.sleep(wait)
    _last[0] = time.time()
    try:
        with urllib.request.urlopen(url, timeout=30) as resp:
            return json.loads(resp.read().decode())
    except Exception as e:
        code = getattr(e, "code", None)
        if code == 404:
            return None
        if code in (429, 503):
            time.sleep(5)
            return pubchem_get(url)
        return {"_error": str(e)}


def carbons(formula):
    m = re.match(r"^C(\d*)(?![a-z])", re.sub(r"[\s·.].*$", "", formula or ""))
    if not m:
        return 0 if formula else None
    return int(m.group(1) or 1)


def pubchem_fill(rows, use_network):
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    need = sorted({r["CAS"] for r in rows if r["CAS"] and (not r["IUPAC name"] or not r["SMILES"])})
    todo = [c for c in need if c not in cache]
    if use_network and todo:
        print(f"PubChem: looking up {len(todo)} CAS numbers (~{len(todo) * 0.45 / 60:.0f} min)")
        base = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound"
        for i, cas in enumerate(todo, 1):
            j = pubchem_get(f"{base}/name/{urllib.parse.quote(cas)}/cids/JSON")
            if j and "_error" in j:
                continue                                  # network problem: not cached, retried next run
            cids = (j or {}).get("IdentifierList", {}).get("CID", [])
            if not cids:
                cache[cas] = None
            else:
                p = pubchem_get(f"{base}/cid/{cids[0]}/property/IUPACName,SMILES,MolecularFormula/JSON")
                if p and "_error" in p:
                    continue
                props = ((p or {}).get("PropertyTable", {}).get("Properties") or [{}])[0]
                cache[cas] = {"cid": cids[0], "iupac": props.get("IUPACName", ""),
                              "smiles": props.get("SMILES") or props.get("CanonicalSMILES", ""),
                              "formula": props.get("MolecularFormula", "")}
            if i % 200 == 0:
                CACHE.write_text(json.dumps(cache)); print(f"  {i}/{len(todo)}")
        CACHE.write_text(json.dumps(cache))
    filled = skipped = 0
    for r in rows:
        hit = cache.get(r["CAS"]) if r["CAS"] else None
        if not hit or (r["IUPAC name"] and r["SMILES"]):
            continue
        a, b = carbons(r["_formula"]), carbons(hit["formula"])
        if a is not None and b is not None and max(a, b) > 0 and abs(a - b) / max(a, b) > 0.25:
            skipped += 1
            continue
        r["IUPAC name"] = r["IUPAC name"] or hit["iupac"]
        r["SMILES"] = r["SMILES"] or hit["smiles"]
        filled += 1
    return filled, skipped, len(need) - sum(1 for c in need if cache.get(c))


# ---------- workbook ----------
HEAD_FONT, HEAD_FILL = Font(bold=True, color="FFFFFF"), PatternFill("solid", fgColor="305496")
WIDTHS = [40, 13, 45, 45, 18, 14, 10, 9, 22, 14, 50]


def sheet_title(name, taken):
    base = re.sub(r"[\[\]:*?/\\]", "-", name).strip("' ") or "Unknown supplier"
    base = base[:31]
    t, n = base, 2
    while t.lower() in taken:
        suf = f" ({n})"; t = base[:31 - len(suf)] + suf; n += 1
    taken.add(t.lower())
    return t


def style_header(ws, ncols):
    for c in range(1, ncols + 1):
        cell = ws.cell(row=1, column=c)
        cell.font, cell.fill = HEAD_FONT, HEAD_FILL
        cell.alignment = Alignment(vertical="center", wrap_text=True)
    ws.freeze_panes = "A2"


def write_supplier(wb, supplier, rows, taken):
    names = []
    for start in range(0, max(len(rows), 1), MAX_ROWS):
        part = rows[start:start + MAX_ROWS]
        title = sheet_title(supplier if start == 0 else f"{supplier[:25]} ({start // MAX_ROWS + 1})", taken)
        ws = wb.create_sheet(title); names.append(title)
        ws.append(COLUMNS)
        for r in part:
            ws.append([r[c] for c in COLUMNS])
        style_header(ws, len(COLUMNS))
        for i, w in enumerate(WIDTHS, 1):
            ws.column_dimensions[get_column_letter(i)].width = w
        for row in ws.iter_rows(min_row=2, min_col=7, max_col=7):
            row[0].number_format = "#,##0.00"
        for row in ws.iter_rows(min_row=2, min_col=11, max_col=11):
            if row[0].value:
                row[0].hyperlink = row[0].value; row[0].style = "Hyperlink"
        ws.auto_filter.ref = ws.dimensions
    return names


def main():
    ap = argparse.ArgumentParser()
    here_copy = HERE / "chemical_supplier_prices.xlsx"
    ap.add_argument("--old", default=str(here_copy if here_copy.exists() else
                                         Path.home() / "Downloads" / "chemical_supplier_prices.xlsx"),
                    help="the earlier workbook to add onto (never modified)")
    ap.add_argument("--no-pubchem", action="store_true")
    a = ap.parse_args()

    lib_by_cas, lib_by_smiles = {}, {}
    lib_csv = HERE / "query_lists" / "library_compounds.csv"
    if lib_csv.exists():
        for r in pd.read_csv(lib_csv, dtype=str).fillna("").to_dict("records"):
            if r["cas"]: lib_by_cas.setdefault(r["cas"], r)
            lib_by_smiles.setdefault(r["smiles"], r)

    rows, notes, files = [], {}, {}
    for mdir in sorted(p for p in RAW.glob("*") if p.is_dir()):
        mk = mdir.name.lower()
        for f in sorted(mdir.rglob("*")):
            if not f.is_file():
                continue
            files.setdefault(mk, []).append(f.name)
            try:
                parts = read_any(f)
            except Exception as e:
                notes.setdefault(mk, []).append(f"{f.name}: could not read ({e})"); continue
            for label, df in parts:
                got, note = rows_from_export(mk, label, df, lib_by_cas, lib_by_smiles)
                rows += got; notes.setdefault(mk, []).append(note)

    # one row per compound per pack size per supplier per marketplace
    seen, uniq = set(), []
    for r in rows:
        k = (r["supplier"].lower(), r["Marketplace (source)"], r["CAS"], r["SMILES"], r["Supplier catalog #"],
             r["Quantity (pack size)"], r["Price"], r["Currency"])
        if k not in seen:
            seen.add(k); uniq.append(r)
    rows = uniq

    pc = (0, 0, 0)
    if rows and not a.no_pubchem:
        pc = pubchem_fill(rows, True)
    elif rows:
        pc = pubchem_fill(rows, False)

    by_sup = {}
    for r in rows:
        by_sup.setdefault(r["supplier"].strip(), []).append(r)
    # merge spellings that differ only in case / punctuation
    merged = {}
    for s, rs in by_sup.items():
        key = re.sub(r"[^a-z0-9]", "", s.lower())
        merged.setdefault(key, []).append((s, rs))
    by_sup = {max(v, key=lambda x: len(x[1]))[0]: [r for _, rs in v for r in rs] for v in merged.values()}

    # start from the earlier workbook (its sheets kept exactly as they are) and add onto it; the result is saved
    # as aggregator_prices.xlsx, the earlier file itself is never written
    base = Path(a.old)
    if base.exists():
        wb = load_workbook(base)
        old_sheets = [(ws.title, ws.max_row - 1) for ws in wb.worksheets]
    else:
        print(f"note: earlier workbook not found at {base}; starting a new one")
        wb = Workbook(); wb.remove(wb.active); old_sheets = []
    if "Sources" in wb.sheetnames:
        del wb["Sources"]
    src = wb.create_sheet("Sources", 0)
    taken = {t.lower() for t in wb.sheetnames}
    log = pd.read_csv(HERE / "sources_log.csv", dtype=str).fillna("") if (HERE / "sources_log.csv").exists() else None
    src.append(["Marketplace", "What was collected", "Date", "Problems", "Raw files", "Priced rows", "Suppliers",
                "Build notes"])
    for mk, lbl in MARKETPLACE_LABEL.items():
        lr = log[log["marketplace"].str.lower() == mk].to_dict("records")[0] if log is not None and \
            (log["marketplace"].str.lower() == mk).any() else {}
        mrows = [r for r in rows if r["Marketplace (source)"] == lbl]
        src.append([lbl, lr.get("collected", "" if files.get(mk) else "nothing collected yet"), lr.get("date", ""),
                    lr.get("problems", ""), ", ".join(files.get(mk, [])), len(mrows),
                    len({r["supplier"] for r in mrows}), " | ".join(notes.get(mk, []))])
    src.append([])
    src.append(["PubChem", f"IUPAC/SMILES filled for {pc[0]} rows; {pc[1]} rows left blank (carbon count off >25%); "
                f"{pc[2]} CAS numbers not found", date.today().isoformat(), "", "", "", "", ""])
    style_header(src, 8)
    for i, w in enumerate([14, 50, 12, 50, 40, 12, 10, 80], 1):
        src.column_dimensions[get_column_letter(i)].width = w

    counts = []
    for s in sorted(by_sup, key=lambda s: (-len(by_sup[s]), s.lower())):
        rs = sorted(by_sup[s], key=lambda r: (r["Name (as listed)"].lower(), r["CAS"], r["Supplier catalog #"], r["Price"]))
        name = s if s.lower() not in {t.lower() for t, _ in old_sheets} else f"{s[:14]} (marketplaces)"
        counts.append((s, len(rs), write_supplier(wb, name, rs, taken), sorted({r["Marketplace (source)"] for r in rs})))

    # add the marketplace suppliers to the earlier workbook's "Suppliers" status sheet
    if "Suppliers" in wb.sheetnames and counts:
        st = wb["Suppliers"]
        # drop rows a previous run of this script added, so a rerun does not repeat them
        for r in range(st.max_row, 1, -1):
            if str(st.cell(r, 4).value or "").startswith("Via marketplace"):
                st.delete_rows(r)
        for s, n, sheets, mps in counts:
            st.append([s, "Collected", n, f"Via marketplace ({', '.join(mps)}); sheet: {', '.join(sheets)}"])
    src.append([])
    src.append(["Earlier sheets", ", ".join(f"{t} ({n} rows)" for t, n in old_sheets) or f"not found: {base}",
                date.today().isoformat(), "", base.name, "", "", "kept unchanged from the earlier workbook"])

    wb.save(OUT)
    print(f"wrote {OUT}")
    print(f"{len(rows)} rows, {len(counts)} suppliers")
    for s, n, sheets, _ in counts:
        print(f"  {n:>8}  {s}" + (f"  (sheets: {', '.join(sheets)})" if len(sheets) > 1 else ""))
    for mk, ns in notes.items():
        for n in ns:
            print(f"  [{mk}] {n}")


if __name__ == "__main__":
    main()
