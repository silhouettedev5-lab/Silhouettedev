"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  addServiceById,
  appendOrderAndRemoveDraft,
  buildOrderFromBilling,
  calculateBillingTotals,
  createDefaultBillingData,
  findSimilarPatientToday,
  getPartialSplitWarning,
  prepareBillingSubmission,
  saveDraftToList,
  searchPrContacts,
  searchServices,
  selectPaymentMethodState,
  setVipOverride,
  updateInstallmentPaymentState,
  updateSplitPaymentState
} = require("../../src/renderer/billing/billingLogic");
const { buildReceiptHTML } = require("../../src/renderer/billing/receiptTemplate");

const inventory = [
  { id: 1, name: "Full Blood Count", category: "Haematology", price: 5000 },
  { id: 2, name: "Liver Function Test", category: "Chemistry", price: 12000 },
  { id: 3, name: "X-Ray Chest", category: "Radiology", price: 8000 }
];

const prList = [
  { id: 10, name: "Ada PR", phone: "0801", hospital: "City Hospital" },
  { id: 11, name: "Bola PR", phone: "0802" }
];

function baseBillingData() {
  let billingData = createDefaultBillingData({ fullName: "Front Desk" });
  billingData = {
    ...billingData,
    patientName: "Jane Patient",
    pid: "P1001",
    contact: "08030000000",
    referredBy: "Ada PR",
    staffName: "Front Desk",
    selectedServices: addServiceById([], inventory, 1)
  };
  const totals = calculateBillingTotals(billingData.selectedServices, 0);
  return { ...billingData, discount: totals.discount, total: totals.total };
}

test("full payment workflow creates a legacy-shaped paid order and increases order count", () => {
  const billingData = selectPaymentMethodState(baseBillingData(), "cash");
  const order = buildOrderFromBilling({
    billingData,
    inventory,
    prList,
    id: "order-1",
    now: new Date("2026-05-25T10:00:00.000Z"),
    timeString: "10:00 AM"
  });
  const nextData = appendOrderAndRemoveDraft({ orders: [], drafts: [{ pid: "P1001" }] }, order);

  assert.equal(order.id, "order-1");
  assert.equal(order.status, "PAID");
  assert.equal(order.paymentStatus, "full");
  assert.equal(order.paymentMethod, "cash");
  assert.equal(order.amountPaid, 5000);
  assert.equal(order.balance, 0);
  assert.deepEqual(order.services, [{ name: "Full Blood Count", category: "Haematology", price: 5000 }]);
  assert.equal(nextData.orders.length, 1);
  assert.equal(nextData.drafts.length, 0);
});

test("installment workflow preserves amount paid and balance", () => {
  let billingData = { ...baseBillingData(), paymentStatus: "installment" };
  billingData = updateInstallmentPaymentState(billingData, 2000);
  const order = buildOrderFromBilling({ billingData, inventory, prList, id: "order-2" });

  assert.equal(order.status, "PENDING");
  assert.equal(order.paymentStatus, "installment");
  assert.equal(order.amountPaid, 2000);
  assert.equal(order.balance, 3000);
});

test("full split payment records split method and split payment map", () => {
  let billingData = selectPaymentMethodState(baseBillingData(), "split");
  billingData = updateSplitPaymentState(billingData, "cash", 2000);
  billingData = updateSplitPaymentState(billingData, "pos", 3000);
  const order = buildOrderFromBilling({ billingData, inventory, prList, id: "order-3" });

  assert.equal(order.status, "PAID");
  assert.equal(order.paymentStatus, "full");
  assert.equal(order.paymentMethod, "split");
  assert.equal(order.amountPaid, 5000);
  assert.deepEqual(order.splitPayments, { cash: 2000, pos: 3000, transfer: 0 });
});

test("partial split payment automatically becomes an installment order", () => {
  let billingData = selectPaymentMethodState(baseBillingData(), "split");
  billingData = updateSplitPaymentState(billingData, "cash", 1000);
  billingData = updateSplitPaymentState(billingData, "transfer", 1500);
  const warning = getPartialSplitWarning(billingData);
  const order = buildOrderFromBilling({ billingData, inventory, prList, id: "order-4" });

  assert.equal(warning.totalSplitPaid, 2500);
  assert.equal(warning.remainingBalance, 2500);
  assert.equal(order.status, "PENDING");
  assert.equal(order.paymentStatus, "installment");
  assert.equal(order.amountPaid, 2500);
  assert.equal(order.balance, 2500);
  assert.equal(order.paymentMethod, "split");
});

test("VIP workflow uses override prices in totals and order services", () => {
  let billingData = baseBillingData();
  billingData.selectedServices = setVipOverride(billingData.selectedServices, 1, 3500);
  const totals = calculateBillingTotals(billingData.selectedServices, 500);
  billingData = { ...billingData, discount: totals.discount, total: totals.total };
  const order = buildOrderFromBilling({ billingData, inventory, prList, id: "order-vip" });

  assert.equal(totals.subtotal, 3500);
  assert.equal(order.total, 3000);
  assert.equal(order.services[0].price, 3500);
});

test("same-day duplicate detection matches legacy patient name and PID checks", () => {
  const orders = [
    { id: "old-1", patientName: "Jane Patient", pid: "P9999", date: "2026-05-25T08:00:00.000Z" },
    { id: "old-2", patientName: "Other", pid: "P1001", date: "2026-05-25T09:00:00.000Z" },
    { id: "old-4", patientName: "Phone Match", pid: "P7777", contact: "08030000000", date: "2026-05-25T10:00:00.000Z" },
    { id: "old-3", patientName: "Jane Patient", pid: "P1001", date: "2026-05-24T09:00:00.000Z" }
  ];
  const matches = findSimilarPatientToday(baseBillingData(), orders, new Date("2026-05-25T12:00:00.000Z").toLocaleDateString());

  assert.equal(matches.length, 3);
  assert.deepEqual(matches.map((order) => order.id), ["old-1", "old-2", "old-4"]);
});

test("draft save and recovery workflow follows PID replacement behavior", () => {
  const firstSave = saveDraftToList([], baseBillingData(), 2, new Date("2026-05-25T10:00:00.000Z"));
  const changed = { ...baseBillingData(), contact: "08039999999" };
  const secondSave = saveDraftToList(firstSave.drafts, changed, 3, new Date("2026-05-25T10:05:00.000Z"));
  const noNameSave = saveDraftToList(secondSave.drafts, { ...changed, patientName: "" }, 3);

  assert.equal(firstSave.saved, true);
  assert.equal(secondSave.drafts.length, 1);
  assert.equal(secondSave.drafts[0].contact, "08039999999");
  assert.equal(secondSave.drafts[0].billingStep, 3);
  assert.equal(noNameSave.saved, false);
});

test("service and PR search use inventory and PR contact datasets", () => {
  const serviceMatches = searchServices(inventory, "chem");
  const categories = searchServices(inventory, "");
  const prMatches = searchPrContacts(prList, "ada");
  const missingPr = searchPrContacts(prList, "new agent");

  assert.equal(serviceMatches.length, 1);
  assert.equal(serviceMatches[0].name, "Liver Function Test");
  assert.deepEqual(categories.map((item) => item.category), ["Haematology", "Chemistry", "Radiology"]);
  assert.equal(prMatches.matches[0].name, "Ada PR");
  assert.equal(missingPr.showAddNew, true);
});

test("submit preparation enforces duplicate pause and save-before-print requirement", () => {
  const billingData = baseBillingData();
  const duplicateOrders = [{ id: "old-1", patientName: "Jane Patient", pid: "P5000", date: new Date().toISOString() }];
  const duplicateResult = prepareBillingSubmission({ billingData, orders: duplicateOrders });
  const confirmedResult = prepareBillingSubmission({ billingData, orders: duplicateOrders, duplicateOverrideConfirmed: true });

  assert.equal(duplicateResult.ok, false);
  assert.equal(duplicateResult.stage, "duplicate-warning");
  assert.equal(confirmedResult.ok, true);
  assert.equal(confirmedResult.requiresSaveBeforePrint, true);
  assert.match(confirmedResult.confirmationMessage, /Complete billing for "Jane Patient"/);
});

test("receipt preview HTML preserves legacy receipt markers and payment content", () => {
  const billingData = selectPaymentMethodState(baseBillingData(), "cash");
  const order = buildOrderFromBilling({ billingData, inventory, prList, id: "receipt-order", now: new Date("2026-05-25T10:00:00.000Z") });
  const html = buildReceiptHTML(order, { name: "Silhouette Diagnostic Consultants", address: "Clinic Road", contact: "0800", logo: "logo.png" }, inventory);

  assert.match(html, /Official Receipt - P1001/);
  assert.match(html, /Patient Name:/);
  assert.match(html, /Full Blood Count/);
  assert.match(html, /Payment Status: PAID IN FULL/);
  assert.match(html, /Authorized Signature/);
});
