# Final Storage Certification

Generated: 2026-05-25T16:52:59.148Z

| Metric | Value |
| --- | --- |
| Migration success status | PASS |
| Integrity status | PASS |
| Database location | C:\Users\USER\AppData\Roaming\silhouette\storage\silhouette.db |
| Database size bytes | 77713408 |
| Database SHA-256 | 398eb4a8a7807e4315e206cf99f735a1c78ff9e30f7cea60cb061ed802fc4f4f |
| Schema version | 1 |
| Original config SHA-256 | b3340fd9ee45b5504cedfa4eadff272046af4ef5e67a8db023c3b5953fb5e21c |
| React conversion readiness | READY - relational schema exists and counts match |
| Migration readiness status | READY |

## Record Counts

| Entity | Original | Migrated |
| --- | --- | --- |
| users | 3 | 3 |
| prList | 714 | 714 |
| inventory | 345 | 345 |
| orders | 3723 | 3723 |
| auditLog | 82510 | 82510 |
| drafts | 0 | 0 |
| companyProfile | 1 | 1 |
| orderServices | 7584 | 7584 |

No business records were deleted, pruned, soft-deleted, deduplicated, or tombstoned during this migration.

## Notes

Legacy `orders.id` and `auditLog.id` values contain duplicates in `config.json`. The fresh schema preserves those values as authoritative data and uses internal SQLite primary keys for those two tables so no records are lost.
