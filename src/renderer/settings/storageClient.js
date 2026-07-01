"use strict";

function getElectronAPI(electronAPI = globalThis.window && globalThis.window.electronAPI) {
  if (!electronAPI) throw new Error("Silhouette Electron storage adapter is unavailable.");
  return electronAPI;
}

async function loadSettingsData(electronAPI) {
  const api = getElectronAPI(electronAPI);
  const data = typeof api.loadModuleData === "function"
    ? await api.loadModuleData("settings")
    : await api.loadData();
  return {
    users: data.users || [],
    prList: data.prList || [],
    inventory: data.inventory || [],
    drafts: data.drafts || [],
    orders: data.orders || [],
    auditLog: data.auditLog || [],
    companyProfile: data.companyProfile || {},
    moduleData: data.moduleData === true,
    moduleName: data.moduleName || "settings",
    moduleKeys: data.moduleKeys || ["users", "companyProfile"]
  };
}

async function saveSettingsData(data, electronAPI) {
  return getElectronAPI(electronAPI).saveData(data);
}

module.exports = {
  loadSettingsData,
  saveSettingsData
};
