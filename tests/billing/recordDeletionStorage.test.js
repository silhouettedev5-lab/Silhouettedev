"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const Database = require("better-sqlite3");

const { createStorage } = require("../../storage");

function tempStorage() {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "silhouette-delete-"));
  return createStorage({ userDataPath, legacyFilePath: path.join(userDataPath, "config.json") });
}

function seedData() {
  return {
    users: [{ username: "admin", password: "pass", role: "Admin", fullName: "Admin User" }],
    prList: [{ id: 1, name: "PR", phone: "0801", hospital: "Clinic" }],
    inventory: [
      { id: 1, name: "Service A", category: "Lab", price: 3000 },
      { id: 2, name: "Service B", category: "Lab", price: 2000 }
    ],
    orders: [], auditLog: [], drafts: [], expenses: [],
    companyProfile: { name: "Silhouette", address: "Abuja", email: "info@example.com", contact: "0800", logo: "" }
  };
}

function billingPayload(id, pid, services) {
  const total = services.reduce((sum, service) => sum + service.price, 0);
  return {
    currentUser: { username: "admin", fullName: "Admin User", role: "Admin" },
    order: {
      id,
      patientName: "Disposable Test Patient",
      pid,
      contact: "08030000000",
      discount: 0,
      services,
      total,
      status: "PAID",
      referredBy: "PR",
      referredHospital: "Clinic",
      date: "2026-08-20T09:00:00.000Z",
      time: "09:00 AM",
      staffName: "Admin User",
      paymentMethod: "cash",
      paymentStatus: "full",
      amountPaid: total,
      balance: 0
    }
  };
}

function counts(storage) {
  const db = new Database(storage.getDatabasePath(), { readonly: true });
  try {
    return Object.fromEntries(["patients", "orders", "order_services", "audit_logs", "sync_queue"].map((table) => [
      table,
      Number(db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count)
    ]));
  } finally {
    db.close();
  }
}

function orderMetadata(storage, id) {
  const db = new Database(storage.getDatabasePath(), { readonly: true });
  try {
    const order = db.prepare("SELECT order_pk, uuid, patient_id FROM orders WHERE id = ?").get(id);
    const services = db.prepare("SELECT uuid FROM order_services WHERE order_pk = ? ORDER BY line_index").all(order.order_pk);
    return { ...order, serviceIds: services.map((row) => row.uuid) };
  } finally {
    db.close();
  }
}

function queueDeletes(storage, ids) {
  const db = new Database(storage.getDatabasePath(), { readonly: true });
  try {
    return db.prepare(`
      SELECT entity_type, entity_id, action_type
      FROM sync_queue
      WHERE entity_id IN (${ids.map(() => "?").join(", ")})
      ORDER BY entity_type, entity_id
    `).all(...ids);
  } finally {
    db.close();
  }
}

function stableUuid(namespace, key) {
  const hash = crypto.createHash("sha256").update(`${namespace}:${key}`).digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

test("targeted record deletion removes one order and its services atomically", () => {
  const storage = tempStorage();
  try {
    assert.equal(storage.saveData(seedData()).success, true);
    const services = [{ name: "Service A", category: "Lab", price: 3000 }, { name: "Service B", category: "Lab", price: 2000 }];
    assert.equal(storage.createBilling(billingPayload("DELETE-TARGET", "P-SHARED", services)).success, true);
    assert.equal(storage.createBilling(billingPayload("DELETE-SAME-PATIENT", "P-SHARED", services)).success, true);
    assert.equal(storage.createBilling(billingPayload("DELETE-UNRELATED", "P-OTHER", services)).success, true);
    const admin = { username: "admin", fullName: "Admin User", role: "Admin" };
    const target = orderMetadata(storage, "DELETE-TARGET");
    const before = counts(storage);
    const permissionDenied = storage.deleteRecordOrder({
      id: "DELETE-TARGET",
      audit: { action: "DELETE_RECORD", details: "Deleted patient record id=DELETE-TARGET." },
      currentUser: { username: "viewer", role: "Viewer" }
    });
    assert.deepEqual(permissionDenied, { success: false, code: "permission-denied", error: "Only admins and staff can delete patient records." });
    assert.deepEqual(counts(storage), before);

    const payload = {
      id: "DELETE-TARGET",
      audit: { action: "DELETE_RECORD", details: "Deleted patient record id=DELETE-TARGET." },
      currentUser: admin
    };
    const payloadBytes = Buffer.byteLength(JSON.stringify(payload));
    const startedAt = Date.now();
    const deleted = storage.deleteRecordOrder(payload);
    const durationMs = Date.now() - startedAt;
    assert.equal(deleted.success, true);
    assert.deepEqual(Object.keys(deleted.deleted).sort(), ["id", "serviceCount", "syncId"]);
    assert.equal(deleted.deleted.id, "DELETE-TARGET");
    assert.equal(deleted.deleted.serviceCount, 2);
    assert.ok(durationMs < 1000, `targeted delete took ${durationMs}ms`);

    const after = counts(storage);
    assert.equal(after.orders, before.orders - 1);
    assert.equal(after.order_services, before.order_services - target.serviceIds.length);
    assert.equal(after.patients, before.patients);
    assert.equal(after.audit_logs, before.audit_logs + 1);
    const remaining = storage.loadData().orders.map((row) => row.id);
    assert.equal(remaining.includes("DELETE-SAME-PATIENT"), true);
    assert.equal(remaining.includes("DELETE-UNRELATED"), true);
    assert.equal(remaining.includes("DELETE-TARGET"), false);
    const auditRows = storage.loadData().auditLog.filter((row) => row.action === "DELETE_RECORD");
    assert.equal(auditRows.length, 1);
    assert.match(auditRows[0].details, /^Deleted patient record id=DELETE-TARGET\.$/);
    const derivedPaymentId = stableUuid("payment", target.uuid);
    const derivedReceiptId = stableUuid("receipt", target.uuid);
    const deletionEvents = queueDeletes(storage, [target.uuid, ...target.serviceIds, derivedPaymentId, derivedReceiptId]);
    assert.equal(deletionEvents.every((row) => row.action_type === "DELETE"), true);
    assert.deepEqual(new Set(deletionEvents.map((row) => row.entity_type)), new Set(["orders", "order_services", "payments", "receipts"]));
    console.log(`[DELETE TEST] payload=${payloadBytes}B transaction=${durationMs}ms services=${target.serviceIds.length} deleteEvents=${deletionEvents.length}`);

    const duplicate = storage.deleteRecordOrder(payload);
    assert.equal(duplicate.success, false);
    assert.equal(duplicate.code, "not-found");
    assert.equal(counts(storage).audit_logs, after.audit_logs);
  } finally {
    storage.closeDb();
  }
});

test("record deletion rolls back service and order delete failures", () => {
  const storage = tempStorage();
  try {
    assert.equal(storage.saveData(seedData()).success, true);
    const service = [{ name: "Service A", category: "Lab", price: 3000 }];
    assert.equal(storage.createBilling(billingPayload("DELETE-SERVICE-FAIL", "P-SERVICE", service)).success, true);
    assert.equal(storage.createBilling(billingPayload("DELETE-ORDER-FAIL", "P-ORDER", service)).success, true);
    const admin = { username: "admin", fullName: "Admin User", role: "Admin" };
    const db = new Database(storage.getDatabasePath());
    try {
      db.exec("CREATE TRIGGER force_service_delete_failure BEFORE DELETE ON order_services WHEN OLD.order_id = 'DELETE-SERVICE-FAIL' BEGIN SELECT RAISE(ABORT, 'forced service delete failure'); END;");
      db.exec("CREATE TRIGGER force_order_delete_failure BEFORE DELETE ON orders WHEN OLD.id = 'DELETE-ORDER-FAIL' BEGIN SELECT RAISE(ABORT, 'forced order delete failure'); END;");
    } finally {
      db.close();
    }
    const beforeServiceFailure = counts(storage);
    const serviceFailure = storage.deleteRecordOrder({ id: "DELETE-SERVICE-FAIL", audit: { action: "DELETE_RECORD", details: "Deleted patient record id=DELETE-SERVICE-FAIL." }, currentUser: admin });
    assert.equal(serviceFailure.success, false);
    assert.match(serviceFailure.error, /forced service delete failure/i);
    assert.deepEqual(counts(storage), beforeServiceFailure);

    const beforeOrderFailure = counts(storage);
    const orderFailure = storage.deleteRecordOrder({ id: "DELETE-ORDER-FAIL", audit: { action: "DELETE_RECORD", details: "Deleted patient record id=DELETE-ORDER-FAIL." }, currentUser: admin });
    assert.equal(orderFailure.success, false);
    assert.match(orderFailure.error, /forced order delete failure/i);
    assert.deepEqual(counts(storage), beforeOrderFailure);
  } finally {
    storage.closeDb();
  }
});
