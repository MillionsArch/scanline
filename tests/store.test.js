"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const store = require("../store.js");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "scanline-store-"));
const file = path.join(dir, "ledger.db");

store.init(file);

function receipt(over) {
  return Object.assign({
    postedAt: "2026-12-30 09:14",
    po: "1042",
    supplier: "Summit Distribution",
    location: "Queen St.",
    mode: "live",
    lines: [
      { sku: "NV-1007", title: "Hydration Vest 5L", variant: "Black", quantity: 2, cost: 62, retail: 110 },
      { sku: "NV-1015", title: "Trucker Cap", variant: "Moss", quantity: 4, cost: 21, retail: 28 }
    ]
  }, over || {});
}

test("ledger", async (t) => {
  await t.test("creates the database file", () => {
    assert.ok(fs.existsSync(file));
  });

  await t.test("appends a receipt and derives totals", () => {
    const res = store.appendReceipt(receipt());
    assert.equal(res.id, 1);
    assert.equal(res.units, 6);
    assert.equal(res.costValue, 208);
    assert.equal(res.retailValue, 332);
    assert.equal(store.count(), 1);
  });

  await t.test("stores line margins", () => {
    const [r] = store.recent(1);
    assert.equal(r.lines.length, 2);
    assert.equal(r.lines[0].margin, 43.64);
  });

  await t.test("aggregates totals across receipts", () => {
    store.appendReceipt(receipt({ postedAt: "2026-12-31 10:00", po: "1043" }));
    const t2 = store.totals();
    assert.equal(t2.receipts, 2);
    assert.equal(t2.units, 12);
    assert.equal(t2.cost, 416);
    assert.equal(t2.margin, 37.35);
  });

  await t.test("orders recent receipts newest first", () => {
    const rows = store.recent(5);
    assert.equal(rows[0].po, "1043");
    assert.equal(rows[1].po, "1042");
  });

  await t.test("summarises by supplier, month and SKU", () => {
    const s = store.summary();
    assert.equal(s.bySupplier[0].supplier, "Summit Distribution");
    assert.equal(s.bySupplier[0].units, 12);
    assert.equal(s.byMonth.length, 1);
    assert.equal(s.byMonth[0].month, "2026-12");
    assert.equal(s.topSkus[0].sku, "NV-1015");
    assert.equal(s.topSkus[0].units, 8);
  });

  await t.test("exports one flat row per line", () => {
    const rows = store.exportRows();
    assert.equal(rows.length, 4);
    assert.deepEqual(Object.keys(rows[0]), store.EXPORT_COLUMNS);
    assert.equal(rows[0].cost_total, 124);
  });

  await t.test("rejects an empty receipt", () => {
    assert.throws(() => store.appendReceipt({ lines: [] }), /at least one line/i);
  });

  await t.test("rolls back a bad line instead of half-writing", () => {
    const before = store.count();
    assert.throws(() => store.appendReceipt({
      lines: [{ sku: "BAD", quantity: 1, cost: 1, retail: 2 }, { sku: null, quantity: 1, cost: 1, retail: 2, title: { toString() { throw new Error("boom"); } } }]
    }));
    assert.equal(store.count(), before);
  });
});
