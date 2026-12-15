# TableSnap — 1-Click Web Table to Excel (.xlsx), CSV, Google Sheets & Markdown

A fast, 100% local-first Manifest V3 browser extension (Chrome, Edge, Brave, Firefox) that detects HTML `<table>` and ARIA `[role="grid"]`/`[role="table"]` elements on the active tab, expands `colspan`/`rowspan`, cleans currency/percentages, and exports clean spreadsheets without any cloud server.

- **Website & Free Online Converter**: https://swarajt2.github.io/tablesnap/
- **Privacy Policy**: https://swarajt2.github.io/tablesnap/privacy.html
- **Releases**: https://github.com/swarajt2/tablesnap/releases

## Features
- Auto-detects HTML tables & ARIA grids on the active tab with live visual highlight
- Accurate `colspan` and `rowspan` expansion
- Optional currency/number normalization (`$1,240.50` -> `1240.5`, `42.5%` -> `0.425`) and empty-row removal
- Interactive column selector pills
- **Free Forever**: Copy for Sheets/Excel (TSV), UTF-8 BOM CSV download, clean Markdown copy (up to 50 rows)
- **Pro Lifetime ($19 one-time)**: Unlimited rows, native multi-sheet Excel `.xlsx` generator (zero dependencies, bold headers + typed numeric cells), and structured JSON array export

## Run Unit Tests
```bash
node test.mjs
```
