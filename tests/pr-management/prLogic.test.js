"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToString } = require("react-dom/server");

const {
  appendAuditLog,
  calculatePRStats,
  canManagePR,
  createPRContact,
  deletePRContact,
  filterPRContacts,
  getHospitalGroups,
  paginateRows,
  searchPRContacts,
  updatePRContact,
  validatePRContact
} = require("../../src/renderer/pr-management/prLogic");
const { ReactPRManagementModule } = require("../../src/renderer/pr-management/ReactPRManagementModule");
const { loadPRData } = require("../../src/renderer/pr-management/storageClient");

const prList = [
  { id: 1, name: "Dr Ada", phone: "0801", hospital: "City Hospital" },
  { id: 2, name: "Dr Ben", phone: "N/A", hospital: "" }
];
const orders = [
  { id: "o1", referredBy: "Dr Ada", total: 10000, date: "2026-05-26T09:00:00.000Z", referringHospital: "City Hospital" },
  { id: "o2", referredBy: "Dr Ada", total: 15000, date: "2026-01-02T09:00:00.000Z", referringHospital: "City Hospital" }
];

test("listing, search, filtering, and hospital grouping preserve PR fields", () => {
  assert.equal(filterPRContacts(prList, {}).length, 2);
  assert.deepEqual(searchPRContacts(prList, "ada").map((pr) => pr.id), [1]);
  assert.deepEqual(searchPRContacts(prList, "0801").map((pr) => pr.id), [1]);
  assert.deepEqual(filterPRContacts(prList, { hospital: "City Hospital" }).map((pr) => pr.id), [1]);
  assert.deepEqual(getHospitalGroups(prList).map((group) => group.hospital), ["City Hospital", "Unassigned"]);
});

test("pagination bounds the PR table and clamps an out-of-range page", () => {
  const rows = Array.from({ length: 51 }, (_, index) => ({ id: index + 1 }));
  const first = paginateRows(rows, 1);
  const last = paginateRows(rows, 99);
  assert.equal(first.rows.length, 25);
  assert.equal(first.total, 51);
  assert.equal(first.totalPages, 3);
  assert.equal(last.page, 3);
  assert.equal(last.rows.length, 1);
});

test("create, edit, delete, validation, and duplicate detection match legacy PR workflow", () => {
  const created = createPRContact(prList, { name: "Dr Chi", phone: "", hospital: "North Clinic" });
  assert.equal(created.ok, true);
  assert.deepEqual(created.contact, { id: 3, name: "Dr Chi", phone: "N/A", hospital: "North Clinic" });
  assert.equal(created.audit.action, "CREATE_PR");

  const duplicate = validatePRContact({ name: "dr ada", phone: "0801" }, prList);
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.errors.join(" "), /already exists/);

  const edited = updatePRContact(prList, 1, { name: "Dr Ada Updated", phone: "0802", hospital: "City Hospital" });
  assert.equal(edited.ok, true);
  assert.equal(edited.contact.phone, "0802");
  assert.equal(edited.audit.action, "EDIT_PR");

  const denied = deletePRContact(prList, 1, { role: "Viewer" });
  assert.equal(denied.ok, false);
  const deleted = deletePRContact(prList, 1, { role: "Staff", fullName: "Staff" });
  assert.equal(deleted.ok, true);
  assert.equal(deleted.prList.length, 1);
  assert.equal(deleted.audit.action, "DELETE_PR");
});

test("PR stats track referrals, active agents, top agents, and hospital totals", () => {
  const stats = calculatePRStats(prList, orders, new Date("2026-05-26T10:00:00.000Z"));
  assert.equal(stats.totalAgents, 2);
  assert.equal(stats.activeAgents, 1);
  assert.equal(stats.totalReferrals, 2);
  assert.equal(stats.totalPRRevenue, 25000);
  assert.equal(stats.topTodayName, "Dr Ada");
  assert.equal(stats.topHospitalTodayName, "City Hospital");
});

test("permissions, audit append, storage adapter, and empty state are safe", async () => {
  assert.equal(canManagePR({ role: "Admin" }), true);
  assert.equal(canManagePR({ role: "Staff" }), true);
  assert.equal(canManagePR({ role: "User" }), false);
  assert.equal(filterPRContacts([], { searchQuery: "x" }).length, 0);
  assert.equal(appendAuditLog([], { action: "CREATE_PR", details: "Added" }, { fullName: "Admin", role: "Admin" })[0].action, "CREATE_PR");

  const calls = [];
  const api = {
    async loadModuleData(moduleName) {
      calls.push(["loadModuleData", moduleName]);
      return { users: [], prList, inventory: [], orders, auditLog: [], drafts: [], companyProfile: {} };
    }
  };
  const data = await loadPRData(api);
  assert.deepEqual(calls, [["loadModuleData", "pr-management"]]);
});

test("React PR Management route renders", () => {
  const html = renderToString(React.createElement(ReactPRManagementModule, {
    currentUser: { fullName: "Admin", role: "Admin" },
    initialData: { users: [], prList, inventory: [], orders, auditLog: [], drafts: [], companyProfile: {} },
    appDate: new Date("2026-05-26T10:00:00.000Z")
  }));
  assert.match(html, /PR Management/);
  assert.match(html, /Dr Ada/);
  assert.match(html, /City Hospital/);
});
