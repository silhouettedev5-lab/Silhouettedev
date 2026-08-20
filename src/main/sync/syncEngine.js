"use strict";

const { createSyncConfig } = require("./syncConfig");
const { SupabaseGateway } = require("./supabaseGateway");

class CloudSyncEngine {
  constructor(options = {}) {
    this.storage = options.storage;
    this.config = options.config || createSyncConfig({ userDataPath: options.userDataPath });
    this.gateway = options.gateway || new SupabaseGateway(this.config, { logger: options.logger || console });
    this.logger = options.logger || console;
    this.onStatus = typeof options.onStatus === "function" ? options.onStatus : null;
    this.timer = null;
    this.running = false;
    this.started = false;
  }

  start() {
    if (this.started) return;
    if (this.config.disabled) {
      return this.emitStatus({ health: "disabled", online: false, queueOnly: true });
    }
    this.started = true;
    this.requestSync(1000);
    this.timer = setInterval(() => this.requestSync(), this.config.intervalMs || 30000);
    if (this.timer && typeof this.timer.unref === "function") this.timer.unref();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.started = false;
  }

  emitStatus(extra = {}) {
    const status = this.getStatus(extra);
    if (this.onStatus) {
      try {
        this.onStatus(status);
      } catch (error) {
        this.logger.warn("[SYNC] Status listener failed:", error.message);
      }
    }
    return status;
  }

  getStatus(extra = {}) {
    const useQueueOnly = Boolean(extra.queueOnly || extra.startup || extra.health === "disabled");
    const storageStatus = this.storage && useQueueOnly && typeof this.storage.getSyncQueueStatus === "function"
      ? this.storage.getSyncQueueStatus()
      : this.storage && typeof this.storage.getSyncStatus === "function"
      ? this.storage.getSyncStatus()
      : {};
    const { queueOnly, startup, ...publicExtra } = extra;
    return {
      ...storageStatus,
      ...publicExtra,
      enabled: Boolean(this.config.enabled),
      configured: Boolean(this.config.supabaseUrl && this.config.apiKey),
      branchId: this.config.branchId || storageStatus.branchId || "BR001"
    };
  }

  requestSync(delayMs = 0) {
    if (!this.config.enabled) {
      this.emitStatus({ health: "disabled", online: false, queueOnly: true });
      return;
    }
    setTimeout(() => {
      this.runOnce().catch((error) => {
        this.logger.error("[SYNC] Background sync failed:", error.message);
        this.emitStatus({ health: "failed", lastSyncError: error.message });
      });
    }, delayMs);
  }

  async runOnce() {
    if (this.running) return this.getStatus({ running: true });
    if (!this.config.enabled) return this.emitStatus({ health: "disabled", online: false, queueOnly: true });
    if (!this.storage) throw new Error("Cloud sync storage adapter is unavailable.");

    this.running = true;
    try {
      const connectivity = await this.gateway.checkConnectivity();
      if (!connectivity.online) {
        return this.emitStatus({
          online: false,
          health: "offline",
          lastSyncError: connectivity.error || null
        });
      }

      if (typeof this.storage.enqueuePendingRecords === "function") {
        this.storage.enqueuePendingRecords({ limit: this.config.scanBatchSize || 100 });
      }

      const jobs = typeof this.storage.listPendingSyncJobs === "function"
        ? this.storage.listPendingSyncJobs(this.config.batchSize || 50)
        : [];
      if (!jobs.length) {
        return this.emitStatus({ online: true, health: "healthy", processed: 0 });
      }

      let processed = 0;
      let failed = 0;
      for (const job of jobs) {
        try {
          this.storage.markSyncJobProcessing(job.id);
          const result = await this.gateway.syncJob(job);
          if (result && result.conflict && typeof this.storage.recordSyncConflict === "function") {
            this.storage.recordSyncConflict({
              entityType: job.entity_type,
              entityId: job.entity_id,
              localUpdatedAt: job.payload && job.payload.updatedAt,
              remoteUpdatedAt: result.remoteUpdatedAt,
              resolution: result.resolution || "last_updated_wins",
              details: {
                table: job.payload && job.payload.table,
                action: job.action_type
              }
            });
          }
          this.storage.markSyncJobSynced(job.id, { syncedAt: result && result.syncedAt });
          processed += 1;
        } catch (error) {
          failed += 1;
          this.storage.markSyncJobFailed(job.id, error);
          this.logger.warn("[SYNC] Job failed:", job.entity_type, job.entity_id, error.message);
        }
      }

      return this.emitStatus({
        online: true,
        processed,
        failed,
        health: failed > 0 ? "degraded" : "healthy"
      });
    } finally {
      this.running = false;
    }
  }
}

function createCloudSyncEngine(options = {}) {
  return new CloudSyncEngine(options);
}

module.exports = {
  CloudSyncEngine,
  createCloudSyncEngine
};
