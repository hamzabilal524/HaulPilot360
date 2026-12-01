import type { AuthRole } from '../types/trucking';
import type { UserRole } from '../context/TruckingContext';

const ALL_CARRIER_PORTALS: UserRole[] = [
  'OWNER_DASHBOARD',
  'DRIVER',
  'OWNER_OPERATOR',
  'COMPANY_FLEET',
  'DISPATCHER',
  'SAFETY_MANAGER',
  'ACCOUNTANT',
  'MOBILE_APP',
  'RENEWALS',
  'PER_UNIT_PROFIT',
  'INSURANCE_FACTORING',
  'INVOICES_AR',
  'BROKER_CRM',
  'QUICKBOOKS_REPORTS',
  'BILLING',
];

const ROLE_ALLOWED_PORTALS: Record<AuthRole, UserRole[]> = {
  SUPER_ADMIN: ['PUBLIC', 'SUPER_ADMIN', ...ALL_CARRIER_PORTALS],
  OWNER: ['PUBLIC', ...ALL_CARRIER_PORTALS],
  DISPATCHER: [
    'PUBLIC',
    'DISPATCHER',
    'COMPANY_FLEET',
    'DRIVER',
    'BROKER_CRM',
    'SAFETY_MANAGER',
    'RENEWALS',
    'MOBILE_APP',
  ],
  DRIVER: ['PUBLIC', 'DRIVER', 'MOBILE_APP', 'OWNER_OPERATOR', 'SAFETY_MANAGER'],
  STAFF: [
    'PUBLIC',
    'ACCOUNTANT',
    'INVOICES_AR',
    'QUICKBOOKS_REPORTS',
    'INSURANCE_FACTORING',
    'BROKER_CRM',
    'RENEWALS',
    'DISPATCHER',
    'COMPANY_FLEET',
  ],
};

export function canAccessPortal(authRole: AuthRole | undefined | null, targetPortal: UserRole): boolean {
  if (targetPortal === 'PUBLIC') return true;
  if (!authRole) return false;
  const allowed = ROLE_ALLOWED_PORTALS[authRole] || [];
  return allowed.includes(targetPortal);
}

export function resolveDefaultPortalForUser(
  user: { role: AuthRole; portalRole?: string },
  requestedPortal?: 'OWNER' | 'DISPATCHER' | 'DRIVER' | 'SUPER_ADMIN' | 'ANY'
): UserRole {
  if (user.role === 'SUPER_ADMIN') {
    return 'SUPER_ADMIN';
  }

  if (requestedPortal && requestedPortal !== 'ANY') {
    if (requestedPortal === 'DISPATCHER' && canAccessPortal(user.role, 'DISPATCHER')) {
      return 'DISPATCHER';
    }
    if (requestedPortal === 'DRIVER' && canAccessPortal(user.role, 'DRIVER')) {
      return user.portalRole === 'MOBILE_APP' ? 'MOBILE_APP' : 'DRIVER';
    }
  }

  const candidate = user.portalRole as UserRole | undefined;
  if (candidate && candidate !== 'PUBLIC' && canAccessPortal(user.role, candidate)) {
    return candidate;
  }

  switch (user.role) {
    case 'DRIVER':
      return 'DRIVER';
    case 'DISPATCHER':
      return 'DISPATCHER';
    case 'STAFF':
      return 'ACCOUNTANT';
    case 'OWNER':
    default:
      return 'OWNER_DASHBOARD';
  }
}
