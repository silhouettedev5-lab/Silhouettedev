const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const performanceDebugEnabled = process.env.SILHOUETTE_DEBUG_PERF === '1';

function logPerf(message) {
  if (performanceDebugEnabled) console.log(message);
}

function logBilling(label, details = '') {
  if (!performanceDebugEnabled) return;
  const suffix = details ? ` ${details}` : '';
  console.log(`[BILLING] ${label}${suffix}`);
}

function logDraft(label, details = '') {
  if (!performanceDebugEnabled) return;
  const suffix = details ? ` ${details}` : '';
  console.log(`[DRAFT] ${label}${suffix}`);
}

function logPayment(label, details = '') {
  if (!performanceDebugEnabled) return;
  const suffix = details ? ` ${details}` : '';
  console.log(`[PAYMENT] ${label}${suffix}`);
}

function logRecordDelete(label, details = '') {
  if (!performanceDebugEnabled) return;
  const suffix = details ? ` ${details}` : '';
  console.log(`[DELETE_RECORD] ${label}${suffix}`);
}

const LOCAL_SCHEMA_VERSION = 2;
const DEFAULT_BRANCH_ID = process.env.SILHOUETTE_BRANCH_ID || 'BR001';
// PRAGMA busy_timeout (ms) applied to every production connection (main
// process and the save-worker child process both go through openDb()).
// better-sqlite3's own implicit default is 5000ms; this makes that value
// explicit and reviewed rather than relying on an undocumented library
// default. See PHASE8_RESILIENCE_MAP.md for the contention measurement this
// was chosen against.
const BUSY_TIMEOUT_MS = 5000;
// Tables a healthy Silhouette database must have, based on the real current
// schema (createSchema() below) - used by checkDatabaseHealth(), never by
// business logic. Kept in one place so the health check and any future
// schema documentation stay in sync.
const HEALTH_CHECK_CRITICAL_TABLES = Object.freeze([
  'users',
  'orders',
  'order_services',
  'inventory',
  'pr_contacts',
  'audit_logs',
  'company_profile',
  'sync_queue'
]);
const SYNC_STATUSES = new Set(['pending', 'syncing', 'synced', 'failed']);
const QUEUE_STATUSES = new Set(['PENDING', 'PROCESSING', 'SYNCED', 'FAILED']);
const SYNCABLE_ENTITY_TYPES = Object.freeze([
  'users',
  'pr_contacts',
  'inventory',
  'patients',
  'orders',
  'order_services',
  'expenses',
  'audit_logs',
  'drafts',
  'company_profile'
]);
const FULL_APP_DATA_KEYS = Object.freeze(['users', 'prList', 'inventory', 'orders', 'auditLog', 'drafts', 'expenses']);
const UUID_BACKFILL_PREFIXES = Object.freeze({
  user: '10000000-0000-5000-8000-',
  pr: '20000000-0000-5000-8000-',
  inventory: '30000000-0000-5000-8000-',
  order: '40000000-0000-5000-8000-',
  service: '50000000-0000-5000-8000-',
  audit: '60000000-0000-5000-8000-',
  draft: '70000000-0000-5000-8000-',
  expense: '80000000-0000-5000-8000-',
  profile: '90000000-0000-5000-8000-'
});

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    return null;
  }
}

function atomicWriteFile(filePath, contents) {
  const tmpPath = `${filePath}.tmp.${Date.now()}`;
  fs.writeFileSync(tmpPath, contents, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function atomicWriteJson(filePath, obj) {
  atomicWriteFile(filePath, JSON.stringify(obj, null, 2));
}

function extractAppData(obj) {
  if (!obj || typeof obj !== 'object') return null;
  if (obj.appData && typeof obj.appData === 'object') return obj.appData;
  return obj;
}

function arrayCount(value) {
  return Array.isArray(value) ? value.length : 0;
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj || {}, key);
}

function parseJsonValue(value, fallback) {
  if (value == null) return fallback;
  try {
    return JSON.parse(value);
  } catch (err) {
    return fallback;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function toLocalDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toIso(value, fallback = null) {
  if (!value) return fallback;
  if (value instanceof Date) return value.toISOString();
  const date = new Date(value);
  if (!Number.isNaN(date.getTime())) return date.toISOString();
  return String(value);
}

function normalizeSyncStatus(value) {
  const status = String(value || '').toLowerCase();
  return SYNC_STATUSES.has(status) ? status : 'pending';
}

function normalizeQueueStatus(value) {
  const status = String(value || '').toUpperCase();
  return QUEUE_STATUSES.has(status) ? status : 'PENDING';
}

function randomUuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = crypto.randomBytes(1)[0] % 16;
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
}

function stableUuid(namespace, key) {
  const hash = crypto.createHash('sha256').update(`${namespace}:${key}`).digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        if (value[key] !== undefined) acc[key] = canonicalize(value[key]);
        return acc;
      }, {});
  }
  return value;
}

function hashRecord(value) {
  return crypto.createHash('sha256').update(JSON.stringify(canonicalize(value || {}))).digest('hex');
}

function hashSensitiveValue(value) {
  const text = String(value || '');
  if (!text) return null;
  return `sha256:${crypto.createHash('sha256').update(text).digest('hex')}`;
}

function normalizeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function textOrNull(value) {
  if (value === undefined || value === null) return null;
  const text = String(value);
  return text.length ? text : null;
}

function toBoolInt(value) {
  return value ? 1 : 0;
}

function getBranchId(value) {
  return textOrNull(value) || DEFAULT_BRANCH_ID;
}

function createStorage({ userDataPath, legacyFilePath }) {
  const storageDir = path.join(userDataPath, 'storage');
  const dbPath = path.join(storageDir, 'silhouette.db');
  const expensesPath = path.join(storageDir, 'expenses.json');

  let Database = null;
  try {
    Database = require('better-sqlite3');
  } catch (err) {
    Database = null;
  }

  let db = null;
  let initialized = false;
  let initError = null;
  let lastHealthCheck = null;

  function openDb() {
    if (db) return db;
    if (!Database) return null;
    ensureDir(storageDir);
    const startedAt = Date.now();
    logPerf(`[PERF] storage.openDb started dbPath=${dbPath}`);
    db = new Database(dbPath);
    logPerf(`[PERF] storage.openDb connected: ${Date.now() - startedAt}ms`);
    db.pragma('foreign_keys = ON');
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = FULL');
    // Conservative desktop-local default: measured against contention on the
    // approved disposable test DB before adoption (see PHASE8_RESILIENCE_MAP.md).
    // A blocked writer waits up to this long for a lock before better-sqlite3
    // throws SQLITE_BUSY, instead of failing near-instantly or waiting forever.
    db.pragma(`busy_timeout = ${BUSY_TIMEOUT_MS}`);
    logPerf(`[PERF] storage.openDb pragmas applied: ${Date.now() - startedAt}ms`);

    // Schema-version safety: refuse to treat a database written by a NEWER
    // version of this app as if it were compatible. Never downgrade, never
    // rewrite user_version, never run migration against it. This check must
    // happen before any schema/migration/repair touches the file.
    const openedStoredVersion = Number(db.pragma('user_version', { simple: true }) || 0);
    if (openedStoredVersion > LOCAL_SCHEMA_VERSION) {
      const versionError = new Error(
        `Database version is newer than this version of Silhouette supports (found user_version=${openedStoredVersion}, supported=${LOCAL_SCHEMA_VERSION}).`
      );
      versionError.category = 'unsupported-schema-version';
      versionError.storedVersion = openedStoredVersion;
      versionError.supportedVersion = LOCAL_SCHEMA_VERSION;
      try { db.close(); } catch (_) { /* ignore close errors while already failing */ }
      db = null;
      throw versionError;
    }

    createSchema(db);
    logPerf(`[PERF] storage.openDb schema ensured: ${Date.now() - startedAt}ms`);
    migrateLocalSyncSchema(db);
    logPerf(`[PERF] storage.openDb sync schema checked: ${Date.now() - startedAt}ms`);
    createIndexes(db);
    logPerf(`[PERF] storage.openDb indexes ensured: ${Date.now() - startedAt}ms`);
    seedBranch(db);
    logPerf(`[PERF] storage.openDb branch ensured: ${Date.now() - startedAt}ms`);
    migrateExpensesJsonToSqlite(db);
    logPerf(`[PERF] storage.openDb expenses migration checked: ${Date.now() - startedAt}ms`);
    return db;
  }

  function createSchema(d) {
    d.exec(`
      CREATE TABLE IF NOT EXISTS branches (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        location TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT,
        username TEXT PRIMARY KEY,
        password TEXT NOT NULL,
        role TEXT NOT NULL,
        full_name TEXT NOT NULL,
        record_order INTEGER NOT NULL UNIQUE,
        branch_id TEXT NOT NULL DEFAULT 'BR001',
        sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'syncing', 'synced', 'failed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_synced_at TEXT,
        record_hash TEXT
      );

      CREATE TABLE IF NOT EXISTS pr_contacts (
        id INTEGER PRIMARY KEY,
        uuid TEXT,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        hospital TEXT,
        hospital_present INTEGER NOT NULL CHECK (hospital_present IN (0, 1)),
        record_order INTEGER NOT NULL UNIQUE,
        branch_id TEXT NOT NULL DEFAULT 'BR001',
        sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'syncing', 'synced', 'failed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_synced_at TEXT,
        record_hash TEXT
      );

      CREATE TABLE IF NOT EXISTS inventory (
        id INTEGER PRIMARY KEY,
        uuid TEXT,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        price REAL,
        record_order INTEGER NOT NULL UNIQUE,
        branch_id TEXT NOT NULL DEFAULT 'BR001',
        sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'syncing', 'synced', 'failed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_synced_at TEXT,
        record_hash TEXT
      );

      CREATE TABLE IF NOT EXISTS patients (
        id TEXT PRIMARY KEY,
        branch_id TEXT NOT NULL DEFAULT 'BR001',
        pid TEXT,
        patient_name TEXT NOT NULL,
        contact TEXT,
        first_seen_at TEXT,
        last_seen_at TEXT,
        sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'syncing', 'synced', 'failed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_synced_at TEXT,
        record_hash TEXT
      );

      CREATE TABLE IF NOT EXISTS orders (
        order_pk INTEGER PRIMARY KEY,
        uuid TEXT,
        patient_id TEXT,
        id TEXT NOT NULL,
        patient_name TEXT NOT NULL,
        pid TEXT NOT NULL,
        discount REAL,
        discount_present INTEGER NOT NULL CHECK (discount_present IN (0, 1)),
        total REAL NOT NULL,
        status TEXT NOT NULL,
        referred_by TEXT NOT NULL,
        referred_hospital TEXT,
        referred_hospital_present INTEGER NOT NULL CHECK (referred_hospital_present IN (0, 1)),
        date TEXT NOT NULL,
        time TEXT NOT NULL,
        staff_name TEXT NOT NULL,
        payment_method TEXT NOT NULL,
        payment_status TEXT NOT NULL,
        amount_paid REAL NOT NULL,
        balance REAL NOT NULL,
        split_payments_json TEXT,
        split_payments_present INTEGER NOT NULL CHECK (split_payments_present IN (0, 1)),
        split_cash REAL,
        split_pos REAL,
        split_transfer REAL,
        record_order INTEGER NOT NULL UNIQUE,
        branch_id TEXT NOT NULL DEFAULT 'BR001',
        sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'syncing', 'synced', 'failed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_synced_at TEXT,
        record_hash TEXT
      );

      CREATE TABLE IF NOT EXISTS order_services (
        order_pk INTEGER NOT NULL,
        order_id TEXT NOT NULL,
        order_uuid TEXT,
        uuid TEXT,
        line_index INTEGER NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        price REAL NOT NULL,
        branch_id TEXT NOT NULL DEFAULT 'BR001',
        sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'syncing', 'synced', 'failed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_synced_at TEXT,
        record_hash TEXT,
        PRIMARY KEY (order_pk, line_index),
        FOREIGN KEY (order_pk) REFERENCES orders(order_pk) ON DELETE RESTRICT ON UPDATE CASCADE
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        audit_pk INTEGER PRIMARY KEY,
        uuid TEXT,
        id INTEGER NOT NULL,
        timestamp TEXT NOT NULL,
        user TEXT NOT NULL,
        role TEXT NOT NULL,
        action TEXT NOT NULL,
        details TEXT NOT NULL,
        record_order INTEGER NOT NULL UNIQUE,
        branch_id TEXT NOT NULL DEFAULT 'BR001',
        sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'syncing', 'synced', 'failed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_synced_at TEXT,
        record_hash TEXT
      );

      CREATE TABLE IF NOT EXISTS drafts (
        draft_order INTEGER PRIMARY KEY,
        uuid TEXT,
        patient_name TEXT,
        pid TEXT,
        contact TEXT,
        referred_by TEXT,
        referring_hospital TEXT,
        staff_name TEXT,
        selected_services_json TEXT NOT NULL DEFAULT '[]',
        discount REAL NOT NULL DEFAULT 0,
        total REAL NOT NULL DEFAULT 0,
        payment_method TEXT NOT NULL DEFAULT 'cash',
        amount_paid REAL NOT NULL DEFAULT 0,
        balance REAL NOT NULL DEFAULT 0,
        payment_status TEXT NOT NULL DEFAULT 'full',
        split_payments_json TEXT NOT NULL DEFAULT '{"cash":0,"pos":0,"transfer":0}',
        last_saved TEXT,
        billing_step INTEGER,
        branch_id TEXT NOT NULL DEFAULT 'BR001',
        sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'syncing', 'synced', 'failed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_synced_at TEXT,
        record_hash TEXT
      );

      CREATE TABLE IF NOT EXISTS expenses (
        expense_pk INTEGER PRIMARY KEY,
        id TEXT NOT NULL,
        uuid TEXT,
        date TEXT NOT NULL,
        purpose TEXT NOT NULL,
        category TEXT NOT NULL,
        amount REAL NOT NULL,
        note TEXT,
        created_by TEXT NOT NULL,
        created_at_source TEXT,
        record_order INTEGER NOT NULL UNIQUE,
        branch_id TEXT NOT NULL DEFAULT 'BR001',
        sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'syncing', 'synced', 'failed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_synced_at TEXT,
        record_hash TEXT
      );

      CREATE TABLE IF NOT EXISTS clinical_specialists (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        status TEXT NOT NULL,
        config_json TEXT NOT NULL DEFAULT '{}',
        record_order INTEGER NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS clinical_billing_records (
        id TEXT PRIMARY KEY,
        specialist_id TEXT NOT NULL,
        order_json TEXT NOT NULL,
        date TEXT,
        time TEXT,
        receipt_number TEXT,
        record_order INTEGER NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS clinical_drafts (
        id TEXT PRIMARY KEY,
        specialist_id TEXT NOT NULL,
        draft_json TEXT NOT NULL,
        patient_name TEXT,
        pid TEXT,
        last_saved TEXT,
        billing_step INTEGER,
        record_order INTEGER NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS clinical_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL DEFAULT 'null',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS company_profile (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        uuid TEXT,
        name TEXT NOT NULL,
        address TEXT NOT NULL,
        email TEXT NOT NULL,
        contact TEXT NOT NULL,
        logo TEXT NOT NULL,
        branch_id TEXT NOT NULL DEFAULT 'BR001',
        sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'syncing', 'synced', 'failed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_synced_at TEXT,
        record_hash TEXT
      );

      CREATE TABLE IF NOT EXISTS sync_queue (
        id TEXT PRIMARY KEY,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        action_type TEXT NOT NULL CHECK (action_type IN ('CREATE', 'UPDATE', 'DELETE')),
        payload TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSING', 'SYNCED', 'FAILED')),
        retry_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_error TEXT,
        next_attempt_at TEXT,
        locked_at TEXT
      );

      CREATE TABLE IF NOT EXISTS sync_state (
        key TEXT PRIMARY KEY,
        value TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sync_conflicts (
        id TEXT PRIMARY KEY,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        local_updated_at TEXT,
        remote_updated_at TEXT,
        resolution TEXT NOT NULL,
        details TEXT,
        created_at TEXT NOT NULL
      );
    `);
  }

  function createIndexes(d) {
    const indexDefinitions = [
      { table: 'pr_contacts', columns: ['name'], sql: 'CREATE INDEX IF NOT EXISTS idx_pr_contacts_name ON pr_contacts(name)' },
      { table: 'pr_contacts', columns: ['hospital'], sql: 'CREATE INDEX IF NOT EXISTS idx_pr_contacts_hospital ON pr_contacts(hospital)' },
      { table: 'pr_contacts', columns: ['uuid'], sql: 'CREATE INDEX IF NOT EXISTS idx_pr_contacts_uuid ON pr_contacts(uuid)' },
      { table: 'inventory', columns: ['name'], sql: 'CREATE INDEX IF NOT EXISTS idx_inventory_name ON inventory(name)' },
      { table: 'inventory', columns: ['category'], sql: 'CREATE INDEX IF NOT EXISTS idx_inventory_category ON inventory(category)' },
      { table: 'inventory', columns: ['uuid'], sql: 'CREATE INDEX IF NOT EXISTS idx_inventory_uuid ON inventory(uuid)' },
      { table: 'patients', columns: ['branch_id', 'pid'], sql: 'CREATE INDEX IF NOT EXISTS idx_patients_branch_pid ON patients(branch_id, pid)' },
      { table: 'patients', columns: ['patient_name'], sql: 'CREATE INDEX IF NOT EXISTS idx_patients_patient_name ON patients(patient_name)' },
      { table: 'patients', columns: ['contact'], sql: 'CREATE INDEX IF NOT EXISTS idx_patients_contact ON patients(contact)' },
      { table: 'patients', columns: ['updated_at'], sql: 'CREATE INDEX IF NOT EXISTS idx_patients_updated_at ON patients(updated_at)' },
      { table: 'orders', columns: ['date'], sql: 'CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(date)' },
      { table: 'orders', columns: ['id'], sql: 'CREATE INDEX IF NOT EXISTS idx_orders_id ON orders(id)' },
      { table: 'orders', columns: ['uuid'], sql: 'CREATE INDEX IF NOT EXISTS idx_orders_uuid ON orders(uuid)' },
      { table: 'orders', columns: ['patient_id'], sql: 'CREATE INDEX IF NOT EXISTS idx_orders_patient_id ON orders(patient_id)' },
      { table: 'orders', columns: ['pid'], sql: 'CREATE INDEX IF NOT EXISTS idx_orders_pid ON orders(pid)' },
      { table: 'orders', columns: ['referred_by'], sql: 'CREATE INDEX IF NOT EXISTS idx_orders_referred_by ON orders(referred_by)' },
      { table: 'orders', columns: ['status'], sql: 'CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)' },
      { table: 'order_services', columns: ['uuid'], sql: 'CREATE INDEX IF NOT EXISTS idx_order_services_uuid ON order_services(uuid)' },
      { table: 'order_services', columns: ['order_uuid'], sql: 'CREATE INDEX IF NOT EXISTS idx_order_services_order_uuid ON order_services(order_uuid)' },
      { table: 'order_services', columns: ['name'], sql: 'CREATE INDEX IF NOT EXISTS idx_order_services_name ON order_services(name)' },
      { table: 'audit_logs', columns: ['timestamp'], sql: 'CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp)' },
      { table: 'audit_logs', columns: ['uuid'], sql: 'CREATE INDEX IF NOT EXISTS idx_audit_logs_uuid ON audit_logs(uuid)' },
      { table: 'audit_logs', columns: ['id'], sql: 'CREATE INDEX IF NOT EXISTS idx_audit_logs_id ON audit_logs(id)' },
      { table: 'audit_logs', columns: ['action'], sql: 'CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action)' },
      { table: 'audit_logs', columns: ['user'], sql: 'CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user)' },
      { table: 'expenses', columns: ['uuid'], sql: 'CREATE INDEX IF NOT EXISTS idx_expenses_uuid ON expenses(uuid)' },
      { table: 'expenses', columns: ['date'], sql: 'CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date)' },
      { table: 'expenses', columns: ['category'], sql: 'CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category)' },
      { table: 'company_profile', columns: ['uuid'], sql: 'CREATE INDEX IF NOT EXISTS idx_company_profile_uuid ON company_profile(uuid)' },
      { table: 'sync_queue', columns: ['status', 'next_attempt_at', 'created_at'], sql: 'CREATE INDEX IF NOT EXISTS idx_sync_queue_status ON sync_queue(status, next_attempt_at, created_at)' },
      { table: 'sync_queue', columns: ['entity_type', 'entity_id', 'status'], sql: 'CREATE INDEX IF NOT EXISTS idx_sync_queue_entity ON sync_queue(entity_type, entity_id, status)' },
      { table: 'sync_conflicts', columns: ['entity_type', 'entity_id'], sql: 'CREATE INDEX IF NOT EXISTS idx_sync_conflicts_entity ON sync_conflicts(entity_type, entity_id)' }
    ];

    indexDefinitions.forEach((definition) => {
      const columns = columnSet(d, definition.table);
      if (definition.columns.every((column) => columns.has(column))) {
        d.exec(definition.sql);
      }
    });
  }

  function tableExists(d, table) {
    return Boolean(d.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(table));
  }

  function columnSet(d, table) {
    if (!tableExists(d, table)) return new Set();
    return new Set(d.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name));
  }

  function ensureColumn(d, table, columnName, definition) {
    const columns = columnSet(d, table);
    if (columns.has(columnName)) return;
    d.exec(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
  }

  function ensureSyncColumns(d, table, idColumn) {
    if (!tableExists(d, table)) return;
    if (idColumn) ensureColumn(d, table, idColumn, `${idColumn} TEXT`);
    ensureColumn(d, table, 'branch_id', "branch_id TEXT");
    ensureColumn(d, table, 'sync_status', "sync_status TEXT");
    ensureColumn(d, table, 'created_at', "created_at TEXT");
    ensureColumn(d, table, 'updated_at', "updated_at TEXT");
    ensureColumn(d, table, 'last_synced_at', "last_synced_at TEXT");
    ensureColumn(d, table, 'record_hash', "record_hash TEXT");
  }

  function backfillUuidColumn(d, table, idColumn, namespace) {
    if (!tableExists(d, table)) return;
    const prefix = UUID_BACKFILL_PREFIXES[namespace] || '00000000-0000-5000-8000-';
    d.prepare(`
      UPDATE ${table}
      SET ${idColumn} = ? || printf('%012x', rowid)
      WHERE ${idColumn} IS NULL OR ${idColumn} = ''
    `).run(prefix);
  }

  function backfillCommonMetadata(d, table, dateColumn = null) {
    if (!tableExists(d, table)) return;
    const now = nowIso();
    d.prepare(`UPDATE ${table} SET branch_id = COALESCE(NULLIF(branch_id, ''), ?) WHERE branch_id IS NULL OR branch_id = ''`).run(DEFAULT_BRANCH_ID);
    d.prepare(`UPDATE ${table} SET sync_status = 'pending' WHERE sync_status IS NULL OR sync_status NOT IN ('pending', 'syncing', 'synced', 'failed')`).run();
    d.prepare(`UPDATE ${table} SET created_at = COALESCE(NULLIF(created_at, ''), ${dateColumn ? `NULLIF(${dateColumn}, '')` : 'NULL'}, ?) WHERE created_at IS NULL OR created_at = ''`).run(now);
    d.prepare(`UPDATE ${table} SET updated_at = COALESCE(NULLIF(updated_at, ''), ${dateColumn ? `NULLIF(${dateColumn}, '')` : 'NULL'}, ?) WHERE updated_at IS NULL OR updated_at = ''`).run(now);
  }

  function migrateOrderServiceOrderUuid(d) {
    if (!tableExists(d, 'order_services') || !columnSet(d, 'order_services').has('order_uuid')) return;
    d.exec(`
      UPDATE order_services
      SET order_uuid = (
        SELECT orders.uuid
        FROM orders
        WHERE orders.order_pk = order_services.order_pk
      )
      WHERE order_uuid IS NULL OR order_uuid = '';
    `);
  }

  function migrateLocalSyncSchema(d) {
    const storedVersion = Number(d.pragma('user_version', { simple: true }) || 0);
    if (storedVersion >= LOCAL_SCHEMA_VERSION) {
      const completedVersion = getSyncStateValue(d, 'local_sync_migration_version');
      if (completedVersion !== String(LOCAL_SCHEMA_VERSION)) {
        const now = nowIso();
        setSyncStateValue(d, 'local_sync_migration_version', LOCAL_SCHEMA_VERSION, now);
        setSyncStateValue(d, 'local_sync_migration_status', 'completed', now);
      }
      console.log(`[MIGRATION] Already completed local sync schema v${LOCAL_SCHEMA_VERSION}`);
      console.log(`[MIGRATION] Skipped local sync schema migration; database user_version=${storedVersion}`);
      return;
    }

    ensureColumn(d, 'orders', 'uuid', 'uuid TEXT');
    ensureColumn(d, 'orders', 'patient_id', 'patient_id TEXT');
    ensureColumn(d, 'order_services', 'order_uuid', 'order_uuid TEXT');

    ensureSyncColumns(d, 'users', 'id');
    ensureSyncColumns(d, 'pr_contacts', 'uuid');
    ensureSyncColumns(d, 'inventory', 'uuid');
    ensureSyncColumns(d, 'orders', 'uuid');
    ensureSyncColumns(d, 'order_services', 'uuid');
    ensureSyncColumns(d, 'audit_logs', 'uuid');
    ensureSyncColumns(d, 'drafts', 'uuid');
    ensureSyncColumns(d, 'expenses', 'uuid');
    ensureSyncColumns(d, 'company_profile', 'uuid');

    const backfillTx = d.transaction(() => {
      backfillUuidColumn(d, 'users', 'id', 'user');
      backfillUuidColumn(d, 'pr_contacts', 'uuid', 'pr');
      backfillUuidColumn(d, 'inventory', 'uuid', 'inventory');
      backfillUuidColumn(d, 'orders', 'uuid', 'order');
      backfillUuidColumn(d, 'order_services', 'uuid', 'service');
      backfillUuidColumn(d, 'audit_logs', 'uuid', 'audit');
      backfillUuidColumn(d, 'drafts', 'uuid', 'draft');
      backfillUuidColumn(d, 'expenses', 'uuid', 'expense');
      backfillUuidColumn(d, 'company_profile', 'uuid', 'profile');

      backfillCommonMetadata(d, 'users');
      backfillCommonMetadata(d, 'pr_contacts');
      backfillCommonMetadata(d, 'inventory');
      backfillCommonMetadata(d, 'orders', 'date');
      backfillCommonMetadata(d, 'order_services');
      backfillCommonMetadata(d, 'audit_logs', 'timestamp');
      backfillCommonMetadata(d, 'drafts', 'last_saved');
      backfillCommonMetadata(d, 'expenses', 'date');
      backfillCommonMetadata(d, 'company_profile');
      migrateOrderServiceOrderUuid(d);
    });
    backfillTx();

    d.pragma(`user_version = ${LOCAL_SCHEMA_VERSION}`);
    const now = nowIso();
    setSyncStateValue(d, 'local_sync_migration_version', LOCAL_SCHEMA_VERSION, now);
    setSyncStateValue(d, 'local_sync_migration_status', 'completed', now);
  }

  function seedBranch(d) {
    const now = nowIso();
    d.prepare(`
      INSERT INTO branches (id, name, location, is_active, created_at, updated_at)
      VALUES (?, ?, ?, 1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at
    `).run(DEFAULT_BRANCH_ID, 'Abuja', 'Abuja', now, now);
  }

  function closeDb() {
    if (!db) return;
    try {
      db.close();
    } catch (err) {
      // ignore close errors
    }
    db = null;
  }

  function loadFromLegacyFile() {
    const legacy = readJsonSafe(legacyFilePath);
    return extractAppData(legacy) || {};
  }

  function loadExpensesJsonCollection() {
    const payload = readJsonSafe(expensesPath);
    if (Array.isArray(payload)) return payload;
    if (payload && Array.isArray(payload.expenses)) return payload.expenses;
    return [];
  }

  function saveExpensesJsonCollection(expenses) {
    ensureDir(storageDir);
    atomicWriteJson(expensesPath, { expenses: Array.isArray(expenses) ? expenses : [] });
  }

  function expenseDomain(expense = {}) {
    return {
      id: textOrNull(expense.id) || '',
      date: textOrNull(expense.date) || '',
      purpose: textOrNull(expense.purpose) || '',
      category: textOrNull(expense.category) || 'Miscellaneous',
      amount: normalizeNumber(expense.amount),
      note: textOrNull(expense.note) || '',
      createdBy: textOrNull(expense.createdBy) || 'Unknown',
      createdAt: toIso(expense.createdAt, textOrNull(expense.createdAt) || null)
    };
  }

  function migrateExpensesJsonToSqlite(d) {
    if (!tableExists(d, 'expenses')) return;
    const existingCount = d.prepare('SELECT COUNT(*) AS count FROM expenses').get().count;
    if (existingCount > 0) return;
    const expenses = loadExpensesJsonCollection();
    if (!expenses.length) return;
    const now = nowIso();
    const insert = d.prepare(`
      INSERT INTO expenses (
        id, uuid, date, purpose, category, amount, note, created_by, created_at_source,
        record_order, branch_id, sync_status, created_at, updated_at, last_synced_at, record_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, NULL, ?)
    `);
    const tx = d.transaction(() => {
      expenses.map(expenseDomain).forEach((expense, index) => {
        const recordHash = hashRecord(expense);
        insert.run(
          expense.id || `EXP-${String(index + 1).padStart(3, '0')}`,
          randomUuid(),
          expense.date || now.slice(0, 10),
          expense.purpose || 'Expense',
          expense.category || 'Miscellaneous',
          expense.amount,
          expense.note || null,
          expense.createdBy || 'Unknown',
          expense.createdAt || null,
          index,
          DEFAULT_BRANCH_ID,
          now,
          now,
          recordHash
        );
      });
    });
    tx();
  }

  function hasRelationalData(d) {
    try {
      const row = d.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'orders'").get();
      return !!row;
    } catch (err) {
      return false;
    }
  }

  function relationalBusinessCounts(d) {
    return {
      users: countRows(d, 'users'),
      prList: countRows(d, 'pr_contacts'),
      inventory: countRows(d, 'inventory'),
      patients: countRows(d, 'patients'),
      orders: countRows(d, 'orders'),
      orderServices: countRows(d, 'order_services'),
      auditLog: countRows(d, 'audit_logs'),
      drafts: countRows(d, 'drafts'),
      expenses: countRows(d, 'expenses')
    };
  }

  function tableHasAnyRows(d, table) {
    if (!tableExists(d, table)) return false;
    try {
      return Boolean(d.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get());
    } catch (error) {
      return false;
    }
  }

  function relationalBusinessHasAnyData(d) {
    return [
      'users',
      'pr_contacts',
      'inventory',
      'orders',
      'audit_logs',
      'drafts',
      'expenses'
    ].some((table) => tableHasAnyRows(d, table));
  }

  function dataBusinessCounts(data = {}) {
    return {
      users: arrayCount(data.users),
      prList: arrayCount(data.prList),
      inventory: arrayCount(data.inventory),
      orders: arrayCount(data.orders),
      auditLog: arrayCount(data.auditLog),
      drafts: arrayCount(data.drafts),
      expenses: arrayCount(data.expenses)
    };
  }

  function businessCountSummary(counts = {}) {
    return Object.entries(counts).map(([key, value]) => `${key}=${Number(value || 0)}`).join(' ');
  }

  function hasLegacyBusinessData(data = {}) {
    const counts = dataBusinessCounts(data);
    return counts.orders > 0 || counts.inventory > 0 || counts.prList > 0 || counts.auditLog > 0 || counts.drafts > 0 || counts.expenses > 0;
  }

  function repairRelationalDataFromLegacyIfNeeded(d) {
    if (relationalBusinessHasAnyData(d)) return;

    const legacyData = loadFromLegacyFile();
    if (!hasLegacyBusinessData(legacyData)) return;

    const startedAt = Date.now();
    const legacyCounts = dataBusinessCounts(legacyData);
    console.log(`[REPAIR] SQLite business tables are empty; restoring from legacy config.json ${businessCountSummary(legacyCounts)}`);
    writeRelationalData(legacyData, { enqueueSync: false, reason: 'legacy-config-repair' });
    const repairedCounts = relationalBusinessCounts(d);
    const now = nowIso();
    setSyncStateValue(d, 'legacy_config_repair_status', 'completed', now);
    setSyncStateValue(d, 'legacy_config_repair_completed_at', now, now);
    setSyncStateValue(d, 'legacy_config_repair_counts', JSON.stringify(repairedCounts), now);
    console.log(`[REPAIR] Legacy config restore completed in ${Date.now() - startedAt}ms ${businessCountSummary(repairedCounts)}`);
  }

  function isUnsafePartialSavePayload(data = {}) {
    if (!data || typeof data !== 'object') return true;
    if (data.startupOnly || data.dashboardOnly || data.recordsPage || data.analysisOnly) return true;
    const requiredKeys = FULL_APP_DATA_KEYS.filter((key) => key !== 'expenses');
    if (!requiredKeys.every((key) => hasOwn(data, key) && Array.isArray(data[key]))) return true;
    return hasOwn(data, 'expenses') && !Array.isArray(data.expenses);
  }

  // --- Phase 8B: startup health check + clean/unclean shutdown marker ---
  //
  // Session-state key/value pair reused from the existing `sync_state` table
  // (already used for migration status - see migrateLocalSyncSchema) rather
  // than a schema change or a new sidecar file. Written rarely: once at
  // startup (after a passing health check) and once at controlled shutdown -
  // never on a per-action basis.
  const SESSION_STATE_KEY = 'app_session_state';
  const SESSION_STARTED_AT_KEY = 'app_session_started_at';

  function timedCheck(label, fn) {
    const startedAt = Date.now();
    try {
      const value = fn();
      return { label, ok: true, value, durationMs: Date.now() - startedAt, error: null };
    } catch (err) {
      return { label, ok: false, value: null, durationMs: Date.now() - startedAt, error: err.message };
    }
  }

  // Tier 1 ('startup', every launch) is cheap structural checks only - no
  // table-content scan. Tier 2 ('elevated', only after a detected abnormal
  // prior shutdown) adds PRAGMA foreign_key_check, measured at ~1.7s against
  // the ~230MB approved disposable test database. Full PRAGMA quick_check /
  // integrity_check is deliberately NOT run at either tier - measured at
  // several minutes against that same database, which disqualifies it from
  // any automatic startup path; it remains a Tier 3, explicit-diagnostic-only
  // operation for a later phase. See PHASE8_RESILIENCE_MAP.md.
  function checkDatabaseHealth(d, { level = 'startup' } = {}) {
    const startedAt = Date.now();
    const checks = [];

    checks.push(timedCheck('user_version', () => {
      const version = Number(d.pragma('user_version', { simple: true }) || 0);
      if (version > LOCAL_SCHEMA_VERSION) throw new Error(`user_version ${version} exceeds supported ${LOCAL_SCHEMA_VERSION}`);
      return version;
    }));

    checks.push(timedCheck('foreign_keys_enabled', () => {
      const value = Number(d.pragma('foreign_keys', { simple: true }));
      if (value !== 1) throw new Error('foreign_keys pragma is not enabled on this connection');
      return value;
    }));

    checks.push(timedCheck('critical_tables_present', () => {
      const missing = HEALTH_CHECK_CRITICAL_TABLES.filter((table) => !tableExists(d, table));
      if (missing.length) throw new Error(`missing table(s): ${missing.join(', ')}`);
      return { checked: HEALTH_CHECK_CRITICAL_TABLES.length, missing: 0 };
    }));

    checks.push(timedCheck('basic_read', () => {
      const row = d.prepare('SELECT COUNT(*) AS count FROM orders').get();
      return { orders: row ? row.count : 0 };
    }));

    checks.push(timedCheck('writable', () => {
      setSyncStateValue(d, 'health_check_last_probe', nowIso());
      return 'ok';
    }));

    if (level === 'elevated') {
      checks.push(timedCheck('foreign_key_check', () => {
        const violations = d.prepare('PRAGMA foreign_key_check').all();
        if (violations.length) throw new Error(`${violations.length} foreign key violation(s) found`);
        return { violations: 0 };
      }));
    }

    const failedChecks = checks.filter((check) => !check.ok).map((check) => check.label);
    const durationMs = Date.now() - startedAt;
    const result = {
      ok: failedChecks.length === 0,
      level,
      durationMs,
      checks: checks.map(({ label, ok, value, durationMs: checkMs, error }) => ({ label, ok, value, durationMs: checkMs, error })),
      failedChecks
    };
    logPerf(`[PERF] storage.checkDatabaseHealth completed: level=${level} ok=${result.ok} durationMs=${durationMs} failed=${failedChecks.join(',') || 'none'}`);
    return result;
  }

  // 'clean' covers both an explicit clean marker AND the absence of any
  // marker at all (first run ever, or a pre-Phase-8B database) - we have no
  // evidence of an abnormal shutdown in either case, and must not force
  // every existing installation through the elevated check on its first
  // Phase 8B launch.
  function readPreviousShutdownState(d) {
    const value = getSyncStateValue(d, SESSION_STATE_KEY);
    if (value === null) return 'clean';
    return value === 'clean' ? 'clean' : 'unclean';
  }

  function markSessionRunning(d) {
    const now = nowIso();
    setSyncStateValue(d, SESSION_STATE_KEY, 'running', now);
    setSyncStateValue(d, SESSION_STARTED_AT_KEY, now, now);
  }

  function markCleanShutdown() {
    if (!db) return { success: true, skipped: true, reason: 'no-open-connection' };
    try {
      setSyncStateValue(db, SESSION_STATE_KEY, 'clean');
      logPerf('[PERF] storage.markCleanShutdown recorded');
      return { success: true };
    } catch (err) {
      console.error('[SHUTDOWN] Failed to record clean shutdown marker:', err.message);
      return { success: false, error: err.message };
    }
  }

  function getStartupHealth() {
    ensureInitialized();
    if (initError) {
      return {
        ok: false,
        level: 'startup',
        error: { message: initError.message, category: initError.category || 'startup-failure' },
        health: lastHealthCheck
      };
    }
    const ok = lastHealthCheck ? lastHealthCheck.ok : true;
    return {
      ok,
      level: lastHealthCheck ? lastHealthCheck.level : 'startup',
      error: ok ? null : { message: `Health check failed: ${lastHealthCheck.failedChecks.join(', ')}`, category: 'health-check-failed' },
      health: lastHealthCheck
    };
  }

  function ensureInitialized() {
    if (initialized) return;
    const startedAt = Date.now();
    logPerf('[PERF] storage.ensureInitialized started');
    ensureDir(storageDir);
    if (!Database) {
      initialized = true;
      logPerf(`[PERF] storage.ensureInitialized completed without SQLite: ${Date.now() - startedAt}ms`);
      return;
    }
    try {
      const d = openDb();
      logPerf(`[PERF] storage.ensureInitialized openDb ready: ${Date.now() - startedAt}ms`);
      if (!hasRelationalData(d)) createSchema(d);
      logPerf(`[PERF] storage.ensureInitialized relational schema checked: ${Date.now() - startedAt}ms`);
      repairRelationalDataFromLegacyIfNeeded(d);
      logPerf(`[PERF] storage.ensureInitialized legacy repair checked: ${Date.now() - startedAt}ms`);

      const previousShutdown = readPreviousShutdownState(d);
      const healthLevel = previousShutdown === 'clean' ? 'startup' : 'elevated';
      lastHealthCheck = checkDatabaseHealth(d, { level: healthLevel });
      logPerf(`[PERF] storage.ensureInitialized health check completed: level=${healthLevel} previousShutdown=${previousShutdown} ok=${lastHealthCheck.ok} durationMs=${lastHealthCheck.durationMs}`);

      if (lastHealthCheck.ok) {
        markSessionRunning(d);
      } else {
        console.error(`[STARTUP] Database health check failed (level=${healthLevel}): ${lastHealthCheck.failedChecks.join(', ')}`);
      }

      initError = null;
      initialized = true;
      logPerf(`[PERF] storage.ensureInitialized completed: ${Date.now() - startedAt}ms`);
    } catch (err) {
      initError = err;
      initialized = true; // do not retry on every call; the error is now queryable via getStartupHealth()
      console.error(`[STARTUP] Database initialization failed: ${err.message}${err.category ? ` category=${err.category}` : ''}`);
    }
  }

  function mapExpenseRow(row) {
    return {
      id: row.id,
      syncId: row.uuid,
      branchId: row.branch_id,
      syncStatus: row.sync_status,
      date: row.date,
      purpose: row.purpose,
      category: row.category,
      amount: row.amount,
      note: row.note || '',
      createdBy: row.created_by,
      createdAt: row.created_at_source || row.created_at
    };
  }

  function loadExpensesFromDb(d) {
    if (!tableExists(d, 'expenses')) return loadExpensesJsonCollection();
    const rows = d.prepare('SELECT * FROM expenses ORDER BY record_order').all();
    if (!rows.length) return loadExpensesJsonCollection();
    return rows.map(mapExpenseRow);
  }

  function routeDateKey(value) {
    const parsed = value instanceof Date ? value : new Date(value || new Date());
    return toLocalDateKey(Number.isNaN(parsed.getTime()) ? new Date() : parsed);
  }

  function loadInventoryRouteStats(d, selectedDate) {
    const date = routeDateKey(selectedDate);
    const year = date.slice(0, 4);
    const totals = d.prepare(`
      SELECT COUNT(*) AS totalTestsOrdered, COALESCE(SUM(price), 0) AS totalTestRevenue
      FROM order_services
    `).get();
    const day = d.prepare(`
      SELECT COALESCE(SUM(s.price), 0) AS revenue
      FROM order_services s INNER JOIN orders o ON o.order_pk = s.order_pk
      WHERE substr(o.date, 1, 10) = ?
    `).get(date);
    const yearly = d.prepare(`
      SELECT COALESCE(SUM(s.price), 0) AS revenue
      FROM order_services s INNER JOIN orders o ON o.order_pk = s.order_pk
      WHERE substr(o.date, 1, 4) = ?
    `).get(year);
    const topTest = d.prepare(`
      SELECT s.name AS name, COUNT(*) AS count
      FROM order_services s INNER JOIN orders o ON o.order_pk = s.order_pk
      WHERE substr(o.date, 1, 10) = ?
      GROUP BY s.name ORDER BY count DESC, s.name ASC LIMIT 1
    `).get(date);
    const topYearlyTest = d.prepare(`
      SELECT s.name AS name, COUNT(*) AS count
      FROM order_services s INNER JOIN orders o ON o.order_pk = s.order_pk
      WHERE substr(o.date, 1, 4) = ?
      GROUP BY s.name ORDER BY count DESC, s.name ASC LIMIT 1
    `).get(year);
    return {
      selectedDate: date,
      totalTestsOrdered: Number(totals.totalTestsOrdered || 0),
      totalTestRevenue: Number(totals.totalTestRevenue || 0),
      dailyRevenue: Number(day.revenue || 0),
      yearlyRevenue: Number(yearly.revenue || 0),
      mostDoneToday: topTest ? { name: topTest.name, count: Number(topTest.count || 0) } : { name: 'No tests', count: 0 },
      mostDoneYearly: topYearlyTest ? { name: topYearlyTest.name, count: Number(topYearlyTest.count || 0) } : { name: 'No tests', count: 0 }
    };
  }

  function loadPrRouteMetrics(d, prList, selectedDate) {
    const date = routeDateKey(selectedDate);
    const year = date.slice(0, 4);
    const byPr = d.prepare(`
      SELECT referred_by AS name, COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
      FROM orders WHERE referred_by IS NOT NULL AND referred_by <> ''
      GROUP BY referred_by
    `).all();
    const referralCounts = Object.fromEntries(byPr.map((row) => [row.name, Number(row.orders || 0)]));
    const knownNames = new Set((prList || []).map((item) => item.name));
    const knownActivity = byPr.filter((row) => knownNames.has(row.name));
    const top = (sql, parameter) => {
      const row = d.prepare(sql).get(parameter);
      return row ? { name: row.name, count: Number(row.count || 0) } : { name: 'N/A', count: 0 };
    };
    const topToday = top(`SELECT referred_by AS name, COUNT(*) AS count FROM orders WHERE substr(date, 1, 10) = ? AND referred_by IS NOT NULL AND referred_by <> '' GROUP BY referred_by ORDER BY count DESC, name ASC LIMIT 1`, date);
    const topYear = top(`SELECT referred_by AS name, COUNT(*) AS count FROM orders WHERE substr(date, 1, 4) = ? AND referred_by IS NOT NULL AND referred_by <> '' GROUP BY referred_by ORDER BY count DESC, name ASC LIMIT 1`, year);
    const topHospitalToday = top(`SELECT COALESCE(NULLIF(referred_hospital, ''), 'Unassigned') AS name, COUNT(*) AS count FROM orders WHERE substr(date, 1, 10) = ? GROUP BY name ORDER BY count DESC, name ASC LIMIT 1`, date);
    const topHospitalYear = top(`SELECT COALESCE(NULLIF(referred_hospital, ''), 'Unassigned') AS name, COUNT(*) AS count FROM orders WHERE substr(date, 1, 4) = ? GROUP BY name ORDER BY count DESC, name ASC LIMIT 1`, year);
    return {
      referralCounts,
      prStats: {
        totalPRs: (prList || []).length,
        totalReferrals: knownActivity.reduce((sum, row) => sum + Number(row.orders || 0), 0),
        totalPRRevenue: knownActivity.reduce((sum, row) => sum + Number(row.revenue || 0), 0),
        totalAgents: (prList || []).length,
        activeAgents: knownActivity.filter((row) => Number(row.orders || 0) > 0).length,
        inactiveAgents: Math.max(0, (prList || []).length - knownActivity.filter((row) => Number(row.orders || 0) > 0).length),
        topTodayName: topToday.name,
        topTodayCount: topToday.count,
        topYearName: topYear.name,
        topYearCount: topYear.count,
        topHospitalTodayName: topHospitalToday.name,
        topHospitalTodayCount: topHospitalToday.count,
        topHospitalYearName: topHospitalYear.name,
        topHospitalYearCount: topHospitalYear.count
      }
    };
  }

  function loadExpenseRouteMetrics(d, selectedDate) {
    const date = routeDateKey(selectedDate);
    const month = date.slice(0, 7);
    const orders = d.prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN substr(date, 1, 7) = ? THEN total ELSE 0 END), 0) AS monthlyRevenue,
        COALESCE(SUM(balance), 0) AS outstanding
      FROM orders
    `).get(month);
    const expenses = d.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS monthlyExpenses
      FROM expenses WHERE substr(date, 1, 7) = ?
    `).get(month);
    const revenue = Number(orders.monthlyRevenue || 0);
    const expenseTotal = Number(expenses.monthlyExpenses || 0);
    return {
      selectedDate: date,
      revenue,
      expenses: expenseTotal,
      outstanding: Number(orders.outstanding || 0),
      netProfit: revenue - expenseTotal
    };
  }

  function countRows(d, table) {
    if (!tableExists(d, table)) return 0;
    try {
      return Number(d.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count || 0);
    } catch (error) {
      return 0;
    }
  }

  function logStartupDbStats(d) {
    const stats = {
      users: countRows(d, 'users'),
      pr_contacts: countRows(d, 'pr_contacts'),
      inventory: countRows(d, 'inventory'),
      patients: countRows(d, 'patients'),
      orders: countRows(d, 'orders'),
      order_services: countRows(d, 'order_services'),
      audit_logs: countRows(d, 'audit_logs'),
      drafts: countRows(d, 'drafts'),
      expenses: countRows(d, 'expenses'),
      sync_queue: countRows(d, 'sync_queue')
    };
    logPerf(`[PERF] Startup DB counts: ${Object.entries(stats).map(([key, value]) => `${key}=${value}`).join(' ')}`);
  }

  function logLoadStep(label, startedAt, extra = '') {
    const suffix = extra ? ` ${extra}` : '';
    logPerf(`[PERF] storage.loadData ${label}: ${Date.now() - startedAt}ms${suffix}`);
  }

  function mapUserRow(row) {
    return {
      id: row.id,
      username: row.username,
      password: row.password,
      role: row.role,
      fullName: row.full_name,
      branchId: row.branch_id,
      syncStatus: row.sync_status
    };
  }

  function mapAuditRow(row) {
    return {
      id: row.id,
      syncId: row.uuid,
      branchId: row.branch_id,
      syncStatus: row.sync_status,
      timestamp: row.timestamp,
      user: row.user,
      role: row.role,
      action: row.action,
      details: row.details
    };
  }

  function mapInventoryRow(row) {
    return {
      id: row.id,
      syncId: row.uuid,
      branchId: row.branch_id,
      syncStatus: row.sync_status,
      name: row.name,
      category: row.category,
      price: row.price
    };
  }

  function mapDraftRow(row) {
    return {
      pid: row.pid,
      patientName: row.patient_name,
      contact: row.contact,
      referredBy: row.referred_by,
      referringHospital: row.referring_hospital,
      staffName: row.staff_name,
      selectedServices: parseJsonValue(row.selected_services_json, []),
      discount: row.discount,
      total: row.total,
      paymentMethod: row.payment_method,
      amountPaid: row.amount_paid,
      balance: row.balance,
      paymentStatus: row.payment_status,
      splitPayments: parseJsonValue(row.split_payments_json, { cash: 0, pos: 0, transfer: 0 }),
      lastSaved: row.last_saved,
      billingStep: row.billing_step,
      syncId: row.uuid,
      branchId: row.branch_id,
      syncStatus: row.sync_status
    };
  }

  function mapOrderRow(row, serviceStmt) {
    const order = {
      id: row.id,
      syncId: row.uuid,
      patientSyncId: row.patient_id,
      branchId: row.branch_id,
      syncStatus: row.sync_status,
      patientName: row.patient_name,
      pid: row.pid,
      services: [],
      total: row.total,
      status: row.status,
      referredBy: row.referred_by,
      date: row.date,
      time: row.time,
      staffName: row.staff_name,
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      amountPaid: row.amount_paid,
      balance: row.balance
    };
    if (row.patient_contact) {
      order.contact = row.patient_contact;
      order.phone = row.patient_contact;
    }
    order.services = serviceStmt.all(row.order_pk).map((service) => ({
      id: service.uuid,
      syncId: service.uuid,
      name: service.name,
      category: service.category,
      price: service.price
    }));
    if (row.discount_present) order.discount = row.discount;
    if (row.referred_hospital_present) order.referredHospital = row.referred_hospital;
    if (row.split_payments_present) order.splitPayments = parseJsonValue(row.split_payments_json, null);
    return order;
  }

  function mapCompanyProfileRow(profile, options = {}) {
    return profile ? {
      syncId: profile.uuid,
      branchId: profile.branch_id,
      syncStatus: profile.sync_status,
      name: profile.name,
      address: profile.address,
      email: profile.email,
      contact: profile.contact,
      ...(options.includeLogo === false ? {} : { logo: profile.logo })
    } : undefined;
  }

  function loadStartupData() {
    const loadStartedAt = Date.now();
    ensureInitialized();
    logPerf(`[PERF] storage.loadStartupData initialized: ${Date.now() - loadStartedAt}ms`);
    if (!Database) {
      const legacyData = loadFromLegacyFile();
      logPerf(`[PERF] storage.loadStartupData legacy read: ${Date.now() - loadStartedAt}ms`);
      return {
        users: Array.isArray(legacyData.users) ? legacyData.users : [],
        companyProfile: legacyData.companyProfile || {},
        counts: {},
        startupOnly: true
      };
    }

    const d = openDb();
    logPerf(`[PERF] storage.loadStartupData database ready: ${Date.now() - loadStartedAt}ms`);
    const usersStatement = d.prepare('SELECT * FROM users ORDER BY record_order');
    logPerf(`[PERF] storage.loadStartupData users statement prepared: ${Date.now() - loadStartedAt}ms`);
    const userRows = usersStatement.all();
    logPerf(`[PERF] storage.loadStartupData users selected: ${Date.now() - loadStartedAt}ms rows=${userRows.length}`);
    const users = userRows.map(mapUserRow);
    logPerf(`[PERF] storage.loadStartupData users mapped: ${Date.now() - loadStartedAt}ms`);
    // The logo can be multi-megabyte image data. Startup needs profile metadata,
    // not a blocking asset transfer; small legacy logos remain inline while larger
    // assets are requested independently by the shell after first paint.
    const profileStatement = d.prepare(`
      SELECT id, uuid, branch_id, sync_status, name, address, email, contact,
        CASE WHEN length(logo) <= 65536 THEN logo ELSE '' END AS logo
      FROM company_profile
      WHERE id = 1
    `);
    logPerf(`[PERF] storage.loadStartupData profile statement prepared: ${Date.now() - loadStartedAt}ms`);
    const profile = profileStatement.get();
    logPerf(`[PERF] storage.loadStartupData profile selected: ${Date.now() - loadStartedAt}ms`);
    const counts = {
      users: users.length,
      companyProfile: profile ? 1 : 0
    };
    logPerf(`[PERF] storage.loadStartupData completed: ${Date.now() - loadStartedAt}ms users=${users.length} companyProfile=${counts.companyProfile}`);
    return {
      users,
      companyProfile: mapCompanyProfileRow(profile) || {},
      counts,
      startupOnly: true
    };
  }

  function loadStartupDataAsync() {
    return new Promise((resolve) => {
      setImmediate(() => {
        try {
          resolve(loadStartupData());
        } catch (err) {
          console.error('[STORAGE] Failed to load startup data:', err.message);
          resolve({ users: [], companyProfile: {}, counts: {}, startupOnly: true });
        }
      });
    });
  }

  function loadCompanyLogo() {
    ensureInitialized();
    if (!Database) return String((loadFromLegacyFile().companyProfile || {}).logo || '');
    const row = openDb().prepare('SELECT logo FROM company_profile WHERE id = 1').get();
    return String(row && row.logo || '');
  }

  function loadCompanyLogoAsync() {
    return new Promise((resolve) => {
      setImmediate(() => {
        try {
          resolve(loadCompanyLogo());
        } catch (error) {
          console.error('[STORAGE] Failed to load company logo:', error.message);
          resolve('');
        }
      });
    });
  }

  function normalizeAuditPageOptions(options = {}) {
    const page = Math.max(0, Number(options.page) || 0);
    const pageSize = Math.min(100, Math.max(1, Number(options.pageSize) || 10));
    const filters = options.filters && typeof options.filters === 'object' ? options.filters : {};
    return {
      page,
      pageSize,
      filters: {
        searchQuery: String(filters.searchQuery || '').trim(),
        user: String(filters.user || '').trim(),
        action: String(filters.action || '').trim(),
        startDate: String(filters.startDate || '').trim(),
        endDate: String(filters.endDate || '').trim()
      }
    };
  }

  function buildAuditWhere(filters = {}) {
    const clauses = [];
    const params = [];
    if (filters.searchQuery) {
      const value = `%${filters.searchQuery.replace(/[%_]/g, (match) => `\\${match}`)}%`;
      clauses.push("(user LIKE ? ESCAPE '\\' OR action LIKE ? ESCAPE '\\' OR details LIKE ? ESCAPE '\\')");
      params.push(value, value, value);
    }
    if (filters.user) {
      clauses.push('user = ?');
      params.push(filters.user);
    }
    if (filters.action) {
      clauses.push('action = ?');
      params.push(filters.action);
    }
    if (filters.startDate) {
      clauses.push('julianday(timestamp) >= julianday(?)');
      params.push(`${filters.startDate}T00:00:00.000Z`);
    }
    if (filters.endDate) {
      clauses.push('julianday(timestamp) <= julianday(?)');
      params.push(`${filters.endDate}T23:59:59.999Z`);
    }
    return {
      whereSql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
      params
    };
  }

  function loadAuditPage(options = {}) {
    const startedAt = Date.now();
    const normalized = normalizeAuditPageOptions(options);
    ensureInitialized();
    if (!Database) {
      const legacyData = loadFromLegacyFile();
      const auditLog = Array.isArray(legacyData.auditLog) ? legacyData.auditLog : [];
      const items = auditLog.slice(normalized.page * normalized.pageSize, (normalized.page + 1) * normalized.pageSize);
      return {
        auditLog: items,
        page: normalized.page,
        pageSize: normalized.pageSize,
        total: auditLog.length,
        totalPages: Math.max(1, Math.ceil(auditLog.length / normalized.pageSize)),
        stats: {
          totalLogs: auditLog.length,
          uniqueUsers: 0,
          uniqueActions: 0,
          users: [],
          actions: []
        }
      };
    }

    const d = openDb();
    const { whereSql, params } = buildAuditWhere(normalized.filters);
    const total = Number(d.prepare(`SELECT COUNT(*) AS count FROM audit_logs ${whereSql}`).get(...params).count || 0);
    const offset = normalized.page * normalized.pageSize;
    const auditLog = d.prepare(`SELECT * FROM audit_logs ${whereSql} ORDER BY timestamp DESC, id DESC LIMIT ? OFFSET ?`)
      .all(...params, normalized.pageSize, offset)
      .map(mapAuditRow);
    const users = d.prepare("SELECT DISTINCT user FROM audit_logs WHERE user IS NOT NULL AND user <> '' ORDER BY user").all().map((row) => row.user);
    const actions = d.prepare("SELECT DISTINCT action FROM audit_logs WHERE action IS NOT NULL AND action <> '' ORDER BY action").all().map((row) => row.action);
    logPerf(`[PERF] storage.loadAuditPage completed: ${Date.now() - startedAt}ms page=${normalized.page} pageSize=${normalized.pageSize} rows=${auditLog.length} total=${total}`);
    return {
      auditLog,
      page: normalized.page,
      pageSize: normalized.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / normalized.pageSize)),
      stats: {
        totalLogs: total,
        uniqueUsers: users.length,
        uniqueActions: actions.length,
        users,
        actions
      }
    };
  }

  function loadAuditPageAsync(options = {}) {
    return new Promise((resolve) => {
      setImmediate(() => {
        try {
          resolve(loadAuditPage(options));
        } catch (err) {
          console.error('[STORAGE] Failed to load audit page:', err.message);
          resolve({ auditLog: [], page: 0, pageSize: 10, total: 0, totalPages: 1, stats: { totalLogs: 0, uniqueUsers: 0, uniqueActions: 0, users: [], actions: [] } });
        }
      });
    });
  }

  function monthBounds(value = new Date()) {
    const selected = value instanceof Date ? new Date(value) : new Date(value || new Date());
    const safeDate = Number.isNaN(selected.getTime()) ? new Date() : selected;
    const nextDay = new Date(safeDate);
    nextDay.setDate(nextDay.getDate() + 1);
    const start = new Date(safeDate.getFullYear(), safeDate.getMonth(), 1);
    const end = new Date(safeDate.getFullYear(), safeDate.getMonth() + 1, 1);
    return {
      selectedDate: toLocalDateKey(safeDate),
      nextDate: toLocalDateKey(nextDay),
      monthStart: toLocalDateKey(start),
      nextMonthStart: toLocalDateKey(end)
    };
  }

  function loadDashboardSummary(d, bounds) {
    const day = d.prepare(`
      SELECT
        COUNT(*) AS patients,
        COALESCE(SUM(total), 0) AS revenue,
        COALESCE(SUM(discount), 0) AS discounts,
        COALESCE(SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END), 0) AS full_payments,
        COALESCE(SUM(balance), 0) AS outstanding,
        COALESCE(SUM(CASE WHEN payment_status = 'installment' AND balance > 0 THEN 1 ELSE 0 END), 0) AS outstanding_patients
      FROM orders
      WHERE julianday(date, 'localtime') >= julianday(?) AND julianday(date, 'localtime') < julianday(?)
    `).get(bounds.selectedDate, bounds.nextDate);
    const monthlyRevenue = d.prepare(`
      SELECT COALESCE(SUM(total), 0) AS value
      FROM orders
      WHERE julianday(date, 'localtime') >= julianday(?) AND julianday(date, 'localtime') < julianday(?)
    `).get(bounds.monthStart, bounds.nextMonthStart).value;
    const expenses = d.prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN julianday(date) >= julianday(?) AND julianday(date) < julianday(?) THEN amount ELSE 0 END), 0) AS daily,
        COALESCE(SUM(CASE WHEN julianday(date) >= julianday(?) AND julianday(date) < julianday(?) THEN amount ELSE 0 END), 0) AS monthly
      FROM expenses
    `).get(bounds.selectedDate, bounds.nextDate, bounds.monthStart, bounds.nextMonthStart);
    // Selected day's expense line items, bounded the same way `orders` is in
    // loadDashboardData - never the full expenses table - so the Dashboard's
    // Expense Overview panel and its detail modal can render real rows
    // without loading lifetime history into React.
    const todaysExpenseRows = tableExists(d, 'expenses')
      ? d.prepare(`
        SELECT * FROM expenses
        WHERE julianday(date) >= julianday(?) AND julianday(date) < julianday(?)
        ORDER BY date DESC, record_order DESC
      `).all(bounds.selectedDate, bounds.nextDate).map(mapExpenseRow)
      : [];
    // Selected day's five most recent audit entries ONLY - for the
    // Dashboard's Alerts & Notifications preview card. This is intentionally
    // LIMIT 5, not the full day: the initial dashboard load must not carry
    // the day's whole audit history just to render five preview rows. The
    // "View all" modal fetches the full selected-day list on demand, paged,
    // through loadDashboardAuditPage below - not through this query. Uses
    // julianday(timestamp, 'localtime') deliberately (matching orders' local-
    // day bound), unlike loadAuditPage's startDate/endDate filter on the main
    // Audit page, which compares against hardcoded UTC boundaries - that
    // pre-existing mismatch is left untouched here since it's out of this
    // change's scope, but the Dashboard's own preview must stay consistent
    // with its own selected-day orders/expenses, not with that separate
    // filter's bug.
    const todaysAuditRows = tableExists(d, 'audit_logs')
      ? d.prepare(`
        SELECT * FROM audit_logs
        WHERE julianday(timestamp, 'localtime') >= julianday(?) AND julianday(timestamp, 'localtime') < julianday(?)
        ORDER BY timestamp DESC, id DESC
        LIMIT 5
      `).all(bounds.selectedDate, bounds.nextDate).map(mapAuditRow)
      : [];
    const todaysRevenue = Number(day.revenue || 0);
    const todaysExpenses = Number(expenses.daily || 0);
    const monthlyExpenses = Number(expenses.monthly || 0);
    return {
      cards: {
        todaysRevenue,
        todaysPatients: Number(day.patients || 0),
        todaysDiscounts: Number(day.discounts || 0),
        todaysFullPayments: Number(day.full_payments || 0),
        todaysOutstanding: Number(day.outstanding || 0),
        todaysOutstandingPatients: Number(day.outstanding_patients || 0),
        todaysExpenses,
        todaysExpenseCount: todaysExpenseRows.length,
        todaysLargestExpense: todaysExpenseRows.reduce((max, row) => Math.max(max, Number(row.amount || 0)), 0),
        todaysProfit: todaysRevenue - todaysExpenses,
        monthlyExpenses,
        monthlyProfit: Number(monthlyRevenue || 0) - monthlyExpenses
      },
      expenses: todaysExpenseRows,
      auditPreview: todaysAuditRows
    };
  }

  function loadDashboardData(options = {}) {
    const startedAt = Date.now();
    ensureInitialized();
    if (!Database) {
      const legacyData = loadFromLegacyFile();
      return { ...legacyData, auditLog: [], auditPreview: [] };
    }

    const d = openDb();
    const bounds = monthBounds(options.date || new Date());
    const serviceStmt = d.prepare('SELECT * FROM order_services WHERE order_pk = ? ORDER BY line_index');
    const orders = d.prepare(`
      SELECT * FROM orders
      WHERE julianday(date, 'localtime') >= julianday(?) AND julianday(date, 'localtime') < julianday(?)
      ORDER BY date DESC, time DESC, record_order DESC
    `).all(bounds.selectedDate, bounds.nextDate).map((row) => mapOrderRow(row, serviceStmt));
    const { cards, expenses, auditPreview } = loadDashboardSummary(d, bounds);

    logPerf(`[PERF] storage.loadDashboardData completed: ${Date.now() - startedAt}ms date=${bounds.selectedDate} detailOrders=${orders.length} detailExpenses=${expenses.length} detailAudit=${auditPreview.length}`);
    return {
      orders,
      expenses,
      auditPreview,
      dashboardSummary: { cards },
      dashboardOnly: true,
      dashboardDate: bounds.selectedDate,
      dashboardMonthStart: bounds.monthStart
    };
  }

  function loadDashboardDataAsync(options = {}) {
    return new Promise((resolve) => {
      setImmediate(() => {
        try {
          resolve(loadDashboardData(options));
        } catch (err) {
          console.error('[STORAGE] Failed to load dashboard data:', err.message);
          resolve({ orders: [], expenses: [], auditPreview: [], dashboardSummary: { cards: {} }, dashboardOnly: true });
        }
      });
    });
  }

  // On-demand, selected-day-scoped, database-side paginated audit query for
  // the Dashboard's "View all" audit modal - separate from the 5-row preview
  // loadDashboardData/loadDashboardSummary return. Never loads the day's
  // full audit history into a single unbounded array; page/pageSize follow
  // loadAuditPage's existing conventions (0-indexed page, pageSize capped at
  // 100) and the date bound reuses monthBounds' local-day fields, matching
  // the preview query above rather than loadAuditPage's UTC-bound filter.
  function loadDashboardAuditPage(options = {}) {
    const startedAt = Date.now();
    ensureInitialized();
    const page = Math.max(0, Number(options.page) || 0);
    const pageSize = Math.min(100, Math.max(1, Number(options.pageSize) || 50));
    if (!Database) return { auditLog: [], page, pageSize, total: 0, totalPages: 1 };

    const d = openDb();
    if (!tableExists(d, 'audit_logs')) return { auditLog: [], page, pageSize, total: 0, totalPages: 1 };
    const bounds = monthBounds(options.date || new Date());

    const total = Number(d.prepare(`
      SELECT COUNT(*) AS count FROM audit_logs
      WHERE julianday(timestamp, 'localtime') >= julianday(?) AND julianday(timestamp, 'localtime') < julianday(?)
    `).get(bounds.selectedDate, bounds.nextDate).count || 0);
    const offset = page * pageSize;
    const auditLog = d.prepare(`
      SELECT * FROM audit_logs
      WHERE julianday(timestamp, 'localtime') >= julianday(?) AND julianday(timestamp, 'localtime') < julianday(?)
      ORDER BY timestamp DESC, id DESC
      LIMIT ? OFFSET ?
    `).all(bounds.selectedDate, bounds.nextDate, pageSize, offset).map(mapAuditRow);

    logPerf(`[PERF] storage.loadDashboardAuditPage completed: ${Date.now() - startedAt}ms date=${bounds.selectedDate} page=${page} pageSize=${pageSize} rows=${auditLog.length} total=${total}`);
    return {
      auditLog,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    };
  }

  function loadDashboardAuditPageAsync(options = {}) {
    return new Promise((resolve) => {
      setImmediate(() => {
        try {
          resolve(loadDashboardAuditPage(options));
        } catch (err) {
          console.error('[STORAGE] Failed to load dashboard audit page:', err.message);
          resolve({ auditLog: [], page: 0, pageSize: 50, total: 0, totalPages: 1 });
        }
      });
    });
  }

  function normalizePatientSearchOptions(query, options = {}) {
    return {
      query: String(query || '').trim(),
      limit: Math.min(25, Math.max(1, Number(options.limit) || 10))
    };
  }

  function escapeLikeValue(value) {
    return String(value || '').replace(/[\\%_]/g, (match) => `\\${match}`);
  }

  function mapPatientSearchRow(row) {
    return {
      id: row.id || row.patient_id || row.pid || row.patient_name,
      patientSyncId: row.patient_id || row.patient_id_fallback || null,
      patientName: row.patient_name || '',
      pid: row.pid || '',
      contact: row.patient_contact || row.contact || '',
      phone: row.patient_contact || row.contact || '',
      services: [],
      total: Number(row.total || 0),
      status: row.status || '',
      referredBy: row.referred_by || '',
      date: row.date || '',
      time: row.time || '',
      staffName: row.staff_name || '',
      paymentMethod: row.payment_method || '',
      paymentStatus: row.payment_status || '',
      amountPaid: Number(row.amount_paid || 0),
      balance: Number(row.balance || 0)
    };
  }

  function searchPatients(query, options = {}) {
    const normalized = normalizePatientSearchOptions(query, options);
    if (normalized.query.length < 2) return [];
    ensureInitialized();
    if (!Database) {
      const legacyData = loadFromLegacyFile();
      const value = normalized.query.toLowerCase();
      return (Array.isArray(legacyData.orders) ? legacyData.orders : [])
        .filter((order) => [order.patientName, order.pid, order.contact, order.phone, order.id].some((field) => String(field || '').toLowerCase().includes(value)))
        .slice(0, normalized.limit);
    }

    const d = openDb();
    const prefix = `${escapeLikeValue(normalized.query)}%`;
    const contains = `%${escapeLikeValue(normalized.query)}%`;
    const seen = new Set();
    const results = [];

    function addOrderRows(column, pattern, remainingLimit) {
      if (remainingLimit <= 0) return;
      const allowedColumns = new Set(['pid', 'patient_name', 'id']);
      if (!allowedColumns.has(column)) return;
      const rows = d.prepare(`
        SELECT o.*
        FROM orders o
        WHERE o.${column} LIKE ? ESCAPE '\\'
        ORDER BY o.date DESC, o.time DESC, o.record_order DESC
        LIMIT ?
      `).all(pattern, remainingLimit * 2);
      rows.forEach((row) => {
        const orderKey = String(row.id || row.uuid || '');
        const patientKey = String(row.patient_id || row.pid || row.patient_name || '');
        if ((!orderKey && !patientKey) || seen.has(`order:${orderKey}`) || seen.has(`patient:${patientKey}`) || results.length >= normalized.limit) return;
        if (orderKey) seen.add(`order:${orderKey}`);
        if (patientKey) seen.add(`patient:${patientKey}`);
        results.push(mapPatientSearchRow(row));
      });
    }

    function addPatientRows(column, pattern, remainingLimit) {
      if (remainingLimit <= 0) return;
      const allowedColumns = new Set(['pid', 'patient_name', 'contact']);
      if (!allowedColumns.has(column)) return;
      const rows = d.prepare(`
        SELECT p.id AS patient_id_fallback, p.pid, p.patient_name, p.contact, p.last_seen_at
        FROM patients p
        WHERE p.${column} LIKE ? ESCAPE '\\'
        ORDER BY p.last_seen_at DESC, p.patient_name ASC
        LIMIT ?
      `).all(pattern, remainingLimit * 2);
      rows.forEach((row) => {
        const key = String(row.patient_id_fallback || row.pid || row.patient_name || '');
        if (!key || seen.has(`patient:${key}`) || results.length >= normalized.limit) return;
        seen.add(`patient:${key}`);
        results.push(mapPatientSearchRow(row));
      });
    }

    // Execute narrow, indexed priority searches instead of one broad OR/join
    // query. This keeps PID/name/contact ranking while avoiding a full join scan.
    addPatientRows('pid', prefix, normalized.limit);
    if (results.length < normalized.limit) addOrderRows('pid', prefix, normalized.limit - results.length);
    if (results.length < normalized.limit) addPatientRows('patient_name', prefix, normalized.limit - results.length);
    if (results.length < normalized.limit) addOrderRows('patient_name', prefix, normalized.limit - results.length);
    if (results.length < normalized.limit) addPatientRows('contact', prefix, normalized.limit - results.length);
    if (results.length < normalized.limit) addOrderRows('id', prefix, normalized.limit - results.length);
    if (results.length < normalized.limit) addPatientRows('patient_name', contains, normalized.limit - results.length);
    if (results.length < normalized.limit) addOrderRows('patient_name', contains, normalized.limit - results.length);
    if (results.length < normalized.limit) addPatientRows('contact', contains, normalized.limit - results.length);
    if (results.length < normalized.limit) addPatientRows('pid', contains, normalized.limit - results.length);
    if (results.length < normalized.limit) addOrderRows('pid', contains, normalized.limit - results.length);
    if (results.length < normalized.limit) addOrderRows('id', contains, normalized.limit - results.length);
    return results.slice(0, normalized.limit);
  }

  function searchPatientsAsync(query, options = {}) {
    return new Promise((resolve) => {
      setImmediate(() => {
        try {
          resolve(searchPatients(query, options));
        } catch (err) {
          console.error('[STORAGE] Failed to search patients:', err.message);
          resolve([]);
        }
      });
    });
  }

  // Targeted patient-detail lookup used only after the user selects one
  // autocomplete result. Autocomplete stays lightweight (searchPatients);
  // this returns the full relational visit history for exactly one patient,
  // never the global orders collection. Identity precedence mirrors the
  // existing patientKey()/createBilling patient-match rule used elsewhere:
  // prefer the relational patient_id, then the legacy pid, then name, so a
  // historical order missing the newer patient_id column is not dropped.
  function loadPatientHistory(identity = {}, options = {}) {
    const startedAt = Date.now();
    ensureInitialized();
    const patientId = textOrNull(identity.patientSyncId || identity.id);
    const pid = textOrNull(identity.pid);
    const patientName = textOrNull(identity.patientName);
    if (!Database) {
      const legacyData = loadFromLegacyFile();
      const visits = (Array.isArray(legacyData.orders) ? legacyData.orders : [])
        .filter((order) => {
          if (patientId && String(order.patientSyncId || '') === patientId) return true;
          if (pid && String(order.pid || '') === pid) return true;
          if (!patientId && !pid && patientName && String(order.patientName || '') === patientName) return true;
          return false;
        })
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))
          || String(b.time || '').localeCompare(String(a.time || '')));
      const patient = visits[0]
        ? { id: visits[0].patientSyncId || null, pid: visits[0].pid, patientName: visits[0].patientName, contact: visits[0].contact || visits[0].phone || null }
        : (patientName ? { id: patientId, pid: pid || '', patientName, contact: null } : null);
      return { patient, visits, visitCount: visits.length };
    }

    const d = openDb();
    const serviceStmt = d.prepare('SELECT * FROM order_services WHERE order_pk = ? ORDER BY line_index');
    const clauses = [];
    const params = [];
    if (patientId) { clauses.push('patient_id = ?'); params.push(patientId); }
    if (pid) { clauses.push('pid = ?'); params.push(pid); }
    if (!clauses.length && patientName) { clauses.push('patient_name = ?'); params.push(patientName); }
    if (!clauses.length) return { patient: null, visits: [], visitCount: 0 };

    const whereSql = `WHERE ${clauses.join(' OR ')}`;
    const limit = Math.max(1, Math.min(Number(options.limit) || 25, 100));
    const rows = d.prepare(`SELECT * FROM orders ${whereSql} ORDER BY date DESC, time DESC, record_order DESC LIMIT ?`).all(...params, limit);
    const visits = rows.map((row) => mapOrderRow(row, serviceStmt));
    const totalCount = Number(d.prepare(`SELECT COUNT(*) AS count FROM orders ${whereSql}`).get(...params).count || 0);

    let patientRow = patientId ? d.prepare('SELECT * FROM patients WHERE id = ?').get(patientId) : null;
    if (!patientRow && pid) patientRow = d.prepare('SELECT * FROM patients WHERE pid = ? ORDER BY last_seen_at DESC LIMIT 1').get(pid);
    const patient = patientRow
      ? { id: patientRow.id, pid: patientRow.pid, patientName: patientRow.patient_name, contact: patientRow.contact }
      : (visits[0]
        ? { id: patientId, pid: visits[0].pid, patientName: visits[0].patientName, contact: null }
        : (patientName ? { id: patientId, pid: pid || '', patientName, contact: null } : null));

    logPerf(`[PERF] storage.loadPatientHistory completed: ${Date.now() - startedAt}ms visits=${visits.length} totalCount=${totalCount}`);
    return { patient, visits, visitCount: totalCount };
  }

  function loadPatientHistoryAsync(identity = {}, options = {}) {
    return new Promise((resolve) => {
      setImmediate(() => {
        try {
          resolve(loadPatientHistory(identity, options));
        } catch (err) {
          console.error('[STORAGE] Failed to load patient history:', err.message);
          resolve({ patient: null, visits: [], visitCount: 0 });
        }
      });
    });
  }

  function normalizeInventorySearchOptions(query, options = {}) {
    return {
      query: String(query || '').trim(),
      limit: Math.min(25, Math.max(1, Number(options.limit) || 20))
    };
  }

  function searchInventory(query, options = {}) {
    const normalized = normalizeInventorySearchOptions(query, options);
    if (normalized.query.length < 1) return [];
    ensureInitialized();
    if (!Database) {
      const value = normalized.query.toLowerCase();
      return (loadFromLegacyFile().inventory || [])
        .filter((item) => [item.name, item.category].some((field) => String(field || '').toLowerCase().includes(value)))
        .slice(0, normalized.limit)
        .map((item) => ({ id: item.id, syncId: item.syncId, name: item.name, category: item.category, price: Number(item.price || 0) }));
    }

    const d = openDb();
    const escaped = escapeLikeValue(normalized.query);
    const prefix = `${escaped}%`;
    const contains = `%${escaped}%`;
    const rows = d.prepare(`
      SELECT id, uuid, name, category, price
      FROM inventory
      WHERE name LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\'
      ORDER BY
        CASE
          WHEN lower(name) = lower(?) THEN 0
          WHEN lower(name) LIKE lower(?) ESCAPE '\\' THEN 1
          WHEN lower(category) = lower(?) THEN 2
          WHEN lower(category) LIKE lower(?) ESCAPE '\\' THEN 3
          ELSE 4
        END,
        name COLLATE NOCASE ASC,
        record_order ASC
      LIMIT ?
    `).all(contains, contains, normalized.query, prefix, normalized.query, prefix, normalized.limit);
    const results = rows.map((row) => ({
      id: row.id,
      syncId: row.uuid,
      name: row.name,
      category: row.category,
      price: Number(row.price || 0)
    }));
    return results;
  }

  function searchInventoryAsync(query, options = {}) {
    return new Promise((resolve) => {
      setImmediate(() => {
        try {
          resolve(searchInventory(query, options));
        } catch (err) {
          console.error('[STORAGE] Failed to search inventory:', err.message);
          resolve([]);
        }
      });
    });
  }

  function normalizeRecordsPageOptions(options = {}) {
    const page = Math.max(0, Number(options.page) || 0);
    const pageSize = Math.min(200, Math.max(1, Number(options.pageSize) || 50));
    const filters = options.filters && typeof options.filters === 'object' ? options.filters : {};
    return {
      page,
      pageSize,
      recordsViewDate: String(options.recordsViewDate || options.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
      appDate: String(options.appDate || new Date().toISOString().slice(0, 10)).slice(0, 10),
      filters: {
        filterType: String(filters.filterType || 'all'),
        date: String(filters.date || '').slice(0, 10),
        month: String(filters.month || ''),
        year: String(filters.year || ''),
        paymentStatus: String(filters.paymentStatus || 'all'),
        searchQuery: String(filters.searchQuery || '').trim(),
        searchAllRecords: Boolean(filters.searchAllRecords)
      }
    };
  }

  function buildRecordsWhere(options = {}) {
    const clauses = [];
    const params = [];
    const filters = options.filters || {};
    if (filters.filterType === 'date' && filters.date) {
      clauses.push('substr(date, 1, 10) = ?');
      params.push(filters.date);
    } else if (filters.filterType === 'month' && filters.month) {
      clauses.push('substr(date, 1, 7) = ?');
      params.push(filters.month);
    } else if (filters.filterType === 'year' && filters.year) {
      clauses.push('substr(date, 1, 4) = ?');
      params.push(filters.year);
    } else if (!filters.searchAllRecords) {
      clauses.push('substr(date, 1, 10) = ?');
      params.push(options.recordsViewDate);
    }

    if (filters.paymentStatus && filters.paymentStatus !== 'all') {
      if (filters.paymentStatus === 'paid') clauses.push("(status = 'PAID' OR payment_status = 'full')");
      else if (filters.paymentStatus === 'pending') clauses.push("status = 'PENDING'");
      else if (filters.paymentStatus === 'installment') clauses.push("payment_status = 'installment'");
    }

    if (filters.searchQuery) {
      const value = `%${filters.searchQuery.replace(/[%_]/g, (match) => `\\${match}`)}%`;
      clauses.push("(patient_name LIKE ? ESCAPE '\\' OR pid LIKE ? ESCAPE '\\' OR referred_by LIKE ? ESCAPE '\\' OR referred_hospital LIKE ? ESCAPE '\\' OR staff_name LIKE ? ESCAPE '\\' OR date LIKE ? ESCAPE '\\')");
      params.push(value, value, value, value, value, value);
    }

    return {
      whereSql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
      params
    };
  }

  function recordsSummary(d, appDateString) {
    const appDate = new Date(`${appDateString}T00:00:00.000Z`);
    const safeDate = Number.isNaN(appDate.getTime()) ? new Date() : appDate;
    const today = safeDate.toISOString().slice(0, 10);
    const month = today.slice(0, 7);
    const year = today.slice(0, 4);
    const row = d.prepare(`
      SELECT
        COUNT(*) AS totalRecords,
        SUM(CASE WHEN substr(date, 1, 10) = ? THEN 1 ELSE 0 END) AS todaysRecords,
        SUM(CASE WHEN substr(date, 1, 7) = ? THEN 1 ELSE 0 END) AS monthlyRecords,
        SUM(CASE WHEN substr(date, 1, 4) = ? THEN 1 ELSE 0 END) AS yearlyRecords,
        COALESCE(SUM(total), 0) AS totalRecordsValue,
        COALESCE(SUM(CASE WHEN substr(date, 1, 7) = ? THEN total ELSE 0 END), 0) AS monthlyRecordsValue,
        COALESCE(SUM(CASE WHEN substr(date, 1, 4) = ? THEN total ELSE 0 END), 0) AS yearlyRecordsValue
      FROM orders
    `).get(today, month, year, month, year);
    return {
      totalRecords: Number(row.totalRecords || 0),
      todaysRecords: Number(row.todaysRecords || 0),
      monthlyRecords: Number(row.monthlyRecords || 0),
      yearlyRecords: Number(row.yearlyRecords || 0),
      totalRecordsValue: Number(row.totalRecordsValue || 0),
      monthlyRecordsValue: Number(row.monthlyRecordsValue || 0),
      yearlyRecordsValue: Number(row.yearlyRecordsValue || 0)
    };
  }

  function loadRecordsPage(options = {}) {
    const startedAt = Date.now();
    const normalized = normalizeRecordsPageOptions(options);
    ensureInitialized();
    if (!Database) {
      const legacyData = loadFromLegacyFile();
      const allOrders = Array.isArray(legacyData.orders) ? legacyData.orders : [];
      const offset = normalized.page * normalized.pageSize;
      return {
        users: legacyData.users || [],
        prList: legacyData.prList || [],
        inventory: legacyData.inventory || [],
        drafts: [],
        orders: allOrders.slice(offset, offset + normalized.pageSize),
        auditLog: [],
        companyProfile: legacyData.companyProfile || {},
        recordsPage: true,
        page: normalized.page,
        pageSize: normalized.pageSize,
        total: allOrders.length,
        totalPages: Math.max(1, Math.ceil(allOrders.length / normalized.pageSize))
      };
    }

    const d = openDb();
    const { whereSql, params } = buildRecordsWhere(normalized);
    const total = Number(d.prepare(`SELECT COUNT(*) AS count FROM orders ${whereSql}`).get(...params).count || 0);
    const offset = normalized.page * normalized.pageSize;
    const serviceStmt = d.prepare('SELECT * FROM order_services WHERE order_pk = ? ORDER BY line_index');
    const orders = d.prepare(`SELECT * FROM orders ${whereSql} ORDER BY date DESC, time DESC, record_order DESC LIMIT ? OFFSET ?`)
      .all(...params, normalized.pageSize, offset)
      .map((row) => mapOrderRow(row, serviceStmt));
    const users = d.prepare('SELECT * FROM users ORDER BY record_order').all().map(mapUserRow);
    const profile = d.prepare('SELECT * FROM company_profile WHERE id = 1').get();
    logPerf(`[PERF] storage.loadRecordsPage completed: ${Date.now() - startedAt}ms page=${normalized.page} pageSize=${normalized.pageSize} rows=${orders.length} total=${total}`);
    return {
      users,
      prList: [],
      // Record services carry their own name/category/price, so receipt
      // rendering does not require the complete inventory collection.
      inventory: [],
      drafts: [],
      orders,
      auditLog: [],
      companyProfile: mapCompanyProfileRow(profile, { includeLogo: false }) || {},
      recordsPage: true,
      page: normalized.page,
      pageSize: normalized.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / normalized.pageSize)),
      summary: recordsSummary(d, normalized.appDate)
    };
  }

  function loadRecordsPageAsync(options = {}) {
    return new Promise((resolve) => {
      setImmediate(() => {
        try {
          resolve(loadRecordsPage(options));
        } catch (err) {
          console.error('[STORAGE] Failed to load records page:', err.message);
          resolve({ users: [], prList: [], inventory: [], drafts: [], orders: [], auditLog: [], companyProfile: {}, recordsPage: true, page: 0, pageSize: 50, total: 0, totalPages: 1 });
        }
      });
    });
  }

  function loadAnalysisData(options = {}) {
    const startedAt = Date.now();
    ensureInitialized();
    if (!Database) {
      const legacyData = loadFromLegacyFile();
      return { ...legacyData, auditLog: [], drafts: [] };
    }

    const d = openDb();
    const prList = d.prepare('SELECT * FROM pr_contacts ORDER BY record_order').all().map((row) => {
      const item = {
        id: row.id,
        syncId: row.uuid,
        branchId: row.branch_id,
        syncStatus: row.sync_status,
        name: row.name,
        phone: row.phone
      };
      if (row.hospital_present) item.hospital = row.hospital;
      return item;
    });
    const appDate = routeDateKey(options.appDate);
    const startDate = String(options.range && options.range.start || '').slice(0, 10);
    const endDate = String(options.range && options.range.end || '').slice(0, 10);
    const dateWhere = [];
    const dateParams = [];
    if (startDate) { dateWhere.push('substr(o.date, 1, 10) >= ?'); dateParams.push(startDate); }
    if (endDate) { dateWhere.push('substr(o.date, 1, 10) <= ?'); dateParams.push(endDate); }
    const rangeWhereSql = dateWhere.length ? `WHERE ${dateWhere.join(' AND ')}` : '';
    const appDateObject = new Date(`${appDate}T00:00:00`);
    const weekStart = new Date(appDateObject);
    weekStart.setDate(appDateObject.getDate() - appDateObject.getDay());
    const weekStartKey = routeDateKey(weekStart);
    const month = appDate.slice(0, 7);
    const year = appDate.slice(0, 4);
    const filteredStats = d.prepare(`
      SELECT COALESCE(SUM(o.total), 0) AS totalRevenue, COUNT(*) AS orderCount,
        COALESCE(SUM(CASE WHEN o.discount_present = 1 THEN o.discount ELSE 0 END), 0) AS totalDiscounts
      FROM orders o ${rangeWhereSql}
    `).get(...dateParams);
    const orderStats = d.prepare(`
      SELECT COALESCE(SUM(CASE WHEN status = 'PAID' THEN total ELSE 0 END), 0) AS totalRevenue,
        COALESCE(SUM(CASE WHEN status = 'PENDING' THEN total ELSE 0 END), 0) AS pendingBalance,
        COUNT(*) AS totalOrders,
        COALESCE(SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END), 0) AS paidOrders
      FROM orders
    `).get();
    const revenue = d.prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN substr(date, 1, 10) = ? THEN total ELSE 0 END), 0) AS daily,
        COALESCE(SUM(CASE WHEN substr(date, 1, 10) >= ? AND substr(date, 1, 10) <= ? THEN total ELSE 0 END), 0) AS weekly,
        COALESCE(SUM(CASE WHEN substr(date, 1, 7) = ? THEN total ELSE 0 END), 0) AS monthly,
        COALESCE(SUM(CASE WHEN substr(date, 1, 4) = ? THEN total ELSE 0 END), 0) AS yearly
      FROM orders
    `).get(appDate, weekStartKey, appDate, month, year);
    const payment = d.prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN payment_status = 'full' THEN 1 ELSE 0 END), 0) AS fullPaymentRecords,
        COALESCE(SUM(CASE WHEN payment_status = 'installment' THEN 1 ELSE 0 END), 0) AS installmentRecords,
        COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN amount_paid WHEN payment_method = 'split' AND split_payments_present = 1 AND json_valid(split_payments_json) THEN COALESCE(json_extract(split_payments_json, '$.cash'), 0) ELSE 0 END), 0) AS cash,
        COALESCE(SUM(CASE WHEN payment_method = 'pos' THEN amount_paid WHEN payment_method = 'split' AND split_payments_present = 1 AND json_valid(split_payments_json) THEN COALESCE(json_extract(split_payments_json, '$.pos'), 0) ELSE 0 END), 0) AS pos,
        COALESCE(SUM(CASE WHEN payment_method = 'transfer' THEN amount_paid WHEN payment_method = 'split' AND split_payments_present = 1 AND json_valid(split_payments_json) THEN COALESCE(json_extract(split_payments_json, '$.transfer'), 0) ELSE 0 END), 0) AS transfer,
        COALESCE(SUM(CASE WHEN payment_method = 'split' AND split_payments_present = 1 AND json_valid(split_payments_json) THEN COALESCE(json_extract(split_payments_json, '$.cash'), 0) + COALESCE(json_extract(split_payments_json, '$.pos'), 0) + COALESCE(json_extract(split_payments_json, '$.transfer'), 0) WHEN payment_method = 'split' THEN amount_paid ELSE 0 END), 0) AS split,
        COALESCE(SUM(amount_paid), 0) AS totalPaid,
        COALESCE(SUM(total - amount_paid), 0) AS totalPending
      FROM orders
    `).get();
    const outstandingTotals = d.prepare(`
      SELECT COALESCE(SUM(balance), 0) AS totalOutstanding, COUNT(*) AS outstandingPatientCount
      FROM orders WHERE (payment_status = 'installment' OR status = 'PENDING') AND balance > 0
    `).get();
    const outstandingPatients = d.prepare(`
      SELECT patient_name AS patientName, pid, balance, total, substr(date, 1, 10) AS date
      FROM orders WHERE (payment_status = 'installment' OR status = 'PENDING') AND balance > 0
      ORDER BY date DESC, time DESC, record_order DESC LIMIT 10
    `).all().map((row) => ({ ...row, balance: Number(row.balance || 0), total: Number(row.total || 0) }));
    const installmentCount = Number(d.prepare("SELECT COUNT(*) AS count FROM orders WHERE payment_status = 'installment'").get().count || 0);
    const serviceRows = d.prepare(`
      SELECT s.name, s.category, COUNT(*) AS count, COALESCE(SUM(s.price), 0) AS revenue
      FROM order_services s INNER JOIN orders o ON o.order_pk = s.order_pk ${rangeWhereSql}
      GROUP BY s.name, s.category ORDER BY count DESC, s.name ASC
    `).all(...dateParams).map((row) => ({ ...row, count: Number(row.count || 0), revenue: Number(row.revenue || 0) }));
    const categoryRows = d.prepare(`
      SELECT s.category, COUNT(*) AS count, COALESCE(SUM(s.price), 0) AS revenue
      FROM order_services s INNER JOIN orders o ON o.order_pk = s.order_pk ${rangeWhereSql}
      GROUP BY s.category ORDER BY revenue DESC, s.category ASC
    `).all(...dateParams).map((row) => ({ ...row, count: Number(row.count || 0), revenue: Number(row.revenue || 0) }));
    const reportFilterWhere = [];
    const reportFilterParams = [];
    const addReportFilters = (filters = {}) => {
      const clauses = [];
      const params = [];
      if (filters.month && filters.month !== 'all' && filters.year && filters.year !== 'all') { clauses.push('substr(o.date, 1, 7) = ?'); params.push(`${String(filters.year)}-${String(filters.month).padStart(2, '0')}`); }
      else if (filters.month && filters.month !== 'all') { clauses.push('substr(o.date, 6, 2) = ?'); params.push(String(filters.month).padStart(2, '0')); }
      else if (filters.year && filters.year !== 'all') { clauses.push('substr(o.date, 1, 4) = ?'); params.push(String(filters.year)); }
      return { whereSql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
    };
    const prFilters = addReportFilters(options.prFilters || {});
    const hospitalFilters = addReportFilters(options.hospitalFilters || {});
    const referralRowsFor = (filters) => d.prepare(`
      SELECT o.referred_by AS name, COALESCE(NULLIF(o.referred_hospital, ''), 'Unassigned') AS hospital,
        COUNT(*) AS patients, COALESCE(SUM(o.total), 0) AS revenue,
        COALESCE(SUM(CASE WHEN service_totals.total_price IS NULL OR service_totals.total_price = 0 THEN o.total ELSE service_totals.total_price END) * 0.10, 0) AS commission
      FROM orders o LEFT JOIN (
        SELECT order_pk, SUM(price) AS total_price FROM order_services GROUP BY order_pk
      ) service_totals ON service_totals.order_pk = o.order_pk
      ${filters.whereSql} GROUP BY o.referred_by, hospital ORDER BY revenue DESC, name ASC
    `).all(...filters.params).map((row) => ({ ...row, patients: Number(row.patients || 0), revenue: Number(row.revenue || 0), commission: Number(row.commission || 0) }));
    const referralRange = referralRowsFor({ whereSql: rangeWhereSql, params: dateParams });
    const prReportRows = referralRowsFor(prFilters);
    const hospitalReportRows = referralRowsFor(hospitalFilters);
    const addZeroPrRows = (rows) => {
      const byName = new Map();
      rows.forEach((row) => {
        const key = row.name || 'Unknown';
        const entry = byName.get(key) || { name: key, hospital: row.hospital || 'Unassigned', patients: 0, revenue: 0, commission: 0 };
        entry.patients += Number(row.patients || 0);
        entry.revenue += Number(row.revenue || 0);
        entry.commission += Number(row.commission || 0);
        byName.set(key, entry);
      });
      (prList || []).forEach((pr) => {
        if (!byName.has(pr.name)) byName.set(pr.name, { name: pr.name, hospital: pr.hospital || 'Unassigned', patients: 0, revenue: 0, commission: 0 });
      });
      const values = Array.from(byName.values());
      const totalRevenue = values.reduce((sum, row) => sum + Number(row.revenue || 0), 0);
      return values.map((row) => ({ ...row, companyRevenue: Number(row.revenue || 0) - Number(row.commission || 0), percentage: totalRevenue > 0 ? Number(row.revenue || 0) / totalRevenue * 100 : 0 })).sort((a, b) => b.revenue - a.revenue || String(a.name).localeCompare(String(b.name)));
    };
    const asHospitalRows = (rows) => {
      const byHospital = new Map();
      rows.forEach((row) => {
        const key = row.hospital || 'Unassigned';
        const entry = byHospital.get(key) || { hospital: key, patients: 0, revenue: 0 };
        entry.patients += Number(row.patients || 0); entry.revenue += Number(row.revenue || 0); byHospital.set(key, entry);
      });
      const values = Array.from(byHospital.values()); const totalRevenue = values.reduce((sum, row) => sum + row.revenue, 0);
      return values.map((row) => ({ ...row, averageRevenue: row.patients ? row.revenue / row.patients : 0, percentage: totalRevenue ? row.revenue / totalRevenue * 100 : 0 })).sort((a, b) => b.revenue - a.revenue || a.hospital.localeCompare(b.hospital));
    };
    const staff = d.prepare(`
      SELECT o.staff_name AS staffName, COUNT(*) AS orders, COALESCE(SUM(o.total), 0) AS revenue, COALESCE(SUM(service_counts.count), 0) AS testCount
      FROM orders o LEFT JOIN (SELECT order_pk, COUNT(*) AS count FROM order_services GROUP BY order_pk) service_counts ON service_counts.order_pk = o.order_pk
      GROUP BY o.staff_name ORDER BY revenue DESC, staffName ASC
    `).all().map((row) => ({ ...row, orders: Number(row.orders || 0), revenue: Number(row.revenue || 0), testCount: Number(row.testCount || 0) }));
    const trendRows = (period, limit) => d.prepare(`SELECT period, COALESCE(SUM(total), 0) AS revenue FROM (SELECT substr(date, 1, ${period}) AS period, total FROM orders) WHERE period <> '' GROUP BY period ORDER BY period DESC LIMIT ?`).all(limit).reverse().map((row) => ({ [period === 10 ? 'date' : period === 7 ? 'month' : 'year']: row.period, revenue: Number(row.revenue || 0) }));
    const trendCounts = d.prepare(`SELECT COUNT(DISTINCT substr(date, 1, 10)) AS daily, COUNT(DISTINCT substr(date, 1, 7)) AS monthly, COUNT(DISTINCT substr(date, 1, 4)) AS yearly FROM orders`).get();
    const expenseSummary = d.prepare(`
      SELECT COALESCE(SUM(CASE WHEN substr(date, 1, 10) = ? THEN amount ELSE 0 END), 0) AS today,
        COALESCE(SUM(CASE WHEN substr(date, 1, 10) >= ? AND substr(date, 1, 10) <= ? THEN amount ELSE 0 END), 0) AS weekly,
        COALESCE(SUM(CASE WHEN substr(date, 1, 7) = ? THEN amount ELSE 0 END), 0) AS monthly,
        COALESCE(SUM(CASE WHEN substr(date, 1, 4) = ? THEN amount ELSE 0 END), 0) AS yearly
      FROM expenses
    `).get(appDate, weekStartKey, appDate, month, year);
    const expenseCategories = d.prepare(`SELECT category AS label, COALESCE(SUM(amount), 0) AS value FROM expenses GROUP BY category ORDER BY value DESC, label ASC LIMIT 8`).all().map((row) => ({ ...row, value: Number(row.value || 0) }));
    const expenseDaily = d.prepare(`SELECT substr(date, 1, 10) AS label, COALESCE(SUM(amount), 0) AS value FROM expenses GROUP BY label ORDER BY label DESC LIMIT 10`).all().reverse().map((row) => ({ ...row, value: Number(row.value || 0) }));
    const expenseMonthly = d.prepare(`SELECT substr(date, 1, 7) AS label, COALESCE(SUM(amount), 0) AS value FROM expenses GROUP BY label ORDER BY label DESC LIMIT 10`).all().reverse().map((row) => ({ ...row, value: Number(row.value || 0) }));
    const years = d.prepare(`SELECT DISTINCT substr(date, 1, 4) AS year FROM orders WHERE substr(date, 1, 4) <> '' ORDER BY year DESC`).all().map((row) => row.year);
    const profile = d.prepare('SELECT * FROM company_profile WHERE id = 1').get();
    const profileData = mapCompanyProfileRow(profile) || {};
    delete profileData.logo;
    const analytics = {
      filteredStats: { totalRevenue: Number(filteredStats.totalRevenue || 0), orderCount: Number(filteredStats.orderCount || 0), totalDiscounts: Number(filteredStats.totalDiscounts || 0) },
      orderStats: Object.fromEntries(Object.entries(orderStats).map(([key, value]) => [key, Number(value || 0)])),
      revenue: Object.fromEntries(Object.entries(revenue).map(([key, value]) => [key, Number(value || 0)])),
      payment: { fullPaymentRecords: Number(payment.fullPaymentRecords || 0), installmentRecords: Number(payment.installmentRecords || 0), methodTotals: { cash: Number(payment.cash || 0), pos: Number(payment.pos || 0), transfer: Number(payment.transfer || 0), split: Number(payment.split || 0) }, totalPaid: Number(payment.totalPaid || 0), totalPending: Number(payment.totalPending || 0) },
      outstanding: { totalOutstanding: Number(outstandingTotals.totalOutstanding || 0), outstandingPatientCount: Number(outstandingTotals.outstandingPatientCount || 0), installmentCount, patients: outstandingPatients },
      service: { totalVolume: serviceRows.reduce((sum, row) => sum + row.count, 0), topTests: serviceRows, categoryTotals: categoryRows },
      referrals: { prTotals: addZeroPrRows(referralRange), hospitalTotals: asHospitalRows(referralRange) },
      prReportRows: addZeroPrRows(prReportRows),
      hospitalReportRows: asHospitalRows(hospitalReportRows),
      reportYears: Array.from(new Set([year, ...years])).sort((a, b) => Number(b) - Number(a)),
      staff,
      trends: { daily: trendRows(10, 12), monthly: trendRows(7, 12), yearly: trendRows(4, 8), dailyCount: Number(trendCounts.daily || 0), monthlyCount: Number(trendCounts.monthly || 0), yearlyCount: Number(trendCounts.yearly || 0) },
      expense: { summary: Object.fromEntries(Object.entries(expenseSummary).map(([key, value]) => [key, Number(value || 0)])), profit: { revenue: Number(revenue.monthly || 0), expenses: Number(expenseSummary.monthly || 0), outstanding: Number(outstandingTotals.totalOutstanding || 0), netProfit: Number(revenue.monthly || 0) - Number(expenseSummary.monthly || 0) }, categoryRows: expenseCategories, dailyRows: expenseDaily, monthlyRows: expenseMonthly }
    };
    logPerf(`[PERF] storage.loadAnalysisData completed: ${Date.now() - startedAt}ms range=${startDate || 'all'}..${endDate || 'all'} prList=${prList.length} serviceRows=${serviceRows.length}`);
    return {
      users: [],
      prList,
      inventory: [],
      drafts: [],
      orders: [],
      expenses: [],
      auditLog: [],
      companyProfile: profileData,
      analytics,
      analysisOnly: true
    };
  }

  function loadAnalysisDataAsync(options = {}) {
    return new Promise((resolve) => {
      setImmediate(() => {
        try {
          resolve(loadAnalysisData(options));
        } catch (err) {
          console.error('[STORAGE] Failed to load analysis data:', err.message);
          resolve({ users: [], prList: [], inventory: [], drafts: [], orders: [], expenses: [], auditLog: [], companyProfile: {}, analysisOnly: true });
        }
      });
    });
  }

  function loadClinicalServicesData() {
    ensureInitialized();
    if (!Database) {
      const legacyData = loadFromLegacyFile();
      const clinical = legacyData.clinicalServices || {};
      return {
        specialists: Array.isArray(clinical.specialists) ? clinical.specialists : [],
        deletedSpecialistIds: Array.isArray(clinical.deletedSpecialistIds) ? clinical.deletedSpecialistIds : [],
        deletedRecordIds: Array.isArray(clinical.deletedRecordIds) ? clinical.deletedRecordIds : [],
        records: Array.isArray(clinical.records) ? clinical.records : [],
        drafts: Array.isArray(clinical.drafts) ? clinical.drafts : [],
        auditLog: Array.isArray(clinical.auditLog) ? clinical.auditLog : [],
        companyProfile: legacyData.companyProfile || {},
        moduleData: true,
        moduleName: 'clinical-services',
        moduleKeys: ['clinicalServices', 'companyProfile']
      };
    }

    const d = openDb();
    const profile = d.prepare('SELECT * FROM company_profile WHERE id = 1').get();
    const deletedSetting = d.prepare("SELECT value_json FROM clinical_settings WHERE key = ?").get('deletedSpecialistIds');
    const deletedRecordSetting = d.prepare("SELECT value_json FROM clinical_settings WHERE key = ?").get('deletedRecordIds');
    const auditSetting = d.prepare("SELECT value_json FROM clinical_settings WHERE key = ?").get('auditLog');
    const deletedSpecialistIds = parseJsonValue(deletedSetting && deletedSetting.value_json, []);
    const deletedRecordIds = parseJsonValue(deletedRecordSetting && deletedRecordSetting.value_json, []);
    const auditLog = parseJsonValue(auditSetting && auditSetting.value_json, []);
    const specialists = d.prepare('SELECT * FROM clinical_specialists ORDER BY record_order').all().map((row) => ({
      id: row.id,
      name: row.name,
      status: row.status,
      ...(parseJsonValue(row.config_json, {}) || {})
    }));
    const records = d.prepare('SELECT * FROM clinical_billing_records ORDER BY date DESC, time DESC, record_order DESC').all().map((row) => ({
      ...parseJsonValue(row.order_json, {}),
      id: row.id,
      specialistId: row.specialist_id,
      receiptNumber: row.receipt_number || (parseJsonValue(row.order_json, {}) || {}).receiptNumber
    }));
    const drafts = d.prepare('SELECT * FROM clinical_drafts ORDER BY record_order').all().map((row) => ({
      ...parseJsonValue(row.draft_json, {}),
      id: row.id,
      specialistId: row.specialist_id,
      patientName: row.patient_name,
      pid: row.pid,
      lastSaved: row.last_saved,
      billingStep: row.billing_step
    }));
    return {
      specialists,
      deletedSpecialistIds: Array.isArray(deletedSpecialistIds) ? deletedSpecialistIds : [],
      deletedRecordIds: Array.isArray(deletedRecordIds) ? deletedRecordIds : [],
      records,
      drafts,
      auditLog: Array.isArray(auditLog) ? auditLog : [],
      companyProfile: mapCompanyProfileRow(profile, { includeLogo: false }) || {},
      moduleData: true,
      moduleName: 'clinical-services',
      moduleKeys: ['clinicalServices', 'companyProfile']
    };
  }

  function saveClinicalServicesData(data = {}) {
    ensureInitialized();
    const payload = data || {};
    if (!Database) {
      const legacyData = loadFromLegacyFile();
      atomicWriteJson(legacyFilePath, {
        appData: {
          ...legacyData,
          clinicalServices: {
            specialists: Array.isArray(payload.specialists) ? payload.specialists : [],
            deletedSpecialistIds: Array.isArray(payload.deletedSpecialistIds) ? payload.deletedSpecialistIds : [],
            deletedRecordIds: Array.isArray(payload.deletedRecordIds) ? payload.deletedRecordIds : [],
            records: Array.isArray(payload.records) ? payload.records : [],
            drafts: Array.isArray(payload.drafts) ? payload.drafts : [],
            auditLog: Array.isArray(payload.auditLog) ? payload.auditLog : []
          }
        }
      });
      return { success: true };
    }

    const d = openDb();
    const specialists = Array.isArray(payload.specialists) ? payload.specialists : [];
    const deletedSpecialistIds = Array.isArray(payload.deletedSpecialistIds) ? payload.deletedSpecialistIds : [];
    const deletedRecordIds = Array.isArray(payload.deletedRecordIds) ? payload.deletedRecordIds : [];
    const records = Array.isArray(payload.records) ? payload.records : [];
    const drafts = Array.isArray(payload.drafts) ? payload.drafts : [];
    const auditLog = Array.isArray(payload.auditLog) ? payload.auditLog : [];
    const now = nowIso();
    const insertSpecialist = d.prepare(`INSERT INTO clinical_specialists (id, name, status, config_json, record_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const upsertSetting = d.prepare(`INSERT INTO clinical_settings (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`);
    const insertRecord = d.prepare(`INSERT INTO clinical_billing_records (id, specialist_id, order_json, date, time, receipt_number, record_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insertDraft = d.prepare(`INSERT INTO clinical_drafts (id, specialist_id, draft_json, patient_name, pid, last_saved, billing_step, record_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const tx = d.transaction(() => {
      d.prepare('DELETE FROM clinical_billing_records').run();
      d.prepare('DELETE FROM clinical_drafts').run();
      d.prepare('DELETE FROM clinical_specialists').run();
      upsertSetting.run('deletedSpecialistIds', JSON.stringify(deletedSpecialistIds), now);
      upsertSetting.run('deletedRecordIds', JSON.stringify(deletedRecordIds), now);
      upsertSetting.run('auditLog', JSON.stringify(auditLog), now);
      specialists.forEach((specialist, index) => {
        const id = String(specialist.id || `specialist-${index + 1}`);
        const config = { ...specialist };
        delete config.id;
        delete config.name;
        delete config.status;
        insertSpecialist.run(id, specialist.name || id, specialist.status || 'Active', JSON.stringify(config), index, now, now);
      });
      records.forEach((record, index) => {
        const id = String(record.id || randomUuid());
        insertRecord.run(
          id,
          String(record.specialistId || ''),
          JSON.stringify({ ...record, id }),
          record.date ? String(record.date) : '',
          record.time ? String(record.time) : '',
          record.receiptNumber ? String(record.receiptNumber) : '',
          index,
          now,
          now
        );
      });
      drafts.forEach((draft, index) => {
        const id = String(draft.id || draft.pid || randomUuid());
        insertDraft.run(
          id,
          String(draft.specialistId || ''),
          JSON.stringify({ ...draft, id }),
          draft.patientName || '',
          draft.pid || '',
          draft.lastSaved ? String(draft.lastSaved) : '',
          Number(draft.billingStep || 1),
          index,
          now,
          now
        );
      });
    });
    tx();
    return { success: true };
  }
  function loadModuleData(moduleName = "", options = {}) {
    const startedAt = Date.now();
    ensureInitialized();
    if (!Database) {
      const legacyData = loadFromLegacyFile();
      return { ...legacyData, moduleData: true, moduleName };
    }

    const d = openDb();
    const moduleKey = String(moduleName || "").toLowerCase();
    const serviceStmt = d.prepare('SELECT * FROM order_services WHERE order_pk = ? ORDER BY line_index');
    const users = d.prepare('SELECT * FROM users ORDER BY record_order').all().map(mapUserRow);
    const profile = d.prepare('SELECT * FROM company_profile WHERE id = 1').get();
    const result = {
      users,
      prList: [],
      inventory: [],
      drafts: [],
      orders: [],
      expenses: [],
      auditLog: [],
      companyProfile: mapCompanyProfileRow(profile, { includeLogo: false }) || {},
      moduleData: true,
      moduleName: moduleKey,
      moduleKeys: ['users', 'companyProfile']
    };

    const loadPrList = () => d.prepare('SELECT * FROM pr_contacts ORDER BY record_order').all().map((row) => {
      const item = {
        id: row.id,
        syncId: row.uuid,
        branchId: row.branch_id,
        syncStatus: row.sync_status,
        name: row.name,
        phone: row.phone
      };
      if (row.hospital_present) item.hospital = row.hospital;
      return item;
    });
    const loadInventory = () => d.prepare('SELECT * FROM inventory ORDER BY record_order').all().map(mapInventoryRow);
    const loadOrders = (whereSql = '', params = []) => d.prepare(`SELECT * FROM orders ${whereSql} ORDER BY date DESC, time DESC, record_order DESC`).all(...params).map((row) => mapOrderRow(row, serviceStmt));
    const loadDrafts = () => d.prepare('SELECT * FROM drafts ORDER BY draft_order').all().map(mapDraftRow);

    if (moduleKey === 'billing') {
      result.prList = loadPrList();
      result.inventory = loadInventory();
      result.drafts = loadDrafts();
      // Billing only needs the current day's records for its duplicate-warning
      // check. Historical orders are not a route dependency.
      result.orders = loadOrders('WHERE substr(date, 1, 10) = ?', [routeDateKey()]);
      result.moduleKeys = ['users', 'prList', 'inventory', 'drafts', 'orders', 'companyProfile'];
    } else if (moduleKey === 'inventory') {
      result.companyProfile = {};
      result.inventory = loadInventory();
      result.inventoryStats = loadInventoryRouteStats(d, options.date);
      result.moduleKeys = ['users', 'inventory', 'inventoryStats'];
    } else if (moduleKey === 'pr-management') {
      result.companyProfile = {};
      result.prList = loadPrList();
      Object.assign(result, loadPrRouteMetrics(d, result.prList, options.date));
      result.moduleKeys = ['users', 'prList', 'prStats', 'referralCounts'];
    } else if (moduleKey === 'clinical-services') {
      return loadClinicalServicesData();
    } else if (moduleKey === 'settings') {
      // Settings is the only module route that needs the editable logo blob.
      result.companyProfile = mapCompanyProfileRow(profile) || {};
    } else if (moduleKey === 'expenses') {
      result.expenses = loadExpensesFromDb(d);
      result.expenseAnalytics = loadExpenseRouteMetrics(d, options.date);
      result.moduleKeys = ['users', 'expenses', 'expenseAnalytics', 'companyProfile'];
    } else if (moduleKey === 'drafts') {
      result.drafts = loadDrafts();
      result.moduleKeys = ['users', 'drafts', 'companyProfile'];
    } else {
      return loadData();
    }

    logPerf(`[PERF] storage.loadModuleData completed: ${Date.now() - startedAt}ms module=${moduleKey} users=${result.users.length} prList=${result.prList.length} inventory=${result.inventory.length} orders=${result.orders.length} drafts=${result.drafts.length} expenses=${result.expenses.length}`);
    return result;
  }

  function loadModuleDataAsync(moduleName = "", options = {}) {
    return new Promise((resolve) => {
      setImmediate(() => {
        try {
          resolve(loadModuleData(moduleName, options));
        } catch (err) {
          console.error('[STORAGE] Failed to load module data:', err.message);
          resolve({ users: [], prList: [], inventory: [], drafts: [], orders: [], expenses: [], auditLog: [], companyProfile: {}, moduleData: true, moduleName });
        }
      });
    });
  }

  function loadData() {
    const loadStartedAt = Date.now();
    ensureInitialized();
    if (!Database) {
      const legacyData = loadFromLegacyFile();
      return { ...legacyData, expenses: Array.isArray(legacyData.expenses) ? legacyData.expenses : loadExpensesJsonCollection() };
    }

    const d = openDb();
    logStartupDbStats(d);
    const usersStartedAt = Date.now();
    const users = d.prepare('SELECT * FROM users ORDER BY record_order').all().map(mapUserRow);
    logLoadStep('users loaded', usersStartedAt, `rows=${users.length}`);

    const prStartedAt = Date.now();
    const prList = d.prepare('SELECT * FROM pr_contacts ORDER BY record_order').all().map((row) => {
      const item = {
        id: row.id,
        syncId: row.uuid,
        branchId: row.branch_id,
        syncStatus: row.sync_status,
        name: row.name,
        phone: row.phone
      };
      if (row.hospital_present) item.hospital = row.hospital;
      return item;
    });
    logLoadStep('pr_contacts loaded', prStartedAt, `rows=${prList.length}`);

    const inventoryStartedAt = Date.now();
    const inventory = d.prepare('SELECT * FROM inventory ORDER BY record_order').all().map(mapInventoryRow);
    logLoadStep('inventory loaded', inventoryStartedAt, `rows=${inventory.length}`);

    const ordersStartedAt = Date.now();
    const serviceStmt = d.prepare('SELECT * FROM order_services WHERE order_pk = ? ORDER BY line_index');
    const orders = d.prepare('SELECT * FROM orders ORDER BY record_order').all().map((row) => mapOrderRow(row, serviceStmt));
    logLoadStep('orders loaded', ordersStartedAt, `rows=${orders.length}`);

    const auditStartedAt = Date.now();
    const auditLog = d.prepare('SELECT * FROM audit_logs ORDER BY record_order').all().map(mapAuditRow);
    logLoadStep('audit_logs loaded', auditStartedAt, `rows=${auditLog.length}`);

    const draftsStartedAt = Date.now();
    const drafts = d.prepare('SELECT * FROM drafts ORDER BY draft_order').all().map((row) => ({
      syncId: row.uuid,
      branchId: row.branch_id,
      syncStatus: row.sync_status,
      patientName: row.patient_name || '',
      pid: row.pid || '',
      contact: row.contact || '',
      referredBy: row.referred_by || '',
      referringHospital: row.referring_hospital || '',
      staffName: row.staff_name || '',
      selectedServices: parseJsonValue(row.selected_services_json, []),
      discount: row.discount,
      total: row.total,
      paymentMethod: row.payment_method,
      amountPaid: row.amount_paid,
      balance: row.balance,
      paymentStatus: row.payment_status,
      splitPayments: parseJsonValue(row.split_payments_json, { cash: 0, pos: 0, transfer: 0 }),
      lastSaved: row.last_saved,
      billingStep: row.billing_step
    }));
    logLoadStep('drafts loaded', draftsStartedAt, `rows=${drafts.length}`);

    const profileStartedAt = Date.now();
    const profile = d.prepare('SELECT * FROM company_profile WHERE id = 1').get();
    logLoadStep('company_profile loaded', profileStartedAt, `rows=${profile ? 1 : 0}`);

    const expensesStartedAt = Date.now();
    const expenses = loadExpensesFromDb(d);
    logLoadStep('expenses loaded', expensesStartedAt, `rows=${expenses.length}`);

    logLoadStep('completed', loadStartedAt, `users=${users.length} prList=${prList.length} inventory=${inventory.length} orders=${orders.length} auditLog=${auditLog.length} drafts=${drafts.length} expenses=${expenses.length}`);
    return {
      users,
      prList,
      inventory,
      drafts,
      orders,
      auditLog,
      expenses,
      companyProfile: mapCompanyProfileRow(profile)
    };
  }

  function loadDataAsync() {
    return new Promise((resolve) => {
      setImmediate(() => {
        try {
          resolve(loadData());
        } catch (err) {
          console.error('[STORAGE] Failed to load relational data:', err.message);
          resolve({});
        }
      });
    });
  }

  function clearTables(d) {
    d.exec(`
      DELETE FROM order_services;
      DELETE FROM orders;
      DELETE FROM patients;
      DELETE FROM audit_logs;
      DELETE FROM drafts;
      DELETE FROM expenses;
      DELETE FROM inventory;
      DELETE FROM pr_contacts;
      DELETE FROM users;
      DELETE FROM company_profile;
    `);
  }

  function readSnapshots(d) {
    const snapshots = {};
    function mapRows(entityType, table, idColumn, keyFn) {
      if (!tableExists(d, table)) {
        snapshots[entityType] = new Map();
        return;
      }
      const rows = d.prepare(`SELECT rowid AS rowid_value, * FROM ${table}`).all();
      snapshots[entityType] = new Map(rows.map((row) => [keyFn(row), {
        entityType,
        table,
        entityId: row[idColumn],
        branchId: row.branch_id || DEFAULT_BRANCH_ID,
        syncStatus: normalizeSyncStatus(row.sync_status),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        lastSyncedAt: row.last_synced_at,
        recordHash: row.record_hash,
        row
      }]));
    }

    mapRows('users', 'users', 'id', (row) => String(row.username || '').toLowerCase());
    mapRows('pr_contacts', 'pr_contacts', 'uuid', (row) => String(row.id));
    mapRows('inventory', 'inventory', 'uuid', (row) => String(row.id));
    mapRows('patients', 'patients', 'id', (row) => patientKey(row));
    mapRows('orders', 'orders', 'uuid', (row) => String(row.id));
    mapRows('order_services', 'order_services', 'uuid', (row) => `${row.order_id}:${row.line_index}`);
    mapRows('audit_logs', 'audit_logs', 'uuid', (row) => `${row.id}:${row.timestamp}:${row.action}`);
    mapRows('drafts', 'drafts', 'uuid', (row) => draftKey(row, row.draft_order));
    mapRows('expenses', 'expenses', 'uuid', (row) => String(row.id));
    mapRows('company_profile', 'company_profile', 'uuid', () => '1');
    return snapshots;
  }

  function resolveMetadata(snapshotMap, key, recordHash, options = {}) {
    const existing = snapshotMap && snapshotMap.get(key);
    const now = options.now || nowIso();
    const preferredId = isUuid(options.preferredId) ? options.preferredId : null;
    const entityId = preferredId || (existing && isUuid(existing.entityId) ? existing.entityId : null) || randomUuid();
    const changed = !existing || (existing.recordHash && existing.recordHash !== recordHash);
    const status = changed ? 'pending' : normalizeSyncStatus(existing.syncStatus);
    return {
      entityId,
      branchId: getBranchId(options.branchId || (existing && existing.branchId)),
      syncStatus: status,
      createdAt: (existing && existing.createdAt) || now,
      updatedAt: changed ? now : ((existing && existing.updatedAt) || now),
      lastSyncedAt: existing ? existing.lastSyncedAt : null,
      recordHash,
      changed,
      action: existing ? 'UPDATE' : 'CREATE',
      existing
    };
  }

  function userDomain(user = {}) {
    return {
      username: String(user.username || ''),
      password: String(user.password || ''),
      role: String(user.role || 'Staff'),
      fullName: String(user.fullName || user.full_name || '')
    };
  }

  function prDomain(pr = {}) {
    return {
      legacyId: String(pr.id || ''),
      name: String(pr.name || ''),
      phone: String(pr.phone || ''),
      hospital: hasOwn(pr, 'hospital') ? String(pr.hospital || '') : null
    };
  }

  function inventoryDomain(item = {}) {
    return {
      legacyId: String(item.id || ''),
      name: String(item.name || ''),
      category: String(item.category || ''),
      price: item.price == null ? null : normalizeNumber(item.price)
    };
  }

  function orderDomain(order = {}) {
    const splitPresent = hasOwn(order, 'splitPayments') && order.splitPayments;
    return {
      orderNumber: String(order.id || ''),
      patientName: String(order.patientName || ''),
      pid: String(order.pid || ''),
      discount: hasOwn(order, 'discount') ? normalizeNumber(order.discount) : null,
      total: normalizeNumber(order.total),
      status: String(order.status || ''),
      referredBy: String(order.referredBy || ''),
      referredHospital: hasOwn(order, 'referredHospital') ? String(order.referredHospital || '') : null,
      date: toIso(order.date, String(order.date || '')),
      time: String(order.time || ''),
      staffName: String(order.staffName || ''),
      paymentMethod: String(order.paymentMethod || ''),
      paymentStatus: String(order.paymentStatus || ''),
      amountPaid: normalizeNumber(order.amountPaid),
      balance: normalizeNumber(order.balance),
      splitPayments: splitPresent ? canonicalize(order.splitPayments) : null
    };
  }

  function serviceDomain(service = {}, orderNumber = '', lineIndex = 0) {
    return {
      orderNumber: String(orderNumber || ''),
      lineIndex,
      name: String(service.name || ''),
      category: String(service.category || ''),
      price: normalizeNumber(service.price)
    };
  }

  function auditDomain(log = {}) {
    return {
      legacyId: normalizeNumber(log.id),
      timestamp: toIso(log.timestamp, String(log.timestamp || '')),
      user: String(log.user || ''),
      role: String(log.role || ''),
      action: String(log.action || ''),
      details: String(log.details || '')
    };
  }

  function draftDomain(draft = {}, index = 0) {
    return {
      draftKey: draftKey(draft, index),
      patientName: String(draft.patientName || ''),
      pid: String(draft.pid || ''),
      contact: String(draft.contact || ''),
      referredBy: String(draft.referredBy || ''),
      referringHospital: String(draft.referringHospital || ''),
      staffName: String(draft.staffName || ''),
      selectedServices: canonicalize(draft.selectedServices || []),
      discount: normalizeNumber(draft.discount),
      total: normalizeNumber(draft.total),
      paymentMethod: String(draft.paymentMethod || 'cash'),
      amountPaid: normalizeNumber(draft.amountPaid),
      balance: normalizeNumber(draft.balance),
      paymentStatus: String(draft.paymentStatus || 'full'),
      splitPayments: canonicalize(draft.splitPayments || { cash: 0, pos: 0, transfer: 0 }),
      lastSaved: toIso(draft.lastSaved, textOrNull(draft.lastSaved)),
      billingStep: draft.billingStep == null ? null : normalizeNumber(draft.billingStep)
    };
  }

  function profileDomain(profile = {}) {
    return {
      name: String(profile.name || ''),
      address: String(profile.address || ''),
      email: String(profile.email || ''),
      contact: String(profile.contact || ''),
      logo: String(profile.logo || '')
    };
  }

  function patientKey(value = {}) {
    const pid = String(value.pid || '').trim();
    if (pid) return `pid:${pid}`;
    const name = String(value.patientName || value.patient_name || '').trim().toLowerCase();
    const contact = String(value.contact || '').trim();
    return `name:${name}:contact:${contact}`;
  }

  function draftKey(value = {}, index = 0) {
    const syncId = value.syncId || value.uuid;
    if (isUuid(syncId)) return `sync:${syncId}`;
    const pid = String(value.pid || '').trim();
    if (pid) return `pid:${pid}`;
    const lastSaved = value.lastSaved || value.last_saved || '';
    return `index:${index}:${lastSaved}`;
  }

  function buildPatientsFromOrders(orders = [], snapshots = new Map(), now = nowIso()) {
    const grouped = new Map();
    (orders || []).forEach((order) => {
      const key = patientKey(order);
      if (!key || key === 'name::contact:') return;
      const existing = grouped.get(key);
      const orderDate = toIso(order.date, now);
      const next = {
        key,
        pid: textOrNull(order.pid),
        patientName: String(order.patientName || 'Unknown Patient'),
        contact: textOrNull(order.contact || order.phone),
        firstSeenAt: existing && existing.firstSeenAt && existing.firstSeenAt < orderDate ? existing.firstSeenAt : orderDate,
        lastSeenAt: existing && existing.lastSeenAt && existing.lastSeenAt > orderDate ? existing.lastSeenAt : orderDate,
        preferredId: order.patientSyncId || null,
        branchId: getBranchId(order.branchId)
      };
      grouped.set(key, next);
    });

    snapshots.forEach((snapshot, key) => {
      if (grouped.has(key)) return;
      const row = snapshot.row || {};
      grouped.set(key, {
        key,
        pid: row.pid,
        patientName: row.patient_name || 'Unknown Patient',
        contact: row.contact,
        firstSeenAt: row.first_seen_at,
        lastSeenAt: row.last_seen_at,
        preferredId: row.id,
        branchId: row.branch_id || DEFAULT_BRANCH_ID,
        preserveOnly: true
      });
    });

    return grouped;
  }

  function patientDomain(patient = {}) {
    return {
      pid: textOrNull(patient.pid),
      patientName: String(patient.patientName || ''),
      contact: textOrNull(patient.contact),
      firstSeenAt: toIso(patient.firstSeenAt, null),
      lastSeenAt: toIso(patient.lastSeenAt, null)
    };
  }

  function cloudPayload(entityType, data, meta) {
    return {
      entityType,
      table: cloudTableForEntity(entityType),
      recordHash: meta.recordHash || data.record_hash || null,
      updatedAt: meta.updatedAt || data.updated_at || null,
      branchId: meta.branchId || data.branch_id || DEFAULT_BRANCH_ID,
      data
    };
  }

  function cloudTableForEntity(entityType) {
    return ({
      users: 'app_users',
      pr_contacts: 'pr_contacts',
      inventory: 'inventory_items',
      patients: 'patients',
      orders: 'billing_orders',
      order_services: 'billing_order_services',
      payments: 'payments',
      receipts: 'receipts',
      expenses: 'expenses',
      audit_logs: 'audit_logs',
      drafts: 'drafts',
      company_profile: 'company_profiles'
    })[entityType] || entityType;
  }

  function enqueueSyncJob(d, entityType, entityId, actionType, payload, now = nowIso()) {
    if (!entityType || !entityId || !payload) return null;
    const action = actionType === 'DELETE' ? 'DELETE' : (actionType === 'CREATE' ? 'CREATE' : 'UPDATE');
    const existing = d.prepare(`
      SELECT id, action_type
      FROM sync_queue
      WHERE entity_type = ?
        AND entity_id = ?
        AND status IN ('PENDING', 'FAILED')
      ORDER BY created_at DESC
      LIMIT 1
    `).get(entityType, entityId);
    const serialized = JSON.stringify(payload);
    if (existing) {
      const nextAction = existing.action_type === 'CREATE' && action !== 'DELETE' ? 'CREATE' : action;
      d.prepare(`
        UPDATE sync_queue
        SET action_type = ?, payload = ?, status = 'PENDING', updated_at = ?, last_error = NULL, next_attempt_at = NULL
        WHERE id = ?
      `).run(nextAction, serialized, now, existing.id);
      return existing.id;
    }
    const id = randomUuid();
    d.prepare(`
      INSERT INTO sync_queue (
        id, entity_type, entity_id, action_type, payload, status, retry_count,
        created_at, updated_at, last_error, next_attempt_at, locked_at
      ) VALUES (?, ?, ?, ?, ?, 'PENDING', 0, ?, ?, NULL, NULL, NULL)
    `).run(id, entityType, entityId, action, serialized, now, now);
    return id;
  }

  function enqueueIfChanged(d, entityType, meta, payload, now) {
    if (!meta.changed) return;
    enqueueSyncJob(d, entityType, meta.entityId, meta.action, payload, now);
  }

  function enqueueOrderDerivedJobs(d, orderRow, meta, now) {
    const paymentId = stableUuid('payment', meta.entityId);
    const receiptId = stableUuid('receipt', meta.entityId);
    const paymentPayload = cloudPayload('payments', {
      id: paymentId,
      branch_id: meta.branchId,
      order_id: meta.entityId,
      payment_method: orderRow.payment_method,
      payment_status: orderRow.payment_status,
      amount_paid: orderRow.amount_paid,
      balance: orderRow.balance,
      split_payments: parseJsonValue(orderRow.split_payments_json, null),
      sync_status: 'pending',
      created_at: meta.createdAt,
      updated_at: meta.updatedAt,
      last_synced_at: meta.lastSyncedAt,
      record_hash: meta.recordHash
    }, meta);
    const receiptPayload = cloudPayload('receipts', {
      id: receiptId,
      branch_id: meta.branchId,
      order_id: meta.entityId,
      receipt_number: orderRow.id,
      issued_at: orderRow.date,
      sync_status: 'pending',
      created_at: meta.createdAt,
      updated_at: meta.updatedAt,
      last_synced_at: meta.lastSyncedAt,
      record_hash: meta.recordHash
    }, meta);
    enqueueSyncJob(d, 'payments', paymentId, meta.action, paymentPayload, now);
    enqueueSyncJob(d, 'receipts', receiptId, meta.action, receiptPayload, now);
  }

  function enqueueDelete(d, entityType, snapshot, now) {
    if (!snapshot || !snapshot.entityId) return;
    const payload = {
      entityType,
      table: cloudTableForEntity(entityType),
      branchId: snapshot.branchId || DEFAULT_BRANCH_ID,
      recordHash: snapshot.recordHash || null,
      updatedAt: now,
      data: {
        id: snapshot.entityId,
        branch_id: snapshot.branchId || DEFAULT_BRANCH_ID,
        updated_at: now
      }
    };
    enqueueSyncJob(d, entityType, snapshot.entityId, 'DELETE', payload, now);
    if (entityType === 'orders') {
      const paymentId = stableUuid('payment', snapshot.entityId);
      const receiptId = stableUuid('receipt', snapshot.entityId);
      enqueueSyncJob(d, 'payments', paymentId, 'DELETE', { ...payload, entityType: 'payments', table: 'payments', data: { id: paymentId, branch_id: payload.branchId, order_id: snapshot.entityId, updated_at: now } }, now);
      enqueueSyncJob(d, 'receipts', receiptId, 'DELETE', { ...payload, entityType: 'receipts', table: 'receipts', data: { id: receiptId, branch_id: payload.branchId, order_id: snapshot.entityId, updated_at: now } }, now);
    }
  }

  function enqueueMissingDeletes(d, snapshots, seen, now) {
    SYNCABLE_ENTITY_TYPES.forEach((entityType) => {
      const entitySnapshots = snapshots[entityType] || new Map();
      const seenKeys = seen[entityType] || new Set();
      entitySnapshots.forEach((snapshot, key) => {
        if (!seenKeys.has(key)) enqueueDelete(d, entityType, snapshot, now);
      });
    });
  }

  function buildPayloadFromRow(entityType, row, extra = {}) {
    const branchId = getBranchId(row.branch_id);
    const meta = {
      branchId,
      recordHash: row.record_hash,
      updatedAt: row.updated_at,
      createdAt: row.created_at,
      lastSyncedAt: row.last_synced_at
    };
    if (entityType === 'users') {
      return cloudPayload(entityType, {
        id: row.id,
        branch_id: branchId,
        username: row.username,
        password_hash: hashSensitiveValue(row.password),
        role: row.role,
        full_name: row.full_name,
        sync_status: row.sync_status,
        created_at: row.created_at,
        updated_at: row.updated_at,
        last_synced_at: row.last_synced_at,
        record_hash: row.record_hash
      }, meta);
    }
    if (entityType === 'pr_contacts') {
      return cloudPayload(entityType, {
        id: row.uuid,
        branch_id: branchId,
        legacy_id: String(row.id),
        name: row.name,
        phone: row.phone,
        hospital: row.hospital_present ? row.hospital : null,
        sync_status: row.sync_status,
        created_at: row.created_at,
        updated_at: row.updated_at,
        last_synced_at: row.last_synced_at,
        record_hash: row.record_hash
      }, meta);
    }
    if (entityType === 'inventory') {
      return cloudPayload(entityType, {
        id: row.uuid,
        branch_id: branchId,
        legacy_id: String(row.id),
        name: row.name,
        category: row.category,
        price: row.price,
        sync_status: row.sync_status,
        created_at: row.created_at,
        updated_at: row.updated_at,
        last_synced_at: row.last_synced_at,
        record_hash: row.record_hash
      }, meta);
    }
    if (entityType === 'patients') {
      return cloudPayload(entityType, {
        id: row.id,
        branch_id: branchId,
        pid: row.pid,
        patient_name: row.patient_name,
        contact: row.contact,
        first_seen_at: row.first_seen_at,
        last_seen_at: row.last_seen_at,
        sync_status: row.sync_status,
        created_at: row.created_at,
        updated_at: row.updated_at,
        last_synced_at: row.last_synced_at,
        record_hash: row.record_hash
      }, meta);
    }
    if (entityType === 'orders') {
      return cloudPayload(entityType, {
        id: row.uuid,
        branch_id: branchId,
        order_number: row.id,
        patient_id: row.patient_id || extra.patientId || null,
        patient_name: row.patient_name,
        pid: row.pid,
        discount: row.discount_present ? row.discount : null,
        total: row.total,
        status: row.status,
        referred_by: row.referred_by,
        referred_hospital: row.referred_hospital_present ? row.referred_hospital : null,
        date: row.date,
        time: row.time,
        staff_name: row.staff_name,
        payment_method: row.payment_method,
        payment_status: row.payment_status,
        amount_paid: row.amount_paid,
        balance: row.balance,
        split_payments: row.split_payments_present ? parseJsonValue(row.split_payments_json, null) : null,
        sync_status: row.sync_status,
        created_at: row.created_at,
        updated_at: row.updated_at,
        last_synced_at: row.last_synced_at,
        record_hash: row.record_hash
      }, meta);
    }
    if (entityType === 'order_services') {
      return cloudPayload(entityType, {
        id: row.uuid,
        branch_id: branchId,
        order_id: row.order_uuid,
        order_number: row.order_id,
        line_index: row.line_index,
        name: row.name,
        category: row.category,
        price: row.price,
        sync_status: row.sync_status,
        created_at: row.created_at,
        updated_at: row.updated_at,
        last_synced_at: row.last_synced_at,
        record_hash: row.record_hash
      }, meta);
    }
    if (entityType === 'expenses') {
      return cloudPayload(entityType, {
        id: row.uuid,
        branch_id: branchId,
        expense_number: row.id,
        date: row.date,
        purpose: row.purpose,
        category: row.category,
        amount: row.amount,
        note: row.note,
        created_by: row.created_by,
        created_at_source: row.created_at_source,
        sync_status: row.sync_status,
        created_at: row.created_at,
        updated_at: row.updated_at,
        last_synced_at: row.last_synced_at,
        record_hash: row.record_hash
      }, meta);
    }
    if (entityType === 'audit_logs') {
      return cloudPayload(entityType, {
        id: row.uuid,
        branch_id: branchId,
        legacy_id: String(row.id),
        timestamp: row.timestamp,
        user_name: row.user,
        user_role: row.role,
        action: row.action,
        details: row.details,
        sync_status: row.sync_status,
        created_at: row.created_at,
        updated_at: row.updated_at,
        last_synced_at: row.last_synced_at,
        record_hash: row.record_hash
      }, meta);
    }
    if (entityType === 'drafts') {
      return cloudPayload(entityType, {
        id: row.uuid,
        branch_id: branchId,
        draft_key: draftKey(row, row.draft_order),
        patient_name: row.patient_name,
        pid: row.pid,
        contact: row.contact,
        referred_by: row.referred_by,
        referring_hospital: row.referring_hospital,
        staff_name: row.staff_name,
        selected_services: parseJsonValue(row.selected_services_json, []),
        discount: row.discount,
        total: row.total,
        payment_method: row.payment_method,
        amount_paid: row.amount_paid,
        balance: row.balance,
        payment_status: row.payment_status,
        split_payments: parseJsonValue(row.split_payments_json, { cash: 0, pos: 0, transfer: 0 }),
        last_saved: row.last_saved,
        billing_step: row.billing_step,
        sync_status: row.sync_status,
        created_at: row.created_at,
        updated_at: row.updated_at,
        last_synced_at: row.last_synced_at,
        record_hash: row.record_hash
      }, meta);
    }
    if (entityType === 'company_profile') {
      return cloudPayload(entityType, {
        id: row.uuid,
        branch_id: branchId,
        name: row.name,
        address: row.address,
        email: row.email,
        contact: row.contact,
        logo: row.logo,
        sync_status: row.sync_status,
        created_at: row.created_at,
        updated_at: row.updated_at,
        last_synced_at: row.last_synced_at,
        record_hash: row.record_hash
      }, meta);
    }
    return null;
  }

  function writeRelationalData(data, options = {}) {
    const d = openDb();
    const input = data || {};
    const payload = { ...input };
    const enqueueSync = options.enqueueSync !== false;
    if (!hasOwn(input, 'expenses')) {
      payload.expenses = loadExpensesFromDb(d);
    }
    const snapshots = readSnapshots(d);
    const seen = SYNCABLE_ENTITY_TYPES.reduce((acc, entityType) => {
      acc[entityType] = new Set();
      return acc;
    }, {});
    const now = nowIso();
    const patients = buildPatientsFromOrders(payload.orders || [], snapshots.patients || new Map(), now);
    const patientIds = new Map();

    const insertUser = d.prepare(`INSERT INTO users (
      id, username, password, role, full_name, record_order, branch_id, sync_status,
      created_at, updated_at, last_synced_at, record_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insertPr = d.prepare(`INSERT INTO pr_contacts (
      id, uuid, name, phone, hospital, hospital_present, record_order, branch_id, sync_status,
      created_at, updated_at, last_synced_at, record_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insertInventory = d.prepare(`INSERT INTO inventory (
      id, uuid, name, category, price, record_order, branch_id, sync_status,
      created_at, updated_at, last_synced_at, record_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insertPatient = d.prepare(`INSERT INTO patients (
      id, branch_id, pid, patient_name, contact, first_seen_at, last_seen_at, sync_status,
      created_at, updated_at, last_synced_at, record_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insertOrder = d.prepare(`INSERT INTO orders (
      uuid, patient_id, id, patient_name, pid, discount, discount_present, total, status, referred_by,
      referred_hospital, referred_hospital_present, date, time, staff_name, payment_method,
      payment_status, amount_paid, balance, split_payments_json, split_payments_present,
      split_cash, split_pos, split_transfer, record_order, branch_id, sync_status,
      created_at, updated_at, last_synced_at, record_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insertService = d.prepare(`INSERT INTO order_services (
      order_pk, order_id, order_uuid, uuid, line_index, name, category, price, branch_id, sync_status,
      created_at, updated_at, last_synced_at, record_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insertAudit = d.prepare(`INSERT INTO audit_logs (
      uuid, id, timestamp, user, role, action, details, record_order, branch_id, sync_status,
      created_at, updated_at, last_synced_at, record_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insertDraft = d.prepare(`INSERT INTO drafts (
      draft_order, uuid, patient_name, pid, contact, referred_by, referring_hospital, staff_name,
      selected_services_json, discount, total, payment_method, amount_paid, balance,
      payment_status, split_payments_json, last_saved, billing_step, branch_id, sync_status,
      created_at, updated_at, last_synced_at, record_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insertExpense = d.prepare(`INSERT INTO expenses (
      id, uuid, date, purpose, category, amount, note, created_by, created_at_source,
      record_order, branch_id, sync_status, created_at, updated_at, last_synced_at, record_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const insertProfile = d.prepare(`INSERT INTO company_profile (
      id, uuid, name, address, email, contact, logo, branch_id, sync_status,
      created_at, updated_at, last_synced_at, record_hash
    ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

    const tx = d.transaction(() => {
      clearTables(d);

      patients.forEach((patient, key) => {
        if (patient.preserveOnly && !(payload.orders || []).length) return;
        const domain = patientDomain(patient);
        const recordHash = hashRecord(domain);
        const meta = resolveMetadata(snapshots.patients, key, recordHash, {
          now,
          preferredId: patient.preferredId,
          branchId: patient.branchId
        });
        patientIds.set(key, meta.entityId);
        seen.patients.add(key);
        insertPatient.run(
          meta.entityId,
          meta.branchId,
          patient.pid,
          patient.patientName,
          patient.contact,
          patient.firstSeenAt,
          patient.lastSeenAt,
          meta.syncStatus,
          meta.createdAt,
          meta.updatedAt,
          meta.lastSyncedAt,
          meta.recordHash
        );
        if (enqueueSync) enqueueIfChanged(d, 'patients', meta, buildPayloadFromRow('patients', {
          id: meta.entityId,
          branch_id: meta.branchId,
          pid: patient.pid,
          patient_name: patient.patientName,
          contact: patient.contact,
          first_seen_at: patient.firstSeenAt,
          last_seen_at: patient.lastSeenAt,
          sync_status: meta.syncStatus,
          created_at: meta.createdAt,
          updated_at: meta.updatedAt,
          last_synced_at: meta.lastSyncedAt,
          record_hash: meta.recordHash
        }), now);
      });

      (payload.users || []).forEach((user, index) => {
        const domain = userDomain(user);
        const key = domain.username.toLowerCase();
        const recordHash = hashRecord(domain);
        const meta = resolveMetadata(snapshots.users, key, recordHash, {
          now,
          preferredId: user.id || user.syncId,
          branchId: user.branchId
        });
        seen.users.add(key);
        insertUser.run(meta.entityId, domain.username, domain.password, domain.role, domain.fullName, index, meta.branchId, meta.syncStatus, meta.createdAt, meta.updatedAt, meta.lastSyncedAt, meta.recordHash);
        if (enqueueSync) enqueueIfChanged(d, 'users', meta, buildPayloadFromRow('users', {
          id: meta.entityId,
          branch_id: meta.branchId,
          username: domain.username,
          password: domain.password,
          role: domain.role,
          full_name: domain.fullName,
          sync_status: meta.syncStatus,
          created_at: meta.createdAt,
          updated_at: meta.updatedAt,
          last_synced_at: meta.lastSyncedAt,
          record_hash: meta.recordHash
        }), now);
      });

      (payload.prList || []).forEach((pr, index) => {
        const domain = prDomain(pr);
        const key = String(pr.id);
        const recordHash = hashRecord(domain);
        const meta = resolveMetadata(snapshots.pr_contacts, key, recordHash, { now, preferredId: pr.syncId, branchId: pr.branchId });
        seen.pr_contacts.add(key);
        insertPr.run(pr.id, meta.entityId, pr.name, pr.phone, hasOwn(pr, 'hospital') ? pr.hospital : null, hasOwn(pr, 'hospital') ? 1 : 0, index, meta.branchId, meta.syncStatus, meta.createdAt, meta.updatedAt, meta.lastSyncedAt, meta.recordHash);
        if (enqueueSync) enqueueIfChanged(d, 'pr_contacts', meta, buildPayloadFromRow('pr_contacts', {
          uuid: meta.entityId,
          branch_id: meta.branchId,
          id: pr.id,
          name: pr.name,
          phone: pr.phone,
          hospital: hasOwn(pr, 'hospital') ? pr.hospital : null,
          hospital_present: hasOwn(pr, 'hospital') ? 1 : 0,
          sync_status: meta.syncStatus,
          created_at: meta.createdAt,
          updated_at: meta.updatedAt,
          last_synced_at: meta.lastSyncedAt,
          record_hash: meta.recordHash
        }), now);
      });

      (payload.inventory || []).forEach((item, index) => {
        const domain = inventoryDomain(item);
        const key = String(item.id);
        const recordHash = hashRecord(domain);
        const meta = resolveMetadata(snapshots.inventory, key, recordHash, { now, preferredId: item.syncId, branchId: item.branchId });
        seen.inventory.add(key);
        insertInventory.run(item.id, meta.entityId, item.name, item.category, item.price, index, meta.branchId, meta.syncStatus, meta.createdAt, meta.updatedAt, meta.lastSyncedAt, meta.recordHash);
        if (enqueueSync) enqueueIfChanged(d, 'inventory', meta, buildPayloadFromRow('inventory', {
          uuid: meta.entityId,
          branch_id: meta.branchId,
          id: item.id,
          name: item.name,
          category: item.category,
          price: item.price,
          sync_status: meta.syncStatus,
          created_at: meta.createdAt,
          updated_at: meta.updatedAt,
          last_synced_at: meta.lastSyncedAt,
          record_hash: meta.recordHash
        }), now);
      });

      (payload.orders || []).forEach((order, index) => {
        const domain = orderDomain(order);
        const key = String(order.id);
        const patientId = patientIds.get(patientKey(order)) || null;
        const recordHash = hashRecord(domain);
        const meta = resolveMetadata(snapshots.orders, key, recordHash, { now, preferredId: order.syncId, branchId: order.branchId });
        const splitPresent = hasOwn(order, 'splitPayments') && order.splitPayments;
        const split = splitPresent && typeof order.splitPayments === 'object' ? order.splitPayments : null;
        seen.orders.add(key);
        const inserted = insertOrder.run(
          meta.entityId,
          patientId,
          order.id,
          order.patientName,
          order.pid,
          hasOwn(order, 'discount') ? order.discount : null,
          hasOwn(order, 'discount') ? 1 : 0,
          order.total,
          order.status,
          order.referredBy,
          hasOwn(order, 'referredHospital') ? order.referredHospital : null,
          hasOwn(order, 'referredHospital') ? 1 : 0,
          toIso(order.date, order.date),
          order.time,
          order.staffName,
          order.paymentMethod,
          order.paymentStatus,
          order.amountPaid,
          order.balance,
          splitPresent ? JSON.stringify(order.splitPayments) : null,
          splitPresent ? 1 : 0,
          split ? split.cash : null,
          split ? split.pos : null,
          split ? split.transfer : null,
          index,
          meta.branchId,
          meta.syncStatus,
          meta.createdAt,
          meta.updatedAt,
          meta.lastSyncedAt,
          meta.recordHash
        );
        const orderRowForPayload = {
          uuid: meta.entityId,
          patient_id: patientId,
          id: order.id,
          patient_name: order.patientName,
          pid: order.pid,
          discount: hasOwn(order, 'discount') ? order.discount : null,
          discount_present: hasOwn(order, 'discount') ? 1 : 0,
          total: order.total,
          status: order.status,
          referred_by: order.referredBy,
          referred_hospital: hasOwn(order, 'referredHospital') ? order.referredHospital : null,
          referred_hospital_present: hasOwn(order, 'referredHospital') ? 1 : 0,
          date: toIso(order.date, order.date),
          time: order.time,
          staff_name: order.staffName,
          payment_method: order.paymentMethod,
          payment_status: order.paymentStatus,
          amount_paid: order.amountPaid,
          balance: order.balance,
          split_payments_json: splitPresent ? JSON.stringify(order.splitPayments) : null,
          split_payments_present: splitPresent ? 1 : 0,
          branch_id: meta.branchId,
          sync_status: meta.syncStatus,
          created_at: meta.createdAt,
          updated_at: meta.updatedAt,
          last_synced_at: meta.lastSyncedAt,
          record_hash: meta.recordHash
        };
        if (enqueueSync) enqueueIfChanged(d, 'orders', meta, buildPayloadFromRow('orders', orderRowForPayload), now);
        if (enqueueSync && meta.changed) enqueueOrderDerivedJobs(d, orderRowForPayload, meta, now);

        (order.services || []).forEach((service, serviceIndex) => {
          const serviceKey = `${order.id}:${serviceIndex}`;
          const serviceRecord = serviceDomain(service, order.id, serviceIndex);
          const serviceHash = hashRecord(serviceRecord);
          const serviceMeta = resolveMetadata(snapshots.order_services, serviceKey, serviceHash, {
            now,
            preferredId: service.syncId || service.id,
            branchId: order.branchId || service.branchId
          });
          seen.order_services.add(serviceKey);
          insertService.run(inserted.lastInsertRowid, order.id, meta.entityId, serviceMeta.entityId, serviceIndex, service.name, service.category, service.price, serviceMeta.branchId, serviceMeta.syncStatus, serviceMeta.createdAt, serviceMeta.updatedAt, serviceMeta.lastSyncedAt, serviceMeta.recordHash);
          if (enqueueSync) enqueueIfChanged(d, 'order_services', serviceMeta, buildPayloadFromRow('order_services', {
            uuid: serviceMeta.entityId,
            order_uuid: meta.entityId,
            order_id: order.id,
            line_index: serviceIndex,
            name: service.name,
            category: service.category,
            price: service.price,
            branch_id: serviceMeta.branchId,
            sync_status: serviceMeta.syncStatus,
            created_at: serviceMeta.createdAt,
            updated_at: serviceMeta.updatedAt,
            last_synced_at: serviceMeta.lastSyncedAt,
            record_hash: serviceMeta.recordHash
          }), now);
        });
      });

      (payload.auditLog || []).forEach((log, index) => {
        const domain = auditDomain(log);
        const key = `${domain.legacyId}:${domain.timestamp}:${domain.action}`;
        const recordHash = hashRecord(domain);
        const meta = resolveMetadata(snapshots.audit_logs, key, recordHash, { now, preferredId: log.syncId, branchId: log.branchId });
        seen.audit_logs.add(key);
        insertAudit.run(meta.entityId, domain.legacyId, domain.timestamp, domain.user, domain.role, domain.action, domain.details, index, meta.branchId, meta.syncStatus, meta.createdAt, meta.updatedAt, meta.lastSyncedAt, meta.recordHash);
        if (enqueueSync) enqueueIfChanged(d, 'audit_logs', meta, buildPayloadFromRow('audit_logs', {
          uuid: meta.entityId,
          branch_id: meta.branchId,
          id: domain.legacyId,
          timestamp: domain.timestamp,
          user: domain.user,
          role: domain.role,
          action: domain.action,
          details: domain.details,
          sync_status: meta.syncStatus,
          created_at: meta.createdAt,
          updated_at: meta.updatedAt,
          last_synced_at: meta.lastSyncedAt,
          record_hash: meta.recordHash
        }), now);
      });

      (payload.drafts || []).forEach((draft, index) => {
        const domain = draftDomain(draft, index);
        const key = domain.draftKey;
        const recordHash = hashRecord(domain);
        const meta = resolveMetadata(snapshots.drafts, key, recordHash, { now, preferredId: draft.syncId, branchId: draft.branchId });
        seen.drafts.add(key);
        insertDraft.run(
          index,
          meta.entityId,
          draft.patientName || null,
          draft.pid || null,
          draft.contact || null,
          draft.referredBy || null,
          draft.referringHospital || null,
          draft.staffName || null,
          JSON.stringify(draft.selectedServices || []),
          normalizeNumber(draft.discount),
          normalizeNumber(draft.total),
          draft.paymentMethod || 'cash',
          normalizeNumber(draft.amountPaid),
          normalizeNumber(draft.balance),
          draft.paymentStatus || 'full',
          JSON.stringify(draft.splitPayments || { cash: 0, pos: 0, transfer: 0 }),
          toIso(draft.lastSaved, draft.lastSaved || null),
          draft.billingStep || null,
          meta.branchId,
          meta.syncStatus,
          meta.createdAt,
          meta.updatedAt,
          meta.lastSyncedAt,
          meta.recordHash
        );
        if (enqueueSync) enqueueIfChanged(d, 'drafts', meta, buildPayloadFromRow('drafts', {
          uuid: meta.entityId,
          branch_id: meta.branchId,
          draft_order: index,
          patient_name: draft.patientName || null,
          pid: draft.pid || null,
          contact: draft.contact || null,
          referred_by: draft.referredBy || null,
          referring_hospital: draft.referringHospital || null,
          staff_name: draft.staffName || null,
          selected_services_json: JSON.stringify(draft.selectedServices || []),
          discount: normalizeNumber(draft.discount),
          total: normalizeNumber(draft.total),
          payment_method: draft.paymentMethod || 'cash',
          amount_paid: normalizeNumber(draft.amountPaid),
          balance: normalizeNumber(draft.balance),
          payment_status: draft.paymentStatus || 'full',
          split_payments_json: JSON.stringify(draft.splitPayments || { cash: 0, pos: 0, transfer: 0 }),
          last_saved: toIso(draft.lastSaved, draft.lastSaved || null),
          billing_step: draft.billingStep || null,
          sync_status: meta.syncStatus,
          created_at: meta.createdAt,
          updated_at: meta.updatedAt,
          last_synced_at: meta.lastSyncedAt,
          record_hash: meta.recordHash
        }), now);
      });

      (payload.expenses || []).forEach((rawExpense, index) => {
        const expense = expenseDomain(rawExpense);
        const key = String(expense.id || `EXP-${index + 1}`);
        const recordHash = hashRecord(expense);
        const meta = resolveMetadata(snapshots.expenses, key, recordHash, { now, preferredId: rawExpense.syncId, branchId: rawExpense.branchId });
        seen.expenses.add(key);
        insertExpense.run(key, meta.entityId, expense.date || now.slice(0, 10), expense.purpose || 'Expense', expense.category || 'Miscellaneous', expense.amount, expense.note || null, expense.createdBy || 'Unknown', expense.createdAt || null, index, meta.branchId, meta.syncStatus, meta.createdAt, meta.updatedAt, meta.lastSyncedAt, meta.recordHash);
        if (enqueueSync) enqueueIfChanged(d, 'expenses', meta, buildPayloadFromRow('expenses', {
          uuid: meta.entityId,
          branch_id: meta.branchId,
          id: key,
          date: expense.date || now.slice(0, 10),
          purpose: expense.purpose || 'Expense',
          category: expense.category || 'Miscellaneous',
          amount: expense.amount,
          note: expense.note || null,
          created_by: expense.createdBy || 'Unknown',
          created_at_source: expense.createdAt || null,
          sync_status: meta.syncStatus,
          created_at: meta.createdAt,
          updated_at: meta.updatedAt,
          last_synced_at: meta.lastSyncedAt,
          record_hash: meta.recordHash
        }), now);
      });

      const profile = payload.companyProfile || {};
      const profileRecord = profileDomain(profile);
      const profileHash = hashRecord(profileRecord);
      const profileMeta = resolveMetadata(snapshots.company_profile, '1', profileHash, { now, preferredId: profile.syncId, branchId: profile.branchId });
      seen.company_profile.add('1');
      insertProfile.run(profileMeta.entityId, profileRecord.name, profileRecord.address, profileRecord.email, profileRecord.contact, profileRecord.logo, profileMeta.branchId, profileMeta.syncStatus, profileMeta.createdAt, profileMeta.updatedAt, profileMeta.lastSyncedAt, profileMeta.recordHash);
      if (enqueueSync) enqueueIfChanged(d, 'company_profile', profileMeta, buildPayloadFromRow('company_profile', {
        uuid: profileMeta.entityId,
        branch_id: profileMeta.branchId,
        name: profileRecord.name,
        address: profileRecord.address,
        email: profileRecord.email,
        contact: profileRecord.contact,
        logo: profileRecord.logo,
        sync_status: profileMeta.syncStatus,
        created_at: profileMeta.createdAt,
        updated_at: profileMeta.updatedAt,
        last_synced_at: profileMeta.lastSyncedAt,
        record_hash: profileMeta.recordHash
      }), now);

      if (enqueueSync) enqueueMissingDeletes(d, snapshots, seen, now);
    });

    tx();
    try {
      d.pragma('wal_checkpoint(PASSIVE)');
    } catch (err) {
      // ignore checkpoint failures; SQLite will replay WAL on next open
    }
  }

  function mergeModuleSavePayload(data = {}) {
    if (!data || data.moduleData !== true) return data;
    const base = loadData();
    const merged = { ...base };
    const moduleKeys = new Set(Array.isArray(data.moduleKeys) ? data.moduleKeys : []);
    FULL_APP_DATA_KEYS.forEach((key) => {
      if (key === 'auditLog') return;
      if (moduleKeys.size && !moduleKeys.has(key)) return;
      if (hasOwn(data, key) && Array.isArray(data[key])) merged[key] = data[key];
    });
    if ((!moduleKeys.size || moduleKeys.has('companyProfile')) && data.companyProfile && typeof data.companyProfile === 'object') {
      merged.companyProfile = data.companyProfile;
    }
    if (Array.isArray(data.auditLog) && data.auditLog.length) {
      const seen = new Set((base.auditLog || []).map((entry) => [
        entry.syncId || '',
        entry.id || '',
        entry.timestamp || '',
        entry.action || '',
        entry.details || ''
      ].join('|')));
      const additions = data.auditLog.filter((entry) => {
        const key = [
          entry && (entry.syncId || ''),
          entry && (entry.id || ''),
          entry && (entry.timestamp || ''),
          entry && (entry.action || ''),
          entry && (entry.details || '')
        ].join('|');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      merged.auditLog = [...(base.auditLog || []), ...additions];
    }
    return merged;
  }

  function saveData(data, options = {}) {
    ensureInitialized();
    if (data && data.moduleData === true && String(data.moduleName || '').toLowerCase() === 'clinical-services') {
      return saveClinicalServicesData(data);
    }
    const payload = mergeModuleSavePayload(data || {});
    if (isUnsafePartialSavePayload(payload || {})) {
      console.warn(`[SAVE] Skipped unsafe partial save payload; refusing to overwrite relational tables. keys=${Object.keys(payload || {}).join(',')}`);
      return { success: false, skipped: true, reason: 'partial-payload-protection' };
    }
    if (hasOwn(payload || {}, 'expenses')) saveExpensesJsonCollection(payload.expenses);
    if (!Database) {
      atomicWriteJson(legacyFilePath, { appData: payload || {} });
      return { success: true };
    }
    writeRelationalData(payload || {}, options);
    return { success: true };
  }

  function saveDataAsync(data, options = {}) {
    return new Promise((resolve) => {
      setImmediate(() => {
        try {
          resolve(saveData(data, options));
        } catch (err) {
          console.error('[STORAGE] Failed to save relational data:', err.message);
          resolve({ success: false, error: err.message });
        }
      });
    });
  }

  function saveDataSync(data, options = {}) {
    return saveData(data, options);
  }

  function backupToFile(filePath) {
    const data = loadData();
    atomicWriteJson(filePath, data || {});
    return { success: true, path: filePath };
  }

  function restoreFromFile(filePath) {
    const json = readJsonSafe(filePath);
    const data = extractAppData(json);
    if (!data) {
      return { success: false, error: 'Invalid backup file' };
    }
    saveData(data);
    return { success: true };
  }

  function appendAuditRow(d, audit = {}, currentUser = {}, now = nowIso()) {
    const nextId = Number(d.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS id FROM audit_logs').get().id || 1);
    const nextOrder = Number(d.prepare('SELECT COALESCE(MAX(record_order), -1) + 1 AS record_order FROM audit_logs').get().record_order || 0);
    const row = {
      uuid: randomUuid(),
      id: nextId,
      timestamp: now,
      user: currentUser.fullName || currentUser.username || 'Unknown',
      role: currentUser.role || 'Unknown',
      action: audit.action || 'UPDATE_RECORD',
      details: audit.details || '',
      record_order: nextOrder,
      branch_id: getBranchId(currentUser.branchId),
      sync_status: 'pending',
      created_at: now,
      updated_at: now,
      last_synced_at: null
    };
    row.record_hash = hashRecord(auditDomain({ id: row.id, timestamp: row.timestamp, user: row.user, role: row.role, action: row.action, details: row.details }));
    d.prepare(`
      INSERT INTO audit_logs (
        uuid, id, timestamp, user, role, action, details, record_order, branch_id, sync_status,
        created_at, updated_at, last_synced_at, record_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(row.uuid, row.id, row.timestamp, row.user, row.role, row.action, row.details, row.record_order, row.branch_id, row.sync_status, row.created_at, row.updated_at, row.last_synced_at, row.record_hash);
    enqueueSyncJob(d, 'audit_logs', row.uuid, 'CREATE', buildPayloadFromRow('audit_logs', row), now);
    return mapAuditRow(row);
  }

  function orderHashFromRow(row) {
    return hashRecord(orderDomain({
      id: row.id,
      patientName: row.patient_name,
      pid: row.pid,
      discount: row.discount_present ? row.discount : undefined,
      total: row.total,
      status: row.status,
      referredBy: row.referred_by,
      referredHospital: row.referred_hospital_present ? row.referred_hospital : undefined,
      date: row.date,
      time: row.time,
      staffName: row.staff_name,
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      amountPaid: row.amount_paid,
      balance: row.balance,
      splitPayments: row.split_payments_present ? parseJsonValue(row.split_payments_json, null) : undefined
    }));
  }

  function enqueueUpdatedOrder(d, row, now) {
    const action = row.last_synced_at ? 'UPDATE' : 'CREATE';
    enqueueSyncJob(d, 'orders', row.uuid, action, buildPayloadFromRow('orders', row), now);
    enqueueOrderDerivedJobs(d, row, {
      entityId: row.uuid,
      branchId: row.branch_id,
      action,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastSyncedAt: row.last_synced_at,
      recordHash: row.record_hash
    }, now);
  }

  function createBilling(payload = {}) {
    ensureInitialized();
    if (!Database) return { success: false, error: 'SQLite storage is unavailable.' };

    const order = payload.order || {};
    const currentUser = payload.currentUser || {};
    const orderId = String(order.id || '').trim();
    const services = Array.isArray(order.services) ? order.services : [];
    if (!orderId) return { success: false, error: 'Billing order id is required.' };
    if (!String(order.patientName || '').trim() || !String(order.pid || '').trim()) {
      return { success: false, error: 'Patient name and PID are required.' };
    }
    if (!services.length) return { success: false, error: 'At least one billed service is required.' };

    const d = openDb();
    const now = nowIso();
    const branchId = getBranchId(order.branchId || currentUser.branchId);
    const orderDate = toIso(order.date, now);
    const splitPayments = order.splitPayments && typeof order.splitPayments === 'object' ? order.splitPayments : null;
    let savedAt = null;
    let removedDrafts = 0;

    const tx = d.transaction(() => {
      logBilling('TRANSACTION_BEGIN', `orderId=${orderId}`);
      if (d.prepare('SELECT 1 FROM orders WHERE id = ?').get(orderId)) {
        throw new Error('This billing order has already been saved.');
      }

      const patientContact = textOrNull(order.contact || order.phone);
      const existingPatient = d.prepare(`
        SELECT * FROM patients
        WHERE pid = ? OR (patient_name = ? AND COALESCE(contact, '') = COALESCE(?, ''))
        ORDER BY last_seen_at DESC
        LIMIT 1
      `).get(String(order.pid), String(order.patientName), patientContact);
      let patientId;
      let patientRow;
      if (existingPatient) {
        patientId = existingPatient.id;
        patientRow = {
          ...existingPatient,
          branch_id: branchId,
          pid: String(order.pid),
          patient_name: String(order.patientName),
          contact: patientContact || existingPatient.contact,
          last_seen_at: orderDate,
          sync_status: 'pending',
          updated_at: now
        };
        patientRow.record_hash = hashRecord(patientDomain({
          pid: patientRow.pid,
          patientName: patientRow.patient_name,
          contact: patientRow.contact,
          firstSeenAt: patientRow.first_seen_at,
          lastSeenAt: patientRow.last_seen_at
        }));
        d.prepare(`
          UPDATE patients
          SET branch_id = ?, pid = ?, patient_name = ?, contact = ?, last_seen_at = ?,
              sync_status = 'pending', updated_at = ?, record_hash = ?
          WHERE id = ?
        `).run(patientRow.branch_id, patientRow.pid, patientRow.patient_name, patientRow.contact, patientRow.last_seen_at, patientRow.updated_at, patientRow.record_hash, patientId);
      } else {
        patientId = randomUuid();
        patientRow = {
          id: patientId,
          branch_id: branchId,
          pid: String(order.pid),
          patient_name: String(order.patientName),
          contact: patientContact,
          first_seen_at: orderDate,
          last_seen_at: orderDate,
          sync_status: 'pending',
          created_at: now,
          updated_at: now,
          last_synced_at: null
        };
        patientRow.record_hash = hashRecord(patientDomain({
          pid: patientRow.pid,
          patientName: patientRow.patient_name,
          contact: patientRow.contact,
          firstSeenAt: patientRow.first_seen_at,
          lastSeenAt: patientRow.last_seen_at
        }));
        d.prepare(`
          INSERT INTO patients (
            id, branch_id, pid, patient_name, contact, first_seen_at, last_seen_at, sync_status,
            created_at, updated_at, last_synced_at, record_hash
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(patientRow.id, patientRow.branch_id, patientRow.pid, patientRow.patient_name, patientRow.contact, patientRow.first_seen_at, patientRow.last_seen_at, patientRow.sync_status, patientRow.created_at, patientRow.updated_at, patientRow.last_synced_at, patientRow.record_hash);
      }
      enqueueSyncJob(d, 'patients', patientId, existingPatient ? 'UPDATE' : 'CREATE', buildPayloadFromRow('patients', patientRow), now);

      const nextRecordOrder = Number(d.prepare('SELECT COALESCE(MAX(record_order), -1) + 1 AS record_order FROM orders').get().record_order || 0);
      const orderRow = {
        uuid: randomUuid(),
        patient_id: patientId,
        id: orderId,
        patient_name: String(order.patientName),
        pid: String(order.pid),
        discount: hasOwn(order, 'discount') ? normalizeNumber(order.discount) : null,
        discount_present: hasOwn(order, 'discount') ? 1 : 0,
        total: normalizeNumber(order.total),
        status: String(order.status || ''),
        referred_by: String(order.referredBy || 'Not Specified'),
        referred_hospital: hasOwn(order, 'referredHospital') ? String(order.referredHospital || '') : null,
        referred_hospital_present: hasOwn(order, 'referredHospital') ? 1 : 0,
        date: orderDate,
        time: String(order.time || ''),
        staff_name: String(order.staffName || currentUser.fullName || currentUser.username || ''),
        payment_method: String(order.paymentMethod || ''),
        payment_status: String(order.paymentStatus || ''),
        amount_paid: normalizeNumber(order.amountPaid),
        balance: normalizeNumber(order.balance),
        split_payments_json: splitPayments ? JSON.stringify(splitPayments) : null,
        split_payments_present: splitPayments ? 1 : 0,
        split_cash: splitPayments ? normalizeNumber(splitPayments.cash) : null,
        split_pos: splitPayments ? normalizeNumber(splitPayments.pos) : null,
        split_transfer: splitPayments ? normalizeNumber(splitPayments.transfer) : null,
        record_order: nextRecordOrder,
        branch_id: branchId,
        sync_status: 'pending',
        created_at: now,
        updated_at: now,
        last_synced_at: null
      };
      orderRow.record_hash = orderHashFromRow(orderRow);
      const inserted = d.prepare(`
        INSERT INTO orders (
          uuid, patient_id, id, patient_name, pid, discount, discount_present, total, status, referred_by,
          referred_hospital, referred_hospital_present, date, time, staff_name, payment_method, payment_status,
          amount_paid, balance, split_payments_json, split_payments_present, split_cash, split_pos, split_transfer,
          record_order, branch_id, sync_status, created_at, updated_at, last_synced_at, record_hash
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        orderRow.uuid, orderRow.patient_id, orderRow.id, orderRow.patient_name, orderRow.pid, orderRow.discount,
        orderRow.discount_present, orderRow.total, orderRow.status, orderRow.referred_by, orderRow.referred_hospital,
        orderRow.referred_hospital_present, orderRow.date, orderRow.time, orderRow.staff_name, orderRow.payment_method,
        orderRow.payment_status, orderRow.amount_paid, orderRow.balance, orderRow.split_payments_json,
        orderRow.split_payments_present, orderRow.split_cash, orderRow.split_pos, orderRow.split_transfer,
        orderRow.record_order, orderRow.branch_id, orderRow.sync_status, orderRow.created_at, orderRow.updated_at,
        orderRow.last_synced_at, orderRow.record_hash
      );
      orderRow.order_pk = inserted.lastInsertRowid;
      logBilling('ORDER_WRITTEN', `orderId=${orderId}`);
      enqueueSyncJob(d, 'orders', orderRow.uuid, 'CREATE', buildPayloadFromRow('orders', orderRow), now);

      const insertService = d.prepare(`
        INSERT INTO order_services (
          order_pk, order_id, order_uuid, uuid, line_index, name, category, price, branch_id, sync_status,
          created_at, updated_at, last_synced_at, record_hash
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      services.forEach((service, lineIndex) => {
        const serviceRow = {
          order_pk: orderRow.order_pk,
          order_id: orderId,
          order_uuid: orderRow.uuid,
          uuid: randomUuid(),
          line_index: lineIndex,
          name: String(service.name || ''),
          category: String(service.category || ''),
          price: normalizeNumber(service.price),
          branch_id: branchId,
          sync_status: 'pending',
          created_at: now,
          updated_at: now,
          last_synced_at: null
        };
        serviceRow.record_hash = hashRecord(serviceDomain(serviceRow, orderId, lineIndex));
        insertService.run(serviceRow.order_pk, serviceRow.order_id, serviceRow.order_uuid, serviceRow.uuid, serviceRow.line_index, serviceRow.name, serviceRow.category, serviceRow.price, serviceRow.branch_id, serviceRow.sync_status, serviceRow.created_at, serviceRow.updated_at, serviceRow.last_synced_at, serviceRow.record_hash);
        enqueueSyncJob(d, 'order_services', serviceRow.uuid, 'CREATE', buildPayloadFromRow('order_services', serviceRow), now);
      });
      logBilling('SERVICES_WRITTEN', `count=${services.length}`);

      // Payments and receipts are represented by the committed order row in the current schema.
      enqueueOrderDerivedJobs(d, orderRow, {
        entityId: orderRow.uuid,
        branchId: orderRow.branch_id,
        action: 'CREATE',
        createdAt: orderRow.created_at,
        updatedAt: orderRow.updated_at,
        lastSyncedAt: orderRow.last_synced_at,
        recordHash: orderRow.record_hash
      }, now);
      logBilling('PAYMENT_WRITTEN', 'order-payment-fields');

      const draftRows = d.prepare('SELECT * FROM drafts WHERE pid = ?').all(orderRow.pid);
      draftRows.forEach((draft) => enqueueDelete(d, 'drafts', {
        entityId: draft.uuid,
        branchId: draft.branch_id,
        recordHash: draft.record_hash
      }, now));
      if (draftRows.length) d.prepare('DELETE FROM drafts WHERE pid = ?').run(orderRow.pid);
      removedDrafts = draftRows.length;

      appendAuditRow(d, {
        action: 'CREATE_BILLING',
        details: `Created billing order ${orderId} for ${orderRow.patient_name}`
      }, currentUser, now);
      logBilling('AUDIT_WRITTEN', `orderId=${orderId}`);
      logBilling('SYNC_EVENT_QUEUED', `orderId=${orderId}`);
      savedAt = now;
    });

    try {
      tx();
      logBilling('COMMIT', `orderId=${orderId}`);
      return { success: true, orderId, savedAt, removedDrafts };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  function upsertDraft(payload = {}) {
    ensureInitialized();
    if (!Database) return { success: false, error: 'SQLite storage is unavailable.' };
    const draft = payload.draft || {};
    const currentUser = payload.currentUser || {};
    if (!String(draft.patientName || '').trim()) return { success: false, error: 'Draft patient name is required.' };

    const d = openDb();
    const now = nowIso();
    const requestedSyncId = isUuid(draft.syncId) ? draft.syncId : null;
    let savedDraft = null;
    let created = false;
    const tx = d.transaction(() => {
      logDraft('TRANSACTION_BEGIN', `operation=${requestedSyncId ? 'update' : 'upsert'}`);
      let existing = requestedSyncId ? d.prepare('SELECT * FROM drafts WHERE uuid = ?').get(requestedSyncId) : null;
      if (!existing) {
        existing = d.prepare('SELECT * FROM drafts WHERE pid = ? ORDER BY draft_order LIMIT 1').get(String(draft.pid || ''));
      }
      created = !existing;
      const draftOrder = existing
        ? existing.draft_order
        : Number(d.prepare('SELECT COALESCE(MAX(draft_order), -1) + 1 AS draft_order FROM drafts').get().draft_order || 0);
      const row = {
        draft_order: draftOrder,
        uuid: (existing && existing.uuid) || requestedSyncId || randomUuid(),
        patient_name: String(draft.patientName || ''),
        pid: String(draft.pid || ''),
        contact: textOrNull(draft.contact),
        referred_by: textOrNull(draft.referredBy),
        referring_hospital: textOrNull(draft.referringHospital),
        staff_name: textOrNull(draft.staffName),
        selected_services_json: JSON.stringify(Array.isArray(draft.selectedServices) ? draft.selectedServices : []),
        discount: normalizeNumber(draft.discount),
        total: normalizeNumber(draft.total),
        payment_method: String(draft.paymentMethod || 'cash'),
        amount_paid: normalizeNumber(draft.amountPaid),
        balance: normalizeNumber(draft.balance),
        payment_status: String(draft.paymentStatus || 'full'),
        split_payments_json: JSON.stringify(draft.splitPayments || { cash: 0, pos: 0, transfer: 0 }),
        last_saved: toIso(draft.lastSaved, now),
        billing_step: draft.billingStep == null ? null : normalizeNumber(draft.billingStep),
        branch_id: getBranchId(draft.branchId || currentUser.branchId || (existing && existing.branch_id)),
        sync_status: 'pending',
        created_at: (existing && existing.created_at) || now,
        updated_at: now,
        last_synced_at: existing ? existing.last_synced_at : null
      };
      row.record_hash = hashRecord(draftDomain({
        syncId: row.uuid,
        patientName: row.patient_name,
        pid: row.pid,
        contact: row.contact,
        referredBy: row.referred_by,
        referringHospital: row.referring_hospital,
        staffName: row.staff_name,
        selectedServices: parseJsonValue(row.selected_services_json, []),
        discount: row.discount,
        total: row.total,
        paymentMethod: row.payment_method,
        amountPaid: row.amount_paid,
        balance: row.balance,
        paymentStatus: row.payment_status,
        splitPayments: parseJsonValue(row.split_payments_json, { cash: 0, pos: 0, transfer: 0 }),
        lastSaved: row.last_saved,
        billingStep: row.billing_step
      }, row.draft_order));

      if (existing) {
        d.prepare(`
          UPDATE drafts
          SET uuid = ?, patient_name = ?, pid = ?, contact = ?, referred_by = ?, referring_hospital = ?, staff_name = ?,
              selected_services_json = ?, discount = ?, total = ?, payment_method = ?, amount_paid = ?, balance = ?,
              payment_status = ?, split_payments_json = ?, last_saved = ?, billing_step = ?, branch_id = ?,
              sync_status = 'pending', updated_at = ?, record_hash = ?
          WHERE draft_order = ?
        `).run(row.uuid, row.patient_name, row.pid, row.contact, row.referred_by, row.referring_hospital, row.staff_name,
          row.selected_services_json, row.discount, row.total, row.payment_method, row.amount_paid, row.balance,
          row.payment_status, row.split_payments_json, row.last_saved, row.billing_step, row.branch_id,
          row.updated_at, row.record_hash, row.draft_order);
      } else {
        d.prepare(`
          INSERT INTO drafts (
            draft_order, uuid, patient_name, pid, contact, referred_by, referring_hospital, staff_name,
            selected_services_json, discount, total, payment_method, amount_paid, balance, payment_status,
            split_payments_json, last_saved, billing_step, branch_id, sync_status, created_at, updated_at,
            last_synced_at, record_hash
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(row.draft_order, row.uuid, row.patient_name, row.pid, row.contact, row.referred_by, row.referring_hospital,
          row.staff_name, row.selected_services_json, row.discount, row.total, row.payment_method, row.amount_paid,
          row.balance, row.payment_status, row.split_payments_json, row.last_saved, row.billing_step, row.branch_id,
          row.sync_status, row.created_at, row.updated_at, row.last_synced_at, row.record_hash);
      }
      logDraft(created ? 'DRAFT_CREATED' : 'DRAFT_UPDATED', `uuid=${row.uuid}`);
      enqueueSyncJob(d, 'drafts', row.uuid, created ? 'CREATE' : 'UPDATE', buildPayloadFromRow('drafts', row), now);
      appendAuditRow(d, {
        action: created ? 'CREATE_DRAFT' : 'UPDATE_DRAFT',
        details: `${created ? 'Created' : 'Updated'} billing draft for ${row.patient_name}`
      }, currentUser, now);
      logDraft('AUDIT_AND_SYNC_QUEUED', `uuid=${row.uuid}`);
      savedDraft = mapDraftRow(row);
    });

    try {
      tx();
      logDraft('COMMIT', `created=${created}`);
      return { success: true, created, draft: savedDraft, savedAt: savedDraft.lastSaved };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  function deleteDraft(payload = {}) {
    ensureInitialized();
    if (!Database) return { success: false, error: 'SQLite storage is unavailable.' };
    const currentUser = payload.currentUser || {};
    const syncId = isUuid(payload.id || payload.syncId) ? String(payload.id || payload.syncId) : null;
    const pid = payload.pid == null ? null : String(payload.pid);
    if (!syncId && pid == null) return { success: false, error: 'Draft id is required.' };

    const d = openDb();
    const now = nowIso();
    let deletedIds = [];
    const tx = d.transaction(() => {
      logDraft('TRANSACTION_BEGIN', 'operation=delete');
      const rows = syncId
        ? d.prepare('SELECT * FROM drafts WHERE uuid = ?').all(syncId)
        : d.prepare('SELECT * FROM drafts WHERE pid = ?').all(pid);
      if (!rows.length) throw new Error('Draft not found.');
      rows.forEach((row) => enqueueDelete(d, 'drafts', {
        entityId: row.uuid,
        branchId: row.branch_id,
        recordHash: row.record_hash
      }, now));
      if (syncId) d.prepare('DELETE FROM drafts WHERE uuid = ?').run(syncId);
      else d.prepare('DELETE FROM drafts WHERE pid = ?').run(pid);
      deletedIds = rows.map((row) => row.uuid);
      appendAuditRow(d, {
        action: 'DELETE_DRAFT',
        details: `Deleted billing draft for ${rows[0].patient_name || 'Unknown Patient'}`
      }, currentUser, now);
      logDraft('DRAFT_DELETED', `count=${rows.length}`);
    });

    try {
      tx();
      logDraft('COMMIT', `operation=delete count=${deletedIds.length}`);
      return { success: true, deletedIds };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  function updateRecordOrder(payload = {}) {
    ensureInitialized();
    if (!Database) return { success: false, error: 'SQLite storage is unavailable.' };
    const order = payload.order || {};
    const audit = payload.audit || {};
    const currentUser = payload.currentUser || {};
    const id = String(order.id || '');
    if (!id) return { success: false, error: 'Record id is required.' };
    const d = openDb();
    const now = nowIso();
    let updatedOrder = null;
    let auditRow = null;
    const tx = d.transaction(() => {
      const existing = d.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      if (!existing) throw new Error('Record not found.');
      const splitPayments = order.paymentMethod === 'split' ? (order.splitPayments || { cash: 0, pos: 0, transfer: 0 }) : null;
      d.prepare(`
        UPDATE orders
        SET status = ?, payment_method = ?, payment_status = ?, amount_paid = ?, balance = ?,
            split_payments_json = ?, split_payments_present = ?, split_cash = ?, split_pos = ?, split_transfer = ?,
            sync_status = 'pending', updated_at = ?
        WHERE id = ?
      `).run(
        order.status || existing.status,
        order.paymentMethod || existing.payment_method,
        order.paymentStatus || existing.payment_status,
        normalizeNumber(order.amountPaid),
        normalizeNumber(order.balance),
        splitPayments ? JSON.stringify(splitPayments) : null,
        splitPayments ? 1 : 0,
        splitPayments ? normalizeNumber(splitPayments.cash) : null,
        splitPayments ? normalizeNumber(splitPayments.pos) : null,
        splitPayments ? normalizeNumber(splitPayments.transfer) : null,
        now,
        id
      );
      const row = d.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      row.record_hash = orderHashFromRow(row);
      d.prepare('UPDATE orders SET record_hash = ? WHERE order_pk = ?').run(row.record_hash, row.order_pk);
      enqueueUpdatedOrder(d, row, now);
      auditRow = appendAuditRow(d, audit, currentUser, now);
      const serviceStmt = d.prepare('SELECT * FROM order_services WHERE order_pk = ? ORDER BY line_index');
      updatedOrder = mapOrderRow(row, serviceStmt);
    });
    try {
      tx();
      return { success: true, order: updatedOrder, audit: auditRow };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  function mapPaymentRow(row) {
    return {
      id: row.id,
      status: row.status,
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      amountPaid: row.amount_paid,
      balance: row.balance,
      splitPayments: row.split_payments_present ? parseJsonValue(row.split_payments_json, { cash: 0, pos: 0, transfer: 0 }) : null
    };
  }

  function updatePayment(payload = {}) {
    ensureInitialized();
    if (!Database) return { success: false, error: 'SQLite storage is unavailable.' };
    const id = String(payload.id || '');
    if (!id) return { success: false, error: 'Record id is required.' };
    const payment = payload.payment || {};
    const audit = payload.audit || {};
    const currentUser = payload.currentUser || {};
    const d = openDb();
    const now = nowIso();
    const transactionStartedAt = Date.now();
    let savedPayment = null;
    let auditRow = null;
    let unchanged = false;
    const tx = d.transaction(() => {
      logPayment('TRANSACTION_BEGIN', `id=${id}`);
      const existing = d.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      if (!existing) throw new Error('Record not found.');

      const paymentMethod = payment.paymentMethod || existing.payment_method;
      const status = payment.status || existing.status;
      const paymentStatus = payment.paymentStatus || existing.payment_status;
      const amountPaid = Object.prototype.hasOwnProperty.call(payment, 'amountPaid')
        ? normalizeNumber(payment.amountPaid)
        : normalizeNumber(existing.amount_paid);
      const balance = Object.prototype.hasOwnProperty.call(payment, 'balance')
        ? normalizeNumber(payment.balance)
        : normalizeNumber(existing.balance);
      const splitPayments = paymentMethod === 'split'
        ? (payment.splitPayments || { cash: 0, pos: 0, transfer: 0 })
        : null;
      const existingSplitPayments = existing.split_payments_present
        ? parseJsonValue(existing.split_payments_json, { cash: 0, pos: 0, transfer: 0 })
        : null;
      const splitPaymentJson = splitPayments ? JSON.stringify(splitPayments) : null;
      const existingSplitPaymentJson = existingSplitPayments ? JSON.stringify(existingSplitPayments) : null;

      // The payment command is absolute rather than additive. A repeated IPC
      // request therefore cannot charge the same amount twice, and an identical
      // retry avoids extra audit and future-sync work.
      if (
        status === existing.status &&
        paymentMethod === existing.payment_method &&
        paymentStatus === existing.payment_status &&
        amountPaid === normalizeNumber(existing.amount_paid) &&
        balance === normalizeNumber(existing.balance) &&
        splitPaymentJson === existingSplitPaymentJson
      ) {
        unchanged = true;
        savedPayment = mapPaymentRow(existing);
        return;
      }

      d.prepare(`
        UPDATE orders
        SET status = ?, payment_method = ?, payment_status = ?, amount_paid = ?, balance = ?,
            split_payments_json = ?, split_payments_present = ?, split_cash = ?, split_pos = ?, split_transfer = ?,
            sync_status = 'pending', updated_at = ?
        WHERE id = ?
      `).run(
        status,
        paymentMethod,
        paymentStatus,
        amountPaid,
        balance,
        splitPaymentJson,
        splitPayments ? 1 : 0,
        splitPayments ? normalizeNumber(splitPayments.cash) : null,
        splitPayments ? normalizeNumber(splitPayments.pos) : null,
        splitPayments ? normalizeNumber(splitPayments.transfer) : null,
        now,
        id
      );
      logPayment('ORDER_WRITTEN', `id=${id}`);
      const row = d.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      row.record_hash = orderHashFromRow(row);
      d.prepare('UPDATE orders SET record_hash = ? WHERE order_pk = ?').run(row.record_hash, row.order_pk);
      enqueueUpdatedOrder(d, row, now);
      logPayment('SYNC_EVENT_QUEUED', `id=${id}`);
      auditRow = appendAuditRow(d, audit, currentUser, now);
      logPayment('AUDIT_WRITTEN', `id=${id}`);
      savedPayment = mapPaymentRow(row);
    });
    try {
      tx();
      logPayment('COMMIT', `id=${id} duration=${Date.now() - transactionStartedAt}ms unchanged=${unchanged}`);
      return { success: true, unchanged, payment: savedPayment, audit: auditRow };
    } catch (error) {
      logPayment('ROLLBACK', `id=${id} error=${error.message}`);
      return { success: false, error: error.message };
    }
  }

  function mutateEntity(payload = {}) {
    ensureInitialized();
    if (!Database) return { success: false, error: 'SQLite storage is unavailable.' };
    const entity = String(payload.entity || '');
    const operation = String(payload.operation || '');
    const currentUser = payload.currentUser || {};
    const audit = payload.audit || {};
    const configs = {
      inventory: { table: 'inventory', key: 'id', fields: ['id', 'name', 'category', 'price'], map: mapInventoryRow },
      pr: { table: 'pr_contacts', key: 'id', fields: ['id', 'name', 'phone', 'hospital'], map: (row) => ({ id: row.id, syncId: row.uuid, branchId: row.branch_id, syncStatus: row.sync_status, name: row.name, phone: row.phone, hospital: row.hospital }) },
      expense: { table: 'expenses', key: 'id', fields: ['id', 'date', 'purpose', 'category', 'amount', 'note', 'createdBy', 'createdAt'], map: (row) => ({ id: row.id, syncId: row.uuid, branchId: row.branch_id, syncStatus: row.sync_status, date: row.date, purpose: row.purpose, category: row.category, amount: row.amount, note: row.note || '', createdBy: row.created_by, createdAt: row.created_at_source || row.created_at }) },
      user: { table: 'users', key: 'username', fields: ['username', 'password', 'role', 'fullName'], map: mapUserRow },
      profile: { table: 'company_profile', key: 'id', fields: ['name', 'address', 'email', 'contact', 'logo'], map: mapCompanyProfileRow }
    };
    const forbiddenSnapshotKeys = ['appData', 'users', 'orders', 'inventory', 'prList', 'drafts', 'expenses', 'auditLog', 'specialists', 'records'];
    if (!payload || typeof payload !== 'object' || !payload.item || typeof payload.item !== 'object' || Array.isArray(payload.item) || forbiddenSnapshotKeys.some((key) => Object.prototype.hasOwnProperty.call(payload, key))) {
      return { success: false, error: 'Targeted mutation requires one item and cannot include an application snapshot.' };
    }
    const config = configs[entity];
    if (!config || !['create', 'update', 'delete'].includes(operation)) return { success: false, error: 'Unsupported targeted mutation.' };
    if (entity !== 'profile' && !(currentUser.role === 'Admin' || (entity === 'inventory' && currentUser.role === 'Staff'))) {
      return { success: false, code: 'permission-denied', error: 'You do not have permission for this mutation.' };
    }
    const item = payload.item || {};
    const keyValue = entity === 'profile' ? 1 : String(payload.id ?? item[config.key] ?? '');
    if (!keyValue) return { success: false, error: 'Entity identifier is required.' };
    const d = openDb(); const now = nowIso(); let resultItem = null; let auditRow = null;
    const tx = d.transaction(() => {
      const where = entity === 'profile' ? 'id = 1' : `${config.key} = ?`;
      const existing = d.prepare(`SELECT * FROM ${config.table} WHERE ${where}`).get(...(entity === 'profile' ? [] : [keyValue]));
      if (operation === 'create' && existing) throw new Error('Entity already exists.');
      if (operation !== 'create' && !existing) { const error = new Error('Entity not found.'); error.code = 'not-found'; throw error; }
      if (operation === 'delete') {
        enqueueDelete(d, config.table, { entityId: existing.uuid || existing.id, branchId: existing.branch_id, recordHash: existing.record_hash }, now);
        d.prepare(`DELETE FROM ${config.table} WHERE ${where}`).run(...(entity === 'profile' ? [] : [keyValue]));
        resultItem = { id: entity === 'profile' ? 1 : existing[config.key], syncId: existing.uuid || existing.id };
      } else {
        const row = { ...(existing || {}), ...item };
        const uuid = existing?.uuid || existing?.id || randomUuid();
        const branchId = existing?.branch_id || getBranchId(currentUser.branchId);
        const order = entity === 'profile' ? 0 : (existing?.record_order ?? Number(d.prepare(`SELECT COALESCE(MAX(record_order), -1) + 1 AS value FROM ${config.table}`).get().value || 0));
        const values = entity === 'inventory' ? [row.id, uuid, row.name, row.category, normalizeNumber(row.price), order, branchId, 'pending', existing?.created_at || now, now, existing?.last_synced_at || null, null]
          : entity === 'pr' ? [row.id, uuid, row.name, row.phone || 'N/A', row.hospital || '', row.hospital ? 1 : 0, order, branchId, 'pending', existing?.created_at || now, now, existing?.last_synced_at || null, null]
          : entity === 'expense' ? [row.id, uuid, row.date, row.purpose, row.category, normalizeNumber(row.amount), row.note || '', row.createdBy, row.createdAt || now, order, branchId, 'pending', existing?.created_at || now, now, existing?.last_synced_at || null, null]
          : entity === 'user' ? [existing?.id || randomUuid(), row.username, row.password, row.role, row.fullName, order, branchId, 'pending', existing?.created_at || now, now, existing?.last_synced_at || null, null]
          : [uuid, row.name, row.address, row.email, row.contact, row.logo || '', branchId, 'pending', existing?.created_at || now, now, existing?.last_synced_at || null, null];
        const inserts = { inventory: 'INSERT INTO inventory (id,uuid,name,category,price,record_order,branch_id,sync_status,created_at,updated_at,last_synced_at,record_hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', pr: 'INSERT INTO pr_contacts (id,uuid,name,phone,hospital,hospital_present,record_order,branch_id,sync_status,created_at,updated_at,last_synced_at,record_hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', expense: 'INSERT INTO expenses (id,uuid,date,purpose,category,amount,note,created_by,created_at_source,record_order,branch_id,sync_status,created_at,updated_at,last_synced_at,record_hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', user: 'INSERT INTO users (id,username,password,role,full_name,record_order,branch_id,sync_status,created_at,updated_at,last_synced_at,record_hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', profile: 'INSERT INTO company_profile (id,uuid,name,address,email,contact,logo,branch_id,sync_status,created_at,updated_at,last_synced_at,record_hash) VALUES (1,?,?,?,?,?,?,?,?,?,?,?,?)' };
        if (existing) { d.prepare(`DELETE FROM ${config.table} WHERE ${where}`).run(...(entity === 'profile' ? [] : [keyValue])); }
        const hash = hashRecord(values); values[values.length - 1] = hash; d.prepare(inserts[entity]).run(...values);
        const saved = d.prepare(`SELECT * FROM ${config.table} WHERE ${entity === 'profile' ? 'id = 1' : `${config.key} = ?`}`).get(...(entity === 'profile' ? [] : [row[config.key]]));
        enqueueSyncJob(d, config.table, saved.uuid || saved.id, existing ? 'UPDATE' : 'CREATE', buildPayloadFromRow(config.table, saved), now);
        resultItem = config.map(saved);
      }
      auditRow = appendAuditRow(d, audit, currentUser, now);
    });
    try { tx(); return { success: true, item: resultItem, audit: auditRow }; }
    catch (error) { return { success: false, code: error.code || 'mutation-failed', error: error.message }; }
  }

  // Clinical Services predates the general entity tables, so its rows are kept in
  // dedicated SQLite tables.  This is intentionally an allowlisted command, not a
  // generic module-data save: callers may submit one specialist, record, or draft.
  function mutateClinicalServices(payload = {}) {
    ensureInitialized();
    if (!Database) return { success: false, error: 'SQLite storage is unavailable.' };
    const operation = String(payload.operation || '');
    const allowed = new Set(['create-specialist', 'update-specialist', 'delete-specialist', 'upsert-draft', 'delete-draft', 'create-record', 'update-record', 'delete-record']);
    const snapshotKeys = ['appData', 'specialists', 'records', 'drafts', 'auditLog', 'orders', 'inventory', 'users', 'expenses', 'prList'];
    if (!allowed.has(operation) || !payload || typeof payload !== 'object' || snapshotKeys.some((key) => Object.prototype.hasOwnProperty.call(payload, key))) {
      return { success: false, error: 'Unsupported Clinical Services mutation.' };
    }
    const specialist = payload.specialist;
    const draft = payload.draft;
    const record = payload.record;
    const target = operation.includes('specialist') ? specialist : (operation.includes('draft') ? draft : record);
    if ((operation.startsWith('create-') || operation.startsWith('update-') || operation === 'upsert-draft') && (!target || typeof target !== 'object' || Array.isArray(target))) {
      return { success: false, error: 'Clinical Services mutation requires one target row.' };
    }
    const id = String(payload.id || target?.id || '');
    if (!id) return { success: false, error: 'Clinical Services entity identifier is required.' };
    const d = openDb();
    const now = nowIso();
    let item = null;
    const parseSetting = (key) => parseJsonValue((d.prepare('SELECT value_json FROM clinical_settings WHERE key = ?').get(key) || {}).value_json, []);
    const putSetting = (key, value) => d.prepare(`INSERT INTO clinical_settings (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`).run(key, JSON.stringify(value), now);
    const nextOrder = (table) => Number(d.prepare(`SELECT COALESCE(MAX(record_order), -1) + 1 AS value FROM ${table}`).get().value || 0);
    const writeSpecialist = (value, existing) => {
      const config = { ...value }; delete config.id; delete config.name; delete config.status;
      const row = [id, String(value.name || id), String(value.status || 'Active'), JSON.stringify(config), existing ? existing.record_order : nextOrder('clinical_specialists'), existing ? existing.created_at : now, now];
      if (existing) d.prepare('UPDATE clinical_specialists SET name = ?, status = ?, config_json = ?, updated_at = ? WHERE id = ?').run(row[1], row[2], row[3], now, id);
      else d.prepare('INSERT INTO clinical_specialists (id, name, status, config_json, record_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(...row);
      item = { ...value, id };
    };
    const writeDraft = (value, existing) => {
      const row = [id, String(value.specialistId || ''), JSON.stringify({ ...value, id }), String(value.patientName || ''), String(value.pid || ''), String(value.lastSaved || ''), Number(value.billingStep || 1), existing ? existing.record_order : nextOrder('clinical_drafts'), existing ? existing.created_at : now, now];
      if (existing) d.prepare('UPDATE clinical_drafts SET specialist_id = ?, draft_json = ?, patient_name = ?, pid = ?, last_saved = ?, billing_step = ?, updated_at = ? WHERE id = ?').run(row[1], row[2], row[3], row[4], row[5], row[6], now, id);
      else d.prepare('INSERT INTO clinical_drafts (id, specialist_id, draft_json, patient_name, pid, last_saved, billing_step, record_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(...row);
      item = { ...value, id };
    };
    const writeRecord = (value, existing) => {
      const row = [id, String(value.specialistId || ''), JSON.stringify({ ...value, id }), String(value.date || ''), String(value.time || ''), String(value.receiptNumber || ''), existing ? existing.record_order : nextOrder('clinical_billing_records'), existing ? existing.created_at : now, now];
      if (existing) d.prepare('UPDATE clinical_billing_records SET specialist_id = ?, order_json = ?, date = ?, time = ?, receipt_number = ?, updated_at = ? WHERE id = ?').run(row[1], row[2], row[3], row[4], row[5], now, id);
      else d.prepare('INSERT INTO clinical_billing_records (id, specialist_id, order_json, date, time, receipt_number, record_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(...row);
      item = { ...value, id };
    };
    const tx = d.transaction(() => {
      if (operation === 'create-specialist' || operation === 'update-specialist') {
        const existing = d.prepare('SELECT * FROM clinical_specialists WHERE id = ?').get(id);
        if (operation === 'create-specialist' && existing) throw new Error('Clinical specialist already exists.');
        if (operation === 'update-specialist' && !existing) throw new Error('Clinical specialist was not found.');
        writeSpecialist(specialist, existing);
      } else if (operation === 'delete-specialist') {
        const existing = d.prepare('SELECT * FROM clinical_specialists WHERE id = ?').get(id);
        if (!existing) throw new Error('Clinical specialist was not found.');
        d.prepare('DELETE FROM clinical_billing_records WHERE specialist_id = ?').run(id);
        d.prepare('DELETE FROM clinical_drafts WHERE specialist_id = ?').run(id);
        d.prepare('DELETE FROM clinical_specialists WHERE id = ?').run(id);
        putSetting('deletedSpecialistIds', Array.from(new Set([...parseSetting('deletedSpecialistIds').map(String), id])));
        item = { id };
      } else if (operation === 'upsert-draft') {
        const existing = d.prepare('SELECT * FROM clinical_drafts WHERE id = ?').get(id);
        writeDraft(draft, existing);
      } else if (operation === 'delete-draft') {
        const existing = d.prepare('SELECT * FROM clinical_drafts WHERE id = ?').get(id);
        if (!existing) throw new Error('Clinical draft was not found.');
        d.prepare('DELETE FROM clinical_drafts WHERE id = ?').run(id); item = { id };
      } else if (operation === 'create-record' || operation === 'update-record') {
        const existing = d.prepare('SELECT * FROM clinical_billing_records WHERE id = ?').get(id);
        if (operation === 'create-record' && existing) throw new Error('Clinical billing record already exists.');
        if (operation === 'update-record' && !existing) throw new Error('Clinical billing record was not found.');
        writeRecord(record, existing);
        if (operation === 'create-record' && payload.removeDraftPid) d.prepare('DELETE FROM clinical_drafts WHERE specialist_id = ? AND pid = ?').run(String(record.specialistId || ''), String(payload.removeDraftPid));
      } else if (operation === 'delete-record') {
        const existing = d.prepare('SELECT * FROM clinical_billing_records WHERE id = ?').get(id);
        if (!existing) throw new Error('Clinical billing record was not found.');
        d.prepare('DELETE FROM clinical_billing_records WHERE id = ?').run(id);
        putSetting('deletedRecordIds', Array.from(new Set([...parseSetting('deletedRecordIds').map(String), id])));
        if (payload.auditEntry && typeof payload.auditEntry === 'object' && !Array.isArray(payload.auditEntry)) putSetting('auditLog', [payload.auditEntry, ...parseSetting('auditLog')]);
        item = { id };
      }
    });
    try { tx(); return { success: true, item }; }
    catch (error) { return { success: false, error: error.message, code: 'clinical-mutation-failed' }; }
  }

  function deleteRecordOrder(payload = {}) {
    ensureInitialized();
    if (!Database) return { success: false, error: 'SQLite storage is unavailable.' };
    const id = String(payload.id || '');
    if (!id) return { success: false, error: 'Record id is required.' };
    const audit = payload.audit || {};
    const currentUser = payload.currentUser || {};
    if (!(currentUser.role === 'Admin' || currentUser.role === 'Staff')) {
      return { success: false, code: 'permission-denied', error: 'Only admins and staff can delete patient records.' };
    }
    const d = openDb();
    const now = nowIso();
    const transactionStartedAt = Date.now();
    let deleted = null;
    let auditRow = null;
    const tx = d.transaction(() => {
      logRecordDelete('TRANSACTION_BEGIN', `id=${id}`);
      const row = d.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      if (!row) {
        const error = new Error('Record not found.');
        error.code = 'not-found';
        throw error;
      }
      const services = d.prepare('SELECT * FROM order_services WHERE order_pk = ?').all(row.order_pk);
      services.forEach((service) => {
        enqueueDelete(d, 'order_services', {
          entityId: service.uuid,
          branchId: service.branch_id,
          recordHash: service.record_hash
        }, now);
      });
      enqueueDelete(d, 'orders', {
        entityId: row.uuid,
        branchId: row.branch_id,
        recordHash: row.record_hash
      }, now);
      logRecordDelete('SYNC_DELETE_EVENTS_QUEUED', `id=${id} services=${services.length}`);
      d.prepare('DELETE FROM order_services WHERE order_pk = ?').run(row.order_pk);
      logRecordDelete('SERVICES_DELETED', `id=${id} count=${services.length}`);
      d.prepare('DELETE FROM orders WHERE order_pk = ?').run(row.order_pk);
      logRecordDelete('ORDER_DELETED', `id=${id}`);
      auditRow = appendAuditRow(d, audit, currentUser, now);
      logRecordDelete('AUDIT_WRITTEN', `id=${id}`);
      deleted = { id: row.id, syncId: row.uuid, serviceCount: services.length };
    });
    try {
      tx();
      logRecordDelete('COMMIT', `id=${id} duration=${Date.now() - transactionStartedAt}ms`);
      return { success: true, deleted, audit: auditRow };
    } catch (error) {
      logRecordDelete('ROLLBACK', `id=${id} error=${error.message}`);
      return { success: false, code: error.code || 'delete-failed', error: error.message };
    }
  }

  function createUserAccount(payload = {}) {
    ensureInitialized();
    if (!Database) return { success: false, error: 'SQLite storage is unavailable.' };
    const user = payload.user || {};
    const audit = payload.audit || {};
    const currentUser = payload.currentUser || user;
    const username = String(user.username || '').trim();
    if (!username) return { success: false, error: 'Username is required.' };
    const d = openDb();
    const now = nowIso();
    let createdUser = null;
    let auditRow = null;
    const tx = d.transaction(() => {
      const existing = d.prepare('SELECT id FROM users WHERE lower(username) = lower(?)').get(username);
      if (existing) throw new Error('This username already exists. Please choose a different one.');
      const nextOrder = Number(d.prepare('SELECT COALESCE(MAX(record_order), -1) + 1 AS record_order FROM users').get().record_order || 0);
      const row = {
        id: randomUuid(),
        username,
        password: String(user.password || ''),
        role: String(user.role || 'Staff'),
        full_name: String(user.fullName || user.full_name || username),
        record_order: nextOrder,
        branch_id: getBranchId(user.branchId),
        sync_status: 'pending',
        created_at: now,
        updated_at: now,
        last_synced_at: null
      };
      row.record_hash = hashRecord(userDomain({ username: row.username, password: row.password, role: row.role, fullName: row.full_name }));
      d.prepare(`
        INSERT INTO users (
          id, username, password, role, full_name, record_order, branch_id, sync_status,
          created_at, updated_at, last_synced_at, record_hash
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(row.id, row.username, row.password, row.role, row.full_name, row.record_order, row.branch_id, row.sync_status, row.created_at, row.updated_at, row.last_synced_at, row.record_hash);
      enqueueSyncJob(d, 'users', row.id, 'CREATE', buildPayloadFromRow('users', row), now);
      auditRow = appendAuditRow(d, audit, currentUser, now);
      createdUser = mapUserRow(row);
    });
    try {
      tx();
      return { success: true, user: createdUser, audit: auditRow };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  function activeQueueExists(d, entityType, entityId) {
    return Boolean(d.prepare(`
      SELECT id
      FROM sync_queue
      WHERE entity_type = ?
        AND entity_id = ?
        AND status IN ('PENDING', 'PROCESSING', 'FAILED')
      LIMIT 1
    `).get(entityType, entityId));
  }

  function updateRecordHashIfMissing(d, entityType, row) {
    if (row.record_hash) return row.record_hash;
    let domain;
    if (entityType === 'users') domain = userDomain({ username: row.username, password: row.password, role: row.role, fullName: row.full_name });
    else if (entityType === 'pr_contacts') domain = prDomain({ id: row.id, name: row.name, phone: row.phone, hospital: row.hospital_present ? row.hospital : undefined });
    else if (entityType === 'inventory') domain = inventoryDomain(row);
    else if (entityType === 'patients') domain = patientDomain({ pid: row.pid, patientName: row.patient_name, contact: row.contact, firstSeenAt: row.first_seen_at, lastSeenAt: row.last_seen_at });
    else if (entityType === 'orders') domain = orderDomain({
      id: row.id,
      patientName: row.patient_name,
      pid: row.pid,
      discount: row.discount_present ? row.discount : undefined,
      total: row.total,
      status: row.status,
      referredBy: row.referred_by,
      referredHospital: row.referred_hospital_present ? row.referred_hospital : undefined,
      date: row.date,
      time: row.time,
      staffName: row.staff_name,
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      amountPaid: row.amount_paid,
      balance: row.balance,
      splitPayments: row.split_payments_present ? parseJsonValue(row.split_payments_json, null) : undefined
    });
    else if (entityType === 'order_services') domain = serviceDomain(row, row.order_id, row.line_index);
    else if (entityType === 'expenses') domain = expenseDomain({ id: row.id, date: row.date, purpose: row.purpose, category: row.category, amount: row.amount, note: row.note, createdBy: row.created_by, createdAt: row.created_at_source });
    else if (entityType === 'audit_logs') domain = auditDomain({ id: row.id, timestamp: row.timestamp, user: row.user, role: row.role, action: row.action, details: row.details });
    else if (entityType === 'drafts') domain = draftDomain({
      syncId: row.uuid,
      patientName: row.patient_name,
      pid: row.pid,
      contact: row.contact,
      referredBy: row.referred_by,
      referringHospital: row.referring_hospital,
      staffName: row.staff_name,
      selectedServices: parseJsonValue(row.selected_services_json, []),
      discount: row.discount,
      total: row.total,
      paymentMethod: row.payment_method,
      amountPaid: row.amount_paid,
      balance: row.balance,
      paymentStatus: row.payment_status,
      splitPayments: parseJsonValue(row.split_payments_json, { cash: 0, pos: 0, transfer: 0 }),
      lastSaved: row.last_saved,
      billingStep: row.billing_step
    }, row.draft_order);
    else if (entityType === 'company_profile') domain = profileDomain(row);
    const recordHash = hashRecord(domain || row);
    const table = localTableForEntity(entityType);
    const idColumn = localIdColumnForEntity(entityType);
    if (table && idColumn) d.prepare(`UPDATE ${table} SET record_hash = ? WHERE ${idColumn} = ?`).run(recordHash, row[idColumn]);
    return recordHash;
  }

  function localTableForEntity(entityType) {
    return ({
      users: 'users',
      pr_contacts: 'pr_contacts',
      inventory: 'inventory',
      patients: 'patients',
      orders: 'orders',
      order_services: 'order_services',
      expenses: 'expenses',
      audit_logs: 'audit_logs',
      drafts: 'drafts',
      company_profile: 'company_profile'
    })[entityType] || null;
  }

  function localIdColumnForEntity(entityType) {
    return ({
      users: 'id',
      pr_contacts: 'uuid',
      inventory: 'uuid',
      patients: 'id',
      orders: 'uuid',
      order_services: 'uuid',
      expenses: 'uuid',
      audit_logs: 'uuid',
      drafts: 'uuid',
      company_profile: 'uuid'
    })[entityType] || null;
  }

  function selectPendingRows(d, entityType, limit) {
    const table = localTableForEntity(entityType);
    const idColumn = localIdColumnForEntity(entityType);
    if (!table || !idColumn || !tableExists(d, table)) return [];
    return d.prepare(`
      SELECT *
      FROM ${table}
      WHERE sync_status IN ('pending', 'failed')
      ORDER BY updated_at ASC
      LIMIT ?
    `).all(limit);
  }

  function enqueuePendingRecords(options = {}) {
    ensureInitialized();
    if (!Database) return { enqueued: 0 };
    const d = openDb();
    const max = Math.max(1, Number(options.limit || 100));
    const now = nowIso();
    let enqueued = 0;
    const tx = d.transaction(() => {
      for (const entityType of SYNCABLE_ENTITY_TYPES) {
        if (enqueued >= max) break;
        const rows = selectPendingRows(d, entityType, max - enqueued);
        for (const row of rows) {
          const idColumn = localIdColumnForEntity(entityType);
          const entityId = row[idColumn];
          if (!entityId || activeQueueExists(d, entityType, entityId)) continue;
          const recordHash = updateRecordHashIfMissing(d, entityType, row);
          row.record_hash = recordHash;
          const payload = buildPayloadFromRow(entityType, row);
          if (!payload) continue;
          enqueueSyncJob(d, entityType, entityId, row.last_synced_at ? 'UPDATE' : 'CREATE', payload, now);
          if (entityType === 'orders') enqueueOrderDerivedJobs(d, row, {
            entityId,
            branchId: row.branch_id,
            action: row.last_synced_at ? 'UPDATE' : 'CREATE',
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            lastSyncedAt: row.last_synced_at,
            recordHash
          }, now);
          enqueued += 1;
          if (enqueued >= max) break;
        }
      }
    });
    tx();
    return { enqueued };
  }

  function listPendingSyncJobs(limit = 50) {
    ensureInitialized();
    if (!Database) return [];
    const d = openDb();
    const now = nowIso();
    return d.prepare(`
      SELECT *
      FROM sync_queue
      WHERE status IN ('PENDING', 'FAILED')
        AND (next_attempt_at IS NULL OR next_attempt_at <= ?)
      ORDER BY created_at ASC, rowid ASC
      LIMIT ?
    `).all(now, Math.max(1, Number(limit || 50))).map((row) => ({
      ...row,
      payload: parseJsonValue(row.payload, null)
    }));
  }

  function markSyncJobProcessing(id) {
    ensureInitialized();
    if (!Database) return { success: false };
    const d = openDb();
    const now = nowIso();
    const job = d.prepare('SELECT * FROM sync_queue WHERE id = ?').get(id);
    if (!job) return { success: false, error: 'Sync job not found' };
    d.prepare(`
      UPDATE sync_queue
      SET status = 'PROCESSING', locked_at = ?, updated_at = ?
      WHERE id = ? AND status IN ('PENDING', 'FAILED', 'PROCESSING')
    `).run(now, now, id);
    updateEntitySyncStatus(d, job.entity_type, job.entity_id, 'syncing', null, parseJsonValue(job.payload, {}));
    return { success: true };
  }

  function updateEntitySyncStatus(d, entityType, entityId, status, syncedAt, payload = {}) {
    const table = localTableForEntity(entityType);
    const idColumn = localIdColumnForEntity(entityType);
    if (!table || !idColumn || !tableExists(d, table)) return;
    const recordHash = payload && payload.recordHash;
    const nextStatus = normalizeSyncStatus(status);
    if (recordHash) {
      d.prepare(`
        UPDATE ${table}
        SET sync_status = ?, last_synced_at = COALESCE(?, last_synced_at)
        WHERE ${idColumn} = ? AND (record_hash = ? OR record_hash IS NULL)
      `).run(nextStatus, syncedAt, entityId, recordHash);
      return;
    }
    d.prepare(`UPDATE ${table} SET sync_status = ?, last_synced_at = COALESCE(?, last_synced_at) WHERE ${idColumn} = ?`).run(nextStatus, syncedAt, entityId);
  }

  function markSyncJobSynced(id, details = {}) {
    ensureInitialized();
    if (!Database) return { success: false };
    const d = openDb();
    const now = details.syncedAt || nowIso();
    const job = d.prepare('SELECT * FROM sync_queue WHERE id = ?').get(id);
    if (!job) return { success: false, error: 'Sync job not found' };
    const payload = parseJsonValue(job.payload, {});
    const tx = d.transaction(() => {
      d.prepare(`
        UPDATE sync_queue
        SET status = 'SYNCED', updated_at = ?, last_error = NULL, next_attempt_at = NULL
        WHERE id = ?
      `).run(now, id);
      updateEntitySyncStatus(d, job.entity_type, job.entity_id, 'synced', now, payload);
      setSyncStateValue(d, 'last_successful_sync', now, now);
    });
    tx();
    return { success: true };
  }

  function markSyncJobFailed(id, error, options = {}) {
    ensureInitialized();
    if (!Database) return { success: false };
    const d = openDb();
    const now = nowIso();
    const job = d.prepare('SELECT * FROM sync_queue WHERE id = ?').get(id);
    if (!job) return { success: false, error: 'Sync job not found' };
    const retryCount = Number(job.retry_count || 0) + 1;
    const delayMs = Math.min(30 * 60 * 1000, Math.pow(2, Math.min(retryCount, 8)) * 1000);
    const nextAttempt = options.nextAttemptAt || new Date(Date.now() + delayMs).toISOString();
    const message = error && error.message ? error.message : String(error || 'Unknown sync error');
    const payload = parseJsonValue(job.payload, {});
    const tx = d.transaction(() => {
      d.prepare(`
        UPDATE sync_queue
        SET status = 'FAILED', retry_count = ?, updated_at = ?, last_error = ?, next_attempt_at = ?, locked_at = NULL
        WHERE id = ?
      `).run(retryCount, now, message.slice(0, 2000), nextAttempt, id);
      updateEntitySyncStatus(d, job.entity_type, job.entity_id, 'failed', null, payload);
      setSyncStateValue(d, 'last_sync_error', message.slice(0, 2000), now);
    });
    tx();
    return { success: true, retryCount, nextAttemptAt: nextAttempt };
  }

  function setSyncStateValue(d, key, value, updatedAt = nowIso()) {
    d.prepare(`
      INSERT INTO sync_state (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(key, value == null ? null : String(value), updatedAt);
  }

  function getSyncStateValue(d, key) {
    const row = d.prepare('SELECT value FROM sync_state WHERE key = ?').get(key);
    return row ? row.value : null;
  }

  function recordSyncConflict(conflict = {}) {
    ensureInitialized();
    if (!Database) return { success: false };
    const d = openDb();
    const now = nowIso();
    d.prepare(`
      INSERT INTO sync_conflicts (
        id, entity_type, entity_id, local_updated_at, remote_updated_at, resolution, details, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      randomUuid(),
      conflict.entityType || 'unknown',
      conflict.entityId || '',
      conflict.localUpdatedAt || null,
      conflict.remoteUpdatedAt || null,
      conflict.resolution || 'last_updated_wins',
      conflict.details ? JSON.stringify(conflict.details) : null,
      now
    );
    return { success: true };
  }

  function getSyncStatus() {
    const startedAt = Date.now();
    ensureInitialized();
    if (!Database) {
      return {
        branchId: DEFAULT_BRANCH_ID,
        queueSize: 0,
        pendingRecords: 0,
        failedRecords: 0,
        syncingRecords: 0,
        lastSuccessfulSync: null,
        queue: { PENDING: 0, PROCESSING: 0, SYNCED: 0, FAILED: 0 },
        health: 'disabled'
      };
    }
    const d = openDb();
    const queueRows = d.prepare('SELECT status, COUNT(*) AS count FROM sync_queue GROUP BY status').all();
    const queue = { PENDING: 0, PROCESSING: 0, SYNCED: 0, FAILED: 0 };
    queueRows.forEach((row) => {
      queue[normalizeQueueStatus(row.status)] = row.count;
    });

    const recordCounts = SYNCABLE_ENTITY_TYPES.reduce((acc, entityType) => {
      const table = localTableForEntity(entityType);
      if (!table || !tableExists(d, table)) return acc;
      const rows = d.prepare(`SELECT sync_status, COUNT(*) AS count FROM ${table} GROUP BY sync_status`).all();
      rows.forEach((row) => {
        const status = normalizeSyncStatus(row.sync_status);
        acc[status] = (acc[status] || 0) + row.count;
      });
      return acc;
    }, { pending: 0, syncing: 0, synced: 0, failed: 0 });

    const queueSize = queue.PENDING + queue.PROCESSING + queue.FAILED;
    const failedRecords = recordCounts.failed + queue.FAILED;
    logPerf(`[PERF] storage.getSyncStatus completed: ${Date.now() - startedAt}ms queue=${queueSize} pendingRecords=${recordCounts.pending + queue.PENDING} failedRecords=${failedRecords}`);
    return {
      branchId: DEFAULT_BRANCH_ID,
      queueSize,
      pendingRecords: recordCounts.pending + queue.PENDING,
      failedRecords,
      syncingRecords: recordCounts.syncing + queue.PROCESSING,
      lastSuccessfulSync: getSyncStateValue(d, 'last_successful_sync'),
      lastSyncError: getSyncStateValue(d, 'last_sync_error'),
      queue,
      records: recordCounts,
      health: failedRecords > 0 ? 'degraded' : (queueSize > 0 ? 'pending' : 'healthy')
    };
  }

  function getSyncQueueStatus() {
    const startedAt = Date.now();
    ensureInitialized();
    if (!Database) {
      return {
        branchId: DEFAULT_BRANCH_ID,
        queueSize: 0,
        pendingRecords: 0,
        failedRecords: 0,
        syncingRecords: 0,
        lastSuccessfulSync: null,
        lastSyncError: null,
        queue: { PENDING: 0, PROCESSING: 0, SYNCED: 0, FAILED: 0 },
        records: null,
        queueOnly: true,
        health: 'disabled'
      };
    }
    const d = openDb();
    const queueRows = d.prepare('SELECT status, COUNT(*) AS count FROM sync_queue GROUP BY status').all();
    const queue = { PENDING: 0, PROCESSING: 0, SYNCED: 0, FAILED: 0 };
    queueRows.forEach((row) => {
      queue[normalizeQueueStatus(row.status)] = row.count;
    });
    const queueSize = queue.PENDING + queue.PROCESSING + queue.FAILED;
    const failedRecords = queue.FAILED;
    logPerf(`[PERF] storage.getSyncQueueStatus completed: ${Date.now() - startedAt}ms queue=${queueSize} failedRecords=${failedRecords}`);
    return {
      branchId: DEFAULT_BRANCH_ID,
      queueSize,
      pendingRecords: queue.PENDING,
      failedRecords,
      syncingRecords: queue.PROCESSING,
      lastSuccessfulSync: getSyncStateValue(d, 'last_successful_sync'),
      lastSyncError: getSyncStateValue(d, 'last_sync_error'),
      queue,
      records: null,
      queueOnly: true,
      health: failedRecords > 0 ? 'degraded' : (queueSize > 0 ? 'pending' : 'healthy')
    };
  }

  return {
    loadData,
    loadDataAsync,
    loadStartupData,
    loadStartupDataAsync,
    loadCompanyLogo,
    loadCompanyLogoAsync,
    loadAuditPage,
    loadAuditPageAsync,
    loadDashboardData,
    loadDashboardDataAsync,
    loadDashboardAuditPage,
    loadDashboardAuditPageAsync,
    loadModuleData,
    loadModuleDataAsync,
    mutateClinicalServices,
    searchPatients,
    searchPatientsAsync,
    loadPatientHistory,
    loadPatientHistoryAsync,
    searchInventory,
    searchInventoryAsync,
    loadRecordsPage,
    loadRecordsPageAsync,
    mutateEntity,
    updatePayment,
    updateRecordOrder,
    deleteRecordOrder,
    createUserAccount,
    createBilling,
    upsertDraft,
    deleteDraft,
    isUnsafePartialSavePayload,
    loadAnalysisData,
    loadAnalysisDataAsync,
    saveData,
    saveDataAsync,
    saveDataSync,
    backupToFile,
    restoreFromFile,
    ensureInitialized,
    getStartupHealth,
    checkDatabaseHealth,
    markCleanShutdown,
    closeDb,
    getDatabasePath: () => dbPath,
    enqueuePendingRecords,
    listPendingSyncJobs,
    markSyncJobProcessing,
    markSyncJobSynced,
    markSyncJobFailed,
    recordSyncConflict,
    getSyncStatus,
    getSyncQueueStatus
  };
}

module.exports = {
  createStorage,
  LOCAL_SCHEMA_VERSION,
  DEFAULT_BRANCH_ID,
  BUSY_TIMEOUT_MS,
  HEALTH_CHECK_CRITICAL_TABLES
};
