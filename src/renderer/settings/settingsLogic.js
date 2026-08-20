"use strict";

const VALID_ROLES = Object.freeze(["Admin", "Staff", "Ztaffs"]);

function normalizeText(value) {
  return String(value || "").trim();
}

function canManageSettings(user) {
  return Boolean(user && user.role === "Admin");
}

function validateCompanyProfile(profile = {}) {
  const next = {
    ...profile,
    name: normalizeText(profile.name),
    address: normalizeText(profile.address),
    email: normalizeText(profile.email),
    contact: normalizeText(profile.contact)
  };
  const errors = [];
  if (!next.name || !next.address || !next.email || !next.contact) {
    errors.push("Please fill in all company profile fields.");
  }
  return { ok: errors.length === 0, errors, profile: next };
}

function updateCompanyProfile(currentProfile = {}, patch = {}) {
  const validation = validateCompanyProfile({ ...currentProfile, ...patch });
  if (!validation.ok) return { ok: false, errors: validation.errors };
  return {
    ok: true,
    companyProfile: validation.profile,
    audit: {
      action: "UPDATE_PROFILE",
      details: "Updated company profile information."
    }
  };
}

function updateReceiptSettings(currentProfile = {}, patch = {}) {
  return updateCompanyProfile(currentProfile, patch);
}

function validateUser(user = {}, users = [], existingUsername = null, options = {}) {
  const username = normalizeText(user.username).toLowerCase();
  const fullName = normalizeText(user.fullName);
  const password = user.password || "";
  const role = user.role || "Staff";
  const errors = [];

  if (!fullName || !username || (!options.allowMissingPassword && !password)) {
    errors.push("Please fill all fields for the new staff member.");
  }
  if (username && username.length < 3) errors.push("Username must be at least 3 characters.");
  if (!options.allowMissingPassword && password.length < 6) errors.push("Password must be at least 6 characters.");
  if (!VALID_ROLES.includes(role)) errors.push("Role is invalid.");
  if ((users || []).find((entry) => entry.username === username && entry.username !== existingUsername)) {
    errors.push("This username already exists. Please choose a different one.");
  }

  return {
    ok: errors.length === 0,
    errors,
    user: {
      username,
      password,
      fullName,
      role
    }
  };
}

function createUser(users = [], user = {}) {
  const validation = validateUser({ ...user, role: user.role || "Staff" }, users);
  if (!validation.ok) return { ok: false, errors: validation.errors };
  const next = validation.user;
  return {
    ok: true,
    user: next,
    users: [...users, next],
    audit: {
      action: "CREATE_STAFF",
      details: `Added new staff member: '${next.fullName}' (Username: ${next.username}).`
    }
  };
}

function updateUser(users = [], username, patch = {}) {
  const existing = users.find((user) => user.username === username);
  if (!existing) return { ok: false, reason: "not-found", errors: ["User not found."] };
  const candidate = { ...existing, ...patch };
  const validation = validateUser(candidate, users, username, { allowMissingPassword: true });
  if (!validation.ok) return { ok: false, errors: validation.errors };
  const next = {
    ...existing,
    username: validation.user.username,
    fullName: validation.user.fullName,
    role: validation.user.role,
    password: validation.user.password || existing.password
  };
  return {
    ok: true,
    user: next,
    users: users.map((user) => user.username === username ? next : user),
    audit: {
      action: "EDIT_STAFF",
      details: `Edited staff: '${next.fullName}' (Username: ${next.username}).`
    }
  };
}

function deleteUser(users = [], username, currentUser = null) {
  if (!canManageSettings(currentUser)) {
    return { ok: false, reason: "permission", errors: ["Access Denied: Only admins can manage staff."] };
  }
  const existing = users.find((user) => user.username === username);
  if (!existing) return { ok: false, reason: "not-found", errors: ["User not found."] };
  return {
    ok: true,
    user: existing,
    users: users.filter((user) => user.username !== username),
    confirmationMessage: `Are you sure you want to delete "${existing.fullName}"? This action cannot be undone.`,
    audit: {
      action: "DELETE_STAFF",
      details: `Deleted staff: '${existing.fullName}' (Username: ${username}).`
    }
  };
}

function changePassword(users = [], currentUser = {}, currentPassword, newPassword, confirmNewPassword) {
  if (!currentPassword || !newPassword || !confirmNewPassword) {
    return { ok: false, errors: ["Please fill in all password fields."] };
  }
  const existing = users.find((user) => user.username === currentUser.username);
  if (!existing || existing.password !== currentPassword) {
    return { ok: false, errors: ["Your current password is incorrect."] };
  }
  if (newPassword.length < 6) {
    return { ok: false, errors: ["Your new password must be at least 6 characters long."] };
  }
  if (newPassword !== confirmNewPassword) {
    return { ok: false, errors: ["The new passwords do not match. Please try again."] };
  }
  const nextUser = { ...existing, password: newPassword };
  return {
    ok: true,
    user: nextUser,
    users: users.map((user) => user.username === existing.username ? nextUser : user),
    shouldLogout: true,
    audit: {
      action: "CHANGE_PASSWORD",
      details: `User '${existing.fullName}' changed their password.`
    }
  };
}

function calculateSettingsSummary(users = [], companyProfile = {}) {
  return {
    totalUsers: users.length,
    adminUsers: users.filter((user) => user.role === "Admin").length,
    staffUsers: users.filter((user) => user.role === "Staff").length,
    ztaffsUsers: users.filter((user) => user.role === "Ztaffs").length,
    companyProfileComplete: validateCompanyProfile(companyProfile).ok
  };
}

function appendAuditLog(auditLog, audit, currentUser, now = new Date()) {
  if (!audit) return auditLog || [];
  return [{
    id: (auditLog || []).length + 1,
    timestamp: now,
    user: currentUser && currentUser.fullName ? currentUser.fullName : "Unknown",
    role: currentUser && currentUser.role ? currentUser.role : "Unknown",
    action: audit.action,
    details: audit.details
  }, ...(auditLog || [])];
}

module.exports = {
  VALID_ROLES,
  appendAuditLog,
  calculateSettingsSummary,
  canManageSettings,
  changePassword,
  createUser,
  deleteUser,
  updateCompanyProfile,
  updateReceiptSettings,
  updateUser,
  validateCompanyProfile,
  validateUser
};
