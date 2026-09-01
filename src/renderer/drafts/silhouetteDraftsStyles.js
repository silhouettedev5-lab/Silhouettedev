"use strict";

/**
 * Drafts' presentation-only visual layer, matching the Dashboard/Billing
 * premium CRM redesign. Deliberately restrained - this page is simple and
 * stays simple. Scoped under `.react-drafts` (already on the module root)
 * because `.draft-card`/`.draft-grid`/etc. are shared verbatim with
 * Analysis's chart cards in the legacy stylesheet - never edited unscoped.
 */
function applySilhouetteDraftsStyles() {
  if (typeof document === "undefined" || document.getElementById("silhouette-drafts-styles")) return;
  const style = document.createElement("style");
  style.id = "silhouette-drafts-styles";
  style.textContent = `
    #react-root .sil-ui-shell .react-drafts { background: transparent; box-shadow: none; border-radius: 0; padding: 0; }
    #react-root .sil-ui-shell .react-drafts .module-title-row { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 14px; margin: 0 0 15px; }
    #react-root .sil-ui-shell .react-drafts .module-title-row h2 { margin: 0; color: #10235b; font-size: clamp(19px, 1.55vw, 25px); line-height: 1.1; letter-spacing: -.025em; }
    #react-root .sil-ui-shell .react-drafts .module-title-row .module-muted { margin: 4px 0 0; color: #7080a3; font-size: 10px; font-weight: 600; }
    #react-root .sil-ui-shell .react-drafts .module-actions { display: flex; align-items: center; gap: 10px; }
    #react-root .sil-ui-shell .react-drafts .react-secondary-button {
      display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 14px;
      border: 1px solid #e4eaf5; border-radius: 8px; color: #335184; background: #fff;
      font: inherit; font-size: 10px; font-weight: 750; cursor: pointer;
      transition: color 140ms ease, background 140ms ease, border-color 140ms ease;
    }
    #react-root .sil-ui-shell .react-drafts .react-secondary-button:hover { color: #1f5ee8; border-color: #bdd1ff; background: #f8fbff; }
    #react-root .sil-ui-shell .react-drafts .react-primary-button {
      display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 14px;
      border: 1px solid #316ced; border-radius: 8px; color: #fff; background: #316ced;
      font: inherit; font-size: 10px; font-weight: 750; cursor: pointer; box-shadow: 0 4px 10px rgba(38, 99, 235, .2);
      transition: background 140ms ease;
    }
    #react-root .sil-ui-shell .react-drafts .react-primary-button:hover { background: #1f5ee8; }
    #react-root .sil-ui-shell .react-drafts .react-secondary-button.danger { color: #d9534f; border-color: #f3c6c6; }
    #react-root .sil-ui-shell .react-drafts .react-secondary-button.danger:hover { background: #fdf0ee; }

    #react-root .sil-ui-shell .react-drafts .module-panel {
      border: 1px solid #e5ebf6; border-radius: 12px; background: #fff; padding: 14px;
      box-shadow: 0 3px 10px rgba(31, 59, 117, .045); margin-bottom: 14px;
    }
    #react-root .sil-ui-shell .react-drafts .module-filter-grid { display: grid; grid-template-columns: minmax(0, 1fr) 180px; gap: 12px; margin: 0; }
    #react-root .sil-ui-shell .react-drafts .module-filter-grid label { display: flex; flex-direction: column; gap: 6px; color: #445a86; font-size: 10px; font-weight: 700; }
    #react-root .sil-ui-shell .react-drafts .module-filter-grid input,
    #react-root .sil-ui-shell .react-drafts .module-filter-grid select {
      height: 34px; padding: 0 10px; border: 1px solid #dfe7f3; border-radius: 9px;
      color: #1c2d5c; background: #fff; font: inherit; font-size: 11px;
    }
    #react-root .sil-ui-shell .react-drafts .module-filter-grid input:focus,
    #react-root .sil-ui-shell .react-drafts .module-filter-grid select:focus {
      outline: none; border-color: #6ea1ff; box-shadow: 0 0 0 3px rgba(80, 128, 247, .14);
    }

    #react-root .sil-ui-shell .react-drafts .draft-empty-state {
      display: flex; flex-direction: column; align-items: center; gap: 4px;
      padding: 34px 14px; border: 1px dashed #e5eaf4; border-radius: 12px;
      background: #fafbfe; text-align: center;
    }
    #react-root .sil-ui-shell .react-drafts .draft-empty-state strong { color: #34466e; font-size: 12px; font-weight: 750; }
    #react-root .sil-ui-shell .react-drafts .draft-empty-state span { color: #97a3ba; font-size: 10px; }

    #react-root .sil-ui-shell .react-drafts .draft-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
    #react-root .sil-ui-shell .react-drafts .draft-card {
      display: flex; flex-direction: column; gap: 10px;
      border: 1px solid #e6ebf5; border-radius: 12px; background: #fff; padding: 15px;
      box-shadow: 0 3px 10px rgba(31, 59, 117, .045);
      transition: border-color 140ms ease, box-shadow 140ms ease, transform 140ms ease;
    }
    #react-root .sil-ui-shell .react-drafts .draft-card:hover { border-color: #c7d9ff; box-shadow: 0 8px 18px rgba(42, 91, 183, .1); transform: translateY(-1px); }
    #react-root .sil-ui-shell .react-drafts .draft-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
    #react-root .sil-ui-shell .react-drafts .draft-eyebrow { display: block; color: #8a97b0; font-size: 8px; font-weight: 800; text-transform: uppercase; letter-spacing: .03em; }
    #react-root .sil-ui-shell .react-drafts .draft-card h3 { margin: 3px 0 0; color: #10235b; font-size: 13px; font-weight: 800; }
    #react-root .sil-ui-shell .react-drafts .draft-card-top > strong { color: #1c2d5c; font-size: 13px; font-weight: 850; white-space: nowrap; }
    #react-root .sil-ui-shell .react-drafts .draft-meta-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; padding: 10px 0; border-top: 1px solid #eef1f8; border-bottom: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .react-drafts .draft-meta-grid span { display: block; color: #8a97b0; font-size: 8px; font-weight: 700; text-transform: uppercase; letter-spacing: .02em; }
    #react-root .sil-ui-shell .react-drafts .draft-meta-grid strong { display: block; margin-top: 3px; color: #1c2d5c; font-size: 10.5px; font-weight: 750; }
    #react-root .sil-ui-shell .react-drafts .draft-card p { margin: 0; overflow: hidden; color: #6f7fa2; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
    #react-root .sil-ui-shell .react-drafts .draft-actions { display: flex; gap: 8px; margin-top: 2px; }
    #react-root .sil-ui-shell .react-drafts .draft-actions button { flex: 1; justify-content: center; }

    @media (prefers-reduced-motion: reduce) {
      #react-root .sil-ui-shell .react-drafts * { animation: none !important; transition: none !important; }
    }
    #react-root .sil-ui-shell .react-drafts .module-title-row { animation: sil-ui-drafts-fade-in 360ms ease both; }
    #react-root .sil-ui-shell .react-drafts .module-panel,
    #react-root .sil-ui-shell .react-drafts .draft-grid,
    #react-root .sil-ui-shell .react-drafts .draft-empty-state {
      animation: sil-ui-drafts-slide-up 420ms ease 90ms both;
    }
    @keyframes sil-ui-drafts-fade-in { from { opacity: 0; } to { opacity: 1; } }
    @keyframes sil-ui-drafts-slide-up { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }

    @media (max-width: 760px) {
      #react-root .sil-ui-shell .react-drafts .module-filter-grid { grid-template-columns: 1fr; }
      #react-root .sil-ui-shell .react-drafts .draft-grid { grid-template-columns: 1fr; }
      #react-root .sil-ui-shell .react-drafts .module-title-row { flex-direction: column; }
    }
  `;
  document.head.appendChild(style);
}

module.exports = { applySilhouetteDraftsStyles };
