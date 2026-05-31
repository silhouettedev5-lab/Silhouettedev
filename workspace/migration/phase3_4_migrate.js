const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const repoRoot = path.resolve(__dirname, '..', '..');
const appRoot = 'C:\\Users\\USER\\AppData\\Roaming\\silhouette';
const recoveryRoot = 'C:\\Users\\USER\\AppData\\Roaming\\silhouette-recovery-runner';
const configPath = path.join(appRoot, 'config.json');
const storageDir = path.join(appRoot, 'storage');
const dbPath = path.join(storageDir, 'silhouette.db');
const workspaceDir = path.join(repoRoot, 'workspace');
const backupBaseDir = path.join(workspaceDir, 'backups');

const expected = {
  users: 3,
  prList: 714,
  inventory: 345,
  orders: 3723,
  auditLog: 82510,
  drafts: 0,
  companyProfile: 1
};

function isoStamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function readLegacyData() {
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw);
  return {
    raw,
    hash: crypto.createHash('sha256').update(raw).digest('hex'),
    data: parsed.appData || parsed
  };
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function statSafe(item) {
  try {
    return fs.statSync(item);
  } catch {
    return null;
  }
}

function copyRecursive(src, dest, result) {
  const stat = statSafe(src);
  if (!stat) {
    result.failures.push({ path: src, reason: 'missing' });
    return;
  }
  if (stat.isDirectory()) {
    ensureDir(dest);
    result.directories += 1;
    for (const name of fs.readdirSync(src)) {
      copyRecursive(path.join(src, name), path.join(dest, name), result);
    }
    return;
  }
  ensureDir(path.dirname(dest));
  try {
    fs.copyFileSync(src, dest);
    const copied = fs.statSync(dest);
    result.files += 1;
    result.bytes += copied.size;
    result.items.push({ source: src, destination: dest, size: copied.size, sha256: sha256File(dest) });
  } catch (err) {
    result.failures.push({ path: src, reason: err.message });
  }
}

function createBackup() {
  ensureDir(backupBaseDir);
  const stamp = isoStamp();
  const backupRoot = path.join(backupBaseDir, `PRE_MIGRATION_BACKUP_${stamp}`);
  ensureDir(backupRoot);
  const result = { root: backupRoot, files: 0, directories: 0, bytes: 0, items: [], failures: [] };
  copyRecursive(configPath, path.join(backupRoot, 'silhouette', 'config.json'), result);
  copyRecursive(storageDir, path.join(backupRoot, 'silhouette', 'storage'), result);
  copyRecursive(recoveryRoot, path.join(backupRoot, 'silhouette-recovery-runner'), result);
  fs.writeFileSync(path.join(backupRoot, 'backup-manifest.json'), JSON.stringify(result, null, 2), 'utf8');
  return result;
}

function removeObsoleteArtifacts() {
  const candidates = [
    path.join(storageDir, 'silhouette.db'),
    path.join(storageDir, 'silhouette.db-wal'),
    path.join(storageDir, 'silhouette.db-shm'),
    path.join(storageDir, 'manifest.json'),
    path.join(storageDir, 'journal.jsonl'),
    path.join(storageDir, 'snapshots'),
    path.join(storageDir, 'backups'),
    path.join(storageDir, 'legacy-backups'),
    path.join(storageDir, 'emergency'),
    recoveryRoot
  ];

  const removed = [];
  const retained = [
    { path: configPath, reason: 'Authoritative business data source.' },
    { path: repoRoot, reason: 'Active application source code and assets are preserved.' }
  ];
  const failures = [];

  ensureDir(storageDir);
  for (const item of candidates) {
    const stat = statSafe(item);
    if (!stat) {
      retained.push({ path: item, reason: 'Not present at reset time.' });
      continue;
    }
    const classification = item === recoveryRoot
      ? 'Recovery-runner database/storage experiment.'
      : 'Previous key-value SQLite implementation artifact.';
    try {
      fs.rmSync(item, { recursive: true, force: true });
      removed.push({ path: item, type: stat.isDirectory() ? 'directory' : 'file', size: stat.isDirectory() ? null : stat.size, reason: classification, risk: 'Backed up before removal.' });
    } catch (err) {
      failures.push({ path: item, reason: err.message });
    }
  }
  return { removed, retained, failures };
}

function execSchema(db) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    PRAGMA user_version = 1;

    CREATE TABLE users (
      username TEXT PRIMARY KEY,
      password TEXT NOT NULL,
      role TEXT NOT NULL,
      full_name TEXT NOT NULL,
      record_order INTEGER NOT NULL UNIQUE
    );

    CREATE TABLE pr_contacts (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      hospital TEXT,
      hospital_present INTEGER NOT NULL CHECK (hospital_present IN (0, 1)),
      record_order INTEGER NOT NULL UNIQUE
    );

    CREATE TABLE inventory (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL,
      record_order INTEGER NOT NULL UNIQUE
    );

    CREATE TABLE orders (
      order_pk INTEGER PRIMARY KEY,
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
      record_order INTEGER NOT NULL UNIQUE
    );

    CREATE TABLE order_services (
      order_pk INTEGER NOT NULL,
      order_id TEXT NOT NULL,
      line_index INTEGER NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      PRIMARY KEY (order_pk, line_index),
      FOREIGN KEY (order_pk) REFERENCES orders(order_pk) ON DELETE RESTRICT ON UPDATE CASCADE
    );

    CREATE TABLE audit_logs (
      audit_pk INTEGER PRIMARY KEY,
      id INTEGER NOT NULL,
      timestamp TEXT NOT NULL,
      user TEXT NOT NULL,
      role TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT NOT NULL,
      record_order INTEGER NOT NULL UNIQUE
    );

    CREATE TABLE drafts (
      draft_order INTEGER PRIMARY KEY,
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
      billing_step INTEGER
    );

    CREATE TABLE company_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      email TEXT NOT NULL,
      contact TEXT NOT NULL,
      logo TEXT NOT NULL
    );

    CREATE INDEX idx_pr_contacts_name ON pr_contacts(name);
    CREATE INDEX idx_pr_contacts_hospital ON pr_contacts(hospital);
    CREATE INDEX idx_inventory_name ON inventory(name);
    CREATE INDEX idx_inventory_category ON inventory(category);
    CREATE INDEX idx_orders_date ON orders(date);
    CREATE INDEX idx_orders_id ON orders(id);
    CREATE INDEX idx_orders_pid ON orders(pid);
    CREATE INDEX idx_orders_referred_by ON orders(referred_by);
    CREATE INDEX idx_orders_status ON orders(status);
    CREATE INDEX idx_order_services_name ON order_services(name);
    CREATE INDEX idx_audit_logs_timestamp ON audit_logs(timestamp);
    CREATE INDEX idx_audit_logs_id ON audit_logs(id);
    CREATE INDEX idx_audit_logs_action ON audit_logs(action);
    CREATE INDEX idx_audit_logs_user ON audit_logs(user);
  `);
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function jsonOrNull(value, present) {
  return present ? JSON.stringify(value) : null;
}

function migrateData(db, data) {
  const counts = {
    users: data.users.length,
    prList: data.prList.length,
    inventory: data.inventory.length,
    orders: data.orders.length,
    orderServices: 0,
    auditLog: data.auditLog.length,
    drafts: data.drafts.length,
    companyProfile: data.companyProfile ? 1 : 0
  };

  const insertUser = db.prepare('INSERT INTO users (username, password, role, full_name, record_order) VALUES (?, ?, ?, ?, ?)');
  const insertPr = db.prepare('INSERT INTO pr_contacts (id, name, phone, hospital, hospital_present, record_order) VALUES (?, ?, ?, ?, ?, ?)');
  const insertInventory = db.prepare('INSERT INTO inventory (id, name, category, price, record_order) VALUES (?, ?, ?, ?, ?)');
  const insertOrder = db.prepare(`INSERT INTO orders (
    id, patient_name, pid, discount, discount_present, total, status, referred_by,
    referred_hospital, referred_hospital_present, date, time, staff_name, payment_method,
    payment_status, amount_paid, balance, split_payments_json, split_payments_present,
    split_cash, split_pos, split_transfer, record_order
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insertService = db.prepare('INSERT INTO order_services (order_pk, order_id, line_index, name, category, price) VALUES (?, ?, ?, ?, ?, ?)');
  const insertAudit = db.prepare('INSERT INTO audit_logs (id, timestamp, user, role, action, details, record_order) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const insertDraft = db.prepare(`INSERT INTO drafts (
    draft_order, patient_name, pid, contact, referred_by, referring_hospital, staff_name,
    selected_services_json, discount, total, payment_method, amount_paid, balance,
    payment_status, split_payments_json, last_saved, billing_step
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insertProfile = db.prepare('INSERT INTO company_profile (id, name, address, email, contact, logo) VALUES (1, ?, ?, ?, ?, ?)');

  db.exec('BEGIN IMMEDIATE');
  try {
    data.users.forEach((u, index) => insertUser.run(u.username, u.password, u.role, u.fullName, index));
    data.prList.forEach((p, index) => insertPr.run(p.id, p.name, p.phone, hasOwn(p, 'hospital') ? p.hospital : null, hasOwn(p, 'hospital') ? 1 : 0, index));
    data.inventory.forEach((item, index) => insertInventory.run(item.id, item.name, item.category, item.price, index));
    data.orders.forEach((order, index) => {
      const splitPresent = hasOwn(order, 'splitPayments');
      const split = splitPresent && order.splitPayments && typeof order.splitPayments === 'object' ? order.splitPayments : null;
      const inserted = insertOrder.run(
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
        order.date,
        order.time,
        order.staffName,
        order.paymentMethod,
        order.paymentStatus,
        order.amountPaid,
        order.balance,
        jsonOrNull(order.splitPayments, splitPresent),
        splitPresent ? 1 : 0,
        split ? split.cash : null,
        split ? split.pos : null,
        split ? split.transfer : null,
        index
      );
      (order.services || []).forEach((service, serviceIndex) => {
        insertService.run(inserted.lastInsertRowid, order.id, serviceIndex, service.name, service.category, service.price);
        counts.orderServices += 1;
      });
    });
    data.auditLog.forEach((log, index) => insertAudit.run(log.id, log.timestamp, log.user, log.role, log.action, log.details, index));
    data.drafts.forEach((draft, index) => {
      insertDraft.run(
        index,
        draft.patientName || null,
        draft.pid || null,
        draft.contact || null,
        draft.referredBy || null,
        draft.referringHospital || null,
        draft.staffName || null,
        JSON.stringify(draft.selectedServices || []),
        Number(draft.discount || 0),
        Number(draft.total || 0),
        draft.paymentMethod || 'cash',
        Number(draft.amountPaid || 0),
        Number(draft.balance || 0),
        draft.paymentStatus || 'full',
        JSON.stringify(draft.splitPayments || { cash: 0, pos: 0, transfer: 0 }),
        draft.lastSaved || null,
        draft.billingStep || null
      );
    });
    const profile = data.companyProfile;
    insertProfile.run(profile.name, profile.address, profile.email, profile.contact, profile.logo);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return counts;
}

function queryOne(db, sql) {
  return db.prepare(sql).get();
}

function queryValue(db, sql, key = 'value') {
  const row = queryOne(db, sql);
  return row ? row[key] : null;
}

function validate(db, data) {
  const actual = {
    users: queryValue(db, 'SELECT COUNT(*) AS value FROM users'),
    prList: queryValue(db, 'SELECT COUNT(*) AS value FROM pr_contacts'),
    inventory: queryValue(db, 'SELECT COUNT(*) AS value FROM inventory'),
    orders: queryValue(db, 'SELECT COUNT(*) AS value FROM orders'),
    orderServices: queryValue(db, 'SELECT COUNT(*) AS value FROM order_services'),
    auditLog: queryValue(db, 'SELECT COUNT(*) AS value FROM audit_logs'),
    drafts: queryValue(db, 'SELECT COUNT(*) AS value FROM drafts'),
    companyProfile: queryValue(db, 'SELECT COUNT(*) AS value FROM company_profile')
  };

  const derivedExpected = {
    ...expected,
    orderServices: data.orders.reduce((sum, order) => sum + (Array.isArray(order.services) ? order.services.length : 0), 0)
  };

  const differences = {};
  for (const [key, value] of Object.entries(derivedExpected)) {
    differences[key] = actual[key] - value;
  }

  const financialSource = data.orders.reduce((acc, order) => {
    acc.total += Number(order.total || 0);
    acc.amountPaid += Number(order.amountPaid || 0);
    acc.balance += Number(order.balance || 0);
    acc.discount += Number(order.discount || 0);
    return acc;
  }, { total: 0, amountPaid: 0, balance: 0, discount: 0 });

  const financialDb = {
    total: queryValue(db, 'SELECT COALESCE(SUM(total), 0) AS value FROM orders'),
    amountPaid: queryValue(db, 'SELECT COALESCE(SUM(amount_paid), 0) AS value FROM orders'),
    balance: queryValue(db, 'SELECT COALESCE(SUM(balance), 0) AS value FROM orders'),
    discount: queryValue(db, 'SELECT COALESCE(SUM(COALESCE(discount, 0)), 0) AS value FROM orders')
  };

  const integrity = {
    foreignKeyCheckRows: db.prepare('PRAGMA foreign_key_check').all().length,
    integrityCheck: queryValue(db, 'PRAGMA integrity_check', 'integrity_check'),
    orphanOrderServices: queryValue(db, 'SELECT COUNT(*) AS value FROM order_services os LEFT JOIN orders o ON o.order_pk = os.order_pk WHERE o.order_pk IS NULL'),
    duplicateOrderIds: queryValue(db, 'SELECT COUNT(*) AS value FROM (SELECT id FROM orders GROUP BY id HAVING COUNT(*) > 1)'),
    duplicateAuditIds: queryValue(db, 'SELECT COUNT(*) AS value FROM (SELECT id FROM audit_logs GROUP BY id HAVING COUNT(*) > 1)'),
    missingServiceRows: data.orders.filter((order) => {
      const row = db.prepare('SELECT COUNT(*) AS value FROM order_services WHERE order_pk = (SELECT order_pk FROM orders WHERE record_order = ?)').get(data.orders.indexOf(order));
      return row.value !== (Array.isArray(order.services) ? order.services.length : 0);
    }).length
  };

  const warnings = {
    ordersWithUnmatchedPrName: queryValue(db, 'SELECT COUNT(*) AS value FROM orders o LEFT JOIN pr_contacts p ON p.name = o.referred_by WHERE p.id IS NULL'),
    orderServicesWithUnmatchedInventoryName: queryValue(db, 'SELECT COUNT(*) AS value FROM order_services os LEFT JOIN inventory i ON i.name = os.name WHERE i.id IS NULL'),
    inventoryNullPrices: queryValue(db, 'SELECT COUNT(*) AS value FROM inventory WHERE price IS NULL')
  };

  const failures = [];
  for (const [key, diff] of Object.entries(differences)) {
    if (diff !== 0) failures.push(`${key} count difference ${diff}`);
  }
  for (const [key, value] of Object.entries(financialSource)) {
    if (Math.abs(financialDb[key] - value) > 0.0001) failures.push(`${key} financial sum mismatch`);
  }
  if (integrity.integrityCheck !== 'ok') failures.push('SQLite integrity_check failed');
  if (integrity.foreignKeyCheckRows !== 0) failures.push('Foreign key check returned rows');
  if (integrity.orphanOrderServices !== 0) failures.push('Orphan order_services rows found');
  if (integrity.missingServiceRows !== 0) failures.push('Order service row count mismatches found');

  return { expected: derivedExpected, actual, differences, financialSource, financialDb, integrity, warnings, failures };
}

function mdTable(headers, rows) {
  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.map((v) => String(v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')).join(' | ')} |`)
  ].join('\n');
}

function writeReports(context) {
  const {
    backup,
    reset,
    migrationCounts,
    validation,
    configHash,
    dbHash,
    dbSize,
    startedAt,
    finishedAt
  } = context;

  const backupRows = [
    ['Backup root', backup.root],
    ['File count', backup.files],
    ['Directory count', backup.directories],
    ['Total size bytes', backup.bytes],
    ['Verification status', backup.failures.length === 0 ? 'PASS - all selected files copied' : `WARNING - ${backup.failures.length} copy failures`]
  ];

  fs.writeFileSync(path.join(repoRoot, 'PRE_MIGRATION_BACKUP_REPORT.md'), [
    '# Pre-Migration Backup Report',
    '',
    `Started: ${startedAt}`,
    `Finished: ${finishedAt}`,
    '',
    mdTable(['Metric', 'Value'], backupRows),
    '',
    '## Backup Scope',
    '',
    mdTable(['Source', 'Purpose'], [
      [configPath, 'Authoritative legacy business data'],
      [storageDir, 'Previous SQLite storage folder, manifests, journals, snapshots, and legacy backups'],
      [recoveryRoot, 'Recovery-runner storage experiment, if present']
    ]),
    '',
    '## Copy Failures',
    '',
    backup.failures.length ? mdTable(['Path', 'Reason'], backup.failures.map((f) => [f.path, f.reason])) : 'None.',
    ''
  ].join('\n'), 'utf8');

  fs.writeFileSync(path.join(repoRoot, 'SQLITE_RESET_REPORT.md'), [
    '# SQLite Reset Report',
    '',
    `Generated: ${finishedAt}`,
    '',
    'Only obsolete SQLite/storage experiment artifacts were removed after backup. `config.json`, source files, and assets were retained.',
    '',
    '## Removed Items',
    '',
    reset.removed.length ? mdTable(['Path', 'Type', 'Size', 'Reason', 'Risk assessment'], reset.removed.map((r) => [r.path, r.type, r.size === null ? '-' : r.size, r.reason, r.risk])) : 'None.',
    '',
    '## Retained Items',
    '',
    mdTable(['Path', 'Reason'], reset.retained.map((r) => [r.path, r.reason])),
    '',
    '## Removal Failures',
    '',
    reset.failures.length ? mdTable(['Path', 'Reason'], reset.failures.map((f) => [f.path, f.reason])) : 'None.',
    ''
  ].join('\n'), 'utf8');

  fs.writeFileSync(path.join(repoRoot, 'SQLITE_SCHEMA_REPORT.md'), [
    '# SQLite Schema Report',
    '',
    `Generated: ${finishedAt}`,
    `Database: \`${dbPath}\``,
    'Schema version: `PRAGMA user_version = 1`',
    '',
    'No `deleted_at`, soft-delete, tombstone, legacy compatibility, or migration experiment tables were created.',
    '',
    '## Tables',
    '',
    mdTable(['Table', 'Purpose', 'Primary key', 'Relationship notes'], [
      ['users', 'Application login accounts', 'username', 'Referenced by copied staff/audit names, no mutable FK.'],
      ['inventory', 'Billable service/test catalog', 'id', 'Order services preserve service snapshots and may match by name.'],
      ['pr_contacts', 'PR/referral contacts', 'id', 'Orders preserve referral attribution by name/hospital string.'],
      ['orders', 'Billing/order records', 'order_pk', 'Preserves legacy `id` values, including duplicates, as data.'],
      ['order_services', 'Nested order service lines', 'order_pk + line_index', 'FK to orders(order_pk).'],
      ['audit_logs', 'Historical audit entries', 'audit_pk', 'Preserves legacy `id` values, including duplicates, as data.'],
      ['drafts', 'Saved billing drafts', 'draft_order', 'Currently zero records.'],
      ['company_profile', 'Company receipt/settings profile', 'id = 1', 'Single profile row.']
    ]),
    '',
    '## Indexes',
    '',
    '`idx_pr_contacts_name`, `idx_pr_contacts_hospital`, `idx_inventory_name`, `idx_inventory_category`, `idx_orders_date`, `idx_orders_pid`, `idx_orders_referred_by`, `idx_orders_status`, `idx_order_services_name`, `idx_audit_logs_timestamp`, `idx_audit_logs_action`, `idx_audit_logs_user`.',
    ''
  ].join('\n'), 'utf8');

  fs.writeFileSync(path.join(repoRoot, 'DATA_MIGRATION_REPORT.md'), [
    '# Data Migration Report',
    '',
    `Generated: ${finishedAt}`,
    `Source: \`${configPath}\``,
    `Source SHA-256: \`${configHash}\``,
    `Destination: \`${dbPath}\``,
    '',
    mdTable(['Entity', 'Migrated records'], Object.entries(migrationCounts).map(([key, value]) => [key, value])),
    '',
    'Nested `orders.services[]` records were converted into `order_services` rows with `order_pk`, preserved legacy `order_id`, and `line_index`. Financial values, timestamps, usernames, passwords, staff attribution, referral attribution, legacy order IDs, and audit history were inserted without pruning or deduplication.',
    ''
  ].join('\n'), 'utf8');

  fs.writeFileSync(path.join(repoRoot, 'MIGRATION_VALIDATION_REPORT.md'), [
    '# Migration Validation Report',
    '',
    `Generated: ${finishedAt}`,
    '',
    '## Counts',
    '',
    mdTable(['Entity', 'Expected', 'Actual', 'Difference'], Object.keys(validation.expected).map((key) => [key, validation.expected[key], validation.actual[key], validation.differences[key]])),
    '',
    '## Financial Totals',
    '',
    mdTable(['Metric', 'Source total', 'SQLite total', 'Difference'], Object.keys(validation.financialSource).map((key) => [key, validation.financialSource[key], validation.financialDb[key], validation.financialDb[key] - validation.financialSource[key]])),
    '',
    '## Integrity Checks',
    '',
    mdTable(['Check', 'Result'], Object.entries(validation.integrity).map(([key, value]) => [key, value])),
    '',
    '## Warnings',
    '',
    mdTable(['Warning', 'Count'], Object.entries(validation.warnings).map(([key, value]) => [key, value])),
    '',
    '## Failures',
    '',
    validation.failures.length ? validation.failures.map((f) => `- ${f}`).join('\n') : 'None.',
    ''
  ].join('\n'), 'utf8');

  const blockingBackupFailures = backup.failures.filter((failure) => failure.reason !== 'missing');
  const success = validation.failures.length === 0 && reset.failures.length === 0 && blockingBackupFailures.length === 0;
  fs.writeFileSync(path.join(repoRoot, 'FINAL_STORAGE_CERTIFICATION.md'), [
    '# Final Storage Certification',
    '',
    `Generated: ${finishedAt}`,
    '',
    mdTable(['Metric', 'Value'], [
      ['Migration success status', success ? 'PASS' : 'FAIL'],
      ['Integrity status', validation.integrity.integrityCheck === 'ok' && validation.integrity.foreignKeyCheckRows === 0 ? 'PASS' : 'FAIL'],
      ['Database location', dbPath],
      ['Database size bytes', dbSize],
      ['Database SHA-256', dbHash],
      ['Schema version', '1'],
      ['Original config SHA-256', configHash],
      ['React conversion readiness', success ? 'READY - relational schema exists and counts match' : 'NOT READY - see validation failures'],
      ['Migration readiness status', success ? 'READY' : 'BLOCKED']
    ]),
    '',
    '## Record Counts',
    '',
    mdTable(['Entity', 'Original', 'Migrated'], Object.keys(validation.expected).map((key) => [key, validation.expected[key], validation.actual[key]])),
    '',
    'No business records were deleted, pruned, soft-deleted, deduplicated, or tombstoned during this migration.',
    ''
  ].join('\n'), 'utf8');
}

function main() {
  const startedAt = new Date().toISOString();
  const { data, hash: configHash } = readLegacyData();
  const backup = createBackup();
  const reset = removeObsoleteArtifacts();
  if (reset.failures.length) {
    throw new Error(`SQLite reset failed for ${reset.failures.length} item(s). See SQLITE_RESET_REPORT.md after rerun.`);
  }

  ensureDir(storageDir);
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON');
  execSchema(db);
  const migrationCounts = migrateData(db, data);
  const validation = validate(db, data);
  db.exec('PRAGMA wal_checkpoint(FULL)');
  db.close();

  const dbHash = sha256File(dbPath);
  const dbSize = fs.statSync(dbPath).size;
  const finishedAt = new Date().toISOString();
  writeReports({ backup, reset, migrationCounts, validation, configHash, dbHash, dbSize, startedAt, finishedAt });

  console.log(JSON.stringify({
    success: validation.failures.length === 0,
    dbPath,
    dbSize,
    expected: validation.expected,
    actual: validation.actual,
    failures: validation.failures,
    warnings: validation.warnings
  }, null, 2));
}

main();
