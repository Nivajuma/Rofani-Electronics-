import React from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { APP_VERSION_TAG } from '../../utils/appVersion';

interface AppUpdateBannerProps {
  latestVersion?: string | null;
  isRefreshing?: boolean;
  compact?: boolean;
  onRefreshNow: () => void;
  onDismiss: () => void;
}

export const AppUpdateBanner: React.FC<AppUpdateBannerProps> = ({
  latestVersion,
  isRefreshing = false,
  compact = false,
  onRefreshNow,
  onDismiss,
}) => {
  const versionText =
    latestVersion && latestVersion !== APP_VERSION_TAG.replace(/^v/, '')
      ? `v${latestVersion.replace(/^v/, '')}`
      : 'new build';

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
              Update Available ({versionText})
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
            disabled={isRefreshing}
            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Updating...' : 'Refresh Now'}</span>
          </button>
          {!isRefreshing && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss update notice"
              title="Dismiss"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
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
          <span>Update Available</span>
        </span>
        <span className="text-slate-200 font-medium">
          A newer version of Rofani POS ({versionText}) is ready. Your current cart draft and store data will be saved before reloading.
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onRefreshNow}
          disabled={isRefreshing}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'Saving & Refreshing...' : 'Refresh Now'}</span>
        </button>
        {!isRefreshing && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss update notice"
            title="Dismiss update notice"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
