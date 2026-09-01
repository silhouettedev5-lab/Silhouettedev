"use strict";

const React = require("react");
const ReactDOM = require("react-dom");
const { motion } = require("framer-motion");
const {
  AlertTriangle,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ClipboardPlus,
  CreditCard,
  FolderOpen,
  Landmark,
  Megaphone,
  Package,
  Percent,
  Receipt,
  Settings,
  Sparkles,
  Users,
  Wallet,
  ArrowRight
} = require("lucide-react");
const {
  buildDashboardViewModel,
  changeDailySummaryDate,
  formatCurrency,
  getPatientsByPaymentMethod,
  getQuickStatPatients
} = require("./dashboardLogic");
const { loadDashboardData } = require("./storageClient");
const { ResponsiveTableContainer } = require("../shared/ResponsiveTableContainer");

const h = React.createElement;

function dashboardDebugLog(message) {
  if (typeof window !== "undefined" && window.__SILHOUETTE_DEBUG_PERF === true) console.info(message);
}

function renderPortal(node) {
  if (typeof document !== "undefined" && document.body) return ReactDOM.createPortal(node, document.body);
  return node;
}

const sectionMotion = {};

const cardMotion = {
  whileHover: { y: -2 },
  transition: { duration: 0.12 }
};

const QUICK_STAT_META = {
  revenue: { label: "Today's Revenue", icon: "wallet", tone: "blue" },
  patients: { label: "Today's Patients", icon: "users", tone: "purple" },
  discounts: { label: "Today's Discounts", icon: "percent", tone: "green" },
  fullPayments: { label: "Today's Full Payments", icon: "receipt", tone: "orange" },
  outstanding: { label: "Today's Outstanding Payments", icon: "alertTriangle", tone: "pink" },
  todaysExpenses: { label: "Today's Expenses", icon: "wallet", tone: "cyan" },
  todaysProfit: { label: "Today's Profit", icon: "barChart3", tone: "green" },
  monthlyExpenses: { label: "Monthly Expenses", icon: "receipt", tone: "orange" },
  monthlyProfit: { label: "Monthly Profit", icon: "wallet", tone: "blue" }
};

const NAV_CARD_META = {
  "/billing": { icon: "clipboardPlus", tone: "indigo", label: "New Patient Entry", description: "Start a new billing process" },
  "/records": { icon: "folderOpen", tone: "blue", label: "Patient Records", description: "View & manage records" },
  "/inventory": { icon: "package", tone: "green", label: "Inventory", description: "Manage tests & inventory" },
  "/pr-management": { icon: "megaphone", tone: "rose", label: "PR Management", description: "Manage professionals" },
  "/analysis": { icon: "barChart3", tone: "amber", label: "Analytics", description: "View reports & insights" },
  "/expenses": { icon: "wallet", tone: "blue", label: "Expenses", description: "Track clinic expenses" },
  "/settings": { icon: "settings", tone: "slate", label: "Staff Management", description: "Manage staff access" }
};

const DASHBOARD_ICONS = {
  clipboardPlus: ClipboardPlus,
  folderOpen: FolderOpen,
  package: Package,
  megaphone: Megaphone,
  barChart3: BarChart3,
  wallet: Wallet,
  creditCard: CreditCard,
  buildingBank: Landmark,
  users: Users,
  percent: Percent,
  receipt: Receipt,
  alertTriangle: AlertTriangle,
  arrowRight: ArrowRight,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  settings: Settings,
  sparkle: Sparkles
};

function DashboardIcon({ name }) {
  const IconComponent = DASHBOARD_ICONS[name] || BarChart3;
  return h(IconComponent, { className: "dashboard-lucide-icon", strokeWidth: 2.2, "aria-hidden": "true" });
}

function SectionHeader({ title, help }) {
  return h("div", { className: "dashboard-premium-section-header" },
    h("h3", null, title),
    help ? h("span", { className: "dashboard-premium-help" }, help, h(DashboardIcon, { name: "sparkle" })) : null
  );
}

function MiniBars({ tone, values }) {
  return h("div", { className: `dashboard-mini-bars tone-${tone}` },
    values.map((value, index) => h("span", {
      key: index,
      style: { "--bar-height": `${Math.max(18, Math.min(68, value))}%`, animationDelay: `${index * 90}ms` }
    }))
  );
}

function Sparkline({ tone, values }) {
  const points = values.map((value, index) => `${index * 18},${52 - Math.max(8, Math.min(46, value))}`).join(" ");
  return h("svg", { className: `dashboard-sparkline tone-${tone}`, viewBox: "0 0 126 56", preserveAspectRatio: "none", "aria-hidden": "true" },
    h("polyline", { points, fill: "none" }),
    h("path", { d: `M0 56 L${points.replaceAll(" ", " L")} L126 56 Z` })
  );
}

function buildVisualSeries(seed, length = 7) {
  const base = Math.max(1, Number(seed || 1));
  return Array.from({ length }).map((_, index) => 16 + ((base / (index + 2) + index * 11) % 34));
}

function SummaryCard({ label, value, subtext, onClick, icon = "barChart3", tone = "blue", className, index = 0 }) {
  const renderedValue = value === null || value === undefined || value === "" ? "0" : value;
  return h(motion.button, {
    type: "button",
    className: ["dashboard-premium-stat-card", `tone-${tone}`, className || ""].filter(Boolean).join(" "),
    onClick,
    style: { animationDelay: `${index * 90}ms` },
    ...cardMotion,
    transition: { ...cardMotion.transition, delay: index * 0.08 }
  },
    h("span", { className: "dashboard-live-badge" }, "LIVE"),
    h("span", { className: "dashboard-premium-icon" }, h(DashboardIcon, { name: icon })),
    h("span", { className: "dashboard-stat-copy" },
      h("span", { className: "dashboard-stat-label" }, label),
      h("strong", null, renderedValue),
      subtext ? h("small", null, subtext) : null
    ),
    h(Sparkline, { tone, values: buildVisualSeries(String(renderedValue).replace(/[^0-9.]/g, "") || index + 4) })
  );
}

function NavigationCards({ actions, onNavigate }) {
  return h(motion.section, { className: "dashboard-premium-section quick-actions-section", ...sectionMotion },
    h(SectionHeader, { title: "Quick Actions", help: "Click on any card to get started" }),
    h("div", { className: "dashboard-premium-action-grid" },
    actions.map((action) => {
      const index = actions.indexOf(action);
      const meta = NAV_CARD_META[action.route] || { icon: "barChart3", tone: "blue", label: action.label, description: action.description };
      return h(motion.button, {
        key: action.label,
        type: "button",
        className: `dashboard-premium-action-card tone-${meta.tone}`,
        onClick: () => onNavigate(action.route, action),
        style: { animationDelay: `${index * 90}ms` },
        ...cardMotion,
        transition: { ...cardMotion.transition, delay: index * 0.08 }
      },
        h("span", { className: "dashboard-premium-icon action-icon" }, h(DashboardIcon, { name: meta.icon })),
        h("span", { className: "dashboard-action-copy" },
          h("strong", null, meta.label || action.label),
          h("small", null, meta.description || action.description)
        ),
        h("span", { className: "dashboard-action-arrow" }, h(DashboardIcon, { name: "arrowRight" }))
      );
    })
    )
  );
}

function PaymentCard({ method, label, amount, count, percent, tone, icon, onClick, index }) {
  return h(motion.button, {
    type: "button",
    className: `dashboard-premium-payment-card tone-${tone}`,
    onClick,
    style: { animationDelay: `${180 + index * 110}ms` },
    ...cardMotion,
    transition: { ...cardMotion.transition, delay: 0.16 + index * 0.1 }
  },
    h("span", { className: "dashboard-premium-icon payment-icon" }, h(DashboardIcon, { name: icon })),
    h("span", { className: "dashboard-payment-copy" },
      h("strong", null, label),
      h("span", { className: "dashboard-payment-amount" }, formatCurrency(amount)),
      h("span", { className: "dashboard-payment-meta" }, `${count} Transaction${count === 1 ? "" : "s"}`, h("b", null, `${percent.toFixed(2)}%`))
    )
  );
}

function DailyPaymentSummary({ summaryDate, summary, orders, onDateChange, onOpenMethod }) {
  const total = summary.total || 0;
  const paymentCards = [
    { method: "cash", label: "Cash Payments", icon: "wallet", tone: "green" },
    { method: "pos", label: "POS Payments", icon: "creditCard", tone: "purple" },
    { method: "transfer", label: "Transfer Payments", icon: "buildingBank", tone: "cyan" }
  ].map((item) => {
    const amount = summary[item.method] || 0;
    return {
      ...item,
      amount,
      count: getPatientsByPaymentMethod(orders, summaryDate, item.method).length,
      percent: total > 0 ? (amount / total) * 100 : 0
    };
  });

  return h(motion.section, { className: "dashboard-premium-section payment-summary-section", ...sectionMotion, transition: { ...sectionMotion.transition, delay: 0.16 } },
    h("div", { className: "dashboard-premium-payment-header" },
      h("div", null,
        h("h3", null, `Daily Payment Summary: ${summaryDate.toLocaleDateString("en-CA")}`),
        h("p", null, "Click any payment method card to see patients who paid through that method")
      ),
      h("div", { className: "dashboard-premium-date-actions" },
        h("button", { type: "button", onClick: () => onDateChange(-1) }, h(DashboardIcon, { name: "chevronLeft" }), "Previous Day"),
        h("button", {
          type: "button",
          onClick: () => onDateChange(1),
          disabled: new Date(summaryDate).setHours(0, 0, 0, 0) >= new Date().setHours(0, 0, 0, 0)
        }, "Next Day", h(DashboardIcon, { name: "chevronRight" }))
      )
    ),
    h("div", { className: "dashboard-premium-payment-grid" },
      paymentCards.map((card, index) => h(PaymentCard, { key: card.method, ...card, index, onClick: () => onOpenMethod(card.method) }))
    )
  );
}

function DailyTestSummary({ rows }) {
  return h("section", { className: "dashboard-panel" },
    h("h3", null, "Daily Test Summary by Category"),
    rows.length === 0
      ? h("div", { className: "dashboard-empty" }, "No tests recorded for this day.")
      : h(ResponsiveTableContainer, { label: "Daily test summary table" }, h("table", { className: "dashboard-table" },
        h("thead", null,
          h("tr", null,
            h("th", null, "Test Category"),
            h("th", { style: { textAlign: "right" } }, "Tests Done"),
            h("th", { style: { textAlign: "right" } }, "Total Amount")
          )
        ),
        h("tbody", null,
          rows.map((row) => h("tr", { key: row.category },
            h("td", null, h("strong", null, row.category)),
            h("td", { style: { textAlign: "right" } }, row.testCount),
            h("td", { style: { textAlign: "right" } }, formatCurrency(row.totalAmount))
          ))
        )
      ))
  );
}

function QuickStatsSection({ cards, onOpenStat }) {
  return h(motion.section, { className: "dashboard-premium-section quick-stats-section", ...sectionMotion, transition: { ...sectionMotion.transition, delay: 0.3 } },
    h(SectionHeader, { title: "Quick Stats", help: "Click on any card to see details" }),
    h("div", { className: "dashboard-premium-stats-grid" },
      h(SummaryCard, {
        label: QUICK_STAT_META.revenue.label,
        value: formatCurrency(cards.todaysRevenue),
        subtext: "Current day revenue",
        icon: QUICK_STAT_META.revenue.icon,
        tone: QUICK_STAT_META.revenue.tone,
        className: "dashboard-quick-stat-card",
        index: 0,
        onClick: () => onOpenStat("revenue")
      }),
      h(SummaryCard, {
        label: QUICK_STAT_META.patients.label,
        value: String(cards.todaysPatients || 0),
        subtext: "Patients billed today",
        icon: QUICK_STAT_META.patients.icon,
        tone: QUICK_STAT_META.patients.tone,
        className: "dashboard-quick-stat-card",
        index: 1,
        onClick: () => onOpenStat("patients")
      }),
      h(SummaryCard, {
        label: QUICK_STAT_META.discounts.label,
        value: formatCurrency(cards.todaysDiscounts),
        subtext: "Approved discounts",
        icon: QUICK_STAT_META.discounts.icon,
        tone: QUICK_STAT_META.discounts.tone,
        className: "dashboard-quick-stat-card",
        index: 2,
        onClick: () => onOpenStat("discounts")
      }),
      h(SummaryCard, {
        label: QUICK_STAT_META.fullPayments.label,
        value: String(cards.todaysFullPayments || 0),
        subtext: "Fully paid bills",
        icon: QUICK_STAT_META.fullPayments.icon,
        tone: QUICK_STAT_META.fullPayments.tone,
        className: "dashboard-quick-stat-card",
        index: 3,
        onClick: () => onOpenStat("fullPayments")
      }),
      h(SummaryCard, {
        label: QUICK_STAT_META.outstanding.label,
        value: formatCurrency(cards.todaysOutstanding),
        subtext: `from ${cards.todaysOutstandingPatients || 0} patients`,
        icon: QUICK_STAT_META.outstanding.icon,
        tone: QUICK_STAT_META.outstanding.tone,
        className: "dashboard-quick-stat-card",
        index: 4,
        onClick: () => onOpenStat("outstanding")
      }),
      h(SummaryCard, {
        label: QUICK_STAT_META.todaysExpenses.label,
        value: formatCurrency(cards.todaysExpenses),
        subtext: "Operational spend today",
        icon: QUICK_STAT_META.todaysExpenses.icon,
        tone: QUICK_STAT_META.todaysExpenses.tone,
        className: "dashboard-quick-stat-card",
        index: 5
      }),
      h(SummaryCard, {
        label: QUICK_STAT_META.todaysProfit.label,
        value: formatCurrency(cards.todaysProfit),
        subtext: "Revenue minus expenses",
        icon: QUICK_STAT_META.todaysProfit.icon,
        tone: QUICK_STAT_META.todaysProfit.tone,
        className: "dashboard-quick-stat-card",
        index: 6
      }),
      h(SummaryCard, {
        label: QUICK_STAT_META.monthlyExpenses.label,
        value: formatCurrency(cards.monthlyExpenses),
        subtext: "Current month spend",
        icon: QUICK_STAT_META.monthlyExpenses.icon,
        tone: QUICK_STAT_META.monthlyExpenses.tone,
        className: "dashboard-quick-stat-card",
        index: 7
      }),
      h(SummaryCard, {
        label: QUICK_STAT_META.monthlyProfit.label,
        value: formatCurrency(cards.monthlyProfit),
        subtext: "Monthly revenue minus expenses",
        icon: QUICK_STAT_META.monthlyProfit.icon,
        tone: QUICK_STAT_META.monthlyProfit.tone,
        className: "dashboard-quick-stat-card",
        index: 8
      })
    )
  );
}

function PaymentMethodModal({ method, date, patients, onClose }) {
  if (!method) return null;
  const labels = { cash: "Cash Payments", pos: "POS Payments", transfer: "Transfer Payments" };
  const total = patients.reduce((sum, patient) => sum + patient.amount, 0);
  const content = patients.length === 0
    ? h("div", { className: "dashboard-empty" }, `No patients paid via ${method.charAt(0).toUpperCase() + method.slice(1)} on this date.`)
    : h(ResponsiveTableContainer, { className: "dashboard-modal-table-wrap", label: `${labels[method]} patient table` },
      h("table", { className: "dashboard-table" },
        h("thead", null,
          h("tr", null,
            h("th", null, "Patient Name"),
            h("th", null, "Patient ID"),
            h("th", { style: { textAlign: "right" } }, "Amount Paid"),
            h("th", null, "Time"),
            h("th", null, "Referred By"),
            h("th", null, "Hospital")
          )
        ),
        h("tbody", null,
          patients.map((patient, index) => h("tr", { key: `${patient.name}-${index}` },
            h("td", null, h("strong", null, patient.name)),
            h("td", null, patient.pid),
            h("td", { style: { textAlign: "right" } }, formatCurrency(patient.amount)),
            h("td", null, patient.time),
            h("td", null, patient.referredBy),
            h("td", null, patient.hospital === "N/A" ? "-" : patient.hospital)
          ))
        )
      )
    );
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal", onClick: onClose },
    h("div", { className: "modal-content dashboard-stat-modal dashboard-payment-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" },
        h("h3", null, labels[method]),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Close")
      ),
      h("div", { className: "dashboard-help-text" }, `Date: ${date.toLocaleDateString("en-CA")} - Total: ${formatCurrency(total)} - Patients: ${patients.length}`),
      content
    )
  ));
}

function QuickStatModal({ statType, patients, onClose }) {
  if (!statType) return null;
  const labels = {
    revenue: "Today's Revenue - Patient Details",
    patients: "Today's Patients - Complete List",
    discounts: "Today's Discounts - Patient Details",
    fullPayments: "Today's Full Payments - Patient Details",
    outstanding: "Today's Outstanding - Patient Details"
  };
  const total = patients.reduce((sum, patient) => sum + (patient.discount || patient.balance || patient.amount || 0), 0);
  const countLabel = statType === "patients" ? "Patient count" : "Record count";
  const content = patients.length === 0
    ? h("div", { className: "dashboard-empty" }, "No data available for this category.")
    : h(ResponsiveTableContainer, { className: "dashboard-modal-table-wrap", label: `${labels[statType] || "Dashboard details"} table` },
      h("table", { className: "dashboard-table" },
        h("thead", null,
          h("tr", null,
            h("th", null, "Patient Name"),
            h("th", null, "Patient ID"),
            h("th", { style: { textAlign: "right" } }, statType === "discounts" ? "Discount" : statType === "outstanding" ? "Outstanding Balance" : "Amount"),
            h("th", null, "Time"),
            h("th", null, "Referred By")
          )
        ),
        h("tbody", null,
          patients.map((patient, index) => h("tr", { key: `${patient.name}-${index}` },
            h("td", null, h("strong", null, patient.name)),
            h("td", null, patient.pid),
            h("td", { style: { textAlign: "right" } }, formatCurrency(patient.discount || patient.balance || patient.amount || 0)),
            h("td", null, patient.time),
            h("td", null, patient.referredBy)
          ))
        )
      )
    );
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal", onClick: onClose },
    h("div", { className: "modal-content dashboard-stat-modal dashboard-quick-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" },
        h("h3", null, labels[statType] || "Details"),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Close")
      ),
      h("div", { className: "dashboard-help-text" }, `${countLabel}: ${patients.length} - Total: ${formatCurrency(total)}`),
      content
    )
  ));
}


function ExpenseProfitModal({ statType, cards, expenses, orders, date, onClose }) {
  if (!statType) return null;
  const labels = {
    todaysExpenses: "Today's Expenses",
    todaysProfit: "Today's Profit",
    monthlyExpenses: "Monthly Expenses",
    monthlyProfit: "Monthly Profit"
  };
  const selectedDate = new Date(date || new Date());
  const sameDay = (value) => {
    const next = new Date(value);
    return !Number.isNaN(next.getTime()) && next.toISOString().slice(0, 10) === selectedDate.toISOString().slice(0, 10);
  };
  const sameMonth = (value) => {
    const next = new Date(value);
    return !Number.isNaN(next.getTime()) && next.getMonth() === selectedDate.getMonth() && next.getFullYear() === selectedDate.getFullYear();
  };
  const monthly = statType === "monthlyExpenses" || statType === "monthlyProfit";
  const expenseRows = (expenses || []).filter(Boolean).filter((expense) => monthly ? sameMonth(expense?.date) : sameDay(expense?.date));
  const revenueRows = (orders || []).filter(Boolean).filter((order) => monthly ? sameMonth(order?.date) : sameDay(order?.date));
  const revenue = revenueRows.reduce((sum, order) => sum + Number(order?.total || 0), 0);
  const spend = expenseRows.reduce((sum, expense) => sum + Number(expense?.amount || 0), 0);
  const profit = revenue - spend;
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal", onClick: onClose },
    h("div", { className: "modal-content dashboard-stat-modal dashboard-expense-profit-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" },
        h("div", null, h("h3", null, labels[statType] || "Expense Details"), h("p", { className: "module-muted" }, monthly ? "Current month summary" : "Current day summary")),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Close")
      ),
      h("div", { className: "module-stat-grid" },
        h("div", { className: "module-stat-card" }, h("div", { className: "module-stat-label" }, "Revenue"), h("div", { className: "module-stat-value" }, formatCurrency(revenue))),
        h("div", { className: "module-stat-card" }, h("div", { className: "module-stat-label" }, "Expenses"), h("div", { className: "module-stat-value" }, formatCurrency(spend))),
        h("div", { className: "module-stat-card" }, h("div", { className: "module-stat-label" }, "Net Profit"), h("div", { className: "module-stat-value" }, formatCurrency(profit)))
      ),
      expenseRows.length === 0 ? h("div", { className: "dashboard-empty" }, "No expense rows found for this period.") : h(ResponsiveTableContainer, { className: "dashboard-modal-table-wrap", label: "Expense rows table" },
        h("table", { className: "dashboard-table" },
          h("thead", null, h("tr", null, h("th", null, "Date"), h("th", null, "Purpose"), h("th", null, "Category"), h("th", { style: { textAlign: "right" } }, "Amount"))),
          h("tbody", null, expenseRows.map((expense) => h("tr", { key: expense.id },
            h("td", null, expense.date),
            h("td", null, h("strong", null, expense.purpose)),
            h("td", null, expense.category),
            h("td", { style: { textAlign: "right" } }, formatCurrency(expense.amount))
          )))
        )
      )
    )
  ));
}
function DashboardSkeleton() {
  return h("section", { className: "react-dashboard dashboard-reveal" },
    h("div", { className: "dashboard-title-row" },
      h("div", { className: "skeleton skeleton-title" }),
      h("div", { className: "skeleton skeleton-button" })
    ),
    h("div", { className: "dashboard-summary-grid" }, Array.from({ length: 5 }).map((_, index) => h("div", { key: index, className: "dashboard-summary-card skeleton-card" },
      h("div", { className: "skeleton skeleton-line short" }),
      h("div", { className: "skeleton skeleton-value" }),
      h("div", { className: "skeleton skeleton-line" })
    ))),
    h("section", { className: "dashboard-clear-section quick-stats-section" },
      h("div", { className: "skeleton skeleton-title" }),
      Array.from({ length: 5 }).map((_, index) => h("div", { key: index, className: "skeleton skeleton-row" }))
    )
  );
}

function dashboardDataCountSummary(data = {}) {
  return [
    `orders=${Array.isArray(data.orders) ? data.orders.length : 0}`,
    `inventory=${Array.isArray(data.inventory) ? data.inventory.length : 0}`,
    `expenses=${Array.isArray(data.expenses) ? data.expenses.length : 0}`
  ].join(" ");
}

function ReactDashboardModule({ currentUser, electronAPI, initialData, appDate, onAppDateChange, onNavigate }) {
  const [data, setData] = React.useState(initialData || null);
  const [loading, setLoading] = React.useState(!initialData);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState(null);
  // Seed from the authoritative appDate prop (App.jsx's activeAppDate) so a
  // previously backdated selection survives navigating away from Dashboard
  // and back, instead of always resetting to today on remount.
  const [summaryDate, setSummaryDate] = React.useState(() => (appDate instanceof Date && !Number.isNaN(appDate.getTime())) ? appDate : new Date());
  const [paymentMethodModal, setPaymentMethodModal] = React.useState(null);
  const [quickStatModal, setQuickStatModal] = React.useState(null);
  const [refreshCount, setRefreshCount] = React.useState(0);
  const hasLoadedRef = React.useRef(Boolean(initialData));
  const loadRequestRef = React.useRef(0);
  const summaryDateKey = React.useMemo(() => {
    const date = new Date(summaryDate || new Date());
    const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
    // Local calendar-day key (not toISOString/UTC): summaryDate is a
    // local-midnight Date representing the picked business day. Converting
    // it through toISOString shifts it back a full day in any
    // positive-UTC-offset timezone before it ever reaches storage.js.
    const year = safeDate.getFullYear();
    const month = String(safeDate.getMonth() + 1).padStart(2, "0");
    const day = String(safeDate.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }, [summaryDate]);

  const load = React.useCallback(async () => {
    if (initialData && refreshCount === 0) {
      if (!hasLoadedRef.current) {
        setData(initialData);
        hasLoadedRef.current = true;
      }
      setLoading(false);
      return;
    }
    const requestId = ++loadRequestRef.current;
    if (hasLoadedRef.current) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const nextData = await loadDashboardData(electronAPI, { date: summaryDateKey });
      if (requestId !== loadRequestRef.current) return;
      dashboardDebugLog(`[LOADER] Dashboard React state update requested ${dashboardDataCountSummary(nextData)}`);
      setData(nextData);
      hasLoadedRef.current = true;
    } catch (err) {
      if (requestId === loadRequestRef.current) setError(err.message || "Unable to load dashboard data.");
    } finally {
      if (requestId === loadRequestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [electronAPI, initialData, refreshCount, summaryDateKey]);

  React.useEffect(() => {
    load();
  }, [load]);

  React.useEffect(() => {
    if (!data) return;
    dashboardDebugLog(`[LOADER] Dashboard React state received ${dashboardDataCountSummary(data)}`);
  }, [data]);

  React.useEffect(() => {
    function handleDateFilter(event) {
      const nextDate = event && event.detail ? event.detail.date : null;
      if (nextDate) setSummaryDate(new Date(`${nextDate}T00:00:00`));
    }
    window.addEventListener("silhouette-date-filter", handleDateFilter);
    return () => window.removeEventListener("silhouette-date-filter", handleDateFilter);
  }, []);

  React.useEffect(() => {
    if (!paymentMethodModal && !quickStatModal) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [paymentMethodModal, quickStatModal]);

  if (loading && !data) return h(DashboardSkeleton);
  if (error && !data) return h("section", { className: "react-placeholder-view" }, h("h2", null, "Dashboard"), h("p", null, error));

  const user = currentUser || { fullName: "React Shell User", role: "Staff" };
  const selectedDate = summaryDate || new Date();
  const viewModel = buildDashboardViewModel({ data, currentUser: user, appDate: selectedDate, summaryDate: selectedDate });
  dashboardDebugLog(`[LOADER] Dashboard post-load filter sourceRows=${Array.isArray(data.orders) ? data.orders.length : 0} selectedDate=${summaryDateKey} todayPatients=${viewModel.cards.todaysPatients || 0} dailyTestRows=${Array.isArray(viewModel.dailyTestSummary) ? viewModel.dailyTestSummary.length : 0}`);
  if (!viewModel.canView) {
    return h("section", { className: "react-placeholder-view" }, h("h2", null, "Dashboard"), h("p", null, "Please log in to view the dashboard."));
  }

  const paymentPatients = paymentMethodModal ? getPatientsByPaymentMethod(data.orders, summaryDate, paymentMethodModal) : [];
  const financialStatTypes = ["todaysExpenses", "todaysProfit", "monthlyExpenses", "monthlyProfit"];
  const quickPatients = quickStatModal && !financialStatTypes.includes(quickStatModal) ? getQuickStatPatients(data.orders, quickStatModal, selectedDate) : [];

  return h("section", { className: "react-dashboard dashboard-reveal dashboard-premium-canvas" },
    h("span", { className: "dashboard-welcome-sr" }, `Welcome, ${user.fullName}!`),
    error ? h("div", { className: "module-error" }, error) : null,
    h("button", { type: "button", className: "dashboard-refresh-button", onClick: () => setRefreshCount((count) => count + 1), disabled: refreshing }, refreshing ? "Updating..." : "Refresh"),
    h(NavigationCards, {
      actions: viewModel.navigationActions,
      onNavigate: (route, action) => {
        if (onNavigate) onNavigate(route, action);
      }
    }),
    h(DailyPaymentSummary, {
      summaryDate,
      summary: viewModel.dailyPaymentSummary,
      orders: data.orders,
      onDateChange: (direction) => {
        const next = changeDailySummaryDate(summaryDate, direction);
        setSummaryDate(next);
        if (typeof onAppDateChange === "function") onAppDateChange(next);
      },
      onOpenMethod: setPaymentMethodModal
    }),
    h(QuickStatsSection, {
      cards: viewModel.cards,
      onOpenStat: setQuickStatModal
    }),
    h(DailyTestSummary, { rows: viewModel.dailyTestSummary }),
    h(PaymentMethodModal, {
      method: paymentMethodModal,
      date: summaryDate,
      patients: paymentPatients,
      onClose: () => setPaymentMethodModal(null)
    }),
    h(QuickStatModal, {
      statType: quickStatModal,
      patients: quickPatients,
      onClose: () => setQuickStatModal(null)
    })
  );
}

module.exports = {
  DailyPaymentSummary,
  DailyTestSummary,
  NavigationCards,
  PaymentMethodModal,
  QuickStatsSection,
  QuickStatModal,
  ReactDashboardModule,
  SummaryCard
};



