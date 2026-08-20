# Stabilization Execution Register

## Phase 0 protection record

- **Source checkpoint:** `stabilization-pre-phase0-20260820` at `2dad38f0c4817b64cf0a7e71c54caeebd785ed07` (`main`). Tracked index and worktree changes: none.
- **Active React database:** `%APPDATA%\silhouette\storage\silhouette.db`, resolved by the current Electron path trace. It must not be opened or modified for testing.
- **Approved test database:** a fresh disposable copy of `audit/2026-08-04/seed/user-data`; the seed and source are immutable. Supabase remains disabled.

## Phase 1 confirmed-issues register

| Finding | Confirmed | Source file | Function | User-visible effect | Proposed stabilization phase |
| --- | --- | --- | --- | --- | --- |
| A. Post-login full-application data loading | Yes | `src/renderer/App.jsx` | post-login effect (`1233-1259`) calling `loadData()` | Login shell can contend with an immediate search or navigation; a large root-state merge follows authentication. | 3 |
| B. Generic full-state `saveData` operations | Yes | `storage.js` | `saveData()` / `writeRelationalData()` | Routine module changes can load, merge, clear, and rewrite unrelated relational collections. | 5 |
| C. Partial saves can report success without persistence | Yes | `main.js`, `storage.js` | `save-data` handler / `isUnsafePartialSavePayload()` | UI can receive queued success before SQLite commits; unsafe payloads can return success with `skipped: true`. | 5 |
| D. Broad root React rerendering | Yes — for the post-login full-data merge; a continuous idle root loop is not confirmed | `src/renderer/App.jsx` | post-login `authData` merge | The complete shell can rerender when the full application payload arrives. | 4 |
| E. Sync-disabled mode starts a recurring timer | Yes | `main.js`, `src/main/sync/syncEngine.js` | UI-ready sync startup / `CloudSyncEngine.start()` | Disabled local mode still initializes the engine and a 30-second timer. | 4 |
| F. Patient search lacks debounce/cancellation/isolation | Yes | `src/renderer/App.jsx` | header search effect (`907-947`) | Every keystroke sends a query; local fallback depends on globally loaded orders; stale work still reaches SQLite. | 6 |
| G. Test calculator depends on globally loaded inventory | Yes | `src/renderer/App.jsx` | `ShellUtilityPanel` inventory filtering | Calculator data is unavailable until the app-wide inventory collection has been loaded. | 6 |
| H. Billing save performs excessive unrelated work | Yes | `src/renderer/routes/billing/ReactBillingModule.js`, `storage.js` | `submitBilling()` → generic `saveData()` | Billing sends a broad model and triggers the generic relational rewrite rather than one targeted commit. | 5 |
| I. Route refresh replaces visible content unnecessarily | No — existing evidence identifies this as a runtime verification item, not a confirmed behavior | route storage clients | route refresh/load handlers | No confirmed user-visible replacement has been measured; preserve existing content during Phase 7 validation. | 7 |
| J. Large IPC payloads or full-array transfers | Yes | `preload.js`, `storage.js` | `loadData()`, `loadModuleData()`, `loadAnalysisData()` | Startup and several routes transfer full collections, including all audit rows or all orders, into React. | 3, 7 |

## Phase 2 target local data architecture

`Electron Main → application services → SQLite repositories → narrow preload/IPC APIs → React routes/components`

- **Startup data:** local-auth users, company profile/branding, and minimal local configuration only.
- **Dashboard data:** selected-date detail needed for its drill-downs plus SQLite-calculated selected-date/month aggregates; no inventory, audit, or historical-order collection.
- **Route data:** each route requests only its own rows and aggregates.
- **Search data:** independent bounded SQLite queries; never a dependency on route/global collections.
- **Mutation data:** targeted commands returning affected entities/status after local commit; generic full-state saves remain until their Phase 5 migration.

## Phase 3 checkpoint — startup and post-login loading

- **Old flow:** login success → delayed `App.jsx` `loadData()` → full orders, inventory, drafts, expenses, PR, and audit arrays merged into root `authData`.
- **New flow:** login success → authenticated shell → Dashboard route `loadDashboardData(date)` → selected-day order details plus SQL dashboard aggregates held in route-local state. `authData` remains the startup DTO.
- **Disabled sync:** `SILHOUETTE_SYNC_DISABLED=1` skips engine creation/startup; no recurring timer is allocated. Direct disabled-engine probe passed with no gateway calls.
- **Disposable runtime evidence:** `phase3-routecheck-002` logged one startup request and zero `load-data` requests. Dashboard responses contained `orders`, `dashboardSummary`, and date metadata only; audit and inventory arrays were absent. No Supabase attempt was recorded by the network guard.
- **Measured after change:** normal disposable-profile login reached shell and dashboard in 4.679 s (includes the existing four-second success view); navigation during dashboard loading reached Inventory in 1.048 s. A warmed dashboard request completed in 25 ms main-process round trip / 21 ms worker duration. The default-date dashboard payload was 335 bytes in the first disposable run. Pre-change runtime timing was not captured by the approved audit, so no synthetic before-time is reported.
- **Route-open check:** Dashboard, Billing, Drafts, Records, Inventory, PR Management, Expenses, Analysis, Audit, and Settings opened without a route error boundary.
