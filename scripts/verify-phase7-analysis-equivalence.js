"use strict";

// Disposable-profile verification: compare the route DTO aggregates with the
// existing renderer calculation functions without emitting patient data.
const path = require("path");
const Database = require("better-sqlite3");
const { createStorage } = require("../storage");
const logic = require("../src/renderer/analysis/analysisLogic");
const inventoryLogic = require("../src/renderer/inventory/inventoryLogic");
const prLogic = require("../src/renderer/pr-management/prLogic");

const userDataPath = path.resolve(process.argv[2] || "");
if (!userDataPath) throw new Error("Usage: electron scripts/verify-phase7-analysis-equivalence.js <disposable-user-data-path>");
const appDate = new Date("2026-08-20T00:00:00");
const range = logic.getDefaultDateRange(appDate);
const db = new Database(path.join(userDataPath, "storage", "silhouette.db"), { readonly: true });

function json(value, fallback) {
  try { return value ? JSON.parse(value) : fallback; } catch (_) { return fallback; }
}

try {
  const servicesByOrder = new Map();
  db.prepare("SELECT order_pk, name, category, price FROM order_services ORDER BY order_pk, line_index").all().forEach((row) => {
    const services = servicesByOrder.get(row.order_pk) || [];
    services.push({ name: row.name, category: row.category, price: Number(row.price || 0) });
    servicesByOrder.set(row.order_pk, services);
  });
  const orders = db.prepare("SELECT * FROM orders ORDER BY date DESC, time DESC, record_order DESC").all().map((row) => ({
    patientName: row.patient_name, pid: row.pid, services: servicesByOrder.get(row.order_pk) || [], total: Number(row.total || 0),
    status: row.status, date: row.date, paymentMethod: row.payment_method, paymentStatus: row.payment_status,
    amountPaid: Number(row.amount_paid || 0), balance: Number(row.balance || 0), splitPayments: row.split_payments_present ? json(row.split_payments_json, null) : null,
    referredBy: row.referred_by, referredHospital: row.referred_hospital_present ? row.referred_hospital : undefined,
    staffName: row.staff_name, discount: row.discount_present ? Number(row.discount || 0) : undefined
  }));
  const expenses = db.prepare("SELECT * FROM expenses ORDER BY record_order").all().map((row) => ({ id: row.id, date: row.date, purpose: row.purpose, category: row.category, amount: Number(row.amount || 0), note: row.note, createdBy: row.created_by }));
  const inventory = db.prepare("SELECT id, name, category, price FROM inventory ORDER BY record_order").all().map((row) => ({ ...row, price: Number(row.price || 0) }));
  const prList = db.prepare("SELECT * FROM pr_contacts ORDER BY record_order").all().map((row) => ({ name: row.name, hospital: row.hospital_present ? row.hospital : undefined }));
  const storage = createStorage({ userDataPath, legacyFilePath: path.join(userDataPath, "config.json") });
  const dto = storage.loadAnalysisData({ range, appDate, prFilters: { month: "08", year: "2026" }, hospitalFilters: { month: "08", year: "2026" } });
  const inventoryRoute = storage.loadModuleData("inventory", { date: appDate });
  const prRoute = storage.loadModuleData("pr-management", { date: appDate });
  const analytics = dto.analytics;
  const expected = {
    filtered: logic.calculateFilteredStats(orders, range),
    orderStats: logic.calculateOrderStats(orders),
    revenue: logic.calculateRevenueAnalytics(orders, appDate),
    payment: logic.calculatePaymentAnalytics(orders),
    outstanding: logic.calculateOutstandingBalances(orders),
    service: logic.calculateServiceAnalytics(orders, [], range),
    staff: logic.calculateStaffAnalytics(orders),
    trends: logic.calculateTrendAnalytics(orders),
    expense: require("../src/renderer/expenses/expenseLogic").calculateProfitMetrics(orders, expenses, appDate)
  };
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  const rounded = (value) => Number(Number(value || 0).toFixed(6));
  const expectedInventoryStats = inventoryLogic.calculateInventoryStats(inventory, orders, appDate);
  delete expectedInventoryStats.totalTests;
  delete expectedInventoryStats.totalCategories;
  const inventoryStatsMatch = ["totalTestsOrdered", "totalTestRevenue", "dailyRevenue", "yearlyRevenue"].every((key) => rounded(inventoryRoute.inventoryStats?.[key]) === rounded(expectedInventoryStats[key])) &&
    inventoryRoute.inventoryStats?.mostDoneToday?.count === expectedInventoryStats.mostDoneToday?.count &&
    inventoryRoute.inventoryStats?.mostDoneYearly?.count === expectedInventoryStats.mostDoneYearly?.count;
  const checks = {
    filtered: same(analytics.filteredStats, expected.filtered),
    orderStats: same(analytics.orderStats, expected.orderStats),
    revenue: same(analytics.revenue, expected.revenue),
    payment: same(analytics.payment, expected.payment),
    outstandingTotals: rounded(analytics.outstanding.totalOutstanding) === rounded(expected.outstanding.totalOutstanding) && analytics.outstanding.outstandingPatientCount === expected.outstanding.outstandingPatientCount && analytics.outstanding.installmentCount === expected.outstanding.installmentCount,
    serviceTotals: analytics.service.totalVolume === expected.service.totalVolume && rounded(analytics.service.topTests.reduce((sum, row) => sum + row.revenue, 0)) === rounded(expected.service.topTests.reduce((sum, row) => sum + row.revenue, 0)),
    staffTotals: rounded(analytics.staff.reduce((sum, row) => sum + row.revenue, 0)) === rounded(expected.staff.reduce((sum, row) => sum + row.revenue, 0)),
    trendCounts: analytics.trends.dailyCount === expected.trends.daily.length && analytics.trends.monthlyCount === expected.trends.monthly.length && analytics.trends.yearlyCount === expected.trends.yearly.length,
    expenseProfit: rounded(analytics.expense.profit.revenue) === rounded(expected.expense.revenue) && rounded(analytics.expense.profit.expenses) === rounded(expected.expense.expenses) && rounded(analytics.expense.profit.outstanding) === rounded(expected.expense.outstanding) && rounded(analytics.expense.profit.netProfit) === rounded(expected.expense.netProfit),
    inventoryStats: inventoryStatsMatch,
    prStats: same(prRoute.prStats, prLogic.calculatePRStats(prList, orders, appDate))
  };
  console.log(JSON.stringify({ orderCount: orders.length, expenseCount: expenses.length, checks, paymentExpected: expected.payment, paymentActual: analytics.payment, pass: Object.values(checks).every(Boolean) }));
  if (!Object.values(checks).every(Boolean)) process.exitCode = 1;
  storage.closeDb();
} finally {
  db.close();
}
