# SQLite Access Report

Generated: 2026-05-25

Database: `C:\Users\USER\AppData\Roaming\silhouette\storage\silhouette.db`  
Storage module: `storage.js`  
Total SQLite operations identified: 36

## Storage Model

The current renderer still exchanges the legacy full app object:

```js
{ users, prList, inventory, drafts, orders, auditLog, companyProfile }
```

`storage.js` transforms that object to and from relational SQLite tables. The renderer does not issue SQL directly.

## Tables

| Table | Purpose | Primary key | Notes |
| --- | --- | --- | --- |
| `users` | Login accounts | `username` | Preserves password, role, full name, record order. |
| `pr_contacts` | PR/referral contacts | `id` | Preserves optional hospital presence. |
| `inventory` | Test catalog/prices | `id` | Price may be null for legacy rows. |
| `orders` | Billing records | `order_pk` | Preserves legacy `id` as non-unique data. |
| `order_services` | Order service lines | `order_pk + line_index` | FK to `orders(order_pk)`. |
| `audit_logs` | Audit entries | `audit_pk` | Preserves legacy duplicate `id` values. |
| `drafts` | Saved billing drafts | `draft_order` | Stores selected services/split payments as JSON. |
| `company_profile` | Company settings | `id = 1` | Single row. |

## Lifecycle Operations

| Operation | SQL/API | Purpose |
| --- | --- | --- |
| Ensure storage directory | `fs.mkdirSync` | Creates `userData/storage`. |
| Open DB | `new Database(dbPath)` | Opens `silhouette.db`. |
| Set foreign keys | `PRAGMA foreign_keys = ON` | Enforces `order_services` relationship. |
| Set WAL mode | `PRAGMA journal_mode = WAL` | SQLite journaling. |
| Set sync mode | `PRAGMA synchronous = FULL` | Durability preference. |
| Create schema | `CREATE TABLE IF NOT EXISTS ...` | Ensures fresh relational tables exist. |
| Create indexes | `CREATE INDEX IF NOT EXISTS ...` | Query/search support. |
| Close DB | `db.close()` | Available through returned storage API. |

## Read Operations

| Operation | Query | Transformation |
| --- | --- | --- |
| Load users | `SELECT * FROM users ORDER BY record_order` | Maps `full_name` to `fullName`. |
| Load PR contacts | `SELECT * FROM pr_contacts ORDER BY record_order` | Adds `hospital` only when `hospital_present` is true. |
| Load inventory | `SELECT * FROM inventory ORDER BY record_order` | Maps id/name/category/price. |
| Load orders | `SELECT * FROM orders ORDER BY record_order` | Maps snake_case columns to legacy camelCase. |
| Load order services | `SELECT name, category, price FROM order_services WHERE order_pk = ? ORDER BY line_index` | Injects services array into each order. |
| Load audit logs | `SELECT * FROM audit_logs ORDER BY record_order` | Maps audit rows to legacy log objects. |
| Load drafts | `SELECT * FROM drafts ORDER BY draft_order` | Parses `selected_services_json` and `split_payments_json`. |
| Load company profile | `SELECT * FROM company_profile WHERE id = 1` | Returns legacy companyProfile object. |
| Legacy fallback read | Read `legacyFilePath` JSON | Used only if `better-sqlite3` is unavailable. |

## Write Operations

Current saves are full-state replacement transactions.

| Operation | Query/API | Notes |
| --- | --- | --- |
| Begin transaction | `db.transaction(...)` | Groups clear and insert operations. |
| Clear order services | `DELETE FROM order_services` | Child table cleared first. |
| Clear orders | `DELETE FROM orders` | Full replacement. |
| Clear audit logs | `DELETE FROM audit_logs` | Full replacement. |
| Clear drafts | `DELETE FROM drafts` | Full replacement. |
| Clear inventory | `DELETE FROM inventory` | Full replacement. |
| Clear PR contacts | `DELETE FROM pr_contacts` | Full replacement. |
| Clear users | `DELETE FROM users` | Full replacement. |
| Clear profile | `DELETE FROM company_profile` | Full replacement. |
| Insert users | `INSERT INTO users ...` | Preserves username/password/role/fullName. |
| Insert PR contacts | `INSERT INTO pr_contacts ...` | Preserves optional hospital presence. |
| Insert inventory | `INSERT INTO inventory ...` | Preserves price including null. |
| Insert orders | `INSERT INTO orders ...` | Stores internal `order_pk`, legacy `id`, financial fields. |
| Insert order services | `INSERT INTO order_services ...` | Uses inserted order rowid plus preserved legacy order id. |
| Insert audit logs | `INSERT INTO audit_logs ...` | Uses internal `audit_pk`, preserves legacy `id`. |
| Insert drafts | `INSERT INTO drafts ...` | Serializes nested draft data to JSON columns. |
| Insert company profile | `INSERT INTO company_profile ...` | Recreates single row id 1. |
| Checkpoint WAL | `PRAGMA wal_checkpoint(FULL)` | Best-effort after save. |

## Backup And Restore Operations

| Operation | Implementation | Result |
| --- | --- | --- |
| Backup to file | `backupToFile(filePath)` loads current data and writes JSON atomically | Produces JSON backup matching legacy object shape. |
| Restore from file | `restoreFromFile(filePath)` reads JSON, extracts `appData` if present, calls `saveData` | Replaces SQLite content with restored object. |
| Atomic fallback JSON write | `atomicWriteJson` | Used if SQLite module is unavailable. |

## Search, Filtering, Sorting, Pagination

| Concern | Current location | SQLite involvement |
| --- | --- | --- |
| Patient search | Renderer over `orders` array | None. |
| Inventory search | Renderer over `inventory` array | None. |
| PR search | Renderer over `prList` array | None. |
| Audit search/filter/pagination | Renderer over `auditLog` array | None. |
| Analytics/date filters | Renderer over loaded arrays | None. |
| Records daily/month/year filters | Renderer over `orders` array | None. |

## React Conversion Implications

- Phase 1 React conversion should preserve full-object load/save to avoid changing behavior.
- Later optimization can add granular IPC operations, but only after parity tests pass.
- Do not use legacy `orders.id` or `auditLog.id` as unique database or React keys.
- Keep transformation tests around storage load/save to guarantee the renderer receives the legacy shape.
