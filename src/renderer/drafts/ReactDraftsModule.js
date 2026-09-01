"use strict";

const React = require("react");
const { formatCurrency } = require("../billing/billingLogic");
const { AssemblyLoader } = require("../shared/CardComponents");
const { loadDraftsData, deleteDraft: deleteDraftInStorage } = require("./storageClient");

const h = React.createElement;

function normalizeText(value) {
  return String(value || "").toLowerCase();
}

function sortDrafts(drafts, sortBy) {
  const list = [...(drafts || [])];
  if (sortBy === "name") return list.sort((a, b) => String(a.patientName || "").localeCompare(String(b.patientName || "")));
  if (sortBy === "total") return list.sort((a, b) => Number(b.total || 0) - Number(a.total || 0));
  return list.sort((a, b) => new Date(b.lastSaved || 0) - new Date(a.lastSaved || 0));
}

function filterDrafts(drafts, query, sortBy) {
  const normalized = normalizeText(query);
  const filtered = normalized
    ? (drafts || []).filter((draft) => [
      draft.patientName,
      draft.pid,
      draft.contact,
      draft.referredBy,
      draft.staffName
    ].some((value) => normalizeText(value).includes(normalized)))
    : drafts || [];
  return sortDrafts(filtered, sortBy);
}

function DraftCard({ draft, index, onContinue, onDelete }) {
  const services = (draft.selectedServices || []).map((service) => service.name || String(service)).filter(Boolean);
  return h("article", { className: "draft-card" },
    h("div", { className: "draft-card-top" },
      h("div", null,
        h("span", { className: "draft-eyebrow" }, `#${index + 1} · Step ${draft.billingStep || 1}`),
        h("h3", null, draft.patientName || "Unnamed Draft")
      ),
      h("strong", null, formatCurrency(draft.total || 0))
    ),
    h("div", { className: "draft-meta-grid" },
      h("div", null, h("span", null, "PID"), h("strong", null, draft.pid || "-")),
      h("div", null, h("span", null, "Phone"), h("strong", null, draft.contact || "-")),
      h("div", null, h("span", null, "Saved"), h("strong", null, draft.lastSaved ? new Date(draft.lastSaved).toLocaleString() : "-")),
      h("div", null, h("span", null, "Services"), h("strong", null, String(services.length)))
    ),
    h("p", null, services.length ? services.slice(0, 4).join(", ") : "No services selected yet."),
    h("div", { className: "draft-actions" },
      h("button", { type: "button", className: "react-primary-button", onClick: () => onContinue(draft) }, "Continue Draft"),
      h("button", { type: "button", className: "react-secondary-button danger", onClick: () => onDelete(draft) }, "Delete")
    )
  );
}

function ReactDraftsModule({ currentUser, electronAPI, initialData, onNavigate }) {
  const [data, setData] = React.useState(initialData || null);
  const [loading, setLoading] = React.useState(!initialData);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [query, setQuery] = React.useState("");
  const [sortBy, setSortBy] = React.useState("recent");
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
      const nextData = await loadDraftsData(electronAPI);
      if (requestId !== loadRequestRef.current) return;
      setData(nextData);
      hasLoadedRef.current = true;
    } catch (err) {
      if (requestId === loadRequestRef.current) setError(err.message || "Unable to load drafts.");
    } finally {
      if (requestId === loadRequestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }

  React.useEffect(() => { load(); }, []);

  async function deleteDraft(draft) {
    setError(null);
    try {
      const result = await deleteDraftInStorage({ id: draft.syncId, pid: draft.pid, currentUser }, electronAPI);
      if (!result || result.success === false) throw new Error(result && result.error ? result.error : "Unable to delete draft.");
      const deleted = new Set(result.deletedIds || []);
      setData((previous) => previous ? {
        ...previous,
        drafts: (previous.drafts || []).filter((item) => deleted.size ? !deleted.has(item.syncId) : item.pid !== draft.pid)
      } : previous);
      if (typeof window !== "undefined") {
        const nextCount = Math.max(0, (data && data.drafts ? data.drafts.length : 0) - Math.max(1, deleted.size));
        window.dispatchEvent(new CustomEvent("silhouette-drafts-updated", { detail: { count: nextCount } }));
      }
    } catch (err) {
      setError(err.message || "Unable to delete draft.");
    }
  }

  function continueDraft(draft) {
    if (typeof window !== "undefined" && window.sessionStorage) {
      window.sessionStorage.setItem("silhouette.resumeDraft", JSON.stringify(draft));
    }
    if (onNavigate) onNavigate("/billing");
  }

  if (loading && !data) return h(AssemblyLoader, { className: "react-module", panels: 6 });
  if (error && !data) return h("section", { className: "react-placeholder-view" }, h("h2", null, "Drafts"), h("p", null, error));

  const drafts = filterDrafts(data && data.drafts ? data.drafts : [], query, sortBy);

  return h("section", { className: "react-module react-drafts" },
    h("div", { className: "module-title-row" },
      h("div", null,
        h("h2", null, "Drafts"),
        h("p", { className: "module-muted" }, "Resume or manage unfinished billing records.")
      ),
      h("div", { className: "module-actions" },
        refreshing ? h("span", { className: "module-muted", role: "status" }, "Updating...") : null,
        h("button", { type: "button", className: "react-secondary-button", onClick: load, disabled: refreshing }, "Refresh")
      )
    ),
    error ? h("div", { className: "module-error" }, error) : null,
    h("section", { className: "module-panel" },
      h("div", { className: "module-filter-grid" },
        h("label", null, "Search Drafts", h("input", { value: query, placeholder: "Patient, PID, phone, staff...", onChange: (event) => setQuery(event.target.value) })),
        h("label", null, "Sort", h("select", { value: sortBy, onChange: (event) => setSortBy(event.target.value) },
          h("option", { value: "recent" }, "Recently Saved"),
          h("option", { value: "name" }, "Patient Name"),
          h("option", { value: "total" }, "Highest Value")
        ))
      )
    ),
    drafts.length === 0
      ? h("div", { className: "module-empty draft-empty-state" }, h("strong", null, "No drafts found"), h("span", null, "Unfinished billing records will appear here."))
      : h("div", { className: "draft-grid" }, drafts.map((draft, index) => h(DraftCard, {
        key: `${draft.pid}-${draft.lastSaved}`,
        draft,
        index,
        onContinue: continueDraft,
        onDelete: deleteDraft
      })))
  );
}

module.exports = {
  DraftCard,
  ReactDraftsModule,
  filterDrafts,
  sortDrafts
};


