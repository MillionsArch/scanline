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
