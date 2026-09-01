"use strict";

function normalizeText(value) {
  return String(value || "").trim();
}

function toDateString(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().split("T")[0];
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2
  }).format(Number(amount || 0));
}

function canManagePR(user) {
  return Boolean(user && (user.role === "Admin" || user.role === "Staff"));
}

function addRowNumbers(items, labelKey = "name") {
  return (items || []).map((item, index) => ({
    ...item,
    displayLabel: `${index + 1}. ${item[labelKey] || "Unknown"}`
  }));
}

function searchPRContacts(prList, query) {
  const q = String(query || "").toLowerCase().trim();
  if (!q) return [...(prList || [])];
  return (prList || []).filter((pr) =>
    String(pr.name || "").toLowerCase().includes(q) ||
    String(pr.phone || "").toLowerCase().includes(q) ||
    String(pr.hospital || "").toLowerCase().includes(q)
  );
}

function filterPRContacts(prList, filters = {}) {
  let filtered = [...(prList || [])];
  if (filters.hospital && filters.hospital !== "all") {
    filtered = filtered.filter((pr) => (pr.hospital || "Unassigned") === filters.hospital);
  }
  if (filters.searchQuery) filtered = searchPRContacts(filtered, filters.searchQuery);
  return filtered;
}

function findDuplicatePR(prList, name, existingId = null) {
  const normalized = normalizeText(name).toLowerCase();
  if (!normalized) return null;
  return (prList || []).find((pr) =>
    String(pr.id) !== String(existingId) &&
    String(pr.name || "").trim().toLowerCase() === normalized
  ) || null;
}

function validatePRContact(contact, prList = [], existingId = null, options = {}) {
  const name = normalizeText(contact && contact.name);
  const phone = normalizeText(contact && contact.phone);
  const hospital = normalizeText(contact && contact.hospital);
  const errors = [];
  if (!name) errors.push("PR name is required.");
  if (options.requirePhone && !phone) errors.push("Phone is required.");
  const duplicate = findDuplicatePR(prList, name, existingId);
  if (duplicate) errors.push("This PR name already exists.");
  return {
    ok: errors.length === 0,
    errors,
    duplicate,
    contact: {
      id: contact && contact.id,
      name,
      phone: phone || "N/A",
      hospital: hospital || ""
    }
  };
}

function nextPRId(prList) {
  return (prList || []).length > 0 ? Math.max(...(prList || []).map((pr) => Number(pr.id) || 0)) + 1 : 1;
}

function createPRContact(prList, contact) {
  const validation = validatePRContact(contact, prList);
  if (!validation.ok) return { ok: false, errors: validation.errors };
  const next = {
    id: nextPRId(prList),
    name: validation.contact.name,
    phone: validation.contact.phone,
    hospital: validation.contact.hospital
  };
  return {
    ok: true,
    contact: next,
    prList: [...(prList || []), next],
    audit: {
      action: "CREATE_PR",
      details: `Added new PR: '${next.name}' (${next.phone === "N/A" ? "N/A" : next.phone}) assigned to hospital '${next.hospital || "Unassigned"}'.`
    }
  };
}

function updatePRContact(prList, id, patch) {
  const existing = (prList || []).find((pr) => String(pr.id) === String(id));
  if (!existing) return { ok: false, reason: "not-found", errors: ["PR contact not found."] };
  const validation = validatePRContact({ ...existing, ...(patch || {}) }, prList, id, { requirePhone: true });
  if (!validation.ok) return { ok: false, errors: validation.errors };
  const oldDetails = `Name: ${existing.name}, Phone: ${existing.phone}, Hospital: ${existing.hospital || "Unassigned"}`;
  const next = {
    ...existing,
    name: validation.contact.name,
    phone: validation.contact.phone,
    hospital: validation.contact.hospital
  };
  return {
    ok: true,
    contact: next,
    prList: (prList || []).map((pr) => String(pr.id) === String(id) ? next : pr),
    audit: {
      action: "EDIT_PR",
      details: `Edited PR #${id}. FROM: [${oldDetails}] TO: [Name: ${next.name}, Phone: ${next.phone}, Hospital: ${next.hospital || "Unassigned"}].`
    }
  };
}

function deletePRContact(prList, id, user) {
  if (!canManagePR(user)) {
    return { ok: false, reason: "permission", errors: ["Access Denied: You do not have permission to manage PR."] };
  }
  const contact = (prList || []).find((pr) => String(pr.id) === String(id));
  if (!contact) return { ok: false, reason: "not-found", errors: ["PR contact not found."] };
  return {
    ok: true,
    contact,
    prList: (prList || []).filter((pr) => String(pr.id) !== String(id)),
    audit: {
      action: "DELETE_PR",
      details: `Deleted PR: '${contact.name}' (ID: ${contact.id}).`
    },
    confirmationMessage: "Are you sure you want to delete this PR?"
  };
}

const PR_PAGE_SIZE = 25;

function paginateRows(rows, page = 1, pageSize = PR_PAGE_SIZE) {
  const total = (rows || []).length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, Number(page) || 1), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    rows: (rows || []).slice(start, start + pageSize),
    page: safePage,
    pageSize,
    total,
    totalPages
  };
}

function getHospitalGroups(prList) {
  const map = {};
  (prList || []).forEach((pr) => {
    const hospital = pr.hospital && pr.hospital.trim() ? pr.hospital.trim() : "Unassigned";
    if (!map[hospital]) map[hospital] = [];
    map[hospital].push(pr);
  });
  return Object.keys(map).sort().map((hospital) => ({ hospital, prs: map[hospital] }));
}

function calculatePRStats(prList = [], orders = [], appDate = new Date()) {
  const today = toDateString(appDate);
  const currentYear = new Date(appDate).getFullYear();
  const agentActivity = {};
  (prList || []).forEach((pr) => {
    agentActivity[pr.name] = { orders: 0, todayOrders: 0, revenue: 0 };
  });

  (orders || []).forEach((order) => {
    if (order.referredBy && agentActivity[order.referredBy]) {
      agentActivity[order.referredBy].orders++;
      agentActivity[order.referredBy].revenue += Number(order.total || 0);
      if (toDateString(order.date) === today) agentActivity[order.referredBy].todayOrders++;
    }
  });

  const countMap = (predicate, fieldResolver) => {
    const map = {};
    (orders || []).filter(predicate).forEach((order) => {
      const key = fieldResolver(order);
      if (key) map[key] = (map[key] || 0) + 1;
    });
    const top = Object.entries(map).sort((a, b) => b[1] - a[1])[0];
    return top ? { name: top[0], count: top[1] } : { name: "N/A", count: 0 };
  };

  const todayPredicate = (order) => toDateString(order.date) === today;
  const yearPredicate = (order) => new Date(order.date).getFullYear() === currentYear;
  const hospitalField = (order) => order.referredFromHospital || order.referringHospital || order.referredHospital || order.hospital;
  const totalReferrals = Object.values(agentActivity).reduce((sum, item) => sum + item.orders, 0);
  const totalPRRevenue = Object.values(agentActivity).reduce((sum, item) => sum + item.revenue, 0);
  const activeAgents = Object.values(agentActivity).filter((item) => item.orders > 0).length;
  const topToday = countMap(todayPredicate, (order) => order.referredBy);
  const topYear = countMap(yearPredicate, (order) => order.referredBy);
  const topHospitalToday = countMap(todayPredicate, hospitalField);
  const topHospitalYear = countMap(yearPredicate, hospitalField);

  return {
    totalPRs: (prList || []).length,
    totalReferrals,
    totalPRRevenue,
    totalAgents: (prList || []).length,
    activeAgents,
    inactiveAgents: (prList || []).length - activeAgents,
    topTodayName: topToday.name,
    topTodayCount: topToday.count,
    topYearName: topYear.name,
    topYearCount: topYear.count,
    topHospitalTodayName: topHospitalToday.name,
    topHospitalTodayCount: topHospitalToday.count,
    topHospitalYearName: topHospitalYear.name,
    topHospitalYearCount: topHospitalYear.count
  };
}

function appendAuditLog(auditLog, audit, currentUser, now = new Date()) {
  if (!audit) return auditLog || [];
  return [{
    id: (auditLog || []).length + 1,
    timestamp: now,
    user: currentUser && currentUser.fullName ? currentUser.fullName : "Unknown",
    role: currentUser && currentUser.role ? currentUser.role : "Unknown",
    action: audit.action,
    details: audit.details
  }, ...(auditLog || [])];
}

module.exports = {
  PR_PAGE_SIZE,
  addRowNumbers,
  appendAuditLog,
  calculatePRStats,
  canManagePR,
  createPRContact,
  deletePRContact,
  filterPRContacts,
  findDuplicatePR,
  formatCurrency,
  getHospitalGroups,
  paginateRows,
  searchPRContacts,
  updatePRContact,
  validatePRContact
};
