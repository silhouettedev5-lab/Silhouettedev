# Application Structure Report

Generated: 2026-05-25

Scope: current Electron clinic application in `C:\Users\USER\OneDrive\Documents\silhouette`, with verified storage at `C:\Users\USER\AppData\Roaming\silhouette\storage\silhouette.db`.

## Folder Structure

| Path | Purpose | Notes |
| --- | --- | --- |
| `main.js` | Electron main process | Owns BrowserWindow, IPC handlers, app shutdown guard, backup/restore dialogs, window controls. |
| `preload.js` | Secure bridge | Exposes `window.electronAPI` methods to the renderer. |
| `index.html` | Renderer UI, styles, state, workflows | Single large HTML/CSS/JS file containing all screens, business rules, render functions, event handlers, printing, and analytics. |
| `storage.js` | SQLite storage adapter | Current relational SQLite adapter for loading/saving the legacy app data shape. |
| `package.json` | App metadata/build config | Electron app with `better-sqlite3` and `electron-store`. |
| `assets/icon.png` | App icon | Used by package/build metadata. |
| `workspace/` | Audit/migration documentation and scripts | Analysis artifacts only, not runtime app code. |
| `*.md` reports | Audit/migration/planning deliverables | Documentation only. |

## Entry Points

| Entry point | Runtime role | Key responsibilities |
| --- | --- | --- |
| `package.json -> main.js` | Electron startup | Launches the app and loads `index.html`. |
| `main.js:createWindow()` | Main process UI host | Creates frameless 1280x1024 BrowserWindow, disables menu, wires safe close. |
| `preload.js` | Isolated renderer bridge | Exposes load/save/backup/restore/window-control IPC methods. |
| `index.html` `DOMContentLoaded` handler | Renderer boot | Loads data, starts date/time header updates, renders the current view, installs save/close recovery handlers. |
| `storage.js:createStorage()` | Storage factory | Opens SQLite under Electron `userData/storage/silhouette.db`. |

## Runtime Architecture

```text
Electron main process
  main.js
    -> BrowserWindow(index.html)
    -> ipcMain: load-data, save-data, backup-data, restore-data
    -> safe shutdown protocol

Preload layer
  preload.js
    -> window.electronAPI

Renderer process
  index.html
    -> appState + module-level arrays
    -> renderApp()/renderMainContent()
    -> inline event handlers and DOM listeners
    -> safeSaveData()/loadData()

Storage layer
  storage.js
    -> better-sqlite3
    -> relational tables
    -> returns legacy JS object shape to renderer
```

## Module Structure

| Module/section | Location | Ownership |
| --- | --- | --- |
| Electron shell | `main.js` | Main process lifecycle, IPC, native dialogs. |
| IPC bridge | `preload.js` | Renderer-safe API surface. |
| App state | `index.html` around `appState`, `users`, `prList`, `inventory`, `orders`, `auditLog` | In-memory source for UI and workflows after load. |
| Data load/save | `index.html` `loadData`, `safeSaveData`, `saveData`, `reloadDataFromDisk`; `storage.js` | Renderer coordinates full-state saves; storage adapter persists relational tables. |
| Rendering | `index.html` `renderApp`, `renderMainContent`, `components` object, `render*` functions | Manual string-template rendering. |
| Authentication | `components.Login`, setup/sign-up/login/password functions | In-memory users plus persisted `users` table. |
| Billing | `renderBilling`, `billingStep`, `updateBillingCalculations`, `submitBilling` | Main clinical billing workflow. |
| Records | `renderRecords`, filtering helpers, patient viewer/details modal | Daily and historical patient record access. |
| Inventory | `renderInventory`, inventory CRUD helpers | Test catalog and pricing. |
| PR management | `renderPRManagement`, PR CRUD, hospital panels | Referral contacts and hospital reporting. |
| Analytics/reporting | `renderAnalytics`, analytics helper functions, print/export functions | Revenue, payment, PR, hospital, test, commission reports. |
| Audit history | `renderHistory`, `logAction`, filters | Read-only audit log UI for Admin. |
| Settings | `renderSettings`, theme/profile/password/backup/restore | User preference and admin data-management controls. |
| Printing | `buildReceiptHTML`, `showReceiptPreview`, `printReceipt`, report print functions | Receipts and reporting printouts. |
| Modals/toasts | `showModal`, `showConfirm`, `showDeleteConfirmation`, `showToast`, specific render modal functions | Feedback, confirmations, overlays. |

## Dependency Map

| Source | Depends on | Used for |
| --- | --- | --- |
| `main.js` | `electron`, `electron-store`, `./storage` | App window, IPC, locating legacy store path. |
| `preload.js` | `electron.ipcRenderer` | Exposes safe renderer API. |
| `storage.js` | `fs`, `path`, `better-sqlite3` | SQLite persistence and fallback JSON backup/restore. |
| `index.html` | `window.electronAPI`, DOM APIs, `localStorage`, optional Chart.js loader | UI, storage calls, rendering, printing, charts, preferences. |
| `package.json` | `electron`, `electron-builder`, `better-sqlite3`, `electron-store` | Runtime/build dependencies. |

## Data Flow Map

```text
Startup:
  DOMContentLoaded -> loadData() -> window.electronAPI.loadData()
  -> main.js ipcMain load-data -> storage.loadDataAsync()
  -> storage.js SELECT tables -> legacy object shape
  -> renderer arrays/users/prList/inventory/orders/auditLog/appState.drafts/companyProfile
  -> renderApp()

Normal save:
  UI workflow mutates in-memory arrays/appState
  -> logAction() for auditable events
  -> safeSaveData()/autoSave()
  -> electronAPI.saveData(full object)
  -> main.js save-data
  -> storage.saveData()
  -> transaction: clear relational tables, insert full state

Backup:
  Settings -> handleBackup()
  -> electronAPI.backupData()
  -> main.js save dialog
  -> storage.backupToFile(loadData())

Restore:
  Settings -> handleRestore()
  -> electronAPI.restoreData()
  -> main.js confirmation + open dialog
  -> storage.restoreFromFile()
  -> BrowserWindow reload
```

## Code Ownership Map

| Concern | Current owner | React conversion owner recommendation |
| --- | --- | --- |
| App shell/window | `main.js` | Keep in Electron main, add typed IPC contracts. |
| DB access | `storage.js` | Keep in main-process service layer; expose smaller query/mutation APIs later. |
| Global state | `index.html` globals | Move to React context/store plus service hooks. |
| View rendering | String templates in `index.html` | Convert view-by-view into route/page components. |
| Business logic | Mixed into renderer functions | Extract to domain modules before or during each React phase. |
| Printing | Renderer-generated HTML | Preserve templates as print services/components. |
| Permissions | Inline role checks | Centralize into `permissions` helper and guarded components. |

## Key Architectural Constraints For React

- The legacy app saves whole application state, not granular records, even though SQLite is now relational.
- The renderer expects dates to be rehydrated into `Date` objects for orders/audit logs.
- Duplicate legacy `orders.id` and `auditLog.id` values exist; React must use stable internal identifiers or composite keys when rendering lists.
- Many workflows rely on global mutable state and immediate `renderApp()` calls.
- Search, filtering, reporting, analytics, and pagination currently happen client-side over loaded arrays.
- Printing uses generated HTML strings and browser print dialogs/iframes.
