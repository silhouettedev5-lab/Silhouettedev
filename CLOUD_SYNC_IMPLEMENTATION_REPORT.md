# Cloud Sync Implementation Report

## Scope

This phase keeps SQLite as the local source of truth and adds an offline-first Supabase PostgreSQL synchronization foundation. The UI and save flows still write locally first; cloud upload is queued and processed in the Electron main process.

## Local SQLite Additions

- Schema version: `PRAGMA user_version = 2`
- Branch seed: `BR001` / Abuja
- Sync metadata on syncable tables:
  - `branch_id`
  - `sync_status`
  - `created_at`
  - `updated_at`
  - `last_synced_at`
  - `record_hash`
- UUID sync identifiers on major entities:
  - users
  - PR contacts
  - inventory
  - patients
  - orders
  - order services
  - expenses
  - audit logs
  - drafts
  - company profile
- New local tables:
  - `branches`
  - `patients`
  - `expenses`
  - `sync_queue`
  - `sync_state`
  - `sync_conflicts`

The legacy expense JSON file is still written for compatibility, but expenses are now also stored in SQLite and included in sync.

Existing local user passwords remain unchanged for offline compatibility. Cloud user payloads send a hashed `password_hash` value, and future production authentication should move active login verification to Supabase Auth.

## Cloud Schema

Supabase migration:

`supabase/migrations/202605310001_cloud_sync_schema.sql`

Creates:

- `branches`
- `app_users`
- `patients`
- `pr_contacts`
- `inventory_items`
- `billing_orders`
- `billing_order_services`
- `payments`
- `receipts`
- `expenses`
- `audit_logs`
- `drafts`
- `company_profiles`
- `sync_events`
- `sync_conflicts`

Also configures indexes, RLS policies, role types (`Staff`, `Admin`, `Manager`, `CEO`), branch-aware helper functions, realtime publication registration, and a `get_sync_health()` helper for future dashboards.

## Sync Engine

Main-process modules:

- `src/main/sync/syncConfig.js`
- `src/main/sync/supabaseGateway.js`
- `src/main/sync/syncEngine.js`

Behavior:

- Saves remain local and non-blocking.
- SQLite changes enqueue `CREATE`, `UPDATE`, and `DELETE` jobs.
- Background sync checks connectivity silently.
- Pending/failed records are retried with exponential backoff.
- Successful jobs mark records as `synced`.
- Failed jobs mark records as `failed` and preserve the error.
- Conflicts use last-updated-wins and are logged in `sync_conflicts`.

## Configuration

Example environment file:

`.env.example`

Required for sync:

- `SILHOUETTE_SUPABASE_URL`
- `SILHOUETTE_SUPABASE_SERVICE_ROLE_KEY` on controlled migration/sync hosts, or `SILHOUETTE_SUPABASE_ACCESS_TOKEN` for a future authenticated Supabase session
- `SILHOUETTE_BRANCH_ID=BR001`

An anonymous key alone is not enough for background writes because RLS is enabled.

## Scripts

- `npm run sync:apply-schema`
  - Applies the Supabase SQL migration using `SILHOUETTE_SUPABASE_DB_URL` or `SUPABASE_DB_URL`.
- `npm run sync:migrate`
  - Runs under Electron's Node runtime, scans local SQLite, enqueues unsynced records, and pushes them to Supabase.
- `npm run sync:migrate -- --dry-run`
  - Prints local sync health without uploading.
- `npm run test:sync`
  - Runs sync tests under Electron's Node runtime.

## Verification

Completed:

- `npm run test:sync`
- `npm run build:react`
- `npm run test:billing`
- `npm run test:records`
- `npm run test:inventory`
- `npm run test:expenses`
- `npm run test:settings`
- `npm run test:analysis`
- `npm run test:dashboard`
- `npm run test:pr`
- `npm run test:audit`

The sync tests cover:

- Local SQLite UUID and metadata creation
- Queue creation for patients, orders, payments, receipts, expenses, and related records
- Background queue processing without network dependency
- Sync status accounting

+