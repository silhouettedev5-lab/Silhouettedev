"use strict";

const React = require("react");
const ReactDOM = require("react-dom");
const { ClipboardList, Activity, Wallet } = require("lucide-react");
const {
  INVENTORY_PAGE_SIZE,
  appendAuditLog,
  calculateInventoryStats,
  canEditInventory,
  createInventoryItem,
  deleteInventoryItem,
  filterInventory,
  formatCurrency,
  getInventoryCategories,
  paginateRows,
  renameCategory,
  updateInventoryItem
} = require("./inventoryLogic");
const { loadInventoryData } = require("./storageClient");
const { AssemblyLoader } = require("../shared/CardComponents");
const { DataTablePagination } = require("../shared/DataTablePagination");

const h = React.createElement;
const DEFAULT_INVENTORY_FILTERS = { searchQuery: "", category: "all", sortBy: "legacy", view: "all" };

function escapeCsv(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function buildInventoryCsv(inventory = []) {
  return [
    ["Test Name", "Category", "Price"].map(escapeCsv).join(","),
    ...(inventory || []).map((item) => [item.name, item.category, item.price].map(escapeCsv).join(","))
  ].join("\n");
}

function buildInventoryReportHtml(inventory = [], reportDate = new Date().toISOString().slice(0, 10)) {
  const rows = [...(inventory || [])].sort((a, b) => String(a.category || "").localeCompare(String(b.category || "")) || String(a.name || "").localeCompare(String(b.name || "")));
  return `<!doctype html><html><head><title>Inventory Report</title><style>body{font-family:Arial,sans-serif;color:#111827}table{width:100%;border-collapse:collapse}th,td{border:1px solid #d1d5db;padding:8px;text-align:left}th{background:#eff6ff}.right{text-align:right}</style></head><body><h1>Inventory Report</h1><p>Report date: <strong>${reportDate}</strong></p><table><thead><tr><th>Test Name</th><th>Category</th><th>Price</th></tr></thead><tbody>${rows.map((item) => `<tr><td>${item.name || ""}</td><td>${item.category || ""}</td><td class="right">${formatCurrency(item.price || 0)}</td></tr>`).join("")}</tbody></table></body></html>`;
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

function ExportPreviewModal({ title, preview, onClose, onDownload }) {
  if (!preview) return null;
  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal export-preview-overlay", onClick: onClose },
    h("div", { className: "modal-content module-modal export-preview-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header" },
        h("div", null, h("h3", null, title), h("p", { className: "module-muted" }, preview.name)),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Close")
      ),
      preview.type === "text/html" ? h("iframe", { title, srcDoc: preview.content }) : h("pre", { className: "export-preview-text" }, preview.content),
      h("div", { className: "modal-footer-actions" },
        h("button", { type: "button", className: "react-primary-button", onClick: onDownload }, "Download"),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Cancel")
      )
    )
  ));
}

function renderPortal(node) {
  if (typeof document !== "undefined" && document.body) return ReactDOM.createPortal(node, document.body);
  return node;
}

function StatCard({ label, value, subtext, icon, tone = "blue" }) {
  return h("div", { className: `inventory-stat-card sil-ui-inv-kpi tone-${tone}` },
    h("div", { className: "sil-ui-inv-kpi-top" },
      icon ? h("span", { className: "sil-ui-inv-kpi-icon" }, h(icon, { size: 15, "aria-hidden": "true" })) : null,
      h("span", { className: "inventory-stat-label" }, label)
    ),
    h("div", { className: "inventory-stat-value" }, value),
    h("div", { className: "inventory-stat-subtext" }, subtext || " ")
  );
}

function InventoryFilters({ filters, categories, onChange, onReset }) {
  return h("section", { className: "inventory-panel sil-ui-inv-toolbar" },
    h("div", { className: "inventory-filter-grid" },
      h("label", { className: "sil-ui-inv-search-field" }, "Search for a Test or Service",
        h("input", {
          type: "text",
          value: filters.searchQuery || "",
          placeholder: "Type to search...",
          onChange: (event) => onChange({ searchQuery: event.target.value })
        })
      ),
      h("label", null, "Category",
        h("select", {
          value: filters.category || "all",
          onChange: (event) => onChange({ category: event.target.value })
        },
          h("option", { value: "all" }, "All Categories"),
          categories.map((category) => h("option", { key: category, value: category }, category))
        )
      ),
      h("label", null, "Sort",
        h("select", {
          value: filters.sortBy || "legacy",
          onChange: (event) => onChange({ sortBy: event.target.value })
        },
          h("option", { value: "legacy" }, "Legacy Order"),
          h("option", { value: "name" }, "Name"),
          h("option", { value: "category" }, "Category"),
          h("option", { value: "price" }, "Price Low to High"),
          h("option", { value: "price-desc" }, "Price High to Low")
        )
      ),
      h("label", null, " ",
        h("button", { type: "button", className: "react-secondary-button", onClick: onReset }, "Reset")
      )
    )
  );
}

function InventoryForm({ title, item, onSave, onCancel }) {
  const [form, setForm] = React.useState(item || { name: "", category: "", price: "" });
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    setForm(item || { name: "", category: "", price: "" });
    setError("");
  }, [item && item.id, title]);

  function submit(event) {
    event.preventDefault();
    const result = onSave(form);
    if (result && result.ok === false) {
      setError((result.errors || ["Unable to save inventory item."]).join(" "));
    }
  }

  return h("form", { className: "inventory-panel", onSubmit: submit },
    h("div", { className: "inventory-modal-header" },
      h("h3", null, title),
      h("button", { type: "button", className: "react-secondary-button", onClick: onCancel }, "Cancel")
    ),
    error ? h("div", { className: "inventory-error" }, error) : null,
    h("div", { className: "inventory-form-grid" },
      h("label", null, "Test Name",
        h("input", {
          type: "text",
          value: form.name || "",
          placeholder: "e.g., ECG",
          onChange: (event) => setForm((previous) => ({ ...previous, name: event.target.value }))
        })
      ),
      h("label", null, "Category",
        h("input", {
          type: "text",
          value: form.category || "",
          placeholder: "e.g., Cardiology",
          onChange: (event) => setForm((previous) => ({ ...previous, category: event.target.value }))
        })
      ),
      h("label", null, "Price",
        h("input", {
          type: "number",
          value: form.price ?? "",
          placeholder: "e.g., 2500",
          onChange: (event) => setForm((previous) => ({ ...previous, price: event.target.value }))
        })
      )
    ),
    h("button", { type: "submit", className: "react-primary-button" }, "Save Item")
  );
}

function CategoryManagementModal({ inventory, currentCategory, onSelectCategory, onRename, onClose }) {
  const categories = getInventoryCategories(inventory);
  const selected = currentCategory || "";
  const [newName, setNewName] = React.useState(selected);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    setNewName(selected);
    setError("");
  }, [selected]);

  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal", onClick: onClose },
    h("div", { className: "modal-content inventory-category-modal react-card-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "inventory-modal-header" },
        h("h3", null, "Category Management"),
        h("button", { type: "button", className: "react-secondary-button", onClick: onClose }, "Close")
      ),
      h("div", { className: "inventory-category-modal-body" },
        h("p", { className: "inventory-muted" }, "Rename test categories across the application. This change will update all tests under the specified category."),
        h("div", { className: "inventory-category-grid" },
          h("div", { className: "sil-ui-inv-table-scroll", role: "region", "aria-label": "Inventory categories table", tabIndex: 0 }, h("table", { className: "inventory-table" },
            h("thead", null, h("tr", null,
              h("th", null, "Category Name"),
              h("th", null, "Tests"),
              h("th", null, "Actions")
            )),
            h("tbody", null, categories.map((category) => h("tr", { key: category },
              h("td", null, h("strong", null, category)),
              h("td", null, String((inventory || []).filter((item) => item?.category === category).length)),
              h("td", null, h("button", { type: "button", className: "react-secondary-button", onClick: () => onSelectCategory(category) }, "Edit"))
            )))
          )),
          selected ? h("section", { className: "inventory-category-editor" },
            h("h4", null, "Edit Category"),
            h("label", null, "Current Category Name",
              h("input", { type: "text", value: selected, readOnly: true })
            ),
            h("label", null, "New Category Name *",
              h("input", { type: "text", value: newName, onChange: (event) => setNewName(event.target.value) })
            ),
            h("p", { className: "inventory-muted" }, `Test Count: ${(inventory || []).filter((item) => item?.category === selected).length}`),
            error ? h("div", { className: "inventory-error" }, error) : null,
            h("div", { className: "inventory-actions" },
              h("button", { type: "button", className: "react-secondary-button", onClick: () => onSelectCategory("") }, "Cancel"),
              h("button", { type: "button", className: "react-primary-button", onClick: () => {
                const result = onRename(selected, newName);
                if (result && result.ok === false) setError((result.errors || ["Unable to rename category."]).join(" "));
              } }, "Save Changes")
            )
          ) : null
        )
      )
    )
  ));
}

function InventoryTable({ paged, canEdit, onEdit, onDelete }) {
  if (paged.rows.length === 0) {
    return h("div", { className: "inventory-empty sil-ui-inv-empty" }, "No tests match your filters.");
  }
  return h("div", { className: "sil-ui-inv-table-scroll", role: "region", "aria-label": "Inventory and test pricing table", tabIndex: 0 },
    h("table", { className: "inventory-table sil-ui-inv-table" },
      h("thead", null, h("tr", null,
        h("th", { className: "sil-ui-row-number-cell" }, "#"),
        h("th", null, "Test Name"),
        h("th", null, "Category"),
        h("th", { className: "right sil-ui-numeric-cell" }, "Price"),
        canEdit ? h("th", null, "Actions") : null
      )),
      h("tbody", null, paged.rows.map((item, index) => h("tr", { key: `item-${item.id}` },
        h("td", { className: "sil-ui-row-number-cell" }, ((paged.page - 1) * paged.pageSize) + index + 1),
        h("td", null, h("strong", null, item.name)),
        h("td", null, h("span", { className: "inventory-badge" }, item.category)),
        h("td", { className: "right strong sil-ui-numeric-cell" }, formatCurrency(item.price)),
        canEdit ? h("td", null,
          h("div", { className: "inventory-actions" },
            h("button", { type: "button", className: "react-secondary-button", onClick: () => onEdit(item) }, "Edit"),
            h("button", { type: "button", className: "react-secondary-button danger", onClick: () => onDelete(item.id) }, "Delete")
          )
        ) : null
      )))
    )
  );
}

function inventoryDataCountSummary(data = {}) {
  return [
    `inventory=${Array.isArray(data.inventory) ? data.inventory.length : 0}`,
    `orders=${Array.isArray(data.orders) ? data.orders.length : 0}`,
    `auditLog=${Array.isArray(data.auditLog) ? data.auditLog.length : 0}`
  ].join(" ");
}

function ReactInventoryModule({ currentUser, electronAPI, initialData, appDate = new Date() }) {
  const [data, setData] = React.useState(initialData || null);
  const [loading, setLoading] = React.useState(!initialData);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [filters, setFilters] = React.useState(DEFAULT_INVENTORY_FILTERS);
  const [page, setPage] = React.useState(1);
  const [showAddForm, setShowAddForm] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState(null);
  const [showCategories, setShowCategories] = React.useState(false);
  const [editingCategory, setEditingCategory] = React.useState("");
  const [reportDate, setReportDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [exportPreview, setExportPreview] = React.useState(null);
  const hasLoadedRef = React.useRef(Boolean(initialData));
  const loadRequestRef = React.useRef(0);

  const user = currentUser || { fullName: "React Shell User", role: "Staff" };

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
      const nextData = await loadInventoryData(electronAPI, { date: appDate });
      if (requestId !== loadRequestRef.current) return;
      console.info(`[LOADER] Inventory React state update requested ${inventoryDataCountSummary(nextData)}`);
      setData(nextData);
      hasLoadedRef.current = true;
    } catch (err) {
      if (requestId === loadRequestRef.current) setError(err.message || "Unable to load inventory.");
    } finally {
      if (requestId === loadRequestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }

  React.useEffect(() => {
    load();
  }, [appDate]);

  React.useEffect(() => {
    setPage(1);
  }, [filters.searchQuery, filters.category, filters.sortBy]);

  React.useEffect(() => {
    if (!data) return;
    console.info(`[LOADER] Inventory React state received ${inventoryDataCountSummary(data)}`);
  }, [data]);

  async function applyInventoryResult(result) {
    if (!result.ok) return result;
    const action = String(result.audit?.action || "");
    const operation = action.startsWith("CREATE") ? "create" : action.startsWith("DELETE") ? "delete" : "update";
    if (action === "RENAME_CATEGORY") {
      const changed = (data.inventory || []).filter((item, index) => String(item.category) !== String(result.inventory[index]?.category));
      for (const item of changed) {
        const replacement = result.inventory.find((entry) => String(entry.id) === String(item.id));
        const saved = await electronAPI.mutateEntity({ entity: "inventory", operation: "update", item: replacement, audit: result.audit, currentUser: user });
        if (!saved || saved.success === false) throw new Error(saved?.error || "Unable to rename category.");
      }
    } else {
      const saved = await electronAPI.mutateEntity({ entity: "inventory", operation, item: result.item, audit: result.audit, currentUser: user });
      if (!saved || saved.success === false) throw new Error(saved?.error || "Unable to save inventory changes.");
    }
    const nextData = {
      ...data,
      inventory: result.inventory,
      auditLog: appendAuditLog(data.auditLog, result.audit, user)
    };
    setData(nextData);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("silhouette-data-updated", { detail: { data: nextData } }));
    return result;
  }

  function handleCreate(item) {
    if (!canEditInventory(user)) return { ok: false, errors: ["Access Denied: You do not have permission to edit inventory."] };
    const result = createInventoryItem(data.inventory, item);
    if (!result.ok) return result;
    applyInventoryResult(result).then(() => setShowAddForm(false)).catch((err) => setError(err.message));
    return result;
  }

  function handleUpdate(item) {
    if (!canEditInventory(user)) return { ok: false, errors: ["Access Denied: You do not have permission to edit inventory."] };
    const result = updateInventoryItem(data.inventory, editingItem.id, item);
    if (!result.ok) return result;
    applyInventoryResult(result).then(() => setEditingItem(null)).catch((err) => setError(err.message));
    return result;
  }

  async function handleDelete(id) {
    const result = deleteInventoryItem(data.inventory, id, user);
    if (!result.ok) {
      setError((result.errors || ["Unable to delete inventory item."]).join(" "));
      return;
    }
    const confirmed = typeof window === "undefined" || !window.confirm ? true : window.confirm(result.confirmationMessage);
    if (!confirmed) return;
    await applyInventoryResult(result);
  }

  function handleRenameCategory(oldName, newName) {
    const result = renameCategory(data.inventory, oldName, newName);
    if (!result.ok) return result;
    applyInventoryResult(result)
      .then(() => {
        setEditingCategory("");
        setShowCategories(false);
      })
      .catch((err) => setError(err.message));
    return result;
  }

  if (loading && !data) return h(AssemblyLoader, { className: "react-inventory", panels: 7 });
  if (error && !data) return h("section", { className: "react-placeholder-view" },
    h("h2", null, "Inventory & Test Pricing"),
    h("p", null, error),
    h("button", { type: "button", className: "react-secondary-button", onClick: () => setError(null) }, "Dismiss")
  );

  const editable = canEditInventory(user);
  const filteredInventory = filterInventory(data.inventory, filters);
  console.info(`[LOADER] Inventory post-load filter sourceRows=${Array.isArray(data.inventory) ? data.inventory.length : 0} displayedRows=${filteredInventory.length} filters=${JSON.stringify(filters)}`);
  const paged = paginateRows(filteredInventory, page, INVENTORY_PAGE_SIZE);
  const categories = getInventoryCategories(data.inventory);
  const stats = data.inventoryStats
    ? {
      ...data.inventoryStats,
      totalTests: (data.inventory || []).length,
      totalCategories: getInventoryCategories(data.inventory).length
    }
    : calculateInventoryStats(data.inventory, data.orders, appDate);

  function openInventoryPreview(type = "html") {
    const source = filteredInventory.length ? filteredInventory : data.inventory;
    const preview = type === "csv"
      ? { name: `inventory_${reportDate}.csv`, type: "text/csv", content: buildInventoryCsv(source) }
      : { name: `inventory_report_${reportDate}.html`, type: "text/html", content: buildInventoryReportHtml(source, reportDate) };
    setExportPreview(preview);
  }

  return h("section", { className: "react-inventory" },
    h("div", { className: "inventory-title-row" },
      h("div", null,
        h("h2", null, "Inventory & Test Pricing"),
        h("p", { className: "module-muted" }, "Manage billable tests, categories, and pricing used across billing.")
      ),
      h("div", { className: "inventory-actions export-action-bar" },
        h("label", { className: "export-date-field" }, "Calendar Filter", h("input", { type: "date", value: reportDate, onChange: (event) => setReportDate(event.target.value) })),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => downloadTextFile(`inventory_${reportDate}.csv`, buildInventoryCsv(filteredInventory.length ? filteredInventory : data.inventory)) }, "Download"),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => openInventoryPreview("html") }, "Export"),
        h("button", { type: "button", className: "react-secondary-button", onClick: () => downloadTextFile(`inventory_excel_${reportDate}.csv`, buildInventoryCsv(filteredInventory.length ? filteredInventory : data.inventory), "application/vnd.ms-excel") }, "Excel"),
        h("button", { type: "button", className: "react-secondary-button", onClick: load, disabled: refreshing }, "Refresh"),
        // Always reserve this small status region. Mounting it only while a
        // refresh is active made the wrapping action toolbar change height.
        h("span", { className: `sil-ui-inv-status-slot${refreshing ? " is-visible" : ""}`, role: "status", "aria-live": "polite" }, refreshing ? "Updating..." : ""),
        editable ? h(React.Fragment, null,
          h("button", { type: "button", className: "react-secondary-button", onClick: () => setShowCategories(true) }, "Edit Category"),
          h("button", { type: "button", className: "react-primary-button", onClick: () => setShowAddForm((shown) => !shown) }, showAddForm ? "Cancel" : "+ Add New Test")
        ) : null
      )
    ),
    error ? h("div", { className: "module-error" }, error) : null,
    h("div", { className: "inventory-stat-grid" },
      h(StatCard, { label: "Total Tests Available", value: String(stats.totalTests), subtext: "Different test services offered", icon: ClipboardList, tone: "blue" }),
      h(StatCard, { label: "Most Done Tests", value: stats.mostDoneToday.name, subtext: `Today: ${stats.mostDoneToday.count} order${stats.mostDoneToday.count === 1 ? "" : "s"} | This Year: ${stats.mostDoneYearly.name} (${stats.mostDoneYearly.count})`, icon: Activity, tone: "cyan" }),
      h(StatCard, { label: "Revenue from Tests", value: formatCurrency(stats.dailyRevenue), subtext: `This Year: ${formatCurrency(stats.yearlyRevenue)}`, icon: Wallet, tone: "green" })
    ),
    showAddForm ? h(InventoryForm, {
      title: "Add New Inventory Item",
      onSave: handleCreate,
      onCancel: () => setShowAddForm(false)
    }) : null,
    h(InventoryFilters, {
      filters,
      categories,
      onChange: (patch) => setFilters((previous) => ({ ...previous, ...patch })),
      onReset: () => setFilters(DEFAULT_INVENTORY_FILTERS)
    }),
    h("section", { className: "inventory-panel sil-ui-inv-table-card" },
      h(InventoryTable, {
        paged,
        canEdit: editable,
        onEdit: setEditingItem,
        onDelete: handleDelete
      }),
      h(DataTablePagination, {
        page: paged.page,
        pageSize: paged.pageSize,
        total: paged.total,
        totalPages: paged.totalPages,
        onPageChange: setPage,
        itemLabel: "tests"
      })
    ),
    editingItem ? renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal", onClick: () => setEditingItem(null) },
      h("div", { className: "modal-content inventory-edit-modal react-card-modal", onClick: (event) => event.stopPropagation() },
        h(InventoryForm, {
          title: "Edit Test",
          item: editingItem,
          onSave: handleUpdate,
          onCancel: () => setEditingItem(null)
        })
      )
    )) : null,
    showCategories ? h(CategoryManagementModal, {
      inventory: data.inventory,
      currentCategory: editingCategory,
      onSelectCategory: setEditingCategory,
      onRename: handleRenameCategory,
      onClose: () => {
        setShowCategories(false);
        setEditingCategory("");
      }
    }) : null,
    exportPreview ? h(ExportPreviewModal, {
      title: "Inventory Export Preview",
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
  CategoryManagementModal,
  InventoryFilters,
  InventoryForm,
  InventoryTable,
  ReactInventoryModule,
  StatCard
};

