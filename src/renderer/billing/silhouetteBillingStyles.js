"use strict";

/**
 * Billing's presentation-only visual layer, matching the Dashboard's
 * premium CRM redesign. Every rule here is scoped under `.sil-ui-billing`
 * (a marker class added only to Billing's own root div) rather than the
 * bare `.billing-*`/`.react-billing` class names those rules restyle -
 * those classes are also used by Clinical Services (ReactClinicalServicesModule.js),
 * so restyling them unscoped would silently redesign that page too. No
 * Billing logic, calculation, or persistence code is touched by this file.
 */
function applySilhouetteBillingStyles() {
  if (typeof document === "undefined" || document.getElementById("silhouette-billing-styles")) return;
  const style = document.createElement("style");
  style.id = "silhouette-billing-styles";
  style.textContent = `
    /* --- Shell / layout --- */
    #react-root .sil-ui-shell .react-billing.sil-ui-billing {
      background: transparent;
      box-shadow: none;
      border-radius: 0;
      padding: 0;
      animation: none;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-workspace {
      width: min(100%, 1450px);
      margin: 0 auto;
      background: transparent;
      box-shadow: none;
      border-radius: 0;
      padding: 0;
    }
    #react-root .sil-ui-shell .sil-ui-billing h2 { display: none; }

    /* --- Page header --- */
    #react-root .sil-ui-shell .sil-ui-billing-topline { display: flex; align-items: center; justify-content: space-between; gap: 14px; margin: 0 0 15px; }
    #react-root .sil-ui-shell .sil-ui-billing-intro h1 { margin: 0; color: #10235b; font-size: clamp(19px, 1.55vw, 25px); line-height: 1.1; letter-spacing: -.025em; }
    #react-root .sil-ui-shell .sil-ui-billing-intro p { margin: 4px 0 0; color: #7080a3; font-size: 10px; font-weight: 600; }
    #react-root .sil-ui-shell .sil-ui-working-date { display: flex; align-items: center; gap: 8px; margin-top: 9px; }
    #react-root .sil-ui-shell .sil-ui-working-date-label { color: #8a97b0; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .03em; }
    #react-root .sil-ui-shell .sil-ui-working-date strong { color: #1c2d5c; font-size: 11px; font-weight: 800; }
    #react-root .sil-ui-shell .sil-ui-billing-actions .sil-ui-button {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      min-height: 32px; padding: 0 13px;
      border: 1px solid #e4eaf5; border-radius: 8px;
      color: #335184; background: #fff; box-shadow: 0 2px 6px rgba(32, 57, 112, .05);
      font: inherit; font-size: 10px; font-weight: 750; cursor: pointer;
      transition: color 140ms ease, border-color 140ms ease, background 140ms ease;
    }
    #react-root .sil-ui-shell .sil-ui-billing-actions .sil-ui-button:hover { color: #1f5ee8; border-color: #bdd1ff; background: #f8fbff; }

    /* --- Stepper --- */
    #react-root .sil-ui-shell .sil-ui-billing .billing-stepper {
      display: flex; align-items: center; gap: 10px;
      margin: 0 0 16px; padding: 12px 16px;
      border: 1px solid #e6ebf5; border-radius: 12px; background: #fff;
      box-shadow: 0 3px 10px rgba(31, 59, 117, .045);
      position: relative;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-stepper-line { display: none; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-step { display: flex; align-items: center; gap: 9px; flex: 1 1 0; min-width: 0; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-step:not(:last-child)::after {
      content: ""; flex: 1 1 auto; height: 1px; margin: 0 6px; background: #e6ebf5;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-step-marker {
      display: grid; place-items: center; flex: 0 0 auto;
      width: 26px; height: 26px; border-radius: 50%;
      color: #97a3ba; background: #f4f7fd; border: 1px solid #e6ebf5;
      transition: color 160ms ease, background 160ms ease, border-color 160ms ease;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-step-marker svg { width: 13px; height: 13px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-step.active .billing-step-marker { color: #fff; background: #2563eb; border-color: #2563eb; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-step.completed .billing-step-marker { color: #fff; background: #23a65b; border-color: #23a65b; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-step-copy { min-width: 0; display: none; flex-direction: column; line-height: 1.2; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-step-copy strong { overflow: hidden; color: #34466f; font-size: 10px; font-weight: 750; text-overflow: ellipsis; white-space: nowrap; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-step.active .billing-step-copy strong { color: #10235b; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-step-copy span { color: #97a3ba; font-size: 8px; font-weight: 600; }
    @media (min-width: 761px) {
      #react-root .sil-ui-shell .sil-ui-billing .billing-step-copy { display: flex; }
    }

    /* --- Layout grid: main workspace + sticky Bill Summary --- */
    #react-root .sil-ui-shell .sil-ui-billing-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 340px); gap: 14px; align-items: start; }
    #react-root .sil-ui-shell .sil-ui-billing-main { min-width: 0; }
    #react-root .sil-ui-shell .sil-ui-bill-summary { position: sticky; top: 14px; }

    /* --- Card / panel base --- */
    #react-root .sil-ui-shell .sil-ui-billing .billing-glass-card,
    #react-root .sil-ui-shell .sil-ui-billing .billing-step-panel {
      border: 1px solid #e5ebf6; border-radius: 12px; background: #fff;
      box-shadow: 0 3px 10px rgba(31, 59, 117, .045);
      backdrop-filter: none;
      padding: 18px;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-vip-active.billing-step-panel { border-color: #f3d9a8; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-section-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 15px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-section-title-wrap { display: flex; align-items: flex-start; gap: 11px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-section-icon { display: grid; flex: 0 0 auto; width: 32px; height: 32px; place-items: center; border-radius: 9px; color: #2163ef; background: #edf4ff; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-section-icon svg { width: 16px; height: 16px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-section-header h3 { margin: 0; color: #10235b; font-size: 14px; font-weight: 800; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-section-header p { margin: 3px 0 0; color: #7080a3; font-size: 10px; font-weight: 600; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-header-art { display: none; }

    /* --- Form fields --- */
    #react-root .sil-ui-shell .sil-ui-billing .billing-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 14px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-field,
    #react-root .sil-ui-shell .sil-ui-billing .billing-combobox-field { display: flex; flex-direction: column; gap: 6px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-field-top { display: flex; align-items: center; justify-content: space-between; color: #445a86; font-size: 10px; font-weight: 700; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-add-mini,
    #react-root .sil-ui-shell .sil-ui-billing .billing-inline-icon-button {
      display: grid; place-items: center; width: 20px; height: 20px;
      border: 1px solid #e4eaf5; border-radius: 6px; color: #335184; background: #fff; cursor: pointer;
      transition: color 140ms ease, border-color 140ms ease, background 140ms ease;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-add-mini svg,
    #react-root .sil-ui-shell .sil-ui-billing .billing-inline-icon-button svg { width: 11px; height: 11px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-add-mini:hover,
    #react-root .sil-ui-shell .sil-ui-billing .billing-inline-icon-button:hover { color: #1f5ee8; border-color: #bdd1ff; background: #f8fbff; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-input-shell {
      display: flex; align-items: center; gap: 8px;
      height: 36px; padding: 0 11px;
      border: 1px solid #dfe7f3; border-radius: 10px; background: #fff;
      transition: border-color 140ms ease, box-shadow 140ms ease;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-input-shell:focus-within { border-color: #6ea1ff; box-shadow: 0 0 0 3px rgba(80, 128, 247, .14); }
    #react-root .sil-ui-shell .sil-ui-billing .billing-input-icon { display: grid; place-items: center; flex: 0 0 auto; color: #7f8db3; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-input-icon svg { width: 14px; height: 14px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-input-shell input {
      flex: 1; min-width: 0; height: 100%; border: 0; background: transparent;
      color: #1c2d5c; font: inherit; font-size: 12px; outline: none;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-input-shell input::placeholder { color: #a6b0c6; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-input-shell input[readOnly] { color: #6f7fa2; }

    /* --- PR combobox dropdown --- */
    #react-root .sil-ui-shell .sil-ui-billing .billing-combobox { position: relative; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-pr-dropdown {
      position: absolute; z-index: 40; top: calc(100% + 6px); left: 0; right: 0;
      max-height: 240px; overflow-y: auto;
      border: 1px solid #e2e8f4; border-radius: 10px; background: #fff;
      box-shadow: 0 16px 34px rgba(28, 48, 94, .14);
      padding: 6px;
    }
    #react-root .sil-ui-shell .sil-ui-billing .pr-suggestion-item {
      display: flex; flex-direction: column; gap: 2px; width: 100%;
      padding: 8px 10px; border: 0; border-radius: 8px; background: transparent;
      text-align: left; cursor: pointer; transition: background 120ms ease;
    }
    #react-root .sil-ui-shell .sil-ui-billing .pr-suggestion-item strong { color: #1c2d5c; font-size: 11px; }
    #react-root .sil-ui-shell .sil-ui-billing .pr-suggestion-item span { color: #8290aa; font-size: 9px; }
    #react-root .sil-ui-shell .sil-ui-billing .pr-suggestion-item:hover,
    #react-root .sil-ui-shell .sil-ui-billing .pr-suggestion-item.active { background: #f5f8ff; }
    #react-root .sil-ui-shell .sil-ui-billing .pr-suggestion-item mark { background: #fff3c4; color: inherit; border-radius: 3px; padding: 0 1px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-pr-empty { padding: 8px 10px; color: #97a3ba; font-size: 9px; }

    /* --- Actions row --- */
    #react-root .sil-ui-shell .sil-ui-billing .billing-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 18px; padding-top: 16px; border-top: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-primary-action,
    #react-root .sil-ui-shell .sil-ui-billing .billing-secondary-action {
      display: inline-flex; align-items: center; gap: 7px;
      min-height: 36px; padding: 0 16px;
      border-radius: 9px; font: inherit; font-size: 11px; font-weight: 750; cursor: pointer;
      transition: color 140ms ease, background 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-primary-action svg,
    #react-root .sil-ui-shell .sil-ui-billing .billing-secondary-action svg { width: 14px; height: 14px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-primary-action {
      border: 1px solid #316ced; color: #fff; background: #316ced; box-shadow: 0 5px 12px rgba(38, 99, 235, .22);
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-primary-action:hover { background: #1f5ee8; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-primary-action:disabled { opacity: .6; cursor: default; box-shadow: none; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-secondary-action { border: 1px solid #e4eaf5; color: #335184; background: #fff; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-secondary-action:hover { color: #1f5ee8; border-color: #bdd1ff; background: #f8fbff; }
    #react-root .sil-ui-shell .sil-ui-billing .sil-ui-draft-save-button { color: #56698e; }
    #react-root .sil-ui-shell .sil-ui-billing .sil-ui-draft-save-button:disabled { opacity: .65; cursor: default; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-security-note { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; color: #97a3ba; font-size: 9px; font-weight: 600; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-security-note svg { width: 12px; height: 12px; }
    #react-root .sil-ui-shell .sil-ui-billing .module-error { margin-top: 10px; padding: 9px 12px; border: 1px solid #f3c6c6; border-radius: 9px; color: #b0402f; background: #fdf0ee; font-size: 10px; font-weight: 700; }

    /* --- VIP --- */
    #react-root .sil-ui-shell .sil-ui-billing .billing-vip-toggle {
      display: inline-flex; align-items: center; gap: 6px; margin-left: auto;
      min-height: 32px; padding: 0 13px;
      border: 1px solid #e4eaf5; border-radius: 999px; color: #335184; background: #fff;
      font: inherit; font-size: 10px; font-weight: 750; cursor: pointer;
      transition: color 140ms ease, background 140ms ease, border-color 140ms ease;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-vip-toggle.active { color: #92660c; background: #fff6e0; border-color: #f0d693; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-vip-toggle:hover { border-color: #bdd1ff; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-vip-warning {
      display: flex; flex-direction: column; gap: 2px; margin-bottom: 12px; padding: 10px 13px;
      border: 1px solid #f0d693; border-radius: 9px; color: #92660c; background: #fff8e8;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-vip-warning strong { font-size: 10px; font-weight: 800; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-vip-warning span { font-size: 9px; font-weight: 600; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-original-price { display: block; margin-top: 2px; color: #97a3ba; font-size: 8px; text-decoration: line-through; }
    #react-root .sil-ui-shell .sil-ui-billing .vip-override-field { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; }
    #react-root .sil-ui-shell .sil-ui-billing .vip-override-field span { color: #92660c; font-size: 8px; font-weight: 700; }
    #react-root .sil-ui-shell .sil-ui-billing .vip-override-input { width: 100px; height: 28px; padding: 0 8px; border: 1px solid #f0d693; border-radius: 7px; color: #6a4a08; background: #fffaf0; font: inherit; font-size: 11px; text-align: right; }
    #react-root .sil-ui-shell .sil-ui-billing .sil-ui-vip-badge {
      padding: 3px 9px; border-radius: 999px; color: #92660c; background: #fff6e0; border: 1px solid #f0d693;
      font-size: 8px; font-weight: 800; text-transform: uppercase; letter-spacing: .03em;
    }

    /* --- Services toolbar / category pills / search results --- */
    #react-root .sil-ui-shell .sil-ui-billing .billing-services-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 12px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-search-shell {
      display: flex; align-items: center; gap: 9px; flex: 1 1 260px; min-width: 0;
      height: 38px; padding: 0 13px;
      border: 1px solid #dfe7f3; border-radius: 10px; background: #fff;
      color: #7f8db3; transition: border-color 140ms ease, box-shadow 140ms ease;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-search-shell:focus-within { border-color: #6ea1ff; box-shadow: 0 0 0 3px rgba(80, 128, 247, .14); }
    #react-root .sil-ui-shell .sil-ui-billing .billing-search-shell svg { width: 15px; height: 15px; flex: 0 0 auto; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-search-shell input { flex: 1; min-width: 0; height: 100%; border: 0; background: transparent; color: #1c2d5c; font: inherit; font-size: 12px; outline: none; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-search-shell input::placeholder { color: #a6b0c6; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-category-back {
      display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px;
      border: 1px solid #e4eaf5; border-radius: 8px; color: #335184; background: #fff;
      font: inherit; font-size: 10px; font-weight: 700; cursor: pointer;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-category-back svg { width: 12px; height: 12px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-category-back:hover { color: #1f5ee8; border-color: #bdd1ff; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-category-pills { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 12px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-category-pills button {
      height: 28px; padding: 0 13px; border: 1px solid #e4eaf5; border-radius: 999px;
      color: #56698e; background: #fff; font: inherit; font-size: 10px; font-weight: 700; cursor: pointer;
      transition: color 140ms ease, background 140ms ease, border-color 140ms ease;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-category-pills button:hover { border-color: #bdd1ff; color: #1f5ee8; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-category-pills button.active { color: #fff; background: #2563eb; border-color: #2563eb; }

    #react-root .sil-ui-shell .sil-ui-billing .billing-services-layout { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(240px, .9fr); gap: 14px; align-items: start; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-service-cards { display: flex; flex-direction: column; gap: 6px; max-height: 480px; overflow-y: auto; padding-right: 2px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-service-card {
      display: flex; align-items: center; gap: 11px; width: 100%;
      min-height: 46px; padding: 9px 12px;
      border: 1px solid #eceff6; border-radius: 10px; background: #fff;
      text-align: left; cursor: pointer;
      transition: background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-service-card:hover { background: #f7faff; border-color: #d9e5fb; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-service-card.selected { background: #eef5ff; border-color: #bdd1ff; box-shadow: inset 2px 0 0 #2563eb; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-service-card-icon { display: grid; flex: 0 0 auto; width: 26px; height: 26px; place-items: center; border-radius: 7px; color: #2163ef; background: #edf4ff; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-service-card.selected .billing-service-card-icon { color: #fff; background: #23a65b; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-service-card-icon svg { width: 13px; height: 13px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-service-card-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-service-card-main strong { overflow: hidden; color: #1c2d5c; font-size: 11px; font-weight: 750; text-overflow: ellipsis; white-space: nowrap; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-service-card-main small { color: #8290aa; font-size: 9px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-service-card-price { flex: 0 0 auto; color: #1c2d5c; font-size: 11px; font-weight: 800; }

    /* --- Selected services list (Step 2's own aside) --- */
    #react-root .sil-ui-shell .sil-ui-billing .billing-selected-summary { border: 1px solid #eceff6; border-radius: 10px; background: #fafbfe; padding: 13px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-summary-head { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 10px; padding-bottom: 10px; border-bottom: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-summary-head > div { display: flex; flex-direction: column; gap: 2px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-summary-head span { color: #8a97b0; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .02em; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-summary-head > div > strong { color: #1c2d5c; font-size: 13px; font-weight: 850; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-summary-head > strong { color: #1c2d5c; font-size: 14px; font-weight: 850; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-selected-list { display: flex; flex-direction: column; gap: 2px; max-height: 300px; overflow-y: auto; margin-bottom: 12px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-selected-row {
      display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; align-items: center; gap: 9px;
      padding: 8px 6px; border-radius: 8px; transition: background 120ms ease;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-selected-row:hover { background: #f6f9ff; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-selected-row .sil-ui-row-number-cell { color: #97a3ba; font-size: 9px; font-weight: 700; text-align: center; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-selected-row > div:first-child { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-selected-row > div:first-child > strong { overflow: hidden; color: #1c2d5c; font-size: 11px; font-weight: 750; text-overflow: ellipsis; white-space: nowrap; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-selected-row > div:first-child > span { color: #8290aa; font-size: 9px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-selected-price { display: flex; align-items: center; gap: 8px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-selected-price > strong { color: #1c2d5c; font-size: 11px; font-weight: 800; white-space: nowrap; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-selected-price button {
      display: grid; place-items: center; width: 24px; height: 24px; flex: 0 0 auto;
      border: 1px solid #f3c6c6; border-radius: 7px; color: #d9534f; background: #fff; cursor: pointer;
      transition: color 140ms ease, background 140ms ease, border-color 140ms ease;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-selected-price button svg { width: 11px; height: 11px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-selected-price button:hover { color: #fff; background: #d9534f; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-empty-state { padding: 20px 10px; color: #97a3ba; font-size: 10px; text-align: center; }

    #react-root .sil-ui-shell .sil-ui-billing .billing-discount-field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-discount-field span { color: #445a86; font-size: 10px; font-weight: 700; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-discount-field input {
      height: 34px; padding: 0 11px; border: 1px solid #dfe7f3; border-radius: 9px;
      color: #1c2d5c; background: #fff; font: inherit; font-size: 12px;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-discount-field input:focus { outline: none; border-color: #6ea1ff; box-shadow: 0 0 0 3px rgba(80, 128, 247, .14); }
    #react-root .sil-ui-shell .sil-ui-billing .billing-total-lines { display: flex; flex-direction: column; gap: 6px; padding-top: 11px; border-top: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-total-lines > div { display: flex; align-items: center; justify-content: space-between; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-total-lines span { color: #8a97b0; font-size: 9px; font-weight: 700; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-total-lines strong { color: #1c2d5c; font-size: 11px; font-weight: 800; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-total-lines .grand span,
    #react-root .sil-ui-shell .sil-ui-billing .billing-total-lines .grand strong { color: #10235b; font-size: 13px; font-weight: 850; }

    /* --- Payment method / status option cards --- */
    #react-root .sil-ui-shell .sil-ui-billing .billing-payment-section { margin-bottom: 16px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-payment-section h4 { margin: 0 0 10px; color: #445a86; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: .02em; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-grid { display: grid; gap: 10px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-grid.four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-grid.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-card {
      position: relative; display: flex; flex-direction: column; align-items: center; gap: 7px;
      padding: 14px 10px; border: 1px solid #e6ebf5; border-radius: 11px; background: #fff;
      text-align: center; cursor: pointer;
      transition: border-color 140ms ease, background 140ms ease, box-shadow 140ms ease;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-card.horizontal { flex-direction: row; align-items: center; text-align: left; padding: 12px 14px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-card:hover { border-color: #bdd1ff; background: #f8fbff; box-shadow: 0 4px 12px rgba(42, 91, 183, .08); }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-card.active { border-color: #2563eb; background: #eef5ff; box-shadow: 0 4px 12px rgba(37, 99, 235, .12); }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-icon { display: grid; flex: 0 0 auto; place-items: center; width: 30px; height: 30px; border-radius: 9px; color: #2163ef; background: #edf4ff; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-icon svg { width: 15px; height: 15px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-card strong { color: #1c2d5c; font-size: 11px; font-weight: 800; overflow-wrap: anywhere; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-card small { color: #8290aa; font-size: 8.5px; overflow-wrap: anywhere; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-card.horizontal > span:not(.billing-option-icon) {
      display: flex; flex-direction: column; gap: 2px; min-width: 0;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-card.horizontal strong,
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-card.horizontal small { white-space: normal; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-check { position: absolute; top: 8px; right: 8px; display: grid; place-items: center; width: 17px; height: 17px; border-radius: 50%; color: #fff; background: #2563eb; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-option-check svg { width: 10px; height: 10px; }

    #react-root .sil-ui-shell .sil-ui-billing .billing-split-panel { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-installment-panel {
      display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 16px;
      padding: 13px; border: 1px solid #e6ebf5; border-radius: 10px; background: #fafbfe;
    }
    #react-root .sil-ui-shell .sil-ui-billing .billing-installment-panel > strong { color: #b0402f; font-size: 11px; font-weight: 800; }

    /* --- Inline receipt preview (Step 3) --- */
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-preview { margin-top: 16px; padding: 15px; border: 1px solid #e6ebf5; border-radius: 11px; background: #fafbfe; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-brand { display: flex; align-items: center; gap: 11px; margin-bottom: 13px; padding-bottom: 13px; border-bottom: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-brand img { width: 34px; height: 34px; border-radius: 50%; object-fit: contain; background: #fff; border: 1px solid #e6ebf5; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-brand h4 { margin: 0; color: #10235b; font-size: 12px; font-weight: 800; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-brand p { margin: 2px 0 0; color: #8290aa; font-size: 9px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 14px; margin-bottom: 13px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-grid span { display: block; color: #8a97b0; font-size: 9px; font-weight: 700; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-grid strong { color: #1c2d5c; font-size: 11px; font-weight: 750; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-services { padding-top: 12px; border-top: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-services-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-services-head span { color: #8a97b0; font-size: 9px; font-weight: 700; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-services-head strong { color: #1c2d5c; font-size: 10px; font-weight: 800; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-services > div { display: flex; align-items: center; justify-content: space-between; padding: 5px 0; color: #34466e; font-size: 10px; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-total { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; padding-top: 12px; border-top: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-total span { color: #8a97b0; font-size: 10px; font-weight: 700; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-total strong { color: #10235b; font-size: 15px; font-weight: 850; }

    /* --- Bill Summary (new sticky panel) --- */
    #react-root .sil-ui-shell .sil-ui-bill-summary {
      min-width: 0; padding: 15px; border: 1px solid #e5ebf6; border-radius: 12px;
      background: #fff; box-shadow: 0 3px 10px rgba(31, 59, 117, .045);
    }
    #react-root .sil-ui-shell .sil-ui-bill-summary-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-head h3 { margin: 0; color: #10235b; font-size: 13px; font-weight: 850; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-meta { margin-bottom: 12px; color: #8a97b0; font-size: 9px; font-weight: 700; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-services { display: flex; flex-direction: column; gap: 1px; max-height: 190px; overflow-y: auto; margin-bottom: 13px; padding-bottom: 13px; border-bottom: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-service-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 5px 3px; border-radius: 6px; transition: background 120ms ease; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-service-row:hover { background: #f6f9ff; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-service-row span { overflow: hidden; color: #445a86; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-service-row strong { flex: 0 0 auto; color: #1c2d5c; font-size: 10px; font-weight: 750; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-lines { display: flex; flex-direction: column; gap: 8px; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-lines > div { display: flex; align-items: center; justify-content: space-between; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-lines > div > span { color: #8a97b0; font-size: 9.5px; font-weight: 700; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-lines > div > strong { color: #1c2d5c; font-size: 11px; font-weight: 800; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-lines .discount > strong { color: #b0402f; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-lines .total { margin-top: 4px; padding-top: 10px; border-top: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-lines .total > span,
    #react-root .sil-ui-shell .sil-ui-bill-summary-lines .total > strong { color: #10235b; font-size: 14px; font-weight: 850; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-lines .paid > strong { color: #23a65b; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-lines .outstanding > strong { color: #ed8416; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-split { display: flex; flex-direction: column; gap: 5px; margin-top: 11px; padding-top: 11px; border-top: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-split > div { display: flex; align-items: center; justify-content: space-between; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-split span { color: #8a97b0; font-size: 9px; font-weight: 700; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-split strong { color: #1c2d5c; font-size: 10px; font-weight: 750; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-status { display: flex; align-items: center; justify-content: space-between; margin-top: 13px; padding-top: 13px; border-top: 1px solid #eef1f8; }
    #react-root .sil-ui-shell .sil-ui-bill-summary-status > span { color: #8a97b0; font-size: 9px; font-weight: 700; }
    #react-root .sil-ui-shell .sil-ui-status-badge {
      padding: 4px 10px; border-radius: 999px; font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: .02em;
    }
    #react-root .sil-ui-shell .sil-ui-status-badge.tone-full { color: #1d9a58; background: #eaf8ef; }
    #react-root .sil-ui-shell .sil-ui-status-badge.tone-partial { color: #d17914; background: #fff4e1; }
    #react-root .sil-ui-shell .sil-ui-status-badge.tone-split { color: #7650d9; background: #efeaff; }
    #react-root .sil-ui-shell .sil-ui-status-badge.tone-outstanding { color: #d9534f; background: #fdf0ee; }
    #react-root .sil-ui-shell .sil-ui-empty.sil-ui-empty-compact { padding: 16px 8px; color: #97a3ba; font-size: 10px; text-align: center; }

    /* --- Floating draft launcher --- */
    #react-root .sil-ui-shell .floating-draft-launcher { position: fixed; z-index: 60; right: 22px; bottom: 22px; display: flex; align-items: center; gap: 6px; }
    #react-root .sil-ui-shell .floating-draft-main {
      min-height: 40px; padding: 0 16px; border: 0; border-radius: 999px;
      color: #fff; background: #2563eb; box-shadow: 0 10px 26px rgba(37, 99, 235, .28);
      font: inherit; font-size: 11px; font-weight: 750; cursor: pointer;
      transition: background 140ms ease, transform 140ms ease;
    }
    #react-root .sil-ui-shell .floating-draft-main:hover { background: #1f5ee8; transform: translateY(-1px); }
    #react-root .sil-ui-shell .floating-draft-close {
      display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%;
      color: #97a3ba; background: #fff; border: 1px solid #e6ebf5; cursor: pointer; font-size: 12px;
    }
    #react-root .sil-ui-shell .floating-draft-close:hover { color: #d9534f; border-color: #f3c6c6; }

    /* --- Reduced motion --- */
    @media (prefers-reduced-motion: reduce) {
      #react-root .sil-ui-shell .sil-ui-billing * { animation: none !important; transition: none !important; }
    }

    /* --- Responsive: tablet --- */
    @media (max-width: 1100px) {
      #react-root .sil-ui-shell .sil-ui-billing-layout { grid-template-columns: 1fr; }
      #react-root .sil-ui-shell .sil-ui-bill-summary { position: static; order: -1; }
      #react-root .sil-ui-shell .sil-ui-billing .billing-services-layout { grid-template-columns: 1fr; }
      #react-root .sil-ui-shell .sil-ui-billing .billing-service-cards { max-height: none; }
    }
    @media (max-width: 760px) {
      #react-root .sil-ui-shell .sil-ui-billing .billing-form-grid { grid-template-columns: 1fr; }
      #react-root .sil-ui-shell .sil-ui-billing .billing-option-grid.four { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      #react-root .sil-ui-shell .sil-ui-billing .billing-split-panel { grid-template-columns: 1fr; }
      #react-root .sil-ui-shell .sil-ui-billing .billing-receipt-grid { grid-template-columns: 1fr; }
      #react-root .sil-ui-shell .sil-ui-billing-topline { flex-direction: column; align-items: flex-start; }
      #react-root .sil-ui-shell .sil-ui-billing .billing-stepper { padding: 10px; gap: 6px; }
      #react-root .sil-ui-shell .sil-ui-billing .billing-actions { flex-direction: column; align-items: stretch; }
      #react-root .sil-ui-shell .sil-ui-billing .billing-actions .billing-security-note { margin-left: 0; }
      #react-root .sil-ui-shell .sil-ui-billing .billing-primary-action,
      #react-root .sil-ui-shell .sil-ui-billing .billing-secondary-action,
      #react-root .sil-ui-shell .sil-ui-billing .sil-ui-draft-save-button { width: 100%; justify-content: center; min-height: 44px; }
      #react-root .sil-ui-shell .floating-draft-launcher { right: 12px; bottom: 12px; }
    }

    /* --- Entrance stagger (plays once per Billing mount, restrained) --- */
    #react-root .sil-ui-shell .sil-ui-billing .sil-ui-billing-topline { animation: sil-ui-billing-fade-in 380ms ease both; }
    #react-root .sil-ui-shell .sil-ui-billing .billing-stepper { animation: sil-ui-billing-slide-up 420ms ease 60ms both; }
    #react-root .sil-ui-shell .sil-ui-billing .sil-ui-billing-main { animation: sil-ui-billing-slide-up 460ms ease 120ms both; }
    #react-root .sil-ui-shell .sil-ui-billing .sil-ui-bill-summary { animation: sil-ui-billing-slide-up 460ms ease 180ms both; }
    #react-root .sil-ui-shell .sil-ui-billing .animate-slide-up { animation: sil-ui-billing-slide-up 420ms ease both; }
    #react-root .sil-ui-shell .sil-ui-billing .animate-pop { animation: sil-ui-billing-pop 420ms ease both; }
    #react-root .sil-ui-shell .sil-ui-billing .animate-fade-in { animation: sil-ui-billing-fade-in 260ms ease both; }
    @keyframes sil-ui-billing-fade-in { from { opacity: 0; } to { opacity: 1; } }
    @keyframes sil-ui-billing-slide-up { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
    @keyframes sil-ui-billing-pop { from { opacity: 0; transform: translateY(8px) scale(.99); } to { opacity: 1; transform: none; } }

    /* --- Modal-specific content (portaled, outside #react-root - reuses
       .sil-ui-modal-overlay/.dashboard-stat-modal chrome from the Dashboard
       redesign) --- */
    .sil-ui-modal-overlay .billing-duplicate-hero { display: flex; align-items: center; gap: 13px; margin-bottom: 14px; }
    .sil-ui-modal-overlay .billing-duplicate-icon {
      display: grid; place-items: center; flex: 0 0 auto; width: 38px; height: 38px;
      border-radius: 50%; color: #b0402f; background: #fdf0ee; font-size: 18px; font-weight: 800;
    }
    .sil-ui-modal-overlay .billing-duplicate-hero h3 { margin: 0; color: #10235b; font-size: 14px; font-weight: 800; }
    .sil-ui-modal-overlay .billing-duplicate-hero p { margin: 3px 0 0; color: #7080a3; font-size: 10px; }
    .sil-ui-modal-overlay .billing-duplicate-list { display: flex; flex-direction: column; gap: 6px; max-height: 260px; overflow-y: auto; margin-bottom: 12px; }
    .sil-ui-modal-overlay .billing-duplicate-list article {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 10px 12px; border: 1px solid #eef1f8; border-radius: 9px; background: #fafbfe;
    }
    .sil-ui-modal-overlay .billing-duplicate-list strong { display: block; color: #1c2d5c; font-size: 11px; font-weight: 750; }
    .sil-ui-modal-overlay .billing-duplicate-list span { color: #8290aa; font-size: 9px; }
    .sil-ui-modal-overlay .billing-duplicate-list b { display: block; color: #1c2d5c; font-size: 11px; text-align: right; }
    .sil-ui-modal-overlay .billing-duplicate-list small { display: block; color: #8290aa; font-size: 9px; text-align: right; }
    .sil-ui-modal-overlay .billing-duplicate-note { margin: 0 0 14px; padding: 10px 12px; border: 1px solid #f0d693; border-radius: 9px; color: #92660c; background: #fff8e8; font-size: 10px; }

    .sil-ui-modal-overlay .billing-modal-hero { display: flex; align-items: center; gap: 13px; margin-bottom: 14px; }
    .sil-ui-modal-overlay .billing-modal-icon { display: grid; place-items: center; flex: 0 0 auto; width: 38px; height: 38px; border-radius: 10px; color: #2163ef; background: #edf4ff; }
    .sil-ui-modal-overlay .billing-modal-icon svg { width: 18px; height: 18px; }
    .sil-ui-modal-overlay .billing-modal-hero h3 { margin: 0; color: #10235b; font-size: 14px; font-weight: 800; }
    .sil-ui-modal-overlay .billing-modal-hero p { margin: 3px 0 0; color: #7080a3; font-size: 10px; }
    .sil-ui-modal-overlay .billing-print-modal iframe { width: 100%; height: min(60vh, 620px); border: 1px solid #eef1f8; border-radius: 10px; background: #fff; }

    .sil-ui-modal-overlay .billing-leave-actions,
    .sil-ui-modal-overlay .module-form-grid { display: flex; flex-direction: column; gap: 10px; }
    .sil-ui-modal-overlay .module-form-grid label { display: flex; flex-direction: column; gap: 6px; color: #445a86; font-size: 10px; font-weight: 700; }
    .sil-ui-modal-overlay .module-form-grid input {
      height: 36px; padding: 0 11px; border: 1px solid #dfe7f3; border-radius: 9px;
      color: #1c2d5c; background: #fff; font: inherit; font-size: 12px;
    }
    .sil-ui-modal-overlay .module-form-grid input:focus { outline: none; border-color: #6ea1ff; box-shadow: 0 0 0 3px rgba(80, 128, 247, .14); }
    .sil-ui-modal-overlay .draft-load-list { display: flex; flex-direction: column; gap: 8px; max-height: 320px; overflow-y: auto; }
    .sil-ui-modal-overlay .draft-load-list article {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      padding: 11px 13px; border: 1px solid #eef1f8; border-radius: 10px; background: #fafbfe;
      transition: background 120ms ease, border-color 120ms ease;
    }
    .sil-ui-modal-overlay .draft-load-list article:hover { background: #f6f9ff; border-color: #d9e5fb; }
    .sil-ui-modal-overlay .draft-load-list strong { display: block; color: #1c2d5c; font-size: 11px; font-weight: 750; }
    .sil-ui-modal-overlay .draft-load-list span { color: #8290aa; font-size: 9px; }
    .sil-ui-modal-overlay .module-actions { display: flex; gap: 8px; }
    .sil-ui-modal-overlay .module-empty { padding: 24px; color: #97a3ba; font-size: 11px; text-align: center; }
    .sil-ui-modal-overlay .react-primary-button.danger,
    .sil-ui-modal-overlay .react-secondary-button.danger { color: #d9534f; border-color: #f3c6c6; }
    .sil-ui-modal-overlay .react-secondary-button.danger:hover { background: #fdf0ee; }

    .sil-ui-modal-overlay .billing-success-card { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 30px 24px; text-align: center; }
    .sil-ui-modal-overlay .billing-success-icon { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; color: #fff; background: #23a65b; }
    .sil-ui-modal-overlay .billing-success-icon svg { width: 20px; height: 20px; }
    .sil-ui-modal-overlay .billing-success-card h3 { margin: 0; color: #10235b; font-size: 14px; font-weight: 800; }
    .sil-ui-modal-overlay .billing-success-card p { margin: 0; color: #7080a3; font-size: 10px; }
  `;
  document.head.appendChild(style);
}

module.exports = { applySilhouetteBillingStyles };
