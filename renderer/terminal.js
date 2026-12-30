(function () {
  "use strict";

  var C = window.ScanlineCore;

  /* ------------------------------------------------------------------ data */

  function L(id, sku, title, variant, ordered, received, onHand, cost, retail, channels, barcode) {
    return {
      id: id, sku: sku, title: title, variant: variant,
      ordered: ordered, received: received, onHand: onHand,
      cost: cost, retail: retail, channels: channels || ["POS", "Online"],
      barcode: barcode || ""
    };
  }

  var POS = [
    {
      id: 1042,
      supplier: "Summit Distribution",
      expected: "Expected today, 2:00 pm",
      location: "Queen St. · Retail floor",
      lines: [
        L(1, "NV-1001", "Trail Runner Pro", "M / Slate", 24, 24, 6, 38.50, 89.00, ["POS", "Online"], "0841000000017"),
        L(2, "NV-1002", "Trail Runner Pro", "L / Slate", 24, 24, 3, 38.50, 89.00, ["POS", "Online"], "0841000000024"),
        L(3, "NV-1004", "Merino Crew Sock 3-pack", "Charcoal / M", 60, 24, 22, 11.20, 32.00, ["POS", "Online"], "0841000000048"),
        L(4, "NV-1007", "Hydration Vest 5L", "Black / One size", 18, 0, 4, 62.00, 110.00, ["POS", "Online"], "0841000000079"),
        L(5, "NV-1011", "Soft Flask 500ml", "Clear", 48, 0, 31, 6.40, 19.00, ["POS"], "0841000000116"),
        L(6, "NV-1015", "Trucker Cap", "Moss / One size", 32, 0, 11, 21.00, 28.00, ["POS", "Online"], "0841000000154"),
        L(7, "NV-1018", "Wool Trail Beanie", "Rust / One size", 36, 0, 14, 9.60, 26.00, ["POS", "Online"], "0841000000185"),
        L(8, "NV-1022", "Running Belt", "Black / One size", 30, 12, 9, 12.40, 38.00, ["POS", "Online"], "0841000000222"),
        L(9, "NV-1026", "Recovery Slide", "M / Sand", 20, 0, 5, 24.00, 65.00, ["POS", "Online"], "0841000000260"),
        L(10, "NV-1030", "Insulated Bottle 750ml", "Sage", 40, 0, 18, 14.50, 42.00, ["POS", "Online"], "0841000000307"),
        L(11, "NV-1034", "Merino Crew Tee", "Charcoal / L", 48, 0, 26, 16.80, 48.00, ["POS", "Online"], "0841000000345"),
        L(12, "NV-1038", "Packable Rain Shell", "M / Ember", 16, 0, 2, 58.00, 148.00, ["POS", "Online"], "0841000000383")
      ]
    },
    {
      id: 1047,
      supplier: "Ridgeline Co.",
      expected: "Arriving Thursday",
      location: "Queen St. · Retail floor",
      lines: [
        L(1, "RG-2201", "Alpine Softshell", "S / Granite", 12, 0, 2, 74.00, 189.00, ["POS", "Online"], "0841000002205"),
        L(2, "RG-2202", "Alpine Softshell", "M / Granite", 16, 0, 4, 74.00, 189.00, ["POS", "Online"], "0841000002212"),
        L(3, "RG-2210", "Fleece Liner Glove", "M", 40, 0, 12, 8.90, 24.00, ["POS", "Online"], "0841000002219"),
        L(4, "RG-2218", "Merino Neck Gaiter", "Charcoal", 36, 0, 9, 6.20, 22.00, ["POS", "Online"], "0841000002218"),
        L(5, "RG-2225", "Summit Daypack 22L", "Slate", 14, 0, 3, 41.00, 119.00, ["POS", "Online"], "0841000002225"),
        L(6, "RG-2231", "Trekking Pole Pair", "Black", 10, 0, 4, 33.00, 95.00, ["POS"], "0841000002231"),
        L(7, "RG-2240", "Dry Bag 10L", "Yellow", 24, 0, 7, 9.40, 29.00, ["POS", "Online"], "0841000002240")
      ]
    },
    {
      id: 1039,
      supplier: "Cascade Mills",
      expected: "Received Dec 22",
      location: "Queen St. · Retail floor",
      lines: [
        L(1, "CM-5101", "Organic Cotton Tee", "S / Bone", 36, 36, 18, 9.80, 34.00, ["POS", "Online"], "0841000005101"),
        L(2, "CM-5102", "Organic Cotton Tee", "M / Bone", 36, 36, 21, 9.80, 34.00, ["POS", "Online"], "0841000005102"),
        L(3, "CM-5110", "Heavyweight Hoodie", "M / Forest", 24, 24, 6, 26.50, 78.00, ["POS", "Online"], "0841000005110"),
        L(4, "CM-5115", "Canvas Tote", "Natural", 50, 50, 33, 7.20, 26.00, ["POS", "Online"], "0841000005115"),
        L(5, "CM-5120", "Ribbed Beanie", "Oat", 30, 8, 5, 8.40, 28.00, ["POS", "Online"], "0841000005120")
      ]
    }
  ];

  /* ----------------------------------------------------------------- state */

  var state = {
    poId: null,
    po: null,
    lines: [],
    undo: [],
    log: [],
    posted: false,
    postedAt: null,
    focus: null
  };

  /* -------------------------------------------------------------- elements */

  var $ = function (id) { return document.getElementById(id); };

  var el = {
    body: document.body,
    poPicker: $("poPicker"),
    poMenu: $("poMenu"),
    poNum: $("poNum"),
    poSupplier: $("poSupplier"),
    progress: $("progress"),
    location: $("location"),
    scan: $("scan"),
    scanbar: $("scanbar"),
    flash: $("flash"),
    rows: $("rows"),
    cols: $("cols"),
    headRow: $("headRow"),
    log: $("log"),
    logCount: $("logCount"),
    sUnits: $("sUnits"),
    sCost: $("sCost"),
    sRetail: $("sRetail"),
    sMargin: $("sMargin"),
    post: $("post"),
    postScrim: $("postScrim"),
    postSub: $("postSub"),
    postRows: $("postRows"),
    postWarn: $("postWarn"),
    apiBlock: $("apiBlock"),
    postCancel: $("postCancel"),
    postConfirm: $("postConfirm"),
    helpScrim: $("helpScrim") || $("helpPanel"),
    helpBtn: $("helpBtn"),
    helpClose: $("helpClose") || $("helpPanelClose"),
    successScrim: $("successScrim"),
    successSub: $("successSub"),
    successUnits: $("successUnits"),
    successValue: $("successValue"),
    successOpen: $("successOpen"),
    successNext: $("successNext"),
    successClose: $("successClose"),
    toast: $("toast"),
    live: $("live"),
    banner: $("banner"),
    bannerText: $("bannerText"),
    bannerReopen: $("bannerReopen")
  };

  /* -------------------------------------------------------------- helpers */

  function now() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function flash(msg, bad) {
    el.flash.textContent = msg;
    el.flash.className = "flash on" + (bad ? " bad" : "");
    el.scanbar.classList.add("flashing");
    clearTimeout(flash._t);
    flash._t = setTimeout(function () {
      el.flash.className = "flash" + (bad ? " bad" : "");
      el.scanbar.classList.remove("flashing");
    }, 1700);
  }

  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add("on");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.toast.classList.remove("on"); }, 1900);
  }

  function announce(msg) { el.live.textContent = msg; }

  function addLog(text, delta, kind) {
    state.log.unshift({ t: now(), text: text, delta: delta || "", kind: kind || "" });
    if (state.log.length > 60) state.log.pop();
    renderLog();
  }

  function renderLog() {
    el.log.innerHTML = state.log.map(function (e) {
      return '<li class="' + e.kind + '"><span class="t">' + e.t + '</span>' +
             '<span class="a">' + e.text + '</span><span class="d">' + e.delta + '</span></li>';
    }).join("");
    el.logCount.textContent = state.log.length;
  }

  function lineById(id) {
    for (var i = 0; i < state.lines.length; i++) if (state.lines[i].id === id) return state.lines[i];
    return null;
  }

  function rowById(id) { return el.rows.querySelector('tr[data-id="' + id + '"]'); }

  function cellInputs(id) {
    var tr = rowById(id);
    return tr ? Array.prototype.slice.call(tr.querySelectorAll("input")) : [];
  }

  /* --------------------------------------------------------------- render */

  function loadPo(id, opts) {
    var po = null;
    for (var i = 0; i < POS.length; i++) if (POS[i].id === id) po = POS[i];
    if (!po) return;

    state.poId = id;
    state.po = po;
    state.lines = clone(po.lines).map(function (l) {
      l.costAtOpen = l.cost;
      l.retailAtOpen = l.retail;
      l.baseline = l.received;
      return l;
    });
    state.undo = [];
    state.log = [];
    state.posted = false;
    state.postedAt = null;
    state.focus = null;

    el.poNum.textContent = "#" + po.id;
    el.poSupplier.textContent = po.supplier;
    el.location.textContent = po.location;
    el.banner.classList.remove("on");

    renderHead();
    renderRows();
    renderMenu();
    sync();

    state.log = [];
    addLog("PO #" + po.id + " opened", po.supplier, "muted");
    state.lines.forEach(function (l) {
      if (l.received > 0) {
        addLog(l.sku, "+" + l.received + " → " + l.received + "/" + l.ordered, "");
      }
    });

    if (!opts || !opts.silent) {
      announce("Purchase order " + po.id + " loaded, " + po.supplier);
    }
  }

  var COLUMNS = [
    { key: "sku", label: "Supplier SKU", cls: "c-sku", width: 104 },
    { key: "product", label: "Product", cls: "c-prod", width: null, fixed: true },
    { key: "ordered", label: "Ordered", cls: "c-num", width: 68, num: true },
    { key: "received", label: "Received", cls: "c-recv", width: 100, num: true, fixed: true },
    { key: "onhand", label: "On hand", cls: "c-num c-ref", width: 68, num: true },
    { key: "cost", label: "Cost", cls: "c-cost", width: 94, num: true },
    { key: "retail", label: "Retail", cls: "c-retail", width: 94, num: true },
    { key: "margin", label: "Margin", cls: "c-margin", width: 76, num: true },
    { key: "channels", label: "Channels", cls: "c-ch", width: 104 }
  ];
  var ALL_COLUMNS = COLUMNS.map(function (c) { return c.key; });
  var visible = ALL_COLUMNS.slice();

  function visibleColumns() {
    return COLUMNS.filter(function (c) { return c.fixed || visible.indexOf(c.key) >= 0; });
  }

  function setColumns(keys) {
    if (!Array.isArray(keys) || !keys.length) { visible = ALL_COLUMNS.slice(); }
    else { visible = keys.filter(function (k) { return ALL_COLUMNS.indexOf(k) >= 0; }); }
    renderHead();
    renderRows();
    sync();
  }

  function getColumns() { return visible.slice(); }

  function renderHead() {
    var cols = visibleColumns();
    el.cols.innerHTML = '<col style="width:26px">' + cols.map(function (c) {
      return c.width ? '<col style="width:' + c.width + 'px">' : "<col>";
    }).join("");
    el.headRow.innerHTML = '<th scope="col"><span class="sr-only">Status</span></th>' + cols.map(function (c) {
      return '<th scope="col" class="' + (c.num ? "num" : "") + '">' + c.label + "</th>";
    }).join("");
  }

  function cellFor(key, l) {
    switch (key) {
      case "sku":
        return '<td class="c-sku">' + l.sku + "</td>";
      case "product":
        return '<td class="c-prod"><span class="ptitle">' + l.title + "</span>" +
          '<span class="pvar">' + l.variant + "</span></td>";
      case "ordered":
        return '<td class="c-num">' + l.ordered + "</td>";
      case "received":
        return '<td class="c-recv"><div class="recv-wrap">' +
          '<input class="cell" data-f="received" inputmode="numeric" aria-label="Quantity received for ' + l.title + " " + l.variant + '" value="' + l.received + '">' +
          '<span class="of">/ ' + l.ordered + "</span></div></td>";
      case "onhand":
        return '<td class="c-num c-ref">' + l.onHand + "</td>";
      case "cost":
        return '<td class="c-cost"><input class="cell cost" data-f="cost" inputmode="decimal" aria-label="Unit cost for ' + l.title + " " + l.variant + '" value="' + l.cost.toFixed(2) + '"></td>';
      case "retail":
        return '<td class="c-retail"><input class="cell" data-f="retail" inputmode="decimal" aria-label="Retail price for ' + l.title + " " + l.variant + '" value="' + l.retail.toFixed(2) + '"></td>';
      case "margin":
        return '<td class="c-margin"><span class="margin">\u2014</span></td>';
      case "channels":
        return '<td class="c-ch"><div class="chips">' + l.channels.map(function (c) {
          return '<span class="chip on">' + (c === "Online" ? "WEB" : "POS") + "</span>";
        }).join("") + "</div></td>";
      default:
        return "<td></td>";
    }
  }

  function renderRows() {
    var cols = visibleColumns();
    el.rows.innerHTML = state.lines.map(function (l) {
      return '<tr data-id="' + l.id + '">' +
        '<td class="c-status"><span class="dot"></span></td>' +
        cols.map(function (c) { return cellFor(c.key, l); }).join("") +
        "</tr>";
    }).join("");

    Array.prototype.forEach.call(el.rows.querySelectorAll("tr"), function (tr) {
      var id = parseInt(tr.getAttribute("data-id"), 10);
      Array.prototype.forEach.call(tr.querySelectorAll("input"), function (inp) {
        inp.addEventListener("input", onCellInput);
        inp.addEventListener("focus", onCellFocus);
        inp.addEventListener("blur", onCellBlur);
        inp.addEventListener("keydown", onCellKey);
        inp.setAttribute("data-id", id);
      });
    });
  }

  function renderMenu() {
    el.poMenu.innerHTML = POS.map(function (po) {
      var p = C.progress(po.lines);
      var done = p.complete === p.lines;
      var stateLabel = po.id === state.poId ? "Receiving" : done ? "Complete" : p.units > 0 ? "Partial" : "Open";
      return '<button type="button" role="menuitem" data-po="' + po.id + '" aria-current="' + (po.id === state.poId) + '">' +
        '<span class="pm-main"><span class="pm-title">PO #' + po.id + "</span>" +
        '<span class="pm-sub">' + po.supplier + " · " + p.lines + " lines · " + p.ordered + " units</span></span>" +
        '<span class="pm-state' + (po.id === state.poId ? " live" : "") + '">' + stateLabel + "</span>" +
        "</button>";
    }).join("");
    Array.prototype.forEach.call(el.poMenu.querySelectorAll("button"), function (b) {
      b.addEventListener("click", function () {
        closeMenu();
        loadPo(parseInt(b.getAttribute("data-po"), 10));
        el.scan.focus();
      });
    });
  }

  /* ----------------------------------------------------------------- sync */

  function sync() {
    var totals = C.totals(state.lines);
    var prog = C.progress(state.lines);

    state.lines.forEach(function (l) {
      var tr = rowById(l.id);
      if (!tr) return;

      var recv = tr.querySelector('input[data-f="received"]');
      if (document.activeElement !== recv) recv.value = l.received;

      var st = C.statusOf(l);
      tr.classList.toggle("done", st === "complete");
      tr.classList.toggle("partial", st === "partial");
      tr.classList.toggle("over", st === "over");

      var m = C.margin(l.cost, l.retail);
      var mEl = tr.querySelector(".margin");
      var floor = Number(window.__scanlineMarginFloor) || 0;
      var band = C.marginBand(m);
      if (m !== null && floor > 0 && m < floor && band !== "bad") band = "bad";
      if (mEl) {
        mEl.textContent = m === null ? "—" : m.toFixed(1) + "%";
        mEl.className = "margin " + band;
        mEl.title = m !== null && floor > 0 && m < floor ? "Below your " + floor + "% margin floor" : "";
      }

      var of = tr.querySelector(".of");
      if (of) of.textContent = st === "over" ? "/ " + l.ordered + " over" : "/ " + l.ordered;

      var costInp = tr.querySelector('input[data-f="cost"]');
      var retailInp = tr.querySelector('input[data-f="retail"]');
      if (costInp && document.activeElement !== costInp) costInp.value = l.cost.toFixed(2);
      if (retailInp && document.activeElement !== retailInp) retailInp.value = l.retail.toFixed(2);
      var invalid = C.validateLine(l);
      if (costInp) costInp.classList.toggle("invalid", invalid.errors.indexOf("cost") > -1);
      if (retailInp) {
        retailInp.classList.toggle("invalid", invalid.errors.indexOf("below-cost") > -1 || invalid.errors.indexOf("retail") > -1);
        retailInp.title = invalid.errors.indexOf("below-cost") > -1 ? "Retail is below cost" : "";
      }

      if (state.posted) {
        Array.prototype.forEach.call(tr.querySelectorAll("input"), function (i) { i.disabled = true; });
      }
    });

    el.sUnits.textContent = totals.units;
    el.sCost.textContent = C.money(totals.costValue);
    el.sRetail.textContent = C.money(totals.retailValue);
    el.sMargin.textContent = totals.margin === null ? "—" : totals.margin.toFixed(1) + "%";
    el.sMargin.style.color = totals.margin === null ? "" :
      totals.margin >= 50 ? "var(--green)" : totals.margin >= 30 ? "var(--amber)" : "var(--red)";

    el.progress.innerHTML = "<b>" + prog.complete + "</b> of " + prog.lines + " lines complete · <b>" +
      prog.units + "</b> of " + prog.ordered + " units";

    if (state.posted) {
      el.post.disabled = true;
      el.post.textContent = "Receipt posted";
      el.post.classList.remove("ready");
    } else {
      el.post.disabled = totals.units === 0;
      el.post.textContent = totals.units === 0 ? "Post receipt" : "Post receipt · " + totals.units + " units";
      el.post.classList.toggle("ready", prog.complete === prog.lines && prog.lines > 0);
    }

    if (state.focus) {
      var f = state.focus;
      state.focus = null;
      var target = cellInputs(f.id).filter(function (i) { return i.getAttribute("data-f") === f.f; })[0];
      if (target) { target.focus(); if (target.select) target.select(); }
    }
  }

  /* ------------------------------------------------------------- scanning */

  function handleScan(raw) {
    var q = C.parseScan(raw);
    if (!q) return;

    var line = C.findByScan(state.lines, q);
    if (!line) {
      el.scanbar.classList.remove("err");
      void el.scanbar.offsetWidth;
      el.scanbar.classList.add("err");
      setTimeout(function () { el.scanbar.classList.remove("err"); }, 320);
      flash("No line on this PO for " + q, true);
      addLog(q, "not on PO", "bad");
      announce("No line on this purchase order for " + q);
      el.scan.select();
      return;
    }

    var before = line.received;
    var res = C.applyScan(line);

    if (res.action === "complete") {
      flash(line.title + " is already complete", true);
      addLog(line.sku, "already complete", "bad");
      announce(line.title + " is already complete");
      el.scan.select();
      return;
    }

    pushUndo({ id: line.id, f: "received", before: before, after: line.received });
    sync();
    hitRow(line.id);
    flash(line.title + " · " + line.variant + "  +1");
    addLog(line.sku, "+1 → " + line.received + "/" + line.ordered, "");
    document.dispatchEvent(new CustomEvent("scanline:scan", { detail: { sku: line.sku, received: line.received, ordered: line.ordered } }));
    announce(line.title + ", " + line.received + " of " + line.ordered + " received");
  }

  function hitRow(id) {
    var tr = rowById(id);
    if (!tr) return;
    tr.classList.remove("hit");
    void tr.offsetWidth;
    tr.classList.add("hit");
    setTimeout(function () { tr.classList.remove("hit"); }, 950);
  }

  function pushUndo(entry) {
    state.undo.push(entry);
    if (state.undo.length > 50) state.undo.shift();
  }

  function undo() {
    if (state.posted) { toast("This receipt is already posted"); return; }
    var last = state.undo.pop();
    if (!last) { toast("Nothing to undo"); return; }
    if (last.bulk) {
      last.bulk.forEach(function (c) {
        var line = lineById(c.id);
        if (line) { line.received = c.before.received; line.cost = c.before.cost; line.retail = c.before.retail; }
      });
      sync();
      toast("Undid the CSV import");
      addLog("CSV", "import undone", "muted");
      return;
    }
    var l = lineById(last.id);
    if (!l) return;
    l[last.f] = last.before;
    sync();
    var label = last.f === "received" ? "quantity" : last.f;
    toast("Undid " + label + " change on " + l.sku);
    addLog(l.sku, "undo → " + (last.f === "received" ? last.before : "$" + Number(last.before).toFixed(2)), "muted");
    announce("Undone");
  }

  /* ---------------------------------------------------------- cell editing */

  function onCellFocus(e) {
    var inp = e.currentTarget;
    inp.setAttribute("data-orig", inp.value);
    inp.closest("tr").classList.add("focus");
  }

  function onCellInput(e) {
    var inp = e.currentTarget;
    var f = inp.getAttribute("data-f");
    var l = lineById(parseInt(inp.getAttribute("data-id"), 10));
    if (!l) return;

    if (f === "received") {
      var negQty = /^\s*-/.test(inp.value);
      var digits = inp.value.replace(/[^0-9]/g, "");
      l.received = negQty || digits === "" ? 0 : C.clampInt(digits, 0, 9999);
    } else {
      var raw = inp.value.replace(/[^0-9.\-]/g, "");
      var num = parseFloat(raw);
      if (isNaN(num) || num < 0) num = 0;
      l[f] = C.round2(num);
    }
    syncValuesOnly();
  }

  /* Updates computed cells without touching the field being typed in. */
  function syncValuesOnly() {
    var totals = C.totals(state.lines);
    state.lines.forEach(function (l) {
      var tr = rowById(l.id);
      if (!tr) return;
      var m = C.margin(l.cost, l.retail);
      var mEl = tr.querySelector(".margin");
      mEl.textContent = m === null ? "—" : m.toFixed(1) + "%";
      mEl.className = "margin " + C.marginBand(m);
      var st = C.statusOf(l);
      tr.classList.toggle("done", st === "complete");
      tr.classList.toggle("partial", st === "partial");
      tr.classList.toggle("over", st === "over");
      tr.querySelector(".of").textContent = st === "over" ? "/ " + l.ordered + " over" : "/ " + l.ordered;
    });
    el.sUnits.textContent = totals.units;
    el.sCost.textContent = C.money(totals.costValue);
    el.sRetail.textContent = C.money(totals.retailValue);
    el.sMargin.textContent = totals.margin === null ? "—" : totals.margin.toFixed(1) + "%";
    var prog = C.progress(state.lines);
    el.progress.innerHTML = "<b>" + prog.complete + "</b> of " + prog.lines + " lines complete · <b>" +
      prog.units + "</b> of " + prog.ordered + " units";
    if (!state.posted) {
      el.post.disabled = totals.units === 0;
      el.post.textContent = totals.units === 0 ? "Post receipt" : "Post receipt · " + totals.units + " units";
    }
  }

  function onCellBlur(e) {
    var inp = e.currentTarget;
    var f = inp.getAttribute("data-f");
    var id = parseInt(inp.getAttribute("data-id"), 10);
    var l = lineById(id);
    if (!l) return;
    inp.closest("tr").classList.remove("focus");

    var orig = inp.getAttribute("data-orig");
    var beforeNum = parseFloat(String(orig).replace(/[^0-9.]/g, ""));
    var afterNum = l[f];

    if (f === "received") {
      l.received = C.clampInt(l.received, 0, 9999);
      inp.value = l.received;
      if (!isNaN(beforeNum) && beforeNum !== l.received) {
        pushUndo({ id: id, f: "received", before: beforeNum, after: l.received });
      }
    } else {
      l[f] = C.clampMoney(l[f]);
      inp.value = l[f].toFixed(2);
      if (!isNaN(beforeNum) && Math.abs(beforeNum - l[f]) > 0.004) {
        pushUndo({ id: id, f: f, before: beforeNum, after: l[f] });
      }
    }

    if (C.validateLine(l).errors.indexOf("below-cost") > -1) {
      toast(l.sku + " retail is below cost — margin is negative");
    }
    sync();
  }

  function onCellKey(e) {
    var inp = e.currentTarget;
    var f = inp.getAttribute("data-f");
    var id = parseInt(inp.getAttribute("data-id"), 10);
    var idx = -1;
    for (var i = 0; i < state.lines.length; i++) if (state.lines[i].id === id) idx = i;

    if (e.key === "Enter") {
      e.preventDefault();
      inp.blur();
      var next = state.lines[idx + 1];
      if (next) {
        var target = cellInputs(next.id).filter(function (x) { return x.getAttribute("data-f") === f; })[0];
        if (target) { target.focus(); if (target.select) target.select(); }
      } else {
        el.scan.focus();
      }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      var n = state.lines[idx + (e.key === "ArrowDown" ? 1 : -1)];
      if (n) {
        var t = cellInputs(n.id).filter(function (x) { return x.getAttribute("data-f") === f; })[0];
        if (t) { t.focus(); if (t.select) t.select(); }
      }
      return;
    }
    if (e.key === "Escape") {
      var l = lineById(id);
      var orig = parseFloat(String(inp.getAttribute("data-orig")).replace(/[^0-9.]/g, ""));
      if (l && !isNaN(orig)) l[f] = orig;
      inp.value = f === "received" ? l[f] : Number(l[f]).toFixed(2);
      inp.blur();
      el.scan.focus();
      sync();
    }
  }

  /* -------------------------------------------------------------- receive */

  function receiveAll() {
    if (state.posted) { toast("This receipt is already posted"); return; }
    var before = state.lines.map(function (l) { return { id: l.id, received: l.received }; });
    var changed = C.receiveAll(state.lines);
    if (!changed) { toast("Everything on this PO is already received"); return; }
    before.forEach(function (b) {
      var l = lineById(b.id);
      if (l && l.received !== b.received) pushUndo({ id: b.id, f: "received", before: b.received, after: l.received });
    });
    sync();
    addLog("PO #" + state.poId, "receive all +" + changed, "");
    toast("Received the remaining " + changed + " units");
    announce(changed + " units received across the purchase order");
  }

  /* ------------------------------------------------------------- posting */

  function openPost() {
    var p = C.postPreview(state.lines);
    if (!p.lines) return;

    el.postRows.innerHTML = p.rows.map(function (r) {
      var flags = [];
      if (r.backorder > 0) flags.push('<span class="chip warn">' + r.backorder + " backordered</span>");
      if (r.overage > 0) flags.push('<span class="chip bad">' + r.overage + " over</span>");
      if (r.retailChanged) flags.push('<span class="chip on">repriced</span>');
      if (r.costChanged) flags.push('<span class="chip on">new cost</span>');
      return "<tr><td>" + r.sku + ' <span class="dim">· ' + r.variant + "</span>" +
        (flags.length ? '<div style="margin-top:3px;display:flex;gap:4px;flex-wrap:wrap">' + flags.join("") + "</div>" : "") +
        "</td>" +
        '<td class="num mono">' + r.received + "</td>" +
        '<td class="num mono">' + C.money(r.cost) + "</td>" +
        '<td class="num mono">' + C.money(r.retail) + "</td>" +
        '<td class="num mono">' + (r.margin === null ? "—" : r.margin.toFixed(1) + "%") + "</td></tr>";
    }).join("");

    var bits = [];
    bits.push(p.lines + " lines · " + p.units + " units");
    if (p.partials) bits.push(p.partials + " partial");
    if (p.overages) bits.push(p.overages + " over-received");
    el.postSub.textContent = bits.join(" · ");

    var belowFloor = marginFloorWarnings();
    var floor = Number(window.__scanlineMarginFloor) || 0;

    el.postWarn.style.display = p.overages || belowFloor.length ? "flex" : "none";
    if (p.overages) {
      el.postWarn.textContent = p.overages + " line" + (p.overages === 1 ? " has" : "s have") +
        " more units than the PO called for. Shopify will accept the adjustment, but check the packing slip before posting.";
    } else if (belowFloor.length) {
      el.postWarn.textContent = belowFloor.length + " line" + (belowFloor.length === 1 ? " is" : "s are") +
        " below your " + floor + "% margin floor (" + belowFloor.map(function (l) { return l.sku; }).join(", ") +
        "). Posting will keep those prices — reprice before you post if that is not what you want.";
    }

    var api = ['<div class="cm">// queued against the current Admin GraphQL API</div>'];
    api.push("<b>inventoryAdjustQuantities</b> × " + p.lines + ' <span class="cm">// +units at ' + state.po.location.split("·")[0].trim() + "</span>");
    if (p.costWrites) api.push("<b>productVariantsBulkUpdate</b> × " + p.costWrites + ' <span class="cm">// cost write-back</span>');
    if (p.priceWrites) api.push("<b>productVariantsBulkUpdate</b> × " + p.priceWrites + ' <span class="cm">// price write-back</span>');
    api.push("<b>receipt ledger</b> × 1 <span class=\"cm\">// dated receipt, weighted average cost</span>");
    el.apiBlock.innerHTML = api.join("<br>");

    el.postScrim.classList.add("on");
    el.postConfirm.focus();
  }

  function shopifyApi() {
    return window.__scanlineShopifyOverride || (window.scanline && window.scanline.shopify) || null;
  }

  function isLive() {
    return document.body.getAttribute("data-mode") === "live" && !!shopifyApi();
  }

  function commitModel() {
    state.lines.forEach(function (l) {
      l.baseline = l.received;
      if (state.po && state.po.lines) {
        state.po.lines.forEach(function (src) {
          if (src.lineId && src.lineId === l.lineId) src.received = l.received;
          else if (!src.lineId && src.sku === l.sku) src.received = l.received;
        });
      }
    });
  }

  function showSuccess(p, live, result, ledgerLines) {
    el.postScrim.classList.remove("on");
    state.posted = true;
    state.postedAt = now();
    sync();

    el.bannerText.textContent = live
      ? "Receipt posted at " + state.postedAt + " — " + p.units + " units written to Shopify."
      : "Demo receipt posted at " + state.postedAt + " — " + p.units + " units (nothing sent to Shopify).";
    el.banner.classList.add("on");

    el.successSub.textContent = "PO #" + state.poId + " · " + state.po.supplier +
      (p.partials ? " · " + p.partials + " line" + (p.partials === 1 ? "" : "s") + " left open" : "");
    el.successUnits.textContent = p.units;
    el.successValue.textContent = C.money(p.rows.reduce(function (a, r) { return a + r.received * r.cost; }, 0));

    var currentIndex = POS.map(function (x) { return x.id; }).indexOf(state.poId);
    var next = POS[currentIndex + 1];
    el.successNext.style.display = next ? "inline-block" : "none";
    el.successNext.textContent = next ? "Receive PO #" + next.id : "";

    el.successScrim.classList.add("on");
    addLog("PO #" + state.poId, live ? "receipt posted to Shopify" : "demo receipt posted", "");

    if (window.scanline && window.scanline.ledger && ledgerLines && ledgerLines.length) {
      window.scanline.ledger.append({
        postedAt: state.postedAt,
        po: state.poId,
        supplier: state.po.supplier,
        location: state.po.location || window.__scanlineLocationName || "",
        mode: live ? "live" : "demo",
        lines: ledgerLines
      }).then(function (res) {
        if (res && res.ok) addLog("Ledger", res.count + " receipt" + (res.count === 1 ? "" : "s") + " stored", "");
        else addLog("Ledger", (res && res.error) || "could not save the receipt", "bad");
      }).catch(function () {});
    }
    if (live && result) {
      if (result.adjusted) addLog("Shopify", result.adjusted + " inventory adjustments", "");
      if (result.variantsUpdated) addLog("Shopify", result.variantsUpdated + " variants updated", "");
    }
    document.dispatchEvent(new CustomEvent("scanline:posted", { detail: { poId: state.poId, units: p.units, live: live } }));
    announce("Receipt posted. " + p.units + " units " + (live ? "written to Shopify." : "recorded in demo mode."));
  }

  function confirmPost() {
    var p = C.postPreview(state.lines);
    var live = isLive();
    var ledgerLines = state.lines.filter(function (l) { return l.received - (l.baseline || 0) > 0; })
      .map(function (l) {
        return {
          sku: l.sku,
          title: l.title,
          variant: l.variant,
          quantity: l.received - (l.baseline || 0),
          cost: l.cost,
          retail: l.retail
        };
      });
    var deltas = state.lines.filter(function (l) { return l.received - (l.baseline || 0) > 0; })
      .map(function (l) {
        return {
          inventoryItemId: l.inventoryItemId,
          productId: l.productId,
          variantId: l.variantId,
          sku: l.sku,
          quantity: l.received - (l.baseline || 0),
          cost: l.cost !== l.costAtOpen ? l.cost : null,
          retail: l.retail !== l.retailAtOpen ? l.retail : null
        };
      });

    if (!live) {
      commitModel();
      showSuccess(p, false, null, ledgerLines);
      return;
    }

    var label = el.postConfirm.textContent;
    el.postConfirm.disabled = true;
    el.postConfirm.textContent = "Posting…";
    el.postWarn.style.display = "none";

    shopifyApi().postReceipt({
      locationId: window.__scanlineLocation || "",
      lines: deltas
    }).then(function (res) {
      el.postConfirm.disabled = false;
      el.postConfirm.textContent = label;

      if (!res || !res.ok) {
        var msg = (res && res.error) || "Shopify did not confirm the receipt.";
        el.postWarn.textContent = msg + " Your counts are still here — check the connection in Settings, then post again.";
        el.postWarn.style.display = "flex";
        addLog("Shopify", msg, "bad");
        return;
      }
      if (res.result && res.result.errors && res.result.errors.length) {
        el.postWarn.textContent = res.result.errors.join("; ");
        el.postWarn.style.display = "flex";
        return;
      }
      commitModel();
      showSuccess(p, true, res.result, ledgerLines);
    }).catch(function (err) {
      el.postConfirm.disabled = false;
      el.postConfirm.textContent = label;
      el.postWarn.textContent = (err && err.message ? err.message : "Posting failed.") + " Your counts are still here.";
      el.postWarn.style.display = "flex";
    });
  }

  /* ------------------------------------------------------------- csv data */

  function importCsvText(text) {
    var parsed = C.parseCsv(text);
    var mapped = C.mapCounts(state.lines, parsed);
    if (!mapped.ok) return { ok: false, error: mapped.error };

    var changes = [];
    mapped.updates.forEach(function (u) {
      var l = lineById(u.id);
      if (!l) return;
      var before = { received: l.received, cost: l.cost, retail: l.retail };
      l.received = u.quantity;
      if (u.cost !== null && u.cost !== undefined) l.cost = u.cost;
      if (u.retail !== null && u.retail !== undefined) l.retail = u.retail;
      changes.push({ id: l.id, before: before, after: { received: l.received, cost: l.cost, retail: l.retail } });
    });

    if (!changes.length) {
      return { ok: false, error: "None of the SKUs in that file are on this purchase order.", unmatched: mapped.unmatched };
    }

    pushUndo({ bulk: changes });
    sync();
    addLog("CSV", changes.length + " lines set, " + mapped.units + " units", "");
    if (mapped.unmatched.length) addLog("CSV", mapped.unmatched.length + " SKUs not on this PO", "bad");
    toast("Imported " + changes.length + " lines · " + mapped.units + " units");
    announce("Imported " + changes.length + " lines from CSV");
    return { ok: true, applied: changes.length, units: mapped.units, unmatched: mapped.unmatched };
  }

  function poRows() {
    var cols = ["sku", "product", "variant", "ordered", "received", "backorder", "on_hand", "unit_cost", "unit_retail", "margin_pct", "channels"];
    var rows = state.lines.map(function (l) {
      var m = C.margin(l.cost, l.retail);
      return {
        sku: l.sku,
        product: l.title,
        variant: l.variant,
        ordered: l.ordered,
        received: l.received,
        backorder: C.backorderOf(l),
        on_hand: l.onHand,
        unit_cost: l.cost,
        unit_retail: l.retail,
        margin_pct: m == null ? "" : C.round2(m),
        channels: (l.channels || []).join(" ")
      };
    });
    return { name: "scanline-po-" + state.poId + ".csv", columns: cols, rows: rows };
  }

  function marginFloorWarnings() {
    var floor = Number(window.__scanlineMarginFloor) || 0;
    if (!(floor > 0)) return [];
    return state.lines.filter(function (l) {
      var m = C.margin(l.cost, l.retail);
      return m !== null && m < floor && l.received > (l.baseline || 0);
    });
  }

  /* ----------------------------------------------------------------- menu */

  function openMenu() {
    el.poMenu.classList.add("open");
    el.poPicker.setAttribute("aria-expanded", "true");
  }
  function closeMenu() {
    el.poMenu.classList.remove("open");
    el.poPicker.setAttribute("aria-expanded", "false");
  }
  function toggleMenu() {
    if (el.poMenu.classList.contains("open")) closeMenu(); else openMenu();
  }

  /* --------------------------------------------------------------- events */

  el.scan.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      handleScan(el.scan.value);
      el.scan.value = "";
    }
    if (e.key === "Escape") { el.scan.value = ""; el.scan.blur(); }
  });

  function setHelp(on) {
    el.helpScrim.classList.toggle("on", on);
    if (el.helpScrim.id === "helpPanel") {
      el.helpScrim.classList.toggle("open", on);
      el.helpScrim.setAttribute("aria-hidden", on ? "false" : "true");
    }
  }

  document.addEventListener("keydown", function (e) {
    var tag = (e.target.tagName || "").toLowerCase();
    var typing = tag === "input" || tag === "textarea";

    if (e.key === "Escape") {
      if (el.helpScrim.classList.contains("on") || el.helpScrim.classList.contains("open")) { setHelp(false); return; }
      if (el.postScrim.classList.contains("on")) { el.postScrim.classList.remove("on"); return; }
      if (el.successScrim.classList.contains("on")) { el.successScrim.classList.remove("on"); return; }
      if (el.poMenu.classList.contains("open")) { closeMenu(); return; }
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); return; }
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); receiveAll(); return; }
    if (typing) return;

    if (e.key === "?") { e.preventDefault(); setHelp(true); return; }
    if (e.key === "/") { e.preventDefault(); el.scan.focus(); el.scan.select(); return; }
  });

  el.poPicker.addEventListener("click", function (e) { e.stopPropagation(); toggleMenu(); });
  document.addEventListener("click", function (e) {
    if (!el.poMenu.contains(e.target) && e.target !== el.poPicker) closeMenu();
  });

  el.post.addEventListener("click", openPost);
  el.postCancel.addEventListener("click", function () { el.postScrim.classList.remove("on"); });
  el.postConfirm.addEventListener("click", confirmPost);

  el.helpBtn.addEventListener("click", function () { setHelp(true); });
  el.helpClose.addEventListener("click", function () { setHelp(false); });

  el.successClose.addEventListener("click", function () {
    el.successScrim.classList.remove("on");
    el.scan.focus();
  });
  el.successNext.addEventListener("click", function () {
    el.successScrim.classList.remove("on");
    var currentIndex = POS.map(function (x) { return x.id; }).indexOf(state.poId);
    var next = POS[currentIndex + 1];
    if (next) { loadPo(next.id); el.scan.focus(); }
  });
  el.successOpen.addEventListener("click", function () {
    el.successScrim.classList.remove("on");
    openPost();
  });
  el.bannerReopen.addEventListener("click", function () {
    el.banner.classList.remove("on");
    loadPo(state.poId);
    el.scan.focus();
  });

  Array.prototype.forEach.call(document.querySelectorAll(".scrim"), function (s) {
    s.addEventListener("click", function (e) { if (e.target === s) s.classList.remove("on"); });
  });

  /* ----------------------------------------------------------------- boot */

  window.Terminal = {
    setColumns: setColumns,
    getColumns: getColumns,
    allColumns: ALL_COLUMNS.slice(),
    columnMeta: COLUMNS.map(function (c) { return { key: c.key, label: c.label, fixed: !!c.fixed }; }),
    importCsvText: importCsvText,
    poRows: poRows,
    marginFloorWarnings: marginFloorWarnings,
    loadPo: loadPo,
    getPo: function () { return state.po; },
    getLines: function () { return state.lines; },
    getPosted: function () { return state.posted; },
    setPurchaseOrders: function (list) {
      POS.length = 0;
      list.forEach(function (p) { POS.push(p); });
      renderMenu();
      if (POS.length) loadPo(POS[0].id);
    },
    focusScan: function () { el.scan.focus(); el.scan.select(); },
    toast: toast,
    receiveAll: receiveAll,
    openPost: openPost,
    handleScan: handleScan,
    version: "0.9.1"
  };

  loadPo(1042);
  el.scan.focus();
})();
