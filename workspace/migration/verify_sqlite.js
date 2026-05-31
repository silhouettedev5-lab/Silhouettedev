const { DatabaseSync } = require('node:sqlite');

const db = new DatabaseSync('C:/Users/USER/AppData/Roaming/silhouette/storage/silhouette.db', { readOnly: true });
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((row) => row.name);
const bad = db.prepare("SELECT name FROM sqlite_master WHERE sql LIKE '%deleted_at%' OR sql LIKE '%tombstone%'").all();
const map = {
  users: 'users',
  prList: 'pr_contacts',
  inventory: 'inventory',
  orders: 'orders',
  orderServices: 'order_services',
  auditLog: 'audit_logs',
  drafts: 'drafts',
  companyProfile: 'company_profile'
};
const counts = {};
for (const [key, table] of Object.entries(map)) {
  counts[key] = db.prepare(`SELECT COUNT(*) AS value FROM ${table}`).get().value;
}
const foreignKeyRows = db.prepare('PRAGMA foreign_key_check').all().length;
const integrityCheck = db.prepare('PRAGMA integrity_check').get().integrity_check;
const userVersion = db.prepare('PRAGMA user_version').get().user_version;

console.log(JSON.stringify({
  tables,
  badSchemaMatches: bad.length,
  counts,
  foreignKeyRows,
  integrityCheck,
  userVersion
}, null, 2));

db.close();
