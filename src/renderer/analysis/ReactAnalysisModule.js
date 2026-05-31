"use strict";

const React = require("react");
const ReactDOM = require("react-dom");
const {
  buildAnalyticsCsv,
  buildAnalyticsReportHtml,
  buildSummaryExport,
  calculateFilteredStats,
  calculateOrderStats,
  calculateOutstandingBalances,
  calculatePaymentAnalytics,
  calculateReferralAnalytics,
  calculateRevenueAnalytics,
  calculateServiceAnalytics,
  calculateStaffAnalytics,
  calculateTrendAnalytics,
  canViewAnalysis,
  formatCurrency,
  getDefaultDateRange
} = require("./analysisLogic");
const { loadAnalysisData } = require("./storageClient");
const { AssemblyLoader } = require("../shared/CardComponents");
const {
  calculateExpenseSummary,
  calculateProfitMetrics,
  expenseCategoryTotals,
  expenseTrend,
  formatCurrency: formatExpenseCurrency
} = require("../expenses/expenseLogic");

const h = React.createElement;

function Card({ label, value, subtext }) {
  return h("div", { className: "module-stat-card" },
    h("div", { className: "module-stat-label" }, label),
    h("div", { className: "module-stat-value" }, value),
    subtext ? h("div", { className: "module-stat-subtext" }, subtext) : null
  );
}

const CHART_COLORS = ["#2563EB", "#06B6D4", "#10B981", "#7C3AED", "#F59E0B"];

function renderPortal(node) {
  if (typeof document !== "undefined" && document.body) return ReactDOM.createPortal(node, document.body);
  return node;
}

function renderChartByType(type, rows) {
  if (rows.length === 0) return h("div", { className: "module-empty" }, "No chart data available.");
  if (type === "pie") return h(PieChart, { data: rows });
  if (type === "donut") return h(PieChart, { data: rows, donut: true });
  if (type === "bar") return h(BarChart, { data: rows });
  if (type === "horizontal") return h(BarChart, { data: rows, horizontal: true });
  return h(LineChart, { data: rows, area: type === "area" });
}

function ChartModal({ title, description, type, data, onClose }) {
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal analysis-modal-overlay", onClick: onClose },
    h("div", { className: "modal-content chart-modal analysis-chart-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" },
        h("div", null, h("h3", null, title), h("p", { className: "module-muted" }, description)),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Close")
      ),
      h("div", { className: "analysis-modal-chart-preview" }, renderChartByType(type, data)),
      h("div", { className: "chart-insight-grid" },
        data.map((item, index) => h("div", { key: `${item.label}-${index}` },
          h("span", null, item.label),
          h("strong", null, item.display || formatCurrency(item.value || 0))
        ))
      ),
      h("p", null, "This chart summarizes existing application data for the selected analytics context. Higher bars or larger slices represent stronger contribution to the selected metric, while trend lines show how values move across time.")
    )
  ));
}

function LineChart({ data, area }) {
  const width = 320;
  const height = 150;
  const max = Math.max(...data.map((item) => Number(item.value || 0)), 1);
  const points = data.map((item, index) => {
    const x = data.length === 1 ? width / 2 : (index / (data.length - 1)) * width;
    const y = height - (Number(item.value || 0) / max) * (height - 20) - 10;
    return `${x},${y}`;
  }).join(" ");
  const areaPoints = `0,${height} ${points} ${width},${height}`;
  return h("svg", { className: "analysis-chart-svg", viewBox: `0 0 ${width} ${height}`, role: "img" },
    area ? h("polygon", { points: areaPoints, fill: "rgba(37,99,235,0.16)" }) : null,
    h("polyline", { points, fill: "none", stroke: "#2563EB", strokeWidth: "5", strokeLinecap: "round", strokeLinejoin: "round" }),
    data.map((item, index) => {
      const [x, y] = points.split(" ")[index].split(",");
      return h("circle", { key: item.label, cx: x, cy: y, r: "4.5", fill: CHART_COLORS[index % CHART_COLORS.length] }, h("title", null, `${item.label}: ${item.display || item.value}`));
    })
  );
}

function BarChart({ data, horizontal = false }) {
  const max = Math.max(...data.map((item) => Number(item.value || 0)), 1);
  return h("div", { className: horizontal ? "analysis-bars horizontal" : "analysis-bars" },
    data.map((item, index) => h("div", { key: item.label, className: "analysis-bar-row" },
      h("span", null, item.label),
      h("div", { className: "analysis-bar-track" },
        h("div", {
          className: "analysis-bar-fill",
          style: { width: `${Math.max(4, (Number(item.value || 0) / max) * 100)}%`, background: CHART_COLORS[index % CHART_COLORS.length] },
          title: `${item.label}: ${item.display || item.value}`
        })
      )
    ))
  );
}

function PieChart({ data, donut = false }) {
  const total = data.reduce((sum, item) => sum + Number(item.value || 0), 0) || 1;
  let cursor = 0;
  const segments = data.map((item, index) => {
    const start = cursor;
    const size = (Number(item.value || 0) / total) * 100;
    cursor += size;
    return `${CHART_COLORS[index % CHART_COLORS.length]} ${start}% ${cursor}%`;
  }).join(", ");
  return h("div", { className: "analysis-pie-wrap" },
    h("div", { className: donut ? "analysis-pie donut" : "analysis-pie", style: { background: `conic-gradient(${segments})` } }),
    h("div", { className: "analysis-legend" }, data.map((item, index) => h("span", { key: item.label },
      h("i", { style: { background: CHART_COLORS[index % CHART_COLORS.length] } }),
      `${item.label} ${item.display || ""}`
    )))
  );
}

function ChartCard({ title, description, type, data }) {
  const [open, setOpen] = React.useState(false);
  const rows = (data || []).filter((item) => Number(item.value || 0) >= 0).slice(0, 10);
  return h("article", { className: `analysis-chart-card chart-${type}`, onClick: () => setOpen(true), onKeyDown: (event) => { if (event.key === "Enter" || event.key === " ") setOpen(true); }, role: "button", tabIndex: 0 },
    h("div", { className: "chart-card-header" },
      h("div", null, h("span", null, "Animated Insight"), h("h3", null, title)),
      h("button", { type: "button", className: "react-secondary-button", onClick: (event) => { event.stopPropagation(); setOpen(true); } }, "Explain")
    ),
    renderChartByType(type, rows),
    h("p", null, description),
    open ? h(ChartModal, { title, description, type, data: rows, onClose: () => setOpen(false) }) : null
  );
}

function AnalyticsFilters({ range, onChange, appDate }) {
  return h("section", { className: "module-panel" },
    h("h3", null, "Filter by Date Range"),
    h("div", { className: "module-filter-grid" },
      h("label", null, "Start Date", h("input", { type: "date", value: range.start || "", onChange: (event) => onChange({ ...range, start: event.target.value }) })),
      h("label", null, "End Date", h("input", { type: "date", value: range.end || "", onChange: (event) => onChange({ ...range, end: event.target.value }) })),
      h("button", { type: "button", className: "react-secondary-button", onClick: () => onChange(getDefaultDateRange(appDate)) }, "Reset to Last 30 Days")
    )
  );
}

function RevenueSummaryCards({ orders, range, appDate }) {
  const filtered = calculateFilteredStats(orders, range);
  const stats = calculateOrderStats(orders);
  const revenue = calculateRevenueAnalytics(orders, appDate);
  const chartData = [
    { label: "Daily", value: revenue.daily, display: formatCurrency(revenue.daily) },
    { label: "Weekly", value: revenue.weekly, display: formatCurrency(revenue.weekly) },
    { label: "Monthly", value: revenue.monthly, display: formatCurrency(revenue.monthly) },
    { label: "Yearly", value: revenue.yearly, display: formatCurrency(revenue.yearly) }
  ];
  return h(React.Fragment, null,
    h(ChartCard, { title: "Revenue Snapshot", description: "Compares current daily, weekly, monthly, and yearly revenue using existing order totals.", type: "area", data: chartData }),
    h("div", { className: "module-stat-grid" },
      h(Card, { label: "Total Income (Selected Period)", value: formatCurrency(filtered.totalRevenue), subtext: `${filtered.orderCount} orders in period` }),
      h(Card, { label: "Total Discounts (Selected Period)", value: formatCurrency(filtered.totalDiscounts), subtext: "Value given to patients" }),
      h(Card, { label: "Outstanding Balance (All Time)", value: formatCurrency(stats.pendingBalance), subtext: "Awaiting payment" }),
      h(Card, { label: "Total Revenue (All Time)", value: formatCurrency(stats.totalRevenue), subtext: `${stats.paidOrders} completed orders` }),
      h(Card, { label: "Average Order Value (All Time)", value: formatCurrency(stats.totalOrders > 0 ? (stats.totalRevenue + stats.pendingBalance) / stats.totalOrders : 0), subtext: "Per patient" }),
      h(Card, { label: "Daily / Weekly / Monthly / Yearly", value: formatCurrency(revenue.daily), subtext: `${formatCurrency(revenue.weekly)} / ${formatCurrency(revenue.monthly)} / ${formatCurrency(revenue.yearly)}` })
    )
  );
}

function ExpenseAnalyticsSection({ expenses, orders, appDate }) {
  const summary = calculateExpenseSummary(expenses, appDate);
  const profit = calculateProfitMetrics(orders, expenses, appDate);
  const categoryRows = expenseCategoryTotals(expenses).slice(0, 8);
  const dailyRows = expenseTrend(expenses).slice(-10);
  const monthlyRows = expenseTrend(expenses, "month").slice(-10);
  const distributionRows = categoryRows.map((row) => ({ ...row, display: row.display || formatExpenseCurrency(row.value) }));
  return h("section", { className: "module-panel" },
    h("h3", null, "Expense Analytics"),
    h("div", { className: "module-stat-grid" },
      h(Card, { label: "Today's Expenses", value: formatCurrency(summary.today), subtext: "Operational spend today" }),
      h(Card, { label: "Weekly Expenses", value: formatCurrency(summary.weekly), subtext: "Current week" }),
      h(Card, { label: "Monthly Expenses", value: formatCurrency(summary.monthly), subtext: "Current month" }),
      h(Card, { label: "Yearly Expenses", value: formatCurrency(summary.yearly), subtext: "Current year" })
    ),
    h("div", { className: "analysis-chart-grid" },
      h(ChartCard, { title: "Expense by Category", description: "Shows how clinic expenses are distributed across operational categories.", type: "pie", data: categoryRows }),
      h(ChartCard, { title: "Expense Trend", description: "Line chart of recent daily expenses.", type: "line", data: dailyRows }),
      h(ChartCard, { title: "Monthly Expense Comparison", description: "Compares expense totals by month.", type: "bar", data: monthlyRows }),
      h(ChartCard, { title: "Category Distribution", description: "Donut chart of category share.", type: "donut", data: distributionRows })
    ),
    h("div", { className: "module-stat-grid" },
      h(Card, { label: "Revenue", value: formatCurrency(profit.revenue), subtext: "Current month" }),
      h(Card, { label: "Expenses", value: formatCurrency(profit.expenses), subtext: "Current month" }),
      h(Card, { label: "Outstanding", value: formatCurrency(profit.outstanding), subtext: "Shown separately from profit" }),
      h(Card, { label: "Net Profit", value: formatCurrency(profit.netProfit), subtext: "Revenue minus expenses" })
    )
  );
}

function PaymentAnalyticsSection({ orders }) {
  const payment = calculatePaymentAnalytics(orders);
  const chartData = [
    { label: "Cash", value: payment.methodTotals.cash, display: formatCurrency(payment.methodTotals.cash) },
    { label: "POS", value: payment.methodTotals.pos, display: formatCurrency(payment.methodTotals.pos) },
    { label: "Transfer", value: payment.methodTotals.transfer, display: formatCurrency(payment.methodTotals.transfer) },
    { label: "Split", value: payment.methodTotals.split, display: formatCurrency(payment.methodTotals.split) }
  ];
  return h("section", { className: "module-panel" },
    h("h3", null, "Payment Method Breakdown (By Amount)"),
    h(ChartCard, { title: "Payment Methods", description: "Shows how paid revenue is distributed across payment channels.", type: "pie", data: chartData }),
    h("div", { className: "module-stat-grid" },
      h(Card, { label: "Cash Payments", value: formatCurrency(payment.methodTotals.cash), subtext: `${payment.fullPaymentRecords} full payments` }),
      h(Card, { label: "POS Payments", value: formatCurrency(payment.methodTotals.pos), subtext: `${payment.installmentRecords} installment payments` }),
      h(Card, { label: "Transfer Payments", value: formatCurrency(payment.methodTotals.transfer), subtext: `Split total: ${formatCurrency(payment.methodTotals.split)}` }),
      h(Card, { label: "Total Paid / Pending", value: formatCurrency(payment.totalPaid), subtext: formatCurrency(payment.totalPending) })
    )
  );
}

function OutstandingBalanceSection({ orders }) {
  const outstanding = calculateOutstandingBalances(orders);
  const chartData = outstanding.patients.slice(0, 8).map((patient) => ({
    label: patient.patientName || patient.pid,
    value: patient.balance,
    display: formatCurrency(patient.balance)
  }));
  return h("section", { className: "module-panel" },
    h("h3", null, "Outstanding Balances"),
    h(ChartCard, { title: "Outstanding Balances", description: "Ranks patients by outstanding balance using existing balance values.", type: "bar", data: chartData }),
    h("div", { className: "module-stat-grid" },
      h(Card, { label: "Total Outstanding Amount", value: formatCurrency(outstanding.totalOutstanding), subtext: "Balance field total" }),
      h(Card, { label: "Outstanding Patients", value: String(outstanding.outstandingPatientCount), subtext: `${outstanding.installmentCount} installment records` })
    ),
    outstanding.patients.length === 0 ? h("div", { className: "module-empty" }, "No outstanding balances.") :
      h("table", { className: "module-table" },
        h("thead", null, h("tr", null, h("th", null, "Patient"), h("th", null, "PID"), h("th", null, "Date"), h("th", null, "Balance"))),
        h("tbody", null, outstanding.patients.slice(0, 10).map((patient) => h("tr", { key: `${patient.pid}-${patient.date}` },
          h("td", null, patient.patientName), h("td", null, patient.pid), h("td", null, patient.date), h("td", null, formatCurrency(patient.balance))
        )))
      )
  );
}

function ServiceAnalyticsSection({ orders, inventory, range }) {
  const service = calculateServiceAnalytics(orders, inventory, range);
  const topChart = service.topTests.slice(0, 8).map((item) => ({ label: item.name, value: item.count, display: `${item.count} orders` }));
  const categoryChart = service.categoryTotals.slice(0, 8).map((item) => ({ label: item.category, value: item.revenue, display: formatCurrency(item.revenue) }));
  return h("section", { className: "module-panel" },
    h("h3", null, "Service Analytics"),
    h("div", { className: "analysis-chart-grid" },
      h(ChartCard, { title: "Service Volume", description: "Compares requested tests by volume in the selected period.", type: "horizontal", data: topChart }),
      h(ChartCard, { title: "Category Revenue", description: "Shows revenue contribution by service category.", type: "bar", data: categoryChart })
    ),
    h("div", { className: "module-stat-grid" },
      h(Card, { label: "Test Volume", value: String(service.totalVolume), subtext: "Selected period services" }),
      h(Card, { label: "Most Requested Test", value: service.topTests[0] ? service.topTests[0].name : "No tests", subtext: service.topTests[0] ? `${service.topTests[0].count} orders` : "0 orders" })
    ),
    h("div", { className: "module-two-col" },
      h("div", null,
        h("h4", null, "Most Requested Tests"),
        service.topTests.length === 0 ? h("div", { className: "module-empty" }, "No tests recorded.") :
          h("table", { className: "module-table" }, h("tbody", null, service.topTests.slice(0, 10).map((item) => h("tr", { key: item.name }, h("td", null, item.name), h("td", null, String(item.count)), h("td", null, formatCurrency(item.revenue))))))
      ),
      h("div", null,
        h("h4", null, "Category Totals"),
        service.categoryTotals.length === 0 ? h("div", { className: "module-empty" }, "No categories recorded.") :
          h("table", { className: "module-table" }, h("tbody", null, service.categoryTotals.slice(0, 10).map((item) => h("tr", { key: item.category }, h("td", null, item.category), h("td", null, String(item.count)), h("td", null, formatCurrency(item.revenue))))))
      )
    )
  );
}

function ReferralAnalyticsSection({ orders, prList, inventory, range }) {
  const referrals = calculateReferralAnalytics(orders, prList, range, inventory);
  const prChart = referrals.prTotals.slice(0, 8).map((item) => ({ label: item.name, value: item.revenue, display: formatCurrency(item.revenue) }));
  const hospitalChart = referrals.hospitalTotals.slice(0, 8).map((item) => ({ label: item.hospital, value: item.totalRevenue, display: formatCurrency(item.totalRevenue) }));
  return h("section", { className: "module-panel" },
    h("h3", null, "Referral Analytics"),
    h("div", { className: "analysis-chart-grid" },
      h(ChartCard, { title: "PR Referral Revenue", description: "Donut chart of revenue attributed to PR agents.", type: "donut", data: prChart }),
      h(ChartCard, { title: "Hospital Referral Revenue", description: "Hospital revenue contribution for the selected period.", type: "bar", data: hospitalChart })
    ),
    h("div", { className: "module-two-col" },
      h("div", null,
        h("h4", null, "PR Referral Totals"),
        referrals.prTotals.length === 0 ? h("div", { className: "module-empty" }, "No PR referrals in selected period.") :
          h("table", { className: "module-table" }, h("tbody", null, referrals.prTotals.slice(0, 10).map((item) => h("tr", { key: item.name }, h("td", null, item.name), h("td", null, String(item.orders)), h("td", null, formatCurrency(item.revenue)), h("td", null, formatCurrency(item.commission))))))
      ),
      h("div", null,
        h("h4", null, "Hospital Referral Totals"),
        referrals.hospitalTotals.length === 0 ? h("div", { className: "module-empty" }, "No hospital referrals in selected period.") :
          h("table", { className: "module-table" }, h("tbody", null, referrals.hospitalTotals.slice(0, 10).map((item) => h("tr", { key: item.hospital }, h("td", null, item.hospital), h("td", null, String(item.orders)), h("td", null, formatCurrency(item.totalRevenue))))))
      )
    )
  );
}

function StaffAnalyticsSection({ orders }) {
  const staff = calculateStaffAnalytics(orders);
  const chartData = staff.slice(0, 8).map((item) => ({ label: item.staffName, value: item.revenue, display: formatCurrency(item.revenue) }));
  return h("section", { className: "module-panel" },
    h("h3", null, "Staff Analytics"),
    h(ChartCard, { title: "Staff Revenue", description: "Horizontal comparison of revenue handled by staff.", type: "horizontal", data: chartData }),
    staff.length === 0 ? h("div", { className: "module-empty" }, "No staff activity recorded.") :
      h("table", { className: "module-table" },
        h("thead", null, h("tr", null, h("th", null, "Staff"), h("th", null, "Orders"), h("th", null, "Revenue"), h("th", null, "Tests"))),
        h("tbody", null, staff.map((item) => h("tr", { key: item.staffName }, h("td", null, item.staffName), h("td", null, String(item.orders)), h("td", null, formatCurrency(item.revenue)), h("td", null, String(item.testCount)))))
      )
  );
}

function RevenueTrendSection({ orders }) {
  const trends = calculateTrendAnalytics(orders);
  const dailyChart = trends.daily.slice(-12).map((item) => ({ label: item.date, value: item.revenue, display: formatCurrency(item.revenue) }));
  const monthlyChart = trends.monthly.slice(-12).map((item) => ({ label: item.month, value: item.revenue, display: formatCurrency(item.revenue) }));
  const yearlyChart = trends.yearly.slice(-8).map((item) => ({ label: item.year, value: item.revenue, display: formatCurrency(item.revenue) }));
  return h("section", { className: "module-panel" },
    h("h3", null, "Revenue Trends"),
    h("div", { className: "analysis-chart-grid" },
      h(ChartCard, { title: "Daily Revenue Trend", description: "Area chart showing recent daily revenue movement.", type: "area", data: dailyChart }),
      h(ChartCard, { title: "Monthly Revenue", description: "Line chart showing monthly revenue movement.", type: "line", data: monthlyChart }),
      h(ChartCard, { title: "Yearly Revenue", description: "Column chart showing yearly revenue totals.", type: "bar", data: yearlyChart })
    ),
    h("div", { className: "module-stat-grid" },
      h(Card, { label: "Daily Trend Points", value: String(trends.daily.length), subtext: trends.daily[trends.daily.length - 1] ? formatCurrency(trends.daily[trends.daily.length - 1].revenue) : formatCurrency(0) }),
      h(Card, { label: "Monthly Trend Points", value: String(trends.monthly.length), subtext: trends.monthly[trends.monthly.length - 1] ? formatCurrency(trends.monthly[trends.monthly.length - 1].revenue) : formatCurrency(0) }),
      h(Card, { label: "Yearly Trend Points", value: String(trends.yearly.length), subtext: trends.yearly[trends.yearly.length - 1] ? formatCurrency(trends.yearly[trends.yearly.length - 1].revenue) : formatCurrency(0) })
    )
  );
}

function AnalyticsExportPanel({ data, range, appDate }) {
  const [preview, setPreview] = React.useState(null);

  function download(name, content, type = "text/csv") {
    if (typeof window === "undefined" || !window.Blob) return;
    const blob = new Blob([content], { type });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    window.URL.revokeObjectURL(url);
  }

  function openPreview(name, content, type = "text/csv") {
    setPreview({ name, content, type });
  }

  return h("section", { className: "module-panel" },
    h("h3", null, "Analytics Export"),
    h("div", { className: "module-actions" },
      h("button", { type: "button", className: "react-primary-button", onClick: () => openPreview("analytics-report.csv", buildAnalyticsCsv({ ...data, range })) }, "CSV Export"),
      h("button", { type: "button", className: "react-secondary-button", onClick: () => openPreview("analytics-summary.csv", buildSummaryExport({ ...data, range, appDate })) }, "Summary Export"),
      h("button", { type: "button", className: "react-secondary-button", onClick: () => openPreview("analytics-report.html", buildAnalyticsReportHtml({ ...data, range }), "text/html") }, "Analytics Report Export")
    ),
    preview ? h(ExportPreviewModal, {
      preview,
      onClose: () => setPreview(null),
      onDownload: () => {
        download(preview.name, preview.content, preview.type);
        setPreview(null);
      }
    }) : null
  );
}

function ExportPreviewModal({ preview, onClose, onDownload }) {
  if (!preview) return null;
  const isHtml = preview.type === "text/html";
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal analysis-modal-overlay", onClick: onClose },
    h("div", { className: "modal-content module-modal analysis-export-preview-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" },
        h("div", null, h("h3", null, "Preview Export"), h("p", { className: "module-muted" }, preview.name)),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Close")
      ),
      isHtml
        ? h("iframe", { title: "Analytics report preview", srcDoc: preview.content })
        : h("pre", { className: "analysis-export-preview-text" }, preview.content),
      h("div", { className: "modal-footer-actions" },
        h("button", { type: "button", className: "react-primary-button", onClick: onDownload }, "Download"),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Cancel")
      )
    )
  ));
}

function ReactAnalysisModule({ currentUser, electronAPI, initialData, appDate = new Date() }) {
  const [data, setData] = React.useState(initialData || null);
  const [loading, setLoading] = React.useState(!initialData);
  const [error, setError] = React.useState(null);
  const [range, setRange] = React.useState(getDefaultDateRange(appDate));

  async function load() {
    if (initialData) {
      setData(initialData);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setData(await loadAnalysisData(electronAPI));
    } catch (err) {
      setError(err.message || "Unable to load analytics.");
    } finally {
      setLoading(false);
    }
  }

  React.useEffect(() => { load(); }, []);

  if (loading) return h(AssemblyLoader, { className: "react-module", panels: 8 });
  if (error) return h("section", { className: "react-placeholder-view" }, h("h2", null, "Analytics & Reports"), h("p", null, error), h("button", { type: "button", className: "react-secondary-button", onClick: () => setError(null) }, "Dismiss"));
  if (!canViewAnalysis(currentUser)) return h("section", { className: "react-placeholder-view" }, h("h2", null, "Analytics & Reports"), h("p", null, "Access Denied: You do not have permission to view analytics."));

  return h("section", { className: "react-module" },
    h("div", { className: "module-title-row" },
      h("h2", null, "Analytics & Reports"),
      h("button", { type: "button", className: "react-secondary-button", onClick: load }, "Refresh")
    ),
    h(AnalyticsFilters, { range, onChange: setRange, appDate }),
    h(RevenueSummaryCards, { orders: data.orders, range, appDate }),
    h(ExpenseAnalyticsSection, { expenses: data.expenses || [], orders: data.orders, appDate }),
    h(PaymentAnalyticsSection, { orders: data.orders }),
    h(OutstandingBalanceSection, { orders: data.orders }),
    h(ServiceAnalyticsSection, { orders: data.orders, inventory: data.inventory, range }),
    h(ReferralAnalyticsSection, { orders: data.orders, prList: data.prList, inventory: data.inventory, range }),
    h(StaffAnalyticsSection, { orders: data.orders }),
    h(RevenueTrendSection, { orders: data.orders }),
    h(AnalyticsExportPanel, { data, range, appDate })
  );
}

module.exports = {
  AnalyticsExportPanel,
  ExportPreviewModal,
  AnalyticsFilters,
  OutstandingBalanceSection,
  PaymentAnalyticsSection,
  ExpenseAnalyticsSection,
  ReactAnalysisModule,
  ReferralAnalyticsSection,
  RevenueSummaryCards,
  RevenueTrendSection,
  ServiceAnalyticsSection,
  StaffAnalyticsSection
};

