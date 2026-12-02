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

const MIN_CHECK_INTERVAL_MS = 3 * 60 * 1000; // 3 minutes throttle on focus/visibility
const PERIODIC_CHECK_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes passive check while visible

export const ROFANI_FLUSH_DRAFTS_EVENT = 'rofani:flush-pending-drafts';

const shouldSkipVersionCheck = (): boolean => {
  if (typeof window === 'undefined') return true;
  if (window.location.protocol === 'file:') return true;
  const host = window.location.hostname || '';
  if (host.startsWith('ais-dev-')) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return false;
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
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const userInitiatedRefreshRef = useRef<boolean>(false);

  const markUpdateDetected = useCallback((remoteVersion?: string | null) => {
    setUpdateAvailable(true);
    setDismissed(false);
    if (remoteVersion && remoteVersion.trim()) {
      setLatestVersion(remoteVersion.trim());
    }
  }, []);

  const checkServiceWorkerRegistration = useCallback(async () => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) return false;
      if (reg.waiting) {
        waitingWorkerRef.current = reg.waiting;
        markUpdateDetected();
        return true;
      }
      // Ask SW to check for byte-diff silently (no-op if offline or rate-limited by browser)
      reg.update().catch(() => {});
      if (reg.waiting) {
        waitingWorkerRef.current = reg.waiting;
        markUpdateDetected();
        return true;
      }
    } catch {
      // Ignore SW probe failures
    }
    return false;
  }, [markUpdateDetected]);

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
    [checkServiceWorkerRegistration, markUpdateDetected, updateAvailable]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Initial check shortly after mount so startup UI paints first
    const initialTimer = window.setTimeout(() => {
      void checkForUpdates(true);
    }, 4000);

    // Watch Service Worker updatefound / waiting lifecycle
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
          waitingWorkerRef.current = attachedReg?.waiting || installing;
          markUpdateDetected();
        }
      });
    };

    const handleControllerChange = () => {
      if (userInitiatedRefreshRef.current) {
        window.location.reload();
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
            waitingWorkerRef.current = reg.waiting;
            markUpdateDetected();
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

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const periodicTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates(false);
      }
    }, PERIODIC_CHECK_INTERVAL_MS);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(periodicTimer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      if (attachedReg) {
        attachedReg.removeEventListener('updatefound', handleUpdateFound);
      }
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      }
    };
  }, [checkForUpdates, markUpdateDetected]);

  const dismissUpdate = useCallback(() => {
    setDismissed(true);
  }, []);

  const triggerSafeRefresh = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    userInitiatedRefreshRef.current = true;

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

      // Allow any synchronous state flush micro-writes to settle
      await new Promise((resolve) => window.setTimeout(resolve, 60));

      // 2. Purge only HTTP asset cache entries (never touch localStorage or IndexedDB)
      if (typeof window !== 'undefined' && 'caches' in window) {
        try {
          const cacheKeys = await window.caches.keys();
          await Promise.all(
            cacheKeys
              .filter((name) => name.startsWith('rofani-pos-offline-'))
              .map((name) => window.caches.delete(name))
          );
        } catch {
          // Ignore cache API errors
        }
      }

      // 3. Activate waiting Service Worker if one exists, then reload cleanly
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
        try {
          waiting.postMessage({ type: 'SKIP_WAITING' });
        } catch {
          // Ignore postMessage failure
        }
        // Fallback timeout in case controllerchange does not fire quickly
        window.setTimeout(() => {
          window.location.reload();
        }, 650);
        return;
      }

      window.location.reload();
    } catch {
      window.location.reload();
    }
  }, [isRefreshing]);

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
