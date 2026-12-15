# TableSnap — Browser Extension Store Submission Kit

Upload file: `tablesnap-v1.0.0.zip` (from https://github.com/swarajt2/tablesnap/releases/tag/v1.0.0)

## Copy-Paste Listing Fields (Firefox AMO, Edge Add-ons, Chrome Web Store)
- **Name**: `TableSnap — Export Any Web Table to Excel, CSV, Sheets & Markdown`
- **Short Summary** (132 chars max):
  `Detect any HTML or ARIA table on a webpage, clean columns, and export to real Excel (.xlsx), CSV, Sheets TSV, Markdown, or JSON.`
- **Category**: Productivity
- **Homepage URL**: `https://swarajt2.github.io/tablesnap/`
- **Privacy Policy URL**: `https://swarajt2.github.io/tablesnap/privacy.html`
- **Support URL**: `https://github.com/swarajt2/tablesnap/issues`
- **Terms URL**: `https://swarajt2.github.io/tablesnap/terms.html`

## Permission Justifications
- **`activeTab` + `scripting`**: Invoked ONLY when the user clicks the TableSnap toolbar icon to read visible `<table>` / ARIA `[role="grid"]` elements on the current tab and draw a temporary highlight border around the selected table.
- **`storage`**: Persists optional Pro license status locally in `chrome.storage.local`.
- **Host access (`live.dodopayments.com`)**: Used ONLY when a user enters a Pro license key and clicks Activate. Zero webpage data is ever transmitted.
- **Remote code**: `No` (100% bundled locally, including the zero-dependency OpenXML `.xlsx` writer).

## Visual Assets
- **Icon / Cover**: `docs/product-cover.png`
- **Screenshot 1 (1280×800)**: `docs/store-screenshot-1.png`
- **Social OpenGraph (1200×630)**: `docs/og-image.png`
