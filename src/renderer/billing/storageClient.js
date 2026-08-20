"use strict";

function getElectronAPI(electronAPI = globalThis.window && globalThis.window.electronAPI) {
  if (!electronAPI) {
    throw new Error("Silhouette Electron storage adapter is unavailable.");
  }
  return electronAPI;
}

async function loadBillingData(electronAPI) {
  const api = getElectronAPI(electronAPI);
  const data = typeof api.loadModuleData === "function"
    ? await api.loadModuleData("billing")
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
    moduleName: data.moduleName || "billing",
    moduleKeys: data.moduleKeys || ["users", "prList", "inventory", "drafts", "orders", "companyProfile"]
  };
}

async function saveBillingData(data, electronAPI) {
  const api = getElectronAPI(electronAPI);
  return api.saveData(data);
}

async function createBilling(payload, electronAPI) {
  const api = getElectronAPI(electronAPI);
  if (typeof api.createBilling !== "function") {
    throw new Error("Targeted billing storage is unavailable.");
  }
  return api.createBilling(payload || {});
}

module.exports = {
  loadBillingData,
  saveBillingData,
  createBilling
};
