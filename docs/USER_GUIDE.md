# Mud & Leaf PMS — User Operations Guide

## Demonstration Accounts
All seeded demonstration accounts use password **`MudLeaf@2026`** (clearly labeled as demo data):
- **Super Administrator**: `admin@mudandleaf.lk` (full access + multi-property switcher)
- **Hotel Owner**: `owner@mudandleaf.lk` (executive dashboard + management approvals)
- **Hotel Manager**: `manager@mudandleaf.lk` (operations, rates, approvals)
- **Reservation Officer**: `reservations@mudandleaf.lk` (bookings, enquiries, holds, waitlist)
- **Front Office Officer**: `frontoffice@mudandleaf.lk` (check-in/out, folios)
- **Accountant**: `accountant@mudandleaf.lk` (financial KPIs, billing, payments)
- **Housekeeping Staff**: `housekeeping@mudandleaf.lk` (room statuses, no financial access)

## Daily Workflows
1. **Management Dashboard (`/dashboard`)**: Monitor live occupancy, arrivals/departures, and (for authorized roles) Reservation Value vs. Actual Earned Revenue vs. Cash Collected. Filter by date, room category, or channel, and export KPIs to CSV.
2. **Reservations (`/reservations`)**: Create Confirmed bookings or Enquiries (enquiries do not lock inventory). Click **Calculate Price** to preview the night-by-night Pricing Engine breakdown before saving. Use **Check In** and **Check Out** buttons; checking out automatically generates a high-priority Housekeeping cleaning task.
3. **Room Inventory (`/inventory`)**: View the daily availability grid (`Physical − Booked − Holds − Out of Service`). Place temporary holds (max 24 hours; automatically expired by the server background job) or block rooms for maintenance.
4. **Rate Management (`/rates`)**: Review published annual and monthly rate charts, draft new rate versions, and inspect Explainable AI Rate Recommendations (which always require Management approval before publishing).
5. **Approval Centre (`/approvals`)**: Review and approve/reject pending rate charts, discounts (>0%), complimentary stays, and out-of-service room restorations.
6. **Administration (`/admin`)**: Register staff accounts, review/approve configurable hotel policies (taxes, deposits, check-in/out times, cancellation & refund rules), and inspect the immutable audit trail.
