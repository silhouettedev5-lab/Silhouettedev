"use strict";

const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const { createClinicalSpecialist, ensureClinicalDataShape } = require("../../src/renderer/clinical-services/clinicalLogic");
const {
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
