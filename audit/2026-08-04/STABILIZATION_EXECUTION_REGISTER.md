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

## Phase 4 checkpoint — interactive responsiveness and header tools

- **Title bar:** the visible Close control previously sent `window-close`, whose main-process listener only requested a React confirmation. The confirmation then passed startup/root data to `flush-save-and-close`. `closeApp()` now invokes `request-window-close`; main safely settles an already-queued local save, stops the local sync engine, destroys the active `BrowserWindow`, and quits without any cloud wait. Disposable UI test: minimize, maximize/restore, and a real Close-button click all completed; the renderer endpoint disappeared after close.
- **Dashboard and scroll:** the SQLite dashboard operation was already fast. Renderer delay came from always-on root profiling/performance logging, dashboard entrance/card animations, a persistent header `backdrop-filter`, and paint-heavy card shadows. Production now gates diagnostics behind `SILHOUETTE_DEBUG_PERF=1`, removes dashboard entrance animation, and uses inexpensive header/card paint styles. The full application tree does not idle-rerender: an unauthenticated four-minute observation stayed at two `App` renders; authenticated render increases in the interaction run were attributable to sign-up countdown and explicit user actions, not an idle loop.
- **Navigation:** route shells committed in 45 ms (Inventory) and 135 ms (Records) in the focused run; Records shell was observed in 153 ms. Existing route-specific full `loadModuleData()` responses (for example Inventory still includes historical orders) remain a Phase 7 payload/loading concern, but no longer block the shell response.
- **Patient search:** old header flow was every keystroke + optional in-memory global-order filter + slow `orders LEFT JOIN patients ON id OR pid` request. New flow is a 200 ms debounce, monotonic request token, bounded narrow IPC, and ranked SQLite patient-first/order-fallback lookup returning lightweight patient rows only. It retains PID, name, contact, prefix/partial support, keyboard selection, and mouse selection. On the disposable audit database: worker/IPC was 37/41 ms for ten results; visible suggestions were 332 ms including debounce and renderer scheduling.
- **Test Price Calculator:** old flow filtered `appData.inventory` and stayed unavailable until inventory was globally loaded. New flow uses a 200 ms debounce, monotonic request token, `search-inventory` IPC, and an indexed SQLite name/category lookup returning only id, name, category, and price. The focused run returned 20 options in 9 ms worker / 12 ms IPC and displayed them in 242 ms including debounce.
- **Production bundle:** the prior build command did not quote `process.env.NODE_ENV` correctly. `build:react` now passes a literal production value and minifies. The generated renderer contains neither the React development module path nor the React DevTools development diagnostic; packaged builds run this pre-distribution command. Development diagnostics remain available only through the explicit debug flag.
- **Focused evidence:** `phase4-interaction-003` used a fresh approved disposable clone with `SILHOUETTE_SYNC_DISABLED=1`; the network guard and CDP observer recorded zero Supabase requests. A second fresh-profile check (`phase4-routecheck-004`) opened Billing, Drafts, Records, Inventory, PR Management, Expenses, Analysis, Audit, and Settings with no route error boundary. No schema or financial/business calculation was changed.
- **Phase 4 result:** **PASS** for the scoped fixes. Remaining long tasks are route-specific legacy full-collection loads during heavy-module data completion; these are documented for Phase 7 and were not used to block route shells in this phase.

## Phase 4 corrective runtime checkpoint — normal-start evidence

- **Startup delay:** the new per-stage trace isolated the only expensive startup DTO field: the active read-only database has a 2,086,122-byte `company_profile.logo`. `SELECT * FROM company_profile WHERE id = 1` took 1.717 s, while the equivalent metadata-only query took 145 ms. Startup now returns profile metadata and a small logo only; a large logo loads through independent `loadCompanyLogo()` IPC after shell paint. Against a fresh approved clone, `loadStartupData()` fell from the observed normal-run 10.457 s to 997 ms (3 users, 1 profile); users selected in under 1 ms and the deferred-profile metadata stage completed at 997 ms including SQLite initialization.
- **Sync default:** normal startup previously called `startCloudSyncEngine()` whenever the renderer was ready, checking only `disabled`; configured credentials therefore created an engine and scanned the 211,513-item queue. Sync is now opt-in: only `SILHOUETTE_SYNC_ENABLED=1` or `sync-config.json` `enabled: true`, plus valid credentials, starts it. The queue was neither read for startup processing nor modified/deleted. A fresh normal-mode clone logged `Cloud sync engine skipped ... enabled=false`; network guards recorded no Supabase request.
- **Root timer:** the confirmed one-second root updates were the post-login `successSeconds` interval in `App`. The timer now belongs to `SuccessView`; `App` does not own its countdown state. A five-minute authenticated idle observation remained at five total `App` renders and three `AppShell` renders (zero renders/minute during the interval).
- **Render cost:** the prior 392 ms / 320 ms profiler update occurred with the root countdown path active. It is removed, and header patient typing now owns state in `HeaderPatientSearch`, so its input does not rerender `App` or `AppShell`. A workload-equivalent replacement profiler duration is not available on the approved audit date because its dashboard detail set is empty; no synthetic comparison is recorded.
- **Corrective UX recheck:** fresh-profile patient suggestions appeared in 250 ms, calculator suggestions in 229 ms, and Records shell in 29 ms. Patient SQL measured 7 ms warm and direct renderer IPC 14–15 ms. The real Close control again shut down the audited window. No data work occurred during the five-minute idle interval; buffered startup long tasks are retained in raw observer evidence and are not attributed to idle scrolling.

## Phase 5A checkpoint — generic save caller map (before Billing migration)

`save-data` returns queued success before the worker has committed. `storage.saveData()` then merges module payloads with `loadData()` and `writeRelationalData()` clears/rebuilds relational collections. The table records current React call sites; only the former Billing submit is migrated in 5B.

| File / function | Workflow and payload | Tables potentially touched / unrelated collections | Waits for SQLite commit? | Skipped persistence can look successful? |
| --- | --- | --- | --- | --- |
| `App.jsx` `handleSignup()` fallback | Full `prepared.data` account-creation model | Generic relational rewrite; all loaded collections | No — queued IPC | Yes for worker failure; unsafe raw payload now returns explicit failure |
| `billing/ReactBillingModule.jsx` `submitBilling()` (old) | `nextData`: users, PR, inventory, drafts, orders, profile | Generic rewrite of all relational collections | No | Yes |
| `billing/ReactBillingModule.jsx` `deferSave()` | Draft, quick-PR, and quick-hospital module snapshots | Generic merged rewrite, including unrelated orders/inventory/audit | No | Yes |
| `drafts/ReactDraftsModule.jsx` `deleteDraft()` | Draft module snapshot | Generic merged rewrite | No | Yes |
| `records/ReactRecordsModule.jsx` `persist()` fallback | Records module snapshot | Generic merged rewrite | No | Yes |
| `inventory/ReactInventoryModule.jsx` `persist()` | Inventory/orders/audit module snapshot | Generic merged rewrite | No | Yes |
| `expenses/ReactExpensesModule.jsx` `persist()` | Expenses/orders/audit module snapshot | Generic merged rewrite | No | Yes |
| `pr-management/ReactPRManagementModule.jsx` `persist()` | PR/orders/audit module snapshot | Generic merged rewrite | No | Yes |
| `settings/ReactSettingsModule.jsx` `persist()` | Users/profile/audit module snapshot | Generic merged rewrite | No | Yes |
| `clinical-services/ReactClinicalServicesModule.jsx` `persist()` and submit/delete callers | Clinical-services module payload | Special legacy path clears/rebuilds clinical tables | No | Yes |

`storage.saveData()` now returns `{ success: false, skipped: true, reason: 'partial-payload-protection' }` when it refuses an unsafe payload; `main.js` returns the same explicit result for raw non-module unsafe IPC payloads. Existing module payloads remain deferred to 5C–5F because they are merged before the legacy protection check.

## Phase 5B checkpoint — targeted Billing

- **Old flow:** `submitBilling()` built `nextData`, appended the order in React, scheduled generic `saveData()`, and opened the receipt before SQLite had committed. The generic writer could clear/rewrite unrelated relational data.
- **New flow:** `submitBilling()` → `createBilling({ order, currentUser })` → narrow preload IPC → save worker → one SQLite transaction. It upserts the affected patient, inserts one order and selected service rows, records the existing order-based payment fields plus compact future-sync events, removes only matching PID draft rows when present, writes one `CREATE_BILLING` audit event, commits, and returns `{ success, orderId, savedAt, removedDrafts }`. React updates only its local Billing route state and opens the receipt after success.
- **Duplicate/failure behavior:** the final action is disabled and guarded while in flight. SQLite also rejects an already-saved order ID. Failed responses keep the form and do not open a receipt.
- **Measured disposable IPC run:** fresh approved profile `phase5-billing-001`, with `SILHOUETTE_SYNC_DISABLED=1` and the network guard enabled. The narrow command was **525 bytes**. Renderer IPC round trip was **413 ms**; worker transaction stages were begin → order **46 ms** → services **5 ms** → order-based payment/receipt events **4 ms** → audit **10 ms** → commit **335 ms**, about **400 ms** transaction total. The old full-state payload was not replayed because it risks a destructive relational rewrite; its documented shape was users, PR, inventory, drafts, complete orders, and profile.
- **Verification:** targeted storage test passed on a temporary Electron-runtime database: valid commit, duplicate rejection, forced `order_services` transaction failure with no order/audit left behind, unchanged unrelated users/PR/inventory, and explicit unsafe-partial failure. The live disposable IPC duplicate call returned failure in **8 ms**. No schema change, no `loadData()` after commit, no sync-queue scan, and no Supabase/network request occurred. The preserved queue was not deleted or processed.
- **Phase 5B result:** **PASS**. Checkpoint reached; Drafts, Payments, Record Delete, Inventory, PR, Expenses, and Settings remain intentionally unmodified for 5C–5F approval.

## Phase 5C checkpoint — targeted Draft persistence

- **Old flow:** Billing leave-save and Billing draft-modal delete built a full Billing module snapshot and sent it through the 20 ms `deferSave()` → generic `saveData()` queue; the snapshot included users, PR, inventory, drafts, complete orders, and profile. The Drafts route removed a card before its own generic queued save had committed. These operations could overlap and both could report queue success before SQLite persisted.
- **New flow:** `createDraft`, `updateDraft`, and `deleteDraft` are narrow preload/IPC/worker commands. Their short SQLite transactions touch one `drafts` row (its services remain in the existing `selected_services_json` field), one audit row, and compact affected sync events only. They return the committed draft or deleted UUIDs. Billing and Drafts route state update after commit; failures retain visible draft/form state and allow retry. No Draft React workflow calls generic `saveData()`.
- **Autosave / continue:** there was no SQLite autosave: the existing 180 ms debounce writes recovery state to `sessionStorage` only. It remains bounded and produces **zero SQLite writes during typing**, so no stale disk autosave can overwrite a newer draft. Explicit saves are serialized per draft key. Continue reads the selected draft already supplied by the Drafts route, stores it in session state, and performs no IPC write or application reload.
- **Measured disposable IPC run:** fresh profile `phase5-drafts-001` ran with sync disabled and network guard enabled. Create payload **537 bytes**, **266 ms** renderer round trip / about **252 ms** transaction; update payload **585 bytes**, **163 ms** round trip / about **127 ms** transaction; delete payload **119 bytes**, **116 ms** round trip / about **108 ms** transaction. No `loadData()` request or route/application reload followed these mutations.
- **Failure and regression verification:** Electron-runtime Draft test passed valid create, one-row update, read-only continue, forced insert rollback, forced delete rollback with the original draft preserved, and successful targeted delete. `npm run test:billing` passed **12/12**, including the Phase 5B Billing transaction regression. `npm run test:sync` passed **6/6**; production renderer build passed. No schema change, queue deletion/scan, Supabase request, or original-company-data write occurred.
- **Phase 5C result:** **PASS**. Payments, Record Delete, Inventory, PR, Expenses, and Settings remain unmodified pending approval.
