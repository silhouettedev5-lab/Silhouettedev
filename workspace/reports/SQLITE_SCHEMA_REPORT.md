# SQLite Schema Report

Generated: 2026-05-25T16:52:59.148Z
Database: `C:\Users\USER\AppData\Roaming\silhouette\storage\silhouette.db`
Schema version: `PRAGMA user_version = 1`

No `deleted_at`, soft-delete, tombstone, legacy compatibility, or migration experiment tables were created.

## Tables

| Table | Purpose | Primary key | Relationship notes |
| --- | --- | --- | --- |
| users | Application login accounts | username | Referenced by copied staff/audit names, no mutable FK. |
| inventory | Billable service/test catalog | id | Order services preserve service snapshots and may match by name. |
| pr_contacts | PR/referral contacts | id | Orders preserve referral attribution by name/hospital string. |
| orders | Billing/order records | order_pk | Preserves legacy `id` values, including duplicates, as data. |
| order_services | Nested order service lines | order_pk + line_index | FK to orders(order_pk). |
| audit_logs | Historical audit entries | audit_pk | Preserves legacy `id` values, including duplicates, as data. |
| drafts | Saved billing drafts | draft_order | Currently zero records. |
| company_profile | Company receipt/settings profile | id = 1 | Single profile row. |

## Indexes

`idx_pr_contacts_name`, `idx_pr_contacts_hospital`, `idx_inventory_name`, `idx_inventory_category`, `idx_orders_date`, `idx_orders_pid`, `idx_orders_referred_by`, `idx_orders_status`, `idx_order_services_name`, `idx_audit_logs_timestamp`, `idx_audit_logs_action`, `idx_audit_logs_user`.
