"use strict";

const { contextBridge, ipcRenderer } = require("electron");

const UI_CHANNELS = ["ui:settings", "ui:checkUpdates", "ui:tutorial", "ui:help", "docs:goto"];

contextBridge.exposeInMainWorld("scanline", {
  settings: {
    get: () => ipcRenderer.invoke("settings:get"),
    save: (patch) => ipcRenderer.invoke("settings:save", patch)
  },
  shopify: {
    test: () => ipcRenderer.invoke("shopify:test"),
    fetchPurchaseOrders: () => ipcRenderer.invoke("shopify:fetchPurchaseOrders"),
    postReceipt: (payload) => ipcRenderer.invoke("shopify:postReceipt", payload)
  },
  updates: {
    check: (opts) => ipcRenderer.invoke("updates:check", opts),
    download: (url) => ipcRenderer.invoke("updates:download", url),
    run: (file) => ipcRenderer.invoke("updates:run", file),
    onProgress: (cb) => {
      ipcRenderer.on("updates:progress", (event, pct) => cb(pct));
    }
  },
  app: {
    version: () => ipcRenderer.invoke("app:version"),
    openExternal: (url) => ipcRenderer.invoke("app:openExternal", url),
    openDocs: (section) => ipcRenderer.invoke("docs:open", section)
  },
  on: (channel, cb) => {
    if (UI_CHANNELS.indexOf(channel) === -1) return;
    ipcRenderer.on(channel, () => cb());
  }
});
