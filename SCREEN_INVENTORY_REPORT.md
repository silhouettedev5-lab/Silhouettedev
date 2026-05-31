# Screen Inventory Report

Generated: 2026-05-25

Total UI surfaces discovered: 32  
Primary views: 12  
Modal/popup/panel/print surfaces: 20

## Primary Views

| Screen | Purpose | Access path | Roles | Data displayed | Main actions | Dependencies |
| --- | --- | --- | --- | --- | --- | --- |
| Login | Sign in existing users | App startup when users exist | Unauthenticated | Company profile, username/password form | Login, toggle sign-up | `users`, `companyProfile`, `components.Login.handleLogin` |
| Initial Setup | Create first admin when no users exist | Login renderer when `users.length === 0` | Unauthenticated first-run | Setup full name/username/password | Create Admin | `handleFirstTimeSetup`, `users`, `auditLog` |
| Sign Up | Create user from login form | Login toggle | Unauthenticated | Full name, username, password confirmation | Create account and enter app | `handleSignUp`, `users` |
| Dashboard | Operational home and summary | Sidebar, login success | Admin, Staff, other logged-in roles | Daily summary, quick cards, payment summary, patient/test/PR highlights | Navigate to modules, open quick-stat/payment modals | `orders`, `inventory`, `prList`, analytics helpers |
| Billing | Create patient billing/order | Sidebar, Dashboard quick card | Logged-in users | Billing wizard, patient info, PR search, services, payment, receipt preview | Add services, save draft, complete billing, print receipt | `orders`, `inventory`, `prList`, `drafts`, `companyProfile` |
| Drafts | Resume/discard saved billing drafts | Sidebar | Logged-in users | Saved drafts table | Continue draft, delete draft | `appState.drafts`, `loadDraft`, `deleteDraft` |
| Inventory | Test/service catalog and pricing | Sidebar, Dashboard quick card | View: logged-in users; edit: Admin/Staff/Ztaffs | Inventory groups, search, analysis cards | Add test, edit test, delete test, edit category | `inventory`, `orders`, `canEditInventory` |
| PR Management | Referral contacts and hospital view | Sidebar, Dashboard quick card | Admin, Staff | PR list, search, hospital panel, referral counts, PR stats | Add/edit/delete PR, select PR, hospital drilldown | `prList`, `orders` |
| Analytics & Reports | Financial, PR, commission, hospital, test reporting | Sidebar, Dashboard quick card | Admin, Staff | Metrics, charts, payment breakdowns, report tables | Filter dates, print station, export CSV, open drilldown modals | `orders`, `prList`, `inventory`, Chart.js optional |
| Patient Records | Daily and historical record log | Sidebar, Dashboard quick card | Logged-in users | Records cards, date filters, search, daily log | View patient, print daily records, delete record through details | `orders`, record filters |
| Application History Log | Audit log inspection | Sidebar | Admin only | Audit log table with filters/search/pagination | Filter, search, paginate | `auditLog` |
| Settings | Preferences, password, profile, backup/restore | Sidebar | Logged-in users; admin-only subsections | Theme, color, password form, profile, backup/restore | Change theme, change password, update profile/logo, backup/restore | `users`, `companyProfile`, `localStorage`, IPC |

## Modal, Popup, Panel, Drawer, And Print Surfaces

| Surface | Purpose | Access path | Roles | Data displayed/actions | Dependencies |
| --- | --- | --- | --- | --- | --- |
| Quick Search Modal | Global patient search and patient viewer | Header search button | Logged-in users | Search orders, select patient, print receipt | `orders`, `renderSearchModal`, `renderPatientViewer` |
| Calculator Modal | Estimate service costs without billing | Header calculator button | Logged-in users | Inventory search, ad-hoc price overrides, total | `inventory`, calculator state |
| Receipt Preview Modal | Preview and print completed receipt | Billing submit, reprint flows | Logged-in users | Receipt iframe, Print/Cancel buttons | `buildReceiptHTML`, `printReceipt` |
| Order Details Modal | View selected patient/order details | Records, search, analytics drilldowns | Logged-in users | Full record, payment controls, reprint, delete | `orders`, `viewOrderDetails` |
| Duplicate Warning Modal | Warn about same-day similar patient | Billing submit duplicate check | Logged-in users | Matching patients, continue/cancel | `findSimilarPatientToday` |
| Navigate Away Draft Modal | Save/discard unsaved billing on navigation | Leaving Billing with content | Logged-in users | Save draft, discard, cancel | `hasUnsavedBilling`, `saveDraft` |
| Cancel Billing Modal | Save/discard/cancel current billing | Billing Cancel button | Logged-in users | Save draft, discard, cancel | `saveDraft`, `resetBillingData` |
| Category Management Modal | Rename inventory categories | Inventory edit category button | Admin, Staff/Ztaffs via edit helper | Category list/edit controls | `inventory`, category edit helpers |
| Inventory Side Panel | Edit inventory item | Inventory item edit | Admin, Staff/Ztaffs | Test name/category/price form | `inventory`, `saveInventoryModalEdit` |
| PR Side Panel | Edit PR contact | PR edit button | Admin, Staff | Name/phone/hospital form | `prList`, `savePRModalEdit` |
| Hospitals Panel | Browse PRs by hospital | PR Management Hospitals button | Admin, Staff | Hospital grouped PRs | `prList`, `orders` |
| Hospital Patient Modal | Hospital monthly patient drilldown | Analytics hospital table | Admin, Staff | Patients by hospital/month | `orders`, hospital month state |
| PR Agent Modal | PR referral drilldown | Analytics PR links | Admin, Staff | Orders referred by agent | `orders`, `prList` |
| Test Modal | Test patient drilldown | Analytics top-test links | Admin, Staff | Orders containing selected test | `orders`, `inventory` |
| Payment Method Modal | Daily payment-method drilldown | Dashboard payment cards | Logged-in users | Orders by cash/POS/transfer for date | `orders`, dashboard date |
| Quick Stat Modal | Dashboard stat drilldown | Dashboard metric cards | Logged-in users | Revenue/patient/discount/payment detail | `orders`, dashboard helpers |
| Print Station Popup | Select report sections/date range | Analytics Print Station | Admin, Staff | Section checkboxes, range presets/custom dates | `orders`, `prList`, analytics helpers |
| Daily Time Verification Modal | Confirm system date/time daily | Startup/focus daily check | Logged-in users | Confirm or open system settings prompt | `localStorage`, `logAction` |
| Generic Modal/Confirm/Delete | User feedback and confirmations | Many workflows | Varies by workflow | OK, Confirm/Cancel, delete confirmation | `showModal`, `showConfirm`, `showDeleteConfirmation` |
| Print Windows/Iframes | Printable receipts/reports | Receipt/report print functions | Varies by source screen | Receipt/report HTML, browser print dialog | `window.open`, iframe print, CSS print rules |

## Hidden Or Conditional Screens

- Initial setup appears only when no users exist.
- Sign-up form is toggled from login.
- Staff Management appears in sidebar only for Admin.
- History appears in sidebar only for Admin.
- PR Management and Analytics are visible to Admin/Staff.
- Company profile and backup/restore sections in Settings are Admin-only.
- Inventory edit/add/category controls are role-gated while the inventory list remains visible.
