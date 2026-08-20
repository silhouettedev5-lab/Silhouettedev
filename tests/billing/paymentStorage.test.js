"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Database = require("better-sqlite3");

const { createStorage } = require("../../storage");

function tempStorage() {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "silhouette-payment-"));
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
      patientName: "Payment Patient",
      pid: `P-${id}`,
      contact: "08030000000",
      discount: 0,
      services: [{ name: "Full Blood Count", category: "Haematology", price: 5000 }],
      total: 5000,
      status: "PENDING",
      referredBy: "Ada PR",
      referredHospital: "Clinic",
      date: "2026-08-20T09:00:00.000Z",
      time: "09:00 AM",
      staffName: "Admin User",
      paymentMethod: "cash",
      paymentStatus: "installment",
      amountPaid: 1000,
      balance: 4000
    }
  };
}

function payment(amountPaid, balance, patch = {}) {
  return {
    status: amountPaid >= 5000 ? "PAID" : "PENDING",
    paymentMethod: "cash",
    paymentStatus: amountPaid >= 5000 ? "full" : "installment",
    amountPaid,
    balance,
    splitPayments: null,
    ...patch
  };
}

test("targeted payment updates commit atomically, are idempotent, and roll back on failure", () => {
  const storage = tempStorage();
  try {
    assert.equal(storage.saveData(seedData()).success, true);
    assert.equal(storage.createBilling(billingPayload("PAYMENT-TARGETED-1")).success, true);
    const user = { username: "admin", fullName: "Admin User", role: "Admin" };
    const before = storage.loadData();
    const countQueueRows = () => {
      const db = new Database(storage.getDatabasePath(), { readonly: true });
      try { return Number(db.prepare("SELECT COUNT(*) AS count FROM sync_queue").get().count); }
      finally { db.close(); }
    };
    const queueBeforePartial = countQueueRows();
    const partialPayloadBytes = Buffer.byteLength(JSON.stringify({
      id: "PAYMENT-TARGETED-1",
      payment: payment(3000, 2000),
      audit: { action: "UPDATE_PAYMENT", details: "Applied partial payment." },
      currentUser: user
    }));

    const partialStartedAt = Date.now();
    const partial = storage.updatePayment({
      id: "PAYMENT-TARGETED-1",
      payment: payment(3000, 2000),
      audit: { action: "UPDATE_PAYMENT", details: "Applied partial payment." },
      currentUser: user
    });
    const partialDurationMs = Date.now() - partialStartedAt;
    assert.equal(partial.success, true);
    assert.equal(partial.unchanged, false);
    assert.ok(partialDurationMs < 1000, `targeted partial payment took ${partialDurationMs}ms`);
    assert.deepEqual(Object.keys(partial.payment).sort(), ["amountPaid", "balance", "id", "paymentMethod", "paymentStatus", "splitPayments", "status"]);
    assert.equal(partial.payment.amountPaid, 3000);
    assert.equal(partial.payment.balance, 2000);
    assert.equal(partial.payment.paymentStatus, "installment");
    const partialQueueDelta = countQueueRows() - queueBeforePartial;

    const fullStartedAt = Date.now();
    const full = storage.updatePayment({
      id: "PAYMENT-TARGETED-1",
      payment: payment(5000, 0),
      audit: { action: "UPDATE_PAYMENT", details: "Marked order fully paid." },
      currentUser: user
    });
    const fullDurationMs = Date.now() - fullStartedAt;
    assert.equal(full.success, true);
    assert.equal(full.payment.status, "PAID");
    assert.equal(full.payment.paymentStatus, "full");
    assert.equal(full.payment.amountPaid, 5000);
    assert.equal(full.payment.balance, 0);
    assert.ok(fullDurationMs < 1000, `targeted full payment took ${fullDurationMs}ms`);
    console.log(`[PAYMENT TEST] payload=${partialPayloadBytes}B partialTransaction=${partialDurationMs}ms fullTransaction=${fullDurationMs}ms queueEvents=${partialQueueDelta}`);

    const auditBeforeDuplicate = storage.loadData().auditLog.length;
    const duplicate = storage.updatePayment({
      id: "PAYMENT-TARGETED-1",
      payment: payment(5000, 0),
      audit: { action: "UPDATE_PAYMENT", details: "This duplicate must not add an audit row." },
      currentUser: user
    });
    assert.equal(duplicate.success, true);
    assert.equal(duplicate.unchanged, true);
    assert.equal(storage.loadData().auditLog.length, auditBeforeDuplicate);

    const after = storage.loadData();
    assert.equal(after.users.length, before.users.length);
    assert.equal(after.prList.length, before.prList.length);
    assert.equal(after.inventory.length, before.inventory.length);
    assert.equal(after.orders.length, 1);

    assert.equal(storage.createBilling(billingPayload("PAYMENT-ROLLBACK-1")).success, true);
    const triggerDb = new Database(storage.getDatabasePath());
    try {
      triggerDb.exec("CREATE TRIGGER force_payment_failure BEFORE UPDATE ON orders WHEN NEW.id = 'PAYMENT-ROLLBACK-1' BEGIN SELECT RAISE(ABORT, 'forced payment transaction failure'); END;");
    } finally {
      triggerDb.close();
    }
    const snapshotBeforeFailure = storage.loadData();
    const failed = storage.updatePayment({
      id: "PAYMENT-ROLLBACK-1",
      payment: payment(5000, 0),
      audit: { action: "UPDATE_PAYMENT", details: "This audit must roll back." },
      currentUser: user
    });
    assert.equal(failed.success, false);
    assert.match(failed.error, /forced payment transaction failure/i);
    const snapshotAfterFailure = storage.loadData();
    const beforeFailureOrder = snapshotBeforeFailure.orders.find((row) => row.id === "PAYMENT-ROLLBACK-1");
    const afterFailureOrder = snapshotAfterFailure.orders.find((row) => row.id === "PAYMENT-ROLLBACK-1");
    assert.equal(afterFailureOrder.amountPaid, beforeFailureOrder.amountPaid);
    assert.equal(afterFailureOrder.balance, beforeFailureOrder.balance);
    assert.equal(snapshotAfterFailure.auditLog.length, snapshotBeforeFailure.auditLog.length);
  } finally {
    storage.closeDb();
  }
});
