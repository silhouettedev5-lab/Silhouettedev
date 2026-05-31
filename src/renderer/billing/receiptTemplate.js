"use strict";

const { formatCurrency } = require("./billingLogic");

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function normalizeServiceDetails(order, inventory) {
  return (order.services || []).map((service) => {
    if (typeof service === "string") {
      const inventoryService = (inventory || []).find((item) => item.name === service);
      return {
        name: service,
        price: inventoryService ? inventoryService.price : 0,
        category: inventoryService ? inventoryService.category : ""
      };
    }
    return {
      name: service.name || "Unnamed",
      price: typeof service.price === "number" ? service.price : 0,
      category: service.category || ""
    };
  });
}

function buildReceiptHTML(order, companyProfile = {}, inventory = []) {
  const serviceDetails = normalizeServiceDetails(order, inventory);
  const subtotal = serviceDetails.reduce((sum, service) => sum + service.price, 0);
  const profileName = companyProfile.name || "";

  return `
    <html>
    <head>
      <title>Official Receipt - ${escapeHtml(order.pid)}</title>
      <style>
        html, body { margin: 0; padding: 0; height: auto; }
        body { font-family: 'Roboto Mono', 'Courier New', monospace; color: #111827; background-color: transparent; font-size: 10.5pt; line-height: 1.35; }
        .receipt-container { width: 70mm; max-width: 70mm; margin: 0 auto; padding: 4mm; background-color: #ffffff; box-sizing: border-box; overflow: hidden; border: 1px solid #111827; border-radius: 2mm; }
        .receipt-header { text-align: center; margin-bottom: 4mm; word-break: break-word; overflow-wrap: anywhere; }
        .receipt-header .logo img { max-width: 30mm; max-height: 16mm; display: block; margin: 0 auto 2mm; object-fit: contain; }
        .receipt-header h2 { margin: 0; font-size: 12.5pt; font-weight: 800; line-height: 1.15; overflow-wrap: anywhere; }
        .receipt-header .address { font-size: 8.5pt; color: #475569; line-height: 1.25; margin-top: 3px; overflow-wrap: anywhere; }
        .double-dash { text-align: center; font-family: 'Roboto Mono', monospace; margin: 6px 0; color: #64748b; }
        .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 4mm; font-size: 10pt; }
        .meta-table td { padding: 2px 0; vertical-align: top; word-break: break-word; overflow-wrap: anywhere; }
        .meta-table td.label { color: #475569; font-weight: 600; width: 35%; }
        .meta-table td.value { width: 65%; text-align: left; }
        .items { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 10pt; margin-bottom: 4mm; }
        .items col.name { width: 60%; }
        .items col.price { width: 40%; }
        .items td { padding: 3px 0; vertical-align: top; word-break: break-word; overflow-wrap: anywhere; white-space: normal; }
        .items td.price { text-align: right; }
        .items .category { font-size: 9pt; color: #64748b; margin-top: 3px; }
        .separator { border-top: 1px dashed #999; margin: 4mm 0; }
        .totals { width: 100%; font-size: 11pt; margin-bottom: 4mm; }
        .totals .row { display: flex; justify-content: flex-end; gap: 8px; }
        .totals .row strong { min-width: 40mm; text-align: right; }
        .footer { text-align: center; font-size: 9.5pt; color: #475569; margin-top: 6mm; overflow-wrap: anywhere; }
        .signature { margin-top: 8mm; text-align: left; font-size: 10pt; }
        .signature .sig-line { border-top: 1px solid #111827; width: 40%; margin-top: 12px; }
        @page { size: 80mm auto; margin: 0; }
        @media print {
          html, body { height: auto !important; margin: 0 !important; padding: 0 !important; }
          body { background: transparent !important; -webkit-print-color-adjust: exact; }
          .receipt-container { width: 70mm !important; max-width: 70mm !important; padding: 4mm !important; box-sizing: border-box !important; overflow: hidden !important; border: 1px solid #111827 !important; border-radius: 0 !important; }
          .receipt-header, .meta-table, .items, .totals, .footer, .signature { page-break-inside: avoid; }
        }
      </style>
    </head>
    <body>
      <div class="receipt-container" role="document" aria-label="Clinic receipt">
        <div class="receipt-header">
          <div class="logo"><img src="${escapeHtml(companyProfile.logo || "")}" alt="Company Logo"/></div>
          <h2>${escapeHtml(profileName)}</h2>
          <div class="address">${escapeHtml(companyProfile.address || "")} <br/> ${escapeHtml(companyProfile.contact || "")}</div>
          <div class="double-dash">===============</div>
        </div>
        <table class="meta-table" role="presentation">
          <tr><td class="label">Patient Name:</td><td class="value">${escapeHtml(order.patientName)}</td></tr>
          <tr><td class="label">Patient ID:</td><td class="value">${escapeHtml(order.pid)}</td></tr>
          <tr><td class="label">Date:</td><td class="value">${escapeHtml(new Date(order.date).toLocaleString())}</td></tr>
        </table>
        <table class="items" role="table">
          <colgroup><col class="name"/><col class="price"/></colgroup>
          <tbody>
            ${serviceDetails.map((service) => `
              <tr>
                <td>
                  <div style="font-weight:600;">${escapeHtml(service.name)}</div>
                  ${service.category ? `<div class="category">${escapeHtml(service.category)}</div>` : ""}
                </td>
                <td class="price">${formatCurrency(service.price)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
        <div class="separator" aria-hidden="true"></div>
        <div class="totals" role="contentinfo">
          <div class="row"><div>Subtotal:</div><strong>${formatCurrency(subtotal)}</strong></div>
          <div class="row"><div>Discount:</div><strong>-${formatCurrency(subtotal - order.total)}</strong></div>
          ${order.paymentMethod === "split" && order.splitPayments ? `
            <div style="font-size:9pt;color:#475569;margin-top:4px;">Payment Method: Split Payment</div>
            <div style="font-size:9pt;color:#475569;margin-top:4px;">${order.splitPayments.cash > 0 ? `Cash: ${formatCurrency(order.splitPayments.cash)}` : ""} ${order.splitPayments.pos > 0 ? ` POS: ${formatCurrency(order.splitPayments.pos)}` : ""} ${order.splitPayments.transfer > 0 ? ` Transfer: ${formatCurrency(order.splitPayments.transfer)}` : ""}</div>
          ` : `
            <div style="font-size:9pt;color:#475569;margin-top:4px;">Payment Method: ${(order.paymentMethod || "cash").charAt(0).toUpperCase() + (order.paymentMethod || "cash").slice(1)}</div>
          `}
          ${order.paymentStatus === "installment" ? `
            <div class="row"><div>Amount Paid:</div><strong>${formatCurrency(order.amountPaid || 0)}</strong></div>
            <div class="row"><div>Balance Due:</div><strong style="color:#ef4444;">${formatCurrency(typeof order.balance !== "undefined" ? order.balance : (order.total - (order.amountPaid || 0)))}</strong></div>
            <div style="font-size:9pt;color:#ef4444;margin-top:4px;">Payment Status: INSTALLMENT</div>
          ` : `
            <div style="font-size:9pt;color:#16a34a;margin-top:4px;">Payment Status: PAID IN FULL</div>
          `}
          <div class="row" style="margin-top:6px;font-size:12pt;"><div><strong>Total:</strong></div><strong>${formatCurrency(order.total)}</strong></div>
        </div>
        <div class="footer">
          <p>Thank you for choosing ${escapeHtml(profileName)}.</p>
        </div>
        <div class="signature" aria-hidden="true">
          <div class="sig-line"></div>
          <div style="margin-top:4px;">Authorized Signature</div>
        </div>
      </div>
    </body></html>`;
}

module.exports = {
  buildReceiptHTML,
  normalizeServiceDetails
};
