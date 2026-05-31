# UI Component Library Inventory

Generated: 2026-05-25

Reusable UI elements discovered: 34

## Navigation And Layout Components

| Component | Purpose | Props/data used | Dependencies | Reuse frequency |
| --- | --- | --- | --- | --- |
| App Shell | Wraps sidebar/header/main content | `currentUser`, `currentView`, modal state | `renderApp` | Global |
| Sidebar | Primary navigation | `currentUser`, `currentView`, `sidebarCollapsed` | Role checks, `navigateTo` | Global |
| Header | Company/user/date/search/calculator/window controls | `currentUser`, `companyProfile`, date override | `toggleSearchModal`, `toggleCalculatorModal`, Electron window APIs | Global |
| Main Content Switch | Routes current view manually | `appState.currentView` | All `render*` views | Global |
| Card | Framed content block | Inline HTML/classes | CSS `.card` | Very high |
| Stat Box / Analysis Metric | Dashboard and analytics metrics | Numeric labels, currency helpers | Analytics helpers | High |
| Table Wrapper | Scrollable/responsive tables | Table rows | CSS wrappers | High |

## Form And Input Components

| Component | Purpose | Props/data used | Dependencies | Reuse frequency |
| --- | --- | --- | --- | --- |
| Text input | Patient, PR, inventory, settings, search | value/id/placeholder | DOM event handlers | Very high |
| Number input | Price, discount, payments, year | numeric value | calculation helpers | High |
| Password input with visibility toggle | Login, setup, staff, settings | input id | `togglePasswordVisibility` | Medium |
| Date input | Records, analytics, print station, header override | selected date | date helpers | High |
| Month input | Analytics commission/hospital reports | selected month | report helpers | Medium |
| Select dropdown | History and record filters | filter values | update filter helpers | Medium |
| Checkbox/toggle | Search all records, print sections, VIP mode | boolean state | render/update helpers | Medium |
| Payment option segment | Method/status choice | payment method/status | `selectPaymentMethod`, `selectPaymentStatus` | Billing |
| Split payment inputs | Cash/POS/transfer breakdown | `splitPayments` | `updateSplitPayment`, `commitSplitPayment` | Billing/payment details |
| File upload | Company logo | uploaded image file | `FileReader`, `handleLogoUpload` | Settings |

## Feedback Components

| Component | Purpose | Props/data used | Dependencies | Reuse frequency |
| --- | --- | --- | --- | --- |
| Generic modal | Informational/success/error/warning | message, type | `showModal` | High |
| Confirmation modal | Confirm/cancel actions | message | `showConfirm` | High |
| Delete confirmation modal | Destructive action confirmation | message | `showDeleteConfirmation` | Medium |
| Toast | Non-blocking notification | message, type, duration | `showToast` | Medium |
| Blocking save modal | Prevent interaction during critical save | message | `showBlockingSaveModal` | Save/shutdown/billing |
| Access denied card | Permission failure display | role/context | render functions | Medium |

## Data Display Components

| Component | Purpose | Props/data used | Dependencies | Reuse frequency |
| --- | --- | --- | --- | --- |
| Badge | Status/role/payment indicators | label/class | CSS badge classes | High |
| Patient record card | Daily record list | order | `renderRecordCard`, `formatCurrency` | Records/dashboard |
| Order details modal | Full patient/order view | order | payment/delete/print helpers | High-risk core |
| Patient viewer | Search modal record detail | selected order | receipt print | Search |
| History table | Audit log display | filtered logs | pagination/filter helpers | History |
| Inventory grouped table | Test catalog by category | inventory groups | edit/delete helpers | Inventory |
| PR table | PR contacts and counts | `prList`, `orders` | edit/delete helpers | PR Management |
| Analytics chart bars | Payment and metric distributions | computed stats | inline CSS | Analytics |
| Daily report blocks | PR, commission, test records | date-specific helpers | analytics state | Analytics |

## Search And Suggestion Components

| Component | Purpose | Props/data used | Dependencies | Reuse frequency |
| --- | --- | --- | --- | --- |
| Service suggestions | Billing service autocomplete/category browse | `inventory`, query | `renderServiceSuggestions`, `addServiceById` | Billing |
| PR suggestions | Billing referral autocomplete | `prList`, query | `renderPRSuggestions`, `selectPRAgent` | Billing |
| Inventory suggestions | Inventory search autocomplete | `inventory`, query | `renderInventorySuggestions` | Inventory |
| Records suggestions | Patient record autocomplete | `orders`, query | `renderRecordsSuggestions` | Records |
| History suggestions | Audit search autocomplete | `auditLog`, query | `renderHistorySuggestions` | History |
| PR management suggestions | PR table autocomplete | `prList`, query | `renderPRManagementSuggestions` | PR Management |

## Print Components

| Component | Purpose | Props/data used | Dependencies | Reuse frequency |
| --- | --- | --- | --- | --- |
| Receipt HTML template | Printable 80mm-style receipt | order, company profile | `buildReceiptHTML`, `formatCurrency` | Core |
| Receipt preview modal | Preview and trigger print | order | iframe `srcdoc`, `printReceipt` | Core |
| Report print window | Printable analytics/report pages | report-specific rows | `window.open`, `print()` | High |
| Print Station popup | Multi-section report selector | selected sections/date range | analytics helpers | Analytics |

## React Componentization Notes

- Preserve labels, layout, and workflow order; do not redesign during conversion.
- Extract primitives first: Button, Input, Modal, Toast, Table, Badge, Card.
- Then extract domain components: BillingWizard, PatientRecordCard, ReceiptPreview, InventoryTable, PRTable, AnalyticsReportBlocks.
- Keep print templates snapshot-tested because visual changes can affect receipts and reports.
