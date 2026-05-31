"use strict";

function getElectronAPI(electronAPI = globalThis.window && globalThis.window.electronAPI) {
  if (!electronAPI) throw new Error("Silhouette Electron storage adapter is unavailable.");
  return electronAPI;
}

async function loadAnalysisData(electronAPI) {
  const data = await getElectronAPI(electronAPI).loadData();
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

module.exports = {
  loadAnalysisData
};
