# Mud & Leaf PMS — System Architecture

## 1. Architectural Overview

**Mud & Leaf** is a multi-property, modular monolith Property Management System (PMS) built for boutique luxury hotels and scalable to multi-property hospitality groups.

```mermaid
flowchart TB
  subgraph Clients
    StaffWeb["Staff PMS Web App\n(Next.js + React + Tailwind + shadcn/ui)"]
    BookingWeb["Public Booking Portal\n(Phase 4)"]
    GuestQR["Stay-Specific QR Guest Portal\n(Phase 4)"]
  end

  subgraph Backend["NestJS API Server (REST + OpenAPI)"]
    Auth["Session Auth & RBAC Guard\n(HTTP-only Cookie + Property Isolation)"]
    Admin["S01 System Administration"]
    Dashboard["M01 Management Dashboard"]
    Reservations["R01 Reservation Engine\n(Serializable / Row-Lock TX)"]
    Inventory["R02 Room Inventory & Holds"]
    Rates["R03 Rate & Pricing Engine"]
    Ops["Phase 2–3 Operations\n(CRM, Front Office, Billing, Payments, Housekeeping, Purchasing)"]
    Intel["Phase 5 Intelligence\n(AI Assistant, Pricing AI, Channel Sync)"]
    Jobs["Background Scheduler & Job Queue\n(Hold Expiry, Reminders, Backups)"]
  end

  subgraph Data["Data & Infrastructure"]
    PG[("PostgreSQL 16\n(Prisma ORM, DECIMAL Money)")]
    Storage["File / Receipt / Invoice Storage"]
    Ext["External Channels & Gateways\n(Mock / Official Connectors)"]
  end

  StaffWeb --> Auth
  BookingWeb --> Reservations
  GuestQR --> Ops
  Auth --> Admin & Dashboard & Reservations & Inventory & Rates & Ops & Intel
  Reservations --> Inventory & Rates
  Dashboard --> Reservations & Inventory & Ops
  Jobs --> Inventory & Ops & PG
  Admin & Dashboard & Reservations & Inventory & Rates & Ops & Intel --> PG
  Ops --> Storage
  Intel --> Ext
```

## 2. Monorepo Structure

```text
HotelManagement/
├── apps/
│   ├── api/                 # NestJS REST API, Prisma schema, migrations, seeds, background jobs, tests
│   └── web/                 # Next.js App Router frontend, Tailwind CSS, shadcn/ui, Recharts
├── packages/
│   └── shared/              # Shared TypeScript types, enums, Asia/Colombo date & LKR money helpers
├── docs/
│   ├── ARCHITECTURE.md      # System architecture & module dependencies
│   ├── REQUIREMENTS.md      # FRS, NFRS, and unapproved management policy registry
│   ├── ERD.md               # Entity Relationship Diagram (Mermaid)
│   ├── ROADMAP.md           # 5-phase implementation roadmap
│   ├── API.md               # REST API documentation & OpenAPI guide
│   ├── DEPLOYMENT.md        # Docker & production deployment documentation
│   ├── USER_GUIDE.md        # Role-based operational user documentation
│   └── IMPLEMENTATION_CHECKLIST.md
├── docker-compose.yml       # PostgreSQL + API + Web orchestration
├── .env.example             # Environment variable template
└── package.json             # npm workspace root
```

## 3. Core Architectural Principles

1. **Strict Property-Level Data Isolation**:
   - Every operational table carries a `propertyId` foreign key.
   - Authenticated sessions bind an active `propertyId` validated against the user's `UserPropertyAccess` memberships (with Super Administrators able to switch across properties).
   - A NestJS `PropertyScopeGuard` and repository helpers enforce `propertyId` scoping on every read and write so users from Property A can never read or mutate Property B records.
2. **Backend-Enforced RBAC & Approval Workflows**:
   - Nine built-in roles (`SUPER_ADMIN`, `HOTEL_OWNER`, `HOTEL_MANAGER`, `RESERVATION_OFFICER`, `FRONT_OFFICE_OFFICER`, `ACCOUNTANT`, `HOUSEKEEPING_STAFF`, `KITCHEN_STAFF`, `MAINTENANCE_STAFF`) plus custom per-role/per-user permissions.
   - Every API endpoint declares `@RequirePermissions(...)`. UI hides unauthorized actions for ergonomics, while the backend strictly enforces authorization.
   - Sensitive actions (rate chart publication, discounts > 0%, complimentary stays, out-of-service room restoration) route through the centralized `Approval` workflow.
3. **Concurrency & Overbooking Prevention**:
   - Availability calculation:
     `Available(category, date) = ActivePhysicalRooms - ConfirmedOrCompletedAllocatedRooms - ActiveUnexpiredHolds - OutOfServiceBlocks`
   - Checkout dates are excluded from occupied nights (`[checkIn, checkOut)` half-open interval).
   - Enquiries and cancelled reservations never consume inventory.
   - Reservation creation, date amendment, and hold-to-reservation conversion execute inside PostgreSQL transactions using `SELECT ... FOR UPDATE` row-level locks on the `RoomCategory` row (ordered deterministically by ID) to serialize competing writes for the same category and eliminate race conditions on the last available room.
4. **Immutable Financial & Rate Snapshots**:
   - All monetary values use PostgreSQL `DECIMAL(14, 2)` (never IEEE-754 floats).
   - Confirmed reservations persist night-by-night pricing snapshots in `ReservationNightlyRate`; future rate chart revisions never alter existing confirmed reservations.
   - Billing adjustments use reversal/credit entries rather than deleting finalized invoices or payments.
5. **Timezone Discipline (`Asia/Colombo`)**:
   - Hotel business dates (check-in, check-out, nightly occupancy, daily revenue) are represented as calendar dates in the property's configured timezone (default `Asia/Colombo`, UTC+05:30).
   - Timestamps (holds, audit events, payments) are stored in UTC and formatted in `Asia/Colombo` for hotel operations.
   - Background jobs run every minute to automatically expire `InventoryHold` records past their `expiresAt` (max 24 hours) and notify staff before expiry.
6. **Session-Based Authentication**:
   - Passwords hashed with Node.js `crypto.scrypt` + per-user random salt (timing-safe verification).
   - Sessions stored in PostgreSQL (`Session` table) with cryptographically random tokens in `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookies.
   - CSRF protection via double-submit / custom header verification on mutating requests, plus API rate limiting (`@nestjs/throttler`) and Helmet security headers.

## 4. Module Dependencies

```mermaid
flowchart LR
  S01["S01 Admin, Auth & RBAC"] --> R02["R02 Room Inventory"]
  S01 --> R03["R03 Rate Engine"]
  R02 --> R01["R01 Reservations"]
  R03 --> R01
  R01 --> M01["M01 Dashboard"]
  R02 --> M01
  R01 --> G01["G01 Guest CRM"]
  R01 --> F01["F01 Front Office"]
  F01 --> O01["O01 Housekeeping"]
  F01 --> F02["F02 Guest Billing"]
  F02 --> F03["F03 Payments"]
  F02 --> M02["M02 Financial Reports"]
  F03 --> M02
  A01["A01 Expenses & Purchasing"] --> M02
```
