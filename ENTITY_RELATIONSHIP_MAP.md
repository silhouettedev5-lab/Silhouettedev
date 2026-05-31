# Entity Relationship Map

Generated: 2026-05-25T15:29:52.106Z

| Relationship | Entities | How it works | Integrity note |
| --- | --- | --- | --- |
| User authenticates session | users -> appState.currentUser | Login matches `username` and `password`; currentUser is in memory only. | Code-enforced, not persisted as session. |
| User creates order | users -> orders | `staffName` is copied from currentUser fullName. | String copy, no immutable user id FK. |
| User creates audit log | users -> auditLog | `user` and `role` are copied from currentUser. | String copy, no immutable user id FK. |
| User changes password | users -> users | Settings flow mutates matching user password. | Production data; not changed in this phase. |
| Order contains services | orders -> orders.services[] | Each order stores service name/category/price snapshots. | Nested array. |
| Order service originates from inventory | inventory -> orders.services[] | Services selected from inventory; saved order keeps a snapshot. | Name/category match after save. |
| Draft contains selected services | drafts -> drafts.selectedServices[] | Draft saves current billingData before completion. | Drafts currently empty. |
| Draft becomes order | drafts -> orders | Completing billing removes matching draft by PID and pushes order. | PID string match. |
| Order links to PR contact | prList -> orders | `orders.referredBy` matches `prList.name` where available. | String match, not ID-based. |
| Order links to hospital | prList.hospital -> orders.referredHospital | Hospital copied from selected PR or entered manually. | String copy/free text. |
| Order generates audit entry | orders -> auditLog | Create/delete/payment-related actions write textual audit details. | No explicit order id field in audit entry. |
| Inventory update generates audit entry | inventory -> auditLog | Inventory add/edit/delete actions call logAction. | Textual details. |
| PR update generates audit entry | prList -> auditLog | PR add/edit/delete actions call logAction. | Textual details. |
| Company profile decorates receipts | companyProfile -> orders/receipts | Receipt and print views read company profile. | Not copied into orders. |
| Split payment belongs to order | orders -> orders.splitPayments | Optional nested object for cash/POS/transfer breakdown. | Nullable object. |

## Text Map

```text
users
  -> appState.currentUser (runtime session only)
  -> orders.staffName
  -> auditLog.user / auditLog.role

prList
  -> orders.referredBy
  -> orders.referredHospital

inventory
  -> drafts.selectedServices[]
  -> orders.services[]

drafts
  -> orders (when billing is completed)

orders
  -> orders.services[]
  -> orders.splitPayments
  -> auditLog.details

companyProfile
  -> receipt/login/settings display
```
