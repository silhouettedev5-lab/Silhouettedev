"use strict";

const React = require("react");
const ReactDOM = require("react-dom");
const {
  buildAuditViewModel,
  calculateAuditStats,
  paginateAuditLogs
} = require("./auditLogic");
const { loadAuditPage } = require("./storageClient");
const { AssemblyLoader } = require("../shared/CardComponents");
const { ResponsiveTableContainer } = require("../shared/ResponsiveTableContainer");

const h = React.createElement;
const PAGE_SIZE = 10;

function renderPortal(node) {
  if (typeof document !== "undefined" && document.body) return ReactDOM.createPortal(node, document.body);
  return node;
}

function initialAuditPageFromData(initialData) {
  if (!initialData || initialData.startupOnly || !Array.isArray(initialData.auditLog)) return null;
  const pageData = paginateAuditLogs(initialData.auditLog, 0, PAGE_SIZE);
  return {
    auditLog: pageData.items,
    page: 0,
    pageSize: PAGE_SIZE,
    total: initialData.auditLog.length,
    totalPages: pageData.totalPages,
    stats: calculateAuditStats(initialData.auditLog)
  };
}

function AuditDetailModal({ view, onClose }) {
  if (!view) return null;
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal audit-detail-overlay", onClick: onClose },
    h("div", { className: "modal-content module-modal audit-detail-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" },
        h("div", null, h("h3", null, "Audit Detail"), h("p", { className: "module-muted" }, view.actionLabel)),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Close")
      ),
      h("div", { className: "audit-detail-grid" },
        h("div", null, h("span", null, "Timestamp"), h("strong", null, view.timestampDisplay)),
        h("div", null, h("span", null, "User"), h("strong", null, view.user)),
        h("div", null, h("span", null, "Role"), h("strong", null, view.role)),
        h("div", null, h("span", null, "Action"), h("strong", null, view.actionLabel))
      ),
      h("section", { className: "audit-detail-notes" }, h("span", null, "Details"), h("p", null, view.details))
    )
  ));
}
function ReactAuditModule({ currentUser, electronAPI, initialData }) {
  const initialPageData = React.useMemo(() => initialAuditPageFromData(initialData), [initialData]);
  const [data, setData] = React.useState(initialPageData);
  const [loading, setLoading] = React.useState(!initialPageData);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [filters, setFilters] = React.useState({ searchQuery: "", user: "", action: "", startDate: "", endDate: "" });
  const [page, setPage] = React.useState(0);
  const [selected, setSelected] = React.useState(null);
  const user = currentUser || { role: "Staff" };
  const filtersKey = JSON.stringify(filters);
  const hasLoadedRef = React.useRef(Boolean(initialPageData));
  const loadRequestRef = React.useRef(0);

  async function load(nextPage = page, nextFilters = filters) {
    if (initialPageData && nextPage === 0 && filtersKey === JSON.stringify({ searchQuery: "", user: "", action: "", startDate: "", endDate: "" })) {
      setLoading(false);
      hasLoadedRef.current = true;
      return;
    }
    if (user.role !== "Admin") {
      setLoading(false);
      return;
    }
    const requestId = ++loadRequestRef.current;
    if (hasLoadedRef.current) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const nextData = await loadAuditPage(electronAPI, {
        page: nextPage,
        pageSize: PAGE_SIZE,
        filters: nextFilters
      });
      if (requestId !== loadRequestRef.current) return;
      setData(nextData);
      hasLoadedRef.current = true;
    } catch (err) {
      if (requestId === loadRequestRef.current) setError(err.message || "Unable to load audit log.");
    } finally {
      if (requestId === loadRequestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }

  React.useEffect(() => { load(page, filters); }, [page, filtersKey, user.role]);

  if (loading && !data) return h(AssemblyLoader, { className: "react-module", panels: 6 });
  if (error && !data) return h("section", { className: "react-placeholder-view" }, h("h2", null, "Application History Log"), h("p", null, error), h("button", { className: "react-secondary-button", onClick: () => setError(null) }, "Dismiss"));
  if (user.role !== "Admin") return h("section", { className: "react-placeholder-view" }, h("h2", null, "Application History Log"), h("p", null, "Access Denied: Only admins can view the history log."));

  const stats = data && data.stats ? data.stats : { totalLogs: 0, uniqueUsers: 0, uniqueActions: 0, users: [], actions: [] };
  const total = Number(data && data.total) || 0;
  const totalPages = Math.max(1, Number(data && data.totalPages) || Math.ceil(total / PAGE_SIZE) || 1);
  const safePage = Math.min(page, totalPages - 1);
  const pageData = { items: Array.isArray(data && data.auditLog) ? data.auditLog : [], totalPages };
  const selectedView = buildAuditViewModel(selected);

  function patchFilters(patch) {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(0);
  }

  return h("section", { className: "react-module" },
    h("div", { className: "module-title-row" },
      h("h2", null, "Application History Log"),
      h("div", { className: "module-actions" },
        refreshing ? h("span", { className: "module-muted", role: "status" }, "Updating...") : null,
        h("button", { type: "button", className: "react-secondary-button", onClick: load, disabled: refreshing }, "Refresh")
      )
    ),
    error ? h("div", { className: "module-error" }, error) : null,
    h("div", { className: "module-stat-grid" },
      h("div", { className: "module-stat-card" }, h("div", { className: "module-stat-label" }, "Audit Records"), h("div", { className: "module-stat-value" }, String(stats.totalLogs))),
      h("div", { className: "module-stat-card" }, h("div", { className: "module-stat-label" }, "Users"), h("div", { className: "module-stat-value" }, String(stats.uniqueUsers))),
      h("div", { className: "module-stat-card" }, h("div", { className: "module-stat-label" }, "Actions"), h("div", { className: "module-stat-value" }, String(stats.uniqueActions)))
    ),
    h("section", { className: "module-panel" },
      h("p", { className: "module-muted" }, "This log shows all significant changes made within the application. It is read-only."),
      h("div", { className: "module-filter-grid" },
        h("label", null, "Search by User or Action", h("input", { value: filters.searchQuery, onChange: (event) => patchFilters({ searchQuery: event.target.value }), placeholder: "e.g., John Doe or CREATE_BILLING" })),
        h("label", null, "Filter by User", h("select", { value: filters.user, onChange: (event) => patchFilters({ user: event.target.value }) }, h("option", { value: "" }, "All Users"), stats.users.map((item) => h("option", { key: item, value: item }, item)))),
        h("label", null, "Filter by Action", h("select", { value: filters.action, onChange: (event) => patchFilters({ action: event.target.value }) }, h("option", { value: "" }, "All Actions"), stats.actions.map((item) => h("option", { key: item, value: item }, item.replace(/_/g, " "))))),
        h("label", null, "Start Date", h("input", { type: "date", value: filters.startDate, onChange: (event) => patchFilters({ startDate: event.target.value }) })),
        h("label", null, "End Date", h("input", { type: "date", value: filters.endDate, onChange: (event) => patchFilters({ endDate: event.target.value }) })),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => patchFilters({ searchQuery: "", user: "", action: "", startDate: "", endDate: "" }) }, "Clear Filters")
      ),
      pageData.items.length === 0 ? h("div", { className: "module-empty" }, "No history records found.") :
        h(ResponsiveTableContainer, { label: "Audit log table" }, h("table", { className: "module-table" },
          h("thead", null, h("tr", null, h("th", null, "Timestamp"), h("th", null, "User"), h("th", null, "Role"), h("th", null, "Action"), h("th", null, "Details"))),
          h("tbody", null, pageData.items.map((log) => {
            const view = buildAuditViewModel(log);
            return h("tr", { key: `${log.id}-${view.timestampDisplay}`, onClick: () => setSelected(log) },
              h("td", null, view.timestampDisplay),
              h("td", null, h("strong", null, view.user)),
              h("td", null, view.role),
              h("td", null, view.actionLabel),
              h("td", null, view.details)
            );
          }))
        )),
      total > PAGE_SIZE ? h("div", { className: "module-actions end" },
        h("button", { type: "button", className: "react-secondary-button", disabled: safePage === 0, onClick: () => setPage((prev) => Math.max(0, prev - 1)) }, "Previous"),
        h("span", null, `Page ${safePage + 1} of ${pageData.totalPages}`),
        h("button", { type: "button", className: "react-secondary-button", disabled: safePage >= pageData.totalPages - 1, onClick: () => setPage((prev) => prev + 1) }, "Next")
      ) : null
    ),
    selectedView ? h(AuditDetailModal, { view: selectedView, onClose: () => setSelected(null) }) : null
  );
}

module.exports = {
  AuditDetailModal,
  ReactAuditModule
};

