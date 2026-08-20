"use strict";

const fs = require("fs");
const path = require("path");

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    return {};
  }
}

function cleanUrl(value) {
  const text = String(value || "").trim();
  return text.endsWith("/") ? text.slice(0, -1) : text;
}

function readBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}

function readNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function createSyncConfig(options = {}) {
  const userDataPath = options.userDataPath || "";
  const configPath = options.configPath || (userDataPath ? path.join(userDataPath, "storage", "sync-config.json") : "");
  const fileConfig = configPath ? readJsonSafe(configPath) : {};
  const env = process.env || {};

  const supabaseUrl = cleanUrl(
    env.SILHOUETTE_SUPABASE_URL ||
    env.SUPABASE_URL ||
    fileConfig.supabaseUrl
  );
  const serviceRoleKey =
    env.SILHOUETTE_SUPABASE_SERVICE_ROLE_KEY ||
    env.SUPABASE_SERVICE_ROLE_KEY ||
    fileConfig.serviceRoleKey ||
    "";
  const anonKey =
    env.SILHOUETTE_SUPABASE_ANON_KEY ||
    env.SUPABASE_ANON_KEY ||
    fileConfig.anonKey ||
    "";
  const accessToken =
    env.SILHOUETTE_SUPABASE_ACCESS_TOKEN ||
    fileConfig.accessToken ||
    serviceRoleKey ||
    "";
  const apiKey = serviceRoleKey || anonKey;

  const disabled = readBoolean(env.SILHOUETTE_SYNC_DISABLED, false) || fileConfig.disabled === true;
  const explicitlyEnabled = readBoolean(env.SILHOUETTE_SYNC_ENABLED, fileConfig.enabled === true);
  const configured = Boolean(supabaseUrl && apiKey && accessToken);
  return {
    // Cloud sync is opt-in during single-branch stabilization. Credentials alone
    // must never start a queue scan, timer, or network activity on local launch.
    enabled: Boolean(explicitlyEnabled && !disabled && configured),
    disabled,
    explicitlyEnabled,
    configured,
    supabaseUrl,
    apiKey,
    accessToken,
    usesServiceRole: Boolean(serviceRoleKey && accessToken === serviceRoleKey),
    branchId: env.SILHOUETTE_BRANCH_ID || fileConfig.branchId || "BR001",
    batchSize: readNumber(env.SILHOUETTE_SYNC_BATCH_SIZE || fileConfig.batchSize, 50),
    scanBatchSize: readNumber(env.SILHOUETTE_SYNC_SCAN_BATCH_SIZE || fileConfig.scanBatchSize, 100),
    intervalMs: readNumber(env.SILHOUETTE_SYNC_INTERVAL_MS || fileConfig.intervalMs, 30000),
    requestTimeoutMs: readNumber(env.SILHOUETTE_SYNC_TIMEOUT_MS || fileConfig.requestTimeoutMs, 15000),
    configPath
  };
}

module.exports = {
  createSyncConfig
};
