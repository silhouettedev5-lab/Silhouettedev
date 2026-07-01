"use strict";

function getElectronAPI(electronAPI = globalThis.window && globalThis.window.electronAPI) {
  if (!electronAPI) {
    throw new Error("Silhouette Electron storage adapter is unavailable.");
  }
  return electronAPI;
}

function loaderCountSummary(data = {}) {
  return [
    `orders=${Array.isArray(data.orders) ? data.orders.length : 0}`,
    `inventory=${Array.isArray(data.inventory) ? data.inventory.length : 0}`,
    `expenses=${Array.isArray(data.expenses) ? data.expenses.length : 0}`,
    `users=${Array.isArray(data.users) ? data.users.length : 0}`
  ].join(" ");
}

async function loadDashboardData(electronAPI, options = {}) {
  const api = getElectronAPI(electronAPI);
  const loader = typeof api.loadDashboardData === "function" ? "api.loadDashboardData" : "api.loadData fallback";
  console.info(`[LOADER] Dashboard started loader=${loader}`);
  const data = typeof api.loadDashboardData === "function"
    ? await api.loadDashboardData(options)
    : await api.loadData();
  const result = {
    users: data.users || [],
    prList: data.prList || [],
    inventory: data.inventory || [],
    drafts: data.drafts || [],
    orders: data.orders || [],
    expenses: data.expenses || [],
    auditLog: data.auditLog || [],
    companyProfile: data.companyProfile || {}
  };
  console.info(`[LOADER] Dashboard rows returned ${loaderCountSummary(result)}`);
  return result;
}

module.exports = {
  loadDashboardData
};
