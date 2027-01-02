import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  getDocs,
  getDocsFromCache,
  getDoc,
  getDocFromCache,
  runTransaction,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  documentId,
  getCountFromServer,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  FieldValue,
  Query,
  DocumentData,
  QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  db,
  auth,
  firebaseConfig,
  MANAGED_FIRESTORE_DATABASE_ID,
  handleFirestoreError,
  OperationType,
  isQuotaExceededError,
  getIsQuotaExceeded,
  markQuotaExceeded,
  subscribeToQuotaExceeded,
  getStoreIdForUser,
  OWNER_PRIMARY_STORE_ID,
  OWNER_CLOUD_EMAIL,
  isOwnerCloudUser,
  isAuthorizedCloudUser,
  isCloudSessionAuthenticated,
  ensureAnonymousWorkerCloudAuth,
  isSuperAdminEmail,
  markFirestoreConnectionVerified,
} from './firebase';
import {
  getActiveTenantStoreId,
  getActiveBranchCloudStoreId,
  resolveTenantStorageKey,
  readTenantStorageRaw,
  isClientDemoScope,
  isUnauthenticatedScope,
  UNAUTHENTICATED_SCOPE_ID,
  getMappedStoreIdForUid,
  setMappedStoreIdForUid,
  setActiveTenantStoreId,
  markScopedStorageReady,
} from '../utils/tenantScope';
import {
  safeSetRawItem,
  getPendingIDBMigrationValue,
  stripLargeBase64Media,
} from '../utils/safeStorage';
import { getFromIDB, saveToIDB } from '../utils/idbStorage';
import { saveAllProductImagesToIndexedDB } from '../utils/imageStorage';
import { isTemporaryBlobUrl } from '../utils/imageOptimizer';
import { addPendingSyncItem, getIsOnline, PendingSyncItem } from '../utils/offlineSync';
import { isPlaceholderStoreName, mergeStoreSettingsNonEmpty } from '../utils/storeSettings';
import { TRANSACTION_SETTINGS_DEFAULT } from '../utils/transactionSettings';
import {
  getOwnerMaxAllowedBranches,
  isBranchLicenseUnlocked,
} from '../utils/branchLicensing';
import { AppLanguageCode, normalizeLanguageCode } from '../utils/i18n';
import { StoreCurrencyCode, normalizeCurrencyCode, formatMoney } from '../utils/currency';
import { normalizeExpenseCategories } from '../utils/expenseCategories';
import {
  getEatDateString,
  getEatDayBoundsIso,
  getTransactionLocalDateKey,
  getYesterdayEatDateString,
  parseLocalYmd,
} from '../utils/dateHelpers';
import { normalizeShopFeatures } from '../utils/shopFeatures';
import {
  normalizeProductsList,
  normalizeTransactionsList,
  normalizeExpensesList,
  normalizeUsersList,
  normalizeStoreProfileRecord,
} from '../utils/recordNormalizers';
import {
  normalizeWorkerEmailKey,
  verifyWorkerPinInRoster,
  getStaffPinSession,
  StaffPinSession,
} from '../utils/staffInvite';
import { resolveSellerNameFromFields } from '../utils/seller';
import {
  Product,
  Transaction,
  Customer,
  Supplier,
  Expense,
  RestockRecord,
  User,
  SensitiveActionLog,
  StoreSubscriptionProfile,
  SubscriptionPaymentRecord,
  ReferralCodeLookup,
  ReferralRewardClaim,
  CustomerDepositRecord,
  CustomerComplaint,
  CustomerReturnRecord,
  EtimsComplianceConfig,
  BusinessTypeId,
  ShopFeaturesConfig,
  OfferDeal,
  StockCountAudit,
  StockAuditLog,
  StockLogEntry,
  StockLogAction,
  BadStockRecord,
  PurchaseOrder,
  PurchaseReturnRecord,
  CashTransaction,
  BankAccount,
  RecycleBinEntry,
  ClosedFinancialYear,
} from '../types';
import { recordDevFirestoreRead } from './devReadCounter';

const DEFAULT_FIRESTORE_WRITE_TIMEOUT_MS = 18000;
const DEFAULT_FIRESTORE_BATCH_SDK_TIMEOUT_MS = 10000;
const DEFAULT_FIRESTORE_READ_TIMEOUT_MS = 20000;

export const TWO_HOURS_CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours cache window
export const CATALOG_DELTA_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days local cache window for products (manual Sync Now still checks delta)
export const ONE_HOUR_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour legacy window alias
export const DEFAULT_COLLECTION_CACHE_TTL_MS = TWO_HOURS_CACHE_TTL_MS; // 2 hours
export const DEFAULT_SETTINGS_CACHE_TTL_MS = TWO_HOURS_CACHE_TTL_MS; // 2 hours
export const DEFAULT_BRANCHES_CACHE_TTL_MS = TWO_HOURS_CACHE_TTL_MS; // 2 hours
export const DEFAULT_RANGE_REPORT_CACHE_TTL_MS = TWO_HOURS_CACHE_TTL_MS; // 2 hours
export const DELTA_CURSOR_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000; // Legacy alias — cursors never auto-reset to full scans
export const LIVE_TRANSACTIONS_QUERY_LIMIT = 50;
export const DEFAULT_TRANSACTIONS_FETCH_LIMIT = 50;
export const DEFAULT_EXPENSES_FETCH_LIMIT = 50;
export const DEFAULT_CUSTOMERS_SUPPLIERS_FETCH_LIMIT = 50;
export const DEFAULT_DELTA_FALLBACK_LIMIT = 50;
export const DELTA_QUERY_SAFETY_LIMIT = 50;
export const DELTA_SYNC_COOLDOWN_MS = 60 * 1000; // 60s cooldown to prevent double-tap / tab-switch / reopen read spikes

// Upper bound for Timestamp-typed `updatedAt` delta range queries.
// Firestore orders Timestamp < String, so bounding with `< TIMESTAMP_UPPER_BOUND` catches every
// `serverTimestamp()` write while returning 0 untouched legacy ISO-string docs (preventing 800+ doc spikes).
const UPDATED_AT_TIMESTAMP_UPPER_BOUND = Timestamp.fromDate(new Date('2100-01-01T00:00:00.000Z'));

export interface CloudFetchOptions {
  forceRefresh?: boolean;
  fullRebuild?: boolean;
  maxAgeMs?: number;
  limitCount?: number;
  fullHistory?: boolean;
  bypassQuotaLock?: boolean;
  allowManual?: boolean;
}

const SYNC_META_STORAGE_PREFIX = 'rofani_cloud_sync_meta_';
const IDB_SYNC_META_PREFIX = 'rofani_idb_sync_meta_v1_';
const LAST_CATALOG_SYNC_STORAGE_PREFIX = 'rofani_last_catalog_sync_v1_';
const IDB_LAST_CATALOG_SYNC_PREFIX = 'rofani_idb_last_catalog_sync_v1_';
const DELTA_CURSOR_STORAGE_PREFIX = 'rofani_cloud_delta_cursors_';
const IDB_DELTA_CURSORS_PREFIX = 'rofani_idb_delta_cursors_v1_';
const SESSION_FETCH_STORAGE_PREFIX = 'rofani_session_fetched_v1_';
const SESSION_WORKER_CACHE_PREFIX = 'rofani_session_worker_v1_';
const SESSION_WORKER_CACHE_TTL_MS = 30 * 60 * 1000;
const SESSION_WORKER_NULL_TTL_MS = 5 * 60 * 1000;
const COVERED_REPORT_RANGES_PREFIX = 'rofani_covered_ranges_v1_';
const LOCAL_CACHE_PRESENT_PREFIX = 'rofani_local_cache_ready_v1_';
const LIVE_TODAY_SALES_CURSOR_PREFIX = 'rofani_live_today_cursor_v1_';
const REPAIR_RESYNC_STORAGE_PREFIX = 'rofani_repair_resync_at_v1_';
export const REPAIR_RESYNC_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24h cooldown for Repair / Full Resync (Once)

const inFlightCollectionFetchMap = new Map<string, Promise<any[]>>();
const inFlightStockAuditLogsMap = new Map<string, Promise<StockAuditLog[]>>();
const stockAuditLogsSessionCache = new Map<string, StockAuditLog[]>();
const IDB_LOCAL_CACHE_MARKER_PREFIX = 'rofani_idb_local_cache_ready_v1_';
const COLLECTION_ERROR_BACKOFF_PREFIX = 'rofani_col_err_backoff_v1_';
const LEGACY_MIGRATION_BACKOFF_PREFIX = 'rofani_legacy_migration_backoff_v1_';
const COLLECTION_BACKOFF_BASE_MS = 30 * 1000;
const COLLECTION_BACKOFF_MAX_MS = 15 * 60 * 1000;
const COLLECTION_PERMISSION_DENIED_BACKOFF_MS = 30 * 60 * 1000;
const LEGACY_MIGRATION_ERROR_BACKOFF_MS = 30 * 60 * 1000;

interface CollectionErrorBackoffEntry {
  failCount: number;
  nextRetryAt: number;
  lastError: string;
  permissionDenied?: boolean;
}

const collectionErrorBackoffMemory = new Map<string, CollectionErrorBackoffEntry>();

function isPermissionDeniedReadError(error: unknown): boolean {
  const err = error as any;
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    code.includes('permission-denied') ||
    code.includes('unauthenticated') ||
    msg.includes('permission_denied') ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('permission denied')
  );
}

function getCollectionBackoffStorageKey(storeId: string): string {
  return `${COLLECTION_ERROR_BACKOFF_PREFIX}${storeId || 'global'}`;
}

function readCollectionBackoffMapFromStorage(storeId: string): Record<string, CollectionErrorBackoffEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage?.getItem(getCollectionBackoffStorageKey(storeId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeCollectionBackoffMapToStorage(storeId: string, map: Record<string, CollectionErrorBackoffEntry>): void {
  if (typeof window === 'undefined') return;
  try {
    const keys = Object.keys(map);
    const storageKey = getCollectionBackoffStorageKey(storeId);
    if (keys.length === 0) {
      window.localStorage?.removeItem(storageKey);
    } else {
      window.localStorage?.setItem(storageKey, JSON.stringify(map));
    }
  } catch {}
}

function getBackoffEntry(storeId: string, channel: string): CollectionErrorBackoffEntry | null {
  const mapKey = `${storeId}::${channel}`;
  const mem = collectionErrorBackoffMemory.get(mapKey);
  if (mem) return mem;
  const storedMap = readCollectionBackoffMapFromStorage(storeId);
  const stored = storedMap[channel];
  if (stored && typeof stored.nextRetryAt === 'number') {
    collectionErrorBackoffMemory.set(mapKey, stored);
    return stored;
  }
  return null;
}

export function isCollectionInErrorBackoff(storeId: string, channel: string): boolean {
  const entry = getBackoffEntry(storeId, channel);
  if (!entry) return false;
  if (Date.now() < entry.nextRetryAt) {
    return true;
  }
  return false;
}

export function recordCollectionReadError(storeId: string, channel: string, error: unknown): void {
  const mapKey = `${storeId}::${channel}`;
  const prev = getBackoffEntry(storeId, channel);
  const failCount = (prev?.failCount || 0) + 1;
  const permissionDenied = isPermissionDeniedReadError(error);
  const delayMs = permissionDenied
    ? COLLECTION_PERMISSION_DENIED_BACKOFF_MS
    : Math.min(COLLECTION_BACKOFF_BASE_MS * Math.pow(2, Math.max(0, failCount - 1)), COLLECTION_BACKOFF_MAX_MS);
  const entry: CollectionErrorBackoffEntry = {
    failCount,
    nextRetryAt: Date.now() + delayMs,
    lastError: String((error as any)?.code || (error as any)?.message || error || 'read-error').slice(0, 160),
    permissionDenied,
  };
  collectionErrorBackoffMemory.set(mapKey, entry);
  const storedMap = readCollectionBackoffMapFromStorage(storeId);
  storedMap[channel] = entry;
  writeCollectionBackoffMapToStorage(storeId, storedMap);
}

export function clearCollectionReadBackoff(storeId: string, channel: string): void {
  const mapKey = `${storeId}::${channel}`;
  const hadMem = collectionErrorBackoffMemory.delete(mapKey);
  const storedMap = readCollectionBackoffMapFromStorage(storeId);
  if (Object.prototype.hasOwnProperty.call(storedMap, channel)) {
    delete storedMap[channel];
    writeCollectionBackoffMapToStorage(storeId, storedMap);
  } else if (!hadMem) {
    return;
  }
}

export function getSyncDiagnostics(storeId?: string): {
  storeId: string;
  lastError: string | null;
  backoffChannels: Array<{ channel: string; lastError: string; permissionDenied: boolean; nextRetryAt: number }>;
} {
  let sid = 'local';
  try {
    sid = resolveCloudStoreId(storeId) || 'local';
  } catch {
    sid = storeId || 'local';
  }
  const storedMap = readCollectionBackoffMapFromStorage(sid);
  const backoffChannels: Array<{ channel: string; lastError: string; permissionDenied: boolean; nextRetryAt: number }> = [];
  const seen = new Set<string>();
  const now = Date.now();
  for (const [channel, entry] of Object.entries(storedMap)) {
    if (entry && entry.nextRetryAt > now) {
      seen.add(channel);
      backoffChannels.push({
        channel,
        lastError: entry.lastError || 'read-error',
        permissionDenied: Boolean(entry.permissionDenied),
        nextRetryAt: entry.nextRetryAt,
      });
    }
  }
  const prefix = `${sid}::`;
  for (const [k, entry] of Array.from(collectionErrorBackoffMemory.entries())) {
    if (k.startsWith(prefix) && entry && entry.nextRetryAt > now) {
      const channel = k.slice(prefix.length);
      if (!seen.has(channel)) {
        backoffChannels.push({
          channel,
          lastError: entry.lastError || 'read-error',
          permissionDenied: Boolean(entry.permissionDenied),
          nextRetryAt: entry.nextRetryAt,
        });
      }
    }
  }
  const topErr =
    backoffChannels.length > 0
      ? `${backoffChannels[0].channel}: ${backoffChannels[0].lastError}`
      : null;
  return { storeId: sid, lastError: topErr, backoffChannels };
}

function parseCollectionPathForBackoff(collectionPath: string): { storeId: string; channel: string } | null {
  const segments = collectionPath.split('/').filter(Boolean);
  if (segments.length === 3 && segments[0] === 'stores') {
    return { storeId: segments[1], channel: segments[2] };
  }
  if (segments.length === 1) {
    return { storeId: 'root', channel: segments[0] };
  }
  return null;
}
export const LIVE_TODAY_SALES_LIMIT = 50;

function getModePrefixedCloudKey(prefix: string, storeId: string): string {
  const mode = isClientDemoScope(storeId) ? 'demo' : 'live';
  return `rofani_${mode}_${storeId}_${prefix}`;
}

function readModePrefixedCloudItem(
  storage: Storage | undefined,
  prefix: string,
  storeId: string
): string | null {
  if (!storage || !storeId || isUnauthenticatedScope(storeId)) return null;
  const scoped = storage.getItem(getModePrefixedCloudKey(prefix, storeId));
  if (scoped !== null) return scoped;
  if (!isClientDemoScope(storeId)) {
    return storage.getItem(`${prefix}${storeId}`);
  }
  return null;
}

const memorySyncMeta = new Map<string, Record<string, number>>();
const memoryLastCatalogSync = new Map<string, string>();
const memoryDeltaCursors = new Map<string, Record<string, { cursor: string; recordedAt: number }>>();
const memoryLocalCacheMarkers = new Map<string, Record<string, number>>();
const storeCollectionMemoryCache = new Map<string, { data: any[]; fetchedAt: number }>();
const sessionFetchedMemorySet = new Set<string>();
const inFlightDeltaSyncMap = new Map<string, Promise<IncrementalDeltaSyncResult>>();
const lastDeltaSyncAttemptAtMap = new Map<string, number>();

function normalizeIsoTimestamp(value?: string | null, fallbackIso?: string): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return fallbackIso || new Date().toISOString();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return fallbackIso || new Date().toISOString();
  }
  const parsed = Date.parse(raw);
  if (Number.isFinite(parsed)) {
    return new Date(parsed).toISOString();
  }
  return fallbackIso || new Date().toISOString();
}

export function getLastCatalogSync(storeId?: string): string | null {
  try {
    const sid = resolveCloudStoreId(storeId);
    const mem = memoryLastCatalogSync.get(sid);
    if (mem) return mem;
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = readModePrefixedCloudItem(window.localStorage, LAST_CATALOG_SYNC_STORAGE_PREFIX, sid);
      if (raw && raw.trim()) {
        const iso = normalizeIsoTimestamp(raw.trim());
        memoryLastCatalogSync.set(sid, iso);
        return iso;
      }
    }
    return getDeltaCursor(sid, 'products');
  } catch {
    return null;
  }
}

export function recordLastCatalogSync(storeId: string, isoOrProducts?: string | Product[]): string {
  const sid = resolveCloudStoreId(storeId);
  const nowIso = new Date().toISOString();
  let nextIso = '';
  if (typeof isoOrProducts === 'string' && isoOrProducts.trim()) {
    nextIso = normalizeIsoTimestamp(isoOrProducts, nowIso);
  } else if (Array.isArray(isoOrProducts) && isoOrProducts.length > 0) {
    nextIso = computeMaxUpdatedAtIso(isoOrProducts) || nowIso;
  } else {
    nextIso = nowIso;
  }
  const existing = memoryLastCatalogSync.get(sid);
  if (existing && Date.parse(existing) > Date.parse(nextIso)) {
    nextIso = existing;
  }
  memoryLastCatalogSync.set(sid, nextIso);
  try {
    if (typeof window !== 'undefined' && !isUnauthenticatedScope(sid)) {
      if (window.localStorage) {
        window.localStorage.setItem(getModePrefixedCloudKey(LAST_CATALOG_SYNC_STORAGE_PREFIX, sid), nextIso);
      }
      saveToIDB(getModePrefixedCloudKey(IDB_LAST_CATALOG_SYNC_PREFIX, sid), nextIso).catch(() => {});
    }
  } catch {}
  return nextIso;
}

function getSyncMetaMap(storeId: string): Record<string, number> {
  const mem = memorySyncMeta.get(storeId);
  if (mem) return mem;
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = readModePrefixedCloudItem(window.localStorage, SYNC_META_STORAGE_PREFIX, storeId);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        memorySyncMeta.set(storeId, parsed);
        return parsed;
      }
    }
  } catch {}
  return {};
}

function getDeltaCursorMap(storeId: string): Record<string, { cursor: string; recordedAt: number }> {
  const mem = memoryDeltaCursors.get(storeId);
  if (mem) return mem;
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = readModePrefixedCloudItem(window.localStorage, DELTA_CURSOR_STORAGE_PREFIX, storeId);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        memoryDeltaCursors.set(storeId, parsed);
        return parsed;
      }
    }
  } catch {}
  return {};
}

export function getDeltaCursor(storeId: string, channel: string): string | null {
  const map = getDeltaCursorMap(storeId);
  const entry = map[channel];
  if (!entry || !entry.cursor) return null;
  // Never discard an old lastSyncAt cursor — querying updatedAt > oldCursor is far cheaper than a full-collection scan.
  return entry.cursor;
}

export function getLastSyncAt(storeId: string | undefined, channel: string): string | null {
  try {
    const sid = resolveCloudStoreId(storeId);
    if (channel === 'products') {
      return getLastCatalogSync(sid) || getDeltaCursor(sid, 'products');
    }
    return getDeltaCursor(sid, channel);
  } catch {
    return null;
  }
}

export function recordLastSyncAt(
  storeId: string,
  channel: string,
  docsOrIso?: Array<{ updatedAt?: string; editedAt?: string; syncedAt?: string }> | string
): void {
  recordDeltaCursor(storeId, channel, docsOrIso);
  if (channel === 'products') {
    recordLastCatalogSync(storeId, docsOrIso as any);
  }
}

export function recordDeltaCursor(
  storeId: string,
  channel: string,
  docsOrIso?: Array<{ updatedAt?: string; editedAt?: string; syncedAt?: string }> | string
): void {
  const nowIso = new Date().toISOString();
  let nextCursor = typeof docsOrIso === 'string' && docsOrIso ? docsOrIso : '';
  if (Array.isArray(docsOrIso)) {
    let maxMs = 0;
    for (const d of docsOrIso) {
      const candidate = d?.updatedAt || d?.editedAt || d?.syncedAt;
      if (candidate) {
        const ms = Date.parse(candidate);
        if (Number.isFinite(ms) && ms > maxMs && ms <= Date.now() + 60000) {
          maxMs = ms;
        }
      }
    }
    if (maxMs > 0) {
      nextCursor = new Date(maxMs).toISOString();
    }
  }
  if (!nextCursor) {
    nextCursor = getDeltaCursor(storeId, channel) || nowIso;
  }
  const existing = getDeltaCursor(storeId, channel);
  if (existing && Date.parse(existing) > Date.parse(nextCursor)) {
    nextCursor = existing;
  }
  const map = {
    ...getDeltaCursorMap(storeId),
    [channel]: { cursor: nextCursor, recordedAt: Date.now() },
  };
  memoryDeltaCursors.set(storeId, map);
  try {
    if (typeof window !== 'undefined' && !isUnauthenticatedScope(storeId)) {
      if (window.localStorage) {
        window.localStorage.setItem(getModePrefixedCloudKey(DELTA_CURSOR_STORAGE_PREFIX, storeId), JSON.stringify(map));
      }
      saveToIDB(getModePrefixedCloudKey(IDB_DELTA_CURSORS_PREFIX, storeId), map).catch(() => {});
    }
  } catch {}
}

export function clearDeltaCursors(storeId?: string, channel?: string): void {
  const sid = resolveCloudStoreId(storeId);
  if (!channel) {
    memoryDeltaCursors.delete(sid);
    try {
      if (typeof window !== 'undefined') {
        if (window.localStorage) {
          window.localStorage.removeItem(getModePrefixedCloudKey(DELTA_CURSOR_STORAGE_PREFIX, sid));
          window.localStorage.removeItem(`${DELTA_CURSOR_STORAGE_PREFIX}${sid}`);
        }
        saveToIDB(getModePrefixedCloudKey(IDB_DELTA_CURSORS_PREFIX, sid), {}).catch(() => {});
      }
    } catch {}
    return;
  }
  const map = { ...getDeltaCursorMap(sid) };
  delete map[channel];
  memoryDeltaCursors.set(sid, map);
  try {
    if (typeof window !== 'undefined') {
      if (window.localStorage) {
        window.localStorage.setItem(getModePrefixedCloudKey(DELTA_CURSOR_STORAGE_PREFIX, sid), JSON.stringify(map));
      }
      saveToIDB(getModePrefixedCloudKey(IDB_DELTA_CURSORS_PREFIX, sid), map).catch(() => {});
    }
  } catch {}
}

function getMemoryCachedCollection<T>(
  storeId: string,
  channel: string,
  maxAgeMs: number = DEFAULT_COLLECTION_CACHE_TTL_MS
): T[] | null {
  const entry = storeCollectionMemoryCache.get(`${storeId}::${channel}`);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt >= maxAgeMs) return null;
  return entry.data as T[];
}

function setMemoryCachedCollection<T>(storeId: string, channel: string, data: T[]): void {
  storeCollectionMemoryCache.set(`${storeId}::${channel}`, {
    data,
    fetchedAt: Date.now(),
  });
}

function mergeUniqueById<T extends { id: string }>(baseList: T[], incomingList: T[]): T[] {
  if (!incomingList || incomingList.length === 0) return baseList;
  const map = new Map<string, T>();
  baseList.forEach((item) => {
    if (item?.id) map.set(item.id, item);
  });
  incomingList.forEach((item) => {
    if (item?.id) map.set(item.id, item);
  });
  return Array.from(map.values());
}

export function getStoreCacheSummary(storeId?: string): {
  storeId: string;
  lastProductSyncAt: number;
  lastProductSyncIso: string | null;
  lastSalesSyncAt: number;
  lastExpensesSyncAt: number;
  lastSettingsSyncAt: number;
  hasDeltaCursors: boolean;
} {
  const sid = resolveCloudStoreId(storeId);
  const meta = getSyncMetaMap(sid);
  const cursors = getDeltaCursorMap(sid);
  return {
    storeId: sid,
    lastProductSyncAt: Number(meta.products || 0),
    lastProductSyncIso: getLastCatalogSync(sid) || getDeltaCursor(sid, 'products') || null,
    lastSalesSyncAt: Number(meta.transactions || 0),
    lastExpensesSyncAt: Number(meta.expenses || 0),
    lastSettingsSyncAt: Number(meta.settings_bundle || 0),
    hasDeltaCursors: Object.keys(cursors).length > 0 || Boolean(memoryLastCatalogSync.get(sid)),
  };
}

export function getCollectionLastSyncedAt(storeId: string, channel: string): number {
  const map = getSyncMetaMap(storeId);
  return Number(map[channel] || 0);
}

export function markCollectionSynced(storeId: string, channel: string): void {
  const map = { ...getSyncMetaMap(storeId), [channel]: Date.now() };
  memorySyncMeta.set(storeId, map);
  try {
    if (typeof window !== 'undefined' && !isUnauthenticatedScope(storeId)) {
      if (window.localStorage) {
        window.localStorage.setItem(getModePrefixedCloudKey(SYNC_META_STORAGE_PREFIX, storeId), JSON.stringify(map));
      }
      saveToIDB(getModePrefixedCloudKey(IDB_SYNC_META_PREFIX, storeId), map).catch(() => {});
    }
  } catch {}
}

export async function hydrateSyncMetaFromIDB(storeId?: string): Promise<Record<string, number>> {
  let sid = '';
  try {
    sid = resolveCloudStoreId(storeId);
  } catch {
    return {};
  }
  if (!sid || isUnauthenticatedScope(sid)) return {};
  const current = { ...getSyncMetaMap(sid) };
  try {
    const [idbRaw, idbCatalogIso, idbDeltaRaw, idbMarkerRaw] = await Promise.all([
      getFromIDB(getModePrefixedCloudKey(IDB_SYNC_META_PREFIX, sid)).catch(() => null),
      getFromIDB(getModePrefixedCloudKey(IDB_LAST_CATALOG_SYNC_PREFIX, sid)).catch(() => null),
      getFromIDB(getModePrefixedCloudKey(IDB_DELTA_CURSORS_PREFIX, sid)).catch(() => null),
      getFromIDB(getModePrefixedCloudKey(IDB_LOCAL_CACHE_MARKER_PREFIX, sid)).catch(() => null),
    ]);
    if (typeof idbCatalogIso === 'string' && idbCatalogIso.trim()) {
      const normalizedIso = normalizeIsoTimestamp(idbCatalogIso.trim());
      const existingIso = memoryLastCatalogSync.get(sid);
      if (!existingIso || Date.parse(normalizedIso) > Date.parse(existingIso)) {
        memoryLastCatalogSync.set(sid, normalizedIso);
        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            window.localStorage.setItem(getModePrefixedCloudKey(LAST_CATALOG_SYNC_STORAGE_PREFIX, sid), normalizedIso);
          } catch {}
        }
      }
    }
    if (idbDeltaRaw && typeof idbDeltaRaw === 'object') {
      const currentCursors = { ...getDeltaCursorMap(sid) };
      let cursorsChanged = false;
      for (const [k, v] of Object.entries(idbDeltaRaw as Record<string, any>)) {
        if (!v || typeof v !== 'object' || typeof v.cursor !== 'string' || !v.cursor) continue;
        const incomingMs = Date.parse(v.cursor);
        const existingMs = currentCursors[k]?.cursor ? Date.parse(currentCursors[k].cursor) : 0;
        if (!currentCursors[k] || (Number.isFinite(incomingMs) && incomingMs > existingMs)) {
          currentCursors[k] = { cursor: v.cursor, recordedAt: Number(v.recordedAt || Date.now()) };
          cursorsChanged = true;
        }
      }
      memoryDeltaCursors.set(sid, currentCursors);
      if (cursorsChanged && typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(getModePrefixedCloudKey(DELTA_CURSOR_STORAGE_PREFIX, sid), JSON.stringify(currentCursors));
        } catch {}
      }
    }
    if (idbMarkerRaw && typeof idbMarkerRaw === 'object') {
      const currentMarkers = { ...(memoryLocalCacheMarkers.get(sid) || {}) };
      let markersChanged = false;
      for (const [k, v] of Object.entries(idbMarkerRaw as Record<string, any>)) {
        const ts = Number(v || 0);
        if (Number.isFinite(ts) && ts > Number(currentMarkers[k] || 0)) {
          currentMarkers[k] = ts;
          markersChanged = true;
        }
      }
      memoryLocalCacheMarkers.set(sid, currentMarkers);
      if (markersChanged && typeof window !== 'undefined' && window.localStorage) {
        try {
          const raw = readModePrefixedCloudItem(window.localStorage, LOCAL_CACHE_PRESENT_PREFIX, sid);
          const parsed = raw ? JSON.parse(raw) : {};
          const merged = { ...(parsed && typeof parsed === 'object' ? parsed : {}), ...currentMarkers };
          window.localStorage.setItem(getModePrefixedCloudKey(LOCAL_CACHE_PRESENT_PREFIX, sid), JSON.stringify(merged));
        } catch {}
      }
    }
    if (idbRaw && typeof idbRaw === 'object') {
      let changed = false;
      for (const [k, v] of Object.entries(idbRaw as Record<string, unknown>)) {
        const ts = Number(v || 0);
        if (Number.isFinite(ts) && ts > Number(current[k] || 0)) {
          current[k] = ts;
          changed = true;
        }
      }
      memorySyncMeta.set(sid, current);
      if (changed && typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(getModePrefixedCloudKey(SYNC_META_STORAGE_PREFIX, sid), JSON.stringify(current));
        } catch {}
      }
    }
  } catch {}
  return current;
}

function getSessionFetchedMap(storeId: string): Record<string, number> {
  if (typeof window === 'undefined' || !window.sessionStorage) return {};
  try {
    const raw = readModePrefixedCloudItem(window.sessionStorage, SESSION_FETCH_STORAGE_PREFIX, storeId);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function hasFetchedThisSession(storeId: string, channel: string): boolean {
  const sid = resolveCloudStoreId(storeId);
  const key = `${sid}::${channel}`;
  if (sessionFetchedMemorySet.has(key)) return true;
  const map = getSessionFetchedMap(sid);
  if (Number(map[channel] || 0) > 0) {
    sessionFetchedMemorySet.add(key);
    return true;
  }
  return false;
}

export function markFetchedThisSession(storeId: string, channel: string): void {
  const sid = resolveCloudStoreId(storeId);
  const key = `${sid}::${channel}`;
  sessionFetchedMemorySet.add(key);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const next = { ...getSessionFetchedMap(sid), [channel]: Date.now() };
      window.sessionStorage.setItem(getModePrefixedCloudKey(SESSION_FETCH_STORAGE_PREFIX, sid), JSON.stringify(next));
    }
  } catch {}
}

export function clearSessionFetchGuards(storeId?: string, channel?: string): void {
  const sid = resolveCloudStoreId(storeId);
  if (!channel) {
    for (const key of Array.from(sessionFetchedMemorySet.keys())) {
      if (key.startsWith(`${sid}::`)) {
        sessionFetchedMemorySet.delete(key);
      }
    }
    coveredReportRangesMemory.delete(sid);
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.removeItem(getModePrefixedCloudKey(SESSION_FETCH_STORAGE_PREFIX, sid));
        window.sessionStorage.removeItem(`${SESSION_FETCH_STORAGE_PREFIX}${sid}`);
        window.sessionStorage.removeItem(getModePrefixedCloudKey(COVERED_REPORT_RANGES_PREFIX, sid));
      }
    } catch {}
    return;
  }
  sessionFetchedMemorySet.delete(`${sid}::${channel}`);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const map = { ...getSessionFetchedMap(sid) };
      delete map[channel];
      window.sessionStorage.setItem(getModePrefixedCloudKey(SESSION_FETCH_STORAGE_PREFIX, sid), JSON.stringify(map));
    }
  } catch {}
}

interface SessionWorkerCacheEntry {
  user: User | null;
  cachedAt: number;
}

const sessionWorkerCacheMemory = new Map<string, SessionWorkerCacheEntry>();

function readSessionWorkerCacheMap(sid: string): Record<string, SessionWorkerCacheEntry> {
  if (typeof window === 'undefined' || !window.sessionStorage) return {};
  try {
    const raw = readModePrefixedCloudItem(window.sessionStorage, SESSION_WORKER_CACHE_PREFIX, sid);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function readSessionWorkerCache(sid: string, entryKey: string): { hit: boolean; user: User | null } {
  const memKey = `${sid}::${entryKey}`;
  const now = Date.now();
  const checkEntry = (entry?: SessionWorkerCacheEntry | null): { hit: boolean; user: User | null } | null => {
    if (!entry || typeof entry.cachedAt !== 'number') return null;
    const ttl = entry.user ? SESSION_WORKER_CACHE_TTL_MS : SESSION_WORKER_NULL_TTL_MS;
    if (now - entry.cachedAt < ttl) {
      return { hit: true, user: entry.user ?? null };
    }
    return null;
  };
  const memHit = checkEntry(sessionWorkerCacheMemory.get(memKey));
  if (memHit) return memHit;
  const stored = readSessionWorkerCacheMap(sid)[entryKey];
  const storedHit = checkEntry(stored);
  if (storedHit) {
    sessionWorkerCacheMemory.set(memKey, stored);
    return storedHit;
  }
  return { hit: false, user: null };
}

function writeSessionWorkerCache(sid: string, entryKey: string, user: User | null): void {
  const entry: SessionWorkerCacheEntry = { user, cachedAt: Date.now() };
  sessionWorkerCacheMemory.set(`${sid}::${entryKey}`, entry);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const next = { ...readSessionWorkerCacheMap(sid), [entryKey]: entry };
      window.sessionStorage.setItem(
        getModePrefixedCloudKey(SESSION_WORKER_CACHE_PREFIX, sid),
        JSON.stringify(next)
      );
    }
  } catch {}
}

export function invalidateSessionWorkerCache(
  storeId?: string,
  workerId?: string | null,
  workerEmail?: string | null
): void {
  const sid = resolveCloudStoreId(storeId);
  const cleanId = (workerId || '').trim();
  const cleanEmailKey = normalizeWorkerEmailKey(workerEmail);
  const keysToClear = [cleanId, cleanEmailKey].filter(Boolean);
  if (keysToClear.length === 0) {
    for (const key of Array.from(sessionWorkerCacheMemory.keys())) {
      if (key.startsWith(`${sid}::`)) {
        sessionWorkerCacheMemory.delete(key);
      }
    }
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.removeItem(getModePrefixedCloudKey(SESSION_WORKER_CACHE_PREFIX, sid));
      }
    } catch {}
    return;
  }
  for (const k of keysToClear) {
    sessionWorkerCacheMemory.delete(`${sid}::${k}`);
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const next = { ...readSessionWorkerCacheMap(sid) };
      for (const k of keysToClear) {
        delete next[k];
      }
      window.sessionStorage.setItem(
        getModePrefixedCloudKey(SESSION_WORKER_CACHE_PREFIX, sid),
        JSON.stringify(next)
      );
    }
  } catch {}
}

interface CoveredReportRange {
  kind: 'tx' | 'exp';
  startDay: string;
  endDay: string;
  workerScope: string;
  fetchedAt: number;
}

const coveredReportRangesMemory = new Map<string, CoveredReportRange[]>();

function readCoveredReportRanges(sid: string): CoveredReportRange[] {
  const now = Date.now();
  const prune = (list: CoveredReportRange[]) =>
    list.filter(
      (r) =>
        r &&
        (r.kind === 'tx' || r.kind === 'exp') &&
        typeof r.startDay === 'string' &&
        typeof r.endDay === 'string' &&
        now - Number(r.fetchedAt || 0) < DEFAULT_RANGE_REPORT_CACHE_TTL_MS
    );
  const mem = coveredReportRangesMemory.get(sid);
  if (mem) {
    const pruned = prune(mem);
    if (pruned.length !== mem.length) coveredReportRangesMemory.set(sid, pruned);
    return pruned;
  }
  if (typeof window === 'undefined' || !window.sessionStorage) return [];
  try {
    const raw = readModePrefixedCloudItem(window.sessionStorage, COVERED_REPORT_RANGES_PREFIX, sid);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const pruned = Array.isArray(parsed) ? prune(parsed) : [];
    coveredReportRangesMemory.set(sid, pruned);
    return pruned;
  } catch {
    return [];
  }
}

function recordCoveredReportRange(
  sid: string,
  kind: 'tx' | 'exp',
  startDay: string,
  endDay: string,
  workerScope = '*'
): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDay) || !/^\d{4}-\d{2}-\d{2}$/.test(endDay)) return;
  const existing = readCoveredReportRanges(sid).filter(
    (r) =>
      !(
        r.kind === kind &&
        r.workerScope === workerScope &&
        r.startDay >= startDay &&
        r.endDay <= endDay
      )
  );
  existing.push({ kind, startDay, endDay, workerScope, fetchedAt: Date.now() });
  const capped = existing.slice(-40);
  coveredReportRangesMemory.set(sid, capped);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(
        getModePrefixedCloudKey(COVERED_REPORT_RANGES_PREFIX, sid),
        JSON.stringify(capped)
      );
    }
  } catch {}
}

function isReportRangeCovered(
  sid: string,
  kind: 'tx' | 'exp',
  startDay: string,
  endDay: string,
  workerScope = '*'
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDay) || !/^\d{4}-\d{2}-\d{2}$/.test(endDay)) return false;
  const ranges = readCoveredReportRanges(sid);
  return ranges.some(
    (r) =>
      r.kind === kind &&
      r.startDay <= startDay &&
      r.endDay >= endDay &&
      (r.workerScope === '*' || r.workerScope === workerScope)
  );
}

export function hasCoveredReportDateRangeInSession(
  storeId: string | undefined,
  startIso: string,
  endIso: string,
  options?: { workerId?: string; includeExpenses?: boolean }
): boolean {
  const sid = resolveCloudStoreId(storeId);
  const startDay = startIso.slice(0, 10);
  const endDay = endIso.slice(0, 10);
  const workerScope = (options?.workerId || '').trim() || '*';
  const txCovered =
    isReportRangeCovered(sid, 'tx', startDay, endDay, workerScope) ||
    hasFetchedThisSession(sid, `range_tx_${startDay}_${endDay}`) ||
    isCollectionCacheFresh(sid, `range_tx_${startDay}_${endDay}`, DEFAULT_RANGE_REPORT_CACHE_TTL_MS);
  if (!txCovered) return false;
  if (options?.includeExpenses === false) return true;
  return (
    isReportRangeCovered(sid, 'exp', startDay, endDay, '*') ||
    hasFetchedThisSession(sid, `range_exp_${startDay}_${endDay}`) ||
    isCollectionCacheFresh(sid, `range_exp_${startDay}_${endDay}`, DEFAULT_RANGE_REPORT_CACHE_TTL_MS)
  );
}

export function hasLocalCacheMarker(storeId: string, channel: string): boolean {
  const sid = resolveCloudStoreId(storeId);
  const mem = memoryLocalCacheMarkers.get(sid);
  if (mem && mem[channel]) return true;
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const raw = readModePrefixedCloudItem(window.localStorage, LOCAL_CACHE_PRESENT_PREFIX, sid);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      memoryLocalCacheMarkers.set(sid, parsed);
      return Boolean(parsed[channel]);
    }
    return false;
  } catch {
    return false;
  }
}

export function markLocalCachePresent(storeId: string, channel: string): void {
  const sid = resolveCloudStoreId(storeId);
  const mem = { ...(memoryLocalCacheMarkers.get(sid) || {}) };
  try {
    let base: Record<string, number> = mem;
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = readModePrefixedCloudItem(window.localStorage, LOCAL_CACHE_PRESENT_PREFIX, sid);
      const parsed = raw ? JSON.parse(raw) : {};
      if (parsed && typeof parsed === 'object') {
        base = { ...parsed, ...mem };
      }
    }
    const next = { ...base, [channel]: Date.now() };
    memoryLocalCacheMarkers.set(sid, next);
    if (typeof window !== 'undefined' && !isUnauthenticatedScope(sid)) {
      if (window.localStorage) {
        window.localStorage.setItem(getModePrefixedCloudKey(LOCAL_CACHE_PRESENT_PREFIX, sid), JSON.stringify(next));
      }
      saveToIDB(getModePrefixedCloudKey(IDB_LOCAL_CACHE_MARKER_PREFIX, sid), next).catch(() => {});
    }
  } catch {}
}

export function clearLocalCacheMarker(storeId?: string, channel?: string): void {
  const sid = resolveCloudStoreId(storeId);
  try {
    if (!channel) {
      memoryLocalCacheMarkers.delete(sid);
      if (typeof window !== 'undefined') {
        if (window.localStorage) {
          window.localStorage.removeItem(getModePrefixedCloudKey(LOCAL_CACHE_PRESENT_PREFIX, sid));
          window.localStorage.removeItem(`${LOCAL_CACHE_PRESENT_PREFIX}${sid}`);
        }
        saveToIDB(getModePrefixedCloudKey(IDB_LOCAL_CACHE_MARKER_PREFIX, sid), {}).catch(() => {});
      }
      return;
    }
    const mem = { ...(memoryLocalCacheMarkers.get(sid) || {}) };
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = readModePrefixedCloudItem(window.localStorage, LOCAL_CACHE_PRESENT_PREFIX, sid);
      const parsed = raw ? JSON.parse(raw) : {};
      if (parsed && typeof parsed === 'object') {
        Object.assign(mem, parsed);
      }
    }
    delete mem[channel];
    memoryLocalCacheMarkers.set(sid, mem);
    if (typeof window !== 'undefined') {
      if (window.localStorage) {
        window.localStorage.setItem(getModePrefixedCloudKey(LOCAL_CACHE_PRESENT_PREFIX, sid), JSON.stringify(mem));
      }
      saveToIDB(getModePrefixedCloudKey(IDB_LOCAL_CACHE_MARKER_PREFIX, sid), mem).catch(() => {});
    }
  } catch {}
}

export function computeMaxUpdatedAtIso(
  items: Array<{ updatedAt?: string; editedAt?: string; syncedAt?: string; date?: string }>
): string | null {
  let maxMs = 0;
  for (const item of items || []) {
    const candidate = item?.updatedAt || item?.editedAt || item?.syncedAt || item?.date;
    if (!candidate) continue;
    const ms = Date.parse(candidate);
    if (Number.isFinite(ms) && ms > maxMs && ms <= Date.now() + 60000) {
      maxMs = ms;
    }
  }
  return maxMs > 0 ? new Date(maxMs).toISOString() : null;
}

function upsertCachedCollectionItem<T extends { id: string }>(
  storeId: string | undefined,
  channel: string,
  item: T
): void {
  if (!item?.id) return;
  const sid = resolveCloudStoreId(storeId);
  const key = `${sid}::${channel}`;
  const existing = storeCollectionMemoryCache.get(key);
  if (existing && Array.isArray(existing.data)) {
    const next = mergeUniqueById(existing.data as T[], [item]);
    storeCollectionMemoryCache.set(key, { data: next, fetchedAt: Date.now() });
  }
  markLocalCachePresent(sid, channel);
  markCollectionSynced(sid, channel);
  recordDeltaCursor(sid, channel, [item as any]);
}

function removeCachedCollectionItem(
  storeId: string | undefined,
  channel: string,
  itemId: string
): void {
  if (!itemId) return;
  const sid = resolveCloudStoreId(storeId);
  const key = `${sid}::${channel}`;
  const existing = storeCollectionMemoryCache.get(key);
  if (existing && Array.isArray(existing.data)) {
    storeCollectionMemoryCache.set(key, {
      data: existing.data.filter((entry: any) => entry?.id !== itemId),
      fetchedAt: Date.now(),
    });
  }
  markCollectionSynced(sid, channel);
}

export function invalidateStoreSyncCache(storeId?: string, channel?: string): void {
  const sid = resolveCloudStoreId(storeId);
  if (!channel) {
    memorySyncMeta.delete(sid);
    memoryLastCatalogSync.delete(sid);
    for (const key of Array.from(storeCollectionMemoryCache.keys())) {
      if (key.startsWith(`${sid}::`)) {
        storeCollectionMemoryCache.delete(key);
      }
    }
    clearDeltaCursors(sid);
    clearSessionFetchGuards(sid);
    clearLocalCacheMarker(sid);
    for (const key of Array.from(liveTodaySalesCursorMap.keys())) {
      if (key.startsWith(`live_today_sales::${sid}::`)) {
        liveTodaySalesCursorMap.delete(key);
      }
    }
    try {
      if (typeof window !== 'undefined') {
        if (window.localStorage) {
          window.localStorage.removeItem(getModePrefixedCloudKey(SYNC_META_STORAGE_PREFIX, sid));
          window.localStorage.removeItem(`${SYNC_META_STORAGE_PREFIX}${sid}`);
          window.localStorage.removeItem(getModePrefixedCloudKey(LAST_CATALOG_SYNC_STORAGE_PREFIX, sid));
        }
        saveToIDB(getModePrefixedCloudKey(IDB_SYNC_META_PREFIX, sid), {}).catch(() => {});
        saveToIDB(getModePrefixedCloudKey(IDB_LAST_CATALOG_SYNC_PREFIX, sid), '').catch(() => {});
      }
    } catch {}
    return;
  }
  const map = { ...getSyncMetaMap(sid) };
  delete map[channel];
  memorySyncMeta.set(sid, map);
  if (channel === 'products') {
    memoryLastCatalogSync.delete(sid);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage?.removeItem(getModePrefixedCloudKey(LAST_CATALOG_SYNC_STORAGE_PREFIX, sid));
        saveToIDB(getModePrefixedCloudKey(IDB_LAST_CATALOG_SYNC_PREFIX, sid), '').catch(() => {});
      }
    } catch {}
  }
  storeCollectionMemoryCache.delete(`${sid}::${channel}`);
  clearDeltaCursors(sid, channel);
  clearSessionFetchGuards(sid, channel);
  clearLocalCacheMarker(sid, channel);
  try {
    if (typeof window !== 'undefined') {
      if (window.localStorage) {
        window.localStorage.setItem(getModePrefixedCloudKey(SYNC_META_STORAGE_PREFIX, sid), JSON.stringify(map));
      }
      saveToIDB(getModePrefixedCloudKey(IDB_SYNC_META_PREFIX, sid), map).catch(() => {});
    }
  } catch {}
}

export function isCollectionCacheFresh(
  storeId: string,
  channel: string,
  maxAgeMs: number = DEFAULT_COLLECTION_CACHE_TTL_MS
): boolean {
  const ts = getCollectionLastSyncedAt(storeId, channel);
  return ts > 0 && Date.now() - ts < maxAgeMs;
}

export function isProductsCacheFresh(
  storeId?: string,
  maxAgeMs: number = TWO_HOURS_CACHE_TTL_MS
): boolean {
  try {
    const sid = resolveCloudStoreId(storeId);
    return isCollectionCacheFresh(sid, 'products', maxAgeMs);
  } catch {
    return false;
  }
}

export async function isProductsCacheFreshAsync(
  storeId?: string,
  maxAgeMs: number = TWO_HOURS_CACHE_TTL_MS
): Promise<boolean> {
  try {
    const sid = resolveCloudStoreId(storeId);
    await hydrateSyncMetaFromIDB(sid);
    if (!isCollectionCacheFresh(sid, 'products', maxAgeMs)) {
      return false;
    }
    if (hasLocalCacheMarker(sid, 'products')) return true;
    const mem = getMemoryCachedCollection<Product>(sid, 'products', maxAgeMs);
    if (mem && mem.length > 0) return true;
    if (readCachedLocalArray<Product>('retail_pos_products', sid).length > 0) return true;
    for (const scope of resolveLocalStorageScopesForCloud(sid)) {
      const idbVal = await getFromIDB(resolveTenantStorageKey('retail_pos_products', scope)).catch(() => null);
      if (Array.isArray(idbVal) && idbVal.length > 0) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function isStoreChannelCacheFresh(
  channel: string,
  storeId?: string,
  maxAgeMs: number = TWO_HOURS_CACHE_TTL_MS
): boolean {
  try {
    const sid = resolveCloudStoreId(storeId);
    return isCollectionCacheFresh(sid, channel, maxAgeMs);
  } catch {
    return false;
  }
}

export function resolveLocalStorageScopesForCloud(cloudStoreId: string): string[] {
  const sid = (cloudStoreId || '').trim();
  const scopes: string[] = [];
  if (sid) scopes.push(sid);
  if (
    auth.currentUser &&
    isOwnerCloudUser(auth.currentUser) &&
    sid === auth.currentUser.uid &&
    !scopes.includes(OWNER_PRIMARY_STORE_ID)
  ) {
    scopes.push(OWNER_PRIMARY_STORE_ID);
  }
  const activeScope = getActiveTenantStoreId();
  if (
    activeScope &&
    !isUnauthenticatedScope(activeScope) &&
    !isClientDemoScope(activeScope) &&
    !scopes.includes(activeScope) &&
    (activeScope !== OWNER_PRIMARY_STORE_ID || isOwnerCloudUser(auth.currentUser))
  ) {
    scopes.push(activeScope);
  }
  return scopes;
}

export function finalizeRemoteConflictSyncState<T extends { id: string }>(
  storeId: string | undefined,
  channel: string,
  resolvedItems: T[]
): void {
  if (!resolvedItems || resolvedItems.length === 0) return;
  try {
    const sid = resolveCloudStoreId(storeId);
    const key = `${sid}::${channel}`;
    const existingMem = storeCollectionMemoryCache.get(key);
    if (existingMem && Array.isArray(existingMem.data)) {
      storeCollectionMemoryCache.set(key, {
        data: mergeUniqueById(existingMem.data as T[], resolvedItems),
        fetchedAt: Date.now(),
      });
    }
    markLocalCachePresent(sid, channel);
    markCollectionSynced(sid, channel);
    recordDeltaCursor(sid, channel, resolvedItems as any[]);
  } catch {
    // Ignore cache update failures when storeId is unavailable
  }
}

export function readCachedLocalArray<T>(storageKey: string, storeId: string): T[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  const scopes = resolveLocalStorageScopesForCloud(storeId);
  for (const scope of scopes) {
    try {
      const staged = getPendingIDBMigrationValue(resolveTenantStorageKey(storageKey, scope));
      if (Array.isArray(staged) && staged.length > 0) {
        return staged as T[];
      }
      const raw = readTenantStorageRaw(storageKey, scope);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as T[];
      }
    } catch {
      // Try next candidate scope
    }
  }
  return [];
}

function toDeltaCursorTimestamp(cursorIso: string | null | undefined): Timestamp | null {
  if (!cursorIso) return null;
  const ms = Date.parse(cursorIso);
  if (!Number.isFinite(ms)) return null;
  return Timestamp.fromMillis(ms);
}

function normalizeCloudDocTimestamps<T extends Record<string, any>>(docData: T): T {
  if (!docData || typeof docData !== 'object') return docData;
  const out: any = { ...docData };
  for (const field of ['updatedAt', 'createdAt', 'editedAt', 'syncedAt']) {
    const val = out[field];
    if (val && typeof val === 'object' && (typeof val.toDate === 'function' || typeof val.seconds === 'number')) {
      const iso = normalizeFirestoreTimestampIso(val);
      if (iso) out[field] = iso;
    }
  }
  return out as T;
}

async function loadCachedCollectionArray<T>(localStorageKey: string, storeId: string): Promise<T[]> {
  for (const scope of resolveLocalStorageScopesForCloud(storeId)) {
    try {
      const resolvedKey = resolveTenantStorageKey(localStorageKey, scope);
      const staged = getPendingIDBMigrationValue(resolvedKey);
      if (Array.isArray(staged) && staged.length > 0) {
        return staged as T[];
      }
      const idbData = (await getFromIDB(resolvedKey)) as T[] | null;
      if (Array.isArray(idbData) && idbData.length > 0) {
        return idbData;
      }
    } catch {}
  }
  return readCachedLocalArray<T>(localStorageKey, storeId);
}

export const AUTO_SYNC_DISABLED_KEY = 'rofani_disable_auto_sync';

export function isAutoSyncDisabled(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem(AUTO_SYNC_DISABLED_KEY) !== '0';
  } catch {
    return true;
  }
}

export function canAttemptCloudRead(options?: { bypassQuotaLock?: boolean; allowManual?: boolean }): boolean {
  if (!options?.allowManual && isAutoSyncDisabled()) return false;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
  if (!getIsOnline()) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  if (!isCloudSessionAuthenticated(auth.currentUser)) return false;
  if (!options?.bypassQuotaLock && getIsQuotaExceeded()) return false;
  return true;
}

export function canAttemptUnauthenticatedCloudRead(options?: { bypassQuotaLock?: boolean; allowManual?: boolean }): boolean {
  if (!options?.allowManual && isAutoSyncDisabled()) return false;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
  if (!getIsOnline()) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  if (!options?.bypassQuotaLock && getIsQuotaExceeded()) return false;
  return true;
}

// ---------------- SESSION-GATED ONE-SHOT READ HUB (ZERO CONTINUOUS ONSNAPSHOT LISTENERS) ----------------
interface SharedListenerEntry<T = any> {
  unsubscribeFirestore: () => void;
  listeners: Set<(data: T) => void>;
  errorListeners: Set<(err: any) => void>;
  hasLastValue: boolean;
  lastValue: T | undefined;
}

const sharedListenerHub = new Map<string, SharedListenerEntry<any>>();
const inFlightOneShotReads = new Map<string, Promise<any>>();
const liveTodaySalesCursorMap = new Map<string, string>();

export function tearDownAllCloudListeners(): void {
  for (const [, entry] of sharedListenerHub.entries()) {
    try {
      entry.unsubscribeFirestore();
    } catch {}
  }
  sharedListenerHub.clear();
}

if (typeof window !== 'undefined') {
  subscribeToQuotaExceeded((quotaExceeded) => {
    if (quotaExceeded) {
      tearDownAllCloudListeners();
    }
  });
}

function subscribeOneShotCollection<T extends { id: string }>(params: {
  storeId?: string;
  subCollectionName: string;
  localStorageKey: string;
  operationLabel: string;
  limitCount?: number;
  orderByField?: string;
  sortLoaded?: (items: T[]) => T[];
  onUpdate: (items: T[]) => void;
  onError?: (err: any) => void;
}): () => void {
  const sid = resolveCloudStoreId(params.storeId);
  if (!canAttemptCloudRead()) {
    return () => {};
  }

  const isContactsCollection =
    params.subCollectionName === 'customers' || params.subCollectionName === 'suppliers';
  // Cross-tab local cache check: skip Firestore read when already cached locally, has a lastSyncAt cursor, or synced within 2 hours
  const localArr = readCachedLocalArray<T>(params.localStorageKey, sid);
  const hasPersistedCursor = Boolean(
    params.subCollectionName === 'products'
      ? getLastCatalogSync(sid) || getDeltaCursor(sid, 'products')
      : getDeltaCursor(sid, params.subCollectionName)
  );
  if (
    localArr.length > 0 ||
    hasPersistedCursor ||
    (!isContactsCollection &&
      (hasLocalCacheMarker(sid, params.subCollectionName) ||
        isCollectionCacheFresh(sid, params.subCollectionName, TWO_HOURS_CACHE_TTL_MS)))
  ) {
    return () => {};
  }

  // Error backoff guard: avoid re-hitting failing / permission-denied collections on every mount/re-render
  if (isCollectionInErrorBackoff(sid, params.subCollectionName)) {
    if (localArr.length > 0) {
      params.onUpdate(params.sortLoaded ? params.sortLoaded(localArr) : localArr);
    }
    return () => {};
  }

  // Session guard: at most one automatic fetch per session unless user explicitly pulls
  if (hasFetchedThisSession(sid, params.subCollectionName) && (!isContactsCollection || localArr.length > 0 || hasPersistedCursor)) {
    return () => {};
  }

  let cancelled = false;
  const inflightKey = `${sid}::${params.subCollectionName}`;
  let promise = inFlightOneShotReads.get(inflightKey) as Promise<T[]> | undefined;
  if (!promise) {
    promise = fetchCollectionWithFallback<T>(
      getScopedCollectionPath(params.subCollectionName, sid),
      params.operationLabel,
      {
        limitCount: params.limitCount ?? DEFAULT_DELTA_FALLBACK_LIMIT,
        orderByField: params.orderByField,
      }
    )
      .then((loaded) => {
        clearCollectionReadBackoff(sid, params.subCollectionName);
        const rawList =
          isContactsCollection && loaded.length === 0 && localArr.length > 0
            ? localArr
            : loaded;
        const finalList = params.sortLoaded ? params.sortLoaded(rawList) : rawList;
        markFirestoreConnectionVerified();
        markFetchedThisSession(sid, params.subCollectionName);
        if (!isContactsCollection || finalList.length > 0) {
          markLocalCachePresent(sid, params.subCollectionName);
          markCollectionSynced(sid, params.subCollectionName);
          setMemoryCachedCollection(sid, params.subCollectionName, finalList);
          recordDeltaCursor(
            sid,
            params.subCollectionName,
            finalList.length > 0 ? (finalList as any[]) : new Date().toISOString()
          );
        }
        if (isContactsCollection && finalList.length > 0) {
          for (const scope of resolveLocalStorageScopesForCloud(sid)) {
            saveToIDB(resolveTenantStorageKey(params.localStorageKey, scope), finalList).catch(() => {});
          }
        }
        return finalList;
      })
      .catch((err) => {
        recordCollectionReadError(sid, params.subCollectionName, err);
        throw err;
      })
      .finally(() => {
        inFlightOneShotReads.delete(inflightKey);
      });
    inFlightOneShotReads.set(inflightKey, promise);
  }

  promise
    .then((items) => {
      if (!cancelled && (!isContactsCollection || items.length > 0)) {
        params.onUpdate(items);
      }
    })
    .catch((err) => {
      if (!cancelled) {
        if (localArr.length > 0) {
          params.onUpdate(params.sortLoaded ? params.sortLoaded(localArr) : localArr);
        }
        if (params.onError) {
          params.onError(err);
        }
      }
    });

  return () => {
    cancelled = true;
  };
}

function subscribeOneShotDoc<T>(params: {
  storeId?: string;
  channel: string;
  hasLocalValue?: boolean;
  readDoc: (sid: string) => Promise<T | null>;
  onUpdate: (val: T) => void;
  onError?: (err: any) => void;
}): () => void {
  const sid = resolveCloudStoreId(params.storeId);
  if (!canAttemptCloudRead()) {
    return () => {};
  }
  if (
    params.hasLocalValue ||
    hasLocalCacheMarker(sid, params.channel) ||
    isCollectionCacheFresh(sid, params.channel, TWO_HOURS_CACHE_TTL_MS) ||
    hasFetchedThisSession(sid, params.channel)
  ) {
    return () => {};
  }

  let cancelled = false;
  const inflightKey = `${sid}::${params.channel}`;
  let promise = inFlightOneShotReads.get(inflightKey) as Promise<T | null> | undefined;
  if (!promise) {
    promise = params
      .readDoc(sid)
      .then((val) => {
        markFetchedThisSession(sid, params.channel);
        if (val !== null && val !== undefined) {
          markLocalCachePresent(sid, params.channel);
        }
        return val;
      })
      .finally(() => {
        inFlightOneShotReads.delete(inflightKey);
      });
    inFlightOneShotReads.set(inflightKey, promise);
  }

  promise
    .then((val) => {
      if (!cancelled && val !== null && val !== undefined) {
        params.onUpdate(val);
      }
    })
    .catch((err) => {
      if (!cancelled && params.onError) {
        params.onError(err);
      }
    });

  return () => {
    cancelled = true;
  };
}

/**
 * Resolves the active Firestore store scope strictly under the authenticated store.
 * Fails closed (throws) if unauthenticated, in demo mode, or missing a valid storeId.
 */
export function resolveCloudStoreId(explicitStoreId?: string): string {
  const activePinSessionStoreId = getStaffPinSession()?.storeId?.trim();
  const isOwnerUser = isOwnerCloudUser(auth.currentUser);
  if (explicitStoreId && explicitStoreId.trim()) {
    const clean = explicitStoreId.trim();
    if (isUnauthenticatedScope(clean) || isClientDemoScope(clean)) {
      throw new Error('Demo or unauthenticated workspace cannot sync to cloud storage.');
    }
    if (clean === OWNER_PRIMARY_STORE_ID && !isOwnerUser && (auth.currentUser || activePinSessionStoreId)) {
      if (
        activePinSessionStoreId &&
        activePinSessionStoreId !== OWNER_PRIMARY_STORE_ID &&
        !isUnauthenticatedScope(activePinSessionStoreId) &&
        !isClientDemoScope(activePinSessionStoreId)
      ) {
        return activePinSessionStoreId;
      }
      throw new Error('Unauthorized store workspace scope.');
    }
    return clean;
  }
  if (
    activePinSessionStoreId &&
    !isOwnerUser &&
    !isUnauthenticatedScope(activePinSessionStoreId) &&
    !isClientDemoScope(activePinSessionStoreId) &&
    activePinSessionStoreId !== OWNER_PRIMARY_STORE_ID
  ) {
    return activePinSessionStoreId;
  }
  const activeBranch = getActiveBranchCloudStoreId();
  if (activeBranch && !isUnauthenticatedScope(activeBranch) && !isClientDemoScope(activeBranch)) {
    if (activeBranch === OWNER_PRIMARY_STORE_ID && auth.currentUser && !isOwnerUser) {
      throw new Error('Unauthorized store workspace scope.');
    }
    return activeBranch;
  }
  const mappedAuthStoreId = getStoreIdForUser(auth.currentUser);
  if (mappedAuthStoreId && !isUnauthenticatedScope(mappedAuthStoreId) && !isClientDemoScope(mappedAuthStoreId)) {
    return mappedAuthStoreId;
  }
  if (
    activePinSessionStoreId &&
    !isUnauthenticatedScope(activePinSessionStoreId) &&
    !isClientDemoScope(activePinSessionStoreId) &&
    (activePinSessionStoreId !== OWNER_PRIMARY_STORE_ID || isOwnerUser)
  ) {
    return activePinSessionStoreId;
  }
  const activeScope = getActiveTenantStoreId();
  if (
    activeScope &&
    !isUnauthenticatedScope(activeScope) &&
    !isClientDemoScope(activeScope) &&
    (activeScope !== OWNER_PRIMARY_STORE_ID || isOwnerUser)
  ) {
    return activeScope;
  }
  throw new Error('Active store workspace ID is missing. Please complete store setup or sign in again.');
}

function getScopedCollectionPath(subCollectionName: string, storeId?: string): string {
  return `stores/${resolveCloudStoreId(storeId)}/${subCollectionName}`;
}

function getScopedCollectionRef(subCollectionName: string, storeId?: string) {
  const sid = resolveCloudStoreId(storeId);
  return collection(db, 'stores', sid, subCollectionName);
}

function getScopedDocRef(subCollectionName: string, docId: string, storeId?: string) {
  const sid = resolveCloudStoreId(storeId);
  return doc(db, 'stores', sid, subCollectionName, docId);
}

function encodeRestDocumentPath(path: string): string {
  return path
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

/**
 * Wraps any Firestore promise with an offline fast-fail check and a hard timeout
 * so stalled WebChannel promises never leave UI spinners rotating indefinitely.
 */
export async function withFirestoreTimeout<T>(
  promise: Promise<T>,
  operationLabel: string,
  timeoutMs: number = DEFAULT_FIRESTORE_WRITE_TIMEOUT_MS
): Promise<T> {
  if (!getIsOnline() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    throw new Error(`Device is offline while ${operationLabel}. Your data is safely saved locally.`);
  }

  let timerId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(
        new Error(
          `Cloud sync timed out after ${Math.round(timeoutMs / 1000)}s while ${operationLabel}. Your local data is safe; please check your connection and try again.`
        )
      );
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

export function isNonRetryableCloudError(error: unknown): boolean {
  if (isQuotaExceededError(error)) return true;
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes('timed out') ||
    msg.includes('offline') ||
    msg.includes('permission') ||
    msg.includes('permission-denied') ||
    msg.includes('unauthenticated') ||
    msg.includes('could not reach') ||
    msg.includes('unavailable')
  );
}

// Sanitize helper to recursively remove undefined values for Firestore compatibility
export function cleanForFirestore<T>(val: T): T {
  if (val === undefined) return undefined as any;
  if (val === null || typeof val !== 'object') return val;
  if (
    val instanceof FieldValue ||
    val instanceof Timestamp ||
    val instanceof Date ||
    typeof (val as any)._methodName === 'string' ||
    typeof (val as any).toDate === 'function'
  ) {
    return val;
  }
  if (Array.isArray(val)) {
    return val
      .filter((item) => item !== undefined)
      .map((item) => cleanForFirestore(item)) as any;
  }
  const result: any = {};
  for (const [key, value] of Object.entries(val as Record<string, any>)) {
    if (value !== undefined) {
      result[key] = cleanForFirestore(value);
    }
  }
  return result;
}

// ---------------- PRODUCTS SESSION-GATED SYNC ----------------

export function subscribeToProducts(
  onUpdate: (products: Product[]) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  return subscribeOneShotCollection<Product>({
    storeId,
    subCollectionName: 'products',
    localStorageKey: 'retail_pos_products',
    operationLabel: 'fetching products from Cloud Firestore',
    onUpdate,
    onError,
  });
}

// Helper to sanitize product document before uploading to Cloud Firestore.
// Preserves permanent Firebase Storage https:// URLs and compressed fallback data URLs (<= 80 KB target, hard cap 450 KB),
// while stripping ephemeral blob: URLs and extreme unoptimized payloads (> 450 KB).
export function cleanProductForFirestore(product: Product): any {
  const candidates = [
    product.imageUrl,
    (product as any).photoUrl,
    (product as any).thumbnail,
  ];
  let cleanedImageUrl = '';
  for (const candidate of candidates) {
    if (typeof candidate === 'string') {
      const trimmed = candidate.trim();
      if (trimmed && !isTemporaryBlobUrl(trimmed)) {
        cleanedImageUrl = trimmed;
        break;
      }
    }
  }
  if (
    cleanedImageUrl.startsWith('data:image/') &&
    cleanedImageUrl.length > 450000
  ) {
    cleanedImageUrl = '';
  }
  return cleanForFirestore({
    ...product,
    imageUrl: cleanedImageUrl,
    updatedAt: normalizeIsoTimestamp(product.updatedAt),
  });
}

export async function saveProductToCloud(product: Product, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const scopedColPath = getScopedCollectionPath('products', sid);
  const path = `${scopedColPath}/${product.id}`;
  const productWithTimestamp: Product = {
    ...product,
    storeId: product.storeId || sid,
    updatedAt: normalizeIsoTimestamp(product.updatedAt),
  };
  try {
    const docRef = getScopedDocRef('products', productWithTimestamp.id, sid);
    const cleaned = cleanProductForFirestore(productWithTimestamp);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleaned, updatedAt: serverTimestamp() }, { merge: true }),
      `saving product ${productWithTimestamp.name || productWithTimestamp.id}`
    );
    upsertCachedCollectionItem(sid, 'products', productWithTimestamp);
    recordLastCatalogSync(sid, [productWithTimestamp]);
  } catch (error) {
    if (
      !isQuotaExceededError(error) &&
      isTransportStallError(error) &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      try {
        console.warn(`[${path}] SDK setDoc stalled, using HTTPS REST write fallback...`);
        await commitChunkViaRest(
          scopedColPath,
          [productWithTimestamp],
          cleanProductForFirestore,
          `saving product ${productWithTimestamp.name || productWithTimestamp.id}`
        );
        upsertCachedCollectionItem(sid, 'products', productWithTimestamp);
        return;
      } catch (restError) {
        handleFirestoreError(restError, OperationType.WRITE, path);
        throw restError;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteProductFromCloud(productId: string, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const scopedColPath = getScopedCollectionPath('products', sid);
  const path = `${scopedColPath}/${productId}`;
  try {
    const docRef = getScopedDocRef('products', productId, sid);
    await withFirestoreTimeout(deleteDoc(docRef), `deleting product ${productId}`);
    removeCachedCollectionItem(sid, 'products', productId);
  } catch (error) {
    if (
      !isQuotaExceededError(error) &&
      isTransportStallError(error) &&
      (typeof navigator === 'undefined' || navigator.onLine) &&
      firebaseConfig.projectId &&
      firebaseConfig.apiKey
    ) {
      try {
        const dbId = firebaseConfig.firestoreDatabaseId || MANAGED_FIRESTORE_DATABASE_ID;
        const endpointDbId = encodeURIComponent(dbId);
        const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          firebaseConfig.projectId
        )}/databases/${endpointDbId}/documents/${encodeRestDocumentPath(path)}?key=${encodeURIComponent(
          firebaseConfig.apiKey
        )}`;
        const headers: Record<string, string> = {};
        if (auth.currentUser) {
          const token = await auth.currentUser.getIdToken();
          if (token) headers['Authorization'] = `Bearer ${token}`;
        }
        const res = await fetch(endpoint, { method: 'DELETE', headers });
        if (res.ok || res.status === 404) {
          removeCachedCollectionItem(sid, 'products', productId);
          return;
        }
      } catch {
        // Fall through to standard error handling
      }
    }
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function batchDeleteProductsFromCloud(
  productIds: string[],
  storeId?: string
): Promise<number> {
  const uniqueIds = Array.from(new Set((productIds || []).map((id) => String(id || '').trim()).filter(Boolean)));
  if (uniqueIds.length === 0) return 0;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Device is offline. Product deletions queued locally.');
  }

  const sid = resolveCloudStoreId(storeId);
  const scopedColPath = getScopedCollectionPath('products', sid);
  const CHUNK_SIZE = 100;
  let deletedCount = 0;

  for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
    try {
      const batch = writeBatch(db);
      chunk.forEach((pid) => {
        const docRef = getScopedDocRef('products', pid, sid);
        batch.delete(docRef);
      });
      await withFirestoreTimeout(
        batch.commit(),
        `deleting ${chunk.length} products`,
        DEFAULT_FIRESTORE_BATCH_SDK_TIMEOUT_MS
      );
      deletedCount += chunk.length;
    } catch (batchErr) {
      if (isNonRetryableCloudError(batchErr)) {
        // On transport stall, deleteProductFromCloud uses REST fallback; otherwise propagate non-retryable auth/quota error
        if (!isQuotaExceededError(batchErr) && isTransportStallError(batchErr)) {
          for (const pid of chunk) {
            await deleteProductFromCloud(pid, sid);
            deletedCount += 1;
          }
          continue;
        }
        handleFirestoreError(batchErr, OperationType.DELETE, `${scopedColPath}/batch-delete`);
        throw batchErr;
      }

      for (const pid of chunk) {
        await deleteProductFromCloud(pid, sid);
        deletedCount += 1;
      }
    }
  }

  if (deletedCount > 0) {
    uniqueIds.forEach((pid) => removeCachedCollectionItem(sid, 'products', pid));
  }
  return deletedCount;
}

function decodeFirestoreRestValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return String(val.stringValue);
  if ('timestampValue' in val) return String(val.timestampValue);
  if ('arrayValue' in val) {
    const values = val.arrayValue?.values;
    return Array.isArray(values) ? values.map((v: any) => decodeFirestoreRestValue(v)) : [];
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreRestValue(v);
    }
    return out;
  }
  return undefined;
}

async function fetchCollectionViaRest<T extends { id: string }>(
  collectionPath: string,
  operationLabel: string,
  options?: { limitCount?: number; orderByField?: string; allowUnauthenticated?: boolean; timeoutMs?: number }
): Promise<T[]> {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    throw new Error('App is hidden or screen locked; cloud reads paused.');
  }
  if (!firebaseConfig.projectId || !firebaseConfig.apiKey) {
    throw new Error('Firebase project configuration is missing.');
  }

  const dbId = firebaseConfig.firestoreDatabaseId || MANAGED_FIRESTORE_DATABASE_ID;
  const endpointDbId = encodeURIComponent(dbId);
  const headers: Record<string, string> = {};
  if (auth.currentUser) {
    let token = '';
    try {
      token = await auth.currentUser.getIdToken();
    } catch {
      try {
        token = await auth.currentUser.getIdToken(true);
      } catch {
        token = '';
      }
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    } else if (!options?.allowUnauthenticated) {
      throw new Error('Firebase Auth ID token unavailable for Cloud REST read.');
    }
  } else if (!options?.allowUnauthenticated) {
    throw new Error('Firebase Auth session not active for Cloud REST read.');
  }

  const loaded: T[] = [];
  let pageToken: string | undefined = undefined;
  const maxDocs =
    options?.limitCount && options.limitCount > 0 ? options.limitCount : 250;

  do {
    const url = new URL(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseConfig.projectId
      )}/databases/${endpointDbId}/documents/${encodeRestDocumentPath(collectionPath)}`
    );
    url.searchParams.set('key', firebaseConfig.apiKey);
    url.searchParams.set('pageSize', String(maxDocs > 0 ? Math.min(maxDocs, 300) : 300));
    if (options?.orderByField) {
      url.searchParams.set('orderBy', `${options.orderByField} desc`);
    }
    if (pageToken) {
      url.searchParams.set('pageToken', pageToken);
    }

    const controller = new AbortController();
    const timeoutDuration = options?.timeoutMs && options.timeoutMs > 0 ? options.timeoutMs : DEFAULT_FIRESTORE_READ_TIMEOUT_MS;
    const timer = setTimeout(() => controller.abort(), timeoutDuration);

    try {
      const res = await fetch(url.toString(), {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      if (!res.ok) {
        let errMsg = `Cloud REST read failed (${res.status})`;
        try {
          const errJson = await res.json();
          if (errJson?.error?.message) errMsg = errJson.error.message;
        } catch {}
        if (res.status === 429 || isQuotaExceededError(errMsg)) {
          markQuotaExceeded();
        }
        throw new Error(errMsg);
      }

      const data = await res.json();
      const docs = Array.isArray(data?.documents) ? data.documents : [];
      for (const d of docs) {
        const nameParts = typeof d?.name === 'string' ? d.name.split('/') : [];
        const id = nameParts[nameParts.length - 1] || '';
        const decoded: Record<string, any> = {};
        if (d?.fields && typeof d.fields === 'object') {
          for (const [k, v] of Object.entries(d.fields)) {
            decoded[k] = decodeFirestoreRestValue(v);
          }
        }
        loaded.push({ id, ...decoded } as T);
        if (maxDocs > 0 && loaded.length >= maxDocs) {
          break;
        }
      }
      if (maxDocs > 0 && loaded.length >= maxDocs) {
        break;
      }
      pageToken = data?.nextPageToken || undefined;
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new Error(
          `Cloud sync timed out after ${Math.round(DEFAULT_FIRESTORE_READ_TIMEOUT_MS / 1000)}s while ${operationLabel}. Your local data is safe; please check your connection and try again.`
        );
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  } while (pageToken);

  return loaded;
}

async function fetchCollectionWithFallback<T extends { id: string }>(
  collectionPath: string,
  operationLabel: string,
  queryOptions?: {
    limitCount?: number;
    orderByField?: string;
    bypassQuotaLock?: boolean;
    allowUnauthenticated?: boolean;
    timeoutMs?: number;
    forceRefresh?: boolean;
    allowManual?: boolean;
  }
): Promise<T[]> {
  const segments = collectionPath.split('/').filter(Boolean);
  const colRef =
    segments.length === 1
      ? collection(db, segments[0])
      : segments.length === 3
      ? collection(db, segments[0], segments[1], segments[2])
      : collection(db, collectionPath);

  const isProductsCollection = collectionPath.endsWith('/products') || collectionPath === 'products';
  const safeLimit =
    queryOptions?.limitCount && queryOptions.limitCount > 0
      ? queryOptions.limitCount
      : DEFAULT_DELTA_FALLBACK_LIMIT;

  let targetQuery: Query<DocumentData>;
  if (queryOptions?.orderByField) {
    targetQuery = query(colRef, orderBy(queryOptions.orderByField, 'desc'), limit(safeLimit));
  } else {
    targetQuery = query(colRef, limit(safeLimit));
  }

  // Hit persistent IndexedDB cache first (0 server reads) whenever not explicitly force-refreshing
  if (!queryOptions?.forceRefresh) {
    try {
      const cacheSnap = await getDocsFromCache(targetQuery);
      if (!cacheSnap.empty) {
        const cachedLoaded: T[] = [];
        cacheSnap.forEach((d) => {
          cachedLoaded.push(normalizeCloudDocTimestamps({ id: d.id, ...d.data() } as T));
        });
        if (cachedLoaded.length > 0) {
          recordDevFirestoreRead({
            collection: collectionPath,
            docsCount: cachedLoaded.length,
            source: `fetchCollectionWithFallback:cache (${operationLabel})`,
            mode: 'cache',
          });
          return cachedLoaded;
        }
      }
    } catch {
      // Cache miss or unsupported environment -> proceed to server query if allowed
    }
  }

  const backoffScope = parseCollectionPathForBackoff(collectionPath);
  if (
    backoffScope &&
    !queryOptions?.forceRefresh &&
    isCollectionInErrorBackoff(backoffScope.storeId, backoffScope.channel)
  ) {
    throw new Error(`Skipping ${collectionPath} read during error retry backoff; serving from local cache.`);
  }

  const canRead = queryOptions?.allowUnauthenticated
    ? canAttemptUnauthenticatedCloudRead({ bypassQuotaLock: queryOptions?.bypassQuotaLock, allowManual: queryOptions?.allowManual })
    : canAttemptCloudRead({ bypassQuotaLock: queryOptions?.bypassQuotaLock, allowManual: queryOptions?.allowManual });
  if (!canRead) {
    throw new Error(
      getIsQuotaExceeded()
        ? 'Cloud Firestore quota reached; serving from local cache.'
        : 'Device is offline; serving from local cache.'
    );
  }

  try {
    const sdkTimeout = queryOptions?.timeoutMs && queryOptions.timeoutMs > 0 ? queryOptions.timeoutMs : 15000;
    const snap = await withFirestoreTimeout(getDocs(targetQuery), operationLabel, sdkTimeout);
    const loaded: T[] = [];
    snap.forEach((d) => {
      loaded.push(normalizeCloudDocTimestamps({ id: d.id, ...d.data() } as T));
    });
    recordDevFirestoreRead({
      collection: collectionPath,
      docsCount: loaded.length,
      source: `fetchCollectionWithFallback (${operationLabel})`,
      mode: queryOptions?.forceRefresh ? 'full' : 'bounded',
    });
    if (backoffScope) {
      clearCollectionReadBackoff(backoffScope.storeId, backoffScope.channel);
    }
    markFirestoreConnectionVerified();
    return loaded;
  } catch (error) {
    // Avoid falling back to REST for product catalogs (REST bypasses Firestore's IndexedDB cache and causes read spikes)
    if (
      !isProductsCollection &&
      !isQuotaExceededError(error) &&
      !isPermissionDeniedReadError(error) &&
      isTransportStallError(error) &&
      getIsOnline() &&
      (typeof navigator === 'undefined' || navigator.onLine) &&
      (typeof document === 'undefined' || document.visibilityState !== 'hidden')
    ) {
      try {
        console.warn(`[${collectionPath}] SDK getDocs stalled, using bounded HTTPS REST read fallback...`);
        const restLoaded = await fetchCollectionViaRest<T>(collectionPath, operationLabel, {
          limitCount: safeLimit,
          orderByField: queryOptions?.orderByField,
          allowUnauthenticated: queryOptions?.allowUnauthenticated,
          timeoutMs: queryOptions?.timeoutMs,
        });
        recordDevFirestoreRead({
          collection: collectionPath,
          docsCount: restLoaded.length,
          source: `fetchCollectionViaRest (${operationLabel})`,
          mode: 'rest',
        });
        if (backoffScope) {
          clearCollectionReadBackoff(backoffScope.storeId, backoffScope.channel);
        }
        markFirestoreConnectionVerified();
        return restLoaded;
      } catch (restError) {
        if (backoffScope) {
          recordCollectionReadError(backoffScope.storeId, backoffScope.channel, restError);
        }
        if (!queryOptions?.allowUnauthenticated) {
          handleFirestoreError(restError, OperationType.LIST, collectionPath);
        }
        throw restError;
      }
    }
    if (backoffScope) {
      recordCollectionReadError(backoffScope.storeId, backoffScope.channel, error);
    }
    if (!queryOptions?.allowUnauthenticated) {
      handleFirestoreError(error, OperationType.LIST, collectionPath);
    }
    throw error;
  }
}

async function fetchCachedStoreCollection<T extends { id: string }>(
  subCollectionName: string,
  localStorageKey: string,
  operationLabel: string,
  storeId?: string,
  options?: CloudFetchOptions & { orderByField?: string }
): Promise<T[]> {
  const sid = resolveCloudStoreId(storeId);
  const maxAgeMs = options?.maxAgeMs ?? DEFAULT_COLLECTION_CACHE_TTL_MS;
  await hydrateSyncMetaFromIDB(sid);
  const memCached = getMemoryCachedCollection<T>(sid, subCollectionName, maxAgeMs);
  let cachedLocal: T[] = memCached && memCached.length > 0 ? memCached : [];

  // Hydrate any IDB-backed collection first (keeps catalog, synced imageUrl/fields, sales & logs intact without extra Firestore reads)
  if (cachedLocal.length === 0 && !options?.fullRebuild) {
    cachedLocal = await loadCachedCollectionArray<T>(localStorageKey, sid);
  }

  const isContactsCollection =
    subCollectionName === 'customers' || subCollectionName === 'suppliers';
  const persistedCursor =
    subCollectionName === 'products'
      ? getLastCatalogSync(sid) || getDeltaCursor(sid, 'products')
      : getDeltaCursor(sid, subCollectionName);
  const isFreshInStorage = isCollectionCacheFresh(sid, subCollectionName, maxAgeMs);

  // Serve directly from memory / localStorage / IndexedDB cache if quota-locked, hidden, offline, in error backoff, or fetched within TTL
  if (!canAttemptCloudRead({ bypassQuotaLock: options?.bypassQuotaLock, allowManual: options?.allowManual })) {
    return cachedLocal;
  }
  if (!options?.fullRebuild && !options?.forceRefresh && isCollectionInErrorBackoff(sid, subCollectionName)) {
    return cachedLocal;
  }
  if (
    subCollectionName === 'products' &&
    !options?.forceRefresh &&
    !options?.fullRebuild &&
    cachedLocal.length > 0
  ) {
    // Strictly serve cached products from IndexedDB/memory on app open (0 Firestore reads).
    setMemoryCachedCollection(sid, subCollectionName, cachedLocal);
    markLocalCachePresent(sid, subCollectionName);
    return cachedLocal;
  }
  if (
    !options?.forceRefresh &&
    !options?.fullRebuild &&
    ((isFreshInStorage &&
      (cachedLocal.length > 0 ||
        Boolean(persistedCursor) ||
        hasLocalCacheMarker(sid, subCollectionName))) ||
      (hasFetchedThisSession(sid, subCollectionName) &&
        (cachedLocal.length > 0 ||
          Boolean(persistedCursor) ||
          hasLocalCacheMarker(sid, subCollectionName))))
  ) {
    if (cachedLocal.length > 0) {
      setMemoryCachedCollection(sid, subCollectionName, cachedLocal);
    }
    return cachedLocal;
  }

  const flightKey = `${sid}::${subCollectionName}::${options?.fullRebuild ? 'full' : options?.forceRefresh ? 'force' : 'normal'}`;
  const existingFlight = inFlightCollectionFetchMap.get(flightKey);
  if (existingFlight) {
    return existingFlight as Promise<T[]>;
  }

  const runFetch = async (): Promise<T[]> => {
  // Incremental delta sync (`updatedAt > lastSyncAt`):
  // When local cache OR a persisted lastSyncAt cursor already exists, NEVER run a full-collection getDocs()
  // unless options.fullRebuild is explicitly requested!
  const hasExistingLocalCache =
    cachedLocal.length > 0 ||
    Boolean(persistedCursor) ||
    hasLocalCacheMarker(sid, subCollectionName);
  if (!options?.fullRebuild && hasExistingLocalCache) {
    const lastSyncIso =
      persistedCursor || computeMaxUpdatedAtIso(cachedLocal as any[]);

    // Never re-download an entire collection (products, customers, expenses, etc.)
    // when local IndexedDB cache already exists but somehow lacks a persisted cursor yet.
    if (!lastSyncIso) {
      const safeSeedIso = new Date(Date.now() - 2 * 60 * 1000).toISOString();
      if (subCollectionName === 'products') {
        recordLastCatalogSync(sid, safeSeedIso);
      }
      recordDeltaCursor(sid, subCollectionName, safeSeedIso);
      markFetchedThisSession(sid, subCollectionName);
      markLocalCachePresent(sid, subCollectionName);
      markCollectionSynced(sid, subCollectionName);
      if (cachedLocal.length > 0) {
        setMemoryCachedCollection(sid, subCollectionName, cachedLocal);
      }
      return cachedLocal;
    }

    if (lastSyncIso) {
      const deltaResult = await fetchCollectionDeltaSinceWithStatus<T>(
        subCollectionName,
        sid,
        lastSyncIso,
        DELTA_QUERY_SAFETY_LIMIT,
        options?.orderByField,
        { bypassBackoff: options?.forceRefresh }
      );
      if (!deltaResult.succeeded) {
        // Keep existing IDB/memory cache untouched on delta error; do not mark synced
        return cachedLocal;
      }
      const deltaItems = deltaResult.items;
      const rawMerged =
        deltaItems.length > 0 ? mergeUniqueById(cachedLocal, deltaItems) : cachedLocal;
      const mergedList =
        subCollectionName === 'products'
          ? (normalizeProductsList(rawMerged as any[]) as unknown as T[])
          : rawMerged;
      setMemoryCachedCollection(sid, subCollectionName, mergedList);
      markFetchedThisSession(sid, subCollectionName);
      markLocalCachePresent(sid, subCollectionName);
      markCollectionSynced(sid, subCollectionName);
      if (deltaItems.length > 0) {
        if (subCollectionName === 'products') {
          saveAllProductImagesToIndexedDB(mergedList as any[]).catch(() => {});
        }
        for (const scope of resolveLocalStorageScopesForCloud(sid)) {
          saveToIDB(resolveTenantStorageKey(localStorageKey, scope), mergedList).catch(() => {});
        }
      }
      return mergedList;
    }
  }

  // Only reach full-collection getDocs() on an explicit "Full Re-Sync" (fullRebuild: true)
  // OR on a brand-new empty device with no local cache and no lastSyncAt cursor.
  const isBoundedLogCollection =
    subCollectionName === 'transactions' ||
    subCollectionName === 'expenses' ||
    subCollectionName === 'cash_transactions' ||
    subCollectionName === 'alerts' ||
    subCollectionName === 'customers' ||
    subCollectionName === 'suppliers' ||
    subCollectionName === 'restock_records';
  const effectiveLimit = options?.fullRebuild
    ? subCollectionName === 'products'
      ? 1500
      : options?.limitCount ?? 500
    : isBoundedLogCollection
    ? Math.max(1, Math.min(options?.limitCount ?? DEFAULT_DELTA_FALLBACK_LIMIT, DEFAULT_DELTA_FALLBACK_LIMIT))
    : Math.max(1, Math.min(options?.limitCount ?? DEFAULT_DELTA_FALLBACK_LIMIT, subCollectionName === 'products' ? 250 : DEFAULT_DELTA_FALLBACK_LIMIT));
  let loaded: T[];
  try {
    loaded = await fetchCollectionWithFallback<T>(
      getScopedCollectionPath(subCollectionName, sid),
      operationLabel,
      {
        limitCount: effectiveLimit,
        orderByField: options?.orderByField,
        bypassQuotaLock: options?.bypassQuotaLock,
        forceRefresh: options?.forceRefresh || options?.fullRebuild,
      }
    );
  } catch (error) {
    if (isQuotaExceededError(error)) {
      if (cachedLocal.length > 0) return cachedLocal;
      const idbFallback = await loadCachedCollectionArray<T>(localStorageKey, sid);
      if (idbFallback.length > 0) return idbFallback;
      throw error;
    }
    if (cachedLocal.length > 0) return cachedLocal;
    const idbFallback = await loadCachedCollectionArray<T>(localStorageKey, sid);
    if (idbFallback.length > 0 || isContactsCollection || subCollectionName === 'products') {
      return idbFallback;
    }
    throw error;
  }
  const rawFinalList =
    isContactsCollection && loaded.length === 0 && cachedLocal.length > 0
      ? cachedLocal
      : !options?.fullRebuild && effectiveLimit && cachedLocal.length > 0
      ? mergeUniqueById(cachedLocal, loaded)
      : loaded;
  const finalList =
    subCollectionName === 'products'
      ? (normalizeProductsList(rawFinalList as any[]) as unknown as T[])
      : rawFinalList;

  markFetchedThisSession(sid, subCollectionName);
  setMemoryCachedCollection(sid, subCollectionName, finalList);
  markLocalCachePresent(sid, subCollectionName);
  markCollectionSynced(sid, subCollectionName);
  recordDeltaCursor(
    sid,
    subCollectionName,
    loaded.length > 0 ? (loaded as any[]) : new Date().toISOString()
  );
  if (subCollectionName === 'products' || isContactsCollection) {
    if (subCollectionName === 'products') {
      saveAllProductImagesToIndexedDB(finalList as any[]).catch(() => {});
    }
    if (finalList.length > 0 || (!isContactsCollection && cachedLocal.length === 0)) {
      for (const scope of resolveLocalStorageScopesForCloud(sid)) {
        saveToIDB(resolveTenantStorageKey(localStorageKey, scope), finalList).catch(() => {});
      }
    }
    if (subCollectionName === 'products') {
      recordLastCatalogSync(sid, finalList.length > 0 ? (finalList as any[]) : new Date().toISOString());
    }
  }
  return finalList;
  };

  const promise = runFetch().finally(() => {
    inFlightCollectionFetchMap.delete(flightKey);
  });
  inFlightCollectionFetchMap.set(flightKey, promise);
  return promise;
}

// 1-read server count check for stores/{storeId}/products so manual Sync Now can detect catalog drift without full scans
export async function fetchStoreProductsCountFromCloud(storeId?: string): Promise<number | null> {
  const sid = resolveCloudStoreId(storeId);
  if (!sid || isUnauthenticatedScope(sid) || isClientDemoScope(sid)) return null;
  if (!canAttemptCloudRead({ allowManual: true })) return null;
  const colRef = getScopedCollectionRef('products', sid);
  const path = getScopedCollectionPath('products', sid);
  try {
    const snap = await withFirestoreTimeout(
      getCountFromServer(colRef),
      'checking cloud product count',
      8000
    );
    const count = snap.data().count;
    recordDevFirestoreRead({
      collection: path,
      docsCount: 1,
      source: 'fetchStoreProductsCountFromCloud',
      mode: 'bounded',
    });
    return typeof count === 'number' && Number.isFinite(count) ? count : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return null;
  }
}

// Direct on-demand retrieval of products from Cloud Firestore (uses lastSyncAt incremental delta or 24-hour IndexedDB cache unless fullRebuild)
export async function fetchProductsFromCloud(
  storeId?: string,
  options?: CloudFetchOptions
): Promise<Product[]> {
  const loaded = await fetchCachedStoreCollection<Product>(
    'products',
    'retail_pos_products',
    'fetching products from Cloud Firestore',
    storeId,
    {
      ...options,
      maxAgeMs: options?.maxAgeMs ?? CATALOG_DELTA_CACHE_TTL_MS,
    }
  );
  return normalizeProductsList(loaded);
}

// Bulk upload initial or custom products to cloud in safe batches
export async function bulkUploadProductsToCloud(
  products: Product[],
  onProgress?: (uploadedCount: number, totalCount: number, batchIndex: number, totalBatches: number) => void,
  storeId?: string
): Promise<number> {
  return batchSaveProductsToCloud(products, onProgress, storeId);
}

function encodeFirestoreRestValue(value: any): any {
  if (value === null || value === undefined) {
    return { nullValue: null };
  }
  if (typeof value === 'boolean') {
    return { booleanValue: value };
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return { nullValue: null };
    if (Number.isInteger(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER) {
      return { integerValue: String(value) };
    }
    return { doubleValue: value };
  }
  if (typeof value === 'string') {
    return { stringValue: value };
  }
  if (value instanceof Date) {
    return { timestampValue: value.toISOString() };
  }
  if (value instanceof Timestamp || typeof value?.toDate === 'function') {
    try {
      return { timestampValue: value.toDate().toISOString() };
    } catch {
      return { timestampValue: new Date().toISOString() };
    }
  }
  if (value instanceof FieldValue || typeof value?._methodName === 'string') {
    return { timestampValue: new Date().toISOString() };
  }
  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value.filter((v) => v !== undefined).map((v) => encodeFirestoreRestValue(v)),
      },
    };
  }
  if (typeof value === 'object') {
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreRestValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

function escapeFirestoreFieldPath(fieldKey: string): string {
  return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(fieldKey)
    ? fieldKey
    : `\`${fieldKey.replace(/`/g, '\\`')}\``;
}

/**
 * Direct HTTPS REST fallback for Firestore batch commits (`documents:commit`).
 */
async function commitChunkViaRest<T extends { id: string }>(
  collectionPath: string,
  chunk: T[],
  sanitizeItem: (item: T) => any,
  operationLabel: string
): Promise<number> {
  if (!firebaseConfig.projectId || !firebaseConfig.apiKey) {
    throw new Error('Firebase project configuration is missing for cloud sync.');
  }

  const dbId = firebaseConfig.firestoreDatabaseId || MANAGED_FIRESTORE_DATABASE_ID;
  const endpointDbId = encodeURIComponent(dbId);
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${endpointDbId}/documents:commit?key=${encodeURIComponent(
    firebaseConfig.apiKey
  )}`;

  const writes = chunk
    .filter((item) => Boolean(item?.id))
    .map((item) => {
      const sanitized = sanitizeItem(item) || {};
      const fields: Record<string, any> = {};
      for (const [k, v] of Object.entries(sanitized)) {
        if (v !== undefined) {
          fields[k] = encodeFirestoreRestValue(v);
        }
      }
      const fieldPaths = Object.keys(fields).map(escapeFirestoreFieldPath);
      const docId = String(item.id).replace(/\//g, '_');
      return {
        update: {
          name: `projects/${firebaseConfig.projectId}/databases/${dbId}/documents/${collectionPath}/${docId}`,
          fields,
        },
        ...(fieldPaths.length > 0 ? { updateMask: { fieldPaths } } : {}),
      };
    });

  if (writes.length === 0) return 0;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (!auth.currentUser) {
    throw new Error('Firebase Auth session not active for Cloud REST write.');
  }
  let token = '';
  try {
    token = await auth.currentUser.getIdToken();
  } catch {
    try {
      token = await auth.currentUser.getIdToken(true);
    } catch {
      token = '';
    }
  }
  if (!token) {
    throw new Error('Firebase Auth ID token unavailable for Cloud REST write.');
  }
  headers['Authorization'] = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_FIRESTORE_WRITE_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ writes }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let errMsg = `Cloud REST sync failed (${response.status})`;
      try {
        const errJson = await response.json();
        if (errJson?.error?.message) {
          errMsg = errJson.error.message;
        }
      } catch {}
      throw new Error(errMsg);
    }

    return writes.length;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(
        `Cloud sync timed out after ${Math.round(DEFAULT_FIRESTORE_WRITE_TIMEOUT_MS / 1000)}s while ${operationLabel}. Your local data is safe; please check your connection and try again.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function deleteDocIdsViaRest(
  collectionPath: string,
  docIds: string[],
  operationLabel: string
): Promise<number> {
  if (!docIds || docIds.length === 0) return 0;
  if (!firebaseConfig.projectId || !firebaseConfig.apiKey) {
    throw new Error('Firebase project configuration is missing for cloud delete.');
  }

  const dbId = firebaseConfig.firestoreDatabaseId || MANAGED_FIRESTORE_DATABASE_ID;
  const endpointDbId = encodeURIComponent(dbId);
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${endpointDbId}/documents:commit?key=${encodeURIComponent(
    firebaseConfig.apiKey
  )}`;

  const writes = docIds
    .filter(Boolean)
    .map((id) => ({
      delete: `projects/${firebaseConfig.projectId}/databases/${dbId}/documents/${collectionPath}/${String(id).replace(/\//g, '_')}`,
    }));

  if (writes.length === 0) return 0;

  if (!auth.currentUser) {
    throw new Error('Firebase Auth session not active for Cloud REST delete.');
  }
  let token = '';
  try {
    token = await auth.currentUser.getIdToken();
  } catch {
    try {
      token = await auth.currentUser.getIdToken(true);
    } catch {
      token = '';
    }
  }
  if (!token) {
    throw new Error('Firebase Auth ID token unavailable for Cloud REST delete.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_FIRESTORE_WRITE_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ writes }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let errMsg = `Cloud REST delete failed (${response.status})`;
      try {
        const errJson = await response.json();
        if (errJson?.error?.message) errMsg = errJson.error.message;
      } catch {}
      throw new Error(errMsg);
    }

    return writes.length;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(`Cloud delete timed out while ${operationLabel}.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

interface RestWriteOperation {
  type: 'set' | 'delete';
  collectionPath: string;
  docId: string;
  data?: Record<string, any>;
  requireExists?: boolean;
}

async function commitDocOperationsViaRest(
  operations: RestWriteOperation[],
  operationLabel: string
): Promise<number> {
  if (!operations || operations.length === 0) return 0;
  if (!firebaseConfig.projectId || !firebaseConfig.apiKey) {
    throw new Error('Firebase project configuration is missing for cloud sync.');
  }
  if (!auth.currentUser) {
    throw new Error('Firebase Auth session not active for Cloud REST write.');
  }

  const dbId = firebaseConfig.firestoreDatabaseId || MANAGED_FIRESTORE_DATABASE_ID;
  const endpointDbId = encodeURIComponent(dbId);
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${endpointDbId}/documents:commit?key=${encodeURIComponent(
    firebaseConfig.apiKey
  )}`;

  const writes = operations
    .filter((op) => Boolean(op.collectionPath && op.docId))
    .map((op) => {
      const safeDocId = String(op.docId).replace(/\//g, '_');
      const fullName = `projects/${firebaseConfig.projectId}/databases/${dbId}/documents/${op.collectionPath}/${safeDocId}`;
      if (op.type === 'delete') {
        return { delete: fullName };
      }
      const fields: Record<string, any> = {};
      for (const [k, v] of Object.entries(op.data || {})) {
        if (v !== undefined) {
          // Encode `updatedAt` ISO strings as Firestore Timestamp so Timestamp-based
          // delta queries (`where('updatedAt', '>', cursorTs)`) always match REST writes.
          if (k === 'updatedAt' && typeof v === 'string') {
            const parsedMs = Date.parse(v);
            if (Number.isFinite(parsedMs)) {
              fields[k] = { timestampValue: new Date(parsedMs).toISOString() };
              continue;
            }
          }
          fields[k] = encodeFirestoreRestValue(v);
        }
      }
      const fieldPaths = Object.keys(fields).map(escapeFirestoreFieldPath);
      return {
        update: {
          name: fullName,
          fields,
        },
        ...(fieldPaths.length > 0 ? { updateMask: { fieldPaths } } : {}),
        ...(op.requireExists ? { currentDocument: { exists: true } } : {}),
      };
    });

  if (writes.length === 0) return 0;

  let token = '';
  try {
    token = await auth.currentUser.getIdToken();
  } catch {
    try {
      token = await auth.currentUser.getIdToken(true);
    } catch {
      token = '';
    }
  }
  if (!token) {
    throw new Error('Firebase Auth ID token unavailable for Cloud REST write.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_FIRESTORE_WRITE_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ writes }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let errMsg = `Cloud REST sync failed (${response.status})`;
      try {
        const errJson = await response.json();
        if (errJson?.error?.message) errMsg = errJson.error.message;
      } catch {}
      throw new Error(errMsg);
    }

    return writes.length;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(`Cloud sync timed out while ${operationLabel}.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function isTransportStallError(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes('timed out') ||
    msg.includes('could not reach') ||
    msg.includes('unavailable') ||
    msg.includes('deadline') ||
    msg.includes('network') ||
    msg.includes('target id already exists')
  );
}

const SYNCED_DOC_STAMPS_STORAGE_PREFIX = 'rofani_synced_doc_stamps_v1_';
const SYNCED_WORKER_STAMPS_STORAGE_PREFIX = 'rofani_synced_worker_stamps_v1_';
const SYNCED_WORKER_ROSTER_HASH_PREFIX = 'rofani_synced_worker_hash_v1_';
const MAX_PERSISTED_DOC_STAMPS_PER_STORE = 1500;

const hydratedDocStampsStores = new Set<string>();
const hydratedWorkerStampsStores = new Set<string>();
const sessionSyncedDocStamps = new Map<string, string>();
const sessionSyncedWorkerAccessStamps = new Map<string, string>();
const sessionSyncedWorkerRosterHash = new Map<string, string>();

function hydratePersistedDocStamps(storeId: string): void {
  if (!storeId || hydratedDocStampsStores.has(storeId)) return;
  hydratedDocStampsStores.add(storeId);
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const raw = window.localStorage.getItem(`${SYNCED_DOC_STAMPS_STORAGE_PREFIX}${storeId}`);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    const prefix = `${storeId}::`;
    Object.entries(parsed).forEach(([k, v]) => {
      if (typeof v === 'string' && v.trim()) {
        sessionSyncedDocStamps.set(`${prefix}${k}`, v.trim());
      }
    });
  } catch {}
}

function persistDocStampsForStore(storeId: string): void {
  if (!storeId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    const prefix = `${storeId}::`;
    const entries: Array<[string, string]> = [];
    sessionSyncedDocStamps.forEach((val, key) => {
      if (key.startsWith(prefix) && val) {
        entries.push([key.slice(prefix.length), val]);
      }
    });
    const trimmed =
      entries.length > MAX_PERSISTED_DOC_STAMPS_PER_STORE
        ? entries.slice(entries.length - MAX_PERSISTED_DOC_STAMPS_PER_STORE)
        : entries;
    const obj: Record<string, string> = {};
    for (const [k, v] of trimmed) {
      obj[k] = v;
    }
    window.localStorage.setItem(`${SYNCED_DOC_STAMPS_STORAGE_PREFIX}${storeId}`, JSON.stringify(obj));
  } catch {}
}

function recordSyncedDocStamps(
  storeId: string,
  subCollectionName: string,
  items: Array<{ id?: string; [key: string]: any }>,
  fallbackStamp?: string
): void {
  if (!storeId || !subCollectionName || !items || items.length === 0) return;
  hydratePersistedDocStamps(storeId);
  let changed = false;
  for (const item of items) {
    if (!item?.id) continue;
    const stamp = getRecordStamp(item) || fallbackStamp || '';
    if (!stamp) continue;
    const key = `${storeId}::${subCollectionName}::${item.id}`;
    if (sessionSyncedDocStamps.get(key) !== stamp) {
      sessionSyncedDocStamps.set(key, stamp);
      changed = true;
    }
  }
  if (changed) {
    persistDocStampsForStore(storeId);
  }
}

function hydratePersistedWorkerStamps(storeId: string): void {
  if (!storeId || hydratedWorkerStampsStores.has(storeId)) return;
  hydratedWorkerStampsStores.add(storeId);
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const raw = window.localStorage.getItem(`${SYNCED_WORKER_STAMPS_STORAGE_PREFIX}${storeId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const prefix = `${storeId}::`;
        Object.entries(parsed).forEach(([k, v]) => {
          if (typeof v === 'string' && v.trim()) {
            sessionSyncedWorkerAccessStamps.set(`${prefix}${k}`, v.trim());
          }
        });
      }
    }
    const savedHash = window.localStorage.getItem(`${SYNCED_WORKER_ROSTER_HASH_PREFIX}${storeId}`);
    if (savedHash && savedHash.trim()) {
      sessionSyncedWorkerRosterHash.set(storeId, savedHash.trim());
    }
  } catch {}
}

function persistWorkerStampsForStore(storeId: string): void {
  if (!storeId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    const prefix = `${storeId}::`;
    const obj: Record<string, string> = {};
    sessionSyncedWorkerAccessStamps.forEach((val, key) => {
      if (key.startsWith(prefix) && val) {
        obj[key.slice(prefix.length)] = val;
      }
    });
    window.localStorage.setItem(`${SYNCED_WORKER_STAMPS_STORAGE_PREFIX}${storeId}`, JSON.stringify(obj));
    const hash = sessionSyncedWorkerRosterHash.get(storeId);
    if (hash) {
      window.localStorage.setItem(`${SYNCED_WORKER_ROSTER_HASH_PREFIX}${storeId}`, hash);
    }
  } catch {}
}

/**
 * Filters a collection down to only records created/modified after the provided ISO cursor.
 * Defaults to NEVER returning all items on missing cursor or unstamped legacy records
 * so manual Push/Sync cannot trigger bulk re-writes. Pass explicit options only for first-time migration/restore.
 */
export function filterChangedRecordsSinceCursor<
  T extends { id: string; updatedAt?: string; editedAt?: string; createdAt?: string; date?: string }
>(
  items: T[],
  cursorIso?: string | null,
  options?: { includeAllWhenNoCursor?: boolean; includeUnstamped?: boolean }
): T[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const allowAllWhenNoCursor = Boolean(options?.includeAllWhenNoCursor);
  const allowUnstamped = Boolean(options?.includeUnstamped);
  if (!cursorIso || !cursorIso.trim()) return allowAllWhenNoCursor ? items : [];
  const cursorMs = Date.parse(cursorIso.trim());
  if (!Number.isFinite(cursorMs) || cursorMs <= 0) return allowAllWhenNoCursor ? items : [];
  return items.filter((item) => {
    const rawTs = item.updatedAt || item.editedAt || item.createdAt || item.date;
    if (!rawTs) return allowUnstamped;
    const itemMs = Date.parse(String(rawTs));
    if (!Number.isFinite(itemMs)) return allowUnstamped;
    return itemMs > cursorMs;
  });
}

function getRecordStamp(item: any): string {
  return String(item?.updatedAt || item?.editedAt || item?.syncedAt || '').trim();
}

/**
 * Generic chunked writeBatch helper scoped to `stores/{storeId}/{subCollectionName}`.
 * Deduplicates by document ID and skips rewriting docs whose exact updatedAt stamp was already synced
 * (persisted in localStorage across reloads and PWA updates).
 */
async function batchSaveCollectionToCloud<T extends { id: string }>(
  subCollectionName: string,
  items: T[],
  sanitizeItem: (item: T) => any,
  onProgress?: (uploadedCount: number, totalCount: number, batchIndex: number, totalBatches: number) => void,
  storeId?: string,
  options?: { allowManual?: boolean }
): Promise<number> {
  if (!options?.allowManual && isAutoSyncDisabled()) return 0;
  if (!items || items.length === 0) return 0;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error(`Device is offline. Cannot push ${subCollectionName} to Cloud Firestore right now.`);
  }

  const sid = resolveCloudStoreId(storeId);
  const scopedColPath = getScopedCollectionPath(subCollectionName, sid);
  hydratePersistedDocStamps(sid);

  // Deduplicate by doc ID (last item wins) and skip unchanged docs already synced
  const dedupedMap = new Map<string, T>();
  for (const rawItem of items) {
    if (!rawItem?.id) continue;
    dedupedMap.set(rawItem.id, rawItem);
  }
  const uniqueItems: T[] = [];
  dedupedMap.forEach((item, id) => {
    const stamp = getRecordStamp(item);
    const stampKey = `${sid}::${subCollectionName}::${id}`;
    if (stamp && sessionSyncedDocStamps.get(stampKey) === stamp) {
      return;
    }
    uniqueItems.push(item);
  });

  if (uniqueItems.length === 0) {
    return 0;
  }

  const CHUNK_SIZE = 150;
  const totalBatches = Math.ceil(uniqueItems.length / CHUNK_SIZE);
  let totalUploaded = 0;
  let lastError: unknown = null;
  let useRestFallback = false;
  const succeededItems: T[] = [];

  for (let i = 0; i < uniqueItems.length; i += CHUNK_SIZE) {
    const chunk = uniqueItems.slice(i, i + CHUNK_SIZE);
    const batchIndex = Math.floor(i / CHUNK_SIZE) + 1;
    const operationLabel = `uploading ${subCollectionName} batch ${batchIndex}/${totalBatches}`;

    if (useRestFallback) {
      try {
        const restCount = await commitChunkViaRest(scopedColPath, chunk, sanitizeItem, operationLabel);
        totalUploaded += restCount;
        succeededItems.push(...chunk);
      } catch (restErr) {
        handleFirestoreError(restErr, OperationType.WRITE, `${scopedColPath}/rest-batch-${batchIndex}`);
        const msg = restErr instanceof Error ? restErr.message : String(restErr);
        throw new Error(
          totalUploaded > 0
            ? `Synced ${totalUploaded}/${items.length} ${subCollectionName}, then stopped: ${msg}`
            : msg
        );
      }
      if (onProgress) {
        onProgress(totalUploaded, items.length, batchIndex, totalBatches);
      }
      continue;
    }

    try {
      const batch = writeBatch(db);
      for (const item of chunk) {
        if (!item?.id) continue;
        const docRef = getScopedDocRef(subCollectionName, item.id, sid);
        batch.set(docRef, { ...sanitizeItem(item), updatedAt: serverTimestamp() }, { merge: true });
      }
      await withFirestoreTimeout(
        batch.commit(),
        operationLabel,
        DEFAULT_FIRESTORE_BATCH_SDK_TIMEOUT_MS
      );
      totalUploaded += chunk.length;
      succeededItems.push(...chunk);
    } catch (batchErr) {
      lastError = batchErr;

      if (!isQuotaExceededError(batchErr) && isTransportStallError(batchErr) && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          console.warn(`[${scopedColPath} Batch ${batchIndex}/${totalBatches}] SDK batch stalled, switching to HTTPS REST commit fallback...`);
          const restCount = await commitChunkViaRest(scopedColPath, chunk, sanitizeItem, operationLabel);
          useRestFallback = true;
          totalUploaded += restCount;
          succeededItems.push(...chunk);
          if (onProgress) {
            onProgress(totalUploaded, items.length, batchIndex, totalBatches);
          }
          continue;
        } catch (restFallbackErr) {
          lastError = restFallbackErr;
          handleFirestoreError(restFallbackErr, OperationType.WRITE, `${scopedColPath}/batch-${batchIndex}`);
          const msg = restFallbackErr instanceof Error ? restFallbackErr.message : String(restFallbackErr);
          throw new Error(
            totalUploaded > 0
              ? `Synced ${totalUploaded}/${items.length} ${subCollectionName}, then stopped: ${msg}`
              : msg
          );
        }
      }

      if (isNonRetryableCloudError(batchErr)) {
        handleFirestoreError(batchErr, OperationType.WRITE, `${scopedColPath}/batch-${batchIndex}`);
        const msg = batchErr instanceof Error ? batchErr.message : String(batchErr);
        throw new Error(
          totalUploaded > 0
            ? `Synced ${totalUploaded}/${items.length} ${subCollectionName}, then stopped: ${msg}`
            : msg
        );
      }

      console.warn(`[${scopedColPath} Batch ${batchIndex}/${totalBatches}] writeBatch commit failed, attempting individual doc saves:`, batchErr);
      let chunkUploaded = 0;
      for (const item of chunk) {
        if (!item?.id) continue;
        try {
          const docRef = getScopedDocRef(subCollectionName, item.id, sid);
          await withFirestoreTimeout(
            setDoc(docRef, { ...sanitizeItem(item), updatedAt: serverTimestamp() }, { merge: true }),
            `saving ${scopedColPath}/${item.id}`,
            10000
          );
          totalUploaded += 1;
          chunkUploaded += 1;
          succeededItems.push(item);
        } catch (individualErr) {
          lastError = individualErr;
          if (isNonRetryableCloudError(individualErr)) {
            const msg = individualErr instanceof Error ? individualErr.message : String(individualErr);
            throw new Error(
              totalUploaded > 0
                ? `Synced ${totalUploaded}/${items.length} ${subCollectionName}, then stopped: ${msg}`
                : msg
            );
          }
          console.warn(`[${scopedColPath} ${item.id}] Individual cloud save skipped:`, individualErr);
        }
      }

      if (chunkUploaded === 0 && totalUploaded === 0 && lastError) {
        throw lastError;
      }
    }

    if (onProgress) {
      onProgress(totalUploaded, items.length, batchIndex, totalBatches);
    }
  }

  if (succeededItems.length > 0) {
    recordSyncedDocStamps(sid, subCollectionName, succeededItems, new Date().toISOString());
    const existingMem = storeCollectionMemoryCache.get(`${sid}::${subCollectionName}`);
    if (existingMem && Array.isArray(existingMem.data)) {
      storeCollectionMemoryCache.set(`${sid}::${subCollectionName}`, {
        data: mergeUniqueById(existingMem.data, succeededItems),
        fetchedAt: Date.now(),
      });
    }
    markLocalCachePresent(sid, subCollectionName);
    markCollectionSynced(sid, subCollectionName);
    recordDeltaCursor(sid, subCollectionName, succeededItems as any[]);
  }

  return totalUploaded;
}

export async function batchSaveProductsToCloud(
  products: Product[],
  onProgress?: (uploadedCount: number, totalCount: number, batchIndex: number, totalBatches: number) => void,
  storeId?: string
): Promise<number> {
  const count = await batchSaveCollectionToCloud('products', products, cleanProductForFirestore, onProgress, storeId);
  if (count > 0) {
    try {
      recordLastCatalogSync(resolveCloudStoreId(storeId), products);
    } catch {}
  }
  return count;
}

export async function batchSaveTransactionsToCloud(
  transactions: Transaction[],
  onProgress?: (uploadedCount: number, totalCount: number, batchIndex: number, totalBatches: number) => void,
  storeId?: string
): Promise<number> {
  const nowIso = new Date().toISOString();
  return batchSaveCollectionToCloud(
    'transactions',
    transactions,
    (tx) => cleanForFirestore({ ...tx, updatedAt: tx.updatedAt || tx.editedAt || nowIso }),
    onProgress,
    storeId
  );
}

export async function batchSaveCustomersToCloud(
  customers: Customer[],
  onProgress?: (uploadedCount: number, totalCount: number, batchIndex: number, totalBatches: number) => void,
  storeId?: string
): Promise<number> {
  const nowIso = new Date().toISOString();
  return batchSaveCollectionToCloud(
    'customers',
    customers,
    (c) => cleanForFirestore({ ...c, updatedAt: (c as any).updatedAt || nowIso }),
    onProgress,
    storeId
  );
}

export async function batchSaveSuppliersToCloud(
  suppliers: Supplier[],
  onProgress?: (uploadedCount: number, totalCount: number, batchIndex: number, totalBatches: number) => void,
  storeId?: string
): Promise<number> {
  const nowIso = new Date().toISOString();
  return batchSaveCollectionToCloud(
    'suppliers',
    suppliers,
    (s) => cleanForFirestore({ ...s, updatedAt: (s as any).updatedAt || nowIso }),
    onProgress,
    storeId
  );
}

export async function batchSaveExpensesToCloud(
  expenses: Expense[],
  onProgress?: (uploadedCount: number, totalCount: number, batchIndex: number, totalBatches: number) => void,
  storeId?: string
): Promise<number> {
  const nowIso = new Date().toISOString();
  return batchSaveCollectionToCloud(
    'expenses',
    expenses,
    (e) => cleanForFirestore({ ...e, updatedAt: e.updatedAt || nowIso }),
    onProgress,
    storeId
  );
}

// ---------------- TRANSACTIONS (SALES) LIVE SYNC ----------------

function normalizeFirestoreTimestampIso(v: any): string | undefined {
  if (!v) return undefined;
  if (typeof v === 'string') return v;
  if (typeof v?.toDate === 'function') {
    try {
      return v.toDate().toISOString();
    } catch {
      return undefined;
    }
  }
  if (typeof v?.seconds === 'number') {
    try {
      return new Date(v.seconds * 1000).toISOString();
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function hydrateSnapshotTransactionDoc(
  docId: string,
  raw: Record<string, any>,
  fallbackStoreId: string
): Transaction {
  const createdIso = normalizeFirestoreTimestampIso(raw.createdAt);
  const updatedIso = normalizeFirestoreTimestampIso(raw.updatedAt);
  const syncedIso = normalizeFirestoreTimestampIso(raw.syncedAt);
  const editedIso = normalizeFirestoreTimestampIso(raw.editedAt);
  const dateIso =
    (typeof raw.date === 'string' && raw.date.trim() ? raw.date : undefined) ||
    normalizeFirestoreTimestampIso(raw.date) ||
    createdIso ||
    updatedIso ||
    new Date().toISOString();
  const resolvedSeller = resolveSellerNameFromFields(raw, 'Store Account');
  return {
    ...raw,
    id: docId || raw.id,
    storeId: raw.storeId || fallbackStoreId,
    staffId: raw.staffId || raw.workerId || raw.cashierId || raw.salesRepId,
    staffName: raw.staffName || resolvedSeller,
    staffRole: raw.staffRole,
    workerId: raw.workerId || raw.staffId || raw.cashierId || raw.salesRepId,
    workerName: raw.workerName || raw.staffName || raw.cashierName || raw.salesRepName,
    soldBy: raw.soldBy || raw.staffName || raw.workerName || raw.salesRepName || raw.cashierName,
    date: dateIso,
    ...(createdIso ? { createdAt: createdIso } : {}),
    ...(updatedIso ? { updatedAt: updatedIso } : {}),
    ...(syncedIso ? { syncedAt: syncedIso } : {}),
    ...(editedIso ? { editedAt: editedIso } : {}),
  } as Transaction;
}

export async function commitSaleToCloudBatch(
  tx: Transaction,
  updatedProducts: Product[] = [],
  _updatedCustomer?: Customer,
  storeId?: string
): Promise<void> {
  // Strictly targeted atomic batch: 1 sale doc + minimal stockQuantity/updatedAt updates
  // ONLY for the specific sold items on this receipt (never the full product catalog).
  const sid = resolveCloudStoreId(storeId || tx.storeId);
  const nowIso = new Date().toISOString();
  const resolvedSeller = resolveSellerNameFromFields(tx, 'Owner');
  const stampedSaleDate =
    tx.saleDate && /^\d{4}-\d{2}-\d{2}$/.test(tx.saleDate.trim())
      ? tx.saleDate.trim()
      : getEatDateString(tx.date || tx.timestamp || nowIso);
  const stampedTx: Transaction = {
    ...tx,
    storeId: tx.storeId || sid,
    saleDate: stampedSaleDate,
    staffId: tx.staffId || tx.workerId || tx.cashierId || tx.salesRepId,
    staffName: tx.staffName || resolvedSeller,
    staffRole: tx.staffRole,
    workerId: tx.workerId || tx.staffId || tx.cashierId || tx.salesRepId,
    workerName: tx.workerName || tx.staffName || tx.cashierName || tx.salesRepName || resolvedSeller,
    soldBy: tx.soldBy || tx.staffName || tx.workerName || tx.salesRepName || tx.cashierName || resolvedSeller,
    createdAt: tx.createdAt || tx.date || nowIso,
    updatedAt: tx.updatedAt || tx.editedAt || nowIso,
    syncedAt: nowIso,
  };

  const soldProductsMap = new Map<string, Product>();
  if (Array.isArray(updatedProducts)) {
    for (const p of updatedProducts) {
      if (!p?.id || !Number.isFinite(Number(p.stockQuantity))) continue;
      if (soldProductsMap.size >= 100 && !soldProductsMap.has(p.id)) break;
      soldProductsMap.set(p.id, { ...p, updatedAt: p.updatedAt || nowIso });
    }
  }
  const soldProductsList = Array.from(soldProductsMap.values());

  const cleanedTx = cleanForFirestore(stampedTx);
  const parsedCreatedMs = Date.parse(stampedTx.createdAt || stampedTx.date || '');
  const createdTimestampValue = Number.isFinite(parsedCreatedMs)
    ? Timestamp.fromMillis(parsedCreatedMs)
    : serverTimestamp();
  const sdkTxPayload = {
    ...cleanedTx,
    saleDate: stampedSaleDate,
    createdAt: createdTimestampValue,
    updatedAt: serverTimestamp(),
    syncedAt: nowIso,
  };
  const path = `${getScopedCollectionPath('transactions', sid)}/${stampedTx.id}`;

  const syncLocalCaches = () => {
    upsertCachedCollectionItem(sid, 'transactions', stampedTx);
    recordSyncedDocStamps(sid, 'transactions', [stampedTx], nowIso);
    if (soldProductsList.length > 0) {
      for (const prod of soldProductsList) {
        upsertCachedCollectionItem(sid, 'products', prod);
      }
      recordSyncedDocStamps(sid, 'products', soldProductsList, nowIso);
    }
  };

  try {
    const txRef = getScopedDocRef('transactions', stampedTx.id, sid);
    const saleRef = getScopedDocRef('sales', stampedTx.id, sid);
    // Single atomic batch writes deterministic doc ID to both canonical `transactions`
    // (preserves Load More Old Sales (40) & history) and `stores/{sid}/sales/{saleId}`
    // (drives real-time Today-only listener on admin phone).
    const batch = writeBatch(db);
    batch.set(txRef, sdkTxPayload, { merge: true });
    batch.set(saleRef, sdkTxPayload, { merge: true });
    for (const prod of soldProductsList) {
      const prodRef = getScopedDocRef('products', prod.id, sid);
      batch.set(
        prodRef,
        {
          id: prod.id,
          stockQuantity: Number(prod.stockQuantity),
          ...(prod.storeId ? { storeId: prod.storeId } : { storeId: sid }),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    await withFirestoreTimeout(batch.commit(), 'committing sale and sold item stock updates');
    syncLocalCaches();
  } catch (error) {
    if (
      !isQuotaExceededError(error) &&
      isTransportStallError(error) &&
      (typeof navigator === 'undefined' || navigator.onLine) &&
      auth.currentUser
    ) {
      try {
        const restOps: RestWriteOperation[] = [
          {
            type: 'set',
            collectionPath: `stores/${sid}/transactions`,
            docId: stampedTx.id,
            data: cleanedTx,
          },
          {
            type: 'set',
            collectionPath: `stores/${sid}/sales`,
            docId: stampedTx.id,
            data: cleanedTx,
          },
          ...soldProductsList.map((prod) => ({
            type: 'set' as const,
            collectionPath: `stores/${sid}/products`,
            docId: prod.id,
            data: cleanForFirestore({
              id: prod.id,
              stockQuantity: Number(prod.stockQuantity),
              ...(prod.storeId ? { storeId: prod.storeId } : { storeId: sid }),
              updatedAt: prod.updatedAt || nowIso,
            }),
          })),
        ];
        await commitDocOperationsViaRest(restOps, 'committing sale');
        syncLocalCaches();
        return;
      } catch (restError) {
        handleFirestoreError(restError, OperationType.WRITE, path);
        throw restError;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export function getYesterdayAndTodayRangeIso(nowInput?: Date): {
  yesterdayStartIso: string;
  todayEndIso: string;
  yesterdayYmd: string;
  todayYmd: string;
} {
  const now = nowInput ? new Date(nowInput.getTime()) : new Date();
  const todayYmd = getEatDateString(now);
  const yesterdayYmd = getYesterdayEatDateString(now);
  const yBounds = getEatDayBoundsIso(yesterdayYmd);
  const tBounds = getEatDayBoundsIso(todayYmd);
  const yesterdayStartIso =
    yBounds?.startIso ||
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0).toISOString();
  const todayEndIso =
    tBounds?.endIso ||
    new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString();
  return {
    yesterdayStartIso,
    todayEndIso,
    yesterdayYmd,
    todayYmd,
  };
}

export async function fetchTodayAndYesterdaySalesFromCloud(
  storeId?: string,
  options?: {
    forceRefresh?: boolean;
    limitCount?: number;
    bypassQuotaLock?: boolean;
    allowManual?: boolean;
    workerId?: string;
  }
): Promise<Transaction[]> {
  const sid = resolveCloudStoreId(storeId);
  const { yesterdayStartIso, todayEndIso, yesterdayYmd, todayYmd } = getYesterdayAndTodayRangeIso();
  const channel = `today_yesterday_tx_${todayYmd}`;
  const cachedLocal = readCachedLocalArray<Transaction>('retail_pos_transactions', sid);
  const cleanWorkerId = (options?.workerId || '').trim();
  const filterByWorker = (items: Transaction[]) => {
    if (!cleanWorkerId) return items;
    return items.filter((tx) => {
      const txOwnerId = String(
        tx.workerId || tx.cashierId || tx.salesRepId || (tx as any).soldById || ''
      ).trim();
      return txOwnerId === cleanWorkerId;
    });
  };
  const filterLocal = (items: Transaction[]) =>
    filterByWorker(
      items.filter((tx) => {
        const txKey = getTransactionLocalDateKey(tx);
        if (txKey && /^\d{4}-\d{2}-\d{2}$/.test(txKey)) {
          return txKey >= yesterdayYmd && txKey <= todayYmd;
        }
        const ms = Date.parse(tx.date);
        return (
          Number.isFinite(ms) &&
          ms >= Date.parse(yesterdayStartIso) &&
          ms <= Date.parse(todayEndIso)
        );
      })
    ).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  if (!canAttemptCloudRead({ bypassQuotaLock: options?.bypassQuotaLock, allowManual: options?.allowManual })) {
    return filterLocal(cachedLocal);
  }
  if (
    !options?.forceRefresh &&
    (hasFetchedThisSession(sid, channel) ||
      isCollectionCacheFresh(sid, channel, TWO_HOURS_CACHE_TTL_MS))
  ) {
    return filterLocal(cachedLocal);
  }

  const colRef = getScopedCollectionRef('transactions', sid);
  const path = getScopedCollectionPath('transactions', sid);
  const boundedLimit = Math.max(10, Math.min(options?.limitCount ?? 60, 60));
  const q = query(
    colRef,
    where('date', '>=', yesterdayStartIso),
    where('date', '<=', todayEndIso),
    orderBy('date', 'desc'),
    limit(boundedLimit)
  );

  if (!options?.forceRefresh) {
    try {
      const cacheSnap = await getDocsFromCache(q);
      if (!cacheSnap.empty) {
        const cachedDocs: Transaction[] = [];
        cacheSnap.forEach((d) => {
          cachedDocs.push(hydrateSnapshotTransactionDoc(d.id, d.data() as any, sid));
        });
        recordDevFirestoreRead({
          collection: path,
          docsCount: cachedDocs.length,
          source: 'fetchTodayAndYesterdaySalesFromCloud:cache',
          mode: 'cache',
        });
        const normalized = normalizeTransactionsList(cachedDocs);
        normalized.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        markFetchedThisSession(sid, channel);
        return filterByWorker(normalized);
      }
    } catch {
      // Cache miss -> query server below
    }
  }

  try {
    const snap = await withFirestoreTimeout(getDocs(q), 'fetching today and yesterday sales', 10000);
    const fetched: Transaction[] = [];
    snap.forEach((d) => {
      fetched.push(hydrateSnapshotTransactionDoc(d.id, d.data() as any, sid));
    });
    recordDevFirestoreRead({
      collection: path,
      docsCount: fetched.length,
      source: 'fetchTodayAndYesterdaySalesFromCloud',
      mode: 'bounded',
    });
    const normalized = normalizeTransactionsList(fetched);
    normalized.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    markFirestoreConnectionVerified();
    markFetchedThisSession(sid, channel);
    markLocalCachePresent(sid, 'transactions');
    markCollectionSynced(sid, channel);
    return filterByWorker(normalized);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return normalizeTransactionsList(filterLocal(cachedLocal));
  }
}

const salesPageCursorMap = new Map<string, QueryDocumentSnapshot<DocumentData> | null>();
const inFlightSalesBackfillMap = new Map<string, Promise<SalesBackfillResult>>();

export interface SkippedMirrorSale {
  id: string;
  receiptNumber?: string;
  date?: string;
  total?: number;
  error: string;
  skippedAt: string;
}

export interface SalesBackfillProgress {
  phase: 'counting' | 'pulling' | 'mirroring' | 'done' | 'error';
  loaded: number;
  total: number;
  batchSize: number;
  message: string;
  skippedCount?: number;
  lastSkippedId?: string;
}

export interface SalesBackfillResult {
  syncedCount: number;
  totalCount: number;
  error: string | null;
  skipped?: boolean;
  skippedSales?: SkippedMirrorSale[];
}

const SALES_BACKFILL_FLAG_PREFIX = 'rofani_sales_backfill_v1_';
const SALES_MIRROR_FLAG_PREFIX = 'rofani_sales_mirror_v1_';

export function hasCompletedSalesBackfill(storeId?: string | null): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const key = `${SALES_BACKFILL_FLAG_PREFIX}${resolveCloudStoreId(storeId || undefined)}`;
    return Boolean(window.localStorage.getItem(key));
  } catch {
    return false;
  }
}

export function markSalesBackfillComplete(storeId: string | undefined, totalCount: number, syncedCount: number): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const key = `${SALES_BACKFILL_FLAG_PREFIX}${resolveCloudStoreId(storeId)}`;
    window.localStorage.setItem(
      key,
      JSON.stringify({ completedAt: new Date().toISOString(), totalCount, syncedCount })
    );
  } catch {}
}

export function hasCompletedSalesMirror(storeId?: string | null): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const key = `${SALES_MIRROR_FLAG_PREFIX}${resolveCloudStoreId(storeId || undefined)}`;
    return Boolean(window.localStorage.getItem(key));
  } catch {
    return false;
  }
}

export function markSalesMirrorComplete(storeId: string | undefined, count: number): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const key = `${SALES_MIRROR_FLAG_PREFIX}${resolveCloudStoreId(storeId)}`;
    window.localStorage.setItem(
      key,
      JSON.stringify({ completedAt: new Date().toISOString(), count })
    );
  } catch {}
}

export function resetSalesPageCursor(storeId?: string): void {
  const sid = resolveCloudStoreId(storeId);
  salesPageCursorMap.delete(sid);
}

/**
 * Fetches exact server count of `stores/{storeId}/sales` using Firestore aggregation (1 read unit).
 */
export async function getCloudSalesCount(storeId?: string): Promise<number | null> {
  const sid = resolveCloudStoreId(storeId);
  if (!canAttemptCloudRead({ allowManual: true })) return null;
  try {
    const colRef = getScopedCollectionRef('sales', sid);
    const snap = await withFirestoreTimeout(getCountFromServer(colRef), 'counting store sales', 8000);
    return Number(snap.data().count || 0);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, getScopedCollectionPath('sales', sid));
    return null;
  }
}

const SALES_MIRROR_CHECKPOINT_PREFIX = 'rofani_sales_mirror_checkpoint_v1_';
const SALES_MIRROR_SKIPPED_PREFIX = 'rofani_sales_mirror_skipped_v1_';

interface SalesMirrorCheckpoint {
  mirroredIds: string[];
  skippedIds?: string[];
  total: number;
  updatedAt: string;
}

export function loadSkippedMirrorSales(storeId?: string | null): SkippedMirrorSale[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const sid = resolveCloudStoreId(storeId || undefined);
    const raw = window.localStorage.getItem(`${SALES_MIRROR_SKIPPED_PREFIX}${sid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item: any) => item && typeof item.id === 'string' && item.id.trim().length > 0
    );
  } catch {
    return [];
  }
}

export function saveSkippedMirrorSales(
  storeId: string | undefined,
  items: SkippedMirrorSale[]
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const sid = resolveCloudStoreId(storeId);
    window.localStorage.setItem(
      `${SALES_MIRROR_SKIPPED_PREFIX}${sid}`,
      JSON.stringify(items)
    );
  } catch {}
}

export function clearSkippedMirrorSales(storeId?: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const sid = resolveCloudStoreId(storeId || undefined);
    window.localStorage.removeItem(`${SALES_MIRROR_SKIPPED_PREFIX}${sid}`);
  } catch {}
}

export function removeSkippedMirrorSale(storeId: string | undefined, saleId: string): SkippedMirrorSale[] {
  const next = loadSkippedMirrorSales(storeId).filter((s) => s.id !== saleId);
  saveSkippedMirrorSales(storeId, next);
  return next;
}

function loadSalesMirrorCheckpoint(storeId: string): SalesMirrorCheckpoint | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(`${SALES_MIRROR_CHECKPOINT_PREFIX}${storeId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.mirroredIds)) {
      return {
        mirroredIds: parsed.mirroredIds.filter((id: unknown) => typeof id === 'string' && id.length > 0),
        skippedIds: Array.isArray(parsed.skippedIds)
          ? parsed.skippedIds.filter((id: unknown) => typeof id === 'string' && id.length > 0)
          : [],
        total: Number(parsed.total || 0),
        updatedAt: String(parsed.updatedAt || ''),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveSalesMirrorCheckpoint(storeId: string, checkpoint: SalesMirrorCheckpoint): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      `${SALES_MIRROR_CHECKPOINT_PREFIX}${storeId}`,
      JSON.stringify(checkpoint)
    );
  } catch {}
}

function clearSalesMirrorCheckpoint(storeId: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(`${SALES_MIRROR_CHECKPOINT_PREFIX}${storeId}`);
  } catch {}
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function prepareMirrorSalePayload(tx: Transaction, sid: string, nowIso: string, stripImages = false) {
  const saleDate =
    tx.saleDate && /^\d{4}-\d{2}-\d{2}$/.test(tx.saleDate.trim())
      ? tx.saleDate.trim()
      : getEatDateString(tx.date || tx.timestamp || nowIso);
  const createdIso = tx.createdAt || tx.date || nowIso;
  const parsedCreatedMs = Date.parse(createdIso);
  const createdTs = Number.isFinite(parsedCreatedMs)
    ? Timestamp.fromMillis(parsedCreatedMs)
    : serverTimestamp();
  const baseTx: Transaction = stripImages
    ? ({
        ...tx,
        items: Array.isArray(tx.items)
          ? tx.items.map((it: any) => {
              if (!it || typeof it !== 'object') return it;
              const cleanedProd =
                it.product && typeof it.product === 'object'
                  ? {
                      ...it.product,
                      image: undefined,
                      imageUrl: undefined,
                      images: undefined,
                    }
                  : it.product;
              return {
                ...it,
                image: undefined,
                imageUrl: undefined,
                product: cleanedProd,
              };
            })
          : tx.items,
      } as Transaction)
    : tx;
  const stamped: Transaction = {
    ...baseTx,
    storeId: tx.storeId || sid,
    saleDate,
    workerId: tx.workerId || tx.staffId || tx.cashierId || tx.salesRepId,
    workerName: tx.workerName || tx.staffName || tx.cashierName || tx.salesRepName,
    createdAt: createdIso,
    updatedAt: tx.updatedAt || tx.editedAt || createdIso,
    syncedAt: nowIso,
  };
  return {
    tx,
    docId: tx.id,
    saleDate,
    createdTs,
    cleaned: cleanForFirestore(stripLargeBase64Media(stamped)),
  };
}

function buildSkippedMirrorEntry(tx: Transaction, err: any): SkippedMirrorSale {
  const errCode = String(err?.code || '').trim();
  const errMsg = String(err?.message || err || 'Unknown write error').trim();
  const combined = errCode && !errMsg.includes(errCode) ? `${errCode}: ${errMsg}` : errMsg;
  return {
    id: tx.id,
    receiptNumber: tx.receiptNumber,
    date: tx.date,
    total: Number(tx.grandTotal ?? tx.total ?? (tx as any).totalAmount ?? 0) || 0,
    error: combined.slice(0, 180),
    skippedAt: new Date().toISOString(),
  };
}

const MIRROR_BATCH_SIZE_DEFAULT = 20;
const MIRROR_TIMEOUT_MS = 60000;
const MIRROR_SINGLE_DOC_TIMEOUT_MS = 20000;
const MIRROR_INTER_BATCH_PAUSE_MS = 500;

const inFlightSalesMirrorMap = new Map<string, Promise<SalesBackfillResult>>();

/**
 * Retries uploading a single skipped sale directly to `stores/{storeId}/sales/{saleId}`.
 * When `stripImages` is true, omits inline product images from the cloud payload only.
 */
export async function retrySingleSkippedSaleToCloud(
  storeId: string | undefined,
  tx: Transaction,
  options?: { stripImages?: boolean }
): Promise<{ ok: boolean; error: string | null }> {
  const sid = resolveCloudStoreId(storeId || tx.storeId);
  if (!tx?.id) return { ok: false, error: 'Missing sale ID.' };
  if (!auth.currentUser || (typeof navigator !== 'undefined' && !navigator.onLine) || getIsQuotaExceeded()) {
    return { ok: false, error: 'Offline or quota-capped.' };
  }
  const nowIso = new Date().toISOString();
  const item = prepareMirrorSalePayload(tx, sid, nowIso, options?.stripImages === true);
  try {
    await withFirestoreTimeout(
      setDoc(
        getScopedDocRef('sales', item.docId, sid),
        {
          ...item.cleaned,
          saleDate: item.saleDate,
          createdAt: item.createdTs,
          updatedAt: serverTimestamp(),
          syncedAt: nowIso,
        },
        { merge: true }
      ),
      `retrying skipped sale ${item.docId}`,
      MIRROR_SINGLE_DOC_TIMEOUT_MS
    );
    removeSkippedMirrorSale(sid, item.docId);
    return { ok: true, error: null };
  } catch (err: any) {
    if (
      !isQuotaExceededError(err) &&
      isTransportStallError(err) &&
      (typeof navigator === 'undefined' || navigator.onLine) &&
      auth.currentUser
    ) {
      try {
        await commitDocOperationsViaRest(
          [
            {
              type: 'set',
              collectionPath: `stores/${sid}/sales`,
              docId: item.docId,
              data: item.cleaned,
            },
          ],
          `retrying skipped sale ${item.docId} (REST)`
        );
        removeSkippedMirrorSale(sid, item.docId);
        return { ok: true, error: null };
      } catch (restErr: any) {
        return {
          ok: false,
          error: String(restErr?.code || restErr?.message || 'Retry failed').slice(0, 180),
        };
      }
    }
    return {
      ok: false,
      error: String(err?.code || err?.message || 'Retry failed').slice(0, 180),
    };
  }
}

/**
 * Mirrors local historical sales into `stores/{storeId}/sales/{saleId}` in batches of 20
 * with a 60s commit timeout, 500ms pause between batches, single-flight lock, REST fallback
 * on transport stalls, and per-sale fault isolation: if a batch fails, each sale in that batch
 * is tried individually so any single bad sale is logged, skipped, and saved to the Skipped Sales
 * list while mirroring continues cleanly to the final receipt (never stuck at 180/225).
 */
export async function mirrorSalesToSalesCollection(
  storeId: string | undefined,
  sales: Transaction[],
  options?: {
    batchSize?: number;
    onProgress?: (progress: SalesBackfillProgress) => void;
    onSkippedSalesChange?: (skipped: SkippedMirrorSale[]) => void;
    force?: boolean;
  }
): Promise<SalesBackfillResult> {
  const sid = resolveCloudStoreId(storeId);
  const existing = inFlightSalesMirrorMap.get(sid);
  if (existing) return existing;

  const task = (async (): Promise<SalesBackfillResult> => {
    const validSales = (sales || []).filter((tx) => Boolean(tx?.id));
    if (validSales.length === 0) {
      return { syncedCount: 0, totalCount: 0, error: null, skipped: true, skippedSales: [] };
    }
    if (!auth.currentUser || (typeof navigator !== 'undefined' && !navigator.onLine) || getIsQuotaExceeded()) {
      return {
        syncedCount: 0,
        totalCount: validSales.length,
        error: 'Offline or quota-capped — mirror skipped.',
        skippedSales: loadSkippedMirrorSales(sid),
      };
    }

    // Only mirror when server has fewer docs than local unless forced
    if (!options?.force) {
      const cloudCount = await getCloudSalesCount(sid);
      if (cloudCount !== null && cloudCount >= validSales.length) {
        clearSalesMirrorCheckpoint(sid);
        markSalesMirrorComplete(sid, cloudCount);
        return {
          syncedCount: 0,
          totalCount: cloudCount,
          error: null,
          skipped: true,
          skippedSales: loadSkippedMirrorSales(sid),
        };
      }
    } else {
      clearSalesMirrorCheckpoint(sid);
      clearSkippedMirrorSales(sid);
    }

    // Deterministic ordering by id so batch boundaries stay stable across resumes
    const orderedSales = [...validSales].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const total = orderedSales.length;
    const batchSize = Math.max(5, Math.min(options?.batchSize ?? MIRROR_BATCH_SIZE_DEFAULT, 20));
    const nowIso = new Date().toISOString();

    // Resume from last successful checkpoint (skipping both already-mirrored AND previously skipped bad sales)
    const existingCheckpoint = options?.force ? null : loadSalesMirrorCheckpoint(sid);
    const mirroredIdSet = new Set<string>(existingCheckpoint?.mirroredIds || []);
    const skippedIdSet = new Set<string>(existingCheckpoint?.skippedIds || []);
    const skippedSalesMap = new Map<string, SkippedMirrorSale>();
    if (!options?.force) {
      for (const s of loadSkippedMirrorSales(sid)) {
        skippedSalesMap.set(s.id, s);
        skippedIdSet.add(s.id);
      }
    }

    const pendingSales = orderedSales.filter(
      (tx) => !mirroredIdSet.has(tx.id) && !skippedIdSet.has(tx.id)
    );
    let mirrored = mirroredIdSet.size;
    let processed = Math.min(total, total - pendingSales.length);

    if (processed > 0 && pendingSales.length > 0) {
      options?.onProgress?.({
        phase: 'mirroring',
        loaded: processed,
        total,
        batchSize,
        skippedCount: skippedSalesMap.size,
        message: `Mirroring ${processed}/${total} (resuming)...`,
      });
    }

    const commitSingleItem = async (item: ReturnType<typeof prepareMirrorSalePayload>) => {
      try {
        await withFirestoreTimeout(
          setDoc(
            getScopedDocRef('sales', item.docId, sid),
            {
              ...item.cleaned,
              saleDate: item.saleDate,
              createdAt: item.createdTs,
              updatedAt: serverTimestamp(),
              syncedAt: nowIso,
            },
            { merge: true }
          ),
          `mirroring single sale ${item.docId}`,
          MIRROR_SINGLE_DOC_TIMEOUT_MS
        );
      } catch (singleErr: any) {
        if (
          !isQuotaExceededError(singleErr) &&
          isTransportStallError(singleErr) &&
          (typeof navigator === 'undefined' || navigator.onLine) &&
          auth.currentUser
        ) {
          await commitDocOperationsViaRest(
            [
              {
                type: 'set',
                collectionPath: `stores/${sid}/sales`,
                docId: item.docId,
                data: item.cleaned,
              },
            ],
            `mirroring single sale ${item.docId} (REST)`
          );
          return;
        }
        throw singleErr;
      }
    };

    try {
      for (let i = 0; i < pendingSales.length; i += batchSize) {
        const chunk = pendingSales.slice(i, i + batchSize);
        const batchStartLabel = processed + 1;
        const batchEndLabel = Math.min(processed + chunk.length, total);
        const preparedDocs = chunk.map((tx) => prepareMirrorSalePayload(tx, sid, nowIso));

        let batchSucceeded = false;
        let batchFatalError: any = null;

        // 1) Try committing the 20-doc batch once (with REST fallback on transport stall).
        //    Do NOT retry the same failing batch forever — if it fails, isolate individual sales.
        try {
          const batch = writeBatch(db);
          for (const item of preparedDocs) {
            batch.set(
              getScopedDocRef('sales', item.docId, sid),
              {
                ...item.cleaned,
                saleDate: item.saleDate,
                createdAt: item.createdTs,
                updatedAt: serverTimestamp(),
                syncedAt: nowIso,
              },
              { merge: true }
            );
          }

          await withFirestoreTimeout(
            batch.commit(),
            `mirroring sales batch ${batchStartLabel}-${batchEndLabel}`,
            MIRROR_TIMEOUT_MS
          );
          batchSucceeded = true;
        } catch (err: any) {
          const errCode = String(err?.code || '');
          const errMsg = String(err?.message || '');
          const isAuthOrQuotaStop =
            isQuotaExceededError(err) ||
            /permission-denied|unauthenticated/i.test(`${errCode} ${errMsg}`);

          if (isAuthOrQuotaStop) {
            batchFatalError = err;
          } else if (
            isTransportStallError(err) &&
            (typeof navigator === 'undefined' || navigator.onLine) &&
            auth.currentUser
          ) {
            try {
              const restOps: RestWriteOperation[] = preparedDocs.map((item) => ({
                type: 'set',
                collectionPath: `stores/${sid}/sales`,
                docId: item.docId,
                data: item.cleaned,
              }));
              await commitDocOperationsViaRest(
                restOps,
                `mirroring sales batch ${batchStartLabel}-${batchEndLabel} (REST)`
              );
              batchSucceeded = true;
            } catch (restErr: any) {
              console.warn(
                `[mirrorSales] Batch ${batchStartLabel}-${batchEndLabel} failed (SDK + REST); isolating individual sales.`,
                restErr
              );
            }
          } else {
            console.warn(
              `[mirrorSales] Batch ${batchStartLabel}-${batchEndLabel} failed; isolating individual sales.`,
              err
            );
          }
        }

        if (batchFatalError) {
          throw batchFatalError;
        }

        if (batchSucceeded) {
          for (const item of preparedDocs) {
            mirroredIdSet.add(item.docId);
          }
          mirrored = mirroredIdSet.size;
          processed = Math.min(total, processed + preparedDocs.length);
          saveSalesMirrorCheckpoint(sid, {
            mirroredIds: Array.from(mirroredIdSet),
            skippedIds: Array.from(skippedIdSet),
            total,
            updatedAt: new Date().toISOString(),
          });
          options?.onProgress?.({
            phase: 'mirroring',
            loaded: processed,
            total,
            batchSize,
            skippedCount: skippedSalesMap.size,
            message:
              skippedSalesMap.size > 0
                ? `Mirroring ${processed}/${total} (${skippedSalesMap.size} skipped)...`
                : `Mirroring ${processed}/${total}...`,
          });
        } else {
          // 2) Batch failed — save valid sales individually, log & skip any single bad sale, and keep going.
          for (const item of preparedDocs) {
            try {
              await commitSingleItem(item);
              mirroredIdSet.add(item.docId);
              mirrored = mirroredIdSet.size;
              processed = Math.min(total, processed + 1);
            } catch (singleErr: any) {
              const sCode = String(singleErr?.code || '');
              const sMsg = String(singleErr?.message || '');
              if (
                isQuotaExceededError(singleErr) ||
                /permission-denied|unauthenticated/i.test(`${sCode} ${sMsg}`)
              ) {
                throw singleErr;
              }
              const entry = buildSkippedMirrorEntry(item.tx, singleErr);
              console.warn(`[mirrorSales] Skipped bad sale (ID: ${entry.id}) — ${entry.error}`);
              skippedIdSet.add(entry.id);
              skippedSalesMap.set(entry.id, entry);
              const nextSkippedList = Array.from(skippedSalesMap.values());
              saveSkippedMirrorSales(sid, nextSkippedList);
              options?.onSkippedSalesChange?.(nextSkippedList);
              processed = Math.min(total, processed + 1);
              options?.onProgress?.({
                phase: 'mirroring',
                loaded: processed,
                total,
                batchSize,
                skippedCount: nextSkippedList.length,
                lastSkippedId: entry.id,
                message: `Skipped ${nextSkippedList.length} bad sale${nextSkippedList.length === 1 ? '' : 's'} (ID: ${entry.id}) • ${processed}/${total}`,
              });
            }
            saveSalesMirrorCheckpoint(sid, {
              mirroredIds: Array.from(mirroredIdSet),
              skippedIds: Array.from(skippedIdSet),
              total,
              updatedAt: new Date().toISOString(),
            });
          }
        }

        if (i + batchSize < pendingSales.length) {
          await sleepMs(MIRROR_INTER_BATCH_PAUSE_MS);
        }
      }

      const finalSkipped = Array.from(skippedSalesMap.values());
      clearSalesMirrorCheckpoint(sid);
      markSalesMirrorComplete(sid, mirrored);
      saveSkippedMirrorSales(sid, finalSkipped);
      options?.onSkippedSalesChange?.(finalSkipped);
      options?.onProgress?.({
        phase: 'done',
        loaded: processed,
        total,
        batchSize,
        skippedCount: finalSkipped.length,
        lastSkippedId: finalSkipped[finalSkipped.length - 1]?.id,
        message:
          finalSkipped.length > 0
            ? `Mirrored ${mirrored}/${total} • Skipped ${finalSkipped.length} bad sale${finalSkipped.length === 1 ? '' : 's'} (ID: ${finalSkipped[finalSkipped.length - 1].id})`
            : `Mirrored ${mirrored}/${total} sales to cloud.`,
      });
      return {
        syncedCount: mirrored,
        totalCount: total,
        error: null,
        skippedSales: finalSkipped,
      };
    } catch (error: any) {
      const path = getScopedCollectionPath('sales', sid);
      handleFirestoreError(error, OperationType.WRITE, path);
      const msg = String(error?.code || error?.message || 'Mirror failed').slice(0, 140);
      const finalSkipped = Array.from(skippedSalesMap.values());
      options?.onProgress?.({
        phase: 'error',
        loaded: processed,
        total,
        batchSize,
        skippedCount: finalSkipped.length,
        message: `Mirror paused at ${processed}/${total} (will resume): ${msg}`,
      });
      return {
        syncedCount: mirrored,
        totalCount: total,
        error: msg,
        skippedSales: finalSkipped,
      };
    }
  })().finally(() => {
    inFlightSalesMirrorMap.delete(sid);
  });

  inFlightSalesMirrorMap.set(sid, task);
  return task;
}

/**
 * Fetches the next page of 40 older sales directly from Firestore `stores/{storeId}/sales`
 * using `orderBy('createdAt', 'desc'), limit(40)` and a Firestore DocumentSnapshot cursor (`startAfter`).
 * Never reads from IndexedDB.
 */
export async function fetchOlderSalesPageFromCloud(
  storeId: string | undefined,
  options: {
    beforeDateIso?: string;
    resetCursor?: boolean;
    limitCount?: number;
    workerId?: string;
    allowManual?: boolean;
    bypassQuotaLock?: boolean;
  }
): Promise<{
  items: Transaction[];
  hasMore: boolean;
  oldestDate: string | null;
  error?: string | null;
}> {
  const sid = resolveCloudStoreId(storeId);
  if (!canAttemptCloudRead({ allowManual: options.allowManual ?? true, bypassQuotaLock: options.bypassQuotaLock })) {
    return {
      items: [],
      hasMore: true,
      oldestDate: options.beforeDateIso || null,
      error: 'Cloud read paused (offline or quota-capped).',
    };
  }
  const pageSize = Math.max(10, Math.min(options.limitCount ?? 40, 40));
  const cleanWorkerId = (options.workerId || '').trim();
  const colRef = getScopedCollectionRef('sales', sid);
  const path = getScopedCollectionPath('sales', sid);

  if (options.resetCursor) {
    salesPageCursorMap.delete(sid);
  }
  const cursor = salesPageCursorMap.get(sid) || null;

  try {
    const q = cursor
      ? query(colRef, orderBy('createdAt', 'desc'), startAfter(cursor), limit(pageSize))
      : query(colRef, orderBy('createdAt', 'desc'), limit(pageSize));
    const snap = await withFirestoreTimeout(getDocs(q), 'loading older sales page from Firestore', 12000);
    const rawDocs: Transaction[] = [];
    snap.forEach((d) => {
      rawDocs.push(hydrateSnapshotTransactionDoc(d.id, d.data() as any, sid));
    });
    if (snap.docs.length > 0) {
      salesPageCursorMap.set(sid, snap.docs[snap.docs.length - 1]);
    }
    recordDevFirestoreRead({
      collection: path,
      docsCount: rawDocs.length,
      source: 'fetchOlderSalesPageFromCloud',
      mode: 'bounded',
    });
    const normalized = normalizeTransactionsList(rawDocs).sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
    const filtered = cleanWorkerId
      ? normalized.filter((tx) => {
          const txOwnerId = String(
            tx.workerId || tx.cashierId || tx.salesRepId || (tx as any).soldById || ''
          ).trim();
          return txOwnerId === cleanWorkerId;
        })
      : normalized;
    const oldestDoc = normalized.length > 0 ? normalized[normalized.length - 1] : null;
    markFirestoreConnectionVerified();
    return {
      items: filtered,
      hasMore: snap.docs.length >= pageSize,
      oldestDate: oldestDoc?.date || null,
      error: null,
    };
  } catch (error: any) {
    handleFirestoreError(error, OperationType.LIST, path);
    return {
      items: [],
      hasMore: false,
      oldestDate: null,
      error: String(error?.code || error?.message || 'Unable to load older sales').slice(0, 140),
    };
  }
}

/**
 * First-login / on-demand full sales backfill from Firestore `stores/{storeId}/sales`
 * in paginated batches of 40 using `orderBy('createdAt', 'desc'), startAfter(cursor), limit(40)`.
 * Reports progress like "Syncing old sales... 40/224".
 * Single-flight protected per storeId so duplicate concurrent backfills cannot run.
 */
export async function backfillAllSalesFromCloud(
  storeId: string | undefined,
  options?: {
    batchSize?: number;
    onProgress?: (progress: SalesBackfillProgress) => void;
    onBatch?: (batchItems: Transaction[], progress: SalesBackfillProgress) => Promise<void> | void;
    allowManual?: boolean;
  }
): Promise<SalesBackfillResult> {
  const sid = resolveCloudStoreId(storeId);
  const existing = inFlightSalesBackfillMap.get(sid);
  if (existing) return existing;

  const task = (async (): Promise<SalesBackfillResult> => {
    if (!canAttemptCloudRead({ allowManual: options?.allowManual ?? true })) {
      return {
        syncedCount: 0,
        totalCount: 0,
        error: 'Cloud read paused (offline or quota-capped).',
      };
    }

    const batchSize = Math.max(10, Math.min(options?.batchSize ?? 40, 40));
    const colRef = getScopedCollectionRef('sales', sid);
    const path = getScopedCollectionPath('sales', sid);
    let totalCount = 0;
    let loadedCount = 0;

    try {
      options?.onProgress?.({
        phase: 'counting',
        loaded: 0,
        total: 0,
        batchSize,
        message: 'Checking cloud sales count...',
      });

      const countSnap = await withFirestoreTimeout(
        getCountFromServer(colRef),
        'counting store sales for backfill',
        8000
      );
      totalCount = Number(countSnap.data().count || 0);

      if (totalCount === 0) {
        markSalesBackfillComplete(sid, 0, 0);
        options?.onProgress?.({
          phase: 'done',
          loaded: 0,
          total: 0,
          batchSize,
          message: 'No cloud sales found yet.',
        });
        return { syncedCount: 0, totalCount: 0, error: null };
      }

      let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
      let page = 0;
      const maxPages = 50; // Safety ceiling: up to 2,000 sales per backfill run

      while (page < maxPages) {
        const q = cursor
          ? query(colRef, orderBy('createdAt', 'desc'), startAfter(cursor), limit(batchSize))
          : query(colRef, orderBy('createdAt', 'desc'), limit(batchSize));

        const snap = await withFirestoreTimeout(
          getDocs(q),
          `backfilling sales batch ${page + 1}`,
          12000
        );
        if (snap.empty) break;

        const batchItems: Transaction[] = [];
        snap.forEach((d) => {
          batchItems.push(hydrateSnapshotTransactionDoc(d.id, d.data() as any, sid));
        });
        cursor = snap.docs[snap.docs.length - 1];
        salesPageCursorMap.set(sid, cursor);
        loadedCount += batchItems.length;
        const effectiveTotal = Math.max(totalCount, loadedCount);

        recordDevFirestoreRead({
          collection: path,
          docsCount: batchItems.length,
          source: 'backfillAllSalesFromCloud',
          mode: 'bounded',
        });

        const progress: SalesBackfillProgress = {
          phase: 'pulling',
          loaded: loadedCount,
          total: effectiveTotal,
          batchSize,
          message: `Syncing old sales... ${loadedCount}/${effectiveTotal}`,
        };
        options?.onProgress?.(progress);
        if (options?.onBatch) {
          await options.onBatch(normalizeTransactionsList(batchItems), progress);
        }

        if (snap.docs.length < batchSize) break;
        page += 1;
      }

      markFirestoreConnectionVerified();
      markSalesBackfillComplete(sid, Math.max(totalCount, loadedCount), loadedCount);
      options?.onProgress?.({
        phase: 'done',
        loaded: loadedCount,
        total: Math.max(totalCount, loadedCount),
        batchSize,
        message: `Synced ${loadedCount}/${Math.max(totalCount, loadedCount)} sales.`,
      });
      return {
        syncedCount: loadedCount,
        totalCount: Math.max(totalCount, loadedCount),
        error: null,
      };
    } catch (error: any) {
      handleFirestoreError(error, OperationType.LIST, path);
      const errMsg = String(error?.code || error?.message || 'Sales backfill failed').slice(0, 140);
      options?.onProgress?.({
        phase: 'error',
        loaded: loadedCount,
        total: totalCount,
        batchSize,
        message: `Syncing old sales stopped (${loadedCount}/${totalCount}): ${errMsg}`,
      });
      return {
        syncedCount: loadedCount,
        totalCount,
        error: errMsg,
      };
    }
  })().finally(() => {
    inFlightSalesBackfillMap.delete(sid);
  });

  inFlightSalesBackfillMap.set(sid, task);
  return task;
}

export async function fetchTransactionsFromCloud(
  storeId?: string,
  options?: CloudFetchOptions
): Promise<Transaction[]> {
  const sid = resolveCloudStoreId(storeId);
  const cachedLocal = readCachedLocalArray<Transaction>('retail_pos_transactions', sid);
  const effectiveLimit = options?.fullHistory ? undefined : (options?.limitCount ?? DEFAULT_TRANSACTIONS_FETCH_LIMIT);
  // On normal app-open/cold loads, only fetch Today + Yesterday instead of scanning full sales history.
  const loaded =
    !options?.fullRebuild && !options?.fullHistory
      ? await fetchTodayAndYesterdaySalesFromCloud(sid, {
          forceRefresh: options?.forceRefresh,
          limitCount: Math.min(effectiveLimit ?? 60, 60),
          bypassQuotaLock: options?.bypassQuotaLock,
          allowManual: options?.allowManual,
        })
      : await fetchCachedStoreCollection<Transaction>(
          'transactions',
          'retail_pos_transactions',
          'fetching sales transactions from Cloud Firestore',
          sid,
          {
            ...options,
            orderByField: 'date',
            limitCount: effectiveLimit,
          }
        );

  let salesSubcolLoaded: Transaction[] = [];
  // Only query the legacy `sales` subcollection during an explicit Full Re-Sync to avoid doubling reads
  if (options?.fullRebuild && !hasFetchedThisSession(sid, 'sales_subcol_fallback')) {
    salesSubcolLoaded = await fetchCollectionWithFallback<Transaction>(
      getScopedCollectionPath('sales', sid),
      'fetching sales stream from Cloud Firestore',
      {
        limitCount: Math.min(effectiveLimit ?? DEFAULT_DELTA_FALLBACK_LIMIT, 50),
        orderByField: 'date',
        bypassQuotaLock: options?.bypassQuotaLock,
        forceRefresh: options?.fullRebuild || options?.forceRefresh,
      }
    )
      .then((docs) => {
        markFetchedThisSession(sid, 'sales_subcol_fallback');
        return docs.map((d) => hydrateSnapshotTransactionDoc(d.id, d as any, sid));
      })
      .catch(() => [] as Transaction[]);
  }

  const hydratedLoaded = (loaded || []).map((d) =>
    d && typeof d === 'object' ? hydrateSnapshotTransactionDoc(d.id, d as any, sid) : d
  );

  // Merge cachedLocal + transactions + sales subcollection cleanly by id
  const map = new Map<string, Transaction>();
  if (!options?.fullHistory && cachedLocal.length > 0 && loaded !== cachedLocal) {
    normalizeTransactionsList(cachedLocal).forEach((tx) => {
      if (tx?.id) map.set(tx.id, tx);
    });
  }
  normalizeTransactionsList(hydratedLoaded).forEach((tx) => {
    if (tx?.id) map.set(tx.id, tx);
  });
  normalizeTransactionsList(salesSubcolLoaded).forEach((tx) => {
    if (tx?.id) {
      const existing = map.get(tx.id);
      if (!existing) {
        map.set(tx.id, tx);
      } else {
        const existingMs = Date.parse(existing.updatedAt || existing.syncedAt || existing.date || '') || 0;
        const incomingMs = Date.parse(tx.updatedAt || tx.syncedAt || tx.date || '') || 0;
        if (incomingMs >= existingMs) {
          map.set(tx.id, tx);
        }
      }
    }
  });

  const combined = Array.from(map.values());
  combined.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return combined;
}

export function subscribeToTransactions(
  onUpdate: (transactions: Transaction[]) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  return subscribeOneShotCollection<Transaction>({
    storeId,
    subCollectionName: 'transactions',
    localStorageKey: 'retail_pos_transactions',
    operationLabel: 'fetching recent sales from Cloud Firestore',
    limitCount: LIVE_TRANSACTIONS_QUERY_LIMIT,
    orderByField: 'date',
    sortLoaded: (items) =>
      [...items].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    onUpdate,
    onError,
  });
}

/**
 * Real-time Today-only listener on `stores/{storeId}/sales` (single-field EAT `saleDate == todayYmd`,
 * capped at `limit(50)`, zero historical reads, zero composite index required).
 * Shares ONE Firestore `onSnapshot` per store/day via `sharedListenerHub` so newly recorded worker
 * sales appear immediately on the admin phone's Sale Report Today without manual refresh.
 */
export function subscribeToLiveTodaySales(
  storeId: string | undefined,
  onUpdate: (todaySales: Transaction[]) => void,
  onError?: (err: any) => void
): () => void {
  let sid = '';
  try {
    sid = resolveCloudStoreId(storeId);
  } catch {
    return () => {};
  }
  if (!canAttemptCloudRead()) {
    return () => {};
  }

  const todayEatYmd = getEatDateString();
  const hubKey = `live_today_sales::${sid}::${todayEatYmd}`;
  const path = getScopedCollectionPath('sales', sid);

  let entry = sharedListenerHub.get(hubKey) as SharedListenerEntry<Transaction[]> | undefined;
  if (!entry) {
    const colRef = getScopedCollectionRef('sales', sid);
    const q = query(colRef, where('saleDate', '==', todayEatYmd), limit(50));

    const newEntry: SharedListenerEntry<Transaction[]> = {
      unsubscribeFirestore: () => {},
      listeners: new Set(),
      errorListeners: new Set(),
      hasLastValue: false,
      lastValue: undefined,
    };

    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs: Transaction[] = [];
        snap.forEach((d) => {
          docs.push(hydrateSnapshotTransactionDoc(d.id, d.data() as any, sid));
        });
        recordDevFirestoreRead({
          collection: path,
          docsCount: docs.length,
          source: 'subscribeToLiveTodaySales:onSnapshot',
          mode: 'delta',
        });
        const normalized = normalizeTransactionsList(docs);
        normalized.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        markFirestoreConnectionVerified();
        newEntry.hasLastValue = true;
        newEntry.lastValue = normalized;
        newEntry.listeners.forEach((cb) => {
          try {
            cb(normalized);
          } catch {}
        });
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
        if (isQuotaExceededError(err)) {
          markQuotaExceeded();
          tearDownAllCloudListeners();
        }
        newEntry.errorListeners.forEach((ecb) => {
          try {
            ecb(err);
          } catch {}
        });
      }
    );

    newEntry.unsubscribeFirestore = unsub;
    sharedListenerHub.set(hubKey, newEntry);
    entry = newEntry;
  }

  entry.listeners.add(onUpdate);
  if (onError) entry.errorListeners.add(onError);
  if (entry.hasLastValue && entry.lastValue && entry.lastValue.length > 0) {
    try {
      onUpdate(entry.lastValue);
    } catch {}
  }

  return () => {
    const current = sharedListenerHub.get(hubKey);
    if (!current) return;
    current.listeners.delete(onUpdate);
    if (onError) current.errorListeners.delete(onError);
    if (current.listeners.size === 0) {
      try {
        current.unsubscribeFirestore();
      } catch {}
      sharedListenerHub.delete(hubKey);
    }
  };
}

export async function fetchTransactionsByDateRangeFromCloud(
  storeId: string | undefined,
  startIso: string,
  endIso: string,
  options?: {
    forceRefresh?: boolean;
    limitCount?: number;
    bypassQuotaLock?: boolean;
    workerId?: string;
    allowManual?: boolean;
    onError?: (error: unknown) => void;
  }
): Promise<Transaction[]> {
  const sid = resolveCloudStoreId(storeId);
  const startDay = startIso.slice(0, 10);
  const endDay = endIso.slice(0, 10);
  const cleanWorkerId = (options?.workerId || '').trim();
  const workerScope = cleanWorkerId || '*';
  const rangeChannel = `range_tx_${startDay}_${endDay}`;
  const cachedLocal = readCachedLocalArray<Transaction>('retail_pos_transactions', sid);
  const eatStartBounds = getEatDayBoundsIso(startDay);
  const eatEndBounds = getEatDayBoundsIso(endDay);
  const parsedStartLocal = parseLocalYmd(startIso);
  const parsedEndLocal = parseLocalYmd(endIso);
  const queryStartIso =
    eatStartBounds?.startIso ||
    (parsedStartLocal
      ? new Date(parsedStartLocal.getFullYear(), parsedStartLocal.getMonth(), parsedStartLocal.getDate(), 0, 0, 0, 0).toISOString()
      : startIso);
  const queryEndIso =
    eatEndBounds?.endIso ||
    (parsedEndLocal
      ? new Date(parsedEndLocal.getFullYear(), parsedEndLocal.getMonth(), parsedEndLocal.getDate(), 23, 59, 59, 999).toISOString()
      : endIso);

  const filterByWorker = (items: Transaction[]) => {
    if (!cleanWorkerId) return items;
    return items.filter((tx) => {
      const txOwnerId = String(
        tx.workerId || tx.cashierId || tx.salesRepId || (tx as any).soldById || ''
      ).trim();
      return txOwnerId === cleanWorkerId;
    });
  };

  const filterLocal = (items: Transaction[]) =>
    filterByWorker(
      items.filter((tx) => {
        const txKey = getTransactionLocalDateKey(tx);
        if (txKey && /^\d{4}-\d{2}-\d{2}$/.test(startDay) && /^\d{4}-\d{2}-\d{2}$/.test(endDay)) {
          return txKey >= startDay && txKey <= endDay;
        }
        const ms = Date.parse(tx.date);
        const startMs = Date.parse(queryStartIso);
        const endMs = Date.parse(queryEndIso);
        return Number.isFinite(ms) && (!Number.isFinite(startMs) || ms >= startMs) && (!Number.isFinite(endMs) || ms <= endMs);
      })
    ).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  if (!canAttemptCloudRead({ bypassQuotaLock: options?.bypassQuotaLock, allowManual: options?.allowManual })) {
    return filterLocal(cachedLocal);
  }
  if (
    !options?.forceRefresh &&
    (isReportRangeCovered(sid, 'tx', startDay, endDay, workerScope) ||
      hasFetchedThisSession(sid, rangeChannel) ||
      isCollectionCacheFresh(sid, rangeChannel, DEFAULT_RANGE_REPORT_CACHE_TTL_MS))
  ) {
    const mem = getMemoryCachedCollection<Transaction>(sid, rangeChannel, DEFAULT_RANGE_REPORT_CACHE_TTL_MS);
    return mem ? filterLocal(mem) : filterLocal(cachedLocal);
  }

  // Query canonical `stores/{storeId}/sales` identically on both admin & worker devices using EAT `saleDate`.
  // For "All" range (startDay <= '2000-01-01'), use `orderBy('createdAt', 'desc'), limit(rangeLimit)`.
  const colRef = getScopedCollectionRef('sales', sid);
  const path = getScopedCollectionPath('sales', sid);
  const isAllRange = !startDay || startDay <= '2000-01-01';
  const rangeLimit = Math.max(10, Math.min(options?.limitCount ?? DEFAULT_TRANSACTIONS_FETCH_LIMIT, 200));
  const q = isAllRange
    ? query(colRef, orderBy('createdAt', 'desc'), limit(rangeLimit))
    : query(
        colRef,
        where('saleDate', '>=', startDay),
        where('saleDate', '<=', endDay),
        orderBy('saleDate', 'desc'),
        limit(rangeLimit)
      );

  if (!options?.forceRefresh) {
    try {
      const cacheSnap = await getDocsFromCache(q);
      if (!cacheSnap.empty) {
        const cachedDocs: Transaction[] = [];
        cacheSnap.forEach((d) => {
          cachedDocs.push(hydrateSnapshotTransactionDoc(d.id, d.data() as any, sid));
        });
        recordDevFirestoreRead({
          collection: path,
          docsCount: cachedDocs.length,
          source: 'fetchTransactionsByDateRangeFromCloud:cache',
          mode: 'cache',
        });
        const normalizedCached = normalizeTransactionsList(cachedDocs);
        normalizedCached.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        markFetchedThisSession(sid, rangeChannel);
        recordCoveredReportRange(sid, 'tx', startDay, endDay, '*');
        setMemoryCachedCollection(sid, rangeChannel, normalizedCached);
        return filterByWorker(normalizedCached);
      }
    } catch {
      // Cache miss -> query server below
    }
  }

  try {
    const snap = await withFirestoreTimeout(getDocs(q), 'fetching sales for selected date range', 10000);
    const fetched: Transaction[] = [];
    snap.forEach((d) => {
      fetched.push(hydrateSnapshotTransactionDoc(d.id, d.data() as any, sid));
    });
    recordDevFirestoreRead({
      collection: path,
      docsCount: fetched.length,
      source: 'fetchTransactionsByDateRangeFromCloud',
      mode: 'bounded',
    });
    const normalizedFetched = normalizeTransactionsList(fetched);
    normalizedFetched.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    markFirestoreConnectionVerified();
    markFetchedThisSession(sid, rangeChannel);
    markCollectionSynced(sid, rangeChannel);
    recordCoveredReportRange(sid, 'tx', startDay, endDay, '*');
    setMemoryCachedCollection(sid, rangeChannel, normalizedFetched);
    return filterByWorker(normalizedFetched);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    if (options?.onError) options.onError(error);
    return normalizeTransactionsList(filterLocal(cachedLocal));
  }
}

export async function saveTransactionToCloud(tx: Transaction, storeId?: string): Promise<void> {
  // Atomic upsert to both canonical stores/{sid}/transactions/{txId} and stores/{sid}/sales/{txId}
  // using deterministic doc ID `tx.id`.
  const sid = resolveCloudStoreId(storeId || tx.storeId);
  const path = `${getScopedCollectionPath('sales', sid)}/${tx.id}`;
  const nowIso = new Date().toISOString();
  const stampedSaleDate =
    tx.saleDate && /^\d{4}-\d{2}-\d{2}$/.test(tx.saleDate.trim())
      ? tx.saleDate.trim()
      : getEatDateString(tx.date || tx.timestamp || nowIso);
  const stampedTx: Transaction = {
    ...tx,
    storeId: tx.storeId || sid,
    saleDate: stampedSaleDate,
    workerId: tx.workerId || tx.cashierId || tx.salesRepId,
    workerName: tx.workerName || tx.cashierName || tx.salesRepName,
    createdAt: tx.createdAt || tx.date || nowIso,
    updatedAt: tx.updatedAt || tx.editedAt || nowIso,
    syncedAt: nowIso,
  };
  const cleaned = cleanForFirestore(stampedTx);
  const parsedCreatedMs = Date.parse(stampedTx.createdAt || stampedTx.date || '');
  const createdTimestampValue = Number.isFinite(parsedCreatedMs)
    ? Timestamp.fromMillis(parsedCreatedMs)
    : serverTimestamp();
  const sdkPayload = {
    ...cleaned,
    saleDate: stampedSaleDate,
    createdAt: createdTimestampValue,
    updatedAt: serverTimestamp(),
    syncedAt: nowIso,
  };
  try {
    const batch = writeBatch(db);
    batch.set(getScopedDocRef('transactions', stampedTx.id, sid), sdkPayload, { merge: true });
    batch.set(getScopedDocRef('sales', stampedTx.id, sid), sdkPayload, { merge: true });
    await withFirestoreTimeout(
      batch.commit(),
      `saving sale ${stampedTx.receiptNumber || stampedTx.id}`
    );
    upsertCachedCollectionItem(sid, 'transactions', stampedTx);
  } catch (error) {
    if (
      !isQuotaExceededError(error) &&
      isTransportStallError(error) &&
      (typeof navigator === 'undefined' || navigator.onLine) &&
      auth.currentUser
    ) {
      try {
        await commitDocOperationsViaRest(
          [
            {
              type: 'set',
              collectionPath: `stores/${sid}/transactions`,
              docId: stampedTx.id,
              data: cleaned,
            },
            {
              type: 'set',
              collectionPath: `stores/${sid}/sales`,
              docId: stampedTx.id,
              data: cleaned,
            },
          ],
          `saving sale ${stampedTx.receiptNumber || stampedTx.id}`
        );
        upsertCachedCollectionItem(sid, 'transactions', stampedTx);
        return;
      } catch (restError) {
        handleFirestoreError(restError, OperationType.WRITE, path);
        throw restError;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteTransactionFromCloud(txId: string, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('transactions', sid)}/${txId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(getScopedDocRef('transactions', txId, sid));
    batch.delete(getScopedDocRef('sales', txId, sid));
    await withFirestoreTimeout(batch.commit(), `deleting sale ${txId}`);
    removeCachedCollectionItem(sid, 'transactions', txId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ---------------- CUSTOMERS SESSION-GATED SYNC ----------------

export function subscribeToCustomers(
  onUpdate: (customers: Customer[]) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  return subscribeOneShotCollection<Customer>({
    storeId,
    subCollectionName: 'customers',
    localStorageKey: 'retail_pos_customers',
    operationLabel: 'fetching customers from Cloud Firestore',
    limitCount: DEFAULT_CUSTOMERS_SUPPLIERS_FETCH_LIMIT,
    onUpdate,
    onError,
  });
}

export async function saveCustomerToCloud(cust: Customer, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId || cust.storeId);
  const path = `${getScopedCollectionPath('customers', sid)}/${cust.id}`;
  const stampedCust: Customer = {
    ...cust,
    storeId: cust.storeId || sid,
    updatedAt: cust.updatedAt || new Date().toISOString(),
  };
  try {
    const docRef = getScopedDocRef('customers', cust.id, sid);
    const cleaned = cleanForFirestore(stampedCust);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleaned, updatedAt: serverTimestamp() }, { merge: true }),
      `saving customer ${cust.name || cust.id}`
    );
    upsertCachedCollectionItem(sid, 'customers', stampedCust);
  } catch (error) {
    if (
      !isQuotaExceededError(error) &&
      isTransportStallError(error) &&
      (typeof navigator === 'undefined' || navigator.onLine) &&
      auth.currentUser
    ) {
      try {
        await commitDocOperationsViaRest(
          [
            {
              type: 'set',
              collectionPath: `stores/${sid}/customers`,
              docId: stampedCust.id,
              data: cleanForFirestore(stampedCust),
            },
          ],
          `saving customer ${cust.name || cust.id}`
        );
        upsertCachedCollectionItem(sid, 'customers', stampedCust);
        return;
      } catch (restError) {
        handleFirestoreError(restError, OperationType.WRITE, path);
        throw restError;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteCustomerFromCloud(customerId: string, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('customers', sid)}/${customerId}`;
  try {
    const docRef = getScopedDocRef('customers', customerId, sid);
    await withFirestoreTimeout(deleteDoc(docRef), `deleting customer ${customerId}`);
    removeCachedCollectionItem(sid, 'customers', customerId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function fetchCustomersFromCloud(
  storeId?: string,
  options?: CloudFetchOptions
): Promise<Customer[]> {
  return fetchCachedStoreCollection<Customer>(
    'customers',
    'retail_pos_customers',
    'fetching customers from Cloud Firestore',
    storeId,
    {
      ...options,
      limitCount: options?.fullHistory ? undefined : (options?.limitCount ?? DEFAULT_CUSTOMERS_SUPPLIERS_FETCH_LIMIT),
    }
  );
}

/**
 * Returns the local customer count from memory/IndexedDB/localStorage without issuing
 * any Firestore aggregation (`getCountFromServer` / `AGGR`) query.
 */
export async function getCachedCustomersCount(storeId?: string): Promise<number> {
  const sid = resolveCloudStoreId(storeId);
  try {
    const cached = await loadCachedCollectionArray<Customer>('retail_pos_customers', sid);
    return Array.isArray(cached) ? cached.length : 0;
  } catch {
    return 0;
  }
}

/**
 * Searches customers against cached IndexedDB/memory first (0 Firestore reads).
 * Only falls back to a strictly capped, backoff-guarded cloud read when the local cache
 * is completely empty and cloud reads are allowed.
 */
export async function searchCustomersCacheFirst(
  queryText: string,
  storeId?: string,
  options?: { limitCount?: number; allowCloudFallback?: boolean }
): Promise<Customer[]> {
  const sid = resolveCloudStoreId(storeId);
  const maxResults = Math.max(1, Math.min(options?.limitCount ?? 25, 50));
  let pool = await loadCachedCollectionArray<Customer>('retail_pos_customers', sid);

  if (
    pool.length === 0 &&
    options?.allowCloudFallback !== false &&
    canAttemptCloudRead() &&
    !isCollectionInErrorBackoff(sid, 'customers')
  ) {
    try {
      const fetched = await fetchCustomersFromCloud(sid, { limitCount: Math.min(maxResults, 25) });
      if (Array.isArray(fetched) && fetched.length > 0) {
        pool = fetched;
      }
    } catch {
      // Keep local empty fallback without throwing
    }
  }

  const q = queryText.trim().toLowerCase();
  const filtered = q
    ? pool.filter(
        (c) =>
          (c.name || '').toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q) ||
          (c.email || '').toLowerCase().includes(q) ||
          (c.address || '').toLowerCase().includes(q) ||
          (c.kraPin || '').toLowerCase().includes(q)
      )
    : pool;
  return filtered.slice(0, maxResults);
}

// ---------------- SUPPLIERS SESSION-GATED SYNC ----------------

export function subscribeToSuppliers(
  onUpdate: (suppliers: Supplier[]) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  return subscribeOneShotCollection<Supplier>({
    storeId,
    subCollectionName: 'suppliers',
    localStorageKey: 'retail_pos_suppliers',
    operationLabel: 'fetching suppliers from Cloud Firestore',
    limitCount: DEFAULT_CUSTOMERS_SUPPLIERS_FETCH_LIMIT,
    onUpdate,
    onError,
  });
}

export async function saveSupplierToCloud(supp: Supplier, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('suppliers', sid)}/${supp.id}`;
  const stampedSupp = {
    ...supp,
    updatedAt: (supp as any).updatedAt || new Date().toISOString(),
  };
  try {
    const docRef = getScopedDocRef('suppliers', supp.id, sid);
    const cleaned = cleanForFirestore(stampedSupp);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleaned, updatedAt: serverTimestamp() }, { merge: true }),
      `saving supplier ${supp.name || supp.id}`
    );
    upsertCachedCollectionItem(sid, 'suppliers', stampedSupp);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteSupplierFromCloud(supplierId: string, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('suppliers', sid)}/${supplierId}`;
  try {
    const docRef = getScopedDocRef('suppliers', supplierId, sid);
    await withFirestoreTimeout(deleteDoc(docRef), `deleting supplier ${supplierId}`);
    removeCachedCollectionItem(sid, 'suppliers', supplierId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function fetchSuppliersFromCloud(
  storeId?: string,
  options?: CloudFetchOptions
): Promise<Supplier[]> {
  return fetchCachedStoreCollection<Supplier>(
    'suppliers',
    'retail_pos_suppliers',
    'fetching suppliers from Cloud Firestore',
    storeId,
    {
      ...options,
      limitCount: options?.fullHistory ? undefined : (options?.limitCount ?? DEFAULT_CUSTOMERS_SUPPLIERS_FETCH_LIMIT),
    }
  );
}

// ---------------- EXPENSES SESSION-GATED SYNC ----------------

export function subscribeToExpenses(
  onUpdate: (expenses: Expense[]) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  return subscribeOneShotCollection<Expense>({
    storeId,
    subCollectionName: 'expenses',
    localStorageKey: 'retail_pos_expenses',
    operationLabel: 'fetching expenses from Cloud Firestore',
    limitCount: DEFAULT_EXPENSES_FETCH_LIMIT,
    orderByField: 'date',
    sortLoaded: (items) =>
      [...items].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    onUpdate,
    onError,
  });
}

export async function saveExpenseToCloud(exp: Expense, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('expenses', sid)}/${exp.id}`;
  const stampedExp: Expense = {
    ...exp,
    updatedAt: exp.updatedAt || new Date().toISOString(),
  };
  try {
    const docRef = getScopedDocRef('expenses', exp.id, sid);
    const cleaned = cleanForFirestore(stampedExp);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleaned, updatedAt: serverTimestamp() }, { merge: true }),
      `saving expense ${exp.id}`
    );
    upsertCachedCollectionItem(sid, 'expenses', stampedExp);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteExpenseFromCloud(expenseId: string, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('expenses', sid)}/${expenseId}`;
  try {
    const docRef = getScopedDocRef('expenses', expenseId, sid);
    await withFirestoreTimeout(deleteDoc(docRef), `deleting expense ${expenseId}`);
    removeCachedCollectionItem(sid, 'expenses', expenseId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function fetchExpensesFromCloud(
  storeId?: string,
  options?: CloudFetchOptions
): Promise<Expense[]> {
  const loaded = await fetchCachedStoreCollection<Expense>(
    'expenses',
    'retail_pos_expenses',
    'fetching expenses from Cloud Firestore',
    storeId,
    {
      ...options,
      orderByField: 'date',
      limitCount: options?.fullHistory ? undefined : (options?.limitCount ?? DEFAULT_EXPENSES_FETCH_LIMIT),
    }
  );
  const sorted = normalizeExpensesList(loaded);
  sorted.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return sorted;
}

export async function fetchExpensesByDateRangeFromCloud(
  storeId: string | undefined,
  startIso: string,
  endIso: string,
  options?: { forceRefresh?: boolean; limitCount?: number; bypassQuotaLock?: boolean; allowManual?: boolean }
): Promise<Expense[]> {
  const sid = resolveCloudStoreId(storeId);
  const startDay = startIso.slice(0, 10);
  const endDay = endIso.slice(0, 10);
  const rangeChannel = `range_exp_${startDay}_${endDay}`;
  const cachedLocal = readCachedLocalArray<Expense>('retail_pos_expenses', sid);
  const startMs = Date.parse(startDay);
  const endMs = Date.parse(`${endDay}T23:59:59.999Z`);
  const filterLocal = (items: Expense[]) =>
    items
      .filter((exp) => {
        const ms = Date.parse(exp.date);
        return Number.isFinite(ms) && (!Number.isFinite(startMs) || ms >= startMs) && (!Number.isFinite(endMs) || ms <= endMs);
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  if (!canAttemptCloudRead({ bypassQuotaLock: options?.bypassQuotaLock, allowManual: options?.allowManual })) {
    return filterLocal(cachedLocal);
  }
  if (
    !options?.forceRefresh &&
    (isReportRangeCovered(sid, 'exp', startDay, endDay, '*') ||
      hasFetchedThisSession(sid, rangeChannel) ||
      isCollectionCacheFresh(sid, rangeChannel, DEFAULT_RANGE_REPORT_CACHE_TTL_MS))
  ) {
    const mem = getMemoryCachedCollection<Expense>(sid, rangeChannel, DEFAULT_RANGE_REPORT_CACHE_TTL_MS);
    return mem ? filterLocal(mem) : filterLocal(cachedLocal);
  }

  const colRef = getScopedCollectionRef('expenses', sid);
  const path = getScopedCollectionPath('expenses', sid);
  const rangeLimit = Math.max(10, Math.min(options?.limitCount ?? DEFAULT_EXPENSES_FETCH_LIMIT, 200));
  const q = query(
    colRef,
    where('date', '>=', startDay),
    where('date', '<=', `${endDay}T23:59:59.999Z`),
    orderBy('date', 'desc'),
    limit(rangeLimit)
  );

  if (!options?.forceRefresh) {
    try {
      const cacheSnap = await getDocsFromCache(q);
      if (!cacheSnap.empty) {
        const cachedDocs: Expense[] = [];
        cacheSnap.forEach((d) => {
          cachedDocs.push({ id: d.id, ...d.data() } as Expense);
        });
        recordDevFirestoreRead({
          collection: path,
          docsCount: cachedDocs.length,
          source: 'fetchExpensesByDateRangeFromCloud:cache',
          mode: 'cache',
        });
        const normalizedCached = normalizeExpensesList(cachedDocs);
        normalizedCached.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        markFetchedThisSession(sid, rangeChannel);
        recordCoveredReportRange(sid, 'exp', startDay, endDay, '*');
        setMemoryCachedCollection(sid, rangeChannel, normalizedCached);
        return normalizedCached;
      }
    } catch {
      // Cache miss -> query server below
    }
  }

  try {
    const snap = await withFirestoreTimeout(getDocs(q), 'fetching expenses for selected date range', 10000);
    const fetched: Expense[] = [];
    snap.forEach((d) => {
      fetched.push({ id: d.id, ...d.data() } as Expense);
    });
    recordDevFirestoreRead({
      collection: path,
      docsCount: fetched.length,
      source: 'fetchExpensesByDateRangeFromCloud',
      mode: 'bounded',
    });
    const normalizedFetched = normalizeExpensesList(fetched);
    normalizedFetched.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    markFirestoreConnectionVerified();
    markFetchedThisSession(sid, rangeChannel);
    markCollectionSynced(sid, rangeChannel);
    recordCoveredReportRange(sid, 'exp', startDay, endDay, '*');
    setMemoryCachedCollection(sid, rangeChannel, normalizedFetched);
    return normalizedFetched;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return normalizeExpensesList(filterLocal(cachedLocal));
  }
}

// ---------------- RESTOCK RECORDS SESSION-GATED SYNC ----------------

export function subscribeToRestockRecords(
  onUpdate: (records: RestockRecord[]) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  return subscribeOneShotCollection<RestockRecord>({
    storeId,
    subCollectionName: 'restock_records',
    localStorageKey: 'retail_pos_restock_records',
    operationLabel: 'fetching restock records from Cloud Firestore',
    limitCount: DEFAULT_DELTA_FALLBACK_LIMIT,
    onUpdate,
    onError,
  });
}

export async function saveRestockRecordToCloud(rec: RestockRecord, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('restock_records', sid)}/${rec.id}`;
  const stampedRec = {
    ...rec,
    updatedAt: (rec as any).updatedAt || new Date().toISOString(),
  };
  try {
    const docRef = getScopedDocRef('restock_records', rec.id, sid);
    const cleaned = cleanForFirestore(stampedRec);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleaned, updatedAt: serverTimestamp() }, { merge: true }),
      `saving restock record ${rec.id}`
    );
    upsertCachedCollectionItem(sid, 'restock_records', stampedRec);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

// ---------------- STORE SETTINGS BUNDLE CACHE HELPERS ----------------

export interface StoreSecurityConfig {
  requirePinOnStartup: boolean;
  biometricUnlockEnabled?: boolean;
  masterPin: string;
  storeName?: string;
  recoveryEmail?: string;
  emergencyKey?: string;
  updatedAt?: string;
}

export interface StoreSettingsBundle {
  transaction?: Record<string, any>;
  shop_controls?: Record<string, any>;
  item?: Record<string, any>;
  general?: {
    language?: string;
    currency?: string;
    expenseCategories?: string[];
    [key: string]: any;
  };
  security_config?: StoreSecurityConfig;
  mpesa_config?: Record<string, any>;
}

const SETTINGS_BUNDLE_CACHE_PREFIX = 'rofani_settings_bundle_';

function readCachedSettingsBundle(storeId: string): StoreSettingsBundle | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = readModePrefixedCloudItem(window.localStorage, SETTINGS_BUNDLE_CACHE_PREFIX, storeId);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as StoreSettingsBundle) : null;
  } catch {
    return null;
  }
}

function saveCachedSettingsBundle(storeId: string, bundle: StoreSettingsBundle): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage && !isUnauthenticatedScope(storeId)) {
      safeSetRawItem(
        getModePrefixedCloudKey(SETTINGS_BUNDLE_CACHE_PREFIX, storeId),
        JSON.stringify(bundle)
      );
    }
  } catch {}
}

function patchCachedSettingsBundle(
  storeId: string,
  patch: Partial<StoreSettingsBundle>
): void {
  const sid = resolveCloudStoreId(storeId);
  const current = readCachedSettingsBundle(sid) || {};
  const next: StoreSettingsBundle = {
    ...current,
    ...patch,
    general: patch.general ? { ...(current.general || {}), ...patch.general } : current.general,
  };
  saveCachedSettingsBundle(sid, next);
  markLocalCachePresent(sid, 'settings_bundle');
  markFetchedThisSession(sid, 'settings_bundle');
  markCollectionSynced(sid, 'settings_bundle');
}

// ---------------- STORE SECURITY & PIN SESSION-GATED SYNC ----------------

export function subscribeToStoreSecurity(
  onUpdate: (config: StoreSecurityConfig) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('store_settings', sid)}/security_config`;
  const docRef = getScopedDocRef('store_settings', 'security_config', sid);
  const cached = readCachedSettingsBundle(sid);
  return subscribeOneShotDoc<StoreSecurityConfig>({
    storeId: sid,
    channel: 'store_settings/security_config',
    hasLocalValue: Boolean(cached?.security_config),
    readDoc: async () => {
      try {
        const snap = await withFirestoreTimeout(getDoc(docRef), 'fetching store security config');
        markFirestoreConnectionVerified();
        if (!snap.exists()) return null;
        const cfg = snap.data() as StoreSecurityConfig;
        patchCachedSettingsBundle(sid, { security_config: cfg });
        return cfg;
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
        throw error;
      }
    },
    onUpdate,
    onError,
  });
}

export async function saveStoreSecurityToCloud(config: StoreSecurityConfig, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('store_settings', sid)}/security_config`;
  const cleaned = cleanForFirestore({
    ...config,
    updatedAt: new Date().toISOString(),
  });
  try {
    const docRef = getScopedDocRef('store_settings', 'security_config', sid);
    await withFirestoreTimeout(setDoc(docRef, cleaned, { merge: true }), 'saving store security config');
    patchCachedSettingsBundle(sid, { security_config: cleaned as StoreSecurityConfig });
  } catch (error) {
    if (
      !isQuotaExceededError(error) &&
      isTransportStallError(error) &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      try {
        await commitChunkViaRest(
          getScopedCollectionPath('store_settings', sid),
          [{ ...cleaned, id: 'security_config' }],
          (item) => cleanForFirestore(item),
          'saving store security config'
        );
        patchCachedSettingsBundle(sid, { security_config: cleaned as StoreSecurityConfig });
        return;
      } catch (restError) {
        handleFirestoreError(restError, OperationType.WRITE, path);
        throw restError;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function saveStoreMasterPinToCloud(
  newMasterPin: string,
  storeId?: string,
  extraSecurityConfig?: Partial<StoreSecurityConfig>
): Promise<{ cloudSynced: boolean; updatedAt: string }> {
  const cleanPin = String(newMasterPin || '').trim();
  if (cleanPin.length < 4) {
    throw new Error('Master PIN must be at least 4 characters.');
  }

  const sid = resolveCloudStoreId(storeId);
  const nowIso = new Date().toISOString();

  // Always update local cached storeProfile & settings bundle immediately
  const cachedProfile = readLocalCachedStoreProfile(sid);
  if (cachedProfile) {
    const nextProfile: StoreSubscriptionProfile = {
      ...cachedProfile,
      masterPin: cleanPin,
      masterPinUpdatedAt: nowIso,
      updatedAt: nowIso,
    };
    writeLocalCachedStoreProfile(sid, nextProfile);
    storeProfileMemoryCache.set(sid, { profile: nextProfile, fetchedAt: Date.now() });
  }

  const existingBundle = readCachedSettingsBundle(sid);
  const nextSecurityConfig: StoreSecurityConfig = {
    requirePinOnStartup:
      typeof extraSecurityConfig?.requirePinOnStartup === 'boolean'
        ? extraSecurityConfig.requirePinOnStartup
        : existingBundle?.security_config?.requirePinOnStartup ?? true,
    biometricUnlockEnabled:
      typeof extraSecurityConfig?.biometricUnlockEnabled === 'boolean'
        ? extraSecurityConfig.biometricUnlockEnabled
        : existingBundle?.security_config?.biometricUnlockEnabled ?? false,
    ...(extraSecurityConfig?.recoveryEmail || existingBundle?.security_config?.recoveryEmail
      ? {
          recoveryEmail:
            extraSecurityConfig?.recoveryEmail || existingBundle?.security_config?.recoveryEmail,
        }
      : {}),
    ...(extraSecurityConfig?.emergencyKey || existingBundle?.security_config?.emergencyKey
      ? {
          emergencyKey:
            extraSecurityConfig?.emergencyKey || existingBundle?.security_config?.emergencyKey,
        }
      : {}),
    masterPin: cleanPin,
    updatedAt: nowIso,
  };
  patchCachedSettingsBundle(sid, { security_config: nextSecurityConfig });

  if (
    !sid ||
    isUnauthenticatedScope(sid) ||
    isClientDemoScope(sid) ||
    !auth.currentUser ||
    !isAuthorizedCloudUser(auth.currentUser) ||
    getIsQuotaExceeded() ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    return { cloudSynced: false, updatedAt: nowIso };
  }

  const storeDocPath = `stores/${sid}`;
  const storePayload = cleanForFirestore({
    masterPin: cleanPin,
    masterPinUpdatedAt: nowIso,
    updatedAt: nowIso,
  });

  try {
    try {
      await withFirestoreTimeout(
        updateDoc(doc(db, 'stores', sid), storePayload),
        `saving masterPin to stores/${sid}`,
        6000
      );
    } catch (updateErr: any) {
      const msg = String(updateErr?.message || updateErr || '').toLowerCase();
      if (msg.includes('not-found') || msg.includes('no document to update')) {
        await withFirestoreTimeout(
          setDoc(
            doc(db, 'stores', sid),
            cleanForFirestore({
              ...storePayload,
              ownerUid: cachedProfile?.ownerUid || auth.currentUser.uid,
            }),
            { merge: true }
          ),
          `creating stores/${sid} with masterPin`,
          6000
        );
      } else if (!isQuotaExceededError(updateErr) && isTransportStallError(updateErr)) {
        await commitDocOperationsViaRest(
          [
            {
              type: 'set',
              collectionPath: 'stores',
              docId: sid,
              data: storePayload,
              requireExists: true,
            },
          ],
          `saving masterPin to stores/${sid}`
        );
      } else {
        throw updateErr;
      }
    }

    await saveStoreSecurityToCloud(nextSecurityConfig, sid);
    markLocalCachePresent(sid, 'store_profile');
    markCollectionSynced(sid, 'store_profile');
    return { cloudSynced: true, updatedAt: nowIso };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, storeDocPath);
    throw error;
  }
}

/**
 * One-time getDoc check on stores/{storeId} gated by a 1-hour cross-tab cache
 * (zero real-time onSnapshot listeners).
 */
export async function fetchStoreMasterPinOnce(
  storeId: string,
  options?: { forceRefresh?: boolean }
): Promise<{ masterPin?: string; updatedAt?: string; workers?: User[] } | null> {
  const sid = (storeId || '').trim();
  if (
    !sid ||
    isUnauthenticatedScope(sid) ||
    isClientDemoScope(sid) ||
    !canAttemptCloudRead()
  ) {
    return null;
  }

  await hydrateSyncMetaFromIDB(sid);
  if (!options?.forceRefresh && isCollectionCacheFresh(sid, 'store_master_pin', TWO_HOURS_CACHE_TTL_MS)) {
    return null;
  }

  try {
    const storeRef = doc(db, 'stores', sid);
    const snap = await withFirestoreTimeout(getDoc(storeRef), `reading store ${sid}`, 8000);
    markCollectionSynced(sid, 'store_master_pin');
    if (!snap.exists()) return null;
    const raw = snap.data() as any;
    const cloudMasterPin =
      typeof raw?.masterPin === 'string' && raw.masterPin.trim()
        ? raw.masterPin.trim()
        : '';
    const updatedAt =
      typeof raw?.masterPinUpdatedAt === 'string'
        ? raw.masterPinUpdatedAt
        : typeof raw?.updatedAt === 'string'
        ? raw.updatedAt
        : undefined;

    if (cloudMasterPin) {
      const cachedProfile = readLocalCachedStoreProfile(sid);
      if (cachedProfile && cachedProfile.masterPin !== cloudMasterPin) {
        const nextProfile: StoreSubscriptionProfile = {
          ...cachedProfile,
          masterPin: cloudMasterPin,
          ...(updatedAt ? { masterPinUpdatedAt: updatedAt } : {}),
        };
        writeLocalCachedStoreProfile(sid, nextProfile);
        storeProfileMemoryCache.set(sid, { profile: nextProfile, fetchedAt: Date.now() });
      }
      const cachedBundle = readCachedSettingsBundle(sid);
      patchCachedSettingsBundle(sid, {
        security_config: {
          requirePinOnStartup: cachedBundle?.security_config?.requirePinOnStartup ?? true,
          ...(cachedBundle?.security_config || {}),
          masterPin: cloudMasterPin,
          ...(updatedAt ? { updatedAt } : {}),
        },
      });
    }

    const workers =
      Array.isArray(raw?.workers) && raw.workers.length > 0
        ? normalizeUsersList(raw.workers.filter((w: any) => w && typeof w === 'object') as User[])
        : undefined;

    return {
      masterPin: cloudMasterPin || undefined,
      updatedAt,
      workers,
    };
  } catch (error) {
    if (isQuotaExceededError(error)) {
      markQuotaExceeded();
      tearDownAllCloudListeners();
    } else {
      handleFirestoreError(error, OperationType.GET, `stores/${sid}`);
    }
    return null;
  }
}

// ---------------- MPESA TILL & DARAJA CONFIG SESSION-GATED SYNC ----------------

export function subscribeToMpesaConfig(
  onUpdate: (config: any) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('store_settings', sid)}/mpesa_config`;
  const docRef = getScopedDocRef('store_settings', 'mpesa_config', sid);
  const cached = readCachedSettingsBundle(sid);
  return subscribeOneShotDoc<any>({
    storeId: sid,
    channel: 'store_settings/mpesa_config',
    hasLocalValue: Boolean(cached?.mpesa_config),
    readDoc: async () => {
      try {
        const snap = await withFirestoreTimeout(getDoc(docRef), 'fetching M-Pesa config');
        markFirestoreConnectionVerified();
        if (!snap.exists()) return null;
        const cfg = snap.data();
        patchCachedSettingsBundle(sid, { mpesa_config: cfg });
        return cfg;
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
        throw error;
      }
    },
    onUpdate,
    onError,
  });
}

export async function saveMpesaConfigToCloud(config: any, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('store_settings', sid)}/mpesa_config`;
  const cleaned = cleanForFirestore({
    ...config,
    updatedAt: new Date().toISOString(),
  });
  try {
    const docRef = getScopedDocRef('store_settings', 'mpesa_config', sid);
    await withFirestoreTimeout(setDoc(docRef, cleaned, { merge: true }), 'saving M-Pesa config');
    patchCachedSettingsBundle(sid, { mpesa_config: cleaned });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

// ---------------- TRANSACTION SETTINGS SESSION-GATED SYNC (stores/{storeId}/settings/transaction) ----------------

export function subscribeToTransactionSettings(
  onUpdate: (config: Record<string, any>) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('settings', sid)}/transaction`;
  const docRef = getScopedDocRef('settings', 'transaction', sid);
  const cached = readCachedSettingsBundle(sid);
  return subscribeOneShotDoc<Record<string, any>>({
    storeId: sid,
    channel: 'settings/transaction',
    hasLocalValue: Boolean(cached?.transaction),
    readDoc: async () => {
      try {
        const snap = await withFirestoreTimeout(getDoc(docRef), 'fetching transaction settings');
        markFirestoreConnectionVerified();
        if (!snap.exists()) return null;
        const cfg = snap.data() as Record<string, any>;
        patchCachedSettingsBundle(sid, { transaction: cfg });
        return cfg;
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
        throw error;
      }
    },
    onUpdate,
    onError,
  });
}

export async function saveTransactionSettingsToCloud(
  config: Record<string, any>,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const scopedColPath = getScopedCollectionPath('settings', sid);
  const path = `${scopedColPath}/transaction`;
  const cleaned = cleanForFirestore({
    ...config,
    updatedAt: new Date().toISOString(),
  });
  try {
    const docRef = getScopedDocRef('settings', 'transaction', sid);
    await withFirestoreTimeout(setDoc(docRef, cleaned, { merge: true }), 'saving transaction settings');
    patchCachedSettingsBundle(sid, { transaction: cleaned });
  } catch (error) {
    if (
      !isQuotaExceededError(error) &&
      isTransportStallError(error) &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      try {
        await commitChunkViaRest(
          scopedColPath,
          [{ ...cleaned, id: 'transaction' }],
          (item) => cleanForFirestore(item),
          'saving transaction settings'
        );
        patchCachedSettingsBundle(sid, { transaction: cleaned });
        return;
      } catch (restError) {
        handleFirestoreError(restError, OperationType.WRITE, path);
        throw restError;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

// ---------------- SHOP PROTECTION & SUMMARY CONTROLS SYNC (stores/{storeId}/settings/shop_controls) ----------------

export function subscribeToShopProtectionSettings(
  onUpdate: (config: Record<string, any>) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('settings', sid)}/shop_controls`;
  const docRef = getScopedDocRef('settings', 'shop_controls', sid);
  const cached = readCachedSettingsBundle(sid);
  return subscribeOneShotDoc<Record<string, any>>({
    storeId: sid,
    channel: 'settings/shop_controls',
    hasLocalValue: Boolean(cached?.shop_controls),
    readDoc: async () => {
      try {
        const snap = await withFirestoreTimeout(getDoc(docRef), 'fetching shop protection controls');
        markFirestoreConnectionVerified();
        if (!snap.exists()) return null;
        const cfg = snap.data() as Record<string, any>;
        patchCachedSettingsBundle(sid, { shop_controls: cfg });
        return cfg;
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
        throw error;
      }
    },
    onUpdate,
    onError,
  });
}

export async function saveShopProtectionSettingsToCloud(
  config: Record<string, any>,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const scopedColPath = getScopedCollectionPath('settings', sid);
  const path = `${scopedColPath}/shop_controls`;
  const cleaned = cleanForFirestore({
    ...config,
    updatedAt: new Date().toISOString(),
  });
  try {
    const docRef = getScopedDocRef('settings', 'shop_controls', sid);
    await withFirestoreTimeout(setDoc(docRef, cleaned, { merge: true }), 'saving shop protection controls');
    patchCachedSettingsBundle(sid, { shop_controls: cleaned });
  } catch (error) {
    if (
      !isQuotaExceededError(error) &&
      isTransportStallError(error) &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      try {
        await commitChunkViaRest(
          scopedColPath,
          [{ ...cleaned, id: 'shop_controls' }],
          (item) => cleanForFirestore(item),
          'saving shop protection controls'
        );
        patchCachedSettingsBundle(sid, { shop_controls: cleaned });
        return;
      } catch (restError) {
        handleFirestoreError(restError, OperationType.WRITE, path);
        throw restError;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

// ---------------- ITEM SETTINGS SESSION-GATED SYNC (stores/{storeId}/settings/item) ----------------

export function subscribeToItemSettings(
  onUpdate: (config: Record<string, any>) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('settings', sid)}/item`;
  const docRef = getScopedDocRef('settings', 'item', sid);
  const cached = readCachedSettingsBundle(sid);
  return subscribeOneShotDoc<Record<string, any>>({
    storeId: sid,
    channel: 'settings/item',
    hasLocalValue: Boolean(cached?.item),
    readDoc: async () => {
      try {
        const snap = await withFirestoreTimeout(getDoc(docRef), 'fetching item settings');
        markFirestoreConnectionVerified();
        if (!snap.exists()) return null;
        const cfg = snap.data() as Record<string, any>;
        patchCachedSettingsBundle(sid, { item: cfg });
        return cfg;
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
        throw error;
      }
    },
    onUpdate,
    onError,
  });
}

export async function saveItemSettingsToCloud(
  config: Record<string, any>,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const scopedColPath = getScopedCollectionPath('settings', sid);
  const path = `${scopedColPath}/item`;
  const cleaned = cleanForFirestore({
    ...config,
    updatedAt: new Date().toISOString(),
  });
  try {
    const docRef = getScopedDocRef('settings', 'item', sid);
    await withFirestoreTimeout(setDoc(docRef, cleaned, { merge: true }), 'saving item settings');
    patchCachedSettingsBundle(sid, { item: cleaned });
  } catch (error) {
    if (
      !isQuotaExceededError(error) &&
      isTransportStallError(error) &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      try {
        await commitChunkViaRest(
          scopedColPath,
          [{ ...cleaned, id: 'item' }],
          (item) => cleanForFirestore(item),
          'saving item settings'
        );
        patchCachedSettingsBundle(sid, { item: cleaned });
        return;
      } catch (restError) {
        handleFirestoreError(restError, OperationType.WRITE, path);
        throw restError;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

// ---------------- SHARED GENERAL SETTINGS DOC (language + currency single read) ----------------

function subscribeToGeneralSettingsDoc(
  onUpdate: (data: Record<string, any>) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('settings', sid)}/general`;
  const docRef = getScopedDocRef('settings', 'general', sid);
  const cached = readCachedSettingsBundle(sid);
  return subscribeOneShotDoc<Record<string, any>>({
    storeId: sid,
    channel: 'settings/general',
    hasLocalValue: Boolean(cached?.general),
    readDoc: async () => {
      try {
        const snap = await withFirestoreTimeout(getDoc(docRef), 'fetching general settings');
        markFirestoreConnectionVerified();
        if (!snap.exists()) return null;
        const data = snap.data() as Record<string, any>;
        patchCachedSettingsBundle(sid, { general: data });
        return data;
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
        throw error;
      }
    },
    onUpdate,
    onError,
  });
}

// ---------------- STORE LANGUAGE SYNC (stores/{storeId}/settings.language & settings/general) ----------------

export function subscribeToStoreLanguage(
  onUpdate: (language: AppLanguageCode) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  return subscribeToGeneralSettingsDoc(
    (data) => {
      if (typeof data?.language === 'string' && data.language.trim()) {
        onUpdate(normalizeLanguageCode(data.language));
      }
    },
    onError,
    storeId
  );
}

export async function saveStoreLanguageToCloud(
  language: AppLanguageCode,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const normalized = normalizeLanguageCode(language);
  const nowIso = new Date().toISOString();
  const scopedColPath = getScopedCollectionPath('settings', sid);
  const generalPath = `${scopedColPath}/general`;

  const generalPayload = cleanForFirestore({
    language: normalized,
    updatedAt: nowIso,
  });

  const storeProfilePatch = cleanForFirestore({
    settings: {
      language: normalized,
    },
    updatedAt: nowIso,
  });

  // 1) Persist directly under stores/{storeId}/settings.language
  try {
    await withFirestoreTimeout(
      setDoc(doc(db, 'stores', sid), storeProfilePatch, { merge: true }),
      'saving store language preference',
      5000
    );
  } catch (storeErr) {
    console.warn('Could not update stores/{storeId}/settings.language directly:', storeErr);
  }

  // 2) Persist in stores/{storeId}/settings/general
  try {
    const docRef = getScopedDocRef('settings', 'general', sid);
    await withFirestoreTimeout(setDoc(docRef, generalPayload, { merge: true }), 'saving general language setting');
    patchCachedSettingsBundle(sid, { general: { language: normalized, updatedAt: nowIso } });
  } catch (error) {
    if (
      !isQuotaExceededError(error) &&
      isTransportStallError(error) &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      try {
        await commitChunkViaRest(
          scopedColPath,
          [{ ...generalPayload, id: 'general' }],
          (item) => cleanForFirestore(item),
          'saving general language setting'
        );
        patchCachedSettingsBundle(sid, { general: { language: normalized, updatedAt: nowIso } });
        return;
      } catch (restError) {
        handleFirestoreError(restError, OperationType.WRITE, generalPath);
        throw restError;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, generalPath);
    throw error;
  }
}

// ---------------- STORE CURRENCY SYNC (stores/{storeId}/settings.currency & settings/general) ----------------

export function subscribeToStoreCurrency(
  onUpdate: (currency: StoreCurrencyCode) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  return subscribeToGeneralSettingsDoc(
    (data) => {
      if (typeof data?.currency === 'string' && data.currency.trim()) {
        onUpdate(normalizeCurrencyCode(data.currency));
      }
    },
    onError,
    storeId
  );
}

export async function saveStoreCurrencyToCloud(
  currency: StoreCurrencyCode,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const normalized = normalizeCurrencyCode(currency);
  const nowIso = new Date().toISOString();
  const scopedColPath = getScopedCollectionPath('settings', sid);
  const generalPath = `${scopedColPath}/general`;

  const generalPayload = cleanForFirestore({
    currency: normalized,
    updatedAt: nowIso,
  });

  const storeProfilePatch = cleanForFirestore({
    settings: {
      currency: normalized,
    },
    updatedAt: nowIso,
  });

  // 1) Persist directly under stores/{storeId}/settings.currency
  try {
    await withFirestoreTimeout(
      setDoc(doc(db, 'stores', sid), storeProfilePatch, { merge: true }),
      'saving store currency preference',
      5000
    );
  } catch (storeErr) {
    console.warn('Could not update stores/{storeId}/settings.currency directly:', storeErr);
  }

  // 2) Persist in stores/{storeId}/settings/general
  try {
    const docRef = getScopedDocRef('settings', 'general', sid);
    await withFirestoreTimeout(setDoc(docRef, generalPayload, { merge: true }), 'saving general currency setting');
    patchCachedSettingsBundle(sid, { general: { currency: normalized, updatedAt: nowIso } });
  } catch (error) {
    if (
      !isQuotaExceededError(error) &&
      isTransportStallError(error) &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      try {
        await commitChunkViaRest(
          scopedColPath,
          [{ ...generalPayload, id: 'general' }],
          (item) => cleanForFirestore(item),
          'saving general currency setting'
        );
        patchCachedSettingsBundle(sid, { general: { currency: normalized, updatedAt: nowIso } });
        return;
      } catch (restError) {
        handleFirestoreError(restError, OperationType.WRITE, generalPath);
        throw restError;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, generalPath);
    throw error;
  }
}

// ---------------- STORE EXPENSE CATEGORIES SYNC (stores/{storeId}/settings.expenseCategories & settings/general) ----------------

export async function saveExpenseCategoriesToCloud(
  categories: string[],
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const normalized = normalizeExpenseCategories(categories);
  const nowIso = new Date().toISOString();
  const scopedColPath = getScopedCollectionPath('settings', sid);
  const generalPath = `${scopedColPath}/general`;

  const generalPayload = cleanForFirestore({
    expenseCategories: normalized,
    updatedAt: nowIso,
  });

  const storeProfilePatch = cleanForFirestore({
    settings: {
      expenseCategories: normalized,
    },
    updatedAt: nowIso,
  });

  // 1) Persist directly under stores/{storeId}/settings.expenseCategories
  try {
    await withFirestoreTimeout(
      setDoc(doc(db, 'stores', sid), storeProfilePatch, { merge: true }),
      'saving store expense categories preference',
      5000
    );
  } catch (storeErr) {
    console.warn('Could not update stores/{storeId}/settings.expenseCategories directly:', storeErr);
  }

  // 2) Persist in stores/{storeId}/settings/general for bundle sync
  try {
    const docRef = getScopedDocRef('settings', 'general', sid);
    await withFirestoreTimeout(
      setDoc(docRef, generalPayload, { merge: true }),
      'saving general expense categories setting'
    );
    patchCachedSettingsBundle(sid, { general: { expenseCategories: normalized, updatedAt: nowIso } });
  } catch (error) {
    if (
      !isQuotaExceededError(error) &&
      isTransportStallError(error) &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      try {
        await commitChunkViaRest(
          scopedColPath,
          [{ ...generalPayload, id: 'general' }],
          (item) => cleanForFirestore(item),
          'saving general expense categories setting'
        );
        patchCachedSettingsBundle(sid, { general: { expenseCategories: normalized, updatedAt: nowIso } });
        return;
      } catch (restError) {
        handleFirestoreError(restError, OperationType.WRITE, generalPath);
        throw restError;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, generalPath);
    throw error;
  }
}

// ---------------- ONE-SHOT SESSION-GATED SETTINGS BUNDLE LOADER ----------------

export async function fetchStoreSettingsBundleFromCloud(
  storeId?: string,
  options?: { forceRefresh?: boolean; bypassQuotaLock?: boolean; allowManual?: boolean }
): Promise<StoreSettingsBundle> {
  const sid = resolveCloudStoreId(storeId);
  const cached = readCachedSettingsBundle(sid);
  if (!canAttemptCloudRead({ bypassQuotaLock: options?.bypassQuotaLock, allowManual: options?.allowManual })) {
    return cached || {};
  }
  await hydrateSyncMetaFromIDB(sid);
  if (
    !options?.forceRefresh &&
    cached &&
    (hasFetchedThisSession(sid, 'settings_bundle') ||
      hasLocalCacheMarker(sid, 'settings_bundle') ||
      isCollectionCacheFresh(sid, 'settings_bundle', DEFAULT_SETTINGS_CACHE_TTL_MS))
  ) {
    return cached;
  }

  const [settingsDocs, storeSettingsDocs] = await Promise.all([
    fetchCollectionWithFallback<any>(
      getScopedCollectionPath('settings', sid),
      'fetching store settings bundle',
      { bypassQuotaLock: options?.bypassQuotaLock, allowManual: options?.allowManual, limitCount: 25 }
    ).catch(() => []),
    fetchCollectionWithFallback<any>(
      getScopedCollectionPath('store_settings', sid),
      'fetching store security & M-Pesa bundle',
      { bypassQuotaLock: options?.bypassQuotaLock, allowManual: options?.allowManual, limitCount: 25 }
    ).catch(() => []),
  ]);

  const bundle: StoreSettingsBundle = { ...(cached || {}) };
  settingsDocs.forEach((d: any) => {
    if (d?.id === 'transaction') bundle.transaction = d;
    if (d?.id === 'shop_controls') bundle.shop_controls = d;
    if (d?.id === 'item') bundle.item = d;
    if (d?.id === 'general') bundle.general = d;
  });
  storeSettingsDocs.forEach((d: any) => {
    if (d?.id === 'security_config') bundle.security_config = d as StoreSecurityConfig;
    if (d?.id === 'mpesa_config') bundle.mpesa_config = d;
  });

  saveCachedSettingsBundle(sid, bundle);
  markFetchedThisSession(sid, 'settings_bundle');
  markLocalCachePresent(sid, 'settings_bundle');
  markCollectionSynced(sid, 'settings_bundle');
  return bundle;
}

// ---------------- USERS (STAFF & WORKERS) SESSION-GATED SYNC ----------------

export function subscribeToUsers(
  onUpdate: (users: User[]) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  return subscribeOneShotCollection<User>({
    storeId,
    subCollectionName: 'users',
    localStorageKey: 'retail_pos_users',
    operationLabel: 'fetching staff users from Cloud Firestore',
    onUpdate,
    onError,
  });
}

function buildWorkerEmailAccessEntry(
  user: User,
  storeId: string
): { emailKey: string; payload: Record<string, any> } | null {
  const emailKey = normalizeWorkerEmailKey(user.email);
  if (
    !emailKey ||
    !emailKey.includes('@') ||
    emailKey.length > 128 ||
    /[\\/]/.test(emailKey)
  ) {
    return null;
  }
  const normalizedRoles =
    Array.isArray(user.roles) && user.roles.length > 0
      ? user.roles
      : [user.role || 'Cashier'];
  return {
    emailKey,
    payload: {
      email: emailKey,
      workerId: user.id,
      name: (user.name || '').trim() || emailKey.split('@')[0] || 'Staff',
      role: user.role || normalizedRoles[0] || 'Cashier',
      roles: normalizedRoles,
      status: user.status === 'inactive' ? 'inactive' : 'active',
      storeId,
      updatedAt: user.updatedAt || new Date().toISOString(),
    },
  };
}

function mergeWorkerRecordLists(...lists: User[][]): User[] {
  const byId = new Map<string, User>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue;
      const fallbackId = String(
        raw.id ||
          (raw.email ? `email-${normalizeWorkerEmailKey(raw.email)}` : '') ||
          (raw.name ? `name-${String(raw.name).trim().toLowerCase()}` : '')
      ).trim();
      if (!fallbackId) continue;
      const item: User = raw.id ? raw : { ...raw, id: fallbackId };
      const prev = byId.get(fallbackId);
      if (!prev) {
        byId.set(fallbackId, item);
        continue;
      }
      const prevTs = prev.updatedAt ? Date.parse(prev.updatedAt) : 0;
      const nextTs = item.updatedAt ? Date.parse(item.updatedAt) : 0;
      const pickItem = !Number.isNaN(nextTs) && (Number.isNaN(prevTs) || nextTs >= prevTs);
      const winner = pickItem ? item : prev;
      const loser = pickItem ? prev : item;
      const mergedFinancialPerms =
        winner.financialPermissions || loser.financialPermissions
          ? {
              ...(loser.financialPermissions || {}),
              ...(winner.financialPermissions || {}),
            }
          : undefined;
      const mergedPerms =
        winner.permissions || loser.permissions
          ? {
              ...(loser.permissions || {}),
              ...(winner.permissions || {}),
            }
          : undefined;
      byId.set(fallbackId, {
        ...loser,
        ...winner,
        ...(mergedPerms ? { permissions: mergedPerms } : {}),
        ...(mergedFinancialPerms ? { financialPermissions: mergedFinancialPerms } : {}),
      });
    }
  }
  return Array.from(byId.values());
}

function buildCompactStoreWorkersArray(users: User[]): Array<Record<string, any>> {
  const nowIso = new Date().toISOString();
  const compact: Array<Record<string, any>> = [];
  for (const u of users) {
    if (!u || !u.id) continue;
    const roles =
      Array.isArray(u.roles) && u.roles.length > 0
        ? u.roles
        : Array.isArray(u.assignedRoles) && u.assignedRoles.length > 0
        ? u.assignedRoles
        : [u.role || 'Cashier'];
    const entry = cleanForFirestore({
      id: u.id,
      name: u.name || '',
      ...(u.username ? { username: u.username } : {}),
      ...(u.phone ? { phone: u.phone } : {}),
      ...(u.email ? { email: u.email } : {}),
      pin: u.pin || '',
      role: u.role || roles[0] || 'Cashier',
      roles,
      assignedRoles: roles,
      status: u.status === 'inactive' ? 'inactive' : 'active',
      ...(u.permissions ? { permissions: u.permissions } : {}),
      ...(u.financialPermissions ? { financialPermissions: u.financialPermissions } : {}),
      canViewPreviousSales: Boolean(
        u.financialPermissions?.canViewPreviousSales ?? u.canViewPreviousSales ?? false
      ),
      canViewAccountBalance: Boolean(
        u.financialPermissions?.canViewAccountBalance ?? u.canViewAccountBalance ?? false
      ),
      canViewTotalRevenue: Boolean(
        u.financialPermissions?.canViewTotalRevenue ?? u.canViewTotalRevenue ?? false
      ),
      canViewAllReports: Boolean(
        u.financialPermissions?.canViewAllReports ?? u.canViewAllReports ?? false
      ),
      canViewDateRanges: Boolean(
        u.financialPermissions?.canViewDateRanges ?? u.canViewDateRanges ?? false
      ),
      canExportReports: Boolean(
        u.financialPermissions?.canExportReports ?? u.canExportReports ?? false
      ),
      canViewCreditCustomers: Boolean(
        u.financialPermissions?.canViewCreditCustomers ?? u.canViewCreditCustomers ?? false
      ),
      canViewSupplierBills: Boolean(
        u.financialPermissions?.canViewSupplierBills ?? u.canViewSupplierBills ?? false
      ),
      canDeleteSupplierBills: Boolean(
        u.financialPermissions?.canDeleteSupplierBills ?? u.canDeleteSupplierBills ?? false
      ),
      canViewSupplierBalances: Boolean(
        u.financialPermissions?.canViewSupplierBalances ?? u.canViewSupplierBalances ?? false
      ),
      canCreatePurchaseOrders: Boolean(
        u.financialPermissions?.canCreatePurchaseOrders ?? u.canCreatePurchaseOrders ?? false
      ),
      canRecordSupplierPayments: Boolean(
        u.financialPermissions?.canRecordSupplierPayments ?? u.canRecordSupplierPayments ?? false
      ),
      canBulkImportProducts: Boolean(
        u.financialPermissions?.canBulkImportProducts ?? u.canBulkImportProducts ?? false
      ),
      canQuickRestock: Boolean(
        u.financialPermissions?.canQuickRestock ?? u.canQuickRestock ?? false
      ),
      canPerformStockCounts: Boolean(
        u.financialPermissions?.canPerformStockCounts ?? u.canPerformStockCounts ?? false
      ),
      canViewAllStockLogs: Boolean(
        u.financialPermissions?.canViewAllStockLogs ?? u.canViewAllStockLogs ?? false
      ),
      canApplyDiscounts: Boolean(
        u.financialPermissions?.canApplyDiscounts ?? u.canApplyDiscounts ?? false
      ),
      ...(u.commissionRate !== undefined ? { commissionRate: u.commissionRate } : {}),
      ...(u.commissionType ? { commissionType: u.commissionType } : {}),
      ...(u.payType ? { payType: u.payType } : {}),
      ...(u.basePayRate !== undefined ? { basePayRate: u.basePayRate } : {}),
      updatedAt: u.updatedAt || nowIso,
    });
    compact.push(entry);
  }
  return compact;
}

async function fetchStoreWorkersArrayDirect(
  storeId: string,
  timeoutMs: number = 5000
): Promise<User[]> {
  const sid = (storeId || '').trim();
  if (!sid || isUnauthenticatedScope(sid) || isClientDemoScope(sid)) return [];
  if (!canAttemptUnauthenticatedCloudRead()) return [];

  const extractWorkers = (raw: any): User[] => {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.workers)) return [];
    return raw.workers.filter((w: any) => w && typeof w === 'object');
  };

  try {
    const snap = await withFirestoreTimeout(
      getDoc(doc(db, 'stores', sid)),
      `reading workers roster on store ${sid}`,
      timeoutMs
    );
    if (!snap.exists()) return [];
    return extractWorkers(snap.data());
  } catch (err) {
    if (
      !isQuotaExceededError(err) &&
      isTransportStallError(err) &&
      firebaseConfig.projectId &&
      firebaseConfig.apiKey
    ) {
      try {
        const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || MANAGED_FIRESTORE_DATABASE_ID);
        const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          firebaseConfig.projectId
        )}/databases/${dbId}/documents/stores/${encodeURIComponent(sid)}?key=${encodeURIComponent(
          firebaseConfig.apiKey
        )}`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch(endpoint, { method: 'GET', signal: controller.signal });
          if (res.ok) {
            const d = await res.json();
            const decoded: Record<string, any> = {};
            if (d?.fields && typeof d.fields === 'object') {
              for (const [k, v] of Object.entries(d.fields)) {
                decoded[k] = decodeFirestoreRestValue(v);
              }
            }
            return extractWorkers(decoded);
          }
        } finally {
          clearTimeout(timer);
        }
      } catch {}
    }
    return [];
  }
}

async function syncWorkersArrayOnStoreDoc(
  sid: string,
  usersList: User[]
): Promise<void> {
  if (!sid || isUnauthenticatedScope(sid) || isClientDemoScope(sid)) return;
  if (!auth.currentUser || !isAuthorizedCloudUser(auth.currentUser)) return;
  const payload = cleanForFirestore({
    workers: buildCompactStoreWorkersArray(usersList),
    workersUpdatedAt: new Date().toISOString(),
  });
  try {
    await withFirestoreTimeout(
      updateDoc(doc(db, 'stores', sid), payload),
      `syncing workers roster on store ${sid}`,
      6000
    );
  } catch (err: any) {
    const msg = String(err?.message || err || '').toLowerCase();
    if (msg.includes('not-found') || msg.includes('no document to update')) {
      return;
    }
    if (
      !isQuotaExceededError(err) &&
      isTransportStallError(err) &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      try {
        await commitDocOperationsViaRest(
          [
            {
              type: 'set',
              collectionPath: 'stores',
              docId: sid,
              data: payload,
              requireExists: true,
            },
          ],
          `syncing workers roster on store ${sid}`
        );
      } catch {}
    }
  }
}

export async function saveUserToCloud(user: User, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('users', sid)}/${user.id}`;
  const stampedUser: User = {
    ...user,
    canViewTodaySales: Boolean(
      user.financialPermissions?.canViewTodaySales ?? user.canViewTodaySales ?? true
    ),
    canViewPreviousSales: Boolean(
      user.financialPermissions?.canViewPreviousSales ?? user.canViewPreviousSales ?? false
    ),
    canViewAccountBalance: Boolean(
      user.financialPermissions?.canViewAccountBalance ?? user.canViewAccountBalance ?? false
    ),
    canViewTotalRevenue: Boolean(
      user.financialPermissions?.canViewTotalRevenue ?? user.canViewTotalRevenue ?? false
    ),
    canViewAllReports: Boolean(
      user.financialPermissions?.canViewAllReports ?? user.canViewAllReports ?? false
    ),
    canViewDateRanges: Boolean(
      user.financialPermissions?.canViewDateRanges ?? user.canViewDateRanges ?? false
    ),
    canExportReports: Boolean(
      user.financialPermissions?.canExportReports ?? user.canExportReports ?? false
    ),
    canViewCreditCustomers: Boolean(
      user.financialPermissions?.canViewCreditCustomers ?? user.canViewCreditCustomers ?? false
    ),
    canViewSupplierBills: Boolean(
      user.financialPermissions?.canViewSupplierBills ?? user.canViewSupplierBills ?? false
    ),
    canDeleteSupplierBills: Boolean(
      user.financialPermissions?.canDeleteSupplierBills ?? user.canDeleteSupplierBills ?? false
    ),
    canViewSupplierBalances: Boolean(
      user.financialPermissions?.canViewSupplierBalances ?? user.canViewSupplierBalances ?? false
    ),
    canCreatePurchaseOrders: Boolean(
      user.financialPermissions?.canCreatePurchaseOrders ?? user.canCreatePurchaseOrders ?? false
    ),
    canRecordSupplierPayments: Boolean(
      user.financialPermissions?.canRecordSupplierPayments ?? user.canRecordSupplierPayments ?? false
    ),
    canBulkImportProducts: Boolean(
      user.financialPermissions?.canBulkImportProducts ?? user.canBulkImportProducts ?? false
    ),
    canQuickRestock: Boolean(
      user.financialPermissions?.canQuickRestock ?? user.canQuickRestock ?? false
    ),
    canPerformStockCounts: Boolean(
      user.financialPermissions?.canPerformStockCounts ?? user.canPerformStockCounts ?? false
    ),
    canViewAllStockLogs: Boolean(
      user.financialPermissions?.canViewAllStockLogs ?? user.canViewAllStockLogs ?? false
    ),
    canApplyDiscounts: Boolean(
      user.financialPermissions?.canApplyDiscounts ?? user.canApplyDiscounts ?? false
    ),
    requireReferenceForDigitalSales: Boolean(
      user.financialPermissions?.requireReferenceForDigitalSales ??
        user.requireReferenceForDigitalSales ??
        false
    ),
    updatedAt: user.updatedAt || new Date().toISOString(),
  };
  const cachedRoster = readCachedLocalArray<User>('retail_pos_users', sid);
  const previousUser = cachedRoster.find((u) => u.id === user.id);
  const previousEmailKey = previousUser ? normalizeWorkerEmailKey(previousUser.email) : '';
  const nextEmailEntry = buildWorkerEmailAccessEntry(stampedUser, sid);

  const shouldDeletePreviousEmail =
    Boolean(previousEmailKey) &&
    previousEmailKey.includes('@') &&
    previousEmailKey.length <= 128 &&
    !/[\\/]/.test(previousEmailKey) &&
    previousEmailKey !== (nextEmailEntry?.emailKey || '');

  const buildNextStoreWorkersRoster = async (): Promise<User[]> => {
    const localWithSaved = mergeWorkerRecordLists(cachedRoster, [stampedUser]);
    if (localWithSaved.length > 1) return localWithSaved;
    const remoteStoreWorkers = await fetchStoreWorkersArrayDirect(sid, 3000).catch(() => []);
    return mergeWorkerRecordLists(remoteStoreWorkers, localWithSaved);
  };

  try {
    const batch = writeBatch(db);
    const cleaned = cleanForFirestore(stampedUser);
    batch.set(getScopedDocRef('users', user.id, sid), cleaned, { merge: true });
    batch.set(getScopedDocRef('workers', user.id, sid), cleaned, { merge: true });

    if (nextEmailEntry) {
      batch.set(
        getScopedDocRef('worker_emails', nextEmailEntry.emailKey, sid),
        cleanForFirestore(nextEmailEntry.payload),
        { merge: true }
      );
    }
    if (shouldDeletePreviousEmail) {
      batch.delete(getScopedDocRef('worker_emails', previousEmailKey, sid));
    }

    await withFirestoreTimeout(
      batch.commit(),
      `saving staff user ${user.name || user.id}`,
      7000
    );
    upsertCachedCollectionItem(sid, 'users', stampedUser);
    invalidateSessionWorkerCache(sid, user.id, user.email);
    if (previousEmailKey) invalidateSessionWorkerCache(sid, null, previousEmailKey);
    const nextRoster = await buildNextStoreWorkersRoster();
    await syncWorkersArrayOnStoreDoc(sid, nextRoster);
  } catch (error) {
    if (
      !isQuotaExceededError(error) &&
      isTransportStallError(error) &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      try {
        const cleaned = cleanForFirestore(stampedUser);
        const restOps: RestWriteOperation[] = [
          { type: 'set', collectionPath: `stores/${sid}/users`, docId: user.id, data: cleaned },
          { type: 'set', collectionPath: `stores/${sid}/workers`, docId: user.id, data: cleaned },
        ];
        if (nextEmailEntry) {
          restOps.push({
            type: 'set',
            collectionPath: `stores/${sid}/worker_emails`,
            docId: nextEmailEntry.emailKey,
            data: cleanForFirestore(nextEmailEntry.payload),
          });
        }
        if (shouldDeletePreviousEmail) {
          restOps.push({
            type: 'delete',
            collectionPath: `stores/${sid}/worker_emails`,
            docId: previousEmailKey,
          });
        }
        await commitDocOperationsViaRest(restOps, `saving staff user ${user.name || user.id}`);
        upsertCachedCollectionItem(sid, 'users', stampedUser);
        invalidateSessionWorkerCache(sid, user.id, user.email);
        if (previousEmailKey) invalidateSessionWorkerCache(sid, null, previousEmailKey);
        const nextRoster = await buildNextStoreWorkersRoster();
        await syncWorkersArrayOnStoreDoc(sid, nextRoster);
        return;
      } catch (restErr) {
        handleFirestoreError(restErr, OperationType.WRITE, path);
        throw restErr;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteUserFromCloud(userId: string, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('users', sid)}/${userId}`;
  const cachedRoster = readCachedLocalArray<User>('retail_pos_users', sid);
  const previousUser = cachedRoster.find((u) => u.id === userId);
  const previousEmailKey = previousUser ? normalizeWorkerEmailKey(previousUser.email) : '';
  const shouldDeleteEmail =
    Boolean(previousEmailKey) &&
    previousEmailKey.includes('@') &&
    previousEmailKey.length <= 128 &&
    !/[\\/]/.test(previousEmailKey);
  const syncStoreWorkersAfterDelete = async () => {
    const remaining = cachedRoster.filter((u) => u.id !== userId);
    if (remaining.length > 0) {
      await syncWorkersArrayOnStoreDoc(sid, remaining);
      return;
    }
    const remoteStoreWorkers = await fetchStoreWorkersArrayDirect(sid, 3000).catch(() => []);
    if (remoteStoreWorkers.length > 0) {
      await syncWorkersArrayOnStoreDoc(
        sid,
        remoteStoreWorkers.filter((u) => u.id !== userId)
      );
    }
  };
  try {
    const batch = writeBatch(db);
    batch.delete(getScopedDocRef('users', userId, sid));
    batch.delete(getScopedDocRef('workers', userId, sid));
    if (shouldDeleteEmail) {
      batch.delete(getScopedDocRef('worker_emails', previousEmailKey, sid));
    }
    await withFirestoreTimeout(batch.commit(), `deleting staff user ${userId}`, 7000);
    removeCachedCollectionItem(sid, 'users', userId);
    invalidateSessionWorkerCache(sid, userId, previousEmailKey || null);
    await syncStoreWorkersAfterDelete();
  } catch (error) {
    if (
      !isQuotaExceededError(error) &&
      isTransportStallError(error) &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      try {
        const restOps: RestWriteOperation[] = [
          { type: 'delete', collectionPath: `stores/${sid}/users`, docId: userId },
          { type: 'delete', collectionPath: `stores/${sid}/workers`, docId: userId },
        ];
        if (shouldDeleteEmail) {
          restOps.push({
            type: 'delete',
            collectionPath: `stores/${sid}/worker_emails`,
            docId: previousEmailKey,
          });
        }
        await commitDocOperationsViaRest(restOps, `deleting staff user ${userId}`);
        removeCachedCollectionItem(sid, 'users', userId);
        invalidateSessionWorkerCache(sid, userId, previousEmailKey || null);
        await syncStoreWorkersAfterDelete();
        return;
      } catch (restErr) {
        handleFirestoreError(restErr, OperationType.DELETE, path);
        throw restErr;
      }
    }
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function syncAllWorkersToCloudAccess(
  users: User[],
  storeId?: string
): Promise<number> {
  if (!users || users.length === 0) return 0;
  if (!canAttemptCloudRead()) return 0;
  let sid: string;
  try {
    sid = resolveCloudStoreId(storeId);
  } catch {
    return 0;
  }
  hydratePersistedWorkerStamps(sid);
  const nowIso = new Date().toISOString();
  const changedUsers: User[] = [];
  const rosterParts: string[] = [];
  for (const rawUser of users) {
    if (!rawUser?.id) continue;
    const accessStamp = `${rawUser.updatedAt || ''}::${rawUser.role || ''}::${rawUser.email || ''}::${rawUser.status || ''}::${rawUser.pin || ''}`;
    rosterParts.push(`${rawUser.id}:${accessStamp}`);
    const key = `${sid}::${rawUser.id}`;
    if (sessionSyncedWorkerAccessStamps.get(key) === accessStamp) {
      continue;
    }
    changedUsers.push(rawUser);
  }
  const rosterHash = rosterParts.sort().join('|');
  if (changedUsers.length === 0 && sessionSyncedWorkerRosterHash.get(sid) === rosterHash) {
    return 0;
  }

  let synced = 0;
  let useRestFallback = false;
  const CHUNK_SIZE = 100;
  for (let i = 0; i < changedUsers.length; i += CHUNK_SIZE) {
    const chunk = changedUsers.slice(i, i + CHUNK_SIZE);
    const restOps: RestWriteOperation[] = [];
    const batch = writeBatch(db);
    let chunkCount = 0;
    for (const rawUser of chunk) {
      if (!rawUser?.id) continue;
      const stamped: User = { ...rawUser, updatedAt: rawUser.updatedAt || nowIso };
      const cleanedUser = cleanForFirestore(stamped);
      batch.set(getScopedDocRef('workers', stamped.id, sid), cleanedUser, { merge: true });
      restOps.push({
        type: 'set',
        collectionPath: `stores/${sid}/workers`,
        docId: stamped.id,
        data: cleanedUser,
      });
      const emailEntry = buildWorkerEmailAccessEntry(stamped, sid);
      if (emailEntry) {
        const cleanedEmail = cleanForFirestore(emailEntry.payload);
        batch.set(
          getScopedDocRef('worker_emails', emailEntry.emailKey, sid),
          cleanedEmail,
          { merge: true }
        );
        restOps.push({
          type: 'set',
          collectionPath: `stores/${sid}/worker_emails`,
          docId: emailEntry.emailKey,
          data: cleanedEmail,
        });
      }
      chunkCount += 1;
    }
    if (chunkCount === 0) continue;

    if (useRestFallback) {
      try {
        await commitDocOperationsViaRest(restOps, 'syncing worker access directory');
        synced += chunkCount;
        chunk.forEach((rawUser) => {
          if (!rawUser?.id) return;
          const accessStamp = `${rawUser.updatedAt || ''}::${rawUser.role || ''}::${rawUser.email || ''}::${rawUser.status || ''}::${rawUser.pin || ''}`;
          sessionSyncedWorkerAccessStamps.set(`${sid}::${rawUser.id}`, accessStamp);
        });
        persistWorkerStampsForStore(sid);
      } catch (restErr) {
        console.warn('[syncAllWorkersToCloudAccess] REST sync skipped:', restErr);
        break;
      }
      continue;
    }

    try {
      await withFirestoreTimeout(batch.commit(), 'syncing worker access directory', 7000);
      synced += chunkCount;
      chunk.forEach((rawUser) => {
        if (!rawUser?.id) return;
        const accessStamp = `${rawUser.updatedAt || ''}::${rawUser.role || ''}::${rawUser.email || ''}::${rawUser.status || ''}::${rawUser.pin || ''}`;
        sessionSyncedWorkerAccessStamps.set(`${sid}::${rawUser.id}`, accessStamp);
      });
      persistWorkerStampsForStore(sid);
    } catch (err) {
      if (!isQuotaExceededError(err) && isTransportStallError(err) && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          await commitDocOperationsViaRest(restOps, 'syncing worker access directory');
          useRestFallback = true;
          synced += chunkCount;
          chunk.forEach((rawUser) => {
            if (!rawUser?.id) return;
            const accessStamp = `${rawUser.updatedAt || ''}::${rawUser.role || ''}::${rawUser.email || ''}::${rawUser.status || ''}::${rawUser.pin || ''}`;
            sessionSyncedWorkerAccessStamps.set(`${sid}::${rawUser.id}`, accessStamp);
          });
          persistWorkerStampsForStore(sid);
          continue;
        } catch (restErr) {
          console.warn('[syncAllWorkersToCloudAccess] REST fallback failed:', restErr);
          break;
        }
      }
      console.warn('[syncAllWorkersToCloudAccess] Batch sync skipped:', err);
      break;
    }
  }
  if (sessionSyncedWorkerRosterHash.get(sid) !== rosterHash) {
    await syncWorkersArrayOnStoreDoc(sid, users);
    sessionSyncedWorkerRosterHash.set(sid, rosterHash);
    persistWorkerStampsForStore(sid);
  }
  return synced;
}

export async function bulkUploadUsersToCloud(users: User[], storeId?: string): Promise<number> {
  if (!users || users.length === 0) return 0;
  const nowIso = new Date().toISOString();
  try {
    const count = await batchSaveCollectionToCloud(
      'users',
      users,
      (u) => cleanForFirestore({ ...u, updatedAt: u.updatedAt || nowIso }),
      undefined,
      storeId
    );
    await syncAllWorkersToCloudAccess(users, storeId);
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${getScopedCollectionPath('users', storeId)}/batch`);
    throw error;
  }
}

export async function fetchUsersFromCloud(
  storeId?: string,
  options?: CloudFetchOptions
): Promise<User[]> {
  const loaded = await fetchCachedStoreCollection<User>(
    'users',
    'retail_pos_users',
    'fetching staff users from Cloud Firestore',
    storeId,
    options
  );
  return normalizeUsersList(loaded);
}

export async function fetchWorkersFromCloud(storeId: string): Promise<User[]> {
  const sid = resolveCloudStoreId(storeId);
  if (!canAttemptCloudRead()) {
    return normalizeUsersList(readCachedLocalArray<User>('retail_pos_users', sid));
  }
  try {
    const snap = await withFirestoreTimeout(
      getDocs(query(getScopedCollectionRef('workers', sid), limit(100))),
      'fetching store worker roster',
      6000
    );
    recordDevFirestoreRead({
      collection: `stores/${sid}/workers`,
      docsCount: snap.size,
      source: 'fetchWorkersFromCloud',
      mode: 'bounded',
    });
    const items = snap.docs.map((d) => ({ ...(d.data() as any), id: d.id } as User));
    return normalizeUsersList(items);
  } catch {
    return fetchUsersFromCloud(sid, { forceRefresh: false, limitCount: 100 }).catch(() => []);
  }
}

/**
 * Quota-safe targeted single-worker fetch for refreshing an active worker's latest
 * permissions (e.g., View total sales amount) on launch or sync without pulling whole collections.
 */
export async function fetchSingleWorkerFromCloud(
  storeId: string,
  workerId?: string | null,
  workerEmail?: string | null,
  options?: { forceRefresh?: boolean }
): Promise<User | null> {
  const sid = (storeId || '').trim();
  const cleanId = (workerId || '').trim();
  const cleanEmailKey = normalizeWorkerEmailKey(workerEmail);
  if (!sid || isUnauthenticatedScope(sid) || isClientDemoScope(sid)) return null;

  const cacheKey = cleanId || cleanEmailKey;
  if (cacheKey && !options?.forceRefresh) {
    const cached = readSessionWorkerCache(sid, cacheKey);
    if (cached.hit) return cached.user;
  }

  if (!canAttemptUnauthenticatedCloudRead()) return null;

  const saveAndReturn = (resolved: User | null): User | null => {
    if (cacheKey) writeSessionWorkerCache(sid, cacheKey, resolved);
    if (resolved?.id && resolved.id !== cacheKey) {
      writeSessionWorkerCache(sid, resolved.id, resolved);
    }
    const resolvedEmailKey = resolved?.email ? normalizeWorkerEmailKey(resolved.email) : '';
    if (resolvedEmailKey && resolvedEmailKey !== cacheKey) {
      writeSessionWorkerCache(sid, resolvedEmailKey, resolved);
    }
    return resolved;
  };

  if (cleanId && cleanId.length <= 128 && !/[\\/]/.test(cleanId)) {
    // Read workers/{id} FIRST (1 read instead of 2 parallel workers+users reads)
    const workerSnap = await withFirestoreTimeout(
      getDoc(doc(db, 'stores', sid, 'workers', cleanId)),
      'refreshing worker permissions',
      4500
    ).catch(() => null);
    if (workerSnap && workerSnap.exists()) {
      const workerDoc = { ...(workerSnap.data() as any), id: workerSnap.id } as User;
      const normalized = normalizeUsersList([workerDoc]);
      return saveAndReturn(normalized[0] || workerDoc);
    }

    // Fallback to users/{id} only if workers/{id} is absent
    const userSnap = await withFirestoreTimeout(
      getDoc(doc(db, 'stores', sid, 'users', cleanId)),
      'refreshing worker profile',
      4500
    ).catch(() => null);
    if (userSnap && userSnap.exists()) {
      const userDoc = { ...(userSnap.data() as any), id: userSnap.id } as User;
      const normalized = normalizeUsersList([userDoc]);
      return saveAndReturn(normalized[0] || userDoc);
    }
  }

  const storeWorkers = await fetchStoreWorkersArrayDirect(sid, 4500).catch(() => [] as User[]);
  if (storeWorkers.length > 0) {
    const normalized = normalizeUsersList(storeWorkers);
    const matched =
      (cleanId ? normalized.find((u) => u.id === cleanId) : undefined) ||
      (cleanEmailKey
        ? normalized.find((u) => normalizeWorkerEmailKey(u.email) === cleanEmailKey)
        : undefined);
    if (matched) return saveAndReturn(matched);
  }

  return saveAndReturn(null);
}

export function cacheTenantArrayLocally<T extends { id?: string }>(
  baseKey: string,
  storeId: string,
  items: T[],
  channelName?: string
): void {
  const sid = (storeId || '').trim();
  if (!sid || isUnauthenticatedScope(sid) || isClientDemoScope(sid)) return;
  const resolvedKey = resolveTenantStorageKey(baseKey, sid);
  const cleanItems = Array.isArray(items) ? items : [];
  try {
    saveToIDB(resolvedKey, cleanItems);
    if (baseKey === 'retail_pos_products') {
      saveAllProductImagesToIndexedDB(cleanItems as any[]).catch(() => {});
    }
  } catch {}
  try {
    let forLocalStorage: any[] = cleanItems;
    if (baseKey === 'retail_pos_products') {
      // Never strip permanent Firebase Storage https:// URLs (they are typically 210-260+ chars)!
      // Only omit raw data: URIs and ephemeral blob: URLs from the small localStorage mirror (full images stay in IndexedDB).
      forLocalStorage = cleanItems.map((p: any) =>
        p &&
        typeof p === 'object' &&
        typeof p.imageUrl === 'string' &&
        (p.imageUrl.startsWith('data:') || isTemporaryBlobUrl(p.imageUrl))
          ? { ...p, imageUrl: '' }
          : p
      );
    }
    const serialized = JSON.stringify(forLocalStorage);
    if (serialized.length <= 50000 || baseKey === 'retail_pos_users') {
      safeSetRawItem(resolvedKey, serialized);
    }
    markScopedStorageReady(sid);
  } catch {}
  if (channelName) {
    setMemoryCachedCollection(sid, channelName, cleanItems);
    markFetchedThisSession(sid, channelName);
    markLocalCachePresent(sid, channelName);
    markCollectionSynced(sid, channelName);
  }
}

async function fetchStoreProfileDocumentDirect(
  storeId: string,
  timeoutMs: number = 5000
): Promise<StoreSubscriptionProfile | null> {
  const sid = (storeId || '').trim();
  if (!sid || isUnauthenticatedScope(sid) || isClientDemoScope(sid)) return null;
  if (!canAttemptUnauthenticatedCloudRead()) {
    return readLocalCachedStoreProfile(sid);
  }

  const normalizeRawStore = (docId: string, raw: any): StoreSubscriptionProfile => {
    const resolvedBusinessType = raw?.businessType || raw?.profile?.businessType;
    const resolvedBusinessTypes = Array.isArray(raw?.businessTypes)
      ? raw.businessTypes
      : Array.isArray(raw?.storeSettings?.businessTypes)
      ? raw.storeSettings.businessTypes
      : undefined;
    const resolvedCustomBusinessLines = Array.isArray(raw?.customBusinessLines)
      ? raw.customBusinessLines
      : Array.isArray(raw?.storeSettings?.customBusinessLines)
      ? raw.storeSettings.customBusinessLines
      : undefined;
    return normalizeStoreProfileRecord({
      id: docId,
      ...raw,
      ...(resolvedBusinessType ? { businessType: resolvedBusinessType } : {}),
      ...(resolvedBusinessTypes ? { businessTypes: resolvedBusinessTypes } : {}),
      ...(resolvedCustomBusinessLines
        ? { customBusinessLines: resolvedCustomBusinessLines }
        : {}),
    });
  };

  try {
    const snap = await withFirestoreTimeout(
      getDoc(doc(db, 'stores', sid)),
      `fetching invited store profile ${sid}`,
      timeoutMs
    );
    if (!snap.exists()) return null;
    const profile = normalizeRawStore(snap.id, snap.data() as any);
    writeLocalCachedStoreProfile(sid, profile);
    storeProfileMemoryCache.set(sid, { profile, fetchedAt: Date.now() });
    markFetchedThisSession(sid, 'store_profile');
    markLocalCachePresent(sid, 'store_profile');
    markCollectionSynced(sid, 'store_profile');
    return profile;
  } catch (err) {
    if (!isQuotaExceededError(err) && isTransportStallError(err) && firebaseConfig.projectId && firebaseConfig.apiKey) {
      try {
        const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || MANAGED_FIRESTORE_DATABASE_ID);
        const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          firebaseConfig.projectId
        )}/databases/${dbId}/documents/stores/${encodeURIComponent(sid)}?key=${encodeURIComponent(
          firebaseConfig.apiKey
        )}`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch(endpoint, { method: 'GET', signal: controller.signal });
          if (res.ok) {
            const d = await res.json();
            const decoded: Record<string, any> = {};
            if (d?.fields && typeof d.fields === 'object') {
              for (const [k, v] of Object.entries(d.fields)) {
                decoded[k] = decodeFirestoreRestValue(v);
              }
            }
            const profile = normalizeRawStore(sid, decoded);
            writeLocalCachedStoreProfile(sid, profile);
            storeProfileMemoryCache.set(sid, { profile, fetchedAt: Date.now() });
            markFetchedThisSession(sid, 'store_profile');
            markLocalCachePresent(sid, 'store_profile');
            markCollectionSynced(sid, 'store_profile');
            return profile;
          }
        } finally {
          clearTimeout(timer);
        }
      } catch {}
    }
    return readLocalCachedStoreProfile(sid);
  }
}

export interface DirectCloudPinVerificationResult {
  ok: boolean;
  user?: User;
  roster: User[];
  error?: string;
  errorCode?: 'offline' | 'quota' | 'empty_roster' | 'not_found' | 'wrong_pin' | 'network';
}

export async function verifyWorkerPinDirectlyFromCloud(params: {
  storeId: string;
  workerName: string;
  pin: string;
  preferredWorkerId?: string;
  timeoutMs?: number;
}): Promise<DirectCloudPinVerificationResult> {
  const sid = (params.storeId || '').trim();
  if (!sid || isUnauthenticatedScope(sid) || isClientDemoScope(sid)) {
    return {
      ok: false,
      roster: [],
      errorCode: 'empty_roster',
      error: 'Missing valid store invite ID. Please open the invite link shared by the shop owner.',
    };
  }
  if (!getIsOnline() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return {
      ok: false,
      roster: [],
      errorCode: 'offline',
      error:
        'You appear offline and no staff roster is cached on this device yet. Connect to mobile data or Wi-Fi and try again.',
    };
  }
  if (getIsQuotaExceeded()) {
    return {
      ok: false,
      roster: [],
      errorCode: 'quota',
      error: 'Cloud read limit reached temporarily. Please sign in with your authorized Google email or try again later.',
    };
  }

  const readTimeout = params.timeoutMs && params.timeoutMs > 0 ? params.timeoutMs : 6000;
  let workersFetchFailed = false;
  let usersFetchFailed = false;

  const [workersList, storeDocWorkers] = await Promise.all([
    fetchCollectionWithFallback<User>(
      `stores/${sid}/workers`,
      'verifying staff PIN against store worker roster',
      { limitCount: 100, allowUnauthenticated: true, timeoutMs: readTimeout }
    ).catch(() => {
      workersFetchFailed = true;
      return [] as User[];
    }),
    fetchStoreWorkersArrayDirect(sid, readTimeout).catch(() => [] as User[]),
  ]);

  const initialRoster = normalizeUsersList(
    mergeWorkerRecordLists(storeDocWorkers, workersList)
  );
  if (initialRoster.length > 0) {
    const initialCheck = verifyWorkerPinInRoster({
      users: initialRoster,
      workerName: params.workerName,
      pin: params.pin,
      preferredWorkerId: params.preferredWorkerId,
    });
    if (initialCheck.ok && initialCheck.user) {
      cacheTenantArrayLocally('retail_pos_users', sid, initialRoster, 'users');
      return {
        ok: true,
        user: initialCheck.user,
        roster: initialRoster,
      };
    }
  }

  // Fallback / merge with stores/{storeId}/users if workers subcollection + store doc array were empty or missed a newer worker
  const usersFallback = await fetchCollectionWithFallback<User>(
    `stores/${sid}/users`,
    'verifying staff PIN against store user directory',
    { limitCount: 100, allowUnauthenticated: true, timeoutMs: readTimeout }
  ).catch(() => {
    usersFetchFailed = true;
    return [] as User[];
  });

  const roster = normalizeUsersList(
    mergeWorkerRecordLists(usersFallback, storeDocWorkers, workersList)
  );
  if (roster.length === 0) {
    if (workersFetchFailed && usersFetchFailed) {
      return {
        ok: false,
        roster: [],
        errorCode: 'network',
        error:
          'Could not reach the shop staff directory right now. Please check your internet connection or try again in a moment.',
      };
    }
    return {
      ok: false,
      roster: [],
      errorCode: 'empty_roster',
      error:
        'No active staff members with a PIN were found for this shop yet. Ask the shop owner to add your Worker Name and 4-digit PIN under Workers & Loans.',
    };
  }

  const pinCheck = verifyWorkerPinInRoster({
    users: roster,
    workerName: params.workerName,
    pin: params.pin,
    preferredWorkerId: params.preferredWorkerId,
  });

  if (!pinCheck.ok || !pinCheck.user) {
    return {
      ok: false,
      roster,
      error: pinCheck.error,
      errorCode: pinCheck.error?.toLowerCase().includes('not found') ? 'not_found' : 'wrong_pin',
    };
  }

  cacheTenantArrayLocally('retail_pos_users', sid, roster, 'users');
  return {
    ok: true,
    user: pinCheck.user,
    roster,
  };
}

export async function hydrateStoreCatalogForPinSession(
  storeId: string,
  options?: { timeoutMs?: number }
): Promise<{
  storeProfile: StoreSubscriptionProfile | null;
  products: Product[];
  offers: OfferDeal[];
  bundle: StoreSettingsBundle | null;
}> {
  const sid = (storeId || '').trim();
  const timeoutMs = options?.timeoutMs && options.timeoutMs > 0 ? options.timeoutMs : 6000;
  if (!sid || isUnauthenticatedScope(sid) || isClientDemoScope(sid)) {
    return { storeProfile: null, products: [], offers: [], bundle: null };
  }
  await hydrateSyncMetaFromIDB(sid);
  const cachedProfile = readLocalCachedStoreProfile(sid);
  let cachedProducts = normalizeProductsList(readCachedLocalArray<Product>('retail_pos_products', sid));
  if (cachedProducts.length === 0) {
    for (const scope of resolveLocalStorageScopesForCloud(sid)) {
      try {
        const idbProds = (await getFromIDB(resolveTenantStorageKey('retail_pos_products', scope))) as Product[] | null;
        if (Array.isArray(idbProds) && idbProds.length > 0) {
          cachedProducts = normalizeProductsList(idbProds);
          break;
        }
      } catch {}
    }
  }
  const cachedOffers = readCachedLocalArray<OfferDeal>('retail_pos_offers', sid);
  const cachedBundle = readCachedSettingsBundle(sid);
  const hasCachedProducts = cachedProducts.length > 0 || hasLocalCacheMarker(sid, 'products');
  const hasCachedSettings = Boolean(cachedBundle && hasLocalCacheMarker(sid, 'settings_bundle'));
  const hasCachedOffers = cachedOffers.length > 0 || hasLocalCacheMarker(sid, 'offers');

  if (!canAttemptUnauthenticatedCloudRead()) {
    return {
      storeProfile: cachedProfile,
      products: cachedProducts,
      offers: cachedOffers,
      bundle: cachedBundle,
    };
  }

  const prodCursor = hasCachedProducts
    ? getLastCatalogSync(sid) ||
      getDeltaCursor(sid, 'products') ||
      computeMaxUpdatedAtIso(cachedProducts) ||
      new Date().toISOString()
    : null;
  const isProductsFreshForPin =
    hasCachedProducts && isCollectionCacheFresh(sid, 'products', CATALOG_DELTA_CACHE_TTL_MS);

  const [storeProfile, rawProducts, rawSettingsDocs, rawOffers] = await Promise.all([
    cachedProfile && hasLocalCacheMarker(sid, 'store_profile')
      ? Promise.resolve(cachedProfile)
      : fetchStoreProfileDocumentDirect(sid, timeoutMs).catch(() => cachedProfile),
    isProductsFreshForPin
      ? Promise.resolve([] as Product[])
      : hasCachedProducts
      ? fetchCollectionDeltaSince<Product>(
          'products',
          sid,
          prodCursor || new Date(Date.now() - 2 * 60 * 1000).toISOString(),
          DELTA_QUERY_SAFETY_LIMIT,
          undefined,
          { requireCursor: true }
        ).catch(() => [] as Product[])
      : fetchCollectionWithFallback<Product>(
          `stores/${sid}/products`,
          'caching store product catalog for staff terminal',
          { limitCount: DEFAULT_DELTA_FALLBACK_LIMIT, allowUnauthenticated: true, timeoutMs }
        ).catch(() => [] as Product[]),
    hasCachedSettings
      ? Promise.resolve([] as any[])
      : fetchCollectionWithFallback<any>(
          `stores/${sid}/settings`,
          'caching store settings for staff terminal',
          { limitCount: 20, allowUnauthenticated: true, timeoutMs }
        ).catch(() => [] as any[]),
    hasCachedOffers
      ? Promise.resolve([] as OfferDeal[])
      : fetchCollectionWithFallback<OfferDeal>(
          `stores/${sid}/offers`,
          'caching store offers for staff terminal',
          { limitCount: 50, allowUnauthenticated: true, timeoutMs }
        ).catch(() => [] as OfferDeal[]),
  ]);

  const normalizedDeltaProducts = normalizeProductsList(rawProducts);
  const products =
    hasCachedProducts && normalizedDeltaProducts.length > 0
      ? mergeUniqueById(cachedProducts, normalizedDeltaProducts)
      : normalizedDeltaProducts.length > 0
      ? normalizedDeltaProducts
      : cachedProducts;
  if (products.length > 0) {
    cacheTenantArrayLocally('retail_pos_products', sid, products, 'products');
  } else if (!hasCachedProducts) {
    markLocalCachePresent(sid, 'products');
    recordLastCatalogSync(sid, new Date(Date.now() - 2 * 60 * 1000).toISOString());
    recordDeltaCursor(sid, 'products', new Date(Date.now() - 2 * 60 * 1000).toISOString());
  }

  const offers =
    Array.isArray(rawOffers) && rawOffers.length > 0
      ? rawOffers
      : cachedOffers;
  if (offers.length > 0) {
    cacheTenantArrayLocally('retail_pos_offers', sid, offers, 'offers');
  }

  let bundle: StoreSettingsBundle | null = readCachedSettingsBundle(sid);
  if (Array.isArray(rawSettingsDocs) && rawSettingsDocs.length > 0) {
    const nextBundle: StoreSettingsBundle = { ...(bundle || {}) };
    rawSettingsDocs.forEach((d: any) => {
      if (d?.id === 'transaction') nextBundle.transaction = d;
      if (d?.id === 'shop_controls') nextBundle.shop_controls = d;
      if (d?.id === 'item') nextBundle.item = d;
      if (d?.id === 'general') nextBundle.general = d;
    });
    if (storeProfile?.masterPin && storeProfile.masterPin.trim().length >= 4) {
      nextBundle.security_config = {
        requirePinOnStartup: nextBundle.security_config?.requirePinOnStartup ?? false,
        ...(nextBundle.security_config || {}),
        masterPin: storeProfile.masterPin.trim(),
        ...(storeProfile.masterPinUpdatedAt ? { updatedAt: storeProfile.masterPinUpdatedAt } : {}),
      };
    }
    saveCachedSettingsBundle(sid, nextBundle);
    markFetchedThisSession(sid, 'settings_bundle');
    markLocalCachePresent(sid, 'settings_bundle');
    markCollectionSynced(sid, 'settings_bundle');
    bundle = nextBundle;
  } else if (storeProfile?.masterPin && storeProfile.masterPin.trim().length >= 4) {
    const nextBundle: StoreSettingsBundle = {
      ...(bundle || {}),
      security_config: {
        requirePinOnStartup: bundle?.security_config?.requirePinOnStartup ?? false,
        ...(bundle?.security_config || {}),
        masterPin: storeProfile.masterPin.trim(),
        ...(storeProfile.masterPinUpdatedAt ? { updatedAt: storeProfile.masterPinUpdatedAt } : {}),
      },
    };
    saveCachedSettingsBundle(sid, nextBundle);
    bundle = nextBundle;
  }

  return {
    storeProfile,
    products,
    offers,
    bundle,
  };
}

const registeredPinSessionKeys = new Set<string>();
const inFlightPinSessionRegistrations = new Map<string, Promise<PinStaffSessionRegistrationResult>>();

export interface PinStaffSessionRegistrationResult {
  authenticated: boolean;
  uid?: string;
  errorCode?: string;
  errorMessage?: string;
}

export async function registerPinStaffSessionInCloud(
  storeId: string,
  worker: Pick<User, 'id' | 'name' | 'role'> | Pick<StaffPinSession, 'workerId' | 'workerName' | 'role'>,
  options?: { signedInAt?: string; force?: boolean }
): Promise<PinStaffSessionRegistrationResult> {
  const sid = (storeId || '').trim();
  const workerId = String(('id' in worker ? worker.id : worker.workerId) || '').trim();
  const workerName = String(('name' in worker ? worker.name : worker.workerName) || 'Staff Member')
    .trim()
    .slice(0, 200);
  const workerRole = String(worker.role || 'Cashier').trim().slice(0, 128) || 'Cashier';

  if (!sid || !workerId || isUnauthenticatedScope(sid) || isClientDemoScope(sid)) {
    return { authenticated: false, errorCode: 'invalid_scope', errorMessage: 'Missing store or worker ID.' };
  }
  if (!getIsOnline() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { authenticated: false, errorCode: 'offline', errorMessage: 'Device is offline.' };
  }
  if (getIsQuotaExceeded()) {
    return { authenticated: false, errorCode: 'quota', errorMessage: 'Cloud quota temporarily exceeded.' };
  }

  const authRes = await ensureAnonymousWorkerCloudAuth();
  if (!authRes.user) {
    return {
      authenticated: false,
      errorCode: authRes.errorCode || 'auth_failed',
      errorMessage: authRes.errorMessage,
    };
  }

  const uid = authRes.user.uid;
  const cacheKey = `${sid}::${uid}::${workerId}`;
  if (!options?.force && registeredPinSessionKeys.has(cacheKey)) {
    return { authenticated: true, uid };
  }
  const existingFlight = inFlightPinSessionRegistrations.get(cacheKey);
  if (existingFlight) {
    return existingFlight;
  }

  const runPromise = (async (): Promise<PinStaffSessionRegistrationResult> => {
    const nowIso = new Date().toISOString();
    const sessionPayload = cleanForFirestore({
      id: uid,
      storeId: sid,
      workerId,
      workerName: workerName || 'Staff Member',
      role: workerRole,
      status: 'active',
      authProvider: 'anonymous_pin',
      pinSignedInAt: (options?.signedInAt || nowIso).slice(0, 64),
      updatedAt: nowIso.slice(0, 64),
    });
    const sessionDocRef = doc(db, 'stores', sid, 'staff_sessions', uid);
    const sessionPath = `stores/${sid}/staff_sessions/${uid}`;
    try {
      await withFirestoreTimeout(
        setDoc(sessionDocRef, sessionPayload, { merge: true }),
        `registering staff PIN session for ${workerName}`,
        7000
      );
      registeredPinSessionKeys.add(cacheKey);
      markFirestoreConnectionVerified(uid);
      return { authenticated: true, uid };
    } catch (error: any) {
      if (
        !isQuotaExceededError(error) &&
        isTransportStallError(error) &&
        (typeof navigator === 'undefined' || navigator.onLine)
      ) {
        try {
          await commitDocOperationsViaRest(
            [
              {
                type: 'set',
                collectionPath: `stores/${sid}/staff_sessions`,
                docId: uid,
                data: sessionPayload,
              },
            ],
            `registering staff PIN session for ${workerName}`
          );
          registeredPinSessionKeys.add(cacheKey);
          markFirestoreConnectionVerified(uid);
          return { authenticated: true, uid };
        } catch (restError: any) {
          handleFirestoreError(restError, OperationType.WRITE, sessionPath);
          return {
            authenticated: false,
            uid,
            errorCode: String(restError?.code || 'session_register_failed'),
            errorMessage: restError?.message || 'Could not register staff PIN session in Cloud Firestore.',
          };
        }
      }
      handleFirestoreError(error, OperationType.WRITE, sessionPath);
      return {
        authenticated: false,
        uid,
        errorCode: String(error?.code || 'session_register_failed'),
        errorMessage: error?.message || 'Could not register staff PIN session in Cloud Firestore.',
      };
    }
  })().finally(() => {
    inFlightPinSessionRegistrations.delete(cacheKey);
  });

  inFlightPinSessionRegistrations.set(cacheKey, runPromise);
  return runPromise;
}

export async function revokePinStaffSessionInCloud(storeId?: string): Promise<void> {
  const sid = (storeId || getStaffPinSession()?.storeId || '').trim();
  const uid = auth.currentUser?.isAnonymous ? auth.currentUser.uid : '';
  registeredPinSessionKeys.clear();
  if (!sid || !uid || isUnauthenticatedScope(sid) || isClientDemoScope(sid)) return;
  try {
    await withFirestoreTimeout(
      deleteDoc(doc(db, 'stores', sid, 'staff_sessions', uid)),
      'revoking staff PIN session',
      4000
    );
  } catch {
    // Best-effort cleanup on sign-out
  }
}

export interface WorkerEmailVerificationResult {
  authorized: boolean;
  isOwnerFallback?: boolean;
  matchedUser?: User | null;
  storeName?: string;
  reason?: string;
}

export async function verifyWorkerEmailAccessInStore(
  storeId: string,
  email?: string | null
): Promise<WorkerEmailVerificationResult> {
  const cleanStoreId = (storeId || '').trim();
  const emailKey = normalizeWorkerEmailKey(email);
  if (!cleanStoreId) {
    return { authorized: false, reason: 'Invalid store invite link (missing store ID).' };
  }
  if (!auth.currentUser) {
    return { authorized: false, reason: 'Please sign in with Google first.' };
  }
  if (!emailKey || !emailKey.includes('@')) {
    return { authorized: false, reason: 'Your Google account email could not be verified.' };
  }

  // 1. Check dedicated worker_emails/{emailKey} O(1) lookup doc
  try {
    if (emailKey.length <= 128 && !/[\\/]/.test(emailKey)) {
      const emailSnap = await withFirestoreTimeout(
        getDoc(doc(db, 'stores', cleanStoreId, 'worker_emails', emailKey)),
        'verifying staff email access'
      );
      if (emailSnap.exists()) {
        const data = emailSnap.data() as any;
        if (data?.status === 'inactive') {
          return {
            authorized: false,
            reason: `Staff access for ${emailKey} has been deactivated by the shop owner.`,
          };
        }
        const [workersList, storeSnap] = await Promise.all([
          fetchWorkersFromCloud(cleanStoreId).catch(() => [] as User[]),
          withFirestoreTimeout(
            getDoc(doc(db, 'stores', cleanStoreId)),
            'loading invited store details'
          ).catch(() => null),
        ]);

        const storeDocData = storeSnap && storeSnap.exists() ? (storeSnap.data() as any) : null;
        const resolvedStoreName = String(storeDocData?.storeName || '').trim() || undefined;
        const storeDocWorkers: User[] = Array.isArray(storeDocData?.workers)
          ? storeDocData.workers.filter((w: any) => w && typeof w === 'object')
          : [];
        const combinedWorkers = normalizeUsersList(
          mergeWorkerRecordLists(storeDocWorkers, workersList)
        );
        const emailDocRoles =
          Array.isArray(data?.roles) && data.roles.length > 0
            ? data.roles
            : [data?.role || 'Cashier'];

        const matched =
          combinedWorkers.find((w) => w.id === data?.workerId) ||
          combinedWorkers.find((w) => normalizeWorkerEmailKey(w.email) === emailKey) ||
          ({
            id: String(data?.workerId || `staff-${emailKey}`),
            name: String(data?.name || emailKey.split('@')[0] || 'Staff Member'),
            email: emailKey,
            role: (data?.role as any) || emailDocRoles[0] || 'Cashier',
            roles: emailDocRoles,
            assignedRoles: emailDocRoles,
            pin: '',
            status: 'active',
          } as User);

        return {
          authorized: true,
          matchedUser: matched,
          storeName: resolvedStoreName,
        };
      }
    }
  } catch (err) {
    console.warn('[verifyWorkerEmailAccessInStore] worker_emails lookup issue:', err);
  }

  // 2. Fallback: check if the signed-in Google account is the shop owner (e.g. testing their own invite link)
  // or already has operational access via ownerUid/superAdmin.
  try {
    const storeSnap = await withFirestoreTimeout(
      getDoc(doc(db, 'stores', cleanStoreId)),
      'checking invited store ownership'
    );
    if (storeSnap.exists()) {
      const storeData = storeSnap.data() as any;
      const isOwner =
        storeData?.ownerUid === auth.currentUser.uid || isOwnerCloudUser(auth.currentUser);
      if (isOwner) {
        const workersList = await fetchWorkersFromCloud(cleanStoreId).catch(() => [] as User[]);
        const storeDocWorkers: User[] = Array.isArray(storeData?.workers)
          ? storeData.workers.filter((w: any) => w && typeof w === 'object')
          : [];
        const combinedWorkers = normalizeUsersList(
          mergeWorkerRecordLists(storeDocWorkers, workersList)
        );
        const matched =
          combinedWorkers.find((w) => normalizeWorkerEmailKey(w.email) === emailKey) ||
          combinedWorkers.find((w) => w.status !== 'inactive') ||
          null;
        return {
          authorized: true,
          isOwnerFallback: true,
          matchedUser: matched,
          storeName: String(storeData?.storeName || '').trim() || undefined,
        };
      }
    }
  } catch {
    // Expected permission-denied when caller is neither authorized worker nor store owner
  }

  return {
    authorized: false,
    reason: `Email ${emailKey} is not registered as active staff for this shop. Ask the shop owner to add your Gmail under Workers & Loans, or sign in with your Worker Name + 4-digit PIN.`,
  };
}

// ---------------- SENSITIVE ACTION & AUDIT LOGS SESSION-GATED SYNC ----------------

export function subscribeToAuditLogs(
  onUpdate: (logs: SensitiveActionLog[]) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  return subscribeOneShotCollection<SensitiveActionLog>({
    storeId,
    subCollectionName: 'sensitive_action_logs',
    localStorageKey: 'retail_pos_audit_logs',
    operationLabel: 'fetching audit logs from Cloud Firestore',
    limitCount: 100,
    orderByField: 'timestamp',
    sortLoaded: (items) =>
      [...items].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    onUpdate,
    onError,
  });
}

export async function saveAuditLogToCloud(log: SensitiveActionLog, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('sensitive_action_logs', sid)}/${log.id}`;
  try {
    const docRef = getScopedDocRef('sensitive_action_logs', log.id, sid);
    const cleaned = cleanForFirestore(log);
    await withFirestoreTimeout(setDoc(docRef, cleaned, { merge: true }), 'saving audit log');
    upsertCachedCollectionItem(sid, 'sensitive_action_logs', log);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

// ---------------- MULTI-TENANT STORE PROFILE & SUBSCRIPTIONS ----------------

const storeProfileMemoryCache = new Map<string, { profile: StoreSubscriptionProfile | null; fetchedAt: number }>();

function resolveProfileCacheStorageScope(storeId: string): string {
  const activeScope = getActiveTenantStoreId();
  if (
    activeScope === OWNER_PRIMARY_STORE_ID &&
    storeId &&
    !storeId.includes('_br_') &&
    !isClientDemoScope(storeId)
  ) {
    return OWNER_PRIMARY_STORE_ID;
  }
  return storeId;
}

function writeLocalCachedStoreProfile(storeId: string, profile: StoreSubscriptionProfile): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage || isUnauthenticatedScope(storeId)) return;
    const compactProfile = stripLargeBase64Media(profile, 1024);
    const serialized = JSON.stringify(compactProfile);
    const cacheScope = resolveProfileCacheStorageScope(storeId);
    safeSetRawItem(resolveTenantStorageKey('rofani_pos_store_profile', cacheScope), serialized);
    saveToIDB(resolveTenantStorageKey('rofani_pos_store_profile', cacheScope), profile).catch(() => {});
    saveToIDB(`rofani_idb_store_profile_${storeId}`, profile).catch(() => {});
    if (cacheScope !== storeId) {
      safeSetRawItem(resolveTenantStorageKey('rofani_pos_store_profile', storeId), serialized);
      saveToIDB(resolveTenantStorageKey('rofani_pos_store_profile', storeId), profile).catch(() => {});
      saveToIDB(`rofani_idb_store_profile_${cacheScope}`, profile).catch(() => {});
    }
  } catch {}
}

function readLocalCachedStoreProfile(storeId: string): StoreSubscriptionProfile | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage && !isUnauthenticatedScope(storeId)) {
      const candidateScopes = Array.from(
        new Set([storeId, resolveProfileCacheStorageScope(storeId)])
      );
      for (const scope of candidateScopes) {
        const raw = readTenantStorageRaw('rofani_pos_store_profile', scope);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.id === storeId) return normalizeStoreProfileRecord(parsed);
        }
      }
    }
  } catch {}
  return null;
}

export async function readStoreProfileFromIDB(
  storeId: string
): Promise<StoreSubscriptionProfile | null> {
  const sid = (storeId || '').trim();
  if (!sid || isUnauthenticatedScope(sid)) return null;
  const cacheScope = resolveProfileCacheStorageScope(sid);
  const candidateKeys = Array.from(
    new Set([
      `rofani_idb_store_profile_${sid}`,
      `rofani_idb_store_profile_${cacheScope}`,
      resolveTenantStorageKey('rofani_pos_store_profile', sid),
      resolveTenantStorageKey('rofani_pos_store_profile', cacheScope),
    ])
  );
  for (const key of candidateKeys) {
    try {
      const val = await getFromIDB(key);
      if (val && typeof val === 'object') {
        const norm = normalizeStoreProfileRecord(val);
        if (norm && norm.id === sid) {
          return norm;
        }
      }
    } catch {}
  }
  return null;
}

export function mergeStoreProfilesNonEmpty(
  base: StoreSubscriptionProfile,
  incoming: StoreSubscriptionProfile
): StoreSubscriptionProfile {
  const baseName = (base.storeName || '').trim();
  const incName = (incoming.storeName || '').trim();
  const resolvedStoreName =
    incName && !isPlaceholderStoreName(incName)
      ? incName
      : baseName && !isPlaceholderStoreName(baseName)
      ? baseName
      : incName || baseName || 'Rofani POS';

  const resolvedPhone = (incoming.phone || base.phone || '').trim();
  const resolvedTill = (
    incoming.mpesaShortcode ||
    incoming.tillNumber ||
    incoming.mpesaTill ||
    incoming.storeSettings?.paybillTillNumber ||
    incoming.storeSettings?.tillNumber ||
    incoming.storeSettings?.mpesaTill ||
    base.mpesaShortcode ||
    base.tillNumber ||
    base.mpesaTill ||
    base.storeSettings?.paybillTillNumber ||
    ''
  ).trim();
  const resolvedKra = (incoming.kraPin || base.kraPin || '').trim().toUpperCase();
  const resolvedAddress = (
    incoming.locationPin?.address ||
    incoming.branchAddress ||
    incoming.address ||
    incoming.location ||
    base.locationPin?.address ||
    base.branchAddress ||
    base.address ||
    base.location ||
    ''
  ).trim();
  const resolvedCity = (
    incoming.locationPin?.city ||
    incoming.branchCity ||
    base.locationPin?.city ||
    base.branchCity ||
    ''
  ).trim();

  const mergedBusinessTypes =
    Array.isArray(incoming.businessTypes) && incoming.businessTypes.length > 0
      ? incoming.businessTypes
      : Array.isArray(base.businessTypes) && base.businessTypes.length > 0
      ? base.businessTypes
      : undefined;
  const mergedCustomLines =
    Array.isArray(incoming.customBusinessLines) && incoming.customBusinessLines.length > 0
      ? incoming.customBusinessLines
      : Array.isArray(base.customBusinessLines) && base.customBusinessLines.length > 0
      ? base.customBusinessLines
      : incoming.customBusinessLines ?? base.customBusinessLines;

  const mergedStoreSettings = mergeStoreSettingsNonEmpty(
    base.storeSettings || {},
    incoming.storeSettings || {}
  );

  return {
    ...base,
    ...incoming,
    storeName: resolvedStoreName,
    phone: resolvedPhone,
    ...(resolvedTill
      ? {
          mpesaShortcode: resolvedTill,
          tillNumber: resolvedTill,
          mpesaTill: resolvedTill,
        }
      : {}),
    ...(resolvedKra ? { kraPin: resolvedKra } : {}),
    ...(resolvedAddress
      ? {
          branchAddress: resolvedAddress,
          location: resolvedAddress,
          address: resolvedAddress,
        }
      : {}),
    ...(resolvedCity ? { branchCity: resolvedCity } : {}),
    ...(mergedBusinessTypes
      ? {
          businessTypes: mergedBusinessTypes,
          businessType: incoming.businessType || mergedBusinessTypes[0] || base.businessType,
        }
      : {}),
    ...(mergedCustomLines !== undefined ? { customBusinessLines: mergedCustomLines } : {}),
    locationPin: {
      country: incoming.locationPin?.country || base.locationPin?.country || 'Kenya',
      city: resolvedCity,
      address: resolvedAddress,
      landmarkNote: incoming.locationPin?.landmarkNote || base.locationPin?.landmarkNote,
      latitude:
        typeof incoming.locationPin?.latitude === 'number'
          ? incoming.locationPin.latitude
          : base.locationPin?.latitude ?? null,
      longitude:
        typeof incoming.locationPin?.longitude === 'number'
          ? incoming.locationPin.longitude
          : base.locationPin?.longitude ?? null,
      googleMapsUrl: incoming.locationPin?.googleMapsUrl || base.locationPin?.googleMapsUrl,
      updatedAt: incoming.locationPin?.updatedAt || base.locationPin?.updatedAt,
    },
    storeSettings: {
      ...mergedStoreSettings,
      ...(resolvedStoreName ? { storeName: resolvedStoreName } : {}),
      ...(resolvedPhone ? { phone: resolvedPhone } : {}),
      ...(resolvedTill
        ? {
            paybillTillNumber: resolvedTill,
            tillNumber: resolvedTill,
            mpesaTill: resolvedTill,
          }
        : {}),
      ...(resolvedAddress ? { address: resolvedAddress, location: resolvedAddress } : {}),
      ...(resolvedCity ? { city: resolvedCity } : {}),
    },
  };
}

export function generateUniqueClientStoreId(uid: string): string {
  const safeUid = (uid || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64) || 'user';
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `store_${safeUid}_${ts}${rand}`.slice(0, 128);
}

/**
 * Resolves a signed-in client's primary store profile strictly belonging to `uid`.
 * Checks mapped primary storeId -> Firestore query (`where ownerUid == uid`) -> legacy `stores/{uid}` fallback.
 * Never loads another user's store or OWNER_PRIMARY_STORE_ID.
 */
export async function fetchOwnedPrimaryStoreProfile(
  uid: string,
  options?: { forceRefresh?: boolean; bypassQuotaLock?: boolean }
): Promise<StoreSubscriptionProfile | null> {
  const cleanUid = (uid || '').trim();
  if (!cleanUid) return null;

  const mappedId = getMappedStoreIdForUid(cleanUid);
  if (mappedId) {
    const mappedProfile = await fetchStoreProfile(mappedId, options).catch(() => null);
    if (mappedProfile && (!mappedProfile.ownerUid || mappedProfile.ownerUid === cleanUid)) {
      return mappedProfile;
    }
  }

  if (canAttemptCloudRead({ bypassQuotaLock: options?.bypassQuotaLock })) {
    try {
      const q = query(
        collection(db, 'stores'),
        where('ownerUid', '==', cleanUid),
        limit(10)
      );
      const snap = await withFirestoreTimeout(
        getDocs(q),
        `locating store profile for ${cleanUid}`,
        4000
      );
      markFirestoreConnectionVerified();
      if (!snap.empty) {
        const profiles: StoreSubscriptionProfile[] = snap.docs.map((d) => {
          const raw = d.data() as any;
          const resolvedBusinessType = raw?.businessType || raw?.profile?.businessType;
          const resolvedBusinessTypes = Array.isArray(raw?.businessTypes)
            ? raw.businessTypes
            : Array.isArray(raw?.storeSettings?.businessTypes)
            ? raw.storeSettings.businessTypes
            : undefined;
          const resolvedCustomBusinessLines = Array.isArray(raw?.customBusinessLines)
            ? raw.customBusinessLines
            : Array.isArray(raw?.storeSettings?.customBusinessLines)
            ? raw.storeSettings.customBusinessLines
            : undefined;
          return {
            id: d.id,
            ...raw,
            ...(resolvedBusinessType ? { businessType: resolvedBusinessType } : {}),
            ...(resolvedBusinessTypes ? { businessTypes: resolvedBusinessTypes } : {}),
            ...(resolvedCustomBusinessLines
              ? { customBusinessLines: resolvedCustomBusinessLines }
              : {}),
          } as StoreSubscriptionProfile;
        });
        const primary =
          profiles.find((p) => !p.isBranchStore) ||
          profiles.sort((a, b) => Date.parse(a.createdAt || '') - Date.parse(b.createdAt || ''))[0];
        if (primary?.id) {
          setMappedStoreIdForUid(cleanUid, primary.id);
          storeProfileMemoryCache.set(primary.id, { profile: primary, fetchedAt: Date.now() });
          markFetchedThisSession(primary.id, 'store_profile');
          markLocalCachePresent(primary.id, 'store_profile');
          markCollectionSynced(primary.id, 'store_profile');
          return primary;
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'stores');
    }
  }

  // Legacy compatibility: check if pre-migration merchant store exists at stores/{uid}
  const legacyProfile = await fetchStoreProfile(cleanUid, options).catch(() => null);
  if (legacyProfile && (!legacyProfile.ownerUid || legacyProfile.ownerUid === cleanUid)) {
    setMappedStoreIdForUid(cleanUid, legacyProfile.id);
    return legacyProfile;
  }

  return null;
}

export async function fetchStoreProfile(
  storeId: string,
  options?: { forceRefresh?: boolean; bypassQuotaLock?: boolean; allowManual?: boolean }
): Promise<StoreSubscriptionProfile | null> {
  const path = `stores/${storeId}`;
  const mem = storeProfileMemoryCache.get(storeId);
  if (
    !options?.forceRefresh &&
    mem &&
    hasFetchedThisSession(storeId, 'store_profile')
  ) {
    return mem.profile;
  }
  const localCached =
    readLocalCachedStoreProfile(storeId) ||
    (await readStoreProfileFromIDB(storeId).catch(() => null));
  await hydrateSyncMetaFromIDB(storeId);
  if (
    !options?.forceRefresh &&
    localCached &&
    (hasFetchedThisSession(storeId, 'store_profile') ||
      isCollectionCacheFresh(storeId, 'store_profile', TWO_HOURS_CACHE_TTL_MS))
  ) {
    storeProfileMemoryCache.set(storeId, { profile: localCached, fetchedAt: Date.now() });
    return localCached;
  }
  if (!canAttemptCloudRead({ bypassQuotaLock: options?.bypassQuotaLock, allowManual: options?.allowManual })) {
    if (mem?.profile) return mem.profile;
    return localCached;
  }
  const storeDocRef = doc(db, 'stores', storeId);
  if (!options?.forceRefresh) {
    try {
      const cacheSnap = await getDocFromCache(storeDocRef);
      if (cacheSnap.exists()) {
        const cachedDoc = normalizeStoreProfileRecord({ id: cacheSnap.id, ...(cacheSnap.data() as any) });
        if (cachedDoc) {
          storeProfileMemoryCache.set(storeId, { profile: cachedDoc, fetchedAt: Date.now() });
          markFetchedThisSession(storeId, 'store_profile');
          return cachedDoc;
        }
      }
    } catch {
      // Persistent cache miss -> proceed to server getDoc
    }
  }
  try {
    const snap = await withFirestoreTimeout(
      getDoc(storeDocRef),
      `fetching store profile ${storeId}`,
      3000
    );
    markFirestoreConnectionVerified();
    markFetchedThisSession(storeId, 'store_profile');
    if (!snap.exists()) {
      if (localCached) return localCached;
      storeProfileMemoryCache.set(storeId, { profile: null, fetchedAt: Date.now() });
      return null;
    }
    const raw = snap.data() as any;
    const resolvedBusinessType = raw?.businessType || raw?.profile?.businessType;
    const resolvedBusinessTypes = Array.isArray(raw?.businessTypes)
      ? raw.businessTypes
      : Array.isArray(raw?.storeSettings?.businessTypes)
      ? raw.storeSettings.businessTypes
      : undefined;
    const resolvedCustomBusinessLines = Array.isArray(raw?.customBusinessLines)
      ? raw.customBusinessLines
      : Array.isArray(raw?.storeSettings?.customBusinessLines)
      ? raw.storeSettings.customBusinessLines
      : undefined;
    const normalizedCloud = normalizeStoreProfileRecord({
      id: snap.id,
      ...raw,
      ...(resolvedBusinessType ? { businessType: resolvedBusinessType } : {}),
      ...(resolvedBusinessTypes ? { businessTypes: resolvedBusinessTypes } : {}),
      ...(resolvedCustomBusinessLines
        ? { customBusinessLines: resolvedCustomBusinessLines }
        : {}),
    });
    let resolved = normalizedCloud;
    if (normalizedCloud && localCached) {
      const localTs = Date.parse(localCached.updatedAt || '');
      const cloudTs = Date.parse(normalizedCloud.updatedAt || '');
      resolved =
        Number.isFinite(cloudTs) && (!Number.isFinite(localTs) || cloudTs >= localTs)
          ? mergeStoreProfilesNonEmpty(localCached, normalizedCloud)
          : mergeStoreProfilesNonEmpty(normalizedCloud, localCached);
    }
    if (resolved) {
      writeLocalCachedStoreProfile(storeId, resolved);
    }
    if (resolved?.masterPin && resolved.masterPin.trim().length >= 4) {
      const existingBundle = readCachedSettingsBundle(storeId);
      patchCachedSettingsBundle(storeId, {
        security_config: {
          requirePinOnStartup: existingBundle?.security_config?.requirePinOnStartup ?? true,
          ...(existingBundle?.security_config || {}),
          masterPin: resolved.masterPin.trim(),
          ...(resolved.masterPinUpdatedAt ? { updatedAt: resolved.masterPinUpdatedAt } : {}),
        },
      });
    }
    storeProfileMemoryCache.set(storeId, { profile: resolved, fetchedAt: Date.now() });
    markLocalCachePresent(storeId, 'store_profile');
    markCollectionSynced(storeId, 'store_profile');
    return resolved;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    if (mem?.profile) return mem.profile;
    if (localCached) return localCached;
    throw error;
  }
}

export function subscribeToStoreProfile(
  storeId: string,
  onUpdate: (profile: StoreSubscriptionProfile | null) => void,
  onError?: (err: any) => void
) {
  const localCached = readLocalCachedStoreProfile(storeId);
  if (!canAttemptCloudRead()) {
    return () => {};
  }
  if (
    (localCached && (hasLocalCacheMarker(storeId, 'store_profile') || hasFetchedThisSession(storeId, 'store_profile'))) ||
    hasFetchedThisSession(storeId, 'store_profile')
  ) {
    return () => {};
  }
  let cancelled = false;
  fetchStoreProfile(storeId)
    .then((profile) => {
      if (!cancelled) onUpdate(profile);
    })
    .catch((err) => {
      if (!cancelled && onError) onError(err);
    });
  return () => {
    cancelled = true;
  };
}

const inFlightStoreSummaryFetchMap = new Map<string, Promise<StoreSubscriptionProfile | null>>();
const lastStoreSummaryOneShotAtMap = new Map<string, number>();

// Single-flight, cooldown-guarded one-time summary read for stores/{storeId} (no persistent onSnapshot reconnect bursts)
export function subscribeToLiveStoreSummaryDoc(
  storeId: string,
  onUpdate: (profile: StoreSubscriptionProfile) => void,
  onError?: (err: any) => void
): () => void {
  const sid = (storeId || '').trim();
  if (!sid || isUnauthenticatedScope(sid) || isClientDemoScope(sid)) {
    return () => {};
  }
  if (!canAttemptCloudRead()) {
    return () => {};
  }

  const nowMs = Date.now();
  const lastAt = lastStoreSummaryOneShotAtMap.get(sid) || 0;
  if (lastAt > 0 && nowMs - lastAt < DELTA_SYNC_COOLDOWN_MS) {
    return () => {};
  }

  let cancelled = false;
  let flight = inFlightStoreSummaryFetchMap.get(sid);
  if (!flight) {
    lastStoreSummaryOneShotAtMap.set(sid, nowMs);
    flight = fetchStoreProfile(sid, { forceRefresh: false }).finally(() => {
      inFlightStoreSummaryFetchMap.delete(sid);
    });
    inFlightStoreSummaryFetchMap.set(sid, flight);
  }

  flight
    .then((profile) => {
      if (cancelled || !profile) return;
      onUpdate(profile);
    })
    .catch((err) => {
      if (cancelled) return;
      if (isQuotaExceededError(err)) {
        markQuotaExceeded();
        tearDownAllCloudListeners();
      }
      if (onError) onError(err);
    });

  return () => {
    cancelled = true;
  };
}

export async function saveCashBalanceSummaryToStoreDoc(
  storeId: string,
  summary: { balance: number; asOfTimestamp: number; updatedAt: string }
): Promise<void> {
  const sid = (storeId || '').trim();
  if (!sid || isUnauthenticatedScope(sid) || isClientDemoScope(sid)) return;
  if (!Number.isFinite(summary.balance) || !Number.isFinite(summary.asOfTimestamp)) return;
  try {
    await withFirestoreTimeout(
      updateDoc(doc(db, 'stores', sid), {
        cashBalanceSummary: {
          balance: Math.round(summary.balance * 100) / 100,
          asOfTimestamp: summary.asOfTimestamp,
          updatedAt: summary.updatedAt,
        },
      }),
      'saving cash balance summary',
      8000
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stores/${sid}`);
  }
}

export const STANDARD_FREE_TRIAL_DAYS = 7;
export const REFERRED_FREE_TRIAL_DAYS = 22;
export const REFERRER_BONUS_DAYS = 30;

export function normalizeReferralCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 32);
}

export function generateStoreReferralCode(
  storeName: string,
  storeId: string,
  saltIndex: number = 0
): string {
  const cleanedName = String(storeName || '')
    .toUpperCase()
    .replace(/\b(ROFANI|POS|SHOP|STORE|ENTERPRISES|LTD)\b/g, '')
    .replace(/[^A-Z0-9]/g, '');
  const prefix = (cleanedName.slice(0, 4) || 'SHOP').padEnd(4, 'X');
  const uidClean = String(storeId || 'RF01')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const tail = (uidClean.slice(0, 2) + uidClean.slice(-2)).slice(0, 2).padEnd(2, '9');
  const salt = saltIndex > 0 ? String(saltIndex) : '';
  return `ROFANI-${prefix}${tail}${salt}`.slice(0, 20);
}

export async function lookupReferralCode(rawCode: string): Promise<ReferralCodeLookup | null> {
  const normalized = normalizeReferralCode(rawCode);
  if (!normalized || normalized.length < 4) return null;

  const candidates = normalized.startsWith('ROFANI-')
    ? [normalized]
    : [normalized, `ROFANI-${normalized}`];

  for (const candidate of candidates) {
    try {
      const snap = await withFirestoreTimeout(
        getDoc(doc(db, 'referral_codes', candidate)),
        `checking referral code ${candidate}`,
        3000
      );
      if (snap.exists()) {
        return snap.data() as ReferralCodeLookup;
      }
    } catch {
      // Ignore invalid/offline lookup attempt and try next candidate
    }
  }
  return null;
}

export async function ensureReferralCodeForStore(
  profile: StoreSubscriptionProfile
): Promise<StoreSubscriptionProfile> {
  if (!profile?.id) return profile;

  const existingCode = profile.referralCode ? normalizeReferralCode(profile.referralCode) : '';
  let chosenCode = existingCode;

  if (!chosenCode) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateStoreReferralCode(
        profile.ownerEmail?.toLowerCase() === OWNER_CLOUD_EMAIL ? 'NIVA' : profile.storeName,
        profile.id,
        attempt
      );
      try {
        const snap = await withFirestoreTimeout(
          getDoc(doc(db, 'referral_codes', candidate)),
          'checking referral code availability',
          3000
        );
        if (!snap.exists() || snap.data()?.storeId === profile.id) {
          chosenCode = candidate;
          break;
        }
      } catch {
        chosenCode = candidate;
        break;
      }
    }
    if (!chosenCode) {
      chosenCode = generateStoreReferralCode(profile.storeName, profile.id, Date.now() % 97);
    }
  }

  const nowIso = new Date().toISOString();
  const refRegKey = `rofani_ref_registered_${profile.id}_${chosenCode}`;
  let alreadyRegistered = false;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      alreadyRegistered = window.localStorage.getItem(refRegKey) === '1';
    }
  } catch {}

  try {
    if (!alreadyRegistered || profile.referralCode !== chosenCode) {
      await withFirestoreTimeout(
        setDoc(
          doc(db, 'referral_codes', chosenCode),
          cleanForFirestore({
            code: chosenCode,
            storeId: profile.id,
            storeName: (profile.storeName || 'Rofani POS').slice(0, 200),
            ownerUid: profile.ownerUid || profile.id,
            createdAt: profile.createdAt || nowIso,
          }),
          { merge: true }
        ),
        'registering referral code index',
        3000
      )
        .then(() => {
          try {
            window.localStorage?.setItem(refRegKey, '1');
          } catch {}
        })
        .catch(() => {});
    }

    if (profile.referralCode !== chosenCode) {
      const updated: StoreSubscriptionProfile = {
        ...profile,
        referralCode: chosenCode,
        referralCount: profile.referralCount ?? 0,
        updatedAt: nowIso,
      };
      await withFirestoreTimeout(
        setDoc(
          doc(db, 'stores', profile.id),
          cleanForFirestore({
            referralCode: chosenCode,
            referralCount: profile.referralCount ?? 0,
            updatedAt: nowIso,
          }),
          { merge: true }
        ),
        'saving store referral code',
        3000
      ).catch(() => {});
      return updated;
    }
  } catch {
    // Non-fatal offline fallback
  }

  return profile.referralCode ? profile : { ...profile, referralCode: chosenCode };
}

export function isLegacyRofaniStoreBrand(name?: string | null): boolean {
  const norm = (name || '').trim().toLowerCase();
  return (
    !norm ||
    norm === 'rofani pos' ||
    norm === 'rofani electronic' ||
    norm === 'rofani electronics' ||
    norm === 'rofani electronic & boutique' ||
    norm === 'rofani electronic and boutique' ||
    norm === 'rofani electronics & boutique' ||
    norm === 'rofani electronics and boutique'
  );
}

export async function ensureOwnerPrimaryStoreProfile(user: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
}): Promise<StoreSubscriptionProfile> {
  const targetStoreId = user.uid;
  const nowIso = new Date().toISOString();
  const existing = await fetchStoreProfile(targetStoreId).catch(() => null);
  if (existing) {
    let baseProfile = existing;
    if (existing.subscriptionStatus !== 'active' || existing.planType !== 'annual') {
      const updated: StoreSubscriptionProfile = {
        ...existing,
        ownerId: existing.ownerId || existing.ownerUid || user.uid,
        isPrimaryBranch: existing.isPrimaryBranch ?? true,
        maxAllowedBranches: existing.maxAllowedBranches ?? 10,
        planType: 'annual',
        subscriptionStatus: 'active',
        expiresAt:
          existing.expiresAt && Date.parse(existing.expiresAt) > Date.now() + 365 * 86400000
            ? existing.expiresAt
            : new Date(Date.now() + 10 * 365 * 86400000).toISOString(),
        expiryDate:
          existing.expiresAt && Date.parse(existing.expiresAt) > Date.now() + 365 * 86400000
            ? existing.expiresAt
            : new Date(Date.now() + 10 * 365 * 86400000).toISOString(),
        updatedAt: nowIso,
      };
      await withFirestoreTimeout(
        setDoc(doc(db, 'stores', targetStoreId), cleanForFirestore(updated), { merge: true }),
        'updating primary owner store profile',
        3000
      ).catch(() => {});
      baseProfile = updated;
    }
    return ensureReferralCodeForStore(baseProfile);
  }

  // Fallback: inherit existing primary profile from legacy stores/rofani-pos if present
  const legacyProfile = await fetchStoreProfile(OWNER_PRIMARY_STORE_ID).catch(() => null);
  const resolvedLegacyName =
    legacyProfile?.storeName && !isLegacyRofaniStoreBrand(legacyProfile.storeName)
      ? legacyProfile.storeName
      : 'Rofani POS';
  const masterExpiresAt = new Date(Date.now() + 10 * 365 * 86400000).toISOString();

  const profile: StoreSubscriptionProfile = {
    ...(legacyProfile || {}),
    id: targetStoreId,
    ownerUid: user.uid,
    ownerId: user.uid,
    ownerEmail: (user.email || 'nivajuma@gmail.com').toLowerCase(),
    storeName: resolvedLegacyName,
    branchName: resolvedLegacyName,
    isPrimaryBranch: true,
    maxAllowedBranches: legacyProfile?.maxAllowedBranches ?? 10,
    phone: legacyProfile?.phone || '',
    kraPin: legacyProfile?.kraPin || '',
    mpesaShortcode: legacyProfile?.mpesaShortcode || '1833804',
    mpesaShortcodeType: legacyProfile?.mpesaShortcodeType || 'till',
    mpesaStoreNumber: legacyProfile?.mpesaStoreNumber || '1365369',
    planType: 'annual',
    subscriptionStatus: 'active',
    expiresAt: masterExpiresAt,
    expiryDate: masterExpiresAt,
    lastPaymentRef: legacyProfile?.lastPaymentRef || 'OWNER-MASTER',
    lastPaymentMethod: 'admin_override',
    referralCode: legacyProfile?.referralCode || generateStoreReferralCode('NIVA', targetStoreId),
    referralCount: legacyProfile?.referralCount ?? 0,
    createdAt: legacyProfile?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  try {
    await withFirestoreTimeout(
      setDoc(doc(db, 'stores', targetStoreId), cleanForFirestore(profile), { merge: true }),
      'initializing Rofani primary store profile',
      3000
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stores/${targetStoreId}`);
  }
  return ensureReferralCodeForStore(profile);
}

export async function createMerchantStoreProfile(params: {
  uid: string;
  email: string;
  displayName?: string;
  storeName: string;
  businessType?: BusinessTypeId;
  businessTypes?: BusinessTypeId[];
  customBusinessLines?: string[];
  language?: AppLanguageCode;
  currency?: StoreCurrencyCode;
  phone: string;
  kraPin?: string;
  mpesaShortcode?: string;
  mpesaShortcodeType?: 'till' | 'paybill';
  referralCode?: string;
  features?: ShopFeaturesConfig;
}): Promise<StoreSubscriptionProfile> {
  const now = new Date();
  const nowIso = now.toISOString();
  const storeId = generateUniqueClientStoreId(params.uid);
  const normalizedFeatures = normalizeShopFeatures(params.features);

  const matchedReferrer = params.referralCode
    ? await lookupReferralCode(params.referralCode).catch(() => null)
    : null;
  const validReferrer =
    matchedReferrer && matchedReferrer.storeId !== storeId ? matchedReferrer : null;

  const grantedTrialDays = validReferrer ? REFERRED_FREE_TRIAL_DAYS : STANDARD_FREE_TRIAL_DAYS;
  const trialExpiresIso = new Date(
    now.getTime() + grantedTrialDays * 24 * 60 * 60 * 1000
  ).toISOString();

  // Generate unique clean referral code for this newly created merchant store
  let ownReferralCode = generateStoreReferralCode(params.storeName, storeId, 0);
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = generateStoreReferralCode(params.storeName, storeId, attempt);
    const existingCodeSnap = await getDoc(doc(db, 'referral_codes', candidate)).catch(() => null);
    if (!existingCodeSnap || !existingCodeSnap.exists() || existingCodeSnap.data()?.storeId === storeId) {
      ownReferralCode = candidate;
      break;
    }
  }

  const profile: StoreSubscriptionProfile = {
    id: storeId,
    ownerUid: params.uid,
    ownerId: params.uid,
    ownerEmail: params.email.trim().toLowerCase(),
    storeName: params.storeName.trim(),
    branchName: params.storeName.trim(),
    businessType: params.businessTypes?.[0] || params.businessType || 'general',
    businessTypes:
      params.businessTypes && params.businessTypes.length > 0
        ? params.businessTypes
        : [params.businessType || 'general'],
    ...(params.customBusinessLines && params.customBusinessLines.length > 0
      ? { customBusinessLines: params.customBusinessLines }
      : {}),
    phone: params.phone.trim(),
    kraPin: (params.kraPin || '').trim().toUpperCase(),
    mpesaShortcode: (params.mpesaShortcode || '').trim(),
    mpesaShortcodeType: params.mpesaShortcodeType || 'till',
    planType: 'trial',
    subscriptionStatus: 'trial',
    expiresAt: trialExpiresIso,
    expiryDate: trialExpiresIso,
    lastPaymentMethod: 'free_trial',
    referralCode: ownReferralCode,
    referralCount: 0,
    trialDaysGranted: grantedTrialDays,
    isPrimaryBranch: true,
    isBranchStore: false,
    maxAllowedBranches: 1,
    taxMode: normalizedFeatures.enableTax ? 'vat' : 'none',
    transactionWiseTax: normalizedFeatures.enableTax,
    features: normalizedFeatures,
    settings: {
      language: normalizeLanguageCode(params.language),
      currency: normalizeCurrencyCode(params.currency),
    },
    ...(validReferrer
      ? {
          referredBy: validReferrer.storeId,
          referredByCode: validReferrer.code,
          referredByStoreName: validReferrer.storeName,
        }
      : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'stores', storeId), cleanForFirestore(profile), { merge: true });
    batch.set(
      doc(db, 'referral_codes', ownReferralCode),
      cleanForFirestore({
        code: ownReferralCode,
        storeId,
        storeName: profile.storeName.slice(0, 200),
        ownerUid: params.uid,
        createdAt: nowIso,
      }),
      { merge: true }
    );

    if (validReferrer) {
      const claimDoc: ReferralRewardClaim = {
        id: storeId,
        referrerStoreId: validReferrer.storeId,
        referredStoreId: storeId,
        referredStoreName: profile.storeName,
        referralCode: validReferrer.code,
        bonusDays: REFERRER_BONUS_DAYS,
        applied: false,
        awardedAt: nowIso,
      };
      batch.set(
        doc(db, 'stores', validReferrer.storeId, 'referral_rewards', storeId),
        cleanForFirestore(claimDoc)
      );
    }

    await withFirestoreTimeout(
      batch.commit(),
      `creating store ${profile.storeName}`
    );

    const adminUser: User = {
      id: 'usr-owner',
      name: params.displayName?.trim() || `${profile.storeName} Owner`,
      role: 'Admin',
      roles: ['Admin'],
      email: profile.ownerEmail,
      pin: '',
      phone: profile.phone,
      status: 'active',
      updatedAt: nowIso,
    };

    await withFirestoreTimeout(
      setDoc(getScopedDocRef('users', adminUser.id, storeId), cleanForFirestore(adminUser), { merge: true }),
      'initializing store admin account'
    );

    await withFirestoreTimeout(
      setDoc(
        getScopedDocRef('store_settings', 'mpesa_config', storeId),
        cleanForFirestore({
          shortcode: profile.mpesaShortcode || '',
          storeNumber: profile.mpesaShortcode || '',
          shortcodeType: profile.mpesaShortcodeType || 'till',
          storeDisplayName: profile.storeName.toUpperCase(),
          environment: 'production',
          mode: profile.mpesaShortcode ? 'live_daraja' : 'instant_demo',
          updatedAt: nowIso,
        }),
        { merge: true }
      ),
      'initializing merchant M-Pesa profile'
    );

    await withFirestoreTimeout(
      setDoc(
        getScopedDocRef('settings', 'transaction', storeId),
        cleanForFirestore({
          ...TRANSACTION_SETTINGS_DEFAULT,
          enableTransactionWiseTax: normalizedFeatures.enableTax,
          enableBarcodeScanning: normalizedFeatures.enableBarcodeScanner,
          enableTransactionWiseDiscount: normalizedFeatures.enableDiscounts,
          activePrefixFirmId: storeId,
          updatedAt: nowIso,
        }),
        { merge: true }
      ),
      'initializing store transaction defaults'
    );

    // Bind this user UID -> unique generated storeId & cache profile under isolated scope
    setMappedStoreIdForUid(params.uid, storeId);
    setActiveTenantStoreId(storeId);
    storeProfileMemoryCache.set(storeId, { profile, fetchedAt: Date.now() });
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          resolveTenantStorageKey('rofani_pos_store_profile', storeId),
          JSON.stringify(profile)
        );
      }
    } catch {}

    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stores/${storeId}`);
    throw error;
  }
}

export async function reconcileIncomingReferralRewards(storeId: string): Promise<{
  newlyAppliedCount: number;
  totalBonusDays: number;
  latestReferredStoreName?: string;
  updatedProfile?: StoreSubscriptionProfile;
}> {
  if (!storeId || !canAttemptCloudRead()) {
    return { newlyAppliedCount: 0, totalBonusDays: 0 };
  }
  if (isCollectionCacheFresh(storeId, 'referral_rewards', 30 * 60 * 1000)) {
    return { newlyAppliedCount: 0, totalBonusDays: 0 };
  }

  const rewardsColRef = collection(db, 'stores', storeId, 'referral_rewards');
  try {
    const snap = await withFirestoreTimeout(
      getDocs(query(rewardsColRef, limit(25))),
      'checking referral rewards',
      4000
    );
    recordDevFirestoreRead({
      collection: `stores/${storeId}/referral_rewards`,
      docsCount: snap.size,
      source: 'reconcilePendingReferralRewards',
      mode: 'bounded',
    });
    markCollectionSynced(storeId, 'referral_rewards');

    const pendingClaims: ReferralRewardClaim[] = [];
    snap.forEach((d) => {
      const data = d.data() as ReferralRewardClaim;
      if (data && data.applied !== true) {
        pendingClaims.push({ ...data, id: d.id });
      }
    });

    if (pendingClaims.length === 0) {
      return { newlyAppliedCount: 0, totalBonusDays: 0 };
    }

    const result = await withFirestoreTimeout(
      runTransaction(db, async (tx) => {
        const storeRef = doc(db, 'stores', storeId);
        const storeSnap = await tx.get(storeRef);
        if (!storeSnap.exists()) {
          return { newlyAppliedCount: 0, totalBonusDays: 0 };
        }

        const currentStore = { id: storeSnap.id, ...storeSnap.data() } as StoreSubscriptionProfile;
        const claimsToApply: { ref: ReturnType<typeof doc>; data: ReferralRewardClaim }[] = [];

        for (const claim of pendingClaims) {
          const claimRef = doc(db, 'stores', storeId, 'referral_rewards', claim.id);
          const freshClaimSnap = await tx.get(claimRef);
          if (freshClaimSnap.exists()) {
            const freshData = freshClaimSnap.data() as ReferralRewardClaim;
            if (freshData.applied !== true) {
              claimsToApply.push({ ref: claimRef, data: freshData });
            }
          }
        }

        if (claimsToApply.length === 0) {
          return { newlyAppliedCount: 0, totalBonusDays: 0 };
        }

        const totalDays = claimsToApply.reduce(
          (sum, c) => sum + (Number(c.data.bonusDays) || REFERRER_BONUS_DAYS),
          0
        );
        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        const existingExpMs = currentStore.expiresAt ? Date.parse(currentStore.expiresAt) : 0;
        const baseMs = Number.isFinite(existingExpMs) && existingExpMs > nowMs ? existingExpMs : nowMs;
        const nextExpiresAt = new Date(baseMs + totalDays * 24 * 60 * 60 * 1000).toISOString();
        const nextReferralCount = (currentStore.referralCount || 0) + claimsToApply.length;
        const latestReferredStoreName =
          claimsToApply[claimsToApply.length - 1]?.data?.referredStoreName || 'a fellow merchant';

        const storePatch: Partial<StoreSubscriptionProfile> = {
          subscriptionStatus: 'active',
          expiresAt: nextExpiresAt,
          referralCount: nextReferralCount,
          lastReferralBonusAt: nowIso,
          lastReferralRewardStoreName: latestReferredStoreName,
          updatedAt: nowIso,
        };

        tx.set(storeRef, cleanForFirestore(storePatch), { merge: true });
        for (const item of claimsToApply) {
          tx.update(item.ref, {
            applied: true,
            appliedAt: nowIso,
          });
        }

        return {
          newlyAppliedCount: claimsToApply.length,
          totalBonusDays: totalDays,
          latestReferredStoreName,
          updatedProfile: {
            ...currentStore,
            ...storePatch,
          } as StoreSubscriptionProfile,
        };
      }),
      'applying referral bonus days',
      5000
    );

    return result;
  } catch (err) {
    console.warn('[Referral Rewards] Non-fatal reconciliation notice:', err);
    return { newlyAppliedCount: 0, totalBonusDays: 0 };
  }
}

export function subscribeToReferralRewards(
  storeId: string,
  onPendingRewardsDetected: () => void
) {
  if (!storeId || !canAttemptCloudRead()) return () => {};
  if (hasFetchedThisSession(storeId, 'referral_rewards')) return () => {};
  let cancelled = false;
  const rewardsColRef = collection(db, 'stores', storeId, 'referral_rewards');
  withFirestoreTimeout(getDocs(query(rewardsColRef, limit(25))), 'checking referral rewards', 5000)
    .then((snapshot) => {
      recordDevFirestoreRead({
        collection: `stores/${storeId}/referral_rewards`,
        docsCount: snapshot.size,
        source: 'subscribeToReferralRewards',
        mode: 'bounded',
      });
      markFetchedThisSession(storeId, 'referral_rewards');
      let hasUnapplied = false;
      snapshot.forEach((d) => {
        const data = d.data() as ReferralRewardClaim;
        if (data && data.applied !== true) {
          hasUnapplied = true;
        }
      });
      if (hasUnapplied && !cancelled) {
        onPendingRewardsDetected();
      }
    })
    .catch((error) => {
      handleFirestoreError(error, OperationType.LIST, `stores/${storeId}/referral_rewards`);
    });
  return () => {
    cancelled = true;
  };
}

export async function updateStoreProfileDetails(
  storeId: string,
  updates: Partial<
    Pick<
      StoreSubscriptionProfile,
      | 'storeName'
      | 'businessType'
      | 'businessTypes'
      | 'customBusinessLines'
      | 'businessLines'
      | 'features'
      | 'taxMode'
      | 'transactionWiseTax'
      | 'phone'
      | 'kraPin'
      | 'mpesaShortcode'
      | 'tillNumber'
      | 'mpesaTill'
      | 'mpesaShortcodeType'
      | 'skipLegacySeed'
      | 'preferredLabelSizeId'
      | 'businessCard'
      | 'backupEmail'
      | 'backupEmailConfirmed'
      | 'emailAutoBackupEnabled'
      | 'backupScheduleTime'
      | 'lastAutoBackupDate'
      | 'dismissedBackupBannerDate'
      | 'isMultiBranch'
      | 'businessGroupId'
      | 'businessGroupName'
      | 'parentStoreId'
      | 'isBranchStore'
      | 'isPrimaryBranch'
      | 'branchName'
      | 'maxAllowedBranches'
      | 'branchCode'
      | 'branchCity'
      | 'branchAddress'
      | 'location'
      | 'address'
      | 'branchManagerName'
      | 'locationPin'
      | 'isSupplier'
      | 'supplierOrderingEnabled'
      | 'supplierMinOrderAmount'
      | 'supplierOrderNote'
      | 'onlineStoreSettings'
      | 'notificationPreferences'
      | 'storeSettings'
    >
  >
): Promise<void> {
  const path = `stores/${storeId}`;
  const nowIso = new Date().toISOString();
  const baseMem =
    storeProfileMemoryCache.get(storeId)?.profile ||
    readLocalCachedStoreProfile(storeId) ||
    (await readStoreProfileFromIDB(storeId).catch(() => null));
  const resolvedTillUpdate =
    updates.mpesaShortcode ??
    updates.tillNumber ??
    updates.mpesaTill ??
    updates.storeSettings?.paybillTillNumber ??
    updates.storeSettings?.tillNumber ??
    updates.storeSettings?.mpesaTill;
  const resolvedLocationUpdate =
    updates.location ??
    updates.address ??
    updates.branchAddress ??
    updates.locationPin?.address ??
    updates.storeSettings?.location ??
    updates.storeSettings?.address;

  const mergedStoreSettings =
    updates.storeSettings || baseMem?.storeSettings
      ? mergeStoreSettingsNonEmpty(baseMem?.storeSettings || {}, {
          ...(updates.storeSettings || {}),
          ...(updates.storeName !== undefined ? { storeName: updates.storeName } : {}),
          ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
          ...(resolvedTillUpdate !== undefined
            ? {
                paybillTillNumber: resolvedTillUpdate,
                tillNumber: resolvedTillUpdate,
                mpesaTill: resolvedTillUpdate,
              }
            : {}),
          ...(resolvedLocationUpdate !== undefined
            ? {
                location: resolvedLocationUpdate,
                address: resolvedLocationUpdate,
              }
            : {}),
          ...(updates.businessType !== undefined ? { businessType: updates.businessType } : {}),
          ...(updates.businessTypes !== undefined ? { businessTypes: updates.businessTypes } : {}),
          ...(updates.customBusinessLines !== undefined
            ? { customBusinessLines: updates.customBusinessLines }
            : {}),
          updatedAt: updates.storeSettings?.updatedAt || nowIso,
        })
      : undefined;

  const payloadUpdates = {
    ...updates,
    ...(resolvedTillUpdate !== undefined
      ? {
          mpesaShortcode: resolvedTillUpdate,
          tillNumber: resolvedTillUpdate,
          mpesaTill: resolvedTillUpdate,
        }
      : {}),
    ...(resolvedLocationUpdate !== undefined
      ? {
          branchAddress: updates.branchAddress ?? resolvedLocationUpdate,
          location: resolvedLocationUpdate,
          address: updates.address ?? resolvedLocationUpdate,
        }
      : {}),
    ...(mergedStoreSettings ? { storeSettings: mergedStoreSettings } : {}),
    updatedAt: nowIso,
  };

  if (baseMem) {
    const optimisticProfile = {
      ...baseMem,
      ...payloadUpdates,
    } as StoreSubscriptionProfile;
    storeProfileMemoryCache.set(storeId, {
      profile: optimisticProfile,
      fetchedAt: Date.now(),
    });
    writeLocalCachedStoreProfile(storeId, optimisticProfile);
  }

  if (!getIsOnline() || !isAuthorizedCloudUser(auth.currentUser)) {
    addPendingSyncItem({
      type: 'store_profile',
      description: `Store settings update (${payloadUpdates.storeName || storeId})`,
      data: {
        id: storeId,
        storeId,
        updates: payloadUpdates,
      },
    });
    return;
  }

  try {
    await withFirestoreTimeout(
      setDoc(
        doc(db, 'stores', storeId),
        cleanForFirestore(payloadUpdates),
        { merge: true }
      ),
      'updating store details'
    );
    const existingMem =
      storeProfileMemoryCache.get(storeId)?.profile || readLocalCachedStoreProfile(storeId);
    if (existingMem) {
      const syncedProfile = { ...existingMem, ...payloadUpdates } as StoreSubscriptionProfile;
      storeProfileMemoryCache.set(storeId, {
        profile: syncedProfile,
        fetchedAt: Date.now(),
      });
      writeLocalCachedStoreProfile(storeId, syncedProfile);
    }
    markFetchedThisSession(storeId, 'store_profile');
    markLocalCachePresent(storeId, 'store_profile');
    markCollectionSynced(storeId, 'store_profile');
  } catch (error) {
    addPendingSyncItem({
      type: 'store_profile',
      description: `Store settings update (${payloadUpdates.storeName || storeId})`,
      data: {
        id: storeId,
        storeId,
        updates: payloadUpdates,
      },
    });
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function saveShopFeaturesToCloud(
  storeId: string,
  features: ShopFeaturesConfig
): Promise<void> {
  if (!storeId || isClientDemoScope(storeId) || isUnauthenticatedScope(storeId)) return;
  const normalized = normalizeShopFeatures({
    ...features,
    updatedAt: new Date().toISOString(),
  });
  await updateStoreProfileDetails(storeId, {
    features: normalized,
    taxMode: normalized.enableTax ? 'vat' : 'none',
    transactionWiseTax: normalized.enableTax,
    storeSettings: {
      features: normalized,
      receiptLogoUrl: normalized.receiptShopLogoUrl || '',
      updatedAt: normalized.updatedAt,
    },
  });
}

export async function activateStoreSubscription(
  storeId: string,
  params: {
    planType: 'monthly' | 'quarterly' | 'biannual' | 'annual';
    durationDays: number;
    paymentRef: string;
    amount: number;
    phone: string;
    paymentMethod: 'stk_push' | 'manual_receipt';
    currentExpiresAt?: string;
    recordedByEmail?: string;
  }
): Promise<StoreSubscriptionProfile> {
  const nowMs = Date.now();
  const currentExpMs = params.currentExpiresAt ? Date.parse(params.currentExpiresAt) : 0;
  const baseMs = Number.isFinite(currentExpMs) && currentExpMs > nowMs ? currentExpMs : nowMs;
  const nextExpiresAt = new Date(baseMs + params.durationDays * 24 * 60 * 60 * 1000).toISOString();
  const nowIso = new Date(nowMs).toISOString();
  const cleanRef = params.paymentRef.trim().toUpperCase();

  const path = `stores/${storeId}`;
  try {
    // Each branch keeps its own independent subscription status & expiryDate/expiresAt
    const patch = cleanForFirestore({
      planType: params.planType,
      subscriptionStatus: 'active',
      expiresAt: nextExpiresAt,
      expiryDate: nextExpiresAt,
      licensePendingActivation: false,
      lastPaymentRef: cleanRef,
      lastPaymentAmount: params.amount,
      lastPaymentAt: nowIso,
      lastPaymentPhone: params.phone.trim(),
      lastPaymentMethod: params.paymentMethod,
      updatedAt: nowIso,
    });

    await withFirestoreTimeout(
      setDoc(doc(db, 'stores', storeId), patch, { merge: true }),
      'activating branch subscription'
    );

    const paymentId = `subpay-${nowMs}-${Math.random().toString(36).slice(2, 7)}`;
    const paymentRecord: SubscriptionPaymentRecord = {
      id: paymentId,
      storeId,
      planType: params.planType,
      amount: params.amount,
      phoneNumber: params.phone.trim(),
      mpesaReceiptNumber: cleanRef,
      paymentMethod: params.paymentMethod,
      status: 'Completed',
      paidAt: nowIso,
      expiresAtAfter: nextExpiresAt,
      recordedByEmail: params.recordedByEmail,
    };

    await withFirestoreTimeout(
      setDoc(
        getScopedDocRef('subscription_payments', paymentId, storeId),
        cleanForFirestore(paymentRecord),
        { merge: true }
      ),
      'recording subscription payment receipt'
    );

    const updated = await fetchStoreProfile(storeId, { forceRefresh: true });
    if (!updated) {
      throw new Error('Could not reload updated store subscription profile.');
    }

    // If an additional branch was just licensed via M-Pesa, ensure owner's maxAllowedBranches accommodates all active licensed branches
    if (updated.ownerUid && (updated.isBranchStore || updated.isPrimaryBranch === false)) {
      try {
        const siblingsSnap = await withFirestoreTimeout(
          getDocs(query(collection(db, 'stores'), where('ownerUid', '==', updated.ownerUid), limit(25))),
          'updating multi-branch allowance after branch activation',
          4000
        );
        const allOwnerBranches: StoreSubscriptionProfile[] = [];
        siblingsSnap.forEach((docSnap) => {
          allOwnerBranches.push({ id: docSnap.id, ...docSnap.data() } as StoreSubscriptionProfile);
        });
        const activeCount = allOwnerBranches.filter((b) => isBranchLicenseUnlocked(b)).length;
        const currentMax = getOwnerMaxAllowedBranches(allOwnerBranches, updated);
        if (activeCount > currentMax) {
          const primaryTargetId = updated.parentStoreId || updated.ownerUid;
          await setDoc(
            doc(db, 'stores', primaryTargetId),
            cleanForFirestore({
              maxAllowedBranches: activeCount,
              updatedAt: nowIso,
            }),
            { merge: true }
          ).catch(() => {});
        }
      } catch {
        // Non-fatal: branch license is already active
      }
    }

    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

// ---------------- SUPER ADMIN CONTROL PANEL (OWNER ONLY) ----------------

export async function fetchAllStoresForSuperAdmin(
  options?: { forceRefresh?: boolean }
): Promise<StoreSubscriptionProfile[]> {
  if (!isOwnerCloudUser(auth.currentUser)) {
    throw new Error('Super Admin privileges required.');
  }
  const mem = getMemoryCachedCollection<StoreSubscriptionProfile>('__super_admin__', 'stores', DEFAULT_COLLECTION_CACHE_TTL_MS);
  if (
    !options?.forceRefresh &&
    mem &&
    mem.length > 0 &&
    (hasFetchedThisSession('__super_admin__', 'stores') ||
      isCollectionCacheFresh('__super_admin__', 'stores', DEFAULT_COLLECTION_CACHE_TTL_MS))
  ) {
    return mem;
  }
  const list = await fetchCollectionWithFallback<StoreSubscriptionProfile>(
    'stores',
    'fetching all registered subscriber stores',
    { bypassQuotaLock: options?.forceRefresh, limitCount: 200 }
  );
  list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  setMemoryCachedCollection('__super_admin__', 'stores', list);
  markFetchedThisSession('__super_admin__', 'stores');
  markCollectionSynced('__super_admin__', 'stores');
  return list;
}

export function subscribeToAllStoresForSuperAdmin(
  onUpdate: (stores: StoreSubscriptionProfile[]) => void,
  onError?: (err: any) => void
) {
  if (!isOwnerCloudUser(auth.currentUser) || !canAttemptCloudRead()) {
    return () => {};
  }
  const mem = getMemoryCachedCollection<StoreSubscriptionProfile>('__super_admin__', 'stores', DEFAULT_COLLECTION_CACHE_TTL_MS);
  if (mem && mem.length > 0 && hasFetchedThisSession('__super_admin__', 'stores')) {
    onUpdate(mem);
    return () => {};
  }
  let cancelled = false;
  fetchAllStoresForSuperAdmin()
    .then((stores) => {
      if (!cancelled) onUpdate(stores);
    })
    .catch((err) => {
      if (!cancelled && onError) onError(err);
    });
  return () => {
    cancelled = true;
  };
}

export type SuperAdminBranchAction =
  | 'extend_30d'
  | 'extend_1y'
  | 'extend_custom'
  | 'activate'
  | 'suspend';

function buildSuperAdminBranchPatch(
  action: SuperAdminBranchAction,
  currentProfile?: StoreSubscriptionProfile,
  customDays?: number
): Record<string, any> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const existingExpMs = currentProfile?.expiresAt ? Date.parse(currentProfile.expiresAt) : 0;
  const activeBaseMs = Number.isFinite(existingExpMs) && existingExpMs > nowMs ? existingExpMs : nowMs;

  if (action === 'suspend') {
    return {
      subscriptionStatus: 'suspended',
      updatedAt: nowIso,
    };
  }

  if (action === 'activate') {
    const targetExpIso =
      Number.isFinite(existingExpMs) && existingExpMs > nowMs
        ? new Date(existingExpMs).toISOString()
        : new Date(nowMs + Math.max(1, customDays || 30) * 86400000).toISOString();
    return {
      planType: currentProfile?.planType && currentProfile.planType !== 'trial' ? currentProfile.planType : 'monthly',
      subscriptionStatus: 'active',
      expiresAt: targetExpIso,
      expiryDate: targetExpIso,
      licensePendingActivation: false,
      lastPaymentMethod: 'admin_override',
      lastPaymentAt: nowIso,
      updatedAt: nowIso,
    };
  }

  const days =
    action === 'extend_1y'
      ? 365
      : action === 'extend_custom'
      ? Math.max(1, Math.floor(customDays || 30))
      : 30;
  const nextExpIso = new Date(activeBaseMs + days * 24 * 60 * 60 * 1000).toISOString();
  return {
    planType: days >= 365 ? 'annual' : currentProfile?.planType && currentProfile.planType !== 'trial' ? currentProfile.planType : 'monthly',
    subscriptionStatus: 'active',
    expiresAt: nextExpIso,
    expiryDate: nextExpIso,
    licensePendingActivation: false,
    lastPaymentMethod: 'admin_override',
    lastPaymentAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function superAdminUpdateStoreSubscription(
  storeId: string,
  action: SuperAdminBranchAction,
  currentProfile?: StoreSubscriptionProfile,
  customDays?: number
): Promise<void> {
  if (!isOwnerCloudUser(auth.currentUser)) {
    throw new Error('Only the app owner can modify subscriber access.');
  }
  const isOwnerTarget =
    storeId === OWNER_PRIMARY_STORE_ID ||
    isSuperAdminEmail(currentProfile?.ownerEmail) ||
    (auth.currentUser?.uid && storeId === auth.currentUser.uid);
  if (isOwnerTarget && action === 'suspend') {
    throw new Error('Cannot suspend the primary owner store.');
  }

  const updatePayload = buildSuperAdminBranchPatch(action, currentProfile, customDays);
  const path = `stores/${storeId}`;
  try {
    await withFirestoreTimeout(
      setDoc(doc(db, 'stores', storeId), cleanForFirestore(updatePayload), { merge: true }),
      `updating subscription for ${storeId}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function superAdminBulkUpdateOwnerGroup(
  ownerBranches: StoreSubscriptionProfile[],
  action: SuperAdminBranchAction,
  customDays?: number
): Promise<number> {
  if (!isOwnerCloudUser(auth.currentUser)) {
    throw new Error('Super Admin privileges required.');
  }
  const eligible = ownerBranches.filter((b) => {
    const isMaster = b.id === OWNER_PRIMARY_STORE_ID || isSuperAdminEmail(b.ownerEmail);
    return !(isMaster && action === 'suspend');
  });
  if (eligible.length === 0) return 0;

  const batch = writeBatch(db);
  eligible.forEach((branch) => {
    const patch = buildSuperAdminBranchPatch(action, branch, customDays);
    batch.set(doc(db, 'stores', branch.id), cleanForFirestore(patch), { merge: true });
  });

  await withFirestoreTimeout(
    batch.commit(),
    `bulk updating ${eligible.length} branch(es)`
  );
  return eligible.length;
}

export async function superAdminSetOwnerMaxBranches(
  ownerBranches: StoreSubscriptionProfile[],
  maxAllowedBranches: number
): Promise<number> {
  if (!isOwnerCloudUser(auth.currentUser)) {
    throw new Error('Super Admin privileges required.');
  }
  const clamped = Math.max(1, Math.min(100, Math.floor(maxAllowedBranches || 1)));
  if (ownerBranches.length === 0) return clamped;

  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);
  ownerBranches.forEach((branch) => {
    batch.set(
      doc(db, 'stores', branch.id),
      cleanForFirestore({
        maxAllowedBranches: clamped,
        updatedAt: nowIso,
      }),
      { merge: true }
    );
  });

  await withFirestoreTimeout(
    batch.commit(),
    `setting maxAllowedBranches=${clamped}`
  );
  return clamped;
}

// ---------------- AUTOMATIC ONE-TIME LEGACY DATA BRIDGE (stores/{userId}) ----------------

/**
 * Checks `stores/{userId}` first when NivaJuma@gmail.com connects.
 * If `stores/{userId}` is empty or missing, automatically reads existing products, sales,
 * store_settings, and supporting collections from the original root Firestore collections
 * (with fallback to legacy `stores/rofani-pos`) and copies them into `stores/{userId}`.
 */
export async function migrateLegacyRootCollectionsToOwnerStoreIfNeeded(
  targetUserId?: string,
  options?: { allowManual?: boolean }
): Promise<boolean> {
  // Never run automatically on mount, reconnect, PIN hydration, or Sync Now.
  if (!options?.allowManual || isAutoSyncDisabled()) return false;
  if (!isOwnerCloudUser(auth.currentUser) || !canAttemptCloudRead({ allowManual: true })) return false;
  const userId = (targetUserId || auth.currentUser?.uid || '').trim();
  if (!userId) return false;

  const migrationFlagKey = `rofani_pos_migrated_uid_${userId}`;
  const migrationBackoffKey = `${LEGACY_MIGRATION_BACKOFF_PREFIX}${userId}`;
  try {
    if (typeof window !== 'undefined') {
      if (window.localStorage?.getItem(migrationFlagKey) === '1') {
        return false;
      }
      const nextRetryAt = Number(window.localStorage?.getItem(migrationBackoffKey) || '0');
      if (nextRetryAt > 0 && Date.now() < nextRetryAt) {
        return false;
      }
      const blankModeRaw =
        window.localStorage?.getItem('rofani_pos_blank_mode') ||
        window.localStorage?.getItem(resolveTenantStorageKey('rofani_pos_blank_mode', userId));
      if (blankModeRaw === 'true' || blankModeRaw === '1') {
        window.localStorage?.setItem(migrationFlagKey, '1');
        return false;
      }
    }
  } catch {}

  try {
    // Check IndexedDB first (0 Firestore reads) before probing any legacy collections
    const localCachedProducts = await loadCachedCollectionArray<Product>('retail_pos_products', userId).catch(() => []);
    if (localCachedProducts.length > 0) {
      try {
        localStorage.setItem(migrationFlagKey, '1');
      } catch {}
      return false;
    }

    const [existingProfile, scopedProducts, scopedSales] = await Promise.all([
      fetchStoreProfile(userId).catch(() => null),
      fetchProductsFromCloud(userId, { limitCount: 1 }).catch(() => []),
      fetchTransactionsFromCloud(userId, { limitCount: 1 }).catch(() => []),
    ]);

    if (existingProfile?.skipLegacySeed) {
      try {
        localStorage.setItem(migrationFlagKey, '1');
      } catch {}
      return false;
    }

    if (scopedProducts.length > 0 || scopedSales.length > 0) {
      try {
        localStorage.setItem(migrationFlagKey, '1');
      } catch {}
      return false; // stores/{userId} is already populated
    }

    // 1-doc existence probe before ever scanning legacy root collections (saves ~1,700 reads on empty stores)
    const [probeLegacyProd, probeLegacySales] = await Promise.all([
      fetchCollectionWithFallback<Product>('products', 'probing root products', { limitCount: 1 }).catch(() => []),
      fetchCollectionWithFallback<Transaction>('transactions', 'probing root sales', { limitCount: 1 }).catch(() => []),
    ]);
    if (probeLegacyProd.length === 0 && probeLegacySales.length === 0) {
      try {
        localStorage.setItem(migrationBackoffKey, String(Date.now() + 24 * 60 * 60 * 1000));
        localStorage.setItem(migrationFlagKey, '1');
      } catch {}
      return false;
    }

    // 1. Read original root Firestore collections and store_settings documents
    let [
      legacyProducts,
      legacySales,
      legacyCustomers,
      legacySuppliers,
      legacyExpenses,
      legacyUsers,
      legacyRestocks,
      legacyAuditLogs,
      legacyStoreSettings,
    ] = await Promise.all([
      fetchCollectionWithFallback<Product>('products', 'reading root products', { limitCount: 100 }).catch(() => []),
      fetchCollectionWithFallback<Transaction>('transactions', 'reading root sales', { limitCount: 100 }).catch(() => []),
      fetchCollectionWithFallback<Customer>('customers', 'reading root customers', { limitCount: 100 }).catch(() => []),
      fetchCollectionWithFallback<Supplier>('suppliers', 'reading root suppliers', { limitCount: 100 }).catch(() => []),
      fetchCollectionWithFallback<Expense>('expenses', 'reading root expenses', { limitCount: 100 }).catch(() => []),
      fetchCollectionWithFallback<User>('users', 'reading root staff', { limitCount: 50 }).catch(() => []),
      fetchCollectionWithFallback<RestockRecord>('restock_records', 'reading root restocks', { limitCount: 100 }).catch(() => []),
      fetchCollectionWithFallback<SensitiveActionLog>('sensitive_action_logs', 'reading root audit logs', { limitCount: 100 }).catch(() => []),
      fetchCollectionWithFallback<any>('store_settings', 'reading root store settings', { limitCount: 25 }).catch(() => []),
    ]);

    // 2. Secondary fallback: if root collections were empty, check legacy `stores/rofani-pos`
    if (
      legacyProducts.length === 0 &&
      legacySales.length === 0 &&
      legacyCustomers.length === 0 &&
      legacySuppliers.length === 0 &&
      legacyExpenses.length === 0 &&
      legacyUsers.length === 0 &&
      legacyStoreSettings.length === 0
    ) {
      [
        legacyProducts,
        legacySales,
        legacyCustomers,
        legacySuppliers,
        legacyExpenses,
        legacyUsers,
        legacyRestocks,
        legacyAuditLogs,
        legacyStoreSettings,
      ] = await Promise.all([
        fetchProductsFromCloud(OWNER_PRIMARY_STORE_ID, { limitCount: 100 }).catch(() => []),
        fetchTransactionsFromCloud(OWNER_PRIMARY_STORE_ID, { limitCount: 100 }).catch(() => []),
        fetchCollectionWithFallback<Customer>(
          getScopedCollectionPath('customers', OWNER_PRIMARY_STORE_ID),
          'reading legacy rofani-pos customers',
          { limitCount: 100 }
        ).catch(() => []),
        fetchCollectionWithFallback<Supplier>(
          getScopedCollectionPath('suppliers', OWNER_PRIMARY_STORE_ID),
          'reading legacy rofani-pos suppliers',
          { limitCount: 100 }
        ).catch(() => []),
        fetchCollectionWithFallback<Expense>(
          getScopedCollectionPath('expenses', OWNER_PRIMARY_STORE_ID),
          'reading legacy rofani-pos expenses',
          { limitCount: 100 }
        ).catch(() => []),
        fetchUsersFromCloud(OWNER_PRIMARY_STORE_ID, { limitCount: 50 }).catch(() => []),
        fetchCollectionWithFallback<RestockRecord>(
          getScopedCollectionPath('restock_records', OWNER_PRIMARY_STORE_ID),
          'reading legacy rofani-pos restocks',
          { limitCount: 100 }
        ).catch(() => []),
        fetchCollectionWithFallback<SensitiveActionLog>(
          getScopedCollectionPath('sensitive_action_logs', OWNER_PRIMARY_STORE_ID),
          'reading legacy rofani-pos audit logs',
          { limitCount: 100 }
        ).catch(() => []),
        fetchCollectionWithFallback<any>(
          getScopedCollectionPath('store_settings', OWNER_PRIMARY_STORE_ID),
          'reading legacy rofani-pos settings',
          { limitCount: 25 }
        ).catch(() => []),
      ]);
    }

    if (
      legacyProducts.length === 0 &&
      legacySales.length === 0 &&
      legacyCustomers.length === 0 &&
      legacySuppliers.length === 0 &&
      legacyExpenses.length === 0 &&
      legacyUsers.length === 0 &&
      legacyRestocks.length === 0 &&
      legacyAuditLogs.length === 0 &&
      legacyStoreSettings.length === 0
    ) {
      // Avoid re-running 18 root/legacy queries on every page reload when nothing is found
      try {
        window.localStorage?.setItem(migrationBackoffKey, String(Date.now() + LEGACY_MIGRATION_ERROR_BACKOFF_MS));
      } catch {}
      return false;
    }

    await Promise.all([
      legacyProducts.length > 0 ? batchSaveProductsToCloud(legacyProducts, undefined, userId) : Promise.resolve(0),
      legacySales.length > 0 ? batchSaveTransactionsToCloud(legacySales, undefined, userId) : Promise.resolve(0),
      legacyCustomers.length > 0 ? batchSaveCustomersToCloud(legacyCustomers, undefined, userId) : Promise.resolve(0),
      legacySuppliers.length > 0 ? batchSaveSuppliersToCloud(legacySuppliers, undefined, userId) : Promise.resolve(0),
      legacyExpenses.length > 0 ? batchSaveExpensesToCloud(legacyExpenses, undefined, userId) : Promise.resolve(0),
      legacyUsers.length > 0 ? bulkUploadUsersToCloud(legacyUsers, userId) : Promise.resolve(0),
      legacyRestocks.length > 0
        ? batchSaveCollectionToCloud('restock_records', legacyRestocks, (r) => cleanForFirestore(r), undefined, userId)
        : Promise.resolve(0),
      legacyAuditLogs.length > 0
        ? batchSaveCollectionToCloud('sensitive_action_logs', legacyAuditLogs, (l) => cleanForFirestore(l), undefined, userId)
        : Promise.resolve(0),
      ...legacyStoreSettings.map((settingDoc: any) => {
        if (!settingDoc?.id) return Promise.resolve();
        const { id: settingId, ...rest } = settingDoc;
        return setDoc(
          getScopedDocRef('store_settings', String(settingId), userId),
          cleanForFirestore({ ...rest, migratedAt: new Date().toISOString() }),
          { merge: true }
        ).catch(() => {});
      }),
    ]);

    try {
      localStorage.setItem(migrationFlagKey, '1');
      localStorage.removeItem(migrationBackoffKey);
    } catch {}

    return true;
  } catch (err) {
    try {
      window.localStorage?.setItem(migrationBackoffKey, String(Date.now() + LEGACY_MIGRATION_ERROR_BACKOFF_MS));
    } catch {}
    console.warn('[Legacy Store Bridge] Notice:', err);
    return false;
  }
}

export async function migrateLegacyRootCollectionsToRofaniStoreIfNeeded(): Promise<boolean> {
  return migrateLegacyRootCollectionsToOwnerStoreIfNeeded(auth.currentUser?.uid);
}

// ---------------- MULTI-BRANCH BUSINESS GROUP & COMBINED ANALYTICS ----------------

const MULTI_BRANCH_CACHE_PREFIX = 'rofani_multi_branch_group_';

export function getCachedGroupBranches(primaryStoreId: string): StoreSubscriptionProfile[] {
  if (typeof window === 'undefined' || !primaryStoreId || isUnauthenticatedScope(primaryStoreId)) return [];
  try {
    const raw = readModePrefixedCloudItem(window.localStorage, MULTI_BRANCH_CACHE_PREFIX, primaryStoreId);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCachedGroupBranches(primaryStoreId: string, branches: StoreSubscriptionProfile[]): void {
  if (typeof window === 'undefined' || !primaryStoreId || isUnauthenticatedScope(primaryStoreId)) return;
  try {
    window.localStorage.setItem(
      getModePrefixedCloudKey(MULTI_BRANCH_CACHE_PREFIX, primaryStoreId),
      JSON.stringify(branches)
    );
  } catch {}
}

export async function upgradeStoreToMultiBranchGroup(params: {
  primaryStoreId: string;
  businessGroupName: string;
  currentProfile?: StoreSubscriptionProfile | null;
  fallbackOwnerUid?: string;
  fallbackOwnerEmail?: string;
  fallbackStoreName?: string;
  fallbackPhone?: string;
}): Promise<StoreSubscriptionProfile> {
  const cleanGroupName = params.businessGroupName.trim().slice(0, 200);
  if (!cleanGroupName) {
    throw new Error('Please enter the name of the whole business.');
  }
  const nowIso = new Date().toISOString();
  const existing = params.currentProfile;
  const ownerUid = existing?.ownerUid || params.fallbackOwnerUid || auth.currentUser?.uid || params.primaryStoreId;
  const ownerEmail = (existing?.ownerEmail || params.fallbackOwnerEmail || auth.currentUser?.email || 'owner@rofanipos.app').toLowerCase();
  const branchStoreName = existing?.storeName || params.fallbackStoreName || cleanGroupName;

  const existingMaxBranches = Math.max(1, existing?.maxAllowedBranches ?? 1);
  const defaultExpIso = new Date(Date.now() + 7 * 86400000).toISOString();

  const updatedProfile: StoreSubscriptionProfile = {
    ...(existing || {
      id: params.primaryStoreId,
      ownerUid,
      ownerId: ownerUid,
      ownerEmail,
      storeName: branchStoreName,
      branchName: branchStoreName,
      phone: params.fallbackPhone || '',
      planType: 'trial',
      subscriptionStatus: 'trial',
      expiresAt: defaultExpIso,
      expiryDate: defaultExpIso,
      createdAt: nowIso,
    }),
    id: params.primaryStoreId,
    ownerUid,
    ownerId: existing?.ownerId || ownerUid,
    ownerEmail,
    storeName: branchStoreName,
    branchName: existing?.branchName || branchStoreName,
    isMultiBranch: true,
    businessGroupId: params.primaryStoreId,
    businessGroupName: cleanGroupName,
    parentStoreId: params.primaryStoreId,
    isBranchStore: false,
    isPrimaryBranch: true,
    maxAllowedBranches: existingMaxBranches,
    expiryDate: existing?.expiresAt || defaultExpIso,
    branchCode: existing?.branchCode || 'MAIN-01',
    branchCity: existing?.branchCity || 'Main Branch',
    updatedAt: nowIso,
  };

  if (auth.currentUser && auth.currentUser.emailVerified && typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      await withFirestoreTimeout(
        setDoc(
          doc(db, 'stores', params.primaryStoreId),
          cleanForFirestore({
            ownerId: updatedProfile.ownerId,
            branchName: updatedProfile.branchName,
            isMultiBranch: true,
            businessGroupId: params.primaryStoreId,
            businessGroupName: cleanGroupName,
            parentStoreId: params.primaryStoreId,
            isBranchStore: false,
            isPrimaryBranch: true,
            maxAllowedBranches: existingMaxBranches,
            branchCode: updatedProfile.branchCode,
            branchCity: updatedProfile.branchCity,
            updatedAt: nowIso,
          }),
          { merge: true }
        ),
        'upgrading store to Multi-Branch Business Group',
        6000
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `stores/${params.primaryStoreId}`);
    }
  }

  const cached = getCachedGroupBranches(params.primaryStoreId);
  const nextCache = [
    updatedProfile,
    ...cached
      .filter((b) => b.id !== updatedProfile.id)
      .map((b) => ({ ...b, isMultiBranch: true, businessGroupName: cleanGroupName })),
  ];
  saveCachedGroupBranches(params.primaryStoreId, nextCache);
  return updatedProfile;
}

export async function createBranchStoreInGroup(params: {
  primaryStoreId: string;
  ownerUid: string;
  ownerEmail: string;
  businessGroupName: string;
  branchName: string;
  branchCode?: string;
  branchCity?: string;
  branchAddress?: string;
  branchPhone?: string;
  branchManagerName?: string;
  parentProfile?: StoreSubscriptionProfile | null;
  existingGroupBranches?: StoreSubscriptionProfile[];
  defaultStaff?: User[];
}): Promise<StoreSubscriptionProfile> {
  const cleanBranchName = params.branchName.trim().slice(0, 200);
  if (!cleanBranchName) {
    throw new Error('Branch name is required.');
  }
  const slug =
    cleanBranchName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 10) || 'shop';
  const branchStoreId = `${params.primaryStoreId}_br_${slug}_${Date.now().toString(36)}`.slice(0, 120);
  const nowIso = new Date().toISOString();
  const parent = params.parentProfile;
  const cleanGroupName = params.businessGroupName.trim() || parent?.businessGroupName || parent?.storeName || 'Business Group';

  const currentGroup =
    params.existingGroupBranches && params.existingGroupBranches.length > 0
      ? params.existingGroupBranches
      : parent
      ? [parent]
      : [];
  const activeBranchesCount = currentGroup.filter((b) => isBranchLicenseUnlocked(b)).length;
  const maxAllowedBranches = getOwnerMaxAllowedBranches(currentGroup, parent);
  const requiresPaidLicense = activeBranchesCount >= maxAllowedBranches;
  const trialExpIso = new Date(Date.now() + 7 * 86400000).toISOString();

  const branchProfile: StoreSubscriptionProfile = {
    id: branchStoreId,
    ownerUid: params.ownerUid,
    ownerId: params.ownerUid,
    ownerEmail: params.ownerEmail.toLowerCase(),
    storeName: cleanBranchName,
    branchName: cleanBranchName,
    businessType: parent?.businessTypes?.[0] || parent?.businessType || 'general',
    businessTypes:
      parent?.businessTypes && parent.businessTypes.length > 0
        ? parent.businessTypes
        : [parent?.businessType || 'general'],
    ...(parent?.customBusinessLines && parent.customBusinessLines.length > 0
      ? { customBusinessLines: parent.customBusinessLines }
      : {}),
    phone: (params.branchPhone || parent?.phone || '').trim(),
    kraPin: parent?.kraPin || '',
    mpesaShortcode: parent?.mpesaShortcode || '',
    mpesaShortcodeType: parent?.mpesaShortcodeType || 'till',
    planType: requiresPaidLicense ? 'monthly' : 'trial',
    subscriptionStatus: requiresPaidLicense ? 'expired' : 'trial',
    expiresAt: requiresPaidLicense ? nowIso : trialExpIso,
    expiryDate: requiresPaidLicense ? nowIso : trialExpIso,
    licensePendingActivation: requiresPaidLicense,
    lastPaymentMethod: requiresPaidLicense ? undefined : 'free_trial',
    taxMode: parent?.taxMode || 'none',
    transactionWiseTax: parent?.transactionWiseTax ?? false,
    skipLegacySeed: true,
    isMultiBranch: true,
    businessGroupId: params.primaryStoreId,
    businessGroupName: cleanGroupName,
    parentStoreId: params.primaryStoreId,
    isBranchStore: true,
    isPrimaryBranch: false,
    maxAllowedBranches,
    branchCode: (params.branchCode || `BR-${Math.floor(10 + Math.random() * 89)}`).trim().toUpperCase().slice(0, 32),
    branchCity: (params.branchCity || '').trim().slice(0, 120),
    branchAddress: (params.branchAddress || '').trim().slice(0, 200),
    branchManagerName: (params.branchManagerName || '').trim().slice(0, 150),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  // Seed default users & branch flag in isolated branch localStorage immediately
  try {
    const seedUsers: User[] = (params.defaultStaff && params.defaultStaff.length > 0
      ? params.defaultStaff
      : [
          {
            id: 'usr-owner',
            name: params.branchManagerName?.trim() || `${cleanBranchName} Admin`,
            role: 'Admin' as const,
            roles: ['Admin' as const],
            email: params.ownerEmail.toLowerCase(),
            pin: params.parentProfile?.masterPin || '',
            phone: branchProfile.phone,
            status: 'active' as const,
            assignedBranchIds: [params.primaryStoreId, branchStoreId],
            updatedAt: nowIso,
          },
        ]
    ).map((u) => ({
      ...u,
      assignedBranchIds: Array.from(new Set([...(u.assignedBranchIds || [params.primaryStoreId]), branchStoreId])),
      updatedAt: nowIso,
    }));
    window.localStorage.setItem(resolveTenantStorageKey('retail_pos_users', branchStoreId), JSON.stringify(seedUsers));
    window.localStorage.setItem(resolveTenantStorageKey('rofani_pos_blank_mode', branchStoreId), 'true');
  } catch {}

  if (auth.currentUser && auth.currentUser.emailVerified && typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      await withFirestoreTimeout(
        setDoc(doc(db, 'stores', branchStoreId), cleanForFirestore(branchProfile), { merge: true }),
        `creating branch ${cleanBranchName}`,
        8000
      );

      const staffToSeed = params.defaultStaff && params.defaultStaff.length > 0
        ? params.defaultStaff
        : [
            {
              id: 'usr-owner',
              name: params.branchManagerName?.trim() || `${cleanBranchName} Admin`,
              role: 'Admin' as const,
              roles: ['Admin' as const],
              email: params.ownerEmail.toLowerCase(),
              pin: params.parentProfile?.masterPin || '',
              phone: branchProfile.phone,
              status: 'active' as const,
              assignedBranchIds: [params.primaryStoreId, branchStoreId],
              updatedAt: nowIso,
            },
          ];

      await Promise.all([
        ...staffToSeed.map((u) =>
          setDoc(
            getScopedDocRef('users', u.id, branchStoreId),
            cleanForFirestore({
              ...u,
              assignedBranchIds: Array.from(new Set([...(u.assignedBranchIds || [params.primaryStoreId]), branchStoreId])),
              updatedAt: nowIso,
            }),
            { merge: true }
          ).catch(() => {})
        ),
        setDoc(
          getScopedDocRef('settings', 'transaction', branchStoreId),
          cleanForFirestore({
            ...TRANSACTION_SETTINGS_DEFAULT,
            enableTransactionWiseTax: false,
            activePrefixFirmId: branchStoreId,
            updatedAt: nowIso,
          }),
          { merge: true }
        ).catch(() => {}),
      ]);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `stores/${branchStoreId}`);
      throw error;
    }
  }

  const existingCache = getCachedGroupBranches(params.primaryStoreId);
  const nextCache = [...existingCache.filter((b) => b.id !== branchStoreId), branchProfile];
  saveCachedGroupBranches(params.primaryStoreId, nextCache);
  return branchProfile;
}

export async function fetchBusinessGroupBranches(
  ownerUid: string | null | undefined,
  primaryStoreId: string,
  fallbackPrimaryProfile?: StoreSubscriptionProfile | null,
  options?: { forceRefresh?: boolean }
): Promise<StoreSubscriptionProfile[]> {
  const cached = getCachedGroupBranches(primaryStoreId);
  const map = new Map<string, StoreSubscriptionProfile>();

  if (fallbackPrimaryProfile) {
    map.set(fallbackPrimaryProfile.id || primaryStoreId, {
      ...fallbackPrimaryProfile,
      id: fallbackPrimaryProfile.id || primaryStoreId,
    });
  }
  cached.forEach((b) => {
    if (b?.id) map.set(b.id, b);
  });

  const canFetchFromCloud =
    Boolean(ownerUid) &&
    canAttemptCloudRead({ bypassQuotaLock: options?.forceRefresh }) &&
    (options?.forceRefresh ||
      cached.length === 0 ||
      !isCollectionCacheFresh(primaryStoreId, 'group_branches', DEFAULT_BRANCHES_CACHE_TTL_MS));

  if (canFetchFromCloud && ownerUid) {
    try {
      const snap = await withFirestoreTimeout(
        getDocs(query(collection(db, 'stores'), where('ownerUid', '==', ownerUid), limit(25))),
        'fetching business group branches',
        5000
      );
      snap.forEach((docSnap) => {
        const data = { id: docSnap.id, ...docSnap.data() } as StoreSubscriptionProfile;
        if (
          docSnap.id === primaryStoreId ||
          data.parentStoreId === primaryStoreId ||
          data.businessGroupId === primaryStoreId ||
          data.isBranchStore
        ) {
          map.set(docSnap.id, data);
        }
      });
      markCollectionSynced(primaryStoreId, 'group_branches');
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'stores');
    }
  }

  const list = Array.from(map.values());
  list.sort((a, b) => {
    if (a.id === primaryStoreId || !a.isBranchStore) return -1;
    if (b.id === primaryStoreId || !b.isBranchStore) return 1;
    return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
  });

  if (list.length > 0) {
    saveCachedGroupBranches(primaryStoreId, list);
  }
  return list;
}

export interface BranchAnalyticsSummary {
  storeId: string;
  branchName: string;
  branchCode: string;
  branchCity: string;
  isMainBranch: boolean;
  salesTotal: number;
  transactionsCount: number;
  cogsTotal: number;
  grossProfit: number;
  expensesTotal: number;
  wagesTotal: number;
  netProfit: number;
  stockValue: number;
  productCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  stockVarianceCount: number;
  staffCount: number;
  isOutlier: boolean;
  anomalySeverity: 'normal' | 'warning' | 'alert';
  anomalyReasons: string[];
}

export interface MultiBranchCombinedReport {
  branches: BranchAnalyticsSummary[];
  totals: {
    salesTotal: number;
    expensesTotal: number;
    wagesTotal: number;
    netProfit: number;
    stockValue: number;
    transactionsCount: number;
    outlierCount: number;
  };
  generatedAt: string;
}

const BRANCH_ANALYTICS_REPORT_CACHE_PREFIX = 'rofani_branch_analytics_cache_';
const branchAnalyticsMemoryCache = new Map<string, { report: MultiBranchCombinedReport; branchSignature: string; cachedAt: number }>();

function readLocalTenantArray<T>(key: string, storeId: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(resolveTenantStorageKey(key, storeId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function fetchMultiBranchCombinedAnalytics(
  branches: StoreSubscriptionProfile[],
  activeBranchStoreId: string,
  activeLiveData?: {
    products: Product[];
    transactions: Transaction[];
    expenses: Expense[];
    users: User[];
    salaryPayouts?: any[];
    commissionPayouts?: any[];
  },
  options?: { forceRefresh?: boolean; startDateIso?: string; endDateIso?: string }
): Promise<MultiBranchCombinedReport> {
  const dateSig = options?.startDateIso || options?.endDateIso
    ? `${options.startDateIso || ''}_${options.endDateIso || ''}`
    : 'all';
  const branchSignature = `${branches.map((b) => b.id).sort().join(',')}::${dateSig}`;
  const cacheKey = `${BRANCH_ANALYTICS_REPORT_CACHE_PREFIX}${activeBranchStoreId || 'default'}`;

  if (!options?.forceRefresh && branchAnalyticsMemoryCache.has(cacheKey)) {
    const mem = branchAnalyticsMemoryCache.get(cacheKey)!;
    if (
      mem.branchSignature === branchSignature &&
      Date.now() - mem.cachedAt < DEFAULT_COLLECTION_CACHE_TTL_MS
    ) {
      return mem.report;
    }
  }

  const canQueryCloud = canAttemptCloudRead({ bypassQuotaLock: options?.forceRefresh });

  const rawSummaries: BranchAnalyticsSummary[] = await Promise.all(
    branches.map(async (branch, idx) => {
      const sid = branch.id;
      const isActive = sid === activeBranchStoreId;

      let prods: Product[] = isActive && activeLiveData ? activeLiveData.products : readLocalTenantArray<Product>('retail_pos_products', sid);
      let sales: Transaction[] = isActive && activeLiveData ? activeLiveData.transactions : readLocalTenantArray<Transaction>('retail_pos_transactions', sid);
      let exps: Expense[] = isActive && activeLiveData ? activeLiveData.expenses : readLocalTenantArray<Expense>('retail_pos_expenses', sid);
      let usersList: User[] = isActive && activeLiveData ? activeLiveData.users : readLocalTenantArray<User>('retail_pos_users', sid);
      const salaryPayouts = isActive && activeLiveData?.salaryPayouts
        ? activeLiveData.salaryPayouts
        : readLocalTenantArray<any>('retail_pos_salary_payouts', sid);
      const commissionPayouts = isActive && activeLiveData?.commissionPayouts
        ? activeLiveData.commissionPayouts
        : readLocalTenantArray<any>('retail_pos_commission_payouts', sid);

      if (!isActive && canQueryCloud) {
        const fetchOpts: CloudFetchOptions = {
          forceRefresh: false,
          maxAgeMs: DEFAULT_COLLECTION_CACHE_TTL_MS,
          limitCount: DEFAULT_TRANSACTIONS_FETCH_LIMIT,
        };
        const catalogFetchOpts: CloudFetchOptions = {
          forceRefresh: false,
          maxAgeMs: CATALOG_DELTA_CACHE_TTL_MS,
          limitCount: DEFAULT_DELTA_FALLBACK_LIMIT,
        };
        const [cloudProds, cloudSales, cloudExps, cloudUsers] = await Promise.all([
          fetchProductsFromCloud(sid, catalogFetchOpts).catch(() => []),
          options?.startDateIso && options?.endDateIso
            ? fetchTransactionsByDateRangeFromCloud(sid, options.startDateIso, options.endDateIso, fetchOpts).catch(() => [])
            : fetchTransactionsFromCloud(sid, fetchOpts).catch(() => []),
          options?.startDateIso && options?.endDateIso
            ? fetchExpensesByDateRangeFromCloud(sid, options.startDateIso, options.endDateIso, fetchOpts).catch(() => [])
            : fetchExpensesFromCloud(sid, fetchOpts).catch(() => []),
          fetchUsersFromCloud(sid, catalogFetchOpts).catch(() => []),
        ]);
        if (cloudProds.length > 0) prods = cloudProds;
        if (cloudSales.length > 0) sales = cloudSales;
        if (cloudExps.length > 0) exps = cloudExps;
        if (cloudUsers.length > 0) usersList = cloudUsers;
      }

      if (options?.startDateIso || options?.endDateIso) {
        const startMs = options.startDateIso ? Date.parse(options.startDateIso) : -Infinity;
        const endMs = options.endDateIso ? Date.parse(options.endDateIso) : Infinity;
        sales = sales.filter((tx) => {
          const ms = Date.parse(tx.date);
          return Number.isFinite(ms) && ms >= startMs && ms <= endMs;
        });
        exps = exps.filter((e) => {
          const ms = Date.parse(e.date);
          return Number.isFinite(ms) && ms >= startMs && ms <= endMs;
        });
      }

      let salesTotal = 0;
      let cogsTotal = 0;
      let commissionAccrued = 0;
      sales.forEach((tx) => {
        const amt = Number(tx.grandTotal || 0);
        salesTotal += amt;
        (tx.items || []).forEach((item) => {
          const unitCost = Number(item.product?.costPrice ?? item.product?.buyingPrice ?? 0);
          cogsTotal += unitCost * Number(item.quantity || 0);
        });
        if (tx.cashierCommissionAmount) {
          commissionAccrued += Number(tx.cashierCommissionAmount || 0);
        }
      });

      const expensesTotal = exps.reduce((sum, e) => sum + Number(e.amount || 0), 0);
      const paidSalaries = salaryPayouts.reduce((sum, p) => sum + Number(p.netPaid || p.amount || 0), 0);
      const paidCommissions = commissionPayouts.reduce((sum, c) => sum + Number(c.amount || 0), 0);
      const accruedBasePay = usersList.reduce((sum, u) => sum + Number(u.basePayRate || 0) + Number(u.fixedAllowance || 0), 0);
      const wagesTotal = paidSalaries > 0 || paidCommissions > 0
        ? paidSalaries + paidCommissions
        : commissionAccrued + (sales.length > 0 ? accruedBasePay : 0);

      const grossProfit = salesTotal - cogsTotal;
      const netProfit = grossProfit - expensesTotal - wagesTotal;

      let stockValue = 0;
      let lowStockCount = 0;
      let outOfStockCount = 0;
      let stockVarianceCount = 0;
      prods.forEach((p) => {
        const qty = Number(p.stockQuantity ?? p.stock ?? 0);
        const cost = Number(p.costPrice ?? p.buyingPrice ?? 0);
        const minAlert = Number(p.minStockAlert ?? 5);
        stockValue += Math.max(0, qty) * cost;
        if (qty <= 0) {
          outOfStockCount += 1;
          stockVarianceCount += 1;
        } else if (qty <= minAlert) {
          lowStockCount += 1;
        }
        if (qty < 0 || (p.sellingPrice > 0 && cost > p.sellingPrice)) {
          stockVarianceCount += 1;
        }
      });

      return {
        storeId: sid,
        branchName: branch.storeName || `Branch ${idx + 1}`,
        branchCode: branch.branchCode || (idx === 0 ? 'MAIN-01' : `BR-0${idx + 1}`),
        branchCity: branch.branchCity || 'Main Location',
        isMainBranch: !branch.isBranchStore || idx === 0,
        salesTotal,
        transactionsCount: sales.length,
        cogsTotal,
        grossProfit,
        expensesTotal,
        wagesTotal,
        netProfit,
        stockValue,
        productCount: prods.length,
        lowStockCount,
        outOfStockCount,
        stockVarianceCount,
        staffCount: usersList.length,
        isOutlier: false,
        anomalySeverity: 'normal',
        anomalyReasons: [],
      };
    })
  );

  // Detect branches whose performance or stock variance is out of line with the rest
  const activeBranchesWithSales = rawSummaries.filter((b) => b.salesTotal > 0);
  const avgSales =
    activeBranchesWithSales.length > 0
      ? activeBranchesWithSales.reduce((s, b) => s + b.salesTotal, 0) / activeBranchesWithSales.length
      : 0;
  const avgVarianceRate =
    rawSummaries.length > 0
      ? rawSummaries.reduce(
          (s, b) => s + (b.productCount > 0 ? b.stockVarianceCount / b.productCount : 0),
          0
        ) / rawSummaries.length
      : 0;

  const analyzed = rawSummaries.map((b) => {
    const reasons: string[] = [];
    let severity: 'normal' | 'warning' | 'alert' = 'normal';

    if (rawSummaries.length > 1 && avgSales > 0) {
      if (b.salesTotal === 0) {
        reasons.push('No recorded sales yet compared to active peer branches');
        severity = 'warning';
      } else if (b.salesTotal < avgSales * 0.55) {
        const pctBelow = Math.round(((avgSales - b.salesTotal) / avgSales) * 100);
        reasons.push(`Sales ${pctBelow}% below group average`);
        severity = 'alert';
      }
    }

    if (b.netProfit < 0) {
      reasons.push(`Operating at a net loss (${formatMoney(-Math.abs(Math.round(b.netProfit)))})`);
      severity = 'alert';
    } else if (b.salesTotal > 0 && b.expensesTotal + b.wagesTotal > b.salesTotal * 0.65) {
      reasons.push('Expenses & wages exceed 65% of branch revenue');
      if (severity === 'normal') severity = 'warning';
    }

    const varianceRate = b.productCount > 0 ? b.stockVarianceCount / b.productCount : 0;
    if (b.stockVarianceCount > 0 && (varianceRate > Math.max(0.2, avgVarianceRate * 1.6) || b.outOfStockCount >= 5)) {
      reasons.push(
        `${b.stockVarianceCount} stock variance / out-of-stock item${b.stockVarianceCount === 1 ? '' : 's'} needing review`
      );
      if (severity === 'normal') severity = 'warning';
    }

    return {
      ...b,
      isOutlier: reasons.length > 0,
      anomalySeverity: severity,
      anomalyReasons: reasons,
    };
  });

  const totals = analyzed.reduce(
    (acc, b) => ({
      salesTotal: acc.salesTotal + b.salesTotal,
      expensesTotal: acc.expensesTotal + b.expensesTotal,
      wagesTotal: acc.wagesTotal + b.wagesTotal,
      netProfit: acc.netProfit + b.netProfit,
      stockValue: acc.stockValue + b.stockValue,
      transactionsCount: acc.transactionsCount + b.transactionsCount,
      outlierCount: acc.outlierCount + (b.isOutlier ? 1 : 0),
    }),
    {
      salesTotal: 0,
      expensesTotal: 0,
      wagesTotal: 0,
      netProfit: 0,
      stockValue: 0,
      transactionsCount: 0,
      outlierCount: 0,
    }
  );

  const report: MultiBranchCombinedReport = {
    branches: analyzed,
    totals,
    generatedAt: new Date().toISOString(),
  };

  branchAnalyticsMemoryCache.set(cacheKey, {
    report,
    branchSignature,
    cachedAt: Date.now(),
  });
  return report;
}

export async function syncCrossBranchStaffAssignment(params: {
  user: User;
  targetBranchIds: string[];
  allBranchIds: string[];
}): Promise<User> {
  const uniqueTargetIds = Array.from(new Set(params.targetBranchIds.filter(Boolean)));
  const updatedUser: User = {
    ...params.user,
    assignedBranchIds: uniqueTargetIds,
    updatedAt: new Date().toISOString(),
  };

  const canCloud = Boolean(
    auth.currentUser &&
      auth.currentUser.emailVerified &&
      typeof navigator !== 'undefined' &&
      navigator.onLine
  );

  // Sync worker record into every assigned branch's isolated users storage & cloud subcollection
  await Promise.all(
    uniqueTargetIds.map(async (branchId) => {
      try {
        const key = resolveTenantStorageKey('retail_pos_users', branchId);
        const raw = window.localStorage.getItem(key);
        const existing: User[] = raw ? JSON.parse(raw) : [];
        const exists = Array.isArray(existing) && existing.some((u) => u.id === updatedUser.id);
        const nextList = exists
          ? existing.map((u) => (u.id === updatedUser.id ? updatedUser : u))
          : [...(Array.isArray(existing) ? existing : []), updatedUser];
        saveToIDB(key, nextList).catch(() => {});
        safeSetRawItem(key, JSON.stringify(stripLargeBase64Media(nextList, 500)));
      } catch {}

      if (canCloud) {
        await saveUserToCloud(updatedUser, branchId).catch(() => {});
      }
    })
  );

  // Update assignedBranchIds on unassigned branches cleanly if worker already existed there
  const unassignedIds = params.allBranchIds.filter((id) => !uniqueTargetIds.includes(id));
  await Promise.all(
    unassignedIds.map(async (branchId) => {
      try {
        const key = resolveTenantStorageKey('retail_pos_users', branchId);
        const raw = window.localStorage.getItem(key);
        const existing: User[] = raw ? JSON.parse(raw) : [];
        if (Array.isArray(existing) && existing.some((u) => u.id === updatedUser.id)) {
          const nextList = existing.filter((u) => u.id !== updatedUser.id);
          saveToIDB(key, nextList).catch(() => {});
          safeSetRawItem(key, JSON.stringify(stripLargeBase64Media(nextList, 500)));
          if (canCloud && updatedUser.role !== 'Admin') {
            await deleteUserFromCloud(updatedUser.id, branchId).catch(() => {});
          }
        }
      } catch {}
    })
  );

  return updatedUser;
}

// ---------------- CUSTOMER DEPOSITS & PARTIAL PAYMENTS SESSION-GATED SYNC ----------------

export function subscribeToCustomerDeposits(
  onUpdate: (records: CustomerDepositRecord[]) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  return subscribeOneShotCollection<CustomerDepositRecord>({
    storeId,
    subCollectionName: 'customer_deposits',
    localStorageKey: 'retail_pos_customer_deposits',
    operationLabel: 'fetching customer deposits from Cloud Firestore',
    limitCount: 100,
    sortLoaded: (items) =>
      [...items].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    onUpdate,
    onError,
  });
}

export async function saveCustomerDepositToCloud(
  record: CustomerDepositRecord,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('customer_deposits', sid)}/${record.id}`;
  const stamped: CustomerDepositRecord = {
    ...record,
    updatedAt: record.updatedAt || new Date().toISOString(),
  };
  try {
    const docRef = getScopedDocRef('customer_deposits', record.id, sid);
    const cleaned = cleanForFirestore(stamped);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleaned, updatedAt: serverTimestamp() }, { merge: true }),
      `saving customer deposit ${record.receiptRef || record.id}`
    );
    upsertCachedCollectionItem(sid, 'customer_deposits', stamped);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

// ---------------- CUSTOMER COMPLAINTS SESSION-GATED SYNC ----------------

export function subscribeToCustomerComplaints(
  onUpdate: (complaints: CustomerComplaint[]) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  return subscribeOneShotCollection<CustomerComplaint>({
    storeId,
    subCollectionName: 'customer_complaints',
    localStorageKey: 'retail_pos_customer_complaints',
    operationLabel: 'fetching customer complaints from Cloud Firestore',
    limitCount: DEFAULT_DELTA_FALLBACK_LIMIT,
    sortLoaded: (items) =>
      [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    onUpdate,
    onError,
  });
}

export async function saveCustomerComplaintToCloud(
  complaint: CustomerComplaint,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('customer_complaints', sid)}/${complaint.id}`;
  const stamped: CustomerComplaint = {
    ...complaint,
    updatedAt: complaint.updatedAt || new Date().toISOString(),
  };
  try {
    const docRef = getScopedDocRef('customer_complaints', complaint.id, sid);
    const cleaned = cleanForFirestore(stamped);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleaned, updatedAt: serverTimestamp() }, { merge: true }),
      `saving customer complaint ${complaint.complaintNumber || complaint.id}`
    );
    upsertCachedCollectionItem(sid, 'customer_complaints', stamped);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

// ---------------- CUSTOMER GOODS RETURNS & RESTOCK SESSION-GATED SYNC ----------------

export function subscribeToCustomerReturns(
  onUpdate: (returns: CustomerReturnRecord[]) => void,
  onError?: (err: any) => void,
  storeId?: string
) {
  return subscribeOneShotCollection<CustomerReturnRecord>({
    storeId,
    subCollectionName: 'customer_returns',
    localStorageKey: 'retail_pos_customer_returns',
    operationLabel: 'fetching customer returns from Cloud Firestore',
    limitCount: 100,
    sortLoaded: (items) =>
      [...items].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    onUpdate,
    onError,
  });
}

export async function fetchSecondaryCustomerLedgersFromCloud(
  storeId?: string,
  options?: { forceRefresh?: boolean; fullRebuild?: boolean; bypassQuotaLock?: boolean }
): Promise<{
  deposits: CustomerDepositRecord[];
  complaints: CustomerComplaint[];
  returns: CustomerReturnRecord[];
}> {
  const sid = resolveCloudStoreId(storeId);
  const localDeposits = readCachedLocalArray<CustomerDepositRecord>('retail_pos_customer_deposits', sid);
  const localComplaints = readCachedLocalArray<CustomerComplaint>('retail_pos_customer_complaints', sid);
  const localReturns = readCachedLocalArray<CustomerReturnRecord>('retail_pos_customer_returns', sid);

  if (
    !options?.forceRefresh &&
    !options?.fullRebuild &&
    (hasFetchedThisSession(sid, 'secondary_customer_ledgers') ||
      hasLocalCacheMarker(sid, 'secondary_customer_ledgers'))
  ) {
    return {
      deposits: localDeposits,
      complaints: localComplaints,
      returns: localReturns,
    };
  }

  const fetchOpts: CloudFetchOptions = {
    forceRefresh: options?.forceRefresh,
    fullRebuild: options?.fullRebuild,
    bypassQuotaLock: options?.bypassQuotaLock,
    maxAgeMs: DEFAULT_COLLECTION_CACHE_TTL_MS,
    limitCount: DEFAULT_DELTA_FALLBACK_LIMIT,
  };
  const [deposits, complaints, returns] = await Promise.all([
    fetchCachedStoreCollection<CustomerDepositRecord>(
      'customer_deposits',
      'retail_pos_customer_deposits',
      'fetching customer deposits from Cloud Firestore',
      sid,
      fetchOpts
    ).catch(() => localDeposits),
    fetchCachedStoreCollection<CustomerComplaint>(
      'customer_complaints',
      'retail_pos_customer_complaints',
      'fetching customer complaints from Cloud Firestore',
      sid,
      fetchOpts
    ).catch(() => localComplaints),
    fetchCachedStoreCollection<CustomerReturnRecord>(
      'customer_returns',
      'retail_pos_customer_returns',
      'fetching customer returns from Cloud Firestore',
      sid,
      fetchOpts
    ).catch(() => localReturns),
  ]);
  markFetchedThisSession(sid, 'secondary_customer_ledgers');
  markLocalCachePresent(sid, 'secondary_customer_ledgers');
  return { deposits, complaints, returns };
}

export async function saveCustomerReturnToCloud(
  ret: CustomerReturnRecord,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('customer_returns', sid)}/${ret.id}`;
  const stamped: CustomerReturnRecord = {
    ...ret,
    updatedAt: ret.updatedAt || new Date().toISOString(),
  };
  try {
    const docRef = getScopedDocRef('customer_returns', ret.id, sid);
    const cleaned = cleanForFirestore(stamped);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleaned, updatedAt: serverTimestamp() }, { merge: true }),
      `saving customer return ${ret.returnNumber || ret.id}`
    );
    upsertCachedCollectionItem(sid, 'customer_returns', stamped);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

// ---------------- INVENTORY OFFERS, STOCK COUNT AUDITS & BAD STOCK SYNC ----------------

export async function fetchInventoryLedgersFromCloud(
  storeId?: string,
  options?: { forceRefresh?: boolean; fullRebuild?: boolean; bypassQuotaLock?: boolean }
): Promise<{
  offers: OfferDeal[];
  stockAudits: StockCountAudit[];
  badStockRecords: BadStockRecord[];
}> {
  const sid = resolveCloudStoreId(storeId);
  const localOffers = readCachedLocalArray<OfferDeal>('retail_pos_offers', sid);
  const localAudits = readCachedLocalArray<StockCountAudit>('retail_pos_stock_audits', sid);
  const localBadStock = readCachedLocalArray<BadStockRecord>('retail_pos_bad_stock', sid);

  if (
    !options?.forceRefresh &&
    !options?.fullRebuild &&
    (hasFetchedThisSession(sid, 'inventory_ledgers') ||
      hasLocalCacheMarker(sid, 'inventory_ledgers'))
  ) {
    return {
      offers: localOffers,
      stockAudits: localAudits,
      badStockRecords: localBadStock,
    };
  }

  const fetchOpts: CloudFetchOptions = {
    forceRefresh: options?.forceRefresh,
    fullRebuild: options?.fullRebuild,
    bypassQuotaLock: options?.bypassQuotaLock,
    maxAgeMs: DEFAULT_COLLECTION_CACHE_TTL_MS,
    limitCount: DEFAULT_DELTA_FALLBACK_LIMIT,
  };

  const [offers, stockAudits, badStockRecords] = await Promise.all([
    fetchCachedStoreCollection<OfferDeal>(
      'offers',
      'retail_pos_offers',
      'fetching store promotional offers from Cloud Firestore',
      sid,
      fetchOpts
    ).catch(() => localOffers),
    fetchCachedStoreCollection<StockCountAudit>(
      'stock_count_audits',
      'retail_pos_stock_audits',
      'fetching physical stock count audits from Cloud Firestore',
      sid,
      fetchOpts
    ).catch(() => localAudits),
    fetchCachedStoreCollection<BadStockRecord>(
      'bad_stock',
      'retail_pos_bad_stock',
      'fetching bad and damaged stock records from Cloud Firestore',
      sid,
      fetchOpts
    ).catch(() => localBadStock),
  ]);

  markFetchedThisSession(sid, 'inventory_ledgers');
  markLocalCachePresent(sid, 'inventory_ledgers');
  return { offers, stockAudits, badStockRecords };
}

export async function saveOfferToCloud(offer: OfferDeal, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('offers', sid)}/${offer.id}`;
  const stamped: OfferDeal = {
    ...offer,
    storeId: offer.storeId || sid,
    updatedAt: offer.updatedAt || new Date().toISOString(),
  };
  try {
    const docRef = getScopedDocRef('offers', offer.id, sid);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleanForFirestore(stamped), updatedAt: serverTimestamp() }, { merge: true }),
      `saving offer ${offer.code || offer.id}`
    );
    upsertCachedCollectionItem(sid, 'offers', stamped);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteOfferFromCloud(offerId: string, storeId?: string): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('offers', sid)}/${offerId}`;
  try {
    await withFirestoreTimeout(
      deleteDoc(getScopedDocRef('offers', offerId, sid)),
      `deleting offer ${offerId}`
    );
    removeCachedCollectionItem(sid, 'offers', offerId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function saveStockCountAuditToCloud(
  audit: StockCountAudit,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('stock_count_audits', sid)}/${audit.id}`;
  const stamped: StockCountAudit = {
    ...audit,
    updatedAt: audit.updatedAt || new Date().toISOString(),
  };
  try {
    const docRef = getScopedDocRef('stock_count_audits', audit.id, sid);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleanForFirestore(stamped), updatedAt: serverTimestamp() }, { merge: true }),
      `saving stock count audit ${audit.id}`
    );
    upsertCachedCollectionItem(sid, 'stock_count_audits', stamped);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export function sanitizeStockAuditLogPayload(
  entry: StockAuditLog,
  storeId: string
): StockAuditLog {
  const safeId = String(entry.id || `sal-${Date.now()}-${Math.floor(Math.random() * 10000)}`)
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 128);
  const cleanNote = String(entry.note || '').trim().slice(0, 500);
  const safeNote = cleanNote.length >= 3 ? cleanNote : 'Stock adjustment';
  const beforeQty = Number(entry.beforeQty);
  const afterQty = Number(entry.afterQty);
  const deltaQty = Number(entry.deltaQty);
  return {
    id: safeId,
    storeId,
    productId: String(entry.productId || 'unknown').slice(0, 128),
    sku: String(entry.sku || '').slice(0, 128),
    itemName: (String(entry.itemName || 'Item').trim() || 'Item').slice(0, 240),
    deltaQty: Number.isFinite(deltaQty) ? deltaQty : 0,
    beforeQty: Number.isFinite(beforeQty) ? beforeQty : 0,
    afterQty: Number.isFinite(afterQty) ? afterQty : 0,
    note: safeNote,
    actorId: (String(entry.actorId || 'unknown').trim() || 'unknown').slice(0, 128),
    actorName: (String(entry.actorName || 'Staff').trim() || 'Staff').slice(0, 160),
    role: (String(entry.role || 'Staff').trim() || 'Staff').slice(0, 80),
    usedOwnerPin: Boolean(entry.usedOwnerPin),
    deviceId: (String(entry.deviceId || 'unknown').trim() || 'unknown').slice(0, 80),
    createdAt: String(entry.createdAt || new Date().toISOString()).slice(0, 64),
  };
}

/**
 * Append-only write to stores/{storeId}/stockAuditLogs/{logId}.
 * Intentionally does NOT use merge or update so Firestore rules enforce strict immutability.
 */
export async function saveStockAuditLogToCloud(
  entry: StockAuditLog,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId || entry.storeId);
  const sanitized = sanitizeStockAuditLogPayload(entry, sid);
  const path = `${getScopedCollectionPath('stockAuditLogs', sid)}/${sanitized.id}`;
  try {
    const docRef = getScopedDocRef('stockAuditLogs', sanitized.id, sid);
    await withFirestoreTimeout(
      setDoc(docRef, sanitized),
      `appending stock audit log ${sanitized.id}`
    );
    upsertCachedCollectionItem(sid, 'stockAuditLogs', sanitized);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

/**
 * Bounded one-time fetch of append-only stock audit logs for a single product.
 * Intentionally uses getDocs (never onSnapshot) to protect read quotas.
 */
export async function fetchStockAuditLogsForProductFromCloud(
  productId: string,
  storeId?: string,
  maxItems: number = 40
): Promise<StockAuditLog[]> {
  if (!productId) return [];
  const sid = resolveCloudStoreId(storeId);
  const cacheKey = `${sid}::${productId}`;
  const cached = stockAuditLogsSessionCache.get(cacheKey);
  if (cached) return cached;
  if (!canAttemptCloudRead()) return [];

  const existingFlight = inFlightStockAuditLogsMap.get(cacheKey);
  if (existingFlight) return existingFlight;

  const colPath = getScopedCollectionPath('stockAuditLogs', sid);
  const cappedLimit = Math.max(1, Math.min(50, maxItems));
  const flight = (async () => {
    try {
      const colRef = collection(db, 'stores', sid, 'stockAuditLogs');
      const q = query(
        colRef,
        where('productId', '==', productId),
        limit(cappedLimit)
      );
      const snap = await withFirestoreTimeout(
        getDocs(q),
        `fetching stock audit logs for ${productId}`
      );
      recordDevFirestoreRead({
        collection: colPath,
        docsCount: snap.size || 1,
        source: `fetchStockAuditLogsForProductFromCloud (${productId})`,
        mode: 'bounded',
      });
      const logs = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Record<string, any>) } as StockAuditLog))
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      stockAuditLogsSessionCache.set(cacheKey, logs);
      return logs;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colPath);
      return [];
    } finally {
      inFlightStockAuditLogsMap.delete(cacheKey);
    }
  })();
  inFlightStockAuditLogsMap.set(cacheKey, flight);
  return flight;
}

const VALID_STOCK_LOG_ACTIONS: StockLogAction[] = [
  'Stock Count',
  'Quick Restock',
  'Return',
  'Adjustment',
];

export function sanitizeStockLogPayload(
  entry: StockLogEntry,
  storeId: string
): StockLogEntry {
  const safeId = String(entry.id || `sl-${Date.now()}-${Math.floor(Math.random() * 10000)}`)
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 128);
  const action: StockLogAction = VALID_STOCK_LOG_ACTIONS.includes(entry.action)
    ? entry.action
    : 'Adjustment';
  const previousQty = Number(entry.previousQty);
  const newQty = Number(entry.newQty);
  const safePrev = Number.isFinite(previousQty) ? previousQty : 0;
  const safeNew = Number.isFinite(newQty) ? newQty : safePrev;
  const rawDiff = Number(entry.difference);
  const safeDiff = Number.isFinite(rawDiff) ? rawDiff : safeNew - safePrev;
  const cleanNote = String(entry.note || '').trim().slice(0, 500);
  const requiresNote = action === 'Quick Restock' || (action === 'Stock Count' && safeDiff !== 0);
  const safeNote =
    cleanNote.length >= 3
      ? cleanNote
      : requiresNote
      ? action === 'Quick Restock'
        ? 'Quick restock'
        : 'Stock count variance'
      : cleanNote;
  return {
    id: safeId,
    storeId,
    timestamp: (String(entry.timestamp || new Date().toISOString()).trim() || new Date().toISOString()).slice(0, 64),
    workerId: (String(entry.workerId || 'unknown').trim() || 'unknown').slice(0, 128),
    workerName: (String(entry.workerName || 'Staff').trim() || 'Staff').slice(0, 160),
    itemId: (String(entry.itemId || 'unknown').trim() || 'unknown').slice(0, 128),
    itemName: (String(entry.itemName || 'Item').trim() || 'Item').slice(0, 240),
    action,
    previousQty: safePrev,
    newQty: safeNew,
    difference: safeDiff,
    note: safeNote,
  };
}

/**
 * Append-only write to stores/{storeId}/stockLogs/{logId}.
 * Intentionally does NOT merge or update so Firestore rules enforce strict immutability.
 */
export async function saveStockLogToCloud(
  entry: StockLogEntry,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId || entry.storeId);
  const sanitized = sanitizeStockLogPayload(entry, sid);
  const path = `${getScopedCollectionPath('stockLogs', sid)}/${sanitized.id}`;
  try {
    const docRef = getScopedDocRef('stockLogs', sanitized.id, sid);
    await withFirestoreTimeout(
      setDoc(docRef, sanitized),
      `appending stock log ${sanitized.id}`
    );
    upsertCachedCollectionItem(sid, 'stockLogs', sanitized);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

/**
 * Bounded one-time fetch of append-only stockLogs under stores/{storeId}/stockLogs.
 * Uses getDocs (never onSnapshot) to keep Firestore read quotas low.
 */
export async function fetchStockLogsFromCloud(
  storeId?: string,
  options?: { workerId?: string; maxItems?: number; beforeTimestamp?: string; allowManual?: boolean }
): Promise<StockLogEntry[]> {
  if (!canAttemptCloudRead({ allowManual: options?.allowManual })) return [];
  const sid = resolveCloudStoreId(storeId);
  const colPath = getScopedCollectionPath('stockLogs', sid);
  const cappedLimit = Math.max(1, Math.min(50, options?.maxItems ?? 40));
  try {
    const colRef = collection(db, 'stores', sid, 'stockLogs');
    const q = options?.workerId
      ? query(colRef, where('workerId', '==', options.workerId), limit(cappedLimit))
      : options?.beforeTimestamp
      ? query(
          colRef,
          where('timestamp', '<', options.beforeTimestamp),
          orderBy('timestamp', 'desc'),
          limit(cappedLimit)
        )
      : query(colRef, orderBy('timestamp', 'desc'), limit(cappedLimit));
    const snap = await withFirestoreTimeout(
      getDocs(q),
      `fetching stock logs for store ${sid}`
    );
    recordDevFirestoreRead({
      collection: colPath,
      docsCount: snap.size || 1,
      source: options?.workerId ? `fetchStockLogsFromCloud (${options.workerId})` : 'fetchStockLogsFromCloud (paged)',
      mode: 'bounded',
    });
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Record<string, any>) } as StockLogEntry))
      .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
    return [];
  }
}

export async function saveBadStockRecordToCloud(
  record: BadStockRecord,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('bad_stock', sid)}/${record.id}`;
  const stamped: BadStockRecord = {
    ...record,
    storeId: record.storeId || sid,
    updatedAt: record.updatedAt || new Date().toISOString(),
  };
  try {
    const docRef = getScopedDocRef('bad_stock', record.id, sid);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleanForFirestore(stamped), updatedAt: serverTimestamp() }, { merge: true }),
      `saving bad stock record ${record.productName || record.id}`
    );
    upsertCachedCollectionItem(sid, 'bad_stock', stamped);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteBadStockRecordFromCloud(
  recordId: string,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('bad_stock', sid)}/${recordId}`;
  try {
    await withFirestoreTimeout(
      deleteDoc(getScopedDocRef('bad_stock', recordId, sid)),
      `deleting bad stock record ${recordId}`
    );
    removeCachedCollectionItem(sid, 'bad_stock', recordId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ---------------- PURCHASING (PURCHASE ORDERS, BILLS & DEBIT NOTE RETURNS) SYNC ----------------

export async function fetchPurchaseLedgersFromCloud(
  storeId?: string,
  options?: { forceRefresh?: boolean; fullRebuild?: boolean; bypassQuotaLock?: boolean }
): Promise<{
  purchaseOrders: PurchaseOrder[];
  purchaseReturns: PurchaseReturnRecord[];
}> {
  const sid = resolveCloudStoreId(storeId);
  const [localOrders, localReturns] = await Promise.all([
    loadCachedCollectionArray<PurchaseOrder>('retail_pos_purchase_orders', sid),
    loadCachedCollectionArray<PurchaseReturnRecord>('retail_pos_purchase_returns', sid),
  ]);

  const ordersFresh = isCollectionCacheFresh(sid, 'purchase_orders', DEFAULT_COLLECTION_CACHE_TTL_MS);
  const returnsFresh = isCollectionCacheFresh(sid, 'purchase_returns', DEFAULT_COLLECTION_CACHE_TTL_MS);

  if (
    !options?.forceRefresh &&
    !options?.fullRebuild &&
    (hasFetchedThisSession(sid, 'purchase_ledgers') ||
      hasLocalCacheMarker(sid, 'purchase_ledgers') ||
      (ordersFresh && returnsFresh))
  ) {
    return {
      purchaseOrders: localOrders,
      purchaseReturns: localReturns,
    };
  }

  const fetchOpts: CloudFetchOptions = {
    forceRefresh: options?.forceRefresh,
    fullRebuild: options?.fullRebuild,
    bypassQuotaLock: options?.bypassQuotaLock,
    maxAgeMs: DEFAULT_COLLECTION_CACHE_TTL_MS,
    limitCount: DEFAULT_DELTA_FALLBACK_LIMIT,
  };

  const [purchaseOrders, purchaseReturns] = await Promise.all([
    fetchCachedStoreCollection<PurchaseOrder>(
      'purchase_orders',
      'retail_pos_purchase_orders',
      'fetching purchase orders & bills from Cloud Firestore',
      sid,
      fetchOpts
    ).catch(() => localOrders),
    fetchCachedStoreCollection<PurchaseReturnRecord>(
      'purchase_returns',
      'retail_pos_purchase_returns',
      'fetching purchase return debit notes from Cloud Firestore',
      sid,
      fetchOpts
    ).catch(() => localReturns),
  ]);

  markFetchedThisSession(sid, 'purchase_ledgers');
  markLocalCachePresent(sid, 'purchase_ledgers');
  return { purchaseOrders, purchaseReturns };
}

export async function savePurchaseOrderToCloud(
  order: PurchaseOrder,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('purchase_orders', sid)}/${order.id}`;
  const stamped: PurchaseOrder = {
    ...order,
    updatedAt: order.updatedAt || new Date().toISOString(),
  };
  try {
    const docRef = getScopedDocRef('purchase_orders', order.id, sid);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleanForFirestore(stamped), updatedAt: serverTimestamp() }, { merge: true }),
      `saving purchase order ${order.poNumber || order.id}`
    );
    upsertCachedCollectionItem(sid, 'purchase_orders', stamped);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deletePurchaseOrderFromCloud(
  orderId: string,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('purchase_orders', sid)}/${orderId}`;
  try {
    await withFirestoreTimeout(
      deleteDoc(getScopedDocRef('purchase_orders', orderId, sid)),
      `deleting purchase order ${orderId}`
    );
    removeCachedCollectionItem(sid, 'purchase_orders', orderId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function savePurchaseReturnToCloud(
  ret: PurchaseReturnRecord,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('purchase_returns', sid)}/${ret.id}`;
  const stamped: PurchaseReturnRecord = {
    ...ret,
    storeId: ret.storeId || sid,
    updatedAt: ret.updatedAt || new Date().toISOString(),
  };
  try {
    const docRef = getScopedDocRef('purchase_returns', ret.id, sid);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleanForFirestore(stamped), updatedAt: serverTimestamp() }, { merge: true }),
      `saving purchase return ${ret.debitNoteNumber || ret.id}`
    );
    upsertCachedCollectionItem(sid, 'purchase_returns', stamped);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deletePurchaseReturnFromCloud(
  returnId: string,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('purchase_returns', sid)}/${returnId}`;
  try {
    await withFirestoreTimeout(
      deleteDoc(getScopedDocRef('purchase_returns', returnId, sid)),
      `deleting purchase return ${returnId}`
    );
    removeCachedCollectionItem(sid, 'purchase_returns', returnId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ---------------- CASH IN-HAND & CASHBOOK TRANSACTIONS SYNC ----------------

export async function fetchCashTransactionsFromCloud(
  storeId?: string,
  options?: { forceRefresh?: boolean; fullRebuild?: boolean; bypassQuotaLock?: boolean; allowManual?: boolean }
): Promise<CashTransaction[]> {
  const sid = resolveCloudStoreId(storeId);
  const localCash = readCachedLocalArray<CashTransaction>('retail_pos_cash_transactions', sid);

  if (
    !options?.forceRefresh &&
    !options?.fullRebuild &&
    (hasFetchedThisSession(sid, 'cash_transactions') ||
      hasLocalCacheMarker(sid, 'cash_transactions'))
  ) {
    return localCash;
  }

  const fetchOpts: CloudFetchOptions & { orderByField?: string } = {
    forceRefresh: options?.forceRefresh,
    fullRebuild: options?.fullRebuild,
    bypassQuotaLock: options?.bypassQuotaLock,
    allowManual: options?.allowManual,
    maxAgeMs: DEFAULT_COLLECTION_CACHE_TTL_MS,
    limitCount: DEFAULT_DELTA_FALLBACK_LIMIT,
    orderByField: 'date',
  };

  const rows = await fetchCachedStoreCollection<CashTransaction>(
    'cash_transactions',
    'retail_pos_cash_transactions',
    'fetching cash transactions from Cloud Firestore',
    sid,
    fetchOpts
  ).catch(() => localCash);

  markFetchedThisSession(sid, 'cash_transactions');
  markLocalCachePresent(sid, 'cash_transactions');
  return rows;
}

export async function saveCashTransactionToCloud(
  tx: CashTransaction,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('cash_transactions', sid)}/${tx.id}`;
  const stamped: CashTransaction = {
    ...tx,
    storeId: tx.storeId || sid,
    updatedAt: tx.updatedAt || new Date().toISOString(),
  };
  try {
    const docRef = getScopedDocRef('cash_transactions', tx.id, sid);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleanForFirestore(stamped), updatedAt: serverTimestamp() }, { merge: true }),
      `saving cash transaction ${tx.referenceNo || tx.id}`
    );
    upsertCachedCollectionItem(sid, 'cash_transactions', stamped);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteCashTransactionFromCloud(
  txId: string,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('cash_transactions', sid)}/${txId}`;
  try {
    await withFirestoreTimeout(
      deleteDoc(getScopedDocRef('cash_transactions', txId, sid)),
      `deleting cash transaction ${txId}`
    );
    removeCachedCollectionItem(sid, 'cash_transactions', txId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ---------------- BANK ACCOUNTS SYNC (stores/{storeId}/bankAccounts) ----------------

export async function fetchBankAccountsFromCloud(
  storeId?: string,
  options?: { forceRefresh?: boolean; fullRebuild?: boolean; bypassQuotaLock?: boolean; allowManual?: boolean }
): Promise<BankAccount[]> {
  const sid = resolveCloudStoreId(storeId);
  const localAccounts = readCachedLocalArray<BankAccount>('retail_pos_bank_accounts', sid);

  if (
    !options?.forceRefresh &&
    !options?.fullRebuild &&
    (hasFetchedThisSession(sid, 'bankAccounts') ||
      hasLocalCacheMarker(sid, 'bankAccounts'))
  ) {
    return localAccounts;
  }

  const fetchOpts: CloudFetchOptions = {
    forceRefresh: options?.forceRefresh,
    fullRebuild: options?.fullRebuild,
    bypassQuotaLock: options?.bypassQuotaLock,
    allowManual: options?.allowManual,
    maxAgeMs: DEFAULT_COLLECTION_CACHE_TTL_MS,
    limitCount: DEFAULT_DELTA_FALLBACK_LIMIT,
  };

  const rows = await fetchCachedStoreCollection<BankAccount>(
    'bankAccounts',
    'retail_pos_bank_accounts',
    'fetching bank accounts from Cloud Firestore',
    sid,
    fetchOpts
  ).catch(() => localAccounts);

  markFetchedThisSession(sid, 'bankAccounts');
  markLocalCachePresent(sid, 'bankAccounts');
  return rows;
}

export async function saveBankAccountToCloud(
  account: BankAccount,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('bankAccounts', sid)}/${account.id}`;
  const nowIso = new Date().toISOString();
  const stamped: BankAccount = {
    ...account,
    storeId: account.storeId || sid,
    createdAt: account.createdAt || nowIso,
    updatedAt: account.updatedAt || nowIso,
  };
  try {
    const docRef = getScopedDocRef('bankAccounts', account.id, sid);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleanForFirestore(stamped), updatedAt: serverTimestamp() }, { merge: true }),
      `saving bank account ${account.name || account.id}`
    );
    upsertCachedCollectionItem(sid, 'bankAccounts', stamped);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteBankAccountFromCloud(
  accountId: string,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('bankAccounts', sid)}/${accountId}`;
  try {
    await withFirestoreTimeout(
      deleteDoc(getScopedDocRef('bankAccounts', accountId, sid)),
      `deleting bank account ${accountId}`
    );
    removeCachedCollectionItem(sid, 'bankAccounts', accountId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ---------------- RECYCLE BIN (30-DAY SOFT DELETE) SYNC (stores/{storeId}/recycleBin) ----------------

export async function fetchRecycleBinFromCloud(
  storeId?: string,
  options?: { forceRefresh?: boolean; fullRebuild?: boolean; bypassQuotaLock?: boolean }
): Promise<RecycleBinEntry[]> {
  const sid = resolveCloudStoreId(storeId);
  const localEntries = readCachedLocalArray<RecycleBinEntry>('retail_pos_recycle_bin', sid);

  if (
    !options?.forceRefresh &&
    !options?.fullRebuild &&
    (hasFetchedThisSession(sid, 'recycleBin') || hasLocalCacheMarker(sid, 'recycleBin'))
  ) {
    return localEntries;
  }

  const fetchOpts: CloudFetchOptions = {
    forceRefresh: options?.forceRefresh,
    fullRebuild: options?.fullRebuild,
    bypassQuotaLock: options?.bypassQuotaLock,
    maxAgeMs: DEFAULT_COLLECTION_CACHE_TTL_MS,
    limitCount: DEFAULT_DELTA_FALLBACK_LIMIT,
  };

  const rows = await fetchCachedStoreCollection<RecycleBinEntry>(
    'recycleBin',
    'retail_pos_recycle_bin',
    'fetching recycle bin entries from Cloud Firestore',
    sid,
    fetchOpts
  ).catch(() => localEntries);

  markFetchedThisSession(sid, 'recycleBin');
  markLocalCachePresent(sid, 'recycleBin');
  return rows;
}

export async function saveRecycleBinEntryToCloud(
  entry: RecycleBinEntry,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('recycleBin', sid)}/${entry.id}`;
  const nowIso = new Date().toISOString();
  const stamped: RecycleBinEntry = {
    ...entry,
    storeId: entry.storeId || sid,
    updatedAt: entry.updatedAt || nowIso,
  };
  try {
    const docRef = getScopedDocRef('recycleBin', entry.id, sid);
    await withFirestoreTimeout(
      setDoc(docRef, { ...cleanForFirestore(stamped), updatedAt: serverTimestamp() }, { merge: true }),
      `saving recycle bin entry ${entry.title || entry.id}`
    );
    upsertCachedCollectionItem(sid, 'recycleBin', stamped);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteRecycleBinEntryFromCloud(
  entryId: string,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('recycleBin', sid)}/${entryId}`;
  try {
    await withFirestoreTimeout(
      deleteDoc(getScopedDocRef('recycleBin', entryId, sid)),
      `deleting recycle bin entry ${entryId}`
    );
    removeCachedCollectionItem(sid, 'recycleBin', entryId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ---------------- CLOSED FINANCIAL YEARS SYNC (stores/{storeId}/closedFinancialYears) ----------------

export async function fetchClosedFinancialYearsFromCloud(
  storeId?: string,
  options?: { forceRefresh?: boolean; fullRebuild?: boolean; bypassQuotaLock?: boolean }
): Promise<ClosedFinancialYear[]> {
  const sid = resolveCloudStoreId(storeId);
  const localYears = readCachedLocalArray<ClosedFinancialYear>('retail_pos_closed_fy', sid);

  if (
    !options?.forceRefresh &&
    !options?.fullRebuild &&
    (hasFetchedThisSession(sid, 'closedFinancialYears') ||
      hasLocalCacheMarker(sid, 'closedFinancialYears'))
  ) {
    return localYears;
  }

  const fetchOpts: CloudFetchOptions = {
    forceRefresh: options?.forceRefresh,
    fullRebuild: options?.fullRebuild,
    bypassQuotaLock: options?.bypassQuotaLock,
    maxAgeMs: DEFAULT_COLLECTION_CACHE_TTL_MS,
    limitCount: 50,
  };

  const rows = await fetchCachedStoreCollection<ClosedFinancialYear>(
    'closedFinancialYears',
    'retail_pos_closed_fy',
    'fetching closed financial years from Cloud Firestore',
    sid,
    fetchOpts
  ).catch(() => localYears);

  markFetchedThisSession(sid, 'closedFinancialYears');
  markLocalCachePresent(sid, 'closedFinancialYears');
  return rows;
}

export async function saveClosedFinancialYearToCloud(
  closure: ClosedFinancialYear,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('closedFinancialYears', sid)}/${closure.id}`;
  const nowIso = new Date().toISOString();
  const stamped: ClosedFinancialYear = {
    ...closure,
    storeId: closure.storeId || sid,
    updatedAt: closure.updatedAt || nowIso,
  };
  try {
    const docRef = getScopedDocRef('closedFinancialYears', closure.id, sid);
    await withFirestoreTimeout(
      setDoc(docRef, cleanForFirestore(stamped), { merge: true }),
      `saving financial year closure ${closure.label || closure.id}`
    );
    upsertCachedCollectionItem(sid, 'closedFinancialYears', stamped);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

// ---------------- KRA ETIMS VSCU CONFIGURATION SYNC ----------------

const ETIMS_CONFIG_CACHE_PREFIX = 'rofani_etims_config_cloud_';

function readCachedEtimsConfig(storeId: string): EtimsComplianceConfig | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = readModePrefixedCloudItem(window.localStorage, ETIMS_CONFIG_CACHE_PREFIX, storeId);
    return raw ? (JSON.parse(raw) as EtimsComplianceConfig) : null;
  } catch {
    return null;
  }
}

function writeCachedEtimsConfig(storeId: string, config: EtimsComplianceConfig): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage && !isUnauthenticatedScope(storeId)) {
      window.localStorage.setItem(getModePrefixedCloudKey(ETIMS_CONFIG_CACHE_PREFIX, storeId), JSON.stringify(config));
    }
  } catch {}
}

export async function saveEtimsConfigToCloud(
  config: EtimsComplianceConfig,
  storeId?: string
): Promise<void> {
  const sid = resolveCloudStoreId(storeId);
  const path = `${getScopedCollectionPath('store_settings', sid)}/etims_config`;
  const payload = { ...config, updatedAt: new Date().toISOString() };
  writeCachedEtimsConfig(sid, payload);
  markFetchedThisSession(sid, 'etims_config');
  markLocalCachePresent(sid, 'etims_config');
  try {
    const docRef = getScopedDocRef('store_settings', 'etims_config', sid);
    await withFirestoreTimeout(
      setDoc(docRef, cleanForFirestore(payload), { merge: true }),
      'saving KRA eTIMS configuration'
    );
    markCollectionSynced(sid, 'etims_config');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function fetchEtimsConfigFromCloud(
  storeId?: string,
  options?: { forceRefresh?: boolean; bypassQuotaLock?: boolean }
): Promise<EtimsComplianceConfig | null> {
  const sid = resolveCloudStoreId(storeId);
  const cached = readCachedEtimsConfig(sid);
  if (!canAttemptCloudRead({ bypassQuotaLock: options?.bypassQuotaLock })) {
    return cached;
  }
  if (
    !options?.forceRefresh &&
    (hasFetchedThisSession(sid, 'etims_config') ||
      (cached && (hasLocalCacheMarker(sid, 'etims_config') || isCollectionCacheFresh(sid, 'etims_config', DEFAULT_SETTINGS_CACHE_TTL_MS))))
  ) {
    return cached;
  }
  const path = `${getScopedCollectionPath('store_settings', sid)}/etims_config`;
  try {
    const docRef = getScopedDocRef('store_settings', 'etims_config', sid);
    const snap = await withFirestoreTimeout(getDoc(docRef), 'fetching KRA eTIMS configuration');
    markFirestoreConnectionVerified();
    markFetchedThisSession(sid, 'etims_config');
    markCollectionSynced(sid, 'etims_config');
    if (!snap.exists()) return cached;
    const cfg = snap.data() as EtimsComplianceConfig;
    writeCachedEtimsConfig(sid, cfg);
    markLocalCachePresent(sid, 'etims_config');
    return cfg;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return cached;
  }
}

// ---------------- LIGHTWEIGHT INCREMENTAL DELTA SYNC ----------------

export interface IncrementalDeltaSyncResult {
  products: Product[];
  transactions: Transaction[];
  expenses: Expense[];
  users: User[];
  cashTransactions: CashTransaction[];
  bankAccounts: BankAccount[];
  settingsBundle: StoreSettingsBundle | null;
  syncedDocsCount: number;
  skipped: boolean;
  channelErrors?: string[];
  lastError?: string | null;
}

async function fetchCollectionDeltaSinceWithStatus<T extends { id: string }>(
  subCollectionName: string,
  storeId: string,
  cursor: string | null,
  fallbackLimit?: number,
  orderByField?: string,
  options?: { bypassBackoff?: boolean; allowManual?: boolean; requireCursor?: boolean }
): Promise<{ items: T[]; succeeded: boolean; error?: string }> {
  if (!options?.bypassBackoff && isCollectionInErrorBackoff(storeId, subCollectionName)) {
    const entry = getBackoffEntry(storeId, subCollectionName);
    return {
      items: [],
      succeeded: false,
      error: entry?.lastError ? `backoff(${entry.lastError})` : 'error-backoff',
    };
  }
  const colRef = getScopedCollectionRef(subCollectionName, storeId);
  const path = getScopedCollectionPath(subCollectionName, storeId);
  try {
    const safeFallback =
      fallbackLimit && fallbackLimit > 0
        ? Math.min(fallbackLimit, DELTA_QUERY_SAFETY_LIMIT)
        : DEFAULT_DELTA_FALLBACK_LIMIT;
    const cursorTs = toDeltaCursorTimestamp(cursor);
    if (!cursorTs && options?.requireCursor) {
      // Cache already exists locally — never fall back to an unfiltered collection scan.
      const seedIso = new Date(Date.now() - 2 * 60 * 1000).toISOString();
      recordDeltaCursor(storeId, subCollectionName, seedIso);
      if (subCollectionName === 'products') {
        recordLastCatalogSync(storeId, seedIso);
      }
      markLocalCachePresent(storeId, subCollectionName);
      return { items: [], succeeded: true };
    }
    const rawItems: any[] = [];
    if (cursorTs) {
      // Ordered ascending pagination prevents limit(50) truncation from advancing the cursor past missed docs.
      // Strictly capped to 50 × 2 = 100 changed docs max per collection on manual sync (50 auto).
      const pageSize = DELTA_QUERY_SAFETY_LIMIT;
      const maxPages = options?.allowManual ? 2 : 1;
      let lastSnapDoc: QueryDocumentSnapshot<DocumentData> | null = null;
      for (let page = 0; page < maxPages; page += 1) {
        const q: Query<DocumentData> = lastSnapDoc
          ? query(
              colRef,
              where('updatedAt', '>', cursorTs),
              where('updatedAt', '<', UPDATED_AT_TIMESTAMP_UPPER_BOUND),
              orderBy('updatedAt', 'asc'),
              startAfter(lastSnapDoc),
              limit(pageSize)
            )
          : query(
              colRef,
              where('updatedAt', '>', cursorTs),
              where('updatedAt', '<', UPDATED_AT_TIMESTAMP_UPPER_BOUND),
              orderBy('updatedAt', 'asc'),
              limit(pageSize)
            );
        const snap = await withFirestoreTimeout(getDocs(q), `syncing ${subCollectionName} updates`, 10000);
        snap.forEach((d) => rawItems.push(normalizeCloudDocTimestamps({ id: d.id, ...d.data() })));
        if (snap.docs.length < pageSize) break;
        lastSnapDoc = snap.docs[snap.docs.length - 1] ?? null;
        if (!lastSnapDoc) break;
      }
    } else {
      let q: Query<DocumentData>;
      if (subCollectionName === 'transactions') {
        // When no cursor exists, scope to Today + Yesterday instead of an unscoped historical scan
        const { yesterdayStartIso } = getYesterdayAndTodayRangeIso();
        q = query(colRef, where('date', '>=', yesterdayStartIso), orderBy('date', 'desc'), limit(safeFallback));
      } else if (subCollectionName === 'expenses') {
        const todayYmd = getEatDateString();
        q = query(colRef, where('date', '>=', todayYmd), orderBy('date', 'desc'), limit(safeFallback));
      } else if (orderByField) {
        q = query(colRef, orderBy(orderByField, 'desc'), limit(safeFallback));
      } else {
        q = query(colRef, limit(safeFallback));
      }
      const snap = await withFirestoreTimeout(getDocs(q), `syncing ${subCollectionName} updates`, 10000);
      snap.forEach((d) => rawItems.push(normalizeCloudDocTimestamps({ id: d.id, ...d.data() })));
    }
    recordDevFirestoreRead({
      collection: path,
      docsCount: rawItems.length,
      source: cursorTs ? `fetchCollectionDeltaSince(${subCollectionName})` : `fetchCollectionDeltaSince:noCursor(${subCollectionName})`,
      mode: cursorTs ? 'delta' : 'bounded',
    });

    let items: T[];
    if (subCollectionName === 'products') {
      items = normalizeProductsList(rawItems) as unknown as T[];
    } else if (subCollectionName === 'transactions') {
      items = normalizeTransactionsList(rawItems) as unknown as T[];
    } else if (subCollectionName === 'expenses') {
      items = normalizeExpensesList(rawItems) as unknown as T[];
    } else if (subCollectionName === 'users') {
      items = normalizeUsersList(rawItems) as unknown as T[];
    } else {
      items = rawItems as T[];
    }

    clearCollectionReadBackoff(storeId, subCollectionName);
    markFirestoreConnectionVerified();
    markFetchedThisSession(storeId, subCollectionName);
    markLocalCachePresent(storeId, subCollectionName);
    markCollectionSynced(storeId, subCollectionName);
    // Leave a 2-minute overlap when zero docs returned so minor clock skew never skips in-flight writes.
    const safeEmptyCursorIso = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    recordDeltaCursor(
      storeId,
      subCollectionName,
      items.length > 0 ? (items as any[]) : safeEmptyCursorIso
    );
    if (subCollectionName === 'products') {
      recordLastCatalogSync(storeId, items.length > 0 ? (items as unknown as Product[]) : safeEmptyCursorIso);
    }
    return { items, succeeded: true };
  } catch (error) {
    recordCollectionReadError(storeId, subCollectionName, error);
    handleFirestoreError(error, OperationType.LIST, path);
    if (isQuotaExceededError(error)) {
      throw error;
    }
    const errMsg = String((error as any)?.code || (error as any)?.message || error || 'read-error').slice(0, 140);
    return { items: [], succeeded: false, error: errMsg };
  }
}

async function fetchCollectionDeltaSince<T extends { id: string }>(
  subCollectionName: string,
  storeId: string,
  cursor: string | null,
  fallbackLimit?: number,
  orderByField?: string,
  options?: { bypassBackoff?: boolean; allowManual?: boolean; requireCursor?: boolean }
): Promise<T[]> {
  const result = await fetchCollectionDeltaSinceWithStatus<T>(
    subCollectionName,
    storeId,
    cursor,
    fallbackLimit,
    orderByField,
    options
  );
  return result.items;
}

export async function syncStoreIncrementalDeltaFromCloud(
  storeId?: string,
  options?: {
    force?: boolean;
    bypassCooldown?: boolean;
    skipProducts?: boolean;
    skipFinancials?: boolean;
    skipCashTransactions?: boolean;
    skipBankAccounts?: boolean;
    skipSettingsBundle?: boolean;
    allowManual?: boolean;
    localCounts?: {
      products?: number;
      transactions?: number;
      expenses?: number;
      users?: number;
      cashTransactions?: number;
      bankAccounts?: number;
    };
    fallbackCursors?: {
      products?: string | null;
      transactions?: string | null;
      expenses?: string | null;
      users?: string | null;
      cashTransactions?: string | null;
      bankAccounts?: string | null;
    };
  }
): Promise<IncrementalDeltaSyncResult> {
  const sid = resolveCloudStoreId(storeId);
  const emptyResult: IncrementalDeltaSyncResult = {
    products: [],
    transactions: [],
    expenses: [],
    users: [],
    cashTransactions: [],
    bankAccounts: [],
    settingsBundle: null,
    syncedDocsCount: 0,
    skipped: true,
  };
  if (!canAttemptCloudRead({ allowManual: options?.allowManual })) {
    return emptyResult;
  }
  const nowMs = Date.now();
  const lastAttemptMs = lastDeltaSyncAttemptAtMap.get(sid) || 0;
  if (!options?.bypassCooldown && lastAttemptMs > 0 && nowMs - lastAttemptMs < DELTA_SYNC_COOLDOWN_MS) {
    return emptyResult;
  }
  if (!options?.force && isCollectionCacheFresh(sid, 'delta_interval', DEFAULT_COLLECTION_CACHE_TTL_MS)) {
    return emptyResult;
  }

  // Single-flight deduplication so rapid double-taps / concurrent triggers share one request
  const existingFlight = inFlightDeltaSyncMap.get(sid);
  if (existingFlight) {
    return existingFlight;
  }

  const runSync = async (): Promise<IncrementalDeltaSyncResult> => {
    lastDeltaSyncAttemptAtMap.set(sid, Date.now());
    await hydrateSyncMetaFromIDB(sid);

    // Hydrate local arrays from IndexedDB before assuming any collection is empty or missing a cursor
    const [localProductsArr, localTransactionsArr, localExpensesArr, localUsersArr, localCashArr, localBanksArr] = await Promise.all([
      (options?.localCounts?.products ?? 0) > 0
        ? Promise.resolve(readCachedLocalArray<Product>('retail_pos_products', sid))
        : loadCachedCollectionArray<Product>('retail_pos_products', sid),
      (options?.localCounts?.transactions ?? 0) > 0
        ? Promise.resolve(readCachedLocalArray<Transaction>('retail_pos_transactions', sid))
        : loadCachedCollectionArray<Transaction>('retail_pos_transactions', sid),
      (options?.localCounts?.expenses ?? 0) > 0
        ? Promise.resolve(readCachedLocalArray<Expense>('retail_pos_expenses', sid))
        : loadCachedCollectionArray<Expense>('retail_pos_expenses', sid),
      (options?.localCounts?.users ?? 0) > 0
        ? Promise.resolve(readCachedLocalArray<User>('retail_pos_users', sid))
        : loadCachedCollectionArray<User>('retail_pos_users', sid),
      (options?.localCounts?.cashTransactions ?? 0) > 0
        ? Promise.resolve(readCachedLocalArray<CashTransaction>('retail_pos_cash_transactions', sid))
        : loadCachedCollectionArray<CashTransaction>('retail_pos_cash_transactions', sid),
      (options?.localCounts?.bankAccounts ?? 0) > 0
        ? Promise.resolve(readCachedLocalArray<BankAccount>('retail_pos_bank_accounts', sid))
        : loadCachedCollectionArray<BankAccount>('retail_pos_bank_accounts', sid),
    ]);

    const hasLocalProducts =
      localProductsArr.length > 0 ||
      (options?.localCounts?.products ?? 0) > 0 ||
      hasLocalCacheMarker(sid, 'products') ||
      Boolean(getLastCatalogSync(sid)) ||
      Boolean(getDeltaCursor(sid, 'products'));
    const hasLocalTransactions =
      localTransactionsArr.length > 0 ||
      (options?.localCounts?.transactions ?? 0) > 0 ||
      hasLocalCacheMarker(sid, 'transactions') ||
      Boolean(getDeltaCursor(sid, 'transactions'));
    const hasLocalExpenses =
      localExpensesArr.length > 0 ||
      (options?.localCounts?.expenses ?? 0) > 0 ||
      hasLocalCacheMarker(sid, 'expenses') ||
      Boolean(getDeltaCursor(sid, 'expenses'));
    const hasLocalUsers =
      localUsersArr.length > 0 ||
      (options?.localCounts?.users ?? 0) > 0 ||
      hasLocalCacheMarker(sid, 'users') ||
      Boolean(getDeltaCursor(sid, 'users'));
    const hasLocalCash =
      localCashArr.length > 0 ||
      (options?.localCounts?.cashTransactions ?? 0) > 0 ||
      hasLocalCacheMarker(sid, 'cash_transactions') ||
      Boolean(getDeltaCursor(sid, 'cash_transactions'));
    const hasLocalBanks =
      localBanksArr.length > 0 ||
      (options?.localCounts?.bankAccounts ?? 0) > 0 ||
      hasLocalCacheMarker(sid, 'bankAccounts') ||
      Boolean(getDeltaCursor(sid, 'bankAccounts'));

    const safeSeedIso = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    const prodCursor =
      getLastCatalogSync(sid) ||
      getDeltaCursor(sid, 'products') ||
      (hasLocalProducts ? options?.fallbackCursors?.products : null) ||
      (localProductsArr.length > 0 ? computeMaxUpdatedAtIso(localProductsArr) : null) ||
      (hasLocalProducts ? safeSeedIso : null);
    const txCursor =
      getDeltaCursor(sid, 'transactions') ||
      (hasLocalTransactions ? options?.fallbackCursors?.transactions : null) ||
      (localTransactionsArr.length > 0 ? computeMaxUpdatedAtIso(localTransactionsArr) : null) ||
      (hasLocalTransactions ? safeSeedIso : null);
    const expCursor =
      getDeltaCursor(sid, 'expenses') ||
      (hasLocalExpenses ? options?.fallbackCursors?.expenses : null) ||
      (localExpensesArr.length > 0 ? computeMaxUpdatedAtIso(localExpensesArr) : null) ||
      (hasLocalExpenses ? safeSeedIso : null);
    const usrCursor =
      getDeltaCursor(sid, 'users') ||
      (hasLocalUsers ? options?.fallbackCursors?.users : null) ||
      (localUsersArr.length > 0 ? computeMaxUpdatedAtIso(localUsersArr) : null) ||
      (hasLocalUsers ? safeSeedIso : null);
    const cashCursor =
      getDeltaCursor(sid, 'cash_transactions') ||
      (hasLocalCash ? options?.fallbackCursors?.cashTransactions : null) ||
      (localCashArr.length > 0 ? computeMaxUpdatedAtIso(localCashArr as any[]) : null) ||
      (hasLocalCash ? safeSeedIso : null);
    const bankCursor =
      getDeltaCursor(sid, 'bankAccounts') ||
      (hasLocalBanks ? options?.fallbackCursors?.bankAccounts : null) ||
      (localBanksArr.length > 0 ? computeMaxUpdatedAtIso(localBanksArr as any[]) : null) ||
      (hasLocalBanks ? safeSeedIso : null);

    const skipProductsForFreshCache =
      Boolean(options?.skipProducts) ||
      (!options?.force && !options?.allowManual && hasLocalProducts) ||
      (!options?.force && hasLocalProducts && isCollectionCacheFresh(sid, 'products', CATALOG_DELTA_CACHE_TTL_MS));

    // Manual Sync Now bypasses stale 30-min error backoff so transient permission/network glitches self-heal.
    const deltaOpts = { allowManual: options?.allowManual, bypassBackoff: Boolean(options?.allowManual) };
    const [productsRes, transactionsRes, expensesRes, usersRes, cashRes, banksRes, settingsBundle] = await Promise.all([
      skipProductsForFreshCache
        ? Promise.resolve({ items: [] as Product[], succeeded: true, error: undefined as string | undefined })
        : fetchCollectionDeltaSinceWithStatus<Product>('products', sid, prodCursor, DELTA_QUERY_SAFETY_LIMIT, undefined, { ...deltaOpts, requireCursor: hasLocalProducts }),
      options?.skipFinancials
        ? Promise.resolve({ items: [] as Transaction[], succeeded: true, error: undefined as string | undefined })
        : fetchCollectionDeltaSinceWithStatus<Transaction>('transactions', sid, txCursor, LIVE_TRANSACTIONS_QUERY_LIMIT, 'date', { ...deltaOpts, requireCursor: hasLocalTransactions }),
      options?.skipFinancials
        ? Promise.resolve({ items: [] as Expense[], succeeded: true, error: undefined as string | undefined })
        : fetchCollectionDeltaSinceWithStatus<Expense>('expenses', sid, expCursor, DEFAULT_EXPENSES_FETCH_LIMIT, 'date', { ...deltaOpts, requireCursor: hasLocalExpenses }),
      fetchCollectionDeltaSinceWithStatus<User>('users', sid, usrCursor, DEFAULT_DELTA_FALLBACK_LIMIT, undefined, { ...deltaOpts, requireCursor: hasLocalUsers }),
      options?.skipCashTransactions || options?.skipFinancials
        ? Promise.resolve({ items: [] as CashTransaction[], succeeded: true, error: undefined as string | undefined })
        : fetchCollectionDeltaSinceWithStatus<CashTransaction>('cash_transactions', sid, cashCursor, DEFAULT_DELTA_FALLBACK_LIMIT, 'date', { ...deltaOpts, requireCursor: hasLocalCash }),
      options?.skipBankAccounts || options?.skipFinancials
        ? Promise.resolve({ items: [] as BankAccount[], succeeded: true, error: undefined as string | undefined })
        : fetchCollectionDeltaSinceWithStatus<BankAccount>('bankAccounts', sid, bankCursor, DEFAULT_DELTA_FALLBACK_LIMIT, undefined, { ...deltaOpts, requireCursor: hasLocalBanks }),
      options?.skipSettingsBundle ||
      hasFetchedThisSession(sid, 'settings_bundle') ||
      isCollectionCacheFresh(sid, 'settings_bundle', DEFAULT_SETTINGS_CACHE_TTL_MS)
        ? Promise.resolve(null)
        : fetchStoreSettingsBundleFromCloud(sid, { forceRefresh: false, allowManual: options?.allowManual }).catch(() => null),
    ]);

    const channelErrors: string[] = [];
    if (!productsRes.succeeded) channelErrors.push(`products: ${productsRes.error || 'failed'}`);
    if (!transactionsRes.succeeded) channelErrors.push(`transactions: ${transactionsRes.error || 'failed'}`);
    if (!expensesRes.succeeded) channelErrors.push(`expenses: ${expensesRes.error || 'failed'}`);
    if (!usersRes.succeeded) channelErrors.push(`users: ${usersRes.error || 'failed'}`);
    if (!cashRes.succeeded) channelErrors.push(`cash_transactions: ${cashRes.error || 'failed'}`);
    if (!banksRes.succeeded) channelErrors.push(`bankAccounts: ${banksRes.error || 'failed'}`);

    if (channelErrors.length === 0) {
      markCollectionSynced(sid, 'delta_interval');
    }
    const products = productsRes.items;
    const transactions = transactionsRes.items;
    const expenses = expensesRes.items;
    const users = usersRes.items;
    const cashTransactions = cashRes.items;
    const bankAccounts = banksRes.items;
    const syncedDocsCount =
      products.length +
      transactions.length +
      expenses.length +
      users.length +
      cashTransactions.length +
      bankAccounts.length;
    return {
      products,
      transactions,
      expenses,
      users,
      cashTransactions,
      bankAccounts,
      settingsBundle,
      syncedDocsCount,
      skipped: false,
      channelErrors,
      lastError: channelErrors.length > 0 ? channelErrors[0] : null,
    };
  };

  const promise = runSync().finally(() => {
    inFlightDeltaSyncMap.delete(sid);
  });
  inFlightDeltaSyncMap.set(sid, promise);
  return promise;
}

// ---------------- ONE-TIME RATE-LIMITED BATCHED REPAIR / FULL RESYNC ----------------

export interface RepairResyncCooldownInfo {
  lastRunAtMs: number;
  isOnCooldown: boolean;
  remainingMs: number;
  remainingHours: number;
  lastSummary: string | null;
}

export interface RepairResyncProgress {
  stage: string;
  label: string;
  percent: number;
  docsReadSoFar: number;
}

export interface RepairResyncResult {
  products: Product[];
  transactions: Transaction[];
  expenses: Expense[];
  cashTransactions: CashTransaction[];
  totalDocsRead: number;
  counts: {
    products: number;
    transactions: number;
    expenses: number;
    cashTransactions: number;
  };
  errors: string[];
  rateLimited?: boolean;
  cooldownInfo: RepairResyncCooldownInfo;
}

function getRepairResyncStorageKey(storeId: string): string {
  return getModePrefixedCloudKey(REPAIR_RESYNC_STORAGE_PREFIX, storeId);
}

export function getRepairResyncCooldownInfo(storeId?: string): RepairResyncCooldownInfo {
  const sid = resolveCloudStoreId(storeId);
  let lastRunAtMs = 0;
  let lastSummary: string | null = null;
  try {
    const raw =
      typeof window !== 'undefined' && window.localStorage
        ? window.localStorage.getItem(getRepairResyncStorageKey(sid))
        : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.timestamp === 'number' && Number.isFinite(parsed.timestamp)) {
        lastRunAtMs = parsed.timestamp;
      }
      if (typeof parsed?.summary === 'string') {
        lastSummary = parsed.summary;
      }
    }
  } catch {}
  const elapsed = lastRunAtMs > 0 ? Math.max(0, Date.now() - lastRunAtMs) : Infinity;
  const remainingMs = lastRunAtMs > 0 && elapsed < REPAIR_RESYNC_COOLDOWN_MS ? REPAIR_RESYNC_COOLDOWN_MS - elapsed : 0;
  return {
    lastRunAtMs,
    isOnCooldown: remainingMs > 0,
    remainingMs,
    remainingHours: remainingMs > 0 ? Math.ceil(remainingMs / (60 * 60 * 1000)) : 0,
    lastSummary,
  };
}

function recordRepairResyncCompleted(storeId: string, summary: string): void {
  const payload = { timestamp: Date.now(), summary };
  try {
    const key = getRepairResyncStorageKey(storeId);
    if (typeof window !== 'undefined' && window.localStorage && !isUnauthenticatedScope(storeId)) {
      window.localStorage.setItem(key, JSON.stringify(payload));
    }
    saveToIDB(key, payload).catch(() => {});
  } catch {}
}

const delayMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One-time, rate-limited (24h cooldown) batched reconciliation for stores/{storeId}.
 * Fetches missing historical cash_transactions, expenses, last-30d sales transactions,
 * and product stock quantities in small 50-doc paginated batches with a 250ms pause between batches.
 * NEVER clears, modifies, or overwrites any IndexedDB offline sale/product/expense queue.
 */
export async function runBatchedStoreRepairResync(
  storeId?: string,
  options?: {
    allowSales?: boolean;
    allowExpenses?: boolean;
    allowCash?: boolean;
    allowProducts?: boolean;
    salesDaysBack?: number;
    workerId?: string;
    onProgress?: (progress: RepairResyncProgress) => void;
  }
): Promise<RepairResyncResult> {
  const sid = resolveCloudStoreId(storeId);
  const cooldown = getRepairResyncCooldownInfo(sid);
  if (cooldown.isOnCooldown) {
    return {
      products: [],
      transactions: [],
      expenses: [],
      cashTransactions: [],
      totalDocsRead: 0,
      counts: { products: 0, transactions: 0, expenses: 0, cashTransactions: 0 },
      errors: [`Repair already completed recently. Next run available in ~${cooldown.remainingHours}h.`],
      rateLimited: true,
      cooldownInfo: cooldown,
    };
  }
  if (!sid || isUnauthenticatedScope(sid) || isClientDemoScope(sid)) {
    return {
      products: [],
      transactions: [],
      expenses: [],
      cashTransactions: [],
      totalDocsRead: 0,
      counts: { products: 0, transactions: 0, expenses: 0, cashTransactions: 0 },
      errors: ['No active cloud store selected.'],
      cooldownInfo: cooldown,
    };
  }
  if (!canAttemptCloudRead({ allowManual: true })) {
    return {
      products: [],
      transactions: [],
      expenses: [],
      cashTransactions: [],
      totalDocsRead: 0,
      counts: { products: 0, transactions: 0, expenses: 0, cashTransactions: 0 },
      errors: ['Device is offline or cloud quota is currently reached. Local cache and queues are untouched.'],
      cooldownInfo: cooldown,
    };
  }

  const BATCH_SIZE = 50;
  const BATCH_DELAY_MS = 250;
  const errors: string[] = [];
  let totalDocsRead = 0;

  const allowProducts = options?.allowProducts !== false;
  const allowSales = options?.allowSales !== false;
  const allowExpenses = options?.allowExpenses !== false;
  const allowCash = options?.allowCash !== false;
  const salesDaysBack = Math.max(14, Math.min(60, options?.salesDaysBack ?? 30));
  const salesStartDate = new Date(Date.now() - salesDaysBack * 24 * 60 * 60 * 1000);
  const salesStartIso = new Date(
    salesStartDate.getFullYear(),
    salesStartDate.getMonth(),
    salesStartDate.getDate(),
    0,
    0,
    0,
    0
  ).toISOString();
  const cleanWorkerId = (options?.workerId || '').trim();

  const report = (stage: string, label: string, percent: number) => {
    options?.onProgress?.({ stage, label, percent, docsReadSoFar: totalDocsRead });
  };

  const fetchPagedSubcollection = async <T extends { id: string }>(
    subcol: string,
    maxPages: number,
    basePct: number,
    spanPct: number,
    opts?: { orderByField?: string; whereDateMin?: string }
  ): Promise<{ items: T[]; succeeded: boolean }> => {
    const colRef = getScopedCollectionRef(subcol, sid);
    const path = getScopedCollectionPath(subcol, sid);
    const collected: T[] = [];
    let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
    try {
      for (let page = 0; page < maxPages; page += 1) {
        const pct = Math.min(99, Math.round(basePct + ((page + 1) / Math.max(1, maxPages)) * spanPct));
        report(subcol, `Repairing ${subcol.replace(/_/g, ' ')} (batch ${page + 1})...`, pct);
        const constraints: any[] = [];
        if (opts?.whereDateMin) {
          constraints.push(where('date', '>=', opts.whereDateMin));
        }
        if (opts?.orderByField === '__name__') {
          constraints.push(orderBy(documentId()));
        } else if (opts?.orderByField) {
          constraints.push(orderBy(opts.orderByField, 'desc'));
        }
        if (lastDoc) {
          constraints.push(startAfter(lastDoc));
        }
        constraints.push(limit(BATCH_SIZE));
        const q = query(colRef, ...constraints);
        const snap = await withFirestoreTimeout(getDocs(q), `repairing ${subcol} batch ${page + 1}`, 12000);
        snap.forEach((d) => collected.push(normalizeCloudDocTimestamps({ id: d.id, ...d.data() }) as unknown as T));
        totalDocsRead += snap.size;
        recordDevFirestoreRead({
          collection: path,
          docsCount: snap.size,
          source: `runBatchedStoreRepairResync(${subcol}:p${page + 1})`,
          mode: 'bounded',
        });
        if (snap.docs.length < BATCH_SIZE) break;
        lastDoc = snap.docs[snap.docs.length - 1] ?? null;
        if (!lastDoc) break;
        await delayMs(BATCH_DELAY_MS);
      }
      return { items: collected, succeeded: true };
    } catch (err: any) {
      if (isQuotaExceededError(err)) {
        markQuotaExceeded();
      }
      const msg = String(err?.code || err?.message || err || 'read-error').slice(0, 120);
      errors.push(`${subcol}: ${msg}`);
      handleFirestoreError(err, OperationType.LIST, path);
      return { items: collected, succeeded: false };
    }
  };

  let cashTransactions: CashTransaction[] = [];
  if (allowCash) {
    const res = await fetchPagedSubcollection<CashTransaction>('cash_transactions', 10, 5, 20, {
      orderByField: 'date',
    });
    cashTransactions = res.items;
    if (res.succeeded) {
      markLocalCachePresent(sid, 'cash_transactions');
      markFetchedThisSession(sid, 'cash_transactions');
      markCollectionSynced(sid, 'cash_transactions');
      recordDeltaCursor(sid, 'cash_transactions', cashTransactions.length > 0 ? (cashTransactions as any[]) : new Date(Date.now() - 120_000).toISOString());
    }
  }

  let expenses: Expense[] = [];
  if (allowExpenses) {
    const res = await fetchPagedSubcollection<Expense>('expenses', 8, 25, 20, {
      orderByField: 'date',
    });
    expenses = normalizeExpensesList(res.items);
    if (res.succeeded) {
      markLocalCachePresent(sid, 'expenses');
      markFetchedThisSession(sid, 'expenses');
      markCollectionSynced(sid, 'expenses');
      recordDeltaCursor(sid, 'expenses', expenses.length > 0 ? (expenses as any[]) : new Date(Date.now() - 120_000).toISOString());
    }
  }

  let transactions: Transaction[] = [];
  if (allowSales) {
    const res = await fetchPagedSubcollection<any>('transactions', 12, 45, 25, {
      orderByField: 'date',
      whereDateMin: salesStartIso,
    });
    const hydrated = res.items.map((d) => hydrateSnapshotTransactionDoc(d.id, d, sid));
    const normalized = normalizeTransactionsList(hydrated);
    transactions = cleanWorkerId
      ? normalized.filter((tx) => {
          const ownerId = String(tx.workerId || tx.cashierId || tx.salesRepId || (tx as any).soldById || '').trim();
          return ownerId === cleanWorkerId;
        })
      : normalized;
    if (res.succeeded) {
      markLocalCachePresent(sid, 'transactions');
      markFetchedThisSession(sid, 'transactions');
      markCollectionSynced(sid, 'transactions');
      recordDeltaCursor(sid, 'transactions', transactions.length > 0 ? (transactions as any[]) : new Date(Date.now() - 120_000).toISOString());
    }
  }

  let products: Product[] = [];
  if (allowProducts) {
    const res = await fetchPagedSubcollection<Product>('products', 24, 70, 28, {
      orderByField: '__name__',
    });
    products = normalizeProductsList(res.items);
    if (res.succeeded) {
      markLocalCachePresent(sid, 'products');
      markFetchedThisSession(sid, 'products');
      markCollectionSynced(sid, 'products');
      const cursorSource = products.length > 0 ? (products as any[]) : new Date(Date.now() - 120_000).toISOString();
      recordDeltaCursor(sid, 'products', cursorSource);
      recordLastCatalogSync(sid, cursorSource as any);
    }
  }

  const summary = `${products.length} items, ${transactions.length} sales, ${expenses.length} expenses, ${cashTransactions.length} cash entries`;
  if (totalDocsRead > 0 || errors.length === 0) {
    recordRepairResyncCompleted(sid, summary);
  }
  report('done', `Repair complete: ${summary}`, 100);

  return {
    products,
    transactions,
    expenses,
    cashTransactions,
    totalDocsRead,
    counts: {
      products: products.length,
      transactions: transactions.length,
      expenses: expenses.length,
      cashTransactions: cashTransactions.length,
    },
    errors,
    cooldownInfo: getRepairResyncCooldownInfo(sid),
  };
}

const ISOLATED_STORE_SUBCOLLECTIONS = [
  'products',
  'transactions',
  'sales',
  'customers',
  'customer_deposits',
  'customer_complaints',
  'customer_returns',
  'suppliers',
  'expenses',
  'users',
  'restock_records',
  'sensitive_action_logs',
  'store_settings',
  'settings',
  'subscription_payments',
  'referral_rewards',
  'offers',
  'stock_count_audits',
  'bad_stock',
  'purchase_orders',
  'purchase_returns',
  'cash_transactions',
  'bankAccounts',
  'recycleBin',
  'closedFinancialYears',
] as const;

export async function deleteIsolatedStoreFromCloud(
  storeId: string,
  options?: { referralCode?: string }
): Promise<{ deletedDocsCount: number; errors: string[] }> {
  const cleanStoreId = (storeId || '').trim();
  if (!cleanStoreId || isClientDemoScope(cleanStoreId) || isUnauthenticatedScope(cleanStoreId)) {
    throw new Error('Cannot delete demo or unauthenticated store scope.');
  }

  let deletedDocsCount = 0;
  const errors: string[] = [];

  for (const subcol of ISOLATED_STORE_SUBCOLLECTIONS) {
    try {
      const colRef = collection(db, 'stores', cleanStoreId, subcol);
      const snap = await withFirestoreTimeout(
        getDocs(query(colRef, limit(450))),
        `reading ${subcol} for store deletion`,
        15000
      );
      if (snap.empty) continue;

      const docsList = snap.docs;
      for (let i = 0; i < docsList.length; i += 400) {
        const chunk = docsList.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((docSnap) => {
          batch.delete(docSnap.ref);
        });
        await withFirestoreTimeout(
          batch.commit(),
          `deleting ${subcol} chunk`,
          15000
        );
        deletedDocsCount += chunk.length;
      }

      // If more than 450 docs existed, loop once more until empty (bounded safety)
      if (docsList.length >= 450) {
        for (let pass = 0; pass < 10; pass++) {
          const nextSnap = await withFirestoreTimeout(
            getDocs(query(colRef, limit(400))),
            `reading remaining ${subcol} for deletion`,
            15000
          );
          if (nextSnap.empty) break;
          const batch = writeBatch(db);
          nextSnap.docs.forEach((d) => batch.delete(d.ref));
          await withFirestoreTimeout(batch.commit(), `deleting ${subcol} extra chunk`, 15000);
          deletedDocsCount += nextSnap.docs.length;
          if (nextSnap.docs.length < 400) break;
        }
      }
    } catch (err: any) {
      errors.push(`${subcol}: ${err?.message || 'skipped'}`);
    }
  }

  const cleanCode = (options?.referralCode || '').trim().toUpperCase();
  if (cleanCode) {
    try {
      await withFirestoreTimeout(
        deleteDoc(doc(db, 'referral_codes', cleanCode)),
        'deleting store referral index',
        10000
      );
      deletedDocsCount += 1;
    } catch (err: any) {
      errors.push(`referral_codes/${cleanCode}: ${err?.message || 'skipped'}`);
    }
  }

  try {
    await withFirestoreTimeout(
      deleteDoc(doc(db, 'stores', cleanStoreId)),
      'deleting store profile document',
      15000
    );
    deletedDocsCount += 1;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `stores/${cleanStoreId}`);
    throw err;
  }

  // Purge in-memory caches strictly for cleanStoreId
  storeProfileMemoryCache.delete(cleanStoreId);
  for (const key of Array.from(storeCollectionMemoryCache.keys())) {
    if (key.startsWith(`${cleanStoreId}::`)) {
      storeCollectionMemoryCache.delete(key);
    }
  }
  memorySyncMeta.delete(cleanStoreId);
  memoryDeltaCursors.delete(cleanStoreId);
  clearSessionFetchGuards(cleanStoreId);
  clearLocalCacheMarker(cleanStoreId);

  return { deletedDocsCount, errors };
}

const MODELED_TRANSACTION_LEDGER_SUBCOLLECTIONS = [
  'transactions',
  'expenses',
  'purchase_orders',
  'purchase_returns',
  'restock_records',
  'stock_count_audits',
  'bad_stock',
  'customer_deposits',
  'customer_returns',
  'cash_transactions',
] as const;

const LEGACY_OPTIONAL_TRANSACTION_SUBCOLLECTIONS = [
  'sales',
  'stockIns',
  'purchaseOrders',
  'cashflow',
  'vouchers',
  'bankTransactions',
  'ledgerEntries',
  'denominations',
  'loans',
] as const;

function purgeRangeAndChannelCachesForSubcollection(storeId: string, subcol: string): void {
  storeCollectionMemoryCache.delete(`${storeId}::${subcol}`);

  if (subcol === 'transactions' || subcol === 'expenses') {
    const rangePrefix = subcol === 'transactions' ? 'range_tx_' : 'range_exp_';
    for (const key of Array.from(storeCollectionMemoryCache.keys())) {
      if (key.startsWith(`${storeId}::${rangePrefix}`)) {
        storeCollectionMemoryCache.delete(key);
      }
    }
    const syncMeta = getSyncMetaMap(storeId);
    let metaChanged = false;
    for (const metaKey of Object.keys(syncMeta)) {
      if (metaKey.startsWith(rangePrefix)) {
        delete syncMeta[metaKey];
        metaChanged = true;
      }
    }
    if (metaChanged) {
      memorySyncMeta.set(storeId, syncMeta);
      try {
        if (typeof window !== 'undefined' && window.localStorage && !isUnauthenticatedScope(storeId)) {
          window.localStorage.setItem(getModePrefixedCloudKey(SYNC_META_STORAGE_PREFIX, storeId), JSON.stringify(syncMeta));
        }
      } catch {}
    }
  }

  clearDeltaCursors(storeId, subcol);
  markFetchedThisSession(storeId, subcol);
  markLocalCachePresent(storeId, subcol);
  markCollectionSynced(storeId, subcol);
}

export async function clearStoreSubcollectionsFromCloud(
  storeId: string,
  subcollections: readonly string[],
  options?: { ignorePermissionDenied?: boolean }
): Promise<{ deletedDocsCount: number; errors: string[] }> {
  const cleanStoreId = (storeId || '').trim();
  if (!cleanStoreId || isClientDemoScope(cleanStoreId) || isUnauthenticatedScope(cleanStoreId)) {
    return { deletedDocsCount: 0, errors: [] };
  }

  let deletedDocsCount = 0;
  const errors: string[] = [];

  for (const subcol of subcollections) {
    const scopedColPath = getScopedCollectionPath(subcol, cleanStoreId);
    let useRestFallback = false;

    try {
      const colRef = collection(db, 'stores', cleanStoreId, subcol);
      for (let pass = 0; pass < 50; pass++) {
        let docIds: string[] = [];
        let sdkDocs: any[] = [];

        if (!useRestFallback) {
          try {
            const snap = await withFirestoreTimeout(
              getDocs(query(colRef, limit(300))),
              `reading ${subcol} for clear`,
              12000
            );
            if (snap.empty) break;
            sdkDocs = snap.docs;
            docIds = snap.docs.map((d) => d.id);
          } catch (readErr: any) {
            if (!isQuotaExceededError(readErr) && isTransportStallError(readErr) && getIsOnline()) {
              useRestFallback = true;
            } else {
              throw readErr;
            }
          }
        }

        if (useRestFallback) {
          const restDocs = await fetchCollectionViaRest<{ id: string }>(
            scopedColPath,
            `reading ${subcol} for clear`,
            { limitCount: 300 }
          );
          if (!restDocs || restDocs.length === 0) break;
          docIds = restDocs.map((d) => d.id).filter(Boolean);
          if (docIds.length === 0) break;
        }

        if (!useRestFallback && sdkDocs.length > 0) {
          try {
            const batch = writeBatch(db);
            sdkDocs.forEach((docSnap) => batch.delete(docSnap.ref));
            await withFirestoreTimeout(
              batch.commit(),
              `clearing ${subcol} batch`,
              12000
            );
            deletedDocsCount += sdkDocs.length;
          } catch (writeErr: any) {
            if (!isQuotaExceededError(writeErr) && isTransportStallError(writeErr) && getIsOnline()) {
              useRestFallback = true;
              const removedViaRest = await deleteDocIdsViaRest(
                scopedColPath,
                docIds,
                `clearing ${subcol} via REST`
              );
              deletedDocsCount += removedViaRest;
            } else {
              throw writeErr;
            }
          }
        } else if (docIds.length > 0) {
          const removedViaRest = await deleteDocIdsViaRest(
            scopedColPath,
            docIds,
            `clearing ${subcol} via REST`
          );
          deletedDocsCount += removedViaRest;
        }

        if (docIds.length < 300) break;
      }

      purgeRangeAndChannelCachesForSubcollection(cleanStoreId, subcol);
    } catch (err: any) {
      const msg = String(err?.message || '').toLowerCase();
      const code = String(err?.code || '').toLowerCase();
      if (
        options?.ignorePermissionDenied &&
        (code.includes('permission-denied') || msg.includes('permission') || msg.includes('insufficient'))
      ) {
        purgeRangeAndChannelCachesForSubcollection(cleanStoreId, subcol);
        continue;
      }
      errors.push(`${subcol}: ${err?.message || 'skipped'}`);
    }
  }

  return { deletedDocsCount, errors };
}

export async function clearAllTransactionAndLedgerSubcollectionsFromCloud(
  storeId: string
): Promise<{ deletedDocsCount: number; errors: string[] }> {
  const primary = await clearStoreSubcollectionsFromCloud(
    storeId,
    MODELED_TRANSACTION_LEDGER_SUBCOLLECTIONS
  );
  const legacyOptional = await clearStoreSubcollectionsFromCloud(
    storeId,
    LEGACY_OPTIONAL_TRANSACTION_SUBCOLLECTIONS,
    { ignorePermissionDenied: true }
  );
  return {
    deletedDocsCount: primary.deletedDocsCount + legacyOptional.deletedDocsCount,
    errors: [...primary.errors, ...legacyOptional.errors],
  };
}

/**
 * Flush ALL queued offline/manual changes in ONE single atomic Firestore writeBatch() commit
 * (deduplicated per document path, latest state wins, zero dual-writes).
 * Chunks at 450 ops only if the queue exceeds Firestore's hard 500-op batch limit.
 */
export async function commitQueuedSyncBatchToCloud(
  items: PendingSyncItem[],
  fallbackStoreId?: string,
  options?: { isOwnerOrAdmin?: boolean }
): Promise<{
  committedIds: string[];
  failedIds: string[];
  skippedIds: string[];
  skippedDetails: Array<{ id: string; type: string; description: string; reason: string }>;
  opsCommitted: number;
  errorMessage?: string;
}> {
  if (!items || items.length === 0) {
    return { committedIds: [], failedIds: [], skippedIds: [], skippedDetails: [], opsCommitted: 0 };
  }

  const isOwnerOrAdmin = options?.isOwnerOrAdmin !== false;
  const OWNER_ONLY_QUEUE_TYPES = new Set<string>([
    'recycle_bin',
    'bank_account',
    'financial_year',
    'store_profile',
    'store_settings',
    'expense_categories',
    'user',
  ]);
  const isPermissionDeniedError = (err: unknown): boolean => {
    const msg = err instanceof Error ? err.message : String(err || '');
    const code = (err as any)?.code ? String((err as any).code) : '';
    const lower = `${code} ${msg}`.toLowerCase();
    return lower.includes('permission-denied') || lower.includes('permission') || lower.includes('insufficient');
  };

  const nowIso = new Date().toISOString();

  type BatchedOp = {
    op: RestWriteOperation;
    queueIds: string[];
    storeId: string;
    cacheChannel?: string;
    cacheValue?: any;
  };

  // Deduplicate by exact target doc path so repeated edits/keystrokes become 1 single write op.
  const opsByDocKey = new Map<string, BatchedOp>();
  const orphanQueueIds: string[] = [];
  const skippedIds: string[] = [];
  const skippedDetails: Array<{ id: string; type: string; description: string; reason: string }> = [];

  for (const item of items) {
    // Pre-filter owner-only operations for worker sessions so they never poison a valid sales batch
    if (
      !isOwnerOrAdmin &&
      (OWNER_ONLY_QUEUE_TYPES.has(String(item.type || '')) || item.data?._deleted === true)
    ) {
      skippedIds.push(item.id);
      skippedDetails.push({
        id: item.id,
        type: String(item.type || 'record'),
        description: item.description || String(item.type || 'Restricted record'),
        reason: 'Owner/Admin access required',
      });
      continue;
    }
    let sid = '';
    try {
      sid = resolveCloudStoreId(item.storeId || item.data?.storeId || fallbackStoreId);
    } catch {
      orphanQueueIds.push(item.id);
      continue;
    }

    const d = item.data || {};
    let collectionPath = '';
    let docId = '';
    let opType: 'set' | 'delete' = 'set';
    let payload: any = null;
    let cacheChannel: string | undefined;
    let cacheValue: any;

    switch (item.type) {
      case 'sale': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/transactions`;
        docId = String(d.id);
        const resolvedSeller = resolveSellerNameFromFields(d, 'Owner');
        const stampedSaleDate =
          d.saleDate && /^\d{4}-\d{2}-\d{2}$/.test(String(d.saleDate).trim())
            ? String(d.saleDate).trim()
            : getEatDateString(d.date || d.timestamp || nowIso);
        const stamped: Transaction = {
          ...d,
          storeId: d.storeId || sid,
          saleDate: stampedSaleDate,
          staffId: d.staffId || d.workerId || d.cashierId || d.salesRepId,
          staffName: d.staffName || resolvedSeller,
          staffRole: d.staffRole,
          workerId: d.workerId || d.staffId || d.cashierId || d.salesRepId,
          workerName: d.workerName || d.staffName || d.cashierName || d.salesRepName || resolvedSeller,
          soldBy: d.soldBy || d.staffName || d.workerName || d.salesRepName || d.cashierName || resolvedSeller,
          createdAt: d.createdAt || d.date || nowIso,
          updatedAt: d.updatedAt || d.editedAt || nowIso,
          syncedAt: nowIso,
        };
        payload = cleanForFirestore(stamped);
        cacheChannel = 'transactions';
        cacheValue = stamped;
        // Mirror queued sale into stores/{sid}/sales/{saleId} inside the same batch
        // so real-time Today-only listeners on admin devices receive it immediately.
        const salesMirrorKey = `stores/${sid}/sales::${docId}`;
        const existingMirror = opsByDocKey.get(salesMirrorKey);
        opsByDocKey.set(salesMirrorKey, {
          op: { type: 'set', collectionPath: `stores/${sid}/sales`, docId, data: payload },
          queueIds: existingMirror ? [...existingMirror.queueIds, item.id] : [item.id],
          storeId: sid,
          cacheChannel: 'transactions',
          cacheValue: stamped,
        });
        break;
      }
      case 'product': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/products`;
        docId = String(d.id);
        if (d._deleted) {
          opType = 'delete';
        } else {
          const stamped: Product = {
            ...d,
            storeId: d.storeId || sid,
            updatedAt: normalizeIsoTimestamp(d.updatedAt, nowIso),
          };
          payload = cleanProductForFirestore(stamped);
          cacheChannel = 'products';
          cacheValue = stamped;
        }
        break;
      }
      case 'customer': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/customers`;
        docId = String(d.id);
        if (d._deleted) {
          opType = 'delete';
        } else {
          const stamped = { ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso };
          payload = cleanForFirestore(stamped);
          cacheChannel = 'customers';
          cacheValue = stamped;
        }
        break;
      }
      case 'supplier': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/suppliers`;
        docId = String(d.id);
        if (d._deleted) {
          opType = 'delete';
        } else {
          const stamped = { ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso };
          payload = cleanForFirestore(stamped);
          cacheChannel = 'suppliers';
          cacheValue = stamped;
        }
        break;
      }
      case 'expense': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/expenses`;
        docId = String(d.id);
        if (d._deleted) {
          opType = 'delete';
        } else {
          const stamped = { ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso };
          payload = cleanForFirestore(stamped);
          cacheChannel = 'expenses';
          cacheValue = stamped;
        }
        break;
      }
      case 'restock': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/restock_records`;
        docId = String(d.id);
        payload = cleanForFirestore({ ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso });
        break;
      }
      case 'user': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/users`;
        docId = String(d.id);
        if (d._deleted) {
          opType = 'delete';
          // Also remove matching worker doc so revoked staff lose access immediately
          const workerKey = `stores/${sid}/workers::${docId}`;
          opsByDocKey.set(workerKey, {
            op: { type: 'delete', collectionPath: `stores/${sid}/workers`, docId },
            queueIds: [],
            storeId: sid,
          });
          const deletedEmailKey = normalizeWorkerEmailKey(d.email);
          if (deletedEmailKey && deletedEmailKey.includes('@') && deletedEmailKey.length <= 128 && !/[\\/]/.test(deletedEmailKey)) {
            opsByDocKey.set(`stores/${sid}/worker_emails::${deletedEmailKey}`, {
              op: { type: 'delete', collectionPath: `stores/${sid}/worker_emails`, docId: deletedEmailKey },
              queueIds: [],
              storeId: sid,
            });
          }
        } else {
          const stamped = { ...d, updatedAt: d.updatedAt || nowIso };
          const cleanedUser = cleanForFirestore(stamped);
          payload = cleanedUser;
          cacheChannel = 'users';
          cacheValue = stamped;
          // Mirror worker into stores/{sid}/workers AND stores/{sid}/worker_emails inside the SAME single writeBatch
          // so invited workers can immediately pass Firestore Rules without extra sync calls.
          opsByDocKey.set(`stores/${sid}/workers::${docId}`, {
            op: { type: 'set', collectionPath: `stores/${sid}/workers`, docId, data: cleanedUser },
            queueIds: [],
            storeId: sid,
          });
          const emailEntry = buildWorkerEmailAccessEntry(stamped as User, sid);
          if (emailEntry) {
            opsByDocKey.set(`stores/${sid}/worker_emails::${emailEntry.emailKey}`, {
              op: {
                type: 'set',
                collectionPath: `stores/${sid}/worker_emails`,
                docId: emailEntry.emailKey,
                data: cleanForFirestore(emailEntry.payload),
              },
              queueIds: [],
              storeId: sid,
            });
          }
        }
        break;
      }
      case 'customer_deposit': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/customer_deposits`;
        docId = String(d.id);
        payload = cleanForFirestore({ ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso });
        break;
      }
      case 'customer_complaint': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/customer_complaints`;
        docId = String(d.id);
        payload = cleanForFirestore({ ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso });
        break;
      }
      case 'customer_return': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/customer_returns`;
        docId = String(d.id);
        payload = cleanForFirestore({ ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso });
        break;
      }
      case 'expense_categories': {
        collectionPath = `stores/${sid}/settings`;
        docId = 'general';
        payload = cleanForFirestore({
          expenseCategories: normalizeExpenseCategories(d.categories || []),
          updatedAt: nowIso,
        });
        break;
      }
      case 'offer': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/offers`;
        docId = String(d.id);
        if (d._deleted) {
          opType = 'delete';
        } else {
          payload = cleanForFirestore({ ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso });
        }
        break;
      }
      case 'stock_count_audit': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/stock_count_audits`;
        docId = String(d.id);
        payload = cleanForFirestore({ ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso });
        break;
      }
      case 'stock_audit_log': {
        if (!d.id) break;
        // Append-only: never allow delete/update ops, and send exact blueprint keys only
        if (d._deleted) break;
        const sanitizedLog = sanitizeStockAuditLogPayload(d as StockAuditLog, sid);
        collectionPath = `stores/${sid}/stockAuditLogs`;
        docId = sanitizedLog.id;
        payload = sanitizedLog;
        break;
      }
      case 'stock_log': {
        if (!d.id) break;
        // Append-only: never allow delete/update ops, and send exact blueprint keys only
        if (d._deleted) break;
        const sanitizedStockLog = sanitizeStockLogPayload(d as StockLogEntry, sid);
        collectionPath = `stores/${sid}/stockLogs`;
        docId = sanitizedStockLog.id;
        payload = sanitizedStockLog;
        break;
      }
      case 'bad_stock': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/bad_stock`;
        docId = String(d.id);
        if (d._deleted) {
          opType = 'delete';
        } else {
          payload = cleanForFirestore({ ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso });
        }
        break;
      }
      case 'purchase_order': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/purchase_orders`;
        docId = String(d.id);
        if (d._deleted) {
          opType = 'delete';
        } else {
          payload = cleanForFirestore({ ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso });
        }
        break;
      }
      case 'purchase_return': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/purchase_returns`;
        docId = String(d.id);
        if (d._deleted) {
          opType = 'delete';
        } else {
          payload = cleanForFirestore({ ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso });
        }
        break;
      }
      case 'cash_transaction': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/cash_transactions`;
        docId = String(d.id);
        if (d._deleted) {
          opType = 'delete';
        } else {
          payload = cleanForFirestore({ ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso });
        }
        break;
      }
      case 'bank_account': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/bankAccounts`;
        docId = String(d.id);
        if (d._deleted) {
          opType = 'delete';
        } else {
          payload = cleanForFirestore({ ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso });
        }
        break;
      }
      case 'recycle_bin': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/recycleBin`;
        docId = String(d.id);
        if (d._deleted) {
          opType = 'delete';
        } else {
          payload = cleanForFirestore({ ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso });
        }
        break;
      }
      case 'financial_year': {
        if (!d.id) break;
        collectionPath = `stores/${sid}/closedFinancialYears`;
        docId = String(d.id);
        payload = cleanForFirestore({ ...d, storeId: d.storeId || sid, updatedAt: d.updatedAt || nowIso });
        break;
      }
      case 'store_profile': {
        const targetProfileId = String(d.storeId || d.id || sid).trim();
        if (!targetProfileId || !d.updates) break;
        collectionPath = 'stores';
        docId = targetProfileId;
        payload = cleanForFirestore({ ...d.updates, updatedAt: nowIso });
        break;
      }
      case 'store_settings': {
        const colName = d.collection === 'store_settings' ? 'store_settings' : 'settings';
        const settingId = String(d.settingId || d.id || '').trim();
        if (!settingId || !d.payload) break;
        collectionPath = `stores/${sid}/${colName}`;
        docId = settingId;
        payload = cleanForFirestore({ ...d.payload, updatedAt: nowIso });
        break;
      }
      default:
        orphanQueueIds.push(item.id);
        continue;
    }

    if (!collectionPath || !docId) {
      orphanQueueIds.push(item.id);
      continue;
    }

    const docKey = `${collectionPath}::${docId}`;
    const existing = opsByDocKey.get(docKey);
    const mergedPayload =
      existing && existing.op.type === 'set' && opType === 'set' && (collectionPath.endsWith('/settings') || collectionPath.endsWith('/store_settings') || collectionPath === 'stores')
        ? { ...(existing.op.data || {}), ...(payload || {}) }
        : payload;

    opsByDocKey.set(docKey, {
      op:
        opType === 'delete'
          ? { type: 'delete', collectionPath, docId }
          : { type: 'set', collectionPath, docId, data: mergedPayload },
      queueIds: existing ? [...existing.queueIds, item.id] : [item.id],
      storeId: sid,
      cacheChannel,
      cacheValue,
    });
  }

  const allEntries = Array.from(opsByDocKey.values());
  const committedIds: string[] = [...orphanQueueIds];
  const failedIds: string[] = [];
  let opsCommitted = 0;
  let lastErrorMessage: string | undefined;

  const commitSingleEntry = async (entry: BatchedOp): Promise<'ok' | 'permission_denied' | 'quota' | 'error'> => {
    try {
      const ref = doc(db, entry.op.collectionPath, entry.op.docId);
      const singleBatch = writeBatch(db);
      if (entry.op.type === 'delete') {
        singleBatch.delete(ref);
      } else {
        // Use Firestore serverTimestamp() on updatedAt for SDK writes so Timestamp-typed
        // delta queries (`where('updatedAt', '>', cursorTs)`) always match queued uploads.
        const sdkData = entry.cacheChannel
          ? { ...(entry.op.data || {}), updatedAt: serverTimestamp() }
          : entry.op.data;
        singleBatch.set(ref, sdkData, { merge: true });
      }
      await withFirestoreTimeout(
        singleBatch.commit(),
        `syncing ${entry.op.collectionPath}/${entry.op.docId}`,
        15000
      );
      opsCommitted += 1;
      committedIds.push(...entry.queueIds);
      if (entry.cacheChannel && entry.cacheValue) {
        upsertCachedCollectionItem(entry.storeId, entry.cacheChannel as any, entry.cacheValue);
      }
      return 'ok';
    } catch (singleErr) {
      if (isQuotaExceededError(singleErr)) {
        markQuotaExceeded();
        lastErrorMessage = singleErr instanceof Error ? singleErr.message : String(singleErr);
        return 'quota';
      }
      if (isPermissionDeniedError(singleErr)) {
        skippedIds.push(...entry.queueIds);
        const colLabel = entry.op.collectionPath.split('/').pop() || 'record';
        for (const qid of entry.queueIds) {
          const matchedItem = items.find((it) => it.id === qid);
          skippedDetails.push({
            id: qid,
            type: String(matchedItem?.type || colLabel),
            description: matchedItem?.description || `${colLabel}/${entry.op.docId}`,
            reason: 'Missing or insufficient permissions',
          });
        }
        return 'permission_denied';
      }
      if (
        isTransportStallError(singleErr) &&
        (typeof navigator === 'undefined' || navigator.onLine) &&
        auth.currentUser
      ) {
        try {
          await commitDocOperationsViaRest(
            [entry.op],
            `syncing ${entry.op.collectionPath}/${entry.op.docId} via REST`
          );
          opsCommitted += 1;
          committedIds.push(...entry.queueIds);
          if (entry.cacheChannel && entry.cacheValue) {
            upsertCachedCollectionItem(entry.storeId, entry.cacheChannel as any, entry.cacheValue);
          }
          return 'ok';
        } catch (restSingleErr) {
          if (isPermissionDeniedError(restSingleErr)) {
            skippedIds.push(...entry.queueIds);
            const colLabel = entry.op.collectionPath.split('/').pop() || 'record';
            for (const qid of entry.queueIds) {
              const matchedItem = items.find((it) => it.id === qid);
              skippedDetails.push({
                id: qid,
                type: String(matchedItem?.type || colLabel),
                description: matchedItem?.description || `${colLabel}/${entry.op.docId}`,
                reason: 'Missing or insufficient permissions',
              });
            }
            return 'permission_denied';
          }
          lastErrorMessage = restSingleErr instanceof Error ? restSingleErr.message : String(restSingleErr);
          return 'error';
        }
      }
      lastErrorMessage = singleErr instanceof Error ? singleErr.message : String(singleErr);
      handleFirestoreError(singleErr, OperationType.WRITE, entry.op.collectionPath);
      return 'error';
    }
  };

  const MAX_BATCH_OPS = 450;
  for (let i = 0; i < allEntries.length; i += MAX_BATCH_OPS) {
    const chunk = allEntries.slice(i, i + MAX_BATCH_OPS);
    try {
      const batch = writeBatch(db);
      for (const entry of chunk) {
        const ref = doc(db, entry.op.collectionPath, entry.op.docId);
        if (entry.op.type === 'delete') {
          batch.delete(ref);
        } else {
          const sdkData = entry.cacheChannel
            ? { ...(entry.op.data || {}), updatedAt: serverTimestamp() }
            : entry.op.data;
          batch.set(ref, sdkData, { merge: true });
        }
      }
      await withFirestoreTimeout(
        batch.commit(),
        `syncing ${chunk.length} change${chunk.length === 1 ? '' : 's'} in 1 batch`,
        20000
      );
      opsCommitted += chunk.length;
      for (const entry of chunk) {
        committedIds.push(...entry.queueIds);
        if (entry.cacheChannel && entry.cacheValue) {
          upsertCachedCollectionItem(entry.storeId, entry.cacheChannel as any, entry.cacheValue);
        }
      }
    } catch (error) {
      // If ONE unauthorized item poisoned the batch, isolate & commit allowed records ONE BY ONE
      if (isPermissionDeniedError(error)) {
        let shouldStop = false;
        for (let j = 0; j < chunk.length; j += 1) {
          const entry = chunk[j];
          const singleRes = await commitSingleEntry(entry);
          if (singleRes === 'quota' || singleRes === 'error') {
            for (const rem of chunk.slice(j)) failedIds.push(...rem.queueIds);
            for (const rem of allEntries.slice(i + MAX_BATCH_OPS)) failedIds.push(...rem.queueIds);
            shouldStop = true;
            break;
          }
        }
        if (shouldStop) break;
        continue;
      }

      if (
        !isQuotaExceededError(error) &&
        isTransportStallError(error) &&
        (typeof navigator === 'undefined' || navigator.onLine) &&
        auth.currentUser
      ) {
        try {
          await commitDocOperationsViaRest(
            chunk.map((c) => c.op),
            `syncing ${chunk.length} change(s) via REST batch`
          );
          opsCommitted += chunk.length;
          for (const entry of chunk) {
            committedIds.push(...entry.queueIds);
            if (entry.cacheChannel && entry.cacheValue) {
              upsertCachedCollectionItem(entry.storeId, entry.cacheChannel as any, entry.cacheValue);
            }
          }
          continue;
        } catch (restErr) {
          if (isPermissionDeniedError(restErr)) {
            let shouldStop = false;
            for (let j = 0; j < chunk.length; j += 1) {
              const entry = chunk[j];
              const singleRes = await commitSingleEntry(entry);
              if (singleRes === 'quota' || singleRes === 'error') {
                for (const rem of chunk.slice(j)) failedIds.push(...rem.queueIds);
                for (const rem of allEntries.slice(i + MAX_BATCH_OPS)) failedIds.push(...rem.queueIds);
                shouldStop = true;
                break;
              }
            }
            if (shouldStop) break;
            continue;
          }
          lastErrorMessage = restErr instanceof Error ? restErr.message : String(restErr);
          handleFirestoreError(restErr, OperationType.WRITE, 'batched_sync_queue');
          for (const rem of allEntries.slice(i)) failedIds.push(...rem.queueIds);
          break;
        }
      }
      lastErrorMessage = error instanceof Error ? error.message : String(error);
      handleFirestoreError(error, OperationType.WRITE, 'batched_sync_queue');
      if (isQuotaExceededError(error)) {
        markQuotaExceeded();
      }
      for (const rem of allEntries.slice(i)) failedIds.push(...rem.queueIds);
      break;
    }
  }

  return { committedIds, failedIds, skippedIds, skippedDetails, opsCommitted, errorMessage: lastErrorMessage };
}





