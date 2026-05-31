# React Architecture Blueprint

Generated: 2026-05-25

Goal: preserve 100% of existing Silhouette clinic functionality before any redesign or feature work.

## Recommended Folder Structure

```text
src/
  main/
    main.ts
    ipc/
      storage.ipc.ts
      window.ipc.ts
      backup.ipc.ts
    services/
      storageService.ts
      backupService.ts
  preload/
    preload.ts
    electronApi.ts
  renderer/
    app/
      App.tsx
      AppShell.tsx
      routes.tsx
      providers.tsx
    pages/
      LoginPage.tsx
      DashboardPage.tsx
      BillingPage.tsx
      DraftsPage.tsx
      RecordsPage.tsx
      InventoryPage.tsx
      PRManagementPage.tsx
      AnalyticsPage.tsx
      HistoryPage.tsx
      StaffManagementPage.tsx
      SettingsPage.tsx
    components/
      layout/
      forms/
      feedback/
      tables/
      modals/
      print/
      search/
      analytics/
    domains/
      auth/
      billing/
      records/
      inventory/
      pr/
      analytics/
      audit/
      settings/
      printing/
    hooks/
      useAppData.ts
      useAutosave.ts
      usePermissions.ts
      useBillingDraft.ts
      usePrint.ts
    state/
      AppDataContext.tsx
      SessionContext.tsx
      UIStateContext.tsx
    services/
      api.ts
      storageClient.ts
      printClient.ts
    utils/
      currency.ts
      dates.ts
      ids.ts
      filters.ts
      legacyTransforms.ts
      validation.ts
```

## Page Structure

| React page | Legacy source | Notes |
| --- | --- | --- |
| `LoginPage` | `components.Login` plus setup/sign-up handlers | Preserve setup/sign-up/login modes. |
| `DashboardPage` | `renderDashboard` and daily summary sections | Keep quick cards and modals. |
| `BillingPage` | `renderBilling`, billing helpers | Most complex; convert after state/services are stable. |
| `DraftsPage` | `renderDrafts` | Depends on billing state. |
| `RecordsPage` | `renderRecords`, record card grids, filters | Needs internal row key strategy. |
| `InventoryPage` | `renderInventory` | Role-gated controls and category management. |
| `PRManagementPage` | `renderPRManagement` | PR table, hospital panel, suggestions. |
| `AnalyticsPage` | `renderAnalytics` | Large page; split into report sections. |
| `HistoryPage` | `renderHistory` | Admin-only audit log. |
| `StaffManagementPage` | `renderStaffManagement` | Admin-only user management. |
| `SettingsPage` | `renderSettings` | Theme/password/profile/backup/restore. |

## State Strategy

| State area | Recommended owner | Initial approach |
| --- | --- | --- |
| Business data | `AppDataContext` or Zustand-like store | Load full legacy object; save full object for parity. |
| Session | `SessionContext` | `currentUser`, login/logout state. |
| Billing wizard | Billing domain reducer | Patient form, selected services, payment state, VIP mode. |
| UI state | `UIStateContext` or local state | Current route, modals, sidebar, filters, date override. |
| Preferences | Settings state + `localStorage` | Theme/color/date verification parity. |
| Derived analytics | Selectors/hooks | Pure functions over loaded arrays. |

## Routing Structure

Use a small route map that mirrors `currentView` values:

| Route | Legacy view |
| --- | --- |
| `/login` | `login` |
| `/dashboard` | `dashboard` |
| `/billing` | `billing` |
| `/drafts` | `drafts` |
| `/records` | `records` |
| `/inventory` | `inventory` |
| `/pr-management` | `pr-management` |
| `/analytics` | `analytics` |
| `/history` | `history` |
| `/staff-management` | `staff-management` |
| `/settings` | `settings` |

For Electron, client routing can be memory/hash based to avoid file protocol refresh issues.

## Authentication Architecture

- Keep existing user/password behavior for parity.
- `AuthProvider` owns `currentUser`.
- `login(username,password)` must preserve lowercase comparison.
- `logout()` must perform blocking save before clearing session.
- `RequireRole`/`Can` components should use a centralized permission matrix.

## Database Layer Structure

Initial React conversion should not change SQLite behavior:

```text
renderer -> storageClient.loadData/saveData
preload -> ipcRenderer.invoke
main ipc -> storageService
storageService -> storage.js relational SQLite
```

Later optimization can add record-level IPC methods after parity is proven.

## Component Strategy

| Layer | Examples |
| --- | --- |
| Primitives | Button, Input, NumberInput, DateInput, Select, Checkbox, Badge, Card, Modal, Toast, Table. |
| Layout | AppShell, Sidebar, Header, PageHeader, Toolbar, StatGrid. |
| Domain components | BillingWizard, ServiceSelector, PaymentPanel, PatientRecordCard, InventoryTable, PRTable, AuditTable. |
| Print components | ReceiptTemplate, ReceiptPreviewModal, ReportPrintTemplate, PrintStation. |
| Search components | SearchBox, AutocompleteList, PatientSearchModal, InventorySearch, PRSearch. |

## Hooks

| Hook | Purpose |
| --- | --- |
| `useAppData` | Load/save full app data. |
| `useAutosave` | Debounced and blocking saves. |
| `usePermissions` | Role checks. |
| `useBillingWizard` | Step transitions, draft handling, validation. |
| `useAnalytics` | Derived metrics and filters. |
| `usePrint` | Receipt/report print helpers. |
| `useDateOverride` | Header date override and daily verification. |

## Testing Strategy

- Storage transform tests: SQLite load/save returns exact legacy object shape.
- Business rule tests: payment, discount, split, installment, draft, permissions.
- Component tests: each page renders required controls for Admin/Staff.
- Workflow tests: create billing, save draft, delete record, update payment, backup/restore.
- Print snapshot tests: receipts and reports.
- Data parity tests: load migrated DB and verify counts/totals remain unchanged.

## Conversion Constraints

- Do not redesign layout in the conversion pass.
- Preserve screen names, labels, filters, and modal flows.
- Preserve all current role quirks, including `Ztaffs` inventory edit/delete.
- Preserve duplicate legacy IDs by using internal database keys or generated React keys.
- Keep full-state save until all pages are converted and tested.
