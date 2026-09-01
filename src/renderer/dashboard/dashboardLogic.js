"use strict";

function toDateString(value) {
  if (value == null || value === "") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  // Local calendar-day extraction (not toISOString/UTC): the clinic's
  // business date is the local day the visit happened on, matching
  // storage.js's toLocalDateKey. A UTC-based split shifts a locally-picked
  // date backward by a full day in any positive-UTC-offset timezone.
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getAppDateString(appDate = new Date()) {
  return toDateString(appDate);
}

function sameDate(order, date) {
  return Boolean(order) && toDateString(order?.date) === toDateString(date);
}

function validOrders(orders = []) {
  return Array.isArray(orders) ? orders.filter(Boolean) : [];
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2
  }).format(Number(amount || 0));
}

function getTodaysOrders(orders, appDate = new Date()) {
  const todayString = getAppDateString(appDate);
  return validOrders(orders).filter((order) => toDateString(order?.date) === todayString);
}

function getTodaysRevenue(orders, appDate = new Date()) {
  return getTodaysOrders(orders, appDate).reduce((sum, order) => sum + (order.total || 0), 0);
}

function getTodaysDiscounts(orders, appDate = new Date()) {
  return getTodaysOrders(orders, appDate).reduce((sum, order) => sum + (order.discount || 0), 0);
}

function getOrderStats(orders) {
  const list = validOrders(orders);
  return {
    totalRevenue: list.reduce((sum, order) => order?.status === "PAID" ? sum + Number(order?.total || 0) : sum, 0),
    pendingBalance: list.reduce((sum, order) => order?.status === "PENDING" ? sum + Number(order?.total || 0) : sum, 0),
    totalOrders: list.length,
    paidOrders: list.filter((order) => order?.status === "PAID").length
  };
}

function getDashboardCardTotals(orders, appDate = new Date()) {
  const todaysOrders = getTodaysOrders(orders, appDate);
  return {
    todaysRevenue: getTodaysRevenue(orders, appDate),
    todaysPatients: todaysOrders.length,
    todaysDiscounts: getTodaysDiscounts(orders, appDate),
    todaysFullPayments: todaysOrders.filter((order) => order?.status === "PAID").length,
    todaysOutstanding: todaysOrders.reduce((sum, order) => sum + (order?.balance || 0), 0),
    todaysOutstandingPatients: todaysOrders.filter((order) => order?.paymentStatus === "installment" && order?.balance > 0).length
  };
}

function getExpensesForDate(expenses = [], date = new Date()) {
  const dateString = getAppDateString(date);
  return (expenses || []).filter((expense) => toDateString(expense.date) === dateString);
}

function getMonthlyOrders(orders = [], appDate = new Date()) {
  const date = new Date(appDate);
  const month = date.getMonth();
  const year = date.getFullYear();
  return validOrders(orders).filter((order) => {
    const orderDate = new Date(order?.date);
    return !Number.isNaN(orderDate.getTime()) && orderDate.getMonth() === month && orderDate.getFullYear() === year;
  });
}

function getMonthlyExpenses(expenses = [], appDate = new Date()) {
  const date = new Date(appDate);
  const month = date.getMonth();
  const year = date.getFullYear();
  return (expenses || []).filter((expense) => {
    const expenseDate = new Date(expense.date);
    return !Number.isNaN(expenseDate.getTime()) && expenseDate.getMonth() === month && expenseDate.getFullYear() === year;
  });
}

function sumExpenses(expenses = []) {
  return (expenses || []).reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
}

function getExpenseProfitTotals(orders = [], expenses = [], appDate = new Date()) {
  const todaysExpenses = sumExpenses(getExpensesForDate(expenses, appDate));
  const todaysRevenue = getTodaysRevenue(orders, appDate);
  const monthlyExpenses = sumExpenses(getMonthlyExpenses(expenses, appDate));
  const monthlyRevenue = getMonthlyOrders(orders, appDate).reduce((sum, order) => sum + Number(order?.total || 0), 0);
  return {
    todaysExpenses,
    todaysProfit: todaysRevenue - todaysExpenses,
    monthlyExpenses,
    monthlyProfit: monthlyRevenue - monthlyExpenses
  };
}

function getPaymentStats(orders) {
  const stats = {
    fullPaymentRecords: 0,
    installmentRecords: 0,
    methodTotals: {
      cash: 0,
      pos: 0,
      transfer: 0,
      split: 0
    },
    totalPaid: 0,
    totalPending: 0
  };

  validOrders(orders).forEach((order) => {
    if (order?.paymentStatus === "full") {
      stats.fullPaymentRecords++;
    } else if (order?.paymentStatus === "installment") {
      stats.installmentRecords++;
    }

    if (order?.paymentMethod === "split" && order?.splitPayments) {
      const cash = order.splitPayments?.cash || 0;
      const pos = order.splitPayments?.pos || 0;
      const transfer = order.splitPayments?.transfer || 0;
      stats.methodTotals.cash += cash;
      stats.methodTotals.pos += pos;
      stats.methodTotals.transfer += transfer;
      if (cash > 0 || pos > 0 || transfer > 0) {
        stats.methodTotals.split += (cash + pos + transfer);
      }
    } else {
      const amount = order?.amountPaid || 0;
      if (amount > 0) {
        if (order?.paymentMethod === "cash") stats.methodTotals.cash += amount;
        else if (order?.paymentMethod === "pos") stats.methodTotals.pos += amount;
        else if (order?.paymentMethod === "transfer") stats.methodTotals.transfer += amount;
      }
    }

    stats.totalPaid += order?.amountPaid || 0;
    stats.totalPending += (Number(order?.total || 0) - (order?.amountPaid || 0)) || 0;
  });

  return stats;
}

function getDailyPaymentSummary(orders, date) {
  const summary = { cash: 0, pos: 0, transfer: 0, total: 0 };
  const dateString = toDateString(date);

  validOrders(orders)
    .filter((order) => toDateString(order?.date) === dateString && order?.amountPaid > 0)
    .forEach((order) => {
      if (order?.paymentMethod === "split" && order?.splitPayments) {
        summary.cash += order.splitPayments?.cash || 0;
        summary.pos += order.splitPayments?.pos || 0;
        summary.transfer += order.splitPayments?.transfer || 0;
      } else {
        const amount = order?.amountPaid || 0;
        if (order?.paymentMethod === "cash") summary.cash += amount;
        else if (order?.paymentMethod === "pos") summary.pos += amount;
        else if (order?.paymentMethod === "transfer") summary.transfer += amount;
      }
    });

  summary.total = summary.cash + summary.pos + summary.transfer;
  return summary;
}

function getPatientsByPaymentMethod(orders, date, method) {
  const dateString = toDateString(date);
  const patients = [];

  validOrders(orders)
    .filter((order) => toDateString(order?.date) === dateString && order?.amountPaid > 0)
    .forEach((order) => {
      let isPaymentMethod = false;
      let amountPaid = 0;

      if (order?.paymentMethod === "split" && order?.splitPayments) {
        if (method === "cash" && order.splitPayments?.cash > 0) {
          isPaymentMethod = true;
          amountPaid = order.splitPayments?.cash;
        } else if (method === "pos" && order.splitPayments?.pos > 0) {
          isPaymentMethod = true;
          amountPaid = order.splitPayments?.pos;
        } else if (method === "transfer" && order.splitPayments?.transfer > 0) {
          isPaymentMethod = true;
          amountPaid = order.splitPayments?.transfer;
        }
      } else if (order?.paymentMethod === method) {
        isPaymentMethod = true;
        amountPaid = order?.amountPaid || 0;
      }

      if (isPaymentMethod) {
        patients.push({
          name: order?.patientName || "Unknown",
          pid: order?.patientId || order?.pid || "N/A",
          amount: amountPaid,
          time: order?.time || "N/A",
          referredBy: order?.referredBy || "Direct",
          hospital: order?.referringHospital || "N/A"
        });
      }
    });

  return patients.sort((a, b) => b.amount - a.amount);
}

function getDailyTestSummaryByCategory(orders, inventory, date) {
  const summary = {};
  const dateString = toDateString(date);

  validOrders(orders)
    .filter((order) => toDateString(order?.date) === dateString)
    .forEach((order) => {
      const services = Array.isArray(order?.services) ? order.services : [];
      const subtotalK = Math.round(services.reduce((sum, service) => {
        const price = service && typeof service === "object" ? (service.price || 0) : 0;
        return sum + Math.round(price * 100);
      }, 0));
      const discountK = Math.round((order?.discount || 0) * 100);
      const discountRatio = (subtotalK > 0 && discountK > 0) ? (discountK / subtotalK) : 0;

      services.forEach((service) => {
        const category = service && service.category ? service.category : "Uncategorized";
        let originalPrice = 0;

        if (service && typeof service === "object") {
          originalPrice = service.price || 0;
        } else if (typeof service === "string") {
          const inv = (inventory || []).find((item) => item?.name === service);
          originalPrice = inv ? (inv.price || 0) : 0;
        }

        const originalK = Math.round(originalPrice * 100);
        const effectiveK = Math.round(originalK * (1 - discountRatio));

        if (!summary[category]) {
          summary[category] = { testCount: 0, totalAmountK: 0 };
        }
        summary[category].testCount++;
        summary[category].totalAmountK += effectiveK;
      });
    });

  return Object.entries(summary).map(([category, data]) => ({
    category,
    testCount: data.testCount,
    totalAmount: Number((data.totalAmountK / 100).toFixed(2))
  }));
}

function getTodaysRevenuePatients(orders, appDate = new Date()) {
  const todayString = getAppDateString(appDate);
  return validOrders(orders)
    .filter((order) => toDateString(order?.date) === todayString && order?.total > 0)
    .map((order) => ({
      name: order?.patientName || "Unknown",
      pid: order?.patientId || order?.pid || "N/A",
      amount: order?.total,
      time: order?.time || "N/A",
      referredBy: order?.referredBy || "Direct",
      hospital: order?.referringHospital || "N/A"
    }))
    .sort((a, b) => b.amount - a.amount);
}

function getTodaysDiscountPatients(orders, appDate = new Date()) {
  const todayString = getAppDateString(appDate);
  return validOrders(orders)
    .filter((order) => toDateString(order?.date) === todayString && (order?.discount || 0) > 0)
    .map((order) => ({
      name: order?.patientName || "Unknown",
      pid: order?.patientId || order?.pid || "N/A",
      discount: order?.discount || 0,
      amount: order?.total,
      time: order?.time || "N/A",
      referredBy: order?.referredBy || "Direct",
      hospital: order?.referringHospital || "N/A"
    }))
    .sort((a, b) => b.discount - a.discount);
}

function getTodaysFullPaymentPatients(orders, appDate = new Date()) {
  const todayString = getAppDateString(appDate);
  return validOrders(orders)
    .filter((order) => toDateString(order?.date) === todayString && order?.status === "PAID")
    .map((order) => ({
      name: order?.patientName || "Unknown",
      pid: order?.patientId || order?.pid || "N/A",
      amount: order?.total,
      time: order?.time || "N/A",
      referredBy: order?.referredBy || "Direct",
      hospital: order?.referringHospital || "N/A"
    }))
    .sort((a, b) => b.amount - a.amount);
}

function getTodaysOutstandingPatients(orders, appDate = new Date()) {
  const todayString = getAppDateString(appDate);
  return validOrders(orders)
    .filter((order) => toDateString(order?.date) === todayString && (order?.balance || 0) > 0)
    .map((order) => ({
      name: order?.patientName || "Unknown",
      pid: order?.patientId || order?.pid || "N/A",
      balance: order?.balance || 0,
      amount: order?.total,
      time: order?.time || "N/A",
      referredBy: order?.referredBy || "Direct",
      hospital: order?.referringHospital || "N/A"
    }))
    .sort((a, b) => b.balance - a.balance);
}

function getQuickStatPatients(orders, statType, appDate = new Date()) {
  if (statType === "revenue") return getTodaysRevenuePatients(orders, appDate);
  if (statType === "patients") {
    const todayString = getAppDateString(appDate);
    return validOrders(orders).filter((order) => toDateString(order?.date) === todayString).map((order) => ({
      name: order?.patientName || "Unknown",
      pid: order?.patientId || order?.pid || "N/A",
      amount: order?.total,
      time: order?.time || "N/A",
      referredBy: order?.referredBy || "Direct",
      hospital: order?.referringHospital || "N/A"
    }));
  }
  if (statType === "discounts") return getTodaysDiscountPatients(orders, appDate);
  if (statType === "fullPayments") return getTodaysFullPaymentPatients(orders, appDate);
  if (statType === "outstanding") return getTodaysOutstandingPatients(orders, appDate);
  return [];
}

function getNavigationActions(role) {
  const actions = [
    { label: "New Patient Entry", route: "/billing", legacyView: "billing", description: "Start billing process" },
    { label: "Patient Records", route: "/records", legacyView: "records", description: "View historical data" },
    { label: "Inventory", route: "/inventory", legacyView: "inventory", description: "View available tests" }
  ];

  if (role === "Admin" || role === "Staff") {
    actions.push(
      { label: "PR Management", route: "/pr-management", legacyView: "pr-management", description: "Manage professionals" },
      { label: "Analytics", route: "/analysis", legacyView: "analytics", description: "View reports & insights" },
      { label: "Expenses", route: "/expenses", legacyView: "expenses", description: "Track clinic expenses" }
    );
  }

  if (role === "Admin") {
    actions.push({ label: "Staff Management", route: "/settings", legacyView: "staff-management", description: "Add or remove staff" });
  }

  return actions;
}

function canViewDashboard(user) {
  return Boolean(user && user.role);
}

function changeDailySummaryDate(currentDate, direction, today = new Date()) {
  const current = new Date(currentDate);
  current.setDate(current.getDate() + direction);
  const currentDay = new Date(current).setHours(0, 0, 0, 0);
  const todayDay = new Date(today).setHours(0, 0, 0, 0);
  if (currentDay > todayDay) return new Date(today);
  return current;
}

function buildDashboardViewModel({ data, currentUser, appDate = new Date(), summaryDate = appDate }) {
  const orders = data && data.orders ? data.orders : [];
  const inventory = data && data.inventory ? data.inventory : [];
  const expenses = data && data.expenses ? data.expenses : [];
  const suppliedCards = data && data.dashboardSummary && data.dashboardSummary.cards;
  const cards = suppliedCards || {
    ...getDashboardCardTotals(orders, appDate),
    ...getExpenseProfitTotals(orders, expenses, appDate)
  };
  return {
    canView: canViewDashboard(currentUser),
    currentUser,
    appDate,
    summaryDate,
    cards,
    orderStats: getOrderStats(orders),
    paymentStats: getPaymentStats(orders),
    dailyPaymentSummary: getDailyPaymentSummary(orders, summaryDate),
    dailyTestSummary: getDailyTestSummaryByCategory(orders, inventory, summaryDate),
    navigationActions: getNavigationActions(currentUser && currentUser.role),
    todaysOrders: getTodaysOrders(orders, appDate)
  };
}

module.exports = {
  buildDashboardViewModel,
  canViewDashboard,
  changeDailySummaryDate,
  formatCurrency,
  getAppDateString,
  getDailyPaymentSummary,
  getDailyTestSummaryByCategory,
  getDashboardCardTotals,
  getExpenseProfitTotals,
  getExpensesForDate,
  getNavigationActions,
  getOrderStats,
  getPatientsByPaymentMethod,
  getPaymentStats,
  getQuickStatPatients,
  getTodaysDiscountPatients,
  getTodaysDiscounts,
  getTodaysFullPaymentPatients,
  getTodaysOrders,
  getTodaysOutstandingPatients,
  getTodaysRevenue,
  getTodaysRevenuePatients,
  sameDate,
  toDateString
};
