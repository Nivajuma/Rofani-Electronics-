import { Role, User } from '../types';
import { safeSetRawItem } from './safeStorage';
import { applyRoleToWorker, getWorkerPermissions, hasRole } from './permissions';

export interface PendingStaffInvite {
  storeId: string;
  storeName: string;
  workerId?: string;
}

export interface StaffPinSession {
  storeId: string;
  storeName: string;
  workerId: string;
  workerName: string;
  role: string;
  signedInAt: string;
}

const PENDING_STAFF_INVITE_KEY = 'rofani_pending_staff_invite_v1';
const STAFF_PIN_SESSION_KEY = 'rofani_staff_pin_session_v1';
const STAFF_INVITE_LOCK_STORE_KEY = 'rofani_staff_invite_lock_store_v1';

export function normalizeWorkerEmailKey(email?: string | null): string {
  return String(email || '').trim().toLowerCase();
}

export function getPublicAppOrigin(): string {
  if (
    typeof window !== 'undefined' &&
    window.location?.origin &&
    !window.location.origin.includes('localhost') &&
    !window.location.origin.includes('127.0.0.1')
  ) {
    return window.location.origin;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://rofani-electronics.vercel.app';
}

export function buildWorkerInviteUrl(params: {
  storeId: string;
  storeName: string;
  workerId?: string;
}): string {
  const cleanStoreId = (params.storeId || '').trim();
  const cleanStoreName = (params.storeName || 'Rofani Shop').trim() || 'Rofani Shop';
  const baseOrigin = getPublicAppOrigin();
  const url = new URL('/', baseOrigin);
  if (cleanStoreId) {
    url.searchParams.set('staffStore', cleanStoreId);
  }
  url.searchParams.set('storeName', cleanStoreName);
  if (params.workerId && params.workerId.trim()) {
    url.searchParams.set('workerId', params.workerId.trim());
  }
  return url.toString();
}

export function buildWorkerInviteCaption(params: {
  storeName: string;
  inviteUrl: string;
  workerName?: string;
  workerPin?: string;
}): string {
  const shop = (params.storeName || 'our shop').trim() || 'our shop';
  const greeting = params.workerName ? `Hi ${params.workerName}, you` : 'You';
  const pinLine = params.workerPin
    ? `\n• Staff Name: ${params.workerName || 'Your Name'}\n• 4-Digit Staff PIN: ${params.workerPin}`
    : '';
  return (
    `${greeting}'re invited to join *${shop}* on Rofani POS as Staff / Cashier.\n\n` +
    `🔗 Open Staff Link (do not create a new trial store):\n${params.inviteUrl}\n\n` +
    `Sign in using:\n` +
    `• Your authorized Google email added in Workers & Loans, OR\n` +
    `• Your Worker Name + 4-digit Staff PIN${pinLine}`
  );
}

export function buildWorkerInviteWhatsAppHref(params: {
  storeName: string;
  inviteUrl: string;
  workerName?: string;
  workerPin?: string;
  phone?: string;
}): string {
  const text = buildWorkerInviteCaption(params);
  const rawDigits = String(params.phone || '').replace(/[^0-9+]/g, '');
  let normalizedPhone = rawDigits.replace(/^\+/, '');
  if (/^0[17]\d{8}$/.test(normalizedPhone)) {
    normalizedPhone = `254${normalizedPhone.slice(1)}`;
  }
  const base = normalizedPhone && normalizedPhone.length >= 9
    ? `https://wa.me/${normalizedPhone}`
    : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function parseStaffInviteFromUrl(): PendingStaffInvite | null {
  if (typeof window === 'undefined' || !window.location?.search) return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const staffStore = (params.get('staffStore') || '').trim();
    if (
      !staffStore ||
      staffStore === 'demo' ||
      staffStore === 'client-demo-preview' ||
      staffStore === 'rofani-unauthenticated'
    ) {
      return null;
    }
    const storeName = (params.get('storeName') || '').trim() || 'Store Workspace';
    const workerId = (params.get('workerId') || '').trim() || undefined;
    return {
      storeId: staffStore,
      storeName,
      workerId,
    };
  } catch {
    return null;
  }
}

export function savePendingStaffInvite(invite: PendingStaffInvite): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    safeSetRawItem(PENDING_STAFF_INVITE_KEY, JSON.stringify(invite));
  } catch {}
}

export function getPendingStaffInvite(): PendingStaffInvite | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(PENDING_STAFF_INVITE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.storeId) return null;
    return {
      storeId: String(parsed.storeId).trim(),
      storeName: String(parsed.storeName || 'Store Workspace').trim() || 'Store Workspace',
      workerId: parsed.workerId ? String(parsed.workerId).trim() : undefined,
    };
  } catch {
    return null;
  }
}

export function clearPendingStaffInvite(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(PENDING_STAFF_INVITE_KEY);
  } catch {}
}

export function clearStaffInviteUrlParams(): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    const url = new URL(window.location.href);
    let changed = false;
    for (const key of ['staffStore', 'storeName', 'workerId']) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }
    if (changed) {
      window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
    }
  } catch {}
}

export function saveStaffPinSession(session: StaffPinSession): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    safeSetRawItem(STAFF_PIN_SESSION_KEY, JSON.stringify(session));
  } catch {}
}

export function getStaffPinSession(): StaffPinSession | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(STAFF_PIN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.storeId || !parsed.workerId) return null;
    return parsed as StaffPinSession;
  } catch {
    return null;
  }
}

export function clearStaffPinSession(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(STAFF_PIN_SESSION_KEY);
  } catch {}
}

export function setStaffInviteLockStoreId(storeId: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (storeId && storeId.trim()) {
      safeSetRawItem(STAFF_INVITE_LOCK_STORE_KEY, storeId.trim());
    }
  } catch {}
}

export function getStaffInviteLockStoreId(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const val = window.localStorage.getItem(STAFF_INVITE_LOCK_STORE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function clearStaffInviteLockStoreId(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(STAFF_INVITE_LOCK_STORE_KEY);
  } catch {}
}

/**
 * Strips Owner / Admin / Manager privileges from a worker session entered via
 * Staff Invite mode so cashiers & attendants strictly run with Cashier/Attendant
 * operational capabilities (no profit margins, no stock reset, no owner billing).
 */
export function sanitizeWorkerAsCashierSessionUser(
  rawUser: User | null | undefined,
  fallback?: { id?: string; name?: string; email?: string }
): User {
  const baseUser: User =
    rawUser && rawUser.id
      ? { ...rawUser }
      : {
          id: fallback?.id || `staff-${Date.now()}`,
          name: fallback?.name || fallback?.email?.split('@')[0] || 'Cashier Staff',
          role: 'Cashier',
          roles: ['Cashier'],
          email: fallback?.email || '',
          pin: '',
          status: 'active',
        };

  const privilegedRoleNames = new Set([
    'admin',
    'administrator',
    'owner',
    'shop owner',
    'super admin',
    'manager',
    'branch manager',
  ]);

  const rawRoles = Array.isArray(baseUser.roles)
    ? baseUser.roles
    : Array.isArray(baseUser.assignedRoles)
    ? (baseUser.assignedRoles as Role[])
    : [baseUser.role];

  const nonAdminRoles = rawRoles.filter(
    (r) => typeof r === 'string' && r.trim() && !privilegedRoleNames.has(r.trim().toLowerCase())
  );

  const primaryRole: Role = nonAdminRoles[0] || 'Cashier';
  const normalizedRoles: Role[] = nonAdminRoles.length > 0 ? nonAdminRoles : ['Cashier'];

  const isPrivilegedSource =
    hasRole(baseUser, 'Admin') ||
    privilegedRoleNames.has(String(baseUser.role || '').trim().toLowerCase());

  const resolvedBase = isPrivilegedSource
    ? applyRoleToWorker({ ...baseUser, role: primaryRole, roles: normalizedRoles }, primaryRole)
    : { ...baseUser, role: primaryRole, roles: normalizedRoles };

  const currentPerms = getWorkerPermissions(resolvedBase);

  return {
    ...resolvedBase,
    role: primaryRole,
    roles: normalizedRoles,
    assignedRoles: normalizedRoles,
    permissions: {
      ...currentPerms,
      canMakeSales: currentPerms.canMakeSales || primaryRole === 'Cashier',
      canManageCustomerOrders: currentPerms.canManageCustomerOrders || primaryRole === 'Cashier',
      canUpdateSalesOrderStatus: currentPerms.canUpdateSalesOrderStatus || primaryRole === 'Cashier',
      canViewManageCustomers: currentPerms.canViewManageCustomers || primaryRole === 'Cashier',
      canDeleteDailyEntries: false,
      canGiveUnlimitedDiscounts: false,
      canBackdateEntries: false,
    },
  };
}

export function verifyWorkerPinInRoster(params: {
  users: User[];
  workerName: string;
  pin: string;
  preferredWorkerId?: string;
}): { ok: boolean; user?: User; error?: string } {
  const cleanName = params.workerName.trim().toLowerCase();
  const cleanPin = params.pin.trim();

  if (!cleanName) {
    return { ok: false, error: 'Please enter your Worker Name as registered by the shop owner.' };
  }
  if (!/^\d{4}$/.test(cleanPin)) {
    return { ok: false, error: 'Please enter your 4-digit numeric Staff PIN.' };
  }

  const activeUsers = (params.users || []).filter((u) => u && u.status !== 'inactive');
  if (activeUsers.length === 0) {
    return {
      ok: false,
      error:
        'No active staff roster was found for this shop yet. Ask the shop owner to add your Worker Name and 4-digit PIN under Workers & Loans, or sign in with your authorized Google email above.',
    };
  }

  const nameMatches = activeUsers.filter((u) => {
    const uName = (u.name || '').trim().toLowerCase();
    const uUsername = (u.username || '').trim().toLowerCase();
    const uEmailPrefix = (u.email || '').split('@')[0]?.trim().toLowerCase() || '';
    return uName === cleanName || (uUsername && uUsername === cleanName) || (uEmailPrefix && uEmailPrefix === cleanName);
  });

  const orderedCandidates = params.preferredWorkerId
    ? [
        ...nameMatches.filter((u) => u.id === params.preferredWorkerId),
        ...nameMatches.filter((u) => u.id !== params.preferredWorkerId),
      ]
    : nameMatches;

  if (orderedCandidates.length === 0) {
    return {
      ok: false,
      error: `Worker "${params.workerName.trim()}" was not found in this shop's active staff roster.`,
    };
  }

  const matched = orderedCandidates.find((u) => String(u.pin || '').trim() === cleanPin);
  if (!matched) {
    return {
      ok: false,
      error: 'Incorrect 4-digit Staff PIN for that worker name. Please verify with the shop owner.',
    };
  }

  return { ok: true, user: matched };
}
