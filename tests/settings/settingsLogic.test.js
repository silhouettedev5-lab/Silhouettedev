"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToString } = require("react-dom/server");

const {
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
} = require("../../src/renderer/settings/settingsLogic");
const { ReactSettingsModule } = require("../../src/renderer/settings/ReactSettingsModule");
const { loadSettingsData, saveSettingsData } = require("../../src/renderer/settings/storageClient");

const users = [
  { username: "admin", password: "admin123", fullName: "Admin User", role: "Admin" },
  { username: "staff", password: "staff123", fullName: "Staff User", role: "Staff" }
];
const profile = { name: "Silhouette", address: "Lagos", email: "info@example.com", contact: "0800", logo: "" };

test("company profile validation, update, and receipt settings preserve profile fields", () => {
  assert.equal(validateCompanyProfile(profile).ok, true);
  assert.equal(validateCompanyProfile({ ...profile, name: "" }).ok, false);
  const updated = updateCompanyProfile(profile, { contact: "0900" });
  assert.equal(updated.ok, true);
  assert.equal(updated.companyProfile.contact, "0900");
  assert.equal(updated.audit.action, "UPDATE_PROFILE");
  assert.equal(updateReceiptSettings(profile, { address: "Abuja" }).companyProfile.address, "Abuja");
});

test("user create, edit, delete, role validation, and duplicate validation match staff workflow", () => {
  const created = createUser(users, { fullName: "New Staff", username: "newstaff", password: "secret1" });
  assert.equal(created.ok, true);
  assert.equal(created.user.role, "Staff");
  assert.equal(created.audit.action, "CREATE_STAFF");
  assert.equal(validateUser({ fullName: "Bad", username: "ab", password: "123", role: "Other" }, users).ok, false);
  assert.equal(validateUser({ fullName: "Dup", username: "staff", password: "secret1", role: "Staff" }, users).ok, false);

  const edited = updateUser(users, "staff", { fullName: "Staff Renamed", role: "Ztaffs" });
  assert.equal(edited.ok, true);
  assert.equal(edited.user.role, "Ztaffs");

  const deleted = deleteUser(users, "staff", { role: "Admin" });
  assert.equal(deleted.ok, true);
  assert.equal(deleted.users.length, 1);
  assert.equal(deleteUser(users, "staff", { role: "Staff" }).ok, false);
});

test("password management preserves current-password checks and logout intent", () => {
  assert.equal(changePassword(users, users[0], "wrong", "secret1", "secret1").ok, false);
  assert.equal(changePassword(users, users[0], "admin123", "short", "short").ok, false);
  assert.equal(changePassword(users, users[0], "admin123", "secret1", "mismatch").ok, false);
  const changed = changePassword(users, users[0], "admin123", "secret1", "secret1");
  assert.equal(changed.ok, true);
  assert.equal(changed.shouldLogout, true);
  assert.equal(changed.audit.action, "CHANGE_PASSWORD");
});

test("settings summary, permissions, empty state, audit, and storage adapter are safe", async () => {
  const summary = calculateSettingsSummary(users, profile);
  assert.equal(summary.totalUsers, 2);
  assert.equal(summary.adminUsers, 1);
  assert.equal(summary.companyProfileComplete, true);
  assert.equal(canManageSettings({ role: "Admin" }), true);
  assert.equal(canManageSettings({ role: "Staff" }), false);
  assert.equal(calculateSettingsSummary([], {}).totalUsers, 0);
  assert.equal(appendAuditLog([], { action: "UPDATE_PROFILE", details: "Updated" }, users[0])[0].action, "UPDATE_PROFILE");

  const calls = [];
  const api = {
    async loadData() {
      calls.push("loadData");
      return { users, prList: [], inventory: [], orders: [], auditLog: [], drafts: [], companyProfile: profile };
    },
    async saveData(data) {
      calls.push(["saveData", data.users.length]);
      return { ok: true };
    }
  };
  const data = await loadSettingsData(api);
  await saveSettingsData(data, api);
  assert.deepEqual(calls, ["loadData", ["saveData", 2]]);
});

test("React Settings route renders", () => {
  const html = renderToString(React.createElement(ReactSettingsModule, {
    currentUser: { username: "admin", fullName: "Admin User", role: "Admin" },
    initialData: { users, prList: [], inventory: [], orders: [], auditLog: [], drafts: [], companyProfile: profile }
  }));
  assert.match(html, /Settings/);
  assert.match(html, /Company Profile/);
  assert.match(html, /Current Users/);
});
