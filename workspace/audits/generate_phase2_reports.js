const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');
const workspaceRoot = path.join(repoRoot, 'workspace');
const reportsDir = path.join(workspaceRoot, 'reports');
const configPath = 'C:\\Users\\USER\\AppData\\Roaming\\silhouette\\config.json';
const appDataRoot = 'C:\\Users\\USER\\AppData\\Roaming\\silhouette';
const recoveryRoot = 'C:\\Users\\USER\\AppData\\Roaming\\silhouette-recovery-runner';
const backupArchive = path.join(workspaceRoot, 'backups', 'PRE_CLEANUP_BACKUP.tar');

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function statSafe(file) {
  try {
    return fs.statSync(file);
  } catch {
    return null;
  }
}

function typeOf(value) {
  if (Array.isArray(value)) return 'array';
  if (value === null) return 'null';
  return typeof value;
}

function isObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function summarizeArray(records, entity) {
  const fields = {};
  for (const record of records || []) {
    if (!isObject(record)) continue;
    for (const [key, value] of Object.entries(record)) {
      if (!fields[key]) fields[key] = { count: 0, types: {}, samples: [] };
      const field = fields[key];
      field.count += 1;
      const t = typeOf(value);
      field.types[t] = (field.types[t] || 0) + 1;
      if (field.samples.length < 3) field.samples.push(sampleValue(entity, key, value));
    }
  }
  return fields;
}

function sampleValue(entity, key, value) {
  if (/password|contact|phone|patientName|fullName|username|details|logo/i.test(key)) {
    return '[REDACTED]';
  }
  if (
    (entity === 'prList' && key === 'name') ||
    (entity === 'orders' && ['staffName', 'referredBy'].includes(key)) ||
    (entity === 'auditLog' && key === 'user')
  ) {
    return '[REDACTED]';
  }
  if (Array.isArray(value)) return `array(${value.length})`;
  if (isObject(value)) return 'object';
  if (typeof value === 'string' && value.length > 48) return `${value.slice(0, 45)}...`;
  return value;
}

function typeList(field) {
  return Object.entries(field.types).map(([key, count]) => `${key} (${count})`).join(', ');
}

function reqStatus(field, total) {
  if (field.count === total && !field.types.null) return 'Required';
  if (field.count === total && field.types.null) return 'Required, nullable';
  return `Optional (${field.count}/${total})`;
}

function mdTable(headers, rows) {
  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.map((v) => String(v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')).join(' | ')} |`)
  ].join('\n');
}

function listArtifacts(root) {
  const entries = [];
  function walk(current) {
    const stat = statSafe(current);
    if (!stat) return;
    entries.push({
      path: current,
      type: stat.isDirectory() ? 'Directory' : fileType(current),
      size: stat.isDirectory() ? 0 : stat.size,
      modified: stat.mtime.toISOString(),
      isDirectory: stat.isDirectory()
    });
    if (!stat.isDirectory()) return;
    let children = [];
    try {
      children = fs.readdirSync(current).map((name) => path.join(current, name));
    } catch {
      return;
    }
    for (const child of children) walk(child);
  }
  if (fs.existsSync(root)) walk(root);
  return entries;
}

function fileType(file) {
  const name = path.basename(file).toLowerCase();
  if (name.endsWith('.json')) return 'JSON file';
  if (name.endsWith('.jsonl')) return 'JSONL journal';
  if (name.endsWith('.db')) return 'SQLite database';
  if (name.endsWith('.db-wal') || name.endsWith('-wal')) return 'WAL journal';
  if (name.endsWith('.db-shm') || name.endsWith('-shm')) return 'SQLite shared memory';
  if (name.endsWith('.ldb') || name.includes('manifest') || ['current', 'lock', 'log', 'log.old'].includes(name)) return 'LevelDB artifact';
  if (name.endsWith('.gz')) return 'Compressed backup';
  if (name.endsWith('.tmp')) return 'Temporary file';
  if (name.endsWith('.sha256.json')) return 'Checksum manifest';
  return 'Runtime/storage file';
}

function purposeFor(file) {
  const p = file.replace(/\\/g, '/');
  if (p.includes('silhouette-recovery-runner')) return 'Abandoned recovery-runner storage experiment.';
  if (p.endsWith('/config.json')) return 'Legacy Electron Store JSON data file; requested audit source.';
  if (p.endsWith('/storage/silhouette.db')) return 'Current SQLite app_state database used by storage.js when better-sqlite3 is available.';
  if (p.endsWith('/storage/silhouette.db-wal') || p.endsWith('/storage/silhouette.db-shm')) return 'Active SQLite runtime companion file.';
  if (p.endsWith('/storage/manifest.json')) return 'Storage manifest for current SQLite file and snapshots.';
  if (p.endsWith('/storage/journal.jsonl')) return 'Append-only storage save journal.';
  if (p.includes('/storage/snapshots/')) return 'SQLite recovery snapshot.';
  if (p.includes('/storage/backups/')) return 'Manual or migration backup artifact.';
  if (p.includes('/storage/emergency/')) return 'Emergency shutdown JSON recovery export.';
  if (p.includes('/storage/legacy-backups/')) return 'Legacy config backup copied during migration experiments.';
  if (p.endsWith('/records.json') || p.endsWith('/records.backup.json')) return 'Older standalone records JSON artifact, not referenced by current storage.js.';
  if (/\/(Cache|Code Cache|GPUCache|DawnGraphiteCache|DawnWebGPUCache|chromium-cache|blob_storage|Session Storage|Shared Dictionary|Network|Local Storage)\b/.test(p)) return 'Chromium/Electron runtime cache or browser storage.';
  if (/\/(DIPS|DIPS-wal|SharedStorage|SharedStorage-wal|Local State|Preferences)$/.test(p)) return 'Chromium/Electron runtime profile metadata.';
  return 'Storage-related runtime artifact.';
}

function safeRemoveFor(file) {
  const p = file.replace(/\\/g, '/');
  if (p.includes('silhouette-recovery-runner')) return 'Yes - after verification';
  if (p.endsWith('/config.json')) return 'No';
  if (p.includes('/storage/silhouette.db')) return 'No';
  if (p.endsWith('/storage/manifest.json') || p.endsWith('/storage/journal.jsonl')) return 'No';
  if (p.includes('/storage/snapshots/')) return 'No - verify first';
  if (p.includes('/storage/backups/') || p.includes('/storage/emergency/') || p.includes('/storage/legacy-backups/')) return 'Yes - after backup and verification';
  if (p.endsWith('/records.json') || p.endsWith('/records.backup.json')) return 'Yes - after verification';
  if (/\/(Cache|Code Cache|GPUCache|DawnGraphiteCache|DawnWebGPUCache|chromium-cache|blob_storage|Session Storage|Shared Dictionary|Network)\b/.test(p)) return 'Yes - app closed';
  if (p.includes('/Local Storage/')) return 'Verify first';
  if (/\/(DIPS|DIPS-wal|SharedStorage|SharedStorage-wal|Local State|Preferences)$/.test(p)) return 'Yes - app closed';
  return 'Verify first';
}

function cleanupRecommendations() {
  return [
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette-recovery-runner', 'Abandoned recovery-runner storage area, separate from the app productName path.', 'Low', 'None found in current code path.', 'Yes'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\chromium-cache', 'Duplicated Chromium cache/profile experiment under the main app data path.', 'Low', 'Electron will regenerate cache files.', 'No, app should be closed.'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\Cache', 'Chromium HTTP cache, not business data.', 'Low', 'Electron will regenerate cache files.', 'No, app should be closed.'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\Code Cache', 'Chromium compiled JS/WASM cache.', 'Low', 'Electron will regenerate cache files.', 'No, app should be closed.'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\GPUCache', 'Chromium GPU cache.', 'Low', 'Electron will regenerate cache files.', 'No, app should be closed.'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\DawnGraphiteCache', 'Chromium graphics cache.', 'Low', 'Electron will regenerate cache files.', 'No, app should be closed.'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\DawnWebGPUCache', 'Chromium WebGPU cache.', 'Low', 'Electron will regenerate cache files.', 'No, app should be closed.'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\blob_storage', 'Empty Chromium blob storage folder.', 'Low', 'Electron may recreate it.', 'No, app should be closed.'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\Network\\*.tmp', 'Temporary Chromium network files.', 'Low', 'None.', 'No, app should be closed.'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\records.json', 'Old standalone records JSON not referenced by current storage.js.', 'Medium', 'Verify no legacy tooling still reads it.', 'Yes'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\records.backup.json', 'Old standalone records backup not referenced by current storage.js.', 'Medium', 'Verify no legacy tooling still reads it.', 'Yes'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\storage\\backups', 'Historical SQLite/migration backup artifacts; very large.', 'Medium', 'Retain external/pre-cleanup archive before removal.', 'Yes'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\storage\\emergency', 'Emergency shutdown JSON exports from previous recovery work.', 'Medium', 'Confirm current config and SQLite data are healthy.', 'Yes'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\storage\\legacy-backups', 'Legacy config backup copies from migration experiments.', 'Medium', 'Confirm PRE_CLEANUP_BACKUP archive integrity.', 'Yes'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\storage\\snapshots', 'Older SQLite snapshots. Useful for rollback, but non-current.', 'Medium', 'Keep until future reset/migration has its own verified backup.', 'Yes'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\Session Storage', 'Chromium session storage runtime data.', 'Low', 'Electron will regenerate as needed.', 'No, app should be closed.'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\Shared Dictionary', 'Chromium shared dictionary cache.', 'Low', 'Electron will regenerate as needed.', 'No, app should be closed.'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\DIPS* / SharedStorage*', 'Chromium profile metadata, not app records.', 'Low', 'Electron may recreate it.', 'No, app should be closed.'],
    ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\Local Storage', 'Browser localStorage/LevelDB may include fallback recovery data.', 'Medium', 'Inspect for sdc_lastLocalBackup or companyProfile before removal.', 'Yes']
  ];
}

function generateDataReport(data, schemas) {
  const rows = Object.entries(data).map(([key, value]) => [key, typeOf(value), Array.isArray(value) ? value.length : '1', key === 'companyProfile' ? 'Company/profile settings' : 'Application entity']);
  const sections = [];
  sections.push('# Data Structure Report');
  sections.push('');
  sections.push(`Source audited: \`${configPath}\``);
  sections.push(`Generated: ${new Date().toISOString()}`);
  sections.push('');
  sections.push('Sensitive values are redacted in samples. The audit did not modify the source file.');
  sections.push('');
  sections.push('## Top-Level Entities');
  sections.push(mdTable(['Entity', 'Type', 'Record count', 'Purpose'], rows));
  sections.push('');
  for (const [entity, value] of Object.entries(data)) {
    sections.push(`## ${entity}`);
    if (Array.isArray(value)) {
      sections.push(`Purpose: ${purposeEntity(entity)}`);
      sections.push(`Records: ${value.length}`);
      const schemaRows = Object.entries(schemas[entity] || {}).map(([field, info]) => [
        field,
        typeList(info),
        reqStatus(info, value.length),
        info.samples.map((sample) => `\`${JSON.stringify(sample)}\``).join(', '),
        relationHint(entity, field)
      ]);
      sections.push(schemaRows.length ? mdTable(['Field', 'Observed types', 'Required/optional', 'Sample values', 'Relationships'], schemaRows) : 'No records currently exist. Shape is inferred from billing draft code.');
    } else if (isObject(value)) {
      const objectRows = Object.entries(value).map(([field, fieldValue]) => [
        field,
        typeOf(fieldValue),
        'Required in current object',
        `\`${JSON.stringify(sampleValue(entity, field, fieldValue))}\``,
        relationHint(entity, field)
      ]);
      sections.push(`Purpose: ${purposeEntity(entity)}`);
      sections.push(mdTable(['Field', 'Observed type', 'Required/optional', 'Sample value', 'Relationships'], objectRows));
    }
    sections.push('');
  }
  sections.push('## Nested Entities');
  sections.push(mdTable(
    ['Nested entity', 'Parent', 'Purpose', 'Fields'],
    [
      ['order.services[]', 'orders', 'Snapshot of billed services at order creation.', '`name`, `category`, `price`'],
      ['order.splitPayments', 'orders', 'Breakdown for split payments.', '`cash`, `pos`, `transfer`'],
      ['draft.selectedServices[]', 'drafts', 'In-progress selected services before order creation.', '`id`, `name`, `category`, `price`, `originalPrice`, optional `overridePrice`']
    ]
  ));
  sections.push('');
  sections.push('## Absent/Non-Persisted Entities');
  sections.push(mdTable(
    ['Requested entity', 'Status'],
    [
      ['settings', '`settings` is not a top-level config entity. Company settings persist as `companyProfile`; UI theme/color live in runtime state/local browser storage.'],
      ['sessions', '`sessions` is not a top-level config entity. Login state is in-memory as `appState.currentUser`.'],
      ['appData wrapper', 'The physical JSON file has one top-level key, `appData`, which contains the seven persisted entities above.']
    ]
  ));
  return sections.join('\n');
}

function purposeEntity(entity) {
  return {
    users: 'Application login accounts and roles.',
    prList: 'Referral/PR contacts and hospitals used for billing attribution.',
    inventory: 'Billable service/test catalog with categories and prices.',
    drafts: 'In-progress billing forms saved before order creation.',
    orders: 'Patient billing/order records.',
    auditLog: 'User activity log generated by application actions.',
    companyProfile: 'Company identity and receipt/settings profile.'
  }[entity] || 'Additional persisted application entity.';
}

function relationHint(entity, field) {
  const key = `${entity}.${field}`;
  return {
    'orders.referredBy': 'Matches `prList.name` by string.',
    'orders.referredHospital': 'Usually copied from `prList.hospital`, can be free text.',
    'orders.services': 'Contains service snapshots derived from `inventory` selections.',
    'orders.staffName': 'Copied from current user full name.',
    'auditLog.user': 'Copied from current user full name.',
    'auditLog.role': 'Copied from current user role.',
    'users.role': 'Controls feature access.',
    'inventory.name': 'Matched to order service names.',
    'companyProfile.logo': 'Used by login/receipt/settings UI.'
  }[key] || '';
}

function generateRelationshipReport() {
  const relationships = [
    ['User authenticates session', 'users -> appState.currentUser', 'Login matches `username` and `password`; currentUser is in memory only.', 'Code-enforced, not persisted as session.'],
    ['User creates order', 'users -> orders', '`staffName` is copied from currentUser fullName.', 'String copy, no immutable user id FK.'],
    ['User creates audit log', 'users -> auditLog', '`user` and `role` are copied from currentUser.', 'String copy, no immutable user id FK.'],
    ['User changes password', 'users -> users', 'Settings flow mutates matching user password.', 'Production data; not changed in this phase.'],
    ['Order contains services', 'orders -> orders.services[]', 'Each order stores service name/category/price snapshots.', 'Nested array.'],
    ['Order service originates from inventory', 'inventory -> orders.services[]', 'Services selected from inventory; saved order keeps a snapshot.', 'Name/category match after save.'],
    ['Draft contains selected services', 'drafts -> drafts.selectedServices[]', 'Draft saves current billingData before completion.', 'Drafts currently empty.'],
    ['Draft becomes order', 'drafts -> orders', 'Completing billing removes matching draft by PID and pushes order.', 'PID string match.'],
    ['Order links to PR contact', 'prList -> orders', '`orders.referredBy` matches `prList.name` where available.', 'String match, not ID-based.'],
    ['Order links to hospital', 'prList.hospital -> orders.referredHospital', 'Hospital copied from selected PR or entered manually.', 'String copy/free text.'],
    ['Order generates audit entry', 'orders -> auditLog', 'Create/delete/payment-related actions write textual audit details.', 'No explicit order id field in audit entry.'],
    ['Inventory update generates audit entry', 'inventory -> auditLog', 'Inventory add/edit/delete actions call logAction.', 'Textual details.'],
    ['PR update generates audit entry', 'prList -> auditLog', 'PR add/edit/delete actions call logAction.', 'Textual details.'],
    ['Company profile decorates receipts', 'companyProfile -> orders/receipts', 'Receipt and print views read company profile.', 'Not copied into orders.'],
    ['Split payment belongs to order', 'orders -> orders.splitPayments', 'Optional nested object for cash/POS/transfer breakdown.', 'Nullable object.']
  ];
  return [
    '# Entity Relationship Map',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    mdTable(['Relationship', 'Entities', 'How it works', 'Integrity note'], relationships),
    '',
    '## Text Map',
    '',
    '```text',
    'users',
    '  -> appState.currentUser (runtime session only)',
    '  -> orders.staffName',
    '  -> auditLog.user / auditLog.role',
    '',
    'prList',
    '  -> orders.referredBy',
    '  -> orders.referredHospital',
    '',
    'inventory',
    '  -> drafts.selectedServices[]',
    '  -> orders.services[]',
    '',
    'drafts',
    '  -> orders (when billing is completed)',
    '',
    'orders',
    '  -> orders.services[]',
    '  -> orders.splitPayments',
    '  -> auditLog.details',
    '',
    'companyProfile',
    '  -> receipt/login/settings display',
    '```',
    ''
  ].join('\n');
}

function generateArtifactReport(artifacts) {
  const rows = artifacts.map((item) => [
    item.path,
    item.type,
    item.isDirectory ? '-' : item.size,
    item.modified,
    purposeFor(item.path),
    safeRemoveFor(item.path)
  ]);
  const archiveStat = statSafe(backupArchive);
  return [
    '# Storage Artifact Audit',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    `Storage roots scanned: \`${appDataRoot}\`, \`${recoveryRoot}\``,
    `Artifacts discovered: ${artifacts.length}`,
    '',
    '## Pre-Cleanup Backup',
    '',
    mdTable(
      ['Archive', 'Size bytes', 'Status'],
      [[backupArchive, archiveStat ? archiveStat.size : 'missing', 'Created. One locked Chromium cookie cache file could not be read by tar; see cleanup plan notes.']]
    ),
    '',
    '## Artifact Inventory',
    '',
    mdTable(['Path', 'File type', 'Size bytes', 'Last modified', 'Purpose', 'Safe to remove?'], rows),
    ''
  ].join('\n');
}

function generateCleanupPlan() {
  const rows = cleanupRecommendations();
  return [
    '# Cleanup Plan',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    'No deletion was performed. This plan only identifies cleanup candidates for a later verified phase.',
    '',
    '## Backup Status',
    '',
    `Pre-cleanup archive: \`${backupArchive}\``,
    '',
    'Archive note: `tar` reported `Permission denied` for `C:\\Users\\USER\\AppData\\Roaming\\silhouette\\Network\\Cookies`. That file is a Chromium cookie cache/profile database, not a Silhouette business-data file. Re-run the archive with the app fully closed if a byte-for-byte backup of runtime browser cache is required.',
    '',
    '## Recommended Removal Candidates',
    '',
    mdTable(['Item', 'Reason for removal', 'Risk level', 'Dependencies', 'Requires verification first?'], rows),
    '',
    '## Explicit Do-Not-Remove Items',
    '',
    mdTable(
      ['Item', 'Reason'],
      [
        ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\config.json', 'Requested authoritative legacy JSON source for this audit.'],
        ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\storage\\silhouette.db*', 'Current SQLite production store used by storage.js when SQLite is available.'],
        ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\storage\\manifest.json', 'Current storage manifest.'],
        ['C:\\Users\\USER\\AppData\\Roaming\\silhouette\\storage\\journal.jsonl', 'Current storage save journal.']
      ]
    ),
    ''
  ].join('\n');
}

fs.mkdirSync(reportsDir, { recursive: true });

const raw = readJson(configPath);
const data = raw.appData || raw;
const schemas = {};
for (const [key, value] of Object.entries(data)) {
  if (Array.isArray(value)) schemas[key] = summarizeArray(value, key);
}

const artifacts = [...listArtifacts(appDataRoot), ...listArtifacts(recoveryRoot)]
  .sort((a, b) => a.path.localeCompare(b.path));

const reports = {
  'DATA_STRUCTURE_REPORT.md': generateDataReport(data, schemas),
  'ENTITY_RELATIONSHIP_MAP.md': generateRelationshipReport(),
  'STORAGE_ARTIFACT_AUDIT.md': generateArtifactReport(artifacts),
  'CLEANUP_PLAN.md': generateCleanupPlan()
};

for (const [name, content] of Object.entries(reports)) {
  fs.writeFileSync(path.join(repoRoot, name), content, 'utf8');
  fs.writeFileSync(path.join(reportsDir, name), content, 'utf8');
}

const totals = {
  entities: Object.keys(data).length,
  relationships: 15,
  storageArtifacts: artifacts.length,
  cleanupRecommendations: cleanupRecommendations().length,
  recordsPreserved: Object.values(data).reduce((sum, value) => {
    if (Array.isArray(value)) return sum + value.length;
    if (isObject(value)) return sum + 1;
    return sum;
  }, 0),
  nestedOrderServices: (data.orders || []).reduce((sum, order) => sum + (Array.isArray(order.services) ? order.services.length : 0), 0),
  nestedSplitPayments: (data.orders || []).filter((order) => isObject(order.splitPayments)).length,
  backupArchive,
  configReferenceCopy: path.join(workspaceRoot, 'legacy-data', 'config.json')
};
fs.writeFileSync(path.join(reportsDir, 'PHASE2_AUDIT_TOTALS.json'), JSON.stringify(totals, null, 2), 'utf8');
console.log(JSON.stringify(totals, null, 2));
