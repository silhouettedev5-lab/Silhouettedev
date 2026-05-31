"use strict";

function toDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toDateString(value) {
  const date = toDate(value);
  return date ? date.toISOString().split("T")[0] : "";
}

function sortAuditLogs(auditLog) {
  return [...(auditLog || [])].sort((a, b) => {
    const byDate = (toDate(b.timestamp) || 0) - (toDate(a.timestamp) || 0);
    if (byDate !== 0) return byDate;
    return (Number(b.id) || 0) - (Number(a.id) || 0);
  });
}

function searchAuditLogs(auditLog, query) {
  const q = String(query || "").toLowerCase().trim();
  if (!q) return [...(auditLog || [])];
  return (auditLog || []).filter((log) => {
    const actionText = String(log.action || "").toLowerCase();
    return String(log.user || "").toLowerCase().includes(q) ||
      actionText.includes(q) ||
      actionText.replace(/_/g, " ").includes(q) ||
      String(log.details || "").toLowerCase().includes(q);
  });
}

function filterAuditLogs(auditLog, filters = {}) {
  let filtered = [...(auditLog || [])];
  if (filters.user) filtered = filtered.filter((log) => log.user === filters.user);
  if (filters.action) filtered = filtered.filter((log) => log.action === filters.action);
  if (filters.startDate) {
    const start = new Date(filters.startDate);
    start.setHours(0, 0, 0, 0);
    filtered = filtered.filter((log) => {
      const date = toDate(log.timestamp);
      return date && date >= start;
    });
  }
  if (filters.endDate) {
    const end = new Date(filters.endDate);
    end.setHours(23, 59, 59, 999);
    filtered = filtered.filter((log) => {
      const date = toDate(log.timestamp);
      return date && date <= end;
    });
  }
  if (filters.searchQuery) filtered = searchAuditLogs(filtered, filters.searchQuery);
  return sortAuditLogs(filtered);
}

function buildAuditViewModel(log) {
  if (!log) return null;
  const date = toDate(log.timestamp);
  return {
    id: log.id,
    timestamp: log.timestamp,
    timestampDisplay: date ? date.toLocaleString() : "Invalid Date",
    date: date ? toDateString(date) : "",
    user: log.user || "Unknown",
    role: log.role || "Unknown",
    action: log.action || "UNKNOWN",
    actionLabel: String(log.action || "UNKNOWN").replace(/_/g, " "),
    details: log.details || ""
  };
}

function calculateAuditStats(auditLog = []) {
  const users = [...new Set((auditLog || []).map((log) => log.user).filter(Boolean))];
  const actions = [...new Set((auditLog || []).map((log) => log.action).filter(Boolean))];
  return {
    totalLogs: (auditLog || []).length,
    uniqueUsers: users.length,
    uniqueActions: actions.length,
    users,
    actions
  };
}

function paginateAuditLogs(auditLog, page = 0, pageSize = 10) {
  const safePage = Math.max(0, Number(page) || 0);
  const safeSize = Math.max(1, Number(pageSize) || 10);
  return {
    page: safePage,
    pageSize: safeSize,
    totalPages: Math.max(1, Math.ceil((auditLog || []).length / safeSize)),
    items: (auditLog || []).slice(safePage * safeSize, (safePage + 1) * safeSize)
  };
}

function assertAuditReadOnly(operation) {
  return {
    ok: false,
    operation,
    reason: "read-only",
    message: "Audit logs are read-only and cannot be edited or deleted."
  };
}

module.exports = {
  assertAuditReadOnly,
  buildAuditViewModel,
  calculateAuditStats,
  filterAuditLogs,
  paginateAuditLogs,
  searchAuditLogs,
  sortAuditLogs,
  toDateString
};
