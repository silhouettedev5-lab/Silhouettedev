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
    expenses: data.expenses || [],
    auditPreview: data.auditPreview || [],
    dashboardSummary: data.dashboardSummary || null,
    dashboardOnly: Boolean(data.dashboardOnly),
    dashboardDate: data.dashboardDate || null
  };
  console.info(`[LOADER] Dashboard rows returned ${loaderCountSummary(result)}`);
  return result;
}

// On-demand, selected-day-scoped, paginated audit fetch for the Dashboard's
// "View all" audit modal - separate from loadDashboardData's 5-row preview.
// Never falls back to a full-history load: if the narrow IPC loader isn't
// available, this returns an empty page rather than pulling the entire
// audit log through api.loadData().
async function loadDashboardAuditPage(electronAPI, options = {}) {
  const api = getElectronAPI(electronAPI);
  if (typeof api.loadDashboardAuditPage !== "function") {
    return { auditLog: [], page: 0, pageSize: options.pageSize || 50, total: 0, totalPages: 1 };
  }
  const data = await api.loadDashboardAuditPage(options);
  return {
    auditLog: (data && data.auditLog) || [],
    page: (data && data.page) || 0,
    pageSize: (data && data.pageSize) || options.pageSize || 50,
    total: (data && data.total) || 0,
    totalPages: (data && data.totalPages) || 1
  };
}

module.exports = {
  loadDashboardData,
  loadDashboardAuditPage
};
