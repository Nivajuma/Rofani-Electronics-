/**
 * Safe LocalStorage Helpers with Quota Guard & Corruption Recovery
 * Backed by high-capacity IndexedDB for all heavy catalogs, backups, logs, alerts, and image data.
 * Keeps localStorage lean (<512 KB) so Firestore's internal multi-tab sequence numbers
 * and the offline pending sync queue NEVER hit QuotaExceededError.
 */
import React, { useState, useEffect } from 'react';
import { saveAllProductImagesToIndexedDB } from './imageStorage';
import { saveToIDB, getFromIDB } from './idbStorage';
import {
  resolveTenantStorageKey,
  resolveLegacyTenantStorageKey,
  readTenantStorageRaw,
  getActiveTenantStoreId,
  isUnauthenticatedScope,
  markScopedStorageReady,
  setLocalMutationRevision,
  CLIENT_DEMO_MODE_KEY,
  ACTIVE_SCOPE_STORAGE_KEY,
  ACTIVE_BRANCH_CLOUD_STORE_KEY,
  VERIFIED_OWNER_CACHE_KEY,
  CACHED_CLOUD_SESSION_KEY,
} from './tenantScope';

/**
 * In-memory staging map holding oversized payloads that were synchronously evacuated
 * from localStorage into IndexedDB during startup cleanup before the async IDB write commits.
 * Prevents any data-loss race condition during initial React hydration.
 */
const stagedIDBMigrationValues = new Map<string, any>();

export function getPendingIDBMigrationValue(fullKey: string): any | undefined {
  if (!fullKey) return undefined;
  return stagedIDBMigrationValues.has(fullKey)
    ? stagedIDBMigrationValues.get(fullKey)
    : undefined;
}

function stageWriteToIDB(fullKey: string, value: any): void {
  if (!fullKey) return;
  stagedIDBMigrationValues.set(fullKey, value);
  saveToIDB(fullKey, value)
    .then((ok) => {
      if (ok && stagedIDBMigrationValues.get(fullKey) === value) {
        stagedIDBMigrationValues.delete(fullKey);
      }
    })
    .catch(() => {});
}

/**
 * CRITICAL GUARD: Offline pending sync queues (pending sales, unsynced records, etc.)
 * MUST NEVER be deleted, wiped, or truncated during any localStorage cleanup or offload.
 */
export function isPendingSyncQueueKey(key: string): boolean {
  if (!key) return false;
  const lower = key.toLowerCase();
  return (
    lower.includes('retail_pos_pending_sync_queue') ||
    lower.includes('rofani_resilient_pending_syncs') ||
    lower.includes('pendingsales') ||
    lower.includes('pending_sales') ||
    lower.includes('unsyncedrecords') ||
    lower.includes('unsynced_records') ||
    lower.includes('sync_queue') ||
    lower.includes('offline_queue') ||
    lower.includes('rofani_sync_backoff')
  );
}

function isFirestoreInternalKey(key: string): boolean {
  if (!key) return false;
  return (
    key.startsWith('firestore_sequence_number_') ||
    key.startsWith('firestore_clients_') ||
    key.startsWith('firestore_online_state_') ||
    key.startsWith('firestore_mutations_') ||
    key.startsWith('firebase:firestore:')
  );
}

/**
 * Recursively strips raw base64 data URLs (>500 chars starting with "data:")
 * from an object/array copy destined for localStorage so images never fill the 5MB limit.
 * Full objects & image binaries remain safely preserved in IndexedDB.
 */
export function stripLargeBase64Media<T>(value: T, maxDataUrlLen = 500, depth = 0): T {
  if (depth > 6 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.startsWith('data:') && value.length > maxDataUrlLen) {
      return '' as unknown as T;
    }
    return value;
  }
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((entry) => {
      const stripped = stripLargeBase64Media(entry, maxDataUrlLen, depth + 1);
      if (stripped !== entry) changed = true;
      return stripped;
    });
    return (changed ? next : value) as unknown as T;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, any>;
    let changed = false;
    const next: Record<string, any> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (
        typeof v === 'string' &&
        (v.startsWith('data:') && v.length > maxDataUrlLen)
      ) {
        next[k] = '';
        changed = true;
      } else {
        const stripped = stripLargeBase64Media(v, maxDataUrlLen, depth + 1);
        next[k] = stripped;
        if (stripped !== v) changed = true;
      }
    }
    return (changed ? next : value) as T;
  }
  return value;
}

/**
 * Strips heavy data URLs (e.g. base64 camera or AI photos) from products before localStorage.
 * IndexedDB remains the durable source of truth for all binary photo data.
 */
function stripLargeMediaFromProducts(products: any[]): any[] {
  if (!Array.isArray(products)) return products;
  return products.map((item) => {
    if (item && typeof item === 'object') {
      return stripLargeBase64Media(item, 200, 0);
    }
    return item;
  });
}

function stripLargeMediaFromCartItems(cart: any[]): any[] {
  if (!Array.isArray(cart)) return cart;
  return cart.map((item) => {
    if (item && typeof item === 'object' && item.product && typeof item.product === 'object') {
      return { ...item, product: stripLargeBase64Media(item.product, 200, 0) };
    }
    return item;
  });
}

const BULKY_BACKUP_KEY_BASES = [
  'rofani_pos_largest_backup',
  'rofani_pos_pre_pull_backup',
  'rofani_pos_auto_backup',
  'rofani_pos_last_snapshot',
  'rofani_pos_pre_import_backup',
  'retail_pos_products_backup',
];

function isBulkyBackupKey(key: string): boolean {
  const lower = key.toLowerCase();
  if (BULKY_BACKUP_KEY_BASES.some((base) => key === base || key.endsWith(`__${base}`) || key.endsWith(`_${base}`))) {
    return true;
  }
  return (
    (lower.includes('_backup') || lower.includes('_snapshot') || lower.includes('products_archive')) &&
    !lower.includes('backup_email') &&
    !isPendingSyncQueueKey(key)
  );
}

/**
 * Heavy datasets that MUST live strictly in IndexedDB (never written to 5MB localStorage).
 */
const IDB_ONLY_LARGE_KEYS = new Set<string>([
  'retail_pos_products',
  'retail_pos_products_backup',
  'pos_store_sales',
  'pos_store_staff_users',
  'pos_store_sales_archive',
  'retail_pos_audit_logs',
  'retail_pos_sensitive_action_logs',
  'retail_pos_stock_audit_logs',
  'retail_pos_stock_logs',
  'retail_pos_barcode_scan_logs',
  'retail_pos_alerts',
  'rofani_pos_alerts',
  'rofani_alerts',
  'retail_pos_ai_messages',
  'rofani_sync_history',
  'retail_pos_sync_conflicts',
  'rofani_ai_promotions_history',
  'rofani_email_dispatch_logs',
]);

function matchesKeyBase(fullKey: string, baseSet: Set<string>): boolean {
  if (baseSet.has(fullKey)) return true;
  for (const base of baseSet) {
    if (fullKey.endsWith(`_${base}`) || fullKey.endsWith(`__${base}`)) {
      return true;
    }
  }
  return false;
}

function buildCompactBackupMetadata(value: any) {
  if (!value || typeof value !== 'object') return value;
  const productsCount = Array.isArray(value.products)
    ? value.products.length
    : typeof value.productsCount === 'number'
    ? value.productsCount
    : 0;
  const salesCount = Array.isArray(value.transactions)
    ? value.transactions.length
    : Array.isArray(value.sales)
    ? value.sales.length
    : typeof value.salesCount === 'number'
    ? value.salesCount
    : 0;
  const customersCount = Array.isArray(value.customers)
    ? value.customers.length
    : typeof value.customersCount === 'number'
    ? value.customersCount
    : 0;
  const expensesCount = Array.isArray(value.expenses)
    ? value.expenses.length
    : typeof value.expensesCount === 'number'
    ? value.expensesCount
    : 0;

  return {
    timestamp: value.timestamp || Date.now(),
    productsCount,
    salesCount,
    customersCount,
    expensesCount,
    storedInIndexedDB: true,
  };
}

/**
 * Evacuates oversized non-essential caches, full product catalogs, alerts, logs,
 * backups, and base64 images out of 5MB localStorage into persistent IndexedDB
 * so Firestore's sequence number writes and offline sync queues NEVER hit QuotaExceededError.
 *
 * CRITICAL:
 * - NEVER deletes or wipes pending offline sync queues (pendingSales, unsyncedRecords, etc.).
 * - NEVER deletes active Firestore internal multi-tab keys (firestore_sequence_number_*, etc.).
 */
export function cleanupLocalStorageQuota(aggressive = false): void {
  if (typeof window === 'undefined' || !window.localStorage) return;

  try {
    const snapshotKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k) snapshotKeys.push(k);
    }

    for (const fullKey of snapshotKeys) {
      // 1. NEVER touch pending sync queues or Firestore's own live sequence/client keys
      if (isPendingSyncQueueKey(fullKey) || isFirestoreInternalKey(fullKey)) {
        continue;
      }

      // 2. Purge stale legacy __sak key only
      if (fullKey.startsWith('__sak')) {
        try {
          localStorage.removeItem(fullKey);
        } catch {}
        continue;
      }

      const raw = localStorage.getItem(fullKey);
      if (raw === null) continue;

      // 3. Evacuate bulky backups/snapshots straight into IndexedDB and shrink/remove from localStorage
      if (isBulkyBackupKey(fullKey)) {
        if (raw.length > 500) {
          try {
            const parsedBk = JSON.parse(raw);
            stageWriteToIDB(fullKey, parsedBk);
            if (Array.isArray(parsedBk?.products) && parsedBk.products.length > 0) {
              saveAllProductImagesToIndexedDB(parsedBk.products).catch(() => {});
            }
            if (aggressive) {
              localStorage.removeItem(fullKey);
            } else {
              const compact = JSON.stringify(buildCompactBackupMetadata(parsedBk));
              localStorage.setItem(fullKey, compact);
            }
          } catch {
            try {
              localStorage.removeItem(fullKey);
            } catch {}
          }
        } else if (aggressive) {
          try {
            localStorage.removeItem(fullKey);
          } catch {}
        }
        continue;
      }

      // 4. Evacuate ALL IDB-only large datasets (762-item catalog, duplicate sales/staff, alerts, logs, AI messages)
      if (matchesKeyBase(fullKey, IDB_ONLY_LARGE_KEYS)) {
        try {
          const parsed = JSON.parse(raw);
          if (fullKey === 'retail_pos_products' || fullKey.endsWith('_retail_pos_products')) {
            if (Array.isArray(parsed) && parsed.length > 0) {
              saveAllProductImagesToIndexedDB(parsed).catch(() => {});
            }
          }
          // Stage full record array in memory & IndexedDB so zero data is lost before IDB finishes
          if (parsed !== null && parsed !== undefined) {
            stageWriteToIDB(fullKey, parsed);
          }
        } catch {}
        try {
          localStorage.removeItem(fullKey);
        } catch {}
        continue;
      }

      // 5. Strip base64 data URLs out of editing drafts & store profiles while preserving full data in IndexedDB
      if (raw.includes('data:') && raw.length > 2000) {
        if (isProtectedFullStorageKey(fullKey)) {
          try {
            const parsed = JSON.parse(raw);
            stageWriteToIDB(fullKey, parsed);
            const stripped = stripLargeBase64Media(parsed, 1024);
            localStorage.setItem(fullKey, JSON.stringify(stripped));
          } catch {}
          continue;
        }
        try {
          const parsed = JSON.parse(raw);
          stageWriteToIDB(fullKey, parsed);
          localStorage.removeItem(fullKey);
        } catch {
          try {
            localStorage.removeItem(fullKey);
          } catch {}
        }
        continue;
      }

      // 6. Evacuate any oversized non-protected collection/cache key (>16 KB UTF-16) into IndexedDB
      if (
        !isProtectedFullStorageKey(fullKey) &&
        (raw.length > 8_000 || (aggressive && isOffloadableCollectionFullKey(fullKey) && raw.length > 2_000))
      ) {
        try {
          const parsed = JSON.parse(raw);
          stageWriteToIDB(fullKey, parsed);
          localStorage.removeItem(fullKey);
        } catch {
          if (aggressive && TRANSIENT_CACHE_PATTERNS.some((p) => fullKey.toLowerCase().includes(p))) {
            try {
              localStorage.removeItem(fullKey);
            } catch {}
          }
        }
        continue;
      }

      // 7. In aggressive mode, purge pure UI transient caches & search states
      if (aggressive && !isProtectedFullStorageKey(fullKey)) {
        const transientSuffixes = [
          'retail_pos_excel_search',
          'retail_pos_audit_search',
          'retail_pos_staff_search',
          'retail_pos_online_search',
          'retail_pos_unlocked_tabs',
          'rofani_cloud_sync_cache',
        ];
        if (transientSuffixes.some((s) => fullKey === s || fullKey.endsWith(`_${s}`))) {
          try {
            localStorage.removeItem(fullKey);
          } catch {}
        }
      }
    }
  } catch (err) {
    console.warn('[SafeStorage] Storage cleanup notice:', err);
  }
}

export const STORAGE_QUOTA_WARNING_EVENT = 'rofani-storage-quota-warning';
export const STORAGE_USAGE_UPDATED_EVENT = 'rofani-storage-updated';

let storageQuotaWarningActive = false;

export function isStorageQuotaWarningActive(): boolean {
  return storageQuotaWarningActive;
}

export function notifyStorageQuotaExceeded(key?: string): void {
  storageQuotaWarningActive = true;
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent(STORAGE_QUOTA_WARNING_EVENT, {
          detail: { key: key || 'localStorage' },
        })
      );
    } catch {}
  }
}

export function safeSetRawItem(key: string, rawValue: string): boolean {
  if (typeof window === 'undefined' || !window.localStorage) {
    return false;
  }

  // Never let oversized non-settings/non-queue blobs fill localStorage
  if (
    !isPendingSyncQueueKey(key) &&
    !isFirestoreInternalKey(key) &&
    !isCoreSettingsStorageKey(key) &&
    (rawValue.length > 32_000 || (rawValue.includes('data:image/') && rawValue.length > 2_000))
  ) {
    try {
      const parsed = JSON.parse(rawValue);
      stageWriteToIDB(key, parsed);
    } catch {
      saveToIDB(key, rawValue).catch(() => {});
    }
    try {
      localStorage.removeItem(key);
    } catch {}
    return true;
  }

  let valueToWrite = rawValue;
  if (isCoreSettingsStorageKey(key) && rawValue.includes('data:') && rawValue.length > 2_000) {
    try {
      const parsed = JSON.parse(rawValue);
      stageWriteToIDB(key, parsed);
      valueToWrite = JSON.stringify(stripLargeBase64Media(parsed, 1024));
    } catch {}
  }

  try {
    localStorage.setItem(key, valueToWrite);
    if (storageQuotaWarningActive) {
      const statsNow = getLocalStorageUsageStats();
      if (!statsNow.isCritical) {
        storageQuotaWarningActive = false;
      }
    }
    return true;
  } catch {
    try {
      cleanupLocalStorageQuota(true);
    } catch {}
    try {
      localStorage.setItem(key, valueToWrite);
      return true;
    } catch {
      notifyStorageQuotaExceeded(key);
      return false;
    }
  }
}

const TRANSIENT_CACHE_PATTERNS = [
  'rofani_cloud_sync_cache',
  'rofani_sync_history',
  'retail_pos_scan_logs',
  'retail_pos_ai_cache',
  'retail_pos_search_cache',
  'retail_pos_sync_conflicts',
  'retail_pos_barcode_scan_logs',
  'retail_pos_ai_messages',
  'retail_pos_excel_search',
  'retail_pos_audit_search',
  'retail_pos_staff_search',
  'retail_pos_online_search',
  'retail_pos_alerts',
  'rofani_pos_alerts',
  'rofani_alerts',
];

export function clearTransientLocalCaches(): { clearedCount: number; freedKb: number } {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { clearedCount: 0, freedKb: 0 };
  }
  const before = getLocalStorageUsageStats().totalBytes;
  let clearedCount = 0;

  cleanupLocalStorageQuota(true);

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || isPendingSyncQueueKey(k) || isFirestoreInternalKey(k)) continue;
      const kl = k.toLowerCase();
      if (TRANSIENT_CACHE_PATTERNS.some((pat) => kl.includes(pat))) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => {
      try {
        localStorage.removeItem(k);
        clearedCount += 1;
      } catch {}
    });
  } catch {}

  const after = getLocalStorageUsageStats().totalBytes;
  const freedBytes = Math.max(0, before - after);
  if (after < 4.5 * 1024 * 1024) {
    storageQuotaWarningActive = false;
  }

  try {
    window.dispatchEvent(new CustomEvent(STORAGE_USAGE_UPDATED_EVENT));
  } catch {}

  return {
    clearedCount,
    freedKb: Math.round((freedBytes / 1024) * 10) / 10,
  };
}

const GLOBAL_UI_SAFE_SET = new Set<string>([
  'retail_pos_device_format',
  'retail_pos_phone_orientation',
  'retail_pos_phone_model',
  'retail_pos_display_theme',
  'retail_pos_font_scale',
  'retail_pos_sidebar_collapsed',
  'retail_pos_sound_effects',
  ACTIVE_SCOPE_STORAGE_KEY,
  ACTIVE_BRANCH_CLOUD_STORE_KEY,
  VERIFIED_OWNER_CACHE_KEY,
  CLIENT_DEMO_MODE_KEY,
  CACHED_CLOUD_SESSION_KEY,
]);

/**
 * Safely retrieve and parse a JSON value from localStorage (checking in-memory IDB staging first)
 * with fallback and optional validation.
 */
export function safeGetJSON<T>(key: string, defaultValue: T, validator?: (val: any) => boolean): T {
  if (typeof window === 'undefined' || !window.localStorage) {
    return defaultValue;
  }

  try {
    const activeScope = getActiveTenantStoreId();
    if (!GLOBAL_UI_SAFE_SET.has(key) && isUnauthenticatedScope(activeScope) && !key.startsWith('rofani_live_') && !key.startsWith('rofani_demo_')) {
      return defaultValue;
    }

    const directKey =
      key.startsWith('rofani_live_') || key.startsWith('rofani_demo_') || key.startsWith('tenant__')
        ? key
        : resolveTenantStorageKey(key);

    // Check synchronous IDB migration staging map first (handles first boot after evacuating localStorage)
    const staged = getPendingIDBMigrationValue(directKey) ?? getPendingIDBMigrationValue(key);
    if (staged !== undefined && staged !== null) {
      if (!validator || validator(staged)) {
        return staged as T;
      }
    }

    const raw =
      key.startsWith('rofani_live_') || key.startsWith('rofani_demo_') || key.startsWith('tenant__')
        ? localStorage.getItem(key)
        : readTenantStorageRaw(key);
    if (raw === null || raw === undefined || raw.trim() === '') {
      return defaultValue;
    }

    const parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) {
      return defaultValue;
    }

    if (validator && typeof validator === 'function') {
      try {
        if (!validator(parsed)) {
          return defaultValue;
        }
      } catch {
        return defaultValue;
      }
    }

    return parsed as T;
  } catch {
    return defaultValue;
  }
}

const IDB_MIRRORED_COLLECTION_KEYS = new Set<string>([
  'retail_pos_products',
  'retail_pos_transactions',
  'pos_store_sales',
  'pos_store_sales_archive',
  'retail_pos_customers',
  'retail_pos_suppliers',
  'retail_pos_expenses',
  'retail_pos_users',
  'pos_store_staff_users',
  'retail_pos_purchase_orders',
  'retail_pos_purchase_returns',
  'retail_pos_categories_v2',
  'retail_pos_stores',
  'retail_pos_cash_transactions',
  'retail_pos_bank_accounts',
  'retail_pos_recycle_bin',
  'retail_pos_closed_fy',
  'retail_pos_restock_records',
  'retail_pos_customer_deposits',
  'retail_pos_customer_complaints',
  'retail_pos_customer_returns',
  'retail_pos_offers',
  'retail_pos_stock_audits',
  'retail_pos_bad_stock',
  'retail_pos_online_orders',
  'retail_pos_stock_transfers',
  'retail_pos_attendance',
  'retail_pos_worker_loans',
  'retail_pos_financing_facilities',
  'retail_pos_commission_payouts',
  'retail_pos_salary_payouts',
  'retail_pos_audit_logs',
  'retail_pos_sensitive_action_logs',
  'retail_pos_stock_audit_logs',
  'retail_pos_stock_logs',
  'retail_pos_barcode_scan_logs',
  'retail_pos_alerts',
  'rofani_pos_alerts',
  'rofani_alerts',
]);

const OFFLOAD_ENTRY_CHAR_LIMIT = 16_000; // ~32 KB UTF-16 per key
const LOCALSTORAGE_HEADROOM_LIMIT_BYTES = 512 * 1024; // Keep >=4.5 MB free out of 5 MB for Firestore & pending sync queue

function isCoreSettingsStorageKey(key: string): boolean {
  return (
    key === 'rofani_pos_store_settings' ||
    key.startsWith('rofani_pos_store_settings_') ||
    key === 'rofani_pos_store_profile' ||
    key.endsWith('_rofani_pos_store_profile') ||
    key === 'retail_pos_store_name' ||
    key === 'rofani_settings_shop_name' ||
    key === 'retail_pos_store_phone' ||
    key === 'rofani_settings_phone' ||
    key === 'retail_pos_store_paybill' ||
    key === 'retail_pos_kra_pin' ||
    key === 'printAndTaxSettings' ||
    key.startsWith('printAndTaxSettings_') ||
    key.startsWith('rofani_shop_features_') ||
    key.startsWith('rofani_pos_business_type') ||
    key.startsWith('rofani_pos_custom_business_lines') ||
    key === 'rofani_pos_backup_email' ||
    key.startsWith('rofani_settings_')
  );
}

function isProtectedFullStorageKey(fullKey: string): boolean {
  if (GLOBAL_UI_SAFE_SET.has(fullKey)) return true;
  if (isCoreSettingsStorageKey(fullKey)) return true;
  if (isPendingSyncQueueKey(fullKey)) return true;
  if (isFirestoreInternalKey(fullKey)) return true;
  const protectedSubstrings = [
    'rofani_pos_store_settings',
    'rofani_pos_store_profile',
    'retail_pos_store_name',
    'rofani_settings_',
    'retail_pos_store_phone',
    'retail_pos_store_paybill',
    'retail_pos_kra_pin',
    'printandtaxsettings',
    'rofani_shop_features_',
    'rofani_pos_business_type',
    'rofani_pos_custom_business_lines',
    'rofani_pos_backup_email',
    'rofani_pos_active_scope',
    'rofani_active_cloud_store_id',
    'rofani_pos_active_tenant_scope',
    'rofani_uid_primary_store_',
    'rofani_pos_zero_reset_at',
    'rofani_pos_demo_seeded_disabled',
    'rofani_pos_store_has_data',
    'retail_pos_active_user',
    'retail_pos_master_pin',
    'rofani_app_pin',
    'retail_pos_require_pin_startup',
    'retail_pos_stores',
    'retail_pos_active_store_id',
    'rofani_last_catalog_sync',
    'rofani_cloud_sync_meta',
    'rofani_cloud_delta_cursors',
    'rofani_local_cache_ready',
    'rofani_staff_pin_session',
  ];
  const lower = fullKey.toLowerCase();
  return protectedSubstrings.some((part) => lower.includes(part));
}

function isOffloadableCollectionFullKey(fullKey: string): boolean {
  if (isProtectedFullStorageKey(fullKey)) return false;
  if (isBulkyBackupKey(fullKey)) return true;
  if (matchesKeyBase(fullKey, IDB_ONLY_LARGE_KEYS)) return true;
  if (matchesKeyBase(fullKey, IDB_MIRRORED_COLLECTION_KEYS)) return true;
  const lower = fullKey.toLowerCase();
  return (
    lower.includes('barcode_scan_logs') ||
    lower.includes('audit_logs') ||
    lower.includes('sensitive_action_logs') ||
    lower.includes('ai_messages') ||
    lower.includes('promotions_history') ||
    lower.includes('email_dispatch_logs') ||
    lower.includes('deleted_products') ||
    lower.includes('retail_pos_alerts') ||
    lower.includes('rofani_alerts') ||
    lower.includes('rofani_pos_alerts')
  );
}

let inFlightOffloadPromise: Promise<{
  offloadedCount: number;
  freedKb: number;
  remainingUsedKb: number;
}> | null = null;

/**
 * Safely moves heavy catalog, transaction, customer, backup, alert, and log payloads
 * from 5MB localStorage into persistent IndexedDB ONLY after IndexedDB write
 * completes, preserving pending sync queues, Firestore keys, and lightweight store settings.
 */
export async function offloadHeavyLocalStorageToIDB(options?: {
  forceAllCollections?: boolean;
}): Promise<{ offloadedCount: number; freedKb: number; remainingUsedKb: number }> {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { offloadedCount: 0, freedKb: 0, remainingUsedKb: 0 };
  }
  if (inFlightOffloadPromise) {
    return inFlightOffloadPromise;
  }

  const run = async () => {
    const beforeBytes = getLocalStorageUsageStats().totalBytes;
    cleanupLocalStorageQuota(true);

    const candidates: Array<{ key: string; bytes: number; raw: string }> = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || isProtectedFullStorageKey(key)) continue;
        const raw = localStorage.getItem(key) || '';
        const bytes = (key.length + raw.length) * 2;
        if (
          isOffloadableCollectionFullKey(key) &&
          (options?.forceAllCollections || bytes >= 4 * 1024 || beforeBytes > LOCALSTORAGE_HEADROOM_LIMIT_BYTES)
        ) {
          candidates.push({ key, bytes, raw });
        }
      }
    } catch {}

    // Largest keys first so headroom opens immediately
    candidates.sort((a, b) => b.bytes - a.bytes);

    let offloadedCount = 0;
    for (const item of candidates) {
      if (!options?.forceAllCollections && item.bytes < 8 * 1024) {
        const currentStats = getLocalStorageUsageStats();
        if (currentStats.totalBytes <= LOCALSTORAGE_HEADROOM_LIMIT_BYTES * 0.75) {
          break;
        }
      }
      try {
        const parsed = JSON.parse(item.raw);
        const savedOk = await saveToIDB(item.key, parsed);
        if (savedOk) {
          if (isBulkyBackupKey(item.key) && parsed && typeof parsed === 'object') {
            try {
              localStorage.setItem(item.key, JSON.stringify(buildCompactBackupMetadata(parsed)));
            } catch {
              localStorage.removeItem(item.key);
            }
          } else {
            localStorage.removeItem(item.key);
          }
          offloadedCount += 1;
        }
      } catch {
        // Non-JSON bulky transient key: leave untouched unless bulky backup
      }
    }

    const afterStats = getLocalStorageUsageStats();
    const freedBytes = Math.max(0, beforeBytes - afterStats.totalBytes);
    if (!afterStats.isCritical) {
      storageQuotaWarningActive = false;
    }

    try {
      window.dispatchEvent(new CustomEvent(STORAGE_USAGE_UPDATED_EVENT));
    } catch {}

    return {
      offloadedCount,
      freedKb: Math.round((freedBytes / 1024) * 10) / 10,
      remainingUsedKb: afterStats.usedKb,
    };
  };

  inFlightOffloadPromise = run().finally(() => {
    inFlightOffloadPromise = null;
  });
  return inFlightOffloadPromise;
}

/**
 * Safely store a value in localStorage as JSON with strict IndexedDB routing & QuotaExceeded guard.
 */
export function safeSetJSON(key: string, value: any): boolean {
  if (typeof window === 'undefined' || !window.localStorage) {
    return false;
  }

  const activeScope = getActiveTenantStoreId();
  if (
    !GLOBAL_UI_SAFE_SET.has(key) &&
    isUnauthenticatedScope(activeScope) &&
    !key.startsWith('rofani_live_') &&
    !key.startsWith('rofani_demo_')
  ) {
    return false;
  }

  const resolvedKey = resolveTenantStorageKey(key);

  // If value is undefined, remove from storage
  if (value === undefined) {
    stagedIDBMigrationValues.delete(resolvedKey);
    try {
      saveToIDB(resolvedKey, null);
    } catch {}
    return safeRemove(key);
  }

  let toStore = value;

  const isCoreCollectionKey = IDB_MIRRORED_COLLECTION_KEYS.has(key);
  const isCoreSettingsKey = isCoreSettingsStorageKey(key);
  const isPendingQueue = isPendingSyncQueueKey(key);
  const isIdbOnly = IDB_ONLY_LARGE_KEYS.has(key);

  // Never let an empty array from an unhydrated render, scope switch, or failed fetch wipe cached contacts
  if (
    (key === 'retail_pos_customers' || key === 'retail_pos_suppliers') &&
    Array.isArray(value) &&
    value.length === 0
  ) {
    return true;
  }

  // Always mirror mission-critical business collections, pending queues, settings, and backups directly into IndexedDB!
  if (
    isCoreCollectionKey ||
    isCoreSettingsKey ||
    isPendingQueue ||
    isIdbOnly ||
    isBulkyBackupKey(key) ||
    key.startsWith('retail_pos_active_sale_draft') ||
    key.startsWith('retail_pos_quick_add_item_draft') ||
    key === 'retail_pos_active_cart' ||
    key.startsWith('rofani_pos_')
  ) {
    try {
      stageWriteToIDB(resolvedKey, value);
      if (isCoreCollectionKey || isCoreSettingsKey) {
        markScopedStorageReady(activeScope);
        setLocalMutationRevision(activeScope);
        if (isCoreCollectionKey && Array.isArray(value) && value.length > 0) {
          const hasDataFlagKey = resolveTenantStorageKey('rofani_pos_store_has_data', activeScope);
          saveToIDB(hasDataFlagKey, true);
          try {
            localStorage.setItem(hasDataFlagKey, 'true');
          } catch {}
        }
      }
    } catch {}
  }

  // If saving products, proactively persist all images to IndexedDB and NEVER write catalog arrays to localStorage
  if (key === 'retail_pos_products' && Array.isArray(value)) {
    try {
      saveAllProductImagesToIndexedDB(value);
    } catch {}
    try {
      localStorage.removeItem(resolvedKey);
    } catch {}
    return true;
  }

  // Strict IndexedDB-only routing for large catalogs, alerts, logs, and duplicate mirrors
  if (isIdbOnly) {
    try {
      localStorage.removeItem(resolvedKey);
    } catch {}
    return true;
  }

  // Bulky backups: full payload is safely in IndexedDB; store only tiny metadata (<200B) in localStorage
  if (isBulkyBackupKey(key) && value && typeof value === 'object') {
    toStore = buildCompactBackupMetadata(value);
  } else if (
    (key === 'retail_pos_inv_editing_product' || key === 'retail_pos_history_product') &&
    value &&
    typeof value === 'object'
  ) {
    toStore = stripLargeBase64Media(value, 200, 0);
  } else if (key.startsWith('retail_pos_quick_add_item_draft') && value && typeof value === 'object') {
    if (value.editingProduct && typeof value.editingProduct === 'object') {
      toStore = {
        ...value,
        editingProduct: stripLargeBase64Media(value.editingProduct, 200, 0),
      };
    }
  } else if (key === 'retail_pos_active_cart' && Array.isArray(value)) {
    toStore = stripLargeMediaFromCartItems(value);
  } else if (key.startsWith('retail_pos_active_sale_draft') && value && typeof value === 'object') {
    if (Array.isArray(value.cart)) {
      toStore = { ...value, cart: stripLargeMediaFromCartItems(value.cart) };
    }
  } else if (isPendingQueue && Array.isArray(value)) {
    // Keep EVERY pending sale/record intact in localStorage; strip only huge base64 image binaries
    // from queued item payloads (full binary images are already preserved in IndexedDB above)
    toStore = value.map((item) => {
      if (item && typeof item === 'object' && item.data && typeof item.data === 'object') {
        const cleanData = stripLargeBase64Media(item.data, 80000, 0);
        return cleanData !== item.data ? { ...item, data: cleanData } : item;
      }
      return item;
    });
  } else if (isCoreSettingsKey && value && typeof value === 'object') {
    // Keep lightweight store settings/KRA/till details in localStorage, never base64 logos >1KB
    toStore = stripLargeBase64Media(value, 1024, 0);
  }

  const serialized = JSON.stringify(toStore);

  // Offload oversized heavy collections directly to IndexedDB so Firestore & Store Settings always have >=4.5 MB free
  if (isCoreCollectionKey && !isCoreSettingsKey && !isPendingQueue) {
    const statsBefore = getLocalStorageUsageStats();
    const existingRawLen = (localStorage.getItem(resolvedKey) || '').length;
    const projectedBytes =
      statsBefore.totalBytes - existingRawLen * 2 + (resolvedKey.length + serialized.length) * 2;
    if (
      serialized.length > OFFLOAD_ENTRY_CHAR_LIMIT ||
      projectedBytes > LOCALSTORAGE_HEADROOM_LIMIT_BYTES
    ) {
      try {
        localStorage.removeItem(resolvedKey);
      } catch {}
      const statsAfter = getLocalStorageUsageStats();
      if (!statsAfter.isCritical) {
        storageQuotaWarningActive = false;
      }
      return true;
    }
  }

  try {
    localStorage.setItem(resolvedKey, serialized);
    if (storageQuotaWarningActive) {
      const statsNow = getLocalStorageUsageStats();
      if (!statsNow.isCritical) {
        storageQuotaWarningActive = false;
      }
    }
    return true;
  } catch {
    // Quota exceeded: evacuate bulky caches/logs/backups to IndexedDB (NEVER touching pending sync queues)
    try {
      cleanupLocalStorageQuota(true);
    } catch {}

    if (isCoreSettingsKey || isPendingQueue) {
      void offloadHeavyLocalStorageToIDB({ forceAllCollections: true });
    }

    try {
      localStorage.setItem(resolvedKey, serialized);
      return true;
    } catch {
      if (isCoreCollectionKey && !isCoreSettingsKey && !isPendingQueue) {
        try {
          localStorage.removeItem(resolvedKey);
        } catch {}
        return true;
      }
      // Graceful fallback: IndexedDB already has the full data safely saved above!
      storageQuotaWarningActive = true;
      try {
        window.dispatchEvent(
          new CustomEvent(STORAGE_QUOTA_WARNING_EVENT, {
            detail: { key: resolvedKey },
          })
        );
      } catch {}
      console.warn(`[SafeStorage] "${resolvedKey}" persisted to IndexedDB (localStorage quota reached).`);
      return false;
    }
  }
}

/**
 * Safely remove a key from localStorage
 */
export function safeRemove(key: string): boolean {
  if (typeof window === 'undefined' || !window.localStorage) {
    return false;
  }
  const resolvedKey = resolveTenantStorageKey(key);
  const legacyKey = resolveLegacyTenantStorageKey(key);
  stagedIDBMigrationValues.delete(resolvedKey);
  try {
    saveToIDB(resolvedKey, null);
  } catch {}
  try {
    localStorage.removeItem(resolvedKey);
    if (legacyKey && legacyKey !== resolvedKey) {
      localStorage.removeItem(legacyKey);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Custom React hook to automatically synchronize active state with safe storage.
 * Restores saved state on load/reopen with safety validation and fallback.
 */
export function usePersistedState<T>(
  key: string,
  defaultValue: T,
  validator?: (val: any) => boolean
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [state, setState] = useState<T>(() => safeGetJSON<T>(key, defaultValue, validator));

  useEffect(() => {
    safeSetJSON(key, state);
  }, [key, state]);

  return [state, setState];
}

/**
 * Rolling Sales Archive (Old Data Management):
 * If the sales history array exceeds 5,000 transactions, automatically archive transactions
 * older than 90 days into IndexedDB, keeping active state lean and fast.
 */
export function checkAndRunRollingSalesArchive(transactions: any[]): any[] {
  if (!Array.isArray(transactions) || transactions.length <= 5000) {
    return transactions;
  }

  const now = Date.now();
  const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;
  const cutoffTime = now - ninetyDaysMs;

  const activeTransactions: any[] = [];
  const archiveTransactions: any[] = [];

  transactions.forEach((tx) => {
    const txTime = new Date(tx.date || tx.timestamp || 0).getTime();
    if (txTime && txTime < cutoffTime) {
      archiveTransactions.push(tx);
    } else {
      activeTransactions.push(tx);
    }
  });

  if (archiveTransactions.length > 0) {
    try {
      const archiveKey = resolveTenantStorageKey('pos_store_sales_archive');
      getFromIDB(archiveKey)
        .then((idbPrev) => {
          const prevList = Array.isArray(idbPrev) ? idbPrev : [];
          const seen = new Set(archiveTransactions.map((tx: any) => tx?.id).filter(Boolean));
          const merged = [
            ...archiveTransactions,
            ...prevList.filter((tx: any) => !tx?.id || !seen.has(tx.id)),
          ];
          return saveToIDB(archiveKey, merged);
        })
        .catch(() => {
          saveToIDB(archiveKey, archiveTransactions).catch(() => {});
        });
    } catch (err) {
      console.warn('[SafeStorage] Could not write sales archive:', err);
    }
  }

  if (activeTransactions.length > 5000) {
    activeTransactions.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
    return activeTransactions.slice(0, 5000);
  }

  return activeTransactions;
}

/**
 * Storage Usage Indicator helper:
 * Calculates total bytes used in localStorage, percentage of typical 5MB limit, and breakdown per key.
 */
export function getLocalStorageUsageStats(): {
  totalBytes: number;
  usedKb: number;
  maxKb: number;
  percentUsed: number;
  totalKeys: number;
  nearCapacity: boolean;
  isCritical: boolean;
  quotaWarningActive: boolean;
  breakdown: Array<{ key: string; sizeKb: number }>;
} {
  if (typeof window === 'undefined' || !window.localStorage) {
    return {
      totalBytes: 0,
      usedKb: 0,
      maxKb: 5120,
      percentUsed: 0,
      totalKeys: 0,
      nearCapacity: false,
      isCritical: false,
      quotaWarningActive: false,
      breakdown: [],
    };
  }

  let totalBytes = 0;
  let totalKeys = 0;
  const breakdown: Array<{ key: string; sizeKb: number }> = [];
  const maxQuotaBytes = 5 * 1024 * 1024; // 5 MB (5,120 KB) typical localStorage quota

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key) {
      totalKeys += 1;
      try {
        const val = localStorage.getItem(key) || '';
        const byteSize = (key.length + val.length) * 2;
        totalBytes += byteSize;
        breakdown.push({ key, sizeKb: Math.max(0, Math.round((byteSize / 1024) * 10) / 10) });
      } catch {}
    }
  }

  breakdown.sort((a, b) => b.sizeKb - a.sizeKb);

  const usedKb = Math.round(totalBytes / 1024);
  const percentUsed =
    totalBytes === 0 ? 0 : Math.min(100, Math.round((totalBytes / maxQuotaBytes) * 1000) / 10);
  const nearCapacity = percentUsed >= 75 || storageQuotaWarningActive;
  const isCritical = percentUsed >= 90 || storageQuotaWarningActive;

  return {
    totalBytes,
    usedKb,
    maxKb: 5120,
    percentUsed,
    totalKeys,
    nearCapacity,
    isCritical,
    quotaWarningActive: storageQuotaWarningActive,
    breakdown,
  };
}

// Proactively run safe cleanup on startup BEFORE Firebase initializes so Firestore always has free space.
// Placed at the bottom of the module so all sets/constants (GLOBAL_UI_SAFE_SET, IDB_MIRRORED_COLLECTION_KEYS, etc.) are initialized first.
if (typeof window !== 'undefined' && window.localStorage) {
  try {
    cleanupLocalStorageQuota(false);
    const startupStats = getLocalStorageUsageStats();
    if (startupStats.totalBytes > 512 * 1024) {
      cleanupLocalStorageQuota(true);
    }
  } catch {}
}
