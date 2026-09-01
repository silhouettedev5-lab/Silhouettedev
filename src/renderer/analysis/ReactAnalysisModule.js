"use strict";

const React = require("react");
const ReactDOM = require("react-dom");
const { DataTablePagination } = require("../shared/DataTablePagination");
const {
  buildAnalyticsCsv,
  buildAnalyticsReportHtml,
  buildHospitalReportCsv,
  buildPRReportCsv,
  buildReferralReportHtml,
  buildSummaryExport,
  calculateFilteredStats,
  calculateHospitalReportRows,
  calculateOrderStats,
  calculateOutstandingBalances,
  calculatePaymentAnalytics,
  calculateReferralAnalytics,
  calculatePRReportRows,
  calculateRevenueAnalytics,
  calculateServiceAnalytics,
  calculateStaffAnalytics,
  calculateTrendAnalytics,
  canViewAnalysis,
  formatCurrency,
  formatPercentage,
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
const MONTH_OPTIONS = [
  ["01", "January"], ["02", "February"], ["03", "March"], ["04", "April"],
  ["05", "May"], ["06", "June"], ["07", "July"], ["08", "August"],
  ["09", "September"], ["10", "October"], ["11", "November"], ["12", "December"]
];
const REPORT_PAGE_SIZE = 25;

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

function getInitialReportFilters(appDate = new Date()) {
  const date = appDate instanceof Date ? appDate : new Date(appDate);
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  return { month: String(safeDate.getMonth() + 1).padStart(2, "0"), year: String(safeDate.getFullYear()) };
}

function getReportYears(orders = [], appDate = new Date()) {
  const date = appDate instanceof Date ? appDate : new Date(appDate);
  const years = new Set([String((Number.isNaN(date.getTime()) ? new Date() : date).getFullYear())]);
  (orders || []).forEach((order) => {
    const orderDate = new Date(order.date);
    if (!Number.isNaN(orderDate.getTime())) years.add(String(orderDate.getFullYear()));
  });
  return Array.from(years).sort((a, b) => Number(b) - Number(a));
}

function downloadTextFile(name, content, type = "text/csv") {
  if (typeof window === "undefined" || !window.Blob || typeof document === "undefined") return;
  const blob = new Blob([content], { type });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.URL.revokeObjectURL(url);
}

function printReportHtml(html) {
  if (typeof window === "undefined" || !window.open) return;
  const printWindow = window.open("", "_blank");
  if (!printWindow) return;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

function reportLabel(type) {
  return type === "hospital" ? "Hospital" : "PR Agent";
}

function reportFileSlug(type) {
  return type === "hospital" ? "hospital_analysis" : "pr_agent_analysis";
}

function ReportFilterControls({ filters, years, onChange }) {
  return h("div", { className: "analysis-report-filters" },
    h("label", null, "Selected Month", h("select", { value: filters.month, onChange: (event) => onChange({ ...filters, month: event.target.value }) },
      h("option", { value: "all" }, "All Months"),
      MONTH_OPTIONS.map(([value, label]) => h("option", { key: value, value }, label))
    )),
    h("label", null, "Selected Year", h("select", { value: filters.year, onChange: (event) => onChange({ ...filters, year: event.target.value }) },
      h("option", { value: "all" }, "All Years"),
      years.map((year) => h("option", { key: year, value: year }, year))
    ))
  );
}

function ReportChartCard({ title, description, type, data, onOpen }) {
  const rows = (data || []).filter((item) => Number(item.value || 0) >= 0).slice(0, 10);
  return h("article", { className: `analysis-chart-card analysis-report-entry chart-${type}`, onClick: onOpen, onKeyDown: (event) => { if (event.key === "Enter" || event.key === " ") onOpen(); }, role: "button", tabIndex: 0 },
    h("div", { className: "chart-card-header" },
      h("div", null, h("span", null, "Reporting Center"), h("h3", null, title)),
      h("button", { type: "button", className: "react-secondary-button", onClick: (event) => { event.stopPropagation(); onOpen(); } }, "Open")
    ),
    renderChartByType(type, rows),
    h("p", null, description)
  );
}

function ReportSummaryCards({ type, rows }) {
  const totals = rows.reduce((acc, row) => ({ patients: acc.patients + Number(row.patients || 0), revenue: acc.revenue + Number(row.revenue || 0), commission: acc.commission + Number(row.commission || 0), companyRevenue: acc.companyRevenue + Number(row.companyRevenue || 0) }), { patients: 0, revenue: 0, commission: 0, companyRevenue: 0 });
  return h("div", { className: "analysis-report-kpi-grid" },
    h(Card, { label: "Patients", value: String(totals.patients), subtext: "Selected period" }),
    h(Card, { label: "Revenue Generated", value: formatCurrency(totals.revenue), subtext: `${rows.length} ${reportLabel(type).toLowerCase()} records` }),
    type === "pr" ? h(Card, { label: "Commission Earned", value: formatCurrency(totals.commission), subtext: "Existing 10% rule" }) : h(Card, { label: "Average Revenue", value: formatCurrency(totals.patients > 0 ? totals.revenue / totals.patients : 0), subtext: "Per patient" }),
    type === "pr" ? h(Card, { label: "Company Revenue", value: formatCurrency(totals.companyRevenue), subtext: "Revenue less commission" }) : h(Card, { label: "Percentage Contribution", value: formatPercentage(rows[0] ? rows[0].percentage : 0), subtext: rows[0] ? `Leader: ${rows[0].hospital}` : "No leader" })
  );
}

function ReportRowsTable({ type, rows, startIndex = 0 }) {
  const headers = type === "hospital" ? ["S/N", "Hospital", "Patients", "Revenue", "Average Revenue per Patient", "Percentage"] : ["S/N", "PR Agent", "Patients", "Revenue Generated", "Commission", "Company Revenue", "Percentage"];
  return h("div", { className: "sil-ui-analysis-report-scroll", role: "region", "aria-label": `${reportLabel(type)} report table`, tabIndex: 0 }, h("table", { className: "module-table analysis-report-table" },
    h("thead", null, h("tr", null, headers.map((header) => h("th", { key: header }, header)))),
    h("tbody", null, rows.length === 0 ? h("tr", null, h("td", { colSpan: headers.length }, "No records found.")) : rows.map((row, index) => type === "hospital"
      ? h("tr", { key: `${row.hospital}-${startIndex + index}` }, h("td", null, String(startIndex + index + 1)), h("td", null, row.hospital), h("td", { className: "analysis-report-number" }, String(row.patients)), h("td", { className: "analysis-report-number" }, formatCurrency(row.revenue)), h("td", { className: "analysis-report-number" }, formatCurrency(row.averageRevenue)), h("td", { className: "analysis-report-number" }, formatPercentage(row.percentage)))
      : h("tr", { key: `${row.name}-${startIndex + index}` }, h("td", null, String(startIndex + index + 1)), h("td", null, row.name), h("td", { className: "analysis-report-number" }, String(row.patients)), h("td", { className: "analysis-report-number" }, formatCurrency(row.revenue)), h("td", { className: "analysis-report-number" }, formatCurrency(row.commission)), h("td", { className: "analysis-report-number" }, formatCurrency(row.companyRevenue)), h("td", { className: "analysis-report-number" }, formatPercentage(row.percentage)))
    ))
  ));
}

function ReferralSummaryModal({ type, rows, filters, years, onFiltersChange, onFullRecord, onPrint, onExport, onClose }) {
  const topRows = rows.slice(0, 10);
  const title = type === "hospital" ? "Top 10 Hospitals" : "Top 10 PR Agents";
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal analysis-modal-overlay", onClick: onClose },
    h("div", { className: "modal-content module-modal analysis-report-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" }, h("div", null, h("h3", null, title), h("p", { className: "module-muted" }, "Revenue, patient count, and contribution analysis for the selected period.")), h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Close")),
      h(ReportFilterControls, { filters, years, onChange: onFiltersChange }),
      h(ReportSummaryCards, { type, rows: topRows }),
      h(ReportRowsTable, { type, rows: topRows }),
      h("div", { className: "modal-footer-actions analysis-report-actions" }, h("button", { type: "button", className: "react-primary-button", onClick: onFullRecord }, "View Full Record"), h("button", { type: "button", className: "react-secondary-button", onClick: () => onPrint(topRows) }, "Print"), h("button", { type: "button", className: "react-secondary-button", onClick: () => onExport(topRows) }, "Export to Excel"), h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Close"))
    )
  ));
}

function ReferralFullRecordModal({ type, rows, filters, years, onFiltersChange, onPrint, onExport, onClose }) {
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  React.useEffect(() => { setPage(1); }, [type, filters.month, filters.year, search]);
  const searchedRows = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) => String(type === "hospital" ? row.hospital : row.name).toLowerCase().includes(term));
  }, [rows, search, type]);
  const totalPages = Math.max(1, Math.ceil(searchedRows.length / REPORT_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = searchedRows.slice((currentPage - 1) * REPORT_PAGE_SIZE, currentPage * REPORT_PAGE_SIZE);
  const title = type === "hospital" ? "Hospital Full Record" : "PR Agent Full Record";
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal analysis-modal-overlay", onClick: onClose },
    h("div", { className: "modal-content module-modal analysis-report-modal analysis-report-fullscreen", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" }, h("div", null, h("h3", null, title), h("p", { className: "module-muted" }, "Every saved record sorted from highest revenue to lowest.")), h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Close")),
      h("div", { className: "analysis-report-toolbar" }, h("label", null, "Search", h("input", { type: "search", value: search, placeholder: `Search ${reportLabel(type).toLowerCase()}...`, onChange: (event) => setSearch(event.target.value) })), h(ReportFilterControls, { filters, years, onChange: onFiltersChange })),
      h(ReportRowsTable, { type, rows: pageRows, startIndex: (currentPage - 1) * REPORT_PAGE_SIZE }),
      h("div", { className: "analysis-report-pagination" }, h("span", null, `${searchedRows.length} records | Page ${currentPage} of ${totalPages}`), h("div", null, h("button", { type: "button", className: "react-secondary-button", disabled: currentPage <= 1, onClick: () => setPage((value) => Math.max(1, value - 1)) }, "Previous"), h("button", { type: "button", className: "react-secondary-button", disabled: currentPage >= totalPages, onClick: () => setPage((value) => Math.min(totalPages, value + 1)) }, "Next"))),
      h("div", { className: "modal-footer-actions analysis-report-actions" }, h("button", { type: "button", className: "react-secondary-button", onClick: () => onPrint(searchedRows) }, "Print"), h("button", { type: "button", className: "react-secondary-button", onClick: () => onExport(searchedRows) }, "Export Excel"), h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Close"))
    )
  ));
}

function AnalyticsFilters({ range, onChange, appDate }) {
  return h("div", { className: "sil-ui-analysis-filterbar" },
    h("span", { className: "sil-ui-analysis-filter-label" }, "Analysis period"),
    h("label", { className: "sil-ui-analysis-filter-field" }, h("span", null, "Start Date"), h("input", { type: "date", value: range.start || "", onChange: (event) => onChange({ ...range, start: event.target.value }) })),
    h("label", { className: "sil-ui-analysis-filter-field" }, h("span", null, "End Date"), h("input", { type: "date", value: range.end || "", onChange: (event) => onChange({ ...range, end: event.target.value }) })),
    h("button", { type: "button", className: "react-secondary-button", onClick: () => onChange(getDefaultDateRange(appDate)) }, "Reset")
  );
}

function RevenueSummaryCards({ analytics, orders, range, appDate }) {
  const fallbackFiltered = React.useMemo(() => calculateFilteredStats(orders, range), [orders, range && range.start, range && range.end]);
  const fallbackStats = React.useMemo(() => calculateOrderStats(orders), [orders]);
  const fallbackRevenue = React.useMemo(() => calculateRevenueAnalytics(orders, appDate), [orders, appDate]);
  const filtered = analytics?.filteredStats || fallbackFiltered;
  const stats = analytics?.orderStats || fallbackStats;
  const revenue = analytics?.revenue || fallbackRevenue;
  const chartData = React.useMemo(() => [
    { label: "Daily", value: revenue.daily, display: formatCurrency(revenue.daily) },
    { label: "Weekly", value: revenue.weekly, display: formatCurrency(revenue.weekly) },
    { label: "Monthly", value: revenue.monthly, display: formatCurrency(revenue.monthly) },
    { label: "Yearly", value: revenue.yearly, display: formatCurrency(revenue.yearly) }
  ], [revenue]);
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

function ExpenseAnalyticsSection({ analytics, expenses, orders, appDate }) {
  const fallbackSummary = React.useMemo(() => calculateExpenseSummary(expenses, appDate), [expenses, appDate]);
  const fallbackProfit = React.useMemo(() => calculateProfitMetrics(orders, expenses, appDate), [orders, expenses, appDate]);
  const fallbackCategoryRows = React.useMemo(() => expenseCategoryTotals(expenses).slice(0, 8), [expenses]);
  const fallbackDailyRows = React.useMemo(() => expenseTrend(expenses).slice(-10), [expenses]);
  const fallbackMonthlyRows = React.useMemo(() => expenseTrend(expenses, "month").slice(-10), [expenses]);
  const summary = analytics?.summary || fallbackSummary;
  const profit = analytics?.profit || fallbackProfit;
  const categoryRows = analytics?.categoryRows || fallbackCategoryRows;
  const dailyRows = analytics?.dailyRows || fallbackDailyRows;
  const monthlyRows = analytics?.monthlyRows || fallbackMonthlyRows;
  const distributionRows = React.useMemo(() => categoryRows.map((row) => ({ ...row, display: row.display || formatExpenseCurrency(row.value) })), [categoryRows]);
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

function PaymentAnalyticsSection({ analytics, orders }) {
  const fallbackPayment = React.useMemo(() => calculatePaymentAnalytics(orders), [orders]);
  const payment = analytics || fallbackPayment;
  const chartData = React.useMemo(() => [
    { label: "Cash", value: payment.methodTotals.cash, display: formatCurrency(payment.methodTotals.cash) },
    { label: "POS", value: payment.methodTotals.pos, display: formatCurrency(payment.methodTotals.pos) },
    { label: "Transfer", value: payment.methodTotals.transfer, display: formatCurrency(payment.methodTotals.transfer) },
    { label: "Split", value: payment.methodTotals.split, display: formatCurrency(payment.methodTotals.split) }
  ], [payment]);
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

function OutstandingBalanceSection({ analytics, orders }) {
  const fallbackOutstanding = React.useMemo(() => calculateOutstandingBalances(orders), [orders]);
  const outstanding = analytics || fallbackOutstanding;
  const chartData = React.useMemo(() => outstanding.patients.slice(0, 8).map((patient) => ({
    label: patient.patientName || patient.pid,
    value: patient.balance,
    display: formatCurrency(patient.balance)
  })), [outstanding]);
  return h("section", { className: "module-panel" },
    h("h3", null, "Outstanding Balances"),
    h(ChartCard, { title: "Outstanding Balances", description: "Ranks patients by outstanding balance using existing balance values.", type: "bar", data: chartData }),
    h("div", { className: "module-stat-grid" },
      h(Card, { label: "Total Outstanding Amount", value: formatCurrency(outstanding.totalOutstanding), subtext: "Balance field total" }),
      h(Card, { label: "Outstanding Patients", value: String(outstanding.outstandingPatientCount), subtext: `${outstanding.installmentCount} installment records` })
    ),
    outstanding.patients.length === 0 ? h("div", { className: "module-empty" }, "No outstanding balances.") :
      h("div", { className: "sil-ui-analysis-data-scroll", role: "region", "aria-label": "Outstanding balances table", tabIndex: 0 }, h("table", { className: "module-table" },
        h("thead", null, h("tr", null, h("th", null, "Patient"), h("th", null, "PID"), h("th", null, "Date"), h("th", null, "Balance"))),
        h("tbody", null, outstanding.patients.slice(0, 10).map((patient) => h("tr", { key: `${patient.pid}-${patient.date}` },
          h("td", null, patient.patientName), h("td", null, patient.pid), h("td", null, patient.date), h("td", null, formatCurrency(patient.balance))
        )))
      ))
  );
}

const ANALYSIS_TABS = [["overview", "Overview"], ["financial", "Financial"], ["expenses", "Expenses"], ["referrals", "PR / Referral"], ["staff", "Staff"], ["services", "Services"], ["trends", "Monthly Trends"]];

function AnalysisTabs({ activeTab, onChange }) {
  return h("nav", { className: "sil-ui-analysis-tabs", "aria-label": "Analysis domains" },
    ANALYSIS_TABS.map(([id, label]) => h("button", { key: id, type: "button", role: "tab", "aria-selected": activeTab === id, className: `sil-ui-analysis-tab${activeTab === id ? " is-active" : ""}`, onClick: () => onChange(id) }, label))
  );
}

function ServiceAnalyticsSection({ analytics, orders, inventory, range }) {
  const fallbackService = React.useMemo(() => calculateServiceAnalytics(orders, inventory, range), [orders, inventory, range && range.start, range && range.end]);
  const service = analytics || fallbackService;
  const topChart = React.useMemo(() => service.topTests.slice(0, 8).map((item) => ({ label: item.name, value: item.count, display: `${item.count} orders` })), [service]);
  const categoryChart = React.useMemo(() => service.categoryTotals.slice(0, 8).map((item) => ({ label: item.category, value: item.revenue, display: formatCurrency(item.revenue) })), [service]);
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
          h("div", { className: "sil-ui-analysis-data-scroll", role: "region", "aria-label": "Most requested tests table", tabIndex: 0 }, h("table", { className: "module-table sil-ui-analysis-data-table" }, h("thead", null, h("tr", null, h("th", null, "Service"), h("th", { className: "analysis-report-number" }, "Count"), h("th", { className: "analysis-report-number" }, "Revenue"))), h("tbody", null, service.topTests.slice(0, 10).map((item) => h("tr", { key: item.name }, h("td", null, item.name), h("td", { className: "analysis-report-number" }, String(item.count)), h("td", { className: "analysis-report-number" }, formatCurrency(item.revenue)))))))
      ),
      h("div", null,
        h("h4", null, "Category Totals"),
        service.categoryTotals.length === 0 ? h("div", { className: "module-empty" }, "No categories recorded.") :
          h("div", { className: "sil-ui-analysis-data-scroll", role: "region", "aria-label": "Service category totals table", tabIndex: 0 }, h("table", { className: "module-table sil-ui-analysis-data-table" }, h("thead", null, h("tr", null, h("th", null, "Category"), h("th", { className: "analysis-report-number" }, "Tests"), h("th", { className: "analysis-report-number" }, "Revenue"))), h("tbody", null, service.categoryTotals.slice(0, 10).map((item) => h("tr", { key: item.category }, h("td", null, item.category), h("td", { className: "analysis-report-number" }, String(item.count)), h("td", { className: "analysis-report-number" }, formatCurrency(item.revenue)))))))
      )
    )
  );
}

function ReferralAnalyticsSection({ analytics, orders, prList, inventory, range, appDate, companyProfile, prFilters, hospitalFilters, onPrFiltersChange, onHospitalFiltersChange }) {
  const [activeSummary, setActiveSummary] = React.useState(null);
  const [fullRecord, setFullRecord] = React.useState(null);
  const fallbackReferrals = React.useMemo(() => calculateReferralAnalytics(orders, prList, range, inventory), [orders, prList, inventory, range && range.start, range && range.end]);
  const fallbackYears = React.useMemo(() => getReportYears(orders, appDate), [orders, appDate]);
  const fallbackPrRows = React.useMemo(() => calculatePRReportRows(orders, prList, prFilters, inventory), [orders, prList, inventory, prFilters.month, prFilters.year]);
  const fallbackHospitalRows = React.useMemo(() => calculateHospitalReportRows(orders, prList, hospitalFilters), [orders, prList, hospitalFilters.month, hospitalFilters.year]);
  const referrals = analytics?.referrals || fallbackReferrals;
  const years = analytics?.reportYears || fallbackYears;
  const prRows = analytics?.prReportRows || fallbackPrRows;
  const hospitalRows = analytics?.hospitalReportRows || fallbackHospitalRows;
  const prChart = React.useMemo(() => prRows.slice(0, 8).map((item) => ({ label: item.name, value: item.revenue, display: formatCurrency(item.revenue) })), [prRows]);
  const hospitalChart = React.useMemo(() => hospitalRows.slice(0, 8).map((item) => ({ label: item.hospital, value: item.revenue, display: formatCurrency(item.revenue) })), [hospitalRows]);

  function rowsFor(type) {
    return type === "hospital" ? hospitalRows : prRows;
  }

  function filtersFor(type) {
    return type === "hospital" ? hospitalFilters : prFilters;
  }

  function setFiltersFor(type, nextFilters) {
    if (type === "hospital") onHospitalFiltersChange(nextFilters);
    else onPrFiltersChange(nextFilters);
  }

  function printRows(type, rows) {
    const title = type === "hospital" ? "Hospital Referral Report" : "PR Agent Referral Report";
    printReportHtml(buildReferralReportHtml({ title, type, rows, filters: filtersFor(type), companyProfile }));
  }

  function exportRows(type, rows) {
    const csv = type === "hospital" ? buildHospitalReportCsv(rows) : buildPRReportCsv(rows);
    const filters = filtersFor(type);
    downloadTextFile(`${reportFileSlug(type)}_${filters.year}-${filters.month}.csv`, csv, "application/vnd.ms-excel");
  }

  return h("section", { className: "module-panel analysis-reporting-panel" },
    h("div", { className: "module-header-row" },
      h("div", null, h("h3", null, "Referral Reporting Center"), h("p", { className: "module-muted" }, "Open PR agent and hospital reports with month, year, print, and Excel export controls.")),
      h("span", { className: "analysis-report-badge" }, `${referrals.prTotals.length} PR sources | ${referrals.hospitalTotals.length} hospitals`)
    ),
    h(ReportSummaryCards, { type: "pr", rows: prRows }),
    h("div", { className: "analysis-chart-grid" },
      h(ReportChartCard, { title: "PR Agent Reporting", description: "Top 10 PR agents with revenue, commission, patient count, and contribution details.", type: "donut", data: prChart, onOpen: () => setActiveSummary("pr") }),
      h(ReportChartCard, { title: "Hospital Reporting", description: "Top 10 hospitals with patient volume, revenue, average revenue, and contribution details.", type: "bar", data: hospitalChart, onOpen: () => setActiveSummary("hospital") })
    ),
    activeSummary ? h(ReferralSummaryModal, {
      type: activeSummary,
      rows: rowsFor(activeSummary),
      filters: filtersFor(activeSummary),
      years,
      onFiltersChange: (nextFilters) => setFiltersFor(activeSummary, nextFilters),
      onFullRecord: () => { setFullRecord(activeSummary); setActiveSummary(null); },
      onPrint: (rows) => printRows(activeSummary, rows),
      onExport: (rows) => exportRows(activeSummary, rows),
      onClose: () => setActiveSummary(null)
    }) : null,
    fullRecord ? h(ReferralFullRecordModal, {
      type: fullRecord,
      rows: rowsFor(fullRecord),
      filters: filtersFor(fullRecord),
      years,
      onFiltersChange: (nextFilters) => setFiltersFor(fullRecord, nextFilters),
      onPrint: (rows) => printRows(fullRecord, rows),
      onExport: (rows) => exportRows(fullRecord, rows),
      onClose: () => setFullRecord(null)
    }) : null
  );
}
function StaffAnalyticsSection({ analytics, orders }) {
  const fallbackStaff = React.useMemo(() => calculateStaffAnalytics(orders), [orders]);
  const staff = analytics || fallbackStaff;
  const chartData = React.useMemo(() => staff.slice(0, 8).map((item) => ({ label: item.staffName, value: item.revenue, display: formatCurrency(item.revenue) })), [staff]);
  return h("section", { className: "module-panel" },
    h("h3", null, "Staff Analytics"),
    h("div", { className: "module-stat-grid" },
      h(Card, { label: "Active Staff", value: String(staff.length), subtext: "Staff with selected-period activity" }),
      h(Card, { label: "Staff Revenue", value: formatCurrency(staff.reduce((sum, item) => sum + Number(item.revenue || 0), 0)), subtext: "Existing order totals" }),
      h(Card, { label: "Top Staff", value: staff[0]?.staffName || "No activity", subtext: staff[0] ? `${staff[0].orders} orders processed` : "Selected period" })
    ),
    h(ChartCard, { title: "Staff Revenue", description: "Horizontal comparison of revenue handled by staff.", type: "horizontal", data: chartData }),
    staff.length === 0 ? h("div", { className: "module-empty" }, "No staff activity recorded.") :
      h("div", { className: "sil-ui-analysis-data-scroll", role: "region", "aria-label": "Staff analytics table", tabIndex: 0 }, h("table", { className: "module-table" },
        h("thead", null, h("tr", null, h("th", null, "Staff"), h("th", null, "Orders"), h("th", null, "Revenue"), h("th", null, "Tests"))),
        h("tbody", null, staff.map((item) => h("tr", { key: item.staffName }, h("td", null, item.staffName), h("td", null, String(item.orders)), h("td", null, formatCurrency(item.revenue)), h("td", null, String(item.testCount)))))
      ))
  );
}

function RevenueTrendSection({ analytics, orders }) {
  const fallbackTrends = React.useMemo(() => calculateTrendAnalytics(orders), [orders]);
  const trends = analytics || fallbackTrends;
  const dailyChart = React.useMemo(() => trends.daily.slice(-12).map((item) => ({ label: item.date, value: item.revenue, display: formatCurrency(item.revenue) })), [trends]);
  const monthlyChart = React.useMemo(() => trends.monthly.slice(-12).map((item) => ({ label: item.month, value: item.revenue, display: formatCurrency(item.revenue) })), [trends]);
  const yearlyChart = React.useMemo(() => trends.yearly.slice(-8).map((item) => ({ label: item.year, value: item.revenue, display: formatCurrency(item.revenue) })), [trends]);
  return h("section", { className: "module-panel" },
    h("h3", null, "Revenue Trends"),
    h("div", { className: "analysis-chart-grid" },
      h(ChartCard, { title: "Daily Revenue Trend", description: "Area chart showing recent daily revenue movement.", type: "area", data: dailyChart }),
      h(ChartCard, { title: "Monthly Revenue", description: "Line chart showing monthly revenue movement.", type: "line", data: monthlyChart }),
      h(ChartCard, { title: "Yearly Revenue", description: "Column chart showing yearly revenue totals.", type: "bar", data: yearlyChart })
    ),
    h("div", { className: "module-stat-grid" },
      h(Card, { label: "Daily Trend Points", value: String(trends.dailyCount == null ? trends.daily.length : trends.dailyCount), subtext: trends.daily[trends.daily.length - 1] ? formatCurrency(trends.daily[trends.daily.length - 1].revenue) : formatCurrency(0) }),
      h(Card, { label: "Monthly Trend Points", value: String(trends.monthlyCount == null ? trends.monthly.length : trends.monthlyCount), subtext: trends.monthly[trends.monthly.length - 1] ? formatCurrency(trends.monthly[trends.monthly.length - 1].revenue) : formatCurrency(0) }),
      h(Card, { label: "Yearly Trend Points", value: String(trends.yearlyCount == null ? trends.yearly.length : trends.yearlyCount), subtext: trends.yearly[trends.yearly.length - 1] ? formatCurrency(trends.yearly[trends.yearly.length - 1].revenue) : formatCurrency(0) })
    )
  );
}

function buildAnalyticsCsvFromDto(data, range) {
  if (!data.analytics) return buildAnalyticsCsv({ ...data, range });
  const analytics = data.analytics;
  const rows = [
    ["Report", "Analytics Report"], ["Company", data.companyProfile?.name || ""], ["Start", range.start || ""], ["End", range.end || ""], [],
    ["Total Income", analytics.filteredStats?.totalRevenue || 0], ["Orders", analytics.filteredStats?.orderCount || 0], ["Discounts", analytics.filteredStats?.totalDiscounts || 0], [],
    ["PR Agent", "Orders", "Revenue", "Commission"],
    ...((analytics.referrals?.prTotals || []).map((pr) => [pr.name, pr.patients, pr.revenue, pr.commission]))
  ];
  return rows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
}

function buildAnalyticsSummaryFromDto(data, range, appDate) {
  if (!data.analytics) return buildSummaryExport({ ...data, range, appDate });
  const analytics = data.analytics;
  const payment = analytics.payment || { methodTotals: {} };
  return [
    ["Metric", "Value"], ["Daily Revenue", analytics.revenue?.daily || 0], ["Weekly Revenue", analytics.revenue?.weekly || 0], ["Monthly Revenue", analytics.revenue?.monthly || 0], ["Yearly Revenue", analytics.revenue?.yearly || 0], ["Selected Period Revenue", analytics.filteredStats?.totalRevenue || 0],
    ["Cash", payment.methodTotals?.cash || 0], ["POS", payment.methodTotals?.pos || 0], ["Transfer", payment.methodTotals?.transfer || 0]
  ].map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
}

function buildAnalyticsHtmlFromDto(data, range) {
  if (!data.analytics) return buildAnalyticsReportHtml({ ...data, range });
  const analytics = data.analytics;
  const rows = (analytics.referrals?.prTotals || []).map((pr) => `<tr><td>${pr.name || ""}</td><td>${pr.patients || 0}</td><td>${formatCurrency(pr.revenue || 0)}</td></tr>`).join("");
  return `<!doctype html><html><head><title>Analytics Report</title></head><body><h1>Analytics Report</h1><p><strong>${data.companyProfile?.name || ""}</strong></p><p>Report for period: <strong>${range.start || ""}</strong> to <strong>${range.end || ""}</strong></p><h2>Company Income Summary</h2><p>Total Income: ${formatCurrency(analytics.filteredStats?.totalRevenue || 0)}</p><p>Total Orders: ${analytics.filteredStats?.orderCount || 0}</p><h2>Agent Referral Performance</h2><table><tbody>${rows}</tbody></table></body></html>`;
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
      h("button", { type: "button", className: "react-primary-button", onClick: () => openPreview("analytics-report.csv", buildAnalyticsCsvFromDto(data, range)) }, "CSV Export"),
      h("button", { type: "button", className: "react-secondary-button", onClick: () => openPreview("analytics-summary.csv", buildAnalyticsSummaryFromDto(data, range, appDate)) }, "Summary Export"),
      h("button", { type: "button", className: "react-secondary-button", onClick: () => openPreview("analytics-report.html", buildAnalyticsHtmlFromDto(data, range), "text/html") }, "Analytics Report Export")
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

function analysisDataCountSummary(data = {}) {
  return [
    `orders=${Array.isArray(data.orders) ? data.orders.length : 0}`,
    `inventory=${Array.isArray(data.inventory) ? data.inventory.length : 0}`,
    `expenses=${Array.isArray(data.expenses) ? data.expenses.length : 0}`,
    `auditLog=${Array.isArray(data.auditLog) ? data.auditLog.length : 0}`,
    `prList=${Array.isArray(data.prList) ? data.prList.length : 0}`
  ].join(" ");
}

function ReactAnalysisModule({ currentUser, electronAPI, initialData, appDate = new Date() }) {
  const [stableAppDate] = React.useState(() => appDate);
  const [range, setRange] = React.useState(getDefaultDateRange(stableAppDate));
  const [prFilters, setPrFilters] = React.useState(() => getInitialReportFilters(stableAppDate));
  const [hospitalFilters, setHospitalFilters] = React.useState(() => getInitialReportFilters(stableAppDate));
  const [activeTab, setActiveTab] = React.useState("overview");
  const [data, setData] = React.useState(initialData || null);
  const [loading, setLoading] = React.useState(!initialData);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState(null);
  const hasLoadedRef = React.useRef(Boolean(initialData));
  const loadRequestRef = React.useRef(0);

  async function load() {
    if (initialData) {
      setData(initialData);
      setLoading(false);
      hasLoadedRef.current = true;
      return;
    }
    const requestId = ++loadRequestRef.current;
    if (hasLoadedRef.current) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const nextData = await loadAnalysisData(electronAPI, { range, appDate: stableAppDate, prFilters, hospitalFilters });
      if (requestId !== loadRequestRef.current) return;
      console.info(`[LOADER] Analysis React state update requested ${analysisDataCountSummary(nextData)}`);
      setData(nextData);
      hasLoadedRef.current = true;
    } catch (err) {
      if (requestId === loadRequestRef.current) setError(err.message || "Unable to load analytics.");
    } finally {
      if (requestId === loadRequestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }

  const rangeKey = JSON.stringify(range);
  const prFiltersKey = JSON.stringify(prFilters);
  const hospitalFiltersKey = JSON.stringify(hospitalFilters);
  React.useEffect(() => { load(); }, [rangeKey, prFiltersKey, hospitalFiltersKey]);

  React.useEffect(() => {
    if (!data) return;
    console.info(`[LOADER] Analysis React state received ${analysisDataCountSummary(data)}`);
  }, [data]);

  if (loading && !data) return h(AssemblyLoader, { className: "react-module", panels: 8 });
  if (error && !data) return h("section", { className: "react-placeholder-view" }, h("h2", null, "Analytics & Reports"), h("p", null, error), h("button", { type: "button", className: "react-secondary-button", onClick: () => setError(null) }, "Dismiss"));
  if (!canViewAnalysis(currentUser)) return h("section", { className: "react-placeholder-view" }, h("h2", null, "Analytics & Reports"), h("p", null, "Access Denied: You do not have permission to view analytics."));

  const filteredStats = data.analytics?.filteredStats || calculateFilteredStats(data.orders || [], range);
  console.info(`[LOADER] Analysis post-load filter sourceRows=${Array.isArray(data.orders) ? data.orders.length : 0} selectedRangeRows=${filteredStats.orderCount} range=${JSON.stringify(range)}`);

  let activeContent;
  if (activeTab === "financial") activeContent = h(React.Fragment, null, h(PaymentAnalyticsSection, { analytics: data.analytics?.payment, orders: data.orders }), h(OutstandingBalanceSection, { analytics: data.analytics?.outstanding, orders: data.orders }));
  else if (activeTab === "expenses") activeContent = h(ExpenseAnalyticsSection, { analytics: data.analytics?.expense, expenses: data.expenses || [], orders: data.orders, appDate: stableAppDate });
  else if (activeTab === "referrals") activeContent = h(ReferralAnalyticsSection, { analytics: data.analytics, orders: data.orders, prList: data.prList, inventory: data.inventory, range, appDate: stableAppDate, companyProfile: data.companyProfile, prFilters, hospitalFilters, onPrFiltersChange: setPrFilters, onHospitalFiltersChange: setHospitalFilters });
  else if (activeTab === "staff") activeContent = h(StaffAnalyticsSection, { analytics: data.analytics?.staff, orders: data.orders });
  else if (activeTab === "services") activeContent = h(ServiceAnalyticsSection, { analytics: data.analytics?.service, orders: data.orders, inventory: data.inventory, range });
  else if (activeTab === "trends") activeContent = h(RevenueTrendSection, { analytics: data.analytics?.trends, orders: data.orders });
  else activeContent = h(React.Fragment, null, h(RevenueSummaryCards, { analytics: data.analytics, orders: data.orders, range, appDate: stableAppDate }), h(AnalyticsExportPanel, { data, range, appDate: stableAppDate }));

  return h("section", { className: "react-module analysis-workspace-module" },
    h("div", { className: "sil-ui-analysis-sticky-stack" },
      h("div", { className: "sil-ui-analysis-toolbar" },
        h("h2", null, "Analytics & Reports"),
        h(AnalyticsFilters, { range, onChange: setRange, appDate: stableAppDate }),
        h("div", { className: "module-actions" },
          h("span", { className: `sil-ui-analysis-status${refreshing ? " is-visible" : ""}`, role: "status", "aria-live": "polite" }, refreshing ? "Updating..." : ""),
          h("button", { type: "button", className: "react-secondary-button", onClick: load, disabled: refreshing }, "Refresh")
        )
      ),
      h(AnalysisTabs, { activeTab, onChange: setActiveTab })
    ),
    error ? h("div", { className: "module-error" }, error) : null,
    h("div", { className: "sil-ui-analysis-tab-content", key: activeTab }, activeContent)
  );
}

module.exports = {
  AnalyticsExportPanel,
  ExportPreviewModal,
  AnalyticsFilters,
  AnalysisTabs,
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

