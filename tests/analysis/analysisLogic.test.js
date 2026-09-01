"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToString } = require("react-dom/server");

const {
  buildAnalyticsCsv,
  buildAnalyticsReportHtml,
  buildHospitalReportCsv,
  buildPRReportCsv,
  buildReferralReportHtml,
  buildSummaryExport,
  calculateFilteredStats,
  calculateHospitalReportRows,
  calculateOutstandingBalances,
  calculatePaymentAnalytics,
  calculateReferralAnalytics,
  calculatePRReportRows,
  calculateRevenueAnalytics,
  calculateServiceAnalytics,
  calculateStaffAnalytics,
  calculateTrendAnalytics,
  canViewAnalysis,
  filterOrdersByMonthYear
} = require("../../src/renderer/analysis/analysisLogic");
const { loadAnalysisData } = require("../../src/renderer/analysis/storageClient");
const { ReactAnalysisModule } = require("../../src/renderer/analysis/ReactAnalysisModule");

const inventory = [
  { id: 1, name: "FBC", category: "LAB", price: 10000 },
  { id: 2, name: "X-Ray", category: "X-RAY", price: 15000 }
];
const prList = [
  { id: 1, name: "Dr Ada", phone: "0801", hospital: "City Hospital" },
  { id: 2, name: "Dr Ben", phone: "0802", hospital: "Central Hospital" }
];
const orders = [
  {
    id: "o1",
    patientName: "Patient One",
    pid: "P001",
    date: "2026-05-26T09:00:00.000Z",
    total: 25000,
    discount: 1000,
    status: "PAID",
    paymentStatus: "full",
    paymentMethod: "split",
    splitPayments: { cash: 10000, pos: 15000, transfer: 0 },
    amountPaid: 25000,
    balance: 0,
    referredBy: "Dr Ada",
    referredHospital: "City Hospital",
    staffName: "Staff A",
    services: [{ name: "FBC", category: "LAB", price: 10000 }, { name: "X-Ray", category: "X-RAY", price: 15000 }]
  },
  {
    id: "o2",
    patientName: "Patient Two",
    pid: "P002",
    date: "2026-05-01T09:00:00.000Z",
    total: 30000,
    discount: 0,
    status: "PENDING",
    paymentStatus: "installment",
    paymentMethod: "transfer",
    amountPaid: 10000,
    balance: 20000,
    referredBy: "Direct",
    referredHospital: "",
    staffName: "Staff B",
    services: [{ name: "FBC", category: "LAB", price: 10000 }]
  },
  {
    id: "o3",
    patientName: "Patient Three",
    pid: "P003",
    date: "2025-12-31T09:00:00.000Z",
    total: 5000,
    discount: 0,
    status: "PAID",
    paymentStatus: "full",
    paymentMethod: "cash",
    amountPaid: 5000,
    balance: 0,
    referredBy: "Dr Ada",
    referredHospital: "City Hospital",
    staffName: "Staff A",
    services: ["FBC"]
  }
];

test("daily, monthly, yearly, and selected-period revenue calculations match legacy totals", () => {
  const revenue = calculateRevenueAnalytics(orders, new Date("2026-05-26T10:00:00.000Z"));
  assert.equal(revenue.daily, 25000);
  assert.equal(revenue.monthly, 55000);
  assert.equal(revenue.yearly, 55000);
  const filtered = calculateFilteredStats(orders, { start: "2026-05-01", end: "2026-05-27" });
  assert.equal(filtered.totalRevenue, 55000);
  assert.equal(filtered.totalDiscounts, 1000);
  assert.equal(filtered.orderCount, 2);
});

test("outstanding balances, payment method allocation, and split payments match legacy rules", () => {
  const outstanding = calculateOutstandingBalances(orders);
  assert.equal(outstanding.totalOutstanding, 20000);
  assert.equal(outstanding.outstandingPatientCount, 1);
  const payment = calculatePaymentAnalytics(orders);
  assert.equal(payment.methodTotals.cash, 15000);
  assert.equal(payment.methodTotals.pos, 15000);
  assert.equal(payment.methodTotals.transfer, 10000);
  assert.equal(payment.methodTotals.split, 25000);
  assert.equal(payment.totalPaid, 40000);
});

test("service, referral, staff, and trend analytics preserve counts and revenue", () => {
  const services = calculateServiceAnalytics(orders, inventory, { start: "2026-05-01", end: "2026-05-27" });
  assert.equal(services.totalVolume, 3);
  assert.equal(services.topTests[0].name, "FBC");
  assert.equal(services.categoryTotals.find((item) => item.category === "LAB").revenue, 20000);

  const referrals = calculateReferralAnalytics(orders, prList, { start: "2026-05-01", end: "2026-05-27" }, inventory);
  assert.equal(referrals.prTotals.find((item) => item.name === "Dr Ada").revenue, 25000);
  assert.equal(referrals.hospitalTotals.find((item) => item.hospital === "City Hospital").totalRevenue, 25000);

  const staff = calculateStaffAnalytics(orders);
  assert.equal(staff.find((item) => item.staffName === "Staff A").orders, 2);
  assert.equal(staff.find((item) => item.staffName === "Staff A").testCount, 3);

  const trends = calculateTrendAnalytics(orders);
  assert.equal(trends.daily.length, 3);
  assert.equal(trends.monthly.find((item) => item.month === "2026-05").revenue, 55000);
  assert.equal(trends.yearly.find((item) => item.year === "2026").revenue, 55000);
});

test("PR and hospital reporting rows support month/year filters and full saved records", () => {
  const filters = { month: "05", year: "2026" };
  const monthOrders = filterOrdersByMonthYear(orders, filters);
  assert.equal(monthOrders.length, 2);

  const prRows = calculatePRReportRows(orders, prList, filters, inventory);
  assert.equal(prRows[0].name, "Direct");
  assert.equal(prRows[0].revenue, 30000);
  assert.equal(prRows.find((row) => row.name === "Dr Ada").commission, 2500);
  assert.equal(prRows.find((row) => row.name === "Dr Ben").patients, 0);
  assert.match(buildPRReportCsv(prRows), /Company Revenue/);

  const hospitalRows = calculateHospitalReportRows(orders, prList, filters);
  assert.equal(hospitalRows[0].hospital, "Unassigned");
  assert.equal(hospitalRows[0].averageRevenue, 30000);
  assert.equal(hospitalRows.find((row) => row.hospital === "Central Hospital").patients, 0);
  assert.match(buildHospitalReportCsv(hospitalRows), /Average Revenue per Patient/);
  assert.match(buildReferralReportHtml({ title: "Hospital Referral Report", type: "hospital", rows: hospitalRows, filters, companyProfile: { name: "Silhouette" } }), /Hospital Referral Report/);
});

test("export generation and empty-state handling are deterministic", () => {
  const data = { orders, prList, inventory, range: { start: "2026-05-01", end: "2026-05-27" }, companyProfile: { name: "Silhouette" } };
  assert.match(buildAnalyticsCsv(data), /Analytics Report/);
  assert.match(buildSummaryExport({ ...data, appDate: new Date("2026-05-26T10:00:00.000Z") }), /Daily Revenue/);
  assert.match(buildAnalyticsReportHtml(data), /Agent Referral Performance/);
  assert.equal(calculateServiceAnalytics([], [], {}).totalVolume, 0);
  assert.equal(calculateReferralAnalytics([], [], {}, []).prTotals.length, 0);
  assert.equal(canViewAnalysis({ role: "Staff" }), true);
  assert.equal(canViewAnalysis({ role: "User" }), false);
});

test("analysis storage adapter uses electron loadData only", async () => {
  const calls = [];
  const data = await loadAnalysisData({
    async loadData() {
      calls.push("loadData");
      return { users: [], prList, inventory, orders, auditLog: [], drafts: [], companyProfile: {} };
    }
  });
  assert.equal(data.orders.length, 3);
  assert.deepEqual(calls, ["loadData"]);
});

test("React Analysis module renders the shared period controls and one active analysis domain", () => {
  const html = renderToString(React.createElement(ReactAnalysisModule, {
    currentUser: { fullName: "Staff", role: "Staff" },
    initialData: { users: [], prList, inventory, orders, auditLog: [], drafts: [], companyProfile: { name: "Silhouette" } },
    appDate: new Date("2026-05-26T10:00:00.000Z")
  }));
  assert.match(html, /Analytics &amp; Reports/);
  assert.match(html, /Analysis period/);
  assert.match(html, /Overview/);
  assert.match(html, /Financial/);
  assert.match(html, /Expenses/);
  assert.match(html, /PR \/ Referral/);
  assert.match(html, /Revenue Snapshot/);
  assert.doesNotMatch(html, /Payment Method Breakdown/);
  assert.doesNotMatch(html, /Referral Reporting Center/);
});
