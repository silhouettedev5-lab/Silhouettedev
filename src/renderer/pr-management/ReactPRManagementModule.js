"use strict";

const React = require("react");
const ReactDOM = require("react-dom");
const { Users, Award, Building2 } = require("lucide-react");
const {
  PR_PAGE_SIZE,
  appendAuditLog,
  canManagePR,
  createPRContact,
  deletePRContact,
  filterPRContacts,
  formatCurrency,
  getHospitalGroups,
  paginateRows,
  updatePRContact
} = require("./prLogic");
const { loadPRData } = require("./storageClient");
const { AssemblyLoader } = require("../shared/CardComponents");
const { DataTablePagination } = require("../shared/DataTablePagination");

const h = React.createElement;
const DEFAULT_PR_FILTERS = { searchQuery: "", hospital: "all" };

function renderPortal(node) {
  if (typeof document !== "undefined" && document.body) return ReactDOM.createPortal(node, document.body);
  return node;
}

function escapeCsv(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function buildPRCsv(prList = [], referralCounts = {}) {
  return [
    ["PR Name", "Phone", "Assigned Hospital", "Total Referrals"].map(escapeCsv).join(","),
    ...(prList || []).map((pr) => [pr.name, pr.phone, pr.hospital || "", Number(referralCounts[pr.name] || 0)].map(escapeCsv).join(","))
  ].join("\n");
}

function buildPRReportHtml(prList = [], hospitals = [], referralCounts = {}, reportDate = new Date().toISOString().slice(0, 10)) {
  const rows = [...(prList || [])].sort((a, b) => String(a.hospital || "").localeCompare(String(b.hospital || "")) || String(a.name || "").localeCompare(String(b.name || "")));
  return `<!doctype html><html><head><title>PR Agent Report</title><style>body{font-family:Arial,sans-serif;color:#111827}.section{margin-bottom:20px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #d1d5db;padding:8px;text-align:left}th{background:#eff6ff}</style></head><body><h1>PR Agent Report</h1><p>Report date: <strong>${reportDate}</strong></p><div class="section"><h2>Assigned Hospitals</h2><table><thead><tr><th>Hospital</th><th>PR Agents</th><th>Count</th></tr></thead><tbody>${hospitals.map((hospital) => `<tr><td>${hospital.hospital}</td><td>${hospital.prs.map((pr) => pr.name).join(", ")}</td><td>${hospital.prs.length}</td></tr>`).join("")}</tbody></table></div><div class="section"><h2>Full PR List</h2><table><thead><tr><th>PR Name</th><th>Phone</th><th>Assigned Hospital</th><th>Total Referrals</th></tr></thead><tbody>${rows.map((pr) => `<tr><td>${pr.name || ""}</td><td>${pr.phone || ""}</td><td>${pr.hospital || ""}</td><td>${Number(referralCounts[pr.name] || 0)}</td></tr>`).join("")}</tbody></table></div></body></html>`;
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

function ExportPreviewModal({ preview, onClose, onDownload }) {
  if (!preview) return null;
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal export-preview-overlay pr-export-overlay", onClick: onClose },
    h("div", { className: "modal-content module-modal export-preview-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" },
        h("div", null, h("h3", null, "PR Export Preview"), h("p", { className: "module-muted" }, preview.name)),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Close")
      ),
      preview.type === "text/html" ? h("iframe", { title: "PR export preview", srcDoc: preview.content }) : h("pre", { className: "export-preview-text" }, preview.content),
      h("div", { className: "modal-footer-actions" },
        h("button", { type: "button", className: "react-primary-button", onClick: onDownload }, "Download"),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Cancel")
      )
    )
  ));
}

function PREditModal({ contact, onSave, onCancel }) {
  if (!contact) return null;
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal pr-edit-overlay", onClick: onCancel },
    h("div", { className: "modal-content module-modal pr-edit-modal", onClick: (event) => event.stopPropagation() },
      h(PRForm, { title: "Edit PR Agent", contact, onSave, onCancel })
    )
  ));
}
function StatCard({ label, value, subtext, icon, tone = "blue" }) {
  return h("div", { className: `module-stat-card sil-ui-pr-kpi tone-${tone}` },
    h("div", { className: "sil-ui-pr-kpi-top" },
      icon ? h("span", { className: "sil-ui-pr-kpi-icon" }, h(icon, { size: 15, "aria-hidden": "true" })) : null,
      h("span", { className: "module-stat-label" }, label)
    ),
    h("div", { className: "module-stat-value" }, value),
    h("div", { className: "module-stat-subtext" }, subtext || " ")
  );
}

function HospitalsDropdown({ hospitals, open, onToggle, onClose }) {
  const containerRef = React.useRef(null);

  React.useEffect(() => {
    if (!open) return undefined;
    function handlePointerDown(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) onClose();
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  return h("div", { className: `sil-ui-pr-hospitals-anchor${open ? " is-open" : ""}`, ref: containerRef },
    h("button", { type: "button", className: "react-secondary-button", "aria-expanded": open, onClick: onToggle }, "Hospitals"),
    open ? h("div", { className: "sil-ui-pr-hospitals-popover", role: "dialog", "aria-label": "Hospitals and PR agents" },
      h("div", { className: "sil-ui-pr-hospitals-popover-header" },
        h("h4", null, "Hospitals & PR Agents"),
        h("button", { type: "button", className: "sil-ui-modal-close", onClick: onClose, "aria-label": "Close" }, "×")
      ),
      hospitals.length === 0 ? h("div", { className: "module-empty" }, "No hospitals assigned yet.") :
        h("div", { className: "sil-ui-pr-hospitals-list" }, hospitals.map((hospital) => h("div", { key: hospital.hospital, className: "sil-ui-pr-hospitals-row" },
          h("strong", null, hospital.hospital),
          h("span", null, hospital.prs.map((pr) => pr.name).join(", ")),
          h("small", null, `${hospital.prs.length} agent${hospital.prs.length === 1 ? "" : "s"}`)
        )))
    ) : null
  );
}

function PRForm({ title, contact, onSave, onCancel }) {
  const [form, setForm] = React.useState(contact || { name: "", phone: "", hospital: "" });
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    setForm(contact || { name: "", phone: "", hospital: "" });
    setError("");
  }, [contact && contact.id, title]);
  function submit(event) {
    event.preventDefault();
    const result = onSave(form);
    if (result && result.ok === false) setError((result.errors || ["Unable to save PR."]).join(" "));
  }
  return h("form", { className: "module-panel", onSubmit: submit },
    h("div", { className: "module-header-row" },
      h("h3", null, title),
      h("button", { type: "button", className: "react-secondary-button", onClick: onCancel }, "Cancel")
    ),
    error ? h("div", { className: "module-error" }, error) : null,
    h("div", { className: "module-form-grid" },
      h("label", null, "PR Name *", h("input", { value: form.name || "", onChange: (event) => setForm((prev) => ({ ...prev, name: event.target.value })) })),
      h("label", null, "Contact Number", h("input", { value: form.phone || "", onChange: (event) => setForm((prev) => ({ ...prev, phone: event.target.value })) })),
      h("label", null, "Hospital (Optional)", h("input", { value: form.hospital || "", onChange: (event) => setForm((prev) => ({ ...prev, hospital: event.target.value })) }))
    ),
    h("button", { type: "submit", className: "react-primary-button" }, "Save Professional")
  );
}

function ReactPRManagementModule({ currentUser, electronAPI, initialData, appDate = new Date() }) {
  const [data, setData] = React.useState(initialData || null);
  const [loading, setLoading] = React.useState(!initialData);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [filters, setFilters] = React.useState(DEFAULT_PR_FILTERS);
  const [page, setPage] = React.useState(1);
  const [showAdd, setShowAdd] = React.useState(false);
  const [editing, setEditing] = React.useState(null);
  const [showHospitals, setShowHospitals] = React.useState(false);
  const [reportDate, setReportDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [exportPreview, setExportPreview] = React.useState(null);
  const user = currentUser || { fullName: "React Shell User", role: "Staff" };
  const hasLoadedRef = React.useRef(Boolean(initialData));
  const loadRequestRef = React.useRef(0);

  async function load() {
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
      const nextData = await loadPRData(electronAPI, { date: appDate });
      if (requestId !== loadRequestRef.current) return;
      setData(nextData);
      hasLoadedRef.current = true;
    } catch (err) {
      if (requestId === loadRequestRef.current) setError(err.message || "Unable to load PR records.");
    } finally {
      if (requestId === loadRequestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }

  React.useEffect(() => { load(); }, [appDate]);

  React.useEffect(() => { setPage(1); }, [filters.searchQuery, filters.hospital]);

  async function persist(result) {
    const operation = String(result.audit?.action || "").startsWith("CREATE") ? "create" : String(result.audit?.action || "").startsWith("DELETE") ? "delete" : "update";
    const saved = await electronAPI.mutateEntity({ entity: "pr", operation, item: result.contact, audit: result.audit, currentUser: user });
    if (!saved || saved.success === false) throw new Error(saved?.error || "Unable to save PR changes.");
    const nextData = { ...data, prList: result.prList, auditLog: appendAuditLog(data.auditLog, result.audit, user) };
    setData(nextData);
    // Reload only this route's compact metrics so counts and top-agent cards
    // remain authoritative after a PR mutation without reintroducing orders.
    const refreshed = await loadPRData(electronAPI, { date: appDate });
    setData(refreshed);
    if (typeof window !== "undefined") {
      window.SilhouetteReactData = refreshed;
      window.dispatchEvent(new CustomEvent("silhouette-data-updated", { detail: { data: refreshed } }));
    }
  }

  function create(form) {
    const result = createPRContact(data.prList, form);
    if (!result.ok) return result;
    persist(result).then(() => setShowAdd(false)).catch((err) => setError(err.message));
    return result;
  }

  function update(form) {
    const result = updatePRContact(data.prList, editing.id, form);
    if (!result.ok) return result;
    persist(result).then(() => setEditing(null)).catch((err) => setError(err.message));
    return result;
  }

  async function remove(id) {
    const result = deletePRContact(data.prList, id, user);
    if (!result.ok) {
      setError((result.errors || ["Unable to delete PR."]).join(" "));
      return;
    }
    const confirmed = typeof window === "undefined" || !window.confirm ? true : window.confirm(result.confirmationMessage);
    if (confirmed) await persist(result);
  }

  if (loading && !data) return h(AssemblyLoader, { className: "react-module", panels: 7 });
  if (error && !data) return h("section", { className: "react-placeholder-view" }, h("h2", null, "PR Management"), h("p", null, error), h("button", { className: "react-secondary-button", onClick: () => setError(null) }, "Dismiss"));
  if (!canManagePR(user)) return h("section", { className: "react-placeholder-view" }, h("h2", null, "PR Management"), h("p", null, "Access Denied: You do not have permission to manage PR."));

  const stats = data.prStats || { totalAgents: data.prList.length, activeAgents: 0, inactiveAgents: data.prList.length, topTodayCount: 0, topTodayName: "N/A", topYearName: "N/A", topYearCount: 0, topHospitalTodayCount: 0, topHospitalTodayName: "N/A", topHospitalYearName: "N/A", topHospitalYearCount: 0 };
  const hospitals = getHospitalGroups(data.prList);
  const filtered = filterPRContacts(data.prList, filters);
  const paged = paginateRows(filtered, page, PR_PAGE_SIZE);

  function openCsvPreview(name, type = "text/csv") {
    setExportPreview({
      name,
      type,
      content: buildPRCsv(filtered.length ? filtered : data.prList, data.referralCounts)
    });
  }
  function openPRPreview() {
    setExportPreview({
      name: `pr_agents_${reportDate}.html`,
      type: "text/html",
      content: buildPRReportHtml(filtered.length ? filtered : data.prList, hospitals, data.referralCounts, reportDate)
    });
  }

  return h("section", { className: "react-module pr-management-module" },
    h("div", { className: "module-title-row" },
      h("div", null,
        h("h2", null, "PR Management"),
        h("p", { className: "module-muted" }, "Manage PR agents, hospital assignments, and referral totals.")
      ),
      h("div", { className: "module-actions export-action-bar" },
        h("label", { className: "export-date-field" }, "Calendar Filter", h("input", { type: "date", value: reportDate, onChange: (event) => setReportDate(event.target.value) })),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => openCsvPreview(`pr_agents_${reportDate}.csv`) }, "Download"),
        h("button", { type: "button", className: "react-secondary-button", onClick: openPRPreview }, "Export"),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => openCsvPreview(`pr_agents_excel_${reportDate}.csv`, "application/vnd.ms-excel") }, "Excel"),
        h("button", { type: "button", className: "react-secondary-button", onClick: load, disabled: refreshing }, "Refresh"),
        // This remains mounted so refresh feedback cannot reflow the wrapping
        // toolbar or push adjacent actions onto a new line.
        h("span", { className: `sil-ui-pr-status-slot${refreshing ? " is-visible" : ""}`, role: "status", "aria-live": "polite" }, refreshing ? "Updating..." : ""),
        h(HospitalsDropdown, { hospitals, open: showHospitals, onToggle: () => setShowHospitals((shown) => !shown), onClose: () => setShowHospitals(false) }),
        h("button", { type: "button", className: "react-primary-button", onClick: () => setShowAdd((shown) => !shown) }, showAdd ? "Cancel" : "+ Add New PR")
      )
    ),
    error ? h("div", { className: "module-error" }, error) : null,
    h("div", { className: "module-stat-grid" },
      h(StatCard, { label: "Total PR Agents", value: String(stats.totalAgents), subtext: `Active: ${stats.activeAgents} | Inactive: ${stats.inactiveAgents}`, icon: Users, tone: "blue" }),
      h(StatCard, { label: "Top Agent of the Day", value: stats.topTodayName === "N/A" ? "No referrals yet" : stats.topTodayName, subtext: stats.topTodayName === "N/A" ? "No agent has a referral for the selected date" : `${stats.topTodayCount} referral${stats.topTodayCount === 1 ? "" : "s"} | Year: ${stats.topYearName} (${stats.topYearCount})`, icon: Award, tone: "purple" }),
      h(StatCard, { label: "Top Hospital of the Day", value: stats.topHospitalTodayName === "N/A" ? "No referrals yet" : stats.topHospitalTodayName, subtext: stats.topHospitalTodayName === "N/A" ? "No hospital has a referral for the selected date" : `${stats.topHospitalTodayCount} referral${stats.topHospitalTodayCount === 1 ? "" : "s"} | Year: ${stats.topHospitalYearName} (${stats.topHospitalYearCount})`, icon: Building2, tone: "green" })
    ),
    showAdd ? h(PRForm, { title: "Add New Professional", onSave: create, onCancel: () => setShowAdd(false) }) : null,
    h("section", { className: "module-panel sil-ui-pr-toolbar" },
      h("div", { className: "module-filter-grid" },
        h("label", { className: "sil-ui-pr-search-field" }, "Search by PR Name or Phone", h("input", { value: filters.searchQuery, placeholder: "Type to search...", onChange: (event) => setFilters((prev) => ({ ...prev, searchQuery: event.target.value })) })),
        h("label", null, "Hospital", h("select", { value: filters.hospital, onChange: (event) => setFilters((prev) => ({ ...prev, hospital: event.target.value })) },
          h("option", { value: "all" }, "All Hospitals"),
          hospitals.map((item) => h("option", { key: item.hospital, value: item.hospital }, item.hospital))
        )),
        h("label", null, " ", h("button", { type: "button", className: "react-secondary-button", onClick: () => setFilters(DEFAULT_PR_FILTERS) }, "Reset"))
      )
    ),
    h("section", { className: "module-panel sil-ui-pr-table-card" },
      paged.rows.length === 0 ? h("div", { className: "module-empty sil-ui-pr-empty" }, "No PR agents match your filters.") :
        h("div", { className: "sil-ui-pr-table-scroll", role: "region", "aria-label": "PR contacts table", tabIndex: 0 }, h("table", { className: "module-table sil-ui-pr-table" },
          h("thead", null, h("tr", null, h("th", null, "PR Name"), h("th", null, "Contact Phone"), h("th", null, "Hospital"), h("th", { className: "sil-ui-numeric-cell" }, "Total Referrals"), h("th", null, "Actions"))),
          h("tbody", null, paged.rows.map((pr) => {
            const referralCount = Number((data.referralCounts || {})[pr.name] || 0);
            return h("tr", { key: pr.id },
              h("td", null, h("strong", null, pr.name)),
              h("td", { className: "sil-ui-pr-phone-cell" }, pr.phone),
              h("td", { className: "sil-ui-pr-hospital-cell" }, pr.hospital || "-"),
              h("td", { className: "sil-ui-numeric-cell" }, String(referralCount)),
              h("td", null, h("div", { className: "module-actions" },
                h("button", { type: "button", className: "react-secondary-button", onClick: () => setEditing(pr) }, "Edit"),
                h("button", { type: "button", className: "react-secondary-button danger", onClick: () => remove(pr.id) }, "Delete")
              ))
            );
          }))
        )),
      h(DataTablePagination, {
        page: paged.page,
        pageSize: paged.pageSize,
        total: paged.total,
        totalPages: paged.totalPages,
        onPageChange: setPage,
        itemLabel: "PR agents"
      })
    ),
    editing ? h(PREditModal, { contact: editing, onSave: update, onCancel: () => setEditing(null) }) : null,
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
  PRForm,
  ReactPRManagementModule,
  StatCard
};








