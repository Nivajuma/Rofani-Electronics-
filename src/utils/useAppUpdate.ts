import { useCallback, useEffect, useRef, useState } from 'react';
import { APP_BUILD_ID, APP_VERSION, type VersionManifest } from './appVersion';

interface UseAppUpdateOptions {
  /** Synchronous callback executed immediately before reload to flush pending drafts/caches. */
  onBeforeReload?: () => void;
}

export interface UseAppUpdateResult {
  updateAvailable: boolean;
  latestVersion: string | null;
  dismissed: boolean;
  isRefreshing: boolean;
  checkForUpdates: () => Promise<boolean>;
  dismissUpdate: () => void;
  triggerSafeRefresh: () => Promise<void>;
}

const MIN_CHECK_INTERVAL_MS = 30 * 1000; // 30s throttle between version checks
const RELOAD_LOOP_GUARD_MS = 20 * 1000; // Block immediate double reloads
const APPLIED_BUILD_GRACE_MS = 30 * 60 * 1000; // Avoid re-prompting same build during CDN/SW propagation

const APPLIED_BUILD_STORAGE_KEY = 'rofani_applied_build_id';
const DISMISSED_BUILD_STORAGE_KEY = 'rofani_dismissed_build_id';
const RELOAD_TIMESTAMP_STORAGE_KEY = 'rofani_sw_reloading_at';

export const ROFANI_FLUSH_DRAFTS_EVENT = 'rofani:flush-pending-drafts';

interface StoredBuildRecord {
  buildKey: string;
  version?: string;
  at: number;
}

// Module-level single-flight guards so re-renders / StrictMode / multiple consumers never stack checks or listeners
let inFlightVersionCheck: Promise<{ hasUpdate: boolean; version: string | null; buildKey: string | null }> | null = null;
let lastGlobalCheckAt = 0;
let globalReloadInFlight = false;
const attachedRegistrations = new WeakSet<ServiceWorkerRegistration>();
const attachedWorkers = new WeakSet<ServiceWorker>();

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

const readStoredBuildRecord = (key: string): StoredBuildRecord | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage?.getItem(key) || window.sessionStorage?.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredBuildRecord>;
    if (typeof parsed?.buildKey === 'string' && parsed.buildKey.trim()) {
      return {
        buildKey: parsed.buildKey.trim(),
        version: typeof parsed.version === 'string' ? parsed.version.trim() : undefined,
        at: Number(parsed.at || 0),
      };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
};

const writeStoredBuildRecord = (key: string, buildKey: string, version?: string): void => {
  if (typeof window === 'undefined' || !buildKey) return;
  const payload = JSON.stringify({
    buildKey: buildKey.trim(),
    ...(version ? { version: version.trim() } : {}),
    at: Date.now(),
  });
  try {
    window.localStorage?.setItem(key, payload);
  } catch {
    try {
      window.sessionStorage?.setItem(key, payload);
    } catch {
      // Ignore storage errors
    }
  }
};

const isBuildAlreadyAppliedOrCurrent = (buildKey: string, remoteVersion?: string | null): boolean => {
  const currentKey = getCurrentBuildKey();
  if (buildKey && currentKey && buildKey === currentKey) {
    return true;
  }
  if (remoteVersion && !buildKey && remoteVersion === APP_VERSION) {
    return true;
  }
  const applied = readStoredBuildRecord(APPLIED_BUILD_STORAGE_KEY);
  if (applied && buildKey && applied.buildKey === buildKey) {
    const elapsed = Date.now() - applied.at;
    if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < APPLIED_BUILD_GRACE_MS) {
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

const canTriggerReloadNow = (): boolean => {
  if (typeof window === 'undefined' || globalReloadInFlight) return false;
  try {
    const raw =
      window.localStorage?.getItem(RELOAD_TIMESTAMP_STORAGE_KEY) ||
      window.sessionStorage?.getItem(RELOAD_TIMESTAMP_STORAGE_KEY);
    if (raw) {
      const lastAt = Number(raw);
      const elapsed = Date.now() - lastAt;
      if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < RELOAD_LOOP_GUARD_MS) {
        return false;
      }
    }
  } catch {
    // Allow reload if storage is inaccessible
  }
  return true;
};

const markReloadTimestamp = (): void => {
  if (typeof window === 'undefined') return;
  const nowStr = String(Date.now());
  try {
    window.localStorage?.setItem(RELOAD_TIMESTAMP_STORAGE_KEY, nowStr);
  } catch {
    try {
      window.sessionStorage?.setItem(RELOAD_TIMESTAMP_STORAGE_KEY, nowStr);
    } catch {
      // Ignore storage errors
    }
  }
};

export function useAppUpdate(options?: UseAppUpdateOptions): UseAppUpdateResult {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const onBeforeReloadRef = useRef(options?.onBeforeReload);
  onBeforeReloadRef.current = options?.onBeforeReload;

  const isReloadingRef = useRef<boolean>(false);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const userInitiatedRefreshRef = useRef<boolean>(false);
  const pendingBuildKeyRef = useRef<string | null>(null);
  const pendingVersionRef = useRef<string | null>(null);
  const updateAvailableRef = useRef<boolean>(false);
  updateAvailableRef.current = updateAvailable;

  // Clear applied-build marker once the newly loaded bundle matches it cleanly
  useEffect(() => {
    const currentKey = getCurrentBuildKey();
    const applied = readStoredBuildRecord(APPLIED_BUILD_STORAGE_KEY);
    if (applied && currentKey && applied.buildKey === currentKey) {
      try {
        window.localStorage?.removeItem(APPLIED_BUILD_STORAGE_KEY);
      } catch {
        // Ignore
      }
    }
  }, []);

  const markUpdateDetected = useCallback((remoteVersion?: string | null, remoteBuildKey?: string | null) => {
    const cleanVersion = (remoteVersion || '').trim() || null;
    const resolvedKey = (remoteBuildKey || '').trim() || cleanVersion || 'sw-waiting';

    // Never re-prompt an already applied or currently running build
    if (resolvedKey !== 'sw-waiting' && isBuildAlreadyAppliedOrCurrent(resolvedKey, cleanVersion)) {
      return false;
    }

    pendingBuildKeyRef.current = resolvedKey;
    if (cleanVersion) {
      pendingVersionRef.current = cleanVersion;
      setLatestVersion(cleanVersion);
    }
    setUpdateAvailable(true);
    setDismissed(isBuildDismissed(resolvedKey));
    return true;
  }, []);

  const performSafeReload = useCallback(async (targetBuildKey?: string | null) => {
    if (isReloadingRef.current || !canTriggerReloadNow()) return;

    isReloadingRef.current = true;
    globalReloadInFlight = true;
    setIsRefreshing(true);
    markReloadTimestamp();

    const appliedKey = (targetBuildKey || pendingBuildKeyRef.current || '').trim();
    if (appliedKey && appliedKey !== 'sw-waiting') {
      writeStoredBuildRecord(APPLIED_BUILD_STORAGE_KEY, appliedKey, pendingVersionRef.current || undefined);
    }

    const executeSingleReload = () => {
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    };

    try {
      // 1. Synchronously flush all app & POS selling drafts/caches BEFORE reload.
      // Never clear localStorage or IndexedDB store data.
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

      // 2. Purge stale HTTP asset/HTML caches so the reload fetches the fresh Vercel build
      // (never touch localStorage or IndexedDB).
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

      // 3. Activate any waiting Service Worker via SKIP_WAITING and reload EXACTLY ONCE
      // when controllerchange fires (or after a short fallback timeout).
      let waiting = waitingWorkerRef.current;
      if (!waiting && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg?.waiting) {
            waiting = reg.waiting;
          }
        } catch {
          // Ignore
        }
      }

      if (waiting && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        userInitiatedRefreshRef.current = true;
        let reloaded = false;
        let fallbackTimer: number | null = null;

        const finishOnce = () => {
          if (reloaded) return;
          reloaded = true;
          if (fallbackTimer !== null) {
            window.clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
          navigator.serviceWorker.removeEventListener('controllerchange', finishOnce);
          executeSingleReload();
        };

        navigator.serviceWorker.addEventListener('controllerchange', finishOnce, { once: true });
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

  const probeServiceWorkerWaiting = useCallback(async (triggerUpdateCheck: boolean): Promise<boolean> => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) return false;
      if (reg.waiting && navigator.serviceWorker.controller) {
        waitingWorkerRef.current = reg.waiting;
        return true;
      }
      if (triggerUpdateCheck) {
        await reg.update().catch(() => {});
        if (reg.waiting && navigator.serviceWorker.controller) {
          waitingWorkerRef.current = reg.waiting;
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
      const now = Date.now();
      if (!force && now - lastGlobalCheckAt < MIN_CHECK_INTERVAL_MS) {
        return updateAvailableRef.current;
      }
      if (inFlightVersionCheck) {
        const shared = await inFlightVersionCheck;
        if (shared.hasUpdate) {
          return markUpdateDetected(shared.version, shared.buildKey);
        }
        return updateAvailableRef.current;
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

              if ((versionChanged || buildChanged) && !isBuildAlreadyAppliedOrCurrent(remoteBuildKey, remoteVersion)) {
                void probeServiceWorkerWaiting(true);
                return {
                  hasUpdate: true,
                  version: remoteVersion || APP_VERSION,
                  buildKey: remoteBuildKey,
                };
              }
            }
          }
        } catch {
          // Offline or network hiccup — ignore quietly
        }

        const swWaiting = await probeServiceWorkerWaiting(force);
        if (swWaiting) {
          return {
            hasUpdate: true,
            version: pendingVersionRef.current || null,
            buildKey: pendingBuildKeyRef.current || 'sw-waiting',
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

  // Single-mount lifecycle watcher (never depends on updateAvailable so detecting an update never re-runs it)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    void checkForUpdates(true);

    let activeReg: ServiceWorkerRegistration | null = null;
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === DISMISSED_BUILD_STORAGE_KEY && pendingBuildKeyRef.current) {
        setDismissed(isBuildDismissed(pendingBuildKeyRef.current));
      } else if (e.key === APPLIED_BUILD_STORAGE_KEY && pendingBuildKeyRef.current) {
        if (isBuildAlreadyAppliedOrCurrent(pendingBuildKeyRef.current, pendingVersionRef.current)) {
          setUpdateAvailable(false);
          setDismissed(true);
        }
      }
    };

    const watchInstallingWorker = (installing: ServiceWorker | null | undefined, reg: ServiceWorkerRegistration) => {
      if (!installing || attachedWorkers.has(installing)) return;
      attachedWorkers.add(installing);
      installing.addEventListener('statechange', () => {
        if (
          installing.state === 'installed' &&
          typeof navigator !== 'undefined' &&
          navigator.serviceWorker.controller
        ) {
          waitingWorkerRef.current = reg.waiting || installing;
          // Do NOT call skipWaiting automatically before user clicks Refresh — avoid mid-session bundle skew
          void checkForUpdates(true);
        }
      });
    };

    const handleUpdateFound = () => {
      if (!activeReg) return;
      watchInstallingWorker(activeReg.installing, activeReg);
    };

    const handleControllerChange = () => {
      if (shouldSkipVersionCheck()) return;
      // Only reload when explicitly initiated by user and never double-reload inside guard window
      if (userInitiatedRefreshRef.current && !isReloadingRef.current && canTriggerReloadNow()) {
        void performSafeReload(pendingBuildKeyRef.current);
      }
    };

    window.addEventListener('storage', handleStorageSync);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (!reg) return;
          activeReg = reg;
          if (reg.waiting && navigator.serviceWorker.controller) {
            waitingWorkerRef.current = reg.waiting;
            void checkForUpdates(false);
          }
          if (!attachedRegistrations.has(reg)) {
            attachedRegistrations.add(reg);
            reg.addEventListener('updatefound', handleUpdateFound);
          }
          if (reg.installing) {
            watchInstallingWorker(reg.installing, reg);
          }
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('storage', handleStorageSync);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      }
    };
  }, [checkForUpdates, performSafeReload]);

  const dismissUpdate = useCallback(() => {
    const key = pendingBuildKeyRef.current || getCurrentBuildKey();
    if (key) {
      writeStoredBuildRecord(DISMISSED_BUILD_STORAGE_KEY, key, pendingVersionRef.current || undefined);
    }
    setDismissed(true);
  }, []);

  const triggerSafeRefresh = useCallback(async () => {
    if (isRefreshing || isReloadingRef.current) return;
    userInitiatedRefreshRef.current = true;
    await performSafeReload(pendingBuildKeyRef.current);
  }, [isRefreshing, performSafeReload]);

  return {
    updateAvailable,
    latestVersion,
    dismissed,
    isRefreshing,
    checkForUpdates: () => checkForUpdates(true),
    dismissUpdate,
    triggerSafeRefresh,
  };
}
