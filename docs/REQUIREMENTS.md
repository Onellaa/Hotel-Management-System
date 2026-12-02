# Mud & Leaf PMS — Requirements Specification

## 1. Functional Requirements Specification (FRS)

### Phase 1 — Core PMS (Implemented First)
- **S01 System Administration**:
  - Admin-controlled user registration, secure session login/logout, password reset token workflow, user activation/deactivation.
  - 9 predefined roles with granular permission matrix and custom permission overrides.
  - Multi-property configuration (name, code, currency `LKR`, timezone `Asia/Colombo`, configurable unapproved management policies).
  - Centralized Approval workflow (rate versions, discounts, complimentary stays, out-of-service restoration).
  - Immutable Audit Log (`AuditEvent`) and user activity tracking.
  - Database backup trigger & metadata log.
- **R02 Room Inventory Management**:
  - Room categories (initial: `Family Room` × 4, `Standard Room` × 2; unlimited scalable).
  - Physical rooms with configurable room numbering, floor, status, and housekeeping state.
  - Daily and monthly availability matrix using `Physical - Booked - ActiveHolds - OutOfService`.
  - Temporary inventory holds (max 24 hours), expiry notifications, atomic hold-to-reservation conversion, and automatic server-side expiry job.
  - Out-of-service maintenance blocks and approval-gated restoration.
- **R03 Rate Management & Pricing Engine**:
  - Annual rate charts, monthly/seasonal/weekday/weekend rates, channel adjustments, meal rates, additional adult BB rates.
  - Initial provisional rates (Family BB LKR 25,000; Standard BB LKR 20,000; Extra Adult BB LKR 5,000; Adult Breakfast LKR 1,500; Adult Lunch LKR 2,500; Adult Dinner LKR 3,000) gated by management approval.
  - Occupancy validation (Family: max 4 adults OR 3 adults + 2 children; Standard: max 2 adults; custom configs flagged for approval).
  - Child meal rules (<6 free, 6–11 50% adult meal rate, 12+ adult rate; extra adult BB includes breakfast without double-charging).
  - Cross-month/cross-year night-by-night pricing calculation, >60-night stay & unsupported-year management review flags.
  - Discount approval tiers (≤10% Hotel Manager; >10% & complimentary Management approval).
  - Explainable rule-based AI rate recommendations (never auto-published).
- **R01 Reservation Management**:
  - Full lifecycle: `ENQUIRY`, `CONFIRMED`, `CANCELLED`, `COMPLETED` (with operational check-in/out status tracked separately).
  - Unique reservation IDs (e.g., `ML-2026-00001`), multi-room & group reservations, guest profile linking, duplicate guest detection, returning guest recognition.
  - Transactional concurrency control preventing overbooking on the last room.
  - Frozen nightly pricing snapshots on confirmation; amendment comparison & modification history.
  - Interactive reservation calendar, waitlist management, printable confirmation view.
- **M01 Management Dashboard**:
  - Real-time KPI cards (rooms, occupancy %, ADR, RevPAR, confirmed reservation value vs. actual earned revenue vs. cash collected, balances, expenses, operating profit).
  - Interactive Recharts analytics (revenue trends, occupancy trends, room category performance, booking channel mix, cancellations, revenue vs. expenses, future occupancy forecast).
  - Date-range, property, room category, and booking channel filters with drill-down links.

### Phases 2–5 (Schema Ready in Phase 1, Modules Implemented Incrementally)
- **Phase 2**: G01 Guest CRM, F01 Front Office, F02 Guest Billing, F03 Payments & Cash, O01 Housekeeping, O02 Guest Services.
- **Phase 3**: A01 Expenses & Purchasing, Food & Consumable Inventory, M02 Financial Reporting.
- **Phase 4**: Public Booking Portal, Stay-Specific QR Guest Portal, Digital Self Check-In.
- **Phase 5**: AI Management Assistant, Predictive Analytics & BI, External Channel Integrations (clearly labeled mock connectors where credentials unavailable), Consolidated Multi-Property Reporting.

## 2. Non-Functional Requirements Specification (NFRS)

- **Security**: HTTP-only session cookies, salted `scrypt` password hashing, RBAC enforced at API layer, strict `propertyId` tenant isolation, DTO validation (`class-validator`), parameterized Prisma queries (SQLi prevention), Helmet + CORS + rate limiting, no raw card storage, environment-only secrets.
- **Data Integrity**: `DECIMAL(14,2)` for all money fields, PostgreSQL transactions with row-level locks for inventory mutations, immutable `AuditEvent` and financial transaction records.
- **Performance & Usability**: Indexed date/property/status queries, paginated tables, responsive desktop/tablet/mobile layouts, light & dark modes, accessible semantic HTML & keyboard navigation, loading/empty/error states.
- **Reliability & Maintainability**: Modular NestJS architecture, automated unit + integration + concurrency tests, Dockerized deployment, `.env.example` template, daily backup scripts.

## 3. Management Policies Requiring Confirmation (Configurable Settings)

These policies are stored as configurable JSON/columns in `PropertyPolicy` with `isApproved: false` by default and **never hardcoded**:
1. Room numbering scheme (e.g., `F101–F104`, `S201–S202` — provisional until approved)
2. Tax rates, service charge %, and invoicing rules
3. Deposit requirements & deadlines
4. Cancellation & no-show penalty policies
5. Refund eligibility & approval thresholds
6. Travel agent commission / contract rates
7. Enabled payment methods & gateway credentials
8. Standard check-in / check-out times, early check-in & late check-out fees
9. Hosting & backup retention schedule
10. Additional occupancy configurations beyond standard limits
