# Data Migration Report

Generated: 2026-05-25T16:52:59.148Z
Source: `C:\Users\USER\AppData\Roaming\silhouette\config.json`
Source SHA-256: `b3340fd9ee45b5504cedfa4eadff272046af4ef5e67a8db023c3b5953fb5e21c`
Destination: `C:\Users\USER\AppData\Roaming\silhouette\storage\silhouette.db`

| Entity | Migrated records |
| --- | --- |
| users | 3 |
| prList | 714 |
| inventory | 345 |
| orders | 3723 |
| orderServices | 7584 |
| auditLog | 82510 |
| drafts | 0 |
| companyProfile | 1 |

Nested `orders.services[]` records were converted into `order_services` rows with `order_pk`, preserved legacy `order_id`, and `line_index`. Financial values, timestamps, usernames, passwords, staff attribution, referral attribution, legacy order IDs, and audit history were inserted without pruning or deduplication.
