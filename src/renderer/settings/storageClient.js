"use strict";

function getElectronAPI(electronAPI = globalThis.window && globalThis.window.electronAPI) {
  if (!electronAPI) throw new Error("Silhouette Electron storage adapter is unavailable.");
  return electronAPI;
}

async function loadSettingsData(electronAPI) {
  const data = await getElectronAPI(electronAPI).loadData();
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

async function saveSettingsData(data, electronAPI) {
  return getElectronAPI(electronAPI).saveData(data);
}

module.exports = {
  loadSettingsData,
  saveSettingsData
};
