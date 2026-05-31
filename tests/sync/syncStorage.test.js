"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { createStorage, LOCAL_SCHEMA_VERSION } = require("../../storage");
const { CloudSyncEngine } = require("../../src/main/sync/syncEngine");

function tempStorage() {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "silhouette-sync-"));
  return createStorage({
    userDataPath,
    legacyFilePath: path.join(userDataPath, "config.json")
  });
}

function sampleData() {
  return {
    users: [{ username: "admin", password: "pass", role: "Admin", fullName: "Admin User" }],
    prList: [{ id: 1, name: "Ada PR", phone: "0801", hospital: "Clinic" }],
    inventory: [{ id: 1, name: "Full Blood Count", category: "Haematology", price: 5000 }],
    orders: [{
      id: "ORD-001",
      patientName: "Jane Patient",
      pid: "P1001",
      services: [{ name: "Full Blood Count", category: "Haematology", price: 5000 }],
      total: 5000,
      status: "PAID",
      referredBy: "Ada PR",
      referredHospital: "Clinic",
      date: new Date("2026-05-31T08:00:00.000Z"),
      time: "08:00 AM",
      staffName: "Admin User",
      paymentMethod: "cash",
      paymentStatus: "full",
      amountPaid: 5000,
      balance: 0
    }],
    auditLog: [{
      id: 1,
      timestamp: "2026-05-31T08:00:00.000Z",
      user: "Admin User",
      role: "Admin",
      action: "CREATE_ORDER",
      details: "Created billing order ORD-001"
    }],
    drafts: [],
    expenses: [{
      id: "EXP-001",
      date: "2026-05-31",
      purpose: "Generator Fuel",
      category: "Fuel",
      amount: 1000,
      note: "",
      createdBy: "Admin User",
      createdAt: "2026-05-31T08:00:00.000Z"
    }],
    companyProfile: {
      name: "Silhouette",
      address: "Abuja",
      email: "info@example.com",
      contact: "0800",
      logo: ""
    }
  };
}

test("local SQLite sync migration adds UUID metadata and queues changed records", () => {
  const storage = tempStorage();
  assert.equal(storage.saveData(sampleData()).success, true);

  const loaded = storage.loadData();
  assert.equal(loaded.orders.length, 1);
  assert.match(loaded.orders[0].syncId, /^[0-9a-f-]{36}$/i);
  assert.match(loaded.inventory[0].syncId, /^[0-9a-f-]{36}$/i);
  assert.equal(loaded.expenses.length, 1);
  assert.match(loaded.expenses[0].syncId, /^[0-9a-f-]{36}$/i);

  const status = storage.getSyncStatus();
  assert.equal(status.branchId, "BR001");
  assert.equal(status.health, "pending");
  assert.ok(status.queueSize >= 10);

  const jobs = storage.listPendingSyncJobs(20);
  const entityTypes = new Set(jobs.map((job) => job.entity_type));
  assert.equal(entityTypes.has("orders"), true);
  assert.equal(entityTypes.has("patients"), true);
  assert.equal(entityTypes.has("payments"), true);
  assert.equal(entityTypes.has("receipts"), true);
  assert.equal(entityTypes.has("expenses"), true);

  const userJob = jobs.find((job) => job.entity_type === "users");
  assert.ok(userJob);
  assert.match(userJob.payload.data.password_hash, /^sha256:/);
  assert.notEqual(userJob.payload.data.password_hash, "pass");
});

test("sync engine processes queued jobs asynchronously without cloud network dependency in tests", async () => {
  const storage = tempStorage();
  storage.saveData(sampleData());

  const synced = [];
  const gateway = {
    async checkConnectivity() {
      return { online: true, configured: true };
    },
    async syncJob(job) {
      synced.push([job.entity_type, job.action_type, job.payload.table]);
      return { success: true, syncedAt: "2026-05-31T09:00:00.000Z" };
    }
  };
  const engine = new CloudSyncEngine({
    storage,
    gateway,
    config: { enabled: true, batchSize: 50, scanBatchSize: 50, intervalMs: 30000 },
    logger: { warn() {}, error() {} }
  });

  const result = await engine.runOnce();
  assert.equal(result.online, true);
  assert.equal(result.failed, 0);
  assert.ok(synced.length >= 10);
  assert.equal(storage.getSyncStatus().queueSize, 0);
});

test("partial module saves preserve existing SQLite expenses when expenses are omitted", () => {
  const storage = tempStorage();
  const data = sampleData();
  storage.saveData(data);

  const withoutExpenses = { ...data };
  delete withoutExpenses.expenses;
  withoutExpenses.inventory = [
    ...data.inventory,
    { id: 2, name: "Liver Function Test", category: "Chemistry", price: 12000 }
  ];

  storage.saveData(withoutExpenses);
  const loaded = storage.loadData();
  assert.equal(loaded.inventory.length, 2);
  assert.equal(loaded.expenses.length, 1);
  assert.equal(loaded.expenses[0].id, "EXP-001");
});

test("local schema version is exported for migration checks", () => {
  assert.equal(LOCAL_SCHEMA_VERSION, 2);
});
