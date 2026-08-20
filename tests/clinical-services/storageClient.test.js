"use strict";

const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const { createClinicalSpecialist, ensureClinicalDataShape } = require("../../src/renderer/clinical-services/clinicalLogic");
const {
  deleteClinicalBillingRecord,
  loadClinicalServicesData,
  mutateClinicalServices,
  _private
} = require("../../src/renderer/clinical-services/storageClient");

function installLocalStorage() {
  const store = new Map();
  global.window = {
    localStorage: {
      getItem(key) {
        return store.has(key) ? store.get(key) : null;
      },
      setItem(key, value) {
        store.set(key, String(value));
      },
      removeItem(key) {
        store.delete(key);
      },
      clear() {
        store.clear();
      }
    }
  };
  return store;
}

afterEach(() => {
  delete global.window;
});

test("Clinical Services sends one targeted mutation and never a full module snapshot", async () => {
  installLocalStorage();
  let sent = null;
  const electronAPI = {
    mutateClinicalServices: async (payload) => { sent = payload; return { success: true }; },
    saveData: () => { throw new Error("generic save must not be called"); }
  };
  await mutateClinicalServices("create-specialist", { specialist: { id: "dr-persist", name: "Dr. Persist", status: "Active" } }, electronAPI);
  assert.equal(sent.operation, "create-specialist");
  assert.equal(sent.specialist.name, "Dr. Persist");
  assert.equal(Object.hasOwn(sent, "records"), false);
});

test("loading Clinical Services treats SQLite module data as authoritative and does not repair-save local cache", async () => {
  installLocalStorage();
  const created = createClinicalSpecialist(ensureClinicalDataShape({}), { name: "Dr. Refresh" });
  window.localStorage.setItem(_private.LOCAL_STORAGE_KEY, JSON.stringify(created.data));
  const electronAPI = {
    loadModuleData: async () => ensureClinicalDataShape({}),
    saveData: () => { throw new Error("generic repair must not run"); }
  };

  const loaded = await loadClinicalServicesData(electronAPI);

  assert.equal(loaded.specialists.some((specialist) => specialist.name === "Dr. Refresh"), false);
});

test("Clinical Services merge keeps deleted billing records from reappearing", async () => {
  installLocalStorage();
  const remote = ensureClinicalDataShape({ records: [{ id: "rec-1", specialistId: "dr-ngabae", patientName: "Old Record" }] });
  const local = ensureClinicalDataShape({ deletedRecordIds: ["rec-1"], records: [], auditLog: [{ id: "audit-1", timestamp: "2026-07-04T10:00:00.000Z", billingId: "rec-1" }] });

  const merged = _private.mergeClinicalServicesData(remote, local);

  assert.equal(merged.records.some((record) => record.id === "rec-1"), false);
  assert.equal(merged.deletedRecordIds.includes("rec-1"), true);
  assert.equal(merged.auditLog.some((entry) => entry.billingId === "rec-1"), true);
});

test("deleteClinicalBillingRecord commits one targeted delete with its audit entry", async () => {
  installLocalStorage();
  const data = ensureClinicalDataShape({ records: [{ id: "rec-2", specialistId: "dr-ngabae", specialistName: "Dr. Ngabae", patientName: "Delete Me", total: 10000, doctorCommission: 2500, companyProfit: 7500, receiptNumber: "CS-1", services: [{ name: "ECG", price: 10000 }] }] });
  let savedPayload = null;
  const electronAPI = {
    mutateClinicalServices: async (payload) => {
      savedPayload = payload;
      return { success: true };
    }
  };

  const result = await deleteClinicalBillingRecord("rec-2", { data, currentUser: { fullName: "Admin User", role: "Admin" }, electronAPI });

  assert.equal(result.success, true);
  assert.equal(result.data.records.length, 0);
  assert.equal(savedPayload.operation, "delete-record");
  assert.equal(savedPayload.id, "rec-2");
  assert.equal(savedPayload.auditEntry.reason, "Deleted Clinical Service Billing");
});
