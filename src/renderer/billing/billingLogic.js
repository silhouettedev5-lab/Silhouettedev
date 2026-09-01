"use strict";

const DEFAULT_SPLIT_PAYMENTS = Object.freeze({ cash: 0, pos: 0, transfer: 0 });

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function toNumber(value, fallback = 0) {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formatCurrency(amount) {
  const number = Number(amount || 0);
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2
  }).format(number);
}

function createDefaultBillingData(currentUser = null) {
  return {
    patientName: "",
    pid: "",
    contact: "",
    referredBy: "",
    referringHospital: "",
    staffName: currentUser ? currentUser.fullName : "",
    selectedServices: [],
    discount: 0,
    total: 0,
    paymentMethod: "cash",
    amountPaid: 0,
    balance: 0,
    paymentStatus: "full",
    splitPayments: { ...DEFAULT_SPLIT_PAYMENTS }
  };
}

function ensureBillingDataShape(data = {}, currentUser = null) {
  const shaped = { ...createDefaultBillingData(currentUser), ...(data || {}) };
  shaped.selectedServices = Array.isArray(shaped.selectedServices) ? shaped.selectedServices : [];
  shaped.splitPayments = { ...DEFAULT_SPLIT_PAYMENTS, ...(shaped.splitPayments || {}) };
  shaped.discount = toNumber(shaped.discount);
  shaped.amountPaid = toNumber(shaped.amountPaid);
  shaped.balance = toNumber(shaped.balance);
  shaped.total = toNumber(shaped.total);
  return shaped;
}

function calculateDiscount(total, discountAmount) {
  return Math.max(0, Math.min(toNumber(total), toNumber(discountAmount)));
}

function getServicePrice(service) {
  return service && service.overridePrice != null ? toNumber(service.overridePrice) : toNumber(service && service.price);
}

function calculateBillingTotals(selectedServices = [], discountAmount = 0) {
  const subtotal = (selectedServices || []).reduce((sum, service) => sum + getServicePrice(service), 0);
  const discount = calculateDiscount(subtotal, discountAmount);
  return {
    subtotal,
    discount,
    total: subtotal - discount
  };
}

function addServiceById(selectedServices, inventory, id) {
  if (!id) return selectedServices || [];
  const existing = selectedServices || [];
  if (existing.find((service) => String(service.id) === String(id))) return existing;
  const service = (inventory || []).find((item) => String(item.id) === String(id));
  if (!service) return existing;
  return [
    ...existing,
    {
      id: service.id,
      name: service.name,
      category: service.category,
      price: service.price ?? 0,
      originalPrice: service.price ?? 0,
      overridePrice: null
    }
  ];
}

function removeServiceById(selectedServices, id) {
  return (selectedServices || []).filter((service) => String(service.id) !== String(id));
}

function setVipOverride(selectedServices, id, value) {
  const parsed = parseFloat(value);
  return (selectedServices || []).map((service) => {
    const serviceIdentity = service && service.id !== undefined && service.id !== null ? service.id : service && service.name;
    if (String(serviceIdentity) !== String(id)) return service;
    return {
      ...service,
      overridePrice: !Number.isNaN(parsed) && parsed >= 0 ? parsed : null
    };
  });
}

function searchServices(inventory, query, options = {}) {
  const q = (query || "").trim().toLowerCase();
  const items = inventory || [];

  if (options.expandCategory && q) {
    const category = Object.keys(items.reduce((acc, service) => {
      acc[service.category] = true;
      return acc;
    }, {})).find((name) => (name || "").toLowerCase().includes(q));
    if (category) return items.filter((service) => service.category === category);
  }

  if (!q) {
    return [...new Set(items.map((service) => service.category))].filter(Boolean).map((category) => ({ category }));
  }

  return items.filter((service) =>
    String(service.name || "").toLowerCase().includes(q) ||
    String(service.category || "").toLowerCase().includes(q)
  );
}

function searchPrContacts(prList, query) {
  const q = (query || "").toLowerCase().trim();
  const matches = (prList || []).filter((pr) => String(pr.name || "").toLowerCase().includes(q));
  return {
    matches,
    showAddNew: Boolean(q && matches.length === 0)
  };
}

function resolvePrSelection(prList, billingData, name, phone = "") {
  const current = ensureBillingDataShape(billingData);
  const hospital = (current.referringHospital || "").trim();
  const existing = (prList || []).find((pr) => pr.name === name);

  if (existing) {
    return {
      prList,
      billingData: {
        ...current,
        referredBy: name,
        referringHospital: hospital || existing.hospital || current.referringHospital || ""
      },
      auditAction: hospital ? "ASSIGN_PR_HOSPITAL" : existing.hospital ? "AUTO_FILL_PR_HOSPITAL" : null
    };
  }

  const newId = prList && prList.length > 0 ? Math.max(...prList.map((pr) => Number(pr.id) || 0)) + 1 : 1;
  const newPr = { id: newId, name, phone: phone || "N/A", hospital };
  return {
    prList: [...(prList || []), newPr],
    billingData: {
      ...current,
      referredBy: name,
      referringHospital: hospital || current.referringHospital || ""
    },
    auditAction: "CREATE_PR",
    createdPr: newPr
  };
}

function selectPaymentStatusState(billingData, status) {
  return { ...ensureBillingDataShape(billingData), paymentStatus: status };
}

function selectPaymentMethodState(billingData, method) {
  const shaped = ensureBillingDataShape(billingData);
  const next = {
    ...shaped,
    paymentMethod: method,
    splitPayments: method !== "split" ? { ...DEFAULT_SPLIT_PAYMENTS } : { ...shaped.splitPayments }
  };
  if (next.paymentStatus === "full") next.amountPaid = next.total;
  return next;
}

function updateInstallmentPaymentState(billingData, amount) {
  const shaped = ensureBillingDataShape(billingData);
  const amountPaid = toNumber(amount);
  return {
    ...shaped,
    amountPaid,
    balance: Math.max(0, shaped.total - amountPaid)
  };
}

function updateSplitPaymentState(billingData, method, value) {
  const shaped = ensureBillingDataShape(billingData);
  const splitPayments = {
    ...shaped.splitPayments,
    [method]: toNumber(value)
  };
  const totalPaid = Object.values(splitPayments).reduce((sum, payment) => sum + toNumber(payment), 0);
  return {
    ...shaped,
    splitPayments,
    amountPaid: totalPaid,
    balance: shaped.paymentStatus === "installment" ? Math.max(0, shaped.total - totalPaid) : shaped.balance
  };
}

function getPartialSplitWarning(billingData) {
  const shaped = ensureBillingDataShape(billingData);
  if (shaped.paymentMethod !== "split") return null;
  const totalSplitPaid = Object.values(shaped.splitPayments).reduce((sum, value) => sum + toNumber(value), 0);
  if (!(totalSplitPaid > 0 && totalSplitPaid < shaped.total)) return null;
  const splitDesc = Object.entries(shaped.splitPayments)
    .filter(([, value]) => toNumber(value) > 0)
    .map(([key, value]) => `${key}: ${formatCurrency(value)}`)
    .join(", ");
  return {
    totalSplitPaid,
    remainingBalance: shaped.total - totalSplitPaid,
    message: `Split payment total (${splitDesc}) is less than the full amount.\n\nFull Amount: ${formatCurrency(shaped.total)}\nSplit Payment: ${formatCurrency(totalSplitPaid)}\nRemaining Balance: ${formatCurrency(shaped.total - totalSplitPaid)}\n\nThis will be recorded as an Installment payment with a balance due.`
  };
}

function getDateString(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString();
}

function findSimilarPatientToday(newData, orders, todayString = getDateString(new Date())) {
  const data = newData || {};
  const patientName = String(data.patientName || "").trim().toLowerCase();
  const pid = String(data.pid || "").trim();
  const phone = String(data.contact || data.phone || "").trim();
  return (orders || []).filter((order) => {
    if (getDateString(order.date) !== todayString) return false;
    const sameName = patientName && String(order.patientName || "").trim().toLowerCase() === patientName;
    const samePid = pid && String(order.pid || "").trim() === pid;
    const samePhone = phone && String(order.contact || order.phone || "").trim() === phone;
    return Boolean(sameName || samePid || samePhone);
  });
}

function saveDraftToList(drafts, billingData, billingStep, now = new Date()) {
  const shaped = ensureBillingDataShape(billingData);
  if (!shaped.patientName) return { drafts: drafts || [], saved: false };
  const nextDraft = {
    ...cloneJson(shaped),
    lastSaved: now,
    billingStep
  };
  const nextDrafts = [...(drafts || [])];
  const index = nextDrafts.findIndex((draft) => draft.pid === shaped.pid);
  if (index > -1) nextDrafts[index] = nextDraft;
  else nextDrafts.push(nextDraft);
  return { drafts: nextDrafts, draft: nextDraft, saved: true };
}

function removeDraftByPid(drafts, pid) {
  return (drafts || []).filter((draft) => draft.pid !== pid);
}

function hasUnsavedBilling(billingData, billingStep = 1) {
  const shaped = ensureBillingDataShape(billingData);
  return Boolean(
    shaped.patientName ||
    (shaped.selectedServices && shaped.selectedServices.length > 0) ||
    shaped.discount > 0 ||
    shaped.amountPaid > 0 ||
    Object.values(shaped.splitPayments || {}).some((value) => toNumber(value) > 0) ||
    billingStep > 1
  );
}

function generatePID(random = Math.random) {
  return `P${Math.floor(1000 + random() * 9000).toString().padStart(4, "0")}`;
}

function generatePatientUUID(cryptoLike = globalThis.crypto) {
  if (cryptoLike && typeof cryptoLike.randomUUID === "function") return cryptoLike.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.random() * 16 | 0;
    const value = char === "x" ? random : (random & 0x3 | 0x8);
    return value.toString(16);
  });
}

function validateBillingForSubmit(billingData) {
  const shaped = ensureBillingDataShape(billingData);
  if (shaped.selectedServices.length === 0) {
    return { ok: false, type: "warning", message: "Please select at least one service" };
  }
  if (shaped.paymentStatus === "installment" && shaped.amountPaid <= 0) {
    return { ok: false, type: "warning", message: "For installment payments, please enter the amount paid." };
  }
  return { ok: true };
}

function getPaymentDescription(billingData) {
  const shaped = ensureBillingDataShape(billingData);
  if ((shaped.paymentMethod || "").toLowerCase() === "split") {
    const parts = Object.entries(shaped.splitPayments || {})
      .filter(([, value]) => toNumber(value) > 0)
      .map(([key, value]) => `${key.toUpperCase()}: ${formatCurrency(value)}`);
    return parts.length ? `Split (${parts.join(", ")})` : "Split";
  }
  const method = shaped.paymentMethod || "cash";
  return method.charAt(0).toUpperCase() + method.slice(1);
}

function buildBillingConfirmationMessage(billingData) {
  const shaped = ensureBillingDataShape(billingData);
  return `Complete billing for "${shaped.patientName}" with a total of ${formatCurrency(shaped.total)} (Payment: ${getPaymentDescription(shaped)})? Click Confirm to preview and print the receipt. You will be returned to the Billing form (Step 1) after printing.`;
}

function resolveReferredHospital(billingData, prList) {
  const shaped = ensureBillingDataShape(billingData);
  return (shaped.referringHospital && shaped.referringHospital.trim()) ||
    (((prList || []).find((pr) => pr.name === shaped.referredBy && pr.hospital && pr.hospital.trim()) || {}).hospital) ||
    "Not Specified";
}

function buildOrderFromBilling({ billingData, inventory = [], prList = [], id, now = new Date(), timeString }) {
  const shaped = ensureBillingDataShape(billingData);
  let finalPaymentStatus = shaped.paymentStatus;
  let finalAmountPaid = shaped.amountPaid;
  let finalBalance = shaped.balance;

  if (shaped.paymentMethod === "split") {
    const totalSplitPaid = Object.values(shaped.splitPayments).reduce((sum, value) => sum + toNumber(value), 0);
    if (totalSplitPaid > 0 && totalSplitPaid < shaped.total) {
      finalPaymentStatus = "installment";
      finalAmountPaid = totalSplitPaid;
      finalBalance = shaped.total - totalSplitPaid;
    }
  }

  const nonZeroSplitCount = Object.values(shaped.splitPayments).filter((value) => toNumber(value) > 0).length;

  return {
    id: id || generatePatientUUID(),
    patientName: shaped.patientName,
    pid: shaped.pid,
    contact: shaped.contact,
    discount: shaped.discount,
    services: shaped.selectedServices.map((service) => ({
      name: service.name,
      category: service.category || ((inventory.find((item) => item.name === service.name) || {}).category) || "",
      price: service.overridePrice != null ? service.overridePrice : service.price
    })),
    total: shaped.total,
    status: finalPaymentStatus === "full" ? "PAID" : "PENDING",
    referredBy: shaped.referredBy || "Not Specified",
    referredHospital: resolveReferredHospital(shaped, prList),
    date: now,
    time: timeString || now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    staffName: shaped.staffName,
    paymentMethod: nonZeroSplitCount > 1 ? "split" : shaped.paymentMethod,
    splitPayments: nonZeroSplitCount > 1 ? { ...shaped.splitPayments } : null,
    paymentStatus: finalPaymentStatus,
    amountPaid: finalPaymentStatus === "full" ? shaped.total : finalAmountPaid,
    balance: finalPaymentStatus === "full" ? 0 : finalBalance
  };
}

function prepareBillingSubmission({ billingData, orders = [], prList = [], duplicateOverrideConfirmed = false, todayString }) {
  const validation = validateBillingForSubmit(billingData);
  if (!validation.ok) return { ok: false, stage: "validation", validation };

  const partialSplitWarning = getPartialSplitWarning(billingData);
  const duplicateMatches = findSimilarPatientToday(billingData, orders, todayString);
  if (duplicateMatches.length > 0 && !duplicateOverrideConfirmed) {
    return {
      ok: false,
      stage: "duplicate-warning",
      duplicateWarning: {
        matches: duplicateMatches,
        attemptedAt: new Date().toISOString()
      },
      partialSplitWarning
    };
  }

  return {
    ok: true,
    partialSplitWarning,
    confirmationMessage: buildBillingConfirmationMessage(billingData),
    referredHospital: resolveReferredHospital(billingData, prList),
    requiresSaveBeforePrint: true
  };
}

function appendOrderAndRemoveDraft(data, order) {
  return {
    ...data,
    orders: [...(data.orders || []), order],
    drafts: removeDraftByPid(data.drafts || [], order.pid)
  };
}

module.exports = {
  DEFAULT_SPLIT_PAYMENTS,
  addServiceById,
  appendOrderAndRemoveDraft,
  buildBillingConfirmationMessage,
  buildOrderFromBilling,
  calculateBillingTotals,
  calculateDiscount,
  createDefaultBillingData,
  ensureBillingDataShape,
  findSimilarPatientToday,
  formatCurrency,
  generatePID,
  generatePatientUUID,
  getPartialSplitWarning,
  getPaymentDescription,
  hasUnsavedBilling,
  prepareBillingSubmission,
  removeDraftByPid,
  removeServiceById,
  resolvePrSelection,
  saveDraftToList,
  searchPrContacts,
  searchServices,
  selectPaymentMethodState,
  selectPaymentStatusState,
  setVipOverride,
  updateInstallmentPaymentState,
  updateSplitPaymentState,
  validateBillingForSubmit
};
