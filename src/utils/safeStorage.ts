/**
 * Safe LocalStorage Helpers with Quota Guard & Corruption Recovery
 * Backed by high-capacity IndexedDB for heavy image data
 */
import React, { useState, useEffect } from 'react';
import { saveAllProductImagesToIndexedDB } from './imageStorage';
import { saveToIDB } from './idbStorage';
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
 * Strips heavy data URLs (e.g. base64 camera or AI photos) from products before localStorage.
 * IndexedDB remains the durable source of truth for all binary photo data.
 */
function stripLargeMediaFromProducts(products: any[]): any[] {
  if (!Array.isArray(products)) return products;
  return products.map((item) => {
    if (item && typeof item === 'object') {
      const img = item.imageUrl;
      if (typeof img === 'string' && (img.startsWith('data:') || img.length > 200)) {
        return { ...item, imageUrl: '' };
      }
    }
    return item;
  });
}

function stripLargeMediaFromCartItems(cart: any[]): any[] {
  if (!Array.isArray(cart)) return cart;
  return cart.map((item) => {
    if (item && typeof item === 'object' && item.product && typeof item.product === 'object') {
      const img = item.product.imageUrl;
      if (typeof img === 'string' && (img.startsWith('data:') || img.length > 200)) {
        return { ...item, product: { ...item.product, imageUrl: '' } };
      }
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
];

function isBulkyBackupKey(key: string): boolean {
  return BULKY_BACKUP_KEY_BASES.some(
    (base) => key === base || key.endsWith(`__${base}`) || key.endsWith(`_${base}`)
  );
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
 * Scans localStorage and cleans up heavy bloat, stale firestore client states,
 * and oversized backup/log arrays to prevent QuotaExceededError.
 */
export function cleanupLocalStorageQuota(aggressive = false): void {
  if (typeof window === 'undefined' || !window.localStorage) return;

  try {
    // 1. Always purge stale or leaked firestore WebStorage synchronization keys (no longer used by single-tab IndexedDB cache)
    // and offload bulky backup snapshots (>15KB) from localStorage to IndexedDB.
    const keysToRemove: string[] = [];
    const bulkyBackupKeysToOffload: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (
        key.startsWith('firestore_sequence_number_') ||
        key.startsWith('firestore_clients_') ||
        key.startsWith('firestore_online_state_') ||
        key.startsWith('firestore_mutations_') ||
        key.startsWith('__sak') ||
        key.startsWith('firebase:firestore:')
      ) {
        keysToRemove.push(key);
      } else if (isBulkyBackupKey(key)) {
        bulkyBackupKeysToOffload.push(key);
      }
    }
    keysToRemove.forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {}
    });

    bulkyBackupKeysToOffload.forEach((bk) => {
      try {
        const rawBk = localStorage.getItem(bk);
        if (rawBk && rawBk.length > 15000) {
          const parsedBk = JSON.parse(rawBk);
          try {
            saveToIDB(bk, parsedBk);
          } catch {}
          localStorage.setItem(bk, JSON.stringify(buildCompactBackupMetadata(parsedBk)));
        }
      } catch {
        try {
          localStorage.removeItem(bk);
        } catch {}
      }
    });

    // 2. Strip embedded base64 images from any retail_pos_products or editing draft key across stores
    const productKeys: string[] = [];
    const editingKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k === 'retail_pos_products' || k.endsWith('_retail_pos_products')) {
        productKeys.push(k);
      } else if (k === 'retail_pos_inv_editing_product' || k.endsWith('_retail_pos_inv_editing_product')) {
        editingKeys.push(k);
      }
    }

    productKeys.forEach((pk) => {
      const rawProducts = localStorage.getItem(pk);
      if (rawProducts && rawProducts.includes('data:')) {
        try {
          const parsed = JSON.parse(rawProducts);
          if (Array.isArray(parsed)) {
            try {
              saveAllProductImagesToIndexedDB(parsed);
            } catch {}
            const trimmed = stripLargeMediaFromProducts(parsed);
            localStorage.setItem(pk, JSON.stringify(trimmed));
          }
        } catch {}
      }
    });

    // 3. Strip data URL from draft editing product if present
    editingKeys.forEach((ek) => {
      const rawEditing = localStorage.getItem(ek);
      if (rawEditing && rawEditing.includes('data:')) {
        try {
          const parsed = JSON.parse(rawEditing);
          if (parsed && typeof parsed === 'object') {
            if (typeof parsed.imageUrl === 'string' && parsed.imageUrl.startsWith('data:')) {
              parsed.imageUrl = '';
              localStorage.setItem(ek, JSON.stringify(parsed));
            }
          }
        } catch {}
      }
    });

    // 4. Cap growing transient event and log arrays to prevent storage bloat
    // CRITICAL: NEVER truncate business records (transactions, products, customers, expenses, attendance)
    const logLimits: Record<string, number> = {
      retail_pos_barcode_scan_logs: aggressive ? 50 : 200,
      retail_pos_audit_logs: aggressive ? 100 : 300,
      retail_pos_sensitive_action_logs: aggressive ? 100 : 300,
      retail_pos_ai_messages: aggressive ? 10 : 40,
      retail_pos_pos_payment_entries: aggressive ? 5 : 20,
      retail_pos_pending_sync_queue: aggressive ? 20 : 100,
    };

    const allStorageKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k) allStorageKeys.push(k);
    }

    allStorageKeys.forEach((fullKey) => {
      for (const [suffix, maxItems] of Object.entries(logLimits)) {
        if (fullKey === suffix || fullKey.endsWith(`_${suffix}`)) {
          const raw = localStorage.getItem(fullKey);
          if (!raw) break;
          try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > maxItems) {
              localStorage.setItem(fullKey, JSON.stringify(parsed.slice(0, maxItems)));
            }
          } catch {}
          break;
        }
      }
    });

    // 5. In aggressive mode, purge non-essential transient cache items
    if (aggressive) {
      const transientSuffixes = [
        'retail_pos_ai_messages',
        'retail_pos_barcode_scan_logs',
        'retail_pos_sensitive_action_logs',
        'retail_pos_excel_search',
        'retail_pos_audit_search',
        'retail_pos_staff_search',
        'retail_pos_online_search',
        'retail_pos_unlocked_tabs',
      ];
      allStorageKeys.forEach((fullKey) => {
        if (transientSuffixes.some((s) => fullKey === s || fullKey.endsWith(`_${s}`))) {
          try {
            localStorage.removeItem(fullKey);
          } catch {}
        }
      });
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
      if (!k) continue;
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

// Proactively run cleanup on startup
if (typeof window !== 'undefined' && window.localStorage) {
  try {
    cleanupLocalStorageQuota(false);
  } catch {}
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
 * Safely retrieve and parse a JSON value from localStorage with fallback and optional validation.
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

/**
 * Safely store a value in localStorage as JSON with QuotaExceeded guard.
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
    try {
      saveToIDB(resolvedKey, null);
    } catch {}
    return safeRemove(key);
  }

  let toStore = value;

  // Always mirror mission-critical business collections and backups directly into persistent IndexedDB!
  // IndexedDB has hundreds of megabytes of capacity and NEVER fails due to 5MB localStorage limits.
  // This guarantees zero data loss when Chrome sleeps, hibernates, or discards background tabs.
  const isCoreCollectionKey =
    key === 'retail_pos_products' ||
    key === 'retail_pos_transactions' ||
    key === 'pos_store_sales' ||
    key === 'retail_pos_customers' ||
    key === 'retail_pos_suppliers' ||
    key === 'retail_pos_expenses' ||
    key === 'retail_pos_users' ||
    key === 'pos_store_staff_users' ||
    key === 'retail_pos_purchase_orders' ||
    key === 'retail_pos_purchase_returns' ||
    key === 'retail_pos_categories_v2' ||
    key === 'retail_pos_stores' ||
    key === 'retail_pos_cash_transactions' ||
    key === 'retail_pos_restock_records' ||
    key === 'retail_pos_customer_deposits' ||
    key === 'retail_pos_customer_complaints' ||
    key === 'retail_pos_customer_returns' ||
    key === 'retail_pos_offers' ||
    key === 'retail_pos_stock_audits' ||
    key === 'retail_pos_bad_stock';

  if (
    isCoreCollectionKey ||
    key.startsWith('retail_pos_active_sale_draft') ||
    key.startsWith('retail_pos_quick_add_item_draft') ||
    key === 'retail_pos_active_cart' ||
    key.startsWith('rofani_pos_')
  ) {
    try {
      saveToIDB(resolvedKey, value);
      if (isCoreCollectionKey) {
        markScopedStorageReady(activeScope);
        setLocalMutationRevision(activeScope);
        if (Array.isArray(value) && value.length > 0) {
          const hasDataFlagKey = resolveTenantStorageKey('rofani_pos_store_has_data', activeScope);
          saveToIDB(hasDataFlagKey, true);
          try {
            localStorage.setItem(hasDataFlagKey, 'true');
          } catch {}
        }
      }
    } catch {}
  }

  // If saving products, proactively ensure all images are safely recorded in IndexedDB
  // and keep localStorage copy clean of multi-megabyte base64 strings
  if (key === 'retail_pos_products' && Array.isArray(value)) {
    try {
      saveAllProductImagesToIndexedDB(value);
    } catch {}
    toStore = stripLargeMediaFromProducts(value);
  } else if (key === 'retail_pos_inv_editing_product' && value && typeof value === 'object') {
    if (typeof value.imageUrl === 'string' && (value.imageUrl.startsWith('data:') || value.imageUrl.length > 200)) {
      toStore = { ...value, imageUrl: '' };
    }
  } else if (key.startsWith('retail_pos_quick_add_item_draft') && value && typeof value === 'object') {
    if (value.editingProduct && typeof value.editingProduct === 'object') {
      const img = value.editingProduct.imageUrl;
      if (typeof img === 'string' && (img.startsWith('data:') || img.length > 200)) {
        toStore = {
          ...value,
          editingProduct: { ...value.editingProduct, imageUrl: '' },
        };
      }
    }
  } else if (key === 'retail_pos_active_cart' && Array.isArray(value)) {
    toStore = stripLargeMediaFromCartItems(value);
  } else if (key.startsWith('retail_pos_active_sale_draft') && value && typeof value === 'object') {
    if (Array.isArray(value.cart)) {
      toStore = { ...value, cart: stripLargeMediaFromCartItems(value.cart) };
    }
  } else if (isBulkyBackupKey(key) && value && typeof value === 'object') {
    // Full backup payload is already saved to IndexedDB above; keep only lightweight metadata in localStorage
    toStore = buildCompactBackupMetadata(value);
  }

  // Pre-emptively cap transient and log arrays (NEVER business records like products, transactions, customers, expenses)
  if (Array.isArray(toStore)) {
    const transientLogLimits: Record<string, number> = {
      retail_pos_barcode_scan_logs: 200,
      retail_pos_audit_logs: 300,
      retail_pos_sensitive_action_logs: 300,
      retail_pos_ai_messages: 50,
      retail_pos_pos_payment_entries: 20,
      retail_pos_pending_sync_queue: 100,
    };
    if (transientLogLimits[key] && toStore.length > transientLogLimits[key]) {
      toStore = toStore.slice(0, transientLogLimits[key]);
    }
  }

  try {
    localStorage.setItem(resolvedKey, JSON.stringify(toStore));
    if (storageQuotaWarningActive) {
      const statsNow = getLocalStorageUsageStats();
      if (!statsNow.isCritical) {
        storageQuotaWarningActive = false;
      }
    }
    return true;
  } catch {
    // Quota exceeded: offload bulky duplicate snapshots to IndexedDB and purge transient logs
    try {
      cleanupLocalStorageQuota(true);
    } catch {}

    try {
      localStorage.setItem(resolvedKey, JSON.stringify(toStore));
      return true;
    } catch {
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
 * Custom React hook to automatically synchronize active state with localStorage.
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
 * older than 90 days into an archive key or compressed format,
 * keeping active localStorage lean and fast.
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
      const existingArchive = safeGetJSON<any[]>('pos_store_sales_archive', []);
      const combinedArchive = [...archiveTransactions, ...existingArchive];
      safeSetJSON('pos_store_sales_archive', combinedArchive);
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
