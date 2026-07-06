"use strict";

const {
  buildClinicalAnalytics,
  clinicalReportRows,
  ensureClinicalDataShape,
  prepareDeleteClinicalBillingRecord
} = require("./clinicalLogic");

const LOCAL_STORAGE_KEY = "silhouette.clinicalServices.data";

function getElectronAPI(electronAPI = globalThis.window && globalThis.window.electronAPI) {
  return electronAPI || null;
}

function stableStringify(value) {
  return JSON.stringify(value || {});
}

function readLocalClinicalData() {
  if (typeof window === "undefined" || !window.localStorage) return {};
  try {
    return JSON.parse(window.localStorage.getItem(LOCAL_STORAGE_KEY) || "{}");
  } catch (error) {
    return {};
  }
}

function writeLocalClinicalData(data) {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data || {}));
  } catch (error) {
    console.error("[CLINICAL] Unable to write Clinical Services refresh backup:", error);
  }
}

function mergeRowsByKey(remoteRows = [], localRows = [], keyFn) {
  const rows = new Map();
  (remoteRows || []).forEach((row, index) => {
    const key = keyFn(row, index);
    if (key) rows.set(key, row);
  });
  (localRows || []).forEach((row, index) => {
    const key = keyFn(row, index);
    if (key) rows.set(key, row);
  });
  return Array.from(rows.values());
}

function clinicalRecordKey(record, index = 0) {
  if (!record) return "";
  return String(record.id || record.receiptNumber || `${record.specialistId || "record"}-${record.pid || index}-${record.date || ""}`);
}

function mergeClinicalServicesData(remoteData = {}, localData = {}) {
  const remote = ensureClinicalDataShape(remoteData || {});
  const local = ensureClinicalDataShape(localData || {});
  const deletedSpecialistIds = Array.from(new Set([
    ...(remote.deletedSpecialistIds || []),
    ...(local.deletedSpecialistIds || [])
  ].map((id) => String(id))));
  const deletedRecordIds = Array.from(new Set([
    ...(remote.deletedRecordIds || []),
    ...(local.deletedRecordIds || [])
  ].map((id) => String(id))));
  const deletedSpecialists = new Set(deletedSpecialistIds);
  const deletedRecords = new Set(deletedRecordIds);
  const specialists = mergeRowsByKey(remote.specialists, local.specialists, (specialist) => specialist && specialist.id)
    .filter((specialist) => specialist && specialist.id && !deletedSpecialists.has(specialist.id));
  const records = mergeRowsByKey(remote.records, local.records, clinicalRecordKey)
    .filter((record, index) => record && !deletedSpecialists.has(record.specialistId) && !deletedRecords.has(clinicalRecordKey(record, index)) && !deletedRecords.has(String(record.id || "")) && !deletedRecords.has(String(record.receiptNumber || "")));
  const drafts = mergeRowsByKey(remote.drafts, local.drafts, (draft, index) => {
    if (!draft) return "";
    return draft.id || `${draft.specialistId || "draft"}-${draft.pid || index}`;
  });
  const auditLog = mergeRowsByKey(remote.auditLog, local.auditLog, (log, index) => {
    if (!log) return "";
    return log.id || `${log.timestamp || "audit"}-${log.billingId || index}-${log.action || "clinical"}`;
  }).sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));

  return ensureClinicalDataShape({
    ...remote,
    specialists,
    deletedSpecialistIds,
    deletedRecordIds,
    records,
    drafts: drafts.filter((draft) => draft && !deletedSpecialists.has(draft.specialistId)),
    auditLog,
    companyProfile: Object.keys(local.companyProfile || {}).length ? local.companyProfile : remote.companyProfile
  });
}

async function loadClinicalServicesData(electronAPI) {
  const api = getElectronAPI(electronAPI);
  const localData = readLocalClinicalData();
  if (api && typeof api.loadModuleData === "function") {
    const remoteData = await api.loadModuleData("clinical-services");
    const merged = mergeClinicalServicesData(remoteData || {}, localData || {});
    writeLocalClinicalData(merged);
    if (typeof api.saveData === "function" && stableStringify(merged) !== stableStringify(ensureClinicalDataShape(remoteData || {}))) {
      try {
        await api.saveData(merged);
      } catch (error) {
        console.error("[CLINICAL] Unable to repair persisted Clinical Services data:", error);
      }
    }
    return merged;
  }
  return ensureClinicalDataShape(localData);
}

async function saveClinicalServicesData(data, electronAPI) {
  const shaped = ensureClinicalDataShape(data);
  writeLocalClinicalData(shaped);
  const api = getElectronAPI(electronAPI);
  if (api && typeof api.saveData === "function") {
    return api.saveData(shaped);
  }
  return { success: true };
}

async function deleteClinicalBillingRecord(recordId, options = {}) {
  const data = options.data ? ensureClinicalDataShape(options.data) : await loadClinicalServicesData(options.electronAPI);
  const prepared = prepareDeleteClinicalBillingRecord(data, recordId, options.currentUser, options.now || new Date());
  if (!prepared.ok) {
    return { success: false, ok: false, error: prepared.error || "Unable to delete specialist billing record.", reason: prepared.reason, data: prepared.data };
  }
  const saved = await saveClinicalServicesData(prepared.data, options.electronAPI);
  if (saved && saved.success === false) {
    return { success: false, ok: false, error: saved.error || "Unable to save Clinical Services deletion.", data: prepared.data };
  }
  const reloaded = options.skipReload ? prepared.data : await loadClinicalServicesData(options.electronAPI);
  const shaped = ensureClinicalDataShape(reloaded);
  return {
    success: true,
    ok: true,
    data: shaped,
    record: prepared.record,
    auditEntry: prepared.auditEntry,
    analytics: buildClinicalAnalytics(shaped.records),
    reports: clinicalReportRows(shaped.records)
  };
}

module.exports = {
  deleteClinicalBillingRecord,
  loadClinicalServicesData,
  saveClinicalServicesData,
  _private: {
    LOCAL_STORAGE_KEY,
    mergeClinicalServicesData
  }
};