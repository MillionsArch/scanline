"use strict";

/* Updates are published as GitHub Releases. The app checks the latest release,
   compares versions, downloads the installer asset and launches it. */

const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { Readable } = require("stream");
const { pipeline } = require("stream/promises");

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

function parseVersion(v) {
  return String(v || "0").replace(/^v/i, "").split("-")[0].split(".").map((n) => parseInt(n, 10) || 0);
}

function isNewer(latest, current) {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

async function check(repo, currentVersion, force) {
  if (!repo || repo.indexOf("/") === -1) {
    return { checked: false, error: "No release repository configured." };
  }
  if (/^your-org\//i.test(repo)) {
    return { checked: false, error: "Update channel is not configured in this build." };
  }

  const res = await fetch("https://api.github.com/repos/" + repo + "/releases/latest", {
    headers: {
      "Accept": "application/vnd.github+json",
      "User-Agent": "Scanline/" + currentVersion
    }
  });

  if (res.status === 404) {
    return { checked: false, error: "No published releases found for " + repo + " yet." };
  }
  if (!res.ok) {
    return { checked: false, error: "GitHub returned HTTP " + res.status + "." };
  }

  const release = await res.json();
  const latest = String(release.tag_name || release.name || "").replace(/^v/i, "");
  const assets = release.assets || [];
  const installer = assets.find((a) => /\.exe$/i.test(a.name)) || assets[0];

  return {
    checked: true,
    currentVersion: currentVersion,
    latestVersion: latest,
    updateAvailable: isNewer(latest, currentVersion),
    url: installer ? installer.browser_download_url : null,
    assetName: installer ? installer.name : null,
    size: installer ? installer.size : 0,
    notes: release.body || "",
    publishedAt: release.published_at || "",
    releaseUrl: release.html_url || ""
  };
}

async function download(url, dir, onProgress) {
  const res = await fetch(url, { headers: { "User-Agent": "Scanline" } });
  if (!res.ok) throw new Error("Download failed with HTTP " + res.status + ".");

  const total = Number(res.headers.get("content-length")) || 0;
  const name = decodeURIComponent(url.split("/").pop().split("?")[0]) || "scanline-update.exe";
  const target = path.join(dir, name);
  let received = 0;

  const body = Readable.fromWeb(res.body);
  body.on("data", (chunk) => {
    received += chunk.length;
    if (total && typeof onProgress === "function") {
      onProgress(Math.min(100, Math.round((received / total) * 100)));
    }
  });

  await pipeline(body, fs.createWriteStream(target));
  return target;
}

function run(file) {
  const child = spawn(file, [], { detached: true, stdio: "ignore" });
  child.unref();
}

module.exports = { check, download, run, isNewer, parseVersion, CHECK_INTERVAL_MS };
