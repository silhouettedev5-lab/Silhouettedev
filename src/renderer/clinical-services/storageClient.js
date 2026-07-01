"use strict";

const { ensureClinicalDataShape } = require("./clinicalLogic");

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

function mergeClinicalServicesData(remoteData = {}, localData = {}) {
  const remote = ensureClinicalDataShape(remoteData || {});
  const local = ensureClinicalDataShape(localData || {});
  const deletedSpecialistIds = Array.from(new Set([
    ...(remote.deletedSpecialistIds || []),
    ...(local.deletedSpecialistIds || [])
  ].map((id) => String(id))));
  const deleted = new Set(deletedSpecialistIds);
  const specialists = mergeRowsByKey(remote.specialists, local.specialists, (specialist) => specialist && specialist.id)
    .filter((specialist) => specialist && specialist.id && !deleted.has(specialist.id));
  const records = mergeRowsByKey(remote.records, local.records, (record, index) => {
    if (!record) return "";
    return record.id || record.receiptNumber || `${record.specialistId || "record"}-${record.pid || index}-${record.date || ""}`;
  });
  const drafts = mergeRowsByKey(remote.drafts, local.drafts, (draft, index) => {
    if (!draft) return "";
    return draft.id || `${draft.specialistId || "draft"}-${draft.pid || index}`;
  });

  return ensureClinicalDataShape({
    ...remote,
    specialists,
    deletedSpecialistIds,
    records: records.filter((record) => record && !deleted.has(record.specialistId)),
    drafts: drafts.filter((draft) => draft && !deleted.has(draft.specialistId)),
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

module.exports = {
  loadClinicalServicesData,
  saveClinicalServicesData,
  _private: {
    LOCAL_STORAGE_KEY,
    mergeClinicalServicesData
  }
};
