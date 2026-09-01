"use strict";

// Disposable-profile verification for the Phase 7B dashboard backdate
// repair. Compares storage.loadDashboardData(date) against an
// independent, JS-side authoritative calculation that buckets each order
// by LOCAL calendar date (the clinic's business date), for several
// dynamically-discovered dates including a zero-data date.
const path = require("path");
const Database = require("better-sqlite3");
const { createStorage } = require("../storage");

const userDataPath = path.resolve(process.argv[2] || "");
if (!userDataPath) throw new Error("Usage: electron scripts/verify-phase7b-dashboard-dates.js <disposable-user-data-path>");

const db = new Database(path.join(userDataPath, "storage", "silhouette.db"), { readonly: true });
const storage = createStorage({ userDataPath, legacyFilePath: path.join(userDataPath, "config.json") });

function toLocalDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const allOrders = db.prepare("SELECT date, time, total, discount, status, balance, payment_status FROM orders").all();
const allExpenses = db.prepare("SELECT date, amount FROM expenses").all();

function authoritativeCards(dateKey) {
  const month = dateKey.slice(0, 7);
  const dayOrders = allOrders.filter((o) => toLocalDateKey(o.date) === dateKey);
  const monthOrders = allOrders.filter((o) => toLocalDateKey(o.date).slice(0, 7) === month);
  const dayExpenses = allExpenses.filter((e) => String(e.date || "").slice(0, 10) === dateKey);
  const monthExpenses = allExpenses.filter((e) => String(e.date || "").slice(0, 7) === month);
  const todaysRevenue = dayOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
  const todaysExpenses = dayExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const monthlyRevenue = monthOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
  const monthlyExpenses = monthExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  return {
    todaysRevenue,
    todaysPatients: dayOrders.length,
    todaysDiscounts: dayOrders.reduce((sum, o) => sum + Number(o.discount || 0), 0),
    todaysFullPayments: dayOrders.filter((o) => o.status === "PAID").length,
    todaysOutstanding: dayOrders.reduce((sum, o) => sum + Number(o.balance || 0), 0),
    todaysOutstandingPatients: dayOrders.filter((o) => o.payment_status === "installment" && Number(o.balance || 0) > 0).length,
    todaysExpenses,
    todaysProfit: todaysRevenue - todaysExpenses,
    monthlyExpenses,
    monthlyProfit: monthlyRevenue - monthlyExpenses
  };
}

function cardsMatch(expected, actual) {
  return Object.keys(expected).every((key) => Number(expected[key].toFixed ? expected[key].toFixed(6) : expected[key]) === Number(Number(actual[key] || 0).toFixed(6)));
}

const localCounts = new Map();
allOrders.forEach((o) => {
  const key = toLocalDateKey(o.date);
  localCounts.set(key, (localCounts.get(key) || 0) + 1);
});
const byCount = Array.from(localCounts.entries()).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]);
const byDateAsc = Array.from(localCounts.keys()).filter((k) => k).sort();

const testDates = [];
if (byCount[0]) testDates.push({ label: "busiest-date", date: byCount[0][0] });
if (byDateAsc.length) testDates.push({ label: "earliest-historical-date", date: byDateAsc[0] });
if (byDateAsc.length) testDates.push({ label: "most-recent-date", date: byDateAsc[byDateAsc.length - 1] });
const midMonth = Array.from(new Set(byDateAsc.map((d) => d.slice(0, 7))))[Math.floor(new Set(byDateAsc.map((d) => d.slice(0, 7))).size / 2)];
const midDate = byDateAsc.find((d) => d.slice(0, 7) === midMonth);
if (midDate) testDates.push({ label: "another-month-with-data", date: midDate });
// A date guaranteed to have zero orders: one day before the earliest.
if (byDateAsc.length) {
  const before = new Date(`${byDateAsc[0]}T00:00:00`);
  before.setDate(before.getDate() - 30);
  testDates.push({ label: "zero-data-date", date: toLocalDateKey(before) });
}

const results = testDates.map((testCase) => {
  const dto = storage.loadDashboardData({ date: testCase.date });
  const expectedCards = authoritativeCards(testCase.date);
  const actualCards = dto.dashboardSummary.cards;
  const detailOrdersExpectedCount = allOrders.filter((o) => toLocalDateKey(o.date) === testCase.date).length;
  return {
    label: testCase.label,
    date: testCase.date,
    expectedTodaysPatients: expectedCards.todaysPatients,
    actualTodaysPatients: actualCards.todaysPatients,
    detailOrdersReturned: dto.orders.length,
    detailOrdersExpectedCount,
    cardsMatch: cardsMatch(expectedCards, actualCards),
    detailOrdersMatch: dto.orders.length === detailOrdersExpectedCount,
    pass: cardsMatch(expectedCards, actualCards) && dto.orders.length === detailOrdersExpectedCount
  };
});

console.log(JSON.stringify({ totalOrders: allOrders.length, totalExpenses: allExpenses.length, results, pass: results.every((r) => r.pass) }, null, 2));
if (!results.every((r) => r.pass)) process.exitCode = 1;

storage.closeDb();
db.close();
