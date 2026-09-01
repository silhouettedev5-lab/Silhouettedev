"use strict";

const React = require("react");
const { createRoot } = require("react-dom/client");
const { App } = require("./App.jsx");
const { routeFromLocation, shouldMountReact } = require("./routing");
const { applySilhouetteUiStyles } = require("./dashboard/silhouetteUiStyles");
const { applySilhouetteBillingStyles } = require("./billing/silhouetteBillingStyles");
const { applySilhouetteClinicalStyles } = require("./clinical-services/silhouetteClinicalStyles");
const { applySilhouetteDraftsStyles } = require("./drafts/silhouetteDraftsStyles");
const { applySilhouettePatientModalStyles } = require("./shared/silhouettePatientModalStyles");
const { applySilhouetteHeaderHandoffStyles } = require("./shared/silhouetteHeaderHandoffStyles");
const { applySilhouetteInventoryStyles } = require("./inventory/silhouetteInventoryStyles");
const { applySilhouettePRStyles } = require("./pr-management/silhouettePRStyles");
const { applySilhouetteAuditStyles } = require("./audit/silhouetteAuditStyles");
const { applySilhouetteAnalysisStyles } = require("./analysis/silhouetteAnalysisStyles");
const { applySilhouetteRecordsStyles } = require("./records/silhouetteRecordsStyles");

function performanceDebugEnabled() {
  if (typeof window === "undefined") return false;
  if (window.__SILHOUETTE_DEBUG_PERF === true) return true;
  try {
    return new URLSearchParams(window.location.search).get("debugPerf") === "1" || window.localStorage.getItem("silhouette.debugPerf") === "1";
  } catch (_) {
    return false;
  }
}

function perfMark(label, details = "") {
  if (!performanceDebugEnabled()) return;
  if (typeof window !== "undefined" && typeof window.__silhouettePerfMark === "function") {
    window.__silhouettePerfMark(label, details);
    return;
  }
  if (typeof console !== "undefined") console.info(`[PERF] ${label}${details ? ` ${details}` : ""}`);
}

perfMark("React bundle loaded");

function ensureReactRoot() {
  let root = document.getElementById("react-root");
  if (!root) {
    root = document.createElement("div");
    root.id = "react-root";
    document.body.appendChild(root);
  }
  return root;
}

function applyReactShellStyles() {
  if (document.getElementById("react-foundation-styles")) return;
  const startedAt = performance.now();
  const style = document.createElement("style");
  style.id = "react-foundation-styles";
  style.textContent = `
    #react-root { min-height: 100vh; background: #f8fafc; color: #0f172a; }
    body[data-react-shell-active="true"],
    #react-root,
    #react-root * {
      font-family: "Segoe UI", Inter, system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
      letter-spacing: 0;
      font-synthesis-weight: none;
    }
    #react-root {
      font-size: 14px;
      line-height: 1.45;
    }
    .react-app-shell { min-height: 100vh; display: flex; flex-direction: column; font-family: "Segoe UI", Inter, system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif; }
    .react-shell-header { min-height: 64px; display: flex; align-items: center; justify-content: space-between; padding: 0 24px; border-bottom: 1px solid #d7dee8; background: #ffffff; }
    .react-shell-title { font-weight: 700; font-size: 18px; }
    .react-shell-subtitle { color: #64748b; font-size: 12px; margin-top: 2px; }
    .react-shell-user { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: flex-end; }
    .react-shell-user span { color: #334155; font-size: 13px; font-weight: 700; }
    .react-shell-body { flex: 1; display: grid; grid-template-columns: 240px 1fr; min-height: 0; }
    .react-shell-sidebar { background: #111827; color: #ffffff; padding: 16px; display: flex; flex-direction: column; gap: 8px; }
    .react-shell-sidebar button { text-align: left; padding: 10px 12px; border: 1px solid transparent; background: transparent; color: #d1d5db; border-radius: 6px; cursor: pointer; font: inherit; }
    .react-shell-sidebar button.active, .react-shell-sidebar button:hover { background: #1f2937; color: #ffffff; border-color: #374151; }
    .react-shell-main { padding: 24px; overflow: auto; }
    .react-shell-footer { border-top: 1px solid #d7dee8; background: #ffffff; color: #64748b; font-size: 12px; padding: 10px 24px; }
    .react-placeholder-view { max-width: 760px; background: #ffffff; border: 1px solid #d7dee8; border-radius: 8px; padding: 24px; }
    .react-placeholder-view h2 { margin: 0 0 8px; font-size: 24px; }
    .react-placeholder-view p { color: #475569; line-height: 1.5; }
    .react-primary-button, .react-secondary-button { border: 0; border-radius: 6px; padding: 10px 14px; cursor: pointer; font: inherit; font-weight: 600; }
    .react-primary-button { background: #2563eb; color: #ffffff; }
    .react-secondary-button { background: #e5e7eb; color: #111827; }
    .react-secondary-button:disabled { opacity: 0.5; cursor: not-allowed; }
    .react-login-screen { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #f8fafc; font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    .react-login-panel { width: min(420px, 100%); background: #ffffff; border: 1px solid #d7dee8; border-radius: 8px; padding: 28px; box-shadow: 0 18px 48px rgba(15, 23, 42, 0.12); }
    .react-login-panel h1 { margin: 0 0 8px; font-size: 24px; color: #0f172a; }
    .react-login-panel p { margin: 0 0 22px; color: #64748b; }
    .react-login-panel form { display: flex; flex-direction: column; gap: 14px; margin-bottom: 12px; }
    .react-login-panel label { display: flex; flex-direction: column; gap: 6px; color: #475569; font-size: 13px; font-weight: 700; }
    .react-login-panel input { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; font: inherit; background: #ffffff; color: #0f172a; }
    .react-login-panel .react-primary-button, .react-login-panel .react-secondary-button { width: 100%; }
    .react-dashboard { max-width: 1400px; margin: 0 auto; }
    .dashboard-title-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 24px; }
    .dashboard-title-row h2 { margin: 0; font-size: 28px; }
    .dashboard-nav-grid, .dashboard-summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 24px; }
    .dashboard-payment-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; }
    .dashboard-nav-card, .dashboard-summary-card { text-align: left; border: 1px solid #d7dee8; background: #ffffff; color: #0f172a; border-radius: 8px; padding: 16px; cursor: pointer; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08); font: inherit; }
    .dashboard-nav-card:hover, .dashboard-summary-card:hover { border-color: #2563eb; transform: translateY(-1px); }
    .dashboard-nav-title, .dashboard-summary-value { font-weight: 700; font-size: 20px; }
    .dashboard-nav-subtitle, .dashboard-summary-label, .dashboard-summary-subtext, .dashboard-help-text { color: #64748b; font-size: 13px; }
    .dashboard-summary-label { margin-bottom: 8px; }
    .dashboard-summary-subtext { margin-top: 8px; }
    .dashboard-panel { background: #ffffff; border: 1px solid #d7dee8; border-radius: 8px; padding: 20px; margin-bottom: 24px; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06); }
    .dashboard-panel h3 { margin: 0 0 16px; font-size: 18px; }
    .dashboard-panel-header, .dashboard-modal-header { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 16px; }
    .dashboard-button-group { display: flex; gap: 8px; flex-wrap: wrap; }
    .dashboard-table { width: 100%; border-collapse: collapse; font-size: 14px; }
    .dashboard-table th, .dashboard-table td { border-bottom: 1px solid #e5e7eb; padding: 10px; text-align: left; vertical-align: top; }
    .dashboard-table th { color: #475569; font-weight: 700; background: #f8fafc; }
    .dashboard-empty { color: #64748b; text-align: center; padding: 24px; border: 1px dashed #cbd5e1; border-radius: 8px; background: #f8fafc; }
    .react-records { max-width: 1400px; margin: 0 auto; }
    .records-title-row, .records-modal-header, .records-date-row, .records-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .records-title-row h2 { margin: 0 0 16px; font-size: 28px; }
    .records-stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 24px; }
    .records-stat-card, .records-panel { background: #ffffff; border: 1px solid #d7dee8; border-radius: 8px; padding: 18px; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06); }
    .records-stat-label { color: #64748b; font-size: 13px; margin-bottom: 8px; }
    .records-stat-value { font-weight: 800; font-size: 22px; }
    .records-stat-subtext { color: #64748b; font-size: 12px; margin-top: 6px; }
    .records-panel { margin-bottom: 24px; }
    .records-filter-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; align-items: end; margin-bottom: 16px; }
    .records-filter-grid label, .records-search-row label, .records-split-grid label { display: flex; flex-direction: column; gap: 6px; color: #475569; font-size: 13px; font-weight: 600; }
    .records-filter-grid input, .records-filter-grid select, .records-search-row input, .records-date-row input, .records-payment-box select, .records-split-grid input { border: 1px solid #cbd5e1; border-radius: 6px; padding: 9px 10px; font: inherit; background: #ffffff; color: #0f172a; }
    .records-search-row { display: grid; grid-template-columns: minmax(220px, 1fr) auto; gap: 16px; align-items: end; margin-top: 16px; }
    .records-checkbox { flex-direction: row !important; align-items: center; color: #0f172a !important; }
    .records-list { display: flex; flex-direction: column; gap: 12px; max-height: 560px; overflow: auto; padding-right: 8px; }
    .records-card { width: 100%; display: grid; grid-template-columns: 48px minmax(0, 1fr) auto; gap: 14px; align-items: center; text-align: left; background: #ffffff; border: 1px solid #d7dee8; border-left: 4px solid #60a5fa; border-radius: 8px; padding: 14px; cursor: pointer; font: inherit; color: #0f172a; }
    .records-card:hover { border-color: #2563eb; box-shadow: 0 6px 18px rgba(15, 23, 42, 0.10); }
    .records-card-avatar { width: 40px; height: 40px; border-radius: 999px; background: #f1f5f9; color: #0e4a7c; display: flex; align-items: center; justify-content: center; font-weight: 800; }
    .records-card-title { font-weight: 800; margin-bottom: 6px; }
    .records-card-meta { display: flex; flex-wrap: wrap; gap: 8px 14px; color: #64748b; font-size: 12px; }
    .records-card-side { display: flex; flex-direction: column; align-items: flex-end; gap: 5px; min-width: 130px; }
    .records-card-side > span:not(.records-badge) { color: #64748b; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; }
    .records-badge { background: #eef2ff; color: #3730a3; border: 1px solid #c7d2fe; border-radius: 999px; padding: 2px 8px; font-size: 11px; font-weight: 700; }
    .records-empty { color: #64748b; text-align: center; padding: 28px; border: 1px dashed #cbd5e1; border-radius: 8px; background: #f8fafc; }
    .records-detail-modal { max-width: 760px; }
    .records-detail-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; margin-bottom: 16px; }
    .records-payment-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; }
    .records-payment-box > div { display: flex; justify-content: space-between; gap: 12px; margin: 8px 0; }
    .records-split-grid { display: grid !important; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px !important; margin: 12px 0 !important; }
    @media (max-width: 760px) { .records-card { grid-template-columns: 40px 1fr; } .records-card-side { grid-column: 1 / -1; align-items: flex-start; } .records-search-row { grid-template-columns: 1fr; } }
    .react-inventory { max-width: 1400px; margin: 0 auto; }
    .inventory-title-row, .inventory-modal-header, .inventory-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .inventory-title-row h2 { margin: 0 0 16px; font-size: 28px; }
    .inventory-stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 24px; }
    .inventory-stat-card, .inventory-panel { background: #ffffff; border: 1px solid #d7dee8; border-radius: 8px; padding: 18px; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06); }
    .inventory-stat-label, .inventory-stat-subtext, .inventory-muted { color: #64748b; font-size: 13px; }
    .inventory-stat-label { margin-bottom: 8px; }
    .inventory-stat-value { font-weight: 800; font-size: 22px; }
    .inventory-stat-subtext { margin-top: 6px; }
    .inventory-panel { margin-bottom: 24px; }
    .inventory-filter-grid, .inventory-form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; align-items: end; }
    .inventory-filter-grid label, .inventory-form-grid label, .inventory-category-editor label { display: flex; flex-direction: column; gap: 6px; color: #475569; font-size: 13px; font-weight: 600; }
    .inventory-filter-grid input, .inventory-filter-grid select, .inventory-form-grid input, .inventory-category-editor input { border: 1px solid #cbd5e1; border-radius: 6px; padding: 9px 10px; font: inherit; background: #ffffff; color: #0f172a; }
    .inventory-table-wrapper { overflow: auto; }
    .inventory-table { width: 100%; border-collapse: collapse; font-size: 14px; }
    .inventory-table th, .inventory-table td { border-bottom: 1px solid #e5e7eb; padding: 10px; text-align: left; vertical-align: top; }
    .inventory-table th { color: #475569; font-weight: 700; background: #f8fafc; }
    .inventory-table .right { text-align: right; }
    .inventory-table .strong { font-weight: 800; color: #2563eb; }
    .inventory-category-row td { background: #f8fafc; font-weight: 800; color: #334155; }
    .inventory-badge { display: inline-block; background: #eef2ff; color: #3730a3; border: 1px solid #c7d2fe; border-radius: 999px; padding: 2px 8px; font-size: 12px; font-weight: 700; }
    .inventory-empty { color: #64748b; text-align: center; padding: 28px; border: 1px dashed #cbd5e1; border-radius: 8px; background: #f8fafc; }
    .inventory-error { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; border-radius: 6px; padding: 10px 12px; margin: 10px 0; }
    .inventory-category-modal { max-width: 980px; }
    .inventory-category-grid { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 18px; align-items: start; }
    .inventory-category-editor { border: 1px solid #d7dee8; border-radius: 8px; padding: 14px; background: #f8fafc; }
    .inventory-edit-modal { max-width: 720px; }
    .react-secondary-button.danger { color: #b91c1c; }
    @media (max-width: 900px) { .inventory-category-grid { grid-template-columns: 1fr; } }
    .react-module { max-width: 1400px; margin: 0 auto; }
    .module-title-row, .module-header-row, .module-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .module-title-row h2 { margin: 0 0 16px; font-size: 28px; }
    .module-stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 24px; }
    .module-stat-card, .module-panel { background: #ffffff; border: 1px solid #d7dee8; border-radius: 8px; padding: 18px; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06); }
    .module-stat-label, .module-stat-subtext, .module-muted { color: #64748b; font-size: 13px; }
    .module-stat-label { margin-bottom: 8px; }
    .module-stat-value { font-weight: 800; font-size: 22px; }
    .module-stat-subtext { margin-top: 6px; }
    .module-panel { margin-bottom: 24px; }
    .module-form-grid, .module-filter-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; align-items: end; }
    .module-form-grid label, .module-filter-grid label { display: flex; flex-direction: column; gap: 6px; color: #475569; font-size: 13px; font-weight: 600; }
    .module-form-grid input, .module-form-grid select, .module-filter-grid input, .module-filter-grid select { border: 1px solid #cbd5e1; border-radius: 6px; padding: 9px 10px; font: inherit; background: #ffffff; color: #0f172a; }
    .module-table { width: 100%; border-collapse: collapse; font-size: 14px; margin-top: 14px; }
    .module-table th, .module-table td { border-bottom: 1px solid #e5e7eb; padding: 10px; text-align: left; vertical-align: top; }
    .module-table th { color: #475569; font-weight: 700; background: #f8fafc; }
    .module-empty { color: #64748b; text-align: center; padding: 28px; border: 1px dashed #cbd5e1; border-radius: 8px; background: #f8fafc; margin-top: 14px; }
    .module-error { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; border-radius: 6px; padding: 10px 12px; margin: 10px 0; }
    .module-success { background: #ecfdf5; border: 1px solid #bbf7d0; color: #166534; border-radius: 6px; padding: 10px 12px; margin: 0 0 16px; }
    .module-subpanel { background: #f8fafc; border: 1px solid #d7dee8; border-radius: 8px; padding: 14px; margin: 14px 0; }
    .module-list-row { display: flex; justify-content: space-between; gap: 16px; padding: 8px 0; border-bottom: 1px solid #e5e7eb; }
    .module-actions.end { justify-content: flex-end; margin-top: 14px; }
    .module-modal { max-width: 760px; }
    .module-two-col { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 18px; align-items: start; }
    .modal-overlay { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.68); display: flex; align-items: center; justify-content: center; z-index: 10000; padding: 24px; }
    .modal-content { background: #ffffff; color: #0f172a; width: min(900px, 96vw); max-height: 90vh; overflow: auto; border-radius: 8px; padding: 16px; box-shadow: 0 20px 60px rgba(15, 23, 42, 0.35); }
    .modal-content iframe { width: 100%; min-height: 360px; border: 1px solid #d7dee8; background: #ffffff; }
    .auth-screen { min-height: 100vh; display: grid; place-items: center; padding: 32px; background: radial-gradient(circle at 20% 8%, #2f62ff 0, #1e40ff 34%, #0728c8 100%); font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; overflow: hidden; }
    .auth-card { position: relative; width: min(75vw, 1180px); height: min(80vh, 720px); min-height: 620px; display: grid; grid-template-columns: 1fr 1.05fr; gap: 28px; padding: 22px; border-radius: 46px; background: linear-gradient(145deg, rgba(255,255,255,0.98), rgba(245,248,255,0.94)); box-shadow: 0 44px 100px rgba(4, 20, 122, 0.46), inset 0 1px 0 rgba(255,255,255,0.95), inset 0 -20px 70px rgba(30,64,255,0.08); transition: background 640ms ease, transform 640ms ease, box-shadow 640ms ease; animation: auth-breathe 7s ease-in-out infinite; }
    .auth-panel { min-width: 0; border-radius: 36px; transition: transform 620ms cubic-bezier(.2,.8,.2,1), opacity 360ms ease; }
    .form-panel { position: relative; z-index: 2; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 34px 56px; background: rgba(255,255,255,0.28); }
    .visual-panel { overflow: hidden; }
    .auth-card.signup-mode .form-panel { transform: translateX(calc(100% + 28px)); }
    .auth-card.signup-mode .visual-panel { transform: translateX(calc(-100% - 28px)); }
    .auth-logo { display: flex; flex-direction: column; align-items: center; gap: 8px; margin-bottom: 30px; color: #102266; text-align: center; }
    .auth-logo-mark { width: 52px; height: 52px; border-radius: 18px; display: grid; place-items: center; color: #ffffff; font-size: 24px; font-weight: 900; background: linear-gradient(145deg, #4067ff, #102ee8); box-shadow: 0 18px 34px rgba(30,64,255,0.33), inset 0 1px 0 rgba(255,255,255,0.45); transform: rotate(45deg); }
    .auth-logo-mark span { transform: rotate(-45deg); }
    .auth-logo strong { display: block; font-size: 22px; line-height: 1; color: #1e40ff; }
    .auth-logo small { display: block; margin-top: 4px; color: #172554; font-weight: 700; font-size: 12px; }
    .auth-copy { text-align: center; margin-bottom: 24px; }
    .auth-copy h1 { margin: 0; color: #07164f; font-size: 30px; line-height: 1.1; letter-spacing: 0; }
    .auth-copy p { margin: 9px 0 0; color: #6b78ac; font-weight: 600; font-size: 14px; }
    .auth-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; width: min(330px, 100%); margin-bottom: 28px; }
    .auth-tabs button { height: 46px; border: 0; border-radius: 20px; cursor: pointer; color: #52629b; font: inherit; font-weight: 800; background: rgba(255,255,255,0.72); box-shadow: 10px 12px 24px rgba(15,39,122,0.12), -8px -8px 18px rgba(255,255,255,0.9), inset 0 1px 0 rgba(255,255,255,0.95); transition: transform 180ms ease, box-shadow 180ms ease, color 180ms ease, background 180ms ease; }
    .auth-tabs button.active { color: #ffffff; background: linear-gradient(145deg, #4d73ff, #1e40ff); box-shadow: 0 18px 30px rgba(30,64,255,0.36), inset 0 1px 0 rgba(255,255,255,0.36); }
    .auth-tabs button:hover, .auth-submit:hover, .auth-legacy-link:hover, .auth-icon-button:hover { transform: translateY(-2px) scale(1.01); }
    .auth-tabs button:active, .auth-submit:active, .auth-legacy-link:active, .auth-icon-button:active { transform: translateY(1px) scale(0.99); }
    .auth-form { width: min(420px, 100%); display: flex; flex-direction: column; gap: 13px; }
    .auth-form label { display: flex; flex-direction: column; gap: 7px; color: #52629b; font-size: 12px; font-weight: 800; }
    .auth-form input, .auth-form select { width: 100%; height: 50px; border: 1px solid rgba(124,145,212,0.28); border-radius: 20px; padding: 0 18px; outline: none; color: #10205c; background: rgba(255,255,255,0.74); font: inherit; font-weight: 700; box-shadow: inset 5px 6px 14px rgba(45,67,140,0.08), inset -6px -6px 16px rgba(255,255,255,0.95), 0 10px 24px rgba(31,53,129,0.08); transition: box-shadow 190ms ease, border-color 190ms ease, transform 190ms ease, background 190ms ease; }
    .auth-form input:focus, .auth-form select:focus { border-color: rgba(30,64,255,0.55); background: #ffffff; box-shadow: 0 0 0 5px rgba(30,64,255,0.10), 0 16px 34px rgba(30,64,255,0.16), inset 0 1px 0 rgba(255,255,255,0.95); transform: translateY(-1px); }
    .auth-password-field { position: relative; }
    .auth-password-field input { padding-right: 78px; }
    .auth-icon-button { position: absolute; right: 8px; top: 7px; height: 36px; min-width: 58px; border: 0; border-radius: 15px; color: #1e40ff; background: rgba(255,255,255,0.78); cursor: pointer; font-size: 11px; font-weight: 900; box-shadow: 0 8px 18px rgba(30,64,255,0.13), inset 0 1px 0 rgba(255,255,255,0.9); transition: transform 180ms ease, box-shadow 180ms ease; }
    .auth-row { display: flex; justify-content: space-between; align-items: center; min-height: 28px; }
    .auth-checkbox { flex-direction: row !important; align-items: center; gap: 9px !important; color: #52629b !important; }
    .auth-checkbox input { width: 18px; height: 18px; border-radius: 6px; box-shadow: none; }
    .auth-error { border-radius: 18px; padding: 12px 14px; color: #a31632; background: rgba(255,237,242,0.86); border: 1px solid rgba(255,175,192,0.72); font-size: 13px; font-weight: 700; }
    .auth-submit { width: 100%; height: 58px; border: 0; border-radius: 22px; margin-top: 4px; color: #ffffff; cursor: pointer; font: inherit; font-size: 15px; font-weight: 900; background: linear-gradient(145deg, #5277ff, #1e40ff 58%, #1230d9); box-shadow: 0 22px 34px rgba(30,64,255,0.36), inset 0 1px 0 rgba(255,255,255,0.42), inset 0 -10px 20px rgba(5,18,134,0.18); transition: transform 180ms ease, box-shadow 180ms ease, filter 180ms ease; }
    .auth-submit:disabled, .auth-tabs button:disabled, .auth-icon-button:disabled { opacity: 0.62; cursor: not-allowed; }
    .auth-toggle-copy { margin-top: 20px; color: #6473a5; font-size: 14px; font-weight: 700; }
    .auth-toggle-copy button, .auth-legacy-link { border: 0; background: transparent; color: #1e40ff; cursor: pointer; font: inherit; font-weight: 900; }
    .auth-legacy-link { margin-top: 14px; padding: 8px 12px; border-radius: 16px; background: rgba(255,255,255,0.44); box-shadow: inset 0 1px 0 rgba(255,255,255,0.8); transition: transform 180ms ease; }
    .auth-illustration { position: relative; width: 100%; height: 100%; overflow: hidden; border-radius: 34px; background: linear-gradient(150deg, #eff4ff 0%, #577dff 32%, #173ff2 58%, #061c9f 100%); box-shadow: inset 0 1px 0 rgba(255,255,255,0.5), inset 0 -30px 70px rgba(1,12,84,0.36), 0 30px 70px rgba(30,64,255,0.24); }
    .auth-illustration::before { content: ""; position: absolute; width: 620px; height: 620px; left: 5%; top: -34%; border-radius: 50%; background: radial-gradient(circle at 35% 32%, #ffffff 0, #e7ebff 48%, #b8c3ff 100%); box-shadow: inset -24px -28px 70px rgba(30,64,255,0.12); }
    .auth-illustration::after { content: ""; position: absolute; width: 110px; height: 110px; right: -30px; top: 28%; border-radius: 50%; background: rgba(222,232,255,0.65); filter: blur(0.2px); }
    .orb { position: absolute; border-radius: 50%; z-index: 2; }
    .orb-large { width: 84px; height: 84px; left: 32%; top: 36%; background: radial-gradient(circle at 32% 28%, #7894ff, #0d2edc 62%, #061173); box-shadow: 0 22px 44px rgba(1,20,129,0.42), inset 10px 12px 22px rgba(255,255,255,0.22); animation: float-orb 5.8s ease-in-out infinite; }
    .orb-small { width: 46px; height: 46px; right: 12%; top: 24%; background: rgba(210,224,255,0.68); box-shadow: inset 8px 10px 20px rgba(255,255,255,0.38); animation: float-orb 7s ease-in-out infinite reverse; }
    .wave { position: absolute; left: -12%; right: -14%; height: 46%; border-radius: 50% 50% 0 0; transform: rotate(8deg); }
    .wave-a { bottom: 16%; background: linear-gradient(145deg, #1335d7, #00146f); box-shadow: inset 18px 28px 60px rgba(255,255,255,0.1); }
    .wave-b { bottom: -4%; left: 18%; background: linear-gradient(145deg, #d9e7ff, #76a0ff 54%, #3d67ff); box-shadow: inset -16px -30px 60px rgba(11,42,183,0.2); }
    .auth-quote { position: absolute; z-index: 4; left: 0; right: 0; bottom: 100px; color: #ffffff; text-align: center; font-size: 22px; line-height: 1.22; font-weight: 900; text-shadow: 0 8px 22px rgba(0,17,104,0.36); }
    .auth-dots { position: absolute; z-index: 5; left: 0; right: 0; bottom: 58px; display: flex; justify-content: center; gap: 12px; }
    .auth-dots span { width: 12px; height: 12px; border-radius: 50%; background: rgba(255,255,255,0.42); }
    .auth-dots span.active { background: #ffffff; box-shadow: 0 0 18px rgba(255,255,255,0.8); }
    .auth-card-success { display: flex; flex-direction: column; align-items: center; justify-content: center; color: #ffffff; background: linear-gradient(145deg, #315fff, #1e40ff 48%, #0823b7); text-align: center; box-shadow: 0 44px 110px rgba(1,19,116,0.52), inset 0 1px 0 rgba(255,255,255,0.28); }
    .auth-card-success h1 { margin: 28px 0 8px; font-size: 34px; letter-spacing: 0; }
    .auth-card-success h2 { margin: 0 0 12px; font-size: 24px; font-weight: 800; }
    .auth-card-success p { margin: 0; font-size: 17px; color: rgba(255,255,255,0.86); font-weight: 700; }
    .success-check { width: 96px; height: 96px; border-radius: 50%; display: grid; place-items: center; color: #1e40ff; font-size: 52px; font-weight: 900; background: #ffffff; box-shadow: 0 24px 54px rgba(0,19,122,0.34), inset 0 1px 0 rgba(255,255,255,0.88); animation: success-pop 720ms cubic-bezier(.2,.9,.2,1); }
    .success-progress { width: min(520px, 68%); height: 8px; border-radius: 999px; margin-top: 48px; background: rgba(255,255,255,0.22); overflow: hidden; }
    .success-progress span { display: block; height: 100%; width: 100%; border-radius: inherit; background: #ffffff; animation: success-progress 4s linear forwards; transform-origin: left center; }
    .success-countdown { width: min(520px, 68%); display: flex; justify-content: flex-end; margin-top: 14px; color: rgba(255,255,255,0.9); font-weight: 800; }
    .success-particles span { position: absolute; width: 4px; height: 4px; border-radius: 50%; background: rgba(255,255,255,0.8); left: calc(50% + (var(--x, 0) * 1px)); top: calc(50% + (var(--y, 0) * 1px)); animation: particle-float 4s ease-in-out infinite; }
    .success-particles span:nth-child(1) { --x: -140; --y: -110; animation-delay: 0s; }
    .success-particles span:nth-child(2) { --x: 120; --y: -125; animation-delay: .2s; }
    .success-particles span:nth-child(3) { --x: 190; --y: -40; animation-delay: .4s; }
    .success-particles span:nth-child(4) { --x: -210; --y: -20; animation-delay: .6s; }
    .success-particles span:nth-child(5) { --x: -90; --y: 150; animation-delay: .8s; }
    .success-particles span:nth-child(6) { --x: 160; --y: 128; animation-delay: 1s; }
    .success-particles span:nth-child(7) { --x: 40; --y: -172; animation-delay: 1.2s; }
    .success-particles span:nth-child(8) { --x: -36; --y: 188; animation-delay: 1.4s; }
    #react-root { height: 100vh; min-height: 100vh; overflow: hidden; background: radial-gradient(circle at 18% 8%, rgba(80, 125, 255, 0.22), transparent 34%), linear-gradient(135deg, #eef5ff 0%, #f8fbff 48%, #e7efff 100%); }
    .react-app-shell { height: 100vh; min-height: 100vh; display: grid; grid-template-columns: 280px minmax(0, 1fr); overflow: hidden; background: transparent; color: #0c1b52; }
    .react-app-shell.sidebar-collapsed { grid-template-columns: 80px minmax(0, 1fr); }
    .react-shell-sidebar { position: sticky; top: 0; left: 0; z-index: 70; height: 100vh; width: 280px; display: flex; flex-direction: column; gap: 16px; padding: 18px 14px; overflow: hidden; background: linear-gradient(155deg, rgba(37, 99, 235, 0.98), rgba(30, 64, 255, 0.96) 48%, rgba(7, 22, 79, 0.98)); color: #ffffff; border: 1px solid rgba(255,255,255,0.2); border-radius: 0 34px 34px 0; box-shadow: 28px 0 70px rgba(30, 64, 255, 0.28), inset 0 1px 0 rgba(255,255,255,0.38), inset -18px 0 50px rgba(1, 20, 120, 0.16); transition: width 300ms ease, padding 300ms ease; }
    .sidebar-collapsed .react-shell-sidebar { width: 80px; padding: 18px 10px; }
    .sidebar-logo-row { flex: 0 0 auto; display: grid; grid-template-columns: 46px minmax(0, 1fr) 34px; align-items: center; gap: 10px; min-height: 58px; padding: 6px; border-radius: 24px; background: rgba(255,255,255,0.12); box-shadow: inset 0 1px 0 rgba(255,255,255,0.24), 0 14px 36px rgba(0,18,120,0.18); }
    .sidebar-logo-mark { width: 44px; height: 44px; border-radius: 17px; display: grid; place-items: center; color: #1e40ff; background: linear-gradient(145deg, #ffffff, #dfe8ff); font-weight: 900; font-size: 24px; box-shadow: 0 14px 28px rgba(4, 22, 115, 0.24), inset 0 1px 0 rgba(255,255,255,0.92); }
    .sidebar-logo-text { min-width: 0; display: flex; flex-direction: column; line-height: 1.05; transition: opacity 250ms ease; }
    .sidebar-logo-text strong { font-size: 18px; }
    .sidebar-logo-text span { font-size: 11px; color: rgba(255,255,255,0.72); margin-top: 4px; font-weight: 800; }
    .sidebar-collapse-button, .shell-icon-button { width: 34px; height: 34px; border: 0; border-radius: 14px; cursor: pointer; display: grid; place-items: center; color: #1e40ff; background: rgba(255,255,255,0.9); font: inherit; font-size: 22px; font-weight: 900; box-shadow: 0 12px 24px rgba(6,23,120,0.22), inset 0 1px 0 rgba(255,255,255,0.94); transition: transform 180ms ease, box-shadow 180ms ease; }
    .sidebar-collapse-button:hover, .shell-icon-button:hover { transform: translateY(-2px); box-shadow: 0 18px 34px rgba(6,23,120,0.28), inset 0 1px 0 rgba(255,255,255,0.96); }
    .sidebar-menu { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 8px 4px; scrollbar-width: none; display: flex; flex-direction: column; gap: 8px; }
    .sidebar-menu::-webkit-scrollbar { width: 0; height: 0; }
    .react-shell-sidebar button { font: inherit; }
    .sidebar-menu button, .sidebar-logout-button { width: 100%; min-height: 50px; display: flex; align-items: center; gap: 12px; padding: 0 12px; border: 1px solid transparent; border-radius: 20px; cursor: pointer; color: rgba(255,255,255,0.84); background: transparent; text-align: left; font-weight: 850; transition: transform 220ms ease, background 220ms ease, box-shadow 220ms ease, color 220ms ease; }
    .sidebar-menu button { position: relative; }
    .sidebar-menu button:hover { transform: translateY(-2px); background: rgba(255,255,255,0.13); box-shadow: 0 12px 28px rgba(2,14,92,0.18), inset 0 1px 0 rgba(255,255,255,0.16); color: #ffffff; }
    .sidebar-menu button.active { color: #ffffff; background: linear-gradient(145deg, rgba(255,255,255,0.24), rgba(255,255,255,0.10)); border-color: rgba(255,255,255,0.28); box-shadow: 0 18px 44px rgba(2,16,110,0.32), 0 0 28px rgba(160,190,255,0.28), inset 0 1px 0 rgba(255,255,255,0.34); }
    .nav-icon { flex: 0 0 28px; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 12px; background: rgba(255,255,255,0.14); box-shadow: inset 0 1px 0 rgba(255,255,255,0.18); font-size: 16px; }
    .nav-label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: opacity 220ms ease, width 220ms ease; }
    .sidebar-profile { flex: 0 0 auto; display: flex; align-items: center; gap: 10px; padding: 10px; border-radius: 24px; background: rgba(255,255,255,0.13); box-shadow: inset 0 1px 0 rgba(255,255,255,0.22), 0 16px 34px rgba(0,16,108,0.18); }
    .sidebar-avatar { flex: 0 0 42px; width: 42px; height: 42px; display: grid; place-items: center; border-radius: 16px; color: #1e40ff; background: linear-gradient(145deg, #ffffff, #dbe7ff); font-weight: 900; box-shadow: 0 14px 26px rgba(2,18,102,0.2); }
    .sidebar-profile-text { min-width: 0; display: flex; flex-direction: column; line-height: 1.1; }
    .sidebar-profile-text strong { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 13px; }
    .sidebar-profile-text span { color: rgba(255,255,255,0.72); font-size: 11px; margin-top: 4px; }
    .sidebar-logout-button { flex: 0 0 auto; color: #ffffff; background: linear-gradient(145deg, #78a0ff, #1e40ff 58%, #122bc1); justify-content: flex-start; box-shadow: 0 20px 44px rgba(2,16,110,0.34), inset 0 1px 0 rgba(255,255,255,0.34); }
    .sidebar-logout-button:hover { transform: translateY(-2px); box-shadow: 0 26px 54px rgba(2,16,110,0.42), 0 0 26px rgba(176,205,255,0.2), inset 0 1px 0 rgba(255,255,255,0.38); }
    .sidebar-collapsed .sidebar-logo-text, .sidebar-collapsed .nav-label, .sidebar-collapsed .sidebar-profile-text { opacity: 0; width: 0; pointer-events: none; }
    .sidebar-collapsed .sidebar-logo-row { grid-template-columns: 44px; justify-content: center; }
    .sidebar-collapsed .sidebar-collapse-button { position: absolute; top: 72px; left: 50px; }
    .sidebar-collapsed .sidebar-menu button, .sidebar-collapsed .sidebar-logout-button { justify-content: center; padding: 0; }
    .sidebar-collapsed .sidebar-profile { justify-content: center; padding: 8px; }
    .react-shell-workspace { min-width: 0; height: 100vh; display: grid; grid-template-rows: 88px minmax(0, 1fr); overflow: hidden; }
    .react-shell-header { position: sticky; top: 0; z-index: 60; min-height: 88px; display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 16px 28px; border: 0; background: rgba(255,255,255,0.74); backdrop-filter: blur(22px); box-shadow: 0 18px 48px rgba(15, 51, 155, 0.12), inset 0 1px 0 rgba(255,255,255,0.9); animation: shell-header-drop 700ms ease both; }
    .react-shell-title { font-size: 24px; font-weight: 900; color: #07164f; letter-spacing: 0; }
    .react-shell-subtitle { margin-top: 4px; font-size: 13px; color: #6273ad; font-weight: 700; }
    .react-shell-actions { display: flex; align-items: center; gap: 10px; }
    .shell-action-button, .shell-profile-button { width: 46px; height: 46px; border: 0; border-radius: 18px; cursor: pointer; display: grid; place-items: center; color: #1e40ff; background: linear-gradient(145deg, #ffffff, #edf3ff); font: inherit; font-size: 18px; font-weight: 900; box-shadow: 0 14px 30px rgba(30,64,255,0.16), inset 0 1px 0 rgba(255,255,255,0.96), inset 0 -8px 16px rgba(30,64,255,0.05); transition: transform 200ms ease, box-shadow 200ms ease; }
    .shell-action-button:hover, .shell-profile-button:hover { transform: translateY(-3px) scale(1.02); box-shadow: 0 22px 42px rgba(30,64,255,0.24), inset 0 1px 0 rgba(255,255,255,0.98); }
    .shell-profile-button { color: #ffffff; background: linear-gradient(145deg, #5d82ff, #1e40ff); }
    .react-shell-main { min-height: 0; overflow: auto; padding: 28px; scroll-behavior: smooth; }
    .react-shell-main::-webkit-scrollbar { width: 10px; }
    .react-shell-main::-webkit-scrollbar-thumb { border-radius: 999px; background: rgba(30,64,255,0.25); border: 3px solid transparent; background-clip: content-box; }
    .shell-panel-overlay { position: fixed; inset: 0; z-index: 10020; display: flex; justify-content: flex-end; align-items: flex-start; padding: 104px 28px 28px; background: rgba(9, 20, 67, 0.12); backdrop-filter: blur(7px); }
    .shell-floating-panel { width: min(420px, calc(100vw - 40px)); max-height: calc(100vh - 132px); overflow: auto; padding: 20px; border-radius: 30px; background: rgba(255,255,255,0.88); border: 1px solid rgba(255,255,255,0.8); box-shadow: 0 34px 90px rgba(3, 18, 93, 0.28), inset 0 1px 0 rgba(255,255,255,0.9); animation: panel-slide 260ms ease both; }
    .shell-floating-panel.wide { width: min(520px, calc(100vw - 40px)); }
    .shell-panel-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
    .shell-panel-header h3 { margin: 0; color: #07164f; font-size: 22px; }
    .shell-panel-header p { margin: 4px 0 0; color: #6677ac; font-size: 13px; font-weight: 700; }
    .shell-panel-input { width: 100%; height: 50px; border: 1px solid rgba(124,145,212,0.28); border-radius: 19px; padding: 0 16px; outline: none; color: #10205c; background: rgba(255,255,255,0.78); font: inherit; font-weight: 700; box-shadow: inset 6px 7px 16px rgba(45,67,140,0.08), inset -7px -7px 18px rgba(255,255,255,0.96); }
    .shell-date-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .shell-date-grid button, .shell-suggestion-list button, .shell-result-actions button { border: 0; border-radius: 17px; padding: 12px 14px; cursor: pointer; color: #1e40ff; background: linear-gradient(145deg, #ffffff, #edf3ff); font: inherit; font-weight: 900; box-shadow: 0 12px 24px rgba(30,64,255,0.14), inset 0 1px 0 rgba(255,255,255,0.96); }
    .shell-suggestion-list, .shell-selected-tests, .shell-result-list { display: flex; flex-direction: column; gap: 10px; margin-top: 14px; }
    .shell-suggestion-list button, .shell-selected-tests > div, .shell-result-list article { display: flex; align-items: center; justify-content: space-between; gap: 12px; text-align: left; padding: 12px; border-radius: 20px; background: rgba(255,255,255,0.72); box-shadow: 0 12px 28px rgba(30,64,255,0.10), inset 0 1px 0 rgba(255,255,255,0.86); }
    .shell-selected-tests > div button { border: 0; border-radius: 13px; color: #1e40ff; background: #eef4ff; padding: 7px 10px; cursor: pointer; font-weight: 800; }
    .shell-total-row { display: flex; justify-content: space-between; margin-top: 16px; padding: 16px; border-radius: 20px; color: #ffffff; background: linear-gradient(145deg, #5d82ff, #1e40ff); box-shadow: 0 20px 42px rgba(30,64,255,0.26); font-weight: 900; }
    .shell-result-list article { align-items: flex-start; }
    .shell-result-list article span { display: block; color: #6677ac; font-size: 12px; margin-top: 5px; }
    .shell-result-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
    .react-dashboard { max-width: 1500px; margin: 0 auto; }
    .dashboard-reveal { animation: dashboard-build 1200ms ease both; }
    .dashboard-title-row { padding: 24px; border-radius: 30px; background: linear-gradient(145deg, rgba(255,255,255,0.86), rgba(235,243,255,0.76)); box-shadow: 0 26px 70px rgba(30,64,255,0.13), inset 0 1px 0 rgba(255,255,255,0.92); }
    .dashboard-title-row h2 { color: #07164f; font-size: 30px; font-weight: 950; }
    .dashboard-nav-grid, .dashboard-summary-grid { gap: 18px; }
    .dashboard-nav-card, .dashboard-summary-card, .dashboard-panel { border: 1px solid rgba(255,255,255,0.82); border-radius: 28px; background: linear-gradient(145deg, rgba(255,255,255,0.9), rgba(235,243,255,0.74)); box-shadow: 0 24px 60px rgba(30,64,255,0.13), 0 10px 24px rgba(9,29,110,0.06), inset 0 1px 0 rgba(255,255,255,0.92), inset 0 -14px 34px rgba(30,64,255,0.04); transition: transform 250ms ease, box-shadow 250ms ease, border-color 250ms ease; }
    .dashboard-summary-card:nth-child(1) { background: linear-gradient(145deg, #ffffff, #dce7ff); }
    .dashboard-summary-card:nth-child(2) { background: linear-gradient(145deg, #ffffff, #dff5ff); }
    .dashboard-summary-card:nth-child(3) { background: linear-gradient(145deg, #ffffff, #e7e5ff); }
    .dashboard-summary-card:nth-child(4) { background: linear-gradient(145deg, #ffffff, #dbeafe); }
    .dashboard-summary-card:nth-child(5) { background: linear-gradient(145deg, #ffffff, #eef6ff); }
    .dashboard-nav-card:hover, .dashboard-summary-card:hover { transform: translateY(-6px) scale(1.02); border-color: rgba(30,64,255,0.28); box-shadow: 0 34px 80px rgba(30,64,255,0.20), 0 16px 34px rgba(9,29,110,0.10), inset 0 1px 0 rgba(255,255,255,0.96); }
    .dashboard-card-icon { width: 44px; height: 44px; display: grid; place-items: center; border-radius: 18px; margin-bottom: 14px; color: #ffffff; background: linear-gradient(145deg, #6f91ff, #1e40ff); box-shadow: 0 16px 32px rgba(30,64,255,0.28), inset 0 1px 0 rgba(255,255,255,0.34); font-weight: 900; }
    .dashboard-summary-label, .dashboard-nav-subtitle, .dashboard-summary-subtext, .dashboard-help-text { color: #6273ad; font-weight: 700; }
    .dashboard-summary-value, .dashboard-nav-title { color: #07164f; font-size: 24px; font-weight: 950; }
    .dashboard-trend-pill { display: inline-flex; margin-top: 12px; padding: 5px 9px; border-radius: 999px; color: #1e40ff; background: rgba(30,64,255,0.09); font-size: 11px; font-weight: 900; }
    .dashboard-panel { padding: 24px; }
    .dashboard-panel h3 { color: #07164f; font-size: 20px; font-weight: 950; }
    .dashboard-button-group .react-secondary-button, .react-secondary-button { border-radius: 18px; color: #1e40ff; background: linear-gradient(145deg, #ffffff, #edf3ff); box-shadow: 0 12px 24px rgba(30,64,255,0.13), inset 0 1px 0 rgba(255,255,255,0.96); }
    .dashboard-table { border-collapse: separate; border-spacing: 0 10px; }
    .dashboard-table thead th { position: sticky; top: 0; z-index: 1; border: 0; color: #52629b; background: rgba(237,244,255,0.92); padding: 13px 14px; }
    .dashboard-table thead th:first-child { border-radius: 16px 0 0 16px; }
    .dashboard-table thead th:last-child { border-radius: 0 16px 16px 0; }
    .dashboard-table tbody tr { background: rgba(255,255,255,0.76); box-shadow: 0 10px 24px rgba(30,64,255,0.08); transition: transform 180ms ease, box-shadow 180ms ease; }
    .dashboard-table tbody tr:nth-child(even) { background: rgba(243,248,255,0.9); }
    .dashboard-table tbody tr:hover { transform: translateY(-2px); box-shadow: 0 16px 36px rgba(30,64,255,0.14); }
    .dashboard-table td { border: 0; padding: 15px 14px; color: #21315f; }
    .dashboard-table tbody td:first-child { border-radius: 16px 0 0 16px; }
    .dashboard-table tbody td:last-child { border-radius: 0 16px 16px 0; }
    .dashboard-empty { border: 0; border-radius: 24px; color: #6273ad; background: rgba(255,255,255,0.65); box-shadow: inset 0 1px 0 rgba(255,255,255,0.9); }
    .skeleton { position: relative; overflow: hidden; border-radius: 14px; background: rgba(214,226,255,0.76); }
    .skeleton::after { content: ""; position: absolute; inset: 0; transform: translateX(-100%); background: linear-gradient(90deg, transparent, rgba(255,255,255,0.55), transparent); animation: skeleton-shimmer 1.3s ease-in-out infinite; }
    .skeleton-card { min-height: 156px; cursor: default; }
    .skeleton-title { width: 280px; height: 32px; }
    .skeleton-button { width: 110px; height: 42px; }
    .skeleton-line { height: 14px; margin-top: 14px; }
    .skeleton-line.short { width: 48%; }
    .skeleton-value { width: 68%; height: 30px; margin-top: 18px; }
    .skeleton-row { height: 46px; margin-top: 12px; }
    @keyframes skeleton-shimmer { 100% { transform: translateX(100%); } }
    @keyframes shell-header-drop { 0% { transform: translateY(-18px); opacity: 0; } 100% { transform: translateY(0); opacity: 1; } }
    @keyframes panel-slide { 0% { transform: translateX(18px); opacity: 0; } 100% { transform: translateX(0); opacity: 1; } }
    @keyframes dashboard-build { 0% { opacity: 0; transform: translateY(18px); } 35% { opacity: 1; } 100% { opacity: 1; transform: translateY(0); } }
    .auth-error-toast { position: fixed; top: 22px; left: 50%; z-index: 100000; width: min(460px, calc(100vw - 32px)); transform: translateX(-50%); display: flex; flex-direction: column; gap: 4px; padding: 16px 20px; border-radius: 999px; color: #7f1d1d; background: linear-gradient(145deg, rgba(255,255,255,.94), rgba(255,235,240,.9)); border: 1px solid rgba(255,185,195,.8); box-shadow: 0 22px 58px rgba(220,38,38,.24), inset 0 1px 0 rgba(255,255,255,.95); animation: auth-toast-in 420ms ease both, auth-toast-out 420ms ease 3.62s forwards; text-align: center; }
    .auth-error-toast strong { font-size: 14px; font-weight: 950; }
    .auth-error-toast span { font-size: 12px; font-weight: 750; color: #b42336; }
    @keyframes auth-toast-in { 0% { opacity: 0; transform: translate(-50%, -18px); } 100% { opacity: 1; transform: translate(-50%, 0); } }
    @keyframes auth-toast-out { 0% { opacity: 1; transform: translate(-50%, 0); } 100% { opacity: 0; transform: translate(-50%, -18px); } }
    .react-app-shell { grid-template-columns: 312px minmax(0, 1fr); padding: 16px; gap: 18px; }
    .react-app-shell.sidebar-collapsed { grid-template-columns: 112px minmax(0, 1fr); }
    .react-shell-sidebar { position: relative; top: auto; left: auto; height: calc(100vh - 32px); width: 280px; border-radius: 34px; animation: sidebar-assemble 680ms ease both; }
    .sidebar-collapsed .react-shell-sidebar { width: 80px; }
    .sidebar-collapsed .sidebar-logo-row { display: flex; justify-content: center; padding-top: 44px; }
    .sidebar-collapsed .sidebar-collapse-button { position: absolute; top: 12px; left: 50%; transform: translateX(-50%); }
    .react-shell-workspace { height: calc(100vh - 32px); grid-template-rows: 84px minmax(0, 1fr); gap: 18px; }
    .react-shell-header { position: sticky; top: 0; min-height: 84px; border-radius: 30px; padding: 14px 18px; background: linear-gradient(145deg, rgba(56,189,248,.94), rgba(14,165,233,.92) 48%, rgba(2,132,199,.92)); color: #fff; box-shadow: 0 28px 74px rgba(14,165,233,.25), inset 0 1px 0 rgba(255,255,255,.34); }
    .react-shell-title, .react-shell-subtitle { display: none; }
    .header-tool-left, .react-shell-actions { display: flex; align-items: center; gap: 10px; flex: 0 0 auto; }
    .header-search-wrap { position: relative; flex: 1 1 auto; max-width: 720px; height: 54px; display: flex; align-items: center; gap: 10px; padding: 0 18px; border-radius: 999px; background: rgba(255,255,255,.94); color: #1e40ff; box-shadow: inset 7px 8px 18px rgba(32,64,155,.10), inset -8px -8px 18px rgba(255,255,255,.95), 0 18px 38px rgba(4,18,110,.18); }
    .header-search-wrap input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: #0d1d58; font: inherit; font-weight: 800; }
    .header-search-wrap input::placeholder { color: #6b7db8; }
    .header-search-results { position: absolute; top: calc(100% + 12px); left: 0; right: 0; z-index: 10030; padding: 10px; border-radius: 24px; background: rgba(255,255,255,.94); box-shadow: 0 28px 72px rgba(5,22,116,.24), inset 0 1px 0 rgba(255,255,255,.94); backdrop-filter: blur(14px); }
    .header-search-results button { width: 100%; display: flex; justify-content: space-between; gap: 12px; border: 0; border-radius: 16px; padding: 12px; background: transparent; cursor: pointer; color: #0d1d58; text-align: left; }
    .header-search-results button:hover { background: #eef4ff; }
    .header-search-results span { color: #6b7db8; font-size: 12px; }
    .shell-live-clock { min-width: 86px; height: 44px; display: grid; place-items: center; border-radius: 18px; color: #1e40ff; background: rgba(255,255,255,.95); font-weight: 950; box-shadow: 0 14px 30px rgba(4,18,110,.16), inset 0 1px 0 rgba(255,255,255,.96); }
    .react-shell-main { padding: 4px 2px 24px; }
    .shell-panel-overlay, .modal-overlay { align-items: center; justify-content: center; padding: 24px; background: rgba(5,15,55,.28); backdrop-filter: blur(10px); overflow: hidden; }
    .shell-floating-panel, .modal-content { transform-origin: center; animation: modal-open 200ms ease both; border-radius: 32px; max-height: min(760px, calc(100vh - 64px)); }
    .shell-floating-panel { width: min(520px, calc(100vw - 40px)); }
    .shell-floating-panel.wide { width: min(640px, calc(100vw - 40px)); }
    .shell-calendar-picker { display: grid; gap: 14px; }
    .shell-calendar-picker label { display: grid; gap: 8px; color: #52629b; font-weight: 900; }
    .shell-selected-date { display: flex; justify-content: space-between; align-items: center; padding: 16px; border-radius: 20px; color: #fff; background: linear-gradient(145deg,#5d82ff,#1e40ff); box-shadow: 0 20px 42px rgba(30,64,255,.24); }
    .patient-modal { width: min(840px, 94vw); }
    .receipt-modal { width: min(860px, 94vw); }
    .patient-detail-grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(180px,1fr)); gap: 12px; margin-bottom: 18px; }
    .patient-detail-grid > div, .patient-service-list > div { padding: 14px; border-radius: 20px; background: rgba(239,245,255,.82); box-shadow: inset 0 1px 0 rgba(255,255,255,.92); }
    .patient-detail-grid span { display: block; color: #6b7db8; font-size: 12px; font-weight: 800; margin-bottom: 5px; }
    .patient-service-list { display: grid; gap: 10px; max-height: 220px; overflow: auto; }
    .patient-service-list > div, .modal-footer-actions { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
    .modal-footer-actions { margin-top: 18px; justify-content: flex-end; }
    .receipt-modal iframe { min-height: 480px; border-radius: 20px; }
    .dashboard-nav-card, .dashboard-summary-card { min-height: 172px; padding: 22px; }
    .dashboard-nav-card { position: relative; }
    .dashboard-action-arrow { position: absolute; right: 20px; bottom: 18px; width: 34px; height: 34px; display: grid; place-items: center; border-radius: 14px; color: #fff; background: linear-gradient(145deg,#5d82ff,#1e40ff); box-shadow: 0 14px 28px rgba(30,64,255,.22); }
    .dashboard-summary-card:nth-child(1) .dashboard-card-icon { background: linear-gradient(145deg,#4169ff,#0829c7); }
    .dashboard-summary-card:nth-child(2) .dashboard-card-icon { background: linear-gradient(145deg,#38bdf8,#4338ca); }
    .dashboard-summary-card:nth-child(3) .dashboard-card-icon { background: linear-gradient(145deg,#a855f7,#6d28d9); }
    .dashboard-summary-card:nth-child(5) .dashboard-card-icon { background: linear-gradient(145deg,#fb923c,#f59e0b); }
    .gradient-card, .gradient-card-shell, .dashboard-nav-card, .dashboard-summary-card, .records-stat-card, .inventory-stat-card, .module-stat-card, .quick-card, .settings-card, .analytics-card {
      position: relative;
      isolation: isolate;
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.64);
      border-radius: 30px;
      background:
        radial-gradient(circle at top right, rgba(255,255,255,0.34), transparent 42%),
        linear-gradient(135deg, rgba(255,255,255,0.9), rgba(235,241,255,0.72));
      box-shadow:
        0 20px 40px rgba(15,23,42,0.08),
        0 8px 18px rgba(30,64,175,0.06),
        inset 0 1px 0 rgba(255,255,255,0.9);
      backdrop-filter: blur(10px);
      transition: transform 260ms ease, box-shadow 260ms ease, border-color 260ms ease, filter 260ms ease;
    }
    .gradient-card::before, .gradient-card-shell::before, .dashboard-nav-card::before, .dashboard-summary-card::before, .records-stat-card::before, .inventory-stat-card::before, .module-stat-card::before, .quick-card::before, .settings-card::before, .analytics-card::before {
      content: "";
      position: absolute;
      inset: auto -24px -48px auto;
      width: 130px;
      height: 130px;
      border-radius: 999px;
      background: rgba(255,255,255,0.22);
      filter: blur(4px);
      z-index: -1;
    }
    .gradient-card:hover, .gradient-card-shell:hover, .dashboard-nav-card:hover, .dashboard-summary-card:hover, .records-card:hover, .records-stat-card:hover, .inventory-stat-card:hover, .module-stat-card:hover, .quick-card:hover {
      transform: translateY(-6px);
      border-color: rgba(255,255,255,0.82);
      box-shadow:
        0 30px 68px rgba(15,23,42,0.14),
        0 16px 30px rgba(30,64,175,0.10),
        inset 0 1px 0 rgba(255,255,255,0.94);
      filter: saturate(1.08);
    }
    .tone-patients { background: radial-gradient(circle at top right, rgba(255,255,255,0.32), transparent 42%), linear-gradient(135deg, #7B61FF, #A78BFA); color: #fff; }
    .tone-records { background: radial-gradient(circle at top right, rgba(255,255,255,0.32), transparent 42%), linear-gradient(135deg, #2563EB, #60A5FA); color: #fff; }
    .tone-inventory { background: radial-gradient(circle at top right, rgba(255,255,255,0.32), transparent 42%), linear-gradient(135deg, #059669, #34D399); color: #fff; }
    .tone-pr { background: radial-gradient(circle at top right, rgba(255,255,255,0.32), transparent 42%), linear-gradient(135deg, #DB2777, #F472B6); color: #fff; }
    .tone-analytics { background: radial-gradient(circle at top right, rgba(255,255,255,0.32), transparent 42%), linear-gradient(135deg, #EA580C, #FDBA74); color: #fff; }
    .tone-billing { background: radial-gradient(circle at top right, rgba(255,255,255,0.32), transparent 42%), linear-gradient(135deg, #0891B2, #67E8F9); color: #fff; }
    .tone-settings { background: radial-gradient(circle at top right, rgba(255,255,255,0.32), transparent 42%), linear-gradient(135deg, #4F46E5, #818CF8); color: #fff; }
    .tone-audit { background: radial-gradient(circle at top right, rgba(255,255,255,0.30), transparent 42%), linear-gradient(135deg, #475569, #94A3B8); color: #fff; }
    .floating-icon-card, .stats-card {
      min-height: 184px;
      padding: 24px;
      border: 0;
      text-align: left;
      cursor: pointer;
      font: inherit;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      color: #fff;
    }
    .card-kicker-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-right: 78px;
    }
    .card-kicker, .card-indicator {
      font-size: 11px;
      line-height: 1;
      font-weight: 850;
      text-transform: uppercase;
      color: #5B7DFF;
    }
    .card-indicator {
      padding: 8px 10px;
      border-radius: 999px;
      background: rgba(255,255,255,0.18);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.22);
    }
    .floating-card-title, .stats-card-value {
      margin-top: 20px;
      max-width: calc(100% - 86px);
      color: #2563EB;
      font-size: 29px;
      line-height: 1.12;
      font-weight: 950;
    }
    .stats-card-value {
      font-size: 29px;
      word-break: break-word;
    }
    .floating-card-description, .stats-card-label, .stats-card-subtext {
      max-width: calc(100% - 70px);
      color: #5B7DFF;
      font-size: 13px;
      font-weight: 750;
      line-height: 1.45;
    }
    .stats-card-label {
      margin-top: 8px;
      color: #5B7DFF;
      font-size: 13px;
    }
    .floating-icon-wrap {
      position: absolute;
      right: 22px;
      top: 50%;
      width: 70px;
      height: 70px;
      display: grid;
      place-items: center;
      border-radius: 26px;
      color: #fff;
      background: rgba(255,255,255,0.18);
      box-shadow: 0 22px 36px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.34);
      transform: translateY(-50%);
      animation: premium-icon-float 3.6s ease-in-out infinite;
    }
    .floating-icon-wrap::after {
      content: "";
      position: absolute;
      bottom: -16px;
      width: 42px;
      height: 10px;
      border-radius: 999px;
      background: rgba(15,23,42,0.16);
      filter: blur(6px);
    }
    .floating-icon-wrap svg {
      width: 38px;
      height: 38px;
      filter: drop-shadow(0 8px 14px rgba(15,23,42,0.18));
    }
    .dashboard-nav-card .dashboard-card-icon, .dashboard-summary-card .dashboard-card-icon, .dashboard-action-arrow { display: none; }
    .records-stat-card, .inventory-stat-card, .module-stat-card {
      min-height: 138px;
      padding: 22px;
      border: 1px solid rgba(255,255,255,0.82);
      border-radius: 28px;
    }
    .records-stat-card:nth-child(3n+1), .inventory-stat-card:nth-child(3n+1), .module-stat-card:nth-child(3n+1) { background: linear-gradient(135deg, rgba(37, 99, 235, 0.12), rgba(30, 64, 255, 0.08)); color: #2563EB; }
    .records-stat-card:nth-child(3n+2), .inventory-stat-card:nth-child(3n+2), .module-stat-card:nth-child(3n+2) { background: linear-gradient(135deg, rgba(37, 99, 235, 0.10), rgba(7, 22, 79, 0.06)); color: #2563EB; }
    .records-stat-card:nth-child(3n+3), .inventory-stat-card:nth-child(3n+3), .module-stat-card:nth-child(3n+3) { background: linear-gradient(135deg, rgba(30, 64, 255, 0.10), rgba(37, 99, 235, 0.08)); color: #2563EB; }
    .records-stat-label, .inventory-stat-label, .module-stat-label, .records-stat-subtext, .inventory-stat-subtext, .module-stat-subtext {
      color: #5B7DFF;
      font-weight: 750;
    }
    .records-stat-value, .inventory-stat-value, .module-stat-value {
      color: #1E40FF;
      font-size: 29px;
      line-height: 1.12;
      font-weight: 950;
      word-break: break-word;
    }
    .records-panel, .inventory-panel, .module-panel, .dashboard-panel {
      border: 1px solid rgba(255,255,255,0.72);
      border-radius: 30px;
      background: linear-gradient(145deg, rgba(255,255,255,0.88), rgba(241,246,255,0.74));
      box-shadow: 0 22px 52px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.92);
      backdrop-filter: blur(10px);
    }
    .records-card {
      border: 1px solid rgba(255,255,255,0.72);
      border-radius: 24px;
      background: linear-gradient(145deg, rgba(255,255,255,0.9), rgba(236,244,255,0.78));
      box-shadow: 0 16px 34px rgba(15,23,42,0.08);
      transition: transform 220ms ease, box-shadow 220ms ease, border-color 220ms ease;
    }
    .modal-overlay {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 28px;
      background: rgba(10,18,42,0.36);
      backdrop-filter: blur(14px);
      overflow: hidden;
      z-index: 10000;
    }
    body:has(.modal-overlay), body:has(.shell-panel-overlay) {
      overflow: hidden;
    }
    .modal-content {
      width: min(960px, 96vw);
      max-height: min(820px, calc(100vh - 64px));
      display: flex;
      flex-direction: column;
      overflow: auto;
      border: 1px solid rgba(255,255,255,0.76);
      border-radius: 32px;
      padding: 24px;
      background: linear-gradient(145deg, rgba(255,255,255,0.94), rgba(239,246,255,0.84));
      box-shadow: 0 34px 90px rgba(15,23,42,0.26), inset 0 1px 0 rgba(255,255,255,0.95);
      animation: modal-open 220ms ease both;
    }
    .dashboard-modal-header, .records-modal-header, .inventory-modal-header {
      position: sticky;
      top: 0;
      z-index: 2;
      padding-bottom: 14px;
      background: linear-gradient(180deg, rgba(255,255,255,0.98), rgba(255,255,255,0.78));
      backdrop-filter: blur(10px);
    }
    .dashboard-table, .module-table, .inventory-table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0 10px;
      font-size: 14px;
    }
    .dashboard-table thead th, .module-table thead th, .inventory-table thead th {
      position: sticky;
      top: 0;
      z-index: 1;
      border: 0;
      padding: 13px 14px;
      color: #475569;
      background: rgba(239,246,255,0.94);
      font-weight: 850;
    }
    .dashboard-table thead th:first-child, .module-table thead th:first-child, .inventory-table thead th:first-child { border-radius: 16px 0 0 16px; }
    .dashboard-table thead th:last-child, .module-table thead th:last-child, .inventory-table thead th:last-child { border-radius: 0 16px 16px 0; }
    .dashboard-table tbody tr, .module-table tbody tr, .inventory-table tbody tr {
      background: rgba(255,255,255,0.78);
      box-shadow: 0 10px 24px rgba(15,23,42,0.06);
      transition: transform 180ms ease, box-shadow 180ms ease, background 180ms ease;
    }
    .dashboard-table tbody tr:hover, .module-table tbody tr:hover, .inventory-table tbody tr:hover {
      transform: translateY(-2px);
      background: rgba(255,255,255,0.96);
      box-shadow: 0 16px 34px rgba(15,23,42,0.10);
    }
    .dashboard-table td, .module-table td, .inventory-table td {
      border: 0;
      padding: 15px 14px;
      color: #1e293b;
    }
    .dashboard-table tbody td:first-child, .module-table tbody td:first-child, .inventory-table tbody td:first-child { border-radius: 16px 0 0 16px; }
    .dashboard-table tbody td:last-child, .module-table tbody td:last-child, .inventory-table tbody td:last-child { border-radius: 0 16px 16px 0; }
    .auth-logo-image, .sidebar-logo-image {
      width: 52px;
      height: 52px;
      object-fit: contain;
      border-radius: 18px;
      background: rgba(255,255,255,0.9);
      box-shadow: 0 16px 34px rgba(15,23,42,0.14), inset 0 1px 0 rgba(255,255,255,0.95);
    }
    .sidebar-logo-image {
      width: 46px;
      height: 46px;
      border-radius: 16px;
      flex: 0 0 auto;
    }
    .sidebar-collapsed .sidebar-logo-row {
      justify-content: center;
      padding: 0;
      min-height: 54px;
      background: transparent;
      box-shadow: none;
    }
    .sidebar-collapsed .sidebar-collapse-button {
      position: static;
      margin: 0 auto;
    }
    .react-shell-header {
      display: grid;
      grid-template-columns: auto minmax(320px, 1fr) auto;
      gap: 16px;
      align-items: center;
      overflow: visible;
      margin: 14px 18px 0;
      min-height: 76px;
      border: 1px solid rgba(255,255,255,0.78);
      border-radius: 28px;
      background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(239,246,255,0.78));
    }
    .header-tool-left, .react-shell-actions {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .header-search-wrap {
      position: relative;
      display: grid;
      grid-template-columns: 28px minmax(0, 1fr);
      align-items: center;
      gap: 8px;
      width: min(760px, 100%);
      min-height: 52px;
      margin: 0 auto;
      padding: 0 18px;
      border: 1px solid rgba(191,219,254,0.86);
      border-radius: 18px;
      background: rgba(255,255,255,0.82);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.96), 0 14px 32px rgba(15,51,155,0.08);
    }
    .header-search-wrap input {
      width: 100%;
      min-height: 50px;
      border: 0;
      outline: 0;
      background: transparent;
      color: #10205c;
      font-size: 15px;
      font-weight: 750;
    }
    .shell-action-button {
      width: 54px;
      height: 54px;
      border-radius: 18px;
      border: 1px solid rgba(191,219,254,0.86);
      background: rgba(255,255,255,0.82);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.96), 0 14px 32px rgba(15,51,155,0.08);
      font-size: 22px;
    }
    .calculator-button { animation-delay: -2.2s; }
    .shell-action-button:hover {
      transform: translateY(-4px);
      box-shadow: 0 24px 48px rgba(15,23,42,0.16), inset 0 1px 0 rgba(255,255,255,0.98);
    }
    .shell-date-time {
      min-width: 270px;
      padding: 8px 14px;
      border-radius: 18px;
      border: 1px solid rgba(191,219,254,0.86);
      background: rgba(255,255,255,0.82);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.96), 0 14px 32px rgba(15,51,155,0.08);
      text-align: right;
    }
    .shell-device-date {
      color: #475569;
      font-size: 13px;
      line-height: 1.25;
      font-weight: 850;
      white-space: nowrap;
    }
    .shell-device-time {
      margin-top: 2px;
      color: #102a6b;
      font-size: 22px;
      line-height: 1.1;
      font-weight: 950;
      letter-spacing: 0;
      white-space: nowrap;
    }
    .react-records, .react-inventory, .react-placeholder-view {
      padding: 4px;
    }
    .records-title-row, .inventory-title-row, .module-title-row {
      padding: 24px;
      margin-bottom: 22px;
      border-radius: 30px;
      background: linear-gradient(145deg, rgba(255,255,255,0.88), rgba(238,246,255,0.76));
      box-shadow: 0 22px 54px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.94);
    }
    .records-title-row h2, .inventory-title-row h2, .module-title-row h2 {
      color: #0f255f;
      font-size: 31px;
      font-weight: 950;
    }
    .records-filter-grid, .records-search-row, .inventory-filter-grid, .module-filter-grid, .module-form-grid {
      gap: 16px;
      padding: 6px 0;
    }
    .records-filter-grid label, .records-search-row label, .inventory-filter-grid label, .module-filter-grid label, .module-form-grid label {
      color: #344164;
      font-size: 13px;
      font-weight: 850;
    }
    .records-filter-grid input, .records-filter-grid select, .records-search-row input, .records-search-row select,
    .inventory-filter-grid input, .inventory-filter-grid select, .module-filter-grid input, .module-filter-grid select,
    .module-form-grid input, .module-form-grid select, .module-form-grid textarea, .shell-panel-input {
      min-height: 46px;
      border: 1px solid rgba(148,163,184,0.34);
      border-radius: 18px;
      padding: 11px 15px;
      background: rgba(255,255,255,0.88);
      color: #0f172a;
      font-weight: 700;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.95), 0 10px 22px rgba(15,23,42,0.05);
      transition: border-color 180ms ease, box-shadow 180ms ease, transform 180ms ease;
    }
    .records-filter-grid input:focus, .records-filter-grid select:focus, .records-search-row input:focus,
    .inventory-filter-grid input:focus, .inventory-filter-grid select:focus, .module-filter-grid input:focus, .module-filter-grid select:focus,
    .module-form-grid input:focus, .module-form-grid select:focus, .module-form-grid textarea:focus, .shell-panel-input:focus {
      outline: none;
      border-color: rgba(37,99,235,0.54);
      box-shadow: 0 0 0 4px rgba(37,99,235,0.12), 0 16px 30px rgba(15,23,42,0.08);
      transform: translateY(-1px);
    }
    .records-empty, .inventory-empty, .module-empty, .dashboard-empty {
      border: 1px solid rgba(255,255,255,0.72);
      border-radius: 28px;
      background: linear-gradient(145deg, rgba(255,255,255,0.82), rgba(240,247,255,0.72));
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.94), 0 16px 34px rgba(15,23,42,0.06);
    }
    .header-search-results, .shell-suggestion-list, .shell-result-list {
      border: 1px solid rgba(255,255,255,0.76);
      border-radius: 24px;
      background: linear-gradient(145deg, rgba(255,255,255,0.97), rgba(238,246,255,0.92));
      box-shadow: 0 28px 62px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.96);
      backdrop-filter: blur(14px);
    }
    .modal-content {
      overflow: auto;
    }
    .tone-patients, .tone-records, .tone-inventory, .tone-pr, .tone-analytics, .tone-billing, .tone-settings, .tone-audit,
    .records-stat-card, .inventory-stat-card, .module-stat-card {
      box-shadow: 0 24px 52px rgba(15,23,42,0.16), 0 12px 24px rgba(15,23,42,0.10), inset 0 1px 0 rgba(255,255,255,0.28);
    }
    .tone-patients::after, .tone-records::after, .tone-inventory::after, .tone-pr::after, .tone-analytics::after, .tone-billing::after, .tone-settings::after, .tone-audit::after {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: inherit;
      background: linear-gradient(135deg, rgba(255,255,255,0.18), transparent 36%, rgba(255,255,255,0.08));
      pointer-events: none;
      z-index: -1;
    }
    @keyframes header-soft-float { 0%, 100% { transform: translateY(-2px); } 50% { transform: translateY(3px); } }
    @keyframes premium-icon-float { 0%, 100% { transform: translateY(-50%) translateX(0); } 50% { transform: translateY(calc(-50% - 7px)) translateX(-2px); } }
    .react-dashboard, .react-records, .react-inventory, .react-module, .react-billing, .react-drafts {
      animation: page-assemble 420ms cubic-bezier(.2,.9,.2,1) both;
    }
    .react-dashboard > *, .react-records > *, .react-inventory > *, .react-module > *, .react-billing > *, .react-drafts > * {
      animation: component-assemble 560ms cubic-bezier(.2,.9,.2,1) both;
    }
    .react-dashboard > *:nth-child(2), .react-records > *:nth-child(2), .react-inventory > *:nth-child(2), .react-module > *:nth-child(2), .react-billing > *:nth-child(2) { animation-delay: 70ms; }
    .react-dashboard > *:nth-child(3), .react-records > *:nth-child(3), .react-inventory > *:nth-child(3), .react-module > *:nth-child(3), .react-billing > *:nth-child(3) { animation-delay: 130ms; }
    .react-dashboard > *:nth-child(4), .react-records > *:nth-child(4), .react-inventory > *:nth-child(4), .react-module > *:nth-child(4), .react-billing > *:nth-child(4) { animation-delay: 190ms; }
    .dashboard-panel, .records-panel, .inventory-panel, .module-panel {
      background: linear-gradient(145deg, rgba(255,255,255,0.78), rgba(238,246,255,0.58));
    }
    .dashboard-summary-grid .dashboard-summary-card, .dashboard-payment-grid .dashboard-summary-card {
      opacity: 1;
      filter: none;
    }
    .dashboard-summary-grid, .dashboard-payment-grid {
      position: relative;
      z-index: 1;
    }
    .dashboard-summary-grid::before, .dashboard-payment-grid::before, .dashboard-panel::before {
      pointer-events: none;
      opacity: 0.08;
    }
    .assembly-loader {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 18px;
      max-width: 1400px;
      margin: 0 auto;
      min-height: 420px;
      align-content: start;
    }
    .assembly-piece {
      min-height: 150px;
      border-radius: 30px;
      border: 1px solid rgba(255,255,255,0.62);
      background: linear-gradient(135deg, rgba(37,99,235,0.18), rgba(6,182,212,0.12));
      box-shadow: 0 22px 50px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.78);
      animation: assembly-piece-in 900ms cubic-bezier(.2,.9,.2,1) both, assembly-breathe 3.8s ease-in-out infinite;
    }
    .assembly-piece:nth-child(3n+2) { background: linear-gradient(135deg, rgba(16,185,129,0.18), rgba(37,99,235,0.10)); }
    .assembly-piece:nth-child(3n+3) { background: linear-gradient(135deg, rgba(219,39,119,0.16), rgba(249,115,22,0.12)); }
    .inventory-category-modal .inventory-modal-header, .modal-content .inventory-modal-header {
      position: sticky;
      top: 0;
      z-index: 10;
      margin: -24px -24px 18px;
      padding: 22px 24px 16px;
      border-radius: 32px 32px 0 0;
      background: linear-gradient(145deg, rgba(255,255,255,0.98), rgba(238,246,255,0.96));
      box-shadow: 0 14px 30px rgba(15,23,42,0.08);
    }
    .hospital-table {
      margin-top: 16px;
    }
    .draft-grid, .analysis-chart-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 18px;
      margin-top: 18px;
    }
    .draft-card, .analysis-chart-card {
      position: relative;
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.82);
      border-radius: 30px;
      padding: 22px;
      background: linear-gradient(135deg, rgba(37, 99, 235, 0.10), rgba(30, 64, 255, 0.08));
      color: #2563EB;
      box-shadow: 0 22px 54px rgba(30,64,175,0.10), inset 0 1px 0 rgba(255,255,255,0.88);
      transition: transform 220ms ease, box-shadow 220ms ease;
      animation: component-assemble 560ms cubic-bezier(.2,.9,.2,1) both;
    }
    .draft-card:nth-child(3n+2), .analysis-chart-card:nth-child(3n+2) { background: linear-gradient(135deg, rgba(37, 99, 235, 0.12), rgba(7, 22, 79, 0.08)); }
    .draft-card:nth-child(3n+3), .analysis-chart-card:nth-child(3n+3) { background: linear-gradient(135deg, rgba(30, 64, 255, 0.10), rgba(37, 99, 235, 0.08)); }
    .draft-card:hover, .analysis-chart-card:hover {
      transform: translateY(-6px);
      border-color: rgba(37, 99, 235, 0.48);
      box-shadow: 0 28px 68px rgba(37, 99, 235, 0.16), inset 0 1px 0 rgba(255,255,255,0.92);
    }
    .draft-card-top, .chart-card-header {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      align-items: flex-start;
    }
    .draft-card h3, .analysis-chart-card h3 {
      margin: 4px 0 0;
      color: #2563EB;
      font-size: 22px;
      font-weight: 950;
    }
    .draft-eyebrow, .chart-card-header span {
      color: rgba(255,255,255,0.78);
      font-size: 11px;
      font-weight: 900;
      text-transform: uppercase;
    }
    .draft-meta-grid, .chart-insight-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 12px;
      margin: 18px 0;
    }
    .draft-meta-grid div, .chart-insight-grid div {
      padding: 12px;
      border-radius: 18px;
      background: rgba(37, 99, 235, 0.08);
      box-shadow: inset 0 1px 0 rgba(37, 99, 235, 0.20);
    }
    .draft-meta-grid span, .chart-insight-grid span {
      display: block;
      color: #5B7DFF;
      font-size: 11px;
      font-weight: 850;
      text-transform: uppercase;
    }
    .draft-meta-grid strong, .chart-insight-grid strong {
      display: block;
      margin-top: 4px;
      color: #2563EB;
      font-size: 14px;
    }
    .draft-card p, .analysis-chart-card p {
      color: #5B7DFF;
      font-weight: 700;
    }
    .draft-actions {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      margin-top: 18px;
    }
    .analysis-chart-svg {
      width: 100%;
      min-height: 170px;
      margin: 14px 0;
      overflow: visible;
    }
    .analysis-chart-svg polyline, .analysis-chart-svg polygon {
      stroke-dasharray: 700;
      stroke-dashoffset: 700;
      animation: chart-draw 1.1s ease forwards;
    }
    .analysis-bars {
      display: grid;
      gap: 11px;
      margin: 18px 0;
    }
    .analysis-bar-row {
      display: grid;
      grid-template-columns: minmax(80px, 120px) 1fr;
      gap: 10px;
      align-items: center;
      color: #2563EB;
      font-size: 12px;
      font-weight: 800;
    }
    .analysis-bar-track {
      height: 13px;
      border-radius: 999px;
      background: rgba(37, 99, 235, 0.16);
      overflow: hidden;
    }
    .analysis-bar-fill {
      height: 100%;
      border-radius: inherit;
      transform-origin: left;
      animation: bar-grow 900ms ease both;
    }
    .analysis-pie-wrap {
      display: grid;
      grid-template-columns: 150px 1fr;
      gap: 18px;
      align-items: center;
      margin: 18px 0;
    }
    .analysis-pie {
      width: 148px;
      aspect-ratio: 1;
      border-radius: 50%;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.32), 0 18px 34px rgba(15,23,42,0.18);
      animation: pie-pop 700ms ease both;
    }
    .analysis-pie.donut::after {
      content: "";
      display: block;
      width: 68px;
      aspect-ratio: 1;
      margin: 40px;
      border-radius: 50%;
      background: rgba(255,255,255,0.92);
    }
    .analysis-legend {
      display: flex;
      flex-direction: column;
      gap: 8px;
      color: #2563EB;
      font-size: 12px;
      font-weight: 800;
    }
    .analysis-legend i {
      display: inline-block;
      width: 10px;
      height: 10px;
      margin-right: 8px;
      border-radius: 999px;
    }
    .chart-modal p {
      color: #475569;
      font-weight: 700;
      line-height: 1.6;
    }
    .billing-shell, .react-billing > div {
      border-radius: 30px;
    }
    .react-billing .wizard-header, .react-billing .card, .react-billing .payment-option {
      border-radius: 30px;
      box-shadow: 0 18px 42px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.86);
      animation: component-assemble 520ms cubic-bezier(.2,.9,.2,1) both;
    }
    .dashboard-summary-grid .dashboard-summary-card, .dashboard-payment-grid .dashboard-summary-card {
      border: 1px solid rgba(255,255,255,0.28);
      border-radius: 28px;
      background:
        linear-gradient(135deg, rgba(255,255,255,0.22), rgba(255,255,255,0.08)),
        radial-gradient(circle at top right, rgba(255,255,255,0.36), transparent 36%),
        rgba(255,255,255,0.12);
      color: #fff;
      backdrop-filter: blur(18px);
      box-shadow: 0 26px 58px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.34);
    }
    .quick-stats-section, .payment-summary-section {
      opacity: 1 !important;
      isolation: isolate;
      position: relative;
      margin-bottom: 24px;
      padding: 8px 0 2px;
      border: 0 !important;
      border-radius: 0 !important;
      background: transparent !important;
      box-shadow: none !important;
      -webkit-backdrop-filter: none !important;
      backdrop-filter: none !important;
      filter: none !important;
    }
    .quick-stats-section > *, .payment-summary-section > * {
      position: relative;
      z-index: 2;
    }
    .quick-stats-section h3, .payment-summary-section h3 {
      margin: 0 0 16px;
      color: #07164f;
      font-size: 20px;
      font-weight: 950;
    }
    .payment-summary-section .dashboard-panel-header {
      margin-bottom: 16px;
    }
    .quick-stats-section::before, .quick-stats-section::after,
    .payment-summary-section::before, .payment-summary-section::after {
      display: none !important;
      content: none !important;
      background: transparent !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }
    .quick-stats-section .dashboard-summary-card,
    .payment-summary-section .dashboard-summary-card {
      position: relative;
      z-index: 5;
      opacity: 1 !important;
      filter: none !important;
      -webkit-backdrop-filter: none !important;
      backdrop-filter: none !important;
      border: 0 !important;
      color: #fff !important;
      box-shadow: 0 15px 40px rgba(0,0,0,0.12), 0 5px 15px rgba(0,0,0,0.08) !important;
    }
    .quick-stats-section .dashboard-summary-card::before,
    .quick-stats-section .dashboard-summary-card::after,
    .payment-summary-section .dashboard-summary-card::before,
    .payment-summary-section .dashboard-summary-card::after {
      display: none !important;
      content: none !important;
      opacity: 0 !important;
      background: transparent !important;
    }
    .quick-stats-section .dashboard-summary-card:nth-child(1) { background: linear-gradient(135deg, #0891B2, #67E8F9) !important; }
    .quick-stats-section .dashboard-summary-card:nth-child(2) { background: linear-gradient(135deg, #7B61FF, #A78BFA) !important; }
    .quick-stats-section .dashboard-summary-card:nth-child(3) { background: linear-gradient(135deg, #EA580C, #FDBA74) !important; }
    .quick-stats-section .dashboard-summary-card:nth-child(4) { background: linear-gradient(135deg, #2563EB, #60A5FA) !important; }
    .quick-stats-section .dashboard-summary-card:nth-child(5) { background: linear-gradient(135deg, #DB2777, #F472B6) !important; }
    .payment-summary-section .dashboard-summary-card:nth-child(1) { background: linear-gradient(135deg, #059669, #34D399) !important; }
    .payment-summary-section .dashboard-summary-card:nth-child(2) { background: linear-gradient(135deg, #4F46E5, #818CF8) !important; }
    .payment-summary-section .dashboard-summary-card:nth-child(3) { background: linear-gradient(135deg, #0891B2, #67E8F9) !important; }
    .quick-stats-section .floating-icon-wrap,
    .payment-summary-section .floating-icon-wrap {
      background: rgba(255,255,255,0.18);
      box-shadow: 0 20px 34px rgba(15,23,42,0.16);
    }
    .dashboard-summary-grid .dashboard-summary-card::after, .dashboard-payment-grid .dashboard-summary-card::after {
      content: "";
      position: absolute;
      inset: -1px;
      border-radius: inherit;
      background: linear-gradient(135deg, rgba(255,255,255,0.22), transparent 45%, rgba(103,232,249,0.18));
      pointer-events: none;
    }
    .dashboard-summary-grid .dashboard-summary-card:hover, .dashboard-payment-grid .dashboard-summary-card:hover {
      transform: translateY(-7px) scale(1.018);
      box-shadow: 0 34px 72px rgba(15,23,42,0.24), 0 0 34px rgba(103,232,249,0.22), inset 0 1px 0 rgba(255,255,255,0.42);
    }
    .sidebar-draft-badge {
      min-width: 24px;
      height: 24px;
      padding: 0 8px;
      display: inline-grid;
      place-items: center;
      border-radius: 999px;
      color: #fff;
      background: linear-gradient(135deg, #DB2777, #F97316);
      font-size: 12px;
      font-weight: 950;
      box-shadow: 0 10px 22px rgba(219,39,119,0.25);
    }
    .sidebar-collapsed .sidebar-draft-badge {
      position: absolute;
      right: 8px;
      top: 8px;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
      font-size: 10px;
    }
    .auth-toggle-copy {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
      text-align: center;
      width: 100%;
    }
    .inventory-category-modal {
      width: min(980px, 96vw);
      max-height: min(820px, calc(100vh - 64px));
      background: linear-gradient(145deg, rgba(255,255,255,0.96), rgba(239,246,255,0.92));
      color: #0f172a;
    }
    .inventory-category-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.4fr) minmax(280px, .8fr);
      gap: 18px;
      align-items: start;
    }
    .inventory-category-editor {
      position: sticky;
      top: 88px;
      border-radius: 26px;
      padding: 18px;
      background: rgba(255,255,255,0.82);
      box-shadow: 0 16px 34px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.92);
    }
    .inventory-category-editor label {
      display: grid;
      gap: 8px;
      margin: 12px 0;
      color: #344164;
      font-weight: 850;
    }
    .inventory-category-editor input {
      min-height: 44px;
      border-radius: 16px;
      border: 1px solid rgba(148,163,184,0.34);
      padding: 10px 13px;
      background: #fff;
    }
    .billing-combobox {
      position: relative;
    }
    .billing-field-label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .billing-add-mini {
      width: 34px;
      height: 34px;
      border: 0;
      border-radius: 14px;
      color: #fff;
      background: linear-gradient(135deg, #2563EB, #06B6D4);
      box-shadow: 0 12px 24px rgba(37,99,235,0.20);
      cursor: pointer;
      font-size: 20px;
      font-weight: 900;
    }
    .billing-pr-dropdown {
      position: absolute;
      z-index: 40;
      left: 0;
      right: 0;
      top: calc(100% + 8px);
      max-height: 260px;
      overflow: auto;
      border-radius: 22px;
      border: 1px solid rgba(255,255,255,0.72);
      background: linear-gradient(145deg, rgba(255,255,255,0.98), rgba(239,246,255,0.96));
      box-shadow: 0 24px 58px rgba(15,23,42,0.20);
      padding: 8px;
    }
    .pr-suggestion-item {
      width: 100%;
      display: grid;
      gap: 3px;
      border: 0;
      border-radius: 16px;
      padding: 12px;
      background: transparent;
      color: #0f172a;
      text-align: left;
      cursor: pointer;
    }
    .pr-suggestion-item span {
      color: #64748b;
      font-size: 12px;
      font-weight: 700;
    }
    .pr-suggestion-item.active, .pr-suggestion-item:hover {
      background: rgba(37,99,235,0.10);
    }
    .pr-suggestion-item mark {
      border-radius: 6px;
      background: rgba(250,204,21,0.45);
      color: inherit;
    }
    .billing-pr-empty {
      padding: 12px;
      color: #64748b;
      font-weight: 800;
    }
    .billing-vip-badge {
      padding: 8px 10px;
      border-radius: 999px;
      color: #fff;
      background: linear-gradient(135deg, #DB2777, #F97316);
      font-size: 12px;
      font-weight: 900;
      box-shadow: 0 12px 26px rgba(219,39,119,0.22);
    }
    .billing-service-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(220px, auto);
      gap: 16px;
      align-items: center;
      margin-bottom: 12px;
      padding: 14px;
      border-radius: 22px;
      background: rgba(255,255,255,0.72);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.9);
    }
    .billing-service-price-panel {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
      flex-wrap: wrap;
    }
    .billing-service-price-panel label {
      display: grid;
      gap: 4px;
      color: #475569;
      font-size: 12px;
      font-weight: 850;
    }
    .vip-override-input {
      width: 140px;
      border-radius: 14px;
      border: 1px solid rgba(148,163,184,0.34);
      padding: 9px 11px;
      background: #fff;
    }
    .billing-preview-modal {
      width: min(940px, 96vw);
    }
    .billing-preview-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 14px;
    }
    .billing-preview-grid section, .billing-preview-services {
      border-radius: 24px;
      padding: 16px;
      background: rgba(255,255,255,0.76);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.92);
    }
    .billing-preview-services {
      margin-top: 16px;
    }
    .billing-preview-services > div {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding: 10px 0;
      border-bottom: 1px solid rgba(148,163,184,0.20);
    }
    .analysis-chart-card {
      cursor: pointer;
    }
    .analysis-bar-fill, .analysis-pie, .analysis-chart-svg polyline {
      transition: filter 180ms ease, transform 180ms ease;
    }
    .analysis-bar-row:hover .analysis-bar-fill {
      filter: drop-shadow(0 0 10px rgba(255,255,255,0.55));
      transform: scaleX(1.02);
    }
    .analysis-pie:hover {
      transform: scale(1.04);
      filter: drop-shadow(0 16px 26px rgba(15,23,42,0.22));
    }
    .analysis-chart-svg circle:hover {
      r: 7px;
    }
    .sidebar-collapsed .sidebar-logo-row {
      width: 100% !important;
      min-height: 54px !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      padding: 0 !important;
      background: transparent !important;
      box-shadow: none !important;
    }
    .sidebar-collapsed .sidebar-collapse-button {
      position: relative !important;
      inset: auto !important;
      left: auto !important;
      top: auto !important;
      right: auto !important;
      bottom: auto !important;
      transform: none !important;
      margin: 0 auto !important;
      flex: 0 0 42px !important;
    }
    .sidebar-menu button {
      position: relative;
    }
    .sidebar-collapsed .sidebar-menu button {
      position: relative !important;
    }
    .quick-stats-section {
      opacity: 1 !important;
      isolation: isolate !important;
      background: transparent !important;
      box-shadow: none !important;
      border: 0 !important;
      -webkit-backdrop-filter: none !important;
      backdrop-filter: none !important;
      filter: none !important;
      overflow: visible !important;
    }
    .quick-stats-section .dashboard-summary-grid {
      opacity: 1 !important;
      background: transparent !important;
      -webkit-backdrop-filter: none !important;
      backdrop-filter: none !important;
      filter: none !important;
      z-index: 5 !important;
    }
    .quick-stats-section .dashboard-summary-grid::before,
    .quick-stats-section .dashboard-summary-grid::after {
      display: none !important;
      content: none !important;
      opacity: 0 !important;
      background: transparent !important;
    }
    .quick-stats-section .dashboard-summary-card,
    .quick-stats-section .dashboard-summary-card.stats-card,
    .quick-stats-section .gradient-card-shell.dashboard-summary-card {
      opacity: 1 !important;
      position: relative !important;
      z-index: 8 !important;
      border: 0 !important;
      color: #fff !important;
      filter: none !important;
      mix-blend-mode: normal !important;
      background-blend-mode: normal !important;
      -webkit-backdrop-filter: none !important;
      backdrop-filter: none !important;
      box-shadow: 0 15px 40px rgba(0,0,0,0.12), 0 5px 15px rgba(0,0,0,0.08) !important;
    }
    .quick-stats-section .dashboard-summary-card *,
    .quick-stats-section .stats-card-value,
    .quick-stats-section .stats-card-label {
      opacity: 1 !important;
      filter: none !important;
    }
    .quick-stats-section .dashboard-summary-card::before,
    .quick-stats-section .dashboard-summary-card::after {
      display: none !important;
      content: none !important;
      opacity: 0 !important;
      background: transparent !important;
    }
    .quick-stats-section .dashboard-summary-card:nth-child(1) { background: linear-gradient(135deg, #0891B2, #67E8F9) !important; }
    .quick-stats-section .dashboard-summary-card:nth-child(2) { background: linear-gradient(135deg, #7B61FF, #A78BFA) !important; }
    .quick-stats-section .dashboard-summary-card:nth-child(3) { background: linear-gradient(135deg, #EA580C, #FDBA74) !important; }
    .quick-stats-section .dashboard-summary-card:nth-child(4) { background: linear-gradient(135deg, #2563EB, #60A5FA) !important; }
    .quick-stats-section .dashboard-summary-card:nth-child(5) { background: linear-gradient(135deg, #DB2777, #F472B6) !important; }
    .quiet-quick-stats-section {
      margin-top: -2px;
      opacity: 1 !important;
      background: transparent !important;
      border: 0 !important;
      box-shadow: none !important;
      -webkit-backdrop-filter: none !important;
      backdrop-filter: none !important;
      filter: none !important;
    }
    .quiet-quick-stats-header {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .quiet-quick-stats-header h3 {
      margin: 0 !important;
    }
    .quiet-quick-stats-section .dashboard-quick-stat-card,
    .quiet-quick-stats-section .dashboard-quick-stat-card.stats-card,
    .quiet-quick-stats-section .gradient-card-shell.dashboard-quick-stat-card {
      min-height: 170px;
      border: 0 !important;
      color: #fff !important;
      opacity: 1 !important;
      filter: none !important;
      -webkit-backdrop-filter: none !important;
      backdrop-filter: none !important;
      background-blend-mode: normal !important;
      box-shadow: 0 15px 40px rgba(0,0,0,0.12), 0 5px 15px rgba(0,0,0,0.08) !important;
    }
    .quiet-quick-stats-section .dashboard-quick-stat-card:nth-child(1) { background: linear-gradient(135deg, #0891B2, #67E8F9) !important; }
    .quiet-quick-stats-section .dashboard-quick-stat-card:nth-child(2) { background: linear-gradient(135deg, #7B61FF, #A78BFA) !important; }
    .quiet-quick-stats-section .dashboard-quick-stat-card:nth-child(3) { background: linear-gradient(135deg, #EA580C, #FDBA74) !important; }
    .quiet-quick-stats-section .dashboard-quick-stat-card:nth-child(4) { background: linear-gradient(135deg, #2563EB, #60A5FA) !important; }
    .quiet-quick-stats-section .dashboard-quick-stat-card:nth-child(5) { background: linear-gradient(135deg, #DB2777, #F472B6) !important; }
    .quiet-quick-stats-section .dashboard-quick-stat-card::before {
      display: none !important;
      content: none !important;
      opacity: 0 !important;
      background: transparent !important;
    }
    .quiet-quick-stats-section .dashboard-quick-stat-card::after {
      display: none !important;
      content: none !important;
    }
    .quiet-quick-stats-section .stats-card-value {
      color: #fff !important;
    }
    .quiet-quick-stats-section .stats-card-label {
      color: rgba(255,255,255,0.92) !important;
    }
    .quiet-quick-stats-section .stats-card-subtext,
    .quiet-quick-stats-section .card-kicker {
      color: rgba(255,255,255,0.74) !important;
    }
    .quiet-quick-stats-section .card-indicator {
      color: #fff !important;
      background: rgba(255,255,255,0.14) !important;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.20) !important;
    }
    .quiet-quick-stats-section .floating-icon-wrap {
      color: #fff !important;
      background: rgba(255,255,255,0.18) !important;
      box-shadow: 0 20px 34px rgba(15,23,42,0.16), inset 0 1px 0 rgba(255,255,255,0.24) !important;
    }
    .quiet-quick-stats-section .floating-icon-wrap::after {
      background: rgba(15,23,42,0.18) !important;
    }
    .quiet-quick-stats-section .dashboard-quick-stat-card:hover {
      transform: translateY(-7px) scale(1.018);
      box-shadow: 0 34px 72px rgba(15,23,42,0.24), 0 0 34px rgba(103,232,249,0.22), inset 0 1px 0 rgba(255,255,255,0.28) !important;
    }
    .dashboard-stat-modal {
      width: min(1120px, calc(100vw - 48px)) !important;
      max-width: calc(100vw - 48px) !important;
      max-height: calc(100vh - 48px) !important;
      min-height: min(560px, calc(100vh - 48px)) !important;
      display: flex !important;
      flex-direction: column !important;
      gap: 14px !important;
      overflow: hidden !important;
      border-radius: 32px !important;
      background: linear-gradient(145deg, rgba(255,255,255,0.98), rgba(238,246,255,0.94)) !important;
      box-shadow: 0 34px 90px rgba(15,23,42,0.28), inset 0 1px 0 rgba(255,255,255,0.96) !important;
    }
    .dashboard-stat-modal .dashboard-modal-header {
      flex: 0 0 auto;
      position: sticky;
      top: 0;
      z-index: 3;
      background: inherit;
    }
    .dashboard-modal-table-wrap {
      flex: 1 1 auto;
      min-height: 0;
      overflow: auto;
      border-radius: 24px;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.9);
    }
    .dashboard-modal-table-wrap .dashboard-table {
      min-width: 760px;
      margin: 0;
    }
    .modal-overlay,
    .shell-panel-overlay {
      position: fixed !important;
      inset: 0 !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      width: 100vw !important;
      height: 100vh !important;
      padding: 24px !important;
      background: rgba(5,15,55,0.42) !important;
      -webkit-backdrop-filter: blur(16px) saturate(1.08) !important;
      backdrop-filter: blur(16px) saturate(1.08) !important;
      overflow: hidden !important;
      z-index: 10000 !important;
    }
    .modal-content,
    .shell-floating-panel,
    .dashboard-stat-modal,
    .module-modal,
    .records-detail-modal,
    .inventory-category-modal,
    .inventory-edit-modal,
    .billing-preview-modal,
    .chart-modal,
    .patient-modal,
    .receipt-modal {
      width: min(840px, 94vw) !important;
      max-width: 94vw !important;
      max-height: min(760px, calc(100vh - 64px)) !important;
      overflow: auto !important;
      border: 1px solid rgba(255,255,255,0.78) !important;
      border-radius: 32px !important;
      padding: 24px !important;
      color: #0f172a !important;
      background: linear-gradient(145deg, rgba(255,255,255,0.98), rgba(239,246,255,0.94)) !important;
      box-shadow: 0 34px 90px rgba(15,23,42,0.28), inset 0 1px 0 rgba(255,255,255,0.96) !important;
      transform-origin: center !important;
      animation: modal-open 220ms ease both !important;
    }
    .modal-content h3,
    .modal-content h4,
    .shell-floating-panel h3,
    .shell-floating-panel h4 {
      color: #07164f !important;
      letter-spacing: 0 !important;
    }
    .modal-content p,
    .modal-content span,
    .modal-content label,
    .modal-content td,
    .modal-content li,
    .shell-floating-panel p,
    .shell-floating-panel span,
    .shell-floating-panel label {
      color: #1f2a44;
    }
    .dashboard-modal-header,
    .records-modal-header,
    .inventory-modal-header {
      position: sticky !important;
      top: -24px !important;
      z-index: 8 !important;
      margin: -24px -24px 18px !important;
      padding: 22px 24px 16px !important;
      border-radius: 32px 32px 0 0 !important;
      background: linear-gradient(180deg, rgba(255,255,255,0.99), rgba(246,250,255,0.96)) !important;
      -webkit-backdrop-filter: blur(0) !important;
      backdrop-filter: blur(0) !important;
      box-shadow: 0 14px 30px rgba(15,23,42,0.08) !important;
    }
    .patient-detail-grid > div,
    .records-detail-grid > div,
    .records-payment-box > div,
    .billing-preview-grid section,
    .billing-preview-services,
    .patient-service-list > div,
    .module-subpanel,
    .chart-insight-grid > div {
      border: 1px solid rgba(219,234,254,0.86) !important;
      border-radius: 20px !important;
      background: rgba(239,246,255,0.88) !important;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.94), 0 10px 24px rgba(30,64,175,0.06) !important;
    }
    .modal-footer-actions,
    .records-actions,
    .module-actions {
      gap: 12px !important;
    }
    .dashboard-panel,
    .records-panel,
    .inventory-panel,
    .module-panel {
      padding: 28px !important;
      margin-bottom: 28px !important;
    }
    .dashboard-panel h3,
    .records-panel h3,
    .inventory-panel h3,
    .module-panel h3 {
      margin-bottom: 14px !important;
    }
    .dashboard-help-text,
    .module-help-text,
    .chart-card-header,
    .analysis-chart-card p,
    .draft-card p {
      margin-bottom: 18px !important;
    }
    .analysis-chart-card {
      display: flex !important;
      flex-direction: column !important;
      gap: 16px !important;
      min-height: 360px !important;
      padding: 26px !important;
    }
    .analysis-chart-svg,
    .analysis-bars,
    .analysis-pie-wrap {
      margin: 18px 0 20px !important;
    }
    .analysis-chart-grid,
    .draft-grid {
      gap: 24px !important;
    }
    .payment-summary-section .dashboard-summary-card,
    .quick-stats-section .dashboard-summary-card,
    .quiet-quick-stats-section .dashboard-quick-stat-card,
    .quiet-quick-stats-section .dashboard-quick-stat-card.stats-card,
    .quiet-quick-stats-section .gradient-card-shell.dashboard-quick-stat-card {
      min-height: 158px !important;
      border: 1px solid rgba(37,99,235,0.28) !important;
      border-radius: 28px !important;
      color: #0f172a !important;
      background: linear-gradient(145deg, #ffffff, #f7fbff) !important;
      -webkit-backdrop-filter: none !important;
      backdrop-filter: none !important;
      box-shadow: 0 16px 34px rgba(37,99,235,0.10), inset 0 1px 0 rgba(255,255,255,0.96) !important;
    }
    .payment-summary-section .dashboard-summary-card::before,
    .payment-summary-section .dashboard-summary-card::after,
    .quick-stats-section .dashboard-summary-card::before,
    .quick-stats-section .dashboard-summary-card::after,
    .quiet-quick-stats-section .dashboard-quick-stat-card::before,
    .quiet-quick-stats-section .dashboard-quick-stat-card::after {
      display: none !important;
      content: none !important;
    }
    .payment-summary-section .stats-card-value,
    .quick-stats-section .stats-card-value,
    .quiet-quick-stats-section .stats-card-value {
      color: #0f2f8f !important;
    }
    .payment-summary-section .stats-card-label,
    .quick-stats-section .stats-card-label,
    .quiet-quick-stats-section .stats-card-label {
      color: #0f172a !important;
    }
    .payment-summary-section .stats-card-subtext,
    .quick-stats-section .stats-card-subtext,
    .quiet-quick-stats-section .stats-card-subtext,
    .payment-summary-section .card-kicker,
    .quick-stats-section .card-kicker,
    .quiet-quick-stats-section .card-kicker {
      color: #64748b !important;
    }
    .payment-summary-section .card-indicator,
    .quick-stats-section .card-indicator,
    .quiet-quick-stats-section .card-indicator {
      color: #1e40ff !important;
      background: rgba(37,99,235,0.08) !important;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.72) !important;
    }
    .payment-summary-section .floating-icon-wrap,
    .quick-stats-section .floating-icon-wrap,
    .quiet-quick-stats-section .floating-icon-wrap {
      color: #1e40ff !important;
      background: rgba(239,246,255,0.96) !important;
      box-shadow: 0 16px 30px rgba(37,99,235,0.12), inset 0 1px 0 rgba(255,255,255,0.95) !important;
    }
    .payment-summary-section .dashboard-summary-card:hover,
    .quick-stats-section .dashboard-summary-card:hover,
    .quiet-quick-stats-section .dashboard-quick-stat-card:hover {
      transform: translateY(-6px) scale(1.012) !important;
      border-color: rgba(30,64,255,0.48) !important;
      box-shadow: 0 26px 58px rgba(30,64,255,0.16), inset 0 1px 0 rgba(255,255,255,0.96) !important;
    }
    .dashboard-table tbody tr,
    .module-table tbody tr,
    .inventory-table tbody tr {
      cursor: pointer;
    }
    .dashboard-table tbody tr:hover,
    .module-table tbody tr:hover,
    .inventory-table tbody tr:hover,
    .dashboard-table tbody tr.selected-row,
    .module-table tbody tr.selected-row,
    .inventory-table tbody tr.selected-row {
      background: #1e40ff !important;
      color: #fff !important;
      box-shadow: 0 18px 42px rgba(30,64,255,0.28) !important;
      transform: translateY(-2px);
    }
    .dashboard-table tbody tr:hover td,
    .module-table tbody tr:hover td,
    .inventory-table tbody tr:hover td,
    .dashboard-table tbody tr.selected-row td,
    .module-table tbody tr.selected-row td,
    .inventory-table tbody tr.selected-row td,
    .dashboard-table tbody tr:hover strong,
    .module-table tbody tr:hover strong,
    .inventory-table tbody tr:hover strong,
    .dashboard-table tbody tr.selected-row strong,
    .module-table tbody tr.selected-row strong,
    .inventory-table tbody tr.selected-row strong {
      color: #fff !important;
    }
    .shell-date-time {
      min-width: 326px !important;
      display: grid !important;
      grid-template-columns: 52px minmax(0, 1fr) !important;
      align-items: center !important;
      gap: 12px !important;
      text-align: left !important;
    }
    .date-calendar-button {
      width: 46px;
      height: 46px;
      display: grid;
      place-items: center;
      border: 0;
      border-radius: 18px;
      color: #1e40ff;
      background: linear-gradient(145deg, #ffffff, #eaf2ff);
      box-shadow: 0 12px 26px rgba(15,23,42,0.11), inset 0 1px 0 rgba(255,255,255,0.96);
      cursor: pointer;
      font-size: 21px;
      animation: header-soft-float 7.5s ease-in-out infinite;
    }
    .date-calendar-button:hover {
      transform: translateY(-3px);
      box-shadow: 0 18px 34px rgba(15,23,42,0.16), inset 0 1px 0 rgba(255,255,255,0.98);
    }
    .shell-date-time-copy {
      min-width: 0;
      display: grid;
      gap: 2px;
    }
    .react-billing > div {
      width: min(1180px, 100%) !important;
      max-width: 1180px !important;
      margin: 0 auto !important;
      padding: 4px !important;
    }
    .react-billing h2 {
      margin: 0 0 22px !important;
      padding: 28px !important;
      border-radius: 32px !important;
      color: #07164f !important;
      background: linear-gradient(145deg, rgba(255,255,255,0.96), rgba(239,246,255,0.86)) !important;
      box-shadow: 0 24px 58px rgba(15,23,42,0.09), inset 0 1px 0 rgba(255,255,255,0.96) !important;
    }
    .react-billing .wizard-header {
      margin-bottom: 24px !important;
      padding: 20px !important;
      border: 1px solid rgba(219,234,254,0.9) !important;
      background: linear-gradient(145deg, #ffffff, #f1f7ff) !important;
    }
    .react-billing .card {
      margin-bottom: 22px !important;
      padding: 28px !important;
      border: 1px solid rgba(219,234,254,0.94) !important;
      border-radius: 32px !important;
      background: linear-gradient(145deg, rgba(255,255,255,0.98), rgba(239,246,255,0.88)) !important;
      box-shadow: 0 22px 52px rgba(15,23,42,0.09), inset 0 1px 0 rgba(255,255,255,0.96) !important;
    }
    .react-billing .card h3 {
      margin-top: 0 !important;
      margin-bottom: 22px !important;
      color: #07164f !important;
      font-size: 24px !important;
    }
    .react-billing .form-group,
    .react-billing .module-form-grid label,
    .react-billing .card label {
      margin-bottom: 16px !important;
    }
    .react-billing .form-input,
    .react-billing input,
    .react-billing select,
    .react-billing textarea {
      min-height: 48px !important;
      border: 1px solid rgba(148,163,184,0.34) !important;
      border-radius: 18px !important;
      background: rgba(255,255,255,0.92) !important;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.95), 0 10px 22px rgba(15,23,42,0.05) !important;
    }
    .react-billing .payment-method {
      gap: 14px !important;
      margin: 12px 0 22px !important;
    }
    .react-billing .payment-option {
      min-height: 54px !important;
      border: 1px solid rgba(37,99,235,0.22) !important;
      border-radius: 22px !important;
      color: #102a6b !important;
      background: #fff !important;
      box-shadow: 0 14px 30px rgba(37,99,235,0.08), inset 0 1px 0 rgba(255,255,255,0.94) !important;
    }
    .react-billing .payment-option.active,
    .react-billing .payment-option:hover {
      color: #fff !important;
      background: linear-gradient(135deg, #1e40ff, #06b6d4) !important;
      box-shadow: 0 18px 38px rgba(30,64,255,0.24) !important;
    }
    .react-billing {
      --billing-blue: #2449f2;
      --billing-ink: #07164f;
      --billing-muted: #66749b;
      --billing-line: rgba(148,163,184,0.24);
      --billing-glass: rgba(255,255,255,0.82);
      width: min(1280px, 100%);
      max-width: 1280px;
      margin: 0 auto;
      color: var(--billing-ink);
    }
    .billing-workspace {
      display: grid;
      gap: 22px;
    }
    .billing-workspace > h2 {
      margin: 0;
      font-size: 28px;
      letter-spacing: 0;
      color: var(--billing-ink);
    }
    .billing-icon {
      width: 20px;
      height: 20px;
      flex: 0 0 auto;
    }
    .billing-stepper {
      position: relative;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 22px;
      padding: 22px 30px;
      border: 1px solid rgba(219,234,254,0.9);
      border-radius: 30px;
      background: linear-gradient(145deg, rgba(255,255,255,0.96), rgba(239,246,255,0.82));
      box-shadow: 0 20px 48px rgba(37,99,235,0.09), inset 0 1px 0 rgba(255,255,255,0.96);
      overflow: hidden;
    }
    .billing-stepper-line {
      position: absolute;
      left: 15%;
      right: 15%;
      top: 46px;
      height: 3px;
      border-radius: 999px;
      background: rgba(148,163,184,0.24);
      overflow: hidden;
    }
    .billing-stepper-progress {
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(90deg, #16c784, #2449f2);
      transition: width 320ms ease;
    }
    .billing-step {
      position: relative;
      z-index: 1;
      display: grid;
      justify-items: center;
      gap: 9px;
      text-align: center;
    }
    .billing-step-marker {
      width: 54px;
      height: 54px;
      display: grid;
      place-items: center;
      border-radius: 999px;
      color: #7280a6;
      background: linear-gradient(145deg, #eef3fb, #ffffff);
      box-shadow: 0 12px 26px rgba(15,23,42,0.10), inset 0 1px 0 rgba(255,255,255,0.96);
      transition: transform 220ms ease, box-shadow 220ms ease, background 220ms ease, color 220ms ease;
    }
    .billing-step.active .billing-step-marker {
      color: #ffffff;
      background: linear-gradient(145deg, #496cff, #1e40ff);
      box-shadow: 0 18px 36px rgba(30,64,255,0.35), 0 0 0 9px rgba(37,99,235,0.10);
      transform: translateY(-2px);
    }
    .billing-step.completed .billing-step-marker {
      color: #ffffff;
      background: linear-gradient(145deg, #22c55e, #10b981);
      box-shadow: 0 18px 36px rgba(16,185,129,0.24);
    }
    .billing-step-copy strong {
      display: block;
      font-size: 14px;
      color: var(--billing-ink);
    }
    .billing-step-copy span {
      display: block;
      margin-top: 3px;
      font-size: 12px;
      font-weight: 700;
      color: var(--billing-muted);
    }
    .billing-step-panel {
      animation: billing-panel-in 260ms ease both;
    }
    .billing-glass-card {
      padding: 30px;
      border: 1px solid rgba(219,234,254,0.94);
      border-radius: 30px;
      background:
        linear-gradient(135deg, rgba(255,255,255,0.96), rgba(241,247,255,0.86)),
        radial-gradient(circle at 88% 12%, rgba(34,211,238,0.12), transparent 30%);
      box-shadow: 0 28px 64px rgba(15,23,42,0.10), inset 0 1px 0 rgba(255,255,255,0.98);
      overflow: visible;
    }
    .billing-section-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
      margin: -6px -6px 26px;
      padding: 6px 6px 22px;
      border-bottom: 1px solid rgba(148,163,184,0.18);
    }
    .billing-section-title-wrap {
      display: flex;
      align-items: center;
      gap: 18px;
      min-width: 0;
    }
    .billing-section-icon,
    .billing-header-art {
      display: grid;
      place-items: center;
      color: #2449f2;
      background: linear-gradient(145deg, #ffffff, #eaf2ff);
      box-shadow: 0 16px 32px rgba(37,99,235,0.13), inset 0 1px 0 rgba(255,255,255,0.96);
    }
    .billing-section-icon {
      width: 58px;
      height: 58px;
      border-radius: 20px;
    }
    .billing-section-icon .billing-icon {
      width: 28px;
      height: 28px;
    }
    .billing-section-header h3 {
      margin: 0 0 6px;
      font-size: 24px;
      color: var(--billing-ink);
    }
    .billing-section-header p {
      margin: 0;
      color: var(--billing-muted);
      font-weight: 600;
    }
    .billing-header-art {
      position: relative;
      width: 92px;
      height: 72px;
      border-radius: 24px;
      opacity: 0.95;
    }
    .billing-header-art .billing-icon {
      width: 38px;
      height: 38px;
    }
    .billing-header-art span {
      position: absolute;
      right: -8px;
      bottom: -8px;
      width: 34px;
      height: 34px;
      display: grid;
      place-items: center;
      border-radius: 999px;
      color: #ffffff;
      background: #2449f2;
      font-size: 24px;
      font-weight: 800;
      box-shadow: 0 12px 22px rgba(37,99,235,0.32);
    }
    .billing-form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 22px 26px;
    }
    .billing-field {
      position: relative;
      display: grid;
      gap: 9px;
      min-width: 0;
      color: var(--billing-ink);
      font-size: 14px;
      font-weight: 800;
    }
    .billing-field-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      min-height: 28px;
    }
    .billing-input-shell,
    .billing-search-shell {
      display: flex;
      align-items: center;
      gap: 11px;
      min-height: 56px;
      border: 1px solid rgba(148,163,184,0.28);
      border-radius: 18px;
      padding: 0 16px;
      background: rgba(255,255,255,0.9);
      box-shadow: 0 14px 28px rgba(15,23,42,0.06), inset 0 1px 0 rgba(255,255,255,0.98);
      transition: border-color 180ms ease, box-shadow 180ms ease, transform 180ms ease;
    }
    .billing-input-shell:focus-within,
    .billing-search-shell:focus-within {
      border-color: rgba(36,73,242,0.58);
      box-shadow: 0 16px 32px rgba(36,73,242,0.13), 0 0 0 4px rgba(36,73,242,0.08), inset 0 1px 0 rgba(255,255,255,0.98);
      transform: translateY(-1px);
    }
    .billing-input-icon {
      color: #7380a6;
      display: grid;
      place-items: center;
    }
    .billing-input-shell input,
    .billing-search-shell input,
    .billing-discount-field input,
    .billing-selected-price input {
      width: 100%;
      min-width: 0;
      border: 0 !important;
      outline: 0;
      background: transparent !important;
      color: var(--billing-ink);
      font: inherit;
      font-weight: 700;
      box-shadow: none !important;
    }
    .billing-add-mini,
    .billing-inline-icon-button {
      width: 42px;
      height: 42px;
      display: grid;
      place-items: center;
      border: 0;
      border-radius: 14px;
      color: #ffffff;
      background: linear-gradient(145deg, #3459ff, #1738d7);
      box-shadow: 0 14px 26px rgba(30,64,255,0.28), inset 0 1px 0 rgba(255,255,255,0.34);
      cursor: pointer;
      transition: transform 180ms ease, box-shadow 180ms ease;
    }
    .billing-inline-icon-button {
      width: 30px;
      height: 30px;
      color: #2449f2;
      background: rgba(239,246,255,0.92);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.95);
    }
    .billing-add-mini:hover,
    .billing-inline-icon-button:hover,
    .billing-primary-action:hover,
    .billing-secondary-action:hover,
    .billing-option-card:hover,
    .billing-service-card:hover {
      transform: translateY(-2px);
    }
    .billing-combobox {
      position: relative;
    }
    .billing-pr-dropdown {
      position: absolute;
      z-index: 20;
      top: calc(100% + 8px);
      left: 0;
      right: 0;
      max-height: 260px;
      overflow: auto;
      padding: 8px;
      border: 1px solid rgba(219,234,254,0.95);
      border-radius: 18px;
      background: rgba(255,255,255,0.98);
      box-shadow: 0 22px 44px rgba(15,23,42,0.16);
    }
    .pr-suggestion-item {
      width: 100%;
      display: grid;
      gap: 3px;
      text-align: left;
      border: 0;
      border-radius: 14px;
      padding: 11px 12px;
      background: transparent;
      color: var(--billing-ink);
      cursor: pointer;
    }
    .pr-suggestion-item.active,
    .pr-suggestion-item:hover {
      background: #eff6ff;
    }
    .pr-suggestion-item span,
    .billing-pr-empty {
      color: var(--billing-muted);
      font-size: 12px;
      font-weight: 700;
    }
    .billing-services-toolbar {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 16px;
      align-items: center;
      margin-bottom: 16px;
    }
    .billing-search-shell {
      color: #7380a6;
    }
    .billing-vip-toggle {
      min-height: 54px;
      border: 1px solid rgba(36,73,242,0.18);
      border-radius: 18px;
      padding: 0 18px;
      color: #2449f2;
      background: #ffffff;
      font-weight: 900;
      cursor: pointer;
      box-shadow: 0 14px 28px rgba(37,99,235,0.08);
    }
    .billing-vip-toggle.active,
    .billing-vip-active .billing-selected-summary {
      border-color: rgba(245,158,11,0.46);
      background: linear-gradient(145deg, #fff7ed, #ffffff);
    }
    .billing-vip-warning {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 0 0 18px;
      padding: 13px 16px;
      border: 1px solid rgba(245,158,11,0.34);
      border-radius: 18px;
      color: #92400e;
      background: rgba(255,247,237,0.88);
    }
    .billing-category-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 9px;
      margin-bottom: 18px;
    }
    .billing-category-pills button {
      border: 1px solid rgba(37,99,235,0.16);
      border-radius: 999px;
      padding: 8px 13px;
      color: #2449f2;
      background: #ffffff;
      font-weight: 800;
      cursor: pointer;
    }
    .billing-services-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 360px;
      gap: 22px;
      align-items: start;
    }
    .billing-service-cards {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
      max-height: 520px;
      overflow: auto;
      padding-right: 4px;
    }
    .billing-service-card {
      min-height: 108px;
      display: grid;
      grid-template-columns: 46px minmax(0, 1fr);
      grid-template-rows: 1fr auto;
      gap: 8px 12px;
      align-items: center;
      text-align: left;
      border: 1px solid rgba(148,163,184,0.24);
      border-radius: 22px;
      padding: 16px;
      color: var(--billing-ink);
      background: rgba(255,255,255,0.88);
      box-shadow: 0 14px 30px rgba(15,23,42,0.07), inset 0 1px 0 rgba(255,255,255,0.96);
      cursor: pointer;
      transition: transform 180ms ease, border-color 180ms ease, box-shadow 180ms ease;
    }
    .billing-service-card.selected {
      border-color: rgba(36,73,242,0.7);
      box-shadow: 0 20px 40px rgba(36,73,242,0.16), 0 0 0 4px rgba(36,73,242,0.07);
    }
    .billing-service-card-icon,
    .billing-option-icon {
      width: 46px;
      height: 46px;
      display: grid;
      place-items: center;
      border-radius: 16px;
      color: #2449f2;
      background: #eef4ff;
    }
    .billing-service-card-main {
      display: grid;
      gap: 4px;
      min-width: 0;
    }
    .billing-service-card-main strong {
      overflow-wrap: anywhere;
    }
    .react-billing [data-billing-step="services"] {
      font-size: 13px;
      font-weight: 400;
    }
    .react-billing [data-billing-step="services"] .billing-section-header h3 {
      font-size: 22px;
      font-weight: 650;
    }
    .react-billing [data-billing-step="services"] .billing-section-header p,
    .react-billing [data-billing-step="services"] .billing-vip-warning,
    .react-billing [data-billing-step="services"] .billing-empty-state {
      font-size: 13px;
      font-weight: 450;
    }
    .react-billing [data-billing-step="services"] .billing-service-card {
      min-height: 96px;
      padding: 14px;
      font-size: 13px;
      font-weight: 400;
    }
    .react-billing [data-billing-step="services"] .billing-service-card-main strong,
    .react-billing [data-billing-step="services"] .billing-selected-row strong {
      font-size: 13px;
      font-weight: 600;
      line-height: 1.3;
    }
    .react-billing [data-billing-step="services"] .billing-service-card-main small,
    .react-billing [data-billing-step="services"] .billing-service-card-price,
    .react-billing [data-billing-step="services"] .billing-selected-row span,
    .react-billing [data-billing-step="services"] .billing-summary-head span,
    .react-billing [data-billing-step="services"] .billing-total-lines > div {
      font-size: 12px;
      font-weight: 450;
    }
    .react-billing [data-billing-step="services"] .billing-service-card-price,
    .react-billing [data-billing-step="services"] .billing-summary-head > strong,
    .react-billing [data-billing-step="services"] .billing-total-lines .grand strong {
      font-weight: 650;
    }
    .react-billing [data-billing-step="services"] .billing-summary-head > strong {
      font-size: 17px;
    }
    .react-billing [data-billing-step="services"] .billing-discount-field {
      font-size: 13px;
      font-weight: 550;
    }
    .billing-service-card-main small,
    .billing-service-card-price,
    .billing-selected-row span,
    .billing-receipt-grid span,
    .billing-receipt-services span {
      color: var(--billing-muted);
      font-weight: 700;
    }
    .billing-service-card-price {
      grid-column: 2;
      color: #2449f2;
      font-weight: 900;
    }
    .billing-selected-summary {
      position: sticky;
      top: 12px;
      display: grid;
      gap: 16px;
      padding: 20px;
      border: 1px solid rgba(219,234,254,0.95);
      border-radius: 24px;
      background: rgba(255,255,255,0.86);
      box-shadow: 0 20px 44px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.96);
    }
    .billing-summary-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .billing-summary-head div {
      display: grid;
      gap: 4px;
    }
    .billing-summary-head span {
      color: var(--billing-muted);
      font-size: 12px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .billing-summary-head > strong {
      color: #2449f2;
      font-size: 20px;
    }
    .billing-selected-list {
      display: grid;
      gap: 10px;
      max-height: 260px;
      overflow: auto;
    }
    .billing-empty-state {
      padding: 22px;
      border: 1px dashed rgba(148,163,184,0.44);
      border-radius: 18px;
      color: var(--billing-muted);
      text-align: center;
      font-weight: 700;
      background: rgba(248,250,252,0.72);
    }
    .billing-selected-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 12px;
      align-items: center;
      padding: 12px;
      border-radius: 16px;
      background: rgba(239,246,255,0.72);
    }
    .billing-selected-row > div:first-child {
      display: grid;
      gap: 3px;
      min-width: 0;
    }
    .billing-selected-price {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .billing-selected-price input {
      width: 102px;
      min-height: 36px;
      border: 1px solid rgba(245,158,11,0.32) !important;
      border-radius: 12px;
      padding: 0 10px;
      background: #fff !important;
    }
    .billing-selected-price button {
      width: 34px;
      height: 34px;
      display: grid;
      place-items: center;
      border: 0;
      border-radius: 12px;
      color: #b91c1c;
      background: #fee2e2;
      cursor: pointer;
    }
    .billing-discount-field {
      display: grid;
      gap: 8px;
      font-weight: 800;
      color: var(--billing-ink);
    }
    .billing-discount-field input {
      min-height: 46px;
      border: 1px solid rgba(148,163,184,0.26) !important;
      border-radius: 16px;
      padding: 0 14px;
      background: #ffffff !important;
    }
    .billing-total-lines {
      display: grid;
      gap: 9px;
      padding-top: 12px;
      border-top: 1px solid rgba(148,163,184,0.20);
    }
    .billing-total-lines > div {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      color: var(--billing-muted);
      font-weight: 800;
    }
    .billing-total-lines .grand {
      color: var(--billing-ink);
      font-size: 18px;
    }
    .billing-total-lines .grand strong {
      color: #2449f2;
    }
    .billing-payment-section {
      margin-bottom: 22px;
    }
    .billing-payment-section h4 {
      margin: 0 0 13px;
      color: var(--billing-ink);
      font-size: 16px;
    }
    .billing-option-grid {
      display: grid;
      gap: 16px;
    }
    .billing-option-grid.four {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .billing-option-grid.two {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .billing-option-card {
      position: relative;
      min-height: 142px;
      display: grid;
      align-content: center;
      justify-items: start;
      gap: 9px;
      text-align: left;
      border: 1px solid rgba(148,163,184,0.24);
      border-radius: 22px;
      padding: 20px;
      color: var(--billing-ink);
      background: rgba(255,255,255,0.88);
      box-shadow: 0 16px 34px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.98);
      cursor: pointer;
      transition: transform 180ms ease, border-color 180ms ease, box-shadow 180ms ease;
    }
    .billing-option-card.horizontal {
      min-height: 86px;
      grid-template-columns: 48px minmax(0, 1fr) auto;
      align-items: center;
      align-content: center;
    }
    .billing-option-card small {
      color: var(--billing-muted);
      font-weight: 700;
    }
    .billing-option-card.active {
      border-color: rgba(36,73,242,0.72);
      box-shadow: 0 20px 42px rgba(36,73,242,0.16), 0 0 0 4px rgba(36,73,242,0.07), inset 0 1px 0 rgba(255,255,255,0.98);
    }
    .billing-option-card.active .billing-option-icon,
    .billing-option-check {
      color: #ffffff;
      background: linear-gradient(145deg, #496cff, #1e40ff);
    }
    .billing-option-check {
      position: absolute;
      right: 14px;
      top: 14px;
      width: 30px;
      height: 30px;
      display: grid;
      place-items: center;
      border-radius: 999px;
      box-shadow: 0 12px 24px rgba(30,64,255,0.26);
    }
    .billing-option-card.horizontal .billing-option-check {
      position: static;
    }
    .billing-split-panel,
    .billing-installment-panel {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 14px;
      margin-top: 18px;
      padding: 18px;
      border: 1px solid rgba(219,234,254,0.9);
      border-radius: 22px;
      background: rgba(239,246,255,0.68);
    }
    .billing-installment-panel {
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: end;
    }
    .billing-installment-panel > strong {
      min-height: 56px;
      display: flex;
      align-items: center;
      padding: 0 18px;
      border-radius: 18px;
      color: #92400e;
      background: #fff7ed;
    }
    .billing-receipt-preview {
      display: grid;
      gap: 18px;
      margin-top: 8px;
      padding: 22px;
      border: 1px solid rgba(219,234,254,0.95);
      border-radius: 24px;
      background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(239,246,255,0.74));
      box-shadow: 0 20px 42px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.98);
    }
    .billing-receipt-brand {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .billing-receipt-brand img,
    .billing-receipt-brand > span {
      width: 58px;
      height: 58px;
      display: grid;
      place-items: center;
      border-radius: 20px;
      object-fit: contain;
      color: #2449f2;
      background: #eef4ff;
    }
    .billing-receipt-brand h4 {
      margin: 0 0 4px;
      font-size: 20px;
      color: var(--billing-ink);
    }
    .billing-receipt-brand p {
      margin: 0;
      color: var(--billing-muted);
      font-weight: 700;
    }
    .billing-receipt-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    .billing-receipt-grid > div {
      display: grid;
      gap: 5px;
      padding: 14px;
      border-radius: 16px;
      background: rgba(255,255,255,0.74);
    }
    .billing-receipt-services {
      display: grid;
      gap: 10px;
      padding: 14px;
      border-radius: 18px;
      background: rgba(255,255,255,0.74);
    }
    .billing-receipt-services-head,
    .billing-receipt-services > div:not(.billing-receipt-services-head),
    .billing-receipt-total {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .billing-receipt-services p {
      margin: 0;
      color: var(--billing-muted);
      font-weight: 700;
    }
    .billing-receipt-total {
      padding-top: 16px;
      border-top: 1px solid rgba(148,163,184,0.20);
      color: var(--billing-muted);
      font-weight: 900;
    }
    .billing-receipt-total strong {
      color: #2449f2;
      font-size: 26px;
    }
    .billing-actions {
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
      margin-top: 28px;
      padding-top: 22px;
      border-top: 1px solid rgba(148,163,184,0.18);
    }
    .billing-primary-action,
    .billing-secondary-action {
      min-height: 54px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      border: 0;
      border-radius: 16px;
      padding: 0 22px;
      font: inherit;
      font-weight: 900;
      cursor: pointer;
      transition: transform 180ms ease, box-shadow 180ms ease;
    }
    .billing-primary-action {
      color: #ffffff;
      background: linear-gradient(145deg, #3459ff, #1738d7);
      box-shadow: 0 18px 34px rgba(30,64,255,0.32), inset 0 1px 0 rgba(255,255,255,0.34);
    }
    .billing-secondary-action {
      color: #2c3d73;
      background: rgba(255,255,255,0.9);
      border: 1px solid rgba(148,163,184,0.22);
      box-shadow: 0 12px 26px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.96);
    }
    .billing-security-note {
      margin-left: auto;
      min-height: 46px;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      border-radius: 14px;
      padding: 0 16px;
      color: #31519f;
      background: rgba(239,246,255,0.86);
      font-weight: 800;
      font-size: 13px;
    }
    .billing-print-modal iframe {
      min-height: 460px;
      border-radius: 18px;
    }
    .billing-referral-modal input {
      min-height: 48px;
      border-radius: 16px !important;
    }
    @keyframes billing-panel-in {
      from { opacity: 0; transform: translateY(14px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @media (max-width: 1100px) {
      .billing-services-layout,
      .billing-receipt-grid {
        grid-template-columns: 1fr;
      }
      .billing-selected-summary {
        position: static;
      }
      .billing-option-grid.four {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (max-width: 760px) {
      .billing-stepper,
      .billing-form-grid,
      .billing-service-cards,
      .billing-services-toolbar,
      .billing-option-grid.four,
      .billing-option-grid.two,
      .billing-split-panel,
      .billing-installment-panel {
        grid-template-columns: 1fr;
      }
      .billing-stepper-line {
        display: none;
      }
      .billing-section-header {
        align-items: flex-start;
      }
      .billing-header-art,
      .billing-security-note {
        display: none;
      }
    }
    @media (max-width: 860px) {
      .inventory-category-grid, .billing-service-row {
        grid-template-columns: 1fr;
      }
      .dashboard-stat-modal {
        width: calc(100vw - 24px) !important;
        max-width: calc(100vw - 24px) !important;
        max-height: calc(100vh - 24px) !important;
        min-height: 0 !important;
      }
      .analysis-pie-wrap {
        grid-template-columns: 1fr;
      }
    }
    @keyframes page-assemble { from { opacity: 0; transform: scale(.985); } to { opacity: 1; transform: scale(1); } }
    @keyframes component-assemble { from { opacity: 0; transform: translateY(18px) scale(.97); } to { opacity: 1; transform: translateY(0) scale(1); } }
    @keyframes assembly-piece-in { from { opacity: 0; transform: translateY(26px) scale(.92); } to { opacity: 1; transform: translateY(0) scale(1); } }
    @keyframes assembly-breathe { 0%,100% { filter: saturate(1); } 50% { filter: saturate(1.14); } }
    @keyframes chart-draw { to { stroke-dashoffset: 0; } }
    @keyframes bar-grow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
    @keyframes pie-pop { from { transform: scale(.86) rotate(-16deg); opacity: 0; } to { transform: scale(1) rotate(0); opacity: 1; } }
    @keyframes modal-open { 0% { opacity: 0; transform: scale(.95); } 100% { opacity: 1; transform: scale(1); } }
    @keyframes sidebar-assemble { 0% { opacity: 0; transform: translateX(-28px); } 100% { opacity: 1; transform: translateX(0); } }
    .auth-screen { height: 100vh; min-height: 100vh; overflow: hidden; }
    .auth-card { width: clamp(980px, 76vw, 1280px); height: min(850px, 90vh); min-height: 0; grid-template-columns: 1fr 1fr; overflow: hidden; gap: 22px; box-shadow: 0 58px 130px rgba(0, 18, 115, 0.52), 0 18px 42px rgba(0, 31, 180, 0.28), inset 0 1px 0 rgba(255,255,255,0.98), inset 0 -26px 80px rgba(30,64,255,0.10); }
    .auth-panel { height: 100%; transition: transform 600ms ease-in-out, opacity 600ms ease-in-out, filter 600ms ease-in-out; }
    .form-panel { height: 100%; justify-content: flex-start; padding: clamp(22px, 3vh, 42px) clamp(32px, 4vw, 58px); overflow: hidden; }
    .auth-logo, .auth-copy, .auth-tabs, .auth-form-footer { flex: 0 0 auto; }
    .auth-logo { margin-bottom: clamp(10px, 1.8vh, 22px); }
    .auth-copy { margin-bottom: clamp(16px, 2.6vh, 28px); }
    .auth-tabs { margin-bottom: clamp(14px, 2.4vh, 24px); }
    .auth-form { flex: 1 1 auto; min-height: 0; display: flex; width: min(420px, 100%); overflow: visible; }
    .auth-form-scroll { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: 13px; overflow-y: auto; overscroll-behavior: contain; scroll-behavior: smooth; padding: 3px 3px 12px; scrollbar-width: none; }
    .auth-form-scroll::-webkit-scrollbar { width: 0; height: 0; }
    .auth-form-footer { padding-top: 12px; }
    .auth-card.login-mode .auth-form-scroll, .auth-card.signup-mode .auth-form-scroll { animation: auth-content-fade 600ms ease-in-out; }
    .auth-card.signup-mode .form-panel { transform: translateX(calc(100% + 22px)); }
    .auth-card.signup-mode .visual-panel { transform: translateX(calc(-100% - 22px)); }
    .visual-panel { border-radius: 34px; overflow: hidden; box-shadow: 0 34px 80px rgba(11, 39, 170, 0.28), inset 0 1px 0 rgba(255,255,255,0.45); }
    .auth-media-panel { position: relative; width: 100%; height: 100%; overflow: hidden; border-radius: 34px; background: #1e40ff; }
    .auth-media { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; transform: scale(1.01); }
    .auth-media-overlay { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(7, 20, 88, 0.02), rgba(5, 18, 82, 0.42)); pointer-events: none; }
    .auth-illustration, .orb, .wave, .auth-dots { display: none !important; }
    .auth-illustration::before, .auth-illustration::after { display: none !important; content: none !important; }
    .auth-quote { bottom: 52px; padding: 0 28px; font-size: clamp(18px, 1.6vw, 24px); }
    .auth-form input, .auth-form select { box-shadow: inset 8px 9px 18px rgba(45,67,140,0.10), inset -8px -8px 18px rgba(255,255,255,0.98), 0 14px 28px rgba(31,53,129,0.08); }
    .auth-submit { box-shadow: 0 26px 42px rgba(30,64,255,0.42), 0 10px 22px rgba(7,23,134,0.18), inset 0 1px 0 rgba(255,255,255,0.44), inset 0 -12px 22px rgba(5,18,134,0.20); }
    .auth-card-success { overflow: hidden; }
    @keyframes auth-content-fade { 0% { opacity: 0; transform: translateY(8px); } 100% { opacity: 1; transform: translateY(0); } }
    @keyframes auth-breathe { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
    @keyframes float-orb { 0%, 100% { transform: translate3d(0,0,0); } 50% { transform: translate3d(0,-16px,0); } }
    @keyframes success-pop { 0% { transform: scale(.72); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
    @keyframes success-progress { 0% { transform: scaleX(0); } 100% { transform: scaleX(1); } }
    @keyframes particle-float { 0%, 100% { transform: translateY(0); opacity: .34; } 50% { transform: translateY(-18px); opacity: 1; } }
    @media (max-width: 980px) { .auth-card { width: min(94vw, 760px); height: min(850px, 90vh); min-height: 0; grid-template-columns: 1fr; grid-template-rows: minmax(0, 1fr) 32%; padding: 14px; } .auth-card.signup-mode .form-panel, .auth-card.signup-mode .visual-panel { transform: none; } .visual-panel { min-height: 0; order: -1; } .form-panel { padding: 20px 18px; } .auth-logo { margin-bottom: 10px; } .auth-logo-mark { width: 44px; height: 44px; } .auth-copy h1 { font-size: 24px; } .auth-tabs { width: 100%; } .auth-quote { bottom: 34px; } }

    /* React auth responsiveness: fold login/signup card without clipping form controls. */
    .auth-screen {
      width: 100vw;
      max-width: 100vw;
      min-width: 0;
      box-sizing: border-box;
    }
    .auth-card,
    .auth-panel,
    .auth-form,
    .auth-form-scroll,
    .auth-form-footer {
      min-width: 0;
      max-width: 100%;
      box-sizing: border-box;
    }
    @media (max-width: 1320px) {
      .auth-screen {
        padding: clamp(18px, 2.4vw, 28px);
      }
      .auth-card {
        width: min(94vw, 1120px);
        height: min(820px, calc(100vh - 56px));
        grid-template-columns: minmax(0, 0.92fr) minmax(0, 1fr);
        gap: clamp(14px, 1.8vw, 22px);
        border-radius: 34px;
      }
      .form-panel {
        padding: clamp(18px, 2.6vh, 34px) clamp(20px, 3vw, 40px);
      }
    }
    @media (max-width: 1100px) {
      .auth-card {
        width: min(96vw, 980px);
        height: min(800px, calc(100vh - 40px));
        grid-template-columns: minmax(360px, 0.96fr) minmax(0, 0.9fr);
        gap: 16px;
        padding: 16px;
      }
      .auth-logo {
        margin-bottom: 12px;
      }
      .auth-copy {
        margin-bottom: 16px;
      }
      .auth-copy h1 {
        font-size: clamp(24px, 2.8vw, 30px);
      }
      .auth-form input,
      .auth-form select {
        height: 46px;
      }
      .auth-submit {
        height: 52px;
      }
      .auth-toggle-copy {
        margin-top: 12px;
      }
      .auth-legacy-link {
        margin-top: 8px;
      }
    }
    @media (max-width: 900px) {
      .auth-screen {
        place-items: stretch;
        align-items: center;
        justify-items: center;
        min-height: 100vh;
        height: 100vh;
        overflow: hidden;
        padding: clamp(10px, 2vw, 18px);
      }
      .auth-card {
        width: min(100%, 720px);
        height: calc(100vh - clamp(20px, 4vw, 36px));
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: minmax(0, 1fr) clamp(108px, 24vh, 190px);
        gap: 12px;
        padding: 12px;
        border-radius: 28px;
      }
      .auth-card.signup-mode .form-panel,
      .auth-card.signup-mode .visual-panel {
        transform: none !important;
      }
      .form-panel {
        order: 1;
        height: auto;
        min-height: 0;
        padding: clamp(14px, 2.4vw, 22px);
        overflow: hidden;
        justify-content: flex-start;
      }
      .visual-panel {
        order: 2;
        min-height: 0;
        border-radius: 22px;
      }
      .auth-media-panel {
        border-radius: 22px;
      }
      .auth-logo {
        margin-bottom: 8px;
      }
      .auth-logo-mark {
        width: 42px;
        height: 42px;
      }
      .auth-logo strong {
        font-size: 18px;
      }
      .auth-copy {
        margin-bottom: 10px;
      }
      .auth-copy h1 {
        font-size: clamp(22px, 4vw, 26px);
      }
      .auth-copy p {
        font-size: 13px;
      }
      .auth-form {
        width: min(460px, 100%);
      }
      .auth-form-scroll {
        gap: 10px;
        padding-bottom: 10px;
      }
      .auth-form-footer {
        padding-top: 10px;
      }
    }
    @media (max-width: 620px) {
      .auth-screen {
        padding: 8px;
      }
      .auth-card {
        width: 100%;
        height: calc(100vh - 16px);
        grid-template-rows: minmax(0, 1fr);
        padding: 10px;
        border-radius: 22px;
      }
      .visual-panel {
        display: none;
      }
      .form-panel {
        border-radius: 18px;
        padding: 14px;
      }
      .auth-logo {
        flex-direction: row;
        align-self: stretch;
        justify-content: center;
        margin-bottom: 8px;
      }
      .auth-logo small {
        display: none;
      }
      .auth-copy h1 {
        font-size: 22px;
      }
      .auth-copy p {
        font-size: 12px;
      }
      .auth-form label {
        gap: 5px;
      }
      .auth-form input,
      .auth-form select {
        height: 44px;
        border-radius: 16px;
        padding: 0 14px;
      }
      .auth-password-field input {
        padding-right: 68px;
      }
      .auth-icon-button {
        min-width: 52px;
        height: 32px;
        top: 6px;
      }
      .auth-submit {
        height: 48px;
        border-radius: 18px;
      }
      .auth-toggle-copy {
        flex-wrap: wrap;
        gap: 2px 6px;
        text-align: center;
        font-size: 13px;
      }
      .auth-legacy-link {
        width: 100%;
      }
    }
    @media (max-height: 720px) {
      .auth-card {
        height: calc(100vh - 20px);
      }
      .auth-logo {
        margin-bottom: 6px;
      }
      .auth-copy {
        margin-bottom: 8px;
      }
      .auth-copy p {
        margin-top: 4px;
      }
      .auth-form-scroll {
        gap: 8px;
      }
      .auth-form input,
      .auth-form select {
        height: 42px;
      }
      .auth-submit {
        height: 46px;
      }
    }
    #react-root .react-app-shell {
      font-size: 14px;
      font-weight: 400;
      line-height: 1.45;
      color: #10203f;
    }
    #react-root h1 {
      font-size: 28px;
      font-weight: 650;
      line-height: 1.16;
    }
    .dashboard-premium-canvas {
      position: relative;
      max-width: 1580px;
      margin: 0 auto;
      padding: 24px;
      border-radius: 32px;
      background: linear-gradient(180deg, #f8faff 0%, #eef3ff 100%);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.92), 0 30px 80px rgba(15,23,42,0.08);
      display: grid;
      gap: 32px;
      color: #07164f;
      font-family: Inter, Poppins, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    .dashboard-welcome-sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }
    .dashboard-premium-canvas .dashboard-refresh-button {
      position: absolute;
      top: 26px;
      right: 28px;
      min-height: 38px;
      border: 1px solid rgba(148,163,184,0.24);
      border-radius: 14px;
      padding: 0 16px;
      color: #18317f;
      background: rgba(255,255,255,0.72);
      box-shadow: 0 12px 28px rgba(30,64,255,0.10), inset 0 1px 0 rgba(255,255,255,0.94);
      backdrop-filter: blur(16px);
      cursor: pointer;
      transition: transform 180ms ease, box-shadow 180ms ease;
      z-index: 2;
    }
    .dashboard-premium-canvas .dashboard-refresh-button:hover {
      transform: translateY(-3px);
      box-shadow: 0 20px 42px rgba(30,64,255,0.16), inset 0 1px 0 rgba(255,255,255,0.96);
    }
    .dashboard-premium-section {
      position: relative;
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.76);
      border-radius: 30px;
      padding: 24px;
      background: linear-gradient(145deg, rgba(255,255,255,0.82), rgba(239,246,255,0.58));
      box-shadow: 0 22px 58px rgba(30,64,255,0.45), inset 0 1px 0 rgba(255,255,255,0.94);
      backdrop-filter: blur(18px);
      animation: dashboard-section-rise 620ms cubic-bezier(.2,.9,.2,1) both;
    }
    .dashboard-premium-section:nth-of-type(2) { animation-delay: 160ms; }
    .dashboard-premium-section:nth-of-type(3) { animation-delay: 300ms; }
    .dashboard-premium-section-header,
    .dashboard-premium-payment-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 18px;
      margin-bottom: 24px;
      padding-right: 96px;
    }
    .dashboard-premium-section-header h3,
    .dashboard-premium-payment-header h3 {
      margin: 0;
      color: #07164f;
      font-size: 24px;
      line-height: 1.15;
      font-weight: 800;
      letter-spacing: 0;
    }
    .dashboard-premium-payment-header p {
      margin: 8px 0 0;
      color: #2b3d78;
      font-size: 13px;
      font-weight: 500;
    }
    .dashboard-premium-help {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: #1f3a8a;
      font-size: 13px;
      font-weight: 600;
      white-space: nowrap;
    }
    .dashboard-premium-help svg {
      width: 18px;
      height: 18px;
      color: #0ea5e9;
    }
    .dashboard-premium-action-grid,
    .dashboard-premium-stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 24px;
    }
    .dashboard-premium-payment-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 24px;
    }
    .dashboard-premium-action-card,
    .dashboard-premium-payment-card,
    .dashboard-premium-stat-card {
      position: relative;
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.80);
      border-radius: 28px;
      padding: 24px;
      min-height: 182px;
      color: #07164f;
      text-align: left;
      font: inherit;
      cursor: pointer;
      box-shadow: 0 20px 46px rgba(30,64,255,0.10), inset 0 1px 0 rgba(255,255,255,0.94);
      backdrop-filter: blur(18px);
      animation: dashboard-card-rise 640ms cubic-bezier(.2,.9,.2,1) both;
      transition: transform 220ms ease, box-shadow 220ms ease, filter 220ms ease;
    }
    .dashboard-premium-action-card:hover,
    .dashboard-premium-payment-card:hover,
    .dashboard-premium-stat-card:hover {
      transform: translateY(-8px);
      filter: brightness(1.025);
      box-shadow: 0 34px 76px rgba(30,64,255,0.18), inset 0 1px 0 rgba(255,255,255,0.98);
    }
    .dashboard-premium-action-card::before,
    .dashboard-premium-payment-card::before,
    .dashboard-premium-stat-card::before {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: inherit;
      background: radial-gradient(circle at 18% 12%, rgba(255,255,255,0.86), transparent 26%), linear-gradient(145deg, rgba(255,255,255,0.46), transparent 58%);
      pointer-events: none;
    }
    .dashboard-premium-action-card::after,
    .dashboard-premium-payment-card::after,
    .dashboard-premium-stat-card::after {
      content: "";
      position: absolute;
      inset: 0;
      z-index: 0;
      padding: 2px;
      border-radius: inherit;
      background: conic-gradient(from 0deg, transparent 0deg, transparent 78deg, #1d4ed8 118deg, #38bdf8 160deg, transparent 220deg, transparent 360deg);
      opacity: 0;
      pointer-events: none;
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      -webkit-mask-composite: xor;
      mask-composite: exclude;
      transition: opacity 180ms ease;
    }
    .dashboard-premium-action-card:hover::after,
    .dashboard-premium-action-card:focus-visible::after,
    .dashboard-premium-payment-card:hover::after,
    .dashboard-premium-payment-card:focus-visible::after,
    .dashboard-premium-stat-card:hover::after,
    .dashboard-premium-stat-card:focus-visible::after {
      opacity: 1;
      animation: dashboard-rotating-border 1.25s linear infinite;
    }
    .dashboard-premium-action-card.tone-indigo { background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(237,233,254,0.82)); }
    .dashboard-premium-action-card.tone-blue { background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(224,242,254,0.82)); }
    .dashboard-premium-action-card.tone-green { background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(220,252,231,0.78)); }
    .dashboard-premium-action-card.tone-rose { background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(255,228,230,0.82)); }
    .dashboard-premium-action-card.tone-amber { background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(255,237,213,0.82)); }
    .dashboard-premium-action-card.tone-slate { background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(226,232,240,0.82)); }
    .dashboard-premium-action-card .action-icon {
      width: 60px;
      height: 60px;
      margin-bottom: 24px;
    }
    .dashboard-premium-icon {
      position: relative;
      z-index: 1;
      display: grid;
      place-items: center;
      width: 72px;
      height: 72px;
      flex: 0 0 auto;
      border-radius: 24px;
      color: #fff;
      box-shadow: 0 18px 32px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.30);
      transition: transform 220ms ease;
    }
    .dashboard-premium-action-card:hover .dashboard-premium-icon,
    .dashboard-premium-payment-card:hover .dashboard-premium-icon,
    .dashboard-premium-stat-card:hover .dashboard-premium-icon {
      transform: scale(1.07) translateY(-2px);
    }
    .dashboard-lucide-icon {
      width: 31px;
      height: 31px;
    }
    .tone-indigo .dashboard-premium-icon { background: linear-gradient(145deg, #6d5dfc, #3923e6); }
    .tone-blue .dashboard-premium-icon { background: linear-gradient(145deg, #38bdf8, #0876e8); }
    .tone-green .dashboard-premium-icon { background: linear-gradient(145deg, #4ade80, #05a84f); }
    .tone-rose .dashboard-premium-icon { background: linear-gradient(145deg, #fb7185, #e11d48); }
    .tone-amber .dashboard-premium-icon { background: linear-gradient(145deg, #fbbf24, #fb8500); }
    .tone-slate .dashboard-premium-icon { background: linear-gradient(145deg, #64748b, #334155); }
    .tone-purple .dashboard-premium-icon { background: linear-gradient(145deg, #a78bfa, #6d28d9); }
    .tone-cyan .dashboard-premium-icon { background: linear-gradient(145deg, #22d3ee, #0891b2); }
    .tone-orange .dashboard-premium-icon { background: linear-gradient(145deg, #fb923c, #f97316); }
    .tone-pink .dashboard-premium-icon { background: linear-gradient(145deg, #fb7185, #f43f5e); }
    .dashboard-action-copy {
      position: relative;
      z-index: 1;
      display: grid;
      gap: 10px;
      padding-right: 58px;
    }
    .dashboard-action-copy strong {
      color: #07164f;
      font-size: 18px;
      line-height: 1.2;
      font-weight: 800;
    }
    .dashboard-action-copy small {
      color: #24366f;
      font-size: 13px;
      line-height: 1.35;
      font-weight: 500;
    }
    .dashboard-action-arrow {
      position: absolute;
      right: 22px;
      top: 50%;
      z-index: 1;
      width: 52px;
      height: 52px;
      display: grid !important;
      place-items: center;
      border-radius: 50%;
      color: currentColor;
      background: rgba(255,255,255,0.58);
      box-shadow: 0 14px 28px rgba(15,23,42,0.10), inset 0 1px 0 rgba(255,255,255,0.94);
      transform: translateY(-50%);
    }
    .dashboard-action-arrow svg {
      width: 24px;
      height: 24px;
    }
    .dashboard-premium-date-actions {
      display: flex;
      gap: 14px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }
    .dashboard-premium-date-actions button {
      min-height: 52px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      border: 1px solid rgba(148,163,184,0.22);
      border-radius: 22px;
      padding: 0 20px;
      color: #1838b7;
      background: rgba(255,255,255,0.78);
      box-shadow: 0 14px 32px rgba(30,64,255,0.10), inset 0 1px 0 rgba(255,255,255,0.96);
      cursor: pointer;
    }
    .dashboard-premium-date-actions button:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .dashboard-premium-date-actions svg {
      width: 18px;
      height: 18px;
    }
    .dashboard-premium-payment-card {
      min-height: 154px;
      display: grid;
      grid-template-columns: 76px minmax(0, 1fr);
      align-items: center;
      gap: 22px;
      box-shadow: 0 20px 46px rgba(30,64,255,0.10), inset 0 1px 0 rgba(255,255,255,0.94);
      border-radius: 28px;
      padding: 24px;
      border: 1px solid rgba(255,255,255,0.80);
      transition: transform 220ms ease, box-shadow 220ms ease;
    }
    .dashboard-premium-payment-card.tone-green { background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(220,252,231,0.80)); }
    .dashboard-premium-payment-card.tone-purple { background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(237,233,254,0.84)); }
    .dashboard-premium-payment-card.tone-cyan { background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(207,250,254,0.82)); }
    .dashboard-payment-copy {
      position: relative;
      z-index: 1;
      display: grid;
      gap: 9px;
      min-width: 0;
    }
    .dashboard-payment-copy > strong {
      color: #07164f;
      font-size: 17px;
      font-weight: 800;
    }
    .dashboard-payment-amount {
      color: #07164f;
      font-size: clamp(24px, 2.2vw, 31px);
      line-height: 1;
      font-weight: 800;
      white-space: nowrap;
    }
    .dashboard-payment-meta {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      color: #1f3470;
      font-size: 13px;
      font-weight: 600;
    }
    .dashboard-payment-meta b {
      display: inline-flex;
      align-items: center;
      min-height: 27px;
      border-radius: 999px;
      padding: 0 12px;
      font-size: 12px;
      color: #fff;
    }
    .tone-green .dashboard-payment-meta b { background: linear-gradient(145deg, #4ade80, #16a34a); }
    .tone-purple .dashboard-payment-meta b { background: linear-gradient(145deg, #a78bfa, #7c3aed); }
    .tone-cyan .dashboard-payment-meta b { background: linear-gradient(145deg, #22d3ee, #0891b2); }
    .dashboard-mini-bars {
      position: relative;
      z-index: 1;
      height: 76px;
      display: flex;
      align-items: flex-end;
      justify-content: flex-end;
      gap: 9px;
    }
    .dashboard-mini-bars span {
      width: 9px;
      height: var(--bar-height);
      min-height: 18px;
      border-radius: 999px;
      background: currentColor;
      transform-origin: bottom;
      animation: dashboard-bar-grow 760ms ease both;
    }
    .dashboard-mini-bars.tone-green { color: #22c55e; }
    .dashboard-mini-bars.tone-purple { color: #7c3aed; }
    .dashboard-mini-bars.tone-cyan { color: #0891b2; }
    .dashboard-premium-stat-card {
      min-height: 218px;
      display: grid;
      grid-template-rows: auto 1fr auto;
      gap: 12px;
      background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(239,246,255,0.72));
    }
    .dashboard-premium-stat-card.tone-blue { background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(219,234,254,0.82)); }
    .dashboard-premium-stat-card.tone-purple { background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(243,232,255,0.82)); }
    .dashboard-premium-stat-card.tone-green { background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(220,252,231,0.78)); }
    .dashboard-premium-stat-card.tone-orange { background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(255,237,213,0.82)); }
    .dashboard-premium-stat-card.tone-pink { background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(255,228,230,0.84)); }
    .dashboard-premium-stat-card .dashboard-premium-icon {
      width: 58px;
      height: 58px;
      border-radius: 20px;
    }
    .dashboard-live-badge {
      position: absolute;
      top: 22px;
      right: 22px;
      z-index: 1;
      min-height: 30px;
      display: inline-flex;
      align-items: center;
      border: 1px solid rgba(255,255,255,0.72);
      border-radius: 999px;
      padding: 0 12px;
      color: currentColor;
      background: rgba(255,255,255,0.64);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.92), 0 10px 22px rgba(15,23,42,0.06);
      font-size: 12px;
      font-weight: 800;
    }
    .dashboard-premium-stat-card.tone-blue { color: #2563eb; }
    .dashboard-premium-stat-card.tone-purple { color: #7c3aed; }
    .dashboard-premium-stat-card.tone-green { color: #16a34a; }
    .dashboard-premium-stat-card.tone-orange { color: #ea580c; }
    .dashboard-premium-stat-card.tone-pink { color: #e11d48; }
    .dashboard-stat-copy {
      position: relative;
      z-index: 1;
      display: grid;
      gap: 8px;
      color: #07164f;
    }
    .dashboard-stat-label {
      color: #07164f;
      font-size: 15px;
      font-weight: 800;
    }
    .dashboard-stat-copy strong {
      color: #07164f;
      font-size: clamp(25px, 2.3vw, 31px);
      line-height: 1.05;
      font-weight: 800;
      overflow-wrap: anywhere;
    }
    .dashboard-stat-copy small {
      color: #435486;
      font-size: 12px;
      font-weight: 500;
    }
    .dashboard-sparkline {
      position: relative;
      z-index: 1;
      width: 100%;
      height: 58px;
      overflow: visible;
    }
    .dashboard-sparkline polyline {
      stroke: currentColor;
      stroke-width: 4;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-dasharray: 260;
      stroke-dashoffset: 260;
      animation: dashboard-line-draw 980ms ease forwards;
    }
    .dashboard-sparkline path {
      fill: currentColor;
      opacity: 0.13;
    }
    .dashboard-sparkline.tone-blue { color: #2563eb; }
    .dashboard-sparkline.tone-purple { color: #7c3aed; }
    .dashboard-sparkline.tone-green { color: #16a34a; }
    .dashboard-sparkline.tone-orange { color: #ea580c; }
    .dashboard-sparkline.tone-pink { color: #e11d48; }
    @keyframes dashboard-section-rise {
      from { opacity: 0; transform: translateY(20px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes dashboard-card-rise {
      from { opacity: 0; transform: translateY(26px) scale(0.96); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes dashboard-bar-grow {
      from { transform: scaleY(0); opacity: 0.2; }
      to { transform: scaleY(1); opacity: 1; }
    }
    @keyframes dashboard-line-draw {
      to { stroke-dashoffset: 0; }
    }
    @keyframes dashboard-rotating-border {
      to { transform: rotate(360deg); }
    }
    .billing-original-price {
      color: #b45309 !important;
      font-size: 12px;
      font-weight: 800;
    }
    .billing-react-card-modal {
      width: min(980px, calc(100vw - 36px));
      max-height: min(860px, calc(100vh - 36px));
      border: 1px solid rgba(255,255,255,0.78);
      border-radius: 30px;
      padding: 24px;
      background: linear-gradient(145deg, rgba(255,255,255,0.96), rgba(239,246,255,0.90));
      box-shadow: 0 34px 90px rgba(15,23,42,0.26), inset 0 1px 0 rgba(255,255,255,0.96);
      backdrop-filter: blur(22px);
    }
    .billing-modal-hero {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 18px;
      padding: 18px;
      border-radius: 24px;
      background: linear-gradient(145deg, rgba(37,99,235,0.10), rgba(6,182,212,0.08));
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.92);
    }
    .billing-modal-icon,
    .billing-success-icon {
      width: 58px;
      height: 58px;
      display: grid;
      place-items: center;
      flex: 0 0 auto;
      border-radius: 20px;
      color: #fff;
      background: linear-gradient(145deg, #3459ff, #06b6d4);
      box-shadow: 0 18px 34px rgba(30,64,255,0.26), inset 0 1px 0 rgba(255,255,255,0.34);
    }
    .billing-modal-hero h3,
    .billing-success-card h3 {
      margin: 0 0 5px;
      color: var(--billing-ink);
      font-size: 23px;
      font-weight: 900;
    }
    .billing-modal-hero p,
    .billing-success-card p {
      margin: 0;
      color: var(--billing-muted);
      font-weight: 700;
    }
    .billing-print-modal iframe {
      width: 100%;
      border: 1px solid rgba(219,234,254,0.92);
      background: #fff;
      box-shadow: 0 18px 42px rgba(15,23,42,0.08);
    }
    .billing-success-overlay {
      z-index: 10002;
    }
    .billing-success-card {
      width: min(430px, calc(100vw - 36px));
      display: grid;
      justify-items: center;
      gap: 12px;
      text-align: center;
      border: 1px solid rgba(255,255,255,0.80);
      border-radius: 30px;
      padding: 30px;
      background: linear-gradient(145deg, rgba(255,255,255,0.98), rgba(236,253,245,0.92));
      box-shadow: 0 34px 90px rgba(15,23,42,0.24), inset 0 1px 0 rgba(255,255,255,0.98);
      animation: billing-success-pop 300ms ease both;
    }
    .billing-success-icon {
      background: linear-gradient(145deg, #22c55e, #059669);
    }
    @keyframes billing-success-pop {
      from { opacity: 0; transform: translateY(16px) scale(0.94); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .react-fullscreen-modal {
      position: fixed !important;
      inset: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      min-width: 100vw !important;
      min-height: 100vh !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      padding: 28px !important;
      background: rgba(5,15,55,0.48) !important;
      -webkit-backdrop-filter: blur(18px) saturate(1.08) !important;
      backdrop-filter: blur(18px) saturate(1.08) !important;
      overflow: hidden !important;
      z-index: 2147483000 !important;
    }
    .react-fullscreen-modal .modal-content,
    .react-card-modal,
    .billing-react-card-modal,
    .analysis-chart-modal,
    .analysis-export-preview-modal,
    .inventory-category-modal,
    .inventory-edit-modal,
    .billing-referral-modal,
    .dashboard-stat-modal {
      max-height: calc(100vh - 56px) !important;
      overflow: auto !important;
      overscroll-behavior: contain !important;
      border: 1px solid rgba(255,255,255,0.80) !important;
      border-radius: 30px !important;
      background: linear-gradient(145deg, rgba(255,255,255,0.98), rgba(239,246,255,0.94)) !important;
      box-shadow: 0 38px 100px rgba(15,23,42,0.30), inset 0 1px 0 rgba(255,255,255,0.98) !important;
    }
    .dashboard-stat-modal {
      width: min(1040px, calc(100vw - 56px)) !important;
    }
    .inventory-category-modal {
      width: min(1120px, calc(100vw - 56px)) !important;
      max-height: 90vh !important;
      overflow: hidden !important;
      display: flex !important;
      flex-direction: column !important;
    }
    .inventory-category-modal .inventory-modal-header {
      position: sticky !important;
      top: 0 !important;
      z-index: 10 !important;
      flex: 0 0 auto !important;
    }
    .inventory-category-modal-body {
      flex: 1 1 auto !important;
      min-height: 0 !important;
      overflow-y: auto !important;
      overscroll-behavior: contain !important;
      padding-right: 4px !important;
    }
    .inventory-category-grid {
      grid-template-columns: minmax(0, 1fr) minmax(280px, 360px) !important;
      max-height: none !important;
      overflow: visible !important;
    }
    .inventory-category-grid > table,
    .inventory-category-grid .inventory-table {
      display: block;
      min-width: 0;
      overflow: auto;
    }
    .inventory-category-grid thead,
    .inventory-category-grid tbody,
    .inventory-category-grid tr {
      width: 100%;
    }
    .inventory-category-editor {
      max-height: calc(100vh - 290px);
      overflow: auto;
    }
    .billing-referral-modal {
      width: min(620px, calc(100vw - 56px)) !important;
    }
    .billing-category-back {
      min-height: 52px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 9px;
      border: 1px solid rgba(37,99,235,0.18);
      border-radius: 18px;
      padding: 0 16px;
      color: #1d4ed8;
      background: rgba(255,255,255,0.88);
      box-shadow: 0 12px 26px rgba(37,99,235,0.10), inset 0 1px 0 rgba(255,255,255,0.96);
      font-weight: 900;
      cursor: pointer;
      transition: transform 180ms ease, box-shadow 180ms ease;
    }
    .billing-category-back:hover {
      transform: translateY(-2px);
      box-shadow: 0 18px 34px rgba(37,99,235,0.16), inset 0 1px 0 rgba(255,255,255,0.98);
    }
    .vip-override-field {
      display: grid;
      gap: 5px;
      color: #92400e !important;
      font-size: 11px;
      font-weight: 900;
      white-space: nowrap;
    }
    .vip-override-field span {
      color: #92400e !important;
      font-size: 11px;
      font-weight: 900;
    }
    .billing-selected-price .vip-override-input {
      width: 132px;
      min-height: 38px;
      border: 1px solid rgba(245,158,11,0.42) !important;
      border-radius: 13px;
      padding: 0 11px;
      color: #07164f;
      background: #fff !important;
      font-weight: 900;
    }
    .analysis-chart-card {
      isolation: isolate;
      background: radial-gradient(circle at 90% 12%, rgba(255,255,255,0.26), transparent 34%), linear-gradient(135deg, #1d4ed8, #0891b2) !important;
      transition: transform 240ms ease, box-shadow 240ms ease, filter 240ms ease;
    }
    .analysis-chart-card:nth-child(2n) {
      background: radial-gradient(circle at 90% 12%, rgba(255,255,255,0.25), transparent 34%), linear-gradient(135deg, #6d28d9, #2563eb) !important;
    }
    .analysis-chart-card:nth-child(3n) {
      background: radial-gradient(circle at 90% 12%, rgba(255,255,255,0.25), transparent 34%), linear-gradient(135deg, #047857, #0891b2) !important;
    }
    .analysis-chart-card:hover,
    .analysis-chart-card:focus {
      transform: translateY(-8px) scale(1.012);
      filter: saturate(1.08) brightness(1.03);
      box-shadow: 0 38px 86px rgba(15,23,42,0.26), inset 0 1px 0 rgba(255,255,255,0.34);
      outline: none;
    }
    .analysis-chart-card:hover .analysis-chart-svg polyline,
    .analysis-chart-card:focus .analysis-chart-svg polyline {
      animation: chart-draw 850ms ease forwards, analysis-line-pulse 1.4s ease-in-out infinite 850ms;
    }
    .analysis-chart-card:hover .analysis-bar-fill,
    .analysis-chart-card:focus .analysis-bar-fill {
      animation: bar-grow 700ms ease both, analysis-bar-pulse 1.5s ease-in-out infinite 700ms;
    }
    .analysis-chart-card:hover .analysis-pie,
    .analysis-chart-card:focus .analysis-pie {
      animation: pie-pop 520ms ease both, analysis-pie-spin 7s linear infinite 520ms;
    }
    .analysis-chart-modal {
      width: min(980px, calc(100vw - 56px)) !important;
      color: #07164f !important;
    }
    .analysis-chart-modal .analysis-modal-chart-preview {
      margin: 4px 0 18px;
      padding: 18px;
      border-radius: 24px;
      background: linear-gradient(145deg, rgba(239,246,255,0.92), rgba(236,253,245,0.72));
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.96), 0 14px 32px rgba(15,23,42,0.07);
    }
    .analysis-chart-modal .chart-insight-grid > div {
      background: linear-gradient(145deg, #ffffff, #eff6ff) !important;
      color: #07164f !important;
    }
    .analysis-chart-modal .chart-insight-grid span,
    .analysis-chart-modal .analysis-legend span {
      color: #334155 !important;
      font-weight: 800;
    }
    .analysis-chart-modal .chart-insight-grid strong {
      color: #0f2e90 !important;
      font-weight: 950 !important;
      font-size: 17px;
    }
    .analysis-chart-modal p {
      color: #334155 !important;
      font-weight: 700;
    }
    .analysis-export-preview-modal {
      width: min(1040px, calc(100vw - 56px)) !important;
    }
    .analysis-export-preview-modal iframe {
      min-height: 520px;
      border-radius: 20px;
      border: 1px solid rgba(219,234,254,0.92);
      background: #fff;
    }
    .analysis-export-preview-text {
      max-height: min(560px, calc(100vh - 260px));
      margin: 0;
      overflow: auto;
      border: 1px solid rgba(219,234,254,0.92);
      border-radius: 20px;
      padding: 18px;
      color: #0f172a;
      background: #f8fafc;
      font-size: 12px;
      line-height: 1.55;
      white-space: pre-wrap;
    }
    @keyframes analysis-line-pulse {
      0%, 100% { stroke-width: 5; filter: drop-shadow(0 0 0 rgba(255,255,255,0)); }
      50% { stroke-width: 7; filter: drop-shadow(0 0 8px rgba(255,255,255,0.42)); }
    }
    .analysis-report-modal {
      width: min(1120px, calc(100vw - 56px)) !important;
      color: #0f172a !important;
    }
    .analysis-report-fullscreen {
      width: min(1360px, calc(100vw - 32px)) !important;
      max-height: calc(100vh - 32px) !important;
    }
    .analysis-reporting-panel .module-header-row {
      align-items: flex-start;
      margin-bottom: 16px;
    }
    .analysis-report-badge {
      display: inline-flex;
      align-items: center;
      min-height: 34px;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid rgba(37,99,235,0.18);
      background: #eff6ff;
      color: #1d4ed8;
      font-size: 12px;
      font-weight: 850;
      white-space: nowrap;
    }
    .analysis-report-entry { min-height: 340px; }
    .analysis-report-filters,
    .analysis-report-toolbar {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      align-items: end;
      margin: 14px 0 16px;
    }
    .analysis-report-toolbar {
      grid-template-columns: minmax(220px, 1fr) minmax(320px, 1.2fr);
    }
    .analysis-report-filters label,
    .analysis-report-toolbar label {
      display: flex;
      flex-direction: column;
      gap: 6px;
      color: #475569;
      font-size: 13px;
      font-weight: 800;
    }
    .analysis-report-filters select,
    .analysis-report-toolbar input,
    .analysis-report-toolbar select {
      min-height: 42px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 9px 10px;
      background: #ffffff;
      color: #0f172a;
      font: inherit;
    }
    .analysis-report-kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 12px;
      margin: 10px 0 16px;
    }
    .analysis-report-kpi-grid .module-stat-card { margin-bottom: 0; }
    .analysis-report-modal .responsive-table-container {
      width: 100%;
      max-width: 100%;
      overflow-x: auto;
      border: 1px solid #dbe4ef;
      border-radius: 8px;
      background: #ffffff;
    }
    .analysis-report-modal .module-table {
      min-width: 920px;
      margin: 0;
    }
    .analysis-report-modal .responsive-table-container.has-sticky-first-column .module-table :is(th:first-child, td:first-child) {
      position: sticky;
      left: 0;
      z-index: 2;
      background: #ffffff;
      box-shadow: 1px 0 0 #dbe4ef;
    }
    .analysis-report-modal .responsive-table-container.has-sticky-first-column .module-table th:first-child {
      z-index: 4;
      background: #eff6ff;
    }
    .analysis-report-table th,
    .analysis-report-table td { white-space: nowrap; }
    .analysis-report-number { text-align: right !important; font-variant-numeric: tabular-nums; }
    .analysis-report-pagination,
    .analysis-report-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      margin-top: 14px;
    }
    .analysis-report-pagination > div,
    .analysis-report-actions { justify-content: flex-end; }
    .analysis-report-pagination span {
      color: #475569;
      font-size: 13px;
      font-weight: 800;
    }
    @media (max-width: 760px) {
      .analysis-report-modal,
      .analysis-report-fullscreen {
        width: calc(100vw - 18px) !important;
        max-height: calc(100vh - 18px) !important;
      }
      .analysis-report-toolbar { grid-template-columns: 1fr; }
      .analysis-report-actions .react-primary-button,
      .analysis-report-actions .react-secondary-button { width: 100%; }
    }
    @keyframes analysis-bar-pulse {
      0%, 100% { filter: brightness(1); }
      50% { filter: brightness(1.22); }
    }
    @keyframes analysis-pie-spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @media (max-width: 980px) {
      .dashboard-premium-section-header,
      .dashboard-premium-payment-header {
        flex-direction: column;
        padding-right: 0;
      }
      .dashboard-premium-canvas .dashboard-refresh-button {
        position: static;
        justify-self: end;
      }
      .dashboard-premium-payment-card {
        grid-template-columns: 72px minmax(0, 1fr);
      }
    }
    @media (max-width: 640px) {
      .dashboard-premium-canvas,
      .dashboard-premium-section {
        padding: 16px;
        border-radius: 24px;
      }
      .dashboard-premium-action-grid,
      .dashboard-premium-payment-grid,
      .dashboard-premium-stats-grid {
        grid-template-columns: 1fr;
        gap: 16px;
      }
      .dashboard-premium-action-card,
      .dashboard-premium-payment-card,
      .dashboard-premium-stat-card {
        min-height: auto;
        padding: 18px;
      }
      .dashboard-payment-amount,
      .dashboard-stat-copy strong {
        white-space: normal;
      }
    }
    #react-root h2 {
      font-size: 24px;
      font-weight: 650;
      line-height: 1.2;
    }
    #react-root h3 {
      font-size: 18px;
      font-weight: 600;
      line-height: 1.25;
    }
    #react-root h4 {
      font-size: 15px;
      font-weight: 600;
      line-height: 1.3;
    }
    #react-root p,
    #react-root label,
    #react-root input,
    #react-root select,
    #react-root textarea,
    #react-root td,
    #react-root li {
      font-size: 14px;
      font-weight: 400;
    }
    #react-root button {
      font-size: 14px;
      font-weight: 600;
    }
    #react-root strong,
    #react-root th {
      font-weight: 600;
    }
    #react-root small,
    #react-root .module-muted,
    #react-root .dashboard-help-text,
    #react-root .records-stat-subtext,
    #react-root .inventory-stat-subtext,
    #react-root .module-stat-subtext {
      font-size: 12px;
      font-weight: 400;
    }
    #react-root .dashboard-premium-section-header h3,
    #react-root .dashboard-premium-payment-header h3 {
      font-size: 24px;
      font-weight: 800;
    }
    #react-root .dashboard-action-copy strong,
    #react-root .dashboard-payment-copy > strong,
    #react-root .dashboard-stat-label,
    #react-root .dashboard-live-badge {
      font-weight: 800;
    }
    #react-root .dashboard-payment-amount,
    #react-root .dashboard-stat-copy strong {
      font-weight: 800;
    }
    #react-root .dashboard-action-copy small,
    #react-root .dashboard-stat-copy small,
    #react-root .dashboard-premium-payment-header p {
      font-weight: 500;
    }
    #react-root .billing-original-price {
      font-size: 12px;
      font-weight: 800;
    }
    html,
    body,
    #react-root {
      max-width: 100%;
      overflow-x: hidden;
    }
    #react-root * {
      box-sizing: border-box;
      min-width: 0;
    }
    .react-app-shell {
      min-width: 0;
      overflow-x: hidden;
    }
    .react-shell-workspace,
    .react-shell-main,
    .react-module,
    .react-dashboard,
    .react-records,
    .react-inventory {
      width: 100%;
      max-width: 100%;
      min-width: 0;
    }
    .react-shell-main {
      padding: clamp(16px, 2.1vw, 28px);
    }
    .react-window-sensor {
      position: fixed !important;
      top: 0 !important;
      left: 0 !important;
      right: 0 !important;
      z-index: 14001 !important;
      height: 8px !important;
      pointer-events: auto !important;
      background: transparent !important;
    }
    .react-window-titlebar {
      position: fixed !important;
      top: 0 !important;
      left: 0 !important;
      right: 0 !important;
      z-index: 14000 !important;
      height: 42px !important;
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      color: #0f255f !important;
      background: rgba(255,255,255,0.86) !important;
      border-bottom: 1px solid rgba(191,219,254,0.76) !important;
      box-shadow: 0 18px 48px rgba(15,51,155,0.16), inset 0 1px 0 rgba(255,255,255,0.9) !important;
      backdrop-filter: blur(18px) saturate(1.12) !important;
      -webkit-backdrop-filter: blur(18px) saturate(1.12) !important;
      transform: translateY(-110%) !important;
      opacity: 0 !important;
      -webkit-app-region: no-drag !important;
      pointer-events: none !important;
      user-select: none !important;
      transition: transform 220ms ease, opacity 180ms ease !important;
    }
    .react-window-titlebar.visible {
      transform: translateY(0) !important;
      opacity: 1 !important;
      pointer-events: auto !important;
    }
    .react-window-drag-region {
      flex: 1 1 auto !important;
      align-self: stretch !important;
      display: flex !important;
      align-items: center !important;
      padding: 0 14px !important;
      -webkit-app-region: drag !important;
      min-width: 0 !important;
    }
    .react-window-title {
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      white-space: nowrap !important;
      font-size: 12px !important;
      font-weight: 850 !important;
      color: #0f255f !important;
    }
    .react-window-controls {
      flex: 0 0 auto !important;
      height: 100% !important;
      display: flex !important;
      align-items: stretch !important;
      -webkit-app-region: no-drag !important;
    }
    .react-window-controls button {
      width: 46px !important;
      height: 42px !important;
      display: grid !important;
      place-items: center !important;
      border: 0 !important;
      border-left: 1px solid rgba(191,219,254,0.58) !important;
      border-radius: 0 !important;
      color: #0f255f !important;
      background: transparent !important;
      font: inherit !important;
      font-size: 13px !important;
      font-weight: 900 !important;
      cursor: pointer !important;
    }
    .react-window-controls button:hover {
      color: #1d4ed8 !important;
      background: rgba(219,234,254,0.92) !important;
      transform: none !important;
      box-shadow: none !important;
    }
    .react-window-controls button.close:hover {
      color: #ffffff !important;
      background: #dc2626 !important;
    }
    #react-root .react-app-shell {
      height: 100vh !important;
      min-height: 100vh !important;
      padding: 16px !important;
      box-sizing: border-box !important;
    }
    #react-root .react-shell-sidebar,
    #react-root .react-shell-workspace {
      height: calc(100vh - 68px) !important;
    }
    .auth-media-text-mask {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 3;
      height: 34%;
      pointer-events: none;
      background: linear-gradient(180deg, rgba(13,42,158,0), rgba(6,23,103,0.86) 46%, rgba(7,31,137,0.96));
      -webkit-backdrop-filter: blur(7px) saturate(1.08);
      backdrop-filter: blur(7px) saturate(1.08);
    }
    .dashboard-premium-canvas .dashboard-refresh-button {
      border-color: rgba(37,99,235,0.55) !important;
      color: #ffffff !important;
      background: linear-gradient(145deg, #2f68ff, #1d4ed8) !important;
      box-shadow: 0 16px 34px rgba(37,99,235,0.26), inset 0 1px 0 rgba(255,255,255,0.36) !important;
    }
    .dashboard-premium-canvas .dashboard-refresh-button:hover {
      color: #ffffff !important;
      box-shadow: 0 22px 46px rgba(37,99,235,0.34), inset 0 1px 0 rgba(255,255,255,0.42) !important;
    }
    .dashboard-premium-action-card::after,
    .dashboard-premium-payment-card::after,
    .dashboard-premium-stat-card::after {
      inset: -2px !important;
      z-index: 3 !important;
      padding: 3px !important;
      background: conic-gradient(from 0deg, transparent 0deg, transparent 76deg, #2563eb 116deg, #38bdf8 164deg, transparent 222deg, transparent 360deg) !important;
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0) !important;
      -webkit-mask-composite: xor !important;
      mask-composite: exclude !important;
    }
    .dashboard-premium-action-card > *,
    .dashboard-premium-payment-card > *,
    .dashboard-premium-stat-card > * {
      position: relative;
      z-index: 4;
    }
    .module-table,
    .dashboard-table,
    .inventory-table {
      min-width: 760px;
    }
    .dashboard-modal-table-wrap,
    .inventory-table-wrapper,
    .expense-table-wrap,
    .module-panel:has(.module-table),
    .dashboard-panel:has(.dashboard-table) {
      overflow-x: auto;
      max-width: 100%;
    }
    .module-table th,
    .dashboard-table th,
    .inventory-table th,
    .expense-table th {
      position: sticky;
      top: 0;
      z-index: 2;
    }
    .react-expenses {
      display: grid;
      gap: 24px;
      color: #07164f;
    }
    .expenses-hero,
    .expense-panel,
    .expense-summary-card {
      border: 1px solid rgba(255,255,255,0.78);
      background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(239,246,255,0.76));
      box-shadow: 0 24px 64px rgba(30,64,255,0.12), inset 0 1px 0 rgba(255,255,255,0.96);
      -webkit-backdrop-filter: blur(18px);
      backdrop-filter: blur(18px);
    }
    .expenses-hero {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 18px;
      flex-wrap: wrap;
      border-radius: 30px;
      padding: clamp(22px, 2.4vw, 32px);
      animation: page-assemble 420ms ease both;
    }
    .expenses-hero h2 {
      margin: 0 0 8px;
      font-size: clamp(24px, 2.4vw, 34px);
      font-weight: 900;
    }
    .expenses-hero p,
    .expense-section-header p,
    .expense-summary-card small,
    .expense-timeline-item small {
      margin: 0;
      color: #5B7DFF;
      font-weight: 600;
    }
    .expenses-action-island {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
      flex-wrap: wrap;
      max-width: 100%;
      border: 1px solid rgba(219,234,254,0.9);
      border-radius: 24px;
      padding: 10px;
      background: rgba(255,255,255,0.72);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.96), 0 14px 30px rgba(37,99,235,0.08);
    }
    .expenses-action-island label {
      display: flex;
      align-items: center;
      gap: 8px;
      color: #1e3a8a;
      font-weight: 800;
    }
    .expenses-action-island input,
    .expense-form-grid input,
    .expense-form-grid select,
    .expense-form-grid textarea {
      min-height: 44px;
      border: 1px solid rgba(147,197,253,0.54);
      border-radius: 16px;
      padding: 0 13px;
      color: #07164f;
      background: rgba(255,255,255,0.9);
      font: inherit;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.92);
    }
    .expense-form-grid textarea {
      min-height: 104px;
      padding: 12px 13px;
      resize: vertical;
    }
    .expense-summary-grid,
    .expense-chart-grid,
    .expense-profit-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 18px;
    }
    .expense-summary-card {
      position: relative;
      display: grid;
      gap: 8px;
      min-height: 160px;
      border-radius: 28px;
      padding: 22px;
      overflow: hidden;
      animation: component-assemble 520ms ease both;
    }
    .expense-summary-card::before {
      content: "";
      position: absolute;
      inset: auto -15% -40% auto;
      width: 180px;
      height: 180px;
      border-radius: 50%;
      background: rgba(37,99,235,0.10);
    }
    .expense-summary-card strong {
      font-size: 29px;
      font-weight: 950;
      color: #2563EB;
      overflow-wrap: anywhere;
      line-height: 1.12;
    }
    .expense-summary-card > span:not(.expense-summary-kicker) {
      color: #5B7DFF;
      font-weight: 750;
      font-size: 13px;
    }
    .expense-summary-kicker {
      width: max-content;
      border-radius: 999px;
      padding: 4px 10px;
      color: #1d4ed8;
      background: rgba(219,234,254,0.78);
      font-size: 12px;
      font-weight: 900;
    }
    .expense-panel {
      border-radius: 30px;
      padding: clamp(20px, 2.2vw, 28px);
      overflow: hidden;
      animation: component-assemble 520ms ease both;
    }
    .expense-section-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
      margin-bottom: 18px;
    }
    .expense-section-header h3 {
      margin: 0 0 6px;
      color: #07164f;
      font-size: 22px;
      font-weight: 900;
    }
    .expense-section-header > strong {
      color: #1d4ed8;
      font-size: 20px;
      font-weight: 900;
    }
    .expense-timeline-list {
      display: grid;
      gap: 12px;
      max-height: min(420px, 48vh);
      overflow: auto;
      padding-right: 4px;
    }
    .expense-timeline-item {
      display: grid;
      grid-template-columns: 16px minmax(0, 1fr) auto;
      gap: 12px;
      align-items: center;
      border: 1px solid rgba(219,234,254,0.9);
      border-radius: 20px;
      padding: 14px;
      background: rgba(255,255,255,0.74);
      animation: component-assemble 420ms ease both;
    }
    .expense-dot {
      width: 12px;
      height: 12px;
      border-radius: 999px;
      background: #2563eb;
      box-shadow: 0 0 0 6px rgba(37,99,235,0.12);
    }
    .expense-timeline-item b,
    .expense-total-row strong {
      color: #0f2f8f;
      font-weight: 900;
      white-space: nowrap;
    }
    .expense-total-row {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid rgba(147,197,253,0.34);
      font-weight: 900;
    }
    .expense-form-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 14px;
      align-items: end;
    }
    .expense-form-grid.compact {
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
    }
    .expense-form-grid label {
      display: grid;
      gap: 7px;
      color: #334155;
      font-weight: 800;
    }
    .expense-note-field {
      grid-column: 1 / -1;
    }
    .expense-table-wrap {
      overflow: auto;
    }
    .expense-table {
      margin-top: 0 !important;
    }
    .expense-row-actions {
      flex-wrap: nowrap !important;
    }
    .expense-modal-card {
      width: min(740px, calc(100vw - 40px)) !important;
      max-height: calc(100vh - 40px) !important;
      border-radius: 30px !important;
      padding: 24px !important;
      background: linear-gradient(145deg, rgba(255,255,255,0.98), rgba(239,246,255,0.94)) !important;
      overflow: auto !important;
    }
    .expense-modal-card .expense-form-grid {
      width: 100%;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr));
    }
    .expense-modal-card .expense-form-grid label,
    .expense-modal-card .expense-form-grid input,
    .expense-modal-card .expense-form-grid select,
    .expense-modal-card .expense-form-grid textarea {
      width: 100%;
      max-width: 100%;
    }
    .expense-modal-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      margin: -4px -4px 18px;
      border-radius: 24px;
      padding: 18px;
      color: #ffffff;
      background: linear-gradient(145deg, #2563eb, #0891b2);
    }
    .expense-modal-header h3,
    .expense-modal-header p {
      margin: 0;
      color: #ffffff !important;
    }
    .expense-modal-header p {
      margin-top: 5px;
      opacity: 0.86;
    }
    .expense-save-button {
      color: #ffffff !important;
      background: linear-gradient(145deg, #2563eb, #1d4ed8) !important;
    }
    .expense-export-preview iframe {
      width: 100%;
      min-height: 520px;
      border: 1px solid rgba(219,234,254,0.92);
      border-radius: 18px;
      background: #fff;
    }
    .expense-export-preview pre {
      max-height: min(560px, calc(100vh - 240px));
      overflow: auto;
      border: 1px solid rgba(219,234,254,0.92);
      border-radius: 18px;
      padding: 16px;
      background: #f8fafc;
      white-space: pre-wrap;
    }
    .expense-chart-card,
    .expense-profit-grid > div {
      border: 1px solid rgba(219,234,254,0.88);
      border-radius: 22px;
      padding: 18px;
      background: rgba(255,255,255,0.74);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.94);
      animation: component-assemble 520ms ease both;
    }
    .expense-chart-card h4 {
      margin: 0 0 12px;
      color: #2563EB;
      font-weight: 950;
      font-size: 15px;
    }
    .expense-mini-bars {
      display: grid;
      gap: 10px;
    }
    .expense-mini-bars > div {
      display: grid;
      gap: 5px;
    }
    .expense-mini-bars span,
    .expense-chart-legend,
    .expense-profit-grid span {
      color: #475569;
      font-size: 12px;
      font-weight: 800;
    }
    .expense-mini-bars i {
      display: block;
      height: 11px;
      border-radius: 999px;
      background: linear-gradient(90deg, #2563eb, #38bdf8);
      transform-origin: left;
      animation: bar-grow 760ms ease both;
    }
    .expense-pie {
      width: 146px;
      height: 146px;
      border-radius: 50%;
      margin: 6px auto 14px;
      background: conic-gradient(#2563eb, #38bdf8, #22c55e, #a855f7, #2563eb);
      box-shadow: inset 0 0 0 22px rgba(255,255,255,0.82), 0 18px 36px rgba(37,99,235,0.14);
      animation: pie-pop 620ms ease both;
    }
    .expense-chart-legend {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .expense-profit-grid strong {
      display: block;
      margin-top: 6px;
      color: #0f2f8f;
      font-size: 20px;
      font-weight: 900;
    }
    .calculator-panel-layout {
      display: grid;
      grid-template-columns: minmax(260px, 1fr) minmax(320px, 0.95fr);
      gap: 18px;
      align-items: start;
      min-height: 0;
    }
    .shell-floating-panel.wide:has(.calculator-panel-layout) {
      width: min(980px, calc(100vw - 40px)) !important;
      max-height: min(820px, calc(100vh - 48px)) !important;
    }
    .calculator-search-card,
    .calculator-selected-card {
      min-width: 0;
      border: 1px solid rgba(219,234,254,0.92);
      border-radius: 24px;
      padding: 16px;
      background: rgba(255,255,255,0.72);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.96), 0 14px 30px rgba(37,99,235,0.08);
    }
    .calculator-selected-card {
      position: sticky;
      top: 0;
      display: grid;
      gap: 12px;
      max-height: min(640px, calc(100vh - 190px));
      overflow: hidden;
    }
    .calculator-selected-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }
    .calculator-selected-head strong {
      display: block;
      color: #07164f !important;
      font-size: 17px;
      font-weight: 900;
    }
    .calculator-selected-head span,
    .calculator-selected-copy small,
    .calculator-vip-field span {
      color: #64748b !important;
      font-size: 12px;
      font-weight: 800;
    }
    .calculator-selected-head button {
      border: 0;
      border-radius: 12px;
      padding: 8px 10px;
      color: #1d4ed8;
      background: #eff6ff;
      cursor: pointer;
      font-weight: 900;
    }
    .calculator-selected-head button:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .calculator-selected-tests {
      max-height: min(440px, calc(100vh - 330px));
      overflow: auto;
      padding-right: 4px;
    }
    .calculator-selected-row {
      display: grid !important;
      grid-template-columns: minmax(0, 1fr) 110px auto auto;
      align-items: end !important;
      gap: 10px !important;
    }
    .calculator-selected-copy {
      display: grid;
      gap: 4px;
    }
    .calculator-selected-copy span {
      color: #07164f !important;
      font-weight: 900;
      overflow-wrap: anywhere;
    }
    .calculator-vip-field {
      display: grid;
      gap: 4px;
    }
    .calculator-vip-field input {
      width: 100%;
      min-height: 38px;
      border: 1px solid rgba(147,197,253,0.62);
      border-radius: 12px;
      padding: 0 9px;
      color: #07164f;
      background: #fff;
      font-weight: 900;
    }
    .calculator-selected-row > strong {
      color: #0f2f8f !important;
      font-weight: 900;
      white-space: nowrap;
    }
    .calculator-total-row {
      margin-top: 0 !important;
    }
    .export-action-bar {
      align-items: center !important;
      flex-wrap: wrap !important;
    }
    .export-date-field {
      min-height: 42px;
      display: inline-flex !important;
      align-items: center;
      gap: 8px;
      border: 1px solid rgba(219,234,254,0.92);
      border-radius: 16px;
      padding: 6px 10px;
      color: #1e3a8a !important;
      background: rgba(255,255,255,0.82);
      font-size: 12px !important;
      font-weight: 900 !important;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.96);
    }
    .export-date-field input {
      min-height: 34px;
      border: 1px solid rgba(147,197,253,0.52);
      border-radius: 12px;
      padding: 0 8px;
      background: #fff;
      color: #07164f;
      font: inherit;
    }
    .export-preview-modal {
      width: min(1040px, calc(100vw - 48px)) !important;
    }
    .export-preview-modal iframe {
      width: 100%;
      min-height: min(560px, calc(100vh - 260px));
      border: 1px solid rgba(219,234,254,0.92);
      border-radius: 18px;
      background: #fff;
    }
    .export-preview-text {
      max-height: min(560px, calc(100vh - 260px));
      overflow: auto;
      border: 1px solid rgba(219,234,254,0.92);
      border-radius: 18px;
      padding: 16px;
      background: #f8fafc;
      color: #0f172a;
      white-space: pre-wrap;
    }
    .billing-duplicate-modal {
      width: min(780px, calc(100vw - 48px)) !important;
    }
    .billing-duplicate-hero {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 18px;
      border-radius: 24px;
      padding: 18px;
      color: #7f1d1d;
      background: linear-gradient(145deg, #fff7ed, #fee2e2);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.96);
    }
    .billing-duplicate-icon {
      width: 56px;
      height: 56px;
      display: grid;
      place-items: center;
      flex: 0 0 auto;
      border-radius: 18px;
      color: #ffffff;
      background: linear-gradient(145deg, #ef4444, #b91c1c);
      font-size: 30px;
      font-weight: 950;
      box-shadow: 0 18px 34px rgba(239,68,68,0.24), inset 0 1px 0 rgba(255,255,255,0.30);
    }
    .billing-duplicate-hero h3 {
      margin: 0 0 5px;
      color: #7f1d1d !important;
      font-size: 24px;
      font-weight: 950;
    }
    .billing-duplicate-hero p,
    .billing-duplicate-note {
      margin: 0;
      color: #991b1b !important;
      font-weight: 800;
    }
    .billing-duplicate-list {
      display: grid;
      gap: 10px;
      max-height: min(360px, calc(100vh - 380px));
      overflow: auto;
      margin-bottom: 14px;
    }
    .billing-duplicate-list article {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      border: 1px solid rgba(252,165,165,0.64);
      border-radius: 18px;
      padding: 14px;
      background: rgba(255,255,255,0.82);
    }
    .billing-duplicate-list strong {
      display: block;
      color: #111827 !important;
      font-weight: 900;
    }
    .billing-duplicate-list span,
    .billing-duplicate-list small {
      display: block;
      color: #64748b !important;
      font-size: 12px;
      font-weight: 700;
    }
    .billing-duplicate-list b {
      display: block;
      color: #b91c1c !important;
      text-align: right;
      font-weight: 900;
    }
    .billing-duplicate-note {
      border: 1px solid rgba(253,186,116,0.72);
      border-radius: 16px;
      padding: 12px 14px;
      background: #fff7ed;
      margin-bottom: 16px;
    }
    @media (max-width: 780px) {
      .calculator-panel-layout {
        grid-template-columns: 1fr;
      }
      .calculator-selected-card {
        position: static;
      }
      .calculator-selected-row {
        grid-template-columns: 1fr;
        align-items: stretch !important;
      }
      .calculator-selected-row > strong {
        white-space: normal;
      }
      .billing-duplicate-list article,
      .billing-duplicate-hero {
        align-items: flex-start;
        flex-direction: column;
      }
      .billing-duplicate-list b {
        text-align: left;
      }
    }
    @media (max-width: 1180px) {
      .react-shell-sidebar {
        width: 230px;
      }
      .dashboard-premium-action-grid,
      .dashboard-premium-stats-grid,
      .expense-summary-grid {
        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      }
      .billing-option-grid.four {
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      }
    }
    @media (max-width: 900px) {
      .react-app-shell {
        display: block;
      }
      .react-shell-sidebar {
        position: relative;
        width: 100%;
        height: auto;
        max-height: 40vh;
      }
      .react-shell-header,
      .dashboard-title-row,
      .module-title-row,
      .records-title-row,
      .inventory-title-row,
      .expenses-hero {
        align-items: stretch;
      }
      .react-shell-header,
      .expenses-hero {
        flex-direction: column;
      }
      .header-search-wrap,
      .expenses-action-island {
        width: 100%;
      }
      .analysis-chart-grid,
      .expense-chart-grid {
        grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)) !important;
      }
    }
    @media (max-width: 680px) {
      .react-shell-main {
        padding: 12px;
      }
      .dashboard-premium-action-grid,
      .dashboard-premium-payment-grid,
      .dashboard-premium-stats-grid,
      .records-stat-grid,
      .inventory-stat-grid,
      .module-stat-grid,
      .expense-summary-grid,
      .expense-chart-grid,
      .expense-profit-grid {
        grid-template-columns: 1fr !important;
      }
      .expense-timeline-item {
        grid-template-columns: 16px minmax(0, 1fr);
      }
      .expense-timeline-item b {
        grid-column: 2;
      }
      .expense-row-actions {
        flex-wrap: wrap !important;
      }
      .modal-overlay,
      .react-fullscreen-modal {
        padding: 12px !important;
      }
      .modal-content,
      .expense-modal-card {
        width: calc(100vw - 24px) !important;
        max-width: calc(100vw - 24px) !important;
        max-height: calc(100vh - 24px) !important;
      }
    }

    #react-root .dashboard-premium-section,
    #react-root .dashboard-premium-action-card,
    #react-root .dashboard-premium-payment-card,
    #react-root .dashboard-premium-stat-card,
    #react-root .module-panel,
    #react-root .dashboard-panel,
    #react-root .records-card,
    #react-root .records-stat-card,
    #react-root .inventory-stat-card,
    #react-root .inventory-panel,
    #react-root .module-stat-card,
    #react-root .expense-panel,
    #react-root .expense-summary-card,
    #react-root .expense-chart-card,
    #react-root .analysis-chart-card,
    #react-root .draft-card,
    #react-root .settings-card,
    #react-root .audit-panel,
    #react-root .modal-content {
      box-shadow: 0 22px 54px rgba(30,64,175,0.13), 0 2px 8px rgba(15,23,42,0.06), inset 0 1px 0 rgba(255,255,255,0.86) !important;
    }

    .dashboard-premium-action-card,
    .dashboard-premium-payment-card,
    .dashboard-premium-stat-card {
      isolation: isolate !important;
      overflow: hidden !important;
    }
    .dashboard-premium-action-card::before,
    .dashboard-premium-payment-card::before,
    .dashboard-premium-stat-card::before {
      display: none !important;
    }
    .dashboard-premium-action-card::after,
    .dashboard-premium-payment-card::after,
    .dashboard-premium-stat-card::after {
      content: "" !important;
      position: absolute !important;
      inset: 0 !important;
      z-index: 3 !important;
      padding: 2px !important;
      border-radius: inherit !important;
      background: conic-gradient(from 0deg, transparent 0deg, transparent 58deg, rgba(224,242,254,0.95) 94deg, #38bdf8 122deg, #2563eb 156deg, transparent 206deg, transparent 360deg) !important;
      opacity: 0 !important;
      pointer-events: none !important;
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0) !important;
      -webkit-mask-composite: xor !important;
      mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0) !important;
      mask-composite: exclude !important;
      transition: opacity 180ms ease !important;
    }
    .dashboard-premium-action-card:hover::after,
    .dashboard-premium-action-card:focus-visible::after,
    .dashboard-premium-payment-card:hover::after,
    .dashboard-premium-payment-card:focus-visible::after,
    .dashboard-premium-stat-card:hover::after,
    .dashboard-premium-stat-card:focus-visible::after {
      opacity: 1 !important;
      animation: dashboard-rotating-border 1.15s linear infinite !important;
    }

    .expense-modal-card,
    .expense-delete-card,
    .records-detail-card {
      width: min(920px, calc(100vw - 32px)) !important;
      max-width: calc(100vw - 32px) !important;
      max-height: calc(100vh - 32px) !important;
      overflow-y: auto !important;
      box-sizing: border-box !important;
    }
    .expense-modal-card { width: min(760px, calc(100vw - 32px)) !important; }
    .expense-form-grid,
    .records-detail-grid,
    .records-split-grid {
      max-width: 100% !important;
      min-width: 0 !important;
    }
    .expense-form-grid label,
    .expense-form-grid input,
    .expense-form-grid select,
    .expense-form-grid textarea,
    .records-detail-modal input,
    .records-detail-modal select {
      max-width: 100% !important;
      min-width: 0 !important;
      box-sizing: border-box !important;
    }
    .expense-delete-card {
      width: min(520px, calc(100vw - 32px)) !important;
      text-align: center;
      border: 1px solid rgba(147,197,253,0.72) !important;
      background: linear-gradient(145deg, rgba(255,255,255,0.97), rgba(219,234,254,0.88)) !important;
    }
    .expense-delete-icon {
      width: 54px;
      height: 54px;
      margin: 0 auto 14px;
      display: grid;
      place-items: center;
      border-radius: 18px;
      color: #ffffff;
      background: linear-gradient(145deg, #2563eb, #0ea5e9);
      font-size: 28px;
      font-weight: 900;
      box-shadow: 0 16px 34px rgba(37,99,235,0.28);
    }
    .expense-delete-header { justify-content: center !important; text-align: center; }
    .expense-delete-summary {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      margin: 18px 0;
      text-align: left;
    }
    .expense-delete-summary > div,
    .records-service-list > div {
      border: 1px solid rgba(147,197,253,0.38);
      border-radius: 16px;
      background: rgba(255,255,255,0.72);
      padding: 12px;
    }
    .expense-delete-summary span,
    .records-service-list span {
      display: block;
      color: #64748b;
      font-size: 12px;
      font-weight: 800;
    }
    .records-detail-overlay { background: rgba(5,15,55,.38) !important; backdrop-filter: blur(12px) !important; }
    .records-detail-card {
      border: 1px solid rgba(147,197,253,0.68) !important;
      background: linear-gradient(145deg, rgba(255,255,255,0.98), rgba(219,234,254,0.90)) !important;
    }
    .records-service-list {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
    }
    .records-service-list > div {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    #react-root .dashboard-premium-action-card,
    #react-root .dashboard-premium-payment-card,
    #react-root .dashboard-premium-stat-card,
    #react-root .dashboard-premium-section,
    #react-root .dashboard-card,
    #react-root .dashboard-panel,
    #react-root .quick-action-card,
    #react-root .quick-stat-card,
    #react-root .daily-payment-summary-card {
      box-shadow: 0 30px 70px rgba(30,64,175,0.20), 0 8px 22px rgba(15,23,42,0.10), inset 0 1px 0 rgba(255,255,255,0.92) !important;
    }
    #react-root .dashboard-premium-action-card:hover,
    #react-root .dashboard-premium-payment-card:hover,
    #react-root .dashboard-premium-stat-card:hover {
      box-shadow: 0 38px 86px rgba(37,99,235,0.26), 0 10px 26px rgba(15,23,42,0.12), inset 0 1px 0 rgba(255,255,255,0.96) !important;
    }
    #react-root .records-detail-card,
    #react-root .patient-modal,
    #react-root .records-payment-box,
    #react-root .records-detail-grid > div,
    #react-root .records-service-list > div {
      box-shadow: 0 28px 72px rgba(30,64,175,0.18), 0 8px 22px rgba(15,23,42,0.10), inset 0 1px 0 rgba(255,255,255,0.94) !important;
    }
    #react-root .records-detail-card {
      width: min(1040px, calc(100vw - 32px)) !important;
      max-height: calc(100vh - 32px) !important;
      padding: 26px !important;
      border-radius: 26px !important;
    }

    #react-root .dashboard-premium-action-grid {
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)) !important;
      gap: 18px !important;
    }
    #react-root .dashboard-premium-action-card {
      display: grid !important;
      align-content: start !important;
      gap: 10px !important;
      min-height: 172px !important;
      border-radius: 28px !important;
      padding: 22px !important;
      border: 1px solid rgba(255,255,255,0.78) !important;
      background: linear-gradient(145deg, rgba(255,255,255,0.92), rgba(239,246,255,0.76)) !important;
      color: #07164f !important;
      box-shadow: 0 30px 72px rgba(30,64,255,0.16), 0 8px 24px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.96) !important;
      -webkit-backdrop-filter: blur(18px) !important;
      backdrop-filter: blur(18px) !important;
    }
    #react-root .dashboard-premium-action-card::before {
      content: "" !important;
      display: block !important;
      position: absolute !important;
      inset: auto -15% -42% auto !important;
      width: 180px !important;
      height: 180px !important;
      border-radius: 50% !important;
      background: rgba(37,99,235,0.10) !important;
      pointer-events: none !important;
      z-index: 0 !important;
    }
    #react-root .dashboard-action-kicker {
      position: relative !important;
      z-index: 4 !important;
      width: max-content !important;
      margin-bottom: 2px !important;
    }
    #react-root .dashboard-premium-action-card .action-icon {
      width: 54px !important;
      height: 54px !important;
      margin: 0 !important;
      border-radius: 18px !important;
      color: #1d4ed8 !important;
      background: rgba(219,234,254,0.78) !important;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.92), 0 14px 30px rgba(37,99,235,0.12) !important;
    }
    #react-root .dashboard-action-copy {
      display: grid !important;
      gap: 6px !important;
      position: relative !important;
      z-index: 4 !important;
    }
    #react-root .dashboard-action-copy strong {
      font-size: clamp(20px, 1.9vw, 28px) !important;
      font-weight: 900 !important;
      color: #0f2f8f !important;
      line-height: 1.08 !important;
      overflow-wrap: anywhere !important;
    }
    #react-root .dashboard-action-copy small {
      color: #41527e !important;
      font-size: 13px !important;
      font-weight: 700 !important;
      line-height: 1.35 !important;
    }
    #react-root .dashboard-action-arrow {
      position: absolute !important;
      right: 18px !important;
      bottom: 18px !important;
      z-index: 4 !important;
      width: 34px !important;
      height: 34px !important;
      display: grid !important;
      place-items: center !important;
      border-radius: 14px !important;
      color: #1d4ed8 !important;
      background: rgba(255,255,255,0.72) !important;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.92) !important;
    }

    #react-root .sidebar-logout-button {
      color: #ffffff !important;
      background: linear-gradient(145deg, #ef4444, #b91c1c) !important;
      border-color: rgba(254,202,202,0.55) !important;
      box-shadow: 0 16px 34px rgba(185,28,28,0.28), inset 0 1px 0 rgba(255,255,255,0.28) !important;
    }
    #react-root .sidebar-logout-button:hover {
      background: linear-gradient(145deg, #f87171, #dc2626) !important;
      box-shadow: 0 22px 44px rgba(185,28,28,0.34), inset 0 1px 0 rgba(255,255,255,0.32) !important;
    }

    #react-root .dashboard-premium-action-card::after,
    #react-root .dashboard-premium-payment-card::after,
    #react-root .dashboard-premium-stat-card::after {
      display: none !important;
      animation: none !important;
      opacity: 0 !important;
    }
    #react-root .dashboard-premium-action-card:hover,
    #react-root .dashboard-premium-payment-card:hover,
    #react-root .dashboard-premium-stat-card:hover {
      transform: translateY(-10px) scale(1.025) !important;
      filter: brightness(1.035) saturate(1.05) !important;
      animation: dashboard-wakeup 260ms cubic-bezier(.2,.9,.2,1) both !important;
    }
    @keyframes dashboard-wakeup {
      0% { transform: translateY(0) scale(1); }
      62% { transform: translateY(-12px) scale(1.035); }
      100% { transform: translateY(-10px) scale(1.025); }
    }

    .pr-export-overlay,
    .draft-load-overlay,
    .billing-leave-overlay {
      background: rgba(5,15,55,.40) !important;
      backdrop-filter: blur(12px) !important;
    }
    .pr-export-overlay .export-preview-modal,
    .draft-load-card,
    .billing-leave-card {
      width: min(980px, calc(100vw - 32px)) !important;
      max-width: calc(100vw - 32px) !important;
      max-height: calc(100vh - 32px) !important;
      overflow-y: auto !important;
      border-radius: 26px !important;
      border: 1px solid rgba(147,197,253,0.70) !important;
      background: linear-gradient(145deg, rgba(255,255,255,0.98), rgba(219,234,254,0.90)) !important;
      box-shadow: 0 32px 86px rgba(30,64,175,0.22), inset 0 1px 0 rgba(255,255,255,0.94) !important;
    }
    .pr-export-overlay .export-preview-modal iframe,
    .pr-export-overlay .export-preview-text {
      width: 100% !important;
      min-height: min(62vh, 620px) !important;
      border: 1px solid rgba(147,197,253,0.42) !important;
      border-radius: 18px !important;
      background: rgba(255,255,255,0.78) !important;
    }
    .billing-leave-actions {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin-top: 18px;
    }
    .draft-load-list {
      display: grid;
      gap: 12px;
    }
    .draft-load-list article {
      display: flex;
      justify-content: space-between;
      gap: 14px;
      align-items: center;
      flex-wrap: wrap;
      padding: 14px;
      border: 1px solid rgba(147,197,253,0.42);
      border-radius: 18px;
      background: rgba(255,255,255,0.72);
      box-shadow: 0 16px 34px rgba(30,64,175,0.10), inset 0 1px 0 rgba(255,255,255,0.92);
    }
    .draft-load-list article span {
      display: block;
      color: #64748b;
      font-size: 12px;
      font-weight: 800;
      margin-top: 4px;
    }
    .floating-draft-launcher {
      position: fixed;
      right: 24px;
      bottom: 24px;
      z-index: 12000;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .floating-draft-main {
      border: 0;
      border-radius: 999px;
      padding: 14px 20px;
      color: #ffffff;
      background: linear-gradient(145deg, #22c55e, #15803d);
      font-weight: 900;
      box-shadow: 0 20px 42px rgba(21,128,61,0.34), inset 0 1px 0 rgba(255,255,255,0.30);
      cursor: pointer;
    }
    .floating-draft-close {
      width: 34px;
      height: 34px;
      border-radius: 999px;
      border: 1px solid rgba(187,247,208,0.76);
      color: #14532d;
      background: rgba(255,255,255,0.90);
      font-weight: 900;
      cursor: pointer;
    }
    .dashboard-expense-profit-modal { width: min(980px, calc(100vw - 32px)) !important; }
    .expense-analysis-section .expense-insight-grid { margin: 14px 0 18px; }

    #react-root .dashboard-premium-action-card,
    #react-root .dashboard-premium-payment-card,
    #react-root .dashboard-premium-stat-card {
      isolation: isolate !important;
      overflow: hidden !important;
      border: 1px solid rgba(191,219,254,0.84) !important;
    }
    #react-root .dashboard-premium-action-card::after,
    #react-root .dashboard-premium-payment-card::after,
    #react-root .dashboard-premium-stat-card::after {
      content: "" !important;
      position: absolute !important;
      inset: 0 !important;
      border-radius: inherit !important;
      padding: 2px !important;
      background: conic-gradient(from 0deg, transparent 0deg, transparent 52deg, rgba(224,242,254,0.98) 82deg, #38bdf8 112deg, #2563eb 148deg, rgba(14,165,233,0.88) 178deg, transparent 218deg, transparent 360deg) !important;
      opacity: 0 !important;
      z-index: 6 !important;
      pointer-events: none !important;
      transform-origin: 50% 50% !important;
      will-change: transform, opacity !important;
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0) !important;
      -webkit-mask-composite: xor !important;
      mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0) !important;
      mask-composite: exclude !important;
      transition: opacity 180ms ease !important;
    }
    #react-root .dashboard-premium-action-card:hover::after,
    #react-root .dashboard-premium-action-card:focus-visible::after,
    #react-root .dashboard-premium-payment-card:hover::after,
    #react-root .dashboard-premium-payment-card:focus-visible::after,
    #react-root .dashboard-premium-stat-card:hover::after,
    #react-root .dashboard-premium-stat-card:focus-visible::after {
      opacity: 1 !important;
      animation: dashboard-border-chase-only 1.05s linear infinite !important;
    }
    #react-root .dashboard-premium-action-card > *,
    #react-root .dashboard-premium-payment-card > *,
    #react-root .dashboard-premium-stat-card > * {
      position: relative !important;
      z-index: 7 !important;
    }
    @keyframes dashboard-border-chase-only {
      to { transform: rotate(360deg); }
    }

    #react-root .dashboard-premium-action-card::after,
    #react-root .dashboard-premium-payment-card::after,
    #react-root .dashboard-premium-stat-card::after {
      display: none !important;
      animation: none !important;
      opacity: 0 !important;
    }
    #react-root :is(
      .dashboard-premium-action-card,
      .dashboard-premium-payment-card,
      .dashboard-premium-stat-card,
      .dashboard-premium-section,
      .dashboard-panel,
      .module-panel,
      .module-stat-card,
      .records-card,
      .records-stat-card,
      .records-detail-card,
      .inventory-panel,
      .inventory-stat-card,
      .expense-panel,
      .expense-summary-card,
      .expense-chart-card,
      .analysis-chart-card,
      .draft-card,
      .settings-card,
      .audit-panel,
      .patient-modal,
      .modal-content
    ) {
      transition: transform 220ms cubic-bezier(.2,.9,.2,1), box-shadow 220ms ease, border-color 220ms ease, filter 220ms ease !important;
    }
    #react-root :is(
      .dashboard-premium-action-card,
      .dashboard-premium-payment-card,
      .dashboard-premium-stat-card,
      .dashboard-panel,
      .module-panel,
      .module-stat-card,
      .records-card,
      .records-stat-card,
      .inventory-panel,
      .inventory-stat-card,
      .expense-panel,
      .expense-summary-card,
      .expense-chart-card,
      .analysis-chart-card,
      .draft-card,
      .settings-card,
      .audit-panel
    ):hover {
      transform: translateY(-5px) scale(1.006) !important;
      border-color: rgba(37,99,235,0.34) !important;
      filter: saturate(1.02) brightness(1.015) !important;
      box-shadow: 0 34px 78px rgba(30,64,175,0.20), 0 12px 28px rgba(15,23,42,0.10), inset 0 1px 0 rgba(255,255,255,0.96) !important;
    }
    #react-root .react-secondary-button.danger,
    #react-root button.danger,
    #react-root .delete-button,
    #react-root button[aria-label*="Delete"] {
      color: #ffffff !important;
      border-color: rgba(220,38,38,0.82) !important;
      background: linear-gradient(145deg, #ef4444, #b91c1c) !important;
      box-shadow: 0 16px 34px rgba(185,28,28,0.28), inset 0 1px 0 rgba(255,255,255,0.28) !important;
    }
    #react-root .react-secondary-button.danger:hover,
    #react-root button.danger:hover,
    #react-root .delete-button:hover,
    #react-root button[aria-label*="Delete"]:hover {
      transform: translateY(-2px) !important;
      box-shadow: 0 22px 44px rgba(185,28,28,0.34), inset 0 1px 0 rgba(255,255,255,0.32) !important;
    }
    .record-delete-card,
    .app-close-modal {
      width: min(560px, calc(100vw - 32px)) !important;
      max-height: calc(100vh - 32px) !important;
      overflow-y: auto !important;
      border: 2px solid rgba(220,38,38,0.72) !important;
      border-radius: 28px !important;
      background: linear-gradient(145deg, rgba(255,255,255,0.98), rgba(254,226,226,0.92)) !important;
      box-shadow: 0 34px 90px rgba(127,29,29,0.24), inset 0 1px 0 rgba(255,255,255,0.96) !important;
      text-align: center;
    }
    .record-delete-icon,
    .app-close-icon {
      width: 58px;
      height: 58px;
      margin: 0 auto 14px;
      display: grid;
      place-items: center;
      border-radius: 20px;
      color: #ffffff;
      background: linear-gradient(145deg, #ef4444, #991b1b);
      font-size: 30px;
      font-weight: 950;
      box-shadow: 0 18px 38px rgba(185,28,28,0.30);
    }
    .record-delete-header,
    .app-close-header {
      justify-content: center !important;
      text-align: center;
    }
    .record-delete-summary {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      margin: 18px 0;
      text-align: left;
    }
    .record-delete-summary > div {
      border: 1px solid rgba(248,113,113,0.42);
      border-radius: 16px;
      background: rgba(255,255,255,0.74);
      padding: 12px;
    }
    .record-delete-summary span {
      display: block;
      color: #991b1b;
      font-size: 12px;
      font-weight: 900;
    }
    .record-delete-warning,
    .app-close-copy {
      color: #7f1d1d !important;
      font-weight: 750 !important;
      line-height: 1.5;
    }
    .pr-edit-overlay { background: rgba(5,15,55,.38) !important; backdrop-filter: blur(12px) !important; }
    .pr-edit-modal {
      width: min(760px, calc(100vw - 32px)) !important;
      max-height: calc(100vh - 32px) !important;
      overflow-y: auto !important;
      border: 1px solid rgba(147,197,253,0.68) !important;
      background: linear-gradient(145deg, rgba(255,255,255,0.98), rgba(219,234,254,0.90)) !important;
    }
    .pr-edit-modal .module-panel {
      margin: 0 !important;
      box-shadow: none !important;
      background: transparent !important;
      border: 0 !important;
      padding: 0 !important;
    }

    #react-root :is(.module-panel, .dashboard-panel, .inventory-panel, .expense-panel):has(table):hover,
    #react-root :is(.module-panel, .dashboard-panel, .inventory-panel, .expense-panel):has(.module-table):hover,
    #react-root :is(.module-panel, .dashboard-panel, .inventory-panel, .expense-panel):has(.dashboard-table):hover,
    #react-root :is(.module-panel, .dashboard-panel, .inventory-panel, .expense-panel):has(.inventory-table):hover,
    #react-root :is(.module-panel, .dashboard-panel, .inventory-panel, .expense-panel):has(.expense-table):hover {
      transform: none !important;
      filter: none !important;
      border-color: rgba(255,255,255,0.78) !important;
      box-shadow: 0 22px 54px rgba(30,64,175,0.13), 0 2px 8px rgba(15,23,42,0.06), inset 0 1px 0 rgba(255,255,255,0.86) !important;
    }
    .audit-detail-modal {
      width: min(760px, calc(100vw - 32px)) !important;
      max-height: calc(100vh - 32px) !important;
      overflow-y: auto !important;
      border: 1px solid rgba(147,197,253,0.68) !important;
      background: linear-gradient(145deg, rgba(255,255,255,0.98), rgba(219,234,254,0.90)) !important;
    }
    .audit-detail-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin: 16px 0;
    }
    .audit-detail-grid > div,
    .audit-detail-notes {
      border: 1px solid rgba(147,197,253,0.40);
      border-radius: 16px;
      background: rgba(255,255,255,0.74);
      padding: 12px;
    }
    .audit-detail-grid span,
    .audit-detail-notes span {
      display: block;
      color: #1d4ed8;
      font-size: 12px;
      font-weight: 900;
      margin-bottom: 6px;
    }
    .company-logo-upload input[type="file"] {
      padding: 10px !important;
      height: auto !important;
    }
    .company-logo-preview {
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
      border: 1px solid rgba(147,197,253,0.44);
      border-radius: 18px;
      padding: 12px;
      background: rgba(255,255,255,0.74);
    }
    .company-logo-preview img {
      width: 92px;
      height: 92px;
      object-fit: contain;
      border-radius: 16px;
      background: #ffffff;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.96), 0 10px 24px rgba(30,64,175,0.10);
    }
    /* React responsive stabilization: shell/header/sidebar/tables only. */
    #react-root .sidebar-drawer-toggle,
    #react-root .sidebar-drawer-scrim {
      display: none;
    }

    #react-root .react-shell-header {
      position: sticky !important;
      top: 0 !important;
      z-index: 60 !important;
      min-height: 84px !important;
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      gap: 20px !important;
      margin: 0 !important;
      padding: 14px 18px !important;
      border: 0 !important;
      border-radius: 30px !important;
      color: #ffffff !important;
      background: linear-gradient(145deg, rgba(49,91,255,.94), rgba(30,64,255,.92) 48%, rgba(9,33,166,.92)) !important;
      box-shadow: 0 28px 74px rgba(30,64,255,.25), inset 0 1px 0 rgba(255,255,255,.34) !important;
      -webkit-backdrop-filter: blur(18px) !important;
      backdrop-filter: blur(18px) !important;
      overflow: visible !important;
    }
    #react-root .header-tool-left,
    #react-root .react-shell-actions {
      flex: 0 0 auto !important;
      display: flex !important;
      align-items: center !important;
      gap: 12px !important;
      min-width: 0 !important;
    }
    #react-root .header-search-wrap {
      position: relative !important;
      flex: 1 1 420px !important;
      width: auto !important;
      max-width: 720px !important;
      min-width: 220px !important;
      height: 54px !important;
      min-height: 54px !important;
      display: flex !important;
      align-items: center !important;
      gap: 10px !important;
      margin: 0 auto !important;
      padding: 0 18px !important;
      border: 0 !important;
      border-radius: 999px !important;
      color: #1e40ff !important;
      background: rgba(255,255,255,.94) !important;
      box-shadow: inset 7px 8px 18px rgba(32,64,155,.10), inset -8px -8px 18px rgba(255,255,255,.95), 0 18px 38px rgba(4,18,110,.18) !important;
      animation: none !important;
    }
    #react-root .header-search-wrap input {
      flex: 1 1 auto !important;
      min-width: 0 !important;
      width: 100% !important;
      height: 100% !important;
      min-height: 0 !important;
      border: 0 !important;
      outline: 0 !important;
      background: transparent !important;
      color: #0d1d58 !important;
      font: inherit !important;
      font-weight: 800 !important;
    }
    #react-root .header-search-wrap input::placeholder {
      color: #6b7db8 !important;
    }
    #react-root .header-search-results {
      position: absolute !important;
      top: calc(100% + 10px) !important;
      left: 0 !important;
      right: 0 !important;
      z-index: 10030 !important;
      max-height: min(420px, calc(100vh - 160px)) !important;
      overflow-y: auto !important;
      min-width: 0 !important;
    }
    #react-root .shell-date-time {
      min-width: 280px !important;
      max-width: 340px !important;
    }

    #react-root .dashboard-premium-action-grid,
    #react-root .dashboard-premium-payment-grid,
    #react-root .dashboard-premium-stats-grid,
    #react-root .dashboard-nav-grid,
    #react-root .dashboard-summary-grid,
    #react-root .dashboard-payment-grid,
    #react-root .records-stat-grid,
    #react-root .inventory-stat-grid,
    #react-root .module-stat-grid,
    #react-root .expense-summary-grid,
    #react-root .expense-chart-grid,
    #react-root .expense-profit-grid {
      display: grid !important;
      grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr)) !important;
      gap: 18px !important;
      align-items: stretch !important;
    }
    #react-root .dashboard-premium-action-card,
    #react-root .dashboard-premium-payment-card,
    #react-root .dashboard-premium-stat-card,
    #react-root .dashboard-nav-card,
    #react-root .dashboard-summary-card,
    #react-root .records-stat-card,
    #react-root .inventory-stat-card,
    #react-root .module-stat-card,
    #react-root .expense-summary-card {
      min-width: 0 !important;
      height: 100% !important;
      overflow-wrap: anywhere !important;
    }

    #react-root .dashboard-modal-table-wrap,
    #react-root .inventory-table-wrapper,
    #react-root .expense-table-wrap,
    #react-root :is(.module-panel, .dashboard-panel, .inventory-panel, .expense-panel, .audit-panel):has(table) {
      max-width: 100% !important;
      overflow-x: auto !important;
      overflow-y: visible !important;
      -webkit-overflow-scrolling: touch;
    }
    #react-root :is(.module-table, .dashboard-table, .inventory-table, .expense-table) {
      width: max-content !important;
      min-width: min(760px, 100%) !important;
      max-width: none !important;
      table-layout: auto !important;
    }
    #react-root :is(.module-table, .dashboard-table, .inventory-table, .expense-table) th,
    #react-root :is(.module-table, .dashboard-table, .inventory-table, .expense-table) td {
      white-space: nowrap !important;
      overflow-wrap: normal !important;
      word-break: normal !important;
      vertical-align: top !important;
    }

    #react-root .modal-overlay,
    #react-root .react-fullscreen-modal,
    #react-root .shell-panel-overlay {
      padding: clamp(12px, 2.4vw, 28px) !important;
      overflow: hidden !important;
    }
    #react-root .modal-content,
    #react-root .patient-modal,
    #react-root .inventory-category-modal,
    #react-root .inventory-edit-modal,
    #react-root .module-modal,
    #react-root .expense-modal-card,
    #react-root .settings-dialog,
    #react-root .records-detail-card,
    #react-root .audit-detail-modal,
    #react-root .shell-floating-panel {
      width: min(var(--modal-target-width, 960px), calc(100vw - 32px)) !important;
      max-height: calc(100vh - 32px) !important;
      overflow-y: auto !important;
      overflow-x: hidden !important;
    }
    #react-root .patient-modal {
      --modal-target-width: 840px;
    }

    @media (min-width: 1400px) {
      #react-root .react-app-shell {
        grid-template-columns: 312px minmax(0, 1fr) !important;
      }
      #react-root .react-shell-sidebar {
        width: 280px !important;
      }
    }

    @media (min-width: 1200px) and (max-width: 1399px) {
      #react-root .react-app-shell {
        grid-template-columns: 284px minmax(0, 1fr) !important;
        gap: 16px !important;
      }
      #react-root .react-shell-sidebar {
        width: 258px !important;
      }
      #react-root .react-shell-main {
        padding: 22px !important;
      }
    }

    @media (min-width: 992px) and (max-width: 1199px) {
      #react-root .react-app-shell {
        grid-template-columns: 96px minmax(0, 1fr) !important;
        gap: 14px !important;
      }
      #react-root .react-shell-sidebar {
        width: 80px !important;
        padding: 18px 10px !important;
      }
      #react-root .sidebar-logo-text,
      #react-root .nav-label,
      #react-root .sidebar-profile-text {
        opacity: 0 !important;
        width: 0 !important;
        pointer-events: none !important;
      }
      #react-root .sidebar-menu button,
      #react-root .sidebar-logout-button,
      #react-root .sidebar-profile,
      #react-root .sidebar-logo-row {
        justify-content: center !important;
      }
      #react-root .react-shell-header {
        gap: 14px !important;
      }
      #react-root .shell-date-time {
        min-width: 246px !important;
      }
    }

    @media (min-width: 768px) and (max-width: 991px) {
      #react-root .react-app-shell {
        grid-template-columns: 88px minmax(0, 1fr) !important;
        gap: 12px !important;
      }
      #react-root .react-shell-sidebar {
        width: 72px !important;
        padding: 16px 8px !important;
      }
      #react-root .sidebar-logo-text,
      #react-root .nav-label,
      #react-root .sidebar-profile-text {
        opacity: 0 !important;
        width: 0 !important;
        pointer-events: none !important;
      }
      #react-root .sidebar-menu button,
      #react-root .sidebar-logout-button,
      #react-root .sidebar-profile,
      #react-root .sidebar-logo-row {
        justify-content: center !important;
      }
      #react-root .react-shell-workspace {
        grid-template-rows: auto minmax(0, 1fr) !important;
      }
      #react-root .react-shell-header {
        display: grid !important;
        grid-template-columns: auto minmax(0, 1fr) !important;
        gap: 12px !important;
      }
      #react-root .header-search-wrap {
        grid-column: 1 / -1 !important;
        order: 1 !important;
        width: 100% !important;
        max-width: none !important;
      }
      #react-root .header-tool-left {
        order: 2 !important;
      }
      #react-root .react-shell-actions {
        order: 3 !important;
        justify-content: flex-end !important;
      }
      #react-root .dashboard-premium-action-grid,
      #react-root .dashboard-premium-payment-grid,
      #react-root .dashboard-premium-stats-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      }
    }

    @media (min-width: 600px) and (max-width: 767px) {
      #react-root .react-app-shell {
        grid-template-columns: minmax(0, 1fr) !important;
        gap: 0 !important;
        padding: 12px !important;
      }
      #react-root .sidebar-drawer-toggle {
        display: grid !important;
      }
      #react-root .react-shell-sidebar {
        position: fixed !important;
        inset: 12px auto 12px 12px !important;
        z-index: 10040 !important;
        width: min(300px, calc(100vw - 32px)) !important;
        height: auto !important;
        transform: translateX(calc(-100% - 24px)) !important;
        transition: transform 260ms cubic-bezier(.2,.8,.2,1) !important;
      }
      #react-root .sidebar-drawer-open .react-shell-sidebar {
        transform: translateX(0) !important;
      }
      #react-root .sidebar-drawer-open .sidebar-drawer-scrim {
        display: block !important;
        position: fixed !important;
        inset: 0 !important;
        z-index: 10035 !important;
        border: 0 !important;
        background: rgba(7, 14, 48, 0.36) !important;
        -webkit-backdrop-filter: blur(6px) !important;
        backdrop-filter: blur(6px) !important;
      }
      #react-root .react-shell-header {
        display: grid !important;
        grid-template-columns: 1fr !important;
        gap: 12px !important;
      }
      #react-root .header-search-wrap {
        order: 1 !important;
        width: 100% !important;
        max-width: none !important;
      }
      #react-root .header-tool-left,
      #react-root .react-shell-actions {
        order: 2 !important;
      }
      #react-root .react-shell-actions,
      #react-root .shell-date-time {
        width: 100% !important;
        max-width: none !important;
      }
      #react-root .dashboard-premium-action-grid,
      #react-root .dashboard-premium-payment-grid,
      #react-root .dashboard-premium-stats-grid,
      #react-root .records-stat-grid,
      #react-root .inventory-stat-grid,
      #react-root .module-stat-grid,
      #react-root .expense-summary-grid {
        grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr)) !important;
      }
    }

    @media (max-width: 599px) {
      #react-root .react-app-shell {
        grid-template-columns: minmax(0, 1fr) !important;
        padding: 8px !important;
      }
      #react-root .sidebar-drawer-toggle {
        display: grid !important;
      }
      #react-root .react-shell-sidebar {
        position: fixed !important;
        inset: 8px auto 8px 8px !important;
        z-index: 10040 !important;
        width: min(292px, calc(100vw - 24px)) !important;
        height: auto !important;
        transform: translateX(calc(-100% - 20px)) !important;
        transition: transform 260ms cubic-bezier(.2,.8,.2,1) !important;
      }
      #react-root .sidebar-drawer-open .react-shell-sidebar {
        transform: translateX(0) !important;
      }
      #react-root .sidebar-drawer-open .sidebar-drawer-scrim {
        display: block !important;
        position: fixed !important;
        inset: 0 !important;
        z-index: 10035 !important;
        border: 0 !important;
        background: rgba(7, 14, 48, 0.36) !important;
      }
      #react-root .react-shell-header {
        display: grid !important;
        grid-template-columns: 1fr !important;
        gap: 10px !important;
        padding: 12px !important;
        border-radius: 22px !important;
      }
      #react-root .header-tool-left,
      #react-root .react-shell-actions,
      #react-root .shell-date-time,
      #react-root .header-search-wrap {
        width: 100% !important;
        max-width: none !important;
        min-width: 0 !important;
      }
      #react-root .header-search-wrap {
        order: 1 !important;
      }
      #react-root .header-tool-left,
      #react-root .react-shell-actions {
        order: 2 !important;
      }
      #react-root .react-shell-main {
        padding: 10px !important;
      }
      #react-root .dashboard-premium-action-grid,
      #react-root .dashboard-premium-payment-grid,
      #react-root .dashboard-premium-stats-grid,
      #react-root .dashboard-nav-grid,
      #react-root .dashboard-summary-grid,
      #react-root .records-stat-grid,
      #react-root .inventory-stat-grid,
      #react-root .module-stat-grid,
      #react-root .expense-summary-grid {
        grid-template-columns: 1fr !important;
      }
      #react-root .modal-content,
      #react-root .patient-modal,
      #react-root .expense-modal-card,
      #react-root .records-detail-card {
        width: calc(100vw - 16px) !important;
        max-height: calc(100vh - 16px) !important;
        padding: 16px !important;
      }
    }

    @media (width: 1280px) and (height: 1024px) {
      #react-root .react-app-shell {
        grid-template-columns: 284px minmax(0, 1fr) !important;
      }
      #react-root .react-shell-sidebar {
        width: 258px !important;
      }
      #react-root .react-shell-main {
        padding: 22px !important;
      }
    }

    /* Final React responsiveness repair layer. Keeps sidebar reopen/collapse deterministic. */
    @media (min-width: 1200px) {
      #react-root .react-app-shell:not(.sidebar-collapsed) {
        grid-template-columns: 312px minmax(0, 1fr) !important;
      }
      #react-root .react-app-shell:not(.sidebar-collapsed) .react-shell-sidebar {
        width: 280px !important;
        padding: 18px 14px !important;
      }
      #react-root .react-app-shell.sidebar-collapsed {
        grid-template-columns: 104px minmax(0, 1fr) !important;
      }
      #react-root .react-app-shell.sidebar-collapsed .react-shell-sidebar {
        width: 72px !important;
        padding: 18px 8px !important;
      }
    }
    #react-root .react-shell-sidebar {
      transition: width 260ms cubic-bezier(.2,.8,.2,1), padding 260ms cubic-bezier(.2,.8,.2,1), transform 260ms cubic-bezier(.2,.8,.2,1) !important;
    }
    #react-root .react-app-shell {
      transition: grid-template-columns 260ms cubic-bezier(.2,.8,.2,1) !important;
    }
    #react-root .react-app-shell.sidebar-collapsed .sidebar-logo-image,
    #react-root .react-app-shell.sidebar-collapsed .sidebar-logo-mark {
      display: none !important;
    }
    #react-root .react-app-shell.sidebar-collapsed .sidebar-logo-text,
    #react-root .react-app-shell.sidebar-collapsed .nav-label,
    #react-root .react-app-shell.sidebar-collapsed .sidebar-profile-text,
    #react-root .react-app-shell.sidebar-collapsed .sidebar-draft-badge {
      opacity: 0 !important;
      visibility: hidden !important;
      width: 0 !important;
      max-width: 0 !important;
      flex: 0 0 0 !important;
      overflow: hidden !important;
      white-space: nowrap !important;
      pointer-events: none !important;
    }
    #react-root .react-app-shell.sidebar-collapsed .sidebar-logo-row,
    #react-root .react-app-shell.sidebar-collapsed .sidebar-profile {
      display: flex !important;
      justify-content: center !important;
      align-items: center !important;
      padding: 8px 0 !important;
      min-height: 44px !important;
    }
    #react-root .react-app-shell.sidebar-collapsed .sidebar-menu button,
    #react-root .react-app-shell.sidebar-collapsed .sidebar-logout-button {
      display: flex !important;
      justify-content: center !important;
      align-items: center !important;
      gap: 0 !important;
      padding: 0 !important;
      min-height: 48px !important;
      width: 100% !important;
    }
    #react-root .react-app-shell.sidebar-collapsed .nav-icon,
    #react-root .react-app-shell.sidebar-collapsed .sidebar-avatar {
      flex: 0 0 34px !important;
      width: 34px !important;
      height: 34px !important;
      margin: 0 auto !important;
    }
    #react-root .react-app-shell.sidebar-collapsed .sidebar-collapse-button {
      position: static !important;
      transform: none !important;
      margin: 0 auto !important;
      flex: 0 0 34px !important;
    }
    #react-root .react-app-shell:not(.sidebar-collapsed) .sidebar-logo-text,
    #react-root .react-app-shell:not(.sidebar-collapsed) .nav-label,
    #react-root .react-app-shell:not(.sidebar-collapsed) .sidebar-profile-text {
      opacity: 1 !important;
      visibility: visible !important;
      width: auto !important;
      max-width: 100% !important;
      pointer-events: auto !important;
    }
    @media (min-width: 992px) and (max-width: 1199px) {
      #react-root .react-app-shell:not(.sidebar-collapsed) {
        grid-template-columns: 268px minmax(0, 1fr) !important;
      }
      #react-root .react-app-shell:not(.sidebar-collapsed) .react-shell-sidebar {
        width: 236px !important;
        padding: 16px 12px !important;
      }
      #react-root .react-app-shell.sidebar-collapsed {
        grid-template-columns: 96px minmax(0, 1fr) !important;
      }
      #react-root .react-app-shell.sidebar-collapsed .react-shell-sidebar {
        width: 72px !important;
        padding: 16px 8px !important;
      }
      #react-root .react-app-shell:not(.sidebar-collapsed) .sidebar-logo-row {
        display: grid !important;
        grid-template-columns: 42px minmax(0, 1fr) 34px !important;
        justify-content: stretch !important;
        padding: 6px !important;
      }
      #react-root .react-app-shell:not(.sidebar-collapsed) .sidebar-menu button,
      #react-root .react-app-shell:not(.sidebar-collapsed) .sidebar-logout-button,
      #react-root .react-app-shell:not(.sidebar-collapsed) .sidebar-profile {
        justify-content: flex-start !important;
      }
    }
    @media (min-width: 768px) and (max-width: 991px) {
      #react-root .react-app-shell:not(.sidebar-collapsed) {
        grid-template-columns: 236px minmax(0, 1fr) !important;
      }
      #react-root .react-app-shell:not(.sidebar-collapsed) .react-shell-sidebar {
        width: 208px !important;
        padding: 14px 10px !important;
      }
      #react-root .react-app-shell.sidebar-collapsed {
        grid-template-columns: 88px minmax(0, 1fr) !important;
      }
      #react-root .react-app-shell.sidebar-collapsed .react-shell-sidebar {
        width: 72px !important;
        padding: 14px 8px !important;
      }
      #react-root .react-app-shell:not(.sidebar-collapsed) .sidebar-logo-row {
        display: grid !important;
        grid-template-columns: 38px minmax(0, 1fr) 34px !important;
        justify-content: stretch !important;
        padding: 6px !important;
      }
      #react-root .react-app-shell:not(.sidebar-collapsed) .sidebar-menu button,
      #react-root .react-app-shell:not(.sidebar-collapsed) .sidebar-logout-button,
      #react-root .react-app-shell:not(.sidebar-collapsed) .sidebar-profile {
        justify-content: flex-start !important;
      }
      #react-root .react-app-shell:not(.sidebar-collapsed) .nav-label,
      #react-root .react-app-shell:not(.sidebar-collapsed) .sidebar-profile-text,
      #react-root .react-app-shell:not(.sidebar-collapsed) .sidebar-logo-text {
        display: flex !important;
        min-width: 0 !important;
      }
    }

    #react-root .payment-summary-section,
    #react-root .dashboard-premium-payment-grid,
    #react-root .dashboard-premium-payment-card,
    #react-root .dashboard-payment-copy {
      min-width: 0 !important;
      max-width: 100% !important;
    }
    #react-root .dashboard-premium-payment-grid {
      grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)) !important;
      align-items: stretch !important;
    }
    #react-root .dashboard-premium-payment-card {
      grid-template-columns: minmax(48px, 64px) minmax(0, 1fr) !important;
      min-height: auto !important;
      height: auto !important;
      align-items: center !important;
      overflow: hidden !important;
    }
    #react-root .dashboard-payment-copy {
      display: grid !important;
      gap: 8px !important;
      align-content: center !important;
      overflow: visible !important;
    }
    #react-root .dashboard-payment-copy > strong,
    #react-root .dashboard-payment-amount,
    #react-root .dashboard-payment-meta,
    #react-root .dashboard-stat-copy strong,
    #react-root .module-stat-value,
    #react-root .inventory-stat-value {
      max-width: 100% !important;
      min-width: 0 !important;
      white-space: normal !important;
      overflow-wrap: anywhere !important;
      word-break: break-word !important;
      text-wrap: balance;
    }
    #react-root .dashboard-payment-copy > strong {
      font-size: clamp(13px, 1.2vw, 17px) !important;
      line-height: 1.18 !important;
    }
    #react-root .dashboard-payment-amount {
      display: block !important;
      font-size: clamp(20px, 2.2vw, 31px) !important;
      line-height: 1.08 !important;
      letter-spacing: 0 !important;
    }
    #react-root .dashboard-payment-meta {
      line-height: 1.25 !important;
    }

    #react-root :is(.react-dashboard, .react-billing, .react-records, .react-module, .react-inventory, .react-expenses, .react-settings, .react-audit, .react-drafts),
    #react-root :is(.dashboard-premium-canvas, .dashboard-premium-section, .dashboard-panel, .module-panel, .inventory-panel, .records-panel, .expense-panel, .settings-card, .audit-panel) {
      width: 100% !important;
      max-width: 100% !important;
      min-width: 0 !important;
      box-sizing: border-box !important;
    }
    #react-root :is(.dashboard-title-row, .module-title-row, .records-title-row, .inventory-title-row, .expenses-hero, .dashboard-premium-payment-header, .dashboard-premium-section-header) {
      min-width: 0 !important;
      max-width: 100% !important;
      overflow-wrap: anywhere !important;
    }
    #react-root :is(.module-form-grid, .module-filter-grid, .records-filter-grid, .records-search-row, .inventory-filter-grid, .inventory-form-grid, .billing-option-grid, .billing-service-row, .expense-form-grid, .expense-filter-grid) {
      grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr)) !important;
      min-width: 0 !important;
    }
    #react-root :is(input, select, textarea, button) {
      min-width: 0;
    }
    #react-root :is(.dashboard-premium-action-card, .dashboard-premium-stat-card, .dashboard-summary-card, .records-card, .inventory-stat-card, .module-stat-card, .expense-summary-card) :is(strong, span, small, p, b) {
      max-width: 100%;
      overflow-wrap: anywhere;
      word-break: break-word;
    }

    @media (max-width: 1366px) {
      #react-root .react-shell-main {
        padding: 18px !important;
      }
      #react-root .dashboard-premium-canvas {
        padding: 18px !important;
      }
    }

    @media (max-width: 1024px) {
      #react-root .dashboard-premium-payment-card {
        grid-template-columns: minmax(42px, 56px) minmax(0, 1fr) !important;
        gap: 14px !important;
        padding: 18px !important;
      }
      #react-root .dashboard-payment-amount {
        font-size: clamp(19px, 2.8vw, 27px) !important;
      }
    }

    @media (max-width: 420px) {
      #react-root .dashboard-premium-payment-card {
        grid-template-columns: 1fr !important;
        align-items: start !important;
      }
      #react-root .dashboard-premium-payment-card .payment-icon {
        width: 48px !important;
        height: 48px !important;
      }
    }

    /* Final clinic UI stabilization layer: blue/white theme and responsive tables. */
    #react-root {
      --clinic-blue: #2563eb;
      --clinic-blue-dark: #1d4ed8;
      --clinic-blue-soft: #dbeafe;
      --clinic-blue-tint: #eff6ff;
      --clinic-white: #ffffff;
      --clinic-gray: #f8fafc;
      --clinic-border: #dbe4ef;
      --clinic-text: #0f172a;
      --clinic-muted: #64748b;
      --clinic-success: #dcfce7;
      --clinic-warning: #ffedd5;
      --clinic-error: #fee2e2;
      background: #f6f9fd !important;
      color: var(--clinic-text) !important;
    }
    #react-root .react-shell-main {
      min-width: 0 !important;
      overflow-x: hidden !important;
    }
    #react-root :is(.dashboard-premium-section, .dashboard-panel, .module-panel, .inventory-panel, .records-panel, .expense-panel, .settings-card, .analytics-card, .analysis-chart-card, .expense-chart-card, .draft-card, .records-card, .inventory-stat-card, .records-stat-card, .module-stat-card, .expense-summary-card, .dashboard-premium-action-card, .dashboard-premium-payment-card, .dashboard-premium-stat-card, .dashboard-nav-card, .dashboard-summary-card, .quick-card, .gradient-card, .gradient-card-shell) {
      background: var(--clinic-white) !important;
      color: var(--clinic-text) !important;
      border-color: var(--clinic-border) !important;
      box-shadow: 0 10px 28px rgba(15, 23, 42, 0.07) !important;
      filter: none !important;
    }
    #react-root :is(.dashboard-premium-action-card, .dashboard-premium-payment-card, .dashboard-premium-stat-card, .dashboard-summary-card, .inventory-stat-card, .records-stat-card, .module-stat-card, .expense-summary-card, .analysis-chart-card, .draft-card)::before,
    #react-root :is(.dashboard-premium-action-card, .dashboard-premium-payment-card, .dashboard-premium-stat-card, .dashboard-summary-card, .inventory-stat-card, .records-stat-card, .module-stat-card, .expense-summary-card, .analysis-chart-card, .draft-card)::after {
      display: none !important;
    }
    #react-root :is(.dashboard-premium-icon, .dashboard-card-icon, .payment-icon, .action-icon, .records-card-avatar, .billing-section-icon, .auth-logo-mark, .sidebar-logo-mark, .sidebar-avatar) {
      background: var(--clinic-blue-tint) !important;
      color: var(--clinic-blue) !important;
      box-shadow: none !important;
    }
    #react-root :is(.react-primary-button, .billing-primary-action, .auth-submit) {
      background: var(--clinic-blue) !important;
      color: #ffffff !important;
      border-color: var(--clinic-blue) !important;
      box-shadow: 0 8px 20px rgba(37, 99, 235, 0.18) !important;
    }
    #react-root :is(.react-secondary-button, .billing-secondary-action, .shell-action-button, .shell-profile-button, .date-calendar-button) {
      background: #ffffff !important;
      color: var(--clinic-blue) !important;
      border: 1px solid var(--clinic-border) !important;
      box-shadow: 0 6px 16px rgba(15, 23, 42, 0.06) !important;
    }
    #react-root :is(.react-secondary-button.danger, .billing-secondary-action.danger, .record-delete-warning, .expense-delete-icon, .record-delete-icon) {
      color: #b91c1c !important;
    }
    #react-root :is(.module-success) {
      background: var(--clinic-success) !important;
      border-color: #bbf7d0 !important;
      color: #166534 !important;
    }
    #react-root :is(.module-error, .inventory-error, .auth-error) {
      background: var(--clinic-error) !important;
      border-color: #fecaca !important;
      color: #991b1b !important;
    }
    #react-root :is(.dashboard-mini-bars, .dashboard-sparkline, .dashboard-premium-stat-card, .dashboard-payment-meta b, .dashboard-live-badge) {
      color: var(--clinic-blue) !important;
    }
    #react-root .responsive-table-container,
    #react-root .dashboard-modal-table-wrap,
    #react-root .inventory-table-wrapper,
    #react-root .expense-table-wrap {
      width: 100% !important;
      max-width: 100% !important;
      min-width: 0 !important;
      overflow-x: auto !important;
      overflow-y: visible !important;
      -webkit-overflow-scrolling: touch !important;
      overscroll-behavior-x: contain !important;
      cursor: grab;
      border: 1px solid var(--clinic-border) !important;
      border-radius: 8px !important;
      background: #ffffff !important;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.94) !important;
    }
    #react-root .responsive-table-container.is-dragging {
      cursor: grabbing !important;
      user-select: none !important;
    }
    #react-root .responsive-table-container:focus {
      outline: 2px solid rgba(37, 99, 235, 0.22) !important;
      outline-offset: 2px !important;
    }
    #react-root :is(.module-table, .dashboard-table, .inventory-table, .expense-table, .hospital-table) {
      width: max-content !important;
      min-width: max(100%, 920px) !important;
      max-width: none !important;
      table-layout: auto !important;
      border-collapse: separate !important;
      border-spacing: 0 !important;
      margin: 0 !important;
      background: #ffffff !important;
    }
    #react-root :is(.module-table, .dashboard-table, .inventory-table, .expense-table, .hospital-table) th,
    #react-root :is(.module-table, .dashboard-table, .inventory-table, .expense-table, .hospital-table) td {
      min-width: 132px !important;
      max-width: 320px !important;
      padding: 12px 14px !important;
      border-bottom: 1px solid #e5edf6 !important;
      color: var(--clinic-text) !important;
      background-clip: padding-box !important;
      white-space: normal !important;
      overflow-wrap: anywhere !important;
      word-break: normal !important;
      text-overflow: ellipsis !important;
      vertical-align: top !important;
    }
    #react-root :is(.module-table, .dashboard-table, .inventory-table, .expense-table, .hospital-table) th {
      position: sticky !important;
      top: 0 !important;
      z-index: 4 !important;
      background: var(--clinic-blue-tint) !important;
      color: #1e3a8a !important;
      font-weight: 800 !important;
    }
    #react-root .responsive-table-container.has-sticky-first-column :is(.module-table, .dashboard-table, .inventory-table, .expense-table, .hospital-table) :is(th:first-child, td:first-child) {
      position: sticky !important;
      left: 0 !important;
      z-index: 5 !important;
      min-width: 190px !important;
      max-width: 260px !important;
      background: #ffffff !important;
      box-shadow: 1px 0 0 #dbe4ef, 10px 0 18px rgba(15, 23, 42, 0.05) !important;
    }
    #react-root .responsive-table-container.has-sticky-first-column :is(.module-table, .dashboard-table, .inventory-table, .expense-table, .hospital-table) th:first-child {
      z-index: 7 !important;
      background: var(--clinic-blue-tint) !important;
    }
    #react-root :is(.module-table, .dashboard-table, .inventory-table, .expense-table, .hospital-table) tbody tr:hover td,
    #react-root :is(.module-table, .dashboard-table, .inventory-table, .expense-table, .hospital-table) tbody tr.selected-row td {
      background: #eff6ff !important;
      color: var(--clinic-text) !important;
    }
    #react-root :is(.module-table, .dashboard-table, .inventory-table, .expense-table, .hospital-table) :is(button, select, input) {
      max-width: 100% !important;
    }
    #react-root .inventory-category-row td {
      background: #f1f5f9 !important;
      color: #1e3a8a !important;
      font-weight: 800 !important;
    }
    #react-root .calculator-search-card {
      position: relative !important;
      overflow: visible !important;
    }
    #react-root .calculator-suggestion-list.grouped {
      max-height: min(420px, 52vh) !important;
      overflow: auto !important;
      padding: 8px !important;
      border: 1px solid var(--clinic-border) !important;
      border-radius: 14px !important;
      background: rgba(255, 255, 255, 0.98) !important;
      box-shadow: 0 18px 42px rgba(15, 23, 42, 0.14) !important;
    }
    #react-root .calculator-suggestion-group {
      display: grid !important;
      gap: 6px !important;
      margin-bottom: 10px !important;
    }
    #react-root .calculator-suggestion-heading {
      padding: 8px 10px 2px !important;
      color: #1e3a8a !important;
      font-size: 11px !important;
      font-weight: 900 !important;
      text-transform: uppercase !important;
      letter-spacing: 0 !important;
    }
    #react-root .calculator-suggestion-list button {
      width: 100% !important;
      display: grid !important;
      grid-template-columns: minmax(0, 1fr) auto !important;
      align-items: center !important;
      gap: 12px !important;
      border-radius: 10px !important;
      background: #ffffff !important;
      border: 1px solid transparent !important;
      box-shadow: none !important;
      color: var(--clinic-text) !important;
    }
    #react-root .calculator-suggestion-list button:is(:hover, .active) {
      background: #eff6ff !important;
      border-color: #bfdbfe !important;
    }
    #react-root .calculator-suggestion-list button span {
      display: grid !important;
      gap: 2px !important;
      min-width: 0 !important;
    }
    #react-root .calculator-suggestion-list button small {
      color: var(--clinic-muted) !important;
      font-size: 12px !important;
    }
    #react-root .calculator-suggestion-list button b {
      color: var(--clinic-blue) !important;
      font-size: 13px !important;
      white-space: nowrap !important;
    }
    #react-root .calculator-suggestion-empty {
      padding: 14px !important;
      color: var(--clinic-muted) !important;
    }
    @media (max-width: 1024px) {
      #react-root :is(.module-table, .dashboard-table, .inventory-table, .expense-table, .hospital-table) {
        min-width: 820px !important;
      }
      #react-root .responsive-table-container.has-sticky-first-column :is(.module-table, .dashboard-table, .inventory-table, .expense-table, .hospital-table) :is(th:first-child, td:first-child) {
        min-width: 170px !important;
      }
    }
    @media (max-width: 800px) { .react-shell-body { grid-template-columns: 1fr; } .react-shell-sidebar { flex-direction: column; } }
  `;
  document.head.appendChild(style);
  perfMark("React shell styles injected", `duration=${Math.round(performance.now() - startedAt)}ms`);
}

function applyPerformanceStyles() {
  if (document.getElementById("react-performance-styles")) return;
  const style = document.createElement("style");
  style.id = "react-performance-styles";
  style.textContent = `
    #react-root .react-shell-header { backdrop-filter: none !important; box-shadow: 0 2px 10px rgba(15, 23, 42, 0.08) !important; }
    #react-root .dashboard-reveal,
    #react-root .react-dashboard,
    #react-root .react-dashboard > * { animation: none !important; }
    #react-root .dashboard-premium-section,
    #react-root .dashboard-premium-action-card,
    #react-root .dashboard-premium-payment-card,
    #react-root .dashboard-premium-stat-card { box-shadow: 0 4px 14px rgba(15, 23, 42, 0.08) !important; }
  `;
  document.head.appendChild(style);
}

function hideStartupSplash() {
  const splash = document.getElementById("startup-splash");
  if (!splash) return;
  splash.style.opacity = "0";
  splash.style.visibility = "hidden";
  setTimeout(() => {
    if (splash && splash.parentNode) splash.parentNode.removeChild(splash);
  }, 320);
}

function registerShutdownFade() {
  if (!window.electronAPI || typeof window.electronAPI.onStartShutdown !== "function") return;
  window.electronAPI.onStartShutdown(() => {
    document.body.classList.add("react-fading-out");
  });
}

function prefetchStartupData(electronAPI) {
  const api = electronAPI || window.electronAPI;
  const loadStartup = api && typeof api.loadStartupData === "function"
    ? api.loadStartupData
    : null;
  if (!loadStartup) return null;

  const loadLabel = "api.loadStartupData";
  const startedAt = performance.now();
  perfMark(`${loadLabel} prefetch started`);
  return loadStartup()
    .then((data) => {
      perfMark(`${loadLabel} prefetch resolved`, `duration=${Math.round(performance.now() - startedAt)}ms`);
      return data || {};
    })
    .catch((error) => {
      perfMark(`${loadLabel} prefetch failed`, error && error.message ? error.message : "unknown");
      throw error;
    });
}

function mountReactApp(options = {}) {
  perfMark("mountReactApp entered");
  if (!shouldMountReact(window.location) && !options.force) return null;

  const legacyWrapper = document.getElementById("app-wrapper");
  const rootElement = ensureReactRoot();
  applyReactShellStyles();
  applySilhouetteUiStyles();
  applySilhouetteBillingStyles();
  applySilhouetteClinicalStyles();
  applySilhouetteDraftsStyles();
  applySilhouettePatientModalStyles();
  applySilhouetteHeaderHandoffStyles();
  applySilhouetteInventoryStyles();
  applySilhouettePRStyles();
  applySilhouetteAnalysisStyles();
  applySilhouetteRecordsStyles();
  applySilhouetteAuditStyles();
  applyPerformanceStyles();
  const electronAPI = options.electronAPI || window.electronAPI;
  const startupDataPromise = options.startupDataPromise || prefetchStartupData(electronAPI);

  if (legacyWrapper) legacyWrapper.style.display = "none";
  rootElement.style.display = "block";
  document.body.dataset.reactShellActive = "true";

  try {
    const root = createRoot(rootElement);
    perfMark("React root created");
    const appElement = React.createElement(App, {
      initialPath: routeFromLocation(window.location),
      electronAPI,
      startupDataPromise
    });
    root.render(performanceDebugEnabled()
      ? React.createElement(React.Profiler, {
        id: "SilhouetteApp",
        onRender: (id, phase, actualDuration, baseDuration) => {
          perfMark(`React profiler ${id} ${phase}`, `actual=${Math.round(actualDuration)}ms base=${Math.round(baseDuration)}ms`);
        }
      }, appElement)
      : appElement);
    perfMark("React root.render called");
    requestAnimationFrame(() => {
      perfMark("first visible UI rendered");
    });
    hideStartupSplash();
    console.info("[REACT] React mounted successfully");
    perfMark("React mounted");
    return root;
  } catch (error) {
    console.error("[REACT] Failed to mount React shell; restoring legacy UI.", error);
    if (legacyWrapper) legacyWrapper.style.display = "";
    rootElement.style.display = "none";
    document.body.dataset.reactShellActive = "false";
    return null;
  }
}

function preserveLegacyRollbackState() {
  if (shouldMountReact(window.location)) return;

  const legacyWrapper = document.getElementById("app-wrapper");
  const rootElement = document.getElementById("react-root");
  if (legacyWrapper) legacyWrapper.style.display = "";
  if (rootElement) rootElement.style.display = "none";
  document.body.dataset.reactShellActive = "false";
}

window.SilhouetteReactFoundation = {
  shellName: "Production React shell",
  mountReactApp,
  shouldMountReact: () => shouldMountReact(window.location),
  routeFromLocation: () => routeFromLocation(window.location)
};

window.addEventListener("DOMContentLoaded", () => {
  perfMark("renderer DOMContentLoaded");
  if (shouldMountReact(window.location)) {
    console.info("[REACT] Starting React application");
  }
  preserveLegacyRollbackState();
  registerShutdownFade();
  mountReactApp();
});

module.exports = {
  mountReactApp,
  preserveLegacyRollbackState
};







