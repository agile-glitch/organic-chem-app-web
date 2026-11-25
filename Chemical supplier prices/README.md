# Chemical supplier prices

Copy this whole folder to `Documents/Chemical supplier prices/` on the computer with Chrome.

1. `python make_query_lists.py` (run here inside the repo checkout; already run: `query_lists/` holds 3,180 CAS
   numbers and 14,966 SMILES, cut into batches of 500). Needs the repo next to it, so run it before moving.
2. Collect the marketplace exports with Claude in Chrome; save each original file in `raw/<marketplace>/`.
3. Fill in `sources_log.csv` (what was collected, date, problems) for each marketplace.
4. `python build_workbook.py` (looks for `~/Downloads/chemical_supplier_prices.xlsx`; `--old PATH` to point elsewhere,
   `--no-pubchem` to skip the PubChem fill). Writes `aggregator_prices.xlsx` and prints rows per supplier.
   If a marketplace's export headers aren't recognised, the Sources sheet says so: add the header to
   `COLUMN_SYNONYMS` / `MARKETPLACE_OVERRIDES` in `build_workbook.py` and rerun.
