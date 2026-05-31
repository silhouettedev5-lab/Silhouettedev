"use strict";

const path = require("path");
const { createStorage } = require("../storage");
const { createCloudSyncEngine } = require("../src/main/sync/syncEngine");

function argValue(name, fallback) {
  const prefix = `${name}=`;
  const arg = process.argv.find((item) => item.startsWith(prefix));
  if (!arg) return fallback;
  return arg.slice(prefix.length);
}

function defaultUserDataPath() {
  if (process.env.SILHOUETTE_USER_DATA_PATH) return process.env.SILHOUETTE_USER_DATA_PATH;
  const appData = process.env.APPDATA || path.join(process.env.USERPROFILE || "", "AppData", "Roaming");
  return path.join(appData, "silhouette");
}

async function main() {
  const userDataPath = defaultUserDataPath();
  const legacyFilePath = path.join(userDataPath, "config.json");
  const dryRun = process.argv.includes("--dry-run");
  const maxCycles = Number(argValue("--cycles", 200));
  const scanLimit = Number(argValue("--scan-limit", 500));
  const storage = createStorage({ userDataPath, legacyFilePath });
  storage.ensureInitialized();

  if (dryRun) {
    const status = storage.getSyncStatus();
    console.log(JSON.stringify({ userDataPath, status }, null, 2));
    return;
  }

  storage.enqueuePendingRecords({ limit: scanLimit });
  const engine = createCloudSyncEngine({ storage, userDataPath, logger: console });
  if (!engine.config.enabled) {
    console.error("[SYNC] Supabase is not configured. Set SILHOUETTE_SUPABASE_URL and a Supabase key.");
    process.exit(1);
  }

  for (let cycle = 0; cycle < maxCycles; cycle += 1) {
    const statusBefore = storage.getSyncStatus();
    if (statusBefore.queueSize === 0 && statusBefore.pendingRecords === 0) {
      console.log(JSON.stringify({ complete: true, cycles: cycle, status: statusBefore }, null, 2));
      return;
    }
    storage.enqueuePendingRecords({ limit: scanLimit });
    const status = await engine.runOnce();
    console.log(JSON.stringify({ cycle: cycle + 1, status }, null, 2));
  }

  console.log(JSON.stringify({ complete: false, reason: "cycle_limit_reached", status: storage.getSyncStatus() }, null, 2));
}

main().catch((error) => {
  console.error("[SYNC] Migration failed:", error && error.message ? error.message : error);
  process.exit(1);
});
