"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Database = require("better-sqlite3");

const { createStorage } = require("../../storage");

function tempStorage() {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "silhouette-billing-"));
  return createStorage({ userDataPath, legacyFilePath: path.join(userDataPath, "config.json") });
}

function seedData() {
  return {
    users: [{ username: "admin", password: "pass", role: "Admin", fullName: "Admin User" }],
    prList: [{ id: 1, name: "Ada PR", phone: "0801", hospital: "Clinic" }],
    inventory: [{ id: 1, name: "Full Blood Count", category: "Haematology", price: 5000 }],
    orders: [], auditLog: [], drafts: [], expenses: [],
    companyProfile: { name: "Silhouette", address: "Abuja", email: "info@example.com", contact: "0800", logo: "" }
  };
}

function billingPayload(id) {
  return {
    currentUser: { username: "admin", fullName: "Admin User", role: "Admin" },
    order: {
      id,
      patientName: "Targeted Patient",
      pid: "P-TARGETED",
      contact: "08030000000",
      discount: 0,
      services: [{ name: "Full Blood Count", category: "Haematology", price: 5000 }],
      total: 5000,
      status: "PAID",
      referredBy: "Ada PR",
      referredHospital: "Clinic",
      date: "2026-08-20T09:00:00.000Z",
      time: "09:00 AM",
      staffName: "Admin User",
      paymentMethod: "cash",
      paymentStatus: "full",
      amountPaid: 5000,
      balance: 0
    }
  };
}

test("targeted billing commits only its rows and rejects duplicate or rolled-back writes", () => {
  const storage = tempStorage();
  try {
    assert.equal(storage.saveData(seedData()).success, true);
    const before = storage.loadData();
    const startedAt = Date.now();
    const created = storage.createBilling(billingPayload("BILL-TARGETED-1"));
    const durationMs = Date.now() - startedAt;
    assert.equal(created.success, true);
    assert.equal(created.orderId, "BILL-TARGETED-1");
    assert.ok(created.savedAt);
    assert.ok(durationMs < 1000, `targeted local commit took ${durationMs}ms`);

    const after = storage.loadData();
    assert.equal(after.users.length, before.users.length);
    assert.equal(after.prList.length, before.prList.length);
    assert.equal(after.inventory.length, before.inventory.length);
    assert.equal(after.orders.length, 1);
    assert.equal(after.orders[0].services.length, 1);
    assert.equal(after.auditLog.some((row) => row.action === "CREATE_BILLING"), true);

    const duplicate = storage.createBilling(billingPayload("BILL-TARGETED-1"));
    assert.equal(duplicate.success, false);
    assert.match(duplicate.error, /already been saved/i);
    assert.equal(storage.loadData().orders.length, 1);

    const triggerDb = new Database(storage.getDatabasePath());
    try {
      triggerDb.exec("CREATE TRIGGER force_billing_service_failure BEFORE INSERT ON order_services WHEN NEW.order_id = 'BILL-ROLLBACK-1' BEGIN SELECT RAISE(ABORT, 'forced billing transaction failure'); END;");
    } finally {
      triggerDb.close();
    }
    const failed = storage.createBilling(billingPayload("BILL-ROLLBACK-1"));
    assert.equal(failed.success, false);
    assert.match(failed.error, /forced billing transaction failure/i);
    const rolledBack = storage.loadData();
    assert.equal(rolledBack.orders.some((row) => row.id === "BILL-ROLLBACK-1"), false);
    assert.equal(rolledBack.auditLog.some((row) => /BILL-ROLLBACK-1/.test(row.details)), false);

    const unsafe = storage.saveData({ startupOnly: true, users: [] });
    assert.deepEqual(unsafe, { success: false, skipped: true, reason: "partial-payload-protection" });
  } finally {
    storage.closeDb();
  }
});
