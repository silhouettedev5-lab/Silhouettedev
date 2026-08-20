"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStorage } = require("../../storage");

test("Clinical Services mutations touch only their target rows and roll back on a failed delete audit", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "silhouette-clinical-"));
  const storage = createStorage({ userDataPath: root, legacyFilePath: path.join(root, "config.json") });
  try {
    assert.equal(storage.saveData({
      users: [{ username: "admin", password: "pass", role: "Admin", fullName: "Admin" }], prList: [], inventory: [{ id: 1, name: "Unrelated test", category: "Lab", price: 200 }],
      orders: [], auditLog: [], drafts: [], expenses: [],
      companyProfile: { name: "Silhouette", address: "A", email: "a@b", contact: "1", logo: "" }
    }).success, true);

    const specialist = { id: "dr-targeted", name: "Dr. Targeted", status: "Active", services: [] };
    assert.equal(storage.mutateClinicalServices({ operation: "create-specialist", specialist }).success, true);
    const draft = { id: "dr-targeted-pid-1", specialistId: specialist.id, patientName: "Draft Patient", pid: "PID-1", billingStep: 2, lastSaved: "2026-08-20T00:00:00.000Z" };
    assert.equal(storage.mutateClinicalServices({ operation: "upsert-draft", draft }).success, true);
    const record = { id: "clinical-record-1", specialistId: specialist.id, patientName: "Saved Patient", pid: "PID-1", date: "2026-08-20", time: "10:00", receiptNumber: "CS-1", total: 1000 };
    assert.equal(storage.mutateClinicalServices({ operation: "create-record", record, removeDraftPid: "PID-1" }).success, true);
    let clinical = storage.loadModuleData("clinical-services");
    assert.equal(clinical.records.length, 1);
    assert.equal(clinical.drafts.length, 0);
    assert.equal(storage.loadData().inventory.some((row) => row.id === 1), true);

    const circularAudit = { id: "bad-audit" }; circularAudit.self = circularAudit;
    const failed = storage.mutateClinicalServices({ operation: "delete-record", id: record.id, record: { id: record.id }, auditEntry: circularAudit });
    assert.equal(failed.success, false);
    clinical = storage.loadModuleData("clinical-services");
    assert.equal(clinical.records.some((row) => row.id === record.id), true, "failed transaction must retain the record");
    assert.equal(storage.loadData().inventory.some((row) => row.id === 1), true, "unrelated inventory must remain untouched");

    const deleted = storage.mutateClinicalServices({ operation: "delete-record", id: record.id, record: { id: record.id }, auditEntry: { id: "clinical-delete-1", action: "DELETE_CLINICAL_BILLING_RECORD" } });
    assert.equal(deleted.success, true);
    clinical = storage.loadModuleData("clinical-services");
    assert.equal(clinical.records.length, 0);
    assert.equal(clinical.auditLog.some((entry) => entry.id === "clinical-delete-1"), true);
  } finally {
    storage.closeDb();
  }
});
