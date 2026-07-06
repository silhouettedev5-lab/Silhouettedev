"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  addSpecialistService,
  appendClinicalRecordAndRemoveDraft,
  buildClinicalOrderFromBilling,
  calculateClinicalCommission,
  createClinicalSpecialist,
  deleteClinicalSpecialist,
  deleteSpecialistService,
  ensureClinicalDataShape,
  prepareDeleteClinicalBillingRecord,
  updateSpecialistService
} = require("../../src/renderer/clinical-services/clinicalLogic");
const { CLINICAL_REFERRAL_SOURCES } = require("../../src/renderer/clinical-services/clinicalConfig");

function billingDataFor(serviceName, price, referralSource) {
  return {
    patientName: "Jane Patient",
    pid: "P1001",
    contact: "08000000000",
    staffName: "Front Desk",
    selectedServices: [{ id: serviceName.toLowerCase(), name: serviceName, category: "Clinical Services", price, originalPrice: price }],
    discount: 0,
    total: price,
    paymentMethod: "cash",
    paymentStatus: "full",
    amountPaid: price,
    balance: 0,
    splitPayments: { cash: 0, pos: 0, transfer: 0 },
    referralSource
  };
}

test("Clinical Services seeds Dr. Ngabae without normal billing records", () => {
  const data = ensureClinicalDataShape({ orders: [{ id: "normal-order" }] });
  assert.equal(data.specialists[0].id, "dr-ngabae");
  assert.equal(data.specialists[0].name, "Dr. Ngabae");
  assert.deepEqual(data.records, []);
  assert.equal(Object.prototype.hasOwnProperty.call(data, "orders"), false);
});

test("Dr. Ngabae commission rules calculate independently by referral source", () => {
  const data = ensureClinicalDataShape({});
  const specialist = data.specialists[0];
  const doctorOrder = buildClinicalOrderFromBilling({
    billingData: billingDataFor("Consultation", 35000, CLINICAL_REFERRAL_SOURCES.DOCTOR),
    specialist,
    records: [],
    now: new Date("2026-07-01T09:00:00")
  });
  const companyOrder = buildClinicalOrderFromBilling({
    billingData: billingDataFor("Echo", 50000, CLINICAL_REFERRAL_SOURCES.COMPANY),
    specialist,
    records: [doctorOrder],
    now: new Date("2026-07-01T10:00:00")
  });
  const ecgOrder = buildClinicalOrderFromBilling({
    billingData: billingDataFor("ECG", 10000, CLINICAL_REFERRAL_SOURCES.COMPANY),
    specialist,
    records: [doctorOrder, companyOrder],
    now: new Date("2026-07-01T11:00:00")
  });

  assert.equal(doctorOrder.doctorCommission, 30000);
  assert.equal(doctorOrder.companyProfit, 5000);
  assert.equal(companyOrder.doctorCommission, 20000);
  assert.equal(companyOrder.companyProfit, 30000);
  assert.equal(ecgOrder.doctorCommission, 2500);
  assert.equal(ecgOrder.companyProfit, 7500);
  assert.equal(ecgOrder.receiptNumber, "CS-20260701-0003");
});

test("Appending a clinical order only updates clinical records and drafts", () => {
  const data = ensureClinicalDataShape({
    drafts: [{ specialistId: "dr-ngabae", pid: "P1001", patientName: "Jane Patient" }],
    records: []
  });
  const specialist = data.specialists[0];
  const order = buildClinicalOrderFromBilling({
    billingData: billingDataFor("ECG", 10000, CLINICAL_REFERRAL_SOURCES.DOCTOR),
    specialist,
    records: [],
    now: new Date("2026-07-01T12:00:00")
  });
  const next = appendClinicalRecordAndRemoveDraft(data, order);

  assert.equal(next.records.length, 1);
  assert.equal(next.records[0].module, "clinical-services");
  assert.equal(next.drafts.length, 0);
  assert.equal(Object.prototype.hasOwnProperty.call(next, "orders"), false);
});

test("users can add specialists through configuration data", () => {
  const result = createClinicalSpecialist(ensureClinicalDataShape({}), {
    name: "Dr. Ada",
    status: "Active"
  });

  assert.equal(result.ok, true);
  assert.equal(result.specialist.id, "dr-ada");
  assert.equal(result.data.specialists.some((specialist) => specialist.name === "Dr. Ada"), true);
  assert.deepEqual(result.specialist.services, []);
});

test("users can add edit and delete specialist services and prices", () => {
  const created = createClinicalSpecialist(ensureClinicalDataShape({}), { name: "Dr. Price" });
  const specialistId = created.specialist.id;
  const added = addSpecialistService(created.data, specialistId, {
    name: "Review",
    category: "Clinic",
    price: 12000
  });
  const edited = updateSpecialistService(added.data, specialistId, added.service.id, {
    name: "Follow Up Review",
    price: 15000
  });
  const removed = deleteSpecialistService(edited.data, specialistId, edited.service.id);

  assert.equal(added.ok, true);
  assert.equal(added.service.price, 12000);
  assert.equal(edited.ok, true);
  assert.equal(edited.service.name, "Follow Up Review");
  assert.equal(edited.service.price, 15000);
  assert.equal(removed.ok, true);
  assert.equal(removed.data.specialists.find((specialist) => specialist.id === specialistId).services.length, 0);
});

test("users can delete specialists with their clinical records and drafts", () => {
  const created = createClinicalSpecialist(ensureClinicalDataShape({}), { name: "Dr. Delete" });
  const specialistId = created.specialist.id;
  const data = {
    ...created.data,
    records: [{ id: "record-1", specialistId }, { id: "record-2", specialistId: "dr-ngabae" }],
    drafts: [{ pid: "P1", specialistId }, { pid: "P2", specialistId: "dr-ngabae" }]
  };
  const result = deleteClinicalSpecialist(data, specialistId);
  const shaped = ensureClinicalDataShape(result.data);

  assert.equal(result.ok, true);
  assert.equal(shaped.specialists.some((specialist) => specialist.id === specialistId), false);
  assert.equal(shaped.records.some((record) => record.specialistId === specialistId), false);
  assert.equal(shaped.drafts.some((draft) => draft.specialistId === specialistId), false);
  assert.equal(shaped.records.length, 1);
  assert.equal(shaped.drafts.length, 1);
  assert.equal(shaped.deletedSpecialistIds.includes(specialistId), true);
});

test("deleting seeded Dr. Ngabae prevents reseeding from the deletion marker", () => {
  const result = deleteClinicalSpecialist(ensureClinicalDataShape({}), "dr-ngabae");
  const shaped = ensureClinicalDataShape(result.data);

  assert.equal(result.ok, true);
  assert.equal(shaped.specialists.some((specialist) => specialist.id === "dr-ngabae"), false);
  assert.equal(shaped.deletedSpecialistIds.includes("dr-ngabae"), true);
});

test("Consultation and ECG use fixed doctor commission with VIP override", () => {
  const data = ensureClinicalDataShape({});
  const specialist = data.specialists[0];

  const consultation = buildClinicalOrderFromBilling({
    billingData: billingDataFor("Consultation", 80000, CLINICAL_REFERRAL_SOURCES.COMPANY),
    specialist,
    records: [],
    now: new Date("2026-07-02T09:00:00")
  });
  const ecg = buildClinicalOrderFromBilling({
    billingData: billingDataFor("ECG", 15000, CLINICAL_REFERRAL_SOURCES.DOCTOR),
    specialist,
    records: [consultation],
    now: new Date("2026-07-02T10:00:00")
  });

  assert.equal(consultation.doctorCommission, 30000);
  assert.equal(consultation.companyProfit, 50000);
  assert.equal(ecg.doctorCommission, 2500);
  assert.equal(ecg.companyProfit, 12500);
});

test("Echo uses percentage splits from final billing amount", () => {
  const data = ensureClinicalDataShape({});
  const specialist = data.specialists[0];
  const company = buildClinicalOrderFromBilling({
    billingData: billingDataFor("Echo", 70000, CLINICAL_REFERRAL_SOURCES.COMPANY),
    specialist,
    records: [],
    now: new Date("2026-07-03T09:00:00")
  });
  const doctor = buildClinicalOrderFromBilling({
    billingData: billingDataFor("Echo", 70000, CLINICAL_REFERRAL_SOURCES.DOCTOR),
    specialist,
    records: [company],
    now: new Date("2026-07-03T10:00:00")
  });

  assert.equal(company.doctorCommission, 28000);
  assert.equal(company.companyProfit, 42000);
  assert.equal(doctor.doctorCommission, 42000);
  assert.equal(doctor.companyProfit, 28000);
});

test("future specialists own configurable fixed and percentage commission rules", () => {
  const created = createClinicalSpecialist(ensureClinicalDataShape({}), { name: "Dr. Future" });
  const fixed = addSpecialistService(created.data, created.specialist.id, {
    name: "Review",
    price: 20000,
    commissionRule: { type: "fixed", doctorCommission: 6000 }
  });
  const percent = addSpecialistService(fixed.data, created.specialist.id, {
    name: "Scan",
    price: 50000,
    commissionRule: {
      type: "percentage",
      companyReferral: { companyPercent: 70, doctorPercent: 30 },
      specialistReferral: { doctorPercent: 55, companyPercent: 45 }
    }
  });
  const specialist = percent.data.specialists.find((item) => item.id === created.specialist.id);

  const fixedCommission = calculateClinicalCommission(specialist, [{ id: fixed.service.id, name: "Review", price: 25000 }], CLINICAL_REFERRAL_SOURCES.COMPANY);
  const percentCommission = calculateClinicalCommission(specialist, [{ id: percent.service.id, name: "Scan", price: 80000 }], CLINICAL_REFERRAL_SOURCES.DOCTOR);

  assert.equal(fixedCommission.doctorCommission, 6000);
  assert.equal(fixedCommission.companyProfit, 19000);
  assert.equal(percentCommission.doctorCommission, 44000);
  assert.equal(percentCommission.companyProfit, 36000);
});

test("admins can delete clinical billing records with audit log and tombstone", () => {
  const data = ensureClinicalDataShape({});
  const specialist = data.specialists[0];
  const order = buildClinicalOrderFromBilling({
    billingData: billingDataFor("Consultation", 35000, CLINICAL_REFERRAL_SOURCES.DOCTOR),
    specialist,
    records: [],
    now: new Date("2026-07-04T09:00:00")
  });
  const prepared = prepareDeleteClinicalBillingRecord({ ...data, records: [order] }, order.id, { fullName: "Admin User", role: "Admin" }, new Date("2026-07-04T10:00:00"));

  assert.equal(prepared.ok, true);
  assert.equal(prepared.data.records.length, 0);
  assert.equal(prepared.data.deletedRecordIds.includes(order.id), true);
  assert.equal(prepared.auditEntry.deletedBy, "Admin User");
  assert.equal(prepared.auditEntry.reason, "Deleted Clinical Service Billing");
  assert.equal(prepared.auditEntry.billingAmount, 35000);
  assert.equal(prepared.auditEntry.doctorCommission, 30000);
  assert.equal(prepared.auditEntry.companyProfit, 5000);
});

test("logged-in clinical users can delete clinical billing records", () => {
  const data = ensureClinicalDataShape({ records: [{ id: "rec-1", specialistId: "dr-ngabae" }] });
  const denied = prepareDeleteClinicalBillingRecord(data, "rec-1", null);
  const allowed = prepareDeleteClinicalBillingRecord(data, "rec-1", { fullName: "Staff User", role: "Staff" });

  assert.equal(denied.ok, false);
  assert.equal(denied.reason, "permission");
  assert.equal(allowed.ok, true);
});
