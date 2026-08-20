"use strict";

function getElectronAPI(electronAPI = globalThis.window && globalThis.window.electronAPI) {
  if (!electronAPI) {
    throw new Error("Silhouette Electron storage adapter is unavailable.");
  }
  return electronAPI;
}

async function loadDraftsData(electronAPI) {
  const api = getElectronAPI(electronAPI);
  const data = typeof api.loadModuleData === "function"
    ? await api.loadModuleData("drafts")
    : await api.loadData();
  return {
    ...data,
    drafts: data.drafts || [],
    moduleData: data.moduleData === true,
    moduleName: data.moduleName || "drafts",
    moduleKeys: data.moduleKeys || ["users", "drafts", "companyProfile"]
  };
}

async function createDraft(payload, electronAPI) {
  const api = getElectronAPI(electronAPI);
  if (typeof api.createDraft !== "function") throw new Error("Targeted draft storage is unavailable.");
  return api.createDraft(payload || {});
}

async function updateDraft(payload, electronAPI) {
  const api = getElectronAPI(electronAPI);
  if (typeof api.updateDraft !== "function") throw new Error("Targeted draft storage is unavailable.");
  return api.updateDraft(payload || {});
}

async function deleteDraft(payload, electronAPI) {
  const api = getElectronAPI(electronAPI);
  if (typeof api.deleteDraft !== "function") throw new Error("Targeted draft storage is unavailable.");
  return api.deleteDraft(payload || {});
}

module.exports = {
  loadDraftsData,
  createDraft,
  updateDraft,
  deleteDraft
};
