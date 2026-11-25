# Chemical supplier prices

Copy this whole folder to `Documents/Chemical supplier prices/` on the computer with Chrome.

1. `python make_query_lists.py` (run here inside the repo checkout; already run: `query_lists/` holds 3,180 CAS
   numbers and 14,966 SMILES, cut into batches of 500). Needs the repo next to it, so run it before moving.
2. Collect the marketplace exports with Claude in Chrome; save each original file in `raw/<marketplace>/`.
3. Fill in `sources_log.csv` (what was collected, date, problems) for each marketplace.
4. Put the earlier `chemical_supplier_prices.xlsx` in this folder (or leave it in Downloads), then
   `python build_workbook.py` (`--old PATH` to point elsewhere, `--no-pubchem` to skip the PubChem fill).
   It adds onto the earlier workbook: its Suppliers, Chem-Impex and Selleck Chemicals sheets stay as they are, a
   Sources sheet goes first, each marketplace supplier gets its own sheet after them (a supplier that already has a
   sheet, e.g. Chem-Impex, gets "<name> (marketplaces)"), and each is added to the Suppliers status sheet. The
   result is saved as `aggregator_prices.xlsx`; the earlier file is never written.
   If a marketplace's export headers aren't recognised, the Sources sheet says so: add the header to
   `COLUMN_SYNONYMS` / `MARKETPLACE_OVERRIDES` in `build_workbook.py` and rerun.
