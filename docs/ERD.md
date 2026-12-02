# Mud & Leaf PMS — Entity Relationship Diagram (ERD)

```mermaid
erDiagram
  Property ||--o{ UserPropertyAccess : has
  User ||--o{ UserPropertyAccess : belongs_to
  Role ||--o{ UserPropertyAccess : assigns
  Role ||--o{ RolePermission : grants
  Permission ||--o{ RolePermission : defines
  User ||--o{ Session : holds
  User ||--o{ AuditEvent : performs

  Property ||--o{ RoomCategory : defines
  RoomCategory ||--o{ PhysicalRoom : contains
  RoomCategory ||--o{ RatePlan : priced_by
  RatePlan ||--o{ RateVersion : versions
  RateVersion ||--o{ ChannelRate : adjusts

  Property ||--o{ Guest : hosts
  Property ||--o{ Reservation : manages
  Guest ||--o{ Reservation : books
  Reservation ||--o{ ReservationRoom : allocates
  RoomCategory ||--o{ ReservationRoom : requested_for
  PhysicalRoom |o--o{ ReservationRoom : assigned_to
  ReservationRoom ||--o{ ReservationNightlyRate : snapshots

  Property ||--o{ InventoryHold : tracks
  RoomCategory ||--o{ InventoryHold : holds
  PhysicalRoom ||--o{ OutOfServiceBlock : blocked_by

  Property ||--o{ MealPlan : offers
  Property ||--o{ Discount : configures
  Property ||--o{ Approval : routes

  Reservation ||--o| GuestFolio : opens
  GuestFolio ||--o{ Invoice : bills
  Invoice ||--o{ InvoiceLine : itemizes
  GuestFolio ||--o{ PaymentTransaction : collects
  PaymentTransaction ||--o{ Refund : reverses

  PhysicalRoom ||--o{ HousekeepingTask : cleaned_by
  PhysicalRoom ||--o{ MaintenanceRequest : repaired_by
  Reservation ||--o{ GuestServiceRequest : requests
  Property ||--o{ MenuItem : serves
  Reservation ||--o{ FoodOrder : orders

  Property ||--o{ Supplier : buys_from
  Supplier ||--o{ PurchaseOrder : receives
  Supplier ||--o{ SupplierInvoice : bills
  Property ||--o{ Expense : incurs
  Property ||--o{ InventoryItem : stocks
  InventoryItem ||--o{ StockTransaction : moves

  Property ||--o{ Notification : alerts
  Property ||--o{ IntegrationLog : syncs
```

## Key Schema Conventions
- **Primary Keys**: `cuid()` string IDs for non-guessable identifiers; human-readable unique codes (`reservationCode`, `invoiceNumber`, `propertyCode`) for operations.
- **Monetary Precision**: Every financial field uses `@db.Decimal(14, 2)`.
- **Calendar Dates**: Check-in, check-out, nightly rate dates, and block dates use `@db.Date` to avoid timezone drift.
- **Tenant Isolation**: Every domain model includes `propertyId` with composite indexes `(propertyId, ...)` for fast scoped queries.
- **Immutability**: `AuditEvent`, `ReservationNightlyRate`, `PaymentTransaction`, and `Refund` are append-only operational records.
