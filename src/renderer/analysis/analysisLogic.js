"use strict";

function toDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toDateString(value) {
  const date = toDate(value);
  return date ? date.toISOString().split("T")[0] : "";
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2
  }).format(Number(amount || 0));
}

function canViewAnalysis(user) {
  return Boolean(user && (user.role === "Admin" || user.role === "Staff"));
}

function getDefaultDateRange(appDate = new Date()) {
  const end = new Date(appDate);
  const start = new Date(appDate);
  start.setDate(start.getDate() - 30);
  return { start: toDateString(start), end: toDateString(end) };
}

function filterOrdersByDateRange(orders = [], range = {}) {
  const start = range.start ? new Date(range.start) : null;
  const end = range.end ? new Date(range.end) : null;
  return (orders || []).filter((order) => {
    const date = toDate(order.date);
    if (!date) return false;
    return (!start || date >= start) && (!end || date <= end);
  });
}

function filterOrdersByMonthYear(orders = [], filters = {}) {
  const selectedMonth = filters.month && filters.month !== "all" ? String(filters.month).padStart(2, "0") : "";
  const selectedYear = filters.year && filters.year !== "all" ? String(filters.year) : "";
  return (orders || []).filter((order) => {
    const date = toDate(order.date);
    if (!date) return false;
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = String(date.getFullYear());
    return (!selectedMonth || month === selectedMonth) && (!selectedYear || year === selectedYear);
  });
}

function calculateFilteredStats(orders = [], range = {}) {
  const filtered = filterOrdersByDateRange(orders, range);
  return {
    totalRevenue: filtered.reduce((sum, order) => sum + Number(order.total || 0), 0),
    orderCount: filtered.length,
    totalDiscounts: filtered.reduce((sum, order) => sum + Number(order.discount || 0), 0)
  };
}

function calculateOrderStats(orders = []) {
  return {
    totalRevenue: (orders || []).reduce((sum, order) => order.status === "PAID" ? sum + Number(order.total || 0) : sum, 0),
    pendingBalance: (orders || []).reduce((sum, order) => order.status === "PENDING" ? sum + Number(order.total || 0) : sum, 0),
    totalOrders: (orders || []).length,
    paidOrders: (orders || []).filter((order) => order.status === "PAID").length
  };
}

function calculateRevenueAnalytics(orders = [], appDate = new Date()) {
  const date = new Date(appDate);
  const today = toDateString(date);
  const weekStart = new Date(date);
  weekStart.setDate(date.getDate() - date.getDay());
  weekStart.setHours(0, 0, 0, 0);
  const month = date.getMonth();
  const year = date.getFullYear();
  const totals = { daily: 0, weekly: 0, monthly: 0, yearly: 0 };
  (orders || []).forEach((order) => {
    const orderDate = toDate(order.date);
    if (!orderDate) return;
    const total = Number(order.total || 0);
    if (toDateString(orderDate) === today) totals.daily += total;
    if (orderDate >= weekStart && orderDate <= date) totals.weekly += total;
    if (orderDate.getMonth() === month && orderDate.getFullYear() === year) totals.monthly += total;
    if (orderDate.getFullYear() === year) totals.yearly += total;
  });
  return totals;
}

function calculatePaymentAnalytics(orders = []) {
  const stats = {
    fullPaymentRecords: 0,
    installmentRecords: 0,
    methodTotals: { cash: 0, pos: 0, transfer: 0, split: 0 },
    totalPaid: 0,
    totalPending: 0
  };
  (orders || []).forEach((order) => {
    if (order.paymentStatus === "full") stats.fullPaymentRecords++;
    else if (order.paymentStatus === "installment") stats.installmentRecords++;

    if (order.paymentMethod === "split" && order.splitPayments) {
      const cash = Number(order.splitPayments.cash || 0);
      const pos = Number(order.splitPayments.pos || 0);
      const transfer = Number(order.splitPayments.transfer || 0);
      stats.methodTotals.cash += cash;
      stats.methodTotals.pos += pos;
      stats.methodTotals.transfer += transfer;
      if (cash > 0 || pos > 0 || transfer > 0) stats.methodTotals.split += cash + pos + transfer;
    } else {
      const amount = Number(order.amountPaid || 0);
      if (amount > 0 && stats.methodTotals[order.paymentMethod] !== undefined) {
        stats.methodTotals[order.paymentMethod] += amount;
      }
    }
    stats.totalPaid += Number(order.amountPaid || 0);
    stats.totalPending += (Number(order.total || 0) - Number(order.amountPaid || 0)) || 0;
  });
  return stats;
}

function calculateOutstandingBalances(orders = []) {
  const outstanding = (orders || []).filter((order) =>
    (order.paymentStatus === "installment" || order.status === "PENDING") && Number(order.balance || 0) > 0
  );
  return {
    totalOutstanding: outstanding.reduce((sum, order) => sum + Number(order.balance || 0), 0),
    outstandingPatientCount: outstanding.length,
    installmentCount: (orders || []).filter((order) => order.paymentStatus === "installment").length,
    patients: outstanding.map((order) => ({
      patientName: order.patientName || "Unknown",
      pid: order.pid || "N/A",
      balance: Number(order.balance || 0),
      total: Number(order.total || 0),
      date: toDateString(order.date)
    }))
  };
}

function getServiceName(service) {
  if (typeof service === "string") return service;
  return service && service.name ? service.name : "Unknown";
}

function getServiceCategory(service, inventory = []) {
  if (service && typeof service === "object" && service.category) return service.category;
  const name = getServiceName(service);
  const inv = (inventory || []).find((item) => item.name === name);
  return inv ? inv.category : "Uncategorized";
}

function getServicePrice(service, inventory = []) {
  if (typeof service === "number") return service;
  if (service && typeof service === "object" && service.price) return Number(service.price || 0);
  const name = getServiceName(service);
  const inv = (inventory || []).find((item) => item.name === name);
  return inv ? Number(inv.price || 0) : 0;
}

function calculateServiceAnalytics(orders = [], inventory = [], range = null) {
  const source = range ? filterOrdersByDateRange(orders, range) : (orders || []);
  const tests = {};
  const categories = {};
  source.forEach((order) => {
    (order.services || []).forEach((service) => {
      const name = getServiceName(service);
      const category = getServiceCategory(service, inventory);
      const price = getServicePrice(service, inventory);
      if (!tests[name]) tests[name] = { name, count: 0, revenue: 0 };
      tests[name].count++;
      tests[name].revenue += price;
      if (!categories[category]) categories[category] = { category, count: 0, revenue: 0 };
      categories[category].count++;
      categories[category].revenue += price;
    });
  });
  return {
    totalVolume: Object.values(tests).reduce((sum, item) => sum + item.count, 0),
    topTests: Object.values(tests).sort((a, b) => b.count - a.count),
    categoryTotals: Object.values(categories).sort((a, b) => b.revenue - a.revenue)
  };
}

function calculateOrderCommission(order, inventory = []) {
  if (!order || !order.services || order.services.length === 0) return Number(order && order.total || 0) * 0.10;
  const totalServicePrice = order.services.reduce((sum, service) => sum + getServicePrice(service, inventory), 0);
  return (totalServicePrice || Number(order.total || 0)) * 0.10;
}

function calculateReferralAnalytics(orders = [], prList = [], range = {}, inventory = []) {
  const source = range && (range.start || range.end) ? filterOrdersByDateRange(orders, range) : (orders || []);
  const prs = {};
  const hospitals = {};
  source.forEach((order) => {
    const prName = order.referredBy || "Unknown";
    if (!prs[prName]) prs[prName] = { name: prName, orders: 0, revenue: 0, commission: 0 };
    prs[prName].orders++;
    prs[prName].revenue += Number(order.total || 0);
    prs[prName].commission += calculateOrderCommission(order, inventory);

    const hospital = (order.referredHospital && order.referredHospital.trim()) ||
      (order.referringHospital && order.referringHospital.trim()) ||
      (order.hospital && order.hospital.trim()) ||
      "Unassigned";
    if (!hospitals[hospital]) hospitals[hospital] = { hospital, orders: 0, totalRevenue: 0, prs: {} };
    hospitals[hospital].orders++;
    hospitals[hospital].totalRevenue += Number(order.total || 0);
    if (!hospitals[hospital].prs[prName]) hospitals[hospital].prs[prName] = { name: prName, orders: 0, revenue: 0 };
    hospitals[hospital].prs[prName].orders++;
    hospitals[hospital].prs[prName].revenue += Number(order.total || 0);
  });
  (prList || []).forEach((pr) => {
    const hospital = pr.hospital && pr.hospital.trim() ? pr.hospital.trim() : "Unassigned";
    if (!hospitals[hospital]) hospitals[hospital] = { hospital, orders: 0, totalRevenue: 0, prs: {} };
    if (!hospitals[hospital].prs[pr.name]) hospitals[hospital].prs[pr.name] = { name: pr.name, orders: 0, revenue: 0 };
  });
  return {
    prTotals: Object.values(prs).sort((a, b) => b.revenue - a.revenue),
    hospitalTotals: Object.values(hospitals).map((hospital) => ({
      ...hospital,
      prs: Object.values(hospital.prs).sort((a, b) => b.revenue - a.revenue)
    })).sort((a, b) => b.totalRevenue - a.totalRevenue)
  };
}

function calculatePRReportRows(orders = [], prList = [], filters = {}, inventory = []) {
  const source = filters && (filters.month || filters.year) ? filterOrdersByMonthYear(orders, filters) : (orders || []);
  const referrals = calculateReferralAnalytics(source, prList, {}, inventory);
  const byName = {};
  referrals.prTotals.forEach((item) => {
    byName[item.name] = {
      name: item.name,
      patients: item.orders,
      revenue: item.revenue,
      commission: item.commission,
      companyRevenue: item.revenue - item.commission,
      percentage: 0
    };
  });
  (prList || []).forEach((pr) => {
    const name = pr && pr.name ? pr.name : "";
    if (!name || byName[name]) return;
    byName[name] = { name, patients: 0, revenue: 0, commission: 0, companyRevenue: 0, percentage: 0 };
  });
  const totalRevenue = Object.values(byName).reduce((sum, item) => sum + Number(item.revenue || 0), 0);
  return Object.values(byName).map((item) => ({
    ...item,
    percentage: totalRevenue > 0 ? (Number(item.revenue || 0) / totalRevenue) * 100 : 0
  })).sort((a, b) => (b.revenue - a.revenue) || a.name.localeCompare(b.name));
}

function calculateHospitalReportRows(orders = [], prList = [], filters = {}) {
  const source = filters && (filters.month || filters.year) ? filterOrdersByMonthYear(orders, filters) : (orders || []);
  const referrals = calculateReferralAnalytics(source, prList, {}, []);
  const totalRevenue = referrals.hospitalTotals.reduce((sum, item) => sum + Number(item.totalRevenue || 0), 0);
  return referrals.hospitalTotals.map((item) => ({
    hospital: item.hospital,
    patients: item.orders,
    revenue: item.totalRevenue,
    averageRevenue: item.orders > 0 ? item.totalRevenue / item.orders : 0,
    percentage: totalRevenue > 0 ? (Number(item.totalRevenue || 0) / totalRevenue) * 100 : 0
  })).sort((a, b) => (b.revenue - a.revenue) || a.hospital.localeCompare(b.hospital));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatPercentage(value) {
  return `${Number(value || 0).toFixed(2)}%`;
}

function calculateStaffAnalytics(orders = []) {
  const staff = {};
  (orders || []).forEach((order) => {
    const name = order.staffName || "Unknown";
    if (!staff[name]) staff[name] = { staffName: name, orders: 0, revenue: 0, testCount: 0 };
    staff[name].orders++;
    staff[name].revenue += Number(order.total || 0);
    staff[name].testCount += (order.services || []).length;
  });
  return Object.values(staff).sort((a, b) => b.revenue - a.revenue);
}

function calculateTrendAnalytics(orders = []) {
  const daily = {};
  const monthly = {};
  const yearly = {};
  (orders || []).forEach((order) => {
    const date = toDate(order.date);
    if (!date) return;
    const total = Number(order.total || 0);
    const dayKey = toDateString(date);
    const monthKey = dayKey.slice(0, 7);
    const yearKey = String(date.getFullYear());
    daily[dayKey] = (daily[dayKey] || 0) + total;
    monthly[monthKey] = (monthly[monthKey] || 0) + total;
    yearly[yearKey] = (yearly[yearKey] || 0) + total;
  });
  const toRows = (map, keyName) => Object.entries(map).sort((a, b) => a[0].localeCompare(b[0])).map(([period, revenue]) => ({ [keyName]: period, revenue }));
  return {
    daily: toRows(daily, "date"),
    monthly: toRows(monthly, "month"),
    yearly: toRows(yearly, "year")
  };
}

function buildCsv(rows) {
  return rows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
}

function buildAnalyticsCsv({ orders = [], prList = [], inventory = [], range = {}, companyProfile = {} }) {
  const stats = calculateFilteredStats(orders, range);
  const referrals = calculateReferralAnalytics(orders, prList, range, inventory);
  const rows = [
    ["Report", "Analytics Report"],
    ["Company", companyProfile.name || ""],
    ["Start", range.start || ""],
    ["End", range.end || ""],
    [],
    ["Total Income", stats.totalRevenue],
    ["Orders", stats.orderCount],
    ["Discounts", stats.totalDiscounts],
    [],
    ["PR Agent", "Orders", "Revenue", "Commission"],
    ...referrals.prTotals.map((pr) => [pr.name, pr.orders, pr.revenue, pr.commission])
  ];
  return buildCsv(rows);
}

function buildPRReportCsv(rows = []) {
  return buildCsv([
    ["S/N", "PR Agent", "Patients", "Revenue Generated", "Commission", "Company Revenue", "Percentage"],
    ...rows.map((row, index) => [index + 1, row.name, row.patients, row.revenue, row.commission, row.companyRevenue, formatPercentage(row.percentage)])
  ]);
}

function buildHospitalReportCsv(rows = []) {
  return buildCsv([
    ["S/N", "Hospital", "Patients", "Revenue", "Average Revenue per Patient", "Percentage"],
    ...rows.map((row, index) => [index + 1, row.hospital, row.patients, row.revenue, row.averageRevenue, formatPercentage(row.percentage)])
  ]);
}

function buildReferralReportHtml({ title = "Referral Report", type = "pr", rows = [], filters = {}, companyProfile = {} }) {
  const period = `${filters.month && filters.month !== "all" ? String(filters.month).padStart(2, "0") : "All months"} / ${filters.year && filters.year !== "all" ? filters.year : "All years"}`;
  const headers = type === "hospital"
    ? ["S/N", "Hospital", "Patients", "Revenue", "Average Revenue per Patient", "Percentage"]
    : ["S/N", "PR Agent", "Patients", "Revenue Generated", "Commission", "Company Revenue", "Percentage"];
  const body = rows.map((row, index) => type === "hospital"
    ? `<tr><td>${index + 1}</td><td>${escapeHtml(row.hospital)}</td><td>${row.patients}</td><td>${formatCurrency(row.revenue)}</td><td>${formatCurrency(row.averageRevenue)}</td><td>${formatPercentage(row.percentage)}</td></tr>`
    : `<tr><td>${index + 1}</td><td>${escapeHtml(row.name)}</td><td>${row.patients}</td><td>${formatCurrency(row.revenue)}</td><td>${formatCurrency(row.commission)}</td><td>${formatCurrency(row.companyRevenue)}</td><td>${formatPercentage(row.percentage)}</td></tr>`
  ).join("");
  return `<!doctype html><html><head><title>${escapeHtml(title)}</title><style>body{font-family:Arial,sans-serif;color:#111827;margin:24px}h1{margin-bottom:4px}.meta{color:#475569;margin-bottom:18px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{border:1px solid #d1d5db;padding:8px;text-align:left}th{background:#eff6ff}td:nth-child(n+3){text-align:right}</style></head><body><h1>${escapeHtml(title)}</h1><div class="meta"><strong>${escapeHtml(companyProfile.name || "Silhouette")}</strong><br>Period: ${escapeHtml(period)}<br>Generated: ${escapeHtml(new Date().toLocaleString())}</div><table><thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead><tbody>${body || `<tr><td colspan="${headers.length}">No records found.</td></tr>`}</tbody></table></body></html>`;
}

function buildSummaryExport(data) {
  const range = data.range || {};
  const stats = calculateFilteredStats(data.orders || [], range);
  const revenue = calculateRevenueAnalytics(data.orders || [], data.appDate || new Date());
  const payments = calculatePaymentAnalytics(data.orders || []);
  return buildCsv([
    ["Metric", "Value"],
    ["Daily Revenue", revenue.daily],
    ["Weekly Revenue", revenue.weekly],
    ["Monthly Revenue", revenue.monthly],
    ["Yearly Revenue", revenue.yearly],
    ["Selected Period Revenue", stats.totalRevenue],
    ["Cash", payments.methodTotals.cash],
    ["POS", payments.methodTotals.pos],
    ["Transfer", payments.methodTotals.transfer]
  ]);
}

function buildAnalyticsReportHtml({ orders = [], prList = [], inventory = [], range = {}, companyProfile = {} }) {
  const stats = calculateFilteredStats(orders, range);
  const referrals = calculateReferralAnalytics(orders, prList, range, inventory);
  return `<!doctype html><html><head><title>Analytics Report</title></head><body><h1>Analytics Report</h1><p><strong>${companyProfile.name || ""}</strong></p><p>Report for period: <strong>${range.start || ""}</strong> to <strong>${range.end || ""}</strong></p><h2>Company Income Summary</h2><p>Total Income: ${formatCurrency(stats.totalRevenue)}</p><p>Total Orders: ${stats.orderCount}</p><h2>Agent Referral Performance</h2><table><tbody>${referrals.prTotals.map((pr) => `<tr><td>${pr.name}</td><td>${pr.orders}</td><td>${formatCurrency(pr.revenue)}</td></tr>`).join("")}</tbody></table></body></html>`;
}

module.exports = {
  buildAnalyticsCsv,
  buildAnalyticsReportHtml,
  buildHospitalReportCsv,
  buildPRReportCsv,
  buildReferralReportHtml,
  buildSummaryExport,
  calculateFilteredStats,
  calculateHospitalReportRows,
  calculateOrderCommission,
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
  filterOrdersByDateRange,
  filterOrdersByMonthYear,
  formatCurrency,
  formatPercentage,
  getDefaultDateRange,
  getServiceName,
  toDateString
};