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

const MIN_CHECK_INTERVAL_MS = 15 * 1000; // 15s throttle on focus/visibility/pageshow
const PERIODIC_CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes passive check while visible
const AUTO_RELOAD_GUARD_MS = 20 * 1000; // Prevent reload loops if CDN/SW propagation lags
const AUTO_RELOAD_STORAGE_KEY = 'rofani_sw_reloaded_build';

export const ROFANI_FLUSH_DRAFTS_EVENT = 'rofani:flush-pending-drafts';

const shouldSkipVersionCheck = (): boolean => {
  if (typeof window === 'undefined') return true;
  if (window.location.protocol === 'file:') return true;
  const host = window.location.hostname || '';
  if (host === 'localhost' || host === '127.0.0.1' || host.startsWith('ais-dev-')) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return false;
};

const canAutoReloadForBuild = (reasonKey: string): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(AUTO_RELOAD_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { key?: string; at?: number };
      const elapsed = Date.now() - Number(parsed?.at || 0);
      if (parsed?.key === reasonKey && elapsed < 120_000) {
        return false;
      }
      if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < AUTO_RELOAD_GUARD_MS) {
        return false;
      }
    }
    window.sessionStorage.setItem(
      AUTO_RELOAD_STORAGE_KEY,
      JSON.stringify({ key: reasonKey, at: Date.now() })
    );
    return true;
  } catch {
    return false;
  }
};

export function useAppUpdate(options?: UseAppUpdateOptions): UseAppUpdateResult {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const onBeforeReloadRef = useRef(options?.onBeforeReload);
  onBeforeReloadRef.current = options?.onBeforeReload;

  const lastCheckAtRef = useRef<number>(0);
  const isCheckingRef = useRef<boolean>(false);
  const isReloadingRef = useRef<boolean>(false);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const userInitiatedRefreshRef = useRef<boolean>(false);
  const hadControllerRef = useRef<boolean>(
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator
      ? Boolean(navigator.serviceWorker.controller)
      : false
  );

  const markUpdateDetected = useCallback((remoteVersion?: string | null) => {
    setUpdateAvailable(true);
    setDismissed(false);
    if (remoteVersion && remoteVersion.trim()) {
      setLatestVersion(remoteVersion.trim());
    }
  }, []);

  const performSafeReload = useCallback(async (reasonKey: string, autoTriggered: boolean) => {
    if (isReloadingRef.current) return;
    if (autoTriggered && !canAutoReloadForBuild(reasonKey)) {
      return;
    }

    isReloadingRef.current = true;
    setIsRefreshing(true);

    try {
      // 1. Synchronously flush all app & POS selling drafts/caches to localStorage BEFORE reload.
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

      // 2. Purge only HTTP asset cache entries (never touch localStorage or IndexedDB)
      if (typeof window !== 'undefined' && 'caches' in window) {
        try {
          const cacheKeys = await window.caches.keys();
          await Promise.all(
            cacheKeys
              .filter((name) => name.startsWith('rofani-pos-offline'))
              .map((name) => window.caches.delete(name))
          );
        } catch {
          // Ignore cache API errors
        }
      }

      // 3. Activate any waiting Service Worker via skipWaiting before reloading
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

      if (waiting) {
        userInitiatedRefreshRef.current = true;
        try {
          waiting.postMessage({ type: 'SKIP_WAITING' });
        } catch {
          // Ignore postMessage failure
        }
        window.setTimeout(() => {
          window.location.reload();
        }, 450);
        return;
      }

      window.location.reload();
    } catch {
      window.location.reload();
    }
  }, []);

  const activateWaitingWorker = useCallback((worker: ServiceWorker | null | undefined) => {
    if (!worker) return false;
    waitingWorkerRef.current = worker;
    markUpdateDetected();
    try {
      worker.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      // Ignore postMessage errors
    }
    return true;
  }, [markUpdateDetected]);

  const checkServiceWorkerRegistration = useCallback(async () => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) return false;
      if (reg.waiting) {
        return activateWaitingWorker(reg.waiting);
      }
      await reg.update().catch(() => {});
      if (reg.waiting) {
        return activateWaitingWorker(reg.waiting);
      }
    } catch {
      // Ignore SW probe failures
    }
    return false;
  }, [activateWaitingWorker]);

  const checkForUpdates = useCallback(
    async (force = false): Promise<boolean> => {
      if (shouldSkipVersionCheck()) return false;
      const now = Date.now();
      if (!force && now - lastCheckAtRef.current < MIN_CHECK_INTERVAL_MS) {
        return updateAvailable;
      }
      if (isCheckingRef.current) return updateAvailable;

      isCheckingRef.current = true;
      lastCheckAtRef.current = now;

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

            const versionChanged = Boolean(remoteVersion && remoteVersion !== APP_VERSION);
            const buildChanged = Boolean(remoteBuildId && APP_BUILD_ID && remoteBuildId !== APP_BUILD_ID);

            if (versionChanged || buildChanged) {
              markUpdateDetected(remoteVersion || APP_VERSION);
              void checkServiceWorkerRegistration();
              void performSafeReload(
                `manifest:${remoteVersion || APP_VERSION}:${remoteBuildId || 'new'}`,
                true
              );
              return true;
            }
          }
        }
      } catch {
        // Offline or network hiccup — ignore quietly
      } finally {
        isCheckingRef.current = false;
      }

      const swWaiting = await checkServiceWorkerRegistration();
      return swWaiting || updateAvailable;
    },
    [checkServiceWorkerRegistration, markUpdateDetected, performSafeReload, updateAvailable]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Check immediately on app open for new Vercel deployments
    void checkForUpdates(true);

    // Watch Service Worker updatefound / waiting / controllerchange lifecycle
    let attachedReg: ServiceWorkerRegistration | null = null;
    const handleUpdateFound = () => {
      const installing = attachedReg?.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (
          installing.state === 'installed' &&
          typeof navigator !== 'undefined' &&
          navigator.serviceWorker.controller
        ) {
          activateWaitingWorker(attachedReg?.waiting || installing);
        }
      });
    };

    const handleControllerChange = () => {
      if (shouldSkipVersionCheck()) return;
      if (userInitiatedRefreshRef.current || hadControllerRef.current) {
        hadControllerRef.current = true;
        void performSafeReload(`sw-controller:${APP_BUILD_ID || APP_VERSION}`, !userInitiatedRefreshRef.current);
      } else {
        hadControllerRef.current = true;
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (!reg) return;
          attachedReg = reg;
          if (reg.waiting) {
            activateWaitingWorker(reg.waiting);
          }
          reg.addEventListener('updatefound', handleUpdateFound);
        })
        .catch(() => {});
    }

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates(false);
      }
    };

    const handlePageShow = () => {
      void checkForUpdates(false);
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const periodicTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates(false);
      }
    }, PERIODIC_CHECK_INTERVAL_MS);

    return () => {
      window.clearInterval(periodicTimer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      if (attachedReg) {
        attachedReg.removeEventListener('updatefound', handleUpdateFound);
      }
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      }
    };
  }, [activateWaitingWorker, checkForUpdates, performSafeReload]);

  const dismissUpdate = useCallback(() => {
    setDismissed(true);
  }, []);

  const triggerSafeRefresh = useCallback(async () => {
    if (isRefreshing) return;
    userInitiatedRefreshRef.current = true;
    await performSafeReload(`manual:${Date.now()}`, false);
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
