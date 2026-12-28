/**
 * Offline Sync and Network Status Utility
 * Manages connectivity detection, offline action queuing, and automatic cloud sync
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  safeGetJSON,
  safeSetJSON,
  safeSetRawItem,
  stripLargeBase64Media,
  getPendingIDBMigrationValue,
} from './safeStorage';
import { getFromIDB, saveToIDB } from './idbStorage';
import {
  getActiveTenantStoreId,
  getActiveBranchCloudStoreId,
  getMappedStoreIdForUid,
  isClientDemoScope,
  isUnauthenticatedScope,
  OWNER_PRIMARY_STORE_ID,
  CACHED_CLOUD_SESSION_KEY,
} from './tenantScope';
import {
  getStaffPinSession,
  getStaffInviteLockStoreId,
  getPendingStaffInvite,
} from './staffInvite';

export interface PendingSyncItem {
  id: string;
  type:
    | 'sale'
    | 'product'
    | 'customer'
    | 'supplier'
    | 'expense'
    | 'restock'
    | 'user'
    | 'customer_deposit'
    | 'customer_complaint'
    | 'customer_return'
    | 'expense_categories'
    | 'offer'
    | 'stock_count_audit'
    | 'stock_audit_log'
    | 'stock_log'
    | 'bad_stock'
    | 'purchase_order'
    | 'purchase_return'
    | 'cash_transaction'
    | 'bank_account'
    | 'recycle_bin'
    | 'financial_year'
    | 'store_profile'
    | 'store_settings';
  description: string;
  timestamp: string;
  storeId?: string;
  data: any;
}

export interface SyncRetryResult {
  syncedCount: number;
  remainingCount: number;
  skippedCount?: number;
  skippedIds?: string[];
  skippedSummary?: string;
  errorMessage?: string;
}

const STORAGE_KEY = 'retail_pos_pending_sync_queue';
const RESILIENT_QUEUE_KEY = 'rofani_resilient_pending_syncs_v1';
const SYNC_EVENT = 'retail_pos_sync_queue_changed';
const SIMULATED_OFFLINE_KEY = 'retail_pos_simulated_offline';
const NETWORK_STATUS_EVENT = 'retail_pos_network_status_changed';
const AGGRESSIVE_AUTO_SYNC_KEY = 'retail_pos_aggressive_auto_sync';
const AGGRESSIVE_SYNC_EVENT = 'retail_pos_aggressive_auto_sync_changed';
const SYNC_BACKOFF_STORAGE_KEY = 'rofani_sync_backoff_state_v1';
const SYNC_BACKOFF_EVENT = 'rofani_sync_backoff_changed';
export const MAX_AUTO_SYNC_FAILURES = 3;
export const MANUAL_RETRY_COOLDOWN_MS = 10000;
export const SINGLE_ITEM_AUTO_SYNC_DEBOUNCE_MS = 3500;
export const QUEUE_ITEM_ENQUEUED_EVENT = 'rofani_queue_item_enqueued';
export const SYNC_FAILURES_EVENT = 'rofani_sync_failures_changed';
/**
 * Legacy bulk auto-sync remains disabled so bulk queues/keystrokes/catalogs never rewrite Firestore.
 * Single online item saves/edits and sales use the debounced quiet auto-sync listener instead.
 */
export const MANUAL_SYNC_ONLY = true;

const _failedSyncItemIds = new Set<string>();

function emitSyncFailuresChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SYNC_FAILURES_EVENT, {
        detail: { failedIds: Array.from(_failedSyncItemIds) },
      })
    );
  }
}

export function getFailedSyncItemIds(): string[] {
  return Array.from(_failedSyncItemIds);
}

export function hasSyncItemFailed(id: string): boolean {
  return _failedSyncItemIds.has(id);
}

export function markSyncItemsFailed(ids: string[]): void {
  let changed = false;
  for (const id of ids) {
    if (id && !_failedSyncItemIds.has(id)) {
      _failedSyncItemIds.add(id);
      changed = true;
    }
  }
  if (changed) emitSyncFailuresChanged();
}

export function clearSyncItemFailures(ids: string[]): void {
  let changed = false;
  for (const id of ids) {
    if (id && _failedSyncItemIds.delete(id)) {
      changed = true;
    }
  }
  if (changed) emitSyncFailuresChanged();
}

export function clearAllSyncItemFailures(): void {
  if (_failedSyncItemIds.size > 0) {
    _failedSyncItemIds.clear();
    emitSyncFailuresChanged();
  }
}

export function subscribeToSyncFailures(callback: (failedIds: string[]) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<{ failedIds?: string[] }>)?.detail;
    callback(Array.isArray(detail?.failedIds) ? detail.failedIds : getFailedSyncItemIds());
  };
  window.addEventListener(SYNC_FAILURES_EVENT, handler);
  return () => {
    window.removeEventListener(SYNC_FAILURES_EVENT, handler);
  };
}

export function buildDeterministicSyncId(
  type: PendingSyncItem['type'],
  storeId?: string,
  recordId?: string
): string {
  const cleanStore = (storeId || 'default').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanRec = (recordId || '').trim().replace(/[^a-zA-Z0-9_.:-]/g, '_');
  if (cleanRec) {
    return `sync:${cleanStore}:${type}:${cleanRec}`;
  }
  return `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface SyncBackoffState {
  consecutiveFailures: number;
  nextRetryAt: number;
  autoPaused: boolean;
  pauseReason?: 'quota' | 'network' | 'max_retries';
  lastError?: string;
  lastFailedAt?: number;
}

const DEFAULT_SYNC_BACKOFF_STATE: SyncBackoffState = {
  consecutiveFailures: 0,
  nextRetryAt: 0,
  autoPaused: false,
};

let _simulatedOffline: boolean = false;

export function getSyncBackoffState(): SyncBackoffState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_SYNC_BACKOFF_STATE };
  }
  try {
    const raw = window.localStorage.getItem(SYNC_BACKOFF_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SYNC_BACKOFF_STATE };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SYNC_BACKOFF_STATE };
    return {
      consecutiveFailures: Number(parsed.consecutiveFailures) || 0,
      nextRetryAt: Number(parsed.nextRetryAt) || 0,
      autoPaused: Boolean(parsed.autoPaused),
      pauseReason: parsed.pauseReason,
      lastError: typeof parsed.lastError === 'string' ? parsed.lastError : undefined,
      lastFailedAt: Number(parsed.lastFailedAt) || undefined,
    };
  } catch {
    return { ...DEFAULT_SYNC_BACKOFF_STATE };
  }
}

function saveSyncBackoffState(next: SyncBackoffState): SyncBackoffState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      safeSetRawItem(SYNC_BACKOFF_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SYNC_BACKOFF_EVENT, { detail: next }));
  }
  return next;
}

export function recordAutoSyncFailure(
  reason: 'quota' | 'network' | 'other',
  errorMessage?: string
): SyncBackoffState {
  const prev = getSyncBackoffState();
  const consecutiveFailures = prev.consecutiveFailures + 1;
  const now = Date.now();

  if (reason === 'quota') {
    return saveSyncBackoffState({
      consecutiveFailures,
      nextRetryAt: 0,
      autoPaused: true,
      pauseReason: 'quota',
      lastError: errorMessage || 'Cloud Firestore daily free quota reached.',
      lastFailedAt: now,
    });
  }

  // Never auto-retry failed writes — pause immediately and require manual Retry with cooldown
  const backoffDelayMs = Math.max(MANUAL_RETRY_COOLDOWN_MS, Math.min(30000 * Math.pow(2, consecutiveFailures - 1), 300000));
  const autoPaused = true;

  return saveSyncBackoffState({
    consecutiveFailures,
    nextRetryAt: now + backoffDelayMs,
    autoPaused,
    pauseReason:
      reason === 'network'
        ? 'network'
        : consecutiveFailures >= MAX_AUTO_SYNC_FAILURES
        ? 'max_retries'
        : 'network',
    lastError: errorMessage,
    lastFailedAt: now,
  });
}

export function resetSyncBackoffState(): SyncBackoffState {
  return saveSyncBackoffState({ ...DEFAULT_SYNC_BACKOFF_STATE });
}

export function canAttemptAutoSync(_options?: {
  isReconnect?: boolean;
}): { allowed: boolean; waitMs: number; state: SyncBackoffState } {
  const state = getSyncBackoffState();
  if (state.pauseReason === 'quota' || state.autoPaused) {
    return { allowed: false, waitMs: 0, state };
  }
  if (state.consecutiveFailures >= MAX_AUTO_SYNC_FAILURES) {
    return { allowed: false, waitMs: 0, state };
  }
  const now = Date.now();
  if (state.nextRetryAt > now) {
    return { allowed: false, waitMs: state.nextRetryAt - now, state };
  }
  return { allowed: true, waitMs: 0, state };
}

export function subscribeToSyncBackoff(
  callback: (state: SyncBackoffState) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<SyncBackoffState>)?.detail;
    callback(detail || getSyncBackoffState());
  };
  window.addEventListener(SYNC_BACKOFF_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(SYNC_BACKOFF_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

function resolveCurrentStoreAliases(): Set<string> {
  const aliases = new Set<string>();
  const addAlias = (val?: string | null) => {
    const clean = (val || '').trim();
    if (clean && !isUnauthenticatedScope(clean)) {
      aliases.add(clean);
    }
  };

  addAlias(getActiveTenantStoreId());
  addAlias(getActiveBranchCloudStoreId());
  addAlias(getStaffPinSession()?.storeId);
  addAlias(getStaffInviteLockStoreId());
  addAlias(getPendingStaffInvite()?.storeId);

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const rawSession = window.localStorage.getItem(CACHED_CLOUD_SESSION_KEY);
      if (rawSession) {
        const parsed = JSON.parse(rawSession);
        if (parsed?.uid) {
          addAlias(String(parsed.uid));
          addAlias(getMappedStoreIdForUid(String(parsed.uid)));
          if (parsed.isOwner) {
            addAlias(OWNER_PRIMARY_STORE_ID);
          }
        }
      }
    }
  } catch {}

  return aliases;
}

function getDefaultQueueStoreId(): string | undefined {
  const active = getActiveTenantStoreId();
  if (isClientDemoScope(active)) return active;
  const branch = getActiveBranchCloudStoreId();
  if (branch && !isUnauthenticatedScope(branch)) return branch;
  const pinStore = getStaffPinSession()?.storeId;
  if (pinStore && !isUnauthenticatedScope(pinStore)) return pinStore;
  const lockStore = getStaffInviteLockStoreId();
  if (lockStore && !isUnauthenticatedScope(lockStore)) return lockStore;
  if (active && !isUnauthenticatedScope(active) && active !== OWNER_PRIMARY_STORE_ID) return active;

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const rawSession = window.localStorage.getItem(CACHED_CLOUD_SESSION_KEY);
      if (rawSession) {
        const parsed = JSON.parse(rawSession);
        if (parsed?.uid) {
          return parsed.isOwner
            ? String(parsed.uid)
            : getMappedStoreIdForUid(String(parsed.uid)) || String(parsed.uid);
        }
      }
    }
  } catch {}

  return active && !isUnauthenticatedScope(active) ? active : undefined;
}

let _resilientQueueMemoryCache: PendingSyncItem[] | null = null;
let _resilientQueueHydrationStarted = false;

function ensureResilientQueueHydratedFromIDB(): void {
  if (_resilientQueueHydrationStarted || typeof window === 'undefined') return;
  _resilientQueueHydrationStarted = true;
  getFromIDB(RESILIENT_QUEUE_KEY)
    .then((idbItems) => {
      if (!Array.isArray(idbItems) || _resilientQueueMemoryCache !== null) return;
      _resilientQueueMemoryCache = idbItems as PendingSyncItem[];
      window.dispatchEvent(
        new CustomEvent(SYNC_EVENT, { detail: { count: getPendingSyncQueue().length } })
      );
    })
    .catch(() => {});
}

function readResilientPendingQueueRaw(): PendingSyncItem[] {
  if (_resilientQueueMemoryCache !== null) {
    return _resilientQueueMemoryCache;
  }
  ensureResilientQueueHydratedFromIDB();
  const staged = getPendingIDBMigrationValue(RESILIENT_QUEUE_KEY);
  if (Array.isArray(staged)) {
    _resilientQueueMemoryCache = staged as PendingSyncItem[];
    return _resilientQueueMemoryCache;
  }
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(RESILIENT_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      _resilientQueueMemoryCache = parsed as PendingSyncItem[];
      return _resilientQueueMemoryCache;
    }
    return [];
  } catch {
    return [];
  }
}

function writeResilientPendingQueueRaw(items: PendingSyncItem[]): void {
  const capped = items.slice(0, 1000);
  _resilientQueueMemoryCache = capped;
  // Always persist the full pending queue (including any queued image payloads) to IndexedDB
  saveToIDB(RESILIENT_QUEUE_KEY, capped).catch(() => {});
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    // Keep compressed (<80KB) product photos intact in the mirror while still stripping giant multi-MB payloads
    const lean = stripLargeBase64Media(capped, 80000);
    safeSetRawItem(RESILIENT_QUEUE_KEY, JSON.stringify(lean));
  } catch {}
}

function doesItemBelongToStoreAliases(item: PendingSyncItem, aliases: Set<string>): boolean {
  if (aliases.size === 0) return false;
  const itemStoreId = String(item.storeId || item.data?.storeId || '').trim();
  if (!itemStoreId) return true;
  if (aliases.has(itemStoreId)) return true;
  if (itemStoreId === OWNER_PRIMARY_STORE_ID && aliases.has(OWNER_PRIMARY_STORE_ID)) return true;
  return false;
}

/**
 * Check if the app is currently online (factoring in real browser connectivity and optional simulation)
 */
export function getIsOnline(): boolean {
  if (_simulatedOffline) return false;
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

/**
 * Check whether offline simulation mode is active
 */
export function getIsSimulatedOffline(): boolean {
  return _simulatedOffline;
}

/**
 * Toggle or set simulated offline mode (useful for testing offline UX without disabling device network)
 */
export function setSimulatedOffline(offline: boolean): void {
  _simulatedOffline = offline;
  try {
    if (typeof localStorage !== 'undefined') {
      safeSetRawItem(SIMULATED_OFFLINE_KEY, offline ? 'true' : 'false');
    }
  } catch {
    // Ignore storage issues
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NETWORK_STATUS_EVENT, { detail: { isOnline: !offline } }));
    window.dispatchEvent(new Event(offline ? 'offline' : 'online'));
  }
}

/**
 * Get all queued offline actions for the active store (preserving items across PIN & Google auth switches)
 */
export function getPendingSyncQueue(): PendingSyncItem[] {
  const scoped = safeGetJSON<PendingSyncItem[]>(STORAGE_KEY, []);
  const activeScope = getActiveTenantStoreId();
  if (isClientDemoScope(activeScope)) {
    return Array.isArray(scoped) ? scoped : [];
  }

  const aliases = resolveCurrentStoreAliases();
  const resilientAll = readResilientPendingQueueRaw();
  const resilientMatching = resilientAll.filter((item) => doesItemBelongToStoreAliases(item, aliases));

  const mergedById = new Map<string, PendingSyncItem>();
  (Array.isArray(scoped) ? scoped : []).forEach((item) => {
    if (item && item.id) mergedById.set(item.id, item);
  });
  resilientMatching.forEach((item) => {
    if (item && item.id && !mergedById.has(item.id)) {
      mergedById.set(item.id, item);
    }
  });

  return Array.from(mergedById.values());
}

/**
 * Get current count of queued actions
 */
export function getPendingSyncCount(): number {
  return getPendingSyncQueue().length;
}

/**
 * Add an action performed while offline (or when cloud write stalled) to the sync queue.
 * Deduplicates older queued entries for the same (type, data.id) so the newest state always wins.
 */
export function addPendingSyncItem(
  item: Omit<PendingSyncItem, 'id' | 'timestamp'>,
  options?: { skipAutoSync?: boolean }
): PendingSyncItem {
  const targetStoreId = item.storeId || item.data?.storeId || getDefaultQueueStoreId();
  const current = getPendingSyncQueue();
  const targetRecordId = item.data?.id ? String(item.data.id) : '';
  const filtered = targetRecordId
    ? current.filter((existing) => !(existing.type === item.type && String(existing.data?.id || '') === targetRecordId))
    : current;

  const newItem: PendingSyncItem = {
    ...item,
    ...(targetStoreId ? { storeId: targetStoreId } : {}),
    id: buildDeterministicSyncId(item.type, targetStoreId, targetRecordId),
    timestamp: new Date().toISOString(),
  };

  const updated = [newItem, ...filtered];
  safeSetJSON(STORAGE_KEY, updated);

  if (!isClientDemoScope(getActiveTenantStoreId())) {
    const aliases = resolveCurrentStoreAliases();
    if (targetStoreId) aliases.add(targetStoreId);
    const existingResilient = readResilientPendingQueueRaw();
    const otherStores = existingResilient.filter((existing) => {
      if (!doesItemBelongToStoreAliases(existing, aliases)) return true;
      if (targetRecordId && existing.type === item.type && String(existing.data?.id || '') === targetRecordId) {
        return false;
      }
      return existing.id !== newItem.id;
    });
    writeResilientPendingQueueRaw([newItem, ...otherStores]);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SYNC_EVENT, { detail: { count: updated.length } })
    );
    if (!options?.skipAutoSync) {
      window.dispatchEvent(
        new CustomEvent(QUEUE_ITEM_ENQUEUED_EVENT, { detail: { item: newItem } })
      );
    }
  }

  return newItem;
}

/**
 * Remove a successfully synced item (and any duplicate entries for the same type/recordId)
 * immediately from both localStorage and IndexedDB.
 */
export function removePendingSyncItem(id: string): void {
  const current = getPendingSyncQueue();
  const target = current.find((item) => item.id === id);
  const targetRecordId = target?.data?.id ? String(target.data.id) : '';
  const targetType = target?.type;

  const shouldDrop = (item: PendingSyncItem) => {
    if (item.id === id) return true;
    if (targetType && targetRecordId && item.type === targetType && String(item.data?.id || '') === targetRecordId) {
      return true;
    }
    return false;
  };

  const updated = current.filter((item) => !shouldDrop(item));
  safeSetJSON(STORAGE_KEY, updated);

  if (!isClientDemoScope(getActiveTenantStoreId())) {
    const existingResilient = readResilientPendingQueueRaw();
    const nextResilient = existingResilient.filter((item) => !shouldDrop(item));
    // Always flush to IndexedDB so stale synced entries can never re-upload on next reload
    writeResilientPendingQueueRaw(nextResilient);
  }

  if (updated.length === 0) {
    clearAllSyncItemFailures();
  } else {
    clearSyncItemFailures([id]);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SYNC_EVENT, { detail: { count: updated.length } })
    );
  }
}

/**
 * Remove multiple successfully synced items (and duplicate entries for the same type/recordId)
 * in one single localStorage + IndexedDB write after a batched Sync commit.
 */
export function removePendingSyncItemsBatch(ids: string[]): void {
  if (!ids || ids.length === 0) return;
  const idSet = new Set(ids);
  const current = getPendingSyncQueue();
  const targetKeys = new Set<string>();
  for (const item of current) {
    if (idSet.has(item.id) && item.data?.id) {
      targetKeys.add(`${item.type}::${String(item.data.id)}`);
    }
  }

  const shouldDrop = (item: PendingSyncItem) => {
    if (idSet.has(item.id)) return true;
    const recId = item.data?.id ? String(item.data.id) : '';
    if (recId && targetKeys.has(`${item.type}::${recId}`)) return true;
    return false;
  };

  const updated = current.filter((item) => !shouldDrop(item));
  safeSetJSON(STORAGE_KEY, updated);

  if (!isClientDemoScope(getActiveTenantStoreId())) {
    const existingResilient = readResilientPendingQueueRaw();
    const nextResilient = existingResilient.filter((item) => !shouldDrop(item));
    writeResilientPendingQueueRaw(nextResilient);
  }

  if (updated.length === 0) {
    clearAllSyncItemFailures();
  } else {
    clearSyncItemFailures(ids);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SYNC_EVENT, { detail: { count: updated.length } })
    );
  }
}

/**
 * Clear all pending sync items for the current store
 */
export function clearPendingSyncQueue(): void {
  safeSetJSON(STORAGE_KEY, []);
  if (!isClientDemoScope(getActiveTenantStoreId())) {
    const aliases = resolveCurrentStoreAliases();
    const existingResilient = readResilientPendingQueueRaw();
    writeResilientPendingQueueRaw(
      existingResilient.filter((item) => !doesItemBelongToStoreAliases(item, aliases))
    );
  }
  clearAllSyncItemFailures();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { count: 0 } }));
  }
}

/**
 * Add multiple pending sync items in a single batched write & event dispatch,
 * deduplicating older entries for the same (type, data.id) using deterministic IDs.
 */
export function addPendingSyncItemsBatch(
  items: Array<Omit<PendingSyncItem, 'id' | 'timestamp'>>
): void {
  if (!items || items.length === 0) return;
  const fallbackStoreId = getDefaultQueueStoreId();
  const current = getPendingSyncQueue();
  const incomingKeys = new Set<string>();
  const nowIso = new Date().toISOString();

  const dedupedNewMap = new Map<string, PendingSyncItem>();
  items.forEach((item) => {
    const targetRecordId = item.data?.id ? String(item.data.id) : '';
    const targetStoreId = item.storeId || item.data?.storeId || fallbackStoreId;
    const detId = buildDeterministicSyncId(item.type, targetStoreId, targetRecordId);
    if (targetRecordId) {
      incomingKeys.add(`${item.type}::${targetRecordId}`);
    }
    dedupedNewMap.set(detId, {
      ...item,
      ...(targetStoreId ? { storeId: targetStoreId } : {}),
      id: detId,
      timestamp: nowIso,
    });
  });
  const newEntries: PendingSyncItem[] = Array.from(dedupedNewMap.values());

  const filtered =
    incomingKeys.size > 0
      ? current.filter((existing) => {
          const recId = existing.data?.id ? String(existing.data.id) : '';
          return !(recId && incomingKeys.has(`${existing.type}::${recId}`));
        })
      : current;

  const updated = [...newEntries, ...filtered];
  safeSetJSON(STORAGE_KEY, updated);

  if (!isClientDemoScope(getActiveTenantStoreId())) {
    const aliases = resolveCurrentStoreAliases();
    if (fallbackStoreId) aliases.add(fallbackStoreId);
    const existingResilient = readResilientPendingQueueRaw();
    const keptResilient = existingResilient.filter((existing) => {
      if (!doesItemBelongToStoreAliases(existing, aliases)) return true;
      const recId = existing.data?.id ? String(existing.data.id) : '';
      return !(recId && incomingKeys.has(`${existing.type}::${recId}`));
    });
    writeResilientPendingQueueRaw([...newEntries, ...keptResilient]);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SYNC_EVENT, { detail: { count: updated.length } })
    );
  }
}

/**
 * Clear multiple pending sync items by (type, recordId) in a single batched write & event dispatch.
 */
export function clearPendingSyncItemsBatch(
  targets: Array<{ type: PendingSyncItem['type']; recordId: string }>
): void {
  if (!targets || targets.length === 0) return;
  const current = getPendingSyncQueue();

  const targetKeys = new Set(
    targets
      .filter((t) => Boolean(t.recordId))
      .map((t) => `${t.type}::${String(t.recordId)}`)
  );
  if (targetKeys.size === 0) return;

  const updated = current.filter((item) => {
    const recId = item.data?.id ? String(item.data.id) : '';
    return !(recId && targetKeys.has(`${item.type}::${recId}`));
  });

  safeSetJSON(STORAGE_KEY, updated);

  if (!isClientDemoScope(getActiveTenantStoreId())) {
    const aliases = resolveCurrentStoreAliases();
    const existingResilient = readResilientPendingQueueRaw();
    const nextResilient = existingResilient.filter((item) => {
      if (!doesItemBelongToStoreAliases(item, aliases)) return true;
      const recId = item.data?.id ? String(item.data.id) : '';
      return !(recId && targetKeys.has(`${item.type}::${recId}`));
    });
    if (nextResilient.length !== existingResilient.length) {
      writeResilientPendingQueueRaw(nextResilient);
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SYNC_EVENT, { detail: { count: updated.length } })
    );
  }
}

/**
 * Subscribe to sync queue changes across components
 */
export function subscribeToSyncQueue(callback: (count: number) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handler = (e: any) => {
    callback(e.detail?.count ?? getPendingSyncCount());
  };

  window.addEventListener(SYNC_EVENT, handler);
  return () => {
    window.removeEventListener(SYNC_EVENT, handler);
  };
}

/**
 * Custom React Hook for live, reactive network status and offline queue
 */
export function useNetworkStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(() => getIsOnline());
  const [pendingCount, setPendingCount] = useState<number>(() => getPendingSyncCount());
  const [queuedItems, setQueuedItems] = useState<PendingSyncItem[]>(() => getPendingSyncQueue());
  const [isSimulated, setIsSimulated] = useState<boolean>(() => getIsSimulatedOffline());
  const [syncBackoff, setSyncBackoff] = useState<SyncBackoffState>(() => getSyncBackoffState());
  const [failedItemIds, setFailedItemIds] = useState<string[]>(() => getFailedSyncItemIds());

  useEffect(() => {
    const handleStatusChange = () => {
      setIsOnline(getIsOnline());
      setIsSimulated(getIsSimulatedOffline());
    };

    window.addEventListener('online', handleStatusChange);
    window.addEventListener('offline', handleStatusChange);
    window.addEventListener(NETWORK_STATUS_EVENT, handleStatusChange);

    const unsubscribeQueue = subscribeToSyncQueue((count) => {
      setPendingCount(count);
      setQueuedItems(getPendingSyncQueue());
    });
    const unsubscribeBackoff = subscribeToSyncBackoff((nextState) => {
      setSyncBackoff(nextState);
    });
    const unsubscribeFailures = subscribeToSyncFailures((ids) => {
      setFailedItemIds(ids);
    });

    return () => {
      window.removeEventListener('online', handleStatusChange);
      window.removeEventListener('offline', handleStatusChange);
      window.removeEventListener(NETWORK_STATUS_EVENT, handleStatusChange);
      unsubscribeQueue();
      unsubscribeBackoff();
      unsubscribeFailures();
    };
  }, []);

  const toggleSimulatedOffline = useCallback(() => {
    const nextVal = !getIsSimulatedOffline();
    setSimulatedOffline(nextVal);
    setIsSimulated(nextVal);
    setIsOnline(!nextVal && (typeof navigator !== 'undefined' ? navigator.onLine : true));
  }, []);

  const checkConnection = useCallback(async (): Promise<boolean> => {
    if (getIsSimulatedOffline()) {
      return false;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false);
      return false;
    }
    try {
      await fetch('/?ping=' + Date.now(), { method: 'HEAD', cache: 'no-store' });
      setIsOnline(true);
      return true;
    } catch {
      const online = typeof navigator !== 'undefined' ? navigator.onLine : false;
      setIsOnline(online);
      return online;
    }
  }, []);

  return {
    isOnline,
    pendingCount,
    queuedItems,
    isSimulated,
    syncBackoff,
    failedItemIds,
    hasSyncFailure: failedItemIds.length > 0,
    toggleSimulatedOffline,
    checkConnection,
  };
}

/**
 * Read whether Aggressive Auto-Sync on reconnect/detection is enabled.
 * Defaults to false so the offline queue syncs only once when the user taps Sync.
 */
export function getAggressiveAutoSync(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const raw = localStorage.getItem(AGGRESSIVE_AUTO_SYNC_KEY);
    if (raw === null) return false;
    return raw === 'true';
  } catch {
    return false;
  }
}

/**
 * Persist Aggressive Auto-Sync setting and notify all listeners
 */
export function setAggressiveAutoSync(enabled: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      safeSetRawItem(AGGRESSIVE_AUTO_SYNC_KEY, enabled ? 'true' : 'false');
    }
  } catch {
    // Ignore storage issues
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AGGRESSIVE_SYNC_EVENT, { detail: { enabled } }));
  }
}

/**
 * Reactive hook for reading and toggling Aggressive Auto-Sync setting
 */
export function useAggressiveAutoSync(): [boolean, (enabled: boolean) => void] {
  const [enabled, setEnabledState] = useState<boolean>(() => getAggressiveAutoSync());

  useEffect(() => {
    const handler = (e: any) => {
      if (typeof e?.detail?.enabled === 'boolean') {
        setEnabledState(e.detail.enabled);
      } else {
        setEnabledState(getAggressiveAutoSync());
      }
    };
    window.addEventListener(AGGRESSIVE_SYNC_EVENT, handler);
    window.addEventListener('storage', handler);
    return () => {
      window.removeEventListener(AGGRESSIVE_SYNC_EVENT, handler);
      window.removeEventListener('storage', handler);
    };
  }, []);

  const updateSetting = useCallback((nextVal: boolean) => {
    setAggressiveAutoSync(nextVal);
    setEnabledState(nextVal);
  }, []);

  return [enabled, updateSetting];
}

export interface SyncHistoryEntry {
  id: string;
  timestamp: string;
  operation: 'queue_flush' | 'full_upload' | 'cloud_pull' | 'realtime_sale';
  status: 'success' | 'partial' | 'failed';
  syncedCount: number;
  failedCount: number;
  summary: string;
  errorDetails?: string;
}

const SYNC_HISTORY_KEY = 'retail_pos_cloud_sync_history';
const SYNC_HISTORY_EVENT = 'retail_pos_cloud_sync_history_changed';
const MAX_SYNC_HISTORY_ENTRIES = 60;

export function getSyncHistory(): SyncHistoryEntry[] {
  return safeGetJSON<SyncHistoryEntry[]>(SYNC_HISTORY_KEY, []);
}

export function addSyncHistoryEntry(
  entry: Omit<SyncHistoryEntry, 'id' | 'timestamp'>
): SyncHistoryEntry {
  const newEntry: SyncHistoryEntry = {
    ...entry,
    id: `synclog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
  };

  const current = getSyncHistory();
  const updated = [newEntry, ...current].slice(0, MAX_SYNC_HISTORY_ENTRIES);
  safeSetJSON(SYNC_HISTORY_KEY, updated);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SYNC_HISTORY_EVENT, { detail: updated }));
  }

  return newEntry;
}

export function clearSyncHistory(): void {
  safeSetJSON(SYNC_HISTORY_KEY, []);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SYNC_HISTORY_EVENT, { detail: [] }));
  }
}

export function useSyncHistory(): {
  history: SyncHistoryEntry[];
  clearHistory: () => void;
} {
  const [history, setHistory] = useState<SyncHistoryEntry[]>(() => getSyncHistory());

  useEffect(() => {
    const refresh = () => setHistory(getSyncHistory());
    window.addEventListener(SYNC_HISTORY_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(SYNC_HISTORY_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const clearHistory = useCallback(() => {
    clearSyncHistory();
    setHistory([]);
  }, []);

  return { history, clearHistory };
}
