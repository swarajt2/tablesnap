# TableSnap — 1-Click Web Table to Excel (.xlsx), CSV, Google Sheets & Markdown

<!-- st2-badges:start -->
[![Get TableSnap for Microsoft Edge](https://img.shields.io/badge/Microsoft%20Edge-Add--ons-0078D7?logo=microsoftedge&logoColor=white)](https://microsoftedge.microsoft.com/addons/detail/afjfbdhdcgolnfhimcklifaihhidoofo) [![Get TableSnap for Firefox](https://img.shields.io/badge/Firefox-Add--ons-FF7139?logo=firefoxbrowser&logoColor=white)](https://addons.mozilla.org/addon/tablesnap-local-exporter/)
<!-- st2-badges:end -->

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

<!-- st2-ecosystem:start -->
## More ST2 Developer Tools

| Type | Tools |
|---|---|
| **Browser extensions** (Edge & Firefox) | PromptDock ([Edge](https://microsoftedge.microsoft.com/addons/detail/nfgkopkjmboiffohpddemnkimbmnpfcb) · [Firefox](https://addons.mozilla.org/addon/promptdock-ai-vault/)) · TableSnap ([Edge](https://microsoftedge.microsoft.com/addons/detail/afjfbdhdcgolnfhimcklifaihhidoofo) · [Firefox](https://addons.mozilla.org/addon/tablesnap-local-exporter/)) |
| **npm packages** | [st2-mcp-server](https://www.npmjs.com/package/st2-mcp-server) · [st2-dev-cli](https://www.npmjs.com/package/st2-dev-cli) |
| **Apify Actors** | [Website → LLM Markdown](https://apify.com/swarajt2/st2-website-to-llm-markdown) · [Email & Domain Enricher](https://apify.com/swarajt2/st2-email-domain-enricher) · [Contact & Tech Enricher](https://apify.com/swarajt2/st2-website-contact-tech-enricher) · [India GSTIN/PAN/IFSC Validator](https://apify.com/swarajt2/st2-indiabiz-bulk-validator) · [SEO Meta & Schema Auditor](https://apify.com/swarajt2/st2-bulk-seo-meta-schema-auditor) |
| **RapidAPI** | [CleanMD](https://rapidapi.com/Swaraj--Gx_iIxN-/api/cleanmd-website-to-llm-markdown) · [IndiaBiz](https://rapidapi.com/Swaraj--Gx_iIxN-/api/indiabiz-gstin-pan-ifsc-upi-utility) · [MailGuard](https://rapidapi.com/Swaraj--Gx_iIxN-/api/mailguard-email-domain-hygiene) |
| **Guides** | [Guides & Solutions](https://swarajt2.github.io/solutions/) · [ST2 Studio Hub](https://swarajt2.github.io/) |
<!-- st2-ecosystem:end -->
