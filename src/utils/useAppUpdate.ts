import { useCallback, useEffect, useRef, useState } from 'react';
import { APP_BUILD_ID, APP_VERSION, type VersionManifest } from './appVersion';
import { getPendingSyncCount, subscribeToSyncQueue } from './offlineSync';

interface UseAppUpdateOptions {
  /** Synchronous callback executed immediately before reload to flush pending drafts/caches. */
  onBeforeReload?: () => void;
}

export interface UseAppUpdateResult {
  updateAvailable: boolean;
  latestVersion: string | null;
  dismissed: boolean;
  isRefreshing: boolean;
  autoUpdating: boolean;
  pendingQueueCount: number;
  isBusy: boolean;
  checkForUpdates: () => Promise<boolean>;
  dismissUpdate: () => void;
  triggerSafeRefresh: () => Promise<void>;
}

const MIN_CHECK_INTERVAL_MS = 30 * 1000; // 30s throttle between version checks
const PERIODIC_CHECK_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes while online
const POST_RELOAD_COOLDOWN_MS = 30 * 1000; // 30s modal & reload suppression right after update reload
const AUTO_RELOAD_TOAST_DELAY_MS = 650; // brief toast visibility before single safe reload

const LAST_APPLIED_VERSION_KEY = 'lastAppliedVersion';
const UPDATE_RELOADED_AT_KEY = 'updateReloadedAt';
const APPLIED_BUILD_STORAGE_KEY = 'rofani_applied_build_id';
const DISMISSED_BUILD_STORAGE_KEY = 'rofani_dismissed_build_id';
const SESSION_RELOADED_BUILD_KEY = 'rofani_pwa_reloaded_build';

export const ROFANI_FLUSH_DRAFTS_EVENT = 'rofani:flush-pending-drafts';

interface StoredBuildRecord {
  buildKey: string;
  version?: string;
  at: number;
}

interface UpdateCheckResult {
  hasUpdate: boolean;
  version: string | null;
  buildKey: string | null;
}

// Module-level single-flight & singleton listener guards (never stack across mounts, StrictMode, or re-renders)
let inFlightVersionCheck: Promise<UpdateCheckResult> | null = null;
let lastGlobalCheckAt = 0;
let swListenersInitialized = false;
let tabInitiatedRefresh = false;
let tabReloadExecuted = false;
let activeWaitingWorker: ServiceWorker | null = null;
let pendingRemoteVersion: string | null = null;
let pendingRemoteBuildKey: string | null = null;
let appCheckoutBusy = false;
const checkoutBusySubscribers = new Set<() => void>();
const attachedRegistrations = new WeakSet<ServiceWorkerRegistration>();
const attachedWorkers = new WeakSet<ServiceWorker>();
const controllerChangeSubscribers = new Set<() => void>();
const swWaitingSubscribers = new Set<() => void>();
const swControllerUpdatedSubscribers = new Set<() => void>();

/**
 * Called by POS checkout / payment modals so automatic PWA updates never interrupt an active sale.
 */
export function setAppCheckoutBusy(busy: boolean): void {
  const next = Boolean(busy);
  if (appCheckoutBusy === next) return;
  appCheckoutBusy = next;
  checkoutBusySubscribers.forEach((cb) => cb());
}

const isUserBusyWithCheckoutOrModal = (): boolean => {
  if (appCheckoutBusy) return true;
  if (typeof document === 'undefined') return false;
  try {
    const activeDialog = document.querySelector('[role="dialog"], [aria-modal="true"]');
    if (activeDialog) return true;
    const activeEl = document.activeElement;
    if (
      activeEl &&
      (activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.tagName === 'SELECT')
    ) {
      const inputType = (activeEl as HTMLInputElement).type?.toLowerCase();
      if (inputType !== 'checkbox' && inputType !== 'radio' && inputType !== 'button') {
        return true;
      }
    }
  } catch {
    // Ignore DOM query errors
  }
  return false;
};

const getCurrentBuildKey = (): string => APP_BUILD_ID || APP_VERSION;

const makeBuildKey = (remoteVersion?: string | null, remoteBuildId?: string | null): string => {
  const b = (remoteBuildId || '').trim();
  const v = (remoteVersion || '').trim();
  return b || v || '';
};

const shouldSkipVersionCheck = (): boolean => {
  if (typeof window === 'undefined') return true;
  if (window.location.protocol === 'file:') return true;
  const host = window.location.hostname || '';
  if (host === 'localhost' || host === '127.0.0.1' || host.startsWith('ais-dev-')) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return false;
};

const safeReadStorage = (key: string): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage?.getItem(key) ?? window.sessionStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

const safeWriteStorage = (key: string, value: string): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(key, value);
  } catch {
    try {
      window.sessionStorage?.setItem(key, value);
    } catch {
      // Ignore storage errors
    }
  }
};

const hasSessionAlreadyReloadedBuild = (buildKey?: string | null): boolean => {
  if (typeof window === 'undefined') return false;
  const target = (buildKey || getCurrentBuildKey()).trim();
  if (!target) return false;
  try {
    return window.sessionStorage?.getItem(SESSION_RELOADED_BUILD_KEY) === target;
  } catch {
    return false;
  }
};

const markSessionReloadedBuild = (buildKey?: string | null): void => {
  if (typeof window === 'undefined') return;
  const target = (buildKey || pendingRemoteBuildKey || getCurrentBuildKey()).trim();
  if (!target) return;
  try {
    window.sessionStorage?.setItem(SESSION_RELOADED_BUILD_KEY, target);
  } catch {
    // Ignore sessionStorage errors
  }
};

const readStoredBuildRecord = (key: string): StoredBuildRecord | null => {
  const raw = safeReadStorage(key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredBuildRecord>;
    if (typeof parsed?.buildKey === 'string' && parsed.buildKey.trim()) {
      return {
        buildKey: parsed.buildKey.trim(),
        version: typeof parsed.version === 'string' ? parsed.version.trim() : undefined,
        at: Number(parsed.at || 0),
      };
    }
  } catch {
    // Ignore malformed entries
  }
  return null;
};

const writeStoredBuildRecord = (key: string, buildKey: string, version?: string): void => {
  if (!buildKey) return;
  safeWriteStorage(
    key,
    JSON.stringify({
      buildKey: buildKey.trim(),
      ...(version ? { version: version.trim() } : {}),
      at: Date.now(),
    })
  );
};

const getUpdateReloadedAt = (): number => {
  const raw = safeReadStorage(UPDATE_RELOADED_AT_KEY);
  const ts = Number(raw || 0);
  return Number.isFinite(ts) && ts > 0 ? ts : 0;
};

const isInPostReloadCooldown = (): boolean => {
  const reloadedAt = getUpdateReloadedAt();
  if (!reloadedAt) return false;
  const elapsed = Date.now() - reloadedAt;
  return elapsed >= 0 && elapsed < POST_RELOAD_COOLDOWN_MS;
};

const isBuildOrVersionAlreadyApplied = (
  buildKey?: string | null,
  remoteVersion?: string | null
): boolean => {
  const cleanBuild = (buildKey || '').trim();
  const cleanRemoteVer = (remoteVersion || '').trim();
  const currentKey = getCurrentBuildKey();

  if (cleanBuild && currentKey && cleanBuild === currentKey) {
    return true;
  }
  if (cleanRemoteVer && cleanRemoteVer === APP_VERSION) {
    return true;
  }

  // Latch check: never re-prompt if remoteVersion === lastAppliedVersion
  const lastAppliedVersion = (safeReadStorage(LAST_APPLIED_VERSION_KEY) || '').trim();
  if (lastAppliedVersion && cleanRemoteVer && cleanRemoteVer === lastAppliedVersion) {
    return true;
  }

  const appliedRecord = readStoredBuildRecord(APPLIED_BUILD_STORAGE_KEY);
  if (appliedRecord) {
    if (cleanBuild && appliedRecord.buildKey === cleanBuild) {
      return true;
    }
    if (cleanRemoteVer && appliedRecord.version && appliedRecord.version === cleanRemoteVer) {
      return true;
    }
  }

  return false;
};

const isBuildDismissed = (buildKey: string): boolean => {
  if (!buildKey) return false;
  const dismissed = readStoredBuildRecord(DISMISSED_BUILD_STORAGE_KEY);
  return Boolean(dismissed && dismissed.buildKey === buildKey);
};

const latchAppliedUpdateBeforeReload = (buildKey?: string | null, version?: string | null): void => {
  const cleanVer = (version || pendingRemoteVersion || APP_VERSION).trim();
  const cleanBuild = (buildKey || pendingRemoteBuildKey || cleanVer).trim();

  if (cleanVer) {
    safeWriteStorage(LAST_APPLIED_VERSION_KEY, cleanVer);
  }
  if (cleanBuild && cleanBuild !== 'sw-waiting' && cleanBuild !== 'sw-activated') {
    writeStoredBuildRecord(APPLIED_BUILD_STORAGE_KEY, cleanBuild, cleanVer || undefined);
  }
  safeWriteStorage(UPDATE_RELOADED_AT_KEY, String(Date.now()));
  markSessionReloadedBuild(cleanBuild);
};

const ensureGlobalServiceWorkerListeners = (): void => {
  if (swListenersInitialized || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  swListenersInitialized = true;

  const watchInstallingWorker = (
    installing: ServiceWorker | null | undefined,
    reg: ServiceWorkerRegistration
  ) => {
    if (!installing || attachedWorkers.has(installing)) return;
    attachedWorkers.add(installing);
    installing.addEventListener('statechange', () => {
      if (
        (installing.state === 'installed' || installing.state === 'activated') &&
        typeof navigator !== 'undefined' &&
        navigator.serviceWorker.controller
      ) {
        activeWaitingWorker = reg.waiting || (installing.state === 'installed' ? installing : null);
        if (!isInPostReloadCooldown()) {
          swWaitingSubscribers.forEach((cb) => cb());
        }
      }
    });
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (shouldSkipVersionCheck()) return;
    if (tabReloadExecuted) return;
    if (tabInitiatedRefresh) {
      controllerChangeSubscribers.forEach((cb) => cb());
      return;
    }
    // New SW took over automatically via skipWaiting() + clientsClaim() — notify safe auto-updater
    if (!isInPostReloadCooldown()) {
      swControllerUpdatedSubscribers.forEach((cb) => cb());
    }
  });

  navigator.serviceWorker
    .getRegistration()
    .then((reg) => {
      if (!reg) return;
      if (reg.waiting && navigator.serviceWorker.controller) {
        activeWaitingWorker = reg.waiting;
        if (!isInPostReloadCooldown()) {
          swWaitingSubscribers.forEach((cb) => cb());
        }
      }
      if (!attachedRegistrations.has(reg)) {
        attachedRegistrations.add(reg);
        reg.addEventListener('updatefound', () => {
          watchInstallingWorker(reg.installing, reg);
        });
      }
      if (reg.installing) {
        watchInstallingWorker(reg.installing, reg);
      }
    })
    .catch(() => {});
};

export function useAppUpdate(options?: UseAppUpdateOptions): UseAppUpdateResult {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [autoUpdating, setAutoUpdating] = useState(false);
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(() => getPendingSyncCount());
  const [isBusy, setIsBusy] = useState<boolean>(() => isUserBusyWithCheckoutOrModal());

  const onBeforeReloadRef = useRef(options?.onBeforeReload);
  onBeforeReloadRef.current = options?.onBeforeReload;

  const isReloadingRef = useRef<boolean>(false);
  const updateAvailableRef = useRef<boolean>(false);
  const autoReloadTimerRef = useRef<number | null>(null);
  updateAvailableRef.current = updateAvailable;

  // Keep pending IndexedDB sync queue count reactive
  useEffect(() => {
    setPendingQueueCount(getPendingSyncCount());
    return subscribeToSyncQueue((count) => {
      setPendingQueueCount(count);
    });
  }, []);

  // Track checkout/modal busy state immediately on explicit checkout updates & lightly while update is pending
  useEffect(() => {
    const syncBusy = () => setIsBusy(isUserBusyWithCheckoutOrModal());
    checkoutBusySubscribers.add(syncBusy);
    document.addEventListener('focusin', syncBusy);
    document.addEventListener('focusout', syncBusy);

    let pollId: number | null = null;
    if (updateAvailable) {
      syncBusy();
      pollId = window.setInterval(syncBusy, 1500);
    }

    return () => {
      checkoutBusySubscribers.delete(syncBusy);
      document.removeEventListener('focusin', syncBusy);
      document.removeEventListener('focusout', syncBusy);
      if (pollId !== null) window.clearInterval(pollId);
    };
  }, [updateAvailable]);

  const markUpdateDetected = useCallback(
    (remoteVersion?: string | null, remoteBuildKey?: string | null): boolean => {
      if (isInPostReloadCooldown()) {
        return false;
      }

      const cleanVersion = (remoteVersion || '').trim() || null;
      const resolvedKey = (remoteBuildKey || '').trim() || cleanVersion || 'sw-activated';

      if (
        resolvedKey !== 'sw-waiting' &&
        resolvedKey !== 'sw-activated' &&
        isBuildOrVersionAlreadyApplied(resolvedKey, cleanVersion)
      ) {
        return false;
      }
      if (
        (resolvedKey === 'sw-waiting' || resolvedKey === 'sw-activated') &&
        isBuildOrVersionAlreadyApplied(pendingRemoteBuildKey, pendingRemoteVersion)
      ) {
        return false;
      }

      pendingRemoteBuildKey = resolvedKey;
      if (cleanVersion) {
        pendingRemoteVersion = cleanVersion;
        setLatestVersion(cleanVersion);
      }
      setUpdateAvailable(true);
      setDismissed(isBuildDismissed(resolvedKey));
      return true;
    },
    []
  );

  const performSafeReload = useCallback(async (targetBuildKey?: string | null) => {
    if (isReloadingRef.current || tabReloadExecuted) return;
    if (isInPostReloadCooldown()) return;

    isReloadingRef.current = true;
    tabInitiatedRefresh = true;
    setIsRefreshing(true);

    // 1. Latch lastAppliedVersion + sessionStorage loop guard BEFORE reload
    latchAppliedUpdateBeforeReload(targetBuildKey, pendingRemoteVersion);

    const executeSingleReload = () => {
      if (tabReloadExecuted) return;
      tabReloadExecuted = true;
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    };

    try {
      // 2. Synchronously flush all app & POS selling drafts/caches BEFORE reload.
      // Never clear localStorage or IndexedDB store data or log out the worker.
      try {
        onBeforeReloadRef.current?.();
      } catch {
        // Ignore flush callback errors
      }
      try {
        window.dispatchEvent(new CustomEvent(ROFANI_FLUSH_DRAFTS_EVENT));
      } catch {
        // Ignore event dispatch errors
      }

      await new Promise((resolve) => window.setTimeout(resolve, 75));

      // 3. Purge stale SW HTML & outdated precache buckets only (never IndexedDB / localStorage)
      if (typeof window !== 'undefined' && 'caches' in window) {
        try {
          const cacheKeys = await window.caches.keys();
          await Promise.all(
            cacheKeys
              .filter(
                (name) =>
                  name.startsWith('rofani-pos-offline') ||
                  name.startsWith('rofani-html-pages') ||
                  name.startsWith('workbox-precache')
              )
              .map((name) => window.caches.delete(name))
          );
        } catch {
          // Ignore cache API errors
        }
      }

      // 4. Activate waiting Service Worker (if any) and reload EXACTLY ONCE
      let waiting = activeWaitingWorker;
      if (!waiting && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg?.waiting) {
            waiting = reg.waiting;
            activeWaitingWorker = reg.waiting;
          }
        } catch {
          // Ignore
        }
      }

      if (waiting && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        let fallbackTimer: number | null = null;
        const finishOnce = () => {
          if (fallbackTimer !== null) {
            window.clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
          controllerChangeSubscribers.delete(finishOnce);
          executeSingleReload();
        };

        controllerChangeSubscribers.add(finishOnce);
        try {
          waiting.postMessage({ type: 'SKIP_WAITING' });
        } catch {
          finishOnce();
          return;
        }
        fallbackTimer = window.setTimeout(finishOnce, 1200);
        return;
      }

      executeSingleReload();
    } catch {
      executeSingleReload();
    }
  }, []);

  // Safe auto-reload ONLY when no unsynced IndexedDB sales exist and worker is not mid-checkout/mid-edit
  useEffect(() => {
    if (!updateAvailable || isRefreshing || isReloadingRef.current || tabReloadExecuted) {
      return;
    }
    if (isInPostReloadCooldown()) return;

    const targetKey = pendingRemoteBuildKey || getCurrentBuildKey();
    if (hasSessionAlreadyReloadedBuild(targetKey)) {
      setAutoUpdating(false);
      return;
    }

    const canReloadSafelyNow = pendingQueueCount === 0 && !isBusy;
    if (!canReloadSafelyNow) {
      setAutoUpdating(false);
      if (autoReloadTimerRef.current !== null) {
        window.clearTimeout(autoReloadTimerRef.current);
        autoReloadTimerRef.current = null;
      }
      return;
    }

    setAutoUpdating(true);
    autoReloadTimerRef.current = window.setTimeout(() => {
      autoReloadTimerRef.current = null;
      // Re-verify right before reloading to avoid racing a sale added during the 650ms toast window
      if (getPendingSyncCount() > 0 || isUserBusyWithCheckoutOrModal()) {
        setAutoUpdating(false);
        return;
      }
      if (hasSessionAlreadyReloadedBuild(targetKey)) {
        setAutoUpdating(false);
        return;
      }
      void performSafeReload(targetKey);
    }, AUTO_RELOAD_TOAST_DELAY_MS);

    return () => {
      if (autoReloadTimerRef.current !== null) {
        window.clearTimeout(autoReloadTimerRef.current);
        autoReloadTimerRef.current = null;
      }
    };
  }, [updateAvailable, pendingQueueCount, isBusy, isRefreshing, performSafeReload]);

  const probeServiceWorkerWaiting = useCallback(async (triggerUpdateCheck: boolean): Promise<boolean> => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) return false;
      if (reg.waiting && navigator.serviceWorker.controller) {
        activeWaitingWorker = reg.waiting;
        return true;
      }
      if (triggerUpdateCheck) {
        await reg.update().catch(() => {});
        if (reg.waiting && navigator.serviceWorker.controller) {
          activeWaitingWorker = reg.waiting;
          return true;
        }
      }
    } catch {
      // Ignore SW probe failures
    }
    return false;
  }, []);

  const checkForUpdates = useCallback(
    async (force = false): Promise<boolean> => {
      if (shouldSkipVersionCheck()) return false;

      if (isInPostReloadCooldown()) {
        setUpdateAvailable(false);
        return false;
      }

      const now = Date.now();
      if (!force && now - lastGlobalCheckAt < MIN_CHECK_INTERVAL_MS) {
        return updateAvailableRef.current;
      }
      if (inFlightVersionCheck) {
        const shared = await inFlightVersionCheck;
        if (shared.hasUpdate) {
          return markUpdateDetected(shared.version, shared.buildKey);
        }
        return false;
      }

      lastGlobalCheckAt = now;

      inFlightVersionCheck = (async () => {
        try {
          const res = await fetch(`/version.json?t=${now}`, {
            cache: 'no-store',
            headers: { 'Cache-Control': 'no-cache' },
          });
          if (res.ok) {
            const contentType = res.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
              const manifest = (await res.json()) as Partial<VersionManifest>;
              const remoteVersion = typeof manifest?.version === 'string' ? manifest.version.trim() : '';
              const remoteBuildId = typeof manifest?.buildId === 'string' ? manifest.buildId.trim() : '';
              const remoteBuildKey = makeBuildKey(remoteVersion, remoteBuildId);

              const versionChanged = Boolean(remoteVersion && remoteVersion !== APP_VERSION);
              const buildChanged = Boolean(remoteBuildId && APP_BUILD_ID && remoteBuildId !== APP_BUILD_ID);

              if (
                (versionChanged || buildChanged) &&
                !isBuildOrVersionAlreadyApplied(remoteBuildKey, remoteVersion)
              ) {
                void probeServiceWorkerWaiting(true);
                return {
                  hasUpdate: true,
                  version: remoteVersion || APP_VERSION,
                  buildKey: remoteBuildKey,
                };
              }

              return { hasUpdate: false, version: null, buildKey: null };
            }
          }
        } catch {
          // Offline or network hiccup — ignore quietly
        }

        const swWaiting = await probeServiceWorkerWaiting(force);
        if (swWaiting && !isBuildOrVersionAlreadyApplied(pendingRemoteBuildKey, pendingRemoteVersion)) {
          return {
            hasUpdate: true,
            version: pendingRemoteVersion || null,
            buildKey: pendingRemoteBuildKey || 'sw-waiting',
          };
        }
        return { hasUpdate: false, version: null, buildKey: null };
      })();

      try {
        const result = await inFlightVersionCheck;
        if (result.hasUpdate) {
          return markUpdateDetected(result.version, result.buildKey);
        }
        return false;
      } finally {
        inFlightVersionCheck = null;
      }
    },
    [markUpdateDetected, probeServiceWorkerWaiting]
  );

  // Mount-once lifecycle: SW listeners, visibilitychange, online, and 15-minute online polling
  useEffect(() => {
    if (typeof window === 'undefined') return;

    ensureGlobalServiceWorkerListeners();

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === DISMISSED_BUILD_STORAGE_KEY && pendingRemoteBuildKey) {
        setDismissed(isBuildDismissed(pendingRemoteBuildKey));
      } else if (
        (e.key === LAST_APPLIED_VERSION_KEY ||
          e.key === APPLIED_BUILD_STORAGE_KEY ||
          e.key === UPDATE_RELOADED_AT_KEY) &&
        (isInPostReloadCooldown() ||
          isBuildOrVersionAlreadyApplied(pendingRemoteBuildKey, pendingRemoteVersion))
      ) {
        setUpdateAvailable(false);
        setAutoUpdating(false);
        setDismissed(true);
      }
    };

    const handleSwWaiting = () => {
      if (!isInPostReloadCooldown()) {
        void checkForUpdates(true);
      }
    };

    const handleSwControllerUpdated = () => {
      if (!isInPostReloadCooldown()) {
        void checkForUpdates(true).then((detected) => {
          if (!detected && !isBuildOrVersionAlreadyApplied(pendingRemoteBuildKey, pendingRemoteVersion)) {
            markUpdateDetected(pendingRemoteVersion, pendingRemoteBuildKey || 'sw-activated');
          }
        });
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !isInPostReloadCooldown()) {
        void checkForUpdates(false);
      }
    };

    const handleOnline = () => {
      if (!isInPostReloadCooldown()) {
        void checkForUpdates(true);
      }
    };

    window.addEventListener('storage', handleStorageSync);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    swWaitingSubscribers.add(handleSwWaiting);
    swControllerUpdatedSubscribers.add(handleSwControllerUpdated);

    const periodicTimer = window.setInterval(() => {
      if (navigator.onLine !== false && !isInPostReloadCooldown()) {
        void checkForUpdates(true);
      }
    }, PERIODIC_CHECK_INTERVAL_MS);

    if (!isInPostReloadCooldown()) {
      void checkForUpdates(true);
    }

    return () => {
      window.removeEventListener('storage', handleStorageSync);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      swWaitingSubscribers.delete(handleSwWaiting);
      swControllerUpdatedSubscribers.delete(handleSwControllerUpdated);
      window.clearInterval(periodicTimer);
    };
  }, [checkForUpdates, markUpdateDetected]);

  const dismissUpdate = useCallback(() => {
    const key = pendingRemoteBuildKey || getCurrentBuildKey();
    if (key) {
      writeStoredBuildRecord(DISMISSED_BUILD_STORAGE_KEY, key, pendingRemoteVersion || undefined);
    }
    setDismissed(true);
  }, []);

  const triggerSafeRefresh = useCallback(async () => {
    if (isRefreshing || isReloadingRef.current || tabReloadExecuted) return;
    tabInitiatedRefresh = true;
    await performSafeReload(pendingRemoteBuildKey);
  }, [isRefreshing, performSafeReload]);

  return {
    updateAvailable,
    latestVersion,
    dismissed,
    isRefreshing,
    autoUpdating,
    pendingQueueCount,
    isBusy,
    checkForUpdates: () => checkForUpdates(true),
    dismissUpdate,
    triggerSafeRefresh,
  };
}
