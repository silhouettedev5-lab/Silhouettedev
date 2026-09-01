"use strict";

// Phase 7C regression coverage for the receipt-logo repair. The prior
// automated coverage only tested buildReceiptHTML() directly, never the
// React receipt components' lazy-fetch/cache/print-gating behavior - the
// exact gap that let the logo silently disappear from printed receipts
// (print fired before the async logo fetch resolved) and let
// ClinicalReceiptPreviewModal ship with no fetch at all.
const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToString } = require("react-dom/server");

const { ReceiptPreview } = require("../../src/renderer/billing/ReactBillingModule");
const { ReceiptPreviewModal } = require("../../src/renderer/records/ReactRecordsModule");
const { ClinicalReceiptPreviewModal } = require("../../src/renderer/clinical-services/ReactClinicalServicesModule");
const {
  getCachedCompanyLogo,
  setCachedCompanyLogo,
  invalidateCompanyLogoCache,
  loadCompanyLogo
} = require("../../src/renderer/shared/companyLogoCache");

const sampleOrder = {
  id: "order-1",
  patientName: "Test Patient",
  pid: "P0001",
  date: "2026-05-25T10:00:00.000Z",
  time: "10:00 AM",
  services: [{ name: "Full Blood Count", category: "Hematology", price: 5000 }],
  total: 5000,
  discount: 0,
  status: "PAID",
  paymentStatus: "full",
  paymentMethod: "cash",
  amountPaid: 5000,
  balance: 0
};

test.beforeEach(() => {
  invalidateCompanyLogoCache();
});

test("companyLogoCache: caches the resolved logo and de-duplicates concurrent requests", async () => {
  let callCount = 0;
  const electronAPI = {
    loadCompanyLogo: async () => {
      callCount++;
      return "data:image/png;base64,AAA";
    }
  };

  const [first, second] = await Promise.all([loadCompanyLogo(electronAPI), loadCompanyLogo(electronAPI)]);
  assert.equal(first, "data:image/png;base64,AAA");
  assert.equal(second, "data:image/png;base64,AAA");
  assert.equal(callCount, 1, "concurrent requests should share one in-flight IPC call");
  assert.equal(getCachedCompanyLogo(), "data:image/png;base64,AAA");

  const third = await loadCompanyLogo(electronAPI);
  assert.equal(third, "data:image/png;base64,AAA");
  assert.equal(callCount, 1, "a later call should be served from cache, not a new IPC call");
});

test("companyLogoCache: setCachedCompanyLogo lets Settings push a fresh logo without a restart", () => {
  setCachedCompanyLogo("data:image/png;base64,OLD");
  assert.equal(getCachedCompanyLogo(), "data:image/png;base64,OLD");
  setCachedCompanyLogo("data:image/png;base64,NEW");
  assert.equal(getCachedCompanyLogo(), "data:image/png;base64,NEW");
});

test("companyLogoCache: gracefully returns empty string when electronAPI is unavailable", async () => {
  const result = await loadCompanyLogo(null);
  assert.equal(result, "");
  assert.equal(getCachedCompanyLogo(), null);
});

test("Billing ReceiptPreview: renders the logo immediately when already cached (no race)", () => {
  setCachedCompanyLogo("data:image/png;base64,CACHED");
  const html = renderToString(React.createElement(ReceiptPreview, {
    order: sampleOrder,
    companyProfile: { name: "Silhouette Diagnostic Consultants" },
    inventory: [],
    electronAPI: null,
    onPrint: () => {},
    onCancel: () => {}
  }));

  assert.match(html, /data:image\/png;base64,CACHED/);
  assert.doesNotMatch(html, /disabled=""/);
  assert.match(html, />Print Receipt</);
});

test("Billing ReceiptPreview: disables Print until the logo has resolved (closes the print-before-load race)", () => {
  const html = renderToString(React.createElement(ReceiptPreview, {
    order: sampleOrder,
    companyProfile: { name: "Silhouette Diagnostic Consultants" },
    inventory: [],
    electronAPI: { loadCompanyLogo: async () => "data:image/png;base64,LATE" },
    onPrint: () => {},
    onCancel: () => {}
  }));

  assert.match(html, /disabled=""/, "Print Receipt must start disabled while the logo fetch is pending");
  assert.match(html, />Preparing Receipt\.\.\.</);
});

test("Records ReceiptPreviewModal: renders the logo immediately when already cached", () => {
  setCachedCompanyLogo("data:image/png;base64,CACHED2");
  const html = renderToString(React.createElement(ReceiptPreviewModal, {
    order: sampleOrder,
    companyProfile: { name: "Silhouette Diagnostic Consultants" },
    inventory: [],
    electronAPI: null,
    onClose: () => {}
  }));

  assert.match(html, /data:image\/png;base64,CACHED2/);
  assert.match(html, />Print</);
});

test("Records ReceiptPreviewModal: disables Print until the logo has resolved", () => {
  const html = renderToString(React.createElement(ReceiptPreviewModal, {
    order: sampleOrder,
    companyProfile: { name: "Silhouette Diagnostic Consultants" },
    inventory: [],
    electronAPI: { loadCompanyLogo: async () => "data:image/png;base64,LATE2" },
    onClose: () => {}
  }));

  assert.match(html, /disabled=""/);
  assert.match(html, />Preparing\.\.\.</);
});

test("Clinical ClinicalReceiptPreviewModal: now requests and renders the logo (was previously missing entirely)", () => {
  setCachedCompanyLogo("data:image/png;base64,CLINICAL");
  const html = renderToString(React.createElement(ClinicalReceiptPreviewModal, {
    order: sampleOrder,
    companyProfile: { name: "Silhouette Diagnostic Consultants" },
    inventory: [],
    electronAPI: null,
    onClose: () => {}
  }));

  assert.match(html, /data:image\/png;base64,CLINICAL/);
});

test("Clinical ClinicalReceiptPreviewModal: disables Print until the logo has resolved", () => {
  const html = renderToString(React.createElement(ClinicalReceiptPreviewModal, {
    order: sampleOrder,
    companyProfile: { name: "Silhouette Diagnostic Consultants" },
    inventory: [],
    electronAPI: { loadCompanyLogo: async () => "data:image/png;base64,LATE3" },
    onClose: () => {}
  }));

  assert.match(html, /disabled=""/);
});

test("storage.loadStartupData still excludes the oversized company logo (unaffected by the receipt-logo fix)", () => {
  const path = require("path");
  const os = require("os");
  const fs = require("fs");
  const { createStorage } = require("../../storage");

  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), "silhouette-startup-logo-"));
  const storage = createStorage({ userDataPath, legacyFilePath: path.join(userDataPath, "config.json") });
  try {
    // Force schema creation, then insert a company_profile row with an
    // oversized logo directly so this test does not depend on any
    // mutation pathway (a fresh database has no seeded profile row).
    storage.loadData();
    const Database = require("better-sqlite3");
    const db = new Database(path.join(userDataPath, "storage", "silhouette.db"));
    const bigLogo = `data:image/png;base64,${"A".repeat(200000)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO company_profile (id, name, address, email, contact, logo, branch_id, sync_status, created_at, updated_at)
      VALUES (1, 'Test Clinic', 'Test Address', 'test@example.com', '0000000000', ?, 'BR001', 'pending', ?, ?)
    `).run(bigLogo, now, now);
    db.close();
  } finally {
    storage.closeDb();
  }

  const fresh = createStorage({ userDataPath, legacyFilePath: path.join(userDataPath, "config.json") });
  try {
    const startup = fresh.loadStartupData();
    assert.equal(startup.companyProfile.logo, "", "an oversized logo must not appear in the startup DTO");
    const fullLogo = fresh.loadCompanyLogo();
    assert.equal(fullLogo.length > 0 && fullLogo.startsWith("data:image/png;base64,A"), true, "the narrow loadCompanyLogo() path must still return the full logo on demand");
  } finally {
    fresh.closeDb();
  }
});
