const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  loadStartupData: () => ipcRenderer.invoke("load-startup-data"),
  getStartupHealth: () => ipcRenderer.invoke("get-startup-health"),
  loadCompanyLogo: () => ipcRenderer.invoke("load-company-logo"),
  loadData: () => ipcRenderer.invoke("load-data"),
  loadAuditPage: (options) => ipcRenderer.invoke("load-audit-page", options || {}),
  loadDashboardData: (options) => ipcRenderer.invoke("load-dashboard-data", options || {}),
  loadDashboardAuditPage: (options) => ipcRenderer.invoke("load-dashboard-audit-page", options || {}),
  loadModuleData: (moduleName, options) => ipcRenderer.invoke("load-module-data", moduleName || "", options || {}),
  loadRecordsPage: (options) => ipcRenderer.invoke("load-records-page", options || {}),
  searchPatients: (query, options) => ipcRenderer.invoke("search-patients", query || "", options || {}),
  loadPatientHistory: (identity, options) => ipcRenderer.invoke("load-patient-history", identity || {}, options || {}),
  searchInventory: (query, options) => ipcRenderer.invoke("search-inventory", query || "", options || {}),
  updatePayment: (payload) => ipcRenderer.invoke("update-payment", payload || {}),
  mutateEntity: (payload) => ipcRenderer.invoke("mutate-entity", payload || {}),
  mutateClinicalServices: (payload) => ipcRenderer.invoke("mutate-clinical-services", payload || {}),
  updateRecordOrder: (payload) => ipcRenderer.invoke("update-record-order", payload || {}),
  deleteRecordOrder: (payload) => ipcRenderer.invoke("delete-record-order", payload || {}),
  loadAnalysisData: (options) => ipcRenderer.invoke("load-analysis-data", options || {}),
  createUserAccount: (payload) => ipcRenderer.invoke("create-user-account", payload || {}),
  createBilling: (payload) => ipcRenderer.invoke("create-billing", payload || {}),
  createDraft: (payload) => ipcRenderer.invoke("create-draft", payload || {}),
  updateDraft: (payload) => ipcRenderer.invoke("update-draft", payload || {}),
  deleteDraft: (payload) => ipcRenderer.invoke("delete-draft", payload || {}),
  saveData: (data) => ipcRenderer.invoke("save-data", data),  // FIXED
  // Synchronous save (blocks until main confirms write)
  saveDataSync: (data) => {
    try {
      if (document && document.body && document.body.dataset.reactShellActive === "true") return true;
    } catch (error) {
      // Fall through to legacy sync bridge.
    }
    return ipcRenderer.sendSync("save-data-sync", data);
  },
  // Notify renderer when main requests a safe shutdown
  onStartShutdown: (callback) => ipcRenderer.on('start-safe-shutdown', (event, ...args) => { try { callback(...args); } catch (e) { console.error('onStartShutdown callback error', e); } }),
  // Tell main to finalize quit after renderer confirmed save
  confirmShutdown: () => ipcRenderer.send('confirm-shutdown'),
  notifyStartupUiReady: () => ipcRenderer.send("startup-ui-ready"),
  backupData: () => ipcRenderer.invoke("backup-data"),
  restoreData: () => ipcRenderer.invoke("restore-data"),
  getSyncStatus: () => ipcRenderer.invoke("sync-status"),
  runSyncNow: () => ipcRenderer.invoke("sync-run-now"),
  onSyncStatusChanged: (callback) => ipcRenderer.on("sync-status-changed", (event, ...args) => { try { callback(...args); } catch (e) { console.error("onSyncStatusChanged callback error", e); } }),
  // Window controls for frameless immersive header
  minimizeApp: () => ipcRenderer.send('window-minimize'),
  maximizeApp: () => ipcRenderer.send('window-maximize'),
  closeApp: () => ipcRenderer.invoke('request-window-close'),
  onCloseRequest: (callback) => ipcRenderer.on('react-close-request', (event, ...args) => { try { callback(...args); } catch (e) { console.error('onCloseRequest callback error', e); } }),
  forceCloseApp: (data) => ipcRenderer.invoke('flush-save-and-close', data),
});
