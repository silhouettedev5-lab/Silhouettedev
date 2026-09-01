"use strict";

const React = require("react");
const ReactDOM = require("react-dom");
const { Trash2, Users, Wallet, HandCoins, Building2, Stethoscope, Waves, Activity, RotateCw } = require("lucide-react");
const {
  BillingSuccessPopup,
  DuplicateWarning,
  PaymentStep,
  ReceiptPreview,
  ServiceSelectionStep,
  StepIndicator
} = require("../billing/ReactBillingModule");
const {
  calculateBillingTotals,
  createDefaultBillingData,
  ensureBillingDataShape,
  formatCurrency,
  generatePID,
  setVipOverride
} = require("../billing/billingLogic");
const { AssemblyLoader } = require("../shared/CardComponents");
const { buildReceiptHTML } = require("../billing/receiptTemplate");
const { getCachedCompanyLogo, loadCompanyLogo: loadCachedCompanyLogo } = require("../shared/companyLogoCache");
const { CLINICAL_COMMISSION_TYPES, CLINICAL_REFERRAL_SOURCES } = require("./clinicalConfig");
const {
  REPORT_PAGE_SIZE,
  addSpecialistService,
  appendClinicalRecordAndRemoveDraft,
  buildClinicalAnalytics,
  buildClinicalOrderFromBilling,
  buildClinicalReportCsv,
  buildClinicalReportHtml,
  calculateClinicalCommission,
  canDeleteClinicalBillingRecord,
  clinicalReportRows,
  createClinicalSpecialist,
  deleteClinicalSpecialist,
  deleteSpecialistService,
  ensureClinicalDataShape,
  filterClinicalReportRows,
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
} = require("./clinicalLogic");
const { deleteClinicalBillingRecord, loadClinicalServicesData, mutateClinicalServices } = require("./storageClient");

const h = React.createElement;
const WORKFLOW_PREFIX = "silhouette.clinicalServices.workflow";
const DEFAULT_SPLIT_PAYMENTS = Object.freeze({ cash: 0, pos: 0, transfer: 0 });

function renderPortal(node) {
  if (typeof document !== "undefined" && document.body) return ReactDOM.createPortal(node, document.body);
  return node;
}

function readWorkflowState(specialistId, currentUser) {
  if (typeof window === "undefined" || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(`${WORKFLOW_PREFIX}.${specialistId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      step: Math.max(1, Math.min(3, Number(parsed.step || 1))),
      vipMode: Boolean(parsed.vipMode),
      billingData: ensureBillingDataShape(parsed.billingData, currentUser)
    };
  } catch (error) {
    return null;
  }
}

function clearWorkflowState(specialistId) {
  if (typeof window !== "undefined" && window.sessionStorage) window.sessionStorage.removeItem(`${WORKFLOW_PREFIX}.${specialistId}`);
}

function downloadTextFile(name, content, type = "text/csv") {
  if (typeof window === "undefined" || !window.Blob || typeof document === "undefined") return;
  const blob = new Blob([content], { type });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.URL.revokeObjectURL(url);
}

function printReportHtml(html) {
  if (typeof window === "undefined" || !window.open) return;
  const printWindow = window.open("", "_blank");
  if (!printWindow) return;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

function Card({ label, value, subtext, icon, tone = "blue" }) {
  return h("div", { className: `module-stat-card sil-ui-clinical-kpi tone-${tone}` },
    h("div", { className: "sil-ui-clinical-kpi-top" },
      icon ? h("span", { className: "sil-ui-clinical-kpi-icon" }, h(icon, { size: 15, "aria-hidden": "true" })) : null,
      h("span", { className: "module-stat-label" }, label)
    ),
    h("div", { className: "module-stat-value" }, value),
    h("div", { className: "module-stat-subtext" }, subtext || " ")
  );
}

function ClinicalChart({ title, rows = [], valueLabel = "Value" }) {
  const max = Math.max(...rows.map((row) => Number(row.value || 0)), 1);
  return h("article", { className: "analysis-chart-card clinical-chart-card" },
    h("div", { className: "chart-card-header" }, h("div", null, h("span", null, "Live Data"), h("h3", null, title))),
    rows.length === 0 ? h("div", { className: "module-empty" }, "No chart data available.") :
      h("div", { className: "analysis-bars horizontal" }, rows.slice(0, 10).map((row) => h("div", { key: row.label, className: "analysis-bar-row" },
        h("span", null, row.label),
        h("div", { className: "analysis-bar-track" },
          h("div", { className: "analysis-bar-fill", style: { width: `${Math.max(4, (Number(row.value || 0) / max) * 100)}%` }, title: `${row.label}: ${row.display || row.value}` })
        ),
        h("small", null, row.display || `${valueLabel}: ${row.value}`)
      )))
  );
}

function SpecialistFormModal({ onSave, onClose }) {
  const [form, setForm] = React.useState({ name: "", status: "Active" });
  const [error, setError] = React.useState("");

  async function submit(event) {
    event.preventDefault();
    const result = await onSave(form);
    if (result && result.ok === false) {
      setError(result.error || "Unable to save specialist.");
      return;
    }
    onClose();
  }

  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal clinical-config-overlay sil-ui-modal-overlay", onClick: onClose },
    h("form", { className: "modal-content module-modal dashboard-stat-modal clinical-config-modal", onClick: (event) => event.stopPropagation(), onSubmit: submit },
      h("div", { className: "dashboard-modal-header" },
        h("div", null, h("h3", null, "Add Specialist"), h("p", { className: "module-muted" }, "Create a specialist with independent services, billing, analytics, and reports.")),
        h("button", { type: "button", className: "sil-ui-modal-close", onClick: onClose, "aria-label": "Close" }, "×")
      ),
      error ? h("div", { className: "module-error" }, error) : null,
      h("div", { className: "module-form-grid" },
        h("label", null, "Specialist Name", h("input", { value: form.name, onChange: (event) => setForm({ ...form, name: event.target.value }), placeholder: "e.g. Dr. Smith", autoFocus: true })),
        h("label", null, "Status", h("select", { value: form.status, onChange: (event) => setForm({ ...form, status: event.target.value }) },
          h("option", { value: "Active" }, "Active"),
          h("option", { value: "Inactive" }, "Inactive")
        ))
      ),
      h("div", { className: "modal-footer-actions" },
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Cancel"),
        h("button", { type: "submit", className: "react-primary-button" }, "Add Specialist")
      )
    )
  ));
}

function SpecialistManagement({ data, specialists, onOpen, onCommit }) {
  const [modalOpen, setModalOpen] = React.useState(false);

  async function saveSpecialist(form) {
    const result = createClinicalSpecialist(data, form);
    if (result.ok) {
      const committed = await onCommit('create-specialist', { specialist: result.specialist }, result.data);
      if (!committed.success) return { ok: false, error: committed.error };
    }
    return result;
  }

  async function deleteSpecialist(specialist) {
    const recordCount = (data.records || []).filter((record) => record.specialistId === specialist.id).length;
    const draftCount = (data.drafts || []).filter((draft) => draft.specialistId === specialist.id).length;
    const confirmed = typeof window === "undefined"
      ? true
      : window.confirm(`Delete ${specialist.name}? This will remove this specialist, ${recordCount} clinical record${recordCount === 1 ? "" : "s"}, and ${draftCount} draft${draftCount === 1 ? "" : "s"} from Clinical Services.`);
    if (!confirmed) return;
    const result = deleteClinicalSpecialist(data, specialist.id);
    if (result.ok) await onCommit('delete-specialist', { id: specialist.id, specialist: { id: specialist.id } }, result.data);
  }

  return h("section", { className: "react-module clinical-services-module" },
    h("div", { className: "module-title-row" },
      h("div", null, h("h2", null, "Clinical Services"), h("p", { className: "module-muted" }, "Specialist management and independent clinical billing.")),
      h("div", { className: "module-actions" },
        h("button", { type: "button", className: "react-primary-button", onClick: () => setModalOpen(true) }, "Add Specialist")
      )
    ),
    h("section", { className: "module-panel" },
      h("div", { className: "module-header-row" },
        h("div", null, h("h3", null, "Specialists"), h("p", { className: "module-muted" }, "Each specialist has separate services, records, analytics, and reports.")),
        h("span", { className: "analysis-report-badge" }, `${specialists.length} configured`)
      ),
      h("div", { className: "module-stat-grid" },
        specialists.map((specialist) => h("article", {
          key: specialist.id,
          className: "module-stat-card clinical-specialist-card"
        },
          h("span", { className: `clinical-specialist-status ${(specialist.status || "Active").toLowerCase() === "active" ? "active" : "inactive"}` }, specialist.status || "Active"),
          h("div", { className: "module-stat-value" }, specialist.name),
          h("div", { className: "module-stat-subtext" }, `${(specialist.services || []).length} services configured`),
          h("div", { className: "module-actions clinical-specialist-actions" },
            h("button", { type: "button", className: "react-primary-button", onClick: () => onOpen(specialist.id) }, "Open Workspace"),
            h("button", { type: "button", className: "react-secondary-button danger", onClick: () => deleteSpecialist(specialist) }, "Delete")
          )
        ))
      ),
      specialists.length === 0 ? h("div", { className: "module-empty" }, "No specialists configured.") : null
    ),
    modalOpen ? h(SpecialistFormModal, { onSave: saveSpecialist, onClose: () => setModalOpen(false) }) : null
  );
}

function ClinicalPatientDetailsStep({ billingData, currentUser, specialist, onChange, onNext, onCancel }) {
  return h("div", { className: "billing-step-panel animate-slide-up", "data-billing-step": "clinical-patient-details" },
    h("div", { className: "billing-glass-card" },
      h("div", { className: "billing-section-header" },
        h("div", { className: "billing-section-title-wrap" },
          h("span", { className: "billing-section-icon" }, "+"),
          h("div", null, h("h3", null, "Patient Details"), h("p", null, `Enter patient information for ${specialist.name}.`))
        )
      ),
      h("div", { className: "billing-form-grid" },
        h("label", { className: "billing-field" }, h("span", { className: "billing-field-top" }, h("span", null, "Patient Name *")), h("span", { className: "billing-input-shell" }, h("input", { type: "text", placeholder: "Enter patient full name", value: billingData.patientName, onChange: (event) => onChange({ patientName: event.target.value, pid: event.target.value && !billingData.pid ? generatePID() : billingData.pid }) })) ),
        h("label", { className: "billing-field" }, h("span", { className: "billing-field-top" }, h("span", null, "Contact Number *")), h("span", { className: "billing-input-shell" }, h("input", { type: "tel", placeholder: "Enter contact number", value: billingData.contact, onChange: (event) => onChange({ contact: event.target.value }) })) ),
        h("label", { className: "billing-field" }, h("span", { className: "billing-field-top" }, h("span", null, "Patient ID (Auto-generated)"), h("button", { type: "button", className: "billing-inline-icon-button", onClick: () => onChange({ pid: generatePID() }), "aria-label": "Refresh patient ID" }, h(RotateCw, { size: 11, "aria-hidden": "true" }))), h("span", { className: "billing-input-shell" }, h("input", { type: "text", value: billingData.pid || "", readOnly: true })) ),
        h("label", { className: "billing-field" }, h("span", { className: "billing-field-top" }, h("span", null, "Staff Name *")), h("span", { className: "billing-input-shell" }, h("input", { type: "text", value: currentUser ? currentUser.fullName : billingData.staffName, readOnly: true })) )
      ),
      h("section", { className: "billing-payment-section" },
        h("h4", null, "Referral Source *"),
        h("div", { className: "billing-option-grid two" },
          [CLINICAL_REFERRAL_SOURCES.DOCTOR, CLINICAL_REFERRAL_SOURCES.COMPANY].map((source) => h("button", {
            key: source,
            type: "button",
            className: `billing-option-card horizontal ${billingData.referralSource === source ? "active" : ""}`,
            onClick: () => onChange({ referralSource: source, referredBy: referralLabel(source, specialist), referringHospital: "Clinical Services" })
          },
            h("span", { className: "billing-option-icon" }, source === CLINICAL_REFERRAL_SOURCES.DOCTOR ? "DR" : "CO"),
            h("span", null, h("strong", null, referralLabel(source, specialist)), h("small", null, source === CLINICAL_REFERRAL_SOURCES.DOCTOR ? "Doctor referral commission applies" : "Company referral commission applies"))
          ))
        )
      ),
      h("div", { className: "billing-actions" },
        h("button", { onClick: onNext, className: "billing-primary-action" }, "Next: Select Services"),
        h("button", { onClick: onCancel, className: "billing-secondary-action", title: "Cancel billing and reset form" }, "Cancel")
      )
    )
  );
}

function ClinicalCommissionPreview({ specialist, billingData }) {
  const referralSource = billingData.referralSource || CLINICAL_REFERRAL_SOURCES.DOCTOR;
  const commission = calculateClinicalCommission(specialist, billingData.selectedServices || [], referralSource, { discount: billingData.discount });
  return h("section", { className: "module-panel clinical-commission-preview" },
    h("div", { className: "module-header-row" },
      h("div", null, h("h3", null, "Commission Preview"), h("p", { className: "module-muted" }, "Live calculation from selected service, referral source, and VIP price.")),
      h("span", { className: "analysis-report-badge" }, referralLabel(referralSource, specialist))
    ),
    h("div", { className: "module-stat-grid" },
      h(Card, { label: "Doctor Commission", value: formatCurrency(commission.doctorCommission) }),
      h(Card, { label: "Company Profit", value: formatCurrency(commission.companyProfit) })
    ),
    commission.lines.length ? h("div", { className: "clinical-commission-lines" }, commission.lines.map((line) => h("div", { key: `${line.serviceId || line.service}-${line.servicePrice}`, className: "clinical-commission-line" },
      h("span", null, line.service),
      h("strong", null, `${formatCurrency(line.doctorCommission)} / ${formatCurrency(line.companyProfit)}`),
      h("small", null, line.commissionType === CLINICAL_COMMISSION_TYPES.PERCENTAGE ? "Percentage split" : "Fixed amount")
    ))) : h("div", { className: "module-empty" }, "Select a service to preview commission." )
  );
}

function DeleteClinicalBillingModal({ record, onCancel, onConfirm }) {
  if (!record) return null;
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal record-delete-overlay clinical-delete-overlay sil-ui-modal-overlay", onClick: onCancel },
    h("div", { className: "modal-content dashboard-stat-modal record-delete-card clinical-delete-card", onClick: (event) => event.stopPropagation() },
      h("div", { className: "record-delete-icon" }, "!"),
      h("div", { className: "dashboard-modal-header record-delete-header" },
        h("div", null,
          h("h3", null, "Delete Billing Record?"),
          h("p", null, "You are about to permanently delete this specialist billing record.")
        )
      ),
      h("div", { className: "record-delete-summary" },
        h("div", null, h("span", null, "Patient"), h("strong", null, record.patientName || "Unknown Patient")),
        h("div", null, h("span", null, "Specialist"), h("strong", null, record.specialistName || record.specialistId || "Clinical Specialist")),
        h("div", null, h("span", null, "Receipt"), h("strong", null, record.receiptNumber || "-")),
        h("div", null, h("span", null, "Billing Amount"), h("strong", null, formatCurrency(record.total || 0)))
      ),
      h("div", { className: "record-delete-warning clinical-delete-warning" },
        h("p", null, "This action will immediately update:"),
        h("ul", null,
          ["Dashboard", "Reports", "Analytics", "Monthly Totals", "Revenue", "Doctor Commission", "Company Profit"].map((item) => h("li", { key: item }, item))
        ),
        h("p", null, "This action cannot be undone.")
      ),
      h("div", { className: "modal-footer-actions" },
        h("button", { type: "button", className: "react-secondary-button", onClick: onCancel }, "Cancel"),
        h("button", { type: "button", className: "react-secondary-button danger", onClick: onConfirm }, "Delete Record")
      )
    )
  ));
}

function buildClinicalRecordView(record) {
  const services = Array.isArray(record && record.services) ? record.services : [];
  return {
    id: record && record.id,
    patientName: record && record.patientName ? record.patientName : "Unknown Patient",
    pid: record && record.pid ? record.pid : "N/A",
    contact: record && (record.contact || record.phone) ? (record.contact || record.phone) : "N/A",
    date: record && record.date ? new Date(record.date).toLocaleDateString("en-CA") : "N/A",
    time: record && record.time ? record.time : "N/A",
    services: services.map((service) => ({
      name: service && service.name ? service.name : "Unnamed Service",
      category: service && service.category ? service.category : "",
      price: Number(service && service.price || 0)
    })),
    discount: Number(record && record.discount || 0),
    total: Number(record && record.total || 0),
    status: record && record.status ? record.status : "N/A",
    paymentStatus: record && record.paymentStatus ? record.paymentStatus : "N/A",
    amountPaid: Number(record && record.amountPaid || 0),
    balance: Number(record && record.balance || 0),
    paymentMethod: record && record.paymentMethod ? record.paymentMethod : "cash",
    splitPayments: record && record.splitPayments ? record.splitPayments : null,
    referral: record && (record.referralSourceLabel || record.referredBy) ? (record.referralSourceLabel || record.referredBy) : "N/A",
    specialist: record && record.specialistName ? record.specialistName : "Clinical Specialist",
    staffName: record && record.staffName ? record.staffName : "N/A",
    receiptNumber: record && record.receiptNumber ? record.receiptNumber : "N/A",
    doctorCommission: Number(record && record.doctorCommission || 0),
    companyProfit: Number(record && record.companyProfit || 0),
    hasOutstandingPayment: record && record.paymentStatus === "installment" && Number(record.balance || 0) > 0
  };
}

function toClinicalPaymentAmount(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function updateClinicalRecordPaymentMethod(record, method) {
  if (!record) return null;
  const splitPayments = method === "split"
    ? { ...DEFAULT_SPLIT_PAYMENTS, ...(record.splitPayments || {}) }
    : null;
  return {
    ...record,
    paymentMethod: method,
    splitPayments
  };
}

function updateClinicalRecordSplitPayment(record, method, value) {
  if (!record) return null;
  const splitPayments = {
    ...DEFAULT_SPLIT_PAYMENTS,
    ...(record.splitPayments || {}),
    [method]: toClinicalPaymentAmount(value)
  };
  const amountPaid = Object.values(splitPayments).reduce((sum, amount) => sum + toClinicalPaymentAmount(amount), 0);
  return {
    ...record,
    paymentMethod: "split",
    splitPayments,
    amountPaid,
    balance: Math.max(0, toClinicalPaymentAmount(record.total) - amountPaid),
    paymentStatus: amountPaid >= toClinicalPaymentAmount(record.total) ? "full" : "installment",
    status: amountPaid >= toClinicalPaymentAmount(record.total) ? "PAID" : "PENDING"
  };
}

function markClinicalRecordFullyPaid(record) {
  if (!record) return null;
  return {
    ...record,
    status: "PAID",
    paymentStatus: "full",
    amountPaid: toClinicalPaymentAmount(record.total),
    balance: 0
  };
}

function ClinicalRecordDetailModal({ record, companyProfile, inventory, currentUser, onClose, onDelete, onPrintReceipt, onPaymentMethodChange, onSplitChange, onMarkPaid }) {
  if (!record) return null;
  const view = buildClinicalRecordView(record);
  const canDelete = canDeleteClinicalBillingRecord(currentUser);
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal records-detail-overlay clinical-record-detail-overlay sil-ui-modal-overlay", onClick: onClose },
    h("div", { className: "modal-content dashboard-stat-modal records-detail-modal records-detail-card", onClick: (event) => event.stopPropagation() },
      h("div", { className: "records-modal-header dashboard-modal-header" },
        h("h3", null, `Record Details: ${view.pid}`),
        h("div", { className: "records-actions" },
          h("button", { type: "button", className: "react-primary-button", onClick: (event) => { event.preventDefault(); event.stopPropagation(); onPrintReceipt(record); } }, "Print Receipt"),
          canDelete ? h("button", { type: "button", className: "react-secondary-button danger", onClick: (event) => { event.preventDefault(); event.stopPropagation(); onDelete(record.id); } }, "Delete") : null,
          h("button", { type: "button", className: "react-secondary-button", onClick: (event) => { event.preventDefault(); event.stopPropagation(); onClose(); } }, "Close")
        )
      ),
      h("div", { className: "records-detail-grid" },
        h("div", null, h("strong", null, "Patient: "), view.patientName),
        h("div", null, h("strong", null, "PID: "), view.pid),
        h("div", null, h("strong", null, "Phone: "), view.contact),
        h("div", null, h("strong", null, "Date: "), `${view.date} at ${view.time}`),
        h("div", null, h("strong", null, "Specialist: "), view.specialist),
        h("div", null, h("strong", null, "Referral: "), view.referral),
        h("div", null, h("strong", null, "Processed By: "), view.staffName),
        h("div", null, h("strong", null, "Receipt: "), view.receiptNumber),
        h("div", null, h("strong", null, "Status: "), view.status),
        h("div", null, h("strong", null, "Payment Status: "), view.paymentStatus)
      ),
      h("section", null,
        h("h4", null, "Services Paid For"),
        h("div", { className: "records-service-list" },
          view.services.length ? view.services.map((service, index) => h("div", { key: `${service.name}-${index}` },
            h("span", null, `${service.name}${service.category ? ` (${service.category})` : ""}`),
            h("strong", null, formatCurrency(service.price || 0))
          )) : h("p", null, "No services recorded.")
        )
      ),
      h("section", { className: "records-payment-box" },
        h("h4", null, "Payment Summary"),
        h("div", null, h("span", null, "Total Bill:"), h("strong", null, formatCurrency(view.total))),
        h("div", null, h("span", null, "Discount:"), h("strong", null, formatCurrency(view.discount))),
        h("div", null, h("span", null, "Doctor Commission:"), h("strong", null, formatCurrency(view.doctorCommission))),
        h("div", null, h("span", null, "Company Profit:"), h("strong", null, formatCurrency(view.companyProfit))),
        h("div", null, h("span", null, "Payment Method:"), h("select", {
          value: view.paymentMethod,
          onChange: (event) => onPaymentMethodChange(record.id, event.target.value)
        },
          h("option", { value: "cash" }, "Cash"),
          h("option", { value: "pos" }, "POS"),
          h("option", { value: "transfer" }, "Transfer"),
          h("option", { value: "split" }, "Split Payment")
        )),
        view.paymentMethod === "split" ? h("div", { className: "records-split-grid" },
          ["cash", "pos", "transfer"].map((method) => h("label", { key: method }, method === "pos" ? "POS" : method.charAt(0).toUpperCase() + method.slice(1),
            h("input", {
              type: "number",
              value: view.splitPayments ? (view.splitPayments[method] || "") : "",
              onChange: (event) => onSplitChange(record.id, method, event.target.value)
            })
          ))
        ) : null,
        h("div", null, h("span", null, "Amount Paid:"), h("strong", null, formatCurrency(view.amountPaid))),
        h("div", null, h("span", null, "Balance:"), h("strong", null, formatCurrency(view.balance))),
        view.hasOutstandingPayment ? h("button", { type: "button", className: "react-primary-button", onClick: () => onMarkPaid(record.id) }, "Mark as Fully Paid & Print Receipt") : null
      )
    )
  ));
}

function ClinicalReceiptPreviewModal({ order, companyProfile, inventory, electronAPI, onClose }) {
  const [profile, setProfile] = React.useState(() => ({ ...(companyProfile || {}), logo: (companyProfile && companyProfile.logo) || getCachedCompanyLogo() || undefined }));
  const [logoReady, setLogoReady] = React.useState(Boolean(profile.logo));
  React.useEffect(() => {
    setProfile((current) => ({ ...(companyProfile || {}), logo: current.logo || (companyProfile && companyProfile.logo) || getCachedCompanyLogo() }));
  }, [companyProfile]);
  React.useEffect(() => {
    if (!order || profile.logo) { setLogoReady(true); return undefined; }
    let active = true;
    setLogoReady(false);
    loadCachedCompanyLogo(electronAPI).then((logo) => {
      if (!active) return;
      if (logo) setProfile((current) => ({ ...current, logo }));
      setLogoReady(true);
    }).catch(() => { if (active) setLogoReady(true); });
    return () => { active = false; };
  }, [order, profile.logo, electronAPI]);
  if (!order) return null;
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal receipt-preview-overlay clinical-receipt-preview-overlay sil-ui-modal-overlay", onClick: onClose },
    h("div", { className: "modal-content dashboard-stat-modal receipt-preview-modal records-detail-card", onClick: (event) => event.stopPropagation() },
      h("div", { className: "records-modal-header dashboard-modal-header" },
        h("h3", null, "Receipt Preview"),
        h("button", { type: "button", className: "react-secondary-button", onClick: (event) => { event.preventDefault(); event.stopPropagation(); onClose(); } }, "Close")
      ),
      h("iframe", {
        title: "Clinical Receipt Preview",
        srcDoc: buildReceiptHTML(order, profile, inventory)
      }),
      h("button", {
        type: "button",
        className: "react-primary-button",
        disabled: !logoReady,
        onClick: (event) => {
          event.preventDefault();
          event.stopPropagation();
          const frame = document.querySelector("iframe[title='Clinical Receipt Preview']");
          if (frame && frame.contentWindow) {
            frame.contentWindow.focus();
            frame.contentWindow.print();
          }
        }
      }, logoReady ? "Print" : "Preparing...")
    )
  ));
}

function ClinicalBilling({ data, specialist, currentUser, electronAPI, onCommit }) {
  const restored = React.useMemo(() => readWorkflowState(specialist.id, currentUser), [specialist.id]);
  const initialBilling = React.useMemo(() => ({
    ...createDefaultBillingData(currentUser),
    referralSource: CLINICAL_REFERRAL_SOURCES.DOCTOR,
    referredBy: referralLabel(CLINICAL_REFERRAL_SOURCES.DOCTOR, specialist),
    referringHospital: "Clinical Services"
  }), [currentUser, specialist.name]);
  const [step, setStep] = React.useState(restored ? restored.step : 1);
  const [billingData, setBillingData] = React.useState(restored ? restored.billingData : initialBilling);
  const [vipMode, setVipMode] = React.useState(restored ? restored.vipMode : false);
  const [duplicateWarning, setDuplicateWarning] = React.useState(null);
  const [duplicateOverrideConfirmed, setDuplicateOverrideConfirmed] = React.useState(false);
  const [receiptOrder, setReceiptOrder] = React.useState(null);
  const [successVisible, setSuccessVisible] = React.useState(false);
  const [draftModalOpen, setDraftModalOpen] = React.useState(false);
  const successTimerRef = React.useRef(null);
  const workflowTimerRef = React.useRef(null);
  const records = getSpecialistRecords(data, specialist.id);
  const drafts = getSpecialistDrafts(data, specialist.id);

  React.useEffect(() => {
    if (typeof window === "undefined" || !window.sessionStorage) return undefined;
    if (workflowTimerRef.current) window.clearTimeout(workflowTimerRef.current);
    workflowTimerRef.current = window.setTimeout(() => {
      window.sessionStorage.setItem(`${WORKFLOW_PREFIX}.${specialist.id}`, JSON.stringify({ step, vipMode, billingData }));
    }, 180);
    return () => {
      if (workflowTimerRef.current) window.clearTimeout(workflowTimerRef.current);
    };
  }, [step, vipMode, billingData, specialist.id]);

  React.useEffect(() => () => {
    if (successTimerRef.current) window.clearTimeout(successTimerRef.current);
    if (workflowTimerRef.current) window.clearTimeout(workflowTimerRef.current);
  }, []);

  function patchBillingData(patch) {
    setBillingData((previous) => ensureBillingDataShape({ ...previous, ...patch }, currentUser));
  }

  function resetWorkflow() {
    clearWorkflowState(specialist.id);
    setBillingData(initialBilling);
    setVipMode(false);
    setStep(1);
  }

  async function saveCurrentDraft(targetStep = step) {
    const result = saveClinicalDraftToList(data.drafts, specialist.id, billingData, targetStep);
    if (!result.saved) return null;
    const committed = await onCommit('upsert-draft', { draft: result.draft }, { ...data, drafts: result.drafts });
    if (!committed.success) return null;
    return result.draft;
  }

  function continueDraft(draft) {
    setBillingData(ensureBillingDataShape(draft, currentUser));
    setStep(Math.max(1, Math.min(3, Number(draft.billingStep || 1))));
    setDraftModalOpen(false);
  }

  async function deleteDraft(draft) {
    return onCommit('delete-draft', { id: draft.id, draft: { id: draft.id } }, { ...data, drafts: removeClinicalDraftByPid(data.drafts, specialist.id, draft.pid) });
  }

  function finishCompletedBilling() {
    setReceiptOrder(null);
    setSuccessVisible(true);
    clearWorkflowState(specialist.id);
    if (successTimerRef.current) window.clearTimeout(successTimerRef.current);
    successTimerRef.current = window.setTimeout(() => {
      resetWorkflow();
      setSuccessVisible(false);
      successTimerRef.current = null;
    }, 3000);
  }

  function printReceiptAndFinish() {
    const frame = typeof document !== "undefined" ? document.getElementById("receipt-preview-iframe") : null;
    if (frame && frame.contentWindow) {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    }
    finishCompletedBilling();
  }

  async function submitBilling(forceDuplicateOverride = false) {
    const prepared = prepareClinicalSubmission({ billingData, records, duplicateOverrideConfirmed: duplicateOverrideConfirmed || forceDuplicateOverride });
    if (!prepared.ok && prepared.stage === "duplicate-warning") {
      setDuplicateWarning(prepared.duplicateWarning);
      return;
    }
    if (!prepared.ok) throw new Error(prepared.validation.message);
    const order = buildClinicalOrderFromBilling({ billingData, specialist, records });
    const committed = await onCommit('create-record', { record: order, removeDraftPid: order.pid }, appendClinicalRecordAndRemoveDraft(data, order));
    if (!committed.success) throw new Error(committed.error || "Unable to save Clinical Services billing.");
    setReceiptOrder(order);
    setDuplicateOverrideConfirmed(false);
    clearWorkflowState(specialist.id);
  }

  return h("section", { className: "react-billing sil-ui-billing clinical-billing" },
    h("div", { className: "billing-workspace" },
      h("div", { className: "module-header-row" },
        h("div", null, h("h3", null, `${specialist.name} Billing`), h("p", { className: "module-muted" }, "Clinical Services records are stored separately from normal patient billing.")),
        drafts.length ? h("button", { type: "button", className: "react-secondary-button", onClick: () => setDraftModalOpen(true) }, `Load Draft (${drafts.length})`) : null
      ),
      h(StepIndicator, { step }),
      step === 1 ? h(ClinicalPatientDetailsStep, { billingData, currentUser, specialist, onChange: patchBillingData, onNext: () => { patchBillingData({ staffName: currentUser ? currentUser.fullName : billingData.staffName }); setStep(2); }, onCancel: resetWorkflow }) : null,
      step === 2 ? h(React.Fragment, null,
        h(ServiceSelectionStep, { billingData, inventory: specialist.services || [], vipMode, onChange: patchBillingData, onToggleVip: () => setVipMode((value) => !value), onBack: () => setStep(1), onNext: () => setStep(3), onCancel: resetWorkflow }),
        h(ClinicalCommissionPreview, { specialist, billingData })
      ) : null,
      step === 3 ? h(React.Fragment, null,
        h(ClinicalCommissionPreview, { specialist, billingData }),
        h(PaymentStep, { billingData, companyProfile: data.companyProfile, onChange: (next) => setBillingData(ensureBillingDataShape(next, currentUser)), onBack: () => setStep(2), onSubmit: () => submitBilling(false), onCancel: resetWorkflow })
      ) : null,
      h(DuplicateWarning, { warning: duplicateWarning, onConfirm: () => { setDuplicateOverrideConfirmed(true); setDuplicateWarning(null); submitBilling(true); }, onCancel: () => setDuplicateWarning(null) }),
      h(ReceiptPreview, { order: receiptOrder, companyProfile: data.companyProfile, inventory: specialist.services || [], electronAPI, onPrint: printReceiptAndFinish, onCancel: finishCompletedBilling }),
      h(BillingSuccessPopup, { visible: successVisible }),
      draftModalOpen ? h("div", { className: "modal-overlay react-fullscreen-modal sil-ui-modal-overlay", onClick: () => setDraftModalOpen(false) },
        h("div", { className: "modal-content dashboard-stat-modal draft-load-card", onClick: (event) => event.stopPropagation() },
          h("div", { className: "dashboard-modal-header" }, h("div", null, h("h3", null, "Clinical Drafts"), h("p", { className: "module-muted" }, specialist.name)), h("button", { type: "button", className: "sil-ui-modal-close", onClick: () => setDraftModalOpen(false), "aria-label": "Close" }, "×")),
          drafts.length === 0 ? h("div", { className: "module-empty" }, "No saved drafts.") : h("div", { className: "draft-load-list" }, drafts.map((draft) => h("article", { key: `${draft.specialistId}-${draft.pid}` },
            h("div", null, h("strong", null, draft.patientName || "Unnamed Patient"), h("span", null, `${draft.pid || "No PID"} | Step ${draft.billingStep || 1}`)),
            h("div", { className: "module-actions" }, h("button", { type: "button", className: "react-primary-button", onClick: () => continueDraft(draft) }, "Continue"), h("button", { type: "button", className: "react-secondary-button danger", onClick: () => deleteDraft(draft) }, "Delete"))
          ))),
          h("div", { className: "modal-footer-actions" }, h("button", { type: "button", className: "react-secondary-button", onClick: () => saveCurrentDraft(step) }, "Save Current Draft"))
        )
      ) : null
    )
  );
}

function SpecialistDashboard({ specialist, records }) {
  const analytics = React.useMemo(() => buildClinicalAnalytics(records), [records]);
  return h(React.Fragment, null,
    h("div", { className: "module-stat-grid" },
      h(Card, { label: "Today's Patients", value: String(analytics.todaysPatients), icon: Users, tone: "blue", subtext: `${analytics.monthlyPatients} this month` }),
      h(Card, { label: "Today's Revenue", value: formatCurrency(analytics.todaysRevenue), icon: Wallet, tone: "blue", subtext: `${analytics.todaysPatients} patient(s) billed` }),
      h(Card, { label: "Today's Commission", value: formatCurrency(analytics.todaysCommission), icon: HandCoins, tone: "purple", subtext: "Doctor share, today" }),
      h(Card, { label: "Today's Company Profit", value: formatCurrency(analytics.todaysCompanyProfit), icon: Building2, tone: "green", subtext: "Company share, today" }),
      h(Card, { label: "Monthly Patients", value: String(analytics.monthlyPatients), icon: Users, tone: "blue", subtext: `${analytics.todaysPatients} today` }),
      h(Card, { label: "Monthly Revenue", value: formatCurrency(analytics.monthlyRevenue), icon: Wallet, tone: "blue", subtext: `${formatCurrency(analytics.todaysRevenue)} today` }),
      h(Card, { label: "Monthly Commission", value: formatCurrency(analytics.monthlyCommission), icon: HandCoins, tone: "purple", subtext: "Doctor share this month" }),
      h(Card, { label: "Monthly Company Profit", value: formatCurrency(analytics.monthlyCompanyProfit), icon: Building2, tone: "green", subtext: "Company share this month" })
    ),
    h("div", { className: "analysis-chart-grid" },
      h(ClinicalChart, { title: "Revenue Trend", rows: analytics.revenueTrend }),
      h(ClinicalChart, { title: "Monthly Trend", rows: analytics.monthlyTrend }),
      h(ClinicalChart, { title: "Service Breakdown", rows: analytics.serviceBreakdown.map((row) => ({ ...row, display: formatCurrency(row.value) })) }),
      h(ClinicalChart, { title: "Referral Breakdown", rows: analytics.referralSummary.map((row) => ({ ...row, display: formatCurrency(row.value) })) }),
      h(ClinicalChart, { title: "Payment Method Breakdown", rows: analytics.paymentSummary.map((row) => ({ ...row, display: formatCurrency(row.value) })) })
    )
  );
}

function ClinicalAnalytics({ records }) {
  const analytics = React.useMemo(() => buildClinicalAnalytics(records), [records]);
  return h("section", { className: "module-panel" },
    h("div", { className: "module-header-row" }, h("div", null, h("h3", null, "Analytics"), h("p", { className: "module-muted" }, "All figures calculate from live clinical records only."))),
    h("div", { className: "module-stat-grid" },
      h(Card, { label: "Today's Revenue", value: formatCurrency(analytics.todaysRevenue), icon: Wallet, tone: "blue", subtext: "Selected specialist, today" }),
      h(Card, { label: "Monthly Revenue", value: formatCurrency(analytics.monthlyRevenue), icon: Wallet, tone: "blue", subtext: "Selected specialist, this month" }),
      h(Card, { label: "Doctor Commission", value: formatCurrency(analytics.monthlyCommission), icon: HandCoins, tone: "purple", subtext: "Monthly doctor share" }),
      h(Card, { label: "Company Profit", value: formatCurrency(analytics.monthlyCompanyProfit), icon: Building2, tone: "green", subtext: "Monthly company share" }),
      h(Card, { label: "Consultation Count", value: String(analytics.consultationCount), icon: Stethoscope, tone: "cyan", subtext: "Monthly consultations" }),
      h(Card, { label: "Echo Count", value: String(analytics.echoCount), icon: Waves, tone: "cyan", subtext: "Monthly echo scans" }),
      h(Card, { label: "ECG Count", value: String(analytics.ecgCount), icon: Activity, tone: "cyan", subtext: "Monthly ECG tests" })
    ),
    h("div", { className: "analysis-chart-grid" },
      h(ClinicalChart, { title: "Payment Method Summary", rows: analytics.paymentSummary.map((row) => ({ ...row, display: formatCurrency(row.value) })) }),
      h(ClinicalChart, { title: "Referral Summary", rows: analytics.referralSummary.map((row) => ({ ...row, display: formatCurrency(row.value) })) }),
      h(ClinicalChart, { title: "Revenue Trend", rows: analytics.revenueTrend }),
      h(ClinicalChart, { title: "Monthly Trend", rows: analytics.monthlyTrend })
    )
  );
}

function getInitialFilters() {
  const now = new Date();
  return {
    search: "",
    month: String(now.getMonth() + 1).padStart(2, "0"),
    year: String(now.getFullYear()),
    startDate: "",
    endDate: ""
  };
}

function ClinicalReports({ records, specialist, companyProfile, currentUser, onDelete, onOpenRecord }) {
  const [filters, setFilters] = React.useState(getInitialFilters);
  const [page, setPage] = React.useState(1);
  React.useEffect(() => setPage(1), [filters.search, filters.month, filters.year, filters.startDate, filters.endDate]);
  const years = React.useMemo(() => {
    const set = new Set([String(new Date().getFullYear())]);
    records.forEach((record) => {
      const year = String(new Date(record.date).getFullYear());
      if (year !== "NaN") set.add(year);
    });
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [records]);
  const filteredRecords = React.useMemo(() => filterClinicalReportRows(records, filters), [records, filters]);
  const reportRows = React.useMemo(() => clinicalReportRows(filteredRecords), [filteredRecords]);
  const paged = paginateRows(reportRows, page, REPORT_PAGE_SIZE);
  const canDelete = canDeleteClinicalBillingRecord(currentUser);

  function exportRows(rows) {
    downloadTextFile(`${specialist.id}_clinical_report.csv`, buildClinicalReportCsv(rows), "application/vnd.ms-excel");
  }

  function printRows(rows) {
    printReportHtml(buildClinicalReportHtml({ title: `${specialist.name} Clinical Report`, rows, specialistName: specialist.name, companyProfile }));
  }

  return h("section", { className: "module-panel clinical-reports-panel" },
    h("div", { className: "module-header-row" },
      h("div", null, h("h3", null, "Reports"), h("p", { className: "module-muted" }, "Daily, monthly, and date range clinical reports.")),
      h("div", { className: "module-actions" }, h("button", { type: "button", className: "react-secondary-button", onClick: () => printRows(reportRows) }, "Print"), h("button", { type: "button", className: "react-secondary-button", onClick: () => exportRows(reportRows) }, "Export to Excel"))
    ),
    h("div", { className: "module-filter-grid clinical-reports-toolbar" },
      h("label", null, "Search", h("input", { type: "search", value: filters.search, onChange: (event) => setFilters({ ...filters, search: event.target.value }), placeholder: "Patient, service, receipt..." })),
      h("label", null, "Month", h("select", { value: filters.month, onChange: (event) => setFilters({ ...filters, month: event.target.value }) },
        h("option", { value: "all" }, "All Months"),
        ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].map((label, index) => h("option", { key: label, value: String(index + 1).padStart(2, "0") }, label))
      )),
      h("label", null, "Year", h("select", { value: filters.year, onChange: (event) => setFilters({ ...filters, year: event.target.value }) },
        h("option", { value: "all" }, "All Years"),
        years.map((year) => h("option", { key: year, value: year }, year))
      )),
      h("label", null, "Start Date", h("input", { type: "date", value: filters.startDate, onChange: (event) => setFilters({ ...filters, startDate: event.target.value }) })),
      h("label", null, "End Date", h("input", { type: "date", value: filters.endDate, onChange: (event) => setFilters({ ...filters, endDate: event.target.value }) }))
    ),
    h("div", { className: "clinical-reports-table-scroll", role: "region", "aria-label": `${specialist.name} clinical reports table`, tabIndex: 0 },
      h("table", { className: "module-table clinical-reports-table" },
        h("thead", null, h("tr", null,
          [...["#", "Patient Name", "Service", "Date", "Payment Method", "Referral Source", "Service Price", "Doctor Commission", "Company Profit", "Staff Who Registered Patient", "Receipt Number"], ...(canDelete ? ["Actions"] : [])].map((header) => h("th", {
            key: header,
            className: [
              header === "#" ? "sil-ui-row-number-cell sil-ui-sticky-col-num" : "",
              header === "Patient Name" ? "sil-ui-sticky-col-name" : "",
              ["Service Price", "Doctor Commission", "Company Profit"].includes(header) ? "sil-ui-numeric-cell" : ""
            ].filter(Boolean).join(" ") || undefined
          }, header))
        )),
        h("tbody", null, paged.rows.length === 0 ? h("tr", null, h("td", { colSpan: canDelete ? 12 : 11 }, "No clinical records found.")) : paged.rows.map((row, index) => h("tr", {
          key: row.id,
          className: "clinical-report-selectable-row",
          role: "button",
          tabIndex: 0,
          onClick: () => onOpenRecord(row.recordId),
          onKeyDown: (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onOpenRecord(row.recordId);
            }
          }
        },
          h("td", { className: "sil-ui-row-number-cell sil-ui-sticky-col-num" }, ((paged.page - 1) * REPORT_PAGE_SIZE) + index + 1),
          h("td", { className: "sil-ui-sticky-col-name" }, h("strong", null, row.patientName)),
          h("td", null, row.service),
          h("td", null, row.date),
          h("td", null, row.paymentMethod),
          h("td", null, row.referralSource),
          h("td", { className: "sil-ui-numeric-cell" }, formatCurrency(row.servicePrice)),
          h("td", { className: "sil-ui-numeric-cell" }, formatCurrency(row.doctorCommission)),
          h("td", { className: "sil-ui-numeric-cell" }, formatCurrency(row.companyProfit)),
          h("td", null, row.staffName),
          h("td", null, row.receiptNumber),
          canDelete ? h("td", null, row.lineIndex === 0 ? h("button", {
            type: "button",
            className: "react-secondary-button danger clinical-trash-button",
            onClick: (event) => {
              event.preventDefault();
              event.stopPropagation();
              onDelete(row.recordId);
            },
            title: "Delete billing record",
            "aria-label": `Delete billing record ${row.receiptNumber || row.recordId}`
          }, h(Trash2, { size: 16, "aria-hidden": "true" })) : null) : null
        )))
      )
    ),
    h("div", { className: "analysis-report-pagination" },
      h("span", null, `${paged.total} records | Page ${paged.page} of ${paged.totalPages}`),
      h("div", null,
        h("button", { type: "button", className: "react-secondary-button", disabled: paged.page <= 1, onClick: () => setPage((value) => Math.max(1, value - 1)) }, "Previous"),
        h("button", { type: "button", className: "react-secondary-button", disabled: paged.page >= paged.totalPages, onClick: () => setPage((value) => Math.min(paged.totalPages, value + 1)) }, "Next")
      )
    )
  );
}

function commissionRuleSummary(rule = {}) {
  if (rule.type === CLINICAL_COMMISSION_TYPES.PERCENTAGE) {
    return `Percentage | Company ref: ${Number(rule.companyReferral && rule.companyReferral.companyPercent || 0)}% company / ${Number(rule.companyReferral && rule.companyReferral.doctorPercent || 0)}% doctor | Specialist ref: ${Number(rule.specialistReferral && rule.specialistReferral.doctorPercent || 0)}% doctor / ${Number(rule.specialistReferral && rule.specialistReferral.companyPercent || 0)}% company`;
  }
  return `Fixed | Doctor: ${formatCurrency(rule.doctorCommission || 0)}`;
}

function ruleFormFromService(service) {
  const rule = service && service.commissionRule ? service.commissionRule : { type: CLINICAL_COMMISSION_TYPES.FIXED, doctorCommission: 0 };
  return {
    name: service ? service.name || "" : "",
    category: service ? service.category || "Clinical Services" : "Clinical Services",
    price: service ? String(service.price || 0) : "",
    commissionType: rule.type || CLINICAL_COMMISSION_TYPES.FIXED,
    doctorCommission: String(rule.doctorCommission || 0),
    companyReferralCompanyPercent: String((rule.companyReferral && rule.companyReferral.companyPercent) || 60),
    companyReferralDoctorPercent: String((rule.companyReferral && rule.companyReferral.doctorPercent) || 40),
    specialistReferralDoctorPercent: String((rule.specialistReferral && rule.specialistReferral.doctorPercent) || 60),
    specialistReferralCompanyPercent: String((rule.specialistReferral && rule.specialistReferral.companyPercent) || 40)
  };
}

function buildCommissionRuleFromForm(form) {
  if (form.commissionType === CLINICAL_COMMISSION_TYPES.PERCENTAGE) {
    return {
      type: CLINICAL_COMMISSION_TYPES.PERCENTAGE,
      companyReferral: {
        companyPercent: Number(form.companyReferralCompanyPercent) || 0,
        doctorPercent: Number(form.companyReferralDoctorPercent) || 0
      },
      specialistReferral: {
        doctorPercent: Number(form.specialistReferralDoctorPercent) || 0,
        companyPercent: Number(form.specialistReferralCompanyPercent) || 0
      }
    };
  }
  return {
    type: CLINICAL_COMMISSION_TYPES.FIXED,
    doctorCommission: Number(form.doctorCommission) || 0
  };
}

function ServiceFormModal({ service, onSave, onClose }) {
  const [form, setForm] = React.useState(() => ruleFormFromService(service));
  const [error, setError] = React.useState("");
  const editing = Boolean(service);

  async function submit(event) {
    event.preventDefault();
    const name = String(form.name || "").trim();
    const price = Number(form.price);
    if (!name) {
      setError("Service name is required.");
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setError("Enter a valid service price.");
      return;
    }
    if (form.commissionType === CLINICAL_COMMISSION_TYPES.FIXED && ((Number(form.doctorCommission) || 0) < 0)) {
      setError("Doctor commission cannot be negative.");
      return;
    }
    const result = await onSave({ name, category: form.category || "Clinical Services", price, commissionRule: buildCommissionRuleFromForm(form) });
    if (result && result.ok === false) {
      setError(result.error || "Unable to save service.");
      return;
    }
    onClose();
  }

  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal clinical-config-overlay sil-ui-modal-overlay", onClick: onClose },
    h("form", { className: "modal-content module-modal dashboard-stat-modal clinical-config-modal", onClick: (event) => event.stopPropagation(), onSubmit: submit },
      h("div", { className: "dashboard-modal-header" },
        h("div", null, h("h3", null, editing ? "Edit Service" : "Add Service"), h("p", { className: "module-muted" }, "Configure price and commission for this specialist's service.")),
        h("button", { type: "button", className: "sil-ui-modal-close", onClick: onClose, "aria-label": "Close" }, "×")
      ),
      error ? h("div", { className: "module-error" }, error) : null,
      h("div", { className: "module-form-grid" },
        h("label", null, "Service Name", h("input", { value: form.name, onChange: (event) => setForm({ ...form, name: event.target.value }), placeholder: "Service name", autoFocus: true })),
        h("label", null, "Category", h("input", { value: form.category, onChange: (event) => setForm({ ...form, category: event.target.value }), placeholder: "Clinical Services" })),
        h("label", null, "Default Service Price", h("input", { type: "number", min: "0", step: "1", value: form.price, onChange: (event) => setForm({ ...form, price: event.target.value }), placeholder: "0" })),
        h("label", null, "Commission Type", h("select", { value: form.commissionType, onChange: (event) => setForm({ ...form, commissionType: event.target.value }) },
          h("option", { value: CLINICAL_COMMISSION_TYPES.FIXED }, "Fixed Amount"),
          h("option", { value: CLINICAL_COMMISSION_TYPES.PERCENTAGE }, "Percentage Split")
        ))
      ),
      form.commissionType === CLINICAL_COMMISSION_TYPES.FIXED ? h("div", { className: "module-form-grid" },
        h("label", null, "Doctor Commission", h("input", { type: "number", min: "0", step: "1", value: form.doctorCommission, onChange: (event) => setForm({ ...form, doctorCommission: event.target.value }) }))
      ) : h("div", { className: "module-two-col clinical-commission-config-grid" },
        h("section", { className: "module-subpanel" },
          h("h4", null, "When Company Referred"),
          h("div", { className: "module-form-grid" },
            h("label", null, "Company %", h("input", { type: "number", min: "0", max: "100", step: "1", value: form.companyReferralCompanyPercent, onChange: (event) => setForm({ ...form, companyReferralCompanyPercent: event.target.value }) })),
            h("label", null, "Doctor %", h("input", { type: "number", min: "0", max: "100", step: "1", value: form.companyReferralDoctorPercent, onChange: (event) => setForm({ ...form, companyReferralDoctorPercent: event.target.value }) }))
          )
        ),
        h("section", { className: "module-subpanel" },
          h("h4", null, "When Specialist Referred"),
          h("div", { className: "module-form-grid" },
            h("label", null, "Doctor %", h("input", { type: "number", min: "0", max: "100", step: "1", value: form.specialistReferralDoctorPercent, onChange: (event) => setForm({ ...form, specialistReferralDoctorPercent: event.target.value }) })),
            h("label", null, "Company %", h("input", { type: "number", min: "0", max: "100", step: "1", value: form.specialistReferralCompanyPercent, onChange: (event) => setForm({ ...form, specialistReferralCompanyPercent: event.target.value }) }))
          )
        )
      ),
      h("div", { className: "modal-footer-actions" },
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Cancel"),
        h("button", { type: "submit", className: "react-primary-button" }, editing ? "Save Service" : "Add Service")
      )
    )
  ));
}
function SpecialistServicesManager({ data, specialist, onCommit }) {
  const [serviceModal, setServiceModal] = React.useState(null);
  const [profileForm, setProfileForm] = React.useState({ name: specialist.name || "", status: specialist.status || "Active" });
  const services = Array.isArray(specialist.services) ? specialist.services : [];

  React.useEffect(() => {
    setProfileForm({ name: specialist.name || "", status: specialist.status || "Active" });
  }, [specialist.id, specialist.name, specialist.status]);

  async function persistResult(result) {
    if (result && result.ok) {
      const committed = await onCommit('update-specialist', { specialist: result.specialist || getSpecialist(result.data, specialist.id) }, result.data);
      if (!committed.success) return { ok: false, error: committed.error };
    }
    return result;
  }

  async function saveProfile(event) {
    event.preventDefault();
    const name = String(profileForm.name || "").trim();
    if (!name) return;
    return persistResult(updateClinicalSpecialist(data, specialist.id, { name, status: profileForm.status || "Active" }));
  }

  async function saveService(form) {
    if (serviceModal && serviceModal.service) {
      return persistResult(updateSpecialistService(data, specialist.id, serviceModal.service.id, form));
    }
    return persistResult(addSpecialistService(data, specialist.id, form));
  }

  async function deleteService(service) {
    const confirmed = typeof window === "undefined" ? true : window.confirm(`Delete ${service.name}? Existing billing records will remain unchanged.`);
    if (!confirmed) return;
    return persistResult(deleteSpecialistService(data, specialist.id, service.id));
  }

  return h("section", { className: "module-panel clinical-services-config" },
    h("div", { className: "module-header-row" },
      h("div", null, h("h3", null, "Specialist Services"), h("p", { className: "module-muted" }, "Manage the services and prices available in this specialist's billing workflow.")),
      h("button", { type: "button", className: "react-primary-button", onClick: () => setServiceModal({ service: null }) }, "Add Service")
    ),
    h("form", { className: "module-filter-grid clinical-specialist-profile-form", onSubmit: saveProfile },
      h("label", null, "Specialist Name", h("input", { value: profileForm.name, onChange: (event) => setProfileForm({ ...profileForm, name: event.target.value }) })),
      h("label", null, "Status", h("select", { value: profileForm.status, onChange: (event) => setProfileForm({ ...profileForm, status: event.target.value }) },
        h("option", { value: "Active" }, "Active"),
        h("option", { value: "Inactive" }, "Inactive")
      )),
      h("label", null, "Save", h("button", { type: "submit", className: "react-secondary-button" }, "Save Specialist"))
    ),
    h("div", { className: "clinical-services-table-scroll", role: "region", "aria-label": `${specialist.name} services table`, tabIndex: 0 },
      h("table", { className: "module-table clinical-services-table" },
        h("thead", null, h("tr", null, h("th", { className: "sil-ui-row-number-cell" }, "#"), h("th", null, "Service"), h("th", null, "Category"), h("th", null, "Default Price"), h("th", null, "Commission"), h("th", null, "Actions"))),
        h("tbody", null, services.length === 0 ? h("tr", null, h("td", { colSpan: 6 }, "No services configured.")) : services.map((service, index) => {
          const commissionRule = (specialist.commissionRules || {})[service.id] || {};
          const editableService = { ...service, commissionRule };
          return h("tr", { key: service.id },
            h("td", { className: "sil-ui-row-number-cell" }, index + 1),
            h("td", null, h("strong", null, service.name)),
            h("td", null, service.category || "Clinical Services"),
            h("td", { className: "sil-ui-numeric-cell" }, formatCurrency(service.price || 0)),
            h("td", { className: "clinical-commission-cell" }, commissionRuleSummary(commissionRule)),
            h("td", null, h("div", { className: "module-actions" },
              h("button", { type: "button", className: "react-secondary-button", onClick: () => setServiceModal({ service: editableService }) }, "Edit"),
              h("button", { type: "button", className: "react-secondary-button danger", onClick: () => deleteService(service) }, "Delete")
            ))
          );
        }))
      )
    ),
    serviceModal ? h(ServiceFormModal, { service: serviceModal.service, onSave: saveService, onClose: () => setServiceModal(null) }) : null
  );
}

function SpecialistWorkspace({ data, specialistId, currentUser, electronAPI, onBack, onDataChange, onCommit }) {
  const [tab, setTab] = React.useState("dashboard");
  const [deleteTarget, setDeleteTarget] = React.useState(null);
  const [deleteError, setDeleteError] = React.useState("");
  const [selectedRecordId, setSelectedRecordId] = React.useState(null);
  const [receiptOrder, setReceiptOrder] = React.useState(null);
  const specialist = getSpecialist(data, specialistId);
  const records = getSpecialistRecords(data, specialistId);
  const selectedRecord = selectedRecordId ? records.find((record) => String(record.id) === String(selectedRecordId)) || null : null;

  React.useEffect(() => {
    if (!selectedRecordId) return;
    if (!records.some((record) => String(record.id) === String(selectedRecordId))) {
      setSelectedRecordId(null);
    }
  }, [records, selectedRecordId]);

  async function persistClinicalRecordUpdate(nextRecord) {
    if (!nextRecord) return;
    const nextData = ensureClinicalDataShape({
      ...data,
      records: (data.records || []).map((record) => String(record.id) === String(nextRecord.id) ? nextRecord : record)
    });
    return onCommit('update-record', { record: nextRecord }, nextData);
  }

  function requestDeleteRecord(recordId) {
    const record = (data.records || []).find((item) => String(item.id) === String(recordId));
    if (!record) {
      setDeleteError("Specialist billing record was not found.");
      return;
    }
    setDeleteError("");
    setDeleteTarget(record);
  }

  async function confirmDeleteRecord() {
    if (!deleteTarget) return;
    const result = await deleteClinicalBillingRecord(deleteTarget.id, { data, currentUser, electronAPI });
    if (!result || result.success === false) {
      setDeleteError(result && result.error ? result.error : "Unable to delete specialist billing record.");
      return;
    }
    if (selectedRecordId && String(selectedRecordId) === String(deleteTarget.id)) setSelectedRecordId(null);
    if (receiptOrder && String(receiptOrder.id) === String(deleteTarget.id)) setReceiptOrder(null);
    setDeleteTarget(null);
    setDeleteError("");
    onDataChange(result.data);
  }

  if (!specialist) return h("section", { className: "react-placeholder-view" }, h("h2", null, "Clinical Services"), h("p", null, "Specialist configuration was not found."));
  return h("section", { className: "react-module clinical-services-module" },
    h("div", { className: "module-title-row" },
      h("div", null,
        h("button", { type: "button", className: "clinical-back-link", onClick: onBack }, "← Back to Clinical Services"),
        h("h2", null, specialist.name),
        h("p", { className: "module-muted" }, `${specialist.status || "Active"} · Independent clinical records: ${records.length}`)
      )
    ),
    deleteError ? h("div", { className: "module-error" }, deleteError) : null,
    h("div", { className: "module-tabs" },
      ["dashboard", "billing", "services", "reports", "analytics"].map((item) => h("button", { key: item, type: "button", className: tab === item ? "active" : "", onClick: () => setTab(item) }, item.charAt(0).toUpperCase() + item.slice(1)))
    ),
    tab === "dashboard" ? h(SpecialistDashboard, { specialist, records }) : null,
    tab === "billing" ? h(ClinicalBilling, { data, specialist, currentUser, electronAPI, onCommit }) : null,
    tab === "services" ? h(SpecialistServicesManager, { data, specialist, onCommit }) : null,
    tab === "reports" ? h(ClinicalReports, {
      records,
      specialist,
      companyProfile: data.companyProfile,
      currentUser,
      onDelete: requestDeleteRecord,
      onOpenRecord: setSelectedRecordId
    }) : null,
    tab === "analytics" ? h(ClinicalAnalytics, { records }) : null,
    h(ClinicalRecordDetailModal, {
      record: selectedRecord,
      companyProfile: data.companyProfile,
      inventory: specialist.services || [],
      currentUser,
      onClose: () => setSelectedRecordId(null),
      onDelete: requestDeleteRecord,
      onPrintReceipt: setReceiptOrder,
      onPaymentMethodChange: async (id, method) => {
        const record = records.find((item) => String(item.id) === String(id));
        await persistClinicalRecordUpdate(updateClinicalRecordPaymentMethod(record, method));
      },
      onSplitChange: async (id, method, value) => {
        const record = records.find((item) => String(item.id) === String(id));
        await persistClinicalRecordUpdate(updateClinicalRecordSplitPayment(record, method, value));
      },
      onMarkPaid: async (id) => {
        const record = records.find((item) => String(item.id) === String(id));
        const nextRecord = markClinicalRecordFullyPaid(record);
        await persistClinicalRecordUpdate(nextRecord);
        if (nextRecord) setReceiptOrder(nextRecord);
      }
    }),
    h(ClinicalReceiptPreviewModal, { order: receiptOrder, companyProfile: data.companyProfile, inventory: specialist.services || [], electronAPI, onClose: () => setReceiptOrder(null) }),
    h(DeleteClinicalBillingModal, { record: deleteTarget, onCancel: () => setDeleteTarget(null), onConfirm: confirmDeleteRecord })
  );
}

function ReactClinicalServicesModule({ currentUser, electronAPI, initialData }) {
  const [data, setData] = React.useState(() => initialData ? ensureClinicalDataShape(initialData) : null);
  const [loading, setLoading] = React.useState(!initialData);
  const [error, setError] = React.useState(null);
  const [activeSpecialistId, setActiveSpecialistId] = React.useState(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const next = await loadClinicalServicesData(electronAPI);
      setData(next);
    } catch (err) {
      setError(err.message || "Unable to load Clinical Services.");
    } finally {
      setLoading(false);
    }
  }

  React.useEffect(() => {
    if (!initialData) load();
  }, [electronAPI]);

  function updateClinicalData(nextData) {
    const shaped = ensureClinicalDataShape(nextData);
    setData(shaped);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("silhouette-clinical-data-updated", { detail: { data: shaped } }));
    }
  }

  async function commitClinicalMutation(operation, payload, nextData) {
    setError(null);
    try {
      await mutateClinicalServices(operation, { ...(payload || {}), currentUser }, electronAPI);
      updateClinicalData(nextData);
      return { success: true };
    } catch (err) {
      const message = err.message || "Unable to save Clinical Services.";
      setError(message);
      return { success: false, error: message };
    }
  }

  if (loading && !data) return h(AssemblyLoader, { className: "react-module", panels: 6 });
  if (error && !data) return h("section", { className: "react-placeholder-view" }, h("h2", null, "Clinical Services"), h("p", null, error), h("button", { type: "button", className: "react-secondary-button", onClick: load }, "Retry"));

  const shaped = ensureClinicalDataShape(data || {});
  if (!activeSpecialistId) return h(SpecialistManagement, { data: shaped, specialists: shaped.specialists, onOpen: setActiveSpecialistId, onCommit: commitClinicalMutation });
  return h(SpecialistWorkspace, {
    data: shaped,
    specialistId: activeSpecialistId,
    currentUser,
    electronAPI,
    onBack: () => setActiveSpecialistId(null),
    onDataChange: updateClinicalData,
    onCommit: commitClinicalMutation
  });
}

module.exports = {
  ReactClinicalServicesModule,
  ClinicalReceiptPreviewModal
};

