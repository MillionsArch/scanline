(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  /* The Electron bridge, with a browser fallback so the UI can be previewed
     and screenshotted outside Electron. */
  var api = window.scanline || {
    settings: {
      get: function () { return Promise.resolve({ demoMode: true, tutorialSeen: false, hasToken: false, shopDomain: "", locationId: "", locationName: "" }); },
      save: function (patch) { return Promise.resolve(patch); }
    },
    shopify: {
      test: function () { return Promise.resolve({ ok: false, error: "Preview mode: connect a store in the desktop app." }); },
      fetchPurchaseOrders: function () { return Promise.resolve({ ok: false, error: "Preview mode" }); },
      postReceipt: function () { return Promise.resolve({ ok: false, error: "Preview mode" }); }
    },
    updates: {
      check: function () { return Promise.resolve({ checked: false, error: "Preview mode: update checks run in the installed app." }); },
      download: function () { return Promise.resolve({ ok: false }); },
      run: function () { return Promise.resolve({ ok: true }); },
      onProgress: function () {}
    },
    app: { version: function () { return Promise.resolve("0.9.1"); }, openExternal: function () { return Promise.resolve(); }, openDocs: function () { return Promise.resolve(); } },
    on: function () {}
  };

  var state = { settings: null, version: "0.9.1", update: null, step: 0, tutOpen: false };

  /* ------------------------------------------------------------- tutorial */

  var STEPS = [
    {
      title: "Welcome to Scanline",
      body: "This is the receiving screen. One purchase order, every line, and everything you need to check stock in — without a single page load.",
      target: null
    },
    {
      title: "Pick the purchase order",
      body: "Open the list to switch between deliveries. Each one shows how much has been received so far, so you always know what is still outstanding.",
      target: "#poPicker",
      placement: "bottom"
    },
    {
      title: "Scan straight into the line",
      body: "Scan a barcode, or type a supplier SKU and press Enter. The matching line increments in place and keeps your focus in the scan field. Try NV-1007.",
      target: "#scanbar",
      placement: "bottom"
    },
    {
      title: "Partial deliveries stay visible",
      body: "This line was ordered in sixties and twenty-four arrived. The remainder stays open on the PO, so nothing is quietly lost when a delivery is split.",
      target: "#rows tr:nth-child(3)",
      placement: "bottom"
    },
    {
      title: "Price it as you receive it",
      body: "Cost and retail are editable on the row, and margin recalculates instantly. The cap here is at 25% — change the retail to 34 and watch the margin turn amber.",
      target: "#rows tr:nth-child(6)",
      placement: "top"
    },
    {
      title: "Post once, at the end",
      body: "Posting writes quantities, cost and price back to Shopify together, and records a dated receipt with a weighted average cost.",
      target: "#post",
      placement: "top"
    },
    {
      title: "That is the whole loop",
      body: "Press F1 any time to replay this. The Help panel has shortcuts and troubleshooting, and the full documentation covers connecting your store.",
      target: null
    }
  ];

  function startTutorial() {
    state.step = 0;
    state.tutOpen = true;
    $("tutorial").classList.add("on");
    $("tutorial").setAttribute("aria-hidden", "false");
    renderStep();
  }

  function endTutorial(markSeen) {
    state.tutOpen = false;
    $("tutorial").classList.remove("on");
    $("tutorial").setAttribute("aria-hidden", "true");
    if (markSeen) api.settings.save({ tutorialSeen: true });
  }

  function renderStep() {
    var step = STEPS[state.step];
    $("coachTitle").textContent = step.title;
    $("coachBody").textContent = step.body;
    $("coachStep").textContent = (state.step + 1) + " of " + STEPS.length;
    $("coachBack").disabled = state.step === 0;
    $("coachNext").textContent = state.step === STEPS.length - 1 ? "Done" : "Next";

    var dots = $("coachDots");
    dots.innerHTML = STEPS.map(function (_, i) {
      return '<i class="' + (i === state.step ? "on" : "") + '"></i>';
    }).join("");

    positionStep(step);
  }

  function positionStep(step) {
    var coach = $("coach");
    var spot = $("spot");
    var tut = $("tutorial");
    var target = step.target ? document.querySelector(step.target) : null;

    if (!target) {
      tut.classList.add("centered");
      spot.style.display = "none";
      coach.style.left = "50%";
      coach.style.top = "50%";
      coach.style.transform = "translate(-50%,-50%)";
      return;
    }

    tut.classList.remove("centered");
    spot.style.display = "block";
    coach.style.transform = "none";

    var r = target.getBoundingClientRect();
    var pad = 6;
    spot.style.left = (r.left - pad) + "px";
    spot.style.top = (r.top - pad) + "px";
    spot.style.width = (r.width + pad * 2) + "px";
    spot.style.height = (r.height + pad * 2) + "px";

    var cw = 344;
    var ch = coach.offsetHeight || 200;
    var left = Math.min(Math.max(12, r.left + r.width / 2 - cw / 2), window.innerWidth - cw - 12);
    var top;
    var wantsTop = step.placement === "top" || (r.bottom + ch + 26 > window.innerHeight && r.top > ch + 26);
    top = wantsTop ? r.top - ch - 14 : r.bottom + 14;
    top = Math.max(12, Math.min(top, window.innerHeight - ch - 12));

    coach.style.left = left + "px";
    coach.style.top = top + "px";
  }

  function nextStep() {
    if (state.step >= STEPS.length - 1) { endTutorial(true); return; }
    state.step++;
    renderStep();
  }

  function prevStep() {
    if (state.step === 0) return;
    state.step--;
    renderStep();
  }

  $("coachNext").addEventListener("click", nextStep);
  $("coachBack").addEventListener("click", prevStep);
  $("coachSkip").addEventListener("click", function () { endTutorial(true); });

  window.addEventListener("resize", function () {
    if (state.tutOpen) positionStep(STEPS[state.step]);
  });

  // advance the tutorial when the user actually performs the action
  document.addEventListener("scanline:scan", function () {
    if (state.tutOpen && state.step === 2) setTimeout(nextStep, 700);
  });
  document.addEventListener("scanline:posted", function () {
    if (state.tutOpen && state.step === 5) setTimeout(nextStep, 700);
  });

  /* --------------------------------------------------------------- panel */

  function openHelp() {
    $("helpPanel").classList.add("open");
    $("helpPanel").setAttribute("aria-hidden", "false");
  }
  function closeHelp() {
    $("helpPanel").classList.remove("open");
    $("helpPanel").setAttribute("aria-hidden", "true");
  }

  $("helpBtn").addEventListener("click", openHelp);
  $("helpPanelClose").addEventListener("click", closeHelp);
  $("replayTutorial").addEventListener("click", function () { closeHelp(); startTutorial(); });
  $("openDocs").addEventListener("click", function () { api.app.openDocs(); });

  /* ------------------------------------------------------------ settings */

  function setStatus(text, kind) {
    var el = $("connStatus");
    el.textContent = text || "";
    el.className = "conn-status" + (kind ? " " + kind : "");
  }

  function applyMode(settings) {
    var live = settings && settings.demoMode === false;
    window.__scanlineLocation = (settings && settings.locationId) || "";
    window.__scanlineLocationName = (settings && settings.locationName) || "";
    window.__scanlineMarginFloor = settings && settings.marginFloor != null ? Number(settings.marginFloor) : 30;
    if (window.Terminal && window.Terminal.setColumns) {
      window.Terminal.setColumns(settings && settings.columns ? settings.columns : null);
    }
    document.body.setAttribute("data-mode", live ? "live" : "demo");
    $("connText").textContent = live ? (settings.shopDomain || "Connected") : "Demo data";
    $("connBtn").title = live
      ? "Connected to " + (settings.shopDomain || "Shopify") + " — click to change"
      : "Demo data — click to connect a store";
  }

  function fillLocations(locations, selectedId) {
    var select = $("setLocation");
    select.innerHTML = "";
    if (!locations || !locations.length) {
      select.innerHTML = '<option value="">No locations returned</option>';
      return;
    }
    locations.forEach(function (loc) {
      var opt = document.createElement("option");
      opt.value = loc.id;
      opt.textContent = loc.name;
      if (loc.id === selectedId) opt.selected = true;
      select.appendChild(opt);
    });
  }

  async function openSettings() {
    var s = await api.settings.get();
    state.settings = s;
    $("setDomain").value = s.shopDomain || "";
    $("setToken").value = "";
    $("setToken").placeholder = s.hasToken ? "Saved — leave blank to keep it" : "shpat_…";
    $("setDemo").checked = s.demoMode !== false;
    $("setFloor").value = s.marginFloor == null ? 30 : s.marginFloor;
    renderColumnChecks(s.columns);
    loadLedgerSummary();
    $("appVersion").textContent = state.version;
    $("updateStatus").textContent = "";
    if (s.locationId) {
      fillLocations([{ id: s.locationId, name: s.locationName || s.locationId }], s.locationId);
    } else {
      $("setLocation").innerHTML = '<option value="">Test the connection to load locations</option>';
    }
    setStatus("");
    $("settingsScrim").classList.add("on");
    $("setDomain").focus();
  }

  function closeSettings() { $("settingsScrim").classList.remove("on"); }

  function renderColumnChecks(selected) {
    var meta = (window.Terminal && window.Terminal.columnMeta) || [];
    var chosen = Array.isArray(selected) && selected.length
      ? selected
      : meta.filter(function (c) { return !c.fixed; }).map(function (c) { return c.key; });
    $("columnChecks").innerHTML = meta.map(function (c) {
      if (c.fixed) return '<label class="locked"><input type="checkbox" checked disabled> ' + c.label + "</label>";
      var on = chosen.indexOf(c.key) > -1;
      return '<label><input type="checkbox" data-col="' + c.key + '"' + (on ? " checked" : "") + "> " + c.label + "</label>";
    }).join("");
  }

  function selectedColumns() {
    var boxes = $("columnChecks").querySelectorAll("input[data-col]");
    var out = [];
    Array.prototype.forEach.call(boxes, function (b) { if (b.checked) out.push(b.getAttribute("data-col")); });
    return out;
  }

  function money(n) {
    return "$" + (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  async function loadLedgerSummary() {
    var res = await api.ledger.summary();
    var target = $("ledgerSummary");
    if (!res || !res.ok) { target.textContent = "The receipt database could not be read."; return; }
    var t = res.summary.totals;
    target.textContent = t.receipts
      ? t.receipts + " receipt" + (t.receipts === 1 ? "" : "s") + " · " + t.units + " units · " +
        money(t.cost) + " cost · " + (t.margin == null ? "—" : t.margin.toFixed(1) + "% margin")
      : "No receipts stored yet. Post a receipt and it lands here.";
  }

  function dataStatus(text, kind) {
    var target = $("dataStatus");
    target.textContent = text || "";
    target.className = "update-status" + (kind ? " " + kind : "");
  }

  async function exportReceipts() {
    dataStatus("Preparing export…");
    var res = await api.ledger.exportCsv();
    if (!res.ok) { dataStatus(res.canceled ? "" : (res.error || "Export failed.")); return; }
    dataStatus("Exported " + res.rows + " rows to " + res.path);
  }

  async function exportPowerBi() {
    dataStatus("Writing the Power BI file…");
    var res = await api.ledger.exportPowerBi();
    if (!res.ok) { dataStatus(res.error || "Export failed."); return; }
    dataStatus("Wrote " + res.rows + " rows to " + res.path);
  }

  async function importCounts() {
    var picked = await api.files.importCsv();
    if (!picked.ok) {
      if (!picked.canceled) dataStatus(picked.error || "Could not read that file.");
      return;
    }
    var res = window.Terminal.importCsvText(picked.text);
    if (!res.ok) {
      dataStatus(res.error + (res.unmatched && res.unmatched.length ? " (" + res.unmatched.length + " unmatched)" : ""));
      return;
    }
    dataStatus("Imported " + res.applied + " lines from " + picked.name + " · " + res.units + " units" +
      (res.unmatched.length ? " · " + res.unmatched.length + " SKUs not on this PO" : ""));
  }

  async function exportPo() {
    var data = window.Terminal.poRows();
    var csv = window.ScanlineCore.toCsv(data.columns, data.rows);
    var res = await api.files.saveCsv({ name: data.name, content: csv });
    if (!res.ok) { if (!res.canceled) dataStatus(res.error || "Export failed."); return; }
    dataStatus("Exported the purchase order to " + res.path);
  }

  async function saveSettings(silent) {
    var patch = {
      shopDomain: $("setDomain").value.trim(),
      demoMode: $("setDemo").checked,
      locationId: $("setLocation").value,
      columns: selectedColumns(),
      marginFloor: Number($("setFloor").value) || 0,
      locationName: $("setLocation").selectedOptions[0] ? $("setLocation").selectedOptions[0].textContent : ""
    };
    var token = $("setToken").value.trim();
    if (token) patch.token = token;

    var s = await api.settings.save(patch);
    state.settings = s;
    applyMode(s);
    if (window.Terminal && window.Terminal.setColumns) window.Terminal.setColumns(s.columns);
    if (!silent) closeSettings();
    return s;
  }

  async function testConnection() {
    setStatus("Testing…", "");
    await saveSettings(true);
    var res = await api.shopify.test();
    if (!res.ok) { setStatus(res.error, "err"); return; }
    fillLocations(res.locations, $("setLocation").value);
    setStatus("Connected to " + res.shop.name + " (" + res.locations.length + " locations)", "ok");
  }

  async function loadLiveData() {
    var res = await api.shopify.fetchPurchaseOrders();
    if (!res.ok) {
      Terminal.toast("Could not load purchase orders: " + res.error);
      return false;
    }
    if (!res.orders.length) {
      Terminal.toast("No purchase orders found in that store.");
      return false;
    }
    Terminal.setPurchaseOrders(res.orders);
    Terminal.toast("Loaded " + res.orders.length + " purchase orders");
    return true;
  }

  $("settingsBtn").addEventListener("click", openSettings);
  $("connBtn").addEventListener("click", openSettings);
  $("settingsCancel").addEventListener("click", closeSettings);
  $("settingsSave").addEventListener("click", async function () {
    var s = await saveSettings(false);
    if (s.demoMode === false) loadLiveData();
  });
  $("testConn").addEventListener("click", testConnection);
  $("exportReceipts").addEventListener("click", exportReceipts);
  $("exportPowerBi").addEventListener("click", exportPowerBi);
  $("importCounts").addEventListener("click", importCounts);
  $("openData").addEventListener("click", function () { api.ledger.reveal(); });

  /* -------------------------------------------------------------- updates */

  function showUpdateBar(info) {
    $("updateText").textContent = "Scanline " + info.latestVersion + " is available — you have " + info.currentVersion + ".";
    $("updateBar").classList.add("on");
    $("updateAction").textContent = "Download";
    $("updateAction").onclick = async function () {
      if (!info.url) { Terminal.toast("No installer attached to that release."); return; }
      $("updateAction").textContent = "Downloading…";
      $("updateAction").disabled = true;
      api.updates.onProgress(function (pct) { $("updateAction").textContent = pct + "%"; });
      var res = await api.updates.download(info.url);
      if (!res.ok) {
        Terminal.toast("Download failed: " + res.error);
        $("updateAction").textContent = "Retry";
        $("updateAction").disabled = false;
        return;
      }
      $("updateText").textContent = "Downloaded. Close Scanline to finish installing.";
      $("updateAction").textContent = "Install";
      $("updateAction").disabled = false;
      $("updateAction").onclick = function () { api.updates.run(res.file); };
    };
  }

  async function checkUpdates(force) {
    $("updateStatus").textContent = "Checking…";
    var res = await api.updates.check({ force: !!force });
    if (!res.checked) {
      $("updateStatus").textContent = res.error || "Could not check for updates.";
      return;
    }
    if (!res.updateAvailable) {
      $("updateStatus").textContent = "You are on the latest version (" + res.currentVersion + ").";
      return;
    }
    state.update = res;
    $("updateStatus").textContent = "Version " + res.latestVersion + " is available.";
    showUpdateBar(res);
  }

  $("checkUpdates").addEventListener("click", function () { checkUpdates(true); });
  $("updateDismiss").addEventListener("click", function () { $("updateBar").classList.remove("on"); });

  /* --------------------------------------------------------------- events */

  document.addEventListener("keydown", function (e) {
    if (e.key === "F1") { e.preventDefault(); startTutorial(); return; }
    if ((e.metaKey || e.ctrlKey) && e.key === ",") { e.preventDefault(); openSettings(); return; }
    if (e.key === "Escape") {
      if (state.tutOpen) { endTutorial(true); return; }
      if ($("helpPanel").classList.contains("open")) { closeHelp(); return; }
      if ($("settingsScrim").classList.contains("on")) { closeSettings(); }
    }
  });

  api.on("ui:tutorial", startTutorial);
  api.on("ui:help", openHelp);
  api.on("ui:settings", openSettings);
  api.on("ui:checkUpdates", function () { openSettings(); checkUpdates(true); });
  api.on("ui:import", function () { importCounts(); });
  api.on("ui:export", function () { exportReceipts(); });
  api.on("ui:exportPo", function () { exportPo(); });

  Array.prototype.forEach.call(document.querySelectorAll(".scrim"), function (s) {
    s.addEventListener("click", function (e) { if (e.target === s) s.classList.remove("on"); });
  });

  /* ----------------------------------------------------------------- boot */

  (async function boot() {
    state.version = await api.app.version();
    $("appVersion").textContent = state.version;

    var s = await api.settings.get();
    state.settings = s;
    applyMode(s);

    var params = new URLSearchParams(location.search);
    if (params.get("tutorial") === "1") setTimeout(startTutorial, 400);
    else if (!s.tutorialSeen) setTimeout(startTutorial, 900);

    var stepParam = parseInt(params.get("step"), 10);
    if (!isNaN(stepParam) && stepParam > 0) {
      setTimeout(function () {
        if (!state.tutOpen) startTutorial();
        state.step = Math.min(stepParam, STEPS.length - 1);
        renderStep();
      }, 1200);
    }

    if (params.get("settings") === "1") setTimeout(openSettings, 400);

    if (s.demoMode === false && s.hasToken) loadLiveData();

    setTimeout(function () { checkUpdates(false); }, 5000);
  })();
})();
