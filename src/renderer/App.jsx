"use strict";

const React = require("react");
const {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  Calculator,
  ClipboardList,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Menu,
  Megaphone,
  Package,
  Receipt,
  Search,
  Settings,
  Wallet
} = require("lucide-react");
const { appendAuditLog, createUser, VALID_ROLES } = require("./settings/settingsLogic");
const { buildReceiptHTML } = require("./billing/receiptTemplate");
const { buildRecordView, formatCurrency } = require("./records/recordsLogic");
const { ROUTES, DEFAULT_ROUTE, normalizeRoutePath, routeFromLocation } = require("./routing");
const { AdminAccessRequiredModal } = require("./dashboard/ReactDashboardModule");

const h = React.createElement;
const SESSION_USER_KEY = "silhouette.react.currentUser";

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

function collectionSize(value) {
  if (!Array.isArray(value)) return { count: 0, bytes: 0, duration: 0 };
  const startedAt = performance.now();
  let bytes = 0;
  try {
    bytes = new Blob([JSON.stringify(value)]).size;
  } catch (error) {
    bytes = 0;
  }
  return { count: value.length, bytes, duration: Math.round(performance.now() - startedAt) };
}

function summarizeStartupData(data = {}) {
  const keys = ["users", "prList", "inventory", "orders", "auditLog", "drafts", "expenses"];
  const parts = keys.map((key) => {
    const size = collectionSize(data[key]);
    return `${key}=${size.count}/${Math.round(size.bytes / 1024)}KB`;
  });
  if (data.counts && typeof data.counts === "object") {
    parts.push(`counts=${Object.entries(data.counts).map(([key, value]) => `${key}:${value}`).join(",")}`);
  }
  parts.push("patients=not-returned-by-startup-api");
  parts.push("syncQueue=not-returned-by-startup-api");
  return parts.join(" ");
}

const routeModuleCache = {};
const routeModuleLoaders = {
  dashboard: () => require("./dashboard/ReactDashboardModule").ReactDashboardModule,
  billing: () => require("./billing/ReactBillingModule").BillingModule,
  "clinical-services": () => require("./clinical-services/ReactClinicalServicesModule").ReactClinicalServicesModule,
  drafts: () => require("./drafts/ReactDraftsModule").ReactDraftsModule,
  records: () => require("./records/ReactRecordsModule").ReactRecordsModule,
  inventory: () => require("./inventory/ReactInventoryModule").ReactInventoryModule,
  "pr-management": () => require("./pr-management/ReactPRManagementModule").ReactPRManagementModule,
  analysis: () => require("./analysis/ReactAnalysisModule").ReactAnalysisModule,
  expenses: () => require("./expenses/ReactExpensesModule").ReactExpensesModule,
  audit: () => require("./audit/ReactAuditModule").ReactAuditModule,
  settings: () => require("./settings/ReactSettingsModule").ReactSettingsModule
};

function getRouteModule(moduleName) {
  if (!routeModuleLoaders[moduleName]) return null;
  if (!routeModuleCache[moduleName]) {
    const startedAt = performance.now();
    routeModuleCache[moduleName] = routeModuleLoaders[moduleName]();
    perfMark(`Route module loaded: ${moduleName}`, `duration=${Math.round(performance.now() - startedAt)}ms`);
  }
  return routeModuleCache[moduleName];
}

class RouteErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("[REACT_ROUTE_ERROR]", error, info);
  }

  componentDidUpdate(prevProps) {
    if (prevProps.routeKey !== this.props.routeKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return h("section", { className: "react-placeholder-view route-error-boundary" },
      h("h2", null, "This page could not render"),
      h("p", null, "The page hit a rendering error, but the application session is still active."),
      h("button", { type: "button", className: "react-primary-button", onClick: () => this.setState({ error: null }) }, "Refresh Page")
    );
  }
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    username: user.username || "",
    role: user.role || "Staff",
    fullName: user.fullName || user.username || "User"
  };
}

function readStoredUser() {
  if (typeof window === "undefined" || !window.sessionStorage) return null;
  try {
    return sanitizeUser(JSON.parse(window.sessionStorage.getItem(SESSION_USER_KEY) || "null"));
  } catch (error) {
    return null;
  }
}

function writeStoredUser(user) {
  if (typeof window === "undefined" || !window.sessionStorage) return;
  if (!user) {
    window.sessionStorage.removeItem(SESSION_USER_KEY);
    return;
  }
  window.sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(sanitizeUser(user)));
}

function authenticateUser(users = [], username = "", password = "") {
  const normalizedUsername = String(username || "").trim().toLowerCase();
  const normalizedPassword = String(password || "").toLowerCase();
  if (!normalizedUsername || !normalizedPassword) {
    return { success: false, error: "Please enter both username and password" };
  }

  const user = (users || []).find((item) => String(item.username || "").toLowerCase() === normalizedUsername);
  if (!user || String(user.password || "").toLowerCase() !== normalizedPassword) {
    return { success: false, error: "Invalid username or password. If no users exist, please set up the first admin user." };
  }

  return { success: true, user: sanitizeUser(user) };
}

function prepareSignupData(data = {}, form = {}, now = new Date()) {
  const password = form.password || "";
  const confirmPassword = form.confirmPassword || "";
  if (password !== confirmPassword) {
    return { ok: false, errors: ["Passwords do not match."] };
  }

  const result = createUser(data.users || [], {
    fullName: form.fullName,
    username: form.username,
    password,
    role: form.role || "Staff"
  });
  if (!result.ok) return result;

  const user = sanitizeUser(result.user);
  return {
    ok: true,
    user,
    data: {
      ...data,
      users: result.users,
      auditLog: appendAuditLog(data.auditLog, result.audit, user, now)
    }
  };
}

function LogoMark({ companyProfile = {} }) {
  const logo = companyProfile.logo || "";
  const name = companyProfile.name || "Silhouette";
  return h("div", { className: "auth-logo" },
    logo
      ? h("img", { className: "auth-logo-image", src: logo, alt: `${name} logo` })
      : h("div", { className: "auth-logo-mark" }, h("span", null, "+")),
    h("div", null,
      h("strong", null, name),
      h("small", null, "Diagnostic Consultants")
    )
  );
}

function PasswordField({ value, onChange, placeholder, autoComplete, disabled }) {
  const [visible, setVisible] = React.useState(false);
  return h("div", { className: "auth-password-field" },
    h("input", {
      type: visible ? "text" : "password",
      value,
      onChange,
      placeholder,
      autoComplete,
      disabled
    }),
    h("button", {
      type: "button",
      className: "auth-icon-button",
      onClick: () => setVisible((next) => !next),
      disabled,
      "aria-label": visible ? "Hide password" : "Show password"
    }, visible ? "Hide" : "Show")
  );
}

function LoginMediaPanel({ media = {} }) {
  const src = media.src || "./assets/auth-media.jpg";
  const type = media.type || (/\.(mp4|webm)$/i.test(src) ? "video" : "image");
  return h("aside", { className: "auth-media-panel", "aria-label": "Silhouette visual panel" },
    type === "video"
      ? h("video", {
        className: "auth-media",
        src,
        autoPlay: true,
        muted: true,
        loop: true,
        playsInline: true
      })
      : h("img", { className: "auth-media", src, alt: "" }),
    h("div", { className: "auth-media-overlay" }),
    h("div", { className: "auth-media-text-mask", "aria-hidden": "true" })
  );
}

function SuccessView({ title, greeting, message, onComplete }) {
  const [seconds, setSeconds] = React.useState(4);
  React.useEffect(() => {
    const countdown = setInterval(() => setSeconds((current) => Math.max(1, current - 1)), 1000);
    const timer = setTimeout(onComplete, 4000);
    return () => {
      clearInterval(countdown);
      clearTimeout(timer);
    };
  }, [onComplete]);
  return h("main", { className: "auth-screen" },
    h("section", { className: "auth-card auth-card-success" },
      h("div", { className: "success-particles" }, Array.from({ length: 14 }).map((_, index) => h("span", { key: index }))),
      h("div", { className: "success-check" }, "\u2713"),
      h("h1", null, title),
      greeting ? h("h2", null, greeting) : null,
      h("p", null, message),
      h("div", { className: "success-progress" }, h("span")),
      h("div", { className: "success-countdown" }, `Redirecting to dashboard... ${seconds}s`)
    )
  );
}

function LoginErrorToast({ message }) {
  const [visible, setVisible] = React.useState(Boolean(message));
  React.useEffect(() => {
    if (!message) {
      setVisible(false);
      return undefined;
    }
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  if (!message || !visible) return null;
  return h("div", { className: "auth-error-toast", role: "alert" },
    h("strong", null, "Invalid Username or Password"),
    h("span", null, "Please check your login details and try again.")
  );
}

function LoginView({ loading, error, onLogin, onSignup, onLegacy, media, companyProfile }) {
  const [mode, setMode] = React.useState("login");
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [remember, setRemember] = React.useState(false);
  const [signup, setSignup] = React.useState({
    fullName: "",
    username: "",
    password: "",
    confirmPassword: "",
    role: "Staff"
  });

  function submit(event) {
    event.preventDefault();
    if (mode === "login") {
      onLogin(username, password);
      return;
    }
    onSignup(signup);
  }

  const isSignup = mode === "signup";
  return h("main", { className: "auth-screen" },
    h(LoginErrorToast, { message: error }),
    h("section", { className: `auth-card ${isSignup ? "signup-mode" : "login-mode"}` },
      h("div", { className: "auth-panel form-panel" },
        h(LogoMark, { companyProfile }),
        h("div", { className: "auth-copy" },
          h("h1", null, isSignup ? "Create Account" : "Welcome Back"),
          h("p", null, isSignup ? "Please fill in your details to register" : "Please login to your account")
        ),
        h("form", { className: "auth-form", onSubmit: submit },
          h("div", { className: "auth-form-scroll" },
            isSignup ? h(React.Fragment, null,
            h("label", null, "Full Name",
              h("input", {
                type: "text",
                value: signup.fullName,
                onChange: (event) => setSignup((prev) => ({ ...prev, fullName: event.target.value })),
                placeholder: "Full name",
                autoComplete: "name",
                disabled: loading
              })
            )
          ) : null,
            h("label", null, "Username",
            h("input", {
              type: "text",
              value: isSignup ? signup.username : username,
              onChange: (event) => isSignup ? setSignup((prev) => ({ ...prev, username: event.target.value })) : setUsername(event.target.value),
              placeholder: "Username",
              autoComplete: "username",
              disabled: loading
            })
          ),
            h("label", null, "Password",
            h(PasswordField, {
              value: isSignup ? signup.password : password,
              onChange: (event) => isSignup ? setSignup((prev) => ({ ...prev, password: event.target.value })) : setPassword(event.target.value),
              placeholder: "Password",
              autoComplete: isSignup ? "new-password" : "current-password",
              disabled: loading
            })
          ),
            isSignup ? h("label", null, "Confirm Password",
            h(PasswordField, {
              value: signup.confirmPassword,
              onChange: (event) => setSignup((prev) => ({ ...prev, confirmPassword: event.target.value })),
              placeholder: "Confirm password",
              autoComplete: "new-password",
              disabled: loading
            })
          ) : null,
            isSignup ? h("label", null, "Role",
            h("select", {
              value: signup.role,
              onChange: (event) => setSignup((prev) => ({ ...prev, role: event.target.value })),
              disabled: loading
            }, VALID_ROLES.map((role) => h("option", { key: role, value: role }, role)))
          ) : null,
            !isSignup ? h("div", { className: "auth-row" },
            h("label", { className: "auth-checkbox" },
              h("input", {
                type: "checkbox",
                checked: remember,
                onChange: (event) => setRemember(event.target.checked),
                disabled: loading
              }),
              h("span", null, "Remember Me")
            )
          ) : null,
            isSignup && error ? h("div", { className: "auth-error" }, error) : null
          ),
          h("div", { className: "auth-form-footer" },
            h("button", { className: "auth-submit", type: "submit", disabled: loading }, isSignup ? "Create Account" : "Login"),
            h("div", { className: "auth-toggle-copy" },
              isSignup ? "Already have an account? " : "Don't have an account? ",
              h("button", { type: "button", onClick: () => setMode(isSignup ? "login" : "signup"), disabled: loading }, isSignup ? "Login" : "Create Account")
            ),
            h("button", { className: "auth-legacy-link", type: "button", onClick: onLegacy }, "Open Legacy Application")
          )
        ),
      ),
      h("div", { className: "auth-panel visual-panel" }, h(LoginMediaPanel, { media }))
    )
  );
}

function PlaceholderView({ title }) {
  return h("section", { className: "react-placeholder-view" },
    h("h2", null, title),
    h("p", null, "React placeholder only. This module has not been converted yet."),
    h("p", null, "Use the legacy application for production workflows until the matching React module is converted and certified.")
  );
}

function LegacyFallbackView() {
  function openLegacy() {
    const nextUrl = `${window.location.pathname}?legacy=1`;
    window.location.replace(nextUrl);
  }

  return h("section", { className: "react-placeholder-view" },
    h("h2", null, "Legacy Application"),
    h("p", null, "The working legacy Silhouette application remains available."),
    h("button", { className: "react-primary-button", type: "button", onClick: openLegacy }, "Open Legacy Application")
  );
}

const NAV_ICONS = Object.freeze({
  "/dashboard": LayoutDashboard,
  "/billing": Receipt,
  "/clinical-services": Activity,
  "/drafts": FileText,
  "/records": ClipboardList,
  "/inventory": Package,
  "/pr-management": Megaphone,
  "/analysis": BarChart3,
  "/expenses": Wallet,
  "/audit": FolderOpen,
  "/settings": Settings
});

function ShellIcon({ icon: Icon, label }) {
  const IconComponent = Icon || LayoutDashboard;
  return h(IconComponent, { "aria-hidden": "true", focusable: "false", strokeWidth: 2 });
}

function findHeaderPatientMatches(orders = [], query = "", limit = 10) {
  const lowered = String(query || "").trim().toLowerCase();
  if (!lowered) return [];
  return (Array.isArray(orders) ? orders : [])
    .filter((order) => [order?.patientName, order?.pid, order?.contact, order?.phone, order?.reportNumber, order?.id]
      .some((value) => String(value || "").toLowerCase().includes(lowered)))
    .slice(0, limit);
}

function normalizeSearchText(value) {
  return String(value || "").toLowerCase().replace(/\s+/g, " ").trim();
}

function flattenAliases(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") return value.split(/[,|;]/);
  return [];
}

function calculatorSearchFields(item = {}) {
  return [
    item.name,
    item.category,
    item.alias,
    item.code,
    item.shortName,
    item.description,
    ...flattenAliases(item.aliases),
    ...flattenAliases(item.keywords)
  ].filter(Boolean);
}

function scoreCalculatorMatch(item, query) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return -1;
  const fields = calculatorSearchFields(item).map(normalizeSearchText);
  const name = normalizeSearchText(item && item.name);
  const category = normalizeSearchText(item && item.category);
  if (name === normalizedQuery) return 0;
  if (name.startsWith(normalizedQuery)) return 1;
  if (fields.some((field) => field === normalizedQuery)) return 2;
  if (fields.some((field) => field.startsWith(normalizedQuery))) return 3;
  if (name.includes(normalizedQuery)) return 4;
  if (category.includes(normalizedQuery)) return 5;
  if (fields.some((field) => field.includes(normalizedQuery))) return 6;
  const words = normalizedQuery.split(" ").filter(Boolean);
  if (words.length > 1 && words.every((word) => fields.some((field) => field.includes(word)))) return 7;
  return -1;
}

function findCalculatorTestMatches(inventory = [], query = "", limit = 24) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return [];
  return (Array.isArray(inventory) ? inventory : [])
    .map((item, index) => ({ item, index, score: scoreCalculatorMatch(item, normalizedQuery) }))
    .filter((entry) => entry.score >= 0 && entry.item && entry.item.name)
    .sort((a, b) => a.score - b.score || String(a.item.category || "").localeCompare(String(b.item.category || "")) || String(a.item.name || "").localeCompare(String(b.item.name || "")) || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.item);
}

function groupCalculatorMatches(matches = []) {
  const groups = [];
  const byCategory = new Map();
  (matches || []).forEach((item) => {
    const category = String(item && item.category ? item.category : "General").trim() || "General";
    const key = category.toUpperCase();
    if (!byCategory.has(key)) {
      const group = { category: key, items: [] };
      byCategory.set(key, group);
      groups.push(group);
    }
    byCategory.get(key).items.push(item);
  });
  return groups;
}

function useDebouncedValue(value, delay = 250) {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function PatientRecordDetailModal({ history, loading, error, onClose, onReceipt, nested = false }) {
  const patient = history && history.patient;
  const visits = history && Array.isArray(history.visits) ? history.visits : [];
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const identityKey = patient ? (patient.id || patient.pid || patient.patientName || "") : "";
  React.useEffect(() => { setSelectedIndex(0); }, [identityKey]);
  if (!history && !loading && !error) return null;
  const activeVisit = visits[Math.min(selectedIndex, Math.max(visits.length - 1, 0))] || null;
  const view = activeVisit ? buildRecordView(activeVisit) : null;
  const displayName = (patient && patient.patientName) || "Patient Details";
  const displayPid = (patient && patient.pid) || "N/A";
  const phone = (activeVisit && (activeVisit.contact || activeVisit.phone)) || (patient && patient.contact) || "N/A";
  const balanceDue = view ? Number(view.balance || 0) > 0 : false;
  return h("div", { className: `modal-overlay react-fullscreen-modal records-detail-overlay patient-record-modal-overlay sil-ui-modal-overlay${nested ? " shell-nested-modal" : ""}`, onClick: onClose },
    h("div", { className: "modal-content dashboard-stat-modal patient-modal records-detail-card", onClick: (event) => event.stopPropagation() },
      h("div", { className: "dashboard-modal-header records-modal-header" },
        h("h3", null, displayName),
        h("button", { type: "button", className: "sil-ui-modal-close", onClick: onClose, "aria-label": "Close" }, "×")
      ),
      loading ? h("div", { className: "module-muted" }, "Loading patient history...") : null,
      error ? h("div", { className: "module-error" }, error) : null,
      !loading && !error && !view ? h("div", { className: "module-muted" }, `No historical visit found for PID ${displayPid}.`) : null,
      view ? h("div", { className: "records-detail-grid" },
        h("div", null, h("strong", null, "Patient: "), view.patientName),
        h("div", null, h("strong", null, "PID: "), view.pid),
        h("div", null, h("strong", null, "Phone: "), phone),
        h("div", null, h("strong", null, "Date & Time: "), `${view.date} at ${view.time}`),
        h("div", null, h("strong", null, "Referred By: "), view.referredBy),
        h("div", null, h("strong", null, "Hospital: "), view.hospital),
        h("div", null, h("strong", null, "Processed By: "), view.staffName),
        h("div", null, h("strong", null, "Payment Status: "), view.paymentStatus),
        h("div", null, h("strong", null, "Transaction Status: "), view.status)
      ) : null,
      view && visits.length > 1 ? h("div", { className: "patient-visit-history" },
        h("strong", null, `Visit History (${visits.length}${history.visitCount > visits.length ? `+, showing ${visits.length}` : ""}): `),
        visits.map((visit, index) => {
          const visitView = buildRecordView(visit);
          return h("button", {
            key: visit.id || index,
            type: "button",
            className: `react-secondary-button patient-visit-pill${index === selectedIndex ? " active" : ""}`,
            onClick: () => setSelectedIndex(index)
          }, `${visitView.date} ${visitView.time}`);
        })
      ) : null,
      view ? h("section", null,
        h("h4", null, "Services"),
        view.services.length ? h("div", { className: "patient-services-table-wrap" },
          h("table", { className: "patient-services-table" },
            h("thead", null, h("tr", null, h("th", null, "Service"), h("th", null, "Category"), h("th", { className: "sil-ui-numeric-cell" }, "Price"))),
            h("tbody", null, view.services.map((service, index) => h("tr", { key: `${service.name}-${index}` },
              h("td", null, service.name),
              h("td", null, service.category || "-"),
              h("td", { className: "sil-ui-numeric-cell" }, formatCurrency(service.price || 0))
            )))
          )
        ) : h("p", { className: "module-muted" }, "No services recorded.")
      ) : null,
      view ? h("section", { className: `records-payment-box${balanceDue ? " balance-due" : " balance-clear"}` },
        h("h4", null, "Payment Summary"),
        h("div", null, h("span", null, "Total Bill:"), h("strong", null, formatCurrency(view.total))),
        h("div", null, h("span", null, "Discount:"), h("strong", null, formatCurrency(view.discount))),
        h("div", null, h("span", null, "Payment Method:"), h("strong", null, view.paymentMethod)),
        h("div", null, h("span", null, "Amount Paid:"), h("strong", null, formatCurrency(view.amountPaid))),
        h("div", { className: "records-payment-balance-row" }, h("span", null, "Balance:"), h("strong", null, formatCurrency(view.balance)))
      ) : null,
      view ? h("div", { className: "modal-footer-actions" },
        h("button", { type: "button", className: "react-secondary-button", onClick: () => onReceipt(activeVisit) }, "View Receipt"),
        h("button", { type: "button", className: "react-primary-button", onClick: () => onReceipt(activeVisit) }, "Print Receipt")
      ) : null
    )
  );
}

function ShellUtilityPanel({ type, appData, electronAPI, onClose, onNavigate }) {
  const [query, setQuery] = React.useState("");
  const [selectedTests, setSelectedTests] = React.useState([]);
  const [selectedOrder, setSelectedOrder] = React.useState(null);
  const [receiptOrder, setReceiptOrder] = React.useState(null);
  const [calculatorOpen, setCalculatorOpen] = React.useState(false);
  const [activeCalculatorIndex, setActiveCalculatorIndex] = React.useState(0);
  const [testMatches, setTestMatches] = React.useState([]);
  const [calculatorLoading, setCalculatorLoading] = React.useState(false);
  const calculatorRequestRef = React.useRef(0);
  const orders = appData && Array.isArray(appData.orders) ? appData.orders : [];
  const companyProfile = appData && appData.companyProfile ? appData.companyProfile : {};
  const normalized = query.trim().toLowerCase();
  const debouncedCalculatorQuery = useDebouncedValue(type === "calculator" ? query : "", 200);
  const testMatchGroups = React.useMemo(() => groupCalculatorMatches(testMatches), [testMatches]);
  const patientMatches = normalized
    ? orders.filter((order) => [
      order?.patientName,
      order?.pid,
      order?.contact,
      order?.phone,
      order?.reportNumber,
      order?.id
    ].some((value) => String(value || "").toLowerCase().includes(normalized))).slice(0, 10)
    : [];
  const total = selectedTests.reduce((sum, item) => sum + Number(item.overridePrice != null ? item.overridePrice : item.price || 0), 0);
  React.useEffect(() => {
    if (selectedOrder && orders.length && !orders.some((order) => String(order?.id) === String(selectedOrder?.id))) {
      setSelectedOrder(null);
    }
    if (receiptOrder && !orders.some((order) => String(order?.id) === String(receiptOrder?.id))) {
      setReceiptOrder(null);
    }
  }, [orders, selectedOrder, receiptOrder]);

  React.useEffect(() => {
    const requestId = ++calculatorRequestRef.current;
    const searchQuery = debouncedCalculatorQuery.trim();
    if (!searchQuery) {
      setTestMatches([]);
      setCalculatorLoading(false);
      return undefined;
    }
    const api = electronAPI || window.electronAPI;
    if (!api || typeof api.searchInventory !== "function") {
      setTestMatches([]);
      setCalculatorLoading(false);
      return undefined;
    }
    setCalculatorLoading(true);
    api.searchInventory(searchQuery, { limit: 20 })
      .then((rows) => {
        if (requestId === calculatorRequestRef.current) setTestMatches(Array.isArray(rows) ? rows : []);
      })
      .catch((error) => {
        if (requestId === calculatorRequestRef.current) {
          console.error("[SEARCH] Test calculator search failed:", error);
          setTestMatches([]);
        }
      })
      .finally(() => {
        if (requestId === calculatorRequestRef.current) setCalculatorLoading(false);
      });
    return undefined;
  }, [debouncedCalculatorQuery, electronAPI]);

  function addCalculatorTest(item) {
    setSelectedTests((current) => [...current, { ...item, originalPrice: item.price, overridePrice: null }]);
  }

  function selectCalculatorTest(item) {
    addCalculatorTest(item);
    setCalculatorOpen(true);
  }

  function updateCalculatorOverride(index, value) {
    const parsed = Number(value);
    setSelectedTests((current) => current.map((item, itemIndex) => itemIndex === index
      ? { ...item, overridePrice: value === "" || Number.isNaN(parsed) ? null : Math.max(0, parsed) }
      : item));
  }

  function handleCalculatorKeyDown(event) {
    if (!query.trim()) return;
    if (event.key === "Escape") {
      setCalculatorOpen(false);
      return;
    }
    if (!testMatches.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCalculatorOpen(true);
      setActiveCalculatorIndex((index) => Math.min(index + 1, testMatches.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setCalculatorOpen(true);
      setActiveCalculatorIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      selectCalculatorTest(testMatches[activeCalculatorIndex] || testMatches[0]);
    }
  }

  React.useEffect(() => {
    setActiveCalculatorIndex(0);
  }, [debouncedCalculatorQuery, testMatches.length]);

  if (!type) return null;

  return h("div", { className: "shell-panel-overlay", onClick: onClose },
    h("section", { className: `shell-floating-panel ${type === "calculator" ? "wide" : ""}`, onClick: (event) => event.stopPropagation() },
      h("div", { className: "shell-panel-header" },
        h("div", null,
          h("h3", null, type === "calculator" ? "Test Price Calculator" : "Patient Search"),
          h("p", null, type === "calculator" ? "Read-only pricing utility" : "Live patient lookup")
        ),
        h("button", { type: "button", className: "shell-icon-button", onClick: onClose, "aria-label": "Close panel" }, "\u00D7")
      ),
      type === "calculator" ? h("div", { className: "calculator-panel-layout" },
        h(React.Fragment, null,
          h("div", { className: "calculator-search-card" },
            h("input", {
              className: "shell-panel-input",
              type: "text",
              value: query,
              onChange: (event) => {
                setQuery(event.target.value);
                setCalculatorOpen(Boolean(event.target.value.trim()));
              },
              onFocus: () => setCalculatorOpen(Boolean(query.trim())),
              onBlur: () => setTimeout(() => setCalculatorOpen(false), 150),
              onKeyDown: handleCalculatorKeyDown,
              placeholder: "Search for tests by name or category...",
              autoComplete: "off",
              role: "combobox",
              "aria-expanded": calculatorOpen && query.trim() ? "true" : "false",
              "aria-controls": "calculator-results"
            }),
            calculatorOpen && query.trim() && calculatorLoading ? h("div", { className: "module-muted" }, "Searching tests...") : null,
            calculatorOpen && query.trim() && !calculatorLoading && testMatches.length > 0 ?
              h("div", { 
                id: "calculator-results", 
                className: "shell-suggestion-list calculator-suggestion-list grouped", 
                role: "listbox" 
              },
                (() => {
                  let matchIndex = 0;
                  return testMatchGroups.map((group) =>
                  h("div", { key: group.category, className: "calculator-suggestion-group" },
                    h("div", { className: "calculator-suggestion-heading" }, group.category),
                    group.items.map((item) => {
                      const idx = matchIndex++;
                      return h("button", {
                        key: `${item.id || item.name}-${idx}`,
                        type: "button",
                        role: "option",
                        className: `${idx === activeCalculatorIndex ? "active" : ""}`,
                        onMouseEnter: () => setActiveCalculatorIndex(idx),
                        onMouseDown: (e) => {
                          e.preventDefault();
                          addCalculatorTest(item);
                          setQuery("");
                          setCalculatorOpen(false);
                        }
                      },
                        h("span", null,
                          h("strong", null, item.name || "Unnamed"),
                          h("small", null, item.category || "General")
                        ),
                        h("b", null, `${Number(item.price || 0).toLocaleString()}`)
                      );
                    })
                  )
                  );
                })()
              )
            : null,
            calculatorOpen && query.trim() && !calculatorLoading && testMatches.length === 0 ?
              h("div", { className: "calculator-suggestion-empty" }, 
                `No tests found for "${query.trim()}"` 
              ) 
            : null
          ),
          h("aside", { className: "calculator-selected-card" },
            h("div", { className: "calculator-selected-head" },
              h("span", null, 
                h("strong", null, "Selected Tests"),
                h("span", null, ` (${selectedTests.length})`)
              ),
              h("button", { 
                type: "button", 
                onClick: () => setSelectedTests([]),
                disabled: selectedTests.length === 0 
              }, "Clear All")
            ),
            h("div", { className: "shell-selected-tests calculator-selected-tests" },
              selectedTests.length === 0 ?
                h("p", null, "No tests selected. Search and click to add.")
              : selectedTests.map((test, idx) => {
                  const displayPrice = test.overridePrice != null ? test.overridePrice : test.price;
                  return h("div", { key: `${test.name}-${idx}`, className: "calculator-selected-row" },
                    h("div", { className: "calculator-selected-copy" },
                      h("span", null, test.name),
                      h("small", null, `Standard: ${Number(test.price || 0).toLocaleString()}`)
                    ),
                    h("label", null,
                      h("span", null, "Price"),
                      h("input", {
                        type: "number",
                        min: "0",
                        step: "1",
                        value: test.overridePrice != null ? test.overridePrice : "",
                        placeholder: String(test.price || 0),
                        onChange: (e) => {
                          const val = e.target.value === "" ? null : Math.max(0, parseInt(e.target.value) || 0);
                          setSelectedTests((curr) => 
                            curr.map((t, i) => i === idx ? { ...t, overridePrice: val } : t)
                          );
                        }
                      })
                    ),
                    h("strong", null, Number(displayPrice || 0).toLocaleString()),
                    h("button", { 
                      type: "button", 
                      onClick: () => setSelectedTests((curr) => curr.filter((_, i) => i !== idx))
                    }, "Remove")
                  );
                })
            ),
            h("div", { className: "shell-total-row calculator-total-row" },
              h("span", null, "Total"),
              h("strong", null, total.toLocaleString())
            )
          )
        )
      ) : null,
      type === "search" ? h(React.Fragment, null,
        h("input", { className: "shell-panel-input", value: query, onChange: (event) => setQuery(event.target.value), placeholder: "Search patient name, PID, phone, report number" }),
        h("div", { className: "shell-result-list" },
          patientMatches.length === 0 ? h("p", null, "Search patient records.") : patientMatches.map((order) => h("article", { key: `${order?.id}-${order?.pid}-${order?.date}` },
            h("div", null,
              h("strong", null, order?.patientName || "Unknown Patient"),
              h("span", null, `${order?.pid || "-"} \u00B7 ${order?.date || "-"} \u00B7 ${order?.status || "-"}`)
            ),
            h("div", { className: "shell-result-actions" },
              h("button", { type: "button", onClick: () => setSelectedOrder(order) }, "View"),
              h("button", { type: "button", onClick: () => setReceiptOrder(order) }, "Open Receipt")
            )
          ))
        )
      ) : null,
      h(PatientRecordDetailModal, {
        history: selectedOrder ? { patient: { patientName: selectedOrder.patientName, pid: selectedOrder.pid }, visits: [selectedOrder], visitCount: 1 } : null,
        nested: true,
        onClose: () => setSelectedOrder(null),
        onReceipt: setReceiptOrder
      }),
      receiptOrder ? h("div", { className: "modal-overlay shell-nested-modal", onClick: () => setReceiptOrder(null) },
        h("div", { className: "modal-content receipt-modal", onClick: (event) => event.stopPropagation() },
          h("div", { className: "dashboard-modal-header" },
            h("h3", null, "Receipt Preview"),
            h("button", { type: "button", className: "react-secondary-button", onClick: () => setReceiptOrder(null) }, "Close")
          ),
        h("iframe", { title: "Receipt Preview", srcDoc: buildReceiptHTML(receiptOrder, companyProfile) }),
        h("div", { className: "modal-footer-actions" },
            h("button", { type: "button", className: "react-primary-button", onClick: () => {
              const frame = document.querySelector(".receipt-modal iframe");
              if (frame && frame.contentWindow) frame.contentWindow.print();
            } }, "Print Receipt")
        )
        )
      ) : null
    )
  );
}

function CloseConfirmationModal({ onCancel, onConfirm }) {
  return h("div", { className: "modal-overlay react-fullscreen-modal app-close-overlay", onClick: onCancel },
    h("div", { className: "modal-content app-close-modal", onClick: (event) => event.stopPropagation() },
      h("div", { className: "app-close-icon" }, "!"),
      h("div", { className: "dashboard-modal-header app-close-header" },
        h("div", null,
          h("h3", null, "Close Silhouette?"),
          h("p", null, "The app will save the latest clinic data before closing.")
        )
      ),
      h("p", { className: "app-close-copy" }, "Choose OK only when you are ready to close the system. The window will disappear immediately while the final save is completed."),
      h("div", { className: "modal-footer-actions" },
        h("button", { type: "button", className: "react-secondary-button", onClick: onCancel }, "Cancel"),
        h("button", { type: "button", className: "react-primary-button", onClick: onConfirm }, "OK, Close App")
      )
    )
  );
}
function HeaderClock({ activeAppDate }) {
  const [clock, setClock] = React.useState(() => new Date());

  React.useEffect(() => {
    // Real system time: this stays independent of the selected working
    // date, matching actual timestamps/current runtime operations.
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // The header's DATE reflects the active application/business date
  // (today by default; the backdated selection when one is active). The
  // TIME always reflects real system time.
  const displayDate = activeAppDate instanceof Date && !Number.isNaN(activeAppDate.getTime()) ? activeAppDate : clock;
  const formattedDate = displayDate.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  });
  const formattedTime = clock.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });

  return h("div", { className: "shell-date-time-copy" },
    h("div", { className: "shell-device-date" }, formattedDate),
    h("div", { className: "shell-device-time" }, formattedTime)
  );
}

function CompanyLogo({ companyProfile, electronAPI }) {
  const startupLogo = companyProfile && companyProfile.logo ? companyProfile.logo : "";
  const [logo, setLogo] = React.useState(startupLogo);

  React.useEffect(() => {
    if (startupLogo) {
      setLogo(startupLogo);
      return undefined;
    }
    const api = electronAPI || window.electronAPI;
    if (!api || typeof api.loadCompanyLogo !== "function") return undefined;
    let cancelled = false;
    api.loadCompanyLogo().then((nextLogo) => {
      if (!cancelled && typeof nextLogo === "string" && nextLogo) setLogo(nextLogo);
    }).catch((error) => console.error("[STARTUP] Company logo load failed:", error));
    return () => { cancelled = true; };
  }, [startupLogo, electronAPI]);

  return logo
    ? h("img", { className: "sidebar-logo-image", src: logo, alt: `${companyProfile?.name || "Silhouette"} logo` })
    : h("div", { className: "sidebar-logo-mark" }, "+");
}

function HeaderPatientSearch({ onSelect }) {
  const [query, setQuery] = React.useState("");
  const [matches, setMatches] = React.useState([]);
  const [loading, setLoading] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const debouncedQuery = useDebouncedValue(query, 200);
  const requestRef = React.useRef(0);

  React.useEffect(() => {
    const requestId = ++requestRef.current;
    const searchQuery = debouncedQuery.trim();
    if (!searchQuery) {
      setMatches([]);
      setLoading(false);
      setActiveIndex(0);
      return undefined;
    }
    const api = window.electronAPI;
    if (!api || typeof api.searchPatients !== "function") {
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    api.searchPatients(searchQuery, { limit: 10 })
      .then((rows) => {
        if (requestId === requestRef.current) {
          setMatches(Array.isArray(rows) ? rows : []);
          setActiveIndex(0);
        }
      })
      .catch((error) => {
        if (requestId === requestRef.current) {
          console.error("[SEARCH] Patient autocomplete failed:", error);
          setMatches([]);
        }
      })
      .finally(() => {
        if (requestId === requestRef.current) setLoading(false);
      });
    return undefined;
  }, [debouncedQuery]);

  function selectPatient(patient) {
    onSelect(patient);
    setQuery("");
    setMatches([]);
  }

  return h("div", { className: "header-search-wrap" },
    h("span", { className: "header-search-icon" }, h(ShellIcon, { icon: Search })),
    h("input", {
      value: query,
      onChange: (event) => { setQuery(event.target.value); setMatches([]); },
      onKeyDown: (event) => {
        if (event.key === "Escape") {
          setQuery("");
          setMatches([]);
        } else if (event.key === "ArrowDown" && matches.length) {
          event.preventDefault();
          setActiveIndex((index) => Math.min(index + 1, matches.length - 1));
        } else if (event.key === "ArrowUp" && matches.length) {
          event.preventDefault();
          setActiveIndex((index) => Math.max(index - 1, 0));
        } else if (event.key === "Enter" && matches.length) {
          event.preventDefault();
          selectPatient(matches[activeIndex] || matches[0]);
        }
      },
      placeholder: "Search patients, reports, PID, phone...",
      autoComplete: "off",
      role: "combobox",
      "aria-expanded": Boolean(query.trim() && (matches.length || loading)),
      "aria-controls": "header-patient-results"
    }),
    matches.length || loading ? h("div", { id: "header-patient-results", className: "header-search-results", role: "listbox" },
      loading && !matches.length ? h("div", { className: "module-muted" }, "Searching...") : null,
      matches.map((order, index) => h("button", {
        key: `${order?.id}-${order?.pid}-${order?.date}-${order?.time}`,
        type: "button",
        role: "option",
        "aria-selected": index === activeIndex,
        className: index === activeIndex ? "active" : "",
        onMouseEnter: () => setActiveIndex(index),
        onClick: () => selectPatient(order)
      },
      h("strong", null, order?.patientName || "Unknown Patient"),
      h("span", null, `${order?.pid || "-"} \u00B7 ${order?.contact || order?.phone || "-"} \u00B7 ${order?.status || "-"}`)
      ))
    ) : null
  );
}

function WindowTitleBar({ title }) {
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    function handleMouseMove(event) {
      if (event.clientY <= 3) setVisible(true);
    }
    function handleWindowLeave() {
      setVisible(false);
    }
    window.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseleave", handleWindowLeave);
    window.addEventListener("blur", handleWindowLeave);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseleave", handleWindowLeave);
      window.removeEventListener("blur", handleWindowLeave);
    };
  }, []);

  function callWindowApi(method) {
    const api = window.electronAPI;
    if (api && typeof api[method] === "function") {
      api[method]();
      return;
    }
    if (method === "closeApp") window.close();
  }

  return h(React.Fragment, null,
    h("div", {
      className: "react-window-sensor",
      onMouseEnter: () => setVisible(true),
      "aria-hidden": "true"
    }),
    h("div", {
      className: `react-window-titlebar ${visible ? "visible" : ""}`,
      onMouseEnter: () => setVisible(true),
      onMouseLeave: () => setVisible(false),
      "aria-hidden": visible ? "false" : "true"
    },
      h("div", { className: "react-window-drag-region" },
        h("span", { className: "react-window-title" }, title || "Silhouette")
      ),
      h("div", { className: "react-window-controls", "aria-label": "Window controls" },
        h("button", { type: "button", onClick: () => callWindowApi("minimizeApp"), "aria-label": "Minimize window", title: "Minimize" }, "-"),
        h("button", { type: "button", onClick: () => callWindowApi("maximizeApp"), "aria-label": "Maximize window", title: "Maximize" }, "[]"),
        h("button", { type: "button", className: "close", onClick: () => callWindowApi("closeApp"), "aria-label": "Close window", title: "Close" }, "X")
      )
    )
  );
}

const HEADER_HANDOFF_ROUTES = new Set(["/analysis", "/inventory", "/pr-management", "/records", "/audit", "/clinical-services"]);

function AppShell({ currentPath, currentUser, appData, activeAppDate, onNavigate, onLogout, children }) {
  if (typeof window !== "undefined") {
    window.__silhouetteRenderCounts = window.__silhouetteRenderCounts || {};
    window.__silhouetteRenderCounts.AppShell = (window.__silhouetteRenderCounts.AppShell || 0) + 1;
    if (window.__silhouetteRenderCounts.AppShell <= 5) perfMark("AppShell render", `count=${window.__silhouetteRenderCounts.AppShell}`);
  }
  const [collapsed, setCollapsed] = React.useState(() => {
    try {
      return window.localStorage.getItem("silhouette.sidebarCollapsed") === "1";
    } catch (_) {
      return false;
    }
  });
  React.useEffect(() => {
    try {
      window.localStorage.setItem("silhouette.sidebarCollapsed", collapsed ? "1" : "0");
    } catch (_) {
      // Local preference persistence is best-effort only.
    }
  }, [collapsed]);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [panel, setPanel] = React.useState(null);
  const [headerPatient, setHeaderPatient] = React.useState(null);
  const [headerPatientLoading, setHeaderPatientLoading] = React.useState(false);
  const [headerPatientError, setHeaderPatientError] = React.useState(null);
  const headerPatientRequestRef = React.useRef(0);
  const [headerReceipt, setHeaderReceipt] = React.useState(null);
  const [headerAdminAccessPromptOpen, setHeaderAdminAccessPromptOpen] = React.useState(false);

  function openAuditFromHeader() {
    if (currentUser && currentUser.role === "Admin") {
      onNavigate("/audit");
      return;
    }
    setHeaderAdminAccessPromptOpen(true);
  }

  function openPatientHistory(patient) {
    const requestId = ++headerPatientRequestRef.current;
    setHeaderPatientError(null);
    setHeaderPatientLoading(true);
    setHeaderPatient({
      patient: { patientName: patient && patient.patientName, pid: patient && patient.pid },
      visits: [],
      visitCount: 0
    });
    const api = window.electronAPI;
    if (!api || typeof api.loadPatientHistory !== "function") {
      setHeaderPatientLoading(false);
      setHeaderPatientError("Patient history is unavailable.");
      return;
    }
    api.loadPatientHistory({
      patientSyncId: (patient && patient.patientSyncId) || null,
      pid: (patient && patient.pid) || null,
      patientName: (patient && patient.patientName) || null
    }).then((result) => {
      if (requestId !== headerPatientRequestRef.current) return;
      const visits = result && Array.isArray(result.visits) ? result.visits : [];
      const resolvedPatient = (result && result.patient) || { patientName: patient && patient.patientName, pid: patient && patient.pid };
      setHeaderPatient({ patient: resolvedPatient, visits, visitCount: (result && result.visitCount) || visits.length });
    }).catch((error) => {
      if (requestId !== headerPatientRequestRef.current) return;
      console.error("[PATIENT HISTORY] Unable to load patient history:", error);
      setHeaderPatientError("Unable to load this patient's history.");
    }).finally(() => {
      if (requestId === headerPatientRequestRef.current) setHeaderPatientLoading(false);
    });
  }
  const [closeConfirmOpen, setCloseConfirmOpen] = React.useState(false);
  const [draftCount, setDraftCount] = React.useState(() => appData && Array.isArray(appData.drafts) ? appData.drafts.length : 0);
  const routes = ROUTES.filter((route) => route.path !== "/legacy");
  const initials = currentUser && currentUser.fullName ? currentUser.fullName.slice(0, 1).toUpperCase() : "S";
  const companyProfile = appData && appData.companyProfile ? appData.companyProfile : {};
  const companyName = companyProfile.name || "Silhouette";
  React.useEffect(() => {
    function requestClose() {
      setCloseConfirmOpen(true);
    }
    window.addEventListener("silhouette-close-request", requestClose);
    const api = window.electronAPI;
    if (api && typeof api.onCloseRequest === "function") api.onCloseRequest(requestClose);
    return () => window.removeEventListener("silhouette-close-request", requestClose);
  }, []);

  function confirmAppClose() {
    setCloseConfirmOpen(false);
    const api = window.electronAPI;
    if (api && typeof api.closeApp === "function") {
      api.closeApp().catch((error) => console.error("[CLOSE] Unable to close app:", error));
      return;
    }
    if (api && typeof api.confirmShutdown === "function") api.confirmShutdown();
  }


  React.useEffect(() => {
    setDraftCount(appData && Array.isArray(appData.drafts) ? appData.drafts.length : 0);
  }, [appData && appData.drafts]);

  React.useEffect(() => {
    function handleDraftUpdate(event) {
      if (event && event.detail && typeof event.detail.count === "number") {
        setDraftCount(event.detail.count);
      }
    }
    window.addEventListener("silhouette-drafts-updated", handleDraftUpdate);
    return () => window.removeEventListener("silhouette-drafts-updated", handleDraftUpdate);
  }, []);

  React.useEffect(() => {
    if (!panel && !headerPatient && !headerReceipt) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [panel, headerPatient, headerReceipt]);

  React.useEffect(() => {
    function handleTableRowClick(event) {
      const row = event.target.closest(".dashboard-table tbody tr, .module-table tbody tr, .inventory-table tbody tr");
      if (!row) return;
      const table = row.closest("table");
      if (!table) return;
      const wasSelected = row.classList.contains("selected-row");
      table.querySelectorAll("tbody tr.selected-row").forEach((item) => item.classList.remove("selected-row"));
      if (!wasSelected) row.classList.add("selected-row");
    }
    document.addEventListener("click", handleTableRowClick);
    return () => document.removeEventListener("click", handleTableRowClick);
  }, []);


  return h(React.Fragment, null,
    h(WindowTitleBar, { title: companyName }),
    h("div", { className: `react-app-shell sil-ui-shell ${collapsed ? "sidebar-collapsed" : ""} ${drawerOpen ? "sidebar-drawer-open" : ""}` },
    h("button", {
      type: "button",
      className: "sidebar-drawer-scrim",
      onClick: () => setDrawerOpen(false),
      "aria-label": "Close navigation"
    }),
    h("aside", { className: "react-shell-sidebar", "aria-label": "React Navigation" },
      h("div", { className: "sidebar-logo-row" },
        h(CompanyLogo, { companyProfile, electronAPI: window.electronAPI }),
        !collapsed ? h("div", { className: "sidebar-logo-text" }, h("strong", null, companyName), h("span", null, "Diagnostics")) : null,
        h("button", {
          type: "button",
          className: "sidebar-collapse-button",
          onClick: () => setCollapsed((value) => !value),
          "aria-label": collapsed ? "Expand sidebar" : "Collapse sidebar"
        }, collapsed ? ">" : "<")
      ),
      h("nav", { className: "sidebar-menu" },
        routes.map((route) => h("button", {
          key: route.path,
          type: "button",
          className: currentPath === route.path ? "active" : "",
          onClick: () => {
            onNavigate(route.path);
            setDrawerOpen(false);
          },
          title: route.label
        },
          h("span", { className: "nav-icon" }, h(ShellIcon, { icon: NAV_ICONS[route.path] })),
          h("span", { className: "nav-label" }, route.label),
          route.path === "/drafts" && draftCount > 0 ? h("span", { className: "sidebar-draft-badge" }, String(draftCount)) : null
        ))
      ),
      h("div", { className: "sidebar-profile" },
        h("div", { className: "sidebar-avatar" }, initials),
        h("div", { className: "sidebar-profile-text" },
          h("strong", null, currentUser ? currentUser.fullName : "Silhouette User"),
          h("span", null, currentUser ? currentUser.role : "Staff")
        )
      ),
      h("button", { className: "sidebar-logout-button", type: "button", onClick: onLogout },
        h("span", { className: "nav-icon" }, h(ShellIcon, { icon: ArrowRight })),
        h("span", { className: "nav-label" }, "Logout")
      )
    ),
    h("div", { className: `react-shell-workspace${HEADER_HANDOFF_ROUTES.has(currentPath) ? " header-handoff-shell" : ""}` },
      h("header", { className: "react-shell-header" },
        h("div", { className: "header-tool-left" },
          h("button", {
            className: "shell-action-button sidebar-drawer-toggle",
            type: "button",
            onClick: () => setDrawerOpen((value) => !value),
            "aria-label": drawerOpen ? "Close navigation" : "Open navigation"
          }, h(ShellIcon, { icon: Menu })),
          h("div", { className: "sil-ui-header-brand" }, h(CompanyLogo, { companyProfile, electronAPI: window.electronAPI })),
          h("button", { className: "shell-action-button calculator-button", type: "button", onClick: () => setPanel("calculator"), "aria-label": "Open test price calculator", title: "Test price calculator" }, h(ShellIcon, { icon: Calculator }))
        ),
        h(HeaderPatientSearch, { onSelect: openPatientHistory }),
        h("div", { className: "react-shell-actions" },
          h("button", { className: "shell-action-button clinical-services-button", type: "button", onClick: () => onNavigate("/clinical-services"), "aria-label": "Clinical Services", title: "Clinical Services" }, h(ShellIcon, { icon: Activity })),
          h("div", { className: "shell-date-time" },
            h(HeaderClock, { activeAppDate })
          ),
          h("button", { className: "shell-action-button", type: "button", onClick: openAuditFromHeader, "aria-label": "Open audit notifications", title: "Open audit history" }, h(ShellIcon, { icon: Bell })),
          h("div", { className: "sil-ui-header-user", title: currentUser ? `${currentUser.fullName} (${currentUser.role})` : "Current user" },
            h("div", { className: "sil-ui-header-avatar" }, initials),
            h("div", { className: "sil-ui-header-user-copy" },
              h("strong", null, currentUser ? currentUser.fullName : "Silhouette User"),
              h("span", null, currentUser ? currentUser.role : "Staff")
            )
          )
        )
      ),
      h("main", { className: "react-shell-main" }, children)
    ),
    h("nav", { className: "sil-ui-mobile-nav", "aria-label": "Mobile navigation" },
      [
        { path: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
        { path: "/billing", label: "Billing", icon: Receipt },
        { path: "/records", label: "Records", icon: ClipboardList }
      ].map((route) => h("button", {
        key: route.path,
        type: "button",
        className: currentPath === route.path ? "active" : "",
        onClick: () => onNavigate(route.path)
      }, h(ShellIcon, { icon: route.icon }), h("span", null, route.label))),
      h("button", { type: "button", onClick: () => setDrawerOpen(true), "aria-label": "Open more navigation" }, h(ShellIcon, { icon: Menu }), h("span", null, "More"))
    ),
    h(PatientRecordDetailModal, {
      history: headerPatient,
      loading: headerPatientLoading,
      error: headerPatientError,
      onClose: () => { setHeaderPatient(null); setHeaderPatientError(null); },
      onReceipt: setHeaderReceipt
    }),
    headerReceipt ? h("div", { className: "modal-overlay", onClick: () => setHeaderReceipt(null) },
      h("div", { className: "modal-content receipt-modal", onClick: (event) => event.stopPropagation() },
        h("div", { className: "dashboard-modal-header" },
          h("h3", null, "Receipt Preview"),
          h("button", { type: "button", className: "react-secondary-button", onClick: () => setHeaderReceipt(null) }, "Close")
        ),
        h("iframe", { title: "Receipt Preview", srcDoc: buildReceiptHTML(headerReceipt, appData && appData.companyProfile ? appData.companyProfile : {}) }),
        h("div", { className: "modal-footer-actions" },
          h("button", { type: "button", className: "react-primary-button", onClick: () => {
            const frame = document.querySelector(".receipt-modal iframe");
            if (frame && frame.contentWindow) frame.contentWindow.print();
          } }, "Print Receipt")
        )
      )
    ) : null,
    closeConfirmOpen ? h(CloseConfirmationModal, { onCancel: () => setCloseConfirmOpen(false), onConfirm: confirmAppClose }) : null,
    h(AdminAccessRequiredModal, { open: headerAdminAccessPromptOpen, onClose: () => setHeaderAdminAccessPromptOpen(false) }),
    h(ShellUtilityPanel, { type: panel, appData, electronAPI: window.electronAPI, onClose: () => setPanel(null), onNavigate })
    )
  );
}

// Phase 8B minimal startup-failure surface. Intentionally not the full
// recovery UI (that comes in a later phase) - just enough to stop the app
// from proceeding into the normal authenticated flow as if the local
// database were healthy, with the only two safe actions currently
// supported: retry the check, or exit.
function StartupHealthFailureView({ error, onRetry, onExit }) {
  return h("div", { className: "react-placeholder-view", style: { maxWidth: 460, margin: "96px auto", textAlign: "center" } },
    h("h2", null, "Silhouette could not verify the local database."),
    h("p", null, (error && error.message) || "An unexpected startup problem occurred."),
    h("div", { style: { display: "flex", gap: 12, justifyContent: "center", marginTop: 18 } },
      h("button", { type: "button", className: "react-primary-button", onClick: onRetry }, "Retry"),
      h("button", { type: "button", className: "react-secondary-button", onClick: onExit }, "Exit")
    )
  );
}

function App({ initialPath, electronAPI, initialUser, initialData, startupDataPromise }) {
  if (typeof window !== "undefined") {
    window.__silhouetteRenderCounts = window.__silhouetteRenderCounts || {};
    window.__silhouetteRenderCounts.App = (window.__silhouetteRenderCounts.App || 0) + 1;
    if (window.__silhouetteRenderCounts.App <= 8) perfMark("App.jsx render", `count=${window.__silhouetteRenderCounts.App}`);
  }
  const [currentPath, setCurrentPath] = React.useState(initialPath || routeFromLocation(window.location));
  const [currentUser, setCurrentUser] = React.useState(() => sanitizeUser(initialUser) || readStoredUser());
  const [pendingUser, setPendingUser] = React.useState(null);
  const [authData, setAuthData] = React.useState(() => initialData || null);
  const [authError, setAuthError] = React.useState("");
  const [authLoading, setAuthLoading] = React.useState(!initialData);
  const [dbHealthError, setDbHealthError] = React.useState(null);
  const [successState, setSuccessState] = React.useState(null);
  // Single authoritative selected business/working date, shared by the
  // header display and Dashboard. Real system time (HeaderClock's live
  // clock, audit/save timestamps) is intentionally left independent of
  // this and continues to use new Date()/Date.now() directly.
  const [activeAppDate, setActiveAppDate] = React.useState(() => new Date());
  const firstCommitLogged = React.useRef(false);
  const startupReadyNotified = React.useRef(false);
  const routeNavigationStartedAt = React.useRef(null);

  function notifyStartupReady(reason = "startup-ready") {
    if (startupReadyNotified.current) return;
    startupReadyNotified.current = true;
    perfMark("startup ready for background work", reason);
    const api = electronAPI || window.electronAPI;
    if (api && typeof api.notifyStartupUiReady === "function") {
      api.notifyStartupUiReady();
    }
  }

  React.useLayoutEffect(() => {
    if (firstCommitLogged.current) return;
    firstCommitLogged.current = true;
    perfMark("App.jsx mounted", `path=${currentPath} authenticated=${Boolean(currentUser)}`);
    requestAnimationFrame(() => {
      perfMark("first committed UI rendered");
      if (initialData) notifyStartupReady("initial-data-present");
    });
  }, [currentPath, currentUser]);

  React.useLayoutEffect(() => {
    if (!currentUser) return;
    const startedAt = routeNavigationStartedAt.current;
    const duration = startedAt ? Math.round(performance.now() - startedAt) : 0;
    perfMark("route committed", `path=${currentPath}${startedAt ? ` duration=${duration}ms` : ""}`);
    routeNavigationStartedAt.current = null;
  }, [currentPath, currentUser]);

  React.useEffect(() => {
    function handleHashChange() {
      setCurrentPath(routeFromLocation(window.location));
    }
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    const api = electronAPI || window.electronAPI;
    const loadStartup = api && typeof api.loadStartupData === "function" ? api.loadStartupData : null;
    if (initialData) {
      setAuthLoading(false);
      notifyStartupReady("initial-data-present");
      return () => { cancelled = true; };
    }

    const startupPromise = startupDataPromise || (loadStartup ? loadStartup() : null);
    if (!startupPromise) {
      setAuthLoading(false);
      notifyStartupReady("startup-load-unavailable");
      return () => { cancelled = true; };
    }

    setAuthLoading(true);
    const loadStartedAt = performance.now();
    const loadLabel = startupDataPromise ? "api.loadStartupData prefetch" : "api.loadStartupData";
    perfMark(`${loadLabel} awaiting`);
    startupPromise
      .then((data) => {
        if (!cancelled) {
          const nextData = data || {};
          const sizeStartedAt = performance.now();
          const sizeSummary = summarizeStartupData(nextData);
          perfMark(`${loadLabel} data size calculated`, `duration=${Math.round(performance.now() - sizeStartedAt)}ms ${sizeSummary}`);
          window.SilhouetteReactData = nextData;
          setAuthData(nextData);
          setAuthError("");
          perfMark(`${loadLabel} completed`, `duration=${Math.round(performance.now() - loadStartedAt)}ms ${sizeSummary}`);
          notifyStartupReady(`${loadLabel} completed`);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          perfMark(`${loadLabel} failed`, error && error.message ? error.message : "unknown");
          setAuthError(error && error.message ? error.message : "Unable to load users.");
          notifyStartupReady(`${loadLabel} failed`);
        }
      })
      .finally(() => {
        if (!cancelled) setAuthLoading(false);
      });

    return () => { cancelled = true; };
  }, [electronAPI, initialData, startupDataPromise]);

  // Phase 8B startup health gate. Runs once per mount, independent of the
  // startup-data load above. If the local database fails its health check,
  // dbHealthError blocks the render below into a minimal Retry/Exit surface
  // instead of proceeding into the normal login/app flow as if healthy.
  // Absence of getStartupHealth (older preload, or a test harness's mock
  // electronAPI) is treated as healthy, not as a failure.
  React.useEffect(() => {
    let cancelled = false;
    const api = electronAPI || window.electronAPI;
    const getHealth = api && typeof api.getStartupHealth === "function" ? api.getStartupHealth : null;
    if (!getHealth) return () => { cancelled = true; };
    getHealth()
      .then((result) => {
        if (cancelled) return;
        if (result && result.ok === false) {
          setDbHealthError(result.error || { message: "Silhouette could not verify the local database.", category: "unknown" });
        }
      })
      .catch((error) => {
        if (cancelled) return;
        setDbHealthError({ message: error && error.message ? error.message : "Silhouette could not verify the local database.", category: "check-failed" });
      });
    return () => { cancelled = true; };
  }, [electronAPI]);

    React.useEffect(() => {
    function handleDataUpdated(event) {
      const nextData = event && event.detail ? event.detail.data : null;
      if (!nextData || typeof nextData !== "object") return;
      window.SilhouetteReactData = nextData;
      setAuthData(nextData);
    }
    window.addEventListener("silhouette-data-updated", handleDataUpdated);
    return () => window.removeEventListener("silhouette-data-updated", handleDataUpdated);
  }, []);

  function navigate(path, options = {}) {
    const normalized = normalizeRoutePath(path || DEFAULT_ROUTE);
    if (normalized === currentPath) return;
    if (!options.force) {
      const event = new CustomEvent("silhouette-before-navigate", { cancelable: true, detail: { to: normalized, from: currentPath } });
      window.dispatchEvent(event);
      if (event.defaultPrevented) return;
    }
    window.location.hash = normalized;
    routeNavigationStartedAt.current = performance.now();
    perfMark("route navigation requested", `path=${normalized}`);
    setCurrentPath(normalized);
  }

  function openLegacy() {
    const nextUrl = `${window.location.pathname}?legacy=1`;
    window.location.replace(nextUrl);
  }

  function handleLogin(username, password) {
    const result = authenticateUser(authData && authData.users ? authData.users : [], username, password);
    if (!result.success) {
      const message = result.error && result.error.startsWith("Please enter") ? result.error : "Invalid Username or Password";
      setAuthError("");
      setTimeout(() => setAuthError(message), 0);
      return;
    }

    setPendingUser(result.user);
    writeStoredUser(result.user);
    setAuthError("");
    setSuccessState({ type: "login", user: result.user });
  }

  async function handleSignup(form) {
    const api = electronAPI || window.electronAPI;
    let baseData = authData || {};
    const prepared = prepareSignupData(baseData, form);
    if (!prepared.ok) {
      setAuthLoading(false);
      setAuthError((prepared.errors || ["Unable to create account."]).join(" "));
      return;
    }

    if (!api || typeof api.createUserAccount !== "function") {
      setAuthError("Unable to save account. Storage adapter is unavailable.");
      return;
    }

    setAuthLoading(true);
    try {
      if (baseData.startupOnly) {
        if (typeof api.createUserAccount !== "function") {
          throw new Error("Storage adapter does not support lightweight account creation.");
        }
        const createdUser = prepared.data.users[prepared.data.users.length - 1];
        const createdAudit = Array.isArray(prepared.data.auditLog) ? prepared.data.auditLog[0] : null;
        const result = await api.createUserAccount({
          user: createdUser,
          audit: createdAudit,
          currentUser: prepared.user
        });
        if (!result || result.success === false) {
          throw new Error(result && result.error ? result.error : "Unable to create account.");
        }
        const nextData = {
          ...baseData,
          users: [...(baseData.users || []), result.user || createdUser],
          auditLog: result.audit ? [result.audit] : []
        };
        window.SilhouetteReactData = nextData;
        setAuthData(nextData);
        setPendingUser(prepared.user);
        writeStoredUser(prepared.user);
        setAuthError("");
        setSuccessState({ type: "signup", user: prepared.user });
        return;
      }
      throw new Error("Full-state account persistence is no longer supported.");
    } catch (error) {
      setAuthError(error && error.message ? error.message : "Unable to create account.");
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    writeStoredUser(null);
    setCurrentUser(null);
    setPendingUser(null);
    setSuccessState(null);
    setAuthError("");
    try {
      window.sessionStorage.removeItem("silhouette.dashboardAssemblyShown");
    } catch (_) {
      // Best-effort local preference only.
    }
    navigate(DEFAULT_ROUTE);
  }

  function greetingFor(user, date = new Date()) {
    const hour = date.getHours();
    const name = user && user.fullName ? user.fullName : "Staff";
    if (hour < 12) return { greeting: `Good Morning, ${name}`, message: "Have a productive day ahead." };
    if (hour < 17) return { greeting: `Good Afternoon, ${name}`, message: "Hope your day is going well." };
    return { greeting: `Good Evening, ${name}`, message: "Wishing you a smooth shift ahead." };
  }

  function renderRoute() {
    const route = ROUTES.find((item) => item.path === currentPath) || ROUTES.find((item) => item.path === DEFAULT_ROUTE);
    if (!route) return h(LegacyFallbackView);
    const RouteModule = getRouteModule(route.module);
    const routeInitialData = authData && !authData.startupOnly && !authData.moduleData ? authData : null;
    if (route.module === "dashboard") {
      return h(RouteModule, {
        currentUser,
        electronAPI: electronAPI || window.electronAPI,
        initialData: routeInitialData,
        appDate: activeAppDate,
        onAppDateChange: setActiveAppDate,
        onNavigate: navigate
      });
    }
    if (route.module === "billing") {
      return h(RouteModule, {
        currentUser,
        electronAPI: electronAPI || window.electronAPI,
        initialData: routeInitialData,
        appDate: activeAppDate
      });
    }
    if (route.module === "clinical-services") {
      return h(RouteModule, {
        currentUser,
        electronAPI: electronAPI || window.electronAPI,
        initialData: null
      });
    }
    if (route.module === "drafts") {
      return h(RouteModule, {
        currentUser,
        electronAPI: electronAPI || window.electronAPI,
        initialData: routeInitialData,
        onNavigate: navigate
      });
    }
    if (route.module === "records") {
      return h(RouteModule, {
        currentUser,
        electronAPI: electronAPI || window.electronAPI,
        initialData: routeInitialData
      });
    }
    if (route.module === "inventory") {
      return h(RouteModule, {
        currentUser,
        electronAPI: electronAPI || window.electronAPI,
        initialData: routeInitialData
      });
    }
    if (route.module === "pr-management") {
      return h(RouteModule, {
        currentUser,
        electronAPI: electronAPI || window.electronAPI,
        initialData: routeInitialData
      });
    }
    if (route.module === "analysis") {
      return h(RouteModule, {
        currentUser,
        electronAPI: electronAPI || window.electronAPI,
        initialData: routeInitialData
      });
    }
    if (route.module === "expenses") {
      return h(RouteModule, {
        currentUser,
        electronAPI: electronAPI || window.electronAPI,
        initialData: routeInitialData
      });
    }
    if (route.module === "audit") {
      return h(RouteModule, {
        currentUser,
        electronAPI: electronAPI || window.electronAPI,
        initialData: routeInitialData
      });
    }
    if (route.module === "settings") {
      return h(RouteModule, {
        currentUser,
        electronAPI: electronAPI || window.electronAPI,
        initialData: routeInitialData
      });
    }
    if (route.module === "legacy") return h(LegacyFallbackView);
    return h(PlaceholderView, { title: route.label });
  }

  const activeRoute = ROUTES.find((item) => item.path === currentPath);
  if (activeRoute && activeRoute.module === "legacy") {
    return h(AppShell, { currentPath, currentUser, appData: authData, activeAppDate, onNavigate: navigate, onLogout: handleLogout },
      h(RouteErrorBoundary, { routeKey: currentPath }, h(LegacyFallbackView))
    );
  }

  if (successState) {
    const greeting = successState.type === "signup"
      ? { greeting: `Welcome, ${successState.user.fullName}`, message: "Account Created Successfully" }
      : greetingFor(successState.user);
    return h(React.Fragment, null,
      h(WindowTitleBar, { title: authData?.companyProfile?.name || "Silhouette" }),
      h(SuccessView, {
        title: "Welcome to your dashboard",
        greeting: greeting.greeting,
        message: greeting.message,
        onComplete: () => {
          const nextUser = pendingUser;
          if (!nextUser) return;
          setCurrentUser(nextUser);
          setPendingUser(null);
          setSuccessState(null);
          navigate(DEFAULT_ROUTE);
        }
      })
    );
  }

  if (dbHealthError) {
    return h(StartupHealthFailureView, {
      error: dbHealthError,
      onRetry: () => window.location.reload(),
      onExit: () => {
        const api = electronAPI || window.electronAPI;
        if (api && typeof api.closeApp === "function") api.closeApp();
      }
    });
  }

  if (!currentUser) {
    return h(React.Fragment, null,
      h(WindowTitleBar, { title: authData?.companyProfile?.name || "Silhouette" }),
      h(LoginView, {
        loading: authLoading,
        error: authError,
        onLogin: handleLogin,
        onSignup: handleSignup,
        onLegacy: openLegacy,
        media: { src: "./assets/login-glass-loop.mp4", type: "video" },
        companyProfile: authData && authData.companyProfile ? authData.companyProfile : {}
      })
    );
  }

  return h(AppShell, { currentPath, currentUser, appData: authData, activeAppDate, onNavigate: navigate, onLogout: handleLogout },
    h(RouteErrorBoundary, { routeKey: currentPath }, renderRoute())
  );
}

module.exports = {
  App,
  AppShell,
  authenticateUser,
  LegacyFallbackView,
  LoginView,
  PlaceholderView,
  prepareSignupData
};












