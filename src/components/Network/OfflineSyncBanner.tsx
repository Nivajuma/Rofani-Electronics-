import React, { useState, useEffect } from 'react';
import {
  WifiOff,
  Wifi,
  RefreshCw,
  HardDrive,
  AlertTriangle,
  X,
  Layers,
  ChevronDown,
  ChevronUp,
  Maximize2,
  UploadCloud,
  CheckCircle2,
  GitCompareArrows,
  Receipt,
  Trash2,
  Lock,
} from 'lucide-react';
import {
  useNetworkStatus,
  useAggressiveAutoSync,
  SyncRetryResult,
  removePendingSyncItem,
  clearAllSyncItemFailures,
} from '../../utils/offlineSync';
import { useCurrency } from '../../utils/currency';
import { getIsQuotaExceeded, subscribeToQuotaExceeded } from '../../lib/firebase';
import { isOwnerOnlyPendingSyncItem, verifyStoreOwnerPin } from '../../utils/permissions';
import { User } from '../../types';

interface OfflineSyncBannerProps {
  compact?: boolean;
  onTriggerSync?: (options?: { manual?: boolean }) => Promise<SyncRetryResult | void> | void;
  onOpenCloudSync?: () => void;
  conflictCount?: number;
  onOpenConflictAssistant?: () => void;
  isShopOwner?: boolean;
  allUsers?: User[];
  masterPin?: string;
}

export const OfflineSyncBanner: React.FC<OfflineSyncBannerProps> = ({
  compact = false,
  onTriggerSync,
  onOpenCloudSync,
  conflictCount = 0,
  onOpenConflictAssistant,
  isShopOwner = false,
  allUsers = [],
  masterPin,
}) => {
  const { formatMoney } = useCurrency();
  const {
    isOnline,
    pendingCount,
    queuedItems,
    isSimulated,
    syncBackoff,
    failedItemIds,
    hasSyncFailure,
    toggleSimulatedOffline,
    checkConnection,
  } = useNetworkStatus();
  const [aggressiveAutoSync] = useAggressiveAutoSync();

  const [isQuotaExceeded, setIsQuotaExceeded] = useState<boolean>(() => getIsQuotaExceeded());
  const [showReconnectedBanner, setShowReconnectedBanner] = useState<boolean>(false);
  const [wasOffline, setWasOffline] = useState<boolean>(!isOnline);
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [isRetryingSync, setIsRetryingSync] = useState<boolean>(false);
  const [isDismissed, setIsDismissed] = useState<boolean>(false);
  const [showQueueDetails, setShowQueueDetails] = useState<boolean>(false);
  const [syncBatchTotalSales, setSyncBatchTotalSales] = useState<number>(0);
  const [retryFeedback, setRetryFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [dismissTargetItem, setDismissTargetItem] = useState<{
    id: string;
    type: string;
    description: string;
  } | null>(null);
  const [dismissOwnerPin, setDismissOwnerPin] = useState('');
  const [dismissPinError, setDismissPinError] = useState('');

  useEffect(() => {
    return subscribeToQuotaExceeded((exceeded) => {
      setIsQuotaExceeded(exceeded);
      if (exceeded) {
        setShowReconnectedBanner(false);
      }
    });
  }, []);

  // Monitor network transitions to show reconnection notification (App.tsx handles single backoff-guarded reconnect flush)
  useEffect(() => {
    if (!isOnline) {
      setWasOffline(true);
    } else if (wasOffline && isOnline) {
      setWasOffline(false);
      setIsDismissed(false);
      if (getIsQuotaExceeded()) {
        setShowReconnectedBanner(false);
        return;
      }
      setShowReconnectedBanner(true);

      const timer = setTimeout(() => {
        setShowReconnectedBanner(false);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [isOnline, wasOffline]);

  // Clear stale error feedback once queue drains completely
  useEffect(() => {
    if (pendingCount === 0 && retryFeedback?.type === 'error') {
      setRetryFeedback(null);
    }
  }, [pendingCount, retryFeedback]);

  const handleManualCheck = async () => {
    setIsChecking(true);
    try {
      const recovered = await checkConnection();
      if (recovered && onTriggerSync && !getIsQuotaExceeded()) {
        await onTriggerSync({ manual: true });
      }
    } finally {
      setTimeout(() => setIsChecking(false), 600);
    }
  };

  const formatSyncErrorMessage = (raw?: string): string => {
    const msg = (raw || '').trim();
    const lower = msg.toLowerCase();
    if (lower.includes('permission') || lower.includes('insufficient')) {
      return 'Missing permissions: ask the Shop Owner to add your exact email in Staff & tap Sync once, then verify your email and open the Owner invite link. Your sales are still safely saved on this phone.';
    }
    return msg || 'Check your internet connection and try again.';
  };

  const handleRetryAllPendingSyncs = async () => {
    if (isRetryingSync || !onTriggerSync) return;
    if (getIsQuotaExceeded()) {
      setRetryFeedback({
        type: 'error',
        message:
          'Cloud Firestore daily free quota is reached (resets tomorrow UTC). Your queued items stay safely stored in Local Cache Mode.',
      });
      return;
    }
    setIsRetryingSync(true);
    setRetryFeedback(null);

    try {
      const online = await checkConnection();
      if (!online) {
        setRetryFeedback({
          type: 'error',
          message: 'Device is still offline. Connect to Wi-Fi or mobile data and tap "Sync Now" once again.',
        });
        return;
      }

      // Strictly 1 single upload attempt per tap (all pending items combined in 1 batch)
      const result = await onTriggerSync({ manual: true });
      if (result && typeof result === 'object') {
        const skippedCount = Number(result.skippedCount || 0);
        if (result.remainingCount === 0) {
          clearAllSyncItemFailures();
          setRetryFeedback({
            type: 'success',
            message:
              result.syncedCount > 0
                ? `Uploaded Successfully! (${result.syncedCount} record${result.syncedCount === 1 ? '' : 's'} synced)`
                : 'Uploaded Successfully!',
          });
          setTimeout(() => setRetryFeedback(null), 10000);
        } else if (skippedCount > 0 && !result.errorMessage) {
          setRetryFeedback({
            type: result.syncedCount > 0 ? 'success' : 'error',
            message:
              result.syncedCount > 0
                ? `Uploaded ${result.syncedCount} valid record(s)! ${result.skippedSummary || `${skippedCount} restricted item(s) skipped (Owner/Admin PIN required to remove).`}`
                : result.skippedSummary || `${skippedCount} restricted item(s) skipped — Owner/Admin access required to sync or remove.`,
          });
          setShowQueueDetails(true);
        } else {
          const friendlyError = formatSyncErrorMessage(result.errorMessage);
          setRetryFeedback({
            type: 'error',
            message:
              result.syncedCount > 0
                ? `Synced ${result.syncedCount} record(s), but ${result.remainingCount} still saved safely on this phone: ${friendlyError}`
                : `${result.remainingCount} record(s) still saved safely on this phone: ${friendlyError}`,
          });
        }
      } else {
        setRetryFeedback({
          type: 'success',
          message: 'Uploaded Successfully!',
        });
        setTimeout(() => setRetryFeedback(null), 10000);
      }
    } catch (err: any) {
      setRetryFeedback({
        type: 'error',
        message: formatSyncErrorMessage(err?.message),
      });
    } finally {
      setIsRetryingSync(false);
    }
  };

  const handleRequestDismissQueueItem = (item: { id: string; type: string; description: string }) => {
    setDismissPinError('');
    setDismissOwnerPin('');
    if (isShopOwner) {
      removePendingSyncItem(item.id);
      setRetryFeedback({
        type: 'success',
        message: `Removed "${item.description}" from the offline queue.`,
      });
      setTimeout(() => setRetryFeedback(null), 6000);
      return;
    }
    setDismissTargetItem(item);
  };

  const handleConfirmOwnerPinDismiss = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dismissTargetItem) return;
    const verification = verifyStoreOwnerPin(dismissOwnerPin, allUsers, masterPin);
    if (!verification.valid) {
      setDismissPinError('Owner/Admin access required — invalid Owner PIN.');
      return;
    }
    removePendingSyncItem(dismissTargetItem.id);
    setRetryFeedback({
      type: 'success',
      message: `Removed stuck "${dismissTargetItem.type}" item with Owner PIN approval.`,
    });
    setDismissTargetItem(null);
    setDismissOwnerPin('');
    setDismissPinError('');
    setTimeout(() => setRetryFeedback(null), 6000);
  };

  // Build breakdown string by record type (e.g. "2 product(s), 1 sale(s)")
  const queueBreakdownText = React.useMemo(() => {
    if (!queuedItems.length) return '';
    const counts: Record<string, number> = {};
    queuedItems.forEach((item) => {
      counts[item.type] = (counts[item.type] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([type, count]) => `${count} ${type}${count === 1 ? '' : 's'}`)
      .join(', ');
  }, [queuedItems]);

  // Specifically track pending sale transactions queued for Cloud Firestore sync
  const pendingSaleItems = React.useMemo(
    () => queuedItems.filter((item) => item.type === 'sale'),
    [queuedItems]
  );
  const pendingSalesCount = pendingSaleItems.length;
  const pendingSalesTotalAmount = React.useMemo(
    () =>
      pendingSaleItems.reduce(
        (sum, item) => sum + (Number(item.data?.grandTotal ?? item.data?.totalAmount) || 0),
        0
      ),
    [pendingSaleItems]
  );

  // Track peak queued sales in the current sync batch so progress animates live as sales upload
  useEffect(() => {
    if (pendingSalesCount > syncBatchTotalSales) {
      setSyncBatchTotalSales(pendingSalesCount);
    } else if (pendingSalesCount === 0 && !isRetryingSync) {
      setSyncBatchTotalSales(0);
    }
  }, [pendingSalesCount, syncBatchTotalSales, isRetryingSync]);

  const batchTotalSales = Math.max(syncBatchTotalSales, pendingSalesCount);
  const syncedSalesInBatch = Math.max(0, batchTotalSales - pendingSalesCount);
  const salesSyncPercent =
    batchTotalSales > 0
      ? Math.round((syncedSalesInBatch / batchTotalSales) * 100)
      : 0;

  const renderPendingSalesProgress = (variant: 'online-queued' | 'offline') => {
    const isOfflineMode = variant === 'offline';
    const hasPendingSales = pendingSalesCount > 0;
    const isSyncingNow = isRetryingSync && hasPendingSales;

    return (
      <div
        className={`mt-2 rounded-xl px-3 py-2 border ${
          isOfflineMode
            ? 'bg-slate-950/90 border-amber-700/40 text-slate-100'
            : 'bg-slate-950/90 border-orange-700/40 text-slate-100'
        }`}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
          <div className="flex items-center gap-1.5 font-bold text-slate-100">
            <Receipt className={`w-3.5 h-3.5 shrink-0 ${hasPendingSales ? 'text-sky-400' : 'text-emerald-400'}`} />
            <span>
              Pending Sale Transactions:{' '}
              <strong className="font-mono tabular-nums text-amber-300">
                {pendingSalesCount}
              </strong>{' '}
              queued
            </span>
            {hasPendingSales && pendingSalesTotalAmount > 0 && (
              <span className="text-[10px] font-mono tabular-nums text-emerald-300 bg-emerald-950/70 border border-emerald-700/50 px-1.5 py-0.5 rounded">
                {formatMoney(pendingSalesTotalAmount)}
              </span>
            )}
          </div>

          <span className="font-mono tabular-nums text-[10px] font-bold text-slate-300">
            {hasPendingSales
              ? isSyncingNow || syncedSalesInBatch > 0
                ? `${syncedSalesInBatch}/${batchTotalSales} synced (${salesSyncPercent}%)`
                : isOfflineMode
                ? `${pendingSalesCount} waiting for network`
                : `${pendingSalesCount} awaiting cloud upload`
              : '0 sales pending'}
          </span>
        </div>

        <div
          role="progressbar"
          aria-label="Pending sale transactions queued for cloud sync"
          aria-valuemin={0}
          aria-valuemax={Math.max(batchTotalSales, 1)}
          aria-valuenow={syncedSalesInBatch}
          className="mt-1.5 w-full h-2 rounded-full bg-slate-800 border border-slate-700/80 overflow-hidden"
        >
          <svg
            className="w-full h-full block"
            viewBox="0 0 100 8"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {hasPendingSales && syncedSalesInBatch === 0 ? (
              <rect
                x="0"
                y="0"
                width="100"
                height="8"
                rx="4"
                className={`${
                  isSyncingNow
                    ? 'fill-sky-400 animate-pulse'
                    : isOfflineMode
                    ? 'fill-amber-400/80'
                    : 'fill-orange-400/85'
                }`}
              />
            ) : (
              <>
                {hasPendingSales && (
                  <rect
                    x="0"
                    y="0"
                    width="100"
                    height="8"
                    rx="4"
                    className="fill-amber-500/25"
                  />
                )}
                <rect
                  x="0"
                  y="0"
                  width={hasPendingSales ? Math.max(salesSyncPercent, 6) : 100}
                  height="8"
                  rx="4"
                  className={hasPendingSales ? 'fill-sky-400 transition-all duration-300' : 'fill-emerald-400'}
                />
              </>
            )}
          </svg>
        </div>
      </div>
    );
  };

  // Proactive alert when millisecond-tie conflicts were deferred via "Resolve Later"
  const renderConflictStrip = () => {
    if (!conflictCount || conflictCount <= 0 || !onOpenConflictAssistant) return null;
    return (
      <aside
        aria-live="polite"
        className={`bg-slate-900 border-b border-amber-500/50 text-slate-100 px-4 py-2 text-xs flex items-center justify-between gap-3 z-40 ${
          compact ? 'rounded-xl my-1 border' : 'w-full'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <GitCompareArrows className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="truncate font-medium">
            <strong className="text-amber-300 font-mono tabular-nums">{conflictCount}</strong>{' '}
            record sync conflict{conflictCount === 1 ? '' : 's'} with matching millisecond timestamps awaiting your comparison.
          </span>
        </div>
        <button
          type="button"
          id="btn-open-conflict-assistant"
          onClick={onOpenConflictAssistant}
          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 transition cursor-pointer"
        >
          Open Conflict Assistant
        </button>
      </aside>
    );
  };

  // Brief success confirmation after all pending records finish syncing
  if (isOnline && pendingCount === 0 && retryFeedback?.type === 'success') {
    return (
      <aside
        aria-live="polite"
        className={`bg-emerald-600 text-white px-4 py-2.5 text-xs font-semibold flex items-center justify-between shadow-lg z-40 border-b border-emerald-500 ${
          compact ? 'rounded-xl my-1' : 'w-full'
        }`}
      >
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
          <span className="font-bold">{retryFeedback.message}</span>
        </div>
        <button
          type="button"
          onClick={() => setRetryFeedback(null)}
          className="text-white/80 hover:text-white p-1 cursor-pointer rounded-lg hover:bg-emerald-700/50 transition"
          aria-label="Dismiss notification"
        >
          <X className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  // Hide the large orange banner during normal online single-item saves while keeping the header Sync Queue pill visible.
  // Only expand it when offline (handled below), when an upload actually fails, quota is exceeded,
  // or when 5+ records remain waiting after a retry failure.
  const hasFailedPendingItem =
    hasSyncFailure || queuedItems.some((item) => failedItemIds.includes(item.id));
  const shouldShowOrangeQueueBanner =
    isQuotaExceeded ||
    hasFailedPendingItem ||
    retryFeedback?.type === 'error' ||
    (pendingCount >= 5 && (syncBackoff.autoPaused || syncBackoff.consecutiveFailures > 0));

  if (isOnline && pendingCount > 0 && shouldShowOrangeQueueBanner) {
    if (isDismissed) {
      return (
        <div
          role="status"
          aria-live="polite"
          onClick={() => setIsDismissed(false)}
          className="fixed bottom-4 right-4 z-50 bg-slate-950/95 border-2 border-orange-500 text-orange-200 px-3.5 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2.5 text-xs font-bold cursor-pointer hover:bg-slate-900 transition select-none backdrop-blur"
          title="You have unsynced local records waiting to upload. Click to expand."
        >
          <UploadCloud className="w-4 h-4 text-orange-400 shrink-0 animate-pulse" />
          <div className="flex flex-col text-left min-w-[140px]">
            <span className="text-[11px] font-black text-orange-300 uppercase tracking-wider flex items-center gap-1.5">
              <span>{pendingCount} Unsynced Record{pendingCount === 1 ? '' : 's'}</span>
              {pendingSalesCount > 0 && (
                <span className="bg-sky-500/20 text-sky-300 border border-sky-500/40 px-1.5 py-0.2 rounded font-mono text-[9px]">
                  {pendingSalesCount} {pendingSalesCount === 1 ? 'sale' : 'sales'}
                </span>
              )}
            </span>
            <span className="text-[10px] text-slate-300 font-medium">Tap to Sync Now (1 Batch)</span>
            {pendingSalesCount > 0 && (
              <div className="mt-1 w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <svg className="w-full h-full block" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
                  <rect
                    x="0"
                    y="0"
                    width={syncedSalesInBatch > 0 ? Math.max(salesSyncPercent, 8) : 100}
                    height="6"
                    rx="3"
                    className={syncedSalesInBatch > 0 ? 'fill-sky-400' : 'fill-orange-400/85'}
                  />
                </svg>
              </div>
            )}
          </div>
          <Maximize2 className="w-3.5 h-3.5 text-orange-400 ml-1 shrink-0" />
        </div>
      );
    }

    return (
      <aside
        aria-live="assertive"
        className={`bg-gradient-to-r from-orange-500 via-amber-500 to-amber-400 text-slate-950 shadow-lg z-40 transition-all border-b-2 border-orange-700/40 ${
          compact ? 'rounded-2xl p-3 my-1.5 border' : 'w-full px-4 py-2.5'
        }`}
      >
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Left Side: Unsynced Records Warning & Breakdown */}
          <div className="flex items-start md:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-950 text-orange-400 flex items-center justify-center shrink-0 shadow-md border border-orange-400/50">
              <AlertTriangle className="w-5 h-5 text-orange-400 animate-pulse" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="bg-slate-950 text-orange-300 px-2.5 py-0.5 rounded-md text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm">
                  <UploadCloud className="w-3.5 h-3.5 text-orange-400" />
                  Unsynced Offline Queue
                </span>

                <h2 className="text-xs sm:text-sm font-black text-slate-950 leading-tight">
                  {pendingCount} unsynced local record{pendingCount === 1 ? '' : 's'} waiting for Cloud upload
                </h2>

                <span className="inline-flex items-center gap-1 bg-slate-950 text-sky-300 px-2 py-0.5 rounded-md text-[11px] font-bold font-mono tabular-nums border border-sky-400/40 shadow-sm">
                  <Receipt className="w-3 h-3 text-sky-400" />
                  {pendingSalesCount} Pending Sale{pendingSalesCount === 1 ? '' : 's'}
                </span>

                {queueBreakdownText && (
                  <span className="inline-flex items-center gap-1 bg-slate-950/15 text-slate-950 px-2 py-0.5 rounded-md text-[11px] font-bold border border-slate-950/20">
                    {queueBreakdownText}
                  </span>
                )}
              </div>

              <p className="text-xs font-semibold text-slate-950/90 mt-1 leading-snug">
                {isQuotaExceeded
                  ? 'Local Cache Mode active (daily Cloud Firestore free read quota reached). Your sales and edits remain 100% safe on this device until quota resets or you push manually after upgrading.'
                  : syncBackoff.autoPaused
                  ? 'Sync stopped after one try to save your quota. Your queued items are 100% safe on this phone until you tap "Sync Now".'
                  : 'Your changes stay safely saved on this phone until you tap "Sync Now" (uploads once in 1 batch to save Firestore writes).'}
              </p>

              {renderPendingSalesProgress('online-queued')}

              {retryFeedback && (
                <div
                  className={`mt-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 ${
                    retryFeedback.type === 'error'
                      ? 'bg-rose-950 text-rose-200 border border-rose-700'
                      : 'bg-emerald-950 text-emerald-200 border border-emerald-700'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{retryFeedback.message}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Side: Force Sync Button, Details Toggle, Cloud Modal, Minimize */}
          <div className="flex items-center gap-2 self-end md:self-center shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => setShowQueueDetails(!showQueueDetails)}
              className="px-2.5 py-1.5 bg-slate-950/15 hover:bg-slate-950/25 text-slate-950 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer border border-slate-950/25"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{showQueueDetails ? 'Hide Queue' : 'View Queue'}</span>
              {showQueueDetails ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            <button
              type="button"
              id="btn-retry-all-pending-syncs"
              onClick={handleRetryAllPendingSyncs}
              disabled={isRetryingSync || !onTriggerSync || isQuotaExceeded}
              className="px-3.5 py-1.5 bg-slate-950 hover:bg-slate-900 text-amber-300 rounded-xl text-xs font-black transition flex items-center gap-1.5 shadow-md active:scale-95 cursor-pointer disabled:opacity-60 border border-amber-400/50"
              title={
                isQuotaExceeded
                  ? 'Paused while Firestore daily free quota is reached; records are safe in Local Cache Mode'
                  : 'Force immediate upload of all queued offline records to Cloud Firestore'
              }
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRetryingSync ? 'animate-spin' : ''}`} />
              <span>
                {isQuotaExceeded
                  ? `Saved Locally (${pendingCount})`
                  : isRetryingSync
                  ? 'Uploading Once...'
                  : `Sync Now — Try Once (${pendingCount})`}
              </span>
            </button>

            {onOpenCloudSync && (
              <button
                type="button"
                onClick={onOpenCloudSync}
                className="hidden sm:inline-flex px-2.5 py-1.5 bg-white/40 hover:bg-white/60 text-slate-950 rounded-xl text-xs font-bold transition border border-slate-950/20 cursor-pointer"
              >
                Sync Center
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsDismissed(true)}
              className="p-1.5 text-slate-950 hover:text-black hover:bg-amber-700/30 rounded-xl transition font-black cursor-pointer"
              title="Minimize notification"
              aria-label="Minimize notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Expanded Pending Sync Queue Details Drawer */}
        {showQueueDetails && queuedItems.length > 0 && (
          <div className="mt-3 pt-2.5 border-t border-amber-900/25 max-h-64 overflow-y-auto space-y-2 text-xs">
            <div className="flex items-center justify-between text-xs font-bold text-slate-950 gap-2 flex-wrap">
              <span>Unsynced records in local pendingSyncQueue:</span>
              <span className="font-mono bg-slate-950 text-amber-300 px-2 py-0.5 rounded text-[10px]">
                Pending: {queuedItems.length}
              </span>
            </div>

            {dismissTargetItem && (
              <form
                onSubmit={handleConfirmOwnerPinDismiss}
                className="bg-slate-950 text-slate-100 border border-rose-500/50 rounded-xl p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-rose-300 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    Owner PIN Required to Remove Stuck Queue Item
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDismissTargetItem(null);
                      setDismissOwnerPin('');
                      setDismissPinError('');
                    }}
                    className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                    aria-label="Cancel remove"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-slate-300 truncate">
                  {dismissTargetItem.type}: {dismissTargetItem.description}
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    value={dismissOwnerPin}
                    onChange={(e) => {
                      setDismissOwnerPin(e.target.value.replace(/\D/g, '').slice(0, 8));
                      if (dismissPinError) setDismissPinError('');
                    }}
                    placeholder="Enter Owner PIN"
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    Confirm Remove
                  </button>
                </div>
                {dismissPinError && (
                  <p className="text-[11px] font-semibold text-rose-400">{dismissPinError}</p>
                )}
              </form>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {queuedItems.slice(0, 50).map((item) => {
                const isRestricted = isOwnerOnlyPendingSyncItem(item);
                return (
                  <div
                    key={item.id}
                    className={`bg-slate-950/95 text-slate-200 p-2.5 rounded-xl border text-[11px] flex items-center justify-between gap-2 shadow-sm ${
                      isRestricted ? 'border-rose-500/60' : 'border-amber-500/40'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-orange-300 uppercase text-[9px] tracking-wider">
                          {item.type}{item.data?._deleted ? ' (Delete)' : ''}
                        </span>
                        {isRestricted && (
                          <span className="px-1.5 py-0.2 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9px] font-bold">
                            Owner Only
                          </span>
                        )}
                      </div>
                      <span className="truncate block font-medium text-slate-100">
                        {item.description}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[9px] text-slate-400 font-mono">
                        {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRequestDismissQueueItem(item)}
                        className="p-1 rounded-lg bg-slate-800 hover:bg-rose-600/80 text-slate-300 hover:text-white transition cursor-pointer"
                        title={isShopOwner ? 'Dismiss / Remove from queue' : 'Owner PIN required to remove'}
                        aria-label={`Remove ${item.description}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {queuedItems.length > 50 && (
              <p className="text-[11px] text-slate-950 font-bold text-center pt-1">
                + {queuedItems.length - 50} more records queued safely on this device
              </p>
            )}
          </div>
        )}
      </aside>
    );
  }

  // Connection Restored Success Banner (Temporary when transitioning from offline -> online with empty queue)
  if (showReconnectedBanner) {
    return (
      <aside
        aria-live="polite"
        className={`bg-emerald-600 text-white px-4 py-2.5 text-xs font-semibold flex items-center justify-between shadow-lg z-40 transition-all duration-300 animate-in fade-in slide-in-from-top-2 border-b border-emerald-500 ${
          compact ? 'rounded-xl my-1' : 'w-full'
        }`}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="flex items-center gap-1.5 bg-white/20 text-white px-2.5 py-1 rounded-full text-xs font-bold tracking-wide">
            <Wifi className="w-3.5 h-3.5 text-white animate-pulse" /> Connection Re-established
          </span>
          <span className="font-semibold text-white text-xs sm:text-sm">
            Internet connection is back! Tap Sync Now whenever you want to upload queued changes in one batch.
          </span>
        </div>
        <button
          onClick={() => setShowReconnectedBanner(false)}
          className="text-white/80 hover:text-white p-1 font-bold text-xs cursor-pointer ml-3 rounded-lg hover:bg-emerald-700/50 transition"
          title="Dismiss"
          aria-label="Dismiss banner"
        >
          <X className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  // If online and queue is empty, still show deferred conflict strip if any conflicts remain
  if (isOnline) {
    return renderConflictStrip();
  }

  // When offline and user minimized the full top banner, show a persistent floating indicator
  if (isDismissed) {
    return (
      <div
        role="status"
        aria-live="polite"
        onClick={() => setIsDismissed(false)}
        className="fixed bottom-4 right-4 z-50 bg-slate-950/95 border-2 border-amber-500/90 text-amber-300 px-3.5 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2.5 text-xs font-bold cursor-pointer hover:bg-slate-900 transition group select-none backdrop-blur"
        title="You are currently offline. Click to expand full details."
      >
        <div className="relative">
          <WifiOff className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />
          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-400 animate-ping" />
        </div>
        <div className="flex flex-col text-left">
          <span className="text-[11px] font-black text-amber-300 uppercase tracking-wider">Currently Offline</span>
          <span className="text-[10px] text-amber-200/90 font-medium">
            {pendingSalesCount > 0
              ? `${pendingSalesCount} pending sale${pendingSalesCount === 1 ? '' : 's'} queued for sync`
              : 'Actions will sync once re-connected'}
          </span>
        </div>
        {pendingCount > 0 && (
          <span className="bg-amber-500 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-full font-mono ml-1">
            {pendingCount}
          </span>
        )}
        <Maximize2 className="w-3.5 h-3.5 text-amber-400/80 group-hover:text-amber-300 ml-1 shrink-0" />
      </div>
    );
  }

  // Full, prominent Offline Warning & Sync Notification Banner
  return (
    <aside
      aria-live="assertive"
      className={`bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 text-slate-950 shadow-lg z-40 transition-all border-b-2 border-amber-600/50 ${
        compact ? 'rounded-2xl p-3 my-1.5 border' : 'w-full px-4 py-2.5'
      }`}
    >
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Left Side: Status Icon, Title & Explicit Sync Notification */}
        <div className="flex items-start md:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-slate-950 text-amber-400 flex items-center justify-center shrink-0 shadow-md border border-amber-400/50 animate-pulse">
            <WifiOff className="w-5 h-5 text-amber-400" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="bg-slate-950 text-amber-300 px-2.5 py-0.5 rounded-md text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping inline-block" />
                Offline Mode
              </span>

              <h2 className="text-xs sm:text-sm font-black text-slate-950 leading-tight">
                You are currently offline.
              </h2>

              <span className="inline-flex items-center gap-1 bg-amber-600/25 text-slate-950 px-2 py-0.5 rounded-md text-[11px] font-bold border border-amber-700/30">
                <HardDrive className="w-3.5 h-3.5 text-slate-900" />
                Actions saved locally on this device
              </span>

              {pendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowQueueDetails(!showQueueDetails)}
                  className="inline-flex items-center gap-1.5 bg-slate-950 text-amber-300 px-2.5 py-0.5 rounded-md text-[11px] font-bold border border-amber-400/40 hover:bg-slate-900 transition cursor-pointer shadow-sm"
                  title="View actions waiting to sync"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{pendingCount} action{pendingCount === 1 ? '' : 's'} queued to sync</span>
                  {showQueueDetails ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
              )}

              <span className="inline-flex items-center gap-1 bg-slate-950 text-sky-300 px-2 py-0.5 rounded-md text-[11px] font-bold font-mono tabular-nums border border-sky-400/40 shadow-sm">
                <Receipt className="w-3 h-3 text-sky-400" />
                {pendingSalesCount} Pending Sale{pendingSalesCount === 1 ? '' : 's'}
              </span>

              {isSimulated && (
                <span className="bg-purple-950 text-purple-200 px-2 py-0.5 rounded-md text-[10px] font-bold">
                  Simulated
                </span>
              )}
            </div>

            <p className="text-xs sm:text-xs font-semibold text-slate-950 mt-1 leading-snug">
              Any actions performed (sales, inventory edits, customer updates, expenses) will only sync once a stable connection is re-established.
            </p>

            {(pendingSalesCount > 0 || pendingCount > 0) && renderPendingSalesProgress('offline')}
          </div>
        </div>

        {/* Right Side: Reconnect Check Button, Simulator Toggle & Minimize */}
        <div className="flex items-center gap-2 self-end md:self-center shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleManualCheck}
            disabled={isChecking}
            className="px-3 py-1.5 bg-slate-950 hover:bg-slate-900 text-amber-300 rounded-xl text-xs font-black transition flex items-center gap-1.5 shadow-md active:scale-95 cursor-pointer disabled:opacity-60 border border-amber-400/40"
            title="Test if network connection has recovered"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
            <span>{isChecking ? 'Testing...' : 'Check Connection'}</span>
          </button>

          {isSimulated ? (
            <button
              type="button"
              onClick={toggleSimulatedOffline}
              className="px-2.5 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
              title="End simulated offline test and return to online state"
            >
              Go Online
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleSimulatedOffline}
              className="hidden sm:inline-flex px-2 py-1 bg-amber-600/30 hover:bg-amber-600/40 text-slate-900 rounded-lg text-[10px] font-bold transition border border-amber-700/20 cursor-pointer"
              title="Simulate offline state to test local queue and visual indicators"
            >
              Simulate Off
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsDismissed(true)}
            className="p-1.5 text-slate-950 hover:text-black hover:bg-amber-600/40 rounded-xl transition font-black cursor-pointer"
            title="Minimize banner (floating offline indicator remains active)"
            aria-label="Minimize banner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Expanded Sync Queue Details Drawer */}
      {showQueueDetails && queuedItems.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-amber-700/30 max-h-52 overflow-y-auto space-y-2 text-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-950">
            <span>Actions queued locally (will sync once connection is restored):</span>
            <span className="font-mono bg-slate-950 text-amber-300 px-2 py-0.5 rounded text-[10px]">
              Total: {queuedItems.length}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {queuedItems.slice(0, 9).map((item) => (
              <div
                key={item.id}
                className="bg-slate-950/95 text-slate-200 p-2.5 rounded-xl border border-amber-500/30 text-[11px] flex items-center justify-between gap-2 shadow-sm"
              >
                <div className="min-w-0">
                  <span className="font-bold text-amber-300 uppercase text-[9px] tracking-wider block">
                    {item.type}
                  </span>
                  <span className="truncate block font-medium text-slate-100">
                    {item.description}
                  </span>
                </div>
                <span className="text-[9px] text-slate-400 font-mono shrink-0">
                  {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
          {queuedItems.length > 9 && (
            <p className="text-[11px] text-slate-950 font-bold text-center pt-1">
              + {queuedItems.length - 9} more actions stored safely in local memory
            </p>
          )}
        </div>
      )}
    </aside>
  );
};
