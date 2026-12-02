export const HOTEL_TIMEZONE = 'Asia/Colombo';
export const DEFAULT_CURRENCY = 'LKR';
export const MAX_HOLD_HOURS = 24;
export const LONG_STAY_REVIEW_NIGHTS = 60;

export enum RoleCode {
  SUPER_ADMIN = 'SUPER_ADMIN',
  HOTEL_OWNER = 'HOTEL_OWNER',
  HOTEL_MANAGER = 'HOTEL_MANAGER',
  RESERVATION_OFFICER = 'RESERVATION_OFFICER',
  FRONT_OFFICE_OFFICER = 'FRONT_OFFICE_OFFICER',
  ACCOUNTANT = 'ACCOUNTANT',
  HOUSEKEEPING_STAFF = 'HOUSEKEEPING_STAFF',
  KITCHEN_STAFF = 'KITCHEN_STAFF',
  MAINTENANCE_STAFF = 'MAINTENANCE_STAFF',
}

export const PERMISSIONS = {
  // Dashboard
  DASHBOARD_VIEW: 'dashboard:view',
  DASHBOARD_FINANCIAL_VIEW: 'dashboard:financial:view',

  // Admin & Users
  USERS_VIEW: 'users:view',
  USERS_MANAGE: 'users:manage',
  ROLES_MANAGE: 'roles:manage',
  PROPERTY_MANAGE: 'property:manage',
  POLICIES_MANAGE: 'policies:manage',
  AUDIT_VIEW: 'audit:view',
  BACKUP_MANAGE: 'backup:manage',

  // Approvals
  APPROVALS_VIEW: 'approvals:view',
  APPROVALS_DECIDE_MANAGER: 'approvals:decide:manager',
  APPROVALS_DECIDE_MANAGEMENT: 'approvals:decide:management',

  // Rooms & Inventory
  ROOMS_VIEW: 'rooms:view',
  ROOMS_MANAGE: 'rooms:manage',
  INVENTORY_VIEW: 'inventory:view',
  INVENTORY_HOLD: 'inventory:hold',
  INVENTORY_OOS_MANAGE: 'inventory:oos:manage',

  // Rates
  RATES_VIEW: 'rates:view',
  RATES_MANAGE: 'rates:manage',
  RATES_APPROVE: 'rates:approve',

  // Reservations
  RESERVATIONS_VIEW: 'reservations:view',
  RESERVATIONS_CREATE: 'reservations:create',
  RESERVATIONS_UPDATE: 'reservations:update',
  RESERVATIONS_CANCEL: 'reservations:cancel',

  // Guests, Front Office, Billing, Payments, Housekeeping (Phase 2+)
  GUESTS_VIEW: 'guests:view',
  GUESTS_MANAGE: 'guests:manage',
  FRONT_OFFICE_MANAGE: 'front_office:manage',
  BILLING_VIEW: 'billing:view',
  BILLING_MANAGE: 'billing:manage',
  PAYMENTS_VIEW: 'payments:view',
  PAYMENTS_MANAGE: 'payments:manage',
  HOUSEKEEPING_VIEW: 'housekeeping:view',
  HOUSEKEEPING_MANAGE: 'housekeeping:manage',
  FINANCE_REPORTS_VIEW: 'finance:reports:view',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/**
 * Formats an ISO date string (YYYY-MM-DD) for a Date in Asia/Colombo timezone.
 */
export function toColomboDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: HOTEL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

/**
 * Generates an array of YYYY-MM-DD strings for each night in [checkIn, checkOut).
 * Checkout date is strictly excluded from occupied nights.
 */
export function enumerateStayNights(checkInIso: string, checkOutIso: string): string[] {
  const nights: string[] = [];
  const start = new Date(`${checkInIso}T00:00:00.000Z`);
  const end = new Date(`${checkOutIso}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return nights;
  }
  const cursor = new Date(start);
  while (cursor < end) {
    nights.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return nights;
}

export function formatLkr(amount: number | string): string {
  const numeric = typeof amount === 'string' ? Number(amount) : amount;
  if (Number.isNaN(numeric)) return 'LKR 0.00';
  return `LKR ${numeric.toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
