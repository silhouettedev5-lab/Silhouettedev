# Cleanup Plan

Generated: 2026-05-25T15:29:52.316Z

No deletion was performed. This plan only identifies cleanup candidates for a later verified phase.

## Backup Status

Pre-cleanup archive: `C:\Users\USER\OneDrive\Documents\silhouette\workspace\backups\PRE_CLEANUP_BACKUP.tar`

Archive note: `tar` reported `Permission denied` for `C:\Users\USER\AppData\Roaming\silhouette\Network\Cookies`. That file is a Chromium cookie cache/profile database, not a Silhouette business-data file. Re-run the archive with the app fully closed if a byte-for-byte backup of runtime browser cache is required.

## Recommended Removal Candidates

| Item | Reason for removal | Risk level | Dependencies | Requires verification first? |
| --- | --- | --- | --- | --- |
| C:\Users\USER\AppData\Roaming\silhouette-recovery-runner | Abandoned recovery-runner storage area, separate from the app productName path. | Low | None found in current code path. | Yes |
| C:\Users\USER\AppData\Roaming\silhouette\chromium-cache | Duplicated Chromium cache/profile experiment under the main app data path. | Low | Electron will regenerate cache files. | No, app should be closed. |
| C:\Users\USER\AppData\Roaming\silhouette\Cache | Chromium HTTP cache, not business data. | Low | Electron will regenerate cache files. | No, app should be closed. |
| C:\Users\USER\AppData\Roaming\silhouette\Code Cache | Chromium compiled JS/WASM cache. | Low | Electron will regenerate cache files. | No, app should be closed. |
| C:\Users\USER\AppData\Roaming\silhouette\GPUCache | Chromium GPU cache. | Low | Electron will regenerate cache files. | No, app should be closed. |
| C:\Users\USER\AppData\Roaming\silhouette\DawnGraphiteCache | Chromium graphics cache. | Low | Electron will regenerate cache files. | No, app should be closed. |
| C:\Users\USER\AppData\Roaming\silhouette\DawnWebGPUCache | Chromium WebGPU cache. | Low | Electron will regenerate cache files. | No, app should be closed. |
| C:\Users\USER\AppData\Roaming\silhouette\blob_storage | Empty Chromium blob storage folder. | Low | Electron may recreate it. | No, app should be closed. |
| C:\Users\USER\AppData\Roaming\silhouette\Network\*.tmp | Temporary Chromium network files. | Low | None. | No, app should be closed. |
| C:\Users\USER\AppData\Roaming\silhouette\records.json | Old standalone records JSON not referenced by current storage.js. | Medium | Verify no legacy tooling still reads it. | Yes |
| C:\Users\USER\AppData\Roaming\silhouette\records.backup.json | Old standalone records backup not referenced by current storage.js. | Medium | Verify no legacy tooling still reads it. | Yes |
| C:\Users\USER\AppData\Roaming\silhouette\storage\backups | Historical SQLite/migration backup artifacts; very large. | Medium | Retain external/pre-cleanup archive before removal. | Yes |
| C:\Users\USER\AppData\Roaming\silhouette\storage\emergency | Emergency shutdown JSON exports from previous recovery work. | Medium | Confirm current config and SQLite data are healthy. | Yes |
| C:\Users\USER\AppData\Roaming\silhouette\storage\legacy-backups | Legacy config backup copies from migration experiments. | Medium | Confirm PRE_CLEANUP_BACKUP archive integrity. | Yes |
| C:\Users\USER\AppData\Roaming\silhouette\storage\snapshots | Older SQLite snapshots. Useful for rollback, but non-current. | Medium | Keep until future reset/migration has its own verified backup. | Yes |
| C:\Users\USER\AppData\Roaming\silhouette\Session Storage | Chromium session storage runtime data. | Low | Electron will regenerate as needed. | No, app should be closed. |
| C:\Users\USER\AppData\Roaming\silhouette\Shared Dictionary | Chromium shared dictionary cache. | Low | Electron will regenerate as needed. | No, app should be closed. |
| C:\Users\USER\AppData\Roaming\silhouette\DIPS* / SharedStorage* | Chromium profile metadata, not app records. | Low | Electron may recreate it. | No, app should be closed. |
| C:\Users\USER\AppData\Roaming\silhouette\Local Storage | Browser localStorage/LevelDB may include fallback recovery data. | Medium | Inspect for sdc_lastLocalBackup or companyProfile before removal. | Yes |

## Explicit Do-Not-Remove Items

| Item | Reason |
| --- | --- |
| C:\Users\USER\AppData\Roaming\silhouette\config.json | Requested authoritative legacy JSON source for this audit. |
| C:\Users\USER\AppData\Roaming\silhouette\storage\silhouette.db* | Current SQLite production store used by storage.js when SQLite is available. |
| C:\Users\USER\AppData\Roaming\silhouette\storage\manifest.json | Current storage manifest. |
| C:\Users\USER\AppData\Roaming\silhouette\storage\journal.jsonl | Current storage save journal. |
