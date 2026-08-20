"use strict";

const EXPENSE_CATEGORIES = Object.freeze([
  "Fuel",
  "Electricity",
  "Internet",
  "Maintenance",
  "Consumables",
  "Transportation",
  "Logistics",
  "Airtime",
  "Staff Welfare",
  "Equipment",
  "Others",
  "Miscellaneous"
]);

function toDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toDateString(value) {
  const date = toDate(value);
  return date ? date.toISOString().slice(0, 10) : "";
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2
  }).format(Number(amount || 0));
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeExpense(expense = {}) {
  return {
    id: normalizeText(expense.id),
    date: toDateString(expense.date),
    purpose: normalizeText(expense.purpose),
    category: normalizeText(expense.category) || "Miscellaneous",
    amount: Number(expense.amount || 0),
    note: normalizeText(expense.note),
    createdBy: normalizeText(expense.createdBy) || "Unknown",
    createdAt: expense.createdAt || new Date().toISOString()
  };
}

function getExpenses(expenses = []) {
  return (expenses || []).map(normalizeExpense).filter((expense) => expense.id && expense.date);
}

function getNextExpenseId(expenses = []) {
  const max = getExpenses(expenses).reduce((highest, expense) => {
    const match = String(expense.id || "").match(/^EXP-(\d+)$/i);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `EXP-${String(max + 1).padStart(3, "0")}`;
}

function validateExpense(input = {}) {
  const purpose = normalizeText(input.purpose);
  const category = normalizeText(input.category);
  const amount = Number(input.amount || 0);
  const date = toDateString(input.date);
  const errors = [];

  if (!purpose) errors.push("Expense purpose is required.");
  if (!category) errors.push("Category is required.");
  if (!Number.isFinite(amount) || amount <= 0) errors.push("Amount must be greater than zero.");
  if (!date) errors.push("Expense date is required.");

  return { ok: errors.length === 0, errors, expense: { purpose, category, amount, date, note: normalizeText(input.note) } };
}

function createdByFor(user = {}) {
  return normalizeText(user.fullName) || normalizeText(user.username) || "Unknown";
}

function appendAuditLog(auditLog = [], audit, currentUser = {}, now = new Date()) {
  if (!audit) return auditLog || [];
  return [{
    id: (auditLog || []).length + 1,
    timestamp: now.toISOString(),
    user: createdByFor(currentUser),
    role: currentUser.role || "Unknown",
    action: audit.action,
    details: audit.details
  }, ...(auditLog || [])];
}

function canViewExpenses(user) {
  return Boolean(user && (user.role === "Admin" || user.role === "Staff"));
}

function canManageExpense(user) {
  return Boolean(user && user.role === "Admin");
}

function createExpense(expenses = [], input = {}, user = {}, now = new Date()) {
  const validation = validateExpense(input);
  if (!validation.ok) return validation;
  const expense = {
    id: getNextExpenseId(expenses),
    ...validation.expense,
    createdBy: createdByFor(user),
    createdAt: now.toISOString()
  };
  return {
    ok: true,
    expense,
    expenses: [expense, ...getExpenses(expenses)],
    audit: { action: "CREATE_EXPENSE", details: `Added expense ${expense.id}: ${expense.purpose} (${formatCurrency(expense.amount)}).` }
  };
}

function updateExpense(expenses = [], id, input = {}, user = {}) {
  if (!canManageExpense(user)) return { ok: false, errors: ["Only admins can edit expense records."] };
  const validation = validateExpense(input);
  if (!validation.ok) return validation;
  const existing = getExpenses(expenses).find((expense) => expense.id === id);
  if (!existing) return { ok: false, errors: ["Expense record not found."] };
  const updated = { ...existing, ...validation.expense };
  return {
    ok: true,
    expense: updated,
    expenses: getExpenses(expenses).map((expense) => expense.id === id ? updated : expense),
    audit: { action: "UPDATE_EXPENSE", details: `Edited expense ${id}: ${updated.purpose} (${formatCurrency(updated.amount)}).` }
  };
}

function deleteExpense(expenses = [], id, user = {}) {
  if (!canManageExpense(user)) return { ok: false, errors: ["Only admins can delete expense records."] };
  const existing = getExpenses(expenses).find((expense) => expense.id === id);
  if (!existing) return { ok: false, errors: ["Expense record not found."] };
  return {
    ok: true,
    expense: existing,
    expenses: getExpenses(expenses).filter((expense) => expense.id !== id),
    audit: { action: "DELETE_EXPENSE", details: `Deleted expense ${id}: ${existing.purpose} (${formatCurrency(existing.amount)}).` }
  };
}

function rangeBounds(appDate = new Date()) {
  const date = toDate(appDate) || new Date();
  const day = toDateString(date);
  const weekStart = new Date(date);
  weekStart.setDate(date.getDate() - date.getDay());
  weekStart.setHours(0, 0, 0, 0);
  const month = date.getMonth();
  const year = date.getFullYear();
  return { day, weekStart, month, year, date };
}

function calculateExpenseSummary(expenses = [], appDate = new Date()) {
  const bounds = rangeBounds(appDate);
  const totals = { today: 0, weekly: 0, monthly: 0, yearly: 0 };
  getExpenses(expenses).forEach((expense) => {
    const date = toDate(expense.date);
    if (!date) return;
    const amount = Number(expense.amount || 0);
    if (toDateString(date) === bounds.day) totals.today += amount;
    if (date >= bounds.weekStart && date <= bounds.date) totals.weekly += amount;
    if (date.getMonth() === bounds.month && date.getFullYear() === bounds.year) totals.monthly += amount;
    if (date.getFullYear() === bounds.year) totals.yearly += amount;
  });
  return totals;
}

function filterExpensesByDate(expenses = [], date) {
  const dateString = toDateString(date);
  return getExpenses(expenses).filter((expense) => expense.date === dateString).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

function filterExpensesByRange(expenses = [], range = {}) {
  const start = range.start ? new Date(`${range.start}T00:00:00`) : null;
  const end = range.end ? new Date(`${range.end}T23:59:59`) : null;
  return getExpenses(expenses).filter((expense) => {
    const date = toDate(expense.date);
    if (!date) return false;
    return (!start || date >= start) && (!end || date <= end);
  }).sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)));
}

function totalExpenses(expenses = []) {
  return getExpenses(expenses).reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
}

function expenseCategoryTotals(expenses = []) {
  const totals = {};
  getExpenses(expenses).forEach((expense) => {
    totals[expense.category] = (totals[expense.category] || 0) + Number(expense.amount || 0);
  });
  return Object.entries(totals).map(([label, value]) => ({ label, value, display: formatCurrency(value) })).sort((a, b) => b.value - a.value);
}

function expenseTrend(expenses = [], key = "date") {
  const totals = {};
  getExpenses(expenses).forEach((expense) => {
    const date = toDate(expense.date);
    if (!date) return;
    const day = toDateString(date);
    const period = key === "month" ? day.slice(0, 7) : day;
    totals[period] = (totals[period] || 0) + Number(expense.amount || 0);
  });
  return Object.entries(totals).sort((a, b) => a[0].localeCompare(b[0])).map(([label, value]) => ({ label, value, display: formatCurrency(value) }));
}

function calculateRevenueSummary(orders = [], appDate = new Date()) {
  const bounds = rangeBounds(appDate);
  const totals = { today: 0, monthly: 0 };
  (orders || []).forEach((order) => {
    const date = toDate(order.date);
    if (!date) return;
    const amount = Number(order.total || 0);
    if (toDateString(date) === bounds.day) totals.today += amount;
    if (date.getMonth() === bounds.month && date.getFullYear() === bounds.year) totals.monthly += amount;
  });
  return totals;
}

function calculateOutstanding(orders = []) {
  return (orders || []).reduce((sum, order) => sum + Number(order.balance || 0), 0);
}

function calculateProfitMetrics(orders = [], expenses = [], appDate = new Date()) {
  const revenue = calculateRevenueSummary(orders, appDate);
  const expenseSummary = calculateExpenseSummary(expenses, appDate);
  return {
    todaysExpenses: expenseSummary.today,
    todaysProfit: revenue.today - expenseSummary.today,
    monthlyExpenses: expenseSummary.monthly,
    monthlyProfit: revenue.monthly - expenseSummary.monthly,
    revenue: revenue.monthly,
    expenses: expenseSummary.monthly,
    outstanding: calculateOutstanding(orders),
    netProfit: revenue.monthly - expenseSummary.monthly
  };
}

function buildExpenseCsv(expenses = []) {
  const rows = [
    ["Date", "Purpose", "Category", "Amount", "Note", "Created By"],
    ...getExpenses(expenses).map((expense) => [expense.date, expense.purpose, expense.category, expense.amount, expense.note, expense.createdBy])
  ];
  return rows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
}

function buildExpenseReportHtml(expenses = [], companyProfile = {}) {
  const rows = getExpenses(expenses);
  const total = totalExpenses(rows);
  return `<!doctype html><html><head><title>Expense Report</title><style>body{font-family:Arial,sans-serif;color:#111827}table{width:100%;border-collapse:collapse}th,td{border:1px solid #d1d5db;padding:8px;text-align:left}th{background:#eff6ff}.right{text-align:right}</style></head><body><h1>Expense Report</h1><p><strong>${companyProfile.name || "Silhouette"}</strong></p><table><thead><tr><th>Date</th><th>Purpose</th><th>Category</th><th>Amount</th><th>Note</th><th>Created By</th></tr></thead><tbody>${rows.map((expense) => `<tr><td>${expense.date}</td><td>${expense.purpose}</td><td>${expense.category}</td><td class="right">${formatCurrency(expense.amount)}</td><td>${expense.note || ""}</td><td>${expense.createdBy}</td></tr>`).join("")}</tbody></table><h2>Total: ${formatCurrency(total)}</h2></body></html>`;
}

module.exports = {
  EXPENSE_CATEGORIES,
  appendAuditLog,
  buildExpenseCsv,
  buildExpenseReportHtml,
  calculateExpenseSummary,
  calculateProfitMetrics,
  canManageExpense,
  canViewExpenses,
  createExpense,
  deleteExpense,
  expenseCategoryTotals,
  expenseTrend,
  filterExpensesByDate,
  filterExpensesByRange,
  formatCurrency,
  getExpenses,
  toDateString,
  totalExpenses,
  updateExpense,
  validateExpense
};
