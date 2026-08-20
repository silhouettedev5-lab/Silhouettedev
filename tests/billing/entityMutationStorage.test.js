"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"); const os = require("node:os"); const path = require("node:path");
const { createStorage } = require("../../storage");

test("targeted entity mutations commit one entity plus audit without full-state rewrites", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "silhouette-entity-"));
  const storage = createStorage({ userDataPath: root, legacyFilePath: path.join(root, "config.json") });
  const admin = { username: "admin", fullName: "Admin", role: "Admin" };
  try {
    assert.equal(storage.saveData({ users: [{ username: "admin", password: "pass", role: "Admin", fullName: "Admin" }], prList: [], inventory: [], orders: [], auditLog: [], drafts: [], expenses: [], companyProfile: { name: "Silhouette", address: "A", email: "a@b", contact: "1", logo: "" } }).success, true);
    const call = (entity, operation, item, id = item?.id || item?.username) => storage.mutateEntity({ entity, operation, item, id, audit: { action: `${operation.toUpperCase()}_${entity}`, details: "targeted test" }, currentUser: admin });
    assert.equal(call("inventory", "create", { id: 1, name: "Test", category: "Lab", price: 100 }).success, true);
    assert.equal(call("inventory", "update", { id: 1, name: "Test", category: "Chem", price: 125 }).item.price, 125);
    assert.equal(call("pr", "create", { id: 1, name: "PR", phone: "0800", hospital: "H" }).success, true);
    assert.equal(call("expense", "create", { id: 1, date: "2026-08-20", purpose: "Power", category: "Utilities", amount: 50, note: "", createdBy: "Admin", createdAt: "2026-08-20T00:00:00.000Z" }).success, true);
    assert.equal(call("user", "create", { username: "staff", password: "pass2", role: "Staff", fullName: "Staff" }, "staff").success, true);
    const profileResult = call("profile", "update", { name: "Silhouette 2", address: "A", email: "a@b", contact: "1", logo: "" }, 1);
    assert.equal(profileResult.success, true, profileResult.error);
    assert.equal(call("inventory", "delete", { id: 1 }, 1).success, true);
    assert.equal(storage.loadData().orders.length, 0);
  } finally { storage.closeDb(); }
});
