# Migration Validation Report

Generated: 2026-05-25T16:52:59.148Z

## Counts

| Entity | Expected | Actual | Difference |
| --- | --- | --- | --- |
| users | 3 | 3 | 0 |
| prList | 714 | 714 | 0 |
| inventory | 345 | 345 | 0 |
| orders | 3723 | 3723 | 0 |
| auditLog | 82510 | 82510 | 0 |
| drafts | 0 | 0 | 0 |
| companyProfile | 1 | 1 | 0 |
| orderServices | 7584 | 7584 | 0 |

## Financial Totals

| Metric | Source total | SQLite total | Difference |
| --- | --- | --- | --- |
| total | 181055750 | 181055750 | 0 |
| amountPaid | 180480750 | 180480750 | 0 |
| balance | 345000 | 345000 | 0 |
| discount | 881950 | 881950 | 0 |

## Integrity Checks

| Check | Result |
| --- | --- |
| foreignKeyCheckRows | 0 |
| integrityCheck | ok |
| orphanOrderServices | 0 |
| duplicateOrderIds | 22 |
| duplicateAuditIds | 2809 |
| missingServiceRows | 0 |

## Warnings

| Warning | Count |
| --- | --- |
| ordersWithUnmatchedPrName | 1240 |
| orderServicesWithUnmatchedInventoryName | 2 |
| inventoryNullPrices | 2 |

## Failures

None.
