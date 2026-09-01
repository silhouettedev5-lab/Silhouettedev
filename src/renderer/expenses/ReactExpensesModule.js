"use strict";

const React = require("react");
const ReactDOM = require("react-dom");
const { motion } = require("framer-motion");
const {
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
  totalExpenses,
  updateExpense
} = require("./expenseLogic");
const { loadExpenseData } = require("./storageClient");
const { AssemblyLoader } = require("../shared/CardComponents");
const { ResponsiveTableContainer } = require("../shared/ResponsiveTableContainer");

const h = React.createElement;

function todayString() {
  return new Date().toISOString().slice(0, 10);
}

function renderPortal(node) {
  if (typeof document !== "undefined" && document.body) return ReactDOM.createPortal(node, document.body);
  return node;
}

const sectionMotion = {
  initial: { opacity: 0, y: 24, scale: 0.985 },
  animate: { opacity: 1, y: 0, scale: 1 },
  transition: { duration: 0.46, ease: [0.2, 0.9, 0.2, 1] }
};

function ExpenseSummaryCard({ label, value, subtext, index }) {
  return h(motion.article, {
    className: "expense-summary-card",
    initial: { opacity: 0, y: 22, scale: 0.95 },
    animate: { opacity: 1, y: 0, scale: 1 },
    transition: { duration: 0.42, delay: index * 0.07 }
  },
    h("span", { className: "expense-summary-kicker" }, "Live"),
    h("strong", null, value),
    h("span", null, label),
    subtext ? h("small", null, subtext) : null
  );
}

function ExpenseModal({ mode, expense, defaultDate, currentUser, onSave, onClose }) {
  const isView = mode === "view";
  const [form, setForm] = React.useState(() => ({
    purpose: expense ? expense.purpose : "",
    category: expense ? expense.category : EXPENSE_CATEGORIES[0],
    amount: expense ? String(expense.amount) : "",
    note: expense ? expense.note : "",
    date: expense ? expense.date : defaultDate
  }));
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  function submit(event) {
    event.preventDefault();
    if (isView) return;
    const result = onSave({ ...form, amount: Number(form.amount || 0) });
    if (result && result.ok === false) setError((result.errors || ["Unable to save expense."]).join(" "));
  }

  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal expense-modal-overlay", onClick: onClose },
    h(motion.form, {
      className: "modal-content expense-modal-card",
      onSubmit: submit,
      onClick: (event) => event.stopPropagation(),
      initial: { opacity: 0, y: 24, scale: 0.94 },
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: { duration: 0.24 }
    },
      h("div", { className: "expense-modal-header" },
        h("div", null,
          h("h3", null, isView ? "Expense Details" : expense ? "Edit Expense" : "Add Expense"),
          h("p", null, isView ? expense.id : `Created by ${currentUser.fullName || currentUser.username || "Staff"}`)
        ),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Cancel")
      ),
      error ? h("div", { className: "module-error" }, error) : null,
      h("div", { className: "expense-form-grid" },
        h("label", null, "Expense Purpose *", h("input", { value: form.purpose, disabled: isView, onChange: (event) => setForm((prev) => ({ ...prev, purpose: event.target.value })) })),
        h("label", null, "Category *", h("select", { value: form.category, disabled: isView, onChange: (event) => setForm((prev) => ({ ...prev, category: event.target.value })) },
          EXPENSE_CATEGORIES.map((category) => h("option", { key: category, value: category }, category))
        )),
        h("label", null, "Amount (NGN) *", h("input", { type: "number", min: "0", step: "0.01", value: form.amount, disabled: isView, onChange: (event) => setForm((prev) => ({ ...prev, amount: event.target.value })) })),
        h("label", null, "Expense Date", h("input", { type: "date", value: form.date, disabled: isView, onChange: (event) => setForm((prev) => ({ ...prev, date: event.target.value })) })),
        h("label", { className: "expense-note-field" }, "Optional Note", h("textarea", { value: form.note, disabled: isView, rows: 4, onChange: (event) => setForm((prev) => ({ ...prev, note: event.target.value })) }))
      ),
      h("div", { className: "modal-footer-actions" },
        !isView ? h("button", { type: "submit", className: "react-primary-button expense-save-button" }, "Save Expense") : null,
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Cancel")
      )
    )
  ));
}

function ExportPreviewModal({ preview, onClose, onDownload }) {
  const isHtml = preview && preview.type === "text/html";
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal", onClick: onClose },
    h("div", { className: "modal-content expense-modal-card expense-export-preview", onClick: (event) => event.stopPropagation() },
      h("div", { className: "expense-modal-header" },
        h("div", null, h("h3", null, "Export Expenses"), h("p", null, preview.name)),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Cancel")
      ),
      isHtml ? h("iframe", { title: "Expense report preview", srcDoc: preview.content }) : h("pre", null, preview.content),
      h("div", { className: "modal-footer-actions" },
        h("button", { type: "button", className: "react-primary-button", onClick: onDownload }, "Download"),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Cancel")
      )
    )
  ));
}

function DeleteExpenseModal({ expense, onConfirm, onClose }) {
  if (!expense) return null;
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal expense-delete-overlay", onClick: onClose },
    h(motion.div, {
      className: "modal-content expense-delete-card",
      onClick: (event) => event.stopPropagation(),
      initial: { opacity: 0, y: 20, scale: 0.94 },
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: { duration: 0.22 }
    },
      h("div", { className: "expense-delete-icon" }, "!"),
      h("div", { className: "expense-modal-header expense-delete-header" },
        h("div", null,
          h("h3", null, "Delete Expense"),
          h("p", null, "This record will be removed from the expense history.")
        )
      ),
      h("div", { className: "expense-delete-summary" },
        h("div", null, h("span", null, "Purpose"), h("strong", null, expense.purpose || "-")),
        h("div", null, h("span", null, "Category"), h("strong", null, expense.category || "-")),
        h("div", null, h("span", null, "Date"), h("strong", null, expense.date || "-")),
        h("div", null, h("span", null, "Amount"), h("strong", null, formatCurrency(expense.amount || 0)))
      ),
      h("div", { className: "modal-footer-actions" },
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Cancel"),
        h("button", { type: "button", className: "react-secondary-button danger", onClick: () => onConfirm(expense) }, "Delete Expense")
      )
    )
  ));
}
function ExpenseTimeline({ expenses, selectedDate }) {
  const total = totalExpenses(expenses);
  return h(motion.section, { className: "expense-panel expense-timeline-panel", ...sectionMotion },
    h("div", { className: "expense-section-header" },
      h("div", null, h("h3", null, "Today's Expense Timeline"), h("p", null, selectedDate)),
      h("strong", null, formatCurrency(total))
    ),
    h("div", { className: "expense-timeline-list" },
      expenses.length === 0 ? h("div", { className: "module-empty" }, "No expenses recorded for this day.") :
        expenses.map((expense, index) => h("article", { key: expense.id, className: "expense-timeline-item", style: { animationDelay: `${index * 70}ms` } },
          h("span", { className: "expense-dot" }),
          h("div", null, h("strong", null, expense.purpose), h("small", null, `${expense.category} - ${expense.createdBy}`)),
          h("b", null, formatCurrency(expense.amount))
        ))
    ),
    h("div", { className: "expense-total-row" }, h("span", null, "Today's Total:"), h("strong", null, formatCurrency(total)))
  );
}

function ExpenseHistory({ rows, isAdmin, onView, onEdit, onDelete }) {
  return h(motion.section, { className: "expense-panel", ...sectionMotion, transition: { ...sectionMotion.transition, delay: 0.14 } },
    h("div", { className: "expense-section-header" },
      h("div", null, h("h3", null, "Expense History"), h("p", null, "Historical records and backdated entries")),
      h("span", null, `${rows.length} record${rows.length === 1 ? "" : "s"}`)
    ),
    h(ResponsiveTableContainer, { className: "expense-table-wrap", label: "Expense history table" },
      rows.length === 0 ? h("div", { className: "module-empty" }, "No expense records found for the selected filter.") :
        h("table", { className: "module-table expense-table" },
          h("thead", null, h("tr", null,
            h("th", null, "Date"),
            h("th", null, "Purpose"),
            h("th", null, "Category"),
            h("th", null, "Amount"),
            h("th", null, "Created By"),
            h("th", null, "Actions")
          )),
          h("tbody", null, rows.map((expense) => h("tr", { key: expense.id },
            h("td", null, expense.date),
            h("td", null, h("strong", null, expense.purpose)),
            h("td", null, expense.category),
            h("td", null, formatCurrency(expense.amount)),
            h("td", null, expense.createdBy),
            h("td", null, h("div", { className: "module-actions expense-row-actions" },
              h("button", { type: "button", className: "react-secondary-button", onClick: () => onView(expense) }, "View"),
              isAdmin ? h("button", { type: "button", className: "react-secondary-button", onClick: () => onEdit(expense) }, "Edit") : null,
              isAdmin ? h("button", { type: "button", className: "react-secondary-button danger", onClick: () => onDelete(expense) }, "Delete") : null
            ))
          )))
        )
    )
  );
}

function MiniChart({ title, rows, type = "bar" }) {
  const max = Math.max(...rows.map((row) => Number(row.value || 0)), 1);
  return h("article", { className: "expense-chart-card" },
    h("h4", null, title),
    type === "pie" ? h("div", { className: "expense-pie", style: { background: `conic-gradient(${rows.map((row, index) => `hsl(${205 + index * 38} 78% 52%) 0 ${Math.max(2, (row.value / max) * 100)}%`).join(", ")})` } }) :
      h("div", { className: "expense-mini-bars" }, rows.slice(0, 8).map((row, index) => h("div", { key: `${row.label}-${index}` },
        h("span", null, row.label),
        h("i", { style: { width: `${Math.max(4, (Number(row.value || 0) / max) * 100)}%` }, title: `${row.label}: ${row.display || row.value}` })
      ))),
    h("div", { className: "expense-chart-legend" }, rows.slice(0, 4).map((row) => h("span", { key: row.label }, `${row.label}: ${row.display || row.value}`)))
  );
}

function ExpenseAnalyticsStrip({ expenses, orders, analytics }) {
  const categories = expenseCategoryTotals(expenses);
  const trend = expenseTrend(expenses).slice(-8);
  const monthly = expenseTrend(expenses, "month").slice(-8);
  const profit = analytics || calculateProfitMetrics(orders, expenses);
  return h(motion.section, { className: "expense-panel expense-analytics-panel", ...sectionMotion, transition: { ...sectionMotion.transition, delay: 0.22 } },
    h("div", { className: "expense-section-header" },
      h("div", null, h("h3", null, "Expense Analytics"), h("p", null, "Category, trend, and profit snapshot")),
      h("strong", null, `Net Profit ${formatCurrency(profit.netProfit)}`)
    ),
    h("div", { className: "expense-chart-grid" },
      h(MiniChart, { title: "Expense by Category", rows: categories, type: "pie" }),
      h(MiniChart, { title: "Expense Trend", rows: trend }),
      h(MiniChart, { title: "Monthly Expense Comparison", rows: monthly }),
      h(MiniChart, { title: "Category Distribution", rows: categories })
    ),
    h("div", { className: "expense-profit-grid" },
      h("div", null, h("span", null, "Revenue"), h("strong", null, formatCurrency(profit.revenue))),
      h("div", null, h("span", null, "Expenses"), h("strong", null, formatCurrency(profit.expenses))),
      h("div", null, h("span", null, "Outstanding"), h("strong", null, formatCurrency(profit.outstanding))),
      h("div", null, h("span", null, "Net Profit"), h("strong", null, formatCurrency(profit.netProfit)))
    )
  );
}

function ReactExpensesModule({ currentUser, electronAPI, initialData }) {
  const [data, setData] = React.useState(initialData || null);
  const [loading, setLoading] = React.useState(!initialData);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState("");
  const [selectedDate, setSelectedDate] = React.useState(todayString());
  const [range, setRange] = React.useState({ start: "", end: "" });
  const [modal, setModal] = React.useState(null);
  const [preview, setPreview] = React.useState(null);
  const [deleteTarget, setDeleteTarget] = React.useState(null);
  const user = currentUser || { fullName: "React Shell User", role: "Staff" };
  const hasLoadedRef = React.useRef(Boolean(initialData));
  const loadRequestRef = React.useRef(0);

  async function load() {
    if (initialData) {
      setData({ ...initialData, expenses: initialData.expenses || [] });
      setLoading(false);
      hasLoadedRef.current = true;
      return;
    }
    const requestId = ++loadRequestRef.current;
    if (hasLoadedRef.current) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const nextData = await loadExpenseData(electronAPI, { date: selectedDate });
      if (requestId !== loadRequestRef.current) return;
      setData(nextData);
      hasLoadedRef.current = true;
    } catch (err) {
      if (requestId === loadRequestRef.current) setError(err.message || "Unable to load expenses.");
    } finally {
      if (requestId === loadRequestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }

  React.useEffect(() => { load(); }, [selectedDate]);

  async function persist(result) {
    const operation = String(result.audit?.action || "").startsWith("CREATE") ? "create" : String(result.audit?.action || "").startsWith("DELETE") ? "delete" : "update";
    const saved = await electronAPI.mutateEntity({ entity: "expense", operation, item: result.expense, audit: result.audit, currentUser: user });
    if (!saved || saved.success === false) throw new Error(saved?.error || "Unable to save expense changes.");
    const nextData = {
      ...data,
      expenses: result.expenses,
      auditLog: appendAuditLog(data.auditLog, result.audit, user)
    };
    setData(nextData);
    // Re-read this route's compact order-derived metrics after commit. This
    // avoids retaining historical orders solely to refresh the profit strip.
    const refreshed = await loadExpenseData(electronAPI, { date: selectedDate });
    setData(refreshed);
    if (typeof window !== "undefined") {
      window.SilhouetteReactData = refreshed;
      window.dispatchEvent(new CustomEvent("silhouette-data-updated", { detail: { data: refreshed } }));
    }
    return refreshed;
  }

  async function handleSave(form) {
    const result = modal && modal.expense
      ? updateExpense(data.expenses, modal.expense.id, form, user)
      : createExpense(data.expenses, form, user);
    if (!result.ok) return result;
    await persist(result);
    setSelectedDate(result.expense.date);
    setModal(null);
    return result;
  }

  function handleDelete(expense) {
    setDeleteTarget(expense);
  }

  async function confirmDelete(expense) {
    const result = deleteExpense(data.expenses, expense.id, user);
    if (!result.ok) {
      setError((result.errors || ["Unable to delete expense."]).join(" "));
      return;
    }
    await persist(result);
    setDeleteTarget(null);
  }

  function openExport(type) {
    const rows = range.start || range.end ? filterExpensesByRange(data.expenses, range) : data.expenses;
    if (type === "print") {
      setPreview({ name: "expense-report.html", type: "text/html", content: buildExpenseReportHtml(rows, data.companyProfile) });
      return;
    }
    setPreview({ name: type === "excel" ? "expenses-excel-compatible.csv" : "expenses.csv", type: "text/csv", content: buildExpenseCsv(rows) });
  }

  function downloadPreview() {
    if (!preview || typeof window === "undefined" || !window.Blob) return;
    const blob = new Blob([preview.content], { type: preview.type });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = preview.name;
    anchor.click();
    window.URL.revokeObjectURL(url);
    setPreview(null);
  }

  if (loading && !data) return h(AssemblyLoader, { className: "react-module", panels: 8 });
  if (error && !data) return h("section", { className: "react-placeholder-view" }, h("h2", null, "Expenses"), h("p", null, error), h("button", { type: "button", className: "react-secondary-button", onClick: () => setError("") }, "Dismiss"));
  if (!canViewExpenses(user)) return h("section", { className: "react-placeholder-view" }, h("h2", null, "Expenses"), h("p", null, "Access Denied: You do not have permission to view expenses."));

  const expenses = data.expenses || [];
  const summary = calculateExpenseSummary(expenses);
  const todayRows = filterExpensesByDate(expenses, selectedDate);
  const historyRows = range.start || range.end ? filterExpensesByRange(expenses, range) : filterExpensesByRange(expenses, { start: "", end: "" });
  const isAdmin = canManageExpense(user);

  return h(motion.section, { className: "react-module react-expenses", initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.28 } },
    h("div", { className: "expenses-hero" },
      h("div", null, h("h2", null, "Expenses"), h("p", null, "Track and manage clinic operational expenses.")),
      h("div", { className: "expenses-action-island" },
        h("button", { type: "button", className: "react-primary-button", onClick: () => setModal({ mode: "add" }) }, "Add Expense"),
        h("label", null, h("span", null, "Calendar Filter"), h("input", { type: "date", value: selectedDate, onChange: (event) => setSelectedDate(event.target.value) })),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => openExport("csv") }, "CSV"),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => openExport("excel") }, "Excel"),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => openExport("print") }, "Printable Report"),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => setSelectedDate(todayString()) }, "Today"),
        refreshing ? h("span", { className: "module-muted", role: "status" }, "Updating...") : null,
        h("button", { type: "button", className: "react-secondary-button", onClick: load, disabled: refreshing }, "Refresh")
      )
    ),
    error ? h("div", { className: "module-error" }, error) : null,
    h("div", { className: "expense-summary-grid" },
      h(ExpenseSummaryCard, { label: "Today's Expenses", value: formatCurrency(summary.today), subtext: selectedDate, index: 0 }),
      h(ExpenseSummaryCard, { label: "Weekly Expenses", value: formatCurrency(summary.weekly), subtext: "Current week", index: 1 }),
      h(ExpenseSummaryCard, { label: "Monthly Expenses", value: formatCurrency(summary.monthly), subtext: "Current month", index: 2 }),
      h(ExpenseSummaryCard, { label: "Yearly Expenses", value: formatCurrency(summary.yearly), subtext: "Current year", index: 3 })
    ),
    h(ExpenseTimeline, { expenses: todayRows, selectedDate }),
    h("section", { className: "expense-panel expense-filter-panel" },
      h("div", { className: "expense-section-header" }, h("div", null, h("h3", null, "History Filter"), h("p", null, "Filter historical expenses by date"))),
      h("div", { className: "expense-form-grid compact" },
        h("label", null, "Start Date", h("input", { type: "date", value: range.start, onChange: (event) => setRange((prev) => ({ ...prev, start: event.target.value })) })),
        h("label", null, "End Date", h("input", { type: "date", value: range.end, onChange: (event) => setRange((prev) => ({ ...prev, end: event.target.value })) })),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => setRange({ start: "", end: "" }) }, "Clear Filter")
      )
    ),
    h(ExpenseHistory, {
      rows: historyRows,
      isAdmin,
      onView: (expense) => setModal({ mode: "view", expense }),
      onEdit: (expense) => setModal({ mode: "edit", expense }),
      onDelete: handleDelete
    }),
    h(ExpenseAnalyticsStrip, { expenses, orders: data.orders || [], analytics: data.expenseAnalytics || null }),
    modal ? h(ExpenseModal, {
      mode: modal.mode,
      expense: modal.expense,
      defaultDate: selectedDate || todayString(),
      currentUser: user,
      onSave: handleSave,
      onClose: () => setModal(null)
    }) : null,
    deleteTarget ? h(DeleteExpenseModal, { expense: deleteTarget, onClose: () => setDeleteTarget(null), onConfirm: confirmDelete }) : null,
    preview ? h(ExportPreviewModal, { preview, onClose: () => setPreview(null), onDownload: downloadPreview }) : null
  );
}

module.exports = {
  ExpenseAnalyticsStrip,
  ExpenseHistory,
  ExpenseModal,
  DeleteExpenseModal,
  ExpenseSummaryCard,
  ExpenseTimeline,
  ReactExpensesModule
};



