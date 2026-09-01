"use strict";

/**
 * The approved dashboard visual layer intentionally lives apart from the
 * historical renderer stylesheet.  It changes presentation only: the shell
 * continues to use the existing routes, IPC APIs, and route-local data.
 */
function applySilhouetteUiStyles() {
  if (typeof document === "undefined" || document.getElementById("silhouette-approved-ui-styles")) return;
  const style = document.createElement("style");
  style.id = "silhouette-approved-ui-styles";
  style.textContent = `
    #react-root .sil-ui-shell {
      --sil-ui-blue: #2563eb;
      --sil-ui-navy: #10245d;
      --sil-ui-ink: #14234e;
      --sil-ui-muted: #7582a5;
      --sil-ui-line: #e8edf7;
      --sil-ui-canvas: #f6f8fc;
      min-height: 100vh;
      display: grid;
      grid-template-columns: 218px minmax(0, 1fr);
      background: var(--sil-ui-canvas);
      color: var(--sil-ui-ink);
      transition: grid-template-columns 200ms ease;
    }
    #react-root .sil-ui-shell.sidebar-collapsed { grid-template-columns: 72px minmax(0, 1fr); }
    #react-root .sil-ui-shell .react-shell-sidebar {
      position: sticky;
      top: 0;
      width: auto;
      height: 100vh;
      min-height: 0;
      padding: 14px 12px 16px;
      gap: 10px;
      overflow: hidden;
      color: #24345f;
      background: #fbfcff;
      border: 0;
      border-right: 1px solid #e7ecf7;
      border-radius: 0;
      box-shadow: none;
      animation: none;
    }
    #react-root .sil-ui-shell .sidebar-logo-row {
      display: flex;
      align-items: center;
      gap: 9px;
      min-height: 48px;
      padding: 4px 5px 10px;
      border-radius: 0;
      background: transparent;
      box-shadow: none;
      transition: padding 200ms ease, justify-content 200ms ease;
    }
    #react-root .sil-ui-shell .sidebar-logo-image {
      width: 35px;
      height: 35px;
      object-fit: contain;
      border-radius: 50%;
      background: #fff;
      border: 1px solid #dce6f7;
      box-shadow: 0 2px 6px rgba(43, 74, 140, .08);
    }
    #react-root .sil-ui-shell .sidebar-logo-mark {
      width: 35px;
      height: 35px;
      border-radius: 50%;
      color: var(--sil-ui-blue);
      background: #eff5ff;
      box-shadow: none;
      font-size: 18px;
    }
    #react-root .sil-ui-shell .sidebar-logo-text { flex: 1; min-width: 0; align-self: center; line-height: 1.12; }
    #react-root .sil-ui-shell .sidebar-logo-text strong { color: #17285e; font-size: 12px; font-weight: 800; }
    #react-root .sil-ui-shell .sidebar-logo-text span { color: #7684a5; font-size: 10px; font-weight: 600; margin-top: 2px; }
    #react-root .sil-ui-shell .sidebar-collapse-button {
      display: grid;
      flex: 0 0 auto;
      width: 22px;
      height: 22px;
      place-items: center;
      border: 1px solid #e5eaf4;
      border-radius: 6px;
      color: #6b7fa7;
      background: #fff;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      transition: color 120ms ease, border-color 120ms ease, background 120ms ease;
    }
    #react-root .sil-ui-shell .sidebar-collapse-button:hover { color: var(--sil-ui-blue); border-color: #bdd1ff; background: #eff5ff; }
    #react-root .sil-ui-shell .sidebar-menu { gap: 3px; padding: 4px 0; }
    #react-root .sil-ui-shell .sidebar-menu button,
    #react-root .sil-ui-shell .sidebar-logout-button {
      min-height: 35px;
      gap: 10px;
      padding: 0 10px;
      border: 0;
      border-radius: 9px;
      color: #34466f;
      background: transparent;
      box-shadow: none;
      font-size: 11px;
      font-weight: 700;
      transform: none;
    }
    #react-root .sil-ui-shell .sidebar-menu button:hover { color: var(--sil-ui-blue); background: #eff5ff; box-shadow: none; transform: none; }
    #react-root .sil-ui-shell .sidebar-menu button.active { color: #fff; background: linear-gradient(90deg, #2b70ff, #2764ec); box-shadow: 0 5px 12px rgba(38, 99, 235, .2); }
    #react-root .sil-ui-shell .nav-icon { display: grid; width: 15px; height: 15px; place-items: center; flex: 0 0 15px; font-size: 0; }
    #react-root .sil-ui-shell .nav-icon svg { width: 15px; height: 15px; stroke-width: 2; }
    #react-root .sil-ui-shell .sidebar-draft-badge { margin-left: auto; min-width: 17px; padding: 1px 5px; border-radius: 99px; color: #fff; background: #f26f3d; font-size: 9px; text-align: center; }
    #react-root .sil-ui-shell .sidebar-profile {
      gap: 8px;
      padding: 9px 7px;
      border-radius: 9px;
      color: #304166;
      background: #f4f7fd;
      box-shadow: none;
    }
    #react-root .sil-ui-shell .sidebar-avatar,
    #react-root .sil-ui-header-avatar {
      display: grid;
      place-items: center;
      border-radius: 50%;
      color: #fff;
      background: #4b82f4;
      font-size: 11px;
      font-weight: 800;
      box-shadow: none;
    }
    #react-root .sil-ui-shell .sidebar-avatar { width: 28px; height: 28px; flex: 0 0 28px; }
    #react-root .sil-ui-shell .sidebar-profile-text strong { color: #233764; font-size: 11px; }
    #react-root .sil-ui-shell .sidebar-profile-text span { color: #8190ae; font-size: 9px; margin-top: 2px; }
    #react-root .sil-ui-shell .sidebar-logout-button { min-height: 34px; margin-top: 0; color: #ee5353; background: #fff; border: 1px solid #eef1f7; }
    #react-root .sil-ui-shell .sidebar-logout-button:hover { color: #d83b3b; background: #fff5f5; box-shadow: none; transform: none; }

    #react-root .sil-ui-shell.sidebar-collapsed .react-shell-sidebar { padding: 14px 8px 16px; align-items: center; }
    #react-root .sil-ui-shell.sidebar-collapsed .sidebar-logo-row { justify-content: center; padding: 4px 0 9px; }
    #react-root .sil-ui-shell.sidebar-collapsed .sidebar-logo-text,
    #react-root .sil-ui-shell.sidebar-collapsed .sidebar-profile-text,
    #react-root .sil-ui-shell.sidebar-collapsed .nav-label,
    #react-root .sil-ui-shell.sidebar-collapsed .sidebar-draft-badge { display: none; }
    #react-root .sil-ui-shell.sidebar-collapsed .sidebar-menu { width: 100%; align-items: center; }
    #react-root .sil-ui-shell.sidebar-collapsed .sidebar-menu button,
    #react-root .sil-ui-shell.sidebar-collapsed .sidebar-logout-button { width: 40px; min-height: 40px; justify-content: center; padding: 0; border-radius: 9px; }
    #react-root .sil-ui-shell.sidebar-collapsed .sidebar-profile { width: 40px; justify-content: center; padding: 5px; }

    #react-root .sil-ui-shell .react-shell-workspace { min-width: 0; display: flex; flex-direction: column; }
    #react-root .sil-ui-shell .react-shell-header {
      position: sticky;
      top: 0;
      z-index: 25;
      min-height: 58px;
      padding: 0 24px;
      gap: 16px;
      border: 0;
      border-bottom: 1px solid #e8edf6;
      background: rgba(255,255,255,.97);
      box-shadow: 0 1px 4px rgba(26, 52, 110, .035);
      backdrop-filter: none;
    }
    #react-root .sil-ui-shell .header-tool-left { display: flex; align-items: center; gap: 7px; flex: 0 0 auto; }
    #react-root .sil-ui-shell .shell-action-button,
    #react-root .sil-ui-shell .date-calendar-button {
      display: grid;
      width: 30px;
      height: 30px;
      place-items: center;
      padding: 0;
      border: 0;
      border-radius: 7px;
      color: #315189;
      background: transparent;
      box-shadow: none;
      font-size: 0;
    }
    #react-root .sil-ui-shell .shell-action-button:hover,
    #react-root .sil-ui-shell .date-calendar-button:hover { color: var(--sil-ui-blue); background: #eff5ff; transform: none; box-shadow: none; }
    #react-root .sil-ui-shell .shell-action-button svg,
    #react-root .sil-ui-shell .date-calendar-button svg { width: 16px; height: 16px; stroke-width: 2; }
    #react-root .sil-ui-shell .sidebar-drawer-toggle,
    #react-root .sil-ui-shell .sil-ui-header-brand { display: none; }
    #react-root .sil-ui-shell .header-search-wrap { order: 1; width: min(360px, 34vw); margin: 0; }
    #react-root .sil-ui-shell .header-search-wrap > span { position: absolute; z-index: 1; top: 9px; left: 10px; display: grid; width: 14px; height: 14px; place-items: center; color: #6b7fa7; }
    #react-root .sil-ui-shell .header-search-wrap > span svg { width: 14px; height: 14px; }
    #react-root .sil-ui-shell .header-search-wrap input {
      height: 32px;
      padding: 0 36px 0 31px;
      border: 1px solid #e5eaf4;
      border-radius: 8px;
      color: #263761;
      background: #fbfcff;
      box-shadow: none;
      font-size: 10px;
    }
    #react-root .sil-ui-shell .header-search-wrap input:focus { border-color: #89adff; outline: 2px solid rgba(80, 128, 247, .12); }
    #react-root .sil-ui-shell .header-search-wrap::after { content: "Ctrl + K"; position: absolute; top: 9px; right: 10px; color: #8a97b0; font-size: 8px; font-weight: 700; pointer-events: none; }
    #react-root .sil-ui-shell .header-search-results { top: 39px; border: 1px solid #e2e8f4; border-radius: 9px; box-shadow: 0 12px 28px rgba(28, 48, 94, .14); }
    #react-root .sil-ui-shell .react-shell-actions { margin-left: auto; display: flex; align-items: center; gap: 7px; }
    #react-root .sil-ui-shell .shell-date-time { display: flex; flex-direction: row-reverse; align-items: center; gap: 6px; padding-right: 9px; border-right: 1px solid #e9edf5; }
    #react-root .sil-ui-shell .shell-date-time-copy { display: flex; flex-direction: column; min-width: 126px; line-height: 1.2; }
    #react-root .sil-ui-shell .shell-device-date { color: #1d3470; font-size: 10px; font-weight: 800; }
    #react-root .sil-ui-shell .shell-device-time { color: #6e7fa6; font-size: 9px; font-weight: 600; }
    #react-root .sil-ui-header-avatar { width: 24px; height: 24px; font-size: 9px; }
    #react-root .sil-ui-header-user { display: flex; align-items: center; gap: 6px; padding-left: 3px; }
    #react-root .sil-ui-header-user-copy { display: flex; flex-direction: column; line-height: 1.1; }
    #react-root .sil-ui-header-user-copy strong { color: #203666; font-size: 10px; }
    #react-root .sil-ui-header-user-copy span { color: #8b98b0; font-size: 8px; }

    #react-root .sil-ui-shell .react-shell-main { flex: 1; padding: 18px 24px 28px; overflow: auto; background: var(--sil-ui-canvas); }
    #react-root .sil-ui-dashboard { width: min(100%, 1450px); margin: 0 auto; }
    #react-root .sil-ui-sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
    #react-root .sil-ui-dashboard .sil-ui-dashboard-topline { display: flex; align-items: center; justify-content: space-between; gap: 14px; margin: 0 0 15px; }
    #react-root .sil-ui-dashboard .sil-ui-dashboard-intro h1 { margin: 0; color: #10235b; font-size: clamp(19px, 1.55vw, 25px); line-height: 1.1; letter-spacing: -.025em; }
    #react-root .sil-ui-dashboard .sil-ui-dashboard-intro p { margin: 4px 0 0; color: #7080a3; font-size: 10px; font-weight: 600; }
    #react-root .sil-ui-dashboard .sil-ui-working-date { display: flex; align-items: center; gap: 8px; margin-top: 9px; }
    #react-root .sil-ui-dashboard .sil-ui-working-date-label { color: #8a97b0; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .03em; }
    #react-root .sil-ui-dashboard .sil-ui-working-date strong { color: #1c2d5c; font-size: 11px; font-weight: 800; }
    #react-root .sil-ui-dashboard .sil-ui-historical-chip { padding: 2px 8px; border-radius: 999px; color: #d17914; background: #fff4e1; font-size: 8px; font-weight: 800; text-transform: uppercase; letter-spacing: .03em; }
    #react-root .sil-ui-dashboard .sil-ui-dashboard-actions { display: flex; align-items: center; gap: 8px; }
    #react-root .sil-ui-dashboard .sil-ui-button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 31px;
      gap: 6px;
      padding: 0 11px;
      border: 1px solid #e4eaf5;
      border-radius: 7px;
      color: #335184;
      background: #fff;
      box-shadow: 0 2px 6px rgba(32, 57, 112, .05);
      font: inherit;
      font-size: 10px;
      font-weight: 750;
      cursor: pointer;
    }
    #react-root .sil-ui-dashboard .sil-ui-button:hover { color: #1f5ee8; border-color: #bdd1ff; background: #f8fbff; }
    #react-root .sil-ui-dashboard .sil-ui-button.primary { color: #fff; border-color: #316ced; background: #316ced; box-shadow: 0 5px 12px rgba(38, 99, 235, .22); }
    #react-root .sil-ui-dashboard .sil-ui-button svg { width: 13px; height: 13px; }
    #react-root .sil-ui-dashboard .sil-ui-date-picker { width: 136px; height: 31px; padding: 0 8px; border: 1px solid #dfe7f3; border-radius: 7px; color: #345082; background: #fff; font: inherit; font-size: 10px; }
    #react-root .sil-ui-dashboard .sil-ui-kpi-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px; }
    #react-root .sil-ui-dashboard .sil-ui-kpi-card { position: relative; min-width: 0; min-height: 101px; padding: 12px; border: 1px solid #e6ebf5; border-radius: 10px; color: #1c2d5c; background: #fff; box-shadow: 0 3px 10px rgba(31, 59, 117, .055); text-align: left; cursor: pointer; }
    #react-root .sil-ui-dashboard .sil-ui-kpi-card:hover { border-color: #c7d9ff; box-shadow: 0 6px 15px rgba(42, 91, 183, .10); }
    #react-root .sil-ui-dashboard .sil-ui-live-dot { position: absolute; top: 10px; right: 10px; width: 6px; height: 6px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 0 3px rgba(34, 197, 94, .15); }
    #react-root .sil-ui-dashboard .sil-ui-kpi-head { display: flex; align-items: center; gap: 7px; color: #6f7fa2; font-size: 9px; font-weight: 700; }
    #react-root .sil-ui-dashboard .sil-ui-kpi-icon { display: grid; width: 23px; height: 23px; place-items: center; border-radius: 6px; color: #2163ef; background: #edf4ff; }
    #react-root .sil-ui-dashboard .sil-ui-kpi-icon svg { width: 13px; height: 13px; }
    #react-root .sil-ui-dashboard .sil-ui-kpi-card.tone-purple .sil-ui-kpi-icon { color: #7b46e8; background: #f2edff; }
    #react-root .sil-ui-dashboard .sil-ui-kpi-card.tone-orange .sil-ui-kpi-icon { color: #ed8416; background: #fff5e7; }
    #react-root .sil-ui-dashboard .sil-ui-kpi-card.tone-green .sil-ui-kpi-icon { color: #23a65b; background: #ecfbf1; }
    #react-root .sil-ui-dashboard .sil-ui-kpi-card.tone-cyan .sil-ui-kpi-icon { color: #2599c8; background: #eaf8ff; }
    #react-root .sil-ui-dashboard .sil-ui-kpi-value { display: block; margin-top: 12px; overflow: hidden; color: #11255d; font-size: clamp(13px, 1.05vw, 17px); font-weight: 850; letter-spacing: -.025em; text-overflow: ellipsis; white-space: nowrap; }
    #react-root .sil-ui-dashboard .sil-ui-kpi-note { display: block; margin-top: 6px; color: #8692aa; font-size: 8px; font-weight: 600; }
    #react-root .sil-ui-dashboard .sil-ui-dashboard-chart-grid { display: grid; grid-template-columns: minmax(360px, 1.35fr) minmax(280px, .65fr); gap: 12px; margin-bottom: 12px; align-items: stretch; }
    #react-root .sil-ui-dashboard .sil-ui-chart { min-width: 0; }
    #react-root .sil-ui-dashboard .sil-ui-chart-svg { display: block; width: 100%; height: 118px; }
    #react-root .sil-ui-dashboard .sil-ui-chart-axis { display: flex; justify-content: space-between; margin-top: 4px; color: #97a3ba; font-size: 8px; font-weight: 700; }
    #react-root .sil-ui-dashboard .sil-ui-chart-note { margin: 8px 0 0; color: #8290a8; font-size: 8px; }
    #react-root .sil-ui-dashboard .sil-ui-chart-empty { padding: 30px 10px; color: #8290a8; font-size: 10px; text-align: center; }
    #react-root .sil-ui-dashboard .sil-ui-payment-panel { display: flex; flex-direction: column; }
    #react-root .sil-ui-dashboard .sil-ui-payment-summary-body { flex: 1; display: grid; grid-template-columns: minmax(150px, .42fr) minmax(0, .58fr); gap: 18px; align-items: center; padding: 6px 0; }
    #react-root .sil-ui-dashboard .sil-ui-payment-summary-footer { display: flex; gap: 18px; margin-top: 14px; padding-top: 13px; border-top: 1px solid #eef1f8; }
    #react-root .sil-ui-dashboard .sil-ui-payment-footer-stat { display: flex; flex-direction: column; gap: 3px; }
    #react-root .sil-ui-dashboard .sil-ui-payment-footer-stat span { color: #8a97b0; font-size: 8px; font-weight: 700; text-transform: uppercase; letter-spacing: .02em; }
    #react-root .sil-ui-dashboard .sil-ui-payment-footer-stat strong { color: #1c2d5c; font-size: 12px; font-weight: 850; }
    #react-root .sil-ui-dashboard .sil-ui-donut-wrap { display: flex; flex-direction: column; align-items: center; gap: 10px; }
    #react-root .sil-ui-dashboard .sil-ui-donut-svg { width: 100%; max-width: 152px; height: auto; }
    #react-root .sil-ui-dashboard .sil-ui-donut-total-value { fill: #11255d; font-size: 11px; font-weight: 850; }
    #react-root .sil-ui-dashboard .sil-ui-donut-total-label { fill: #8a97b0; font-size: 6.5px; font-weight: 700; }
    #react-root .sil-ui-dashboard .sil-ui-donut-legend { display: grid; gap: 4px; width: 100%; }
    #react-root .sil-ui-dashboard .sil-ui-donut-legend-row { display: flex; align-items: center; gap: 6px; color: #445a86; font-size: 8px; font-weight: 700; }
    #react-root .sil-ui-dashboard .sil-ui-donut-legend-row strong { margin-left: auto; color: #1c2d5c; }
    #react-root .sil-ui-dashboard .sil-ui-donut-swatch { width: 7px; height: 7px; border-radius: 2px; flex: 0 0 7px; }
    #react-root .sil-ui-dashboard .sil-ui-bar-chart { display: grid; gap: 9px; margin-bottom: 10px; }
    #react-root .sil-ui-dashboard .sil-ui-bar-row { display: grid; grid-template-columns: 70px minmax(0, 1fr) auto; align-items: center; gap: 9px; }
    #react-root .sil-ui-dashboard .sil-ui-bar-label { overflow: hidden; color: #56698e; font-size: 9px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
    #react-root .sil-ui-dashboard .sil-ui-bar-track { height: 8px; border-radius: 5px; background: #f0f3f9; overflow: hidden; }
    #react-root .sil-ui-dashboard .sil-ui-bar-fill { height: 100%; border-radius: 5px; transition: width 220ms ease; }
    #react-root .sil-ui-dashboard .sil-ui-bar-value { color: #1c2d5c; font-size: 9px; font-weight: 800; white-space: nowrap; }
    #react-root .sil-ui-dashboard .sil-ui-dashboard-main-grid { display: grid; grid-template-columns: minmax(360px, .92fr) minmax(420px, 1.08fr); gap: 12px; align-items: stretch; }
    #react-root .sil-ui-dashboard .sil-ui-dashboard-lower-grid { display: grid; grid-template-columns: minmax(440px, 1.1fr) minmax(280px, .9fr); gap: 12px; margin-top: 12px; }
    #react-root .sil-ui-dashboard .sil-ui-panel { min-width: 0; padding: 13px; border: 1px solid #e5ebf6; border-radius: 10px; background: #fff; box-shadow: 0 3px 10px rgba(31, 59, 117, .045); }
    #react-root .sil-ui-dashboard .sil-ui-panel-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 11px; }
    #react-root .sil-ui-dashboard .sil-ui-panel-header h2 { margin: 0; color: #183167; font-size: 12px; font-weight: 800; letter-spacing: -.01em; }
    #react-root .sil-ui-dashboard .sil-ui-panel-header p { margin: 3px 0 0; color: #8390a9; font-size: 8px; font-weight: 600; }
    #react-root .sil-ui-dashboard .sil-ui-panel-link { border: 0; padding: 0; color: #2466eb; background: transparent; font: inherit; font-size: 9px; font-weight: 750; cursor: pointer; }
    #react-root .sil-ui-dashboard .sil-ui-payment-grid { display: grid; grid-template-columns: 1fr; gap: 10px; }
    #react-root .sil-ui-dashboard .sil-ui-payment-card { display: flex; align-items: center; gap: 13px; min-width: 0; min-height: auto; padding: 14px 16px; border: 1px solid #eceaf9; border-radius: 10px; color: #233768; background: #fff; text-align: left; cursor: pointer; transition: border-color 120ms ease, background 120ms ease, box-shadow 120ms ease; }
    #react-root .sil-ui-dashboard .sil-ui-payment-card:hover { border-color: #cedcff; background: #fbfdff; box-shadow: 0 6px 16px rgba(42, 91, 183, .08); }
    #react-root .sil-ui-dashboard .sil-ui-payment-card .sil-ui-payment-icon { flex: 0 0 auto; display: grid; width: 30px; height: 30px; place-items: center; border-radius: 8px; color: #21a15e; background: #edf9f0; }
    #react-root .sil-ui-dashboard .sil-ui-payment-card.tone-purple .sil-ui-payment-icon { color: #7b47e8; background: #f3efff; }
    #react-root .sil-ui-dashboard .sil-ui-payment-card.tone-cyan .sil-ui-payment-icon { color: #258ec7; background: #e9f8ff; }
    #react-root .sil-ui-dashboard .sil-ui-payment-card svg { width: 15px; height: 15px; }
    #react-root .sil-ui-dashboard .sil-ui-payment-copy { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
    #react-root .sil-ui-dashboard .sil-ui-payment-label { color: #69799d; font-size: 9px; font-weight: 700; }
    #react-root .sil-ui-dashboard .sil-ui-payment-value { overflow: hidden; color: #15265a; font-size: clamp(13px, 1.1vw, 16px); font-weight: 850; text-overflow: ellipsis; white-space: nowrap; }
    #react-root .sil-ui-dashboard .sil-ui-payment-meta-col { flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; gap: 5px; }
    #react-root .sil-ui-dashboard .sil-ui-payment-meta { color: #8290aa; font-size: 8px; white-space: nowrap; }
    #react-root .sil-ui-dashboard .sil-ui-percent { display: inline-block; padding: 3px 6px; border-radius: 999px; color: #1d9a58; background: #eaf8ef; font-size: 8px; font-weight: 800; white-space: nowrap; }
    #react-root .sil-ui-dashboard .sil-ui-payment-card.tone-purple .sil-ui-percent { color: #7650d9; background: #efeaff; }
    #react-root .sil-ui-dashboard .sil-ui-payment-card.tone-cyan .sil-ui-percent { color: #2285bb; background: #e7f6ff; }
    #react-root .sil-ui-dashboard .sil-ui-table-wrap { overflow-x: auto; }
    #react-root .sil-ui-dashboard .sil-ui-table { width: 100%; min-width: 330px; border-collapse: collapse; color: #34466e; font-size: 9px; }
    #react-root .sil-ui-dashboard .sil-ui-table th { padding: 7px 8px; color: #345391; background: #f4f7fd; font-size: 8px; font-weight: 800; text-align: left; white-space: nowrap; }
    #react-root .sil-ui-dashboard .sil-ui-table th:first-child { border-radius: 5px 0 0 5px; }
    #react-root .sil-ui-dashboard .sil-ui-table th:last-child { border-radius: 0 5px 5px 0; }
    #react-root .sil-ui-dashboard .sil-ui-table td { padding: 7px 8px; border-bottom: 1px solid #f0f3f8; vertical-align: middle; }
    #react-root .sil-ui-dashboard .sil-ui-table tbody tr:last-child td { border-bottom: 0; }
    #react-root .sil-ui-dashboard .sil-ui-table tbody tr { transition: background 120ms ease; }
    #react-root .sil-ui-dashboard .sil-ui-table tbody tr:hover { background: #fafcff; }
    #react-root .sil-ui-dashboard .sil-ui-table tbody tr.sil-ui-row-clickable,
    #react-root .sil-ui-detail-modal .dashboard-table tbody tr.sil-ui-row-clickable { cursor: pointer; }
    #react-root .sil-ui-dashboard .sil-ui-table tbody tr.sil-ui-row-clickable:hover,
    #react-root .sil-ui-detail-modal .dashboard-table tbody tr.sil-ui-row-clickable:hover { background: #f6f9ff; }
    #react-root .sil-ui-dashboard .sil-ui-table .amount { text-align: right; white-space: nowrap; }
    #react-root .sil-ui-dashboard .sil-ui-status { display: inline-flex; padding: 2px 5px; border-radius: 999px; color: #278952; background: #e8f8ed; font-size: 8px; font-weight: 800; white-space: nowrap; }
    #react-root .sil-ui-dashboard .sil-ui-status.pending { color: #d17914; background: #fff4e1; }
    #react-root .sil-ui-dashboard .sil-ui-status.partial { color: #4a77d3; background: #e8efff; }
    #react-root .sil-ui-dashboard .sil-ui-alert-list { display: grid; gap: 7px; }
    #react-root .sil-ui-dashboard .sil-ui-alert { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 8px; align-items: center; min-height: 43px; padding: 7px; border-radius: 7px; background: #fafcff; }
    #react-root .sil-ui-dashboard .sil-ui-alert-icon { display: grid; width: 22px; height: 22px; place-items: center; border-radius: 6px; color: #e5831d; background: #fff3e3; }
    #react-root .sil-ui-dashboard .sil-ui-alert-icon.green { color: #20a35b; background: #e9f9ef; }
    #react-root .sil-ui-dashboard .sil-ui-alert-icon.blue { color: #2e6ce8; background: #eaf1ff; }
    #react-root .sil-ui-dashboard .sil-ui-alert-icon svg { width: 12px; height: 12px; }
    #react-root .sil-ui-dashboard .sil-ui-alert strong { display: block; color: #263965; font-size: 9px; }
    #react-root .sil-ui-dashboard .sil-ui-alert span { display: block; margin-top: 2px; color: #8390a8; font-size: 8px; }
    #react-root .sil-ui-dashboard .sil-ui-empty { padding: 22px 10px; color: #8290a8; font-size: 10px; text-align: center; }
    #react-root .sil-ui-dashboard .sil-ui-expense-stat-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 11px; }
    #react-root .sil-ui-dashboard .sil-ui-expense-stat { padding: 9px 10px; border: 1px solid #eef1f8; border-radius: 8px; background: #fafbfe; }
    #react-root .sil-ui-dashboard .sil-ui-expense-stat span { display: block; color: #8a97b0; font-size: 8px; font-weight: 700; }
    #react-root .sil-ui-dashboard .sil-ui-expense-stat strong { display: block; margin-top: 4px; color: #b0402f; font-size: 11px; font-weight: 850; }
    #react-root .sil-ui-dashboard .sil-ui-expense-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 11px; }
    #react-root .sil-ui-dashboard .sil-ui-expense-chip { padding: 3px 8px; border-radius: 999px; color: #b0402f; background: #fdf0ee; font-size: 8px; font-weight: 700; transition: background 120ms ease, transform 120ms ease; }
    #react-root .sil-ui-dashboard .sil-ui-expense-chip:hover { background: #fbe3df; transform: translateY(-1px); }
    #react-root .sil-ui-mobile-nav { display: none; }

    @media (max-width: 1439px) and (min-width: 1281px) {
      #react-root .sil-ui-shell { grid-template-columns: 185px minmax(0, 1fr); }
      #react-root .sil-ui-shell .react-shell-header { padding: 0 18px; }
      #react-root .sil-ui-shell .react-shell-main { padding: 16px 18px 25px; }
    }
    @media (max-width: 1280px) and (min-width: 1101px) {
      #react-root .sil-ui-shell { grid-template-columns: 65px minmax(0, 1fr); }
      #react-root .sil-ui-shell .react-shell-sidebar { padding: 13px 8px; align-items: center; }
      #react-root .sil-ui-shell .sidebar-logo-row { grid-template-columns: 35px; min-height: 43px; padding: 4px 0 9px; }
      #react-root .sil-ui-shell .sidebar-logo-text,
      #react-root .sil-ui-shell .sidebar-profile-text,
      #react-root .sil-ui-shell .nav-label,
      #react-root .sil-ui-shell .sidebar-draft-badge { display: none; }
      #react-root .sil-ui-shell .sidebar-menu { width: 100%; align-items: center; }
      #react-root .sil-ui-shell .sidebar-menu button,
      #react-root .sil-ui-shell .sidebar-logout-button { width: 38px; min-height: 38px; justify-content: center; padding: 0; border-radius: 9px; }
      #react-root .sil-ui-shell .sidebar-profile { width: 38px; justify-content: center; padding: 5px; }
      #react-root .sil-ui-shell .header-search-wrap { width: min(315px, 31vw); }
      #react-root .sil-ui-dashboard .sil-ui-kpi-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      #react-root .sil-ui-dashboard .sil-ui-dashboard-main-grid { grid-template-columns: 1fr 1fr; }
    }
    @media (max-width: 1100px) {
      #react-root .sil-ui-shell { display: block; }
      #react-root .sil-ui-shell .react-shell-sidebar { position: fixed; z-index: 90; top: 0; left: 0; width: min(250px, 76vw); transform: translateX(-105%); transition: transform 180ms ease; box-shadow: 12px 0 30px rgba(18, 38, 89, .14); }
      #react-root .sil-ui-shell.sidebar-drawer-open .react-shell-sidebar { transform: translateX(0); }
      #react-root .sil-ui-shell .sidebar-drawer-scrim { display: block; position: fixed; z-index: 80; inset: 0; opacity: 0; visibility: hidden; border: 0; background: rgba(9, 22, 56, .22); transition: opacity 180ms ease; }
      #react-root .sil-ui-shell.sidebar-drawer-open .sidebar-drawer-scrim { opacity: 1; visibility: visible; }
      #react-root .sil-ui-shell .sidebar-drawer-toggle { display: grid; }
      #react-root .sil-ui-shell .sidebar-collapse-button { display: none; }
      #react-root .sil-ui-shell .sil-ui-header-brand { display: grid; width: 28px; height: 28px; place-items: center; }
      #react-root .sil-ui-shell .sil-ui-header-brand .sidebar-logo-image { width: 25px; height: 25px; }
      #react-root .sil-ui-shell .react-shell-header { padding: 0 16px; }
      #react-root .sil-ui-dashboard .sil-ui-kpi-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (max-width: 760px) {
      #react-root .sil-ui-shell .react-shell-header { min-height: 54px; padding: 0 11px; gap: 7px; flex-wrap: wrap; }
      #react-root .sil-ui-shell .header-tool-left { gap: 2px; }
      #react-root .sil-ui-shell .calculator-button,
      #react-root .sil-ui-shell .clinical-services-button,
      #react-root .sil-ui-shell .shell-date-time,
      #react-root .sil-ui-shell .sil-ui-header-user-copy { display: none; }
      #react-root .sil-ui-shell .header-search-wrap { order: 5; width: 100%; margin: -2px 0 8px; }
      #react-root .sil-ui-shell .header-search-wrap input { height: 31px; }
      #react-root .sil-ui-shell .react-shell-main { padding: 15px 11px 78px; }
      #react-root .sil-ui-dashboard .sil-ui-dashboard-topline { align-items: flex-start; margin-bottom: 13px; }
      #react-root .sil-ui-dashboard .sil-ui-dashboard-intro h1 { font-size: 18px; }
      #react-root .sil-ui-dashboard .sil-ui-dashboard-intro p { max-width: 190px; font-size: 9px; }
      #react-root .sil-ui-dashboard .sil-ui-dashboard-actions .sil-ui-button:not(.primary) { display: none; }
      #react-root .sil-ui-dashboard .sil-ui-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      #react-root .sil-ui-dashboard .sil-ui-kpi-card { min-height: 92px; padding: 10px; }
      #react-root .sil-ui-dashboard .sil-ui-dashboard-chart-grid,
      #react-root .sil-ui-dashboard .sil-ui-dashboard-main-grid,
      #react-root .sil-ui-dashboard .sil-ui-dashboard-lower-grid { grid-template-columns: 1fr; gap: 10px; margin-top: 10px; }
      #react-root .sil-ui-dashboard .sil-ui-payment-summary-body { grid-template-columns: 1fr; }
      #react-root .sil-ui-dashboard .sil-ui-payment-grid { gap: 7px; }
      #react-root .sil-ui-dashboard .sil-ui-payment-card { min-height: 112px; padding: 10px 8px; }
      #react-root .sil-ui-dashboard .sil-ui-payment-value { font-size: 12px; }
      #react-root .sil-ui-dashboard .sil-ui-expense-stat-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      #react-root .sil-ui-mobile-nav { position: fixed; z-index: 70; right: 0; bottom: 0; left: 0; display: grid; grid-template-columns: repeat(4, 1fr); height: 58px; padding: 5px 7px max(5px, env(safe-area-inset-bottom)); border-top: 1px solid #e4eaf4; background: rgba(255,255,255,.98); box-shadow: 0 -3px 10px rgba(24, 49, 102, .05); }
      #react-root .sil-ui-mobile-nav button { display: grid; place-items: center; gap: 1px; border: 0; color: #7180a1; background: transparent; font: inherit; font-size: 8px; font-weight: 700; }
      #react-root .sil-ui-mobile-nav button.active { color: #2365ef; }
      #react-root .sil-ui-mobile-nav svg { width: 16px; height: 16px; }
    }
    @media (max-width: 400px) {
      #react-root .sil-ui-dashboard .sil-ui-kpi-value { font-size: 12px; }
      #react-root .sil-ui-dashboard .sil-ui-payment-label { font-size: 8px; }
      #react-root .sil-ui-dashboard .sil-ui-panel { padding: 11px; }
    }

    /* Audit preview (inside the shell-scoped Alerts & Notifications panel) */
    #react-root .sil-ui-dashboard .sil-ui-audit-preview { margin-top: 13px; padding-top: 12px; border-top: 1px solid #eef1f8; }
    #react-root .sil-ui-dashboard .sil-ui-audit-preview-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
    #react-root .sil-ui-dashboard .sil-ui-audit-preview-header h3 { margin: 0; color: #183167; font-size: 10px; font-weight: 800; }
    #react-root .sil-ui-dashboard .sil-ui-audit-rows { display: grid; gap: 2px; }
    #react-root .sil-ui-dashboard .sil-ui-audit-row {
      display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; gap: 8px; align-items: center;
      width: 100%; padding: 7px 8px; border: 0; border-radius: 7px; background: transparent;
      font: inherit; text-align: left; cursor: pointer; transition: background 120ms ease;
    }
    #react-root .sil-ui-dashboard .sil-ui-audit-row:hover { background: #f6f9ff; }
    #react-root .sil-ui-dashboard .sil-ui-audit-row:focus-visible { outline: 2px solid #6ea1ff; outline-offset: -2px; }
    #react-root .sil-ui-dashboard .sil-ui-audit-row-actor { overflow: hidden; color: #263965; font-size: 9px; font-weight: 750; text-overflow: ellipsis; white-space: nowrap; }
    #react-root .sil-ui-dashboard .sil-ui-audit-row-action { overflow: hidden; color: #6b7a9c; font-size: 8.5px; text-overflow: ellipsis; white-space: nowrap; }
    #react-root .sil-ui-dashboard .sil-ui-audit-row-time { color: #8a97b0; font-size: 8px; font-weight: 700; white-space: nowrap; }
    #react-root .sil-ui-dashboard .sil-ui-empty-compact { padding: 12px 8px; }

    /* Chart hover polish (still inside the shell-scoped dashboard) */
    #react-root .sil-ui-dashboard .sil-ui-chart-svg circle { transition: r 120ms ease; cursor: pointer; }
    #react-root .sil-ui-dashboard .sil-ui-chart-svg circle:hover { r: 4.5; }
    #react-root .sil-ui-dashboard .sil-ui-donut-svg circle { transition: opacity 120ms ease; cursor: pointer; }
    #react-root .sil-ui-dashboard .sil-ui-donut-svg:hover circle { opacity: .45; }
    #react-root .sil-ui-dashboard .sil-ui-donut-svg circle:hover { opacity: 1 !important; }
    #react-root .sil-ui-dashboard .sil-ui-bar-fill { cursor: pointer; }
    #react-root .sil-ui-dashboard .sil-ui-bar-row:hover .sil-ui-bar-fill { filter: brightness(1.08); box-shadow: 0 0 0 1px rgba(31, 59, 117, .12) inset; }
    #react-root .sil-ui-dashboard .sil-ui-panel-link { transition: color 120ms ease; }
    #react-root .sil-ui-dashboard .sil-ui-panel-link:hover { color: #1147c9; text-decoration: underline; }

    /* --- Dashboard modals (portaled to document.body, outside #react-root) ---
       Scoped off .sil-ui-modal-overlay, a marker class added only to the
       Dashboard's own modals (PaymentMethodModal/QuickStatModal/
       ExpenseProfitModal/DashboardDetailModal/AdminAccessRequiredModal) -
       never to the shared .modal-overlay/.dashboard-stat-modal classes other
       modules also use, so this redesign cannot leak into Records/Billing/
       Inventory/etc. modals. */
    .sil-ui-modal-overlay { background: rgba(10, 22, 55, .4) !important; backdrop-filter: blur(6px) saturate(1.02) !important; -webkit-backdrop-filter: blur(6px) saturate(1.02) !important; }
    .sil-ui-modal-overlay .dashboard-stat-modal {
      width: min(880px, 92vw) !important;
      max-width: 92vw !important;
      max-height: min(680px, calc(100vh - 64px)) !important;
      min-height: 0 !important;
      border: 1px solid #e7ecf7 !important;
      border-radius: 16px !important;
      padding: 20px 22px !important;
      gap: 14px !important;
      color: #14234e !important;
      background: #ffffff !important;
      box-shadow: 0 24px 60px rgba(15, 35, 80, .18), 0 2px 8px rgba(15, 35, 80, .06) !important;
    }
    .sil-ui-modal-overlay .dashboard-modal-header { position: relative; flex: 0 0 auto; display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 0 38px 13px 0; border-bottom: 1px solid #eef1f8; }
    .sil-ui-modal-overlay .dashboard-modal-header h3 { margin: 0; color: #10235b; font-size: 15px; font-weight: 800; letter-spacing: -.01em; }
    .sil-ui-modal-overlay .dashboard-modal-header p,
    .sil-ui-modal-overlay .dashboard-modal-header .module-muted { margin: 4px 0 0; color: #7080a3; font-size: 10px; font-weight: 600; }
    .sil-ui-modal-overlay .sil-ui-modal-close {
      position: absolute;
      top: -2px;
      right: -2px;
      display: grid;
      width: 28px;
      height: 28px;
      place-items: center;
      border: 1px solid #e5eaf4;
      border-radius: 8px;
      color: #6b7fa7;
      background: #fff;
      font: inherit;
      font-size: 16px;
      line-height: 1;
      cursor: pointer;
      transition: color 120ms ease, border-color 120ms ease, background 120ms ease;
    }
    .sil-ui-modal-overlay .sil-ui-modal-close:hover { color: #d83b3b; border-color: #f3c6c6; background: #fff5f5; }
    .sil-ui-modal-overlay button:focus-visible,
    .sil-ui-modal-overlay [tabindex]:focus-visible,
    .sil-ui-modal-overlay input:focus-visible { outline: 2px solid #6ea1ff; outline-offset: 2px; }
    .sil-ui-modal-overlay .dashboard-help-text { margin: 0; padding: 9px 12px; border-radius: 9px; color: #56698e; background: #f6f8fc; font-size: 10px; font-weight: 600; }
    .sil-ui-modal-overlay .dashboard-modal-table-wrap { flex: 1 1 auto !important; min-height: 0 !important; border: 1px solid #eef1f8 !important; border-radius: 12px !important; box-shadow: none !important; }
    .sil-ui-modal-overlay .dashboard-table { width: 100%; border-collapse: separate; border-spacing: 0; color: #34466e; font-size: 11px; }
    .sil-ui-modal-overlay .dashboard-table thead th {
      position: sticky;
      top: 0;
      z-index: 1;
      padding: 10px 12px;
      color: #345391;
      background: #f4f7fd;
      font-size: 9px;
      font-weight: 800;
      text-align: left;
      white-space: nowrap;
      border-bottom: 1px solid #e7ecf7;
    }
    .sil-ui-modal-overlay .dashboard-table tbody td { padding: 10px 12px; border-bottom: 1px solid #f0f3f8; vertical-align: middle; }
    .sil-ui-modal-overlay .dashboard-table tbody tr:last-child td { border-bottom: 0; }
    /* Root cause of the harsh hover flash: a much older, non-#react-root-
       scoped legacy rule (".dashboard-table tbody tr:hover, ...tr.selected-row
       { background:#1e40ff !important; color:#fff !important; transform:
       translateY(-2px); }", with background/color absent from that rule's own
       transition list) still matches these Dashboard modals because they are
       portaled to document.body, outside #react-root - so the app's later,
       softer "#eff6ff" hover refinement (which IS #react-root-scoped) never
       reaches them. It also collapses hover and selected-row into one
       identical rule. The overrides below target both the <tr> and its <td>s
       directly (not just <td>, so nothing depends on cell-vs-row paint
       order), beat that legacy rule on specificity (.sil-ui-modal-overlay
       adds a class the legacy selector doesn't have) with matching
       !important, and explicitly separate "hover" (transient, mouse-driven)
       from "selected-row" (the persistent click-to-mark state App.jsx's
       global row-click handler already toggles on these same tables) so
       neither is silently reusing the other's treatment. */
    .sil-ui-modal-overlay .dashboard-table tbody tr {
      cursor: default;
      transition: background-color 160ms ease, color 160ms ease, box-shadow 160ms ease !important;
    }
    .sil-ui-modal-overlay .dashboard-table tbody tr:hover,
    .sil-ui-modal-overlay .dashboard-table tbody tr:hover td {
      background: #f5f8ff !important;
      color: #14234e !important;
      box-shadow: none !important;
      transform: none !important;
    }
    .sil-ui-modal-overlay .dashboard-table tbody tr:hover strong { color: #14234e !important; }
    .sil-ui-modal-overlay .dashboard-table tbody tr.selected-row,
    .sil-ui-modal-overlay .dashboard-table tbody tr.selected-row td {
      background: rgba(37, 101, 245, .1) !important;
      color: #14234e !important;
      box-shadow: inset 3px 0 0 #2f65f5 !important;
      transform: none !important;
    }
    .sil-ui-modal-overlay .dashboard-table tbody tr.selected-row strong { color: #14234e !important; }
    .sil-ui-modal-overlay .dashboard-table tbody tr.sil-ui-row-clickable { cursor: pointer; }
    .sil-ui-modal-overlay .dashboard-table tbody tr.sil-ui-row-clickable:focus-visible {
      outline: 2px solid #6ea1ff;
      outline-offset: -2px;
    }
    .sil-ui-modal-overlay .sil-ui-row-number-cell {
      width: 48px;
      color: #97a3ba;
      font-size: 9px;
      font-weight: 700;
      text-align: center !important;
    }
    @media (prefers-reduced-motion: reduce) {
      .sil-ui-modal-overlay .dashboard-table tbody tr,
      .sil-ui-modal-overlay .dashboard-table tbody tr:hover,
      .sil-ui-modal-overlay .dashboard-table tbody tr:hover td {
        transition: none !important;
      }
    }
    .sil-ui-modal-overlay .dashboard-empty {
      display: grid;
      place-items: center;
      min-height: 160px;
      padding: 20px;
      border: 1px dashed #e5eaf4;
      border-radius: 12px;
      color: #8290a8;
      background: #fafbfe;
      font-size: 11px;
      text-align: center;
    }
    .sil-ui-modal-overlay .module-stat-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
    .sil-ui-modal-overlay .module-stat-card { padding: 12px 14px; border: 1px solid #eef1f8; border-radius: 10px; background: #fafbfe; }
    .sil-ui-modal-overlay .module-stat-label { color: #8a97b0; font-size: 8px; font-weight: 700; text-transform: uppercase; letter-spacing: .02em; }
    .sil-ui-modal-overlay .module-stat-value { margin-top: 5px; color: #1c2d5c; font-size: 14px; font-weight: 850; }
    .sil-ui-modal-overlay .modal-footer-actions { flex: 0 0 auto; display: flex; justify-content: flex-end; gap: 10px; padding-top: 2px; }
    .sil-ui-modal-overlay .react-primary-button { border: 0; border-radius: 8px; padding: 8px 16px; color: #fff; background: #316ced; font: inherit; font-size: 11px; font-weight: 750; cursor: pointer; transition: background 120ms ease; }
    .sil-ui-modal-overlay .react-primary-button:hover { background: #1f5ee8; }
    .sil-ui-modal-overlay .sil-ui-modal-pagination { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex: 0 0 auto; padding-top: 4px; }
    .sil-ui-modal-overlay .sil-ui-modal-pagination-label { color: #7080a3; font-size: 10px; font-weight: 600; }
    .sil-ui-modal-overlay .sil-ui-modal-pagination-controls { display: flex; gap: 8px; }
    .sil-ui-modal-overlay .sil-ui-modal-pagination-controls .sil-ui-button { min-height: 28px; padding: 0 12px; border: 1px solid #e4eaf5; border-radius: 7px; color: #335184; background: #fff; font: inherit; font-size: 10px; font-weight: 700; cursor: pointer; transition: color 120ms ease, border-color 120ms ease, background 120ms ease; }
    .sil-ui-modal-overlay .sil-ui-modal-pagination-controls .sil-ui-button:hover:not(:disabled) { color: #1f5ee8; border-color: #bdd1ff; background: #f8fbff; }
    .sil-ui-modal-overlay .sil-ui-modal-pagination-controls .sil-ui-button:disabled { color: #b7c0d4; cursor: default; }
    .sil-ui-message-modal { max-height: none !important; }
    .sil-ui-message-modal p { margin: 0; color: #445a86; font-size: 11px; line-height: 1.55; }
    .sil-ui-modal-overlay .sil-ui-audit-action-badge {
      display: inline-block; margin-bottom: 14px; padding: 4px 11px; border-radius: 999px;
      color: #2163ef; background: #edf4ff; font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: .03em;
    }
    .sil-ui-modal-overlay .sil-ui-audit-detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 16px; margin-bottom: 16px; padding-bottom: 16px; border-bottom: 1px solid #eef1f8; }
    .sil-ui-modal-overlay .sil-ui-audit-detail-grid span { display: block; color: #8a97b0; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .02em; }
    .sil-ui-modal-overlay .sil-ui-audit-detail-grid strong { display: block; margin-top: 4px; color: #1c2d5c; font-size: 12px; font-weight: 750; }
    .sil-ui-modal-overlay .sil-ui-audit-detail-notes > span { display: block; margin-bottom: 8px; color: #8a97b0; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .02em; }
    .sil-ui-modal-overlay .sil-ui-audit-detail-notes p { margin: 0; padding: 12px 13px; border: 1px solid #eef1f8; border-radius: 10px; background: #fafbfe; color: #34466e; font-size: 11px; line-height: 1.55; white-space: pre-wrap; }
    .sil-ui-modal-overlay .sil-ui-audit-details-json { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 6px 12px; margin: 0; padding: 12px 13px; border: 1px solid #eef1f8; border-radius: 10px; background: #fafbfe; }
    .sil-ui-modal-overlay .sil-ui-audit-details-json dt { color: #8a97b0; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .02em; }
    .sil-ui-modal-overlay .sil-ui-audit-details-json dd { margin: 0; overflow-wrap: anywhere; color: #34466e; font-size: 11px; }
    @media (max-width: 860px) {
      .sil-ui-modal-overlay .dashboard-stat-modal {
        width: calc(100vw - 24px) !important;
        max-width: calc(100vw - 24px) !important;
        max-height: calc(100vh - 24px) !important;
        min-height: 0 !important;
        border-radius: 14px !important;
        padding: 16px !important;
      }
      .sil-ui-modal-overlay .module-stat-grid { grid-template-columns: 1fr; }
    }
  `;
  document.head.appendChild(style);
}

module.exports = { applySilhouetteUiStyles };
