# Scanline — business and launch brief

Prepared 30 December 2026 for Anuevay Incorporated, a Minnesota S-Corporation formed 26 December 2023 and based in Marshall, Minnesota. The company's federal tax ID is held separately and deliberately not reproduced in this document.

## The opening

Shopify retired Stocky on 31 August 2026. Stocky was free, and for years it was how small retailers received stock: scan a delivery, adjust quantities, set retail, post. Shopify's native purchase orders replaced it, and the merchants who use it hardest are not happy. In the Shopify Community thread tracking the migration, a high-volume retailer reports receiving 200–500 SKUs a week and says the native receiving screen takes three to four times longer than Stocky did. The specific complaints are concrete: no editable retail price on the receiving screen, no margin, no quantity on hand, no supplier SKU on scanned items, and a page load for every line edit.

Shopify's own roadmap makes the gap wider rather than narrower. Min/max replenishment is not planned for 2026. Purchase orders became readable through the Admin API in version 2026-10 (`inventoryPurchaseOrders`), but they are read-only: no app can write a receipt back onto the purchase order itself. Every app in this space therefore records what arrived and adjusts inventory, which is exactly what Stocky did.

That is the opening. Shopify will not optimise a receiving screen for a merchant counting 300 units on a Tuesday afternoon. A small, focused tool can.

## What we sell

Scanline is a Windows desktop app that turns a PC and a USB scanner into a receiving station. One purchase order is always open. A scan increments the matching line. Cost, retail, margin, stock on hand and sales channels sit on that row. When the delivery is counted, one confirmation writes the new units, the cost and the retail price back to Shopify and records a dated receipt.

The desktop choice is deliberate. Receiving happens at a bench with a scanner, a label printer and a packing slip, usually on a shop-floor PC that is not logged into Shopify admin all day. A browser tab competes with everything else; a dedicated window with a global scan field does not. It also sidesteps the App Store requirement that a listed app be an embedded web app, which would put a page load back between the scan and the row.

## Who buys it

The buyer is an independent retailer running Shopify POS with a physical shop, turning over roughly $500k to $5M a year, receiving between 100 and 500 units a week across one to three locations. They used Stocky, they lost it, and they are either paying a consultant to build something or doing the count on paper and reconciling later. The person who feels the pain is the owner or the operations manager, and they buy in the fourth quarter when deliveries pile up.

Adjacent buyers exist and should not be chased first: small wholesalers receiving supplier deliveries, and agencies that run operations for several retail clients. Both are worth a multi-station or agency licence later.

## Pricing

Receiving is seasonal and episodic. A subscription for a tool used three hours a week invites cancellation in February, so the primary offer is a perpetual licence with a year of updates.

| Plan | Price | What it covers |
| --- | --- | --- |
| Station | $149 one-time | One PC, one store, 12 months of updates, then $79 a year optional |
| Multi-station | $249 one-time | Up to three PCs in one store, same update terms |
| Agency | $499 one-time | Up to ten PCs across client stores, priority support |

A monthly option at $19 should exist at checkout for buyers who refuse a one-time charge, but it should not be the default. The one-time price is the argument against "we will just use the free Shopify screen": $149 is less than two hours of a bookkeeper's time, and the app saves that in the first delivery.

The 0.9.1 data release is what makes the price defensible against a free screen and against a $99 spreadsheet:

- **A receipt ledger Shopify does not keep.** Shopify stores one cost per variant — the last price paid. Scanline keeps a dated row for every delivery with cost, retail and margin at the time of receipt, so a merchant can answer "what did this actually cost in March" after the supplier has repriced twice. That is a bookkeeping and pricing asset, not a UI convenience.
- **Count sheets without retyping.** Suppliers send CSV count sheets and staff count on paper. Importing one sets the whole order in a keystroke, reports SKUs that do not match, and undoes as one step. On a 200-unit delivery this alone is 20–40 minutes.
- **An export path, not a data silo.** Every receipt line leaves as CSV or SQLite for Power BI, Excel or an accountant, with a stable file for refresh. Most receiving tools trap this data in their own reports.
- **A margin floor at the dock.** The app names the lines that would land below the store's floor before the receipt is written, which is the moment a buyer can still refuse or reprice the shipment.
- **A table that fits the station.** Hiding cost, retail or channels is the difference between a 1280-pixel receiving PC showing what the clerk needs and a horizontal scroll bar.

Put together: one avoided repricing mistake or one skipped count-sheet retype pays for the licence. The comparison is not "free Shopify screen versus $149 app"; it is "an hour of a bookkeeper plus a data dead end versus a tool that costs less than two hours of that bookkeeper and keeps the history."

At $149 through Paddle, the merchant of record takes 5% plus 50 cents, leaving about $141. Stripe at 2.9% plus 30 cents leaves about $144, but the seller then owns sales-tax registration and filing. Paddle is the better first choice for a one-person company selling into unknown states; revisit when volume justifies the 2% difference. Lemon Squeezy is not an option: it closed new sign-ups on 16 November 2026 and stops processing on 31 March 2027.

## Where it sells

Direct first. A landing page with a 90-second recording, the three prices, and a download button is enough to start, and it keeps the entire margin. The Shopify App Store is the long game, not the first move: listing requires an embedded web app, review, and a second codebase, and desktop software cannot be listed as-is.

The App Store economics are still worth planning for, because they are unusually generous at this scale: 0% revenue share on the first $1M of lifetime gross, 15% above it, plus 2.9% processing and a one-time $19 partner registration. A web companion that shares the same core logic would be a credible second product once the desktop version has paying customers and a support rhythm.

AppSumo is a possible cash injection and feedback engine, not a channel: roughly $20k–35k net from 500 lifetime deals, with 30–40% commission, high refund rates and months of support. It should only be considered after the product is stable and the documentation is strong.

## First ten customers

The thread where merchants are complaining about the Stocky replacement is the best-qualified list in existence. The plan is to be useful in it before selling anything: answer the specific complaints with what the API now allows, post a short screen recording of a 20-unit delivery being received in under a minute, and offer five free "founding station" licences to the merchants who describe the most painful workflow. In exchange, ask for a 20-minute call and permission to quote anonymised numbers.

Around that, five parallel moves: list the app in the Shopify Partner directory; post an honest "I built this because Stocky disappeared" note in r/shopify and r/ecommerce; email thirty Shopify agencies that serve retail clients with a 30% referral offer; publish the receiving benchmark (units per minute, clicks per line) as a small piece of content; and put a 30-day money-back guarantee on the page so the decision is reversible.

The first ten customers should be treated as design partners, not revenue. Their receiving workflows will expose the field names, the exceptions and the edge cases that no amount of schema reading catches.

## Launch checklist

Code-signing is the highest-value purchase before launch. An OV certificate costs roughly $200–400 a year and removes the SmartScreen warning that otherwise costs more sales than any landing-page optimisation. After that: a Paddle account with tax settings, a refund policy and EULA, a support inbox with a stated response time, the GitHub repository set as the update channel, and a portable ZIP alongside the installer for IT departments that will not run an EXE.

## Risks

The largest technical risk is schema drift. Purchase orders are new in the API and Shopify has been extending the type through 2026; a renamed field breaks the import. The mitigation is already in the code — defensive parsing and a clear error in the post dialog rather than a silent failure — plus a fast patch cadence and a documented verification step on first connection.

The largest commercial risk is Shopify improving native receiving. If it does, the defence is speed and the ledger: a scanner-first screen, a dated cost history, and a price low enough that switching back is not worth the argument. The second commercial risk is distribution friction: desktop software has to be downloaded, installed and trusted, which is why signing and a portable build matter more than another feature.

Support load is the third. Every merchant's scanner behaves slightly differently and every store's SKUs are messy. The tutorial, the in-app documentation and the diagnostic messages are the support strategy; they need to stay ahead of the inbox.

## Numbers to watch

Activation is the metric that matters in the first month: the share of installs that connect a store and post a real receipt within 24 hours. After that, units posted per week per store, time from install to first post, refund rate (target under 5%), and renewal at twelve months. A conservative first year is 60 licences, about $8,500 net; a base case is 200 licences, about $28,000; a strong year with agency deals and a Q4 push is 500 licences, about $70,000 before renewals. Those are small numbers by software standards and meaningful numbers for a first product that costs almost nothing to run.
