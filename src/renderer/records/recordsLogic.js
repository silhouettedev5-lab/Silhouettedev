"use strict";

function toDateString(value) {
  if (value == null || value === "") return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().split("T")[0];
}

function normalizeOrder(order) {
  if (!order || typeof order !== "object") {
    return { services: [] };
  }
  return {
    ...order,
    services: Array.isArray(order?.services) ? order.services : []
  };
}

function getServiceName(service) {
  if (typeof service === "string") return service;
  return service && service.name ? service.name : "";
}

function getServicePrice(service) {
  return service && typeof service === "object" ? (Number(service.price) || 0) : 0;
}

function sortOrders(orders) {
  return [...(orders || [])].sort((a, b) => new Date(b?.date || 0) - new Date(a?.date || 0));
}

function filterOrders(orders, filters = {}, recordsViewDate = new Date()) {
  let filtered = [...(orders || [])].filter(Boolean).map(normalizeOrder);

  if (filters.filterType === "date" && filters.date) {
    filtered = filtered.filter((order) => toDateString(order.date) === filters.date);
  } else if (filters.filterType === "month" && filters.month) {
    const [year, month] = filters.month.split("-");
    filtered = filtered.filter((order) => {
      const orderDate = new Date(order.date);
      return orderDate.getFullYear() == year && (orderDate.getMonth() + 1) == month;
    });
  } else if (filters.filterType === "year" && filters.year) {
    filtered = filtered.filter((order) => new Date(order.date).getFullYear() == filters.year);
  } else if (!filters.searchAllRecords) {
    const viewDate = toDateString(recordsViewDate);
    filtered = filtered.filter((order) => toDateString(order.date) === viewDate);
  }

  if (filters.paymentStatus && filters.paymentStatus !== "all") {
    if (filters.paymentStatus === "paid") {
      filtered = filtered.filter((order) => order.status === "PAID" || order.paymentStatus === "full");
    } else if (filters.paymentStatus === "pending") {
      filtered = filtered.filter((order) => order.status === "PENDING");
    } else if (filters.paymentStatus === "installment") {
      filtered = filtered.filter((order) => order.paymentStatus === "installment");
    }
  }

  if (filters.searchQuery) {
    filtered = searchOrders(filtered, filters.searchQuery);
  }

  return sortOrders(filtered);
}

function searchOrders(orders, query) {
  const q = String(query || "").toLowerCase().trim();
  if (!q) return [...(orders || [])];
  return (orders || []).filter(Boolean).filter((order) => {
    const haystack = [
      order?.patientName,
      order?.pid,
      order?.phone,
      order?.contact,
      order?.referredBy,
      order?.hospital,
      order?.referringHospital,
      order?.referredHospital,
      order?.staffName,
      toDateString(order?.date)
    ].filter(Boolean).map((value) => String(value).toLowerCase());
    return haystack.some((value) => value.includes(q));
  });
}

function addRowNumbers(records) {
  return (records || []).filter(Boolean).map((order, index) => ({
    ...order,
    displayLabel: `${index + 1}. ${order?.patientName || "Unknown Patient"}`
  }));
}

function calculateRecordSummary(orders, appDate = new Date()) {
  const today = new Date(appDate);
  const todayString = toDateString(today);
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();

  let todaysRecords = 0;
  let monthlyRecords = 0;
  let yearlyRecords = 0;
  let monthlyRecordsValue = 0;
  let yearlyRecordsValue = 0;
  let totalRecordsValue = 0;

  (orders || []).filter(Boolean).forEach((order) => {
    const orderDate = new Date(order?.date);
    const orderDateString = toDateString(order?.date);
    const orderMonth = orderDate.getMonth();
    const orderYear = orderDate.getFullYear();
    const orderValue = order?.total || 0;
    totalRecordsValue += orderValue;
    if (orderDateString === todayString) todaysRecords++;
    if (orderMonth === currentMonth && orderYear === currentYear) {
      monthlyRecords++;
      monthlyRecordsValue += orderValue;
    }
    if (orderYear === currentYear) {
      yearlyRecords++;
      yearlyRecordsValue += orderValue;
    }
  });

  return {
    totalRecords: (orders || []).length,
    todaysRecords,
    monthlyRecords,
    yearlyRecords,
    totalRecordsValue,
    monthlyRecordsValue,
    yearlyRecordsValue
  };
}

function buildRecordView(order) {
  if (!order) return null;
  const normalized = normalizeOrder(order);
  return {
    id: normalized.id,
    patientName: normalized.patientName || "Unknown",
    pid: normalized.pid || "N/A",
    date: toDateString(normalized.date),
    time: normalized.time || "N/A",
    services: normalized.services.map((service) => ({
      name: getServiceName(service) || "Unnamed",
      category: service && service.category ? service.category : "",
      price: getServicePrice(service)
    })),
    discount: normalized.discount || 0,
    total: normalized.total || 0,
    status: normalized.status || "N/A",
    paymentStatus: normalized.paymentStatus || "N/A",
    amountPaid: normalized.amountPaid || 0,
    balance: normalized.balance || 0,
    paymentMethod: normalized.paymentMethod || "cash",
    splitPayments: normalized.splitPayments || null,
    referredBy: normalized.referredBy || "Direct",
    hospital: normalized.referringHospital || normalized.referredHospital || normalized.hospital || "N/A",
    staffName: normalized.staffName || "N/A",
    hasOutstandingPayment: normalized.paymentStatus === "installment" && normalized.balance > 0
  };
}

function buildReceiptViewModel(order, companyProfile = {}, inventory = []) {
  return {
    order: normalizeOrder(order),
    companyProfile,
    inventory
  };
}

function canDeleteRecord(user) {
  return Boolean(user && (user.role === "Admin" || user.role === "Staff"));
}

function prepareDeleteRecord(orders, id, user) {
  if (!canDeleteRecord(user)) {
    return { ok: false, reason: "permission", message: "Only admins and staff can delete patient records." };
  }
  const normalizedId = String(id);
  const record = (orders || []).find((order) => String(order?.id) === normalizedId);
  if (!record) {
    return { ok: false, reason: "not-found", message: "Record not found." };
  }
  return {
    ok: true,
    record,
    nextOrders: (orders || []).filter((order) => String(order?.id) !== normalizedId),
    audit: {
      action: "DELETE_RECORD",
      details: `Staff '${user?.fullName || "Unknown"}' deleted record ${record?.pid || "N/A"} (${record?.patientName || "Unknown Patient"}).`
    },
    confirmationMessage: `This will permanently delete the record for "${record?.patientName || "Unknown Patient"}" (PID: ${record?.pid || "N/A"}). This action cannot be undone. Continue?`
  };
}

function preparePaymentMethodUpdate(order, newMethod) {
  if (!order) return { ok: false, reason: "not-found" };
  const old = order.paymentMethod;
  const nextOrder = {
    ...order,
    paymentMethod: newMethod,
    splitPayments: newMethod === "split" && !order.splitPayments ? { cash: 0, pos: 0, transfer: 0 } : order.splitPayments
  };
  return {
    ok: true,
    old,
    order: nextOrder,
    audit: {
      action: "UPDATE_PAYMENT_METHOD",
      details: `Changed payment method for order #${order?.id || "N/A"} (${order?.pid || "N/A"}) from '${old}' to '${newMethod}'.`
    }
  };
}

function prepareSplitPaymentUpdate(order, method, value) {
  if (!order) return { ok: false, reason: "not-found" };
  const amount = parseFloat(value);
  const splitPayments = {
    cash: 0,
    pos: 0,
    transfer: 0,
    ...(order.splitPayments || {}),
    [method]: Number.isNaN(amount) ? 0 : amount
  };
  const amountPaid = Object.values(splitPayments).reduce((sum, val) => sum + (parseFloat(val) || 0), 0);
  const nextOrder = {
    ...order,
    splitPayments,
    amountPaid,
    balance: Math.max(0, (order.total || 0) - amountPaid)
  };
  return {
    ok: true,
    order: nextOrder,
    audit: {
      action: "UPDATE_SPLIT_PAYMENT",
      details: `Updated split payment for order #${order?.id || "N/A"} (${order?.pid || "N/A"}): ${method} = ${formatCurrency(Number.isNaN(amount) ? 0 : amount)}`
    }
  };
}

function prepareMarkFullyPaid(order) {
  if (!order) return { ok: false, reason: "not-found" };
  const nextOrder = {
    ...order,
    status: "PAID",
    paymentStatus: "full",
    balance: 0,
    amountPaid: order.total
  };
  return {
    ok: true,
    order: nextOrder,
    audit: {
      action: "UPDATE_PAYMENT",
      details: `Marked order #${order?.id || "N/A"} for '${order?.patientName || "Unknown Patient"}' as fully paid.`
    },
    confirmationMessage: `Are you sure you want to mark the order for ${order?.patientName || "Unknown Patient"} (PID: ${order?.pid || "N/A"}) as fully paid?`
  };
}

function replaceOrder(orders, nextOrder) {
  if (!nextOrder) return orders || [];
  return (orders || []).map((order) => String(order?.id) === String(nextOrder.id) ? nextOrder : order);
}

function buildAuditLogEntry(audit, currentUser, currentLength, now = new Date()) {
  if (!audit) return null;
  return {
    id: currentLength + 1,
    timestamp: now,
    user: currentUser && currentUser.fullName ? currentUser.fullName : "Unknown",
    role: currentUser && currentUser.role ? currentUser.role : "Unknown",
    action: audit.action,
    details: audit.details
  };
}

function appendAuditLog(auditLog, audit, currentUser, now = new Date()) {
  const entry = buildAuditLogEntry(audit, currentUser, (auditLog || []).length, now);
  if (!entry) return auditLog || [];
  return [entry, ...(auditLog || [])];
}

function buildExportCsv(orders) {
  let csv = "Patient Name,PID,Services,Total,Status,Referred By,Staff Name,Date,Time,Payment Method,Payment Status\n";
  (orders || []).forEach((order) => {
    if (!order) return;
    const serviceNames = (order?.services || []).map(getServiceName).join("; ");
    const orderDate = toDateString(order?.date);
    csv += `"${order?.patientName || ""}","${order?.pid || ""}","${serviceNames}",${order?.total || 0},"${order?.status || ""}","${order?.referredBy || ""}","${order?.staffName || ""}","${orderDate}","${order?.time || "N/A"}","${order?.paymentMethod || "N/A"}","${order?.paymentStatus || "N/A"}"\n`;
  });
  return csv;
}

function buildDailyPrintView(orders, viewDate, companyProfile = {}) {
  return {
    title: `Daily Records for ${viewDate}`,
    companyProfile,
    viewDate,
    records: (orders || []).filter(Boolean).map((order) => ({
      patientName: order?.patientName,
      pid: order?.pid,
      services: (Array.isArray(order?.services) ? order.services : []).map(getServiceName).join(", "),
      total: order?.total,
      status: order?.status,
      staffName: order?.staffName,
      time: order?.time || "N/A"
    }))
  };
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2
  }).format(Number(amount || 0));
}

module.exports = {
  addRowNumbers,
  appendAuditLog,
  buildAuditLogEntry,
  buildDailyPrintView,
  buildExportCsv,
  buildReceiptViewModel,
  buildRecordView,
  calculateRecordSummary,
  canDeleteRecord,
  filterOrders,
  formatCurrency,
  getServiceName,
  prepareDeleteRecord,
  prepareMarkFullyPaid,
  preparePaymentMethodUpdate,
  prepareSplitPaymentUpdate,
  replaceOrder,
  searchOrders,
  sortOrders,
  toDateString
};
