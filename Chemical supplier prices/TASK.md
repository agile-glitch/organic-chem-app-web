# Task: chemical prices from four marketplaces, added onto chemical_supplier_prices.xlsx

## Goal

Add marketplace prices to the earlier workbook `chemical_supplier_prices.xlsx` (in Downloads; sheets: Suppliers,
Chem-Impex, Selleck Chemicals), with **one sheet per supplier**. Gather the data with the Claude in Chrome extension
in the user's real Chrome, where they are signed in: ChemSpace (chem-space.com), MolPort (molport.com),
eMolecules (emolecules.com), Mcule (mcule.com). These list offers from hundreds of suppliers, including ones that
block automated access on their own sites (TCI, Ambeed, BLD Pharm, Combi-Blocks, Oakwood, AK Scientific, Fluorochem,
Enamine, MedChemExpress and others).

## Already prepared (this folder)

- `query_lists/cas_list.txt` (3,180 CAS numbers), `query_lists/smiles_list.txt` (14,966 SMILES of library compounds
  without a CAS), both also cut into batches of 500 in `cas_batches/` and `smiles_batches/`. Made by
  `make_query_lists.py` from the repo's compound library (`js/chem.js`, `data/library_more.js`; read only, never edit).
  Search by CAS first; use SMILES wherever a site's list or batch search accepts SMILES.
- `build_workbook.py` builds the result from the exports; see `README.md`.

## Steps

1. Copy this folder to `Documents/Chemical supplier prices/` and copy `~/Downloads/chemical_supplier_prices.xlsx`
   into it (never modify the original).
2. Read the chrome-browser skill. Start with `tabs_context_mcp`, open a **new tab**, leave the user's other tabs alone.
3. For each marketplace, first look in the account settings for an API key/token, and for list search, batch search
   or "export results" / "download CSV/Excel/SDF". Strongly prefer those over one product at a time.
   Save every downloaded export unchanged in `raw/<chemspace|molport|emolecules|mcule>/`.
4. Write what was collected, the date and any problems for each marketplace in `sources_log.csv`.
5. Run `python build_workbook.py`. If the Sources sheet says a column wasn't found, add the export's header to
   `COLUMN_SYNONYMS` / `MARKETPLACE_OVERRIDES` in the script and rerun.
6. Report row counts per supplier, and what couldn't be collected and why.

## Rules

- When a site needs a login, stop and ask the user to sign in. Never type passwords.
- Don't get around CAPTCHAs, bot checks (e.g. Cloudflare "Just a moment…"), rate limits or terms of use. If a site
  blocks or challenges you, stop and tell the user.
- Go slowly: about one page action every few seconds.
- Columns of every supplier sheet: Name (as listed) | CAS | IUPAC name | SMILES | Supplier catalog # |
  Quantity (pack size) | Price | Currency | Stock / lead time | Marketplace (source) | Product URL.
  One row per compound per pack size. Sheet named after the supplier, not the marketplace; a supplier's rows from
  several marketplaces go on one sheet. Over ~1,048,576 rows continues on "<supplier> (2)". (The script does this.)
- Missing IUPAC/SMILES are filled from PubChem by CAS (name search, max 5 requests/s, left blank if the carbon count
  is off by more than ~25%). (The script does this.)

## Known from earlier sessions

- eMolecules' free downloads have no per-supplier prices; Mcule's public files have no prices or supplier names.
  Use them at most as a note.
- ChemSpace, MolPort and Mcule have pricing APIs that need an account API key; check the account settings.
