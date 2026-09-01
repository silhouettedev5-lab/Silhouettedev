"use strict";

const { createStorage } = require("./storage");

let storage = null;
let storageKey = "";
const workerStartedAt = Date.now();
const performanceDebugEnabled = process.env.SILHOUETTE_DEBUG_PERF === "1";

function workerElapsed() {
  return Date.now() - workerStartedAt;
}

function workerMemorySummary() {
  const memory = process.memoryUsage();
  return `rss=${Math.round(memory.rss / 1024 / 1024)}MB heap=${Math.round(memory.heapUsed / 1024 / 1024)}MB`;
}

function logWorkerPerf(label, details = "") {
  if (!performanceDebugEnabled) return;
  const suffix = details ? ` ${details}` : "";
  console.log(`[PERF] Save worker ${label}: ${workerElapsed()}ms ${workerMemorySummary()}${suffix}`);
}

function logBilling(label, details = "") {
  if (!performanceDebugEnabled) return;
  const suffix = details ? ` ${details}` : "";
  console.log(`[BILLING] ${label}: ${workerElapsed()}ms${suffix}`);
}

function logDraft(label, details = "") {
  if (!performanceDebugEnabled) return;
  const suffix = details ? ` ${details}` : "";
  console.log(`[DRAFT] ${label}: ${workerElapsed()}ms${suffix}`);
}

function logPayment(label, details = "") {
  if (!performanceDebugEnabled) return;
  const suffix = details ? ` ${details}` : "";
  console.log(`[PAYMENT] ${label}: ${workerElapsed()}ms${suffix}`);
}

function logRecordDelete(label, details = "") {
  if (!performanceDebugEnabled) return;
  const suffix = details ? ` ${details}` : "";
  console.log(`[DELETE_RECORD] ${label}: ${workerElapsed()}ms${suffix}`);
}

function summarizeData(data = {}) {
  return [
    `users=${Array.isArray(data.users) ? data.users.length : 0}`,
    `prList=${Array.isArray(data.prList) ? data.prList.length : 0}`,
    `inventory=${Array.isArray(data.inventory) ? data.inventory.length : 0}`,
    `orders=${Array.isArray(data.orders) ? data.orders.length : 0}`,
    `auditLog=${Array.isArray(data.auditLog) ? data.auditLog.length : 0}`,
    `drafts=${Array.isArray(data.drafts) ? data.drafts.length : 0}`,
    `expenses=${Array.isArray(data.expenses) ? data.expenses.length : 0}`
  ].join(" ");
}

logWorkerPerf("process loaded");

function getWorkerStorage(paths) {
  const userDataPath = paths && paths.userDataPath ? paths.userDataPath : "";
  const legacyFilePath = paths && paths.legacyFilePath ? paths.legacyFilePath : "";
  const nextKey = `${userDataPath}::${legacyFilePath}`;
  if (!storage || storageKey !== nextKey) {
    logWorkerPerf("storage adapter creation started");
    storage = createStorage({ userDataPath, legacyFilePath });
    storageKey = nextKey;
    logWorkerPerf("storage adapter created");
  }
  return storage;
}

process.on("message", async (message) => {
  if (!message) return;
  try {
    const store = getWorkerStorage(message.paths || {});
    if (message.type === "load") {
      const startedAt = Date.now();
      logWorkerPerf("loadData started", `id=${message.id}`);
      const data = typeof store.loadDataAsync === "function" ? await store.loadDataAsync() : store.loadData();
      logWorkerPerf("loadData completed", `id=${message.id} duration=${Date.now() - startedAt}ms ${summarizeData(data)}`);
      if (process.send) process.send({ type: "load-result", id: message.id, data: data || {} });
      return;
    }
    if (message.type === "load-startup") {
      const startedAt = Date.now();
      logWorkerPerf("loadStartupData started", `id=${message.id}`);
      const data = typeof store.loadStartupDataAsync === "function" ? await store.loadStartupDataAsync() : store.loadStartupData();
      logWorkerPerf("loadStartupData completed", `id=${message.id} duration=${Date.now() - startedAt}ms users=${Array.isArray(data.users) ? data.users.length : 0}`);
      if (process.send) process.send({ type: "load-result", id: message.id, data: data || {} });
      return;
    }
    if (message.type === "load-company-logo") {
      const data = typeof store.loadCompanyLogoAsync === "function"
        ? await store.loadCompanyLogoAsync()
        : store.loadCompanyLogo();
      if (process.send) process.send({ type: "load-result", id: message.id, data: typeof data === "string" ? data : "" });
      return;
    }
    if (message.type === "load-audit-page") {
      const startedAt = Date.now();
      logWorkerPerf("loadAuditPage started", `id=${message.id}`);
      const data = typeof store.loadAuditPageAsync === "function" ? await store.loadAuditPageAsync(message.options || {}) : store.loadAuditPage(message.options || {});
      logWorkerPerf("loadAuditPage completed", `id=${message.id} duration=${Date.now() - startedAt}ms rows=${Array.isArray(data.auditLog) ? data.auditLog.length : 0} total=${data.total || 0}`);
      if (process.send) process.send({ type: "load-result", id: message.id, data: data || {} });
      return;
    }
    if (message.type === "load-dashboard") {
      const startedAt = Date.now();
      logWorkerPerf("loadDashboardData started", `id=${message.id}`);
      const data = typeof store.loadDashboardDataAsync === "function" ? await store.loadDashboardDataAsync(message.options || {}) : store.loadDashboardData(message.options || {});
      logWorkerPerf("loadDashboardData completed", `id=${message.id} duration=${Date.now() - startedAt}ms orders=${Array.isArray(data.orders) ? data.orders.length : 0}`);
      if (process.send) process.send({ type: "load-result", id: message.id, data: data || {} });
      return;
    }
    if (message.type === "load-dashboard-audit-page") {
      const startedAt = Date.now();
      logWorkerPerf("loadDashboardAuditPage started", `id=${message.id}`);
      const data = typeof store.loadDashboardAuditPageAsync === "function" ? await store.loadDashboardAuditPageAsync(message.options || {}) : store.loadDashboardAuditPage(message.options || {});
      logWorkerPerf("loadDashboardAuditPage completed", `id=${message.id} duration=${Date.now() - startedAt}ms rows=${Array.isArray(data.auditLog) ? data.auditLog.length : 0} total=${data.total || 0}`);
      if (process.send) process.send({ type: "load-result", id: message.id, data: data || {} });
      return;
    }
    if (message.type === "get-startup-health") {
      const startedAt = Date.now();
      logWorkerPerf("getStartupHealth started", `id=${message.id}`);
      const data = store.getStartupHealth();
      logWorkerPerf("getStartupHealth completed", `id=${message.id} duration=${Date.now() - startedAt}ms ok=${data && data.ok} level=${data && data.level}`);
      if (process.send) process.send({ type: "load-result", id: message.id, data: data || { ok: true } });
      return;
    }
    if (message.type === "mark-clean-shutdown") {
      const startedAt = Date.now();
      logWorkerPerf("markCleanShutdown started", `id=${message.id}`);
      const result = store.markCleanShutdown();
      logWorkerPerf("markCleanShutdown completed", `id=${message.id} duration=${Date.now() - startedAt}ms success=${result && result.success}`);
      if (process.send) process.send({ type: "save-result", id: message.id, result: result || { success: true } });
      return;
    }
    if (message.type === "load-module-data") {
      const startedAt = Date.now();
      logWorkerPerf("loadModuleData started", `id=${message.id} module=${message.moduleName || ""}`);
      const data = typeof store.loadModuleDataAsync === "function"
        ? await store.loadModuleDataAsync(message.moduleName || "", message.options || {})
        : store.loadModuleData(message.moduleName || "", message.options || {});
      logWorkerPerf("loadModuleData completed", `id=${message.id} module=${message.moduleName || ""} duration=${Date.now() - startedAt}ms ${summarizeData(data)}`);
      if (process.send) process.send({ type: "load-result", id: message.id, data: data || {} });
      return;
    }
    if (message.type === "load-records-page") {
      const startedAt = Date.now();
      logWorkerPerf("loadRecordsPage started", `id=${message.id}`);
      const data = typeof store.loadRecordsPageAsync === "function" ? await store.loadRecordsPageAsync(message.options || {}) : store.loadRecordsPage(message.options || {});
      logWorkerPerf("loadRecordsPage completed", `id=${message.id} duration=${Date.now() - startedAt}ms orders=${Array.isArray(data.orders) ? data.orders.length : 0} total=${data.total || 0}`);
      if (process.send) process.send({ type: "load-result", id: message.id, data: data || {} });
      return;
    }
    if (message.type === "search-patients") {
      const startedAt = Date.now();
      logWorkerPerf("searchPatients started", `id=${message.id}`);
      const data = typeof store.searchPatientsAsync === "function"
        ? await store.searchPatientsAsync(message.query || "", message.options || {})
        : store.searchPatients(message.query || "", message.options || {});
      logWorkerPerf("searchPatients completed", `id=${message.id} duration=${Date.now() - startedAt}ms rows=${Array.isArray(data) ? data.length : 0}`);
      if (process.send) process.send({ type: "load-result", id: message.id, data: Array.isArray(data) ? data : [] });
      return;
    }
    if (message.type === "load-patient-history") {
      const startedAt = Date.now();
      logWorkerPerf("loadPatientHistory started", `id=${message.id}`);
      const data = typeof store.loadPatientHistoryAsync === "function"
        ? await store.loadPatientHistoryAsync(message.identity || {}, message.options || {})
        : store.loadPatientHistory(message.identity || {}, message.options || {});
      logWorkerPerf("loadPatientHistory completed", `id=${message.id} duration=${Date.now() - startedAt}ms visits=${Array.isArray(data.visits) ? data.visits.length : 0}`);
      if (process.send) process.send({ type: "load-result", id: message.id, data: data || {} });
      return;
    }
    if (message.type === "search-inventory") {
      const startedAt = Date.now();
      logWorkerPerf("searchInventory started", `id=${message.id}`);
      const data = typeof store.searchInventoryAsync === "function"
        ? await store.searchInventoryAsync(message.query || "", message.options || {})
        : store.searchInventory(message.query || "", message.options || {});
      logWorkerPerf("searchInventory completed", `id=${message.id} duration=${Date.now() - startedAt}ms rows=${Array.isArray(data) ? data.length : 0}`);
      if (process.send) process.send({ type: "load-result", id: message.id, data: Array.isArray(data) ? data : [] });
      return;
    }
    if (message.type === "update-record-order") {
      const startedAt = Date.now();
      logWorkerPerf("updateRecordOrder started", `id=${message.id}`);
      const result = store.updateRecordOrder(message.payload || {});
      logWorkerPerf("updateRecordOrder completed", `id=${message.id} duration=${Date.now() - startedAt}ms success=${result && result.success !== false}`);
      if (process.send) process.send({ type: "save-result", id: message.id, result: result || { success: true } });
      return;
    }
    if (message.type === "update-payment") {
      const startedAt = Date.now();
      logPayment("WORKER_RECEIVED", `id=${message.id}`);
      const result = store.updatePayment(message.payload || {});
      logPayment("WORKER_COMPLETED", `id=${message.id} duration=${Date.now() - startedAt}ms success=${result && result.success !== false}`);
      if (process.send) process.send({ type: "save-result", id: message.id, result: result || { success: false, error: "Payment update did not return a result." } });
      return;
    }
    if (message.type === "mutate-entity") {
      const result = store.mutateEntity(message.payload || {});
      if (process.send) process.send({ type: "save-result", id: message.id, result: result || { success: false, error: "Mutation did not return a result." } });
      return;
    }
    if (message.type === "mutate-clinical-services") {
      const result = store.mutateClinicalServices(message.payload || {});
      if (process.send) process.send({ type: "save-result", id: message.id, result: result || { success: false, error: "Clinical mutation did not return a result." } });
      return;
    }
    if (message.type === "delete-record-order") {
      const startedAt = Date.now();
      logRecordDelete("WORKER_RECEIVED", `id=${message.id}`);
      const result = store.deleteRecordOrder(message.payload || {});
      logRecordDelete("WORKER_COMPLETED", `id=${message.id} duration=${Date.now() - startedAt}ms success=${result && result.success !== false}`);
      if (process.send) process.send({ type: "save-result", id: message.id, result: result || { success: true } });
      return;
    }
    if (message.type === "load-analysis-data") {
      const startedAt = Date.now();
      logWorkerPerf("loadAnalysisData started", `id=${message.id}`);
      const data = typeof store.loadAnalysisDataAsync === "function" ? await store.loadAnalysisDataAsync(message.options || {}) : store.loadAnalysisData(message.options || {});
      logWorkerPerf("loadAnalysisData completed", `id=${message.id} duration=${Date.now() - startedAt}ms orders=${Array.isArray(data.orders) ? data.orders.length : 0} auditLog=${Array.isArray(data.auditLog) ? data.auditLog.length : 0}`);
      if (process.send) process.send({ type: "load-result", id: message.id, data: data || {} });
      return;
    }
    if (message.type === "create-user-account") {
      const startedAt = Date.now();
      logWorkerPerf("createUserAccount started", `id=${message.id}`);
      const result = store.createUserAccount(message.payload || {});
      logWorkerPerf("createUserAccount completed", `id=${message.id} duration=${Date.now() - startedAt}ms success=${result && result.success !== false}`);
      if (process.send) process.send({ type: "save-result", id: message.id, result: result || { success: true } });
      return;
    }
    if (message.type === "create-billing") {
      logBilling("WORKER_RECEIVED", `id=${message.id}`);
      const result = store.createBilling(message.payload || {});
      if (process.send) process.send({ type: "save-result", id: message.id, result: result || { success: false, error: "Billing did not return a result." } });
      return;
    }
    if (message.type === "create-draft" || message.type === "update-draft") {
      logDraft("WORKER_RECEIVED", `operation=${message.type} id=${message.id}`);
      const result = store.upsertDraft(message.payload || {});
      if (process.send) process.send({ type: "save-result", id: message.id, result: result || { success: false, error: "Draft operation did not return a result." } });
      return;
    }
    if (message.type === "delete-draft") {
      logDraft("WORKER_RECEIVED", `operation=${message.type} id=${message.id}`);
      const result = store.deleteDraft(message.payload || {});
      if (process.send) process.send({ type: "save-result", id: message.id, result: result || { success: false, error: "Draft operation did not return a result." } });
      return;
    }
    if (message.type === "save") {
      const result = typeof store.saveDataAsync === "function"
        ? await store.saveDataAsync(message.data || {}, { reason: message.reason || "save-worker" })
        : store.saveData(message.data || {}, { reason: message.reason || "save-worker" });
      if (process.send) process.send({ type: "save-result", id: message.id, result: result || { success: true } });
    }
  } catch (error) {
    if (process.send) process.send({
      type: message.type === "save" ? "save-result" : "load-result",
      id: message.id,
      error: error && error.message ? error.message : String(error),
      result: { success: false, error: error && error.message ? error.message : String(error) },
      data: {}
    });
  }
});

