# Scanline 0.9.1 — the data release

Scanline 0.9.1 is published at <https://github.com/MillionsArch/scanline/releases/tag/v0.9.1>. Installed 0.9.0 copies see it through the in-app updater.

## Your questions, answered

### Can merchants insert their own CSV data?

Yes. **Ctrl + I** imports a count sheet into the open purchase order. The file needs a header row with an item column and a quantity column; Scanline recognises `SKU`, `Supplier SKU`, `Item Code`, `Code`, `Barcode` and `UPC` for the item, and `Qty`, `Quantity`, `Count`, `Received` and `Units` for the number. Optional `Cost` / `Unit Cost` / `Buy Price` and `Retail` / `Price` / `MSRP` / `Sell Price` columns update those fields.

Quantities are absolute, not increments. Duplicate SKUs are summed. Rows whose SKU is not on the order are reported and left alone. The entire import is one undo step (**Ctrl + Z**). Commas, semicolons, tabs, quoted fields and embedded newlines are handled.

There is also CSV out: **Ctrl + E** writes every posted receipt line to a dated file in `%APPDATA%\Scanline\exports` and opens the folder. **File → Export this purchase order** writes the open order whether or not it has been received.

### Can it connect to Power BI?

Not as a live connector, and that is deliberate: a desktop app cannot host a Power BI connector without a cloud service in the middle, which would mean storing merchant data on a server and changing the privacy model.

Two paths work today:

1. **CSV (simplest).** **Settings → Export for Power BI** writes the receipt extract to a stable file name. In Power BI Desktop, use **Get data → Text/CSV**, set the column types, and **Refresh** picks up new receipts. For scheduled refresh in the Power BI service, put the export in OneDrive or SharePoint and use the Power BI gateway.
2. **SQLite through ODBC.** Point Power BI at `%APPDATA%\Scanline\scanline.db` with an SQLite ODBC driver and query `receipts` and `receipt_lines` directly.

The export has one row per received line and fourteen columns: `posted_at`, `po`, `supplier`, `location`, `mode`, `sku`, `product`, `variant`, `quantity`, `unit_cost`, `unit_retail`, `margin_pct`, `cost_total`, `retail_total`.

### Does it use SQLite?

Yes, as of 0.9.1. Receipts are stored in `%APPDATA%\Scanline\scanline.db`, opened with `node:sqlite`, the SQLite driver built into Electron's Node runtime. There is no native module to compile, no separate database server, and nothing to install on the merchant's PC.

- `receipts`: one row per posted delivery (date, PO, supplier, location, mode, units, cost value, retail value).
- `receipt_lines`: one row per SKU received, with the cost, retail and margin at the moment of receipt.
- WAL journal and foreign keys are on. The file survives app upgrades and uninstalling the program files.

### What information can they choose to display?

**Settings → Columns** toggles supplier SKU, ordered, on hand, cost, retail, margin and channels. Product and Received are fixed because the screen is unusable without them. The choice is saved in settings and applied on launch; hiding a column re-flows the table rather than leaving a gap.

There is also a **margin floor** (30% by default). Lines below it are banded red in the table, and the post review names them before anything is written. It warns rather than blocks, so a deliberate clearance delivery can still be posted.

## Does a SaaS cover sales, inventory, ordering, receiving and shipping?

Not at a small-retail price, and the market is clear about why. Those five functions together are an ERP, not a Shopify add-on:

| Function | Shopify today | What a five-in-one suite costs |
| --- | --- | --- |
| Sales | Native, and the reason the store exists | Included |
| Inventory quantities | Native, per location | Included |
| Shipping | Native labels and fulfilment | Included |
| Ordering | Basic purchase orders, read-only in the API | Included |
| Receiving | The weak point: page loads, no margin, no supplier SKU, no cost history | Included |

The products that genuinely cover all five — Cin7 Core, Katana, Prediko, NetSuite, Odoo, Zoho Inventory — run roughly $200–500+ per month at this scale, and they duplicate the sales and shipping that Shopify already does well. A merchant who buys one of them is paying for a second system of record.

Scanline takes the opposite position: own the one function Shopify handles worst, do it better than a generalist suite, and integrate around Shopify for everything else. Receiving is where the money is decided — what arrived, what it cost, what it will sell for — and it is the moment a merchant can still refuse a shipment or reprice it. Ordering and shipping stay in Shopify; the receipt ledger and CSV/BI exports make the data portable to whatever accounting or BI stack the merchant already has.

That is also the honest answer to "why not build all five": a one-person company cannot out-feature Cin7, but it can be three times faster at the dock, and speed at the dock is measurable in hours per delivery.

## Why $149 holds up

The comparison is not "free Shopify screen versus a $149 app." It is "an hour of a bookkeeper plus a data dead end versus a tool that costs less than two hours of that bookkeeper and keeps the history."

1. **A receipt ledger Shopify does not keep.** Shopify stores one cost per variant — the last price paid. Scanline keeps a dated row for every delivery with the cost, retail and margin at receipt, so "what did this cost in March" is still answerable after two supplier price changes.
2. **Count sheets without retyping.** A 200-unit delivery imported from a supplier CSV instead of keyed by hand saves 20–40 minutes, once.
3. **An export path, not a silo.** Every line leaves as CSV or SQLite for Power BI, Excel or an accountant, with a stable file for refresh. Most receiving tools trap this data in their own reports.
4. **A margin floor at the dock.** The app names the lines that would land below the store's floor before the receipt is written — the last moment a buyer can refuse or reprice.
5. **A table that fits the station.** Hiding cost, retail or channels is the difference between a 1280-pixel receiving PC showing what the clerk needs and a horizontal scroll bar.

One avoided repricing mistake or one skipped count-sheet retype pays for the licence. The one-time price also fits how receiving is bought: it is seasonal and episodic, and a subscription for a tool used three hours a week invites cancellation in February. The $79 annual renewal after the first year is optional and buys updates, not access.

## What is verified in this build

- 63 end-to-end UI tests inside the real Electron app, including the ledger write through IPC, CSV import counts and costs, unmatched reporting, bulk undo, Power BI export file contents, margin-floor flagging and the column chooser.
- 10 SQLite ledger tests, 101 unit tests on the shared core, and 33 DOM tests on the web prototype.
- The GitHub Actions release builds the installer on `windows-latest` and publishes it; the updater was checked against the live release and reports 0.9.0 → 0.9.1 with the correct asset.
- A packaged build (same layout as the Windows installer, without asar) boots and initialises the ledger.

## Known limits

- The installer is unsigned, so Windows SmartScreen warns on first run.
- The purchase-order GraphQL query follows the published 2026-10 schema but has not been run against a live store from this build environment. Treat the first connection as a verification step and post one line to a development store before a real delivery.
- Power BI scheduled refresh needs a gateway or a cloud copy of the export; there is no live connector and no server-side component.
