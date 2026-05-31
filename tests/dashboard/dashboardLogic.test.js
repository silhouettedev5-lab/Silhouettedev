"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToString } = require("react-dom/server");

const {
  buildDashboardViewModel,
  canViewDashboard,
  changeDailySummaryDate,
  getDailyPaymentSummary,
  getDailyTestSummaryByCategory,
  getDashboardCardTotals,
  getNavigationActions,
  getPatientsByPaymentMethod,
  getPaymentStats,
  getQuickStatPatients,
  getTodaysOrders
} = require("../../src/renderer/dashboard/dashboardLogic");
const { loadDashboardData } = require("../../src/renderer/dashboard/storageClient");
const { ReactDashboardModule } = require("../../src/renderer/dashboard/ReactDashboardModule");

const day = new Date("2026-05-25T12:00:00.000Z");
const nextDay = new Date("2026-05-26T12:00:00.000Z");

const orders = [
  {
    id: "1",
    patientName: "Cash Patient",
    date: "2026-05-25T08:00:00.000Z",
    time: "08:00 AM",
    total: 10000,
    discount: 1000,
    status: "PAID",
    paymentStatus: "full",
    paymentMethod: "cash",
    amountPaid: 10000,
    balance: 0,
    referredBy: "Direct",
    referringHospital: "N/A",
    services: [
      { name: "Blood Test", category: "Lab", price: 6000 },
      { name: "Urine Test", category: "Lab", price: 4000 }
    ]
  },
  {
    id: "2",
    patientName: "Split Patient",
    date: "2026-05-25T09:00:00.000Z",
    time: "09:00 AM",
    total: 15000,
    discount: 0,
    status: "PENDING",
    paymentStatus: "installment",
    paymentMethod: "split",
    amountPaid: 10000,
    balance: 5000,
    splitPayments: { cash: 3000, pos: 7000, transfer: 0 },
    referredBy: "Ada PR",
    referringHospital: "City Hospital",
    services: [
      { name: "X-Ray", category: "Radiology", price: 15000 }
    ]
  },
  {
    id: "3",
    patientName: "Transfer Patient",
    date: "2026-05-25T10:00:00.000Z",
    time: "10:00 AM",
    total: 20000,
    discount: 0,
    status: "PAID",
    paymentStatus: "full",
    paymentMethod: "transfer",
    amountPaid: 20000,
    balance: 0,
    referredBy: "Bola PR",
    services: [
      { name: "Scan", category: "Radiology", price: 20000 }
    ]
  },
  {
    id: "4",
    patientName: "Other Day",
    date: "2026-05-26T08:00:00.000Z",
    time: "08:00 AM",
    total: 5000,
    discount: 0,
    status: "PAID",
    paymentStatus: "full",
    paymentMethod: "pos",
    amountPaid: 5000,
    balance: 0,
    services: [
      { name: "Malaria Test", category: "Lab", price: 5000 }
    ]
  }
];

const inventory = [
  { id: 1, name: "Legacy Text Service", category: "Legacy", price: 3000 }
];

test("daily summary calculation matches legacy payment method rules", () => {
  assert.deepEqual(getDailyPaymentSummary(orders, day), {
    cash: 13000,
    pos: 7000,
    transfer: 20000,
    total: 40000
  });
});

test("dashboard module mounts with summary cards and daily summary", () => {
  const html = renderToString(React.createElement(ReactDashboardModule, {
    currentUser: { fullName: "Test Staff", role: "Staff" },
    initialData: { orders, inventory, users: [], prList: [], drafts: [], auditLog: [], companyProfile: {} }
  }));

  assert.match(html, /Welcome, Test Staff!/);
  assert.match(html, /Quick Stats/);
  assert.match(html, /Daily Payment Summary/);
  assert.match(html, /Daily Test Summary by Category/);
});

test("dashboard card totals use today's records and existing status/balance rules", () => {
  assert.deepEqual(getDashboardCardTotals(orders, day), {
    todaysRevenue: 45000,
    todaysPatients: 3,
    todaysDiscounts: 1000,
    todaysFullPayments: 2,
    todaysOutstanding: 5000,
    todaysOutstandingPatients: 1
  });
});

test("payment method breakdown preserves split distribution and paid/pending totals", () => {
  assert.deepEqual(getPaymentStats(orders), {
    fullPaymentRecords: 3,
    installmentRecords: 1,
    methodTotals: {
      cash: 13000,
      pos: 12000,
      transfer: 20000,
      split: 10000
    },
    totalPaid: 45000,
    totalPending: 5000
  });

  const posPatients = getPatientsByPaymentMethod(orders, day, "pos");
  assert.equal(posPatients.length, 1);
  assert.equal(posPatients[0].name, "Split Patient");
  assert.equal(posPatients[0].amount, 7000);
});

test("date filtering uses ISO date strings like the legacy dashboard", () => {
  assert.equal(getTodaysOrders(orders, day).length, 3);
  assert.equal(getTodaysOrders(orders, nextDay).length, 1);
  assert.equal(changeDailySummaryDate(day, -1, nextDay).toISOString().split("T")[0], "2026-05-24");
  assert.equal(changeDailySummaryDate(nextDay, 1, nextDay).toISOString().split("T")[0], "2026-05-26");
});

test("quick stats use the selected dashboard date for historical records", () => {
  const model = buildDashboardViewModel({
    data: { orders, inventory },
    currentUser: { fullName: "Historical User", role: "Staff" },
    appDate: nextDay,
    summaryDate: nextDay
  });

  assert.deepEqual(model.cards, {
    todaysRevenue: 5000,
    todaysPatients: 1,
    todaysDiscounts: 0,
    todaysFullPayments: 1,
    todaysOutstanding: 0,
    todaysOutstandingPatients: 0,
    todaysExpenses: 0,
    todaysProfit: 5000,
    monthlyExpenses: 0,
    monthlyProfit: 50000
  });

  const modalPatients = getQuickStatPatients(orders, "patients", nextDay);
  assert.equal(modalPatients.length, 1);
  assert.equal(modalPatients[0].name, "Other Day");
});

test("role visibility matches legacy dashboard navigation cards", () => {
  assert.equal(canViewDashboard(null), false);
  assert.equal(canViewDashboard({ role: "Staff" }), true);
  assert.deepEqual(getNavigationActions("Staff").map((item) => item.label), [
    "New Patient Entry",
    "Patient Records",
    "Inventory",
    "PR Management",
    "Analytics",
    "Expenses"
  ]);
  assert.deepEqual(getNavigationActions("Admin").map((item) => item.label), [
    "New Patient Entry",
    "Patient Records",
    "Inventory",
    "PR Management",
    "Analytics",
    "Expenses",
    "Staff Management"
  ]);
});

test("refresh behavior reloads through the Electron storage adapter", async () => {
  let loadCount = 0;
  const data = await loadDashboardData({
    loadData: async () => {
      loadCount++;
      return { orders, inventory, users: [], prList: [], drafts: [], auditLog: [], companyProfile: {} };
    }
  });

  assert.equal(loadCount, 1);
  assert.equal(data.orders.length, 4);
  assert.equal(data.inventory.length, 1);
  assert.deepEqual(data.expenses, []);
});

test("navigation actions expose React route targets for dashboard cards", () => {
  const actions = getNavigationActions("Admin");
  const byLabel = Object.fromEntries(actions.map((action) => [action.label, action]));
  assert.equal(byLabel["New Patient Entry"].route, "/billing");
  assert.equal(byLabel["Patient Records"].route, "/records");
  assert.equal(byLabel.Inventory.route, "/inventory");
  assert.equal(byLabel["PR Management"].route, "/pr-management");
  assert.equal(byLabel.Analytics.route, "/analysis");
  assert.equal(byLabel.Expenses.route, "/expenses");
  assert.equal(byLabel["Staff Management"].route, "/settings");
});

test("empty-state handling returns zero totals and no daily test rows", () => {
  const model = buildDashboardViewModel({
    data: { orders: [], inventory: [] },
    currentUser: { fullName: "Empty User", role: "Staff" },
    appDate: day,
    summaryDate: day
  });

  assert.deepEqual(model.cards, {
    todaysRevenue: 0,
    todaysPatients: 0,
    todaysDiscounts: 0,
    todaysFullPayments: 0,
    todaysOutstanding: 0,
    todaysOutstandingPatients: 0,
    todaysExpenses: 0,
    todaysProfit: 0,
    monthlyExpenses: 0,
    monthlyProfit: 0
  });
  assert.deepEqual(model.dailyPaymentSummary, { cash: 0, pos: 0, transfer: 0, total: 0 });
  assert.deepEqual(model.dailyTestSummary, []);
  assert.deepEqual(getQuickStatPatients([], "revenue", day), []);
});

test("daily test summary applies proportional discount in integer kobo", () => {
  assert.deepEqual(getDailyTestSummaryByCategory(orders, inventory, day), [
    { category: "Lab", testCount: 2, totalAmount: 9000 },
    { category: "Radiology", testCount: 2, totalAmount: 35000 }
  ]);
});
