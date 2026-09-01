"use strict";

/**
 * Presentation-only Records table layer. It is scoped to the Records route so
 * the legacy records/detail styles and other modules keep their existing
 * behavior.
 */
function applySilhouetteRecordsStyles() {
  if (typeof document === "undefined" || document.getElementById("silhouette-records-styles")) return;
  const style = document.createElement("style");
  style.id = "silhouette-records-styles";
  style.textContent = `
    #react-root .sil-ui-shell .react-records { background: transparent; box-shadow: none; border-radius: 0; padding: 0; }
    /* Header handoff: .react-shell-main's own top padding is zeroed for this
       route (see silhouetteHeaderHandoffStyles.js); restore the same visual
       top inset directly on the title row instead. */
    @media (min-width: 900px) {
      #react-root .react-shell-workspace.header-handoff-shell .react-records .records-title-row { padding-top: 22px; }
    }
    #react-root .sil-ui-shell .react-records .records-title-row { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 14px; margin: 0 0 15px; }
    #react-root .sil-ui-shell .react-records .records-title-row h2 { margin: 0; color: #10235b; font-size: clamp(19px, 1.55vw, 25px); letter-spacing: -.025em; }
    #react-root .sil-ui-shell .react-records .records-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    #react-root .sil-ui-shell .react-records .export-date-field { display: flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 4px 0 10px; border: 1px solid #e4eaf5; border-radius: 8px; color: #445a86; background: #fff; font-size: 10px; font-weight: 700; }
    #react-root .sil-ui-shell .react-records .export-date-field input { min-height: 30px; border: 0; padding: 0 6px; color: #1c2d5c; background: transparent; font: inherit; font-size: 10px; }
    #react-root .sil-ui-shell .react-records .react-primary-button,
    #react-root .sil-ui-shell .react-records .react-secondary-button { display: inline-flex; align-items: center; min-height: 32px; padding: 0 14px; border-radius: 9px; font: inherit; font-size: 10px; font-weight: 750; cursor: pointer; transition: color 180ms ease, background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease; }
    #react-root .sil-ui-shell .react-records .react-secondary-button { border: 1px solid #e4eaf5; color: #335184; background: #fff; }
    #react-root .sil-ui-shell .react-records .react-secondary-button:hover { color: #1f5ee8; border-color: #bdd1ff; background: #f8fbff; }
    #react-root .sil-ui-shell .react-records .react-secondary-button:disabled { opacity: .55; cursor: default; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-status-slot { display: inline-flex; align-items: center; width: 82px; min-width: 82px; height: 32px; color: #7080a3; font-size: 10px; font-weight: 600; opacity: 0; pointer-events: none; transition: opacity 160ms ease; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-status-slot.is-visible { opacity: 1; }

    #react-root .sil-ui-shell .react-records .records-stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 14px; }
    #react-root .sil-ui-shell .react-records .records-stat-card { min-height: 104px; border: 1px solid #e6ebf5; border-radius: 10px; background: #fff; padding: 12px 14px; box-shadow: 0 3px 10px rgba(31, 59, 117, .045); transform: none; transition: border-color 180ms ease, box-shadow 180ms ease; }
    #react-root .sil-ui-shell .react-records .records-stat-card:hover { border-color: #c7d9ff; box-shadow: 0 8px 18px rgba(42, 91, 183, .10); transform: translateY(-2px); }

    #react-root .sil-ui-shell .react-records .records-panel { border: 1px solid #e5ebf6; border-radius: 12px; background: #fff; padding: 16px; box-shadow: 0 3px 10px rgba(31, 59, 117, .045); margin-bottom: 14px; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-toolbar { position: sticky; top: 0; z-index: 8; padding: 9px 12px; margin-bottom: 10px; }
    #react-root .sil-ui-shell .react-records .records-filter-grid { display: grid; grid-template-columns: repeat(4, minmax(140px, 1fr)) auto; align-items: end; gap: 8px; }
    #react-root .sil-ui-shell .react-records .records-filter-grid label,
    #react-root .sil-ui-shell .react-records .records-search-row label { display: flex; flex-direction: column; gap: 6px; color: #445a86; font-size: 10px; font-weight: 700; }
    #react-root .sil-ui-shell .react-records .records-filter-grid input,
    #react-root .sil-ui-shell .react-records .records-filter-grid select,
    #react-root .sil-ui-shell .react-records .records-search-row input,
    #react-root .sil-ui-shell .react-records .records-date-row input { min-height: 38px; border: 1px solid #dfe7f3; border-radius: 9px; padding: 0 10px; color: #1c2d5c; background: #fff; font: inherit; font-size: 11px; }
    #react-root .sil-ui-shell .react-records .records-date-row,
    #react-root .sil-ui-shell .react-records .records-search-row { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; margin-top: 8px; }
    #react-root .sil-ui-shell .react-records .records-search-row > label:first-child { flex: 1 1 280px; }
    #react-root .sil-ui-shell .react-records .records-checkbox { flex-direction: row; align-items: center; min-height: 34px; }

    #react-root .sil-ui-shell .react-records .sil-ui-rec-table-card { padding: 0; overflow: hidden; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-table-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 16px; border-bottom: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-table-header h3 { margin: 0; color: #10235b; font-size: 13px; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-table-scroll { min-height: min(360px, 54vh); max-height: 62vh; overflow: auto; scrollbar-gutter: stable; -webkit-overflow-scrolling: touch; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-table { width: 100%; min-width: 920px; border-collapse: separate; border-spacing: 0; color: #34466e; font-size: 11px; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-table th { position: sticky; top: 0; z-index: 1; padding: 12px 14px; border-bottom: 1px solid #e7ecf7; color: #345391; background: #f4f7fd; font-size: 9px; font-weight: 800; line-height: 16px; text-align: left; white-space: nowrap; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-table td { min-width: 0; padding: 10px 14px; border-bottom: 1px solid #f0f3f8; vertical-align: middle; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-table tbody tr { transform: none; transition: background-color 180ms ease, border-color 180ms ease, color 180ms ease; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-table tbody tr:hover { transform: none; background: #fafcff; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-table tbody tr:last-child td { border-bottom: 0; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-patient-cell { min-width: 170px; color: #14285f; overflow-wrap: anywhere; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-pid-cell,
    #react-root .sil-ui-shell .react-records .sil-ui-rec-date-cell { white-space: nowrap; color: #5d7097; font-variant-numeric: tabular-nums; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-tests-cell { min-width: 155px; overflow-wrap: anywhere; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-numeric { text-align: right !important; white-space: nowrap; color: #14285f; font-variant-numeric: tabular-nums; font-weight: 750; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-staff-cell { min-width: 115px; overflow-wrap: anywhere; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-actions-heading,
    #react-root .sil-ui-shell .react-records .sil-ui-rec-actions-cell { width: 86px; white-space: nowrap; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-payment-badge { display: inline-flex; align-items: center; min-height: 22px; padding: 2px 8px; border-radius: 999px; color: #496183; background: #eef3fb; font-size: 9px; font-weight: 750; white-space: nowrap; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-payment-badge.is-paid { color: #157a46; background: #e9f8ee; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-payment-badge.is-installment { color: #9a6810; background: #fff6dc; }
    #react-root .sil-ui-shell .react-records .sil-ui-rec-payment-badge.is-pending { color: #a64545; background: #fff0f0; }
    #react-root .sil-ui-shell .react-records .records-empty.sil-ui-rec-empty { min-height: min(360px, 54vh); display: grid; place-items: center; color: #97a3ba; font-size: 11px; }

    #react-root .sil-ui-shell .react-records .sil-ui-data-pagination { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-top: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .react-records .sil-ui-data-pagination-summary { color: #7080a3; font-size: 10px; font-weight: 600; }
    #react-root .sil-ui-shell .react-records .sil-ui-data-pagination-controls,
    #react-root .sil-ui-shell .react-records .sil-ui-data-pagination-pages { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    #react-root .sil-ui-shell .react-records .sil-ui-data-pagination-pages { gap: 3px; }
    #react-root .sil-ui-shell .react-records .sil-ui-data-pagination-page { width: 28px; height: 28px; border: 1px solid #e4eaf5; border-radius: 7px; color: #445a86; background: #fff; font: inherit; font-size: 10px; font-weight: 700; cursor: pointer; transition: color 180ms ease, border-color 180ms ease, background-color 180ms ease; }
    #react-root .sil-ui-shell .react-records .sil-ui-data-pagination-page:hover { color: #1f5ee8; border-color: #bdd1ff; background: #f8fbff; }
    #react-root .sil-ui-shell .react-records .sil-ui-data-pagination-page.active { border-color: #2563eb; color: #fff; background: #2563eb; }
    #react-root .sil-ui-shell .react-records .sil-ui-data-pagination-ellipsis { padding: 0 2px; color: #97a3ba; font-size: 10px; }

    @media (max-width: 1100px) { #react-root .sil-ui-shell .react-records .records-filter-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 760px) {
      #react-root .sil-ui-shell .react-records .records-title-row { flex-direction: column; align-items: stretch; }
      #react-root .sil-ui-shell .react-records .records-filter-grid { grid-template-columns: 1fr; }
      #react-root .sil-ui-shell .react-records .sil-ui-rec-table-scroll { min-height: 260px; }
      #react-root .sil-ui-shell .react-records .sil-ui-data-pagination { flex-direction: column; align-items: stretch; }
      #react-root .sil-ui-shell .react-records .sil-ui-data-pagination-controls { justify-content: center; }
    }
    @media (prefers-reduced-motion: reduce) { #react-root .sil-ui-shell .react-records * { animation: none !important; transition: none !important; } }
  `;
  document.head.appendChild(style);
}

module.exports = { applySilhouetteRecordsStyles };
