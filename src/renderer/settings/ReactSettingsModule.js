"use strict";

const React = require("react");
const {
  VALID_ROLES,
  appendAuditLog,
  calculateSettingsSummary,
  canManageSettings,
  changePassword,
  createUser,
  deleteUser,
  updateCompanyProfile,
  updateReceiptSettings,
  updateUser
} = require("./settingsLogic");
const { loadSettingsData } = require("./storageClient");
const { AssemblyLoader } = require("../shared/CardComponents");
const { ResponsiveTableContainer } = require("../shared/ResponsiveTableContainer");
const { setCachedCompanyLogo } = require("../shared/companyLogoCache");

const h = React.createElement;

function readLogoFile(file, onLoaded, onError) {
  if (!file) return;
  if (!file.type || !file.type.startsWith("image/")) {
    onError("Please select a valid image file.");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => onLoaded(String(reader.result || ""));
  reader.onerror = () => onError("Unable to read the selected logo file.");
  reader.readAsDataURL(file);
}
function CompanyProfileForm({ profile, canEdit, onSave }) {
  const [form, setForm] = React.useState(profile || {});
  const [error, setError] = React.useState("");
  React.useEffect(() => setForm(profile || {}), [profile]);
  function submit(event) {
    event.preventDefault();
    const result = onSave(form);
    if (result && result.ok === false) setError((result.errors || ["Unable to save profile."]).join(" "));
  }
  if (!canEdit) return null;
  return h("form", { className: "module-panel", onSubmit: submit },
    h("h3", null, "Company Profile"),
    h("p", { className: "module-muted" }, "Manage your company's information. This will be reflected on receipts and the login page."),
    error ? h("div", { className: "module-error" }, error) : null,
    h("div", { className: "module-form-grid" },
      h("label", null, "Company Name", h("input", { value: form.name || "", onChange: (event) => setForm((prev) => ({ ...prev, name: event.target.value })) })),
      h("label", null, "Contact Number", h("input", { value: form.contact || "", onChange: (event) => setForm((prev) => ({ ...prev, contact: event.target.value })) })),
      h("label", null, "Address", h("input", { value: form.address || "", onChange: (event) => setForm((prev) => ({ ...prev, address: event.target.value })) })),
      h("label", null, "Email Address", h("input", { type: "email", value: form.email || "", onChange: (event) => setForm((prev) => ({ ...prev, email: event.target.value })) })),
      h("label", { className: "company-logo-upload" }, "Company Logo", h("input", { type: "file", accept: "image/*", onChange: (event) => readLogoFile(event.target.files && event.target.files[0], (logo) => setForm((prev) => ({ ...prev, logo })), setError) })),
      form.logo ? h("div", { className: "company-logo-preview" }, h("img", { src: form.logo, alt: "Company logo preview" }), h("button", { type: "button", className: "react-secondary-button danger", onClick: () => setForm((prev) => ({ ...prev, logo: "" })) }, "Remove Logo")) : null
    ),
    h("button", { type: "submit", className: "react-primary-button" }, "Save Profile")
  );
}

function UserForm({ users, onCreate }) {
  const [form, setForm] = React.useState({ fullName: "", username: "", password: "", role: "Staff" });
  const [error, setError] = React.useState("");
  function submit(event) {
    event.preventDefault();
    const result = onCreate(form);
    if (result.ok === false) setError((result.errors || ["Unable to create user."]).join(" "));
    else {
      setError("");
      setForm({ fullName: "", username: "", password: "", role: "Staff" });
    }
  }
  return h("form", { className: "module-panel", onSubmit: submit },
    h("h3", null, "Add New Staff Member"),
    error ? h("div", { className: "module-error" }, error) : null,
    h("div", { className: "module-form-grid" },
      h("label", null, "Full Name *", h("input", { value: form.fullName, onChange: (event) => setForm((prev) => ({ ...prev, fullName: event.target.value })) })),
      h("label", null, "Username *", h("input", { value: form.username, onChange: (event) => setForm((prev) => ({ ...prev, username: event.target.value })) })),
      h("label", null, "Password *", h("input", { type: "password", value: form.password, onChange: (event) => setForm((prev) => ({ ...prev, password: event.target.value })) })),
      h("label", null, "Role", h("select", { value: form.role, onChange: (event) => setForm((prev) => ({ ...prev, role: event.target.value })) }, VALID_ROLES.map((role) => h("option", { key: role, value: role }, role))))
    ),
    h("button", { type: "submit", className: "react-primary-button" }, "Save Staff")
  );
}

function ReactSettingsModule({ currentUser, electronAPI, initialData }) {
  const [data, setData] = React.useState(initialData || null);
  const [loading, setLoading] = React.useState(!initialData);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [passwordForm, setPasswordForm] = React.useState({ currentPassword: "", newPassword: "", confirmNewPassword: "" });
  const [message, setMessage] = React.useState("");
  const user = currentUser || { username: "", fullName: "React Shell User", role: "Staff" };
  const hasLoadedRef = React.useRef(Boolean(initialData));
  const loadRequestRef = React.useRef(0);

  async function load() {
    if (initialData) {
      setData(initialData);
      setLoading(false);
      hasLoadedRef.current = true;
      return;
    }
    const requestId = ++loadRequestRef.current;
    if (hasLoadedRef.current) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const nextData = await loadSettingsData(electronAPI);
      if (requestId !== loadRequestRef.current) return;
      setData(nextData);
      hasLoadedRef.current = true;
    } catch (err) {
      if (requestId === loadRequestRef.current) setError(err.message || "Unable to load settings.");
    } finally {
      if (requestId === loadRequestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }

  React.useEffect(() => { load(); }, []);

  async function applyResult(result, patch) {
    if (!result.ok) return result;
    const entity = patch.companyProfile ? "profile" : "user";
    const action = String(result.audit?.action || "");
    const operation = action.startsWith("CREATE") ? "create" : action.startsWith("DELETE") ? "delete" : "update";
    const item = patch.companyProfile || result.user;
    const saved = await electronAPI.mutateEntity({ entity, operation, item, id: entity === "user" ? (result.user?.username || result.user?.id) : 1, audit: result.audit, currentUser: user });
    if (!saved || saved.success === false) throw new Error(saved?.error || "Unable to save changes.");
    const nextData = { ...data, ...patch, auditLog: appendAuditLog(data.auditLog, result.audit, user) };
    setData(nextData);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("silhouette-data-updated", { detail: { data: nextData } }));
    setMessage("Changes saved.");
    return result;
  }

  function saveProfile(form) {
    const result = updateCompanyProfile(data.companyProfile, form);
    if (!result.ok) return result;
    applyResult(result, { companyProfile: result.companyProfile }).then(() => {
      // Keep the session-level receipt logo cache in sync with the newly
      // saved logo so new receipts don't need an app restart to see it.
      setCachedCompanyLogo(result.companyProfile && result.companyProfile.logo);
    }).catch((err) => setError(err.message));
    return result;
  }

  function createStaff(form) {
    const result = createUser(data.users, form);
    if (!result.ok) return result;
    applyResult(result, { users: result.users }).catch((err) => setError(err.message));
    return result;
  }

  async function removeUser(username) {
    const result = deleteUser(data.users, username, user);
    if (!result.ok) {
      setError((result.errors || ["Unable to delete user."]).join(" "));
      return;
    }
    const confirmed = typeof window === "undefined" || !window.confirm ? true : window.confirm(result.confirmationMessage);
    if (confirmed) await applyResult(result, { users: result.users });
  }

  async function updateStaffRole(username, role) {
    const result = updateUser(data.users, username, { role });
    if (result.ok) await applyResult(result, { users: result.users });
  }

  async function submitPassword(event) {
    event.preventDefault();
    const result = changePassword(data.users, user, passwordForm.currentPassword, passwordForm.newPassword, passwordForm.confirmNewPassword);
    if (!result.ok) {
      setError((result.errors || ["Unable to change password."]).join(" "));
      return;
    }
    await applyResult(result, { users: result.users });
    setMessage("Password changed successfully. Logout required.");
    setPasswordForm({ currentPassword: "", newPassword: "", confirmNewPassword: "" });
  }

  if (loading && !data) return h(AssemblyLoader, { className: "react-module", panels: 7 });
  if (error && !data) return h("section", { className: "react-placeholder-view" }, h("h2", null, "Settings"), h("p", null, error), h("button", { className: "react-secondary-button", onClick: () => setError(null) }, "Dismiss"));

  const admin = canManageSettings(user);
  const summary = calculateSettingsSummary(data.users, data.companyProfile);
  const visibleUsers = admin ? (data.users || []).filter((item) => item.username !== user.username) : [];

  return h("section", { className: "react-module" },
    h("div", { className: "module-title-row" }, h("h2", null, "Settings"), h("div", { className: "module-actions" },
      refreshing ? h("span", { className: "module-muted", role: "status" }, "Updating...") : null,
      h("button", { className: "react-secondary-button", onClick: load, disabled: refreshing }, "Refresh")
    )),
    error ? h("div", { className: "module-error" }, error) : null,
    message ? h("div", { className: "module-success" }, message) : null,
    h("div", { className: "module-stat-grid" },
      h("div", { className: "module-stat-card" }, h("div", { className: "module-stat-label" }, "Users"), h("div", { className: "module-stat-value" }, String(summary.totalUsers))),
      h("div", { className: "module-stat-card" }, h("div", { className: "module-stat-label" }, "Admins"), h("div", { className: "module-stat-value" }, String(summary.adminUsers))),
      h("div", { className: "module-stat-card" }, h("div", { className: "module-stat-label" }, "Profile Complete"), h("div", { className: "module-stat-value" }, summary.companyProfileComplete ? "Yes" : "No"))
    ),
    h("section", { className: "module-panel" },
      h("h3", null, "Theme Mode"),
      h("p", { className: "module-muted" }, "Choose between light and dark mode for your preferred viewing experience"),
      h("div", { className: "module-actions" }, h("button", { className: "react-secondary-button", type: "button" }, "Light Mode"), h("button", { className: "react-secondary-button", type: "button" }, "Dark Mode"))
    ),
    h("form", { className: "module-panel", onSubmit: submitPassword },
      h("h3", null, "Change Password"),
      h("p", { className: "module-muted" }, "Update your account password. You will be logged out after a successful change for security."),
      h("div", { className: "module-form-grid" },
        h("label", null, "Current Password", h("input", { type: "password", value: passwordForm.currentPassword, onChange: (event) => setPasswordForm((prev) => ({ ...prev, currentPassword: event.target.value })) })),
        h("label", null, "New Password", h("input", { type: "password", value: passwordForm.newPassword, onChange: (event) => setPasswordForm((prev) => ({ ...prev, newPassword: event.target.value })) })),
        h("label", null, "Confirm New Password", h("input", { type: "password", value: passwordForm.confirmNewPassword, onChange: (event) => setPasswordForm((prev) => ({ ...prev, confirmNewPassword: event.target.value })) }))
      ),
      h("button", { type: "submit", className: "react-primary-button" }, "Update Password")
    ),
    h(CompanyProfileForm, { profile: data.companyProfile, canEdit: admin, onSave: saveProfile }),
    admin ? h(UserForm, { users: data.users, onCreate: createStaff }) : null,
    admin ? h("section", { className: "module-panel" },
      h("h3", null, "Current Users"),
      visibleUsers.length === 0 ? h("div", { className: "module-empty" }, "No staff members added yet. Click \"+ Add New Staff\" to create one.") :
        h(ResponsiveTableContainer, { label: "Current users table" }, h("table", { className: "module-table" },
          h("thead", null, h("tr", null, h("th", null, "Full Name"), h("th", null, "Username"), h("th", null, "Role"), h("th", null, "Actions"))),
          h("tbody", null, visibleUsers.map((item) => h("tr", { key: item.username },
            h("td", null, h("strong", null, item.fullName)),
            h("td", null, item.username),
            h("td", null, h("select", { value: item.role, onChange: (event) => updateStaffRole(item.username, event.target.value) }, VALID_ROLES.map((role) => h("option", { key: role, value: role }, role)))),
            h("td", null, h("button", { type: "button", className: "react-secondary-button danger", onClick: () => removeUser(item.username) }, "Delete"))
          )))
        ))
    ) : null,
    h("section", { className: "module-panel" },
      h("h3", null, "About & Data Management"),
      h("p", null, h("strong", null, "Application:"), " Silhouette Diagnostic Consultants"),
      h("p", null, h("strong", null, "Version:"), " 2.0"),
      h("p", null, h("strong", null, "Status:"), " Active and Running")
    )
  );
}

module.exports = {
  CompanyProfileForm,
  readLogoFile,
  ReactSettingsModule,
  UserForm,
  updateReceiptSettings
};


