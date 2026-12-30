"use strict";

/* Receipt ledger.
   Every posted receipt is written to a local SQLite database so the data
   survives upgrades, can be queried for reporting, and can be exported to a
   spreadsheet or Power BI. Uses the SQLite engine built into Electron's Node,
   so there is no native module to rebuild and nothing extra to install. */

const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

let db = null;
let dbPath = null;

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS receipts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  posted_at TEXT NOT NULL,
  po TEXT,
  supplier TEXT,
  location TEXT,
  mode TEXT,
  units INTEGER NOT NULL DEFAULT 0,
  cost_value REAL NOT NULL DEFAULT 0,
  retail_value REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS receipt_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  receipt_id INTEGER NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
  sku TEXT,
  title TEXT,
  variant TEXT,
  quantity INTEGER NOT NULL DEFAULT 0,
  unit_cost REAL NOT NULL DEFAULT 0,
  unit_retail REAL NOT NULL DEFAULT 0,
  margin_pct REAL,
  cost_total REAL NOT NULL DEFAULT 0,
  retail_total REAL NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_receipts_at ON receipts(posted_at);
CREATE INDEX IF NOT EXISTS idx_lines_receipt ON receipt_lines(receipt_id);
CREATE INDEX IF NOT EXISTS idx_lines_sku ON receipt_lines(sku);
`;

function init(file) {
  if (db) return db;
  dbPath = file;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec(SCHEMA);
  return db;
}

function ensure() {
  if (!db) throw new Error("The receipt database is not open.");
  return db;
}

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function appendReceipt(receipt) {
  const conn = ensure();
  const lines = Array.isArray(receipt && receipt.lines) ? receipt.lines : [];
  if (!lines.length) throw new Error("A receipt needs at least one line.");

  const postedAt = receipt.postedAt || new Date().toISOString().slice(0, 16).replace("T", " ");
  const units = lines.reduce((a, l) => a + (Number(l.quantity) || 0), 0);
  const costValue = round2(lines.reduce((a, l) => a + (Number(l.quantity) || 0) * (Number(l.cost) || 0), 0));
  const retailValue = round2(lines.reduce((a, l) => a + (Number(l.quantity) || 0) * (Number(l.retail) || 0), 0));

  conn.exec("BEGIN");
  try {
    const head = conn.prepare(
      "INSERT INTO receipts (posted_at, po, supplier, location, mode, units, cost_value, retail_value) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(
      postedAt,
      String(receipt.po || ""),
      String(receipt.supplier || ""),
      String(receipt.location || ""),
      String(receipt.mode || "demo"),
      units,
      costValue,
      retailValue
    );

    const insert = conn.prepare(
      `INSERT INTO receipt_lines
        (receipt_id, sku, title, variant, quantity, unit_cost, unit_retail, margin_pct, cost_total, retail_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const l of lines) {
      const qty = Number(l.quantity) || 0;
      const cost = Number(l.cost) || 0;
      const retail = Number(l.retail) || 0;
      const margin = retail > 0 ? round2(((retail - cost) / retail) * 100) : null;
      insert.run(
        Number(head.lastInsertRowid),
        String(l.sku || ""),
        String(l.title || ""),
        String(l.variant || ""),
        qty,
        round2(cost),
        round2(retail),
        margin,
        round2(qty * cost),
        round2(qty * retail)
      );
    }
    conn.exec("COMMIT");
    return { id: Number(head.lastInsertRowid), count: count(), units, costValue, retailValue };
  } catch (err) {
    conn.exec("ROLLBACK");
    throw err;
  }
}

function count() {
  const row = ensure().prepare("SELECT COUNT(*) AS n FROM receipts").get();
  return Number(row.n) || 0;
}

function totals() {
  const row = ensure().prepare(
    "SELECT COUNT(*) AS receipts, COALESCE(SUM(units),0) AS units, COALESCE(SUM(cost_value),0) AS cost, COALESCE(SUM(retail_value),0) AS retail FROM receipts"
  ).get();
  const cost = round2(row.cost);
  const retail = round2(row.retail);
  return {
    receipts: Number(row.receipts) || 0,
    units: Number(row.units) || 0,
    cost,
    retail,
    margin: retail > 0 ? round2(((retail - cost) / retail) * 100) : null
  };
}

function recent(limit) {
  const conn = ensure();
  const heads = conn.prepare(
    "SELECT * FROM receipts ORDER BY posted_at DESC, id DESC LIMIT ?"
  ).all(Math.max(1, Math.min(200, Number(limit) || 10)));

  const lineStmt = conn.prepare("SELECT * FROM receipt_lines WHERE receipt_id = ? ORDER BY id");
  return heads.map((r) => ({
    id: Number(r.id),
    postedAt: r.posted_at,
    po: r.po,
    supplier: r.supplier,
    location: r.location,
    mode: r.mode,
    units: Number(r.units),
    costValue: Number(r.cost_value),
    retailValue: Number(r.retail_value),
    lines: lineStmt.all(Number(r.id)).map((l) => ({
      sku: l.sku,
      title: l.title,
      variant: l.variant,
      quantity: Number(l.quantity),
      cost: Number(l.unit_cost),
      retail: Number(l.unit_retail),
      margin: l.margin_pct == null ? null : Number(l.margin_pct)
    }))
  }));
}

/* Aggregates for the in-app report and for anyone querying the database. */
function summary() {
  const conn = ensure();
  const bySupplier = conn.prepare(`
    SELECT supplier,
           COUNT(*) AS receipts,
           SUM(units) AS units,
           ROUND(SUM(cost_value), 2) AS cost,
           ROUND(SUM(retail_value), 2) AS retail
    FROM receipts
    WHERE supplier <> ''
    GROUP BY supplier
    ORDER BY units DESC
    LIMIT 8
  `).all().map((r) => ({
    supplier: r.supplier,
    receipts: Number(r.receipts),
    units: Number(r.units),
    cost: Number(r.cost),
    retail: Number(r.retail),
    margin: Number(r.retail) > 0 ? round2(((r.retail - r.cost) / r.retail) * 100) : null
  }));

  const byMonth = conn.prepare(`
    SELECT substr(posted_at, 1, 7) AS month,
           COUNT(*) AS receipts,
           SUM(units) AS units,
           ROUND(SUM(cost_value), 2) AS cost,
           ROUND(SUM(retail_value), 2) AS retail
    FROM receipts
    GROUP BY month
    ORDER BY month DESC
    LIMIT 12
  `).all().map((r) => ({
    month: r.month,
    receipts: Number(r.receipts),
    units: Number(r.units),
    cost: Number(r.cost),
    retail: Number(r.retail),
    margin: Number(r.retail) > 0 ? round2(((r.retail - r.cost) / r.retail) * 100) : null
  }));

  const topSkus = conn.prepare(`
    SELECT sku, MAX(title) AS title, SUM(quantity) AS units,
           ROUND(SUM(cost_total), 2) AS cost,
           ROUND(SUM(retail_total), 2) AS retail
    FROM receipt_lines
    GROUP BY sku
    ORDER BY units DESC
    LIMIT 8
  `).all().map((r) => ({
    sku: r.sku,
    title: r.title,
    units: Number(r.units),
    cost: Number(r.cost),
    retail: Number(r.retail)
  }));

  return { totals: totals(), bySupplier, byMonth, topSkus, recent: recent(8) };
}

/* Flat rows, one per received line, in the documented export order. */
const EXPORT_COLUMNS = [
  "posted_at", "po", "supplier", "location", "mode", "sku", "product", "variant",
  "quantity", "unit_cost", "unit_retail", "margin_pct", "cost_total", "retail_total"
];

function exportRows() {
  return ensure().prepare(`
    SELECT r.posted_at AS posted_at,
           r.po AS po,
           r.supplier AS supplier,
           r.location AS location,
           r.mode AS mode,
           l.sku AS sku,
           l.title AS product,
           l.variant AS variant,
           l.quantity AS quantity,
           l.unit_cost AS unit_cost,
           l.unit_retail AS unit_retail,
           l.margin_pct AS margin_pct,
           l.cost_total AS cost_total,
           l.retail_total AS retail_total
    FROM receipt_lines l
    JOIN receipts r ON r.id = l.receipt_id
    ORDER BY r.posted_at, r.id, l.id
  `).all().map((r) => ({
    posted_at: r.posted_at,
    po: r.po,
    supplier: r.supplier,
    location: r.location,
    mode: r.mode,
    sku: r.sku,
    product: r.product,
    variant: r.variant,
    quantity: r.quantity,
    unit_cost: r.unit_cost,
    unit_retail: r.unit_retail,
    margin_pct: r.margin_pct,
    cost_total: r.cost_total,
    retail_total: r.retail_total
  }));
}

function filePath() { return dbPath; }

function close() {
  if (db) { db.close(); db = null; }
}

module.exports = { init, appendReceipt, count, totals, recent, summary, exportRows, EXPORT_COLUMNS, filePath, close };
