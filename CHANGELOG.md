# Changelog

All notable changes to Scanline are recorded here. Versions follow semantic versioning; the Windows installer and the app share a version number.

## 0.9.1 — 30 December 2026

The data release: receipts now persist in a real database, counts can arrive as a CSV, and the table bends to how a store actually works.

### Added

A SQLite receipt ledger. Every posted receipt writes one row to `receipts` and one row per SKU to `receipt_lines`, with the cost, retail and margin at the moment of receipt. The database is `%APPDATA%\Scanline\scanline.db`, uses WAL, and survives upgrades and reinstalls of the program files. It is opened with `node:sqlite`, which ships inside Electron, so there is no native module to compile and no external database to install.

CSV count-sheet import (**Ctrl + I**). A file with a SKU column and a quantity column sets the counts on the open purchase order. Header names are matched loosely (`SKU`, `Supplier SKU`, `Item Code`, `Barcode`; `Qty`, `Quantity`, `Count`, `Units`), optional cost and retail columns update prices, duplicate SKUs are summed, unmatched SKUs are reported, and the whole import is a single undo step.

CSV export. **Ctrl + E** writes every receipt line to `%APPDATA%\Scanline\exports\scanline-receipts.csv` with fourteen columns, one row per line, and opens the folder. **File → Export this purchase order** writes the open order with ordered, received, backorder, on hand, cost, retail and margin. **Settings → Export for Power BI** writes the same receipt extract to a stable file name for a refreshable report.

A column chooser in Settings. Supplier SKU, ordered, on hand, cost, retail, margin and channels can each be hidden; product and received stay fixed. The choice is saved and applied on launch.

A margin floor in Settings, 30% by default. Lines below it are banded red in the table, and the post review names them before anything is written. It warns rather than blocks, so a deliberate clearance delivery can still be posted.

### Changed

The table header and column widths are now generated from the visible column set instead of being fixed markup, so hiding a column re-flows the table rather than leaving a gap.

The post review's warning line now carries either the over-receipt warning or the margin-floor warning, whichever applies first, instead of only over-receipts.

### Verified

60 end-to-end UI tests run inside the real Electron app: the original 43 plus ledger writes through IPC, ledger summary contents, CSV import counts and costs, unmatched reporting, bulk undo, purchase-order export shape, margin-floor flagging and review warning, column hiding, fixed columns, and settings persistence.

101 unit tests on the shared core (CSV parsing and quoting, header aliases, count mapping, receipt rows), 10 SQLite ledger tests, and 33 DOM tests on the web prototype, all passing.

## 0.9.0 — 30 December 2026

First packaged Windows build.

### Added

A receiving screen built around one purchase order: twelve lines visible at once, scan-to-increment, inline editing of cost and retail, live margin, stock on hand and sales-channel chips. Partial deliveries stay open with the remainder visible on the row.

A seven-step tutorial with a real spotlight on the purchase-order picker, the scan bar, a partial line, an editable price row and the post button. It advances by itself when you scan during the scan step and when you post during the post step, and can be replayed with F1.

A help panel with getting started, the full shortcut list and troubleshooting, plus a separate documentation window (F2) covering connection, receiving, margin, partials, write-back, updates, privacy and a search box.

Settings for shop domain, Admin API token, location and demo mode, with a connection test that loads real locations. The token is encrypted with Electron `safeStorage` and never returned to the renderer.

A post review dialog that lists every line to be written, the units, cost, retail and margin, and the exact GraphQL operations, before anything is sent.

Real Shopify write-back: `inventoryAdjustQuantities` for the newly received units at the chosen location, and `productVariantsBulkUpdate` grouped by product for cost and retail. Only deltas are posted, so re-posting a partly received order does not double-count. Failures keep the dialog open with the reason and leave the counts intact.

A GitHub Releases updater: launch check, manual check from Settings, download with a progress percentage, then run the installer in place.

An NSIS installer that installs to Program Files, creates a desktop shortcut and Start Menu entry, writes an Apps & features uninstall entry, and ships the company icon.

A tag-triggered GitHub Actions workflow that builds the installer on `windows-latest` and publishes it as a release asset.

### Fixed during the build

The desktop window was missing the post-review and receipt-posted dialogs, which left the terminal throwing on load and the table empty. Both dialogs were restored and the help hooks were pointed at the slide-over panel.

Undo and receive-all were unreachable while the scan field had focus, which is the normal state at a receiving station. Both shortcuts now work from the scan field and from an editable cell.

The first-run tutorial covered the interface with a flat scrim on steps without a target and did not highlight anything on steps with one; the spotlight now positions and sizes to the target and the coach card follows it.

Update checks ignored the manual "force" flag and always bypassed the cache; the flag is now respected, and an unconfigured release repository reports a clear message instead of an HTTP error.

### Verified

43 end-to-end UI tests run inside the real Electron app with the real preload bridge and IPC handlers: rendering, scanning, rejection, undo, the review dialog, tutorial navigation and spotlighting, help, settings round-trip, token isolation, documentation, update channel, write-back success, write-back failure and retry, delta-only payloads, next-order navigation and demo labelling.

The web prototype that preceded this build carries 76 unit tests and 33 DOM tests, all passing.

### Known limits

The purchase-order query follows the published 2026-10 schema but has not been run against a live store from this build environment. Treat the first connection as a verification step and post one line to a development store before using it on a real delivery.

The installer is unsigned, so Windows SmartScreen warns on first run.
