# Stable Single-Branch Release Gate

**Baseline:** `1f7bac4` (`Close generic React persistence paths`)  
**Scope:** offline React/Electron single-branch application; all destructive tests used temporary/disposable databases. No Supabase activation or original-company-data write occurred in this phase.

| Scenario | Result | Evidence | Timing / notes |
| --- | --- | --- | --- |
| Source checkpoint | PASS | Required Phase 3–5 commits are present; tracked source remained at `1f7bac4`. | Existing untracked audit material was preserved. |
| Production React renderer | PASS | `npm run build:react` completed successfully. | Minified production bundle generated. |
| Cloud isolation | PASS | Sync configuration requires explicit enablement; prior controlled runs recorded no Supabase requests or queue processing. | No cloud activity introduced in Phase 6. |
| Generic React persistence | PASS | Final `src/renderer` search found zero `saveData(` calls. | Generic APIs remain legacy/internal compatibility only. |
| Login/post-login readiness | MANUAL PASS | User confirmed the stabilized application is smooth and functional; Phase 3 evidence confirms no automatic post-login full load. | Packaged repetition remains blocked below. |
| Dashboard/navigation | MANUAL PASS | User confirmation plus dashboard suite 11/11; narrow Dashboard loader and route-shell checks were previously measured. | No formula changes. |
| Patient search/calculator | MANUAL PASS | User confirmation plus prior measured narrow-search evidence (patient 250–332 ms; calculator 229–242 ms including debounce). | No global inventory/order dependency restored. |
| Billing/drafts/payments/record deletion | PASS | Electron-backed targeted persistence suite: 17/17. | Includes duplicate and rollback coverage; payment payload 312 B, delete payload 184 B. |
| Inventory/PR/expenses/settings/users | PASS | Inventory 13/13, PR 5/5, Expenses 4/4, Settings 5/5. | Targeted mutation coverage retained. |
| Clinical Services | PASS | Clinical-specific suite 16/16 plus targeted mutation coverage in the 17/17 persistence suite. | No full snapshot save or route-load repair write. |
| Records/Audit large-data behavior | PASS | Records 13/13 and Audit 4/4; SQLite page queries use `LIMIT/OFFSET`. | Current React Audit route uses `loadAuditPage`; full-history fallback is compatibility-only. |
| Analysis | PASS | Analysis suite 7/7. | Existing calculations preserved. |
| Failure/recovery safety | PASS | Billing, draft, payment, record-delete, entity, and Clinical rollback tests pass. | Unsafe partial generic save returns explicit non-success. |
| Five cold starts / measured memory | BLOCKED | No controlled five-start disposable-profile run was available in this environment. | Do not infer a median from prior single-profile runs. |
| Five-minute / thirty-minute idle soak | BLOCKED | Prior focused idle evidence exists, but a new controlled 30-minute Phase 6 soak was not run. | Requires an interactive disposable-profile session. |
| Target-monitor UX (four resolutions) | BLOCKED | No target-monitor automation or capture surface was available. | Requires manual clinic-monitor verification. |
| Window controls / shutdown/reopen | MANUAL PASS | Prior controlled close/minimize/maximize verification passed; user reports normal operation. | Packaged repetition remains blocked. |
| Persistence/restart | PASS | Targeted persistence regressions verify committed data after reopen/load paths. | No full reload required after mutation. |
| Database integrity | BLOCKED | Read-only `integrity_check`/`foreign_key_check` on the disposable audit profile exceeded the bounded 60-second command window; no result is claimed. | Must complete on a quiet disposable clone. |
| Packaged installer build | PASS | Phase 6C isolated the original `taskCount=75` stall to electron-builder's default native Electron-distribution unpack, before application files or ASAR. A supported local `electronDist` path, a separate `release/` output, and explicit data/output exclusions produced `release/win-unpacked/resources/app.asar` (25.0 MB), then `release/silhouette Setup 1.0.0.exe` (106.2 MB) with exit code 0. | `better-sqlite3` rebuild passed. The runtime input roots are 12 files / 4.1 MB; 73 copied Electron runtime files total about 339.7 MB. |
| Packaged executable workflows | PARTIAL PASS | Unpacked and installed executables both launched from fresh disposable profiles with `ELECTRON_RUN_AS_NODE` cleared; the installed runtime also completed the existing controlled auto-close hook. Package scans found no audit, seed, profile, staging, company-data, or SQLite files. | Full packaged login and workflow certification remains part of the pending release-only checks below. |

## Test summary

- Dashboard 11/11; Audit 4/4; Analysis 7/7; Records 13/13; Inventory 13/13; PR 5/5; Expenses 4/4; Settings 5/5.
- Electron-backed Sync 6/6 and Billing/Draft/Payment/Delete/Entity/Clinical 17/17.
- Production renderer build passed. No schema change, cloud request, queue scan, queue deletion, or original-company-data destructive test occurred.

## Release-blocking findings

1. **Required release-only measurements are incomplete:** five cold starts, a new 30-minute idle soak, target-monitor checks, a completed disposable-database integrity check, and the remaining packaged login/workflow evidence have no final Phase 6 result.

## Smallest next corrective phase

Complete the remaining controlled Phase 6 release checks using the newly verified package and disposable profiles. The Phase 6C configuration explicitly excludes audit/profile/database artifacts from packaging; no application architecture or business logic rewrite is indicated.

SINGLE-BRANCH RELEASE GATE — FAIL
