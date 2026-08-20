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
    `total=${Number(data.total || 0)}`,
    `page=${Number(data.page || 0)}`,
    `pageSize=${Number(data.pageSize || 0)}`,
    `inventory=${Array.isArray(data.inventory) ? data.inventory.length : 0}`
  ].join(" ");
}

async function loadRecordsData(electronAPI, options = {}) {
  const api = getElectronAPI(electronAPI);
  const loader = typeof api.loadRecordsPage === "function" ? "api.loadRecordsPage" : "api.loadData fallback";
  console.info(`[LOADER] Records started loader=${loader}`);
  const data = typeof api.loadRecordsPage === "function"
    ? await api.loadRecordsPage(options)
    : await api.loadData();
  const result = {
    users: data.users || [],
    prList: data.prList || [],
    inventory: data.inventory || [],
    drafts: data.drafts || [],
    orders: data.orders || [],
    auditLog: data.auditLog || [],
    companyProfile: data.companyProfile || {},
    recordsPage: Boolean(data.recordsPage),
    page: Number(data.page) || 0,
    pageSize: Number(data.pageSize) || Number(options.pageSize) || 50,
    total: Number(data.total) || (Array.isArray(data.orders) ? data.orders.length : 0),
    totalPages: Math.max(1, Number(data.totalPages) || 1),
    summary: data.summary || null
  };
  console.info(`[LOADER] Records rows returned ${loaderCountSummary(result)}`);
  return result;
}

async function saveRecordsData(data, electronAPI) {
  const api = getElectronAPI(electronAPI);
  return api.saveData(data);
}

async function updateRecordOrder(order, audit, currentUser, electronAPI) {
  const api = getElectronAPI(electronAPI);
  if (typeof api.updateRecordOrder === "function") {
    return api.updateRecordOrder({ order, audit, currentUser });
  }
  return { success: false, fallbackRequired: true };
}

async function updatePayment(id, payment, audit, currentUser, electronAPI) {
  const api = getElectronAPI(electronAPI);
  if (typeof api.updatePayment === "function") {
    return api.updatePayment({ id, payment, audit, currentUser });
  }
  return { success: false, error: "Targeted payment persistence is unavailable." };
}

async function deleteRecordOrder(id, audit, currentUser, electronAPI) {
  const api = getElectronAPI(electronAPI);
  if (typeof api.deleteRecordOrder === "function") {
    return api.deleteRecordOrder({ id, audit, currentUser });
  }
  return { success: false, fallbackRequired: true };
}

module.exports = {
  loadRecordsData,
  saveRecordsData,
  updatePayment,
  updateRecordOrder,
  deleteRecordOrder
};
