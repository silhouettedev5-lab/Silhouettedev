"use strict";

const React = require("react");
const ReactDOM = require("react-dom");
const {
  addServiceById,
  buildOrderFromBilling,
  calculateBillingTotals,
  createDefaultBillingData,
  ensureBillingDataShape,
  formatCurrency,
  generatePID,
  getPaymentDescription,
  prepareBillingSubmission,
  removeServiceById,
  resolvePrSelection,
  saveDraftToList,
  searchPrContacts,
  searchServices,
  selectPaymentMethodState,
  selectPaymentStatusState,
  setVipOverride,
  updateInstallmentPaymentState,
  updateSplitPaymentState
} = require("./billingLogic");
const { buildReceiptHTML } = require("./receiptTemplate");
const { loadBillingData, createBilling } = require("./storageClient");
const { createDraft, updateDraft, deleteDraft: deleteDraftInStorage } = require("../drafts/storageClient");
const { AssemblyLoader } = require("../shared/CardComponents");
const { getCachedCompanyLogo, loadCompanyLogo: loadCachedCompanyLogo } = require("../shared/companyLogoCache");

const h = React.createElement;
const WORKFLOW_KEY = "silhouette.billing.workflow";

function logBilling(label, details = "") {
  if (typeof window === "undefined" || window.__SILHOUETTE_DEBUG_PERF !== true) return;
  const suffix = details ? ` ${details}` : "";
  console.info(`[BILLING] ${label}: ${Math.round(performance.now())}ms${suffix}`);
}

function renderPortal(node) {
  if (typeof document !== "undefined" && document.body) return ReactDOM.createPortal(node, document.body);
  return node;
}

const ICONS = {
  user: "M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10",
  phone: "M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 3.1 5.2 2 2 0 0 1 5 3h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.7 2.6a2 2 0 0 1-.5 2.1L9 10.6a16 16 0 0 0 4.4 4.4l1.2-1.2a2 2 0 0 1 2.1-.5c.8.4 1.7.6 2.6.7A2 2 0 0 1 22 16.9Z",
  hash: "M4 9h16M4 15h16M10 3 8 21M16 3l-2 18",
  refresh: "M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8M18 2v4h-4M6 22v-4h4",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  hospital: "M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 21v-6h6v6M10 8h4M12 6v4",
  stethoscope: "M6 4v6a4 4 0 0 0 8 0V4M4 4h4M12 4h4M14 10a6 6 0 0 0 12 0v-1M20 16a2 2 0 1 0 0-4 2 2 0 0 0 0 4",
  search: "M21 21l-4.3-4.3M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z",
  plus: "M12 5v14M5 12h14",
  check: "M20 6 9 17l-5-5",
  cash: "M3 7h18v10H3V7Zm4 3h.01M17 14h.01M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  card: "M3 6h18v12H3V6Zm0 4h18M7 15h3",
  bank: "M3 10 12 4l9 6M5 10h14M6 10v8M10 10v8M14 10v8M18 10v8M4 18h16",
  split: "M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3M7 12h10M12 7v10",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm4 6h4M9 13h6M9 17h4",
  shield: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6l7-3Zm-3 9 2 2 4-5",
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z",
  arrowRight: "M5 12h14M13 5l7 7-7 7",
  arrowLeft: "M19 12H5M11 19l-7-7 7-7",
  x: "M18 6 6 18M6 6l12 12"
};

function Icon({ name }) {
  return h("svg", { className: "billing-icon", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, h("path", { d: ICONS[name] || ICONS.receipt }));
}

function consumeQueuedDraft() {
  if (typeof window === "undefined" || !window.sessionStorage) return null;
  const raw = window.sessionStorage.getItem("silhouette.resumeDraft");
  if (!raw) return null;
  window.sessionStorage.removeItem("silhouette.resumeDraft");
  try {
    return JSON.parse(raw);
  } catch (error) {
    return null;
  }
}

function readWorkflowState(currentUser) {
  if (typeof window === "undefined" || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(WORKFLOW_KEY);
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

function clearWorkflowState() {
  if (typeof window !== "undefined" && window.sessionStorage) window.sessionStorage.removeItem(WORKFLOW_KEY);
}

function HighlightMatch({ text, query }) {
  const value = String(text || "");
  const normalized = String(query || "").trim().toLowerCase();
  const index = normalized ? value.toLowerCase().indexOf(normalized) : -1;
  if (index < 0) return value;
  return h(React.Fragment, null, value.slice(0, index), h("mark", null, value.slice(index, index + normalized.length)), value.slice(index + normalized.length));
}

function StepIndicator({ step }) {
  const steps = [
    { label: "Patient Details", icon: "user" },
    { label: "Services", icon: "stethoscope" },
    { label: "Finalize", icon: "receipt" }
  ];
  return h("div", { className: "billing-stepper animate-slide-up" },
    h("div", { className: "billing-stepper-line" }, h("div", { className: "billing-stepper-progress", style: { width: `${((step - 1) / 2) * 100}%` } })),
    steps.map((item, index) => {
      const current = index + 1;
      const state = step > current ? "completed" : step === current ? "active" : "pending";
      return h("div", { key: item.label, className: `billing-step ${state}` },
        h("div", { className: "billing-step-marker" }, step > current ? h(Icon, { name: "check" }) : h(Icon, { name: item.icon })),
        h("div", { className: "billing-step-copy" },
          h("strong", null, step > current ? `\u2713 ${item.label}` : step === current ? `\u25CF ${item.label}` : item.label),
          h("span", null, state === "completed" ? "Completed" : state === "active" ? "In progress" : `Step ${current}`)
        )
      );
    })
  );
}

function SectionHeader({ icon, title, description, art }) {
  return h("div", { className: "billing-section-header" },
    h("div", { className: "billing-section-title-wrap" },
      h("span", { className: "billing-section-icon" }, h(Icon, { name: icon })),
      h("div", null, h("h3", null, title), h("p", null, description))
    ),
    h("div", { className: "billing-header-art", "aria-hidden": "true" }, h(Icon, { name: art || icon }), h("span", null, "+"))
  );
}

function FieldShell({ label, icon, children, action }) {
  return h("label", { className: "billing-field" },
    h("span", { className: "billing-field-top" }, h("span", null, label), action || null),
    h("span", { className: "billing-input-shell" }, h("span", { className: "billing-input-icon" }, h(Icon, { name: icon })), children)
  );
}

function BillingPageHeader({ appDate, draftCount, onOpenDrafts }) {
  const safeDate = appDate instanceof Date && !Number.isNaN(appDate.getTime()) ? appDate : new Date();
  const dateLabel = safeDate.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  return h("div", { className: "sil-ui-billing-topline" },
    h("div", { className: "sil-ui-billing-intro" },
      h("h1", null, "Billing"),
      h("p", null, "Create and process a patient bill"),
      h("div", { className: "sil-ui-working-date" },
        h("span", { className: "sil-ui-working-date-label" }, "Working date"),
        h("strong", null, dateLabel)
      )
    ),
    draftCount > 0 ? h("div", { className: "sil-ui-billing-actions" },
      h("button", { type: "button", className: "sil-ui-button", onClick: onOpenDrafts }, `Drafts (${draftCount})`)
    ) : null
  );
}

// Purely a display-mapping over fields billingLogic.js already computes
// (paymentStatus/paymentMethod/balance) - no new calculation, no change to
// how those fields are derived.
function BillingStatusBadge({ billingData }) {
  const status = (billingData.paymentStatus || "full").toLowerCase();
  const method = (billingData.paymentMethod || "cash").toLowerCase();
  const balance = Number(billingData.balance || 0);
  let label = "FULL PAYMENT";
  let tone = "full";
  if (status === "installment" && balance > 0) {
    label = method === "split" ? "SPLIT PAYMENT" : "PARTIAL PAYMENT";
    tone = method === "split" ? "split" : "partial";
  } else if (balance > 0) {
    label = "OUTSTANDING";
    tone = "outstanding";
  } else if (method === "split") {
    label = "SPLIT PAYMENT";
    tone = "split";
  }
  return h("span", { className: `sil-ui-status-badge tone-${tone}` }, label);
}

// Sticky right-side summary, visible across all three steps. Every value
// here is read directly from calculateBillingTotals(...)/billingData -
// never re-derived - so it can never disagree with the step content.
function BillSummaryCard({ billingData, vipMode }) {
  const totals = calculateBillingTotals(billingData.selectedServices, billingData.discount);
  const services = billingData.selectedServices || [];
  const splitEntries = billingData.paymentMethod === "split"
    ? Object.entries(billingData.splitPayments || {}).filter(([, value]) => Number(value) > 0)
    : [];
  return h("aside", { className: "sil-ui-bill-summary" },
    h("div", { className: "sil-ui-bill-summary-head" },
      h("h3", null, "Bill Summary"),
      vipMode ? h("span", { className: "sil-ui-vip-badge" }, "VIP") : null
    ),
    h("div", { className: "sil-ui-bill-summary-meta" }, `${services.length} test${services.length === 1 ? "" : "s"} selected`),
    services.length === 0
      ? h("div", { className: "sil-ui-empty sil-ui-empty-compact" }, "No services selected yet.")
      : h("div", { className: "sil-ui-bill-summary-services" }, services.map((service) => h("div", { className: "sil-ui-bill-summary-service-row", key: service.id || service.name },
        h("span", null, service.name),
        h("strong", null, formatCurrency(service.overridePrice != null ? service.overridePrice : service.price))
      ))),
    h("div", { className: "sil-ui-bill-summary-lines" },
      h("div", null, h("span", null, "Subtotal"), h("strong", null, formatCurrency(totals.subtotal))),
      h("div", { className: "discount" }, h("span", null, "Discount"), h("strong", null, `- ${formatCurrency(totals.discount)}`)),
      h("div", { className: "total" }, h("span", null, "Total"), h("strong", null, formatCurrency(totals.total))),
      h("div", { className: "paid" }, h("span", null, "Amount Paid"), h("strong", null, formatCurrency(billingData.amountPaid))),
      h("div", { className: "outstanding" }, h("span", null, "Outstanding"), h("strong", null, formatCurrency(billingData.balance)))
    ),
    splitEntries.length ? h("div", { className: "sil-ui-bill-summary-split" },
      splitEntries.map(([method, value]) => h("div", { key: method }, h("span", null, method.toUpperCase()), h("strong", null, formatCurrency(value))))
    ) : null,
    h("div", { className: "sil-ui-bill-summary-status" },
      h("span", null, "Payment Status"),
      h(BillingStatusBadge, { billingData })
    )
  );
}

function DraftSaveButton({ onSaveDraft, draftSaveStatus }) {
  if (!onSaveDraft) return null;
  return h("button", { type: "button", onClick: onSaveDraft, className: "billing-secondary-action sil-ui-draft-save-button", disabled: draftSaveStatus === "saving" },
    draftSaveStatus === "saving" ? "Saving Draft..." : draftSaveStatus === "saved" ? "Draft Saved" : "Save Draft"
  );
}

function PatientDetailsStep({ billingData, currentUser, prList, onChange, onNext, onCancel, onOpenAddPR, onOpenAddHospital, onSaveDraft, draftSaveStatus }) {
  const [prQuery, setPrQuery] = React.useState(billingData.referredBy || "");
  const [prDropdownOpen, setPrDropdownOpen] = React.useState(false);
  const [activePrIndex, setActivePrIndex] = React.useState(0);
  const prSearch = searchPrContacts(prList, prQuery);
  const prMatches = prSearch.matches.slice(0, 12);

  React.useEffect(() => {
    setPrQuery(billingData.referredBy || "");
  }, [billingData.referredBy]);

  function selectPR(pr) {
    setPrQuery(pr.name);
    setPrDropdownOpen(false);
    onChange({ referredBy: pr.name, referringHospital: billingData.referringHospital || pr.hospital || "" });
  }

  return h("div", { className: "billing-step-panel animate-slide-up", "data-billing-step": "patient-details" },
    h("div", { className: "billing-glass-card" },
      h(SectionHeader, { icon: "user", title: "Patient Details", description: "Enter patient information and referral details.", art: "hospital" }),
      h("div", { className: "billing-form-grid" },
        h(FieldShell, { label: "Patient Name *", icon: "user" }, h("input", { type: "text", placeholder: "Enter patient full name", value: billingData.patientName, onChange: (event) => onChange({ patientName: event.target.value, pid: event.target.value && !billingData.pid ? generatePID() : billingData.pid }) })),
        h(FieldShell, { label: "Contact Number *", icon: "phone" }, h("input", { type: "tel", placeholder: "Enter contact number", value: billingData.contact, onChange: (event) => onChange({ contact: event.target.value }) })),
        h(FieldShell, { label: "Patient ID (Auto-generated)", icon: "hash", action: h("button", { type: "button", className: "billing-inline-icon-button", onClick: () => onChange({ pid: generatePID() }), "aria-label": "Refresh patient ID" }, h(Icon, { name: "refresh" })) }, h("input", { type: "text", value: billingData.pid || "", readOnly: true })),
        h(FieldShell, { label: "Staff Name *", icon: "user" }, h("input", { type: "text", placeholder: "Your name", value: currentUser ? currentUser.fullName : billingData.staffName, readOnly: true })),
        h("div", { className: "billing-field billing-combobox-field" },
          h("span", { className: "billing-field-top" }, h("span", null, "Referred By (PR Agent)"), h("button", { type: "button", className: "billing-add-mini", onClick: onOpenAddPR, "aria-label": "Add PR Agent" }, h(Icon, { name: "plus" }))),
          h("div", { className: "billing-combobox" },
            h("span", { className: "billing-input-shell" },
              h("span", { className: "billing-input-icon" }, h(Icon, { name: "users" })),
              h("input", {
                type: "text",
                placeholder: "Search or select PR agent...",
                value: prQuery,
                onChange: (event) => {
                  setPrQuery(event.target.value);
                  setPrDropdownOpen(true);
                  setActivePrIndex(0);
                  onChange({ referredBy: event.target.value });
                },
                onFocus: () => setPrDropdownOpen(true),
                onKeyDown: (event) => {
                  if (!prQuery || prMatches.length === 0) return;
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setActivePrIndex((index) => Math.min(index + 1, prMatches.length - 1));
                  } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setActivePrIndex((index) => Math.max(index - 1, 0));
                  } else if (event.key === "Enter") {
                    event.preventDefault();
                    selectPR(prMatches[activePrIndex]);
                  }
                }
              })
            ),
            prDropdownOpen && prQuery ? h("div", { className: "billing-pr-dropdown", role: "listbox" },
              prMatches.map((pr, index) => h("button", { key: pr.id, type: "button", className: `pr-suggestion-item ${index === activePrIndex ? "active" : ""}`, onMouseDown: (event) => { event.preventDefault(); selectPR(pr); } },
                h("strong", null, h(HighlightMatch, { text: pr.name, query: prQuery })),
                h("span", null, `${pr.phone || "No phone"}${pr.hospital ? ` - ${pr.hospital}` : ""}`)
              )),
              prSearch.showAddNew ? h("div", { className: "billing-pr-empty" }, `No results for "${prQuery}"`) : null
            ) : null
          )
        ),
        h("div", { className: "billing-field" },
          h("span", { className: "billing-field-top" }, h("span", null, "Referring Hospital"), h("button", { type: "button", className: "billing-add-mini", onClick: onOpenAddHospital, "aria-label": "Add Hospital" }, h(Icon, { name: "plus" }))),
          h("span", { className: "billing-input-shell" }, h("span", { className: "billing-input-icon" }, h(Icon, { name: "hospital" })), h("input", { type: "text", placeholder: "Search or select hospital...", value: billingData.referringHospital || "", onChange: (event) => onChange({ referringHospital: event.target.value }) }))
        )
      ),
      h("div", { className: "billing-actions" },
        h("button", { onClick: onNext, className: "billing-primary-action" }, "Next: Select Services", h(Icon, { name: "arrowRight" })),
        h(DraftSaveButton, { onSaveDraft, draftSaveStatus }),
        h("button", { onClick: onCancel, className: "billing-secondary-action", title: "Cancel billing and reset form" }, h(Icon, { name: "x" }), "Cancel"),
        h("span", { className: "billing-security-note" }, h(Icon, { name: "shield" }), "All information is secure and confidential")
      )
    )
  );
}

function ServiceSelectionStep({ billingData, inventory, vipMode, onChange, onBack, onNext, onCancel, onToggleVip, onSaveDraft, draftSaveStatus }) {
  const [query, setQuery] = React.useState("");
  const [activeCategory, setActiveCategory] = React.useState("");
  const totals = calculateBillingTotals(billingData.selectedServices, billingData.discount);
  const suggestions = searchServices(inventory, query);
  const serviceResults = suggestions.filter((item) => item.name);
  const categoryResults = suggestions.filter((item) => item.category && !item.name);
  const shownServices = serviceResults.length ? serviceResults : (inventory || []).slice(0, 12);

  function serviceKey(service) {
    return String((service && (service.id ?? service.name)) || "");
  }

  function addServiceItem(item) {
    const key = serviceKey(item);
    if (!key) return billingData.selectedServices || [];
    if ((billingData.selectedServices || []).some((service) => serviceKey(service) === key)) {
      return billingData.selectedServices || [];
    }
    if (item.id !== undefined && item.id !== null) {
      const added = addServiceById(billingData.selectedServices, inventory, item.id);
      if (added !== billingData.selectedServices && added.length > (billingData.selectedServices || []).length) return added;
    }
    const price = Number(item.price ?? item.amount ?? 0) || 0;
    return [
      ...(billingData.selectedServices || []),
      {
        id: item.id ?? item.name,
        name: item.name || item.serviceName || "Unnamed Service",
        category: item.category || "General",
        price,
        originalPrice: price,
        overridePrice: null
      }
    ];
  }

  function removeServiceItem(item) {
    const key = serviceKey(item);
    if (!key) return billingData.selectedServices || [];
    return (billingData.selectedServices || []).filter((service) => serviceKey(service) !== key);
  }

  function setServices(nextServices, discount = billingData.discount) {
    const nextTotals = calculateBillingTotals(nextServices, discount);
    onChange({ selectedServices: nextServices, discount: nextTotals.discount, total: nextTotals.total });
  }

  function clearCategorySelection() {
    setQuery("");
    setActiveCategory("");
  }

  return h("div", { className: `billing-step-panel animate-slide-up ${vipMode ? "billing-vip-active" : ""}`, "data-billing-step": "services" },
    h("div", { className: "billing-glass-card" },
      h(SectionHeader, { icon: "stethoscope", title: "Services Selection", description: "Select tests and services for this patient.", art: "search" }),
      h("div", { className: "billing-services-toolbar" },
        h("label", { className: "billing-search-shell" }, h(Icon, { name: "search" }), h("input", { placeholder: "Search tests or categories...", autoComplete: "off", value: query, onChange: (event) => { setQuery(event.target.value); setActiveCategory(""); } })),
        activeCategory ? h("button", { type: "button", className: "billing-category-back", onClick: clearCategorySelection }, h(Icon, { name: "arrowLeft" }), "Back to Categories") : null,
        h("button", { className: `billing-vip-toggle ${vipMode ? "active" : ""}`, onClick: onToggleVip, "aria-pressed": vipMode ? "true" : "false" }, vipMode ? "VIP Enabled" : "Enable VIP")
      ),
      vipMode ? h("div", { className: "billing-vip-warning" }, h("strong", null, "VIP Pricing Enabled"), h("span", null, "Users are overriding standard service pricing.")) : null,
      categoryResults.length ? h("div", { className: "billing-category-pills" }, categoryResults.map((item) => h("button", { key: item.category, type: "button", className: item.category === activeCategory ? "active" : "", onClick: () => { setQuery(item.category); setActiveCategory(item.category); } }, item.category))) : null,
      h("div", { className: "billing-services-layout" },
        h("section", { className: "billing-service-cards", role: "listbox", "aria-expanded": shownServices.length > 0 ? "true" : "false" },
          shownServices.map((item) => {
            const selected = (billingData.selectedServices || []).some((service) => serviceKey(service) === serviceKey(item));
            return h("button", { key: serviceKey(item), type: "button", className: `billing-service-card ${selected ? "selected" : ""}`, onClick: () => selected ? setServices(removeServiceItem(item)) : setServices(addServiceItem(item)) },
              h("span", { className: "billing-service-card-icon" }, h(Icon, { name: selected ? "check" : "stethoscope" })),
              h("span", { className: "billing-service-card-main" }, h("strong", null, item.name), h("small", null, item.category || "General")),
              h("span", { className: "billing-service-card-price" }, formatCurrency(item.price || 0))
            );
          })
        ),
        h("aside", { className: "billing-selected-summary" },
          h("div", { className: "billing-summary-head" }, h("div", null, h("span", null, "Selected Services"), h("strong", null, String(billingData.selectedServices.length))), h("strong", null, formatCurrency(totals.total))),
          h("div", { className: "billing-selected-list" },
            billingData.selectedServices.length === 0
              ? h("div", { className: "billing-empty-state" }, "No services selected yet.")
              : billingData.selectedServices.map((service, index) => h("div", { key: service.id, className: "billing-selected-row" },
                h("span", { className: "sil-ui-row-number-cell" }, index + 1),
                h("div", null,
                  h("strong", null, service.name),
                  h("span", null, service.category || "General"),
                  vipMode ? h("span", { className: "billing-original-price" }, `Original: ${formatCurrency(service.originalPrice != null ? service.originalPrice : service.price || 0)}`) : null
                ),
                h("div", { className: "billing-selected-price" },
                  vipMode ? h("label", { className: "vip-override-field" },
                    h("span", null, "New VIP price"),
                    h("input", { type: "number", min: "0", step: "0.01", className: "vip-override-input", value: service.overridePrice != null ? service.overridePrice : "", placeholder: "Replace price", onChange: (event) => setServices(setVipOverride(billingData.selectedServices, service.id ?? service.name, event.target.value)) })
                  ) : h("strong", null, formatCurrency(service.price || 0)),
                  h("button", { type: "button", onClick: () => setServices(removeServiceById(billingData.selectedServices, service.id)), "aria-label": `Remove ${service.name}` }, h(Icon, { name: "x" }))
                )
              ))
          ),
          h("label", { className: "billing-discount-field" }, h("span", null, "Discount"), h("input", { type: "number", placeholder: "Enter discount", value: billingData.discount, onChange: (event) => setServices(billingData.selectedServices, event.target.value) })),
          h("div", { className: "billing-total-lines" },
            h("div", null, h("span", null, "Subtotal"), h("strong", null, formatCurrency(totals.subtotal))),
            h("div", null, h("span", null, "Discounts"), h("strong", null, formatCurrency(totals.discount))),
            h("div", { className: "grand" }, h("span", null, "Running Total"), h("strong", null, formatCurrency(totals.total)))
          )
        )
      ),
      h("div", { className: "billing-actions" },
        h("button", { onClick: onBack, className: "billing-secondary-action" }, h(Icon, { name: "arrowLeft" }), "Back"),
        h("button", { onClick: onNext, className: "billing-primary-action" }, "Finalize Payment", h(Icon, { name: "arrowRight" })),
        h(DraftSaveButton, { onSaveDraft, draftSaveStatus }),
        h("button", { onClick: onCancel, className: "billing-secondary-action", title: "Cancel billing and reset form" }, h(Icon, { name: "x" }), "Cancel")
      )
    )
  );
}

function BillingReceiptPreview({ billingData, companyProfile }) {
  const totals = calculateBillingTotals(billingData.selectedServices, billingData.discount);
  const paymentLabel = billingData.paymentMethod === "split" ? "Split Payment" : (billingData.paymentMethod || "cash").toUpperCase();
  return h("section", { className: "billing-receipt-preview" },
    h("div", { className: "billing-receipt-brand" },
      companyProfile.logo ? h("img", { src: companyProfile.logo, alt: "" }) : h("span", null, h(Icon, { name: "receipt" })),
      h("div", null, h("h4", null, companyProfile.name || "Silhouette Diagnostic Consultants"), h("p", null, companyProfile.address || "Medical billing receipt preview"))
    ),
    h("div", { className: "billing-receipt-grid" },
      h("div", null, h("span", null, "Patient Name"), h("strong", null, billingData.patientName || "-")),
      h("div", null, h("span", null, "Patient ID (PID)"), h("strong", null, billingData.pid || "-")),
      h("div", null, h("span", null, "Billing Date"), h("strong", null, new Date().toLocaleDateString())),
      h("div", null, h("span", null, "Payment Method"), h("strong", null, paymentLabel))
    ),
    h("div", { className: "billing-receipt-services" },
      h("div", { className: "billing-receipt-services-head" }, h("span", null, "Services Summary"), h("strong", null, `${billingData.selectedServices.length} item${billingData.selectedServices.length === 1 ? "" : "s"}`)),
      billingData.selectedServices.length ? billingData.selectedServices.map((service) => h("div", { key: service.id || service.name }, h("span", null, service.name), h("strong", null, formatCurrency(service.overridePrice != null ? service.overridePrice : service.price)))) : h("p", null, "No services selected.")
    ),
    h("div", { className: "billing-receipt-total" },
      h("span", null, "Total Amount"),
      h("strong", null, formatCurrency(totals.total))
    )
  );
}

function PaymentStep({ billingData, companyProfile, onChange, onBack, onSubmit, onCancel, isSubmitting, submitError, onSaveDraft, draftSaveStatus }) {
  const paymentMethods = [
    { id: "cash", title: "Cash", description: "Pay with cash", icon: "cash" },
    { id: "pos", title: "POS", description: "Card payment", icon: "card" },
    { id: "transfer", title: "Transfer", description: "Bank transfer", icon: "bank" },
    { id: "split", title: "Split Payment", description: "Multiple methods", icon: "split" }
  ];
  const statuses = [
    { id: "full", title: "Full Payment", description: "Complete payment now", icon: "check" },
    { id: "installment", title: "Installment", description: "Pay in installments", icon: "calendar" }
  ];

  return h("div", { className: "billing-step-panel animate-pop", "data-billing-step": "payment" },
    h("div", { className: "billing-glass-card" },
      h(SectionHeader, { icon: "card", title: "Payment Information", description: "Choose payment method and status for this billing.", art: "receipt" }),
      h("section", { className: "billing-payment-section" },
        h("h4", null, "Payment Method *"),
        h("div", { className: "billing-option-grid four" }, paymentMethods.map((method) => h("button", { key: method.id, className: `billing-option-card ${billingData.paymentMethod === method.id ? "active" : ""}`, onClick: () => onChange(selectPaymentMethodState(billingData, method.id)) },
          h("span", { className: "billing-option-icon" }, h(Icon, { name: method.icon })),
          h("strong", null, method.title),
          h("small", null, method.description),
          billingData.paymentMethod === method.id ? h("span", { className: "billing-option-check" }, h(Icon, { name: "check" })) : null
        ))),
        billingData.paymentMethod === "split" ? h("div", { className: "billing-split-panel animate-fade-in" },
          ["cash", "pos", "transfer"].map((method) => h(FieldShell, { key: method, label: method === "pos" ? "POS" : method.charAt(0).toUpperCase() + method.slice(1), icon: method === "cash" ? "cash" : method === "pos" ? "card" : "bank" },
            h("input", { type: "number", placeholder: "Enter amount", value: billingData.splitPayments[method] ? billingData.splitPayments[method] : "", onChange: (event) => onChange(updateSplitPaymentState(billingData, method, event.target.value)) })
          ))
        ) : null
      ),
      h("section", { className: "billing-payment-section" },
        h("h4", null, "Payment Status *"),
        h("div", { className: "billing-option-grid two" }, statuses.map((status) => h("button", { key: status.id, className: `billing-option-card horizontal ${billingData.paymentStatus === status.id ? "active" : ""}`, onClick: () => onChange(selectPaymentStatusState(billingData, status.id)) },
          h("span", { className: "billing-option-icon" }, h(Icon, { name: status.icon })),
          h("span", null, h("strong", null, status.title), h("small", null, status.description)),
          billingData.paymentStatus === status.id ? h("span", { className: "billing-option-check" }, h(Icon, { name: "check" })) : null
        )))
      ),
      billingData.paymentStatus === "installment" ? h("div", { className: "billing-installment-panel animate-fade-in" },
        h(FieldShell, { label: "Amount Paid", icon: "cash" }, h("input", { type: "number", placeholder: "Enter amount paid", value: billingData.amountPaid ? billingData.amountPaid : "", readOnly: billingData.paymentMethod === "split", onChange: (event) => onChange(updateInstallmentPaymentState(billingData, event.target.value)) })),
        h("strong", null, `Remaining Balance: ${formatCurrency(billingData.balance)}`)
      ) : null,
      h(BillingReceiptPreview, { billingData, companyProfile }),
      h("div", { className: "billing-actions" },
        h("button", { onClick: onBack, className: "billing-secondary-action" }, h(Icon, { name: "arrowLeft" }), "Back"),
        h("button", { onClick: onSubmit, className: "billing-primary-action", disabled: isSubmitting }, isSubmitting ? "Saving..." : "Complete Billing", h(Icon, { name: "arrowRight" })),
        h(DraftSaveButton, { onSaveDraft, draftSaveStatus }),
        h("button", { onClick: onCancel, className: "billing-secondary-action", title: "Cancel billing and reset form" }, h(Icon, { name: "x" }), "Cancel"),
        h("span", { className: "billing-security-note" }, h(Icon, { name: "shield" }), "All information is secure and confidential")
      ),
      submitError ? h("p", { className: "module-error", role: "alert" }, submitError) : null
    )
  );
}

function DuplicateWarning({ warning, onConfirm, onCancel }) {
  if (!warning) return null;
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal sil-ui-modal-overlay", onClick: onCancel },
    h("div", { className: "modal-content module-modal dashboard-stat-modal billing-react-card-modal billing-duplicate-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "billing-duplicate-hero" },
        h("div", { className: "billing-duplicate-icon" }, "!"),
        h("div", null,
          h("h3", null, "Duplicate Patient Detected"),
          h("p", null, `${warning.matches.length} matching patient record${warning.matches.length === 1 ? "" : "s"} found for today's billing.`)
        )
      ),
      h("div", { className: "billing-duplicate-list" },
        warning.matches.map((order, index) => h("article", { key: `${order.id}-${index}` },
          h("div", null,
            h("strong", null, order.patientName || "Unknown Patient"),
            h("span", null, `${order.pid || "-"} | ${order.contact || order.phone || "-"} | ${order.date || "-"}`)
          ),
          h("div", null,
            h("b", null, Number(order.total || 0).toLocaleString()),
            h("small", null, order.status || order.paymentStatus || "Record")
          )
        ))
      ),
      h("div", { className: "billing-duplicate-note" }, "Review the matches before continuing. Continuing will create a new bill even though a matching patient report already exists."),
      h("div", { className: "modal-footer-actions" },
        h("button", { className: "billing-primary-action", onClick: onConfirm }, "Continue Anyway"),
        h("button", { className: "billing-secondary-action", onClick: onCancel }, "Cancel")
      )
    )
  ));
}

function ReceiptPreview({ order, companyProfile, inventory, electronAPI, onPrint, onCancel }) {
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
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal sil-ui-modal-overlay", onClick: onCancel },
    h("div", { className: "modal-content module-modal dashboard-stat-modal billing-print-modal billing-react-card-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "billing-modal-hero" },
        h("span", { className: "billing-modal-icon" }, h(Icon, { name: "receipt" })),
        h("div", null, h("h3", null, "Print Receipt"), h("p", null, "Patient billing was saved. Print or close this receipt preview to continue."))
      ),
      h("iframe", { id: "receipt-preview-iframe", title: "Receipt Print Preview", srcDoc: buildReceiptHTML(order, profile, inventory) }),
      h("div", { className: "modal-footer-actions" },
        h("button", { className: "billing-primary-action", onClick: onPrint, disabled: !logoReady }, logoReady ? "Print Receipt" : "Preparing Receipt..."),
        h("button", { className: "billing-secondary-action", onClick: onCancel }, "Done")
      )
    )
  ));
}

function BillingSuccessPopup({ visible }) {
  if (!visible) return null;
  return renderPortal(h("div", { className: "modal-overlay billing-success-overlay react-fullscreen-modal sil-ui-modal-overlay" },
    h("div", { className: "modal-content module-modal billing-success-card" },
      h("span", { className: "billing-success-icon" }, h(Icon, { name: "check" })),
      h("h3", null, "Patient billing saved successfully"),
      h("p", null, "Starting a new billing form...")
    )
  ));
}

function ReferralQuickAddModal({ type, billingData, onSave, onClose }) {
  const [form, setForm] = React.useState({ name: type === "pr" ? (billingData.referredBy || "") : (billingData.referringHospital || ""), phone: "", hospital: billingData.referringHospital || "" });
  const title = type === "pr" ? "Add New PR Agent" : "Add New Hospital";
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal sil-ui-modal-overlay", onClick: onClose },
    h("div", { className: "modal-content module-modal dashboard-stat-modal billing-referral-modal billing-react-card-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" }, h("h3", null, title), h("button", { type: "button", className: "sil-ui-modal-close", onClick: onClose, "aria-label": "Close" }, "×")),
      h("div", { className: "module-form-grid" },
        h("label", null, type === "pr" ? "PR Agent Name" : "Hospital Name", h("input", { value: form.name, onChange: (event) => setForm((previous) => ({ ...previous, name: event.target.value })) })),
        type === "pr" ? h("label", null, "Phone", h("input", { value: form.phone, onChange: (event) => setForm((previous) => ({ ...previous, phone: event.target.value })) })) : null,
        type === "pr" ? h("label", null, "Hospital", h("input", { value: form.hospital, onChange: (event) => setForm((previous) => ({ ...previous, hospital: event.target.value })) })) : null
      ),
      h("div", { className: "modal-footer-actions" }, h("button", { type: "button", className: "billing-secondary-action", onClick: onClose }, "Cancel"), h("button", { type: "button", className: "billing-primary-action", onClick: () => onSave(form) }, "Save"))
    )
  ));
}

function BillingLeavePrompt({ patientName, onDiscard, onSaveDraft, onStay }) {
  const displayName = String(patientName || "this patient").trim() || "this patient";
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal billing-leave-overlay sil-ui-modal-overlay", onClick: onStay },
    h("div", { className: "modal-content dashboard-stat-modal billing-leave-card", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" },
        h("div", null,
          h("h3", null, "Close Billing Process?"),
          h("p", { className: "module-muted" }, `You are working on ${displayName}. Choose what should happen before leaving Billing.`)
        ),
        h("button", { type: "button", className: "sil-ui-modal-close", onClick: onStay, "aria-label": "Cancel" }, "×")
      ),
      h("div", { className: "billing-leave-actions" },
        h("button", { type: "button", className: "react-secondary-button danger", onClick: onDiscard }, "Close Without Saving"),
        h("button", { type: "button", className: "react-primary-button", onClick: onSaveDraft }, "Save To Draft"),
        h("button", { type: "button", className: "react-secondary-button", onClick: onStay }, "Stay On Billing")
      )
    )
  ));
}

function DraftLoadModal({ drafts, onContinue, onDelete, onClose }) {
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal draft-load-overlay sil-ui-modal-overlay", onClick: onClose },
    h("div", { className: "modal-content dashboard-stat-modal draft-load-card", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" },
        h("div", null, h("h3", null, "Saved Billing Drafts"), h("p", { className: "module-muted" }, "Continue or delete a saved billing draft.")),
        h("button", { type: "button", className: "sil-ui-modal-close", onClick: onClose, "aria-label": "Close" }, "×")
      ),
      drafts.length === 0 ? h("div", { className: "module-empty" }, "No saved drafts.") : h("div", { className: "draft-load-list" }, drafts.map((draft, index) => h("article", { key: `${draft.pid || draft.patientName}-${index}` },
        h("div", null,
          h("strong", null, draft.patientName || "Unnamed Patient"),
          h("span", null, `${draft.pid || "No PID"} | ${draft.contact || "No phone"} | Step ${draft.billingStep || 1}`)
        ),
        h("div", { className: "module-actions" },
          h("button", { type: "button", className: "react-primary-button", onClick: () => onContinue(draft) }, "Continue"),
          h("button", { type: "button", className: "react-secondary-button danger", onClick: () => onDelete(draft) }, "Delete")
        )
      )))
    )
  ));
}

function FloatingDraftButton({ count, hidden, onOpen, onHide }) {
  if (!count || hidden) return null;
  return h("div", { className: "floating-draft-launcher" },
    h("button", { type: "button", className: "floating-draft-main", onClick: onOpen }, `Load Draft (${count})`),
    h("button", { type: "button", className: "floating-draft-close", onClick: onHide, "aria-label": "Hide draft button" }, "x")
  );
}
function BillingModule({ currentUser, electronAPI, initialData, appDate, onComplete, onNavigate }) {
  const restored = React.useMemo(() => readWorkflowState(currentUser), []);
  const [data, setData] = React.useState(initialData || null);
  const [step, setStep] = React.useState(restored ? restored.step : 1);
  const [billingData, setBillingData] = React.useState(() => restored ? restored.billingData : createDefaultBillingData(currentUser));
  const [vipMode, setVipMode] = React.useState(restored ? restored.vipMode : false);
  const [duplicateWarning, setDuplicateWarning] = React.useState(null);
  const [duplicateOverrideConfirmed, setDuplicateOverrideConfirmed] = React.useState(false);
  const [receiptOrder, setReceiptOrder] = React.useState(null);
  const [successVisible, setSuccessVisible] = React.useState(false);
  const [referralModal, setReferralModal] = React.useState(null);
  const [leavePrompt, setLeavePrompt] = React.useState(null);
  const [draftModalOpen, setDraftModalOpen] = React.useState(false);
  const [draftButtonHidden, setDraftButtonHidden] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState("");
  const [draftError, setDraftError] = React.useState("");
  const [draftSaveStatus, setDraftSaveStatus] = React.useState("idle");
  const successTimerRef = React.useRef(null);
  const workflowTimerRef = React.useRef(null);
  const draftSaveStatusTimerRef = React.useRef(null);
  const submitInFlightRef = React.useRef(false);
  const draftMutationRef = React.useRef(new Set());

  React.useEffect(() => {
    if (initialData) return;
    loadBillingData(electronAPI).then(setData);
  }, [electronAPI, initialData]);

  React.useEffect(() => {
    const draft = consumeQueuedDraft();
    if (!draft) return;
    setBillingData(ensureBillingDataShape(draft, currentUser));
    setStep(Math.max(1, Math.min(3, Number(draft.billingStep || 1))));
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined" || !window.sessionStorage) return undefined;
    if (workflowTimerRef.current) window.clearTimeout(workflowTimerRef.current);
    workflowTimerRef.current = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(WORKFLOW_KEY, JSON.stringify({ step, vipMode, billingData }));
      } catch (error) {
        console.error("[BILLING] Failed to persist workflow state:", error);
      }
    }, 180);
    return () => {
      if (workflowTimerRef.current) window.clearTimeout(workflowTimerRef.current);
    };
  }, [step, vipMode, billingData]);

  React.useEffect(() => () => {
    if (successTimerRef.current) window.clearTimeout(successTimerRef.current);
    if (workflowTimerRef.current) window.clearTimeout(workflowTimerRef.current);
    if (draftSaveStatusTimerRef.current) window.clearTimeout(draftSaveStatusTimerRef.current);
  }, []);

  function notifyDataUpdated(nextData) {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("silhouette-data-updated", { detail: { data: nextData } }));
    }
  }

  function hasBillingProgress() {
    const shaped = ensureBillingDataShape(billingData, currentUser);
    return Boolean(shaped.patientName || shaped.pid || shaped.contact || shaped.selectedServices.length || shaped.total || shaped.discount || step > 1);
  }

  async function saveCurrentDraft(targetStep = step) {
    if (!data) return null;
    const result = saveDraftToList(data.drafts, billingData, targetStep);
    if (!result.saved) return null;
    const key = String(result.draft.syncId || result.draft.pid || result.draft.patientName);
    if (draftMutationRef.current.has(key)) return null;
    draftMutationRef.current.add(key);
    setDraftError("");
    logBilling("DRAFT_SAVE_REQUESTED", `key=${key}`);
    try {
      const operation = result.draft.syncId ? updateDraft : createDraft;
      const saved = await operation({ draft: result.draft, currentUser }, electronAPI);
      if (!saved || saved.success === false) throw new Error(saved && saved.error ? saved.error : "Unable to save draft.");
      const committedDraft = saved.draft || result.draft;
      setData((previous) => previous ? {
        ...previous,
        drafts: [...(previous.drafts || []).filter((item) => item.syncId !== committedDraft.syncId && item.pid !== committedDraft.pid), committedDraft]
      } : previous);
      notifyDataUpdated({ ...data, drafts: [...(data.drafts || []).filter((item) => item.syncId !== committedDraft.syncId && item.pid !== committedDraft.pid), committedDraft] });
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("silhouette-drafts-updated", { detail: { count: result.drafts.length } }));
      logBilling("DRAFT_SAVE_COMMITTED", `key=${committedDraft.syncId || committedDraft.pid}`);
      return committedDraft;
    } catch (error) {
      setDraftError(error && error.message ? error.message : "Unable to save draft.");
      return null;
    } finally {
      draftMutationRef.current.delete(key);
    }
  }

  // Directly-clickable "Save Draft" action bar button - calls the exact same
  // saveCurrentDraft() the leave-prompt already uses, just with its own
  // transient "Saving Draft.../Draft Saved" feedback, per the redesign's
  // Draft UX requirement. No new draft persistence path.
  async function handleSaveDraftClick() {
    setDraftSaveStatus("saving");
    const saved = await saveCurrentDraft(step);
    setDraftSaveStatus(saved ? "saved" : "idle");
    if (draftSaveStatusTimerRef.current) window.clearTimeout(draftSaveStatusTimerRef.current);
    draftSaveStatusTimerRef.current = window.setTimeout(() => setDraftSaveStatus("idle"), 2200);
  }

  async function removeDraft(draft) {
    if (!data) return;
    const key = String(draft.syncId || draft.pid || draft.patientName);
    if (draftMutationRef.current.has(key)) return;
    draftMutationRef.current.add(key);
    setDraftError("");
    try {
      const deleted = await deleteDraftInStorage({ id: draft.syncId, pid: draft.pid, currentUser }, electronAPI);
      if (!deleted || deleted.success === false) throw new Error(deleted && deleted.error ? deleted.error : "Unable to delete draft.");
      const deletedIds = new Set(deleted.deletedIds || []);
      setData((previous) => previous ? {
        ...previous,
        drafts: (previous.drafts || []).filter((item) => deletedIds.size ? !deletedIds.has(item.syncId) : item.pid !== draft.pid)
      } : previous);
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("silhouette-drafts-updated", { detail: { count: Math.max(0, (data.drafts || []).length - Math.max(1, deletedIds.size)) } }));
    } catch (error) {
      setDraftError(error && error.message ? error.message : "Unable to delete draft.");
    } finally {
      draftMutationRef.current.delete(key);
    }
  }

  function continueDraft(draft) {
    setBillingData(ensureBillingDataShape(draft, currentUser));
    setStep(Math.max(1, Math.min(3, Number(draft.billingStep || 1))));
    setDraftModalOpen(false);
  }

  async function completePendingNavigation(saveFirst) {
    const pendingPath = leavePrompt && leavePrompt.to;
    if (saveFirst && !await saveCurrentDraft(step)) return;
    clearWorkflowState();
    resetWorkflow();
    setLeavePrompt(null);
    if (pendingPath && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("silhouette-navigate-request", { detail: { path: pendingPath } }));
    }
  }
  function patchBillingData(patch) {
    setBillingData((previous) => ensureBillingDataShape({ ...previous, ...patch }, currentUser));
  }


  React.useEffect(() => {
    function handleBeforeNavigate(event) {
      if (!event || !event.detail || !event.detail.to) return;
      if (!hasBillingProgress() || receiptOrder || successVisible) return;
      event.preventDefault();
      setLeavePrompt({ to: event.detail.to });
    }
    window.addEventListener("silhouette-before-navigate", handleBeforeNavigate);
    return () => window.removeEventListener("silhouette-before-navigate", handleBeforeNavigate);
  }, [billingData, step, receiptOrder, successVisible]);
  function resetWorkflow() {
    clearWorkflowState();
    setBillingData(createDefaultBillingData(currentUser));
    setVipMode(false);
    setStep(1);
  }

  function finishCompletedBilling() {
    setReceiptOrder(null);
    setSuccessVisible(true);
    clearWorkflowState();
    if (successTimerRef.current) window.clearTimeout(successTimerRef.current);
    successTimerRef.current = window.setTimeout(() => {
      resetWorkflow();
      setSuccessVisible(false);
      if (onComplete) onComplete();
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

  async function saveQuickPR(form) {
    const name = String(form.name || "").trim();
    if (!name || !data) return;
    const result = resolvePrSelection(data.prList, { ...billingData, referringHospital: form.hospital || billingData.referringHospital }, name, form.phone);
    if (result.createdPr) {
      const api = electronAPI || (typeof window !== "undefined" && window.electronAPI);
      const saved = await api.mutateEntity({
        entity: "pr", operation: "create", item: result.createdPr, id: result.createdPr.id, currentUser,
        audit: { action: "CREATE_PR", details: `Created PR contact: ${result.createdPr.name}` }
      });
      if (!saved || saved.success === false) throw new Error((saved && saved.error) || "Unable to save PR contact.");
    }
    const nextData = { ...data, prList: result.prList };
    setData(nextData);
    setBillingData(result.billingData);
    setReferralModal(null);
  }

  async function saveQuickHospital(form) {
    const hospital = String(form.name || "").trim();
    if (!hospital || !data) return;
    const selectedPr = (data.prList || []).find((pr) => pr.name === billingData.referredBy);
    if (selectedPr) {
      const api = electronAPI || (typeof window !== "undefined" && window.electronAPI);
      const saved = await api.mutateEntity({
        entity: "pr", operation: "update", id: selectedPr.id, item: { ...selectedPr, hospital }, currentUser,
        audit: { action: "ASSIGN_PR_HOSPITAL", details: `Updated PR hospital: ${selectedPr.name}` }
      });
      if (!saved || saved.success === false) throw new Error((saved && saved.error) || "Unable to update PR hospital.");
    }
    const nextPrList = (data.prList || []).map((pr) => pr.name === billingData.referredBy ? { ...pr, hospital } : pr);
    const nextData = { ...data, prList: nextPrList };
    setData(nextData);
    setBillingData((previous) => ensureBillingDataShape({ ...previous, referringHospital: hospital }, currentUser));
    setReferralModal(null);
  }

  async function submitBilling(forceDuplicateOverride = false) {
    if (!data || submitInFlightRef.current) return;
    const prepared = prepareBillingSubmission({ billingData, orders: data.orders, prList: data.prList, duplicateOverrideConfirmed: duplicateOverrideConfirmed || forceDuplicateOverride });
    if (!prepared.ok && prepared.stage === "duplicate-warning") {
      setDuplicateWarning(prepared.duplicateWarning);
      return;
    }
    if (!prepared.ok) {
      setSubmitError(prepared.validation.message);
      return;
    }
    const order = buildOrderFromBilling({ billingData, inventory: data.inventory, prList: data.prList });
    submitInFlightRef.current = true;
    setIsSubmitting(true);
    setSubmitError("");
    logBilling("UI_SUBMIT", `orderId=${order.id}`);
    try {
      logBilling("IPC_SENT", `orderId=${order.id}`);
      const result = await createBilling({ order, currentUser }, electronAPI);
      logBilling("IPC_RESPONSE", `orderId=${order.id} success=${result && result.success !== false}`);
      if (!result || result.success === false) {
        setSubmitError((result && (result.error || result.reason)) || "Unable to save billing. Please retry.");
        return;
      }
      setData((previous) => previous ? {
        ...previous,
        orders: [...(previous.orders || []), order],
        drafts: (previous.drafts || []).filter((draft) => draft.pid !== order.pid)
      } : previous);
      setReceiptOrder(order);
      setDuplicateOverrideConfirmed(false);
      clearWorkflowState();
      logBilling("UI_SUCCESS", `orderId=${order.id}`);
    } catch (error) {
      setSubmitError(error && error.message ? error.message : "Unable to save billing. Please retry.");
    } finally {
      submitInFlightRef.current = false;
      setIsSubmitting(false);
    }
  }

  if (!data) return h(AssemblyLoader, { className: "react-billing", panels: 6 });

  return h("div", { className: "react-billing sil-ui-billing" },
    h("div", { className: "billing-workspace" },
      h(BillingPageHeader, { appDate, draftCount: (data.drafts || []).length, onOpenDrafts: () => setDraftModalOpen(true) }),
      h(StepIndicator, { step }),
      h("div", { className: "sil-ui-billing-layout" },
        h("div", { className: "sil-ui-billing-main" },
          step === 1 ? h(PatientDetailsStep, { billingData, currentUser, prList: data.prList, onChange: patchBillingData, onOpenAddPR: () => setReferralModal("pr"), onOpenAddHospital: () => setReferralModal("hospital"), onNext: () => { patchBillingData({ staffName: currentUser ? currentUser.fullName : billingData.staffName }); setStep(2); }, onCancel: resetWorkflow, onSaveDraft: handleSaveDraftClick, draftSaveStatus }) : null,
          step === 2 ? h(ServiceSelectionStep, { billingData, inventory: data.inventory, vipMode, onChange: patchBillingData, onToggleVip: () => setVipMode((value) => !value), onBack: () => setStep(1), onNext: () => { setStep(3); }, onCancel: resetWorkflow, onSaveDraft: handleSaveDraftClick, draftSaveStatus }) : null,
          step === 3 ? h(PaymentStep, { billingData, companyProfile: data.companyProfile, onChange: (next) => setBillingData(ensureBillingDataShape(next, currentUser)), onBack: () => setStep(2), onSubmit: () => submitBilling(false), onCancel: resetWorkflow, isSubmitting, submitError, onSaveDraft: handleSaveDraftClick, draftSaveStatus }) : null
        ),
        h(BillSummaryCard, { billingData, vipMode })
      ),
      h(DuplicateWarning, { warning: duplicateWarning, onConfirm: () => { setDuplicateOverrideConfirmed(true); setDuplicateWarning(null); submitBilling(true); }, onCancel: () => setDuplicateWarning(null) }),
      h(ReceiptPreview, { order: receiptOrder, companyProfile: data.companyProfile, inventory: data.inventory, electronAPI, onPrint: printReceiptAndFinish, onCancel: finishCompletedBilling }),
      h(BillingSuccessPopup, { visible: successVisible }),
      draftError ? h("div", { className: "module-error", role: "alert" }, draftError) : null,
      referralModal ? h(ReferralQuickAddModal, { type: referralModal, billingData, onClose: () => setReferralModal(null), onSave: referralModal === "pr" ? saveQuickPR : saveQuickHospital }) : null,
      leavePrompt ? h(BillingLeavePrompt, { patientName: billingData.patientName, onDiscard: () => completePendingNavigation(false), onSaveDraft: () => completePendingNavigation(true), onStay: () => setLeavePrompt(null) }) : null,
      draftModalOpen ? h(DraftLoadModal, { drafts: data.drafts || [], onContinue: continueDraft, onDelete: removeDraft, onClose: () => setDraftModalOpen(false) }) : null,
      h(FloatingDraftButton, { count: (data.drafts || []).length, hidden: draftButtonHidden, onOpen: () => setDraftModalOpen(true), onHide: () => setDraftButtonHidden(true) })
    )
  );
}

module.exports = {
  BillingModule,
  DuplicateWarning,
  BillingSuccessPopup,
  PatientDetailsStep,
  PaymentStep,
  ReceiptPreview,
  ServiceSelectionStep,
  StepIndicator
};










