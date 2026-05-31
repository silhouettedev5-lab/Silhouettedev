"use strict";

function getElectronAPI(electronAPI = globalThis.window && globalThis.window.electronAPI) {
  if (!electronAPI) throw new Error("Silhouette Electron storage adapter is unavailable.");
  return electronAPI;
}

function normalizeData(data = {}) {
  return {
    users: data.users || [],
    prList: data.prList || [],
    inventory: data.inventory || [],
    drafts: data.drafts || [],
    orders: data.orders || [],
    expenses: data.expenses || [],
    auditLog: data.auditLog || [],
    companyProfile: data.companyProfile || {}
  };
}

async function loadExpenseData(electronAPI) {
  return normalizeData(await getElectronAPI(electronAPI).loadData());
}

async function saveExpenseData(data, electronAPI) {
  return getElectronAPI(electronAPI).saveData(data);
}

module.exports = {
  loadExpenseData,
  normalizeData,
  saveExpenseData
};
