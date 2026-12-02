# Mud & Leaf PMS — Implementation Roadmap

## Phase 1 — Core PMS (Current Milestone)
1. **Foundation & Architecture**: Monorepo setup, Prisma full schema (all 37+ entities), PostgreSQL migrations, realistic labeled demo seed data (Mud & Leaf flagship property: 4 Family Rooms + 2 Standard Rooms + secondary demo property for isolation testing).
2. **S01 System Administration**: Session-based auth, `scrypt` password hashing, 9 roles + granular permissions, user CRUD, property switcher, configurable management policies, centralized approval queue, audit log viewer.
3. **R02 Room Inventory**: Room categories, physical rooms, daily/monthly availability engine, 24h inventory holds with background auto-expiry job & atomic conversion, out-of-service blocks with approval-gated restoration.
4. **R03 Rate Management**: Annual/monthly rate charts, weekday/weekend & channel adjustments, provisional Mud & Leaf LKR rates, approval workflow, night-by-night pricing engine, occupancy & child meal rules, explainable AI rate recommendations.
5. **R01 Reservation Management**: Enquiry/Confirmed/Cancelled/Completed lifecycle, transactional concurrency control against double booking, multi-room reservations, frozen nightly pricing snapshots, reservation calendar, waitlist, modification history, printable confirmation.
6. **M01 Management Dashboard**: Real-time KPIs (distinguishing reservation value, earned revenue, and cash collected), Recharts analytics, property/date/category/channel filters, drill-down links.
7. **Verification**: Automated unit, integration, and concurrency tests covering all Phase 1 critical scenarios.

## Phase 2 — Hotel Operations
- G01 Guest CRM (profiles, loyalty, preferences, duplicate detection, feedback).
- F01 Front Office (arrivals/departures, check-in/out, room transfers, digital registration).
- F02 Guest Billing (folios, invoices, PDF generation, split billing, controlled reversals).
- F03 Payments & Cash (receipts, refunds, reconciliation, idempotent webhook handling).
- O01 Housekeeping (auto-created post-checkout tasks, status workflow, inspection).
- O02 Guest Services (kitchen orders, meal counts, department routing).

## Phase 3 — Financial & Business Operations
- A01 Expenses, Suppliers, Purchase Orders, Supplier Invoices & Approvals.
- Food & Consumable Inventory with reservation-linked meal demand forecasting.
- M02 Financial Reporting (P&L, ADR/RevPAR, ageing, CSV/Excel/PDF exports).

## Phase 4 — Digital Guest Experience
- Public-facing booking website connected to live inventory.
- Stay-specific QR Guest Portal & digital self-check-in.

## Phase 5 — Intelligent Automation & Integrations
- Natural-language AI Hotel Management Assistant (permission-scoped, DB-grounded).
- Predictive occupancy/revenue/food demand analytics & anomaly detection.
- Extensible Channel Manager (OTA mock connectors & sync logs) + consolidated multi-property reporting.
