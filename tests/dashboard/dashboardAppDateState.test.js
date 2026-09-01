"use strict";

// Phase 7C regression coverage: the authoritative application-date state
// flow. Earlier automated coverage (dashboardLogic.test.js) rendered the
// module once with default props and never proved that a real,
// non-today appDate actually reaches the rendered output - which is
// exactly the gap that let the "Dashboard still shows today after
// navigating back" bug through Phase 7B. This exercises the real
// ReactDashboardModule component (not a reimplementation) with the same
// appDate prop App.jsx now passes, plus the real storageClient contract
// that forwards the selected date to the IPC bridge.
const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToString } = require("react-dom/server");

const { ReactDashboardModule } = require("../../src/renderer/dashboard/ReactDashboardModule");
const { loadDashboardData } = require("../../src/renderer/dashboard/storageClient");

const emptyModuleData = { orders: [], inventory: [], users: [], prList: [], drafts: [], auditLog: [], companyProfile: {} };

function dashboardDtoFor(dateKey) {
  return {
    orders: [],
    dashboardSummary: { cards: { todaysRevenue: 0, todaysPatients: 0, todaysDiscounts: 0, todaysFullPayments: 0, todaysOutstanding: 0, todaysOutstandingPatients: 0, todaysExpenses: 0, todaysProfit: 0, monthlyExpenses: 0, monthlyProfit: 0 } },
    dashboardOnly: true,
    dashboardDate: dateKey
  };
}

test("mounting with a historical appDate prop shows that date, not today (route-remount retention)", () => {
  const historicalDate = new Date("2020-06-15T00:00:00");
  const html = renderToString(React.createElement(ReactDashboardModule, {
    currentUser: { fullName: "Test Staff", role: "Staff" },
    appDate: historicalDate,
    initialData: dashboardDtoFor("2020-06-15")
  }));

  assert.match(html, /Daily Payment Summary:\s*2020-06-15/);
  const todayKey = new Date().toLocaleDateString("en-CA");
  assert.doesNotMatch(html, new RegExp(`Daily Payment Summary:\\s*${todayKey}`));
});

test("two separate mounts with different appDate props stay isolated (no cross-mount date leakage)", () => {
  const dateA = new Date("2019-11-02T00:00:00");
  const dateB = new Date("2021-03-30T00:00:00");

  const htmlA = renderToString(React.createElement(ReactDashboardModule, {
    currentUser: { fullName: "Test Staff", role: "Staff" },
    appDate: dateA,
    initialData: dashboardDtoFor("2019-11-02")
  }));
  const htmlB = renderToString(React.createElement(ReactDashboardModule, {
    currentUser: { fullName: "Test Staff", role: "Staff" },
    appDate: dateB,
    initialData: dashboardDtoFor("2021-03-30")
  }));

  assert.match(htmlA, /Daily Payment Summary:\s*2019-11-02/);
  assert.match(htmlB, /Daily Payment Summary:\s*2021-03-30/);
  assert.doesNotMatch(htmlB, /2019-11-02/);
});

test("mounting without an appDate prop falls back to today (default, unchanged behavior)", () => {
  const html = renderToString(React.createElement(ReactDashboardModule, {
    currentUser: { fullName: "Test Staff", role: "Staff" },
    initialData: { ...emptyModuleData }
  }));
  const todayKey = new Date().toLocaleDateString("en-CA");
  assert.match(html, new RegExp(`Daily Payment Summary:\\s*${todayKey}`));
});

test("storageClient forwards the exact selected date to the narrow IPC loader (loader contract)", async () => {
  const seenOptions = [];
  const electronAPI = {
    loadDashboardData: async (options) => {
      seenOptions.push(options);
      return dashboardDtoFor(options.date);
    }
  };

  const result = await loadDashboardData(electronAPI, { date: "2022-08-09" });

  assert.equal(seenOptions.length, 1);
  assert.deepEqual(seenOptions[0], { date: "2022-08-09" });
  assert.equal(result.dashboardDate, "2022-08-09");
});
