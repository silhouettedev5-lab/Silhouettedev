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
    `summary=${data.dashboardSummary && data.dashboardSummary.cards ? "present" : "missing"}`
  ].join(" ");
}

async function loadDashboardData(electronAPI, options = {}) {
  const api = getElectronAPI(electronAPI);
  const usesNarrowLoader = typeof api.loadDashboardData === "function";
  const loader = usesNarrowLoader ? "api.loadDashboardData" : "api.loadData fallback";
  console.info(`[LOADER] Dashboard started loader=${loader}`);
  const data = usesNarrowLoader
    ? await api.loadDashboardData(options)
    : await api.loadData();
  if (!usesNarrowLoader) {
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
  const result = {
    orders: data.orders || [],
    dashboardSummary: data.dashboardSummary || null,
    dashboardOnly: Boolean(data.dashboardOnly),
    dashboardDate: data.dashboardDate || null
  };
  console.info(`[LOADER] Dashboard rows returned ${loaderCountSummary(result)}`);
  return result;
}

module.exports = {
  loadDashboardData
};
