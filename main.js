"use strict";

const { app, BrowserWindow, ipcMain, shell, Menu, dialog, safeStorage } = require("electron");
const path = require("path");
const fs = require("fs");
const shopify = require("./shopify");
const updater = require("./updater");

const REPO = "MillionsArch/scanline"; // set this to the GitHub repo that publishes releases
const isDev = !app.isPackaged;
const smoke = process.argv.includes("--smoke");
const uitest = process.argv.includes("--uitest");

let mainWindow = null;
let docsWindow = null;

/* ------------------------------------------------------------------ store */

const settingsPath = () => path.join(app.getPath("userData"), "settings.json");

function encrypt(value) {
  if (!value) return "";
  try {
    if (safeStorage.isEncryptionAvailable()) {
      return "enc:" + safeStorage.encryptString(value).toString("base64");
    }
  } catch (e) { /* fall through to plain text */ }
  return "raw:" + value;
}

function decrypt(value) {
  if (!value) return "";
  if (value.startsWith("enc:")) {
    try { return safeStorage.decryptString(Buffer.from(value.slice(4), "base64")); }
    catch (e) { return ""; }
  }
  return value.startsWith("raw:") ? value.slice(4) : value;
}

const DEFAULTS = {
  shopDomain: "",
  token: "",
  locationId: "",
  locationName: "",
  demoMode: true,
  tutorialSeen: false,
  lastUpdateCheck: 0,
  windowBounds: null
};

function readSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsPath(), "utf8"));
    return Object.assign({}, DEFAULTS, raw);
  } catch (e) {
    return Object.assign({}, DEFAULTS);
  }
}

function writeSettings(patch) {
  const current = readSettings();
  const next = Object.assign({}, current, patch);
  fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
  fs.writeFileSync(settingsPath(), JSON.stringify(next, null, 2), "utf8");
  return next;
}

function publicSettings() {
  const s = readSettings();
  return {
    shopDomain: s.shopDomain,
    locationId: s.locationId,
    locationName: s.locationName,
    demoMode: s.demoMode,
    tutorialSeen: s.tutorialSeen,
    hasToken: Boolean(s.token),
    lastUpdateCheck: s.lastUpdateCheck
  };
}

/* ----------------------------------------------------------------- window */

function createWindow() {
  const s = readSettings();
  const bounds = s.windowBounds || { width: 1440, height: 900 };

  mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: 1080,
    minHeight: 620,
    backgroundColor: "#f2f2ee",
    show: false,
    title: "Scanline",
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, "renderer", "index.html"));

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
    if (isDev && process.argv.includes("--devtools")) {
      mainWindow.webContents.openDevTools({ mode: "detach" });
    }
  });

  mainWindow.on("close", () => {
    if (!mainWindow.isMinimized() && !mainWindow.isMaximized()) {
      writeSettings({ windowBounds: mainWindow.getBounds() });
    }
  });

  mainWindow.on("closed", () => { mainWindow = null; });

  // external links open in the default browser, never inside the app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  if (uitest) {
    mainWindow.webContents.once("did-finish-load", () => {
      setTimeout(() => {
        require("./tests/desktop.test.js").runTests(mainWindow, app).catch((e) => {
          console.error("UITEST_FAIL", e && e.stack ? e.stack : e);
          app.exit(2);
        });
      }, 300);
    });
  }

  if (smoke) {
    mainWindow.webContents.once("did-finish-load", () => {
      setTimeout(async () => {
        try {
          const img = await mainWindow.webContents.capturePage();
          fs.writeFileSync("/tmp/scanline-smoke.png", img.toPNG());
          console.log("SMOKE_OK " + JSON.stringify(publicSettings()));
        } catch (e) {
          console.error("SMOKE_FAIL", e.message);
        }
        app.exit(0);
      }, 1800);
    });
  }
}

function openDocs(section) {
  if (docsWindow && !docsWindow.isDestroyed()) {
    docsWindow.focus();
    if (section) docsWindow.webContents.send("docs:goto", section);
    return;
  }
  docsWindow = new BrowserWindow({
    width: 980,
    height: 820,
    title: "Scanline documentation",
    backgroundColor: "#ffffff",
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true }
  });
  docsWindow.loadFile(path.join(__dirname, "renderer", "docs.html"));
  docsWindow.on("closed", () => { docsWindow = null; });
  docsWindow.webContents.once("did-finish-load", () => {
    if (section) docsWindow.webContents.send("docs:goto", section);
  });
}

/* ------------------------------------------------------------------- menu */

function buildMenu() {
  const template = [
    {
      label: "File",
      submenu: [
        { label: "Settings…", accelerator: "CmdOrCtrl+,", click: () => send("ui:settings") },
        { type: "separator" },
        { label: "Check for Updates…", click: () => send("ui:checkUpdates") },
        { type: "separator" },
        { role: "quit" }
      ]
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" }, { role: "redo" }, { type: "separator" },
        { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }
      ]
    },
    {
      label: "View",
      submenu: [
        { role: "reload" }, { role: "toggleDevTools" }, { type: "separator" },
        { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" },
        { role: "togglefullscreen" }
      ]
    },
    {
      label: "Help",
      submenu: [
        { label: "Show Tutorial", accelerator: "F1", click: () => send("ui:tutorial") },
        { label: "Documentation", accelerator: "F2", click: () => openDocs() },
        { label: "Keyboard Shortcuts", click: () => send("ui:help") },
        { type: "separator" },
        {
          label: "About Scanline",
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: "info",
              title: "About Scanline",
              message: "Scanline " + app.getVersion(),
              detail: "Receiving terminal for Shopify.\n\nBuilt for high-volume retail receiving: scan, price, and post a purchase order without leaving one screen.",
              buttons: ["Close"]
            });
          }
        }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
}

/* -------------------------------------------------------------------- ipc */

function registerIpc() {
  ipcMain.handle("settings:get", () => publicSettings());

  ipcMain.handle("settings:save", (event, patch) => {
    const safe = {};
    if (typeof patch.shopDomain === "string") safe.shopDomain = patch.shopDomain.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (typeof patch.locationId === "string") safe.locationId = patch.locationId;
    if (typeof patch.locationName === "string") safe.locationName = patch.locationName;
    if (typeof patch.demoMode === "boolean") safe.demoMode = patch.demoMode;
    if (typeof patch.tutorialSeen === "boolean") safe.tutorialSeen = patch.tutorialSeen;
    if (typeof patch.token === "string" && patch.token.trim()) safe.token = encrypt(patch.token.trim());
    if (patch.clearToken === true) safe.token = "";
    writeSettings(safe);
    return publicSettings();
  });

  ipcMain.handle("shopify:test", async () => {
    const s = readSettings();
    const token = decrypt(s.token);
    if (!s.shopDomain || !token) return { ok: false, error: "Add your shop domain and Admin API token first." };
    try {
      const shop = await shopify.testConnection(s.shopDomain, token);
      const locations = await shopify.fetchLocations(s.shopDomain, token);
      return { ok: true, shop, locations };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  ipcMain.handle("shopify:fetchPurchaseOrders", async () => {
    const s = readSettings();
    const token = decrypt(s.token);
    if (!s.shopDomain || !token) return { ok: false, error: "Not connected." };
    try {
      const orders = await shopify.fetchPurchaseOrders(s.shopDomain, token);
      return { ok: true, orders };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  ipcMain.handle("shopify:postReceipt", async (event, payload) => {
    const s = readSettings();
    const token = decrypt(s.token);
    if (!s.shopDomain || !token) return { ok: false, error: "Not connected." };
    try {
      const result = await shopify.postReceipt(s.shopDomain, token, payload);
      return { ok: true, result };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  ipcMain.handle("updates:check", async (event, opts) => {
    try {
      const res = await updater.check(REPO, app.getVersion(), Boolean(opts && opts.force));
      if (res.checked) writeSettings({ lastUpdateCheck: Date.now() });
      return res;
    } catch (e) {
      return { checked: false, error: e.message };
    }
  });

  ipcMain.handle("updates:download", async (event, url) => {
    try {
      const file = await updater.download(url, app.getPath("temp"), (pct) => send("updates:progress", pct));
      return { ok: true, file };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  ipcMain.handle("updates:run", (event, file) => {
    updater.run(file);
    return { ok: true };
  });

  ipcMain.handle("app:version", () => app.getVersion());
  ipcMain.handle("app:openExternal", (event, url) => { shell.openExternal(url); return true; });
  ipcMain.handle("docs:open", (event, section) => { openDocs(section); return true; });
}

/* ------------------------------------------------------------------- boot */

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerIpc();
    buildMenu();
    createWindow();
    app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });

  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
}
