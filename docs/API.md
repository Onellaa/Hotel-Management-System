# Mud & Leaf PMS — REST API Documentation

Base URL (local): `http://localhost:4000/api/v1`  
Interactive Swagger / OpenAPI UI: `http://localhost:4000/api/docs`

All endpoints except `/auth/login`, `/auth/password-reset/request`, and `/auth/password-reset/confirm` require a valid HTTP-only session cookie (`ml_pms_session`) and enforce backend RBAC permissions + active `propertyId` tenant isolation.

## Authentication (`/auth`)
- `POST /auth/login` — Authenticate with `{ email, password }`, sets `HttpOnly` cookie
- `POST /auth/logout` — Revoke active session and clear cookie
- `GET /auth/me` — Current user profile, active property, role, and permissions
- `POST /auth/switch-property` — Switch active property `{ propertyId }` (validated against `UserPropertyAccess`)
- `POST /auth/password-reset/request` — Request reset token
- `POST /auth/password-reset/confirm` — Reset password and revoke existing sessions

## System Administration — S01 (`/admin`)
- `GET /admin/users` (`users:view`) — List staff accounts for active property
- `POST /admin/users` (`users:manage`) — Register new staff account with role
- `PATCH /admin/users/:id/status` (`users:manage`) — Activate/deactivate user account
- `GET /admin/roles` (`users:view`) — List all 9 roles and permissions
- `GET /admin/property` (`dashboard:view`) — Active property settings & unapproved/approved policies
- `POST /admin/properties` (`property:manage`) — Register additional hotel property
- `PATCH /admin/policies` (`policies:manage`) — Update configurable policies (Section 28)
- `GET /admin/approvals` (`approvals:view`) — List pending/decided approvals
- `POST /admin/approvals/:id/decide` (`approvals:view` + tier check) — Approve or reject request
- `GET /admin/audit-logs` (`audit:view`) — Immutable audit log feed

## Room Inventory — R02 (`/rooms`)
- `GET /rooms/categories` / `POST /rooms/categories` — Room categories
- `GET /rooms/physical` / `POST /rooms/physical` — Physical rooms
- `GET /rooms/availability?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD` — Real-time daily availability matrix
- `GET /rooms/holds` / `POST /rooms/holds` / `POST /rooms/holds/:id/release` — 24h temporary room holds
- `GET /rooms/out-of-service` / `POST /rooms/out-of-service` / `POST /rooms/out-of-service/:id/request-restore` — Maintenance blocks & approval-gated restoration

## Rate Management — R03 (`/rates`)
- `GET /rates/plans` — Rate plans and version history
- `POST /rates/versions` — Create draft or pending-approval rate version
- `POST /rates/versions/:id/submit` — Submit draft version for management approval
- `POST /rates/quote` — Real-time night-by-night pricing quotation engine
- `GET /rates/ai-recommendations` — Explainable rule-based/demand rate recommendations (never auto-published)

## Reservations — R01 (`/reservations`)
- `GET /reservations` — Search & filter reservations (paginated)
- `GET /reservations/:id` — Full reservation detail with frozen nightly rates & history
- `POST /reservations` — Create enquiry or confirmed booking (row-locked concurrency control, hold conversion)
- `POST /reservations/:id/confirm` — Confirm enquiry with transactional availability check
- `POST /reservations/:id/cancel` — Cancel booking with mandatory reason, restore inventory & notify waitlist
- `PATCH /reservations/:id/operational-status` — Check-in / Check-out (auto-creates housekeeping task) / No-show
- `GET /reservations/waitlist` / `POST /reservations/waitlist` — Waitlist management

## Management Dashboard — M01 (`/dashboard`)
- `GET /dashboard/summary` — Operational KPIs, RBAC-gated financial KPIs, and Recharts analytics datasets

## Phase 2 — Hotel Operations
- **G01 Guest CRM (`/guests`)**: `GET /guests`, `GET /guests/:id`, `POST /guests`, `PATCH /guests/:id`, `POST /guests/:id/feedback`, `PATCH /guests/feedback/:feedbackId/resolve`
- **F01 Front Office (`/front-office`)**: `GET /front-office/board`, `POST /front-office/reservations/:id/check-in`, `POST /front-office/reservations/:id/transfer-room`, `POST /front-office/reservations/:id/check-out`, `POST /front-office/reservations/:id/no-show`
- **F02 & F03 Billing & Payments (`/billing`)**: `GET /billing/folios`, `GET /billing/folios/:id`, `POST /billing/folios/:id/charges`, `POST /billing/folios/:id/invoices/issue`, `POST /billing/folios/:id/payments` (supports `idempotencyKey`), `POST /billing/payments/:paymentId/refund`, `GET /billing/reconciliation`
- **O01 Housekeeping (`/housekeeping`)**: `GET /housekeeping/board`, `POST /housekeeping/tasks`, `PATCH /housekeeping/tasks/:id`, `PATCH /housekeeping/rooms/:roomId/status`, `POST /housekeeping/maintenance`, `PATCH /housekeeping/maintenance/:id`
- **O02 Guest Services & Kitchen (`/services`)**: `GET /services/requests`, `POST /services/requests`, `PATCH /services/requests/:id`, `GET /services/menu`, `POST /services/menu`, `GET /services/food-orders`, `POST /services/food-orders`, `GET /services/meal-counts`

## Phase 3 — Financial & Business Operations
- **A01 Purchasing & Expenses (`/purchasing`)**: `GET/POST /purchasing/suppliers`, `GET/POST /purchasing/purchase-orders`, `PATCH /purchasing/purchase-orders/:id/status`, `GET/POST /purchasing/supplier-invoices`, `POST /purchasing/supplier-invoices/:id/pay`, `GET/POST /purchasing/expenses`
- **Food & Consumable Inventory (`/consumables`)**: `GET/POST /consumables`, `POST /consumables/:id/movements`, `GET /consumables/meal-forecast`
- **M02 Financial Reporting (`/reports`)**: `GET /reports/financial-suite?fromDate=&toDate=`

## Phase 4 — Public Booking & Stay-Specific QR Guest Portal
- **Public Booking (`/public`)**: `GET /public/hotel`, `POST /public/availability`, `POST /public/bookings`, `POST /public/lookup`
- **Staff QR Token Generator**: `GET /public/stay-token/:reservationId`
- **Stay-Specific Guest Portal (`/public/stay/:token`)**: `GET /public/stay/:token`, `POST /public/stay/:token/check-in`, `POST /public/stay/:token/requests`, `POST /public/stay/:token/orders`, `POST /public/stay/:token/feedback`

## Phase 5 — AI Assistant, Channel Manager & Multi-Property BI
- **AI Hotel Management Assistant**: `POST /intelligence/assistant` (`{ question }`)
- **Multi-Property Consolidated BI**: `GET /intelligence/multi-property`
- **Channel Management & Integrations (`/integrations`)**: `GET /integrations/status`, `POST /integrations/sync/:provider`
