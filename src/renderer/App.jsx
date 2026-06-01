"use strict";

const React = require("react");
const { appendAuditLog, createUser, VALID_ROLES } = require("./settings/settingsLogic");
const { buildReceiptHTML } = require("./billing/receiptTemplate");
const { ROUTES, DEFAULT_ROUTE, normalizeRoutePath, routeFromLocation } = require("./routing");

const h = React.createElement;
const SESSION_USER_KEY = "silhouette.react.currentUser";

function perfMark(label, details = "") {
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

function SuccessView({ title, greeting, message, seconds }) {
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
  "/dashboard": "\u{1F3E0}",
  "/billing": "\u{1F9FE}",
  "/drafts": "\u{1F4DD}",
  "/records": "\u{1F4CB}",
  "/inventory": "\u{1F9EA}",
  "/pr-management": "\u{1F91D}",
  "/analysis": "\u{1F4CA}",
  "/expenses": "\u{1F4B3}",
  "/audit": "\u{1F550}",
  "/settings": "\u2699\uFE0F"
});

function findHeaderPatientMatches(orders = [], query = "", limit = 10) {
  const lowered = String(query || "").trim().toLowerCase();
  if (!lowered) return [];
  return (Array.isArray(orders) ? orders : [])
    .filter((order) => [order?.patientName, order?.pid, order?.contact, order?.phone, order?.reportNumber, order?.id]
      .some((value) => String(value || "").toLowerCase().includes(lowered)))
    .slice(0, limit);
}

function ShellUtilityPanel({ type, appData, onClose, onNavigate }) {
  const [query, setQuery] = React.useState("");
  const [selectedTests, setSelectedTests] = React.useState([]);
  const [selectedOrder, setSelectedOrder] = React.useState(null);
  const [receiptOrder, setReceiptOrder] = React.useState(null);
  const [calendarDate, setCalendarDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const inventory = appData && Array.isArray(appData.inventory) ? appData.inventory : [];
  const orders = appData && Array.isArray(appData.orders) ? appData.orders : [];
  const companyProfile = appData && appData.companyProfile ? appData.companyProfile : {};
  const normalized = query.trim().toLowerCase();
  const testMatches = normalized
    ? inventory.filter((item) => `${item?.name || ""} ${item?.category || ""}`.toLowerCase().includes(normalized)).slice(0, 8)
    : [];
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
  const selectedOrderServices = Array.isArray(selectedOrder?.services) ? selectedOrder.services : [];

  React.useEffect(() => {
    if (selectedOrder && !orders.some((order) => String(order?.id) === String(selectedOrder?.id))) {
      setSelectedOrder(null);
    }
    if (receiptOrder && !orders.some((order) => String(order?.id) === String(receiptOrder?.id))) {
      setReceiptOrder(null);
    }
  }, [orders, selectedOrder, receiptOrder]);

  function addCalculatorTest(item) {
    setSelectedTests((current) => [...current, { ...item, originalPrice: item.price, overridePrice: null }]);
  }

  function updateCalculatorOverride(index, value) {
    const parsed = Number(value);
    setSelectedTests((current) => current.map((item, itemIndex) => itemIndex === index
      ? { ...item, overridePrice: value === "" || Number.isNaN(parsed) ? null : Math.max(0, parsed) }
      : item));
  }

  if (!type) return null;

  return h("div", { className: "shell-panel-overlay", onClick: onClose },
    h("section", { className: `shell-floating-panel ${type === "calculator" ? "wide" : ""}`, onClick: (event) => event.stopPropagation() },
      h("div", { className: "shell-panel-header" },
        h("div", null,
          h("h3", null, type === "calendar" ? "Calendar" : type === "calculator" ? "Test Price Calculator" : "Patient Search"),
          h("p", null, type === "calendar" ? "Select day, month, and year" : type === "calculator" ? "Read-only pricing utility" : "Live patient lookup")
        ),
        h("button", { type: "button", className: "shell-icon-button", onClick: onClose, "aria-label": "Close panel" }, "\u00D7")
      ),
      type === "calendar" ? h("div", { className: "shell-calendar-picker" },
        h("label", null, "Choose Date", h("input", {
          className: "shell-panel-input",
          type: "date",
          value: calendarDate,
          onChange: (event) => {
            setCalendarDate(event.target.value);
            window.dispatchEvent(new CustomEvent("silhouette-date-filter", { detail: { date: event.target.value } }));
          }
        })),
        h("div", { className: "shell-selected-date" },
          h("span", null, "Selected"),
          h("strong", null, calendarDate || "No date selected")
        )
      ) : null,
      type === "calculator" ? h("div", { className: "calculator-panel-layout" },
        h("div", { className: "calculator-search-card" },
          h("input", { className: "shell-panel-input", value: query, onChange: (event) => setQuery(event.target.value), placeholder: "Search test name or category" }),
          h("div", { className: "shell-suggestion-list calculator-suggestion-list" },
            testMatches.map((item) => h("button", {
              key: item?.id || item?.name,
              type: "button",
              onClick: () => addCalculatorTest(item)
            }, h("span", null, item?.name || "Unnamed test"), h("strong", null, Number(item?.price || 0).toLocaleString())))
          )
        ),
        h("aside", { className: "calculator-selected-card" },
          h("div", { className: "calculator-selected-head" },
            h("div", null, h("strong", null, "Selected Tests"), h("span", null, `${selectedTests.length} item${selectedTests.length === 1 ? "" : "s"}`)),
            h("button", { type: "button", onClick: () => setSelectedTests([]), disabled: selectedTests.length === 0 }, "Clear")
          ),
          h("div", { className: "shell-selected-tests calculator-selected-tests" },
            selectedTests.length === 0 ? h("p", null, "Select tests to calculate total.") : selectedTests.map((item, index) => {
              const effectivePrice = item.overridePrice != null ? item.overridePrice : item.price;
              return h("div", { key: `${item.name}-${index}`, className: "calculator-selected-row" },
                h("div", { className: "calculator-selected-copy" },
                  h("span", null, item.name),
                  h("small", null, `Standard: ${Number(item.originalPrice != null ? item.originalPrice : item.price || 0).toLocaleString()}`)
                ),
                h("label", { className: "calculator-vip-field" },
                  h("span", null, "VIP Price"),
                  h("input", {
                    type: "number",
                    min: "0",
                    step: "0.01",
                    value: item.overridePrice != null ? item.overridePrice : "",
                    placeholder: String(item.price || 0),
                    onChange: (event) => updateCalculatorOverride(index, event.target.value)
                  })
                ),
                h("strong", null, Number(effectivePrice || 0).toLocaleString()),
                h("button", { type: "button", onClick: () => setSelectedTests((current) => current.filter((_, itemIndex) => itemIndex !== index)) }, "Remove")
              );
            })
          ),
          h("div", { className: "shell-total-row calculator-total-row" }, h("span", null, "Total"), h("strong", null, total.toLocaleString()))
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
      selectedOrder ? h("div", { className: "modal-overlay shell-nested-modal", onClick: () => setSelectedOrder(null) },
        h("div", { className: "modal-content patient-modal", onClick: (event) => event.stopPropagation() },
          h("div", { className: "dashboard-modal-header" },
            h("h3", null, selectedOrder?.patientName || "Patient Details"),
            h("button", { type: "button", className: "react-secondary-button", onClick: () => setSelectedOrder(null) }, "Close")
          ),
          h("div", { className: "patient-detail-grid" },
            h("div", null, h("span", null, "PID"), h("strong", null, selectedOrder?.pid || "-")),
            h("div", null, h("span", null, "Phone"), h("strong", null, selectedOrder?.contact || selectedOrder?.phone || "-")),
            h("div", null, h("span", null, "Date"), h("strong", null, selectedOrder?.date || "-")),
            h("div", null, h("span", null, "Status"), h("strong", null, selectedOrder?.status || "-")),
            h("div", null, h("span", null, "Payment"), h("strong", null, selectedOrder?.paymentMethod || "-")),
            h("div", null, h("span", null, "Total"), h("strong", null, Number(selectedOrder?.total || 0).toLocaleString()))
          ),
          h("h4", null, "Services"),
          h("div", { className: "patient-service-list" },
            selectedOrderServices.length === 0 ? h("p", null, "No services recorded.") : selectedOrderServices.map((service, index) => h("div", { key: index },
              h("span", null, service?.name || service?.serviceName || String(service || "")),
              h("strong", null, Number(service?.price || service?.amount || 0).toLocaleString())
            ))
          ),
          h("div", { className: "modal-footer-actions" },
            h("button", { type: "button", className: "react-secondary-button", onClick: () => setReceiptOrder(selectedOrder) }, "View Receipt"),
            h("button", { type: "button", className: "react-primary-button", onClick: () => setReceiptOrder(selectedOrder) }, "Print Receipt")
          )
        )
      ) : null,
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
function HeaderClock() {
  const [clock, setClock] = React.useState(() => new Date());

  React.useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedDate = clock.toLocaleDateString("en-US", {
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

function AppShell({ currentPath, currentUser, appData, onNavigate, onLogout, children }) {
  if (typeof window !== "undefined") {
    window.__silhouetteRenderCounts = window.__silhouetteRenderCounts || {};
    window.__silhouetteRenderCounts.AppShell = (window.__silhouetteRenderCounts.AppShell || 0) + 1;
    if (window.__silhouetteRenderCounts.AppShell <= 5) perfMark("AppShell render", `count=${window.__silhouetteRenderCounts.AppShell}`);
  }
  const [collapsed, setCollapsed] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [panel, setPanel] = React.useState(null);
  const [headerSearch, setHeaderSearch] = React.useState("");
  const [headerMatches, setHeaderMatches] = React.useState([]);
  const [headerSearchLoading, setHeaderSearchLoading] = React.useState(false);
  const [headerPatient, setHeaderPatient] = React.useState(null);
  const [headerReceipt, setHeaderReceipt] = React.useState(null);
  const [closeConfirmOpen, setCloseConfirmOpen] = React.useState(false);
  const [draftCount, setDraftCount] = React.useState(() => appData && Array.isArray(appData.drafts) ? appData.drafts.length : 0);
  const routes = ROUTES.filter((route) => route.path !== "/legacy");
  const initials = currentUser && currentUser.fullName ? currentUser.fullName.slice(0, 1).toUpperCase() : "S";
  const orders = React.useMemo(() => appData && Array.isArray(appData.orders) ? appData.orders : [], [appData]);
  const companyProfile = appData && appData.companyProfile ? appData.companyProfile : {};
  const companyLogo = companyProfile.logo || "";
  const companyName = companyProfile.name || "Silhouette";
  const headerPatientServices = Array.isArray(headerPatient?.services) ? headerPatient.services : [];
  React.useEffect(() => {
    const query = headerSearch.trim();
    if (!query) {
      setHeaderMatches([]);
      setHeaderSearchLoading(false);
      return undefined;
    }

    const localMatches = findHeaderPatientMatches(orders, query, 10);
    setHeaderMatches(localMatches);
    setHeaderSearchLoading(localMatches.length === 0);

    let cancelled = false;
    const api = window.electronAPI;
    if (!api || typeof api.searchPatients !== "function") {
      setHeaderSearchLoading(false);
      return () => {
        cancelled = true;
      };
    }
    api.searchPatients(query, { limit: 10 })
      .then((rows) => {
        if (!cancelled) {
          const remoteMatches = Array.isArray(rows) ? rows : [];
          setHeaderMatches(remoteMatches.length ? remoteMatches : localMatches);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("[SEARCH] Patient autocomplete failed:", error);
          setHeaderMatches(localMatches);
        }
      })
      .finally(() => {
        if (!cancelled) setHeaderSearchLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [headerSearch, orders]);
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
    const data = window.SilhouetteReactData || appData || {};
    if (api && typeof api.forceCloseApp === "function") {
      api.forceCloseApp(data).catch((error) => console.error("[CLOSE] Unable to close app:", error));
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
    h("div", { className: `react-app-shell ${collapsed ? "sidebar-collapsed" : ""} ${drawerOpen ? "sidebar-drawer-open" : ""}` },
    h("button", {
      type: "button",
      className: "sidebar-drawer-scrim",
      onClick: () => setDrawerOpen(false),
      "aria-label": "Close navigation"
    }),
    h("aside", { className: "react-shell-sidebar", "aria-label": "React Navigation" },
      h("div", { className: "sidebar-logo-row" },
        !collapsed && (companyLogo
          ? h("img", { className: "sidebar-logo-image", src: companyLogo, alt: `${companyName} logo` })
          : h("div", { className: "sidebar-logo-mark" }, "+")),
        !collapsed ? h("div", { className: "sidebar-logo-text" }, h("strong", null, companyName), h("span", null, "Diagnostics")) : null,
        h("button", {
          type: "button",
          className: "sidebar-collapse-button",
          onClick: () => setCollapsed((value) => !value),
          "aria-label": collapsed ? "Expand sidebar" : "Collapse sidebar"
        }, collapsed ? "\u203A" : "\u2039")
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
          h("span", { className: "nav-icon" }, NAV_ICONS[route.path] || "\u2022"),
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
        h("span", { className: "nav-icon" }, "\u2197"),
        h("span", { className: "nav-label" }, "Logout")
      )
    ),
    h("div", { className: "react-shell-workspace" },
      h("header", { className: "react-shell-header" },
        h("div", { className: "header-tool-left" },
          h("button", {
            className: "shell-action-button sidebar-drawer-toggle",
            type: "button",
            onClick: () => setDrawerOpen((value) => !value),
            "aria-label": drawerOpen ? "Close navigation" : "Open navigation"
          }, "\u2630"),
          h("button", { className: "shell-action-button calculator-button", type: "button", onClick: () => setPanel("calculator"), "aria-label": "Open test price calculator" }, "\u{1F9EE}")
        ),
        h("div", { className: "header-search-wrap" },
          h("span", null, "\u{1F50D}"),
          h("input", {
            value: headerSearch,
            onChange: (event) => setHeaderSearch(event.target.value),
            placeholder: "Search patients, reports, PID, phone..."
          }),
          headerMatches.length || headerSearchLoading ? h("div", { className: "header-search-results" },
            headerSearchLoading && !headerMatches.length ? h("div", { className: "module-muted" }, "Searching...") : null,
            headerMatches.map((order) => h("button", { key: `${order?.id}-${order?.pid}-${order?.date}-${order?.time}`, type: "button", onClick: () => { setHeaderPatient(order); setHeaderSearch(""); setHeaderMatches([]); } },
              h("strong", null, order?.patientName || "Unknown Patient"),
              h("span", null, `${order?.pid || "-"} \u00B7 ${order?.contact || order?.phone || "-"} \u00B7 ${order?.status || "-"}`)
            ))
          ) : null
        ),
        h("div", { className: "react-shell-actions" },
          h("div", { className: "shell-date-time" },
            h("button", { className: "date-calendar-button", type: "button", onClick: () => setPanel("calendar"), "aria-label": "Open calendar filter" }, "\u{1F4C5}"),
            h(HeaderClock)
          )
        )
      ),
      h("main", { className: "react-shell-main" }, children)
    ),
    headerPatient ? h("div", { className: "modal-overlay", onClick: () => setHeaderPatient(null) },
      h("div", { className: "modal-content patient-modal", onClick: (event) => event.stopPropagation() },
        h("div", { className: "dashboard-modal-header" },
          h("h3", null, headerPatient?.patientName || "Patient Details"),
          h("button", { type: "button", className: "react-secondary-button", onClick: () => setHeaderPatient(null) }, "Close")
        ),
        h("div", { className: "patient-detail-grid" },
          h("div", null, h("span", null, "PID"), h("strong", null, headerPatient?.pid || "-")),
          h("div", null, h("span", null, "Phone"), h("strong", null, headerPatient?.contact || headerPatient?.phone || "-")),
          h("div", null, h("span", null, "Date"), h("strong", null, headerPatient?.date || "-")),
          h("div", null, h("span", null, "Status"), h("strong", null, headerPatient?.status || "-")),
          h("div", null, h("span", null, "Payment"), h("strong", null, headerPatient?.paymentMethod || "-")),
          h("div", null, h("span", null, "Total"), h("strong", null, Number(headerPatient?.total || 0).toLocaleString()))
        ),
        h("h4", null, "Services"),
        h("div", { className: "patient-service-list" },
          headerPatientServices.length === 0 ? h("p", null, "No services recorded.") : headerPatientServices.map((service, index) => h("div", { key: index },
            h("span", null, service?.name || service?.serviceName || String(service || "")),
            h("strong", null, Number(service?.price || service?.amount || 0).toLocaleString())
          ))
        ),
        h("div", { className: "modal-footer-actions" },
          h("button", { type: "button", className: "react-secondary-button", onClick: () => setHeaderReceipt(headerPatient) }, "View Receipt"),
          h("button", { type: "button", className: "react-primary-button", onClick: () => setHeaderReceipt(headerPatient) }, "Print Receipt")
        )
      )
    ) : null,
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
    h(ShellUtilityPanel, { type: panel, appData, onClose: () => setPanel(null), onNavigate })
    )
  );
}

function App({ initialPath, electronAPI, initialUser, initialData }) {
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
  const [successState, setSuccessState] = React.useState(null);
  const [successSeconds, setSuccessSeconds] = React.useState(4);
  const firstCommitLogged = React.useRef(false);
  const startupReadyNotified = React.useRef(false);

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
    const loadStartup = api && typeof api.loadStartupData === "function" ? api.loadStartupData : (api && typeof api.loadData === "function" ? api.loadData : null);
    if (initialData || !loadStartup) {
      setAuthLoading(false);
      notifyStartupReady(initialData ? "initial-data-present" : "startup-load-unavailable");
      return () => { cancelled = true; };
    }

    setAuthLoading(true);
    const loadStartedAt = performance.now();
    const loadLabel = api && typeof api.loadStartupData === "function" ? "api.loadStartupData" : "api.loadData";
    perfMark(`${loadLabel} started`);
    loadStartup()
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
  }, [electronAPI, initialData]);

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


  React.useEffect(() => {
    if (!successState || !pendingUser) return undefined;
    setSuccessSeconds(4);

    const countdown = setInterval(() => {
      setSuccessSeconds((current) => Math.max(1, current - 1));
    }, 1000);

    const timer = setTimeout(() => {
      setCurrentUser(pendingUser);
      setPendingUser(null);
      setSuccessState(null);
      navigate(DEFAULT_ROUTE);
    }, 4000);

    return () => {
      clearInterval(countdown);
      clearTimeout(timer);
    };
  }, [successState, pendingUser]);

  function navigate(path, options = {}) {
    const normalized = normalizeRoutePath(path || DEFAULT_ROUTE);
    if (normalized === currentPath) return;
    if (!options.force) {
      const event = new CustomEvent("silhouette-before-navigate", { cancelable: true, detail: { to: normalized, from: currentPath } });
      window.dispatchEvent(event);
      if (event.defaultPrevented) return;
    }
    window.location.hash = normalized;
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

    if (!api || typeof api.saveData !== "function") {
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
      await api.saveData(prepared.data);
      window.SilhouetteReactData = prepared.data;
      setAuthData(prepared.data);
      setPendingUser(prepared.user);
      writeStoredUser(prepared.user);
      setAuthError("");
      setSuccessState({ type: "signup", user: prepared.user });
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
    const routeInitialData = authData && !authData.startupOnly ? authData : null;
    if (route.module === "dashboard") {
      return h(RouteModule, {
        currentUser,
        electronAPI: electronAPI || window.electronAPI,
        initialData: routeInitialData,
        onNavigate: navigate
      });
    }
    if (route.module === "billing") {
      return h(RouteModule, {
        currentUser,
        electronAPI: electronAPI || window.electronAPI,
        initialData: routeInitialData
      });
    }
    if (route.module === "drafts") {
      return h(RouteModule, {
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
    return h(AppShell, { currentPath, currentUser, appData: authData, onNavigate: navigate, onLogout: handleLogout },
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
        seconds: successSeconds
      })
    );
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

  return h(AppShell, { currentPath, currentUser, appData: authData, onNavigate: navigate, onLogout: handleLogout },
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












