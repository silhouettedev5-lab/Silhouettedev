"use strict";

function getElectronAPI(electronAPI = globalThis.window && globalThis.window.electronAPI) {
  if (!electronAPI) throw new Error("Silhouette Electron storage adapter is unavailable.");
  return electronAPI;
}

async function loadPRData(electronAPI) {
  const api = getElectronAPI(electronAPI);
  const data = typeof api.loadModuleData === "function"
    ? await api.loadModuleData("pr-management")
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
    moduleName: data.moduleName || "pr-management",
    moduleKeys: data.moduleKeys || ["users", "prList", "orders", "companyProfile"]
  };
}

async function savePRData(data, electronAPI) {
  return getElectronAPI(electronAPI).saveData(data);
}

module.exports = {
  loadPRData,
  savePRData
};
