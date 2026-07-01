"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Database = require("better-sqlite3");
const React = require("react");
const { renderToString } = require("react-dom/server");

const { createStorage } = require("../../storage");
const {
  DEFAULT_ROUTE,
  ROUTES,
  normalizeRoutePath,
  routeFromLocation,
  shouldMountReact
} = require("../../src/renderer/routing");

const repoRoot = path.resolve(__dirname, "..", "..");
const appData = process.env.APPDATA || path.join(process.env.USERPROFILE || "", "AppData", "Roaming");
const userDataPath = path.join(appData, "silhouette");
const dbPath = path.join(userDataPath, "storage", "silhouette.db");
const legacyFilePath = path.join(userDataPath, "config.json");

function sha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function schemaHash(db) {
  const schemaSql = db.prepare(`
    SELECT type, name, tbl_name, sql
    FROM sqlite_master
    WHERE sql IS NOT NULL
    ORDER BY type, name
  `).all().map((row) => `${row.type}|${row.name}|${row.tbl_name}|${row.sql}`).join("\n");
  return crypto.createHash("sha256").update(schemaSql).digest("hex");
}

function tableCounts(db) {
  return {
    users: db.prepare("SELECT COUNT(*) AS count FROM users").get().count,
    prList: db.prepare("SELECT COUNT(*) AS count FROM pr_contacts").get().count,
    inventory: db.prepare("SELECT COUNT(*) AS count FROM inventory").get().count,
    orders: db.prepare("SELECT COUNT(*) AS count FROM orders").get().count,
    auditLog: db.prepare("SELECT COUNT(*) AS count FROM audit_logs").get().count,
    drafts: db.prepare("SELECT COUNT(*) AS count FROM drafts").get().count,
    companyProfile: db.prepare("SELECT COUNT(*) AS count FROM company_profile").get().count,
    orderServices: db.prepare("SELECT COUNT(*) AS count FROM order_services").get().count
  };
}

test("React runtime packages are installed and Electron version remains compatible", () => {
  const pkg = require("../../package.json");
  assert.match(pkg.dependencies.react, /^\^19\./);
  assert.match(pkg.dependencies["react-dom"], /^\^19\./);
  assert.match(pkg.dependencies.esbuild, /^\^0\./);
  assert.match(pkg.devDependencies.electron, /^\^38\./);
});

test("React route layer normalizes configured application routes", () => {
  assert.equal(DEFAULT_ROUTE, "/dashboard");
  assert.deepEqual(ROUTES.map((route) => route.path), [
    "/dashboard",
    "/billing",
    "/clinical-services",
    "/drafts",
    "/records",
    "/inventory",
    "/pr-management",
    "/analysis",
    "/expenses",
    "/audit",
    "/settings",
    "/legacy"
  ]);
  assert.equal(ROUTES.find((route) => route.path === "/dashboard").module, "dashboard");
  assert.equal(ROUTES.find((route) => route.path === "/clinical-services").module, "clinical-services");
  assert.equal(ROUTES.find((route) => route.path === "/drafts").module, "drafts");
  assert.equal(ROUTES.find((route) => route.path === "/records").module, "records");
  assert.equal(ROUTES.find((route) => route.path === "/inventory").module, "inventory");
  assert.equal(ROUTES.find((route) => route.path === "/pr-management").module, "pr-management");
  assert.equal(ROUTES.find((route) => route.path === "/analysis").module, "analysis");
  assert.equal(ROUTES.find((route) => route.path === "/expenses").module, "expenses");
  assert.equal(ROUTES.find((route) => route.path === "/audit").module, "audit");
  assert.equal(ROUTES.find((route) => route.path === "/settings").module, "settings");
  assert.equal(normalizeRoutePath("#/billing"), "/billing");
  assert.equal(normalizeRoutePath("inventory"), "/inventory");
  assert.equal(normalizeRoutePath("/unknown"), "/dashboard");
  assert.equal(routeFromLocation({ hash: "#/settings" }), "/settings");
  assert.equal(shouldMountReact({ search: "", hash: "" }), true);
  assert.equal(shouldMountReact({ search: "", hash: "#/billing" }), true);
  assert.equal(shouldMountReact({ search: "?react=1", hash: "" }), true);
  assert.equal(shouldMountReact({ search: "?legacy=1", hash: "" }), false);
});

test("React renderer files and bundle are present", () => {
  const requiredFiles = [
    "src/renderer/index.jsx",
    "src/renderer/App.jsx",
    "src/renderer/routing.js",
    "src/renderer/dashboard/ReactDashboardModule.js",
    "src/renderer/billing/ReactBillingModule.js",
    "src/renderer/clinical-services/ReactClinicalServicesModule.js",
    "src/renderer/records/ReactRecordsModule.js",
    "src/renderer/inventory/ReactInventoryModule.js",
    "src/renderer/pr-management/ReactPRManagementModule.js",
    "src/renderer/analysis/ReactAnalysisModule.js",
    "src/renderer/expenses/ReactExpensesModule.js",
    "src/renderer/audit/ReactAuditModule.js",
    "src/renderer/settings/ReactSettingsModule.js",
    "dist/renderer/react-renderer.js"
  ];

  requiredFiles.forEach((relativePath) => {
    assert.equal(fs.existsSync(path.join(repoRoot, relativePath)), true, `${relativePath} should exist`);
  });

  const bundle = fs.readFileSync(path.join(repoRoot, "dist/renderer/react-renderer.js"), "utf8");
  assert.match(bundle, /SilhouetteReactFoundation/);
  assert.match(bundle, /Production React shell/);
  assert.match(bundle, /Welcome Back/);
  assert.match(bundle, /Create Account/);
  assert.match(bundle, /Welcome,/);
});

test("React production auth gate preserves legacy credential comparison and sign-up shape", () => {
  const { authenticateUser, prepareSignupData } = require("../../src/renderer/App.jsx");
  const users = [
    { username: "Admin", password: "Secret", fullName: "Administrator", role: "Admin" },
    { username: "staff", password: "pass123", fullName: "Staff User", role: "Staff" }
  ];

  assert.deepEqual(authenticateUser(users, "", "pass").success, false);
  assert.deepEqual(authenticateUser(users, "admin", "secret"), {
    success: true,
    user: { username: "Admin", role: "Admin", fullName: "Administrator" }
  });
  assert.deepEqual(authenticateUser(users, "STAFF", "PASS123"), {
    success: true,
    user: { username: "staff", role: "Staff", fullName: "Staff User" }
  });
  assert.equal(authenticateUser(users, "staff", "wrong").success, false);

  const signup = prepareSignupData({ users, auditLog: [] }, {
    fullName: "New Clinician",
    username: "new.staff",
    password: "secret1",
    confirmPassword: "secret1",
    role: "Staff"
  }, new Date("2026-05-26T08:00:00.000Z"));
  assert.equal(signup.ok, true);
  assert.equal(signup.user.fullName, "New Clinician");
  assert.equal(signup.data.users.length, 3);
  assert.equal(signup.data.auditLog[0].action, "CREATE_STAFF");
  assert.equal(prepareSignupData({ users }, {
    fullName: "Mismatch",
    username: "mismatch",
    password: "secret1",
    confirmPassword: "secret2",
    role: "Staff"
  }).ok, false);
});

test("Billing module mounts under React renderer primitives", () => {
  const { BillingModule } = require("../../src/renderer/billing/ReactBillingModule");
  const html = renderToString(React.createElement(BillingModule, {
    currentUser: { fullName: "Test Staff", role: "Staff" },
    initialData: {
      users: [],
      prList: [],
      inventory: [],
      drafts: [],
      orders: [],
      auditLog: [],
      companyProfile: { name: "Silhouette Diagnostic Consultants" }
    }
  }));

  assert.match(html, /Patient Billing/);
  assert.match(html, /Patient Details/);
});

test("index.html wires React additively and keeps legacy app wrapper", () => {
  const html = fs.readFileSync(path.join(repoRoot, "index.html"), "utf8");
  assert.match(html, /id="app-wrapper"/);
  assert.match(html, /id="app"/);
  assert.match(html, /id="react-root"/);
  assert.match(html, /dist\/renderer\/react-renderer\.js/);
});

test("preload bridge contract and storage adapter exports remain available", () => {
  const preload = fs.readFileSync(path.join(repoRoot, "preload.js"), "utf8");
  assert.match(preload, /loadData/);
  assert.match(preload, /saveData/);
  assert.match(preload, /saveDataSync/);

  const storage = require("../../storage");
  assert.equal(typeof storage.createStorage, "function");
});

test("SQLite schema, counts, financial totals, and foreign keys match certification", () => {
  const beforeHash = sha256(dbPath);

  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    assert.equal(db.pragma("user_version", { simple: true }), 1);
    assert.deepEqual(tableCounts(db), {
      users: 3,
      prList: 714,
      inventory: 345,
      orders: 3723,
      auditLog: 82510,
      drafts: 0,
      companyProfile: 1,
      orderServices: 7584
    });
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);

    const financials = db.prepare(`
      SELECT
        ROUND(SUM(total), 2) AS total,
        ROUND(SUM(amount_paid), 2) AS amountPaid,
        ROUND(SUM(balance), 2) AS balance
      FROM orders
    `).get();
    assert.equal(financials.total, 181055750);
    assert.equal(financials.amountPaid, 180480750);
    assert.equal(financials.balance, 345000);

    const schema = schemaHash(db);
    assert.equal(schema, "76de148723145d2d5496e091cc1eaa7f3d7c1fd05c06613e56693871f5b0155d");

    const deletedArchitecture = db.prepare(`
      SELECT COUNT(*) AS count
      FROM sqlite_master
      WHERE lower(sql) LIKE '%deleted_at%'
         OR lower(name) LIKE '%tombstone%'
         OR lower(name) LIKE '%soft_delete%'
    `).get();
    assert.equal(deletedArchitecture.count, 0);
  } finally {
    db.close();
  }

  assert.equal(sha256(dbPath), beforeHash);
});

test("storage adapter opens existing data without modifying logical records", () => {
  const beforeHash = sha256(dbPath);
  const storage = createStorage({ userDataPath, legacyFilePath });
  const data = storage.loadData();

  assert.equal(data.users.length, 3);
  assert.equal(data.prList.length, 714);
  assert.equal(data.inventory.length, 345);
  assert.equal(data.orders.length, 3723);
  assert.equal(data.auditLog.length, 82510);
  assert.equal(data.drafts.length, 0);
  assert.equal(data.orders.reduce((sum, order) => sum + Number(order.total || 0), 0), 181055750);
  assert.equal(sha256(dbPath), beforeHash);
});
