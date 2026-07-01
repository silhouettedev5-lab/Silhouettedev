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

async function saveDraftsData(data, electronAPI) {
  const api = getElectronAPI(electronAPI);
  return api.saveData(data);
}

module.exports = {
  loadDraftsData,
  saveDraftsData
};
