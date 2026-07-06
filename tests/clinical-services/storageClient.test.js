"use strict";

const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const { createClinicalSpecialist, ensureClinicalDataShape } = require("../../src/renderer/clinical-services/clinicalLogic");
const {
  deleteClinicalBillingRecord,
  loadClinicalServicesData,
  saveClinicalServicesData,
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

test("saving Clinical Services writes a local refresh backup before Electron save resolves", async () => {
  installLocalStorage();
  const created = createClinicalSpecialist(ensureClinicalDataShape({}), { name: "Dr. Persist" });
  let resolveSave;
  const electronAPI = {
    saveData: () => new Promise((resolve) => {
      resolveSave = resolve;
    })
  };

  const savePromise = saveClinicalServicesData(created.data, electronAPI);
  const localSnapshot = JSON.parse(window.localStorage.getItem(_private.LOCAL_STORAGE_KEY));

  assert.equal(localSnapshot.specialists.some((specialist) => specialist.name === "Dr. Persist"), true);
  resolveSave({ success: true });
  assert.deepEqual(await savePromise, { success: true });
});

test("loading Clinical Services restores locally backed up specialists when Electron data is stale", async () => {
  installLocalStorage();
  const created = createClinicalSpecialist(ensureClinicalDataShape({}), { name: "Dr. Refresh" });
  window.localStorage.setItem(_private.LOCAL_STORAGE_KEY, JSON.stringify(created.data));
  let repairedPayload = null;
  const electronAPI = {
    loadModuleData: async () => ensureClinicalDataShape({}),
    saveData: async (payload) => {
      repairedPayload = payload;
      return { success: true };
    }
  };

  const loaded = await loadClinicalServicesData(electronAPI);

  assert.equal(loaded.specialists.some((specialist) => specialist.name === "Dr. Refresh"), true);
  assert.ok(repairedPayload);
  assert.equal(repairedPayload.specialists.some((specialist) => specialist.name === "Dr. Refresh"), true);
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

test("deleteClinicalBillingRecord saves and reloads Clinical Services data", async () => {
  installLocalStorage();
  const data = ensureClinicalDataShape({ records: [{ id: "rec-2", specialistId: "dr-ngabae", specialistName: "Dr. Ngabae", patientName: "Delete Me", total: 10000, doctorCommission: 2500, companyProfit: 7500, receiptNumber: "CS-1", services: [{ name: "ECG", price: 10000 }] }] });
  let savedPayload = null;
  const electronAPI = {
    loadModuleData: async () => savedPayload || data,
    saveData: async (payload) => {
      savedPayload = payload;
      return { success: true };
    }
  };

  const result = await deleteClinicalBillingRecord("rec-2", { data, currentUser: { fullName: "Admin User", role: "Admin" }, electronAPI });

  assert.equal(result.success, true);
  assert.equal(result.data.records.length, 0);
  assert.equal(savedPayload.deletedRecordIds.includes("rec-2"), true);
  assert.equal(savedPayload.auditLog[0].reason, "Deleted Clinical Service Billing");
});