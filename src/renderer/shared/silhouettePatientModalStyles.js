"use strict";

/**
 * Patient Record popup (App.jsx's PatientRecordDetailModal) presentation-only
 * visual layer. This modal is shared by the header's global patient search
 * and the nested shell search panel - it is not part of any one page module,
 * so it gets its own small stylesheet rather than piggybacking on the
 * Dashboard's or Clinical's files. Base modal chrome comes from
 * .sil-ui-modal-overlay/.dashboard-stat-modal (already defined by the
 * Dashboard/Billing redesign); these rules only cover this modal's own
 * content shapes, scoped under `.patient-record-modal-overlay` so Records'
 * and Clinical's own identical-looking detail modals (which reuse the same
 * `.records-detail-grid`/`.records-payment-box`/`.records-service-list`
 * classes) are untouched.
 */
function applySilhouettePatientModalStyles() {
  if (typeof document === "undefined" || document.getElementById("silhouette-patient-modal-styles")) return;
  const style = document.createElement("style");
  style.id = "silhouette-patient-modal-styles";
  style.textContent = `
    .patient-record-modal-overlay .dashboard-stat-modal {
      max-height: min(88vh, 760px) !important;
      overflow-y: auto !important;
    }
    .patient-record-modal-overlay .records-detail-grid {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 16px;
      margin-bottom: 14px; padding-bottom: 14px; border-bottom: 1px solid #eef1f8;
      font-size: 11px; color: #34466e;
    }
    .patient-record-modal-overlay .records-detail-grid > div { min-width: 0; overflow-wrap: anywhere; word-break: normal; }
    .patient-record-modal-overlay .records-detail-grid strong { color: #56698e; }

    .patient-record-modal-overlay .patient-services-table-wrap { max-height: 260px; overflow: auto; border: 1px solid #eef1f8; border-radius: 10px; margin: 8px 0 14px; }
    .patient-record-modal-overlay .patient-services-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 11px; color: #34466e; }
    .patient-record-modal-overlay .patient-services-table thead th {
      position: sticky; top: 0; z-index: 1; padding: 8px 11px; color: #345391; background: #f4f7fd;
      font-size: 9px; font-weight: 800; text-align: left; white-space: nowrap; border-bottom: 1px solid #e7ecf7;
    }
    .patient-record-modal-overlay .patient-services-table td { padding: 8px 11px; border-bottom: 1px solid #f0f3f8; overflow-wrap: anywhere; }
    .patient-record-modal-overlay .patient-services-table tbody tr:last-child td { border-bottom: 0; }
    .patient-record-modal-overlay .patient-services-table tbody tr { transition: background-color 160ms ease; }
    .patient-record-modal-overlay .patient-services-table tbody tr:hover { background: #fafcff; }
    .patient-record-modal-overlay .sil-ui-numeric-cell { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }

    .patient-record-modal-overlay .records-payment-box { padding: 13px; border: 1px solid #eef1f8; border-radius: 10px; background: #fafbfe; transition: background-color 160ms ease, border-color 160ms ease; }
    .patient-record-modal-overlay .records-payment-box h4 { margin: 0 0 10px; color: #445a86; font-size: 10px; font-weight: 800; }
    .patient-record-modal-overlay .records-payment-box > div { display: flex; align-items: center; justify-content: space-between; padding: 4px 0; font-size: 10px; color: #34466e; }
    .patient-record-modal-overlay .records-payment-box.balance-due { border-color: #f0d693; background: #fff8e8; }
    .patient-record-modal-overlay .records-payment-box.balance-due .records-payment-balance-row strong { color: #92660c; }
    .patient-record-modal-overlay .records-payment-box.balance-clear { border-color: #bfe3cc; background: #f2faf5; }
    .patient-record-modal-overlay .records-payment-box.balance-clear .records-payment-balance-row strong { color: #1d9a58; }

    @media (prefers-reduced-motion: reduce) {
      .patient-record-modal-overlay * { animation: none !important; transition: none !important; }
    }
  `;
  document.head.appendChild(style);
}

module.exports = { applySilhouettePatientModalStyles };
