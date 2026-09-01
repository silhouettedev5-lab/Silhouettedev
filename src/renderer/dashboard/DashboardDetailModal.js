"use strict";

const React = require("react");
const ReactDOM = require("react-dom");
const { ResponsiveTableContainer } = require("../shared/ResponsiveTableContainer");

const h = React.createElement;

function renderPortal(node) {
  if (typeof document !== "undefined" && document.body) return ReactDOM.createPortal(node, document.body);
  return node;
}

// One shared "View all"/KPI detail modal for the Dashboard: title + selected
// working-date subtitle + a scrollable table (Esc/backdrop/focus-trap close),
// fed by {columns, rows} so every Dashboard detail view (Stage E) composes
// this instead of hand-rolling its own renderPortal + modal markup.
const FOCUSABLE_SELECTOR = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

// `pagination` is optional: { page (0-indexed), totalPages, total, loading,
// onPageChange }. When present, the table's numbered rows continue across
// pages (startIndex = page * pageSize) and a Prev/Next control appears; when
// absent, behavior is identical to a plain non-paginated list.
function DashboardDetailModal({ title, subtitle, columns, rows, emptyMessage, onClose, footer, onRowClick, startIndex = 0, pagination }) {
  const closeButtonRef = React.useRef(null);
  const dialogRef = React.useRef(null);

  React.useEffect(() => {
    if (!title) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => !el.disabled);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    if (closeButtonRef.current) closeButtonRef.current.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [title, onClose]);

  if (!title) return null;

  const list = Array.isArray(rows) ? rows : [];

  return renderPortal(h("div", { className: "modal-overlay react-fullscreen-modal sil-ui-modal-overlay", onClick: onClose },
    h("div", {
      className: "modal-content dashboard-stat-modal sil-ui-detail-modal",
      onClick: (event) => event.stopPropagation(),
      role: "dialog",
      "aria-modal": "true",
      "aria-label": title,
      ref: dialogRef
    },
      h("div", { className: "dashboard-modal-header" },
        h("div", null, h("h3", null, title), subtitle ? h("p", { className: "module-muted" }, subtitle) : null),
        h("button", { type: "button", className: "sil-ui-modal-close", onClick: onClose, ref: closeButtonRef, "aria-label": "Close" }, "×")
      ),
      list.length === 0
        ? h("div", { className: "dashboard-empty" }, emptyMessage || "No records found.")
        : h(ResponsiveTableContainer, { className: "dashboard-modal-table-wrap", label: `${title} table` },
          h("table", { className: "dashboard-table sil-ui-numbered-table" },
            h("thead", null, h("tr", null,
              h("th", { className: "sil-ui-row-number-cell" }, "#"),
              columns.map((column) => h("th", {
                key: column.key,
                style: column.align === "right" ? { textAlign: "right" } : undefined
              }, column.label))
            )),
            h("tbody", null, list.map((row, index) => h("tr", {
              key: row.id || row.key || index,
              className: onRowClick ? "sil-ui-row-clickable" : undefined,
              onClick: onRowClick ? () => onRowClick(row) : undefined,
              tabIndex: onRowClick ? 0 : undefined,
              role: onRowClick ? "button" : undefined,
              onKeyDown: onRowClick ? (event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onRowClick(row);
                }
              } : undefined
            },
              h("td", { className: "sil-ui-row-number-cell" }, startIndex + index + 1),
              columns.map((column) => h("td", {
                key: column.key,
                style: column.align === "right" ? { textAlign: "right" } : undefined
              }, column.format ? column.format(row) : row[column.key])))))
          )
        ),
      pagination ? h("div", { className: "sil-ui-modal-pagination" },
        h("span", { className: "sil-ui-modal-pagination-label" },
          pagination.loading
            ? "Loading…"
            : `Page ${pagination.page + 1} of ${Math.max(1, pagination.totalPages)}${typeof pagination.total === "number" ? ` · ${pagination.total} record${pagination.total === 1 ? "" : "s"}` : ""}`
        ),
        h("div", { className: "sil-ui-modal-pagination-controls" },
          h("button", {
            type: "button",
            className: "sil-ui-button",
            disabled: pagination.loading || pagination.page <= 0,
            onClick: () => pagination.onPageChange(pagination.page - 1)
          }, "Previous"),
          h("button", {
            type: "button",
            className: "sil-ui-button",
            disabled: pagination.loading || pagination.page >= pagination.totalPages - 1,
            onClick: () => pagination.onPageChange(pagination.page + 1)
          }, "Next")
        )
      ) : null,
      footer ? h("div", { className: "modal-footer-actions" }, footer) : null
    )
  ));
}

module.exports = { DashboardDetailModal };
