// Multi-tenant local storage & IndexedDB scope helper
// Isolates every tenant store and demo sandbox strictly under:
//   rofani_${mode}_${storeId}_${baseKey}
// where mode is 'demo' for demo-sandbox* or 'live' for real stores.
import { getAllKeysFromIDB, removeFromIDB } from './idbStorage';

export const OWNER_PRIMARY_STORE_ID = 'rofani-pos';
export const CLIENT_DEMO_STORE_ID = 'demo-sandbox';
export const UNAUTHENTICATED_SCOPE_ID = '__unauthenticated__';
export const ACTIVE_SCOPE_STORAGE_KEY = 'rofani_saas_active_store_scope';
export const ACTIVE_BRANCH_CLOUD_STORE_KEY = 'rofani_saas_active_branch_cloud_store_id';
export const VERIFIED_OWNER_CACHE_KEY = 'rofani_pos_verified_owner_email';
export const CLIENT_DEMO_MODE_KEY = 'rofani_client_demo_active';
export const UID_PRIMARY_STORE_PREFIX = 'rofani_uid_primary_store_';
export const CACHED_CLOUD_SESSION_KEY = 'rofani_pos_cached_cloud_session';
export const GOOGLE_REDIRECT_PENDING_KEY = 'rofani_google_redirect_pending';
export const OFFLINE_OWNER_CACHE_AVAILABLE_KEY = 'rofani_offline_owner_cache_available';

const GLOBAL_UI_KEYS = new Set<string>([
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
  GOOGLE_REDIRECT_PENDING_KEY,
  OFFLINE_OWNER_CACHE_AVAILABLE_KEY,
]);

const STALE_AUTH_FLAG_KEYS = [
  'signedOut',
  'loggedOut',
  'logged_out',
  'signed_out',
  'demoMode',
  'activeStoreId',
  'rofani_signed_out',
  'rofani_logged_out',
  'rofani_auth_state',
  'rofani_pos_store_profile',
  ACTIVE_SCOPE_STORAGE_KEY,
  ACTIVE_BRANCH_CLOUD_STORE_KEY,
  VERIFIED_OWNER_CACHE_KEY,
  CLIENT_DEMO_MODE_KEY,
  CACHED_CLOUD_SESSION_KEY,
  GOOGLE_REDIRECT_PENDING_KEY,
];

/**
 * Clears all sign-out, demo, active-store, and cached auth-status flags from
 * localStorage, sessionStorage, and IndexedDB auth keys (never touches offline queues,
 * dark mode, or store products/sales data).
 */
export async function clearAllCachedAuthFlags(options?: { keepRedirectPending?: boolean }): Promise<void> {
  const keysToClear = options?.keepRedirectPending
    ? STALE_AUTH_FLAG_KEYS.filter((k) => k !== GOOGLE_REDIRECT_PENDING_KEY)
    : STALE_AUTH_FLAG_KEYS;

  _activeTenantStoreId = UNAUTHENTICATED_SCOPE_ID;
  _activeBranchCloudStoreId = null;

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      for (const k of keysToClear) {
        window.localStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore storage removal errors
  }

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      for (const k of keysToClear) {
        window.sessionStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore sessionStorage removal errors
  }

  try {
    await Promise.allSettled(
      keysToClear.map((k) => removeFromIDB(k).catch(() => false))
    );
  } catch {
    // Ignore IDB removal errors
  }
}

/**
 * Clears only stale sign-out / demo override flags after a fresh Google sign-in succeeds,
 * keeping the newly signed-in user's store scope intact.
 */
export function clearStaleSignOutAndDemoFlags(): void {
  const overrideKeys = [
    'signedOut',
    'loggedOut',
    'logged_out',
    'signed_out',
    'demoMode',
    'rofani_signed_out',
    'rofani_logged_out',
    'rofani_auth_state',
    CLIENT_DEMO_MODE_KEY,
    GOOGLE_REDIRECT_PENDING_KEY,
  ];
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      for (const k of overrideKeys) window.localStorage.removeItem(k);
    }
  } catch {}
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      for (const k of overrideKeys) window.sessionStorage.removeItem(k);
    }
  } catch {}
  try {
    overrideKeys.forEach((k) => {
      removeFromIDB(k).catch(() => {});
    });
  } catch {}
}

export function isClientDemoScope(storeId?: string | null): boolean {
  const id = (storeId !== undefined ? storeId : getActiveTenantStoreId() || '').trim();
  return id === CLIENT_DEMO_STORE_ID || id.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`);
}

export function isUnauthenticatedScope(storeId?: string | null): boolean {
  const id = (storeId !== undefined ? storeId : getActiveTenantStoreId() || '').trim();
  return !id || id === UNAUTHENTICATED_SCOPE_ID || id === 'default';
}

export function getStorageModePrefix(storeId?: string | null): 'demo' | 'live' {
  return isClientDemoScope(storeId) ? 'demo' : 'live';
}

export function getTenantStoragePrefix(storeId?: string | null): string {
  const sid = storeId && storeId.trim() ? storeId.trim() : getActiveTenantStoreId();
  const mode = getStorageModePrefix(sid);
  return `rofani_${mode}_${sid}_`;
}

let _activeTenantStoreId: string = (() => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const isDemoActive = window.localStorage.getItem(CLIENT_DEMO_MODE_KEY) === '1';
      const savedScope = (window.localStorage.getItem(ACTIVE_SCOPE_STORAGE_KEY) || '').trim();
      if (isDemoActive) {
        return savedScope && (savedScope === CLIENT_DEMO_STORE_ID || savedScope.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`))
          ? savedScope
          : CLIENT_DEMO_STORE_ID;
      }
      if (!savedScope || savedScope === UNAUTHENTICATED_SCOPE_ID || savedScope === 'default') {
        return UNAUTHENTICATED_SCOPE_ID;
      }
      // Never auto-boot into OWNER_PRIMARY_STORE_ID unless this browser was verified as the Super Admin owner
      if (savedScope === OWNER_PRIMARY_STORE_ID) {
        const isVerifiedOwner = window.localStorage.getItem(VERIFIED_OWNER_CACHE_KEY) === '1';
        return isVerifiedOwner ? OWNER_PRIMARY_STORE_ID : UNAUTHENTICATED_SCOPE_ID;
      }
      return savedScope;
    }
  } catch {
    // Ignore storage read failures
  }
  return UNAUTHENTICATED_SCOPE_ID;
})();

let _activeBranchCloudStoreId: string | null = (() => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const val = window.localStorage.getItem(ACTIVE_BRANCH_CLOUD_STORE_KEY);
      return val && val.trim() ? val.trim() : null;
    }
  } catch {
    // Ignore storage read failures
  }
  return null;
})();

export function getActiveTenantStoreId(): string {
  return _activeTenantStoreId || UNAUTHENTICATED_SCOPE_ID;
}

export function setActiveTenantStoreId(storeId: string | null | undefined): string {
  const raw = storeId && storeId.trim() ? storeId.trim() : '';
  const next = !raw || raw === 'default' ? UNAUTHENTICATED_SCOPE_ID : raw;
  _activeTenantStoreId = next;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (next === UNAUTHENTICATED_SCOPE_ID) {
        window.localStorage.removeItem(ACTIVE_SCOPE_STORAGE_KEY);
      } else {
        window.localStorage.setItem(ACTIVE_SCOPE_STORAGE_KEY, next);
      }
    }
  } catch {
    // Ignore storage write failures
  }
  return next;
}

export function getActiveBranchCloudStoreId(): string | null {
  return _activeBranchCloudStoreId && _activeBranchCloudStoreId.trim()
    ? _activeBranchCloudStoreId.trim()
    : null;
}

export function setActiveBranchCloudStoreId(branchStoreId: string | null | undefined): string | null {
  const next = branchStoreId && branchStoreId.trim() ? branchStoreId.trim() : null;
  _activeBranchCloudStoreId = next;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (next) {
        window.localStorage.setItem(ACTIVE_BRANCH_CLOUD_STORE_KEY, next);
      } else {
        window.localStorage.removeItem(ACTIVE_BRANCH_CLOUD_STORE_KEY);
      }
    }
  } catch {
    // Ignore storage write failures
  }
  return next;
}

export function getMappedStoreIdForUid(uid?: string | null): string | null {
  const cleanUid = (uid || '').trim();
  if (!cleanUid) return null;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const val = (window.localStorage.getItem(`${UID_PRIMARY_STORE_PREFIX}${cleanUid}`) || '').trim();
    if (!val || val === UNAUTHENTICATED_SCOPE_ID || val === 'default' || val === CLIENT_DEMO_STORE_ID) {
      return null;
    }
    return val;
  } catch {
    return null;
  }
}

export function setMappedStoreIdForUid(uid: string | null | undefined, storeId: string | null | undefined): void {
  const cleanUid = (uid || '').trim();
  if (!cleanUid) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const cleanStore = (storeId || '').trim();
    if (
      !cleanStore ||
      cleanStore === UNAUTHENTICATED_SCOPE_ID ||
      cleanStore === 'default' ||
      isClientDemoScope(cleanStore)
    ) {
      window.localStorage.removeItem(`${UID_PRIMARY_STORE_PREFIX}${cleanUid}`);
      return;
    }
    window.localStorage.setItem(`${UID_PRIMARY_STORE_PREFIX}${cleanUid}`, cleanStore);
  } catch {
    // Ignore storage write failures
  }
}

export function resolveTenantStorageKey(baseKey: string, explicitStoreId?: string | null): string {
  if (!baseKey) return baseKey;
  if (GLOBAL_UI_KEYS.has(baseKey)) return baseKey;
  if (
    baseKey.startsWith('rofani_live_') ||
    baseKey.startsWith('rofani_demo_') ||
    baseKey.startsWith('tenant__')
  ) {
    return baseKey;
  }

  const storeId =
    explicitStoreId && explicitStoreId.trim()
      ? explicitStoreId.trim()
      : getActiveTenantStoreId();

  const normalizedStoreId =
    !storeId || storeId === 'default' ? UNAUTHENTICATED_SCOPE_ID : storeId;
  const mode = getStorageModePrefix(normalizedStoreId);
  return `rofani_${mode}_${normalizedStoreId}_${baseKey}`;
}

export function resolveLegacyTenantStorageKey(baseKey: string, explicitStoreId?: string | null): string | null {
  if (!baseKey || GLOBAL_UI_KEYS.has(baseKey)) return null;
  const storeId =
    explicitStoreId && explicitStoreId.trim()
      ? explicitStoreId.trim()
      : getActiveTenantStoreId();

  if (!storeId || storeId === UNAUTHENTICATED_SCOPE_ID || storeId === 'default' || isClientDemoScope(storeId)) {
    return null;
  }
  if (storeId === OWNER_PRIMARY_STORE_ID) {
    return baseKey;
  }
  return `tenant__${storeId}__${baseKey}`;
}

export function markScopedStorageReady(storeId?: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const sid =
      storeId && storeId.trim()
        ? storeId.trim()
        : getActiveTenantStoreId();
    if (isUnauthenticatedScope(sid)) return;
    window.localStorage.setItem(resolveTenantStorageKey('scoped_ready', sid), '1');
  } catch {
    // Ignore storage write failures
  }
}

export function isScopedStorageReady(storeId?: string | null): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const sid =
      storeId && storeId.trim()
        ? storeId.trim()
        : getActiveTenantStoreId();
    if (isUnauthenticatedScope(sid)) return false;
    if (window.localStorage.getItem(resolveTenantStorageKey('scoped_ready', sid)) === '1') {
      return true;
    }
    if (window.localStorage.getItem(resolveTenantStorageKey('rofani_pos_store_has_data', sid)) === 'true') {
      return true;
    }
    if (window.localStorage.getItem(resolveTenantStorageKey('retail_pos_products', sid)) !== null) {
      return true;
    }
    if (window.localStorage.getItem(resolveTenantStorageKey('retail_pos_transactions', sid)) !== null) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function setLocalMutationRevision(storeId?: string | null, timestampMs?: number): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const sid =
      storeId && storeId.trim()
        ? storeId.trim()
        : getActiveTenantStoreId();
    if (isUnauthenticatedScope(sid)) return;
    const revKey = resolveTenantStorageKey('last_local_mutation_at', sid);
    const nextTs = Number.isFinite(timestampMs) && (timestampMs || 0) > 0 ? Number(timestampMs) : Date.now();
    const prevTs = Number(window.localStorage.getItem(revKey) || 0);
    if (nextTs >= prevTs) {
      window.localStorage.setItem(revKey, String(nextTs));
    }
  } catch {
    // Ignore storage write failures
  }
}

export function getLocalMutationRevision(storeId?: string | null): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const sid =
      storeId && storeId.trim()
        ? storeId.trim()
        : getActiveTenantStoreId();
    if (isUnauthenticatedScope(sid)) return 0;
    const raw = window.localStorage.getItem(resolveTenantStorageKey('last_local_mutation_at', sid));
    const parsed = Number(raw || 0);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

/**
 * Reads a tenant-scoped key from localStorage, falling back ONLY to that specific tenant's
 * legacy pre-migration key when scoped storage has not yet been initialized (never reading old
 * unprefixed Nov/pre-migration keys once scoped storage is active).
 */
export function readTenantStorageRaw(baseKey: string, explicitStoreId?: string | null): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  const storeId =
    explicitStoreId && explicitStoreId.trim()
      ? explicitStoreId.trim()
      : getActiveTenantStoreId();

  if (!GLOBAL_UI_KEYS.has(baseKey) && isUnauthenticatedScope(storeId)) {
    return null;
  }

  const primaryKey = resolveTenantStorageKey(baseKey, storeId);
  const direct = window.localStorage.getItem(primaryKey);
  if (direct !== null) {
    return direct;
  }

  // Once scoped storage is active for this store, never fall back to old unprefixed/legacy keys
  // (e.g., stale pos_store_sales or quota-evicted keys — let IndexedDB rehydrate the latest scoped copy).
  if (isScopedStorageReady(storeId)) {
    return null;
  }

  const legacyKey = resolveLegacyTenantStorageKey(baseKey, storeId);
  if (legacyKey && legacyKey !== primaryKey) {
    return window.localStorage.getItem(legacyKey);
  }
  return null;
}

export function doesStorageKeyBelongToScope(storageKey: string, scopeId: string): boolean {
  if (!storageKey || !scopeId) return false;
  const mode = getStorageModePrefix(scopeId);
  const newPrefix = `rofani_${mode}_${scopeId}_`;
  const legacyPrefix = `tenant__${scopeId}__`;
  return storageKey.startsWith(newPrefix) || storageKey.startsWith(legacyPrefix);
}

export function clearClientDemoStorage(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const keysToRemove: string[] = [];
      const legacyDemoPrefix = `tenant__${CLIENT_DEMO_STORE_ID}`;
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (
          k &&
          (k.startsWith('rofani_demo_') ||
            k.startsWith(legacyDemoPrefix) ||
            k.includes(`_${CLIENT_DEMO_STORE_ID}`) ||
            k.includes(CLIENT_DEMO_STORE_ID))
        ) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => {
        try {
          window.localStorage.removeItem(k);
        } catch {}
      });
    }
  } catch {
    // Ignore storage cleanup errors
  }

  // Also purge any IndexedDB entries created during Client Demo sessions
  try {
    getAllKeysFromIDB()
      .then((keys) => {
        keys.forEach((k) => {
          if (
            k &&
            (k.startsWith('rofani_demo_') ||
              k.startsWith(`tenant__${CLIENT_DEMO_STORE_ID}`) ||
              k.includes(CLIENT_DEMO_STORE_ID))
          ) {
            removeFromIDB(k).catch(() => {});
          }
        });
      })
      .catch(() => {});
  } catch {
    // Ignore IDB cleanup errors
  }
}

/**
 * Deletes ONLY localStorage and IndexedDB entries belonging to `storeId`.
 * Never touches global UI keys or any other tenant store's data.
 */
export function clearLocalDataForStoreScope(storeId: string): number {
  const cleanStore = (storeId || '').trim();
  if (!cleanStore || cleanStore === UNAUTHENTICATED_SCOPE_ID || cleanStore === 'default') {
    return 0;
  }

  const mode = getStorageModePrefix(cleanStore);
  const storeExactPrefixes = [
    `rofani_${mode}_${cleanStore}_`,
    `tenant__${cleanStore}__`,
    `rofani_shop_controls_${cleanStore}`,
    `rofani_item_settings_${cleanStore}`,
    `rofani_transaction_settings_${cleanStore}`,
    `rofani_shop_features_${cleanStore}`,
    `rofani_general_settings_${cleanStore}`,
    `printAndTaxSettings_${cleanStore}`,
    `rofani_ref_check_ts_${cleanStore}`,
    `rofani_9pm_dismissed_${cleanStore}_`,
    `rofani_cloud_sync_meta_${mode}_${cleanStore}`,
    `rofani_cloud_delta_cursors_${mode}_${cleanStore}`,
    `rofani_cloud_local_cache_${mode}_${cleanStore}`,
    `rofani_cloud_session_fetch_${mode}_${cleanStore}`,
    `rofani_cloud_sync_meta_${cleanStore}`,
    `rofani_cloud_delta_cursors_${cleanStore}`,
    `rofani_cloud_local_cache_${cleanStore}`,
  ];

  const matchesTargetStoreKey = (k: string): boolean => {
    if (!k || GLOBAL_UI_KEYS.has(k)) return false;
    if (doesStorageKeyBelongToScope(k, cleanStore)) return true;
    return storeExactPrefixes.some((prefix) => k === prefix || k.startsWith(prefix));
  };

  let removedCount = 0;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && matchesTargetStoreKey(k)) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => {
        try {
          window.localStorage.removeItem(k);
          removedCount += 1;
        } catch {}
      });
    }
  } catch {
    // Ignore storage cleanup errors
  }

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const sessKeysToRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const k = window.sessionStorage.key(i);
        if (k && matchesTargetStoreKey(k)) {
          sessKeysToRemove.push(k);
        }
      }
      sessKeysToRemove.forEach((k) => {
        try {
          window.sessionStorage.removeItem(k);
        } catch {}
      });
    }
  } catch {
    // Ignore session cleanup errors
  }

  try {
    getAllKeysFromIDB()
      .then((keys) => {
        keys.forEach((k) => {
          if (k && matchesTargetStoreKey(k)) {
            removeFromIDB(k).catch(() => {});
          }
        });
      })
      .catch(() => {});
  } catch {
    // Ignore IDB cleanup errors
  }

  return removedCount;
}

