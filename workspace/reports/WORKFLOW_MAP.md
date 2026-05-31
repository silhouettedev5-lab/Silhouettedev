# Workflow Map

Generated: 2026-05-25

Total workflows discovered: 24

## Workflow Inventory

| Workflow | Trigger | Process steps | Validation rules | Storage interactions | Audit events | UI/error/success handling |
| --- | --- | --- | --- | --- | --- | --- |
| Authentication | Login form submit | Normalize username/password to lowercase, find matching user, set `appState.currentUser`, navigate dashboard | Username/password required; password compared case-insensitively | Full data already loaded; audit save after login | `LOGIN` | Warning modal for missing/invalid credentials; render dashboard on success |
| First Admin Setup | Setup form when no users exist | Validate setup fields, push Admin user, set current user, save | Required full name/username/password; password confirmation/minimum rules in setup flow | `autoSave`/full save | `SETUP` | Dashboard after success; modal on validation failures |
| Sign Up | Login screen sign-up toggle | Validate fields, add user, set current user | Required full name/username/password; unique username; password confirmation | `autoSave` | Not consistently logged as a named audit action | Enters dashboard or error modal |
| Logout | Sidebar Logout | Blocking save, log logout, clear user, return Login | Save must succeed before logout | `safeSaveData`, then `logAction` save | `LOGOUT` | Logout halted if save fails |
| Safe Shutdown | Window close/beforeunload | Main sends `start-safe-shutdown`; renderer sync/async saves; confirms shutdown | Blocks close if save fails | `saveDataSync` or blocking `safeSaveData` | Existing draft/audit state preserved | Modal on close abort/failure |
| Create Billing | Billing wizard Complete Billing | Capture patient/services/payment, check duplicate, confirm, remove draft, create order, save, log, preview receipt, reset form | At least one service; installment amount > 0; staff required; duplicate warning; optional patient name allowed for price checks before final validation | Push order, remove draft, full-state save | `CREATE_BILLING` | Blocking save modal, receipt preview, error modal if save-before-print fails |
| Draft Handling | Billing step changes, navigation away, close | `saveDraft` copies billingData with `lastSaved` and `billingStep`; load/delete from Drafts | Patient name required to save draft in navigation modal | Mutates `appState.drafts`, full save | `SAVE_DRAFT`, `DELETE_DRAFT` | Save/discard/cancel modals; Drafts screen for resume |
| Duplicate Patient Review | Submit billing with same-day similar names/PID/contact | Detect same-day similar patient, pause submit, show warning | Same date; simple similarity over patient data | None until user confirms | None until final create | Continue override or cancel/review |
| Service Selection | Billing step 2 search/browse/quick picks | Search inventory by name/category, add selected service, optional VIP override, remove service | Prevent duplicate selected service by id; price defaults to inventory price | Draft save on step transitions | `SAVE_DRAFT` via draft flow | Suggestions, selected list, live totals |
| Payment Calculation | Billing finalization | Select method/status, update split/installment values, compute amount paid/balance | Split less than total auto-records installment; installment requires positive amount | Saved with order | Included in `CREATE_BILLING` details | Direct UI updates for amount/balance |
| Receipt Printing | After billing or reprint | Build receipt HTML, show preview iframe, print through iframe/browser fallback | Requires order object | No data mutation except prior save | None specific | Toast on print/sent; preview closes after print/cancel |
| Search Records | Header quick search / Records search | Filter live `orders`, select result, open patient viewer/details | Query can match patient, PID, referred by, hospital | If not found, attempts reload from disk in some lookup paths | None | Search suggestions/modal, error modal if record unavailable |
| Historical Record Viewing | Records/search/analytics drilldown | Normalize order id, find live order, reload from disk if missing, render modal | Uses string comparison on legacy id | Read only; optional payment updates/deletes from modal | Depends on action taken | Patient modal or not-found error |
| Delete Billing/Record | Delete button in record/details flow | Role check, find order by id, delete matching id(s), log, save, rerender | Admin or Staff only; destructive confirmation required | Filters `orders`, full save | `DELETE_RECORD` | Red delete confirmation; error if record missing |
| Mark Fully Paid | Order details payment control | Confirm, set full status, amountPaid=total, balance=0, save/log, print | Order must exist | Mutates order, full save | `UPDATE_PAYMENT` | Receipt print and success modal |
| Update Payment Method/Split | Order details payment controls | Change method, initialize split, update split amount, recompute amount/balance/status | Numeric split values; split total drives status | Mutates order, full save/commit | `UPDATE_PAYMENT_METHOD`, `UPDATE_SPLIT_PAYMENT` | Toast on failure/success-like rerender |
| Inventory Management | Inventory add/edit/delete/category edit | Role check, validate form, mutate inventory, save/log | Admin/Staff/Ztaffs for edit/delete; name/category/price checks | Full save | `EDIT_INVENTORY`, `DELETE_INVENTORY` | Access denied modal; confirm delete; rerender |
| PR Management | PR add/edit/delete/hospital panel | Validate PR fields, assign phone/hospital, mutate `prList`, save/log | Admin or Staff screen access; name required | Full save | `ADD_PR_AGENT`, `EDIT_PR`, `DELETE_PR` | Suggestions, side panel/modal, delete confirmation |
| User Management | Staff Management add/delete | Admin-only, add Staff user, delete non-current staff | Required full name/username/password; unique username; password length | Full save | `DELETE_STAFF`; add staff has save but no clear audit event found | Access denied for non-admin |
| Password Change | Settings password form | Verify current password, compare new/confirm, update current user password, save, logout | Current password must match; new password minimum/confirmation | Mutates `users`, full save | `CHANGE_PASSWORD` | Success modal then security logout |
| Company Profile Update | Settings profile/logo | Admin-only profile section, validate fields, update profile/logo, save | Name/address/email/contact required for text save; file upload stores data URL | Mutates `companyProfile`, full save/localStorage mirror | `UPDATE_PROFILE` | Success modal and rerender |
| Backup/Restore | Settings admin buttons | Backup opens save dialog; restore confirms and opens file dialog | Admin-only UI; restore requires confirmation | Main-process backup/restore through storage | Restore reloads app; no audit event found | Success/failure modals |
| Audit Log Viewing | History screen | Admin-only filter/search/paginate auditLog | User/action/date filters | Read only | Audit log itself | Access denied for non-admin |
| Analytics/Reports | Analytics screen/filter/print/export | Compute metrics from orders/pr/inventory, filter by dates, drill into PR/hospital/test, print/export | Admin/Staff access; export CSV admin-only | Read only | None | Print windows, CSV download, drilldown modals |
| Theme/Date UI Preferences | Settings/header date controls | Toggle theme/color, override app date, daily time confirmation | Date verification once per day | `localStorage` and in-memory; full app data not always involved | `TIME_VERIFICATION` | Header date display and theme rerender |

## Workflow Coupling Notes

- Most workflows mutate global arrays and then call `autoSave`, `safeSaveData`, or `logAction`.
- `logAction` itself mutates `auditLog` and calls `autoSave`.
- Some workflows call both `safeSaveData` and `logAction`, causing multiple saves for one user action.
- Several lookup workflows use legacy `order.id`; React should avoid using it as a unique React key because duplicate IDs exist in migrated data.
- Records deletion filters by matching legacy id string. Because duplicate order IDs exist, preserving exact behavior means deleting all records with that same string id unless the workflow is corrected in a later explicit change phase.
