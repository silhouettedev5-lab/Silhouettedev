"use strict";

const React = require("react");
const ReactDOM = require("react-dom");
const { motion, useReducedMotion, useAnimation } = require("framer-motion");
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
  getExpenseCategoryBreakdown,
  getHourlyRevenueBuckets,
  getPatientsByPaymentMethod,
  getQuickStatPatients,
  getTestRecordsByCategory,
  toDateString
} = require("./dashboardLogic");
const { loadDashboardData, loadDashboardAuditPage } = require("./storageClient");
const { ResponsiveTableContainer } = require("../shared/ResponsiveTableContainer");
const { RevenueTrendChart, PaymentMethodChart, ExpenseProfitChart, TestCategoryChart } = require("./DashboardCharts");
const { DashboardDetailModal } = require("./DashboardDetailModal");
const { buildAuditViewModel } = require("../audit/auditLogic");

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

// One-time post-login "assembly" reveal: plays once per login session (not
// on every filter change, refresh, or route revisit), and is skipped
// entirely under prefers-reduced-motion - but the flag is still set in that
// case, so a later motion-enabled tab in the same session doesn't
// unexpectedly play it. Cleared on logout by App.jsx's handleLogout.
const DASHBOARD_ASSEMBLY_FLAG_KEY = "silhouette.dashboardAssemblyShown";

function hasPlayedDashboardAssembly() {
  try {
    return typeof window !== "undefined" && window.sessionStorage.getItem(DASHBOARD_ASSEMBLY_FLAG_KEY) === "1";
  } catch (_) {
    return true;
  }
}

function markDashboardAssemblyPlayed() {
  try {
    if (typeof window !== "undefined") window.sessionStorage.setItem(DASHBOARD_ASSEMBLY_FLAG_KEY, "1");
  } catch (_) {
    // Best-effort local preference only.
  }
}

const assemblyContainerMotion = {
  variants: { hidden: {}, visible: { transition: { staggerChildren: 0.09, delayChildren: 0.05 } } }
};

const assemblyItemMotion = {
  variants: {
    hidden: { opacity: 0, y: 14 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.32, ease: "easeOut" } }
  }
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
      h("table", { className: "dashboard-table sil-ui-numbered-table" },
        h("thead", null,
          h("tr", null,
            h("th", { className: "sil-ui-row-number-cell" }, "#"),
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
            h("td", { className: "sil-ui-row-number-cell" }, index + 1),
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
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal sil-ui-modal-overlay", onClick: onClose },
    h("div", { className: "modal-content dashboard-stat-modal dashboard-payment-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" },
        h("h3", null, labels[method]),
        h("button", { type: "button", className: "sil-ui-modal-close", onClick: onClose, "aria-label": "Close" }, "×")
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
      h("table", { className: "dashboard-table sil-ui-numbered-table" },
        h("thead", null,
          h("tr", null,
            h("th", { className: "sil-ui-row-number-cell" }, "#"),
            h("th", null, "Patient Name"),
            h("th", null, "Patient ID"),
            h("th", { style: { textAlign: "right" } }, statType === "discounts" ? "Discount" : statType === "outstanding" ? "Outstanding Balance" : "Amount"),
            h("th", null, "Time"),
            h("th", null, "Referred By")
          )
        ),
        h("tbody", null,
          patients.map((patient, index) => h("tr", { key: `${patient.name}-${index}` },
            h("td", { className: "sil-ui-row-number-cell" }, index + 1),
            h("td", null, h("strong", null, patient.name)),
            h("td", null, patient.pid),
            h("td", { style: { textAlign: "right" } }, formatCurrency(patient.discount || patient.balance || patient.amount || 0)),
            h("td", null, patient.time),
            h("td", null, patient.referredBy)
          ))
        )
      )
    );
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal sil-ui-modal-overlay", onClick: onClose },
    h("div", { className: "modal-content dashboard-stat-modal dashboard-quick-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" },
        h("h3", null, labels[statType] || "Details"),
        h("button", { type: "button", className: "sil-ui-modal-close", onClick: onClose, "aria-label": "Close" }, "×")
      ),
      h("div", { className: "dashboard-help-text" }, `${countLabel}: ${patients.length} - Total: ${formatCurrency(total)}`),
      content
    )
  ));
}


// Every value shown here reads directly from the same `cards` object the
// KPI tiles render (never a re-derived sum over `orders`/`expenses`), so
// this modal can never disagree with the KPI it was opened from. `date` is
// required - the selected working date is always shown explicitly, never a
// silent "today" fallback.
function ExpenseProfitModal({ statType, cards, expenses, date, onClose }) {
  if (!statType) return null;
  const labels = {
    todaysExpenses: "Today's Expenses",
    todaysProfit: "Today's Profit",
    monthlyExpenses: "Monthly Expenses",
    monthlyProfit: "Monthly Profit"
  };
  const monthly = statType === "monthlyExpenses" || statType === "monthlyProfit";
  const spend = Number((monthly ? cards.monthlyExpenses : cards.todaysExpenses) || 0);
  const profit = Number((monthly ? cards.monthlyProfit : cards.todaysProfit) || 0);
  const revenue = spend + profit;
  const expenseRows = monthly ? [] : (expenses || []).filter(Boolean);
  const dateLabel = date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal sil-ui-modal-overlay", onClick: onClose },
    h("div", { className: "modal-content dashboard-stat-modal dashboard-expense-profit-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" },
        h("div", null, h("h3", null, labels[statType] || "Expense Details"), h("p", { className: "module-muted" }, monthly ? `Month containing ${dateLabel}` : dateLabel)),
        h("button", { type: "button", className: "sil-ui-modal-close", onClick: onClose, "aria-label": "Close" }, "×")
      ),
      h("div", { className: "module-stat-grid" },
        h("div", { className: "module-stat-card" }, h("div", { className: "module-stat-label" }, "Revenue"), h("div", { className: "module-stat-value" }, formatCurrency(revenue))),
        h("div", { className: "module-stat-card" }, h("div", { className: "module-stat-label" }, "Expenses"), h("div", { className: "module-stat-value" }, formatCurrency(spend))),
        h("div", { className: "module-stat-card" }, h("div", { className: "module-stat-label" }, "Net Profit"), h("div", { className: "module-stat-value" }, formatCurrency(profit)))
      ),
      monthly
        ? h("p", { className: "module-muted" }, "Line-item detail for the full month is available in the Expenses module.")
        : (expenseRows.length === 0 ? h("div", { className: "dashboard-empty" }, `No expenses recorded for ${dateLabel}.`) : h(ResponsiveTableContainer, { className: "dashboard-modal-table-wrap", label: "Expense rows table" },
          h("table", { className: "dashboard-table sil-ui-numbered-table" },
            h("thead", null, h("tr", null, h("th", { className: "sil-ui-row-number-cell" }, "#"), h("th", null, "Date"), h("th", null, "Purpose"), h("th", null, "Category"), h("th", { style: { textAlign: "right" } }, "Amount"))),
            h("tbody", null, expenseRows.map((expense, index) => h("tr", { key: expense.id },
              h("td", { className: "sil-ui-row-number-cell" }, index + 1),
              h("td", null, expense.date),
              h("td", null, h("strong", null, expense.purpose)),
              h("td", null, expense.category),
              h("td", { style: { textAlign: "right" } }, formatCurrency(expense.amount))
            )))
          )
        ))
    )
  ));
}
// Shown when a non-Admin tries to proceed from the Dashboard's audit
// preview into the main Audit management page (edit/delete-capable). Staff
// can already view the selected-day audit preview and its detail modal on
// the Dashboard - this only blocks the deeper admin-only destination.
function AdminAccessRequiredModal({ open, onClose }) {
  if (!open) return null;
  return renderPortal(h("div", { className: "modal-overlay sil-ui-modal-overlay", onClick: onClose },
    h("div", {
      className: "modal-content dashboard-stat-modal sil-ui-detail-modal sil-ui-message-modal",
      onClick: (event) => event.stopPropagation(),
      role: "dialog",
      "aria-modal": "true",
      "aria-label": "Admin access required"
    },
      h("div", { className: "dashboard-modal-header" },
        h("div", null, h("h3", null, "Admin access required")),
        h("button", { type: "button", className: "sil-ui-modal-close", onClick: onClose, "aria-label": "Close" }, "×")
      ),
      h("p", { className: "module-muted" }, "The full Audit management page includes edit and delete actions and is limited to Admin accounts. Log in as an Admin to open it."),
      h("div", { className: "modal-footer-actions" },
        h("button", { type: "button", className: "react-primary-button", onClick: onClose }, "Got it")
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

const APPROVED_KPI_META = [
  { key: "todaysRevenue", label: "Today's Revenue", icon: "wallet", tone: "blue", note: "Selected date", modal: "revenue", currency: true },
  { key: "todaysPatients", label: "Today's Patients", icon: "users", tone: "purple", note: "Selected date", modal: "patients" },
  { key: "todaysOutstanding", label: "Outstanding Payments", icon: "alertTriangle", tone: "orange", note: "Outstanding balance", modal: "outstanding", currency: true },
  { key: "todaysExpenses", label: "Today's Expenses", icon: "receipt", tone: "cyan", note: "Selected date", modal: "todaysExpenses", currency: true },
  { key: "monthlyProfit", label: "Monthly Profit", icon: "barChart3", tone: "green", note: "Current month", modal: "monthlyProfit", currency: true },
  { key: "todaysFullPayments", label: "Fully Paid Bills", icon: "clipboardPlus", tone: "blue", note: "Paid records", modal: "fullPayments" }
];

function ApprovedKpiCard({ meta, cards, onOpen }) {
  const value = cards && cards[meta.key] !== undefined ? cards[meta.key] : 0;
  const note = meta.key === "todaysOutstanding"
    ? `${Number(cards && cards.todaysOutstandingPatients || 0)} patient${Number(cards && cards.todaysOutstandingPatients || 0) === 1 ? "" : "s"}`
    : meta.note;
  return h(motion.button, {
    type: "button",
    className: `sil-ui-kpi-card tone-${meta.tone}`,
    onClick: () => onOpen(meta.modal),
    variants: assemblyItemMotion.variants,
    ...cardMotion
  },
    h("span", { className: "sil-ui-live-dot", title: "Reflects current data", "aria-hidden": "true" }),
    h("span", { className: "sil-ui-kpi-head" },
      h("span", { className: "sil-ui-kpi-icon" }, h(DashboardIcon, { name: meta.icon })),
      meta.label
    ),
    h("strong", { className: "sil-ui-kpi-value", title: meta.currency ? formatCurrency(value) : String(value || 0) }, meta.currency ? formatCurrency(value) : String(value || 0)),
    h("span", { className: "sil-ui-kpi-note" }, note)
  );
}

function ApprovedPaymentCard({ method, label, amount, count, percent, tone, icon, onClick }) {
  return h(motion.button, { type: "button", className: `sil-ui-payment-card tone-${tone}`, onClick, ...cardMotion },
    h("span", { className: "sil-ui-payment-icon" }, h(DashboardIcon, { name: icon })),
    h("span", { className: "sil-ui-payment-copy" },
      h("span", { className: "sil-ui-payment-label" }, label),
      h("strong", { className: "sil-ui-payment-value", title: formatCurrency(amount) }, formatCurrency(amount))
    ),
    h("span", { className: "sil-ui-payment-meta-col" },
      h("span", { className: "sil-ui-payment-meta" }, `${count} txn${count === 1 ? "" : "s"}`),
      h("span", { className: "sil-ui-percent" }, `${percent.toFixed(2)}%`)
    )
  );
}

function ApprovedPaymentSummary({ summaryDate, summary, orders, onOpenMethod }) {
  const total = Number(summary && summary.total || 0);
  const paymentCards = [
    { method: "cash", label: "Cash Payments", icon: "wallet", tone: "green" },
    { method: "pos", label: "POS Payments", icon: "creditCard", tone: "purple" },
    { method: "transfer", label: "Transfer Payments", icon: "buildingBank", tone: "cyan" }
  ].map((item) => {
    const amount = Number(summary && summary[item.method] || 0);
    return {
      ...item,
      amount,
      count: getPatientsByPaymentMethod(orders, summaryDate, item.method).length,
      percent: total > 0 ? (amount / total) * 100 : 0
    };
  });
  const totalTransactions = paymentCards.reduce((sum, card) => sum + card.count, 0);
  const leadCard = paymentCards.reduce((lead, card) => (!lead || card.amount > lead.amount) ? card : lead, null);
  return h("section", { className: "sil-ui-panel sil-ui-payment-panel" },
    h("span", { className: "sil-ui-sr-only" }, `Daily Payment Summary: ${summaryDate.toLocaleDateString("en-CA")}`),
    h("div", { className: "sil-ui-panel-header" },
      h("div", null,
        h("h2", null, "Daily Payment Summary"),
        h("p", null, summaryDate.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" }))
      ),
      h("span", { className: "sil-ui-panel-link" }, "Select a method")
    ),
    h("div", { className: "sil-ui-payment-summary-body" },
      h(PaymentMethodChart, {
        summary,
        counts: { cash: paymentCards[0].count, pos: paymentCards[1].count, transfer: paymentCards[2].count }
      }),
      h("div", { className: "sil-ui-payment-grid" }, paymentCards.map((card) => h(ApprovedPaymentCard, {
        key: card.method,
        ...card,
        onClick: () => onOpenMethod(card.method)
      })))
    ),
    h("div", { className: "sil-ui-payment-summary-footer" },
      h("div", { className: "sil-ui-payment-footer-stat" }, h("span", null, "Total collected"), h("strong", null, formatCurrency(total))),
      h("div", { className: "sil-ui-payment-footer-stat" }, h("span", null, "Transactions"), h("strong", null, String(totalTransactions))),
      leadCard && leadCard.amount > 0 ? h("div", { className: "sil-ui-payment-footer-stat" }, h("span", null, "Leading method"), h("strong", null, leadCard.label)) : null
    )
  );
}

function ApprovedTestSummary({ rows, onViewAll, onSelectCategory }) {
  return h("section", { className: "sil-ui-panel" },
    h("div", { className: "sil-ui-panel-header" },
      h("div", null, h("h2", null, "Daily Test Summary by Category"), h("p", null, "Selected day")),
      h("button", { type: "button", className: "sil-ui-panel-link", onClick: onViewAll }, "View all")
    ),
    rows.length === 0
      ? h("div", { className: "sil-ui-empty" }, "No tests recorded for this day.")
      : h(React.Fragment, null,
      h(TestCategoryChart, { rows }),
      h("div", { className: "sil-ui-table-wrap" }, h("table", { className: "sil-ui-table" },
        h("thead", null, h("tr", null,
          h("th", null, "Test category"),
          h("th", { className: "amount" }, "Tests done"),
          h("th", { className: "amount" }, "Total amount")
        )),
        h("tbody", null, rows.slice(0, 7).map((row) => h("tr", { key: row.category, className: "sil-ui-row-clickable", onClick: () => onSelectCategory(row.category), title: `View ${row.category} test records` },
          h("td", null, h("strong", null, row.category)),
          h("td", { className: "amount" }, row.testCount),
          h("td", { className: "amount" }, formatCurrency(row.totalAmount))
        )))
      ))
    )
  );
}

function paymentStatus(order) {
  const raw = String(order && (order.paymentStatus || order.status) || "").toLowerCase();
  if (raw === "full" || raw === "paid") return { label: "Paid", tone: "paid" };
  if (raw === "installment" || raw === "partial") return { label: "Partially paid", tone: "partial" };
  return { label: "Unpaid", tone: "pending" };
}

function ApprovedRecentTransactions({ orders, onViewAll }) {
  const rows = (Array.isArray(orders) ? orders : []).slice(-5).reverse();
  return h("section", { className: "sil-ui-panel" },
    h("div", { className: "sil-ui-panel-header" },
      h("div", null, h("h2", null, "Recent Transactions"), h("p", null, "Selected day")),
      h("button", { type: "button", className: "sil-ui-panel-link", onClick: onViewAll }, "View all")
    ),
    rows.length === 0
      ? h("div", { className: "sil-ui-empty" }, "No transactions recorded for this day.")
      : h("div", { className: "sil-ui-table-wrap" }, h("table", { className: "sil-ui-table" },
        h("thead", null, h("tr", null,
          h("th", null, "Patient"), h("th", null, "PID"), h("th", null, "Tests"), h("th", { className: "amount" }, "Amount"), h("th", null, "Payment"), h("th", null, "Time")
        )),
        h("tbody", null, rows.map((order) => {
          const status = paymentStatus(order);
          return h("tr", { key: order.id || `${order.pid}-${order.date}-${order.time}` },
            h("td", null, h("strong", null, order.patientName || "Unknown patient")),
            h("td", null, order.patientId || order.pid || "—"),
            h("td", null, Array.isArray(order.services) ? order.services.length : 0),
            h("td", { className: "amount" }, formatCurrency(order.total || 0)),
            h("td", null, h("span", { className: `sil-ui-status ${status.tone}` }, status.label)),
            h("td", null, order.time || "—")
          );
        }))
      ))
  );
}

function formatAuditTime(timestamp) {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

// Renders `details` as human-readable content: JSON-shaped strings become a
// clean key:value list (with password/secret/token values redacted),
// anything else is shown as plain text. Never invents fields beyond what
// buildAuditViewModel/mapAuditRow already expose.
function AuditDetailsContent({ details }) {
  const raw = String(details || "").trim();
  if (!raw) return h("p", { className: "sil-ui-empty sil-ui-empty-compact" }, "No additional details recorded.");
  const looksLikeJson = (raw.startsWith("{") && raw.endsWith("}")) || (raw.startsWith("[") && raw.endsWith("]"));
  if (looksLikeJson) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        const entries = Array.isArray(parsed) ? parsed.map((value, index) => [String(index), value]) : Object.entries(parsed);
        if (entries.length) {
          return h("dl", { className: "sil-ui-audit-details-json" }, entries.map(([key, value]) => h(React.Fragment, { key },
            h("dt", null, key),
            h("dd", null, /password|secret|token/i.test(key) ? "••••••" : (typeof value === "object" ? JSON.stringify(value) : String(value)))
          )));
        }
      }
    } catch (_) {
      // Not actually valid JSON - fall through and render as plain text.
    }
  }
  return h("p", null, raw);
}

function AuditDetailModal({ log, onClose }) {
  if (!log) return null;
  const view = buildAuditViewModel(log);
  return renderPortal(h("div", { className: "modal-overlay sil-ui-modal-overlay", onClick: onClose },
    h("div", {
      className: "modal-content dashboard-stat-modal sil-ui-detail-modal",
      onClick: (event) => event.stopPropagation(),
      role: "dialog",
      "aria-modal": "true",
      "aria-label": "Audit details"
    },
      h("div", { className: "dashboard-modal-header" },
        h("div", null, h("h3", null, "Audit Details"), h("p", { className: "module-muted" }, view.timestampDisplay)),
        h("button", { type: "button", className: "sil-ui-modal-close", onClick: onClose, "aria-label": "Close" }, "×")
      ),
      h("span", { className: "sil-ui-audit-action-badge" }, view.actionLabel),
      h("div", { className: "sil-ui-audit-detail-grid" },
        h("div", null, h("span", null, "Performed by"), h("strong", null, view.user)),
        h("div", null, h("span", null, "Role"), h("strong", null, view.role)),
        h("div", null, h("span", null, "Date"), h("strong", null, view.date || "—")),
        h("div", null, h("span", null, "Time"), h("strong", null, formatAuditTime(view.timestamp)))
      ),
      h("div", { className: "sil-ui-audit-detail-notes" },
        h("span", null, "Details"),
        h(AuditDetailsContent, { details: view.details })
      )
    )
  ));
}

function ApprovedAlerts({ cards, testRows, auditRows, onViewAllAudit, onSelectAudit }) {
  const outstandingPatients = Number(cards && cards.todaysOutstandingPatients || 0);
  const alerts = [];
  if (outstandingPatients > 0) {
    alerts.push({ icon: "alertTriangle", tone: "", title: `${outstandingPatients} patient${outstandingPatients === 1 ? "" : "s"} with outstanding payment${outstandingPatients === 1 ? "" : "s"}`, note: `Balance: ${formatCurrency(cards.todaysOutstanding || 0)}` });
  }
  if (Array.isArray(testRows) && testRows.length > 0) {
    alerts.push({ icon: "clipboardPlus", tone: "blue", title: `${testRows.length} active test categor${testRows.length === 1 ? "y" : "ies"}`, note: "Current selected-day summary" });
  }
  if (!alerts.length) {
    alerts.push({ icon: "sparkle", tone: "green", title: "No follow-up alerts for this day", note: "Selected-day data is up to date" });
  }
  const auditPreviewRows = (Array.isArray(auditRows) ? auditRows : []).slice(0, 5);
  return h("section", { className: "sil-ui-panel" },
    h("div", { className: "sil-ui-panel-header" }, h("div", null, h("h2", null, "Alerts & Notifications"), h("p", null, "Current operational state"))),
    h("div", { className: "sil-ui-alert-list" }, alerts.map((alert, index) => h("div", { className: "sil-ui-alert", key: `${alert.title}-${index}` },
      h("span", { className: `sil-ui-alert-icon ${alert.tone}` }, h(DashboardIcon, { name: alert.icon })),
      h("div", { className: "sil-ui-alert-copy" }, h("strong", null, alert.title), h("span", null, alert.note))
    ))),
    h("div", { className: "sil-ui-audit-preview" },
      h("div", { className: "sil-ui-audit-preview-header" },
        h("h3", null, "Audit activity"),
        h("button", { type: "button", className: "sil-ui-panel-link", onClick: onViewAllAudit }, "View all")
      ),
      auditPreviewRows.length === 0
        ? h("div", { className: "sil-ui-empty sil-ui-empty-compact" }, "No audit activity for this day.")
        : h("div", { className: "sil-ui-audit-rows" }, auditPreviewRows.map((row) => h("button", { type: "button", className: "sil-ui-audit-row", key: row.id, onClick: () => onSelectAudit(row) },
          h("span", { className: "sil-ui-audit-row-actor" }, row.user || "System"),
          h("span", { className: "sil-ui-audit-row-action" }, row.action || "—"),
          h("span", { className: "sil-ui-audit-row-time" }, formatAuditTime(row.timestamp))
        )))
    )
  );
}

function ApprovedExpenseOverview({ cards, expenses, onOpenExpenses }) {
  const rows = Array.isArray(expenses) ? expenses : [];
  const categories = getExpenseCategoryBreakdown(rows);
  const recent = rows.slice(0, 5);
  return h("section", { className: "sil-ui-panel" },
    h("div", { className: "sil-ui-panel-header" },
      h("div", null, h("h2", null, "Expense Overview"), h("p", null, "Selected day")),
      h("button", { type: "button", className: "sil-ui-panel-link", onClick: onOpenExpenses }, "View all")
    ),
    h("div", { className: "sil-ui-expense-stat-row" },
      h("div", { className: "sil-ui-expense-stat" }, h("span", null, "Selected date"), h("strong", null, formatCurrency(cards.todaysExpenses))),
      h("div", { className: "sil-ui-expense-stat" }, h("span", null, "Month to date"), h("strong", null, formatCurrency(cards.monthlyExpenses))),
      h("div", { className: "sil-ui-expense-stat" }, h("span", null, "Count"), h("strong", null, String(cards.todaysExpenseCount || 0))),
      h("div", { className: "sil-ui-expense-stat" }, h("span", null, "Largest"), h("strong", null, formatCurrency(cards.todaysLargestExpense)))
    ),
    categories.length > 0 ? h("div", { className: "sil-ui-expense-chips" }, categories.map((category) => h("span", { key: category.category, className: "sil-ui-expense-chip" }, `${category.category} · ${formatCurrency(category.amount)}`))) : null,
    rows.length === 0
      ? h("div", { className: "sil-ui-empty" }, "No expenses recorded for this date.")
      : h("div", { className: "sil-ui-table-wrap" }, h("table", { className: "sil-ui-table" },
        h("thead", null, h("tr", null, h("th", null, "Purpose"), h("th", null, "Category"), h("th", { className: "amount" }, "Amount"))),
        h("tbody", null, recent.map((expense) => h("tr", { key: expense.id },
          h("td", null, h("strong", null, expense.purpose)),
          h("td", null, expense.category),
          h("td", { className: "amount" }, formatCurrency(expense.amount))
        )))
      ))
  );
}

function ApprovedDashboardSkeleton() {
  return h("section", { className: "sil-ui-dashboard" },
    h("div", { className: "sil-ui-dashboard-topline" }, h("div", { className: "sil-ui-dashboard-intro" }, h("h1", null, "Loading dashboard"), h("p", null, "Preparing the selected-day summary…"))),
    h("div", { className: "sil-ui-kpi-grid" }, Array.from({ length: 6 }).map((_, index) => h("div", { key: index, className: "sil-ui-kpi-card skeleton-card" })))
  );
}

function ApprovedDashboard({ user, viewModel, data, summaryDate, summaryDateKey, refreshing, onRefresh, onDateChange, onOpenPayment, onOpenStat, onViewAllTests, onSelectCategory, onViewAllTransactions, onViewAllAudit, onSelectAudit, assemblyReplayToken, prefersReducedMotion }) {
  const isHistorical = toDateString(summaryDate) !== toDateString(new Date());

  // Imperative animation controls, not a React `key` remount: the whole
  // Dashboard subtree used to be torn down and recreated to replay this
  // reveal, which also silently discarded DOM-only state (e.g. focus on the
  // just-clicked Refresh button) and did real extra teardown/recreation
  // work on every refresh. `controls` replays the identical staggered
  // variants in place - same nodes, no remount, no focus loss - while the
  // data reload (driven separately by refreshCount in the parent) is
  // completely unaffected either way.
  const controls = useAnimation();
  const isFirstEffectRef = React.useRef(true);
  const previousTokenRef = React.useRef(assemblyReplayToken);

  React.useLayoutEffect(() => {
    if (assemblyReplayToken > 0 && !prefersReducedMotion) {
      controls.set("hidden");
      controls.start("visible");
    } else {
      controls.set("visible");
    }
    // Intentionally mount-only: this sets the *initial* pose before first
    // paint (no flash), separate from the replay effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (isFirstEffectRef.current) {
      isFirstEffectRef.current = false;
      previousTokenRef.current = assemblyReplayToken;
      return;
    }
    if (assemblyReplayToken === previousTokenRef.current) return;
    previousTokenRef.current = assemblyReplayToken;
    if (prefersReducedMotion) {
      controls.set("visible");
      return;
    }
    controls.set("hidden");
    controls.start("visible");
  }, [assemblyReplayToken, prefersReducedMotion, controls]);

  return h(motion.section, { className: "react-dashboard sil-ui-dashboard", variants: assemblyContainerMotion.variants, initial: "hidden", animate: controls },
    h("span", { className: "sil-ui-sr-only" }, `Welcome, ${user.fullName || "User"}! Quick Stats`),
    h(motion.div, { className: "sil-ui-dashboard-topline", variants: assemblyItemMotion.variants },
      h("div", { className: "sil-ui-dashboard-intro" },
        h("h1", null, `Welcome back, ${user.fullName || "User"}`),
        h("p", null, "Here's what is happening on the selected working date."),
        h("div", { className: "sil-ui-working-date" },
          h("span", { className: "sil-ui-working-date-label" }, "Working date"),
          h("strong", null, summaryDate.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })),
          isHistorical ? h("span", { className: "sil-ui-historical-chip" }, "Historical view") : null
        )
      ),
      h("div", { className: "sil-ui-dashboard-actions" },
        h("button", { type: "button", className: "sil-ui-button", onClick: onRefresh, disabled: refreshing }, refreshing ? "Updating…" : "Refresh"),
        h("input", {
          type: "date",
          className: "sil-ui-date-picker",
          value: summaryDateKey,
          onChange: (event) => {
            if (event.target.value) onDateChange(new Date(`${event.target.value}T00:00:00`));
          },
          "aria-label": "Filter dashboard date"
        })
      )
    ),
    h(motion.div, { className: "sil-ui-kpi-grid", variants: assemblyContainerMotion.variants },
      APPROVED_KPI_META.map((meta) => h(ApprovedKpiCard, { key: meta.key, meta, cards: viewModel.cards, onOpen: onOpenStat }))),
    h(motion.div, { className: "sil-ui-dashboard-chart-grid", variants: assemblyItemMotion.variants },
      h("section", { className: "sil-ui-panel" },
        h("div", { className: "sil-ui-panel-header" },
          h("div", null, h("h2", null, "Revenue / Activity Trend"), h("p", null, "Selected day, by hour"))
        ),
        h(RevenueTrendChart, { buckets: getHourlyRevenueBuckets(data.orders, summaryDate) })
      ),
      h("section", { className: "sil-ui-panel" },
        h("div", { className: "sil-ui-panel-header" },
          h("div", null, h("h2", null, "Expense vs Revenue"), h("p", null, "Selected day"))
        ),
        h(ExpenseProfitChart, { cards: viewModel.cards })
      )
    ),
    h(motion.div, { className: "sil-ui-dashboard-main-grid", variants: assemblyItemMotion.variants },
      h(ApprovedPaymentSummary, { summaryDate, summary: viewModel.dailyPaymentSummary, orders: data.orders, onOpenMethod: onOpenPayment }),
      h(ApprovedTestSummary, { rows: viewModel.dailyTestSummary, onViewAll: onViewAllTests, onSelectCategory })
    ),
    h(motion.div, { className: "sil-ui-dashboard-lower-grid", variants: assemblyItemMotion.variants },
      h(ApprovedRecentTransactions, { orders: viewModel.todaysOrders, onViewAll: onViewAllTransactions }),
      h(ApprovedAlerts, { cards: viewModel.cards, testRows: viewModel.dailyTestSummary, auditRows: data.auditPreview, onViewAllAudit, onSelectAudit })
    ),
    h(motion.div, { variants: assemblyItemMotion.variants },
      h(ApprovedExpenseOverview, { cards: viewModel.cards, expenses: data.expenses, onOpenExpenses: () => onOpenStat("todaysExpenses") })
    )
  );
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
  const [testCategoryListOpen, setTestCategoryListOpen] = React.useState(false);
  const [testCategoryDetail, setTestCategoryDetail] = React.useState(null);
  const [transactionsListOpen, setTransactionsListOpen] = React.useState(false);
  const [auditListOpen, setAuditListOpen] = React.useState(false);
  const [auditPage, setAuditPage] = React.useState(0);
  const [auditPageResult, setAuditPageResult] = React.useState(null);
  const [auditPageLoading, setAuditPageLoading] = React.useState(false);
  const auditPageRequestRef = React.useRef(0);
  const [selectedAuditEntry, setSelectedAuditEntry] = React.useState(null);
  const [adminAccessPromptOpen, setAdminAccessPromptOpen] = React.useState(false);
  const [refreshCount, setRefreshCount] = React.useState(0);
  const prefersReducedMotion = useReducedMotion();
  const shouldPlayAssemblyRef = React.useRef(null);
  if (shouldPlayAssemblyRef.current === null) shouldPlayAssemblyRef.current = !hasPlayedDashboardAssembly();
  // assemblyReplayToken > 0 means "play the assembly reveal": starts at 1 if
  // this is the first post-login mount (unplayed session flag), else 0. The
  // manual Refresh button (only that button - never the background
  // silhouette-data-updated auto-refresh) increments it again; ApprovedDashboard
  // watches this value (as a plain prop, not a React `key`) and replays the
  // reveal in place via framer-motion controls - no remount, so the data
  // reload path below is completely independent of this signal.
  const [assemblyReplayToken, setAssemblyReplayToken] = React.useState(() => (shouldPlayAssemblyRef.current ? 1 : 0));
  React.useEffect(() => {
    markDashboardAssemblyPlayed();
  }, []);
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
    function handleExternalDataChange() {
      setRefreshCount((count) => count + 1);
    }
    window.addEventListener("silhouette-data-updated", handleExternalDataChange);
    window.addEventListener("silhouette-clinical-data-updated", handleExternalDataChange);
    return () => {
      window.removeEventListener("silhouette-data-updated", handleExternalDataChange);
      window.removeEventListener("silhouette-clinical-data-updated", handleExternalDataChange);
    };
  }, []);

  // On-demand, selected-day-scoped, paginated audit fetch for the "View
  // all" modal - only runs while that modal is open, and refetches if the
  // requested page or the selected date changes while it's open. The
  // initial Dashboard load only ever carries 5 preview rows (data.auditPreview);
  // this is the only place the full selected-day audit list is requested.
  React.useEffect(() => {
    if (!auditListOpen) return undefined;
    const requestId = ++auditPageRequestRef.current;
    setAuditPageLoading(true);
    loadDashboardAuditPage(electronAPI, { date: summaryDateKey, page: auditPage, pageSize: 50 })
      .then((result) => {
        if (requestId !== auditPageRequestRef.current) return;
        setAuditPageResult(result);
      })
      .catch((err) => {
        if (requestId !== auditPageRequestRef.current) return;
        console.error("[DASHBOARD] Unable to load audit page:", err);
        setAuditPageResult({ auditLog: [], page: 0, pageSize: 50, total: 0, totalPages: 1 });
      })
      .finally(() => {
        if (requestId === auditPageRequestRef.current) setAuditPageLoading(false);
      });
    return undefined;
  }, [auditListOpen, auditPage, summaryDateKey, electronAPI]);

  React.useEffect(() => {
    if (!paymentMethodModal && !quickStatModal && !testCategoryListOpen && !testCategoryDetail && !transactionsListOpen && !auditListOpen && !selectedAuditEntry && !adminAccessPromptOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [paymentMethodModal, quickStatModal, testCategoryListOpen, testCategoryDetail, transactionsListOpen, auditListOpen, selectedAuditEntry, adminAccessPromptOpen]);

  if (loading && !data) return h(ApprovedDashboardSkeleton);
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
  const isFinancialStat = Boolean(quickStatModal && financialStatTypes.includes(quickStatModal));
  const quickPatients = quickStatModal && !isFinancialStat ? getQuickStatPatients(data.orders, quickStatModal, selectedDate) : [];
  const dateLabel = selectedDate.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const categoryDetailRows = testCategoryDetail ? getTestRecordsByCategory(data.orders, data.inventory, selectedDate, testCategoryDetail) : [];

  return h(React.Fragment, null,
    error ? h("div", { className: "module-error" }, error) : null,
    h(ApprovedDashboard, {
      user,
      viewModel,
      data,
      summaryDate,
      summaryDateKey,
      refreshing,
      onRefresh: () => {
        setRefreshCount((count) => count + 1);
        setAssemblyReplayToken((token) => token + 1);
      },
      onDateChange: (next) => {
        setSummaryDate(next);
        if (typeof onAppDateChange === "function") onAppDateChange(next);
      },
      onOpenPayment: setPaymentMethodModal,
      onOpenStat: setQuickStatModal,
      onViewAllTests: () => setTestCategoryListOpen(true),
      onSelectCategory: (category) => setTestCategoryDetail(category),
      onViewAllTransactions: () => setTransactionsListOpen(true),
      onViewAllAudit: () => {
        setAuditPage(0);
        setAuditListOpen(true);
      },
      onSelectAudit: (row) => setSelectedAuditEntry(row),
      assemblyReplayToken,
      prefersReducedMotion
    }),
    h(PaymentMethodModal, {
      method: paymentMethodModal,
      date: summaryDate,
      patients: paymentPatients,
      onClose: () => setPaymentMethodModal(null)
    }),
    h(QuickStatModal, {
      statType: isFinancialStat ? null : quickStatModal,
      patients: quickPatients,
      onClose: () => setQuickStatModal(null)
    }),
    h(ExpenseProfitModal, {
      statType: isFinancialStat ? quickStatModal : null,
      cards: viewModel.cards,
      expenses: data.expenses,
      date: selectedDate,
      onClose: () => setQuickStatModal(null)
    }),
    h(DashboardDetailModal, {
      title: testCategoryListOpen ? "Test Categories" : null,
      subtitle: dateLabel,
      columns: [
        { key: "category", label: "Test category" },
        { key: "testCount", label: "Tests done", align: "right" },
        { key: "totalAmount", label: "Total amount", align: "right", format: (row) => formatCurrency(row.totalAmount) }
      ],
      rows: viewModel.dailyTestSummary,
      emptyMessage: `No tests recorded for ${dateLabel}.`,
      onClose: () => setTestCategoryListOpen(false),
      onRowClick: (row) => {
        setTestCategoryListOpen(false);
        setTestCategoryDetail(row.category);
      }
    }),
    h(DashboardDetailModal, {
      title: testCategoryDetail ? `${testCategoryDetail} Tests` : null,
      subtitle: dateLabel,
      columns: [
        { key: "patientName", label: "Patient" },
        { key: "pid", label: "PID" },
        { key: "testName", label: "Test" },
        { key: "price", label: "Amount", align: "right", format: (row) => formatCurrency(row.price) },
        { key: "time", label: "Time" }
      ],
      rows: categoryDetailRows,
      emptyMessage: `No ${testCategoryDetail || ""} test records for ${dateLabel}.`,
      onClose: () => setTestCategoryDetail(null),
      footer: onNavigate ? h("button", { type: "button", className: "sil-ui-panel-link", onClick: () => onNavigate("/analysis") }, "Open Analytics module →") : null
    }),
    h(DashboardDetailModal, {
      title: transactionsListOpen ? "Recent Transactions" : null,
      subtitle: dateLabel,
      columns: [
        { key: "patientName", label: "Patient", format: (row) => row.patientName || "Unknown patient" },
        { key: "pid", label: "PID", format: (row) => row.patientId || row.pid || "—" },
        { key: "tests", label: "Tests", format: (row) => Array.isArray(row.services) ? row.services.length : 0 },
        { key: "total", label: "Amount", align: "right", format: (row) => formatCurrency(row.total || 0) },
        { key: "status", label: "Payment", format: (row) => paymentStatus(row).label },
        { key: "time", label: "Time", format: (row) => row.time || "—" }
      ],
      rows: viewModel.todaysOrders,
      emptyMessage: `No transactions recorded for ${dateLabel}.`,
      onClose: () => setTransactionsListOpen(false),
      footer: onNavigate ? h("button", { type: "button", className: "sil-ui-panel-link", onClick: () => onNavigate("/records") }, "Open Records module →") : null
    }),
    h(DashboardDetailModal, {
      title: auditListOpen ? "Audit Activity" : null,
      subtitle: dateLabel,
      columns: [
        { key: "time", label: "Time", format: (row) => formatAuditTime(row.timestamp) },
        { key: "user", label: "User", format: (row) => row.user || "System" },
        { key: "action", label: "Action", format: (row) => row.action || "—" },
        { key: "details", label: "Details", format: (row) => row.details || "—" }
      ],
      rows: (auditPageResult && auditPageResult.auditLog) || [],
      startIndex: ((auditPageResult && auditPageResult.page) || 0) * ((auditPageResult && auditPageResult.pageSize) || 50),
      pagination: {
        page: (auditPageResult && auditPageResult.page) || 0,
        totalPages: (auditPageResult && auditPageResult.totalPages) || 1,
        total: (auditPageResult && auditPageResult.total) || 0,
        loading: auditPageLoading,
        onPageChange: (nextPage) => setAuditPage(nextPage)
      },
      emptyMessage: `No audit activity for ${dateLabel}.`,
      onClose: () => setAuditListOpen(false),
      onRowClick: (row) => {
        setAuditListOpen(false);
        setSelectedAuditEntry(row);
      },
      footer: h("button", {
        type: "button",
        className: "sil-ui-panel-link",
        onClick: () => {
          if (user.role === "Admin") {
            setAuditListOpen(false);
            if (onNavigate) onNavigate("/audit");
          } else {
            setAdminAccessPromptOpen(true);
          }
        }
      }, "Open Audit module →")
    }),
    h(AuditDetailModal, { log: selectedAuditEntry, onClose: () => setSelectedAuditEntry(null) }),
    h(AdminAccessRequiredModal, { open: adminAccessPromptOpen, onClose: () => setAdminAccessPromptOpen(false) })
  );
}

module.exports = {
  AdminAccessRequiredModal,
  DailyPaymentSummary,
  DailyTestSummary,
  ExpenseProfitModal,
  NavigationCards,
  PaymentMethodModal,
  QuickStatsSection,
  QuickStatModal,
  ReactDashboardModule,
  SummaryCard
};



