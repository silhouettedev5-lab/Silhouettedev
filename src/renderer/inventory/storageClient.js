"use strict";

function getElectronAPI(electronAPI = globalThis.window && globalThis.window.electronAPI) {
  if (!electronAPI) {
    throw new Error("Silhouette Electron storage adapter is unavailable.");
  }
  return electronAPI;
}

function loaderCountSummary(data = {}) {
  return [
    `inventory=${Array.isArray(data.inventory) ? data.inventory.length : 0}`,
    `orders=${Array.isArray(data.orders) ? data.orders.length : 0}`,
    `users=${Array.isArray(data.users) ? data.users.length : 0}`,
    `auditLog=${Array.isArray(data.auditLog) ? data.auditLog.length : 0}`
  ].join(" ");
}

async function loadInventoryData(electronAPI) {
  const api = getElectronAPI(electronAPI);
  const loader = typeof api.loadModuleData === "function" ? "api.loadModuleData(inventory)" : "api.loadData";
  console.info(`[LOADER] Inventory started loader=${loader}`);
  const data = typeof api.loadModuleData === "function"
    ? await api.loadModuleData("inventory")
    : await api.loadData();
  const result = {
    users: data.users || [],
    prList: data.prList || [],
    inventory: data.inventory || [],
    drafts: data.drafts || [],
    orders: data.orders || [],
    auditLog: data.auditLog || [],
    companyProfile: data.companyProfile || {},
    moduleData: data.moduleData === true,
    moduleName: data.moduleName || "inventory",
    moduleKeys: data.moduleKeys || ["users", "inventory", "orders", "companyProfile"]
  };
  console.info(`[LOADER] Inventory rows returned ${loaderCountSummary(result)}`);
  return result;
}

async function saveInventoryData(data, electronAPI) {
  const api = getElectronAPI(electronAPI);
  return api.saveData(data);
}

module.exports = {
  loadInventoryData,
  saveInventoryData
};
