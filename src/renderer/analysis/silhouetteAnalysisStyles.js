"use strict";

function applySilhouetteAnalysisStyles() {
  if (typeof document === "undefined" || document.getElementById("silhouette-analysis-styles")) return;
  const style = document.createElement("style");
  style.id = "silhouette-analysis-styles";
  style.textContent = `
    #react-root .sil-ui-shell .analysis-workspace-module { background: transparent; box-shadow: none; padding: 0; }
    #react-root .sil-ui-shell .analysis-workspace-module .module-actions { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-status { display:inline-flex; align-items:center; width:70px; min-width:70px; height:30px; color:#7080a3; font-size:9px; font-weight:600; opacity:0; transition:opacity 160ms ease; pointer-events:none; }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-status.is-visible { opacity:1; }
    #react-root .sil-ui-shell .analysis-workspace-module .module-panel { border:1px solid #e5ebf6; border-radius:12px; background:#fff; box-shadow:0 3px 10px rgba(31,59,117,.045); }

    /* --- Compact sticky stack: title + filters + tabs as ONE flush surface directly
       under the global app header. Pulled out of .react-shell-main's own padding via
       matching negative margins (18px <=1366px, 28px above - the two values that
       .react-shell-main's own padding rules actually resolve to at those widths) so
       there is no gap when stuck, then padding is reapplied for the visible inset. --- */
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-sticky-stack {
      position: sticky; top: 0; z-index: 12;
      background: #fff; border-bottom: 1px solid #e5ebf6;
      margin: -28px -28px 14px; padding: 8px 28px 0;
    }
    @media (max-width: 1366px) {
      #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-sticky-stack { margin: -18px -18px 12px; padding: 8px 18px 0; }
    }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-toolbar { display:flex; flex-wrap:wrap; align-items:center; gap:10px 20px; padding-bottom:8px; }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-toolbar h2 { margin:0; color:#10235b; font-size:16px; font-weight:800; letter-spacing:-.01em; white-space:nowrap; }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-filterbar { display:flex; flex-wrap:wrap; align-items:center; gap:8px 14px; flex:1 1 260px; min-width:0; }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-filter-label { color:#7080a3; font-size:9px; font-weight:750; text-transform:uppercase; letter-spacing:.03em; white-space:nowrap; }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-filter-field { display:inline-flex; align-items:center; gap:6px; color:#445a86; font-size:10px; font-weight:700; white-space:nowrap; }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-filter-field input { height:36px; padding:0 10px; border:1px solid #dfe7f3; border-radius:8px; color:#1c2d5c; background:#fff; font:inherit; font-size:11px; }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-filter-field input:focus { outline:none; border-color:#6ea1ff; box-shadow:0 0 0 3px rgba(80,128,247,.14); }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-filterbar .react-secondary-button { min-height:34px; }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-toolbar .module-actions { flex:0 0 auto; margin-left:auto; }
    #react-root .sil-ui-shell .analysis-workspace-module .react-primary-button, #react-root .sil-ui-shell .analysis-workspace-module .react-secondary-button { min-height:32px; border-radius:9px; font-size:10px; font-weight:750; transition:color 180ms ease,background-color 180ms ease,border-color 180ms ease,box-shadow 180ms ease; }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-tabs { position:relative; z-index:1; display:flex; gap:4px; overflow-x:auto; padding:6px 0; margin:0; border:0; border-radius:0; background:transparent; box-shadow:none; scrollbar-width:thin; }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-tab { flex:0 0 auto; min-height:32px; border:0; border-radius:8px; padding:0 12px; color:#617397; background:transparent; font:inherit; font-size:10px; font-weight:750; cursor:pointer; transition:color 180ms ease,background-color 180ms ease,box-shadow 180ms ease; }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-tab:hover { color:#1f5ee8; background:#f4f8ff; }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-tab.is-active { color:#fff; background:#2563eb; box-shadow:0 4px 10px rgba(37,99,235,.22); }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-tab-content { animation:sil-ui-analysis-reveal 240ms ease both; }
    @keyframes sil-ui-analysis-reveal { from { opacity:0; transform:translateY(5px); } to { opacity:1; transform:none; } }
    #react-root .sil-ui-shell .analysis-workspace-module .module-stat-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:12px; }
    #react-root .sil-ui-shell .analysis-workspace-module .module-stat-card { min-height:112px; padding:13px 14px; border:1px solid #e6ebf5; border-radius:11px; background:#fff; box-shadow:0 3px 10px rgba(31,59,117,.045); transform:none; transition:border-color 180ms ease,box-shadow 180ms ease; }
    #react-root .sil-ui-shell .analysis-workspace-module .module-stat-card:hover { transform:translateY(-2px); border-color:#c7d9ff; box-shadow:0 8px 18px rgba(42,91,183,.10); }
    #react-root .sil-ui-shell .analysis-workspace-module .module-stat-label { color:#6f7fa2; font-size:9px; font-weight:750; letter-spacing:.02em; text-transform:uppercase; }
    #react-root .sil-ui-shell .analysis-workspace-module .module-stat-value { margin-top:11px; color:#11255d; font-size:18px; font-weight:850; overflow-wrap:anywhere; }
    #react-root .sil-ui-shell .analysis-workspace-module .module-stat-subtext { margin-top:6px; color:#8692aa; font-size:9px; }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-chart-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(290px,1fr)); gap:14px; }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-chart-card { min-height:260px; border:1px solid #e5ebf6; border-radius:12px; background:#fff; box-shadow:0 3px 10px rgba(31,59,117,.045); cursor:default; transform:none; transition:border-color 180ms ease,box-shadow 180ms ease; }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-chart-card:hover { transform:none; border-color:#c7d9ff; box-shadow:0 8px 18px rgba(42,91,183,.10); }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-chart-card .chart-card-header { display:flex; align-items:start; justify-content:space-between; gap:12px; padding:14px 16px 8px; }
    #react-root .sil-ui-shell .analysis-workspace-module .chart-card-header h3 { margin:3px 0 0; color:#10235b; font-size:13px; }
    #react-root .sil-ui-shell .analysis-workspace-module .chart-card-header span { color:#7080a3; font-size:9px; font-weight:700; text-transform:uppercase; }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-chart-card > p { margin:8px 16px 14px; color:#7080a3; font-size:10px; line-height:1.45; }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-chart-svg, #react-root .sil-ui-shell .analysis-workspace-module .analysis-bars, #react-root .sil-ui-shell .analysis-workspace-module .analysis-pie-wrap { margin:0 16px; max-width:calc(100% - 32px); }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-bars { min-height:132px; }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-bar-row { display:grid; grid-template-columns:minmax(84px,1fr) minmax(110px,2fr); align-items:center; gap:8px; margin:8px 0; color:#4b5f89; font-size:10px; }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-bar-track { height:9px; overflow:hidden; border-radius:99px; background:#eef3fb; }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-bar-fill { height:100%; border-radius:inherit; transition:filter 180ms ease; }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-bar-fill:hover { filter:brightness(1.08); }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-pie { width:130px; height:130px; border-radius:50%; }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-pie-wrap { display:flex; gap:16px; align-items:center; min-height:150px; }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-legend { display:flex; flex:1; flex-direction:column; gap:6px; min-width:0; color:#596e95; font-size:9px; }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-legend span { overflow-wrap:anywhere; }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-reporting-panel, #react-root .sil-ui-shell .analysis-workspace-module .module-two-col { margin-top:14px; }
    #react-root .sil-ui-shell .analysis-workspace-module .module-table,
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-data-table { width:100%; border-collapse:separate; border-spacing:0; font-size:11px; }
    #react-root .sil-ui-shell .analysis-workspace-module .module-table th { position:sticky; top:0; z-index:1; color:#345391; background:#f4f7fd; font-size:9px; font-weight:800; }
    #react-root .sil-ui-shell .analysis-workspace-module .module-table th, #react-root .sil-ui-shell .analysis-workspace-module .module-table td { padding:10px 12px; border-bottom:1px solid #f0f3f8; }
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-data-scroll { max-height:52vh; overflow:auto; scrollbar-gutter:stable; -webkit-overflow-scrolling:touch; }
    #react-root .sil-ui-shell .analysis-workspace-module .analysis-report-number { text-align:right; font-variant-numeric:tabular-nums; }

    /* --- Hover-flicker fix: a legacy unscoped rule elsewhere in this app
       (.module-table/.inventory-table tbody tr hover, in index.jsx) applies
       important background/box-shadow plus a translateY(-2px) to ANY
       element carrying the shared module-table class. Because these
       Analysis tables must carry that class for their base look, they
       inherited that jump/glow. These rules neutralize it with matching
       importance and later cascade order, restoring a background-color-only
       transition that never moves the row. --- */
    #react-root .sil-ui-shell .analysis-workspace-module .module-table tbody tr,
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-data-table tbody tr {
      transform: none !important;
      box-shadow: none !important;
      transition: background-color 180ms ease, border-color 180ms ease, color 180ms ease !important;
    }
    #react-root .sil-ui-shell .analysis-workspace-module .module-table tbody tr:hover,
    #react-root .sil-ui-shell .analysis-workspace-module .module-table tbody tr:hover td,
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-data-table tbody tr:hover,
    #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-data-table tbody tr:hover td {
      transform: none !important;
      box-shadow: none !important;
      background: #fafcff !important;
      color: #34466e !important;
    }

    .analysis-report-modal .analysis-report-table, .analysis-report-modal .module-table { width:100%; border-collapse:separate; border-spacing:0; color:#34466e; font-size:11px; }
    .analysis-report-modal .sil-ui-analysis-report-scroll { max-height:48vh; overflow:auto; scrollbar-gutter:stable; border:1px solid #e5ebf6; border-radius:10px; }
    .analysis-report-modal .analysis-report-table th, .analysis-report-modal .module-table th { position:sticky; top:0; z-index:3; padding:11px 12px; color:#345391; background:#f4f7fd; font-size:9px; font-weight:800; white-space:nowrap; }
    .analysis-report-modal .analysis-report-table td, .analysis-report-modal .module-table td { padding:9px 12px; border-bottom:1px solid #f0f3f8; vertical-align:middle; }
    .analysis-report-modal .analysis-report-table tbody tr,
    .analysis-report-modal .module-table tbody tr {
      transform: none !important;
      box-shadow: none !important;
      transition: background-color 180ms ease, border-color 180ms ease, color 180ms ease !important;
    }
    .analysis-report-modal .analysis-report-table tbody tr:hover,
    .analysis-report-modal .analysis-report-table tbody tr:hover td,
    .analysis-report-modal .module-table tbody tr:hover,
    .analysis-report-modal .module-table tbody tr:hover td {
      transform: none !important;
      box-shadow: none !important;
      background: #fafcff !important;
      color: #34466e !important;
    }
    .analysis-report-modal .analysis-report-pagination { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding:12px 0 0; color:#7080a3; font-size:10px; }
    @media (max-width:900px) {
      #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-toolbar { align-items:flex-start; }
      #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-toolbar .module-actions { margin-left:0; }
    }
    @media (max-width:640px) {
      #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-filterbar { flex-direction:column; align-items:stretch; gap:6px; }
      #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-filter-field { justify-content:space-between; }
      #react-root .sil-ui-shell .analysis-workspace-module .sil-ui-analysis-filterbar .react-secondary-button { width:100%; justify-content:center; }
      #react-root .sil-ui-shell .analysis-workspace-module .analysis-pie-wrap { flex-direction:column; align-items:flex-start; }
    }
    @media (prefers-reduced-motion:reduce) { #react-root .sil-ui-shell .analysis-workspace-module * { animation:none !important; transition:none !important; } }
  `;
  document.head.appendChild(style);
}

module.exports = { applySilhouetteAnalysisStyles };
