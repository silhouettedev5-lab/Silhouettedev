"use strict";

const {
  buildOrderFromBilling,
  ensureBillingDataShape,
  formatCurrency,
  generatePatientUUID,
  prepareBillingSubmission,
  removeDraftByPid,
  saveDraftToList
} = require("../billing/billingLogic");
const { CLINICAL_REFERRAL_SOURCES, DEFAULT_SPECIALISTS } = require("./clinicalConfig");

const REPORT_PAGE_SIZE = 10;

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function dateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function monthKey(value) {
  return dateKey(value).slice(0, 7);
}

function displayDate(value) {
  const key = dateKey(value);
  return key || "-";
}

function slugify(value, fallback = "item") {
  const slug = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || fallback;
}

function uniqueId(base, existingIds = []) {
  const normalized = slugify(base);
  const used = new Set((existingIds || []).map((id) => String(id)));
  if (!used.has(normalized)) return normalized;
  let index = 2;
  while (used.has(`${normalized}-${index}`)) index += 1;
  return `${normalized}-${index}`;
}

function mergeSpecialists(stored = [], deletedSpecialistIds = []) {
  const deleted = new Set((deletedSpecialistIds || []).map((id) => String(id)));
  const byId = new Map();
  DEFAULT_SPECIALISTS.forEach((specialist) => {
    if (!deleted.has(specialist.id)) byId.set(specialist.id, cloneJson(specialist));
  });
  (stored || []).forEach((specialist) => {
    if (!specialist || !specialist.id) return;
    if (deleted.has(specialist.id)) return;
    const base = byId.get(specialist.id) || {};
    byId.set(specialist.id, { ...base, ...cloneJson(specialist) });
  });
  return Array.from(byId.values());
}

function normalizeService(service = {}, specialistId = "specialist", existingIds = []) {
  const name = String(service.name || "").trim();
  const price = Math.max(0, toNumber(service.price));
  const id = service.id || uniqueId(`${specialistId}-${name || "service"}`, existingIds);
  return {
    id,
    name: name || "New Service",
    category: service.category || "Clinical Services",
    price
  };
}

function ensureClinicalDataShape(data = {}) {
  const deletedSpecialistIds = Array.isArray(data.deletedSpecialistIds) ? data.deletedSpecialistIds.map((id) => String(id)) : [];
  return {
    specialists: mergeSpecialists(data.specialists, deletedSpecialistIds),
    deletedSpecialistIds,
    records: Array.isArray(data.records) ? data.records : [],
    drafts: Array.isArray(data.drafts) ? data.drafts : [],
    companyProfile: data.companyProfile || {},
    moduleData: true,
    moduleName: "clinical-services",
    moduleKeys: ["clinicalServices", "companyProfile"]
  };
}

function deleteClinicalSpecialist(data = {}, specialistId) {
  const shaped = ensureClinicalDataShape(data);
  const id = String(specialistId || "");
  const removed = shaped.specialists.find((specialist) => specialist.id === id) || null;
  if (!removed) return { ok: false, error: "Specialist was not found.", data: shaped };
  const deletedSpecialistIds = Array.from(new Set([...(shaped.deletedSpecialistIds || []), id]));
  return {
    ok: true,
    specialist: removed,
    data: {
      ...shaped,
      specialists: shaped.specialists.filter((specialist) => specialist.id !== id),
      records: shaped.records.filter((record) => record.specialistId !== id),
      drafts: shaped.drafts.filter((draft) => draft.specialistId !== id),
      deletedSpecialistIds
    }
  };
}

function createClinicalSpecialist(data = {}, input = {}) {
  const shaped = ensureClinicalDataShape(data);
  const name = String(input.name || "").trim();
  if (!name) return { ok: false, error: "Specialist name is required.", data: shaped };
  const id = input.id || uniqueId(name, shaped.specialists.map((specialist) => specialist.id));
  const specialist = {
    id,
    name,
    status: input.status || "Active",
    services: (Array.isArray(input.services) ? input.services : []).map((service, index, services) =>
      normalizeService(service, id, services.slice(0, index).map((item) => item.id))
    ),
    commissionRules: input.commissionRules && typeof input.commissionRules === "object" ? input.commissionRules : {}
  };
  return {
    ok: true,
    specialist,
    data: {
      ...shaped,
      specialists: [...shaped.specialists, specialist]
    }
  };
}

function updateClinicalSpecialist(data = {}, specialistId, patch = {}) {
  const shaped = ensureClinicalDataShape(data);
  let updated = null;
  const specialists = shaped.specialists.map((specialist) => {
    if (specialist.id !== specialistId) return specialist;
    updated = {
      ...specialist,
      ...patch,
      id: specialist.id,
      services: Array.isArray(patch.services) ? patch.services : specialist.services,
      commissionRules: patch.commissionRules || specialist.commissionRules || {}
    };
    return updated;
  });
  return { ok: Boolean(updated), specialist: updated, data: { ...shaped, specialists } };
}

function addSpecialistService(data = {}, specialistId, serviceInput = {}) {
  const shaped = ensureClinicalDataShape(data);
  let added = null;
  const specialists = shaped.specialists.map((specialist) => {
    if (specialist.id !== specialistId) return specialist;
    const services = Array.isArray(specialist.services) ? specialist.services : [];
    const service = normalizeService(serviceInput, specialist.id, services.map((item) => item.id));
    added = service;
    return {
      ...specialist,
      services: [...services, service],
      commissionRules: {
        ...(specialist.commissionRules || {}),
        [service.name]: (specialist.commissionRules || {})[service.name] || {
          default: { doctorCommission: 0, companyProfit: service.price }
        }
      }
    };
  });
  return { ok: Boolean(added), service: added, data: { ...shaped, specialists } };
}

function updateSpecialistService(data = {}, specialistId, serviceId, patch = {}) {
  const shaped = ensureClinicalDataShape(data);
  let updated = null;
  const specialists = shaped.specialists.map((specialist) => {
    if (specialist.id !== specialistId) return specialist;
    const services = Array.isArray(specialist.services) ? specialist.services : [];
    const existing = services.find((service) => String(service.id) === String(serviceId));
    if (!existing) return specialist;
    const nextService = normalizeService({ ...existing, ...patch, id: existing.id }, specialist.id, services.map((service) => service.id).filter((id) => id !== existing.id));
    updated = nextService;
    const nextRules = { ...(specialist.commissionRules || {}) };
    if (existing.name !== nextService.name && nextRules[existing.name]) {
      nextRules[nextService.name] = nextRules[nextService.name] || nextRules[existing.name];
      delete nextRules[existing.name];
    }
    if (!nextRules[nextService.name]) {
      nextRules[nextService.name] = { default: { doctorCommission: 0, companyProfit: nextService.price } };
    }
    return {
      ...specialist,
      services: services.map((service) => String(service.id) === String(serviceId) ? nextService : service),
      commissionRules: nextRules
    };
  });
  return { ok: Boolean(updated), service: updated, data: { ...shaped, specialists } };
}

function deleteSpecialistService(data = {}, specialistId, serviceId) {
  const shaped = ensureClinicalDataShape(data);
  let removed = null;
  const specialists = shaped.specialists.map((specialist) => {
    if (specialist.id !== specialistId) return specialist;
    const services = Array.isArray(specialist.services) ? specialist.services : [];
    removed = services.find((service) => String(service.id) === String(serviceId)) || null;
    if (!removed) return specialist;
    const nextRules = { ...(specialist.commissionRules || {}) };
    delete nextRules[removed.name];
    return {
      ...specialist,
      services: services.filter((service) => String(service.id) !== String(serviceId)),
      commissionRules: nextRules
    };
  });
  return { ok: Boolean(removed), service: removed, data: { ...shaped, specialists } };
}

function getSpecialist(data, specialistId) {
  const shaped = ensureClinicalDataShape(data);
  return shaped.specialists.find((specialist) => specialist.id === specialistId) || shaped.specialists[0] || null;
}

function getSpecialistRecords(data, specialistId) {
  const shaped = ensureClinicalDataShape(data);
  return shaped.records.filter((record) => record.specialistId === specialistId);
}

function getSpecialistDrafts(data, specialistId) {
  const shaped = ensureClinicalDataShape(data);
  return shaped.drafts.filter((draft) => draft.specialistId === specialistId);
}

function referralLabel(source) {
  return source === CLINICAL_REFERRAL_SOURCES.COMPANY ? "Referred by Company" : "Referred by Dr. Ngabae";
}

function commissionForService(specialist, service, referralSource) {
  const name = service && service.name;
  const price = service && service.overridePrice != null ? toNumber(service.overridePrice) : toNumber(service && service.price);
  const rules = (specialist && specialist.commissionRules && specialist.commissionRules[name]) || {};
  const rule = rules.default || rules[referralSource] || { doctorCommission: 0, companyProfit: price };
  const doctorCommission = Math.min(price, toNumber(rule.doctorCommission));
  return {
    service: name || "Service",
    servicePrice: price,
    doctorCommission,
    companyProfit: Math.max(0, price - doctorCommission)
  };
}

function calculateClinicalCommission(specialist, services = [], referralSource) {
  const lines = (services || []).map((service) => commissionForService(specialist, service, referralSource));
  return {
    lines,
    doctorCommission: lines.reduce((sum, line) => sum + line.doctorCommission, 0),
    companyProfit: lines.reduce((sum, line) => sum + line.companyProfit, 0)
  };
}

function generateReceiptNumber(records = [], now = new Date()) {
  const day = dateKey(now).replaceAll("-", "");
  const count = (records || []).filter((record) => String(record.receiptNumber || "").includes(day)).length + 1;
  return `CS-${day}-${String(count).padStart(4, "0")}`;
}

function buildClinicalOrderFromBilling({ billingData, specialist, records = [], now = new Date() }) {
  const shaped = ensureBillingDataShape(billingData);
  const referralSource = shaped.referralSource || CLINICAL_REFERRAL_SOURCES.DOCTOR;
  const commission = calculateClinicalCommission(specialist, shaped.selectedServices, referralSource);
  const order = buildOrderFromBilling({
    billingData: {
      ...shaped,
      referredBy: referralLabel(referralSource),
      referringHospital: "Clinical Services"
    },
    inventory: specialist.services || [],
    prList: [],
    id: generatePatientUUID(),
    now
  });
  return {
    ...order,
    module: "clinical-services",
    specialistId: specialist.id,
    specialistName: specialist.name,
    referralSource,
    referralSourceLabel: referralLabel(referralSource),
    commissionLines: commission.lines,
    doctorCommission: commission.doctorCommission,
    companyProfit: commission.companyProfit,
    receiptNumber: generateReceiptNumber(records, now)
  };
}

function prepareClinicalSubmission({ billingData, records = [], duplicateOverrideConfirmed = false }) {
  return prepareBillingSubmission({
    billingData,
    orders: records,
    prList: [],
    duplicateOverrideConfirmed
  });
}

function appendClinicalRecordAndRemoveDraft(data, order) {
  const shaped = ensureClinicalDataShape(data);
  return {
    ...shaped,
    records: [...shaped.records, order],
    drafts: shaped.drafts.filter((draft) => !(draft.specialistId === order.specialistId && draft.pid === order.pid))
  };
}

function saveClinicalDraftToList(drafts, specialistId, billingData, billingStep, now = new Date()) {
  const result = saveDraftToList(getSpecialistDrafts({ drafts }, specialistId), billingData, billingStep, now);
  if (!result.saved) return { drafts: drafts || [], saved: false };
  const draft = {
    ...result.draft,
    id: `${specialistId}-${result.draft.pid || generatePatientUUID()}`,
    specialistId
  };
  const others = (drafts || []).filter((item) => !(item.specialistId === specialistId && item.pid === draft.pid));
  return { drafts: [...others, draft], draft, saved: true };
}

function removeClinicalDraftByPid(drafts, specialistId, pid) {
  return (drafts || []).filter((draft) => draft.specialistId !== specialistId || draft.pid !== pid);
}

function summarizeRecords(records = [], appDate = new Date()) {
  const today = dateKey(appDate);
  const month = monthKey(appDate);
  const sameToday = records.filter((record) => dateKey(record.date) === today);
  const sameMonth = records.filter((record) => monthKey(record.date) === month);
  const sum = (rows, key) => rows.reduce((total, row) => total + toNumber(row[key]), 0);
  return {
    todaysPatients: sameToday.length,
    todaysRevenue: sum(sameToday, "total"),
    todaysCommission: sum(sameToday, "doctorCommission"),
    todaysCompanyProfit: sum(sameToday, "companyProfit"),
    monthlyPatients: sameMonth.length,
    monthlyRevenue: sum(sameMonth, "total"),
    monthlyCommission: sum(sameMonth, "doctorCommission"),
    monthlyCompanyProfit: sum(sameMonth, "companyProfit")
  };
}

function groupBy(records, keyFn, valueFn = (record) => toNumber(record.total)) {
  const map = new Map();
  (records || []).forEach((record) => {
    const key = keyFn(record) || "Unknown";
    map.set(key, (map.get(key) || 0) + valueFn(record));
  });
  return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
}

function buildTrend(records = [], keyFn, count = 12) {
  return groupBy(records, keyFn)
    .sort((a, b) => String(a.label).localeCompare(String(b.label)))
    .slice(-count)
    .map((row) => ({ ...row, display: formatCurrency(row.value) }));
}

function buildClinicalAnalytics(records = [], appDate = new Date()) {
  const summary = summarizeRecords(records, appDate);
  const serviceCounts = { Consultation: 0, Echo: 0, ECG: 0 };
  (records || []).forEach((record) => {
    (record.services || []).forEach((service) => {
      if (Object.prototype.hasOwnProperty.call(serviceCounts, service.name)) serviceCounts[service.name] += 1;
    });
  });
  return {
    ...summary,
    consultationCount: serviceCounts.Consultation,
    echoCount: serviceCounts.Echo,
    ecgCount: serviceCounts.ECG,
    paymentSummary: groupBy(records, (record) => record.paymentMethod || "cash"),
    referralSummary: groupBy(records, (record) => record.referralSourceLabel || referralLabel(record.referralSource)),
    serviceBreakdown: groupBy(records.flatMap((record) => record.services || []), (service) => service.name, (service) => toNumber(service.price)),
    revenueTrend: buildTrend(records, (record) => dateKey(record.date), 14),
    monthlyTrend: buildTrend(records, (record) => monthKey(record.date), 12)
  };
}

function filterClinicalReportRows(records = [], filters = {}) {
  const search = String(filters.search || "").trim().toLowerCase();
  return (records || []).filter((record) => {
    const key = dateKey(record.date);
    if (filters.month && filters.month !== "all" && key.slice(5, 7) !== filters.month) return false;
    if (filters.year && filters.year !== "all" && key.slice(0, 4) !== filters.year) return false;
    if (filters.startDate && key < filters.startDate) return false;
    if (filters.endDate && key > filters.endDate) return false;
    if (!search) return true;
    return [
      record.patientName,
      record.pid,
      record.receiptNumber,
      record.paymentMethod,
      record.referralSourceLabel,
      record.staffName,
      ...(record.services || []).map((service) => service.name)
    ].some((value) => String(value || "").toLowerCase().includes(search));
  });
}

function paginateRows(rows = [], page = 1, pageSize = REPORT_PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(Math.max(1, Number(page) || 1), totalPages);
  return {
    page: currentPage,
    pageSize,
    totalPages,
    total: rows.length,
    rows: rows.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  };
}

function clinicalReportRows(records = []) {
  return (records || []).flatMap((record) => {
    const lines = record.commissionLines && record.commissionLines.length
      ? record.commissionLines
      : (record.services || []).map((service) => ({
        service: service.name,
        servicePrice: service.price,
        doctorCommission: record.doctorCommission,
        companyProfit: record.companyProfit
      }));
    return lines.map((line, index) => ({
      id: `${record.id}-${index}`,
      patientName: record.patientName || "",
      service: line.service || ((record.services || [])[index] || {}).name || "",
      date: displayDate(record.date),
      paymentMethod: record.paymentMethod || "",
      referralSource: record.referralSourceLabel || referralLabel(record.referralSource),
      servicePrice: toNumber(line.servicePrice),
      doctorCommission: toNumber(line.doctorCommission),
      companyProfit: toNumber(line.companyProfit),
      staffName: record.staffName || "",
      receiptNumber: record.receiptNumber || ""
    }));
  });
}

function buildClinicalReportCsv(rows = []) {
  const headers = ["Patient Name", "Service", "Date", "Payment Method", "Referral Source", "Service Price", "Doctor Commission", "Company Profit", "Staff Who Registered Patient", "Receipt Number"];
  const escape = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  return [headers.join(","), ...rows.map((row) => [
    row.patientName,
    row.service,
    row.date,
    row.paymentMethod,
    row.referralSource,
    row.servicePrice,
    row.doctorCommission,
    row.companyProfit,
    row.staffName,
    row.receiptNumber
  ].map(escape).join(","))].join("\n");
}

function buildClinicalReportHtml({ title, rows = [], specialistName = "Clinical Services", companyProfile = {} }) {
  const bodyRows = rows.map((row) => `<tr><td>${row.patientName}</td><td>${row.service}</td><td>${row.date}</td><td>${row.paymentMethod}</td><td>${row.referralSource}</td><td>${formatCurrency(row.servicePrice)}</td><td>${formatCurrency(row.doctorCommission)}</td><td>${formatCurrency(row.companyProfit)}</td><td>${row.staffName}</td><td>${row.receiptNumber}</td></tr>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#111827}h1{margin:0 0 4px}p{margin:0 0 18px;color:#4b5563}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #d1d5db;padding:8px;text-align:left}th{background:#f3f4f6}</style></head><body><h1>${title}</h1><p>${companyProfile.name || "Silhouette Diagnostic Consultants"} | ${specialistName}</p><table><thead><tr><th>Patient Name</th><th>Service</th><th>Date</th><th>Payment Method</th><th>Referral Source</th><th>Service Price</th><th>Doctor Commission</th><th>Company Profit</th><th>Staff</th><th>Receipt Number</th></tr></thead><tbody>${bodyRows || '<tr><td colspan="10">No records found.</td></tr>'}</tbody></table></body></html>`;
}

module.exports = {
  REPORT_PAGE_SIZE,
  addSpecialistService,
  appendClinicalRecordAndRemoveDraft,
  buildClinicalAnalytics,
  buildClinicalOrderFromBilling,
  buildClinicalReportCsv,
  buildClinicalReportHtml,
  calculateClinicalCommission,
  clinicalReportRows,
  createClinicalSpecialist,
  deleteClinicalSpecialist,
  deleteSpecialistService,
  ensureClinicalDataShape,
  filterClinicalReportRows,
  formatCurrency,
  getSpecialist,
  getSpecialistDrafts,
  getSpecialistRecords,
  paginateRows,
  prepareClinicalSubmission,
  referralLabel,
  removeClinicalDraftByPid,
  saveClinicalDraftToList,
  updateClinicalSpecialist,
  updateSpecialistService
};
