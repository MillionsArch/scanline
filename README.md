# Scanline

A receiving terminal for Shopify, packaged as a Windows desktop app.

Scanline is built for the part of inventory work Shopify handles worst: counting in a delivery. A purchase order opens on one screen, a USB barcode scanner types into the scan field, each scan increments the matching line, and cost, retail and margin sit on that same row. When the delivery is counted, one action writes quantities, cost and price back to Shopify and records a dated receipt.

## Why this exists

Shopify retired Stocky on 31 August 2026. Its native purchase orders replacement is workable for a few deliveries a week, but merchants receiving 200–500 units in a sitting report it takes three to four times longer than Stocky did, largely because every line edit is a page load and the receiving screen omits retail price, margin and stock on hand.

Shopify's GraphQL Admin API added read-only purchase orders in version 2026-10 (`inventoryPurchaseOrders`, `inventoryPurchaseOrder`). Purchase orders cannot be written by an app, so Scanline records what actually arrived and adjusts the catalogue to match — the same model Stocky used.

## What ships in this repository

| Path | What it is |
| --- | --- |
| `main.js` | Electron main process: window, menu, IPC, encrypted settings, single-instance lock |
| `preload.js` | Context bridge; the renderer never gets Node or the raw token |
| `shopify.js` | Admin GraphQL client for API 2026-10: connection test, locations, purchase orders, receipt write-back |
| `updater.js` | GitHub Releases check, download and launch |
| `renderer/index.html` | The receiving window |
| `renderer/terminal.js` | Scan handling, row editing, undo, posting |
| `renderer/core.js` | Pure calculation and formatting logic (shared with the web prototype) |
| `store.js` | SQLite receipt ledger (`node:sqlite`): schema, append, summary, export rows |
| `renderer/shell.js` | Tutorial engine, settings, columns, CSV actions, help panel, update bar |
| `renderer/docs.html` | In-app documentation window |
| `build/installer.nsi` | NSIS installer: desktop and Start Menu shortcuts, uninstall entry |
| `build/icon.ico` | App and installer icon, generated from the company mark |
| `.github/workflows/release.yml` | Tag-triggered Windows build and GitHub release |
| `tests/desktop.test.js` | 60 end-to-end UI tests run inside the real app |
| `tests/store.test.js` | 10 SQLite ledger tests |

The web prototype that preceded the desktop app lives in `../scanline/`: a single-file HTML build with 101 unit tests and 33 DOM tests.

## Install (end user)

Run `Scanline-Setup-0.9.1.exe`. It installs to `C:\Program Files\Scanline`, creates a desktop shortcut and a Start Menu entry, and registers an uninstaller in Apps & features. Windows SmartScreen will warn about an unknown publisher until the installer is code-signed.

The app opens in demo mode with a twelve-line purchase order so the workflow can be tried without a store. Connecting a real store is covered in `docs/USER-GUIDE.md`.

## Develop

```bash
npm install
npm start                 # run the app
npm start -- --devtools   # run with DevTools detached
```

The renderer can also be opened directly in a browser (`renderer/index.html`) for layout work; the preload bridge falls back to stub data so nothing crashes, but Shopify calls and encrypted settings only work inside Electron.

## Test

```bash
npm test                              # 60 desktop UI tests (headless Chromium via xvfb on Linux)
node --test tests/store.test.js       # 10 SQLite ledger tests
xvfb-run -a npx electron . --smoke    # boot the app and capture /tmp/scanline-smoke.png
```

`npm test` runs the real renderer with the real preload bridge and the real IPC handlers. It covers row rendering, scan increment and rejection, undo, the post review dialog, tutorial navigation and spotlighting, help panel, settings round-trip, token isolation, documentation presence, the update channel and the complete write-back path including a failed post and a retry. It also covers the 0.9.1 data features: ledger writes through IPC, CSV count import with unmatched reporting and bulk undo, purchase-order export shape, margin-floor flagging and the column chooser.

On Windows, run `npm test` without `xvfb-run`. The suite writes `/tmp/desktop-results.json`; on Windows that path resolves under the current drive, so adjust the constant at the bottom of `tests/desktop.test.js` if you need the file.

## Build the Windows installer

```bash
npx electron-packager . Scanline --platform=win32 --arch=x64 --out=release \
  --overwrite --icon=build/icon.ico --app-version=0.9.1 --prune=true

makensis build/installer.nsi     # writes release/Scanline-Setup-0.9.1.exe
```

The installer is about 109 MB because it carries the Electron runtime. `makensis` is available on Linux (`apt install nsis`) and Windows (`choco install nsis`).

## Publish an update

1. Set `REPO` in `main.js` to the GitHub repository that will host releases (for example `anuevay/scanline`).
2. Bump `version` in `package.json` and `VERSION` in `build/installer.nsi`.
3. Commit, then push a tag: `git tag v0.9.1 && git push origin v0.9.1`.

The workflow builds the installer on `windows-latest`, attaches it to the release and publishes. Installed copies check `https://api.github.com/repos/<REPO>/releases/latest` on launch and from Settings, offer the download with a progress percentage, then run the installer. Settings and the local ledger live in the user profile, so an upgrade does not touch them.

Until `REPO` is set to a real repository, update checks report "Update channel is not configured in this build" and nothing else happens.

## Data features

**SQLite ledger.** Posted receipts are stored in `%APPDATA%\Scanline\scanline.db` (WAL, foreign keys). `receipts` holds one row per delivery; `receipt_lines` holds one row per SKU with the cost, retail and margin at receipt time. It is opened with `node:sqlite`, built into Electron's Node, so there is no native module, no rebuild step and no external database. Settings and the ledger sit outside the install directory, so upgrades leave them alone.

**CSV in.** **Ctrl + I** imports a count sheet. `parseCsv` handles quotes, embedded commas and newlines, semicolons and tabs; `mapCounts` matches header aliases (`SKU`, `Supplier SKU`, `Item Code`, `Barcode`, `UPC`; `Qty`, `Quantity`, `Count`, `Received`, `Units`), sums duplicate SKUs, sets absolute quantities, applies optional cost and retail columns, and returns the unmatched SKUs. The import is one undo entry.

**CSV out.** **Ctrl + E** writes a dated `scanline-receipts-YYYY-MM-DD.csv` in `exports/` with one row per received line and fourteen columns (`posted_at`, `po`, `supplier`, `location`, `mode`, `sku`, `product`, `variant`, `quantity`, `unit_cost`, `unit_retail`, `margin_pct`, `cost_total`, `retail_total`). **Settings → Export for Power BI** writes the same rows to a stable file name. `File → Export this purchase order` writes the open order whether or not it has been received.

**Power BI.** Desktop reads either the CSV (`Get data → Text/CSV`) or the SQLite file through an ODBC driver. Scheduled refresh needs the file in OneDrive or SharePoint with a gateway, or a database the service can reach; Scanline has no cloud connector and sends nothing to a server.

**Columns and margin floor.** Settings stores `columns` and `marginFloor`. The table head, colgroup and cells are generated from the visible set, so hiding a column re-flows the table; product and received are fixed. Lines below the floor are banded red and named in the post review.

## Security model

The Admin API token is entered by the merchant, sent over IPC to the main process, and stored with Electron `safeStorage` (DPAPI on Windows), prefixed `enc:`. It is never exposed to the renderer: `settings:get` returns `hasToken`, not the token. The renderer runs with `contextIsolation: true`, `nodeIntegration: false`, and a Content Security Policy that allows only local scripts and styles. The only outbound hosts are the merchant's own `*.myshopify.com` domain and `api.github.com` for update checks. There is no telemetry and no intermediary server.

## Known limits

The purchase-order query follows the 2026-10 schema as published, but it has not been exercised against a live store from this build environment. Field names on `InventoryPurchaseOrder` were still being extended during 2026; if Shopify renames a field the app surfaces the GraphQL error in the post dialog rather than failing silently. The first live connection should be treated as a verification step: open Settings, test the connection, load purchase orders, and post a single line to a development store before using it on a real delivery.

On-hand quantities shown in live mode come from the variant's total inventory, not the destination location, because per-location levels would need a second query per line. The demo data shows location-level figures.
