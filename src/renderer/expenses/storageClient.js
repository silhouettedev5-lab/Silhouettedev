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
    expenseAnalytics: data.expenseAnalytics || null,
    companyProfile: data.companyProfile || {},
    moduleData: data.moduleData === true,
    moduleName: data.moduleName || "expenses",
    moduleKeys: data.moduleKeys || ["users", "expenses", "orders", "companyProfile"]
  };
}

async function loadExpenseData(electronAPI, options = {}) {
  const api = getElectronAPI(electronAPI);
  const data = typeof api.loadModuleData === "function"
    ? await api.loadModuleData("expenses", { date: options.date })
    : await api.loadData();
  return normalizeData(data);
}

module.exports = {
  loadExpenseData,
  normalizeData
};
