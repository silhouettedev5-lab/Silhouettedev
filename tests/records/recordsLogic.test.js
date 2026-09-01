"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToString } = require("react-dom/server");

const {
  appendAuditLog,
  buildExportCsv,
  buildReceiptViewModel,
  buildRecordView,
  calculateRecordSummary,
  filterOrders,
  prepareDeleteRecord,
  prepareMarkFullyPaid,
  preparePaymentMethodUpdate,
  prepareSplitPaymentUpdate,
  replaceOrder,
  searchOrders,
  sortOrders
} = require("../../src/renderer/records/recordsLogic");
const { buildReceiptHTML } = require("../../src/renderer/billing/receiptTemplate");
const { loadRecordsData } = require("../../src/renderer/records/storageClient");
const { ReactRecordsModule } = require("../../src/renderer/records/ReactRecordsModule");

const orders = [
  {
    id: "a",
    patientName: "Ada Patient",
    pid: "P1001",
    phone: "08011111111",
    date: "2026-05-24T09:00:00.000Z",
    time: "09:00 AM",
    total: 10000,
    discount: 500,
    status: "PAID",
    paymentStatus: "full",
    paymentMethod: "cash",
    amountPaid: 10000,
    balance: 0,
    referredBy: "Dr Smith",
    referringHospital: "City Hospital",
    staffName: "Front Desk",
    services: [{ name: "Blood Test", category: "Lab", price: 10000 }]
  },
  {
    id: "b",
    patientName: "Bola Patient",
    pid: "P1002",
    contact: "08022222222",
    date: "2026-05-24T10:00:00.000Z",
    time: "10:00 AM",
    total: 20000,
    discount: 0,
    status: "PENDING",
    paymentStatus: "installment",
    paymentMethod: "split",
    splitPayments: { cash: 5000, pos: 3000, transfer: 0 },
    amountPaid: 8000,
    balance: 12000,
    referredBy: "PR Agent",
    referredHospital: "County Clinic",
    staffName: "Front Desk",
    services: [{ name: "Scan", category: "Radiology", price: 20000 }]
  },
  {
    id: "c",
    patientName: "Chika Patient",
    pid: "P1003",
    date: "2026-05-25T11:00:00.000Z",
    time: "11:00 AM",
    total: 15000,
    discount: 0,
    status: "PAID",
    paymentStatus: "full",
    paymentMethod: "transfer",
    amountPaid: 15000,
    balance: 0,
    referredBy: "Direct",
    hospital: "Central Hospital",
    staffName: "Admin User",
    services: [{ name: "X-Ray", category: "Radiology", price: 15000 }]
  }
];

test("search by patient name", () => {
  assert.deepEqual(searchOrders(orders, "ada").map((order) => order.id), ["a"]);
});

test("search by PID", () => {
  assert.deepEqual(searchOrders(orders, "P1002").map((order) => order.id), ["b"]);
});

test("search by phone", () => {
  assert.deepEqual(searchOrders(orders, "080222").map((order) => order.id), ["b"]);
});

test("date filtering preserves legacy daily/month/year behavior and sort order", () => {
  assert.deepEqual(filterOrders(orders, { filterType: "all" }, new Date("2026-05-24T12:00:00.000Z")).map((order) => order.id), ["b", "a"]);
  assert.deepEqual(filterOrders(orders, { filterType: "date", date: "2026-05-25" }, new Date("2026-05-24T12:00:00.000Z")).map((order) => order.id), ["c"]);
  assert.deepEqual(filterOrders(orders, { filterType: "month", month: "2026-05" }, new Date("2026-05-24T12:00:00.000Z")).map((order) => order.id), ["c", "b", "a"]);
  assert.deepEqual(sortOrders(orders).map((order) => order.id), ["c", "b", "a"]);
});

test("payment status filtering supports paid, installment, pending, and all", () => {
  assert.deepEqual(filterOrders(orders, { searchAllRecords: true, paymentStatus: "paid" }).map((order) => order.id), ["c", "a"]);
  assert.deepEqual(filterOrders(orders, { searchAllRecords: true, paymentStatus: "installment" }).map((order) => order.id), ["b"]);
  assert.deepEqual(filterOrders(orders, { searchAllRecords: true, paymentStatus: "pending" }).map((order) => order.id), ["b"]);
  assert.equal(filterOrders(orders, { searchAllRecords: true, paymentStatus: "all" }).length, 3);
});

test("record detail generation preserves displayed fields", () => {
  const view = buildRecordView(orders[1]);
  assert.equal(view.patientName, "Bola Patient");
  assert.equal(view.pid, "P1002");
  assert.equal(view.hospital, "County Clinic");
  assert.equal(view.services[0].name, "Scan");
  assert.equal(view.paymentMethod, "split");
  assert.deepEqual(view.splitPayments, { cash: 5000, pos: 3000, transfer: 0 });
  assert.equal(view.hasOutstandingPayment, true);
});

test("receipt reprint generation consumes shared receipt template view model", () => {
  const receipt = buildReceiptViewModel(orders[0], { name: "Silhouette", address: "Clinic Road", contact: "0800", logo: "" }, []);
  const html = buildReceiptHTML(receipt.order, receipt.companyProfile, receipt.inventory);
  assert.match(html, /Official Receipt - P1001/);
  assert.match(html, /Blood Test/);
  assert.match(html, /Payment Status: PAID IN FULL/);
});

test("edit workflow preparation preserves legacy payment updates", () => {
  const methodUpdate = preparePaymentMethodUpdate(orders[0], "split");
  assert.equal(methodUpdate.ok, true);
  assert.equal(methodUpdate.order.paymentMethod, "split");
  assert.deepEqual(methodUpdate.order.splitPayments, { cash: 0, pos: 0, transfer: 0 });

  const splitUpdate = prepareSplitPaymentUpdate(methodUpdate.order, "cash", 4000);
  assert.equal(splitUpdate.order.amountPaid, 4000);
  assert.equal(splitUpdate.order.balance, 6000);

  const paidUpdate = prepareMarkFullyPaid(orders[1]);
  assert.equal(paidUpdate.order.status, "PAID");
  assert.equal(paidUpdate.order.paymentStatus, "full");
  assert.equal(paidUpdate.order.amountPaid, 20000);
  assert.equal(paidUpdate.order.balance, 0);
});

test("delete workflow permanently removes records only for Admin or Staff", () => {
  const denied = prepareDeleteRecord(orders, "a", { fullName: "Viewer", role: "Guest" });
  assert.equal(denied.ok, false);
  assert.equal(denied.reason, "permission");

  const allowed = prepareDeleteRecord(orders, "a", { fullName: "Front Desk", role: "Staff" });
  assert.equal(allowed.ok, true);
  assert.equal(allowed.record.id, "a");
  assert.match(allowed.audit.details, /id=a/);
});

test("empty state handling returns zero summaries and empty filters", () => {
  assert.equal(filterOrders([], { searchAllRecords: true }).length, 0);
  assert.deepEqual(calculateRecordSummary([], new Date("2026-05-24T12:00:00.000Z")), {
    totalRecords: 0,
    todaysRecords: 0,
    monthlyRecords: 0,
    yearlyRecords: 0,
    totalRecordsValue: 0,
    monthlyRecordsValue: 0,
    yearlyRecordsValue: 0
  });
});

test("CSV export and records-page storage adapter preserve the page shape", async () => {
  const csv = buildExportCsv([orders[0]]);
  assert.match(csv, /Patient Name,PID,Services/);
  assert.match(csv, /Ada Patient/);

  const api = {
    loadRecordsPage: async () => ({ orders, inventory: [], users: [], prList: [], drafts: [], auditLog: [], companyProfile: {}, recordsPage: true, page: 0, pageSize: 50, total: orders.length, totalPages: 1 })
  };
  const loaded = await loadRecordsData(api);
  assert.equal(loaded.orders.length, 3);
  assert.equal(loaded.total, 3);
});

test("replaceOrder and audit append mirror saveData workflow state changes", () => {
  const updated = prepareMarkFullyPaid(orders[1]).order;
  const nextOrders = replaceOrder(orders, updated);
  const nextAudit = appendAuditLog([], { action: "UPDATE_PAYMENT", details: "Marked paid" }, { fullName: "Admin", role: "Admin" }, new Date("2026-05-26T10:00:00.000Z"));
  assert.equal(nextOrders.find((order) => order.id === "b").status, "PAID");
  assert.equal(nextAudit[0].id, 1);
  assert.equal(nextAudit[0].action, "UPDATE_PAYMENT");
});

test("React records module renders route content", () => {
  const html = renderToString(React.createElement(ReactRecordsModule, {
    currentUser: { fullName: "Test Staff", role: "Staff" },
    initialData: { orders, inventory: [], users: [], prList: [], drafts: [], auditLog: [], companyProfile: {} },
    appDate: new Date("2026-05-24T12:00:00.000Z")
  }));
  assert.match(html, /Patient Records/);
  assert.match(html, /Daily Log/);
  assert.match(html, /Ada Patient/);
  assert.match(html, /Patient records table/);
  assert.match(html, /Payment Status/);
});

test("Records table keeps database-page metadata in its local pagination footer", () => {
  const html = renderToString(React.createElement(ReactRecordsModule, {
    currentUser: { fullName: "Test Staff", role: "Staff" },
    initialData: { orders, inventory: [], users: [], prList: [], drafts: [], auditLog: [], companyProfile: {}, recordsPage: true, page: 0, pageSize: 50, total: 103, totalPages: 3 },
    appDate: new Date("2026-05-24T12:00:00.000Z")
  }));
  assert.match(html, /Showing 1-50 of 103 records/);
  assert.match(html, /aria-current="page"/);
});
