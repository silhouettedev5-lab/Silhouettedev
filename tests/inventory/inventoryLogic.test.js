"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToString } = require("react-dom/server");

const {
  appendAuditLog,
  calculateInventoryStats,
  canEditInventory,
  createInventoryItem,
  deleteInventoryItem,
  filterInventory,
  getInventoryCategories,
  paginateRows,
  renameCategory,
  searchInventory,
  sortInventory,
  toBillingService,
  updateInventoryItem,
  validateInventoryItem
} = require("../../src/renderer/inventory/inventoryLogic");
const { ReactInventoryModule } = require("../../src/renderer/inventory/ReactInventoryModule");
const { addServiceById, setVipOverride } = require("../../src/renderer/billing/billingLogic");
const { loadInventoryData } = require("../../src/renderer/inventory/storageClient");

const sampleInventory = [
  { id: 10, name: "Full Blood Count", category: "LAB", price: 10000 },
  { id: 12, name: "Pelvic Ultrasound", category: "SCAN", price: 12000 },
  { id: 20, name: "Chest X-Ray", category: "X-RAY", price: 15000 }
];

const sampleOrders = [
  {
    id: "o1",
    date: "2026-05-26T09:00:00.000Z",
    services: [
      { name: "Full Blood Count", category: "LAB", price: 10000 },
      { name: "Chest X-Ray", category: "X-RAY", price: 15000 }
    ]
  },
  {
    id: "o2",
    date: "2026-01-10T09:00:00.000Z",
    services: [{ name: "Full Blood Count", category: "LAB", price: 10000 }]
  }
];

test("inventory listing preserves legacy order by default", () => {
  assert.deepEqual(sortInventory(sampleInventory).map((item) => item.id), [10, 12, 20]);
});

test("search supports service name, category, and price partial matches", () => {
  assert.deepEqual(searchInventory(sampleInventory, "blood").map((item) => item.id), [10]);
  assert.deepEqual(searchInventory(sampleInventory, "scan").map((item) => item.id), [12]);
  assert.deepEqual(searchInventory(sampleInventory, "150").map((item) => item.id), [20]);
});

test("filtering supports category and legacy sorting options", () => {
  assert.deepEqual(filterInventory(sampleInventory, { category: "LAB" }).map((item) => item.id), [10]);
  assert.deepEqual(filterInventory(sampleInventory, { sortBy: "price-desc" }).map((item) => item.id), [20, 12, 10]);
});

test("pagination bounds the Inventory table and clamps an out-of-range page", () => {
  const rows = Array.from({ length: 53 }, (_, index) => ({ id: index + 1 }));
  const first = paginateRows(rows, 1);
  const last = paginateRows(rows, 99);
  assert.equal(first.rows.length, 25);
  assert.equal(first.total, 53);
  assert.equal(first.totalPages, 3);
  assert.equal(last.page, 3);
  assert.equal(last.rows.length, 3);
});

test("create item preserves legacy item structure and next id", () => {
  const result = createInventoryItem(sampleInventory, { name: "ECG", category: "ECG", price: "5000" });
  assert.equal(result.ok, true);
  assert.deepEqual(result.item, { id: 21, name: "ECG", category: "ECG", price: 5000 });
  assert.equal(result.inventory.length, 4);
  assert.equal(result.audit.action, "CREATE_INVENTORY");
});

test("edit item preserves all editable fields", () => {
  const result = updateInventoryItem(sampleInventory, 12, { name: "Pelvic Scan", category: "SCAN", price: "18000" });
  assert.equal(result.ok, true);
  assert.equal(result.item.name, "Pelvic Scan");
  assert.equal(result.item.category, "SCAN");
  assert.equal(result.item.price, 18000);
  assert.equal(result.audit.action, "EDIT_INVENTORY");
});

test("delete item is permanent and permission restricted", () => {
  const denied = deleteInventoryItem(sampleInventory, 10, { role: "Viewer" });
  assert.equal(denied.ok, false);
  assert.equal(denied.reason, "permission");

  const result = deleteInventoryItem(sampleInventory, 10, { fullName: "Staff", role: "Staff" });
  assert.equal(result.ok, true);
  assert.deepEqual(result.inventory.map((item) => item.id), [12, 20]);
  assert.equal(result.audit.action, "DELETE_INVENTORY");
});

test("duplicate detection and validation rules match legacy fields", () => {
  const duplicate = validateInventoryItem({ name: "full blood count", category: "LAB", price: 10000 }, sampleInventory);
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.errors.join(" "), /already exists/);

  const missing = validateInventoryItem({ name: "", category: "", price: "" }, sampleInventory);
  assert.equal(missing.ok, false);
  assert.match(missing.errors.join(" "), /Test name is required/);
  assert.match(missing.errors.join(" "), /Category is required/);
  assert.match(missing.errors.join(" "), /Price must be a valid number/);
});

test("billing compatibility preserves service fields and VIP override support", () => {
  assert.deepEqual(toBillingService(sampleInventory[0]), {
    id: 10,
    name: "Full Blood Count",
    category: "LAB",
    price: 10000,
    originalPrice: 10000,
    overridePrice: null
  });
  const selected = addServiceById([], sampleInventory, 10);
  assert.equal(selected[0].category, "LAB");
  assert.equal(selected[0].originalPrice, 10000);
  const vip = setVipOverride(selected, 10, 7000);
  assert.equal(vip[0].overridePrice, 7000);
});

test("category management renames or merges categories across all matching tests", () => {
  assert.deepEqual(getInventoryCategories(sampleInventory), ["LAB", "SCAN", "X-RAY"]);
  const result = renameCategory(sampleInventory, "SCAN", "LAB");
  assert.equal(result.ok, true);
  assert.equal(result.mergesExistingCategory, true);
  assert.equal(result.affectedCount, 1);
  assert.equal(result.inventory.find((item) => item.id === 12).category, "LAB");
  assert.equal(result.audit.action, "RENAME_CATEGORY");
});

test("summary stats and empty states handle no records", () => {
  assert.deepEqual(searchInventory([], "abc"), []);
  const stats = calculateInventoryStats(sampleInventory, sampleOrders, new Date("2026-05-26T10:00:00.000Z"));
  assert.equal(stats.totalTests, 3);
  assert.equal(stats.totalCategories, 3);
  assert.equal(stats.totalTestsOrdered, 3);
  assert.equal(stats.totalTestRevenue, 35000);
  assert.equal(stats.mostDoneToday.name, "Full Blood Count");
  assert.equal(stats.dailyRevenue, 25000);
});

test("storage client loads through the narrow module adapter when available", async () => {
  const calls = [];
  const api = {
    async loadModuleData(moduleName) {
      calls.push(["loadModuleData", moduleName]);
      return { inventory: sampleInventory, orders: [], users: [], prList: [], drafts: [], auditLog: [], companyProfile: {} };
    }
  };
  const data = await loadInventoryData(api);
  assert.equal(data.inventory.length, 3);
  assert.deepEqual(calls, [["loadModuleData", "inventory"]]);
});

test("audit log append and role visibility preserve legacy permissions", () => {
  assert.equal(canEditInventory({ role: "Admin" }), true);
  assert.equal(canEditInventory({ role: "Staff" }), true);
  assert.equal(canEditInventory({ role: "Ztaffs" }), true);
  assert.equal(canEditInventory({ role: "Viewer" }), false);
  const auditLog = appendAuditLog([], { action: "EDIT_INVENTORY", details: "Edited" }, { fullName: "User", role: "Staff" }, new Date("2026-05-26T00:00:00.000Z"));
  assert.equal(auditLog[0].id, 1);
  assert.equal(auditLog[0].action, "EDIT_INVENTORY");
});

test("React Inventory module renders listing, controls, and empty state", () => {
  const html = renderToString(React.createElement(ReactInventoryModule, {
    currentUser: { fullName: "Test Staff", role: "Staff" },
    initialData: {
      users: [],
      prList: [],
      inventory: sampleInventory,
      drafts: [],
      orders: sampleOrders,
      auditLog: [],
      companyProfile: {}
    },
    appDate: new Date("2026-05-26T10:00:00.000Z")
  }));

  assert.match(html, /Inventory &amp; Test Pricing/);
  assert.match(html, /Total Tests Available/);
  assert.match(html, /Full Blood Count/);
  assert.match(html, /Edit Category/);
});
