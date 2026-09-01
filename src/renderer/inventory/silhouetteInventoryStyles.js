"use strict";

/**
 * Inventory & Test Pricing presentation-only visual layer, matching the
 * Dashboard/Clinical Services premium CRM table language. Scoped under
 * `.react-inventory` (already on the module root) because `.inventory-*`/
 * `.module-error` classes are shared verbatim with other legacy markup in
 * index.jsx's big stylesheet - never edited unscoped. No Inventory logic,
 * calculation, or persistence code is touched by this file.
 */
function applySilhouetteInventoryStyles() {
  if (typeof document === "undefined" || document.getElementById("silhouette-inventory-styles")) return;
  const style = document.createElement("style");
  style.id = "silhouette-inventory-styles";
  style.textContent = `
    #react-root .sil-ui-shell .react-inventory { background: transparent; box-shadow: none; border-radius: 0; padding: 0; }
    /* Header handoff: .react-shell-main's own top padding is zeroed for this
       route (see silhouetteHeaderHandoffStyles.js) so no padded, non-scrolling
       wrapper sits between the scroll container and the sticky toolbar below -
       this restores the same visual top inset directly on the title row. */
    @media (min-width: 900px) {
      #react-root .react-shell-workspace.header-handoff-shell .react-inventory .inventory-title-row { padding-top: 22px; }
    }
    #react-root .sil-ui-shell .react-inventory .inventory-title-row { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 14px; margin: 0 0 15px; }
    #react-root .sil-ui-shell .react-inventory .inventory-title-row h2 { margin: 0; color: #10235b; font-size: clamp(19px, 1.55vw, 25px); line-height: 1.1; letter-spacing: -.025em; }
    #react-root .sil-ui-shell .react-inventory .inventory-title-row .module-muted { margin: 4px 0 0; color: #7080a3; font-size: 10px; font-weight: 600; }
    #react-root .sil-ui-shell .react-inventory .module-error { margin-bottom: 12px; padding: 9px 12px; border: 1px solid #f3c6c6; border-radius: 9px; color: #b0402f; background: #fdf0ee; font-size: 10px; font-weight: 700; }

    /* --- Action toolbar: compact buttons, not giant pills --- */
    #react-root .sil-ui-shell .react-inventory .inventory-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    #react-root .sil-ui-shell .react-inventory .export-date-field {
      display: flex; align-items: center; gap: 6px; padding: 0 4px 0 10px; height: 32px;
      border: 1px solid #e4eaf5; border-radius: 8px; background: #fff; color: #445a86; font-size: 10px; font-weight: 700;
    }
    #react-root .sil-ui-shell .react-inventory .export-date-field input { border: 0; height: 30px; padding: 0 6px; font: inherit; font-size: 10px; color: #1c2d5c; background: transparent; }
    #react-root .sil-ui-shell .react-inventory .export-date-field input:focus { outline: none; }
    #react-root .sil-ui-shell .react-inventory .react-primary-button,
    #react-root .sil-ui-shell .react-inventory .react-secondary-button {
      display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 14px;
      border-radius: 9px; font: inherit; font-size: 10px; font-weight: 750; cursor: pointer;
      transition: color 200ms ease, background-color 200ms ease, border-color 200ms ease, box-shadow 200ms ease;
    }
    #react-root .sil-ui-shell .react-inventory .react-primary-button { border: 1px solid #316ced; color: #fff; background: #316ced; box-shadow: 0 4px 10px rgba(38, 99, 235, .2); }
    #react-root .sil-ui-shell .react-inventory .react-primary-button:hover { background: #1f5ee8; }
    #react-root .sil-ui-shell .react-inventory .react-secondary-button { border: 1px solid #e4eaf5; color: #335184; background: #fff; }
    #react-root .sil-ui-shell .react-inventory .react-secondary-button:hover { color: #1f5ee8; border-color: #bdd1ff; background: #f8fbff; }
    #react-root .sil-ui-shell .react-inventory .react-secondary-button.danger { color: #d9534f; border-color: #f3c6c6; }
    #react-root .sil-ui-shell .react-inventory .react-secondary-button.danger:hover { background: #fdf0ee; }
    #react-root .sil-ui-shell .react-inventory .react-secondary-button:disabled { opacity: .55; cursor: default; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-inv-status-slot {
      display: inline-flex; align-items: center; width: 82px; min-width: 82px; height: 32px;
      color: #7080a3; font-size: 10px; font-weight: 600; opacity: 0; pointer-events: none;
      transition: opacity 160ms ease;
    }
    #react-root .sil-ui-shell .react-inventory .sil-ui-inv-status-slot.is-visible { opacity: 1; }

    /* --- Summary cards: icon + label / value / factual context --- */
    #react-root .sil-ui-shell .react-inventory .inventory-stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 14px; }
    #react-root .sil-ui-shell .react-inventory .inventory-stat-card.sil-ui-inv-kpi {
      display: flex; flex-direction: column; justify-content: space-between; gap: 8px;
      min-height: 110px; max-height: 145px;
      border: 1px solid #e6ebf5; border-radius: 10px; background: #fff; padding: 12px 14px;
      box-shadow: 0 3px 10px rgba(31, 59, 117, .045);
      transition: border-color 200ms ease, box-shadow 200ms ease;
    }
    #react-root .sil-ui-shell .react-inventory .inventory-stat-card.sil-ui-inv-kpi:hover {
      border-color: #c7d9ff; box-shadow: 0 8px 18px rgba(42, 91, 183, .12); transform: translateY(-2px);
    }
    #react-root .sil-ui-shell .react-inventory .sil-ui-inv-kpi-top { display: flex; align-items: center; gap: 8px; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-inv-kpi-icon { display: grid; flex: 0 0 auto; place-items: center; width: 26px; height: 26px; border-radius: 8px; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-inv-kpi-icon svg { width: 14px; height: 14px; }
    #react-root .sil-ui-shell .react-inventory .inventory-stat-label { color: #6f7fa2; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .02em; }
    #react-root .sil-ui-shell .react-inventory .inventory-stat-value { margin-top: 0; color: #11255d; font-size: 17px; font-weight: 850; letter-spacing: -.02em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #react-root .sil-ui-shell .react-inventory .inventory-stat-subtext { color: #8692aa; font-size: 9px; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-inv-kpi.tone-blue .sil-ui-inv-kpi-icon { color: #2163ef; background: #edf4ff; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-inv-kpi.tone-cyan .sil-ui-inv-kpi-icon { color: #0891b2; background: #e6f7fb; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-inv-kpi.tone-green .sil-ui-inv-kpi-icon { color: #1d9a58; background: #eaf8ef; }

    /* --- Panels (filter toolbar / form / table card) --- */
    #react-root .sil-ui-shell .react-inventory .inventory-panel {
      border: 1px solid #e5ebf6; border-radius: 12px; background: #fff; padding: 16px;
      box-shadow: 0 3px 10px rgba(31, 59, 117, .045); margin-bottom: 14px;
    }
    #react-root .sil-ui-shell .react-inventory .inventory-modal-header,
    #react-root .sil-ui-shell .react-inventory .inventory-error { margin-bottom: 12px; }
    #react-root .sil-ui-shell .react-inventory .inventory-error { padding: 9px 12px; border: 1px solid #f3c6c6; border-radius: 9px; color: #b0402f; background: #fdf0ee; font-size: 10px; font-weight: 700; }

    /* --- Sticky filter toolbar --- */
    #react-root .sil-ui-shell .react-inventory .sil-ui-inv-toolbar { position: sticky; top: 0; z-index: 8; padding: 9px 12px; margin-bottom: 10px; }
    #react-root .sil-ui-shell .react-inventory .inventory-filter-grid { display: grid; grid-template-columns: minmax(200px, 2fr) repeat(3, minmax(140px, 1fr)); gap: 8px; align-items: end; margin: 0; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-inv-search-field { grid-column: span 1; }
    #react-root .sil-ui-shell .react-inventory .inventory-filter-grid label { display: flex; flex-direction: column; gap: 6px; color: #445a86; font-size: 10px; font-weight: 700; }
    #react-root .sil-ui-shell .react-inventory .inventory-filter-grid input,
    #react-root .sil-ui-shell .react-inventory .inventory-filter-grid select {
      height: 38px; padding: 0 10px; border: 1px solid #dfe7f3; border-radius: 9px;
      color: #1c2d5c; background: #fff; font: inherit; font-size: 11px;
    }
    #react-root .sil-ui-shell .react-inventory .inventory-filter-grid input:focus,
    #react-root .sil-ui-shell .react-inventory .inventory-filter-grid select:focus {
      outline: none; border-color: #6ea1ff; box-shadow: 0 0 0 3px rgba(80, 128, 247, .14);
    }
    #react-root .sil-ui-shell .react-inventory .inventory-filter-grid .react-secondary-button { width: 100%; justify-content: center; }

    /* --- Table card + CRM table --- */
    #react-root .sil-ui-shell .react-inventory .sil-ui-inv-table-card { padding: 0; overflow: hidden; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-inv-table-scroll { min-height: min(360px, 54vh); max-height: 62vh; overflow: auto; scrollbar-gutter: stable; -webkit-overflow-scrolling: touch; }
    #react-root .sil-ui-shell .react-inventory .inventory-table.sil-ui-inv-table { width: 100%; border-collapse: separate; border-spacing: 0; color: #34466e; font-size: 11px; min-width: 640px; }
    #react-root .sil-ui-shell .react-inventory .inventory-table thead th {
      position: sticky; top: 0; z-index: 1; padding: 12px 14px; color: #345391; background: #f4f7fd;
      font-size: 9px; font-weight: 800; text-align: left; white-space: nowrap; border-bottom: 1px solid #e7ecf7;
      line-height: 16px;
    }
    #react-root .sil-ui-shell .react-inventory .inventory-table td { padding: 10px 14px; border-bottom: 1px solid #f0f3f8; vertical-align: middle; min-width: 0; overflow-wrap: anywhere; }
    #react-root .sil-ui-shell .react-inventory .inventory-table tbody tr:last-child td { border-bottom: 0; }
    /* A legacy unscoped rule elsewhere in this app (.inventory-table tbody tr
       hover, in index.jsx) applies important background/box-shadow plus a
       translateY(-2px) to any element carrying the shared inventory-table
       class. These rules neutralize it with matching importance and later
       cascade order so hovering never moves or glows the row. */
    #react-root .sil-ui-shell .react-inventory .inventory-table tbody tr {
      transform: none !important; box-shadow: none !important;
      transition: background-color 180ms ease, border-color 180ms ease, color 180ms ease !important;
    }
    #react-root .sil-ui-shell .react-inventory .inventory-table tbody tr:hover,
    #react-root .sil-ui-shell .react-inventory .inventory-table tbody tr:hover td {
      transform: none !important; box-shadow: none !important; background: #fafcff !important; color: #34466e !important;
    }
    #react-root .sil-ui-shell .react-inventory .sil-ui-row-number-cell { width: 44px; color: #97a3ba; font-size: 9px; font-weight: 700; text-align: center !important; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-numeric-cell,
    #react-root .sil-ui-shell .react-inventory .inventory-table th.right { text-align: right; font-variant-numeric: tabular-nums; }
    #react-root .sil-ui-shell .react-inventory .inventory-badge {
      display: inline-flex; align-items: center; padding: 3px 9px; border-radius: 999px;
      color: #2163ef; background: #edf4ff; font-size: 9px; font-weight: 750; white-space: nowrap;
    }
    #react-root .sil-ui-shell .react-inventory .inventory-actions.module-actions,
    #react-root .sil-ui-shell .react-inventory td .inventory-actions { display: flex; gap: 6px; flex-wrap: nowrap; }
    #react-root .sil-ui-shell .react-inventory .inventory-empty.sil-ui-inv-empty { padding: 34px 12px; color: #97a3ba; font-size: 11px; text-align: center; }
    #react-root .sil-ui-shell .react-inventory .inventory-category-row { background: #f8fafc; }

    /* --- Pagination --- */
    #react-root .sil-ui-shell .react-inventory .sil-ui-data-pagination { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-top: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-data-pagination-summary { color: #7080a3; font-size: 10px; font-weight: 600; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-data-pagination-controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-data-pagination-pages { display: flex; align-items: center; gap: 3px; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-data-pagination-page {
      min-width: 28px; height: 28px; padding: 0 6px; border: 1px solid #e4eaf5; border-radius: 7px;
      color: #445a86; background: #fff; font: inherit; font-size: 10px; font-weight: 700; cursor: pointer;
      transition: color 180ms ease, background-color 180ms ease, border-color 180ms ease;
    }
    #react-root .sil-ui-shell .react-inventory .sil-ui-data-pagination-page:hover { color: #1f5ee8; border-color: #bdd1ff; background: #f8fbff; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-data-pagination-page.active { color: #fff; background: #2563eb; border-color: #2563eb; }
    #react-root .sil-ui-shell .react-inventory .sil-ui-data-pagination-ellipsis { color: #97a3ba; font-size: 10px; padding: 0 2px; }

    /* --- Category management modal table (portaled) --- */
    .sil-ui-inv-table-scroll { max-height: 46vh; overflow: auto; }

    /* --- Reduced motion --- */
    @media (prefers-reduced-motion: reduce) {
      #react-root .sil-ui-shell .react-inventory * { animation: none !important; transition: none !important; }
    }
    /* --- Responsive --- */
    @media (max-width: 1100px) {
      #react-root .sil-ui-shell .react-inventory .inventory-filter-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      #react-root .sil-ui-shell .react-inventory .sil-ui-inv-search-field { grid-column: span 2; }
    }
    @media (max-width: 760px) {
      #react-root .sil-ui-shell .react-inventory .inventory-title-row { flex-direction: column; align-items: stretch; }
      #react-root .sil-ui-shell .react-inventory .inventory-stat-grid { grid-template-columns: 1fr; }
      #react-root .sil-ui-shell .react-inventory .inventory-filter-grid { grid-template-columns: 1fr; }
      #react-root .sil-ui-shell .react-inventory .sil-ui-inv-search-field { grid-column: span 1; }
      #react-root .sil-ui-shell .react-inventory .sil-ui-data-pagination { flex-direction: column; align-items: stretch; }
      #react-root .sil-ui-shell .react-inventory .sil-ui-data-pagination-controls { justify-content: center; }
    }
  `;
  document.head.appendChild(style);
}

module.exports = { applySilhouetteInventoryStyles };
