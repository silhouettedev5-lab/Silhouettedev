"use strict";

const React = require("react");
const ReactDOM = require("react-dom");
const {
  addRowNumbers,
  appendAuditLog,
  canManagePR,
  createPRContact,
  deletePRContact,
  filterPRContacts,
  formatCurrency,
  getHospitalGroups,
  updatePRContact
} = require("./prLogic");
const { loadPRData } = require("./storageClient");
const { AssemblyLoader } = require("../shared/CardComponents");
const { ResponsiveTableContainer } = require("../shared/ResponsiveTableContainer");

const h = React.createElement;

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
function StatCard({ label, value, subtext }) {
  return h("div", { className: "module-stat-card" },
    h("div", { className: "module-stat-label" }, label),
    h("div", { className: "module-stat-value" }, value),
    subtext ? h("div", { className: "module-stat-subtext" }, subtext) : null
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
  const [filters, setFilters] = React.useState({ searchQuery: "", hospital: "all" });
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
  const filtered = addRowNumbers(filterPRContacts(data.prList, filters), "name");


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

  return h("section", { className: "react-module" },
    h("div", { className: "module-title-row" },
      h("h2", null, "PR Management"),
      h("div", { className: "module-actions export-action-bar" },
        h("label", { className: "export-date-field" }, "Calendar Filter", h("input", { type: "date", value: reportDate, onChange: (event) => setReportDate(event.target.value) })),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => openCsvPreview(`pr_agents_${reportDate}.csv`) }, "Download"),
        h("button", { type: "button", className: "react-secondary-button", onClick: openPRPreview }, "Export"),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => openCsvPreview(`pr_agents_excel_${reportDate}.csv`, "application/vnd.ms-excel") }, "Excel"),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => setShowHospitals((shown) => !shown) }, "Hospitals"),
        h("button", { type: "button", className: "react-primary-button", onClick: () => setShowAdd((shown) => !shown) }, showAdd ? "Cancel" : "+ Add New PR"),
        refreshing ? h("span", { className: "module-muted", role: "status" }, "Updating...") : null,
        h("button", { type: "button", className: "react-secondary-button", onClick: load, disabled: refreshing }, "Refresh")
      )
    ),
    error ? h("div", { className: "module-error" }, error) : null,
    h("div", { className: "module-stat-grid" },
      h(StatCard, { label: "Total PR Agents", value: String(stats.totalAgents), subtext: `Active: ${stats.activeAgents} | Inactive: ${stats.inactiveAgents}` }),
      h(StatCard, { label: "Top Agent of the Day", value: String(stats.topTodayCount), subtext: `${stats.topTodayName} | Year: ${stats.topYearName} (${stats.topYearCount})` }),
      h(StatCard, { label: "Top Hospital of the Day", value: String(stats.topHospitalTodayCount), subtext: `${stats.topHospitalTodayName} | Year: ${stats.topHospitalYearName} (${stats.topHospitalYearCount})` })
    ),
    showAdd ? h(PRForm, { title: "Add New Professional", onSave: create, onCancel: () => setShowAdd(false) }) : null,
    h("section", { className: "module-panel" },
      h("div", { className: "module-filter-grid" },
        h("label", null, "Search by PR Name or Phone", h("input", { value: filters.searchQuery, placeholder: "Type to search...", onChange: (event) => setFilters((prev) => ({ ...prev, searchQuery: event.target.value })) })),
        h("label", null, "Hospital", h("select", { value: filters.hospital, onChange: (event) => setFilters((prev) => ({ ...prev, hospital: event.target.value })) },
          h("option", { value: "all" }, "All Hospitals"),
          hospitals.map((item) => h("option", { key: item.hospital, value: item.hospital }, item.hospital))
        ))
      ),
      showHospitals ? h("div", { className: "module-subpanel" },
        h("h3", null, "Hospitals & PR Agents"),
        hospitals.length === 0 ? h("div", { className: "module-empty" }, "No hospitals assigned yet.") :
          h(ResponsiveTableContainer, { label: "Hospitals and PR agents table" }, h("table", { className: "module-table hospital-table" },
            h("thead", null, h("tr", null, h("th", null, "Hospital"), h("th", null, "PR Agents"), h("th", null, "Agent Count"))),
            h("tbody", null, hospitals.map((hospital) => h("tr", { key: hospital.hospital },
              h("td", null, h("strong", null, hospital.hospital)),
              h("td", null, hospital.prs.map((pr) => pr.name).join(", ")),
              h("td", null, String(hospital.prs.length))
            )))
          ))
      ) : null,
      filtered.length === 0 ? h("div", { className: "module-empty" }, "No PR contacts found.") :
        h(ResponsiveTableContainer, { label: "PR contacts table" }, h("table", { className: "module-table" },
          h("thead", null, h("tr", null, h("th", null, "PR Name"), h("th", null, "Contact Phone"), h("th", null, "Hospital"), h("th", null, "Total Referrals"), h("th", null, "Actions"))),
          h("tbody", null, filtered.map((pr) => {
            const referralCount = Number((data.referralCounts || {})[pr.name] || 0);
            return h("tr", { key: pr.id },
              h("td", null, h("strong", null, pr.displayLabel)),
              h("td", null, pr.phone),
              h("td", null, pr.hospital || "-"),
              h("td", null, String(referralCount)),
              h("td", null, h("div", { className: "module-actions" },
                h("button", { type: "button", className: "react-secondary-button", onClick: () => setEditing(pr) }, "Edit"),
                h("button", { type: "button", className: "react-secondary-button danger", onClick: () => remove(pr.id) }, "Delete")
              ))
            );
          }))
        ))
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








