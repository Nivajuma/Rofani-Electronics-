import { Transaction, User } from '../types';
import { StaffPinSession } from './staffInvite';

export type NormalizedStaffRole = 'owner' | 'manager' | 'worker';

const GENERIC_SELLER_NAMES = new Set([
  '',
  'store account',
  'guest',
  'usr-guest',
  'staff member',
  'staff',
  'cashier',
  'unknown',
  'n/a',
  '-',
]);

export function isGenericSellerLabel(name?: string | null): boolean {
  const normalized = String(name || '').trim().toLowerCase();
  return GENERIC_SELLER_NAMES.has(normalized);
}

export function normalizeStaffRole(rawRole?: string | null): NormalizedStaffRole {
  const r = String(rawRole || '').trim().toLowerCase();
  if (!r) return 'worker';
  if (
    r === 'owner' ||
    r === 'admin' ||
    r === 'superadmin' ||
    r === 'super admin' ||
    r.includes('owner') ||
    r.includes('admin')
  ) {
    return 'owner';
  }
  if (r === 'manager' || r.includes('manager') || r.includes('supervisor')) {
    return 'manager';
  }
  return 'worker';
}

export function formatStaffRoleLabel(role?: string | null): string {
  const norm = normalizeStaffRole(role);
  if (norm === 'owner') return 'Owner';
  if (norm === 'manager') return 'Manager';
  return 'Worker';
}

/**
 * Resolves the display seller name for any transaction (new or legacy).
 * Prefers the first non-generic seller label across staffName, soldBy,
 * workerName, salesRepName, and cashierName. Legacy records whose only value
 * is "Store Account" still render cleanly without crashing.
 */
export function resolveSellerNameFromFields(
  tx?: Partial<Transaction> | null,
  fallback = 'Store Account'
): string {
  if (!tx) return fallback;
  const candidates = [
    tx.staffName,
    tx.soldBy,
    tx.workerName,
    tx.salesRepName,
    tx.cashierName,
  ]
    .map((v) => String(v || '').trim())
    .filter(Boolean);

  const nonGeneric = candidates.find((name) => !isGenericSellerLabel(name));
  if (nonGeneric) return nonGeneric;

  // Legacy records that only ever recorded "Store Account" or similar keep displaying it
  if (candidates.length > 0) return candidates[0];
  return fallback;
}

/**
 * Resolves the seller identity to stamp onto a transaction at checkout time.
 * Never falls back to "Store Account" if a Staff PIN profile, active user,
 * sales rep, or signed-in owner display name exists.
 */
export function resolveActiveCheckoutSeller(params: {
  tx?: Partial<Transaction> | null;
  currentUser?: Partial<User> | null;
  selectedSalesRep?: Partial<User> | null;
  staffPinSession?: Partial<StaffPinSession> | null;
  firebaseDisplayName?: string | null;
  firebaseEmail?: string | null;
  isOwnerAccount?: boolean;
}): {
  staffName: string;
  staffId: string;
  staffRole: NormalizedStaffRole;
} {
  const {
    tx,
    currentUser,
    selectedSalesRep,
    staffPinSession,
    firebaseDisplayName,
    firebaseEmail,
    isOwnerAccount,
  } = params;

  const pinName = String(staffPinSession?.workerName || '').trim();
  const repName = String(selectedSalesRep?.name || '').trim();
  const userName = String(currentUser?.name || '').trim();
  const txCandidates = [
    tx?.staffName,
    tx?.soldBy,
    tx?.workerName,
    tx?.salesRepName,
    tx?.cashierName,
  ]
    .map((v) => String(v || '').trim())
    .filter(Boolean);

  let staffName = '';

  // 1. Explicit active Staff PIN session always wins when set (unless a specific non-generic rep was picked)
  if (repName && !isGenericSellerLabel(repName) && selectedSalesRep?.id !== currentUser?.id) {
    staffName = repName;
  } else if (pinName && !isGenericSellerLabel(pinName)) {
    staffName = pinName;
  } else if (txCandidates.some((c) => !isGenericSellerLabel(c))) {
    staffName = txCandidates.find((c) => !isGenericSellerLabel(c)) || '';
  } else if (repName && !isGenericSellerLabel(repName)) {
    staffName = repName;
  } else if (userName && !isGenericSellerLabel(userName)) {
    staffName = userName;
  } else if (firebaseDisplayName && !isGenericSellerLabel(firebaseDisplayName)) {
    staffName = isOwnerAccount
      ? `Owner / ${firebaseDisplayName.trim()}`
      : firebaseDisplayName.trim();
  } else if (firebaseEmail && firebaseEmail.includes('@')) {
    const emailPrefix = firebaseEmail.split('@')[0].replace(/[._-]+/g, ' ').trim();
    const titled = emailPrefix
      ? emailPrefix.replace(/\b\w/g, (ch) => ch.toUpperCase())
      : '';
    if (titled && !isGenericSellerLabel(titled)) {
      staffName = isOwnerAccount ? `Owner / ${titled}` : titled;
    }
  }

  if (!staffName) {
    // Only use generic fallback if absolutely no profile exists
    if (isOwnerAccount) {
      staffName = 'Owner';
    } else if (txCandidates.length > 0) {
      staffName = txCandidates[0];
    } else {
      staffName = 'Store Account';
    }
  }

  const staffId = String(
    (selectedSalesRep?.id && selectedSalesRep.id !== currentUser?.id ? selectedSalesRep.id : '') ||
      staffPinSession?.workerId ||
      tx?.staffId ||
      tx?.workerId ||
      tx?.salesRepId ||
      tx?.cashierId ||
      selectedSalesRep?.id ||
      currentUser?.id ||
      (isOwnerAccount ? 'owner' : 'usr-guest')
  ).trim();

  const rawRole =
    (selectedSalesRep?.id && selectedSalesRep.id !== currentUser?.id ? selectedSalesRep.role : '') ||
    staffPinSession?.role ||
    tx?.staffRole ||
    selectedSalesRep?.role ||
    currentUser?.role ||
    (isOwnerAccount ? 'owner' : 'worker');

  const staffRole = normalizeStaffRole(rawRole);

  return {
    staffName,
    staffId,
    staffRole,
  };
}
