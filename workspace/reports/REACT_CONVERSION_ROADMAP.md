# React Conversion Roadmap

Generated: 2026-05-25

Recommended approach: incremental parity conversion, one module at a time, with the existing SQLite database and storage adapter preserved.

## Phase A - Foundation Setup

| Item | Details |
| --- | --- |
| Scope | Add React/Vite or equivalent renderer scaffold, TypeScript optional, routing, AppShell, IPC typings. |
| Dependencies | Existing Electron main/preload/storage behavior. |
| Risks | Breaking app startup or file protocol loading. |
| Validation criteria | React shell loads in Electron, IPC load/save works, no DB changes. |
| Completion criteria | Empty shell with login route and app data provider loads migrated data. |

## Phase B - Authentication

| Item | Details |
| --- | --- |
| Scope | Login, setup, sign-up, logout, session context, password visibility. |
| Dependencies | App data provider, users data. |
| Risks | Changing credential comparison behavior or first-admin setup. |
| Validation criteria | Existing users can log in; logout saves first; setup works on empty user set. |
| Completion criteria | Auth workflows match legacy behavior and audit login/logout/setup. |

## Phase C - Dashboard

| Item | Details |
| --- | --- |
| Scope | Dashboard cards, daily summary, quick stats, payment method modal. |
| Dependencies | Auth/session, orders/inventory/pr selectors. |
| Risks | Incorrect date filtering and payment totals. |
| Validation criteria | Dashboard numbers match legacy app for same DB/date. |
| Completion criteria | Dashboard navigates to all permitted modules. |

## Phase D - Billing

| Item | Details |
| --- | --- |
| Scope | Billing wizard, service search, PR search, VIP overrides, payment panel, duplicate warning, drafts, submit and receipt preview. |
| Dependencies | Inventory, PR contacts, users, autosave, print service. |
| Risks | Financial discrepancies, draft loss, failed save-before-print parity. |
| Validation criteria | Full, installment, split, partial split, VIP, duplicate, and draft workflows pass. |
| Completion criteria | Created orders match legacy object shape and persisted counts increase correctly. |

## Phase E - Records

| Item | Details |
| --- | --- |
| Scope | Patient records, date filters, search all records, daily print, patient details, delete/payment update. |
| Dependencies | Billing data shape, permissions, print service. |
| Risks | Duplicate legacy order IDs; delete behavior must be explicitly preserved. |
| Validation criteria | Records counts and filters match legacy; no orphan service records after save. |
| Completion criteria | View/search/print/delete/payment updates work with migrated data. |

## Phase F - Inventory

| Item | Details |
| --- | --- |
| Scope | Inventory list, search, add/edit/delete, category management, inventory analytics. |
| Dependencies | Permissions, inventory selectors, audit logging. |
| Risks | Role mismatch for `Ztaffs`; category rename side effects. |
| Validation criteria | Role-gated controls match legacy; edits persist; audit entries created. |
| Completion criteria | Inventory workflows are functionally identical. |

## Phase G - PR Management

| Item | Details |
| --- | --- |
| Scope | PR list/search, add/edit/delete, hospital panel, PR stats. |
| Dependencies | PR data, orders, permissions. |
| Risks | Referral counts rely on string name matching. |
| Validation criteria | PR counts/hospital groupings match legacy. |
| Completion criteria | PR workflows persist and audit correctly. |

## Phase H - Audit Logs

| Item | Details |
| --- | --- |
| Scope | History page, filters, search suggestions, pagination. |
| Dependencies | Audit log data, Admin permission. |
| Risks | Duplicate legacy audit IDs; React list keys must avoid id-only keys. |
| Validation criteria | Filters/search/page counts match legacy. |
| Completion criteria | Admin audit view is read-only and complete. |

## Phase I - Settings

| Item | Details |
| --- | --- |
| Scope | Theme/color, password change, company profile/logo, backup/restore. |
| Dependencies | Auth/session, storage IPC, localStorage preference handling. |
| Risks | Password handling and restore overwrite behavior. |
| Validation criteria | Password change logs out; profile appears on receipts/login; backup/restore dialogs work. |
| Completion criteria | Settings parity for Admin and Staff. |

## Phase J - Printing

| Item | Details |
| --- | --- |
| Scope | Receipt template/preview, report print windows, Print Station, CSV exports. |
| Dependencies | Billing, records, analytics. |
| Risks | Receipt layout drift and browser print timing. |
| Validation criteria | Printed receipt/report HTML snapshots match legacy. |
| Completion criteria | All 12 print workflows available. |

## Phase K - Testing

| Item | Details |
| --- | --- |
| Scope | Unit, integration, workflow, storage, and print snapshot tests. |
| Dependencies | Converted modules. |
| Risks | Incomplete parity coverage. |
| Validation criteria | Count/totals parity, workflow success, permission matrix, print snapshots. |
| Completion criteria | Test suite blocks regressions for all critical workflows. |

## Phase L - Electron Packaging

| Item | Details |
| --- | --- |
| Scope | Build config for React renderer, production assets, installer verification. |
| Dependencies | Completed React renderer. |
| Risks | Native SQLite packaging, preload path, file protocol route handling. |
| Validation criteria | Installed app opens migrated DB and preserves all workflows. |
| Completion criteria | Windows package builds and passes smoke tests on migrated production data. |

## Overall Sequencing Rules

- Convert with the migrated SQLite database untouched.
- Keep legacy `storage.js` adapter until React parity is proven.
- Do not change schema, business rules, or workflows during conversion.
- Add explicit parity tests before replacing each legacy view.
- Preserve existing UI text and screen order.
