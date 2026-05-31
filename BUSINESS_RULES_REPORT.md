# Business Rules Report

Generated: 2026-05-25

Total business rules identified: 53

## Authentication And User Rules

| Rule | Current implementation |
| --- | --- |
| Login requires username and password | Empty values show warning modal. |
| Login comparison is case-insensitive | Username and password are lowercased before comparison. |
| Current session is renderer memory only | `appState.currentUser` is not persisted as a session entity. |
| Initial setup creates Admin | First setup user gets role `Admin`. |
| Added staff users get role Staff | `addNewStaff` pushes role `Staff`. |
| Password change requires current password | Current password must match current user record. |
| New password must satisfy validation | New/confirm fields and minimum length checks are enforced. |
| Password change logs out user | Successful change saves, logs action, then returns to login. |

## Permission Rules

| Rule | Current implementation |
| --- | --- |
| Admin sees Staff Management and History navigation | Sidebar conditional on `role === 'Admin'`. |
| Admin/Staff can access PR Management | `renderPRManagement` blocks other roles. |
| Admin/Staff can access Analytics | `renderAnalytics` blocks other roles. |
| Admin-only history log | `renderHistory` blocks non-admin. |
| Admin-only staff management | `renderStaffManagement` blocks non-admin. |
| Admin-only company profile and backup/restore controls | Settings conditionally renders those sections. |
| Admin-only CSV export button | Analytics export button disabled for non-admin. |
| Inventory edit/delete permits Admin, Staff, Ztaffs | `canEditInventory()` lowercases role and allows `admin`, `staff`, `ztaffs`. |
| Record deletion permits Admin and Staff | `deleteRecord` explicitly allows Admin/Staff. |

## Billing Rules

| Rule | Formula/logic |
| --- | --- |
| Patient ID is generated when patient name is present | `generatePID()` creates `P` plus random 4-digit number. |
| New order ID uses generated patient UUID | `generatePatientUUID()` is used for newly created orders. |
| Staff name is current user full name | Billing step stores `appState.currentUser.fullName`. |
| Patient name can be omitted for quick price checks before services | Step 2 asks confirmation if missing. |
| Final billing requires at least one service | `selectedServices.length === 0` blocks submit. |
| Service price comes from inventory | Selected service stores inventory `price` and `category`. |
| VIP mode can override service price | If `overridePrice != null`, calculations use override. |
| Subtotal is sum of selected service prices | `subtotal += overridePrice ?? price ?? 0`. |
| Discount is capped by subtotal | `calculateDiscount(total, discountAmount)` prevents invalid discount values. |
| Total equals subtotal minus discount | `total = subtotal - finalDiscount`. |
| Payment methods are cash, POS, transfer, split | Stored as lowercase strings, split when more than one split amount is positive. |
| Payment status is full or installment | Full maps status `PAID`; installment maps `PENDING`. |
| Full payment amount paid equals total | `amountPaid = total`, `balance = 0`. |
| Installment requires positive amount paid | Submit blocks if `amountPaid <= 0`. |
| Installment balance equals total minus paid | `balance = Math.max(0, total - paidAmount)`. |
| Split payment amount paid is split sum | Sum of `cash + pos + transfer`. |
| Partial split auto-switches to installment | If split sum > 0 and < total, status becomes installment and balance is recorded. |
| Split equal/full payment remains selected status unless logic changes it | Current code only auto-switches partial split. |
| Referred hospital is explicit field, PR hospital, or Not Specified | Explicit `referringHospital` wins; else matching `prList.name` hospital; else `Not Specified`. |
| Draft with matching PID is removed on completed billing | Drafts array splices first matching `pid`. |
| Save before print is mandatory | Submit aborts print if `safeSaveData` fails. |

## Draft Rules

| Rule | Current implementation |
| --- | --- |
| Drafts auto-save on billing step changes | `billingStep` calls `saveDraft`. |
| Drafts auto-save on navigation away from billing | `renderApp` and navigation guard invoke draft flow. |
| Draft key is PID | Existing draft found by `d.pid === billingData.pid`. |
| Draft requires patient name in navigation modal | Cannot save draft from modal without patient name. |
| Draft stores billing step and last saved date | `draftData` includes `lastSaved` and `billingStep`. |

## Record Rules

| Rule | Current implementation |
| --- | --- |
| Daily records default to current app date | Records filters and dashboard daily views use app date helpers. |
| Search all records disables single-day print | Print daily button disabled while `searchAllRecords` is true. |
| Record status is payment-derived | `status` is `PAID` for full, `PENDING` for installment. |
| Mark fully paid sets payment status and status | Sets `paymentStatus='full'`, `status='PAID'`, amountPaid total, balance 0. |
| Delete record is permanent | No soft-delete/tombstone; order is removed from array and saved. |
| Delete requires destructive confirmation | Uses red-styled delete confirmation. |
| Historical viewing may reload from disk if not found | Search/view paths call reload before showing not-found error. |

## Inventory And PR Rules

| Rule | Current implementation |
| --- | --- |
| Inventory item has name/category/price | Add/edit forms require meaningful values. |
| Inventory prices may be null in legacy data | Migration preserved two null prices; UI formats through currency helpers. |
| Inventory category rename updates matching items | Category edit workflows change category strings across inventory items. |
| PR contact requires name | Add/edit PR validates name. |
| PR phone defaults when missing | Some add flows use `N/A` or optional phone fallback. |
| PR hospital is optional | Empty hospital is allowed and displayed as dash/unassigned. |
| Referral counts are string matches | Orders count where `order.referredBy === pr.name`. |

## Analytics And Reporting Rules

| Rule | Formula/logic |
| --- | --- |
| Total revenue counts paid orders | `orders.filter(status === 'PAID').reduce(total)`. |
| Pending balance counts pending orders | `orders.filter(status === 'PENDING').reduce(total/balance depending helper)`. |
| Payment method totals use split breakdown when present | Split orders contribute cash/POS/transfer subamounts. |
| PR commission is 10 percent | `calculateOrderCommission` / commission reports use 10%. |
| Top tests count order service names | Services are normalized from object or string values. |
| Hospital reports group by referred hospital/hospital field | Hospital performance groups orders by hospital strings. |
| Date filtering uses JavaScript Date comparisons | Day/month/year/range filters are all client-side. |

## Audit Rules

| Rule | Current implementation |
| --- | --- |
| Audit entry prepends to log | `auditLog.unshift(...)`. |
| Audit id is `auditLog.length + 1` | Existing duplicates are possible and preserved. |
| Audit timestamp is current date | Stored as `new Date()` and rehydrated on load. |
| Audit includes current user and role | `user` and `role` copied from `appState.currentUser`. |
| Audit save happens immediately | `logAction` calls `autoSave`. |

## Printing Rules

| Rule | Current implementation |
| --- | --- |
| Receipt uses company profile | Name/address/contact/logo appear on receipt. |
| Receipt service prices use stored order service snapshot | Reprints do not recalculate from inventory. |
| Receipt preview uses iframe `srcdoc` | Print button prints iframe or falls back to `printReceipt`. |
| Report prints open separate windows | Analytics reports write HTML to `window.open` and call `print()`. |
