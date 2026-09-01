const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const { fork } = require("child_process");
const { createStorage } = require("./storage");
const { createCloudSyncEngine } = require("./src/main/sync/syncEngine");
const { createSyncConfig } = require("./src/main/sync/syncConfig");

const startupStartedAt = Date.now();
const performanceDebugEnabled = process.env.SILHOUETTE_DEBUG_PERF === "1";

function perfElapsed() {
  return Date.now() - startupStartedAt;
}

function memorySummary() {
  const memory = process.memoryUsage();
  return `rss=${Math.round(memory.rss / 1024 / 1024)}MB heap=${Math.round(memory.heapUsed / 1024 / 1024)}MB`;
}

function logPerf(label, details = "") {
  if (!performanceDebugEnabled) return;
  const suffix = details ? ` ${details}` : "";
  console.log(`[PERF] ${label}: ${perfElapsed()}ms ${memorySummary()}${suffix}`);
}

function logBilling(label, details = "") {
  if (!performanceDebugEnabled) return;
  const suffix = details ? ` ${details}` : "";
  console.log(`[BILLING] ${label}: ${perfElapsed()}ms${suffix}`);
}

function logPayment(label, details = "") {
  if (!performanceDebugEnabled) return;
  const suffix = details ? ` ${details}` : "";
  console.log(`[PAYMENT] ${label}: ${perfElapsed()}ms${suffix}`);
}

function logRecordDelete(label, details = "") {
  if (!performanceDebugEnabled) return;
  const suffix = details ? ` ${details}` : "";
  console.log(`[DELETE_RECORD] ${label}: ${perfElapsed()}ms${suffix}`);
}

function logDraft(label, details = "") {
  if (!performanceDebugEnabled) return;
  const suffix = details ? ` ${details}` : "";
  console.log(`[DRAFT] ${label}: ${perfElapsed()}ms${suffix}`);
}

logPerf("Main process loaded");

app.disableHardwareAcceleration();

// Flag to indicate user/renderer has confirmed it's safe to quit
let isActuallyQuitting = false;

function createWindow() {
  try {
    logPerf("BrowserWindow creation started");
    const mainWindow = new BrowserWindow({
      width: 1280,
      height: 1024,
      frame: false, // frameless for immersive UI
      autoHideMenuBar: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, "preload.js"),
      },
    });
    logPerf("BrowserWindow created");

    mainWindow.webContents.on("console-message", (event, level, message, line, sourceId) => {
      const text = String(message || "");
      if (performanceDebugEnabled && ((/^\[(PERF|BILLING|DRAFT)\]/).test(text) || level >= 2)) {
        console[level >= 2 ? "error" : "log"](`[RENDERER:${level}] ${text}`);
      }
    });
    mainWindow.webContents.on("render-process-gone", (event, details) => {
      if (performanceDebugEnabled) console.error("[RENDERER] process exited:", details);
    });

    mainWindow.webContents.on("dom-ready", () => logPerf("index.html DOM ready"));
    mainWindow.webContents.on("did-finish-load", () => logPerf("index.html loaded"));
    mainWindow.webContents.on("did-stop-loading", () => logPerf("WebContents stopped loading"));
    mainWindow.webContents.on("paint", () => logPerf("First paint observed"));

    const rendererHostPath = app.isPackaged
      ? path.join(process.resourcesPath, "app.asar.unpacked", "index.html")
      : path.join(__dirname, "index.html");
    logPerf("index.html loadFile started");
    mainWindow.loadFile(rendererHostPath).then(() => {
      logPerf("index.html loadFile resolved");
    }).catch((error) => {
      console.error("[WINDOW] index.html loadFile failed:", error && error.message ? error.message : error);
    });

    mainWindow.on('unresponsive', () => {
      logPerf("Renderer became unresponsive");
      console.error('[WINDOW] Renderer is unresponsive');
    });

    mainWindow.on('responsive', () => {
      logPerf("Renderer became responsive");
    });

    mainWindow.on('close', (event) => {
      if (isActuallyQuitting) return;
      event.preventDefault();
      mainWindow.webContents.send('react-close-request');
    });

    return mainWindow;
  } catch (error) {
    console.error('[WINDOW] Failed to create main window:', error);
    return null;
  }
}

app.whenReady().then(() => {
  logPerf("Electron ready");
  createWindow();
  const autoCloseMs = Number(process.env.SILHOUETTE_PERF_AUTOCLOSE_MS || 0);
  if (Number.isFinite(autoCloseMs) && autoCloseMs > 0) {
    setTimeout(() => {
      logPerf("Perf autoclose requested");
      isActuallyQuitting = true;
      if (cloudSyncEngine) cloudSyncEngine.stop();
      app.quit();
    }, autoCloseMs).unref();
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

function getLegacyFilePath() {
  return path.join(app.getPath("userData"), "config.json");
}

let storage = null;
function getStorage() {
  if (!storage) {
    logPerf("Main storage adapter creation started");
    storage = createStorage({
      userDataPath: app.getPath("userData"),
      legacyFilePath: getLegacyFilePath()
    });
    logPerf("Main storage adapter created");
  }
  return storage;
}

let cloudSyncEngine = null;
let cloudSyncStartRequested = false;
function broadcastSyncStatus(status) {
  BrowserWindow.getAllWindows().forEach((window) => {
    if (window && !window.isDestroyed()) {
      window.webContents.send("sync-status-changed", status);
    }
  });
}

function getCloudSyncEngine() {
  if (!cloudSyncEngine) {
    logPerf("Cloud sync engine creation started");
    cloudSyncEngine = createCloudSyncEngine({
      storage: getStorage(),
      userDataPath: app.getPath("userData"),
      logger: console,
      onStatus: broadcastSyncStatus
    });
    logPerf("Cloud sync engine created");
  }
  return cloudSyncEngine;
}

function getSyncConfig() {
  return createSyncConfig({ userDataPath: app.getPath("userData") });
}

function isCloudSyncEnabled() {
  return getSyncConfig().enabled === true;
}

function disabledSyncStatus() {
  const config = getSyncConfig();
  return {
    enabled: false,
    configured: Boolean(config.supabaseUrl && config.apiKey),
    branchId: config.branchId || "BR001",
    health: "disabled",
    online: false
  };
}

function requestCloudSync(delayMs = 0) {
  if (!isCloudSyncEnabled()) return disabledSyncStatus();
  return getCloudSyncEngine().requestSync(delayMs);
}

function startCloudSyncEngine(reason = "startup") {
  if (cloudSyncStartRequested) return;
  cloudSyncStartRequested = true;
  if (!isCloudSyncEnabled()) {
    const status = disabledSyncStatus();
    logPerf("Cloud sync engine skipped", `reason=${reason} enabled=false`);
    broadcastSyncStatus(status);
    return;
  }
  setTimeout(() => {
    try {
      logPerf("Cloud sync engine start requested", `reason=${reason}`);
      getCloudSyncEngine().start();
      logPerf("Cloud sync engine start returned", `reason=${reason}`);
    } catch (error) {
      console.error("[SYNC] Failed to start cloud sync engine:", error && error.message ? error.message : error);
    }
  }, 0).unref();
}

let saveWorker = null;
let saveWorkerRequestId = 0;
const saveWorkerCallbacks = new Map();

function clearSaveWorkerCallbacks(error) {
  saveWorkerCallbacks.forEach(({ reject }) => reject(error));
  saveWorkerCallbacks.clear();
}

function getSaveWorker() {
  if (saveWorker && !saveWorker.killed) return saveWorker;

  const workerPath = path.join(__dirname, "save-worker.js");
  logPerf("Save worker fork started");
  saveWorker = fork(workerPath, [], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    stdio: ["ignore", "pipe", "pipe", "ipc"]
  });
  logPerf("Save worker fork returned");

  if (saveWorker.stdout) saveWorker.stdout.on("data", (chunk) => console.log(`[SAVE-WORKER] ${String(chunk).trim()}`));
  if (saveWorker.stderr) saveWorker.stderr.on("data", (chunk) => console.error(`[SAVE-WORKER] ${String(chunk).trim()}`));

  saveWorker.on("message", (message) => {
    if (!message || (message.type !== "save-result" && message.type !== "load-result")) return;
    const callback = saveWorkerCallbacks.get(message.id);
    if (!callback) return;
    saveWorkerCallbacks.delete(message.id);
    if (message.error) {
      callback.reject(new Error(message.error));
      return;
    }
    callback.resolve(message.type === "load-result" ? (message.data || {}) : (message.result || { success: true }));
  });

  saveWorker.on("exit", (code, signal) => {
    const error = new Error(`Save worker exited (${code || signal || "unknown"})`);
    saveWorker = null;
    clearSaveWorkerCallbacks(error);
  });

  saveWorker.on("error", (error) => {
    saveWorker = null;
    clearSaveWorkerCallbacks(error);
  });

  return saveWorker;
}


function loadDataInWorker() {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker load request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "load",
      id,
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function loadStartupDataInWorker() {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker startup load request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "load-startup",
      id,
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function loadCompanyLogoInWorker() {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "load-company-logo",
      id,
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function loadAuditPageInWorker(options) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker audit page request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "load-audit-page",
      id,
      options: options || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function loadDashboardDataInWorker(options) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker dashboard data request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "load-dashboard",
      id,
      options: options || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function loadDashboardAuditPageInWorker(options) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker dashboard audit page request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "load-dashboard-audit-page",
      id,
      options: options || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function getStartupHealthInWorker() {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker startup health request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "get-startup-health",
      id,
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function markCleanShutdownInWorker() {
  return new Promise((resolve, reject) => {
    if (!saveWorker || saveWorker.killed) {
      // No worker was ever started (or it is already gone) this session -
      // nothing was marked "running" via it, so there is nothing to mark
      // clean either. Not an error.
      resolve({ success: true, skipped: true, reason: "no-active-worker" });
      return;
    }
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker clean-shutdown marker request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "mark-clean-shutdown",
      id,
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function withTimeout(promise, ms, fallbackValue) {
  return Promise.race([
    promise,
    new Promise((resolve) => setTimeout(() => resolve(fallbackValue), ms))
  ]);
}

function loadModuleDataInWorker(moduleName, options) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker module data request sent", `id=${id} module=${moduleName || ""}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "load-module-data",
      id,
      moduleName: moduleName || "",
      options: options || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function loadRecordsPageInWorker(options) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker records page request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "load-records-page",
      id,
      options: options || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function searchPatientsInWorker(query, options) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker patient search request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "search-patients",
      id,
      query: query || "",
      options: options || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function loadPatientHistoryInWorker(identity, options) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker patient history request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "load-patient-history",
      id,
      identity: identity || {},
      options: options || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function searchInventoryInWorker(query, options) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker inventory search request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "search-inventory",
      id,
      query: query || "",
      options: options || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function updateRecordOrderInWorker(payload) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker update record request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "update-record-order",
      id,
      payload: payload || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function updatePaymentInWorker(payload) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "update-payment",
      id,
      payload: payload || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function deleteRecordOrderInWorker(payload) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker delete record request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "delete-record-order",
      id,
      payload: payload || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function mutateEntityInWorker(payload) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker(); const id = ++saveWorkerRequestId;
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({ type: "mutate-entity", id, payload: payload || {}, paths: { userDataPath: app.getPath("userData"), legacyFilePath: getLegacyFilePath() } }, (error) => {
      if (!error) return; saveWorkerCallbacks.delete(id); reject(error);
    });
  });
}

function mutateClinicalServicesInWorker(payload) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker(); const id = ++saveWorkerRequestId;
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({ type: "mutate-clinical-services", id, payload: payload || {}, paths: { userDataPath: app.getPath("userData"), legacyFilePath: getLegacyFilePath() } }, (error) => {
      if (!error) return; saveWorkerCallbacks.delete(id); reject(error);
    });
  });
}

function loadAnalysisDataInWorker(options = {}) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker analysis data request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "load-analysis-data",
      id,
      options: options || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function createUserAccountInWorker(payload) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    logPerf("Worker create user request sent", `id=${id}`);
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "create-user-account",
      id,
      payload: payload || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function createBillingInWorker(payload) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "create-billing",
      id,
      payload: payload || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}

function runDraftMutationInWorker(type, payload) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type,
      id,
      payload: payload || {},
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}
function saveDataInWorker(data, reason) {
  return new Promise((resolve, reject) => {
    const worker = getSaveWorker();
    const id = ++saveWorkerRequestId;
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "save",
      id,
      data: data || {},
      reason: reason || "save",
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: getLegacyFilePath()
      }
    }, (error) => {
      if (!error) return;
      saveWorkerCallbacks.delete(id);
      reject(error);
    });
  });
}
let pendingSavePayload = null;
let pendingSaveReason = 'save';
let pendingSaveTimer = null;
let saveInProgress = false;
let activeSavePromise = null;

function scheduleQueuedSave(delayMs = 30) {
  if (pendingSaveTimer) return;
  pendingSaveTimer = setTimeout(runQueuedSave, delayMs);
}

function queueBackgroundSave(data, reason = 'save') {
  pendingSavePayload = data || {};
  pendingSaveReason = reason;
  scheduleQueuedSave();
}

function runQueuedSave() {
  pendingSaveTimer = null;
  if (saveInProgress) {
    scheduleQueuedSave(40);
    return;
  }
  if (!pendingSavePayload) return;

  const payload = pendingSavePayload;
  const reason = pendingSaveReason;
  pendingSavePayload = null;
  pendingSaveReason = 'save';
  saveInProgress = true;

  saveDataInWorker(payload, reason)
    .then((result) => {
      if (result && result.success === false) {
        console.error('[SAVE] Worker save failed:', result.error || 'Unknown save error');
      } else {
        console.log('[SAVE] Worker saved queued data successfully');
        requestCloudSync(0);
      }
    })
    .catch((error) => {
      console.error('[SAVE] Worker save crashed:', error && error.message ? error.message : error);
    })
    .finally(() => {
      saveInProgress = false;
      if (pendingSavePayload) scheduleQueuedSave(40);
    });
}


async function flushQueuedSaveBeforeLoad() {
  if (pendingSaveTimer) {
    clearTimeout(pendingSaveTimer);
    pendingSaveTimer = null;
    runQueuedSave();
  }
  if (activeSavePromise) {
    try {
      await activeSavePromise;
    } catch (error) {
      console.error('[SAVE] Failed while flushing before load:', error && error.message ? error.message : error);
    }
  }
}
// ----------------------------
//   LOAD DATA (SAFE)
// ----------------------------
ipcMain.handle("load-startup-data", async () => {
  try {
    const startedAt = Date.now();
    logPerf("ipc load-startup-data started");
    await flushQueuedSaveBeforeLoad();
    const data = await loadStartupDataInWorker();
    console.log(`[LOAD] Startup data loaded from storage worker in ${Date.now() - startedAt}ms`);
    logPerf("ipc load-startup-data completed", startupDataSummary(data));
    return data || {};
  } catch (error) {
    console.error("[LOAD] Startup data worker failed:", error);
    return { users: [], companyProfile: {}, counts: {}, startupOnly: true };
  }
});

ipcMain.handle("load-company-logo", async () => {
  try {
    const logo = await loadCompanyLogoInWorker();
    return typeof logo === "string" ? logo : "";
  } catch (error) {
    console.error("[STARTUP] Company logo load failed:", error && error.message ? error.message : error);
    return "";
  }
});

ipcMain.handle("load-data", async () => {
  try {
    const startedAt = Date.now();
    logPerf("ipc load-data started");
    await flushQueuedSaveBeforeLoad();
    const data = await loadDataInWorker();
    console.log(`[LOAD] Data successfully loaded from storage worker in ${Date.now() - startedAt}ms`);
    logPerf("ipc load-data completed", startupDataSummary(data));
    return data || {};
  } catch (error) {
    console.error("[LOAD] Data worker failed, resetting:", error);
    return {};
  }
});

ipcMain.handle("load-audit-page", async (event, options) => {
  try {
    const startedAt = Date.now();
    logPerf("ipc load-audit-page started");
    await flushQueuedSaveBeforeLoad();
    const data = await loadAuditPageInWorker(options || {});
    logPerf("ipc load-audit-page completed", `duration=${Date.now() - startedAt}ms rows=${Array.isArray(data.auditLog) ? data.auditLog.length : 0} total=${data.total || 0}`);
    return data || {};
  } catch (error) {
    console.error("[LOAD] Audit page worker failed:", error);
    return { auditLog: [], page: 0, pageSize: 10, total: 0, totalPages: 1, stats: { totalLogs: 0, uniqueUsers: 0, uniqueActions: 0, users: [], actions: [] } };
  }
});

ipcMain.handle("load-dashboard-data", async (event, options) => {
  try {
    const startedAt = Date.now();
    logPerf("ipc load-dashboard-data started");
    await flushQueuedSaveBeforeLoad();
    const data = await loadDashboardDataInWorker(options || {});
    logPerf("ipc load-dashboard-data completed", `duration=${Date.now() - startedAt}ms orders=${Array.isArray(data.orders) ? data.orders.length : 0} inventory=${Array.isArray(data.inventory) ? data.inventory.length : 0}`);
    return data || {};
  } catch (error) {
    console.error("[LOAD] Dashboard data worker failed:", error);
    return { users: [], prList: [], inventory: [], drafts: [], orders: [], auditLog: [], expenses: [], companyProfile: {}, dashboardOnly: true };
  }
});

ipcMain.handle("load-dashboard-audit-page", async (event, options) => {
  try {
    const startedAt = Date.now();
    logPerf("ipc load-dashboard-audit-page started");
    await flushQueuedSaveBeforeLoad();
    const data = await loadDashboardAuditPageInWorker(options || {});
    logPerf("ipc load-dashboard-audit-page completed", `duration=${Date.now() - startedAt}ms rows=${Array.isArray(data.auditLog) ? data.auditLog.length : 0} total=${data.total || 0}`);
    return data || {};
  } catch (error) {
    console.error("[LOAD] Dashboard audit page worker failed:", error);
    return { auditLog: [], page: 0, pageSize: 50, total: 0, totalPages: 1 };
  }
});

ipcMain.handle("get-startup-health", async () => {
  try {
    const startedAt = Date.now();
    logPerf("ipc get-startup-health started");
    const health = await getStartupHealthInWorker();
    logPerf("ipc get-startup-health completed", `duration=${Date.now() - startedAt}ms ok=${health && health.ok} level=${health && health.level}`);
    return health || { ok: true, level: "startup", error: null, health: null };
  } catch (error) {
    console.error("[STARTUP] get-startup-health worker request failed:", error && error.message ? error.message : error);
    // The worker itself failing to respond (crash, unresponsive) is treated
    // as a health failure in its own right - the renderer must not proceed
    // into the normal app as if the database were verified healthy.
    return {
      ok: false,
      level: "startup",
      error: { message: "Unable to verify the local database (background process did not respond).", category: "worker-unavailable" },
      health: null
    };
  }
});

ipcMain.handle("load-module-data", async (event, moduleName, options) => {
  try {
    const startedAt = Date.now();
    logPerf("ipc load-module-data started", `module=${moduleName || ""}`);
    await flushQueuedSaveBeforeLoad();
    const data = await loadModuleDataInWorker(moduleName || "", options || {});
    logPerf("ipc load-module-data completed", `module=${moduleName || ""} duration=${Date.now() - startedAt}ms ${startupDataSummary(data)}`);
    return data || {};
  } catch (error) {
    console.error("[LOAD] Module data worker failed:", error);
    return { users: [], prList: [], inventory: [], drafts: [], orders: [], expenses: [], auditLog: [], companyProfile: {}, moduleData: true, moduleName: moduleName || "" };
  }
});

ipcMain.handle("load-records-page", async (event, options) => {
  try {
    const startedAt = Date.now();
    logPerf("ipc load-records-page started");
    await flushQueuedSaveBeforeLoad();
    const data = await loadRecordsPageInWorker(options || {});
    logPerf("ipc load-records-page completed", `duration=${Date.now() - startedAt}ms orders=${Array.isArray(data.orders) ? data.orders.length : 0} total=${data.total || 0}`);
    return data || {};
  } catch (error) {
    console.error("[LOAD] Records page worker failed:", error);
    return { users: [], prList: [], inventory: [], drafts: [], orders: [], auditLog: [], companyProfile: {}, recordsPage: true, page: 0, pageSize: 50, total: 0, totalPages: 1 };
  }
});

ipcMain.handle("search-patients", async (event, query, options) => {
  try {
    const startedAt = Date.now();
    logPerf("ipc search-patients started");
    const data = await searchPatientsInWorker(query || "", options || {});
    logPerf("ipc search-patients completed", `duration=${Date.now() - startedAt}ms rows=${Array.isArray(data) ? data.length : 0}`);
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error("[LOAD] Patient search worker failed:", error);
    return [];
  }
});

ipcMain.handle("load-patient-history", async (event, identity, options) => {
  try {
    const startedAt = Date.now();
    logPerf("ipc load-patient-history started");
    await flushQueuedSaveBeforeLoad();
    const data = await loadPatientHistoryInWorker(identity || {}, options || {});
    logPerf("ipc load-patient-history completed", `duration=${Date.now() - startedAt}ms visits=${Array.isArray(data && data.visits) ? data.visits.length : 0}`);
    return data || { patient: null, visits: [], visitCount: 0 };
  } catch (error) {
    console.error("[LOAD] Patient history worker failed:", error);
    return { patient: null, visits: [], visitCount: 0 };
  }
});

ipcMain.handle("search-inventory", async (event, query, options) => {
  try {
    const startedAt = Date.now();
    const data = await searchInventoryInWorker(query || "", options || {});
    logPerf("ipc search-inventory completed", `duration=${Date.now() - startedAt}ms rows=${Array.isArray(data) ? data.length : 0}`);
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error("[SEARCH] Inventory search worker failed:", error);
    return [];
  }
});

ipcMain.handle("update-record-order", async (event, payload) => {
  try {
    const result = await updateRecordOrderInWorker(payload || {});
    if (result && result.success === false) return result;
    requestCloudSync(0);
    return result || { success: true };
  } catch (error) {
    console.error("[SAVE] Update record worker failed:", error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle("update-payment", async (event, payload) => {
  try {
    const payloadBytes = Buffer.byteLength(JSON.stringify(payload || {}));
    logPayment("IPC_SENT", `bytes=${payloadBytes}`);
    const result = await updatePaymentInWorker(payload || {});
    logPayment("IPC_RESPONSE", `success=${result && result.success !== false}`);
    if (result && result.success === false) return result;
    requestCloudSync(0);
    return result || { success: false, error: "Payment update did not return a result." };
  } catch (error) {
    console.error("[PAYMENT] Update payment worker failed:", error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle("delete-record-order", async (event, payload) => {
  try {
    logRecordDelete("IPC_SENT", `bytes=${Buffer.byteLength(JSON.stringify(payload || {}))}`);
    const result = await deleteRecordOrderInWorker(payload || {});
    logRecordDelete("IPC_RESPONSE", `success=${result && result.success !== false}`);
    if (result && result.success === false) return result;
    requestCloudSync(0);
    return result || { success: true };
  } catch (error) {
    console.error("[SAVE] Delete record worker failed:", error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle("mutate-entity", async (event, payload) => {
  try {
    const result = await mutateEntityInWorker(payload || {});
    if (result && result.success === false) return result;
    requestCloudSync(0);
    return result || { success: false, error: "Mutation did not return a result." };
  } catch (error) { return { success: false, error: error.message }; }
});

ipcMain.handle("mutate-clinical-services", async (event, payload) => {
  try {
    const result = await mutateClinicalServicesInWorker(payload || {});
    return result || { success: false, error: "Clinical mutation did not return a result." };
  } catch (error) {
    console.error("[CLINICAL] Targeted mutation worker failed:", error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle("load-analysis-data", async (event, options) => {
  try {
    const startedAt = Date.now();
    logPerf("ipc load-analysis-data started");
    await flushQueuedSaveBeforeLoad();
    const data = await loadAnalysisDataInWorker(options || {});
    logPerf("ipc load-analysis-data completed", `duration=${Date.now() - startedAt}ms orders=${Array.isArray(data.orders) ? data.orders.length : 0} auditLog=${Array.isArray(data.auditLog) ? data.auditLog.length : 0}`);
    return data || {};
  } catch (error) {
    console.error("[LOAD] Analysis data worker failed:", error);
    return { users: [], prList: [], inventory: [], drafts: [], orders: [], expenses: [], auditLog: [], companyProfile: {}, analysisOnly: true };
  }
});

ipcMain.handle("create-user-account", async (event, payload) => {
  try {
    const result = await createUserAccountInWorker(payload || {});
    if (result && result.success === false) return result;
    requestCloudSync(0);
    return result || { success: true };
  } catch (error) {
    console.error("[SAVE] Create user worker failed:", error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle("create-billing", async (event, payload) => {
  try {
    logBilling("IPC_SENT");
    const result = await createBillingInWorker(payload || {});
    logBilling("IPC_RESPONSE", `success=${result && result.success !== false}`);
    return result || { success: false, error: "Billing did not return a result." };
  } catch (error) {
    console.error("[BILLING] Create billing worker failed:", error);
    return { success: false, error: error.message };
  }
});

async function handleDraftMutation(type, payload) {
  try {
    logDraft("IPC_SENT", `operation=${type}`);
    const result = await runDraftMutationInWorker(type, payload || {});
    logDraft("IPC_RESPONSE", `operation=${type} success=${result && result.success !== false}`);
    return result || { success: false, error: "Draft operation did not return a result." };
  } catch (error) {
    console.error(`[DRAFT] ${type} worker failed:`, error);
    return { success: false, error: error.message };
  }
}

ipcMain.handle("create-draft", async (event, payload) => handleDraftMutation("create-draft", payload));
ipcMain.handle("update-draft", async (event, payload) => handleDraftMutation("update-draft", payload));
ipcMain.handle("delete-draft", async (event, payload) => handleDraftMutation("delete-draft", payload));

function startupDataSummary(data = {}) {
  const counts = {
    users: Array.isArray(data.users) ? data.users.length : 0,
    prList: Array.isArray(data.prList) ? data.prList.length : 0,
    inventory: Array.isArray(data.inventory) ? data.inventory.length : 0,
    orders: Array.isArray(data.orders) ? data.orders.length : 0,
    auditLog: Array.isArray(data.auditLog) ? data.auditLog.length : 0,
    drafts: Array.isArray(data.drafts) ? data.drafts.length : 0,
    expenses: Array.isArray(data.expenses) ? data.expenses.length : 0
  };
  return Object.entries(counts).map(([key, value]) => `${key}=${value}`).join(" ");
}

// ----------------------------
//   SAVE DATA (QUEUED + NON-BLOCKING)
// ----------------------------
// Renderer save requests return immediately so navigation, billing steps, and draft actions never wait on disk writes.
ipcMain.handle("save-data", async (event, data) => {
  try {
    if (!(data && data.moduleData === true) && getStorage().isUnsafePartialSavePayload(data || {})) {
      return { success: false, skipped: true, reason: "partial-payload-protection" };
    }
    console.log('[SAVE] Queued async save operation...');
    queueBackgroundSave(data, 'save');
    return { success: true, queued: true };
  } catch (error) {
    console.error('[SAVE] Failed to queue save data:', error.message);
    return { success: false, error: error.message };
  }
});

// Shutdown save requests must return immediately; the worker persists the latest payload in the background.
ipcMain.on("save-data-sync", (event, data) => {
  try {
    console.log('[SAVE-SYNC] Queued shutdown save without blocking close...');
    queueBackgroundSave(data || {}, 'shutdown');
    event.returnValue = true;
  } catch (error) {
    console.error("[SAVE-SYNC] Failed to queue shutdown save:", error.message);
    event.returnValue = false;
  }
});

// Renderer confirms it is OK to finalize shutdown
ipcMain.on("confirm-shutdown", () => {
  isActuallyQuitting = true;
  app.quit();
});

ipcMain.on("startup-ui-ready", () => {
  logPerf("Renderer startup UI ready");
  startCloudSyncEngine("renderer-first-visible-ui");
});

// ----------------------------
//   BACKUP HANDLER
// ----------------------------
// FIX #3: Atomic backup write
ipcMain.handle("backup-data", async () => {
  const { filePath } = await dialog.showSaveDialog({
    title: "Save Data Backup",
    defaultPath: `silhouette-backup-${new Date().toISOString().split("T")[0]}.json`,
    filters: [{ name: "JSON Files", extensions: ["json"] }],
  });

  if (filePath) {
    try {
      console.log(`[BACKUP] Writing backup to ${filePath}`);
      const result = getStorage().backupToFile(filePath);
      console.log(`[BACKUP] Backup completed successfully: ${filePath}`);
      return result;
    } catch (error) {
      console.error("[BACKUP] Failed to write backup:", error.message);
      return { success: false, error: error.message };
    }
  }

  return { success: false };
});

// ----------------------------
//   RESTORE HANDLER
// ----------------------------
// FIX #3: Restore with verification and logging
ipcMain.handle("restore-data", async (event) => {
  const { response } = await dialog.showMessageBox({
    type: "warning",
    buttons: ["Cancel", "Restore"],
    defaultId: 0,
    title: "Confirm Restore",
    message: "Are you sure you want to restore data?",
    detail: "This will overwrite all current application data.",
  });

  if (response === 1) {
    const { filePaths } = await dialog.showOpenDialog({
      title: "Select Backup File",
      properties: ["openFile"],
      filters: [{ name: "JSON Files", extensions: ["json"] }],
    });

    if (filePaths && filePaths.length > 0) {
      try {
        console.log(`[RESTORE] Reading backup from ${filePaths[0]}`);
        const result = getStorage().restoreFromFile(filePaths[0]);
        if (!result || !result.success) {
          throw new Error(result && result.error ? result.error : 'Restore failed');
        }
        console.log('[RESTORE] Data restored successfully');
        requestCloudSync(0);

        BrowserWindow.fromWebContents(event.sender).reload();
        return { success: true };
      } catch (error) {
        console.error("[RESTORE] Restore failed:", error.message);
        return { success: false, error: error.message };
      }
    }
  }

  return { success: false };
});

// ----------------------------
// WINDOW CONTROL IPC HANDLERS
// ----------------------------
ipcMain.on('window-minimize', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) win.minimize();
});

ipcMain.on('window-maximize', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return;
  if (win.isMaximized && win.isMaximized()) {
    win.unmaximize();
  } else {
    win.maximize();
  }
});


async function closeWindowSafely(win, reason = 'renderer-request') {
  if (isActuallyQuitting) return { success: true, alreadyClosing: true };
  isActuallyQuitting = true;
  try {
    await flushQueuedSaveBeforeLoad();
  } catch (error) {
    console.error('[CLOSE] Pending local save did not settle before close:', error && error.message ? error.message : error);
  }
  if (cloudSyncEngine) cloudSyncEngine.stop();
  logPerf('Window close finalized', `reason=${reason}`);
  if (win && !win.isDestroyed()) win.destroy();
  app.quit();
  return { success: true };
}

ipcMain.handle('request-window-close', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  return closeWindowSafely(win, 'renderer-titlebar');
});

ipcMain.handle('flush-save-and-close', async (event, data) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  try {
    isActuallyQuitting = true;
    if (win && !win.isDestroyed()) win.hide();
    const payload = data || pendingSavePayload || {};
    pendingSavePayload = null;
    await saveDataInWorker(payload, 'close-confirmed');
    getCloudSyncEngine().stop();
    app.quit();
    return { success: true };
  } catch (error) {
    console.error('[CLOSE] Failed to flush data before close:', error && error.message ? error.message : error);
    try {
      const payload = data || pendingSavePayload || {};
      getStorage().saveDataSync(JSON.parse(JSON.stringify(payload)), { reason: 'close-confirmed-fallback' });
      getCloudSyncEngine().stop();
      app.quit();
      return { success: true, fallback: true };
    } catch (fallbackError) {
      console.error('[CLOSE] Fallback close save failed:', fallbackError && fallbackError.message ? fallbackError.message : fallbackError);
      if (win && !win.isDestroyed()) win.show();
      isActuallyQuitting = false;
      return { success: false, error: fallbackError && fallbackError.message ? fallbackError.message : String(fallbackError) };
    }
  }
});
ipcMain.on('window-close', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return;
  win.webContents.send('react-close-request');
});

ipcMain.handle('sync-status', async () => {
  try {
    if (isCloudSyncExplicitlyDisabled()) return disabledSyncStatus();
    return getCloudSyncEngine().getStatus();
  } catch (error) {
    return { enabled: false, health: 'failed', error: error.message };
  }
});

ipcMain.handle('sync-run-now', async () => {
  try {
    if (isCloudSyncExplicitlyDisabled()) return disabledSyncStatus();
    return await getCloudSyncEngine().runOnce();
  } catch (error) {
    return { enabled: false, health: 'failed', error: error.message };
  }
});

// Records the clean-shutdown marker before allowing the app to actually
// quit, so the next launch can tell a controlled quit apart from a
// crash/forced-shutdown/power-loss. Fires once per real quit: the first
// before-quit event is intercepted (preventDefault) so the marker write can
// be awaited, bounded to a short timeout so an unresponsive worker cannot
// hang shutdown; the second call to app.quit() below re-fires this same
// handler, and cleanShutdownMarked being true then lets it proceed normally.
let cleanShutdownMarked = false;
app.on("before-quit", (event) => {
  if (cloudSyncEngine) cloudSyncEngine.stop();
  if (cleanShutdownMarked) return;
  event.preventDefault();
  withTimeout(markCleanShutdownInWorker(), 1500, { success: false, error: "timed-out" })
    .catch((error) => ({ success: false, error: error && error.message ? error.message : String(error) }))
    .then((result) => {
      if (!result || result.success !== true) {
        console.error("[SHUTDOWN] Clean shutdown marker not confirmed before quit:", result && result.error);
      }
    })
    .finally(() => {
      cleanShutdownMarked = true;
      app.quit();
    });
});
