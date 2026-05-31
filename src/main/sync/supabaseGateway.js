"use strict";

const SYNC_TABLES = new Set([
  "branches",
  "app_users",
  "patients",
  "pr_contacts",
  "inventory_items",
  "billing_orders",
  "billing_order_services",
  "payments",
  "receipts",
  "expenses",
  "audit_logs",
  "drafts",
  "company_profiles"
]);

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assertTable(table) {
  if (!SYNC_TABLES.has(table)) {
    throw new Error(`Unsupported sync table: ${table}`);
  }
}

function toDateTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function cloudWins(remoteUpdatedAt, localUpdatedAt) {
  const remote = toDateTime(remoteUpdatedAt);
  const local = toDateTime(localUpdatedAt);
  if (!remote || !local) return false;
  return remote.getTime() > local.getTime();
}

class SupabaseGateway {
  constructor(config, options = {}) {
    this.config = config || {};
    this.fetchImpl = options.fetchImpl || globalThis.fetch;
    this.logger = options.logger || console;
  }

  isConfigured() {
    return Boolean(this.config.enabled && this.config.supabaseUrl && this.config.apiKey && this.fetchImpl);
  }

  headers(extra = {}) {
    return {
      apikey: this.config.apiKey,
      Authorization: `Bearer ${this.config.accessToken || this.config.apiKey}`,
      "Content-Type": "application/json",
      ...extra
    };
  }

  urlFor(path, query = "") {
    const suffix = query ? `${path}?${query}` : path;
    return `${this.config.supabaseUrl}/rest/v1/${suffix}`;
  }

  async request(path, options = {}, query = "") {
    if (!this.isConfigured()) {
      throw new Error("Supabase sync is not configured.");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.requestTimeoutMs || 15000);
    try {
      const response = await this.fetchImpl(this.urlFor(path, query), {
        ...options,
        signal: controller.signal
      });
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(`Supabase ${response.status}: ${text.slice(0, 500) || response.statusText}`);
      }
      if (response.status === 204) return null;
      const bodyText = await response.text();
      return bodyText ? JSON.parse(bodyText) : null;
    } finally {
      clearTimeout(timeout);
    }
  }

  async checkConnectivity() {
    if (!this.isConfigured()) {
      return { online: false, configured: false, error: "Supabase sync is not configured." };
    }
    try {
      await this.request("branches", {
        method: "GET",
        headers: this.headers()
      }, "select=id&limit=1");
      return { online: true, configured: true };
    } catch (error) {
      return {
        online: false,
        configured: true,
        error: error && error.message ? error.message : String(error)
      };
    }
  }

  async fetchExistingUpdatedAt(table, id) {
    assertTable(table);
    const rows = await this.request(table, {
      method: "GET",
      headers: this.headers()
    }, `select=id,updated_at&id=eq.${encodeURIComponent(id)}&limit=1`);
    return Array.isArray(rows) && rows.length ? rows[0] : null;
  }

  async upsert(table, data) {
    assertTable(table);
    const now = new Date().toISOString();
    const row = {
      ...(data || {}),
      sync_status: "synced",
      last_synced_at: now
    };
    await this.request(table, {
      method: "POST",
      headers: this.headers({
        Prefer: "resolution=merge-duplicates,return=minimal"
      }),
      body: JSON.stringify(row)
    }, "on_conflict=id");
    return { success: true, syncedAt: now };
  }

  async remove(table, id) {
    assertTable(table);
    const now = new Date().toISOString();
    await this.request(table, {
      method: "DELETE",
      headers: this.headers({
        Prefer: "return=minimal"
      })
    }, `id=eq.${encodeURIComponent(id)}`);
    return { success: true, syncedAt: now };
  }

  async syncJob(job) {
    const payload = job && job.payload ? job.payload : {};
    const table = payload.table;
    const data = payload.data || {};
    const entityId = job.entity_id || data.id;
    if (!table || !entityId) {
      throw new Error("Sync job is missing table or entity id.");
    }
    assertTable(table);

    if (job.action_type === "DELETE") {
      const existing = await this.fetchExistingUpdatedAt(table, entityId).catch(() => null);
      if (existing && cloudWins(existing.updated_at, payload.updatedAt)) {
        return {
          success: true,
          conflict: true,
          resolution: "cloud_wins",
          remoteUpdatedAt: existing.updated_at,
          syncedAt: new Date().toISOString()
        };
      }
      return this.remove(table, entityId);
    }

    const existing = await this.fetchExistingUpdatedAt(table, entityId).catch((error) => {
      this.logger.warn("[SYNC] Unable to check remote row before upsert:", error.message);
      return null;
    });
    if (existing && cloudWins(existing.updated_at, payload.updatedAt || data.updated_at)) {
      return {
        success: true,
        conflict: true,
        resolution: "cloud_wins",
        remoteUpdatedAt: existing.updated_at,
        syncedAt: new Date().toISOString()
      };
    }
    return this.upsert(table, data);
  }
}

module.exports = {
  SupabaseGateway,
  cloudWins,
  delay
};
