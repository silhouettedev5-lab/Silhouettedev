"use strict";

function getElectronAPI(electronAPI = globalThis.window && globalThis.window.electronAPI) {
  if (!electronAPI) throw new Error("Silhouette Electron storage adapter is unavailable.");
  return electronAPI;
}

function loaderCountSummary(data = {}) {
  return [
    `orders=${Array.isArray(data.orders) ? data.orders.length : 0}`,
    `inventory=${Array.isArray(data.inventory) ? data.inventory.length : 0}`,
    `expenses=${Array.isArray(data.expenses) ? data.expenses.length : 0}`,
    `auditLog=${Array.isArray(data.auditLog) ? data.auditLog.length : 0}`,
    `prList=${Array.isArray(data.prList) ? data.prList.length : 0}`
  ].join(" ");
}

async function loadAnalysisData(electronAPI, options = {}) {
  const api = getElectronAPI(electronAPI);
  const loader = typeof api.loadAnalysisData === "function" ? "api.loadAnalysisData" : "api.loadData fallback";
  console.info(`[LOADER] Analysis started loader=${loader}`);
  const data = typeof api.loadAnalysisData === "function" ? await api.loadAnalysisData(options) : await api.loadData();
  const result = {
    users: data.users || [],
    prList: data.prList || [],
    inventory: data.inventory || [],
    drafts: data.drafts || [],
    orders: data.orders || [],
    expenses: data.expenses || [],
    auditLog: data.auditLog || [],
    companyProfile: data.companyProfile || {},
    analytics: data.analytics || null,
    analysisOnly: Boolean(data.analysisOnly)
  };
  console.info(`[LOADER] Analysis rows returned ${loaderCountSummary(result)}`);
  return result;
}

module.exports = {
  loadAnalysisData
};
