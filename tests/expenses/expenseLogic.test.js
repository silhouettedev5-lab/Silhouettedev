"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToString } = require("react-dom/server");

const {
  buildExpenseCsv,
  calculateExpenseSummary,
  calculateProfitMetrics,
  canManageExpense,
  createExpense,
  deleteExpense,
  expenseCategoryTotals,
  filterExpensesByDate,
  updateExpense
} = require("../../src/renderer/expenses/expenseLogic");
const { loadExpenseData } = require("../../src/renderer/expenses/storageClient");
const { ReactExpensesModule } = require("../../src/renderer/expenses/ReactExpensesModule");

const expenses = [
  { id: "EXP-001", date: "2026-05-26", purpose: "Generator Fuel", category: "Fuel", amount: 15000, note: "Diesel refill", createdBy: "Admin", createdAt: "2026-05-26T08:00:00.000Z" },
  { id: "EXP-002", date: "2026-05-24", purpose: "Printer Ink", category: "Consumables", amount: 8500, note: "", createdBy: "Staff", createdAt: "2026-05-24T08:00:00.000Z" },
  { id: "EXP-003", date: "2026-05-20", purpose: "Internet Subscription", category: "Internet", amount: 12000, note: "", createdBy: "Admin", createdAt: "2026-05-20T08:00:00.000Z" }
];

const orders = [
  { id: "o1", date: "2026-05-26", total: 500000, balance: 25000 },
  { id: "o2", date: "2026-05-10", total: 100000, balance: 0 }
];

test("expense creation, edit, delete, and permissions are deterministic", () => {
  const user = { fullName: "Admin User", role: "Admin" };
  const created = createExpense(expenses, {
    purpose: "Staff Refreshments",
    category: "Staff Welfare",
    amount: 5000,
    date: "2026-05-26",
    note: "Meeting"
  }, user, new Date("2026-05-26T12:00:00.000Z"));

  assert.equal(created.ok, true);
  assert.equal(created.expense.id, "EXP-004");
  assert.equal(created.expense.createdBy, "Admin User");

  const updated = updateExpense(created.expenses, "EXP-004", { ...created.expense, amount: 6000 }, user);
  assert.equal(updated.ok, true);
  assert.equal(updated.expense.amount, 6000);

  assert.equal(canManageExpense({ role: "Staff" }), false);
  assert.equal(updateExpense(updated.expenses, "EXP-004", updated.expense, { role: "Staff" }).ok, false);
  assert.equal(deleteExpense(updated.expenses, "EXP-004", user).ok, true);
});

test("expense summaries, date filtering, category analytics, and profit rules match requirements", () => {
  const summary = calculateExpenseSummary(expenses, new Date("2026-05-26T12:00:00.000Z"));
  assert.equal(summary.today, 15000);
  assert.equal(summary.monthly, 35500);
  assert.equal(summary.yearly, 35500);
  assert.equal(filterExpensesByDate(expenses, "2026-05-24").length, 1);
  assert.equal(expenseCategoryTotals(expenses)[0].label, "Fuel");

  const profit = calculateProfitMetrics(orders, expenses, new Date("2026-05-26T12:00:00.000Z"));
  assert.equal(profit.revenue, 600000);
  assert.equal(profit.expenses, 35500);
  assert.equal(profit.outstanding, 25000);
  assert.equal(profit.netProfit, 564500);
});

test("expense export and storage adapter use bridge-shaped data only", async () => {
  assert.match(buildExpenseCsv(expenses), /Generator Fuel/);
  const data = await loadExpenseData({
    async loadData() {
      return { users: [], prList: [], inventory: [], orders, expenses, auditLog: [], drafts: [], companyProfile: {} };
    }
  });
  assert.equal(data.expenses.length, 3);
});

test("React expenses module renders page, action bar, summary, timeline, and history", () => {
  const html = renderToString(React.createElement(ReactExpensesModule, {
    currentUser: { fullName: "Admin", role: "Admin" },
    initialData: { users: [], prList: [], inventory: [], orders, expenses, auditLog: [], drafts: [], companyProfile: {} }
  }));

  assert.match(html, /Expenses/);
  assert.match(html, /Track and manage clinic operational expenses/);
  assert.match(html, /Add Expense/);
  assert.match(html, /Expense History/);
});
