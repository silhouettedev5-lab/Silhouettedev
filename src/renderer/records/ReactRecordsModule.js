"use strict";

const React = require("react");
const ReactDOM = require("react-dom");
const {
  addRowNumbers,
  buildExportCsv,
  buildReceiptViewModel,
  buildRecordView,
  calculateRecordSummary,
  filterOrders,
  formatCurrency,
  prepareDeleteRecord,
  prepareMarkFullyPaid,
  preparePaymentMethodUpdate,
  prepareSplitPaymentUpdate,
  replaceOrder,
  toDateString
} = require("./recordsLogic");
const { loadRecordsData, updatePayment, deleteRecordOrder } = require("./storageClient");
const { AssemblyLoader } = require("../shared/CardComponents");
const { DataTablePagination } = require("../shared/DataTablePagination");
const { buildReceiptHTML } = require("../billing/receiptTemplate");
const { getCachedCompanyLogo, loadCompanyLogo: loadCachedCompanyLogo } = require("../shared/companyLogoCache");

const h = React.createElement;
const RECORDS_PAGE_SIZE = 50;

function renderPortal(node) {
  if (typeof document !== "undefined" && document.body) return ReactDOM.createPortal(node, document.body);
  return node;
}

function downloadTextFile(name, content, type = "text/csv") {
  if (typeof window === "undefined" || !window.Blob) return;
  const blob = new Blob([content], { type });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.URL.revokeObjectURL(url);
}

function buildRecordsReportHtml(orders = [], title = "Patient Records") {
  const safeOrders = (orders || []).filter(Boolean);
  return `<!doctype html><html><head><title>${title}</title><style>body{font-family:Arial,sans-serif;color:#111827}table{width:100%;border-collapse:collapse}th,td{border:1px solid #d1d5db;padding:8px;text-align:left}th{background:#eff6ff}.right{text-align:right}</style></head><body><h1>${title}</h1><p>Records: <strong>${safeOrders.length}</strong></p><table><thead><tr><th>Patient</th><th>PID</th><th>Services</th><th>Total</th><th>Status</th><th>Referred By</th><th>Date</th></tr></thead><tbody>${safeOrders.map((order) => `<tr><td>${order?.patientName || ""}</td><td>${order?.pid || ""}</td><td>${(order?.services || []).map((service) => typeof service === "string" ? service : service?.name).join("; ")}</td><td class="right">${formatCurrency(order?.total || 0)}</td><td>${order?.status || ""}</td><td>${order?.referredBy || ""}</td><td>${toDateString(order?.date)}</td></tr>`).join("")}</tbody></table></body></html>`;
}

function ExportPreviewModal({ preview, onClose, onDownload }) {
  if (!preview) return null;
  return h("div", { className: "modal-overlay react-fullscreen-modal export-preview-overlay", onClick: onClose },
    h("div", { className: "modal-content module-modal export-preview-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" },
        h("div", null, h("h3", null, "Patient Records Export Preview"), h("p", { className: "module-muted" }, preview.name)),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Close")
      ),
      preview.type === "text/html" ? h("iframe", { title: "Patient records export preview", srcDoc: preview.content }) : h("pre", { className: "export-preview-text" }, preview.content),
      h("div", { className: "modal-footer-actions" },
        h("button", { type: "button", className: "react-primary-button", onClick: onDownload }, "Download"),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Cancel")
      )
    )
  );
}

function StatCard({ label, value, subtext }) {
  return h("div", { className: "records-stat-card" },
    h("div", { className: "records-stat-label" }, label),
    h("div", { className: "records-stat-value" }, value),
    subtext ? h("div", { className: "records-stat-subtext" }, subtext) : null
  );
}

function RecordCard({ order, onOpen }) {
  if (!order) return null;
  const servicesList = (order?.services || []).map((service) => typeof service === "string" ? service : service?.name).filter(Boolean).join(", ");
  const initials = order?.patientName ? order.patientName.split(" ").map((part) => part.charAt(0)).join("").toUpperCase().slice(0, 2) : "P";
  return h("button", { type: "button", className: "records-card", onClick: () => onOpen(order?.id || null) },
    h("div", { className: "records-card-avatar" }, initials),
    h("div", { className: "records-card-main" },
      h("div", { className: "records-card-title" }, order?.displayLabel || order?.patientName || "Unknown Patient"),
      h("div", { className: "records-card-meta" },
        h("span", null, `PID: ${order?.pid || "N/A"}`),
        h("span", null, `Services: ${servicesList.substring(0, 50)}${servicesList.length > 50 ? "..." : ""}`),
        h("span", null, `Referred By: ${order?.referredBy || "N/A"}`),
        h("span", null, `Staff: ${order?.staffName || "N/A"}`),
        h("span", null, `Date: ${toDateString(order?.date)}`)
      )
    ),
    h("div", { className: "records-card-side" },
      h("strong", null, formatCurrency(order?.total || 0)),
      h("span", null, order?.paymentMethod === "split" ? "SPLIT" : (order?.paymentMethod || "cash").toUpperCase()),
      h("span", { className: "records-badge" }, order?.status || "N/A"),
      h("span", { className: "records-badge" }, order?.paymentStatus === "full" ? "Full" : "Installment")
    )
  );
}

function getRecordServicesLabel(order) {
  const names = (order?.services || [])
    .map((service) => typeof service === "string" ? service : service?.name)
    .filter(Boolean);
  if (names.length === 0) return "No services";
  if (names.length === 1) return names[0];
  return `${names[0]} +${names.length - 1}`;
}

function getRecordPaymentLabel(order) {
  if (order?.paymentStatus === "full" || order?.status === "PAID") return "Paid";
  if (order?.paymentStatus === "installment") return "Installment";
  if (order?.status === "PENDING") return "Pending";
  return order?.paymentStatus || order?.status || "Unknown";
}

function RecordsTable({ records, onOpen }) {
  if (records.length === 0) {
    return h("div", { className: "records-empty sil-ui-rec-empty" }, "No records found for the selected filter.");
  }
  return h("div", { className: "sil-ui-rec-table-scroll", role: "region", "aria-label": "Patient records table", tabIndex: 0 },
    h("table", { className: "sil-ui-rec-table" },
      h("thead", null, h("tr", null,
        h("th", null, "Patient"),
        h("th", null, "PID"),
        h("th", null, "Date"),
        h("th", null, "Tests"),
        h("th", { className: "sil-ui-rec-numeric" }, "Amount"),
        h("th", null, "Payment Status"),
        h("th", null, "Processed By"),
        h("th", { className: "sil-ui-rec-actions-heading" }, "Actions")
      )),
      h("tbody", null, records.filter(Boolean).map((order) => {
        const paymentLabel = getRecordPaymentLabel(order);
        const paymentTone = String(paymentLabel).toLowerCase().replace(/\s+/g, "-");
        return h("tr", { key: String(order?.id || `${order?.pid || "record"}-${order?.date || ""}`) },
          h("td", { className: "sil-ui-rec-patient-cell" }, h("strong", null, order?.patientName || "Unknown Patient")),
          h("td", { className: "sil-ui-rec-pid-cell" }, order?.pid || "-"),
          h("td", { className: "sil-ui-rec-date-cell" }, toDateString(order?.date) || "-"),
          h("td", { className: "sil-ui-rec-tests-cell", title: (order?.services || []).map((service) => typeof service === "string" ? service : service?.name).filter(Boolean).join(", ") }, getRecordServicesLabel(order)),
          h("td", { className: "sil-ui-rec-numeric" }, formatCurrency(order?.total || 0)),
          h("td", null, h("span", { className: `sil-ui-rec-payment-badge is-${paymentTone}` }, paymentLabel)),
          h("td", { className: "sil-ui-rec-staff-cell" }, order?.staffName || "-"),
          h("td", { className: "sil-ui-rec-actions-cell" }, h("button", { type: "button", className: "react-secondary-button", onClick: () => onOpen(order?.id || null) }, "View"))
        );
      }))
    )
  );
}

function RecordsFilters({ filters, recordsViewDate, onFiltersChange, onDateChange, onClear }) {
  return h("section", { className: "records-panel sil-ui-rec-toolbar" },
    h("div", { className: "records-filter-grid" },
      h("label", null, "Filter By",
        h("select", {
          value: filters.filterType || "all",
          onChange: (event) => onFiltersChange({ filterType: event.target.value, date: "", month: "", year: "" })
        },
          h("option", { value: "all" }, "Daily View"),
          h("option", { value: "date" }, "Specific Date"),
          h("option", { value: "month" }, "Month"),
          h("option", { value: "year" }, "Year")
        )
      ),
      filters.filterType === "date" ? h("label", null, "Date",
        h("input", { type: "date", value: filters.date || "", onChange: (event) => onFiltersChange({ date: event.target.value }) })
      ) : null,
      filters.filterType === "month" ? h("label", null, "Month",
        h("input", { type: "month", value: filters.month || "", onChange: (event) => onFiltersChange({ month: event.target.value }) })
      ) : null,
      filters.filterType === "year" ? h("label", null, "Year",
        h("input", { type: "number", value: filters.year || "", placeholder: "YYYY", onChange: (event) => onFiltersChange({ year: event.target.value }) })
      ) : null,
      h("label", null, "Payment Status",
        h("select", {
          value: filters.paymentStatus || "all",
          onChange: (event) => onFiltersChange({ paymentStatus: event.target.value })
        },
          h("option", { value: "all" }, "All"),
          h("option", { value: "paid" }, "Paid"),
          h("option", { value: "installment" }, "Installment"),
          h("option", { value: "pending" }, "Pending")
        )
      ),
      h("button", { type: "button", className: "react-secondary-button", onClick: onClear }, "Clear Filters")
    ),
    h("div", { className: "records-date-row" },
      h("h3", null, filters?.searchAllRecords ? "Showing All Records" : `Records for: ${(recordsViewDate || new Date()).toLocaleDateString("en-CA")}`),
      h("input", {
        type: "date",
        value: toDateString(recordsViewDate),
        disabled: Boolean(filters?.searchAllRecords),
        onChange: (event) => onDateChange(new Date(event.target.value))
      }),
      h("button", { type: "button", className: "react-secondary-button", disabled: Boolean(filters.searchAllRecords), onClick: () => {
        const next = new Date(recordsViewDate || new Date());
        next.setDate(next.getDate() - 1);
        onDateChange(next);
      } }, "Previous Day")
    ),
    h("div", { className: "records-search-row" },
      h("label", null, "Search by Patient Name or PID",
        h("input", {
          type: "text",
          placeholder: "Type to search...",
          value: filters?.searchQuery || "",
          onChange: (event) => onFiltersChange({ searchQuery: event.target.value })
        })
      ),
      h("label", { className: "records-checkbox" },
        h("input", {
          type: "checkbox",
          checked: Boolean(filters?.searchAllRecords),
          onChange: (event) => onFiltersChange({ searchAllRecords: event.target.checked })
        }),
        "Search All Records"
      )
    )
  );
}

function RecordDetailModal({ order, companyProfile, inventory, currentUser, onClose, onDelete, onPrintReceipt, onPaymentMethodChange, onSplitChange, onMarkPaid, paymentSaving, deleteSaving }) {
  if (!order) return null;
  const view = buildRecordView(order);
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal records-detail-overlay", onClick: onClose },
    h("div", { className: "modal-content records-detail-modal records-detail-card", onClick: (event) => event.stopPropagation() },
      h("div", { className: "records-modal-header dashboard-modal-header" },
        h("h3", null, `Record Details: ${view.pid}`),
        h("div", { className: "records-actions" },
          h("button", { type: "button", className: "react-primary-button", onClick: (event) => { event.preventDefault(); event.stopPropagation(); onPrintReceipt(order); } }, "Print Receipt"),
          h("button", { type: "button", className: "react-secondary-button", onClick: (event) => { event.preventDefault(); event.stopPropagation(); onDelete(order.id); }, disabled: deleteSaving || !(currentUser && (currentUser.role === "Admin" || currentUser.role === "Staff")) }, deleteSaving ? "Deleting..." : "Delete"),
          h("button", { type: "button", className: "react-secondary-button", onClick: (event) => { event.preventDefault(); event.stopPropagation(); onClose(); } }, "Close")
        )
      ),
      h("div", { className: "records-detail-grid" },
        h("div", null, h("strong", null, "Patient: "), view.patientName),
        h("div", null, h("strong", null, "PID: "), view.pid),
        h("div", null, h("strong", null, "Phone: "), order.contact || order.phone || "N/A"),
        h("div", null, h("strong", null, "Date: "), `${view.date} at ${view.time}`),
        h("div", null, h("strong", null, "Referred By: "), view.referredBy),
        h("div", null, h("strong", null, "Hospital: "), view.hospital),
        h("div", null, h("strong", null, "Processed By: "), view.staffName),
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
        h("div", null, h("span", null, "Payment Method:"), h("select", {
          value: view.paymentMethod,
          onChange: (event) => onPaymentMethodChange(order.id, event.target.value),
          disabled: paymentSaving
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
              onChange: (event) => onSplitChange(order.id, method, event.target.value)
            })
          ))
        ) : null,
        h("div", null, h("span", null, "Amount Paid:"), h("strong", null, formatCurrency(view.amountPaid))),
        h("div", null, h("span", null, "Balance:"), h("strong", null, formatCurrency(view.balance))),
        paymentSaving ? h("p", { className: "records-payment-saving", role: "status" }, "Saving payment…") : null,
        view.hasOutstandingPayment ? h("button", { type: "button", className: "react-primary-button", onClick: () => onMarkPaid(order.id), disabled: paymentSaving }, paymentSaving ? "Saving…" : "Mark as Fully Paid & Print Receipt") : null
      )
    )
  ));
}
function DeleteRecordModal({ prepared, onCancel, onConfirm, deleting }) {
  if (!prepared || !prepared.record) return null;
  const record = prepared.record;
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal record-delete-overlay", onClick: deleting ? undefined : onCancel },
    h("div", { className: "modal-content record-delete-card", onClick: (event) => event.stopPropagation() },
      h("div", { className: "record-delete-icon" }, "!"),
      h("div", { className: "dashboard-modal-header record-delete-header" },
        h("div", null,
          h("h3", null, "Delete Patient Record"),
          h("p", null, "This action will permanently remove this patient billing record.")
        )
      ),
      h("div", { className: "record-delete-summary" },
        h("div", null, h("span", null, "Patient"), h("strong", null, record.patientName || "Unknown Patient")),
        h("div", null, h("span", null, "PID"), h("strong", null, record.pid || "-")),
        h("div", null, h("span", null, "Date"), h("strong", null, record.date || "-")),
        h("div", null, h("span", null, "Total"), h("strong", null, formatCurrency(record.total || 0)))
      ),
      h("p", { className: "record-delete-warning" }, prepared.confirmationMessage || "This action cannot be undone."),
      h("div", { className: "modal-footer-actions" },
        h("button", { type: "button", className: "react-secondary-button", onClick: onCancel, disabled: deleting }, "Cancel"),
        h("button", { type: "button", className: "react-secondary-button danger", onClick: onConfirm, disabled: deleting }, deleting ? "Deleting..." : "Delete Record")
      )
    )
  ));
}

function recordsDataCountSummary(data = {}) {
  return [
    `orders=${Array.isArray(data.orders) ? data.orders.length : 0}`,
    `total=${Number(data.total || 0)}`,
    `page=${Number(data.page || 0)}`,
    `pageSize=${Number(data.pageSize || 0)}`,
    `recordsPage=${Boolean(data.recordsPage)}`
  ].join(" ");
}

function ReceiptPreviewModal({ order, companyProfile, inventory, electronAPI, onClose }) {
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
  const receipt = buildReceiptViewModel(order, profile, inventory);
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal receipt-preview-overlay", onClick: onClose },
    h("div", { className: "modal-content receipt-preview-modal records-detail-card", onClick: (event) => event.stopPropagation() },
      h("div", { className: "records-modal-header dashboard-modal-header" },
        h("h3", null, "Receipt Preview"),
        h("button", { type: "button", className: "react-secondary-button", onClick: (event) => { event.preventDefault(); event.stopPropagation(); onClose(); } }, "Close")
      ),
      h("iframe", {
        title: "Receipt Preview",
        srcDoc: buildReceiptHTML(receipt.order, receipt.companyProfile, receipt.inventory)
      }),
      h("button", {
        type: "button",
        className: "react-primary-button",
        disabled: !logoReady,
        onClick: (event) => {
          event.preventDefault();
          event.stopPropagation();
          const frame = document.querySelector("iframe[title='Receipt Preview']");
          if (frame && frame.contentWindow) {
            frame.contentWindow.focus();
            frame.contentWindow.print();
          }
        }
      }, logoReady ? "Print" : "Preparing...")
    )
  ));
}

function ReactRecordsModule({ currentUser, electronAPI, initialData, appDate = new Date() }) {
  const [data, setData] = React.useState(initialData || null);
  const [loading, setLoading] = React.useState(!initialData);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [filters, setFilters] = React.useState({ filterType: "all", searchQuery: "", searchAllRecords: false, paymentStatus: "all" });
  const [recordsViewDate, setRecordsViewDate] = React.useState(new Date(appDate));
  const [selectedId, setSelectedId] = React.useState(null);
  const [receiptOrder, setReceiptOrder] = React.useState(null);
  const [exportPreview, setExportPreview] = React.useState(null);
  const [deletePrepared, setDeletePrepared] = React.useState(null);
  const [deletingId, setDeletingId] = React.useState(null);
  const deleteInFlightRef = React.useRef(null);
  const [successMessage, setSuccessMessage] = React.useState("");
  const [paymentSavingIds, setPaymentSavingIds] = React.useState(() => new Set());
  const paymentMutationChainsRef = React.useRef(new Map());
  const paymentWorkingOrdersRef = React.useRef(new Map());
  const [page, setPage] = React.useState(0);
  const hasLoadedRef = React.useRef(Boolean(initialData));
  const loadRequestRef = React.useRef(0);
  const serverPaged = Boolean(data && data.recordsPage);
  const recordsViewDateKey = React.useMemo(() => toDateString(recordsViewDate || new Date()), [recordsViewDate]);
  const appDateKey = React.useMemo(() => toDateString(appDate || new Date()), [appDate]);
  const filtersKey = JSON.stringify(filters);

  async function load(nextPage = page) {
    if (initialData) {
      setData(initialData);
      setLoading(false);
      hasLoadedRef.current = true;
      return;
    }
    const requestId = ++loadRequestRef.current;
    if (hasLoadedRef.current) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const nextData = await loadRecordsData(electronAPI, {
        page: nextPage,
        pageSize: RECORDS_PAGE_SIZE,
        recordsViewDate: recordsViewDateKey,
        appDate: appDateKey,
        filters
      });
      if (requestId !== loadRequestRef.current) return;
      console.info(`[LOADER] Records React state update requested ${recordsDataCountSummary(nextData)}`);
      setData(nextData);
      hasLoadedRef.current = true;
    } catch (err) {
      if (requestId === loadRequestRef.current) setError(err.message || "Unable to load records.");
    } finally {
      if (requestId === loadRequestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }

  React.useEffect(() => {
    load(page);
  }, [page, recordsViewDateKey, appDateKey, filtersKey]);

  React.useEffect(() => {
    if (!data) return;
    console.info(`[LOADER] Records React state received ${recordsDataCountSummary(data)}`);
  }, [data]);

  React.useEffect(() => {
    if (!selectedId || !data || !Array.isArray(data.orders)) return;
    const exists = data.orders.some((order) => String(order?.id) === String(selectedId));
    if (!exists) {
      setSelectedId(null);
    }
  }, [data && data.orders, selectedId]);

  React.useEffect(() => {
    if (!successMessage) return undefined;
    const timeout = setTimeout(() => setSuccessMessage(""), 3000);
    return () => clearTimeout(timeout);
  }, [successMessage]);

  function setPaymentSaving(id, saving) {
    const key = String(id);
    setPaymentSavingIds((current) => {
      const next = new Set(current);
      if (saving) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  function paymentPayload(order) {
    return {
      status: order.status,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      amountPaid: order.amountPaid,
      balance: order.balance,
      splitPayments: order.paymentMethod === "split" ? order.splitPayments : null
    };
  }

  async function applyPaymentUpdate(result) {
    if (!result.ok || !result.order) return { success: false };
    const id = String(result.order.id);
    const previous = paymentMutationChainsRef.current.get(id) || Promise.resolve();
    const nextOrder = result.order;

    // Keep the input responsive while serializing commits for this one order. The
    // SQLite command writes absolute payment values, so a repeated click cannot
    // apply a payment amount twice.
    paymentWorkingOrdersRef.current.set(id, nextOrder);
    setData((current) => ({
      ...(current || {}),
      orders: replaceOrder(Array.isArray(current?.orders) ? current.orders : [], nextOrder)
    }));
    setPaymentSaving(id, true);

    const operation = previous.catch(() => undefined).then(async () => {
      const saved = await updatePayment(id, paymentPayload(nextOrder), result.audit, currentUser, electronAPI);
      if (!saved || saved.success === false) {
        throw new Error(saved && saved.error ? saved.error : "Unable to save payment update.");
      }
      const committed = { ...nextOrder, ...(saved.payment || {}) };
      // A later keystroke may already be queued. Do not replace that newer
      // local payment draft with this earlier committed snapshot.
      if (paymentWorkingOrdersRef.current.get(id) === nextOrder) {
        setData((current) => ({
          ...(current || {}),
          orders: replaceOrder(Array.isArray(current?.orders) ? current.orders : [], committed)
        }));
      }
      return committed;
    });
    paymentMutationChainsRef.current.set(id, operation);

    try {
      const committed = await operation;
      if (paymentMutationChainsRef.current.get(id) === operation) {
        paymentMutationChainsRef.current.delete(id);
        paymentWorkingOrdersRef.current.delete(id);
        setPaymentSaving(id, false);
        setSuccessMessage("Payment updated successfully.");
      }
      return { success: true, order: committed };
    } catch (error) {
      if (paymentMutationChainsRef.current.get(id) === operation) {
        paymentMutationChainsRef.current.delete(id);
        paymentWorkingOrdersRef.current.delete(id);
        setPaymentSaving(id, false);
        setError(error.message || "Unable to save payment update.");
      }
      return { success: false, error: error.message };
    }
  }

  function handleDelete(id) {
    if (deleteInFlightRef.current) return;
    setSuccessMessage("");
    setError(null);
    const orders = Array.isArray(data?.orders) ? data.orders : [];
    const prepared = prepareDeleteRecord(orders, id, currentUser);
    if (!prepared.ok) {
      setError(prepared.message || "Unable to delete record.");
      return;
    }
    setDeletePrepared(prepared);
  }

  async function confirmDeleteRecord() {
    const prepared = deletePrepared;
    const deletedId = prepared?.record?.id;
    if (!prepared || !deletedId || deleteInFlightRef.current) return;
    deleteInFlightRef.current = String(deletedId);
    setDeletingId(String(deletedId));
    setError(null);
    try {
      const result = await deleteRecordOrder(deletedId, prepared.audit, currentUser, electronAPI);
      if (!result || result.success === false) {
        throw new Error(result && result.error ? result.error : "Unable to delete record.");
      }
      const deletedName = prepared.record.patientName || "Patient record";
      setData((current) => ({
        ...(current || {}),
        orders: (Array.isArray(current?.orders) ? current.orders : []).filter((order) => String(order?.id) !== String(deletedId)),
        total: Math.max(0, Number(current?.total || 0) - 1)
      }));
      setSelectedId(null);
      if (receiptOrder && String(receiptOrder?.id) === String(deletedId)) setReceiptOrder(null);
      setDeletePrepared(null);
      setSuccessMessage(`${deletedName} deleted successfully.`);
    } catch (error) {
      // Keep the confirmation and the visible record intact so the user can
      // retry without reconstructing a destructive action from scratch.
      setError(error.message || "Unable to delete record.");
    } finally {
      deleteInFlightRef.current = null;
      setDeletingId(null);
    }
  }

  if (loading && !data) return h(AssemblyLoader, { className: "react-records", panels: 7 });
  if (error && !data) return h("section", { className: "react-placeholder-view" }, h("h2", null, "Patient Records"), h("p", null, error), h("button", { type: "button", className: "react-secondary-button", onClick: () => setError(null) }, "Dismiss"));

  const user = currentUser || { fullName: "React Shell User", role: "Staff" };
  const canExport = Boolean(user && user.role);
  const safeData = data || {};
  const orders = Array.isArray(safeData.orders) ? safeData.orders : [];
  const summary = safeData.summary || calculateRecordSummary(orders, appDate);
  const filteredRecords = serverPaged ? addRowNumbers(orders) : addRowNumbers(filterOrders(orders, filters, recordsViewDate));
  const totalRecords = serverPaged ? Number(safeData.total || filteredRecords.length) : filteredRecords.length;
  console.info(`[LOADER] Records post-load filter sourceRows=${orders.length} displayedRows=${filteredRecords.length} total=${totalRecords} serverPaged=${serverPaged} filters=${filtersKey}`);
  const totalPages = serverPaged ? Math.max(1, Number(safeData.totalPages || 1)) : 1;
  const safePage = serverPaged ? Math.min(page, totalPages - 1) : 0;
  const selectedOrder = selectedId ? orders.find((order) => String(order?.id) === String(selectedId)) : null;

  function exportRows() {
    return filteredRecords.length ? filteredRecords : filterOrders(orders, filters, recordsViewDate);
  }

  function exportName(prefix, ext) {
    return `${prefix}_${filters?.searchAllRecords ? "all" : toDateString(recordsViewDate)}.${ext}`;
  }

  function patchFilters(patch) {
    setPage(0);
    setFilters((previous) => ({ ...previous, ...patch }));
  }

  function changeRecordsDate(nextDate) {
    setPage(0);
    setRecordsViewDate(nextDate);
  }

  return h("section", { className: "react-records" },
    h("div", { className: "records-title-row" },
      h("h2", null, "Patient Records"),
      h("div", { className: "records-actions" },
        h("label", { className: "export-date-field" }, "Calendar Filter", h("input", {
          type: "date",
          value: toDateString(recordsViewDate),
          onChange: (event) => {
            changeRecordsDate(new Date(event.target.value));
            patchFilters({ filterType: "date", date: event.target.value, searchAllRecords: false });
          }
        })),
        h("span", { className: `sil-ui-rec-status-slot${refreshing ? " is-visible" : ""}`, role: "status", "aria-live": "polite" }, refreshing ? "Updating..." : ""),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => load(page), disabled: refreshing }, "Refresh"),
        h("button", { type: "button", className: "react-secondary-button", disabled: !canExport, onClick: () => {
          if (!canExport) return;
          downloadTextFile(exportName("patient_records", "csv"), buildExportCsv(exportRows()));
        } }, "Download"),
        h("button", { type: "button", className: "react-secondary-button", disabled: !canExport, onClick: () => {
          if (!canExport) return;
          setExportPreview({ name: exportName("patient_records_report", "html"), type: "text/html", content: buildRecordsReportHtml(exportRows(), "Patient Records") });
        } }, "Export"),
        h("button", { type: "button", className: "react-secondary-button", disabled: !canExport, onClick: () => {
          if (!canExport) return;
          downloadTextFile(exportName("patient_records_excel", "csv"), buildExportCsv(exportRows()), "application/vnd.ms-excel");
        } }, "Excel")
      )
    ),
    error ? h("div", { className: "module-error" }, error) : null,
    successMessage ? h("div", { className: "module-success", role: "status" }, successMessage) : null,
    h("div", { className: "records-stat-grid" },
      h(StatCard, { label: "Patient Records", value: `${summary.monthlyRecords} / ${summary.yearlyRecords}`, subtext: "This month / This year" }),
      h(StatCard, { label: "Records Today", value: String(summary.todaysRecords), subtext: "New records for today" }),
      h(StatCard, { label: "Records Value", value: `${formatCurrency(summary.monthlyRecordsValue)} / ${formatCurrency(summary.yearlyRecordsValue)}`, subtext: "This month / This year" })
    ),
    h(RecordsFilters, {
      filters,
      recordsViewDate,
      onFiltersChange: patchFilters,
      onDateChange: changeRecordsDate,
      onClear: () => {
        setPage(0);
        setFilters({ filterType: "all", searchQuery: "", searchAllRecords: false, paymentStatus: "all" });
      }
    }),
    h("section", { className: "records-panel sil-ui-rec-table-card" },
      h("div", { className: "records-modal-header sil-ui-rec-table-header" },
        h("h3", null, `Daily Log (${totalRecords} record${totalRecords === 1 ? "" : "s"})`),
        h("button", { type: "button", className: "react-secondary-button", disabled: filteredRecords.length === 0 || filters.searchAllRecords, onClick: () => {
          const printView = filteredRecords;
          const popup = window.open("", "_blank");
          if (!popup) return;
          popup.document.write(`<html><body><h1>Patient Records</h1><p>Records for: ${filters?.searchAllRecords ? "All Records" : recordsViewDate.toLocaleDateString("en-CA")}</p><table>${printView.filter(Boolean).map((order) => `<tr><td>${order?.patientName || ""}</td><td>${order?.pid || ""}</td><td>${formatCurrency(order?.total || 0)}</td><td>${order?.status || ""}</td></tr>`).join("")}</table></body></html>`);
          popup.document.close();
          popup.print();
        } }, "Print Daily Record")
      ),
      h(RecordsTable, { records: filteredRecords, onOpen: setSelectedId }),
      serverPaged ? h(DataTablePagination, {
        page: safePage + 1,
        pageSize: RECORDS_PAGE_SIZE,
        total: totalRecords,
        totalPages,
        itemLabel: "records",
        onPageChange: (nextPage) => setPage(nextPage - 1)
      }) : null
    ),
    deletePrepared ? h(DeleteRecordModal, { prepared: deletePrepared, deleting: String(deletingId || "") === String(deletePrepared.record?.id || ""), onCancel: () => setDeletePrepared(null), onConfirm: confirmDeleteRecord }) : null,
    h(RecordDetailModal, {
      order: selectedOrder,
      companyProfile: safeData.companyProfile,
      inventory: Array.isArray(safeData.inventory) ? safeData.inventory : [],
      currentUser: user,
      paymentSaving: paymentSavingIds.has(String(selectedOrder?.id || "")),
      deleteSaving: String(deletingId || "") === String(selectedOrder?.id || ""),
      onClose: () => setSelectedId(null),
      onDelete: handleDelete,
      onPrintReceipt: setReceiptOrder,
      onPaymentMethodChange: async (id, method) => {
        const order = paymentWorkingOrdersRef.current.get(String(id)) || orders.find((item) => String(item?.id) === String(id));
        await applyPaymentUpdate(preparePaymentMethodUpdate(order, method));
      },
      onSplitChange: async (id, method, value) => {
        const order = paymentWorkingOrdersRef.current.get(String(id)) || orders.find((item) => String(item?.id) === String(id));
        await applyPaymentUpdate(prepareSplitPaymentUpdate(order, method, value));
      },
      onMarkPaid: async (id) => {
        const order = paymentWorkingOrdersRef.current.get(String(id)) || orders.find((item) => String(item?.id) === String(id));
        const result = prepareMarkFullyPaid(order);
        if (result.ok) {
          const saved = await applyPaymentUpdate(result);
          if (saved.success) setReceiptOrder(saved.order || result.order);
        }
      }
    }),
    h(ReceiptPreviewModal, {
      order: receiptOrder,
      companyProfile: safeData.companyProfile,
      inventory: Array.isArray(safeData.inventory) ? safeData.inventory : [],
      electronAPI,
      onClose: () => setReceiptOrder(null)
    }),
    exportPreview ? h(ExportPreviewModal, {
      preview: exportPreview,
      onClose: () => setExportPreview(null),
      onDownload: () => {
        downloadTextFile(exportPreview.name, exportPreview.content, exportPreview.type);
        setExportPreview(null);
      }
    }) : null
  );
}

module.exports = {
  ReactRecordsModule,
  RecordCard,
  RecordDetailModal,
  DeleteRecordModal,
  RecordsFilters,
  RecordsTable,
  ReceiptPreviewModal,
  StatCard
};






