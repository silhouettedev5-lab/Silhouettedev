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
| Five cold starts / measured memory | BLOCKED | Phase 6D could launch the packaged runtime, but cannot truthfully certify five login-ready starts without a packaged GUI interaction/capture surface. The earlier auto-close probe is excluded because it may interrupt loading. | No min/max/median is claimed. |
| Five-minute / thirty-minute idle soak | BLOCKED | A 30-minute authenticated packaged idle session cannot be verified without the same GUI/login surface. | Existing Phase 4 idle evidence is not substituted for this release gate. |
| Target-monitor UX (four resolutions) | BLOCKED | The required in-app inspection capability is unavailable in this environment; no manual packaged check at the four target resolutions was performed. | Requires actual packaged-app manual verification. |
| Window controls / shutdown/reopen | MANUAL PASS | Prior controlled close/minimize/maximize verification passed; user reports normal operation. | Packaged repetition remains blocked. |
| Persistence/restart | PASS | Targeted persistence regressions verify committed data after reopen/load paths. | No full reload required after mutation. |
| Database integrity | BLOCKED | Fresh disposable clone `phase6d-integrity-profile` was used; Electron-compatible read-only `integrity_check` plus `foreign_key_check` did not complete after repeated bounded waits and was stopped. | No integrity, foreign-key, or user-version result is claimed. |
| Packaged installer build | PASS | Phase 6C isolated the original `taskCount=75` stall to electron-builder's default native Electron-distribution unpack, before application files or ASAR. A supported local `electronDist` path, a separate `release/` output, explicit data/output exclusions, and a minimal ASAR-unpacked renderer host produced `release/win-unpacked/resources/app.asar`, then `release/silhouette Setup 1.0.0.exe` (106.2 MB) with exit code 0. | `better-sqlite3` rebuild passed. The runtime input roots are 12 files / 4.1 MB; the Electron distribution is 76 files / 339.9 MB. |
| Packaged executable workflows | PARTIAL PASS | The final ASAR package runs the unpacked renderer host/bundle and reaches React start and mount from a fresh disposable profile; app logic remains in `app.asar`. Package scans found no audit, seed, profile, staging, company-data, or SQLite files. | Full packaged login and workflow certification remains part of the pending release-only checks below. |

## Test summary

- Dashboard 11/11; Audit 4/4; Analysis 7/7; Records 13/13; Inventory 13/13; PR 5/5; Expenses 4/4; Settings 5/5.
- Electron-backed Sync 6/6 and Billing/Draft/Payment/Delete/Entity/Clinical 17/17.
- Production renderer build passed. No schema change, cloud request, queue scan, queue deletion, or original-company-data destructive test occurred.

## Release-blocking findings

1. **Required release-only evidence is incomplete:** five login-ready packaged cold starts, packaged workflow smoke/restart verification, a 30-minute authenticated idle soak, four-resolution target-monitor verification, and a completed disposable-database integrity check. The current environment lacks the required packaged GUI inspection surface, and the integrity command has not completed.

## Smallest next corrective phase

Run the remaining Phase 6D checks manually in the packaged application with the approved disposable profile, then complete the integrity check on a quiet compatible clone. No application architecture or business-logic change is indicated.

SINGLE-BRANCH RELEASE GATE — FAIL
