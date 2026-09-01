"use strict";

const React = require("react");

const h = React.createElement;

function buildPageList(page, totalPages) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  const keep = new Set([1, totalPages, page, page - 1, page + 1]);
  const sorted = [...keep].filter((value) => value >= 1 && value <= totalPages).sort((a, b) => a - b);
  const result = [];
  let previous = null;
  sorted.forEach((value) => {
    if (previous !== null && value - previous > 1) result.push("ellipsis-" + value);
    result.push(value);
    previous = value;
  });
  return result;
}

function DataTablePagination({ page, pageSize, total, totalPages, onPageChange, itemLabel = "records" }) {
  if (total === 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  const pages = buildPageList(page, totalPages);
  return h("div", { className: "sil-ui-data-pagination" },
    h("span", { className: "sil-ui-data-pagination-summary" }, `Showing ${start}-${end} of ${total} ${itemLabel}`),
    h("div", { className: "sil-ui-data-pagination-controls" },
      h("button", {
        type: "button",
        className: "react-secondary-button",
        disabled: page <= 1,
        onClick: () => onPageChange(page - 1)
      }, "‹ Previous"),
      h("div", { className: "sil-ui-data-pagination-pages" }, pages.map((entry) => (
        typeof entry === "number"
          ? h("button", {
            key: entry,
            type: "button",
            className: `sil-ui-data-pagination-page${entry === page ? " active" : ""}`,
            "aria-current": entry === page ? "page" : undefined,
            onClick: () => onPageChange(entry)
          }, String(entry))
          : h("span", { key: entry, className: "sil-ui-data-pagination-ellipsis" }, "…")
      ))),
      h("button", {
        type: "button",
        className: "react-secondary-button",
        disabled: page >= totalPages,
        onClick: () => onPageChange(page + 1)
      }, "Next ›")
    )
  );
}

module.exports = { DataTablePagination, buildPageList };
