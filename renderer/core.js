/* Scanline core — pure functions, no DOM.
   Loaded as a plain script in the browser and required by node tests. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) { module.exports = api; }
  else { root.ScanlineCore = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var CENT = 0.005;

  function money(n) {
    var v = Number(n) || 0;
    return "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }

  function margin(cost, retail) {
    if (!(retail > 0)) return null;
    return (retail - cost) / retail * 100;
  }

  function marginBand(m) {
    if (m === null || m === undefined || isNaN(m)) return "none";
    if (m >= 50) return "good";
    if (m >= 30) return "warn";
    return "bad";
  }

  function statusOf(line) {
    if (!line) return "open";
    if (line.received > line.ordered) return "over";
    if (line.ordered > 0 && line.received === line.ordered) return "complete";
    if (line.received > 0) return "partial";
    return "open";
  }

  function backorderOf(line) {
    return Math.max(0, line.ordered - line.received);
  }

  function overageOf(line) {
    return Math.max(0, line.received - line.ordered);
  }

  function totals(lines) {
    var units = 0, costValue = 0, retailValue = 0;
    (lines || []).forEach(function (l) {
      units += l.received;
      costValue += l.received * l.cost;
      retailValue += l.received * l.retail;
    });
    return {
      units: units,
      costValue: round2(costValue),
      retailValue: round2(retailValue),
      margin: retailValue > 0 ? (retailValue - costValue) / retailValue * 100 : null
    };
  }

  function totalOrdered(lines) {
    return (lines || []).reduce(function (a, l) { return a + l.ordered; }, 0);
  }

  function completeCount(lines) {
    return (lines || []).filter(function (l) { return statusOf(l) === "complete"; }).length;
  }

  function progress(lines) {
    var t = totals(lines);
    return {
      lines: (lines || []).length,
      complete: completeCount(lines),
      units: t.units,
      ordered: totalOrdered(lines)
    };
  }

  /* Weighted average cost across a receipt. Shopify stores one cost per variant,
     so a receipt has to blend the old cost with what was actually paid. */
  function weightedAverageCost(prevQty, prevCost, recvQty, recvCost) {
    var q = prevQty + recvQty;
    if (!(q > 0)) return round2(prevCost);
    if (prevQty <= 0) return round2(recvCost);
    return round2((prevQty * prevCost + recvQty * recvCost) / q);
  }

  function validateLine(l) {
    var errors = [];
    if (typeof l.cost !== "number" || !isFinite(l.cost) || l.cost < 0) errors.push("cost");
    if (typeof l.retail !== "number" || !isFinite(l.retail) || l.retail < 0) errors.push("retail");
    if (!isFinite(l.received) || l.received < 0) errors.push("received");
    if (l.retail > 0 && l.cost > l.retail) errors.push("below-cost");
    return { ok: errors.length === 0, errors: errors };
  }

  function parseScan(raw) {
    return String(raw == null ? "" : raw).trim().toUpperCase();
  }

  function findByScan(lines, raw) {
    var q = parseScan(raw);
    if (!q) return null;
    for (var i = 0; i < (lines || []).length; i++) {
      if (String(lines[i].sku).toUpperCase() === q) return lines[i];
      if (lines[i].barcode && String(lines[i].barcode) === q) return lines[i];
    }
    return null;
  }

  /* Mutates the line. Returns what happened so the UI can respond. */
  function applyScan(line) {
    if (!line) return { action: "unknown", delta: 0 };
    if (line.received >= line.ordered) return { action: "complete", delta: 0 };
    line.received += 1;
    return { action: "received", delta: 1 };
  }

  function applyScanQty(line, qty) {
    if (!line) return { action: "unknown", delta: 0 };
    var n = Math.max(0, Math.floor(Number(qty) || 0));
    if (!n) return { action: "none", delta: 0 };
    var before = line.received;
    line.received = Math.min(line.ordered, line.received + n);
    return { action: line.received === before ? "complete" : "received", delta: line.received - before };
  }

  function receiveAll(lines) {
    var changed = 0;
    (lines || []).forEach(function (l) {
      if (l.received < l.ordered) { changed += l.ordered - l.received; l.received = l.ordered; }
    });
    return changed;
  }

  function resetReceipts(lines) {
    (lines || []).forEach(function (l) { l.received = 0; });
  }

  function postPreview(lines) {
    var rows = (lines || []).filter(function (l) { return l.received > 0; }).map(function (l) {
      return {
        id: l.id,
        sku: l.sku,
        title: l.title,
        variant: l.variant,
        received: l.received,
        ordered: l.ordered,
        backorder: backorderOf(l),
        overage: overageOf(l),
        cost: l.cost,
        retail: l.retail,
        margin: margin(l.cost, l.retail),
        costChanged: Math.abs(l.cost - (l.costAtOpen == null ? l.cost : l.costAtOpen)) > CENT,
        retailChanged: Math.abs(l.retail - (l.retailAtOpen == null ? l.retail : l.retailAtOpen)) > CENT
      };
    });
    var units = rows.reduce(function (a, r) { return a + r.received; }, 0);
    return {
      rows: rows,
      units: units,
      lines: rows.length,
      partials: rows.filter(function (r) { return r.backorder > 0; }).length,
      overages: rows.filter(function (r) { return r.overage > 0; }).length,
      costWrites: rows.filter(function (r) { return r.costChanged; }).length,
      priceWrites: rows.filter(function (r) { return r.retailChanged; }).length
    };
  }

  function clampInt(v, min, max) {
    var n = Math.round(Number(v));
    if (!isFinite(n)) n = min;
    return Math.min(max, Math.max(min, n));
  }

  function clampMoney(v, max) {
    var n = Number(v);
    if (!isFinite(n) || n < 0) n = 0;
    return round2(Math.min(max == null ? 99999 : max, n));
  }

  function summariseLogEntry(sku, delta, status) {
    if (status === "unknown") return sku + " not on PO";
    if (status === "complete") return sku + " already complete";
    if (status === "none") return sku + " no change";
    return sku + " +" + delta;
  }


  /* ------------------------------------------------------------------- csv */

  function parseCsv(text) {
    var src = String(text == null ? "" : text).replace(/^\uFEFF/, "");
    var rows = [], row = [], field = "", quoted = false, i = 0;

    while (i < src.length) {
      var ch = src.charAt(i);
      if (quoted) {
        if (ch === '"') {
          if (src.charAt(i + 1) === '"') { field += '"'; i += 2; continue; }
          quoted = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"') { quoted = true; i++; continue; }
      if (ch === ",") { row.push(field); field = ""; i++; continue; }
      if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
      if (ch === "\r") { i++; continue; }
      field += ch; i++;
    }
    row.push(field);
    rows.push(row);

    rows = rows.filter(function (r) {
      return r.some(function (c) { return String(c).trim() !== ""; });
    });
    if (!rows.length) return { headers: [], rows: [] };

    var headers = rows[0].map(function (h) { return String(h).trim(); });
    var out = rows.slice(1).map(function (r) {
      var o = {};
      headers.forEach(function (h, idx) { o[h] = r[idx] == null ? "" : String(r[idx]).trim(); });
      return o;
    });
    return { headers: headers, rows: out };
  }

  function csvCell(v) {
    var s = v == null ? "" : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCsv(headers, rows) {
    var lines = [headers.map(csvCell).join(",")];
    (rows || []).forEach(function (r) {
      lines.push(headers.map(function (h) { return csvCell(r[h]); }).join(","));
    });
    return lines.join("\r\n") + "\r\n";
  }

  var COUNT_COLUMNS = {
    sku: [/^supplier\s*sku$/i, /^sku$/i, /^item\s*(code|number|no\.?)?$/i, /^code$/i, /^barcode$/i, /^upc$/i],
    quantity: [/^qty$/i, /^quantity$/i, /^count(ed)?$/i, /^received$/i, /^units$/i],
    cost: [/^unit\s*cost$/i, /^cost$/i, /^buy\s*price$/i],
    retail: [/^retail$/i, /^price$/i, /^msrp$/i, /^sell\s*price$/i]
  };

  function findColumn(headers, patterns) {
    for (var p = 0; p < patterns.length; p++) {
      for (var h = 0; h < headers.length; h++) {
        if (patterns[p].test(headers[h])) return headers[h];
      }
    }
    return null;
  }

  /* Reads a count sheet — SKU plus quantity, optionally cost and retail — and
     matches it to the lines of the open purchase order. */
  function mapCounts(lines, parsed) {
    var headers = (parsed && parsed.headers) || [];
    var rows = (parsed && parsed.rows) || [];
    var skuCol = findColumn(headers, COUNT_COLUMNS.sku);
    var qtyCol = findColumn(headers, COUNT_COLUMNS.quantity);
    if (!skuCol || !qtyCol) {
      return { ok: false, error: "The file needs a SKU column and a quantity column.", updates: [], unmatched: [] };
    }
    var costCol = findColumn(headers, COUNT_COLUMNS.cost);
    var retailCol = findColumn(headers, COUNT_COLUMNS.retail);

    var bySku = {}, byBarcode = {};
    (lines || []).forEach(function (l) {
      if (l.sku) bySku[String(l.sku).trim().toUpperCase()] = l;
      if (l.barcode) byBarcode[String(l.barcode).trim()] = l;
    });

    var merged = {}, order = [], unmatched = [];

    rows.forEach(function (r) {
      var raw = String(r[skuCol] || "").trim();
      if (!raw) return;
      var qtyRaw = String(r[qtyCol] || "").replace(/[^0-9.\-]/g, "");
      if (qtyRaw === "" || qtyRaw === "-") return;
      var qty = clampInt(qtyRaw, 0, 9999);
      var line = bySku[raw.toUpperCase()] || byBarcode[raw];
      if (!line) { unmatched.push({ sku: raw, quantity: qty }); return; }

      var key = line.id;
      if (!merged[key]) {
        merged[key] = { id: line.id, sku: line.sku, quantity: 0, cost: null, retail: null };
        order.push(key);
      }
      merged[key].quantity += qty;
      if (costCol && r[costCol] !== "") {
        var c = parseFloat(String(r[costCol]).replace(/[^0-9.\-]/g, ""));
        if (!isNaN(c) && c >= 0) merged[key].cost = round2(c);
      }
      if (retailCol && r[retailCol] !== "") {
        var p = parseFloat(String(r[retailCol]).replace(/[^0-9.\-]/g, ""));
        if (!isNaN(p) && p >= 0) merged[key].retail = round2(p);
      }
    });

    var updates = order.map(function (k) { return merged[k]; });
    return {
      ok: true,
      skuColumn: skuCol,
      quantityColumn: qtyCol,
      costColumn: costCol,
      retailColumn: retailCol,
      updates: updates,
      unmatched: unmatched,
      units: updates.reduce(function (a, u) { return a + u.quantity; }, 0)
    };
  }

  /* One row per received line, the shape a spreadsheet or Power BI model wants. */
  var RECEIPT_COLUMNS = [
    "posted_at", "po", "supplier", "location", "mode", "sku", "product", "variant",
    "quantity", "unit_cost", "unit_retail", "margin_pct", "cost_total", "retail_total"
  ];

  function receiptRows(receipts) {
    var rows = [];
    (receipts || []).forEach(function (r) {
      (r.lines || []).forEach(function (l) {
        var m = margin(l.cost, l.retail);
        rows.push({
          posted_at: r.postedAt || "",
          po: r.po || "",
          supplier: r.supplier || "",
          location: r.location || "",
          mode: r.mode || "",
          sku: l.sku || "",
          product: l.title || "",
          variant: l.variant || "",
          quantity: Number(l.quantity) || 0,
          unit_cost: round2(l.cost),
          unit_retail: round2(l.retail),
          margin_pct: m == null ? "" : round2(m),
          cost_total: round2((Number(l.quantity) || 0) * (Number(l.cost) || 0)),
          retail_total: round2((Number(l.quantity) || 0) * (Number(l.retail) || 0))
        });
      });
    });
    return rows;
  }

  function costBySku(receipts) {
    var acc = {};
    (receipts || []).forEach(function (r) {
      (r.lines || []).forEach(function (l) {
        var sku = String(l.sku || "").toUpperCase();
        if (!sku) return;
        if (!acc[sku]) acc[sku] = { sku: l.sku, quantity: 0, value: 0 };
        acc[sku].quantity += Number(l.quantity) || 0;
        acc[sku].value += (Number(l.quantity) || 0) * (Number(l.cost) || 0);
      });
    });
    return Object.keys(acc).map(function (k) {
      var a = acc[k];
      return { sku: a.sku, quantity: a.quantity, averageCost: a.quantity > 0 ? round2(a.value / a.quantity) : 0 };
    });
  }

  return {
    money: money,
    round2: round2,
    margin: margin,
    marginBand: marginBand,
    statusOf: statusOf,
    backorderOf: backorderOf,
    overageOf: overageOf,
    totals: totals,
    totalOrdered: totalOrdered,
    completeCount: completeCount,
    progress: progress,
    weightedAverageCost: weightedAverageCost,
    validateLine: validateLine,
    parseScan: parseScan,
    findByScan: findByScan,
    applyScan: applyScan,
    applyScanQty: applyScanQty,
    receiveAll: receiveAll,
    resetReceipts: resetReceipts,
    postPreview: postPreview,
    clampInt: clampInt,
    clampMoney: clampMoney,
    summariseLogEntry: summariseLogEntry,
    parseCsv: parseCsv,
    toCsv: toCsv,
    mapCounts: mapCounts,
    findColumn: findColumn,
    receiptRows: receiptRows,
    costBySku: costBySku,
    RECEIPT_COLUMNS: RECEIPT_COLUMNS
  };
});
