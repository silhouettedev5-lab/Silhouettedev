const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const LOCAL_SCHEMA_VERSION = 2;
const DEFAULT_BRANCH_ID = process.env.SILHOUETTE_BRANCH_ID || 'BR001';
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

  function openDb() {
    if (db) return db;
    if (!Database) return null;
    ensureDir(storageDir);
    db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = FULL');
    createSchema(db);
    migrateLocalSyncSchema(db);
    seedBranch(db);
    migrateExpensesJsonToSqlite(db);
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

      CREATE INDEX IF NOT EXISTS idx_pr_contacts_name ON pr_contacts(name);
      CREATE INDEX IF NOT EXISTS idx_pr_contacts_hospital ON pr_contacts(hospital);
      CREATE INDEX IF NOT EXISTS idx_pr_contacts_uuid ON pr_contacts(uuid);
      CREATE INDEX IF NOT EXISTS idx_inventory_name ON inventory(name);
      CREATE INDEX IF NOT EXISTS idx_inventory_category ON inventory(category);
      CREATE INDEX IF NOT EXISTS idx_inventory_uuid ON inventory(uuid);
      CREATE INDEX IF NOT EXISTS idx_patients_branch_pid ON patients(branch_id, pid);
      CREATE INDEX IF NOT EXISTS idx_patients_updated_at ON patients(updated_at);
      CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(date);
      CREATE INDEX IF NOT EXISTS idx_orders_id ON orders(id);
      CREATE INDEX IF NOT EXISTS idx_orders_uuid ON orders(uuid);
      CREATE INDEX IF NOT EXISTS idx_orders_patient_id ON orders(patient_id);
      CREATE INDEX IF NOT EXISTS idx_orders_pid ON orders(pid);
      CREATE INDEX IF NOT EXISTS idx_orders_referred_by ON orders(referred_by);
      CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
      CREATE INDEX IF NOT EXISTS idx_order_services_uuid ON order_services(uuid);
      CREATE INDEX IF NOT EXISTS idx_order_services_order_uuid ON order_services(order_uuid);
      CREATE INDEX IF NOT EXISTS idx_order_services_name ON order_services(name);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_uuid ON audit_logs(uuid);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_id ON audit_logs(id);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user);
      CREATE INDEX IF NOT EXISTS idx_expenses_uuid ON expenses(uuid);
      CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
      CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
      CREATE INDEX IF NOT EXISTS idx_company_profile_uuid ON company_profile(uuid);
      CREATE INDEX IF NOT EXISTS idx_sync_queue_status ON sync_queue(status, next_attempt_at, created_at);
      CREATE INDEX IF NOT EXISTS idx_sync_queue_entity ON sync_queue(entity_type, entity_id, status);
      CREATE INDEX IF NOT EXISTS idx_sync_conflicts_entity ON sync_conflicts(entity_type, entity_id);
    `);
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
    const rows = d.prepare(`SELECT rowid AS rowid_value, ${idColumn} AS entity_id FROM ${table} WHERE ${idColumn} IS NULL OR ${idColumn} = ''`).all();
    const update = d.prepare(`UPDATE ${table} SET ${idColumn} = ? WHERE rowid = ?`);
    rows.forEach((row) => {
      update.run(stableUuid(namespace, `${row.rowid_value}:${Date.now()}:${Math.random()}`), row.rowid_value);
    });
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

    d.pragma(`user_version = ${LOCAL_SCHEMA_VERSION}`);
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

  function ensureInitialized() {
    if (initialized) return;
    ensureDir(storageDir);
    if (!Database) {
      initialized = true;
      return;
    }
    const d = openDb();
    if (!hasRelationalData(d)) createSchema(d);
    initialized = true;
  }

  function loadExpensesFromDb(d) {
    if (!tableExists(d, 'expenses')) return loadExpensesJsonCollection();
    const rows = d.prepare('SELECT * FROM expenses ORDER BY record_order').all();
    if (!rows.length) return loadExpensesJsonCollection();
    return rows.map((row) => ({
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
    }));
  }

  function loadData() {
    ensureInitialized();
    if (!Database) {
      const legacyData = loadFromLegacyFile();
      return { ...legacyData, expenses: Array.isArray(legacyData.expenses) ? legacyData.expenses : loadExpensesJsonCollection() };
    }

    const d = openDb();
    const users = d.prepare('SELECT * FROM users ORDER BY record_order').all().map((row) => ({
      id: row.id,
      username: row.username,
      password: row.password,
      role: row.role,
      fullName: row.full_name,
      branchId: row.branch_id,
      syncStatus: row.sync_status
    }));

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

    const inventory = d.prepare('SELECT * FROM inventory ORDER BY record_order').all().map((row) => ({
      id: row.id,
      syncId: row.uuid,
      branchId: row.branch_id,
      syncStatus: row.sync_status,
      name: row.name,
      category: row.category,
      price: row.price
    }));

    const serviceStmt = d.prepare('SELECT * FROM order_services WHERE order_pk = ? ORDER BY line_index');
    const orders = d.prepare('SELECT * FROM orders ORDER BY record_order').all().map((row) => {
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
    });

    const auditLog = d.prepare('SELECT * FROM audit_logs ORDER BY record_order').all().map((row) => ({
      id: row.id,
      syncId: row.uuid,
      branchId: row.branch_id,
      syncStatus: row.sync_status,
      timestamp: row.timestamp,
      user: row.user,
      role: row.role,
      action: row.action,
      details: row.details
    }));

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

    const profile = d.prepare('SELECT * FROM company_profile WHERE id = 1').get();
    return {
      users,
      prList,
      inventory,
      drafts,
      orders,
      auditLog,
      expenses: loadExpensesFromDb(d),
      companyProfile: profile ? {
        syncId: profile.uuid,
        branchId: profile.branch_id,
        syncStatus: profile.sync_status,
        name: profile.name,
        address: profile.address,
        email: profile.email,
        contact: profile.contact,
        logo: profile.logo
      } : undefined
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
    const changed = !existing || existing.recordHash !== recordHash;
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

  function writeRelationalData(data) {
    const d = openDb();
    const input = data || {};
    const payload = { ...input };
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
        enqueueIfChanged(d, 'patients', meta, buildPayloadFromRow('patients', {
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
        enqueueIfChanged(d, 'users', meta, buildPayloadFromRow('users', {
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
        enqueueIfChanged(d, 'pr_contacts', meta, buildPayloadFromRow('pr_contacts', {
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
        enqueueIfChanged(d, 'inventory', meta, buildPayloadFromRow('inventory', {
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
        enqueueIfChanged(d, 'orders', meta, buildPayloadFromRow('orders', orderRowForPayload), now);
        if (meta.changed) enqueueOrderDerivedJobs(d, orderRowForPayload, meta, now);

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
          enqueueIfChanged(d, 'order_services', serviceMeta, buildPayloadFromRow('order_services', {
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
        enqueueIfChanged(d, 'audit_logs', meta, buildPayloadFromRow('audit_logs', {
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
        enqueueIfChanged(d, 'drafts', meta, buildPayloadFromRow('drafts', {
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
        enqueueIfChanged(d, 'expenses', meta, buildPayloadFromRow('expenses', {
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
      enqueueIfChanged(d, 'company_profile', profileMeta, buildPayloadFromRow('company_profile', {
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

      enqueueMissingDeletes(d, snapshots, seen, now);
    });

    tx();
    try {
      d.pragma('wal_checkpoint(PASSIVE)');
    } catch (err) {
      // ignore checkpoint failures; SQLite will replay WAL on next open
    }
  }

  function saveData(data) {
    ensureInitialized();
    if (hasOwn(data || {}, 'expenses')) saveExpensesJsonCollection(data.expenses);
    if (!Database) {
      atomicWriteJson(legacyFilePath, { appData: data || {} });
      return { success: true };
    }
    writeRelationalData(data || {});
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

  return {
    loadData,
    loadDataAsync,
    saveData,
    saveDataAsync,
    saveDataSync,
    backupToFile,
    restoreFromFile,
    ensureInitialized,
    closeDb,
    getDatabasePath: () => dbPath,
    enqueuePendingRecords,
    listPendingSyncJobs,
    markSyncJobProcessing,
    markSyncJobSynced,
    markSyncJobFailed,
    recordSyncConflict,
    getSyncStatus
  };
}

module.exports = {
  createStorage,
  LOCAL_SCHEMA_VERSION,
  DEFAULT_BRANCH_ID
};
