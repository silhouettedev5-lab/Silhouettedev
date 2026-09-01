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
  getExpenseCategoryBreakdown,
  getHourlyRevenueBuckets,
  getNavigationActions,
  getPatientsByPaymentMethod,
  getPaymentStats,
  getQuickStatPatients,
  getTestRecordsByCategory,
  getTodaysOrders
} = require("../../src/renderer/dashboard/dashboardLogic");
const { loadDashboardData, loadDashboardAuditPage } = require("../../src/renderer/dashboard/storageClient");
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

test("test-category detail rows reconcile exactly with the category summary total (same discount math)", () => {
  const summary = getDailyTestSummaryByCategory(orders, inventory, day);
  const labSummary = summary.find((row) => row.category === "Lab");
  const labRows = getTestRecordsByCategory(orders, inventory, day, "Lab");

  assert.equal(labRows.length, labSummary.testCount);
  assert.equal(labRows.reduce((sum, row) => sum + row.price, 0), labSummary.totalAmount);
  assert.deepEqual(labRows.map((row) => row.price).sort((a, b) => a - b), [3600, 5400]);
});

test("hourly revenue buckets reconcile exactly with the KPI revenue card on a historical working date", () => {
  const buckets = getHourlyRevenueBuckets(orders, day);
  const { todaysRevenue } = getDashboardCardTotals(orders, day);

  assert.equal(buckets.total, todaysRevenue);
  assert.equal(buckets.hourly[8].revenue, 10000);
  assert.equal(buckets.hourly[9].revenue, 15000);
  assert.equal(buckets.hourly[10].revenue, 20000);
  assert.equal(buckets.unspecified.revenue, 0);
});

test("hourly revenue buckets reconcile exactly with the KPI revenue card on today's date", () => {
  const today = new Date();
  const todaysOrders = [
    { id: "today-1", date: today.toISOString(), time: "09:15 AM", total: 4000, status: "PAID", paymentStatus: "full", amountPaid: 4000, balance: 0, services: [] },
    { id: "today-2", date: today.toISOString(), time: "02:45 PM", total: 6000, status: "PAID", paymentStatus: "full", amountPaid: 6000, balance: 0, services: [] }
  ];
  const buckets = getHourlyRevenueBuckets(todaysOrders, today);
  const { todaysRevenue } = getDashboardCardTotals(todaysOrders, today);

  assert.equal(buckets.total, todaysRevenue);
  assert.equal(buckets.hourly[9].revenue, 4000);
  assert.equal(buckets.hourly[14].revenue, 6000);
});

test("hourly revenue buckets never drop a record with a missing or malformed legacy time value, and still reconcile", () => {
  const legacyOrders = [
    ...orders,
    { id: "legacy-1", patientName: "Legacy Empty Time", date: "2026-05-25T11:00:00.000Z", time: "", total: 2500, status: "PAID", paymentStatus: "full", amountPaid: 2500, balance: 0, services: [] },
    { id: "legacy-2", patientName: "Legacy Bad Time", date: "2026-05-25T12:00:00.000Z", time: "N/A", total: 1500, status: "PAID", paymentStatus: "full", amountPaid: 1500, balance: 0, services: [] }
  ];
  const buckets = getHourlyRevenueBuckets(legacyOrders, day);
  const { todaysRevenue } = getDashboardCardTotals(legacyOrders, day);

  assert.equal(buckets.total, todaysRevenue);
  assert.equal(buckets.unspecified.revenue, 4000);
  assert.equal(buckets.unspecified.count, 2);
});

test("expense category breakdown sums reconcile with the input list's total", () => {
  const expenses = [
    { id: "e1", category: "Fuel", amount: 5000 },
    { id: "e2", category: "Fuel", amount: 2000 },
    { id: "e3", category: "Consumables", amount: 3000 },
    { id: "e4", category: null, amount: 1000 }
  ];
  const breakdown = getExpenseCategoryBreakdown(expenses);
  const totalIn = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const totalOut = breakdown.reduce((sum, row) => sum + row.amount, 0);

  assert.equal(totalOut, totalIn);
  assert.deepEqual(breakdown[0], { category: "Fuel", count: 2, amount: 7000 });
  assert.ok(breakdown.some((row) => row.category === "Uncategorized" && row.amount === 1000));
});

test("loadDashboardData's narrow-loader path (real api.loadDashboardData IPC shape) passes expenses and auditPreview through, not just orders", async () => {
  const data = await loadDashboardData({
    loadDashboardData: async () => ({
      orders,
      expenses: [{ id: "e1", category: "Fuel", amount: 5000 }],
      auditPreview: [{ id: "a1", user: "Admin", action: "LOGIN", timestamp: "2026-05-25T08:00:00.000Z" }],
      dashboardSummary: { cards: { todaysRevenue: 45000 } },
      dashboardOnly: true,
      dashboardDate: "2026-05-25"
    })
  });

  assert.equal(data.orders.length, 4);
  assert.deepEqual(data.expenses, [{ id: "e1", category: "Fuel", amount: 5000 }]);
  assert.deepEqual(data.auditPreview, [{ id: "a1", user: "Admin", action: "LOGIN", timestamp: "2026-05-25T08:00:00.000Z" }]);
});

test("loadDashboardAuditPage never falls back to a full-history load when the narrow IPC method is unavailable", async () => {
  const result = await loadDashboardAuditPage({}, { date: "2026-05-25", page: 0, pageSize: 50 });
  assert.deepEqual(result, { auditLog: [], page: 0, pageSize: 50, total: 0, totalPages: 1 });
});

test("loadDashboardAuditPage passes through a real paginated result unchanged", async () => {
  const result = await loadDashboardAuditPage({
    loadDashboardAuditPage: async (options) => ({
      auditLog: [{ id: "a2", user: "Staff", action: "VIEW", timestamp: "2026-05-25T09:00:00.000Z" }],
      page: options.page,
      pageSize: options.pageSize,
      total: 63,
      totalPages: 2
    })
  }, { date: "2026-05-25", page: 1, pageSize: 50 });

  assert.equal(result.auditLog.length, 1);
  assert.equal(result.page, 1);
  assert.equal(result.total, 63);
  assert.equal(result.totalPages, 2);
});
