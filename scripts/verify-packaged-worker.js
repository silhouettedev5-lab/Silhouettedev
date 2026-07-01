"use strict";

const path = require("node:path");
const { fork } = require("node:child_process");

const repoRoot = path.resolve(__dirname, "..");
const exePath = path.join(repoRoot, "dist", "win-unpacked", process.platform === "win32" ? "silhouette.exe" : "silhouette");
const workerPath = path.join(repoRoot, "dist", "win-unpacked", "resources", "app.asar", "save-worker.js");
const userDataPath = path.join(process.env.APPDATA || "", "silhouette");
const legacyFilePath = path.join(userDataPath, "config.json");
const requests = [
  {
    id: 1,
    type: "load-startup",
    label: "load-startup"
  },
  {
    id: 2,
    type: "load-dashboard",
    label: "load-dashboard",
    options: {}
  }
];
let nextRequestIndex = 0;

const child = fork(workerPath, [], {
  execPath: exePath,
  env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
  stdio: ["ignore", "pipe", "pipe", "ipc"]
});

const timeoutMs = Number(process.env.SILHOUETTE_VERIFY_TIMEOUT_MS || 180000);
const timeout = setTimeout(() => {
  child.kill();
  console.error("[VERIFY] Timed out waiting for packaged worker response.");
  process.exit(1);
}, timeoutMs);

child.stdout.on("data", (chunk) => process.stdout.write(`[PACKAGED-WORKER] ${chunk}`));
child.stderr.on("data", (chunk) => process.stderr.write(`[PACKAGED-WORKER-ERR] ${chunk}`));

child.on("error", (error) => {
  clearTimeout(timeout);
  console.error("[VERIFY] Failed to start packaged worker:", error.message);
  process.exit(1);
});

child.on("exit", (code, signal) => {
  clearTimeout(timeout);
  if (code === 0) return;
  console.error(`[VERIFY] Packaged worker exited before verification completed (${code || signal || "unknown"}).`);
  process.exit(code || 1);
});

child.on("message", (message) => {
  if (!message) return;
  const request = requests.find((item) => item.id === message.id);
  if (!request) return;
  if (message.error) {
    clearTimeout(timeout);
    console.error(`[VERIFY] Packaged worker ${request.label} failed:`, message.error);
    child.kill();
    process.exit(1);
  }
  const data = message.data || {};
  if (request.type === "load-startup") {
    console.log("[VERIFY] Packaged worker load-startup succeeded:", JSON.stringify({
      users: Array.isArray(data.users) ? data.users.length : 0,
      startupOnly: Boolean(data.startupOnly),
      hasCompanyProfile: Boolean(data.companyProfile && Object.keys(data.companyProfile).length)
    }));
  } else {
    console.log(`[VERIFY] Packaged worker ${request.label} succeeded:`, JSON.stringify({
      users: Array.isArray(data.users) ? data.users.length : 0,
      prList: Array.isArray(data.prList) ? data.prList.length : 0,
      inventory: Array.isArray(data.inventory) ? data.inventory.length : 0,
      orders: Array.isArray(data.orders) ? data.orders.length : 0,
      drafts: Array.isArray(data.drafts) ? data.drafts.length : 0,
      expenses: Array.isArray(data.expenses) ? data.expenses.length : 0,
      hasCompanyProfile: Boolean(data.companyProfile && Object.keys(data.companyProfile).length)
    }));
  }
  if (nextRequestIndex < requests.length) {
    sendNextRequest();
    return;
  }
  clearTimeout(timeout);
  child.kill();
  process.exit(0);
});

function sendNextRequest() {
  const request = requests[nextRequestIndex++];
  child.send({
    type: request.type,
    id: request.id,
    options: request.options || {},
    paths: { userDataPath, legacyFilePath }
  });
}

sendNextRequest();
