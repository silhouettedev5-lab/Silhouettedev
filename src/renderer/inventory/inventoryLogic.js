"use strict";

function toNumber(value, fallback = 0) {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formatCurrency(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return "N/A";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2
  }).format(Number(amount));
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeInventoryItem(item = {}) {
  return {
    id: item.id,
    name: normalizeText(item.name),
    category: normalizeText(item.category),
    price: item.price === null || item.price === undefined || item.price === "" ? null : toNumber(item.price)
  };
}

function addRowNumbers(items, labelKey = "name") {
  return (items || []).map((item, index) => ({
    ...item,
    displayLabel: `${index + 1}. ${String(item[labelKey] || "Unknown")}`
  }));
}

function getInventoryCategories(inventory) {
  return [...new Set((inventory || []).map((item) => item.category).filter(Boolean))].sort();
}

function canEditInventory(user) {
  const role = user && user.role ? String(user.role).toLowerCase() : "";
  return ["admin", "staff", "ztaffs"].includes(role);
}

function searchInventory(inventory, query) {
  const q = String(query || "").toLowerCase().trim();
  if (!q) return [...(inventory || [])];
  return (inventory || []).filter((item) =>
    String(item.name || "").toLowerCase().includes(q) ||
    String(item.category || "").toLowerCase().includes(q) ||
    String(item.price ?? "").toLowerCase().includes(q)
  );
}

function sortInventory(inventory, sortBy = "legacy") {
  const items = [...(inventory || [])];
  if (sortBy === "name") {
    return items.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  }
  if (sortBy === "category") {
    return items.sort((a, b) =>
      String(a.category || "").localeCompare(String(b.category || "")) ||
      String(a.name || "").localeCompare(String(b.name || ""))
    );
  }
  if (sortBy === "price") {
    return items.sort((a, b) => toNumber(a.price) - toNumber(b.price));
  }
  if (sortBy === "price-desc") {
    return items.sort((a, b) => toNumber(b.price) - toNumber(a.price));
  }
  return items;
}

function filterInventory(inventory, filters = {}) {
  let filtered = [...(inventory || [])];
  if (filters.category && filters.category !== "all") {
    filtered = filtered.filter((item) => item.category === filters.category);
  }
  if (filters.view && filters.view !== "all") {
    filtered = filtered.filter((item) => {
      if (typeof item.active === "undefined") return true;
      return filters.view === "active" ? item.active !== false : item.active === false;
    });
  }
  if (filters.searchQuery) {
    filtered = searchInventory(filtered, filters.searchQuery);
  }
  return sortInventory(filtered, filters.sortBy || "legacy");
}

const INVENTORY_PAGE_SIZE = 25;

function paginateRows(rows, page = 1, pageSize = INVENTORY_PAGE_SIZE) {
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

function groupInventoryByCategory(inventory) {
  return (inventory || []).reduce((groups, item) => {
    const category = item.category || "Uncategorized";
    if (!groups[category]) groups[category] = [];
    groups[category].push(item);
    return groups;
  }, {});
}

function findDuplicateInventoryItem(inventory, name, existingId = null) {
  const normalizedName = normalizeText(name).toLowerCase();
  if (!normalizedName) return null;
  return (inventory || []).find((item) =>
    String(item.id) !== String(existingId) &&
    String(item.name || "").trim().toLowerCase() === normalizedName
  ) || null;
}

function validateInventoryItem(item, inventory = [], existingId = null, options = {}) {
  const normalized = normalizeInventoryItem(item);
  const errors = [];
  if (!normalized.name) errors.push("Test name is required.");
  if (!normalized.category) errors.push("Category is required.");

  const rawPrice = item ? item.price : undefined;
  const price = parseFloat(rawPrice);
  if (rawPrice === "" || rawPrice === null || rawPrice === undefined || Number.isNaN(price)) {
    errors.push("Price must be a valid number.");
  } else if (options.requirePositivePrice ? price <= 0 : price < 0) {
    errors.push(options.requirePositivePrice ? "Price must be greater than zero." : "Price must be a valid number.");
  }

  const duplicate = findDuplicateInventoryItem(inventory, normalized.name, existingId);
  if (duplicate) errors.push("This test name already exists.");

  return {
    ok: errors.length === 0,
    errors,
    item: {
      ...normalized,
      price
    },
    duplicate
  };
}

function nextInventoryId(inventory) {
  return (inventory || []).length > 0
    ? Math.max(...(inventory || []).map((item) => Number(item.id) || 0)) + 1
    : 1;
}

function createInventoryItem(inventory, item) {
  const validation = validateInventoryItem(item, inventory, null, { requirePositivePrice: true });
  if (!validation.ok) return { ok: false, errors: validation.errors };
  const nextItem = {
    id: nextInventoryId(inventory),
    name: validation.item.name,
    category: validation.item.category,
    price: validation.item.price
  };
  return {
    ok: true,
    item: nextItem,
    inventory: [...(inventory || []), nextItem],
    audit: {
      action: "CREATE_INVENTORY",
      details: `Added new test: '${nextItem.name}' with price ${formatCurrency(nextItem.price)}.`
    }
  };
}

function updateInventoryItem(inventory, id, patch) {
  const existing = (inventory || []).find((item) => String(item.id) === String(id));
  if (!existing) return { ok: false, reason: "not-found", errors: ["Inventory item not found."] };
  const candidate = { ...existing, ...(patch || {}) };
  const validation = validateInventoryItem(candidate, inventory, id);
  if (!validation.ok) return { ok: false, errors: validation.errors };

  const oldDetails = `Name: ${existing.name}, Category: ${existing.category}, Price: ${formatCurrency(existing.price)}`;
  const nextItem = {
    ...existing,
    name: validation.item.name,
    category: validation.item.category,
    price: validation.item.price
  };
  return {
    ok: true,
    item: nextItem,
    inventory: (inventory || []).map((item) => String(item.id) === String(id) ? nextItem : item),
    audit: {
      action: "EDIT_INVENTORY",
      details: `Edited Test #${id}. FROM: [${oldDetails}] TO: [Name: ${nextItem.name}, Category: ${nextItem.category}, Price: ${formatCurrency(nextItem.price)}].`
    }
  };
}

function deleteInventoryItem(inventory, id, user) {
  if (!canEditInventory(user)) {
    return {
      ok: false,
      reason: "permission",
      errors: ["Access Denied: You do not have permission to delete inventory."]
    };
  }
  const item = (inventory || []).find((entry) => String(entry.id) === String(id));
  if (!item) return { ok: false, reason: "not-found", errors: ["Inventory item not found."] };
  return {
    ok: true,
    item,
    inventory: (inventory || []).filter((entry) => String(entry.id) !== String(id)),
    audit: {
      action: "DELETE_INVENTORY",
      details: `Deleted test: '${item.name}' (ID: ${item.id}).`
    },
    confirmationMessage: "Are you sure you want to delete this inventory item?"
  };
}

function renameCategory(inventory, oldName, newName) {
  const oldCategory = normalizeText(oldName);
  const nextCategory = normalizeText(newName);
  if (!nextCategory) {
    return { ok: false, errors: ["Category name cannot be empty."] };
  }
  if (nextCategory === oldCategory) {
    return { ok: true, changed: false, inventory: [...(inventory || [])], affectedCount: 0 };
  }
  let affectedCount = 0;
  const nextInventory = (inventory || []).map((item) => {
    if (item.category !== oldCategory) return item;
    affectedCount++;
    return { ...item, category: nextCategory };
  });
  return {
    ok: true,
    changed: true,
    inventory: nextInventory,
    affectedCount,
    mergesExistingCategory: Boolean((inventory || []).find((item) =>
      item.category.toLowerCase() === nextCategory.toLowerCase() &&
      item.category !== oldCategory
    )),
    audit: {
      action: "RENAME_CATEGORY",
      details: `Renamed/Merged category from '${oldCategory}' to '${nextCategory}'. This affected all associated tests.`
    }
  };
}

function calculateDailyAndYearlyTestData(orders = [], appDate = new Date()) {
  const today = new Date(appDate).toISOString().split("T")[0];
  const currentYear = new Date(appDate).getFullYear();
  const dailyTests = {};
  const yearlyTests = {};
  let dailyRevenue = 0;
  let yearlyRevenue = 0;

  (orders || []).forEach((order) => {
    const orderDate = new Date(order.date).toISOString().split("T")[0];
    const orderYear = new Date(order.date).getFullYear();
    (order.services || []).forEach((service) => {
      const testName = service && typeof service === "object" ? (service.name || "Unknown") : "Unknown";
      const price = service && typeof service === "object" ? (service.price || 0) : 0;
      if (orderDate === today) {
        dailyTests[testName] = (dailyTests[testName] || 0) + 1;
        dailyRevenue += price;
      }
      if (orderYear === currentYear) {
        yearlyTests[testName] = (yearlyTests[testName] || 0) + 1;
        yearlyRevenue += price;
      }
    });
  });

  function mostDone(testMap) {
    const entries = Object.entries(testMap);
    if (entries.length === 0) return { name: "No tests", count: 0 };
    const sorted = entries.sort((a, b) => b[1] - a[1]);
    return { name: sorted[0][0], count: sorted[0][1] };
  }

  return {
    mostDoneToday: mostDone(dailyTests),
    mostDoneYearly: mostDone(yearlyTests),
    dailyRevenue,
    yearlyRevenue
  };
}

function calculateInventoryStats(inventory = [], orders = [], appDate = new Date()) {
  let totalTestsOrdered = 0;
  let totalTestRevenue = 0;
  (orders || []).forEach((order) => {
    (order.services || []).forEach((service) => {
      totalTestsOrdered++;
      totalTestRevenue += service && typeof service === "object" ? (service.price || 0) : 0;
    });
  });
  return {
    totalTests: (inventory || []).length,
    totalCategories: getInventoryCategories(inventory).length,
    totalTestsOrdered,
    totalTestRevenue,
    ...calculateDailyAndYearlyTestData(orders, appDate)
  };
}

function toBillingService(item) {
  const normalized = normalizeInventoryItem(item);
  return {
    id: normalized.id,
    name: normalized.name,
    category: normalized.category,
    price: normalized.price ?? 0,
    originalPrice: normalized.price ?? 0,
    overridePrice: null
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
  INVENTORY_PAGE_SIZE,
  addRowNumbers,
  appendAuditLog,
  calculateDailyAndYearlyTestData,
  calculateInventoryStats,
  canEditInventory,
  createInventoryItem,
  deleteInventoryItem,
  filterInventory,
  findDuplicateInventoryItem,
  formatCurrency,
  getInventoryCategories,
  groupInventoryByCategory,
  normalizeInventoryItem,
  paginateRows,
  renameCategory,
  searchInventory,
  sortInventory,
  toBillingService,
  updateInventoryItem,
  validateInventoryItem
};
