import { Role, User } from '../types';
import { safeSetRawItem } from './safeStorage';
import { applyRoleToWorker, getWorkerFinancialPermissions, getWorkerPermissions } from './permissions';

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
 * Preserves the worker's exact assigned role(s) (`Manager`, `Cashier`, `Storekeeper`, etc.)
 * and their role permissions when signing in via Staff Invite mode, while stripping only
 * root Owner/Admin privileges so owner billing, stock reset, and root admin tools remain locked.
 */
export function sanitizeStaffSessionUser(
  rawUser: User | null | undefined,
  fallback?: { id?: string; name?: string; email?: string }
): User {
  const baseUser: User =
    rawUser && rawUser.id
      ? { ...rawUser }
      : {
          id: fallback?.id || `staff-${Date.now()}`,
          name: fallback?.name || fallback?.email?.split('@')[0] || 'Staff Member',
          role: 'Cashier',
          roles: ['Cashier'],
          email: fallback?.email || '',
          pin: '',
          status: 'active',
        };

  const ownerOnlyRoleNames = new Set([
    'admin',
    'administrator',
    'owner',
    'shop owner',
    'super admin',
    'root',
  ]);

  const rawRolesList: Role[] = [];
  if (Array.isArray(baseUser.roles)) {
    rawRolesList.push(...baseUser.roles);
  }
  if (Array.isArray(baseUser.assignedRoles)) {
    rawRolesList.push(...(baseUser.assignedRoles as Role[]));
  }
  if (baseUser.role && typeof baseUser.role === 'string') {
    rawRolesList.push(baseUser.role);
  }

  const nonOwnerRoles = Array.from(
    new Set(
      rawRolesList
        .map((r) => (typeof r === 'string' ? r.trim() : ''))
        .filter((r) => r && r !== 'Custom' && !ownerOnlyRoleNames.has(r.toLowerCase()))
    )
  ) as Role[];

  const primaryRole: Role =
    nonOwnerRoles.find((r) => {
      const low = r.toLowerCase();
      return low === 'manager' || low === 'branch manager';
    }) ||
    nonOwnerRoles[0] ||
    'Cashier';
  const normalizedRoles: Role[] = nonOwnerRoles.length > 0 ? nonOwnerRoles : ['Cashier'];

  const isPrivilegedOwnerSource =
    ownerOnlyRoleNames.has(String(baseUser.role || '').trim().toLowerCase()) ||
    rawRolesList.some((r) => typeof r === 'string' && ownerOnlyRoleNames.has(r.trim().toLowerCase()));

  const rawNormalizedPerms = getWorkerPermissions({
    ...baseUser,
    role: primaryRole,
    roles: normalizedRoles,
    assignedRoles: normalizedRoles,
  });

  const resolvedBase: User = isPrivilegedOwnerSource
    ? applyRoleToWorker(
        {
          ...baseUser,
          role: primaryRole,
          roles: normalizedRoles,
          assignedRoles: normalizedRoles,
          permissions:
            nonOwnerRoles.length > 0 && baseUser.permissions
              ? rawNormalizedPerms
              : undefined,
        },
        primaryRole
      )
    : {
        ...baseUser,
        role: primaryRole,
        roles: normalizedRoles,
        assignedRoles: normalizedRoles,
      };

  const currentPerms = getWorkerPermissions(resolvedBase);
  const isCashierLike = primaryRole.trim().toLowerCase() === 'cashier' || primaryRole.trim().toLowerCase() === 'staff' || primaryRole.trim().toLowerCase() === 'attendant';

  const normalizedFinancialPermissions = getWorkerFinancialPermissions(resolvedBase);

  return {
    ...resolvedBase,
    role: primaryRole,
    roles: normalizedRoles,
    assignedRoles: normalizedRoles,
    financialPermissions: normalizedFinancialPermissions,
    permissions: isCashierLike
      ? {
          ...currentPerms,
          canMakeSales: currentPerms.canMakeSales || primaryRole.trim().toLowerCase() === 'cashier',
          canManageCustomerOrders:
            currentPerms.canManageCustomerOrders || primaryRole.trim().toLowerCase() === 'cashier',
          canUpdateSalesOrderStatus:
            currentPerms.canUpdateSalesOrderStatus || primaryRole.trim().toLowerCase() === 'cashier',
          canViewManageCustomers:
            currentPerms.canViewManageCustomers || primaryRole.trim().toLowerCase() === 'cashier',
          canViewTotalSalesAmount:
            currentPerms.canViewTotalSalesAmount || rawNormalizedPerms.canViewTotalSalesAmount,
        }
      : { ...currentPerms },
  };
}

export const sanitizeWorkerAsCashierSessionUser = sanitizeStaffSessionUser;

function normalizeSpaceLower(value?: string | null): string {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function buildPhoneMatchVariants(value?: string | null): Set<string> {
  const variants = new Set<string>();
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length < 7) return variants;

  variants.add(digits);
  if (digits.startsWith('254') && digits.length === 12) {
    variants.add(`0${digits.slice(3)}`);
    variants.add(digits.slice(3));
  } else if (digits.startsWith('0') && digits.length === 10) {
    variants.add(`254${digits.slice(1)}`);
    variants.add(digits.slice(1));
  } else if (digits.length === 9 && /^[17]/.test(digits)) {
    variants.add(`0${digits}`);
    variants.add(`254${digits}`);
  }
  return variants;
}

export function verifyWorkerPinInRoster(params: {
  users: User[];
  workerName: string;
  pin: string;
  preferredWorkerId?: string;
}): { ok: boolean; user?: User; error?: string } {
  const rawInput = String(params.workerName || '').trim();
  const cleanInput = normalizeSpaceLower(rawInput);
  const cleanPin = String(params.pin || '').trim();

  if (!cleanInput) {
    return {
      ok: false,
      error: 'Please enter your Worker Name, Phone Number, or Email as registered by the shop owner.',
    };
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

  const inputPhoneVariants =
    !/[a-z@]/i.test(rawInput) ? buildPhoneMatchVariants(rawInput) : new Set<string>();

  const exactMatches = activeUsers.filter((u) => {
    const uName = normalizeSpaceLower(u.name);
    const uUsername = normalizeSpaceLower(u.username);
    const uEmail = String(u.email || '').trim().toLowerCase();
    const uEmailPrefix = uEmail.includes('@') ? uEmail.split('@')[0].trim() : '';

    if (
      uName === cleanInput ||
      (uUsername && uUsername === cleanInput) ||
      (uEmail && uEmail === cleanInput) ||
      (uEmailPrefix && uEmailPrefix === cleanInput)
    ) {
      return true;
    }

    if (inputPhoneVariants.size > 0 && u.phone) {
      const workerPhoneVariants = buildPhoneMatchVariants(u.phone);
      for (const variant of inputPhoneVariants) {
        if (workerPhoneVariants.has(variant)) {
          return true;
        }
      }
    }

    return false;
  });

  if (exactMatches.length > 0) {
    const orderedCandidates = params.preferredWorkerId
      ? [
          ...exactMatches.filter((u) => u.id === params.preferredWorkerId),
          ...exactMatches.filter((u) => u.id !== params.preferredWorkerId),
        ]
      : exactMatches;

    const matched = orderedCandidates.find((u) => String(u.pin || '').trim() === cleanPin);
    if (!matched) {
      return {
        ok: false,
        error: 'Incorrect 4-digit Staff PIN for that worker. Please verify with the shop owner.',
      };
    }
    return { ok: true, user: matched };
  }

  // First-name / starting-name match (e.g. "Grace" -> "Grace Mawia")
  const prefixMatches = activeUsers.filter((u) => {
    const uName = normalizeSpaceLower(u.name);
    if (!uName) return false;
    if (uName.startsWith(`${cleanInput} `)) return true;
    const firstWord = uName.split(/[\s-]+/)[0] || '';
    if (firstWord && firstWord === cleanInput) return true;
    if (cleanInput.includes(' ') && uName.startsWith(cleanInput)) return true;
    return false;
  });

  if (prefixMatches.length === 1) {
    const soleMatch = prefixMatches[0];
    if (String(soleMatch.pin || '').trim() !== cleanPin) {
      return {
        ok: false,
        error: `Incorrect 4-digit Staff PIN for ${soleMatch.name}. Please verify with the shop owner.`,
      };
    }
    return { ok: true, user: soleMatch };
  }

  if (prefixMatches.length > 1) {
    const pinMatches = prefixMatches.filter((u) => String(u.pin || '').trim() === cleanPin);
    if (params.preferredWorkerId) {
      const preferredPinMatch = pinMatches.find((u) => u.id === params.preferredWorkerId);
      if (preferredPinMatch) {
        return { ok: true, user: preferredPinMatch };
      }
    }
    if (pinMatches.length === 1) {
      return { ok: true, user: pinMatches[0] };
    }
    if (pinMatches.length > 1) {
      return {
        ok: false,
        error: `Multiple staff members match "${rawInput}". Please enter your full name, phone number, or email.`,
      };
    }
    return {
      ok: false,
      error: `Multiple staff members match "${rawInput}" or your 4-digit PIN is incorrect. Enter your full name, phone, or email and verify your PIN.`,
    };
  }

  return {
    ok: false,
    error: `Worker "${rawInput}" was not found in this shop's active staff roster. Check your Name, Phone, or Email.`,
  };
}
