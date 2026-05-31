# SQLite Reset Report

Generated: 2026-05-25T16:52:59.148Z

Only obsolete SQLite/storage experiment artifacts were removed after the full pre-reset backup. `config.json`, active application source code, and assets were retained.

## Removed Items

| Path | Type | Reason | Risk assessment |
| --- | --- | --- | --- |
| C:\Users\USER\AppData\Roaming\silhouette\storage\silhouette.db | file | Previous key-value SQLite implementation artifact. | Backed up before removal. |
| C:\Users\USER\AppData\Roaming\silhouette\storage\silhouette.db-wal | file | Previous SQLite WAL companion file. | Backed up before removal. |
| C:\Users\USER\AppData\Roaming\silhouette\storage\silhouette.db-shm | file | Previous SQLite shared-memory companion file. | Backed up before removal. |
| C:\Users\USER\AppData\Roaming\silhouette\storage\manifest.json | file | Previous manifest for snapshot/key-value storage. | Backed up before removal. |
| C:\Users\USER\AppData\Roaming\silhouette\storage\journal.jsonl | file | Previous append-only storage journal. | Backed up before removal. |
| C:\Users\USER\AppData\Roaming\silhouette\storage\snapshots | directory | Old snapshot databases from previous implementation. | Backed up before removal. |
| C:\Users\USER\AppData\Roaming\silhouette\storage\backups | directory | Old migration/backup database artifacts. | Backed up before removal. |
| C:\Users\USER\AppData\Roaming\silhouette\storage\legacy-backups | directory | Legacy config backup copies from previous migration experiments. | Backed up before removal. |
| C:\Users\USER\AppData\Roaming\silhouette\storage\emergency | directory | Emergency JSON recovery exports from previous storage work. | Backed up before removal. |
| C:\Users\USER\AppData\Roaming\silhouette-recovery-runner | directory | Recovery-runner SQLite experiment outside the active app path. | Backed up before removal. |

## Retained Items

| Path | Reason |
| --- | --- |
| C:\Users\USER\AppData\Roaming\silhouette\config.json | Authoritative business data source. |
| C:\Users\USER\OneDrive\Documents\silhouette | Active application source code and assets are preserved. |
| C:\Users\USER\AppData\Roaming\silhouette\storage\silhouette.db | Fresh relational SQLite database created after reset. |
| C:\Users\USER\AppData\Roaming\silhouette\storage\silhouette.db-shm | Runtime companion file for the fresh database. |
| C:\Users\USER\AppData\Roaming\silhouette\storage\silhouette.db-wal | Runtime companion file for the fresh database. |

## Removal Failures

None after elevated AppData filesystem permission was granted.
