import React from 'react';
import { RefreshCw, Sparkles, Clock, X } from 'lucide-react';
import { APP_VERSION_TAG } from '../../utils/appVersion';

interface AppUpdateBannerProps {
  latestVersion?: string | null;
  isRefreshing?: boolean;
  autoUpdating?: boolean;
  pendingQueueCount?: number;
  isBusy?: boolean;
  compact?: boolean;
  onRefreshNow: () => void;
  onDismiss: () => void;
}

export const AppUpdateBanner: React.FC<AppUpdateBannerProps> = ({
  latestVersion,
  isRefreshing = false,
  autoUpdating = false,
  pendingQueueCount = 0,
  isBusy = false,
  compact = false,
  onRefreshNow,
  onDismiss,
}) => {
  const versionText =
    latestVersion && latestVersion !== APP_VERSION_TAG.replace(/^v/, '')
      ? `v${latestVersion.replace(/^v/, '')}`
      : 'new build';

  // Slim dark-mode auto-update toast when queue is empty and user is idle
  if (autoUpdating || isRefreshing) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="bg-slate-900 border-b border-sky-500/40 px-3 py-1.5 text-[11px] flex items-center justify-center gap-2 text-sky-200 shadow-sm"
      >
        <RefreshCw className="w-3.5 h-3.5 text-sky-400 animate-spin shrink-0" />
        <span className="font-bold truncate">Updating to latest Rofani POS...</span>
      </div>
    );
  }

  // Compact dark-mode pill when offline uploads are queued or checkout/modal is open
  if (pendingQueueCount > 0 || isBusy) {
    const label =
      pendingQueueCount > 0
        ? `New version ready — Syncs after upload (${pendingQueueCount})`
        : 'New version ready — Syncs after upload';
    return (
      <div
        role="status"
        aria-live="polite"
        className="bg-slate-900 border-b border-amber-500/35 px-3 py-1.5 flex items-center justify-between gap-2 shadow-sm"
      >
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-950/70 border border-amber-600/45 text-amber-200 text-[11px] font-bold min-w-0">
          <Clock className="w-3 h-3 text-amber-400 shrink-0" />
          <span className="truncate">{pendingQueueCount > 0 ? label : 'New version ready — Updates when idle'}</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss update pill"
          title="Dismiss"
          className="p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  if (compact) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="bg-slate-900 border border-sky-500/40 rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 shadow-sm"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-100 truncate">
              Update Ready ({versionText})
            </p>
            <p className="text-[10px] text-slate-400 truncate">
              Saves active draft &amp; store data first
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onRefreshNow}
            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Update Now</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss update notice"
            title="Dismiss"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-slate-900 border-b border-sky-500/35 px-4 py-2 text-xs flex items-center justify-between gap-3 shadow-sm"
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/35 text-sky-300 font-bold text-[11px] shrink-0">
          <Sparkles className="w-3 h-3" />
          <span>Update Ready</span>
        </span>
        <span className="text-slate-200 font-medium">
          A newer version of Rofani POS ({versionText}) is ready. Your current cart draft and store data will be saved before reloading.
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onRefreshNow}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Update Now</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss update notice"
          title="Dismiss update notice"
          className="p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
