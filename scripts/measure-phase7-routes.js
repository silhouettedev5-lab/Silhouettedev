"use strict";

// Read-only, disposable-profile route measurement helper. Run with Electron's
// Node runtime because better-sqlite3 is rebuilt for Electron in this project.
const path = require("path");
const { createStorage } = require("../storage");

const userDataPath = path.resolve(process.argv[2] || "");
if (!userDataPath) throw new Error("Usage: electron scripts/measure-phase7-routes.js <disposable-user-data-path>");

const storage = createStorage({
  userDataPath,
  legacyFilePath: path.join(userDataPath, "config.json")
});

function measure(name, loader) {
  const startedAt = process.hrtime.bigint();
  const value = loader();
  const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
  const json = JSON.stringify(value);
  const result = {
    name,
    ms: Number(elapsedMs.toFixed(1)),
    bytes: Buffer.byteLength(json),
    counts: {
      users: Array.isArray(value.users) ? value.users.length : undefined,
      orders: Array.isArray(value.orders) ? value.orders.length : undefined,
      inventory: Array.isArray(value.inventory) ? value.inventory.length : undefined,
      expenses: Array.isArray(value.expenses) ? value.expenses.length : undefined,
      drafts: Array.isArray(value.drafts) ? value.drafts.length : undefined,
      prList: Array.isArray(value.prList) ? value.prList.length : undefined,
      auditLog: Array.isArray(value.auditLog) ? value.auditLog.length : undefined
    },
    analytics: value.analytics ? {
      prReportRows: Array.isArray(value.analytics.prReportRows) ? value.analytics.prReportRows.length : 0,
      hospitalReportRows: Array.isArray(value.analytics.hospitalReportRows) ? value.analytics.hospitalReportRows.length : 0,
      serviceRows: Array.isArray(value.analytics.service?.topTests) ? value.analytics.service.topTests.length : 0,
      staffRows: Array.isArray(value.analytics.staff) ? value.analytics.staff.length : 0
    } : undefined
  };
  console.log(JSON.stringify(result));
}

try {
  storage.ensureInitialized();
  measure("dashboard", () => storage.loadDashboardData({ date: new Date().toISOString().slice(0, 10) }));
  measure("billing", () => storage.loadModuleData("billing"));
  measure("inventory", () => storage.loadModuleData("inventory"));
  measure("pr-management", () => storage.loadModuleData("pr-management"));
  measure("expenses", () => storage.loadModuleData("expenses"));
  measure("drafts", () => storage.loadModuleData("drafts"));
  measure("settings", () => storage.loadModuleData("settings"));
  measure("clinical-services", () => storage.loadModuleData("clinical-services"));
  measure("records-page", () => storage.loadRecordsPage({ page: 0, pageSize: 50, filters: { searchAllRecords: true } }));
  measure("audit-page", () => storage.loadAuditPage({ page: 0, pageSize: 50, filters: {} }));
  measure("analysis", () => storage.loadAnalysisData());
} finally {
  storage.closeDb();
}
