"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Database = require("better-sqlite3");

const { createStorage } = require("../../storage");

function tempStorage() {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "silhouette-draft-"));
  return createStorage({ userDataPath, legacyFilePath: path.join(userDataPath, "config.json") });
}

function seedData() {
  return {
    users: [{ username: "admin", password: "pass", role: "Admin", fullName: "Admin User" }],
    prList: [], inventory: [], orders: [], auditLog: [], drafts: [], expenses: [],
    companyProfile: { name: "Silhouette", address: "Abuja", email: "info@example.com", contact: "0800", logo: "" }
  };
}

function draft(pid, patch = {}) {
  return {
    patientName: "Draft Patient",
    pid,
    contact: "08030000000",
    referredBy: "Not Specified",
    referringHospital: "",
    staffName: "Admin User",
    selectedServices: [{ name: "Full Blood Count", category: "Haematology", price: 5000 }],
    discount: 0,
    total: 5000,
    paymentMethod: "cash",
    amountPaid: 5000,
    balance: 0,
    paymentStatus: "full",
    splitPayments: { cash: 0, pos: 0, transfer: 0 },
    lastSaved: "2026-08-20T09:00:00.000Z",
    billingStep: 2,
    ...patch
  };
}

test("targeted draft create, update, delete, rollback, and read-only continue behavior", () => {
  const storage = tempStorage();
  try {
    assert.equal(storage.saveData(seedData()).success, true);
    const user = { username: "admin", fullName: "Admin User", role: "Admin" };

    const created = storage.upsertDraft({ draft: draft("P-DRAFT-1"), currentUser: user });
    assert.equal(created.success, true);
    assert.equal(created.created, true);
    assert.match(created.draft.syncId, /^[0-9a-f-]{36}$/i);
    assert.equal(storage.loadModuleData("drafts").drafts.length, 1);

    const updated = storage.upsertDraft({
      draft: draft("P-DRAFT-1", {
        syncId: created.draft.syncId,
        total: 7500,
        selectedServices: [
          { name: "Full Blood Count", category: "Haematology", price: 5000 },
          { name: "Liver Function Test", category: "Chemistry", price: 2500 }
        ],
        lastSaved: "2026-08-20T09:05:00.000Z"
      }),
      currentUser: user
    });
    assert.equal(updated.success, true);
    assert.equal(updated.created, false);
    const afterUpdate = storage.loadModuleData("drafts");
    assert.equal(afterUpdate.drafts.length, 1);
    assert.equal(afterUpdate.drafts[0].total, 7500);
    assert.equal(afterUpdate.drafts[0].selectedServices.length, 2);
    assert.equal(afterUpdate.orders.length, 0);

    const auditBeforeContinue = storage.loadData().auditLog.length;
    assert.equal(storage.loadModuleData("drafts").drafts[0].syncId, updated.draft.syncId);
    assert.equal(storage.loadData().auditLog.length, auditBeforeContinue);

    const triggerDb = new Database(storage.getDatabasePath());
    try {
      triggerDb.exec("CREATE TRIGGER force_draft_insert_failure BEFORE INSERT ON drafts WHEN NEW.pid = 'P-DRAFT-ROLLBACK' BEGIN SELECT RAISE(ABORT, 'forced draft transaction failure'); END;");
    } finally {
      triggerDb.close();
    }
    const failedCreate = storage.upsertDraft({ draft: draft("P-DRAFT-ROLLBACK"), currentUser: user });
    assert.equal(failedCreate.success, false);
    assert.match(failedCreate.error, /forced draft transaction failure/i);
    assert.equal(storage.loadModuleData("drafts").drafts.some((item) => item.pid === "P-DRAFT-ROLLBACK"), false);

    const createdForDeleteFailure = storage.upsertDraft({ draft: draft("P-DRAFT-DELETE-FAIL"), currentUser: user });
    assert.equal(createdForDeleteFailure.success, true);
    const deleteTriggerDb = new Database(storage.getDatabasePath());
    try {
      deleteTriggerDb.exec("CREATE TRIGGER force_draft_delete_failure BEFORE DELETE ON drafts WHEN OLD.pid = 'P-DRAFT-DELETE-FAIL' BEGIN SELECT RAISE(ABORT, 'forced draft delete failure'); END;");
    } finally {
      deleteTriggerDb.close();
    }
    const failedDelete = storage.deleteDraft({ id: createdForDeleteFailure.draft.syncId, currentUser: user });
    assert.equal(failedDelete.success, false);
    assert.match(failedDelete.error, /forced draft delete failure/i);
    assert.equal(storage.loadModuleData("drafts").drafts.some((item) => item.syncId === createdForDeleteFailure.draft.syncId), true);

    const deleted = storage.deleteDraft({ id: updated.draft.syncId, currentUser: user });
    assert.equal(deleted.success, true);
    assert.equal(storage.loadModuleData("drafts").drafts.some((item) => item.syncId === updated.draft.syncId), false);
  } finally {
    storage.closeDb();
  }
});
