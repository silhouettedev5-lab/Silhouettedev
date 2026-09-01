"use strict";

const React = require("react");
const { formatCurrency } = require("./dashboardLogic");

const h = React.createElement;

const TONE_COLORS = {
  revenue: "#2563eb",
  expenses: "#e0554f",
  profit: "#1f9d5c",
  outstanding: "#e5831d",
  cash: "#21a15e",
  pos: "#7b47e8",
  transfer: "#258ec7"
};

function EmptyChartState({ message }) {
  return h("div", { className: "sil-ui-chart-empty" }, message);
}

// Revenue/Activity trend: hourly buckets for the selected working date,
// built by dashboardLogic.getHourlyRevenueBuckets. Every selected-day
// order's total is represented somewhere in `buckets` (an hour bar, or the
// "unspecified time" note below the chart) - never silently dropped - so
// the sum drawn here always reconciles with the Revenue KPI card.
function RevenueTrendChart({ buckets }) {
  if (!buckets || buckets.total <= 0) {
    return h(EmptyChartState, { message: "No revenue recorded for this date." });
  }
  const width = 480;
  const height = 140;
  const baseline = 116;
  const maxRevenue = Math.max(1, ...buckets.hourly.map((bucket) => bucket.revenue));
  const points = buckets.hourly.map((bucket, index) => {
    const x = (index / (buckets.hourly.length - 1)) * width;
    const y = baseline - (bucket.revenue / maxRevenue) * (baseline - 10);
    return { ...bucket, x, y };
  });
  const linePoints = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const areaPath = `M0,${baseline} L${linePoints.split(" ").join(" L")} L${width},${baseline} Z`;
  const labelHours = [0, 6, 12, 18, 23];

  return h("div", { className: "sil-ui-chart" },
    h("svg", { viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: "none", className: "sil-ui-chart-svg", "aria-hidden": "true" },
      h("path", { d: areaPath, fill: "rgba(37, 99, 235, .12)", stroke: "none" }),
      h("polyline", { points: linePoints, fill: "none", stroke: TONE_COLORS.revenue, strokeWidth: 2 }),
      points.filter((point) => point.revenue > 0).map((point) => h("circle", {
        key: point.hour,
        cx: point.x,
        cy: point.y,
        r: 3,
        fill: TONE_COLORS.revenue
      }, h("title", null, `${point.hour}:00 - ${formatCurrency(point.revenue)} - ${point.count} transaction${point.count === 1 ? "" : "s"}`)))
    ),
    h("div", { className: "sil-ui-chart-axis" }, labelHours.map((hour) => h("span", { key: hour }, `${hour}:00`))),
    buckets.unspecified.count > 0
      ? h("p", { className: "sil-ui-chart-note" }, `+ ${buckets.unspecified.count} transaction${buckets.unspecified.count === 1 ? "" : "s"} with unspecified time (${formatCurrency(buckets.unspecified.revenue)}) included in the total.`)
      : null
  );
}

// Payment method distribution: reuses the already-computed dailyPaymentSummary
// (and per-method patient counts) that the Daily Payment Summary panel shows -
// no independent recomputation, so the donut can never disagree with it.
function PaymentMethodChart({ summary, counts }) {
  const total = Number(summary && summary.total || 0);
  if (total <= 0) {
    return h(EmptyChartState, { message: "No payments recorded for this date." });
  }
  const segments = [
    { key: "cash", label: "Cash", amount: summary.cash || 0, count: counts.cash || 0, color: TONE_COLORS.cash },
    { key: "pos", label: "POS", amount: summary.pos || 0, count: counts.pos || 0, color: TONE_COLORS.pos },
    { key: "transfer", label: "Transfer", amount: summary.transfer || 0, count: counts.transfer || 0, color: TONE_COLORS.transfer }
  ].filter((segment) => segment.amount > 0);

  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;
  const arcs = segments.map((segment) => {
    const share = segment.amount / total;
    const length = share * circumference;
    const arc = {
      ...segment,
      share,
      dasharray: `${length.toFixed(2)} ${(circumference - length).toFixed(2)}`,
      dashoffset: (-cumulative).toFixed(2)
    };
    cumulative += length;
    return arc;
  });

  return h("div", { className: "sil-ui-chart sil-ui-donut-wrap" },
    h("svg", { viewBox: "0 0 120 120", className: "sil-ui-donut-svg", "aria-hidden": "true" },
      arcs.map((arc) => h("circle", {
        key: arc.key,
        cx: 60,
        cy: 60,
        r: radius,
        fill: "none",
        stroke: arc.color,
        strokeWidth: 16,
        strokeDasharray: arc.dasharray,
        strokeDashoffset: arc.dashoffset,
        transform: "rotate(-90 60 60)"
      }, h("title", null, `${arc.label}: ${formatCurrency(arc.amount)} - ${arc.count} transaction${arc.count === 1 ? "" : "s"} - ${(arc.share * 100).toFixed(1)}%`))),
      h("text", { x: 60, y: 56, textAnchor: "middle", className: "sil-ui-donut-total-value" }, formatCurrency(total)),
      h("text", { x: 60, y: 71, textAnchor: "middle", className: "sil-ui-donut-total-label" }, "Total collected")
    ),
    h("div", { className: "sil-ui-donut-legend" }, segments.map((segment) => h("div", { key: segment.key, className: "sil-ui-donut-legend-row" },
      h("span", { className: "sil-ui-donut-swatch", style: { background: segment.color } }),
      h("span", null, segment.label),
      h("strong", null, `${((segment.amount / total) * 100).toFixed(1)}%`)
    )))
  );
}

// Revenue vs Expenses vs Profit for the selected working date: draws exactly
// cards.todaysRevenue / cards.todaysExpenses / cards.todaysProfit, the same
// fields the KPI cards render, so the bars can never disagree with the KPIs.
function ExpenseProfitChart({ cards }) {
  const revenue = Number(cards && cards.todaysRevenue || 0);
  const expenses = Number(cards && cards.todaysExpenses || 0);
  const profit = Number(cards && cards.todaysProfit || 0);
  if (revenue <= 0 && expenses <= 0) {
    return h(EmptyChartState, { message: "No revenue or expenses recorded for this date." });
  }
  const bars = [
    { key: "revenue", label: "Revenue", value: revenue, color: TONE_COLORS.revenue },
    { key: "expenses", label: "Expenses", value: expenses, color: TONE_COLORS.expenses },
    { key: "profit", label: "Profit", value: profit, color: profit < 0 ? TONE_COLORS.expenses : TONE_COLORS.profit }
  ];
  const maxAbs = Math.max(1, revenue, expenses, Math.abs(profit));

  return h("div", { className: "sil-ui-bar-chart" }, bars.map((bar) => h("div", { key: bar.key, className: "sil-ui-bar-row" },
    h("span", { className: "sil-ui-bar-label" }, bar.label),
    h("div", { className: "sil-ui-bar-track" },
      h("div", {
        className: "sil-ui-bar-fill",
        style: { width: `${Math.max(2, (Math.max(0, bar.value) / maxAbs) * 100)}%`, background: bar.color },
        title: `${bar.label}: ${formatCurrency(bar.value)}`
      })
    ),
    h("strong", { className: "sil-ui-bar-value" }, formatCurrency(bar.value))
  )));
}

// Test category activity: reuses the same dailyTestSummary rows the Daily
// Test Summary table renders, sorted for the chart only - no recomputation.
function TestCategoryChart({ rows }) {
  const sorted = (Array.isArray(rows) ? rows.slice() : []).sort((a, b) => b.totalAmount - a.totalAmount).slice(0, 6);
  if (!sorted.length) {
    return h(EmptyChartState, { message: "No tests recorded for this date." });
  }
  const maxAmount = Math.max(1, ...sorted.map((row) => row.totalAmount));

  return h("div", { className: "sil-ui-bar-chart" }, sorted.map((row) => h("div", { key: row.category, className: "sil-ui-bar-row" },
    h("span", { className: "sil-ui-bar-label" }, row.category),
    h("div", { className: "sil-ui-bar-track" },
      h("div", {
        className: "sil-ui-bar-fill",
        style: { width: `${Math.max(2, (row.totalAmount / maxAmount) * 100)}%`, background: TONE_COLORS.revenue },
        title: `${row.category}: ${row.testCount} test${row.testCount === 1 ? "" : "s"} - ${formatCurrency(row.totalAmount)}`
      })
    ),
    h("strong", { className: "sil-ui-bar-value" }, formatCurrency(row.totalAmount))
  )));
}

module.exports = {
  RevenueTrendChart,
  PaymentMethodChart,
  ExpenseProfitChart,
  TestCategoryChart
};
