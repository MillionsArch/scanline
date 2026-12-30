"use strict";
/* Desktop UI test harness.
   Runs inside the real app so the real preload bridge and IPC handlers are used:

     xvfb-run -a npx electron . --uitest

   main.js calls runTests(window, app) once the renderer has loaded. */

const path = require("path");
const fs = require("fs");

const results = [];

function check(name, pass, detail) {
  results.push({ name, pass: Boolean(pass), detail: detail === undefined ? "" : String(detail) });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runTests(win, app) {
  const run = (js) => win.webContents.executeJavaScript(js, true);

  const type = async (text) => {
    await run(`(() => {
      const i = document.getElementById("scan");
      i.focus(); i.value = ${JSON.stringify(text)};
      i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    })()`);
    await sleep(140);
  };

  const key = async (k, opts) => {
    const o = Object.assign({ key: k, bubbles: true }, opts || {});
    await run(`document.dispatchEvent(new KeyboardEvent("keydown", ${JSON.stringify(o)}))`);
    await sleep(110);
  };

  const units = () => run(`document.getElementById("sUnits").textContent.trim()`);

  try {
    await sleep(1500); // let boot() settle
    await key("Escape"); // dismiss the first-run tutorial

    check("12 purchase-order lines render", (await run(`document.querySelectorAll("#rows tr").length`)) === 12,
      await run(`document.querySelectorAll("#rows tr").length`));
    check("header shows the demo PO", (await run(`document.getElementById("poNum").textContent`)).trim() === "#1042");
    check("footer starts at 84 units", (await units()) === "84", await units());
    check("post button starts enabled", (await run(`!document.getElementById("post").disabled`)) === true);

    await type("NV-1007");
    const recv = await run(`document.querySelectorAll("#rows tr")[3].querySelector("input").value`);
    const of = await run(`document.querySelectorAll("#rows tr")[3].querySelector(".of").textContent.trim()`);
    check("scan increments the matching line", recv === "1" && /18/.test(of), recv + " " + of);
    check("footer totals follow the scan", (await units()) === "85", await units());

    await type("ZZ-0000");
    const flash = await run(`document.getElementById("flash").textContent`);
    check("unknown SKU is rejected", /no line on this po/i.test(flash), flash);
    check("rejected scan leaves totals alone", (await units()) === "85", await units());

    await key("z", { ctrlKey: true });
    check("Ctrl+Z undoes the last scan", (await units()) === "84", await units());

    await run(`document.getElementById("post").click()`);
    await sleep(250);
    check("post receipt opens the review dialog", await run(`document.getElementById("postScrim").classList.contains("on")`));
    check("review dialog lists the received lines", (await run(`document.querySelectorAll("#postRows tr").length`)) > 0,
      await run(`document.querySelectorAll("#postRows tr").length`));
    check("review dialog shows the write-back plan", /inventoryAdjustQuantities/.test(await run(`document.getElementById("apiBlock").textContent`)));

    await key("Escape");
    check("Escape closes the review dialog", !(await run(`document.getElementById("postScrim").classList.contains("on")`)));

    await key("F1");
    check("F1 starts the tutorial", await run(`document.getElementById("tutorial").classList.contains("on")`));
    check("tutorial starts on step 1", (await run(`document.getElementById("coachStep").textContent`)).trim() === "1 of 7");
    await run(`document.getElementById("coachNext").click()`);
    await sleep(180);
    check("Next advances to step 2", (await run(`document.getElementById("coachStep").textContent`)).trim() === "2 of 7",
      await run(`document.getElementById("coachStep").textContent`));
    check("step 2 spotlights the PO picker", (await run(`getComputedStyle(document.getElementById("spot")).display`)) === "block");
    await key("Escape");
    check("Escape closes the tutorial", !(await run(`document.getElementById("tutorial").classList.contains("on")`)));

    await run(`document.getElementById("helpBtn").click()`);
    await sleep(180);
    check("help panel opens", await run(`document.getElementById("helpPanel").classList.contains("open")`));
    check("help panel has troubleshooting", /not on PO/i.test(await run(`document.getElementById("helpPanel").textContent`)));
    await run(`document.getElementById("helpPanelClose").click()`);
    await sleep(140);
    check("help panel closes", !(await run(`document.getElementById("helpPanel").classList.contains("open")`)));

    await run(`document.getElementById("settingsBtn").click()`);
    await sleep(300);
    check("settings dialog opens", await run(`document.getElementById("settingsScrim").classList.contains("on")`));
    check("version is shown in settings", (await run(`document.getElementById("appVersion").textContent`)).trim() === app.getVersion(),
      await run(`document.getElementById("appVersion").textContent`));
    await run(`document.getElementById("setDemo").checked = true; document.getElementById("settingsSave").click()`);
    await sleep(400);
    const saved = await run(`window.scanline.settings.get()`);
    check("settings round-trip through IPC", saved && saved.demoMode === true, JSON.stringify(saved));
    check("token never leaves the main process", saved && !("token" in saved));

    const version = await run(`window.scanline.app.version()`);
    check("preload exposes the app version", version === app.getVersion(), version);
    check("bridge hides node internals", await run(`typeof window.require === "undefined" && typeof window.process === "undefined"`));

    const docs = fs.readFileSync(path.join(__dirname, "..", "renderer", "docs.html"), "utf8");
    check("documentation window exists", docs.length > 4000, docs.length + " bytes");
    check("docs cover connecting a store", /Admin API access token/.test(docs));
    check("docs cover updates", /GitHub/i.test(docs));
    check("docs cover CSV, SQLite and Power BI", /Ctrl \+ I/.test(docs) && /SQLite/.test(docs) && /Power BI/.test(docs));

    const updater = require(path.join(__dirname, "..", "updater.js"));
    const bad = await updater.check("your-org/scanline", "0.9.0", true);
    check("unconfigured update channel is reported cleanly", bad && bad.checked === false && /not configured/i.test(bad.error || ""),
      JSON.stringify(bad));
    check("version comparison works", updater.isNewer("0.10.0", "0.9.0") && !updater.isNewer("0.9.0", "0.9.0"));

    // ---- real write-back path ----
    const settingsNow = await run(`window.scanline.settings.get()`);
    await run(`(() => {
      document.body.setAttribute("data-mode","live");
      window.__lastPayload = null;
      window.__scanlineShopifyOverride = { postReceipt: function (p) {
        window.__lastPayload = p;
        return Promise.resolve({ ok: false, error: "Shopify rejected the access token (HTTP 401)." });
      } };
      return true;
    })()`);
    await type("NV-1015");
    await run(`document.getElementById("post").click()`);
    await sleep(220);
    await run(`document.getElementById("postConfirm").click()`);
    await sleep(450);
    check("failed post keeps the review open", await run(`document.getElementById("postScrim").classList.contains("on")`));
    check("failed post explains the failure", /rejected the access token/.test(await run(`document.getElementById("postWarn").textContent`)),
      await run(`document.getElementById("postWarn").textContent`));
    check("failed post keeps the counts", (await units()) === "85", await units());

    await run(`(() => {
      window.__scanlineShopifyOverride.postReceipt = function (p) {
        window.__lastPayload = p;
        return Promise.resolve({ ok: true, result: { adjusted: 1, variantsUpdated: 0 } });
      };
      return true;
    })()`);
    await run(`document.getElementById("postConfirm").click()`);
    await sleep(500);
    const banner = await run(`document.getElementById("bannerText").textContent`);
    check("successful post reports a Shopify write", /written to Shopify/.test(banner), banner);
    check("successful post opens the confirmation", await run(`document.getElementById("successScrim").classList.contains("on")`));
    const payload = await run(`window.__lastPayload`);
    check("payload carries only the newly received units", payload && payload.lines.length === 1 && payload.lines[0].quantity === 1,
      JSON.stringify(payload));
    check("payload carries the selected location", payload && payload.locationId === settingsNow.locationId,
      payload && payload.locationId);
    check("payload identifies the line", payload && payload.lines[0].sku === "NV-1015", payload && payload.lines[0].sku);

    // ---- next PO from the confirmation, then a demo post ----
    await run(`document.getElementById("successNext").click()`);
    await sleep(350);
    check("confirmation opens the next purchase order", (await run(`document.getElementById("poNum").textContent`)).trim() !== "#1042",
      await run(`document.getElementById("poNum").textContent`));
    await run(`document.body.setAttribute("data-mode","demo"); delete window.__scanlineShopifyOverride;`);
    await key("Enter", { ctrlKey: true });
    await sleep(350);
    check("Ctrl+Enter receives the remaining units", (await run(`document.getElementById("sMargin").textContent`)) !== "\u2014");
    await run(`document.getElementById("post").click()`);
    await sleep(220);
    await run(`document.getElementById("postConfirm").click()`);
    await sleep(350);
    const demoBanner = await run(`document.getElementById("bannerText").textContent`);
    check("demo posting is labelled as demo", /Demo receipt posted/.test(demoBanner) && !/written to Shopify/.test(demoBanner), demoBanner);

    // ---- 0.9.1: SQLite ledger, CSV counts, margin floor, column chooser ----
    await run(`document.getElementById("successClose").click(); window.Terminal.loadPo(1042);`);
    await sleep(300);

    const ledgerBefore = await run(`window.scanline.ledger.summary().then((r) => (r.ok ? r.summary.totals.receipts : -1))`);
    check("SQLite ledger answers the summary call", typeof ledgerBefore === "number" && ledgerBefore >= 2, ledgerBefore);

    const csv = "SKU,Quantity,Unit Cost\nNV-1007,4,8.10\nZZ-9999,2,1.00\nNV-1015,3,9.25\n";
    const imported = await run(`window.Terminal.importCsvText(${JSON.stringify(csv)})`);
    check("CSV import sets counts on matching lines", imported && imported.ok && imported.applied === 2 && imported.units === 7,
      JSON.stringify(imported));
    check("CSV import reports SKUs that are not on the PO",
      imported && imported.unmatched && imported.unmatched.length === 1 && imported.unmatched[0].sku === "ZZ-9999",
      JSON.stringify(imported && imported.unmatched));
    check("CSV import updates the receiving table",
      (await run(`document.querySelectorAll('#rows input[data-f="received"]')[3].value`)) === "4",
      await run(`document.querySelectorAll('#rows input[data-f="received"]')[3].value`));
    check("CSV import applies supplier costs",
      (await run(`document.querySelectorAll('#rows input[data-f="cost"]')[3].value`)) === "8.10",
      await run(`document.querySelectorAll('#rows input[data-f="cost"]')[3].value`));

    await key("z", { ctrlKey: true });
    await sleep(180);
    check("Ctrl+Z undoes an entire CSV import",
      (await run(`document.querySelectorAll('#rows input[data-f="received"]')[3].value`)) === "0",
      await run(`document.querySelectorAll('#rows input[data-f="received"]')[3].value`));

    const poExport = await run(`window.Terminal.poRows()`);
    check("purchase-order export has one row per line and a margin column",
      poExport && poExport.rows.length === 12 && poExport.columns.indexOf("margin_pct") >= 0,
      poExport && poExport.rows.length);

    await run(`window.Terminal.receiveAll(); window.Terminal.openPost();`);
    await sleep(220);
    await run(`document.getElementById("postConfirm").click()`);
    await sleep(550);
    const ledgerAfter = await run(`window.scanline.ledger.summary().then((r) => (r.ok ? r.summary.totals.receipts : -1))`);
    check("posting a receipt writes it to the SQLite ledger", ledgerAfter === ledgerBefore + 1,
      ledgerBefore + " -> " + ledgerAfter);
    const stored = await run(`window.scanline.ledger.summary().then((r) => (r.ok ? r.summary.recent[0] : null))`);
    check("ledger row keeps the PO, supplier and unit count",
      stored && String(stored.po) === "1042" && stored.units === 311, JSON.stringify(stored && { po: stored.po, units: stored.units }));

    const pbi = await run(`window.scanline.ledger.exportPowerBi()`);
    const pbiText = pbi && pbi.ok ? fs.readFileSync(pbi.path, "utf8") : "";
    check("Power BI export writes a flat CSV",
      pbi && pbi.ok && pbi.rows > 0 && pbiText.split("\n")[0].replace("\r", "") === "posted_at,po,supplier,location,mode,sku,product,variant,quantity,unit_cost,unit_retail,margin_pct,cost_total,retail_total",
      pbi && pbi.path);
    check("Power BI export has one row per received line",
      pbi && pbiText.trim().split("\n").length === pbi.rows + 1,
      pbi && pbiText.trim().split("\n").length);

    await run(`document.getElementById("successClose").click(); window.Terminal.loadPo(1042);
      window.__scanlineMarginFloor = 60; document.getElementById("setFloor").value = "60";
      (function () {
        var l = window.Terminal.getLines()[3];
        l.baseline = Math.max(0, l.ordered - 3);
        l.received = l.ordered - 2;
        l.cost = 62; l.retail = 70;
        window.Terminal.openPost();
      })();`);
    await sleep(250);
    check("margin floor flags lines under the threshold", (await run(`window.Terminal.marginFloorWarnings().length`)) === 1,
      await run(`window.Terminal.marginFloorWarnings().length`));
    check("post review warns about the margin floor",
      (await run(`document.getElementById("postWarn").style.display`)) === "flex" &&
        /margin floor/i.test(await run(`document.getElementById("postWarn").textContent`)),
      await run(`document.getElementById("postWarn").textContent`));
    await key("Escape");
    await sleep(140);
    await run(`window.Terminal.loadPo(1042)`);
    await sleep(200);

    const headerAll = await run(`Array.from(document.querySelectorAll("#headRow th")).map((th) => th.textContent.trim())`);
    check("every column is visible by default", headerAll.length === 10 && headerAll.indexOf("Cost") >= 0, headerAll.join(","));
    await run(`window.Terminal.setColumns(["sku","ordered","received","onhand","margin","channels"])`);
    const headerSome = await run(`Array.from(document.querySelectorAll("#headRow th")).map((th) => th.textContent.trim())`);
    check("hidden columns leave the table", headerSome.length === 8 && headerSome.indexOf("Cost") < 0 && headerSome.indexOf("Retail") < 0,
      headerSome.join(","));
    check("hidden columns stop rendering their inputs",
      (await run(`document.querySelectorAll('#rows input[data-f="cost"]').length`)) === 0);
    check("the receiving column cannot be hidden", (await run(`document.querySelectorAll('#rows input[data-f="received"]').length`)) === 12);

    const persisted = await run(`window.scanline.settings.save({ columns: ["sku","ordered","received"] }).then(() => window.scanline.settings.get().then((s) => s.columns))`);
    check("column choice persists in settings", Array.isArray(persisted) && persisted.length === 3 && persisted[0] === "sku",
      JSON.stringify(persisted));
    await run(`window.scanline.settings.save({ columns: window.Terminal.allColumns, marginFloor: 30 });
      window.Terminal.setColumns(window.Terminal.allColumns); window.__scanlineMarginFloor = 30;`);
    check("columns can be restored", (await run(`document.querySelectorAll("#headRow th").length`)) === 10);
  } catch (err) {
    check("harness completed without throwing", false, err && err.message);
  }

  const okCount = results.filter((r) => r.pass).length;
  const lines = results.map((r) => `${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.pass ? "" : "  [" + r.detail + "]"}`);
  lines.push("");
  lines.push(`${okCount}/${results.length} passed`);
  console.log("\n=== DESKTOP UI TESTS ===\n" + lines.join("\n") + "\n");
  fs.writeFileSync("/tmp/desktop-results.json", JSON.stringify(results, null, 2));
  app.exit(okCount === results.length ? 0 : 1);
}

module.exports = { runTests };
