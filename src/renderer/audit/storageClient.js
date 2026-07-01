"use strict";

const {
  calculateAuditStats,
  filterAuditLogs,
  paginateAuditLogs
} = require("./auditLogic");

function getElectronAPI(electronAPI = globalThis.window && globalThis.window.electronAPI) {
  if (!electronAPI) throw new Error("Silhouette Electron storage adapter is unavailable.");
  return electronAPI;
}

function normalizeAuditPage(payload = {}, options = {}) {
  const page = Math.max(0, Number(payload.page != null ? payload.page : options.page) || 0);
  const pageSize = Math.max(1, Number(payload.pageSize != null ? payload.pageSize : options.pageSize) || 10);
  const auditLog = Array.isArray(payload.auditLog) ? payload.auditLog : [];
  const total = Number(payload.total != null ? payload.total : auditLog.length) || 0;
  return {
    auditLog,
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Number(payload.totalPages) || Math.ceil(total / pageSize) || 1),
    stats: payload.stats || calculateAuditStats(auditLog)
  };
}

async function loadAuditPage(electronAPI, options = {}) {
  const api = getElectronAPI(electronAPI);
  if (typeof api.loadAuditPage === "function") {
    return normalizeAuditPage(await api.loadAuditPage(options), options);
  }

  const data = await api.loadData();
  const filtered = filterAuditLogs(data.auditLog || [], options.filters || {});
  const pageData = paginateAuditLogs(filtered, options.page || 0, options.pageSize || 10);
  return normalizeAuditPage({
    auditLog: pageData.items,
    page: pageData.page,
    pageSize: pageData.pageSize,
    total: filtered.length,
    totalPages: pageData.totalPages,
    stats: calculateAuditStats(filtered)
  }, options);
}

async function loadAuditData(electronAPI) {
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

module.exports = {
  loadAuditData,
  loadAuditPage
};
