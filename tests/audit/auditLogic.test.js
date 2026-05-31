"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToString } = require("react-dom/server");

const {
  assertAuditReadOnly,
  buildAuditViewModel,
  calculateAuditStats,
  filterAuditLogs,
  paginateAuditLogs,
  searchAuditLogs,
  sortAuditLogs
} = require("../../src/renderer/audit/auditLogic");
const { ReactAuditModule } = require("../../src/renderer/audit/ReactAuditModule");
const { loadAuditData } = require("../../src/renderer/audit/storageClient");

const logs = [
  { id: 1, timestamp: "2026-05-25T09:00:00.000Z", user: "Ada", role: "Admin", action: "CREATE_BILLING", details: "Created bill" },
  { id: 2, timestamp: "2026-05-26T09:00:00.000Z", user: "Ben", role: "Staff", action: "DELETE_PR", details: "Deleted PR" }
];

test("listing, sorting, search, and filtering preserve audit fields", () => {
  assert.deepEqual(sortAuditLogs(logs).map((log) => log.id), [2, 1]);
  assert.deepEqual(searchAuditLogs(logs, "create billing").map((log) => log.id), [1]);
  assert.deepEqual(filterAuditLogs(logs, { user: "Ben" }).map((log) => log.id), [2]);
  assert.deepEqual(filterAuditLogs(logs, { action: "CREATE_BILLING" }).map((log) => log.id), [1]);
  assert.deepEqual(filterAuditLogs(logs, { startDate: "2026-05-26", endDate: "2026-05-26" }).map((log) => log.id), [2]);
});

test("audit detail, stats, pagination, read-only protection, and empty state work", () => {
  const detail = buildAuditViewModel(logs[0]);
  assert.equal(detail.actionLabel, "CREATE BILLING");
  const stats = calculateAuditStats(logs);
  assert.equal(stats.totalLogs, 2);
  assert.equal(stats.uniqueUsers, 2);
  assert.equal(paginateAuditLogs(logs, 0, 1).items.length, 1);
  assert.equal(assertAuditReadOnly("delete").reason, "read-only");
  assert.equal(filterAuditLogs([], { searchQuery: "x" }).length, 0);
});

test("audit storage client loads through electron adapter only", async () => {
  const data = await loadAuditData({ async loadData() { return { users: [], prList: [], inventory: [], orders: [], auditLog: logs, drafts: [], companyProfile: {} }; } });
  assert.equal(data.auditLog.length, 2);
});

test("React Audit route renders for Admin and blocks non-admin", () => {
  const html = renderToString(React.createElement(ReactAuditModule, {
    currentUser: { fullName: "Admin", role: "Admin" },
    initialData: { users: [], prList: [], inventory: [], orders: [], auditLog: logs, drafts: [], companyProfile: {} }
  }));
  assert.match(html, /Application History Log/);
  assert.match(html, /CREATE BILLING/);

  const denied = renderToString(React.createElement(ReactAuditModule, {
    currentUser: { fullName: "Staff", role: "Staff" },
    initialData: { users: [], prList: [], inventory: [], orders: [], auditLog: logs, drafts: [], companyProfile: {} }
  }));
  assert.match(denied, /Access Denied/);
});
