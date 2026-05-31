# Role Permission Matrix

Generated: 2026-05-25

Total user roles discovered: 3 role labels in logic or data paths: `Admin`, `Staff`, `Ztaffs`.

## Matrix

| Capability | Admin | Staff | Ztaffs | Other logged-in role | Enforcement location |
| --- | --- | --- | --- | --- | --- |
| Login | Yes | Yes | Yes if user exists | Yes if user exists | `components.Login.handleLogin` |
| Dashboard | Yes | Yes | Yes | Yes | Post-login render |
| Billing/create order | Yes | Yes | Yes | Yes | No role block in `renderBilling` |
| Drafts | Yes | Yes | Yes | Yes | No role block in `renderDrafts` |
| Patient Records view/search | Yes | Yes | Yes | Yes | No role block in `renderRecords` |
| Delete patient record | Yes | Yes | No | No | `deleteRecord` |
| Mark fully paid/payment updates | Yes | Effective if user reaches order details | Effective if user reaches order details | Effective if user reaches order details | No explicit role check found in payment update helpers |
| Inventory view | Yes | Yes | Yes | Yes | No role block in `renderInventory` |
| Inventory add button | Yes | Yes | No display by role array | No | `renderInventory` checks `['Admin','Staff']` |
| Inventory edit/delete | Yes | Yes | Yes | No | `canEditInventory()` and edit/delete helpers |
| Category management | Yes | Yes | Likely via direct function if role passes edit helper; button only Admin/Staff | No | Button role check plus edit helpers |
| PR Management screen | Yes | Yes | No | No | `renderPRManagement` |
| Add/edit/delete PR | Yes | Yes | No | No | Screen-level gate; helper checks limited |
| Analytics screen | Yes | Yes | No | No | `renderAnalytics` |
| Print Station | Yes | Yes | No | No | Analytics screen gate |
| CSV data export | Yes | No | No | No | Disabled button by `isAdmin`; `exportData` also checks Admin |
| Staff Management screen | Yes | No | No | No | Sidebar conditional and `renderStaffManagement` |
| Add staff | Yes | No | No | No | Staff Management screen gate |
| Delete staff | Yes | No | No | No | Staff Management screen gate; helper should remain guarded |
| History/audit log screen | Yes | No | No | No | Sidebar conditional and `renderHistory` |
| Settings basic theme/color/password | Yes | Yes | Yes | Yes | No role block in `renderSettings` |
| Company profile update | Yes | No | No | No | Admin-only section in Settings |
| Backup/restore | Yes | No | No | No | Admin-only section in Settings |
| Logout | Yes | Yes | Yes | Yes | Sidebar |

## Protected Screens

| Screen | Allowed roles | Block behavior |
| --- | --- | --- |
| Staff Management | Admin | Access-denied card. |
| History | Admin | Access-denied card. |
| PR Management | Admin, Staff | Access-denied card. |
| Analytics | Admin, Staff | Access-denied card. |

## Protected Buttons/Controls

| Control | Allowed roles | Notes |
| --- | --- | --- |
| Staff Management sidebar item | Admin | Not rendered for Staff. |
| History sidebar item | Admin | Not rendered for Staff. |
| PR Management sidebar item | Admin, Staff | Not rendered for other roles. |
| Analytics sidebar item | Admin, Staff | Not rendered for other roles. |
| Inventory Add New Test | Admin, Staff | Render condition differs from `canEditInventory`. |
| Inventory edit/delete row buttons | Admin, Staff, Ztaffs | Uses `canEditInventory`. |
| Settings company profile | Admin | Hidden for non-admin. |
| Settings backup/restore | Admin | Hidden for non-admin. |
| Analytics export data | Admin | Button disabled for non-admin. |
| Delete patient record | Admin, Staff | Function-level check. |

## React Conversion Requirements

- Centralize permission rules in one `permissions` module.
- Preserve the current unusual `Ztaffs` inventory edit/delete allowance unless explicitly changed later.
- Guard both routes/pages and mutation functions; current code sometimes only hides controls.
- Use internal SQLite keys for React list keys where duplicate legacy IDs exist.
