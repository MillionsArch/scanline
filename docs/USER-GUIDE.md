# Scanline user guide

Scanline is a Windows desktop app for receiving Shopify purchase orders. It is built for a receiving station: a PC, a USB barcode scanner, and a delivery on the dock.

This guide covers installation, connecting your store, the receiving loop, and what to do when something does not add up.

## Before you install

Scanline runs on 64-bit Windows 10 or 11. It needs about 400 MB of disk space, a screen at least 1080 pixels wide, and an internet connection to reach Shopify. A USB barcode scanner is optional but recommended; any scanner that types like a keyboard works, which is almost all of them.

You also need a Shopify store on a plan that allows custom apps, and permission in that store to create apps and grant Admin API access. Staff accounts without app permissions cannot connect the store.

## Install

Run `Scanline-Setup-0.9.0.exe` and follow the wizard. Setup installs to `C:\Program Files\Scanline`, adds a desktop shortcut and a Start Menu entry, and registers an uninstaller under Apps & features. Administrator rights are required because the app installs to Program Files for all users.

Windows SmartScreen may show "Windows protected your PC" because the installer is not yet code-signed. Choose **More info → Run anyway**. Code signing is planned; until then this warning is expected.

The first launch opens in demo mode with a sample purchase order. Nothing is sent to Shopify and nothing you type is saved to a store, so it is safe to experiment. A seven-step tutorial runs on first launch; press **F1** to see it again at any time.

## Connect your Shopify store

Scanline talks to Shopify through a custom app that you create in your own admin. The access token stays on your computer, encrypted, and is only ever sent to your store's own domain.

1. In Shopify admin, open **Settings → Apps and sales channels → Develop apps**.
2. Choose **Create an app**, name it `Scanline`, and confirm.
3. Open **Configuration → Admin API integration** and tick these scopes: `read_products`, `write_products`, `read_inventory`, `write_inventory`, `read_locations`.
4. Choose **Save**, then **Install app**.
5. Open **API credentials**, reveal the **Admin API access token**, and copy it. It begins with `shpat_`.
6. In Scanline, click **Demo data** in the top bar, or press **Ctrl + ,**, to open Settings.
7. Paste your store domain (`your-store.myshopify.com`) and the token, then press **Test connection**.
8. Pick the location that receives stock, clear **Use demo data**, and press **Save settings**.

The top bar should now show your store domain and the location you chose instead of "Demo data". If it still says demo, the settings were not saved.

Use the `myshopify.com` domain, not a custom domain. It appears under **Settings → Domains** in Shopify admin.

## Receive a delivery

Open the purchase order list at the top left and choose the delivery you are counting. Each entry shows the supplier, how many lines and units it holds, and whether it is open, partly received or complete.

Scan the first item. The matching line highlights, the received count goes up by one, and focus stays in the scan field so the next scan lands immediately. Scanning the same barcode again adds another unit. If you prefer the keyboard, type a supplier SKU and press **Enter**.

The row shows what you need to make a decision at the dock: quantity ordered, quantity received so far, stock on hand, cost, retail, margin and sales channels. Cost and retail are editable in place. Click the field or press **Tab** to move across them; margin recalculates as you type. A line that arrives short stays open with the remainder outstanding, which is how split deliveries should behave.

A scan that does not match any line on the order is rejected with a message and logged in the Activity panel. That is usually a mis-shipment, a substituted item, or a supplier SKU that differs from your product SKU.

## Post the receipt

Press **Post receipt** when the delivery is counted. The confirmation lists every line that will be written, the units, cost, retail and margin, and the exact Shopify operations that will run. Review it, then press **Confirm & write to Shopify**.

Scanline writes three things: an inventory adjustment per line at your chosen location, the variant cost where you changed it, and the retail price where you changed it. It then records a dated receipt in its local ledger and shows what Shopify accepted. If Shopify rejects the write, the dialog stays open with the reason, your counts are untouched, and you can fix the connection and press confirm again.

Only newly received units are sent. If a purchase order already shows 24 of 60 received and you count 12 more, the app posts 12, not 36.

## Cost, price and margin

Margin is `(retail − cost) ÷ retail`. Green is 50% or better, amber is 30–49%, red is below 30%. The footer totals the units, cost value, retail value and blended margin for the whole delivery, so you can see what a shipment is worth before it reaches the shelf.

Shopify stores one cost per variant — the last price paid — which distorts margin when a supplier changes price between deliveries. Scanline keeps its own dated receipts so the cost you posted on each delivery is still there later.

## Keyboard

| Key | What it does |
| --- | --- |
| Scan or type, then **Enter** | Add a unit to the matching line |
| **↑** **↓** | Move between lines while editing |
| **Tab** | Move across quantity, cost and retail |
| **Enter** | Commit the field and move down a line |
| **Esc** | Abandon the edit and return to scanning |
| **Ctrl + Z** | Undo the last change |
| **Ctrl + Enter** | Receive everything remaining on the order |
| **/** | Jump back to the scan field |
| **F1** | Replay the tutorial |
| **F2** | Open the documentation window |
| **Ctrl + ,** | Settings |

## Updates

Scanline checks its GitHub releases page on launch and when you press **Check for updates** in Settings. When a newer version exists, a bar appears at the top of the window. Press **Download**, watch the percentage, then press **Install**. The installer closes the app, replaces the program files, and leaves your settings and ledger untouched.

Updates are published as GitHub Releases by the workflow in the repository. If the app says the update channel is not configured, this build has no release repository set yet.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| "Shopify rejected the access token" | The token is wrong, revoked, or missing a scope. Re-check the Admin API access token and the five scopes above. |
| "No store found at …" | Use the `myshopify.com` domain rather than the custom domain. |
| "This store did not return purchase orders" | The store needs Admin API 2026-10 or newer and the `read_inventory` scope. Reinstall the custom app after adding scopes. |
| Quantities posted but prices did not | Price and cost writes are skipped when the value did not change. If you edited a price and it did not persist, confirm `write_products`. |
| A scan does nothing | Click the scan field first; some scanners only type into a focused field. Press **/** to focus it from anywhere. |
| The window opens in demo mode every time | Settings were not saved. Open Settings, clear **Use demo data**, and press **Save settings**. |
| The app will not start | Check Task Manager for a stuck `Scanline.exe`, end it, and start again. The app allows only one running copy. |

## Your data

Settings live in `%APPDATA%\Scanline\settings.json`. The API token in that file is encrypted with Windows DPAPI through Electron `safeStorage`, so copying the file to another machine will not expose a usable token. The receipt ledger is kept alongside it.

Scanline contacts two hosts: your own Shopify domain, and `api.github.com` when checking for updates. There is no telemetry, no analytics and no intermediary server. Uninstalling removes the program files and shortcuts; delete the `%APPDATA%\Scanline` folder if you also want the settings and ledger gone.

## Getting help

Press **F2** for the in-app documentation, or open `renderer/docs.html` from the installation folder in a browser. Support requests go to the address on your purchase receipt; include the app version from Settings and the exact message you saw.
