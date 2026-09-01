"use strict";

// Disposable-profile verification for the Phase 7B patient-history repair.
// Compares storage.loadPatientHistory() against authoritative relational
// rows for dynamically-discovered anonymous cases. Never hardcodes or
// prints a real patient name/PID: everything is selected and labeled at
// runtime from whatever the approved disposable clone contains.
const path = require("path");
const Database = require("better-sqlite3");
const { createStorage } = require("../storage");

const userDataPath = path.resolve(process.argv[2] || "");
if (!userDataPath) throw new Error("Usage: electron scripts/verify-phase7b-patient-history.js <disposable-user-data-path>");

const db = new Database(path.join(userDataPath, "storage", "silhouette.db"), { readonly: true });
const storage = createStorage({ userDataPath, legacyFilePath: path.join(userDataPath, "config.json") });

function authoritativeVisits(whereSql, params) {
  const rows = db.prepare(`SELECT * FROM orders ${whereSql} ORDER BY date DESC, time DESC, record_order DESC`).all(...params);
  return rows.map((row) => {
    const services = db.prepare("SELECT name, category, price FROM order_services WHERE order_pk = ? ORDER BY line_index").all(row.order_pk);
    return {
      id: row.id,
      staffName: row.staff_name,
      paymentStatus: row.payment_status,
      amountPaid: Number(row.amount_paid || 0),
      balance: Number(row.balance || 0),
      total: Number(row.total || 0),
      services: services.map((s) => ({ name: s.name, category: s.category, price: Number(s.price || 0) }))
    };
  });
}

function visitsMatch(expected, actual) {
  if (expected.length !== actual.length) return false;
  return expected.every((exp, index) => {
    const act = actual[index];
    if (!act) return false;
    if (act.id !== exp.id) return false;
    if (act.staffName !== exp.staffName) return false;
    if (act.paymentStatus !== exp.paymentStatus) return false;
    if (Number(act.amountPaid) !== exp.amountPaid) return false;
    if (Number(act.balance) !== exp.balance) return false;
    if (Number(act.total) !== exp.total) return false;
    const actServices = (act.services || []).map((s) => ({ name: s.name, category: s.category, price: Number(s.price || 0) }));
    if (actServices.length !== exp.services.length) return false;
    return exp.services.every((s, i) => actServices[i] && actServices[i].name === s.name && actServices[i].category === s.category && actServices[i].price === s.price);
  });
}

const cases = [];

// Case: pid with exactly 1 visit.
const singleVisitPid = db.prepare(`
  SELECT pid FROM orders WHERE pid IS NOT NULL AND pid <> ''
  GROUP BY pid HAVING COUNT(*) = 1 LIMIT 1
`).get();
if (singleVisitPid) cases.push({ label: "single-visit-pid", identity: { pid: singleVisitPid.pid } });

// Case: pid with 2+ visits (multi-visit).
const multiVisitPid = db.prepare(`
  SELECT pid FROM orders WHERE pid IS NOT NULL AND pid <> ''
  GROUP BY pid HAVING COUNT(*) >= 2 ORDER BY COUNT(*) DESC LIMIT 1
`).get();
if (multiVisitPid) cases.push({ label: "multi-visit-pid", identity: { pid: multiVisitPid.pid } });

// Case: oldest dated order's pid (older historical record).
const oldest = db.prepare(`SELECT pid FROM orders WHERE pid IS NOT NULL AND pid <> '' ORDER BY date ASC LIMIT 1`).get();
if (oldest) cases.push({ label: "oldest-historical-pid", identity: { pid: oldest.pid } });

// Case: most recent order's pid.
const newest = db.prepare(`SELECT pid FROM orders WHERE pid IS NOT NULL AND pid <> '' ORDER BY date DESC LIMIT 1`).get();
if (newest) cases.push({ label: "most-recent-pid", identity: { pid: newest.pid } });

// Case: lookup by patients.id (patientSyncId) only, no pid supplied, for a
// patient with a resolvable patient_id link.
const byPatientId = db.prepare(`SELECT id FROM patients LIMIT 1`).get();
if (byPatientId) cases.push({ label: "patient-sync-id-only", identity: { patientSyncId: byPatientId.id } });

// Case: lookup by patientName only (no pid/patientSyncId), simulating a
// legacy record that only carries a name.
const byName = db.prepare(`SELECT patient_name FROM orders WHERE patient_name IS NOT NULL AND patient_name <> '' LIMIT 1`).get();
if (byName) cases.push({ label: "name-only-fallback", identity: { patientName: byName.patient_name } });

// Case: unknown identity - must return an empty, well-formed result, not throw.
cases.push({ label: "unknown-identity", identity: { pid: "___NO_SUCH_PID___" } });

const results = cases.map((testCase) => {
  const actual = storage.loadPatientHistory(testCase.identity, { limit: 100 });
  let whereSql;
  let params;
  if (testCase.identity.patientSyncId) { whereSql = "WHERE patient_id = ? OR pid IN (SELECT pid FROM patients WHERE id = ?)"; params = [testCase.identity.patientSyncId, testCase.identity.patientSyncId]; }
  else if (testCase.identity.pid) { whereSql = "WHERE pid = ? OR patient_id IN (SELECT id FROM patients WHERE pid = ?)"; params = [testCase.identity.pid, testCase.identity.pid]; }
  else if (testCase.identity.patientName) { whereSql = "WHERE patient_name = ?"; params = [testCase.identity.patientName]; }
  else { whereSql = "WHERE 0"; params = []; }
  const expected = testCase.label === "unknown-identity" ? [] : authoritativeVisits(whereSql, params);
  const pass = testCase.label === "unknown-identity"
    ? (actual.visits.length === 0 && actual.visitCount === 0)
    : visitsMatch(expected, actual.visits.slice(0, expected.length));
  return {
    label: testCase.label,
    expectedVisitCount: expected.length,
    actualVisitCount: actual.visits.length,
    actualVisitTotal: actual.visitCount,
    servicesAndFieldsMatch: pass,
    pass
  };
});

console.log(JSON.stringify({ cases: results, pass: results.every((r) => r.pass) }, null, 2));
if (!results.every((r) => r.pass)) process.exitCode = 1;

storage.closeDb();
db.close();
