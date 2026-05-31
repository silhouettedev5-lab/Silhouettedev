-- Reference migration for the local offline-first SQLite database.
-- The application applies the same migration idempotently from storage.js on startup.

PRAGMA foreign_keys = ON;
PRAGMA user_version = 2;

CREATE TABLE IF NOT EXISTS branches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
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

-- Existing tables are altered by storage.js because SQLite lacks ADD COLUMN IF NOT EXISTS.
-- Syncable tables receive:
--   UUID column (id or uuid), branch_id, sync_status, created_at, updated_at,
--   last_synced_at, and record_hash.

CREATE INDEX IF NOT EXISTS idx_sync_queue_status ON sync_queue(status, next_attempt_at, created_at);
CREATE INDEX IF NOT EXISTS idx_sync_queue_entity ON sync_queue(entity_type, entity_id, status);
CREATE INDEX IF NOT EXISTS idx_patients_branch_pid ON patients(branch_id, pid);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
