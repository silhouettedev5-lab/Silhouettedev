# Pre-Migration Backup Report

Started: 2026-05-25T16:19:37.227Z
Verified: 2026-05-25T16:52:59.148Z

The full pre-reset storage backup was created before obsolete SQLite artifacts were removed.

| Metric | Value |
| --- | --- |
| Primary backup root | C:\Users\USER\OneDrive\Documents\silhouette\workspace\backups\PRE_MIGRATION_BACKUP_2026-05-25T16-19-37-227Z |
| File count | 230 |
| Directory count | 10 |
| Total copied bytes | 3899053291 |
| Verification status | PASS - all selected files copied |

## Backup Scope

| Source | Purpose |
| --- | --- |
| C:\Users\USER\AppData\Roaming\silhouette\config.json | Authoritative legacy business data |
| C:\Users\USER\AppData\Roaming\silhouette\storage | Previous SQLite storage folder, manifests, journals, snapshots, and legacy backups |
| C:\Users\USER\AppData\Roaming\silhouette-recovery-runner | Recovery-runner storage experiment |

## Additional Backup Attempts

| Backup root | Files | Bytes | Status |
| --- | --- | --- | --- |
| C:\Users\USER\OneDrive\Documents\silhouette\workspace\backups\PRE_MIGRATION_BACKUP_2026-05-25T16-04-13-832Z | 230 | 3899053291 | PASS - pre-reset duplicate backup |
| C:\Users\USER\OneDrive\Documents\silhouette\workspace\backups\PRE_MIGRATION_BACKUP_2026-05-25T16-45-12-445Z | 4 | 63672381 | Post-reset retry backup |
| C:\Users\USER\OneDrive\Documents\silhouette\workspace\backups\PRE_MIGRATION_BACKUP_2026-05-25T16-50-39-379Z | 4 | 95907071 | Post-reset retry backup |

## Copy Failures

None for the primary full pre-reset backup.
