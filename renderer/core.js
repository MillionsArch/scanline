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
    summariseLogEntry: summariseLogEntry
  };
});
