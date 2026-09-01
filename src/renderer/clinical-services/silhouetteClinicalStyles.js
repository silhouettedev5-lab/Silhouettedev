"use strict";

/**
 * Clinical Services' presentation-only visual layer, matching the
 * Dashboard/Billing premium CRM redesign. Scoped under `.clinical-services-module`
 * (already present on both the specialist-list and specialist-workspace
 * roots) for in-tree content, and under `.sil-ui-modal-overlay` (already
 * reused from the Dashboard/Billing redesign) for portaled modals - never
 * touching the bare shared classes (`.module-*`, `.analysis-*`, `.records-*`,
 * `.record-delete-*`) those elements also carry, since those are used
 * verbatim by other modules (Analysis, Records, and - via the shared
 * ServiceSelectionStep/PaymentStep components - Billing). No Clinical
 * Services logic, calculation, or persistence code is touched by this file.
 */
function applySilhouetteClinicalStyles() {
  if (typeof document === "undefined" || document.getElementById("silhouette-clinical-styles")) return;
  const style = document.createElement("style");
  style.id = "silhouette-clinical-styles";
  style.textContent = `
    #react-root .sil-ui-shell .clinical-services-module { background: transparent; box-shadow: none; border-radius: 0; padding: 0; }
    /* Header handoff: .react-shell-main's own top padding is zeroed for this
       route (see silhouetteHeaderHandoffStyles.js); restore the same visual
       top inset directly on the title row instead. */
    @media (min-width: 900px) {
      #react-root .react-shell-workspace.header-handoff-shell .clinical-services-module .module-title-row { padding-top: 22px; }
    }
    #react-root .sil-ui-shell .clinical-services-module .module-title-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; margin: 0 0 15px; }
    #react-root .sil-ui-shell .clinical-services-module .module-title-row h2 { margin: 0; color: #10235b; font-size: clamp(19px, 1.55vw, 25px); line-height: 1.1; letter-spacing: -.025em; }
    #react-root .sil-ui-shell .clinical-services-module .module-title-row .module-muted { margin: 4px 0 0; color: #7080a3; font-size: 10px; font-weight: 600; }
    #react-root .sil-ui-shell .clinical-back-link {
      display: inline-flex; align-items: center; gap: 6px; margin-bottom: 9px;
      border: 0; padding: 0; background: transparent; color: #2466eb; font: inherit; font-size: 10px; font-weight: 750; cursor: pointer;
      transition: color 140ms ease;
    }
    #react-root .sil-ui-shell .clinical-back-link:hover { color: #1147c9; text-decoration: underline; }

    /* --- Panels / cards --- */
    #react-root .sil-ui-shell .clinical-services-module .module-panel {
      border: 1px solid #e5ebf6; border-radius: 12px; background: #fff;
      box-shadow: 0 3px 10px rgba(31, 59, 117, .045); padding: 16px; margin-bottom: 14px;
    }
    #react-root .sil-ui-shell .clinical-services-module .module-header-row { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
    #react-root .sil-ui-shell .clinical-services-module .module-header-row h3 { margin: 0; color: #10235b; font-size: 14px; font-weight: 800; }
    #react-root .sil-ui-shell .clinical-services-module .module-header-row .module-muted { margin: 3px 0 0; color: #7080a3; font-size: 10px; font-weight: 600; }
    #react-root .sil-ui-shell .clinical-services-module .analysis-report-badge {
      display: inline-flex; align-items: center; padding: 4px 10px; border-radius: 999px;
      color: #2163ef; background: #edf4ff; font-size: 9px; font-weight: 800;
    }
    #react-root .sil-ui-shell .clinical-services-module .module-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; }
    #react-root .sil-ui-shell .clinical-services-module .react-primary-button,
    #react-root .sil-ui-shell .clinical-services-module .react-secondary-button {
      display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 14px;
      border-radius: 8px; font: inherit; font-size: 10px; font-weight: 750; cursor: pointer;
      transition: color 200ms ease, background-color 200ms ease, border-color 200ms ease, box-shadow 200ms ease;
    }
    #react-root .sil-ui-shell .clinical-services-module .react-primary-button { border: 1px solid #316ced; color: #fff; background: #316ced; box-shadow: 0 4px 10px rgba(38, 99, 235, .2); }
    #react-root .sil-ui-shell .clinical-services-module .react-primary-button:hover { background: #1f5ee8; }
    #react-root .sil-ui-shell .clinical-services-module .react-secondary-button { border: 1px solid #e4eaf5; color: #335184; background: #fff; }
    #react-root .sil-ui-shell .clinical-services-module .react-secondary-button:hover { color: #1f5ee8; border-color: #bdd1ff; background: #f8fbff; }
    #react-root .sil-ui-shell .clinical-services-module .react-secondary-button.danger { color: #d9534f; border-color: #f3c6c6; }
    #react-root .sil-ui-shell .clinical-services-module .react-secondary-button.danger:hover { background: #fdf0ee; }
    #react-root .sil-ui-shell .clinical-services-module .module-empty { padding: 26px 12px; color: #97a3ba; font-size: 11px; text-align: center; }
    #react-root .sil-ui-shell .clinical-services-module .module-error { margin-bottom: 12px; padding: 9px 12px; border: 1px solid #f3c6c6; border-radius: 9px; color: #b0402f; background: #fdf0ee; font-size: 10px; font-weight: 700; }

    /* --- Specialist cards --- */
    #react-root .sil-ui-shell .clinical-services-module .module-stat-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-specialist-card {
      display: flex; flex-direction: column; gap: 9px;
      border: 1px solid #e6ebf5; border-radius: 12px; background: #fff; padding: 15px;
      box-shadow: 0 3px 10px rgba(31, 59, 117, .045);
      transition: border-color 140ms ease, box-shadow 140ms ease, transform 140ms ease;
    }
    #react-root .sil-ui-shell .clinical-services-module .clinical-specialist-card:hover { border-color: #c7d9ff; box-shadow: 0 8px 18px rgba(42, 91, 183, .1); transform: translateY(-1px); }
    #react-root .sil-ui-shell .clinical-services-module .clinical-specialist-status {
      display: inline-flex; align-self: flex-start; padding: 3px 10px; border-radius: 999px;
      font-size: 8px; font-weight: 800; text-transform: uppercase; letter-spacing: .03em;
    }
    #react-root .sil-ui-shell .clinical-services-module .clinical-specialist-status.active { color: #1d9a58; background: #eaf8ef; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-specialist-status.inactive { color: #97a3ba; background: #f4f6fa; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-specialist-card .module-stat-value { color: #10235b; font-size: 15px; font-weight: 850; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-specialist-card .module-stat-subtext { color: #8290aa; font-size: 10px; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-specialist-actions { margin-top: 4px; padding-top: 12px; border-top: 1px solid #eef1f8; }

    /* --- Tab bar: acts as this route's sticky page toolbar for the header
       handoff - it takes over the top of the viewport once the global
       header has scrolled away, so specialists can always switch tabs. --- */
    #react-root .sil-ui-shell .clinical-services-module .module-tabs {
      position: sticky; top: 0; z-index: 8;
      display: flex; flex-wrap: nowrap; gap: 4px; overflow-x: auto; margin-bottom: 16px;
      padding: 5px; border: 1px solid #e6ebf5; border-radius: 11px; background: #fff;
      box-shadow: 0 3px 10px rgba(31, 59, 117, .045);
    }
    #react-root .sil-ui-shell .clinical-services-module .module-tabs button {
      flex: 0 0 auto; min-height: 32px; padding: 0 15px;
      border: 0; border-radius: 8px; color: #56698e; background: transparent;
      font: inherit; font-size: 11px; font-weight: 700; cursor: pointer;
      transition: color 140ms ease, background 140ms ease;
    }
    #react-root .sil-ui-shell .clinical-services-module .module-tabs button:hover { color: #1f5ee8; background: #f5f8ff; }
    #react-root .sil-ui-shell .clinical-services-module .module-tabs button.active { color: #fff; background: #2563eb; }

    /* --- KPI cards (module-stat-card reused inside workspace tabs) --- */
    #react-root .sil-ui-shell .clinical-services-module .module-stat-card:not(.clinical-specialist-card) {
      border: 1px solid #e6ebf5; border-radius: 10px; background: #fff; padding: 12px;
      box-shadow: 0 3px 10px rgba(31, 59, 117, .045);
    }
    #react-root .sil-ui-shell .clinical-services-module .module-stat-label { color: #6f7fa2; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .02em; }
    #react-root .sil-ui-shell .clinical-services-module .module-stat-value { margin-top: 8px; color: #11255d; font-size: 15px; font-weight: 850; letter-spacing: -.02em; }
    #react-root .sil-ui-shell .clinical-services-module .module-stat-subtext { margin-top: 5px; color: #8692aa; font-size: 9px; }

    /* --- KPI cards v2: icon + label / value / factual context (Dashboard + Analytics tabs) --- */
    #react-root .sil-ui-shell .clinical-services-module .module-stat-card.sil-ui-clinical-kpi {
      display: flex; flex-direction: column; justify-content: space-between; gap: 8px;
      min-height: 110px; max-height: 145px;
      border: 1px solid #e6ebf5; border-radius: 10px; background: #fff; padding: 12px 14px;
      box-shadow: 0 3px 10px rgba(31, 59, 117, .045);
      transition: border-color 200ms ease, box-shadow 200ms ease, transform 200ms ease;
    }
    #react-root .sil-ui-shell .clinical-services-module .module-stat-card.sil-ui-clinical-kpi:hover {
      border-color: #c7d9ff; box-shadow: 0 8px 18px rgba(42, 91, 183, .12); transform: translateY(-2px);
    }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-clinical-kpi-top { display: flex; align-items: center; gap: 8px; }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-clinical-kpi-icon { display: grid; flex: 0 0 auto; place-items: center; width: 26px; height: 26px; border-radius: 8px; }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-clinical-kpi-icon svg { width: 14px; height: 14px; }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-clinical-kpi .module-stat-label { margin-top: 0; }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-clinical-kpi .module-stat-value { margin-top: 0; font-size: 17px; }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-clinical-kpi .module-stat-subtext { margin-top: 0; }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-clinical-kpi.tone-blue .sil-ui-clinical-kpi-icon { color: #2163ef; background: #edf4ff; }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-clinical-kpi.tone-purple .sil-ui-clinical-kpi-icon { color: #7c3aed; background: #f3ecfe; }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-clinical-kpi.tone-green .sil-ui-clinical-kpi-icon { color: #1d9a58; background: #eaf8ef; }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-clinical-kpi.tone-cyan .sil-ui-clinical-kpi-icon { color: #0891b2; background: #e6f7fb; }

    /* --- Charts (analysis-* reused, scoped to avoid touching the real Analysis module) --- */
    #react-root .sil-ui-shell .clinical-services-module .analysis-chart-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; margin-top: 14px; }
    #react-root .sil-ui-shell .clinical-services-module .analysis-chart-card {
      border: 1px solid #e5ebf6; border-radius: 11px; background: #fff; padding: 14px;
      box-shadow: 0 3px 10px rgba(31, 59, 117, .045);
    }
    #react-root .sil-ui-shell .clinical-services-module .chart-card-header span { display: block; color: #8a97b0; font-size: 8px; font-weight: 700; text-transform: uppercase; letter-spacing: .03em; }
    #react-root .sil-ui-shell .clinical-services-module .chart-card-header h3 { margin: 3px 0 0; color: #10235b; font-size: 12px; font-weight: 800; }
    #react-root .sil-ui-shell .clinical-services-module .analysis-bars { display: grid; gap: 9px; margin-top: 12px; }
    #react-root .sil-ui-shell .clinical-services-module .analysis-bar-row { display: grid; grid-template-columns: 76px minmax(0, 1fr) auto; align-items: center; gap: 9px; }
    #react-root .sil-ui-shell .clinical-services-module .analysis-bar-row > span { overflow: hidden; color: #56698e; font-size: 9px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
    #react-root .sil-ui-shell .clinical-services-module .analysis-bar-track { height: 8px; border-radius: 5px; background: #f0f3f9; overflow: hidden; }
    #react-root .sil-ui-shell .clinical-services-module .analysis-bar-fill { height: 100%; border-radius: 5px; background: #2563eb; transition: width 220ms ease; }
    #react-root .sil-ui-shell .clinical-services-module .analysis-bar-row small { color: #1c2d5c; font-size: 9px; font-weight: 800; white-space: nowrap; }

    /* --- Commission preview (inert classes, safe to fully populate) --- */
    #react-root .sil-ui-shell .clinical-commission-preview .module-stat-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    #react-root .sil-ui-shell .clinical-commission-lines { display: grid; gap: 2px; margin-top: 12px; padding-top: 12px; border-top: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .clinical-commission-line { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 7px 4px; border-radius: 7px; transition: background 120ms ease; }
    #react-root .sil-ui-shell .clinical-commission-line:hover { background: #f6f9ff; }
    #react-root .sil-ui-shell .clinical-commission-line span { overflow: hidden; color: #34466e; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
    #react-root .sil-ui-shell .clinical-commission-line strong { color: #1c2d5c; font-size: 10px; font-weight: 800; text-align: right; }
    #react-root .sil-ui-shell .clinical-commission-line small { display: block; color: #97a3ba; font-size: 8px; text-align: right; }

    /* --- Services table + Reports table (module-table reused, scoped) --- */
    #react-root .sil-ui-shell .clinical-services-module .module-table { width: 100%; border-collapse: separate; border-spacing: 0; color: #34466e; font-size: 11px; }
    #react-root .sil-ui-shell .clinical-services-module .module-table thead th {
      position: sticky; top: 0; z-index: 1; padding: 9px 11px; color: #345391; background: #f4f7fd;
      font-size: 9px; font-weight: 800; text-align: left; white-space: nowrap; border-bottom: 1px solid #e7ecf7;
    }
    #react-root .sil-ui-shell .clinical-services-module .module-table td { padding: 9px 11px; border-bottom: 1px solid #f0f3f8; vertical-align: middle; }
    #react-root .sil-ui-shell .clinical-services-module .module-table tbody tr:last-child td { border-bottom: 0; }
    /* A legacy unscoped rule elsewhere in this app (.module-table tbody tr
       hover, in index.jsx) applies important background/box-shadow plus a
       translateY(-2px) to any element carrying the shared module-table
       class. These rules neutralize it with matching importance and later
       cascade order so hovering never moves or glows the row. */
    #react-root .sil-ui-shell .clinical-services-module .module-table tbody tr {
      transform: none !important; box-shadow: none !important;
      transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease !important;
    }
    #react-root .sil-ui-shell .clinical-services-module .module-table tbody tr:hover:not(.clinical-report-selectable-row),
    #react-root .sil-ui-shell .clinical-services-module .module-table tbody tr:hover:not(.clinical-report-selectable-row) td {
      transform: none !important; box-shadow: none !important; background: #fafcff !important; color: #34466e !important;
    }
    #react-root .sil-ui-shell .clinical-services-module .module-table tbody tr.clinical-report-selectable-row:hover td {
      transform: none !important; box-shadow: none !important; background: transparent !important; color: #34466e !important;
    }
    #react-root .sil-ui-shell .clinical-services-module .clinical-report-selectable-row { cursor: pointer; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-report-selectable-row:hover { background: #f6f9ff !important; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-report-selectable-row:focus-visible { outline: 2px solid #6ea1ff; outline-offset: -2px; }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-row-number-cell { width: 40px; color: #97a3ba; font-size: 9px; font-weight: 700; text-align: center !important; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-trash-button {
      display: grid; place-items: center; width: 26px; height: 26px;
      border: 1px solid #f3c6c6; border-radius: 7px; color: #d9534f; background: #fff; cursor: pointer;
      transition: color 140ms ease, background 140ms ease;
    }
    #react-root .sil-ui-shell .clinical-services-module .clinical-trash-button:hover { color: #fff; background: #d9534f; }
    #react-root .sil-ui-shell .clinical-services-module .analysis-report-pagination { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 14px; }
    #react-root .sil-ui-shell .clinical-services-module .analysis-report-pagination span { color: #7080a3; font-size: 10px; font-weight: 600; }
    #react-root .sil-ui-shell .clinical-services-module .analysis-report-pagination > div { display: flex; gap: 8px; }

    /* --- Reports table: normal overflow-x/y scroll (no drag-to-pan), sticky toolbar/header, sticky #/Patient Name columns --- */
    #react-root .sil-ui-shell .clinical-services-module .clinical-reports-toolbar { position: sticky; top: 0; z-index: 4; margin: 0 0 12px; padding-top: 2px; background: #fff; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-reports-table-scroll {
      max-height: 58vh; overflow: auto; border: 1px solid #e7ecf7; border-radius: 10px; -webkit-overflow-scrolling: touch;
    }
    #react-root .sil-ui-shell .clinical-services-module .clinical-reports-table-scroll .clinical-reports-table { min-width: 1180px; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-reports-table-scroll thead th { padding: 14px 11px; line-height: 16px; }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-numeric-cell { text-align: right; font-variant-numeric: tabular-nums; }
    #react-root .sil-ui-shell .clinical-services-module thead th.sil-ui-numeric-cell { text-align: right; }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-sticky-col-num,
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-sticky-col-name {
      position: sticky; background: #fff; transition: background-color 160ms ease;
    }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-sticky-col-num { left: 0; z-index: 1; }
    #react-root .sil-ui-shell .clinical-services-module .sil-ui-sticky-col-name { left: 40px; z-index: 1; min-width: 160px; }
    #react-root .sil-ui-shell .clinical-services-module thead .sil-ui-sticky-col-num,
    #react-root .sil-ui-shell .clinical-services-module thead .sil-ui-sticky-col-name { z-index: 3; background: #f4f7fd; }
    #react-root .sil-ui-shell .clinical-services-module tbody tr:hover .sil-ui-sticky-col-num,
    #react-root .sil-ui-shell .clinical-services-module tbody tr:hover .sil-ui-sticky-col-name { background: #fafcff; }
    #react-root .sil-ui-shell .clinical-services-module tbody .clinical-report-selectable-row:hover .sil-ui-sticky-col-num,
    #react-root .sil-ui-shell .clinical-services-module tbody .clinical-report-selectable-row:hover .sil-ui-sticky-col-name { background: #f6f9ff; }

    /* --- Services table: normal overflow-x scroll, fixed/min column widths, wrapping commission text --- */
    #react-root .sil-ui-shell .clinical-services-module .clinical-services-table-scroll { overflow-x: auto; border-radius: 10px; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-services-table { min-width: 900px; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-services-table .sil-ui-row-number-cell { width: 60px; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-services-table th:nth-child(2),
    #react-root .sil-ui-shell .clinical-services-module .clinical-services-table td:nth-child(2) { min-width: 180px; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-services-table th:nth-child(3),
    #react-root .sil-ui-shell .clinical-services-module .clinical-services-table td:nth-child(3) { min-width: 140px; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-services-table th:nth-child(4),
    #react-root .sil-ui-shell .clinical-services-module .clinical-services-table td:nth-child(4) { width: 140px; }
    #react-root .sil-ui-shell .clinical-services-module .clinical-commission-cell { min-width: 280px; max-width: 380px; white-space: normal; overflow-wrap: anywhere; line-height: 1.5; }

    /* --- Filter grid / forms (module-filter-grid, module-form-grid reused, scoped) --- */
    #react-root .sil-ui-shell .clinical-services-module .module-filter-grid,
    #react-root .sil-ui-shell .clinical-services-module .module-form-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-bottom: 14px;
    }
    #react-root .sil-ui-shell .clinical-services-module .module-filter-grid label,
    #react-root .sil-ui-shell .clinical-services-module .module-form-grid label {
      display: flex; flex-direction: column; gap: 6px; color: #445a86; font-size: 10px; font-weight: 700;
    }
    #react-root .sil-ui-shell .clinical-services-module .module-filter-grid input,
    #react-root .sil-ui-shell .clinical-services-module .module-filter-grid select,
    #react-root .sil-ui-shell .clinical-services-module .module-form-grid input,
    #react-root .sil-ui-shell .clinical-services-module .module-form-grid select {
      height: 34px; padding: 0 10px; border: 1px solid #dfe7f3; border-radius: 9px;
      color: #1c2d5c; background: #fff; font: inherit; font-size: 11px;
    }
    #react-root .sil-ui-shell .clinical-services-module .module-filter-grid input:focus,
    #react-root .sil-ui-shell .clinical-services-module .module-filter-grid select:focus,
    #react-root .sil-ui-shell .clinical-services-module .module-form-grid input:focus,
    #react-root .sil-ui-shell .clinical-services-module .module-form-grid select:focus {
      outline: none; border-color: #6ea1ff; box-shadow: 0 0 0 3px rgba(80, 128, 247, .14);
    }
    #react-root .sil-ui-shell .clinical-specialist-profile-form { align-items: end; }
    #react-root .sil-ui-shell .clinical-services-config .module-table { margin-top: 4px; }
    #react-root .sil-ui-shell .module-two-col.clinical-commission-config-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    #react-root .sil-ui-shell .clinical-services-module .module-subpanel { border: 1px solid #eef1f8; border-radius: 10px; background: #fafbfe; padding: 12px; }
    #react-root .sil-ui-shell .clinical-services-module .module-subpanel h4 { margin: 0 0 10px; color: #445a86; font-size: 10px; font-weight: 800; }

    /* --- Reduced motion --- */
    @media (prefers-reduced-motion: reduce) {
      #react-root .sil-ui-shell .clinical-services-module * { animation: none !important; transition: none !important; }
    }

    /* --- Entrance stagger (once per mount) --- */
    #react-root .sil-ui-shell .clinical-services-module .module-title-row { animation: sil-ui-clinical-fade-in 360ms ease both; }
    #react-root .sil-ui-shell .clinical-services-module .module-tabs { animation: sil-ui-clinical-slide-up 400ms ease 60ms both; }
    #react-root .sil-ui-shell .clinical-services-module > .module-panel,
    #react-root .sil-ui-shell .clinical-services-module > .module-stat-grid,
    #react-root .sil-ui-shell .clinical-services-module .react-billing.sil-ui-billing {
      animation: sil-ui-clinical-slide-up 440ms ease 110ms both;
    }
    @keyframes sil-ui-clinical-fade-in { from { opacity: 0; } to { opacity: 1; } }
    @keyframes sil-ui-clinical-slide-up { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }

    /* --- Responsive --- */
    @media (max-width: 1100px) {
      #react-root .sil-ui-shell .clinical-services-module .module-stat-grid { grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); }
      #react-root .sil-ui-shell .clinical-services-module .analysis-chart-grid { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
    }
    @media (max-width: 760px) {
      #react-root .sil-ui-shell .clinical-services-module .module-title-row { flex-direction: column; }
      #react-root .sil-ui-shell .clinical-services-module .module-stat-grid { grid-template-columns: 1fr; }
      #react-root .sil-ui-shell .clinical-services-module .analysis-chart-grid { grid-template-columns: 1fr; }
      #react-root .sil-ui-shell .clinical-services-module .module-filter-grid,
      #react-root .sil-ui-shell .clinical-services-module .module-form-grid { grid-template-columns: 1fr; }
      #react-root .sil-ui-shell .module-two-col.clinical-commission-config-grid { grid-template-columns: 1fr; }
      #react-root .sil-ui-shell .clinical-services-module .module-tabs { -webkit-overflow-scrolling: touch; }
      #react-root .sil-ui-shell .clinical-services-module .analysis-report-pagination { flex-direction: column; align-items: stretch; }
    }

    /* --- Portaled Clinical modals: base chrome comes from
       .sil-ui-modal-overlay/.dashboard-stat-modal (already defined by the
       Billing redesign); these rules only cover Clinical-specific content
       shapes, scoped under Clinical's own distinguishing overlay/card
       classes so Records'/Analysis' own identical-looking modals are
       untouched. --- */
    .sil-ui-modal-overlay .clinical-commission-preview { margin-top: 12px; }
    .sil-ui-modal-overlay .clinical-delete-card .record-delete-icon {
      display: grid; place-items: center; width: 38px; height: 38px; margin-bottom: 10px;
      border-radius: 50%; color: #b0402f; background: #fdf0ee; font-size: 18px; font-weight: 800;
    }
    .sil-ui-modal-overlay .clinical-delete-card .record-delete-header h3 { margin: 0; color: #10235b; font-size: 14px; font-weight: 800; }
    .sil-ui-modal-overlay .clinical-delete-card .record-delete-header p { margin: 3px 0 0; color: #7080a3; font-size: 10px; }
    .sil-ui-modal-overlay .clinical-delete-card .record-delete-summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 16px; margin: 14px 0; padding: 12px; border: 1px solid #eef1f8; border-radius: 10px; background: #fafbfe; }
    .sil-ui-modal-overlay .clinical-delete-card .record-delete-summary span { display: block; color: #8a97b0; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .02em; }
    .sil-ui-modal-overlay .clinical-delete-card .record-delete-summary strong { display: block; margin-top: 4px; color: #1c2d5c; font-size: 11px; font-weight: 750; }
    .sil-ui-modal-overlay .clinical-delete-warning { padding: 12px 13px; border: 1px solid #f0d693; border-radius: 10px; color: #92660c; background: #fff8e8; margin-bottom: 6px; }
    .sil-ui-modal-overlay .clinical-delete-warning p { margin: 0 0 6px; font-size: 10px; font-weight: 700; }
    .sil-ui-modal-overlay .clinical-delete-warning ul { margin: 0 0 6px; padding-left: 16px; font-size: 9.5px; }
    .sil-ui-modal-overlay .clinical-delete-warning li { margin-bottom: 2px; }

    .sil-ui-modal-overlay .clinical-record-detail-overlay .records-detail-grid,
    .clinical-record-detail-overlay .records-detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px 16px; margin-bottom: 14px; padding-bottom: 14px; border-bottom: 1px solid #eef1f8; font-size: 11px; color: #34466e; }
    .clinical-record-detail-overlay .records-detail-grid strong { color: #56698e; }
    .clinical-record-detail-overlay .records-service-list { display: grid; gap: 2px; margin: 8px 0 14px; }
    .clinical-record-detail-overlay .records-service-list > div { display: flex; align-items: center; justify-content: space-between; padding: 6px 4px; border-radius: 7px; font-size: 10px; color: #34466e; transition: background 120ms ease; }
    .clinical-record-detail-overlay .records-service-list > div:hover { background: #f6f9ff; }
    .clinical-record-detail-overlay .records-payment-box { padding: 13px; border: 1px solid #eef1f8; border-radius: 10px; background: #fafbfe; }
    .clinical-record-detail-overlay .records-payment-box h4 { margin: 0 0 10px; color: #445a86; font-size: 10px; font-weight: 800; }
    .clinical-record-detail-overlay .records-payment-box > div { display: flex; align-items: center; justify-content: space-between; padding: 4px 0; font-size: 10px; color: #34466e; }
    .clinical-record-detail-overlay .records-payment-box select { height: 30px; padding: 0 8px; border: 1px solid #dfe7f3; border-radius: 7px; font: inherit; font-size: 10px; }
    .clinical-record-detail-overlay .records-split-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 8px 0; }
    .clinical-record-detail-overlay .records-split-grid label { display: flex; flex-direction: column; gap: 4px; font-size: 9px; font-weight: 700; color: #445a86; }
    .clinical-record-detail-overlay .records-split-grid input { height: 30px; padding: 0 8px; border: 1px solid #dfe7f3; border-radius: 7px; font: inherit; font-size: 10px; }
    .clinical-record-detail-overlay .records-actions { display: flex; flex-wrap: wrap; gap: 8px; }

    .clinical-receipt-preview-overlay .receipt-preview-modal iframe { width: 100%; height: min(60vh, 620px); border: 1px solid #eef1f8; border-radius: 10px; background: #fff; margin: 10px 0; }
  `;
  document.head.appendChild(style);
}

module.exports = { applySilhouetteClinicalStyles };
