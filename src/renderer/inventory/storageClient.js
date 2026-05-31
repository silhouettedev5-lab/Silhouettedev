"use strict";

function getElectronAPI(electronAPI = globalThis.window && globalThis.window.electronAPI) {
  if (!electronAPI) {
    throw new Error("Silhouette Electron storage adapter is unavailable.");
  }
  return electronAPI;
}

async function loadInventoryData(electronAPI) {
  const api = getElectronAPI(electronAPI);
  const data = await api.loadData();
  return {
    users: data.users || [],
    prList: data.prList || [],
    inventory: data.inventory || [],
    drafts: data.drafts || [],
    orders: data.orders || [],
    auditLog: data.auditLog || [],
    companyProfile: data.companyProfile || {}
  };
}

async function saveInventoryData(data, electronAPI) {
  const api = getElectronAPI(electronAPI);
  return api.saveData(data);
}

module.exports = {
  loadInventoryData,
  saveInventoryData
};
