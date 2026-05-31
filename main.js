const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const { fork } = require("child_process");
const Store = require("electron-store").default;
const { createStorage } = require("./storage");
const { createCloudSyncEngine } = require("./src/main/sync/syncEngine");

app.disableHardwareAcceleration();

// Flag to indicate user/renderer has confirmed it's safe to quit
let isActuallyQuitting = false;

function createWindow() {
  try {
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

    mainWindow.loadFile("index.html");

    mainWindow.on('unresponsive', () => {
      console.error('[WINDOW] Renderer is unresponsive');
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
  createWindow();
  getCloudSyncEngine().start();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

// ----------------------------
//   ELECTRON STORE INSTANCE
// ----------------------------
const store = new Store();

// Get the actual data file path used by electron-store
const appDataFilePath = store.path;

let storage = null;
function getStorage() {
  if (!storage) {
    storage = createStorage({
      userDataPath: app.getPath("userData"),
      legacyFilePath: appDataFilePath
    });
  }
  return storage;
}

let cloudSyncEngine = null;
function broadcastSyncStatus(status) {
  BrowserWindow.getAllWindows().forEach((window) => {
    if (window && !window.isDestroyed()) {
      window.webContents.send("sync-status-changed", status);
    }
  });
}

function getCloudSyncEngine() {
  if (!cloudSyncEngine) {
    cloudSyncEngine = createCloudSyncEngine({
      storage: getStorage(),
      userDataPath: app.getPath("userData"),
      logger: console,
      onStatus: broadcastSyncStatus
    });
  }
  return cloudSyncEngine;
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
  saveWorker = fork(workerPath, [], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    stdio: ["ignore", "pipe", "pipe", "ipc"]
  });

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
    saveWorkerCallbacks.set(id, { resolve, reject });
    worker.send({
      type: "load",
      id,
      paths: {
        userDataPath: app.getPath("userData"),
        legacyFilePath: appDataFilePath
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
        legacyFilePath: appDataFilePath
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
        getCloudSyncEngine().requestSync(0);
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
ipcMain.handle("load-data", async () => {
  try {
    await flushQueuedSaveBeforeLoad();
    const data = await loadDataInWorker();
    console.log('[LOAD] Data successfully loaded from storage worker');
    return data || {};
  } catch (error) {
    console.error("[LOAD] Data worker failed, resetting:", error);
    return {};
  }
});

// ----------------------------
//   SAVE DATA (QUEUED + NON-BLOCKING)
// ----------------------------
// Renderer save requests return immediately so navigation, billing steps, and draft actions never wait on disk writes.
ipcMain.handle("save-data", async (event, data) => {
  try {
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
        getCloudSyncEngine().requestSync(0);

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
    return getCloudSyncEngine().getStatus();
  } catch (error) {
    return { enabled: false, health: 'failed', error: error.message };
  }
});

ipcMain.handle('sync-run-now', async () => {
  try {
    return await getCloudSyncEngine().runOnce();
  } catch (error) {
    return { enabled: false, health: 'failed', error: error.message };
  }
});

app.on("before-quit", () => {
  if (cloudSyncEngine) cloudSyncEngine.stop();
});
