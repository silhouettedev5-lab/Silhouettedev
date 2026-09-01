"use strict";

// Small session-level, in-memory cache for the company logo data URI.
// Deliberately NOT global appData and NOT persisted: it only avoids
// repeat electronAPI.loadCompanyLogo() IPC calls within one running
// session. Startup/route DTOs continue to exclude the logo; only this
// module remembers it once a receipt has fetched it, or once Settings
// saves a new one.
let cachedLogo = null;
let inflightRequest = null;

function getCachedCompanyLogo() {
  return cachedLogo;
}

function setCachedCompanyLogo(logo) {
  cachedLogo = logo || null;
  inflightRequest = null;
}

function invalidateCompanyLogoCache() {
  cachedLogo = null;
  inflightRequest = null;
}

function loadCompanyLogo(electronAPI) {
  if (cachedLogo) return Promise.resolve(cachedLogo);
  if (inflightRequest) return inflightRequest;
  if (!electronAPI || typeof electronAPI.loadCompanyLogo !== "function") return Promise.resolve("");
  inflightRequest = electronAPI.loadCompanyLogo().then((logo) => {
    inflightRequest = null;
    if (logo) cachedLogo = logo;
    return logo || "";
  }).catch((error) => {
    inflightRequest = null;
    throw error;
  });
  return inflightRequest;
}

module.exports = {
  getCachedCompanyLogo,
  setCachedCompanyLogo,
  invalidateCompanyLogoCache,
  loadCompanyLogo
};
