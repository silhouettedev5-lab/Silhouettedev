"use strict";

const ROUTES = [
  { path: "/dashboard", label: "Dashboard", module: "dashboard" },
  { path: "/billing", label: "Billing", module: "billing" },
  { path: "/clinical-services", label: "Clinical Services", module: "clinical-services" },
  { path: "/drafts", label: "Drafts", module: "drafts" },
  { path: "/records", label: "Records", module: "records" },
  { path: "/inventory", label: "Inventory", module: "inventory" },
  { path: "/pr-management", label: "PR Management", module: "pr-management" },
  { path: "/analysis", label: "Analysis", module: "analysis" },
  { path: "/expenses", label: "Expenses", module: "expenses" },
  { path: "/audit", label: "Audit", module: "audit" },
  { path: "/settings", label: "Settings", module: "settings" },
  { path: "/legacy", label: "Legacy", module: "legacy" }
];

const DEFAULT_ROUTE = "/dashboard";

function normalizeRoutePath(pathname) {
  const raw = String(pathname || "").trim();
  if (!raw || raw === "#") return DEFAULT_ROUTE;
  const withoutHash = raw.startsWith("#") ? raw.slice(1) : raw;
  const normalized = withoutHash.startsWith("/") ? withoutHash : `/${withoutHash}`;
  return ROUTES.some((route) => route.path === normalized) ? normalized : DEFAULT_ROUTE;
}

function routeFromLocation(locationLike) {
  const location = locationLike || {};
  if (location.hash) return normalizeRoutePath(location.hash);
  return normalizeRoutePath(location.pathname);
}

function shouldMountReact(locationLike) {
  const location = locationLike || {};
  const search = String(location.search || "");
  if (search.includes("legacy=1")) return false;
  return true;
}

module.exports = {
  DEFAULT_ROUTE,
  ROUTES,
  normalizeRoutePath,
  routeFromLocation,
  shouldMountReact
};
