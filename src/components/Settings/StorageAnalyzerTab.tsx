import React, { useEffect, useMemo, useState } from 'react';
import {
  HardDrive,
  Trash2,
  RefreshCw,
  CheckCircle2,
  Database,
  ShieldCheck,
  X,
  ArrowLeft,
  ArrowUpRight,
  Loader2,
} from 'lucide-react';
import { getAllKeysFromIDB } from '../../utils/idbStorage';
import {
  clearTransientLocalCaches,
  offloadHeavyLocalStorageToIDB,
  STORAGE_USAGE_UPDATED_EVENT,
} from '../../utils/safeStorage';

interface StorageAnalyzerTabProps {
  activeStoreId: string;
  storeName: string;
  counts: {
    products: number;
    sales: number;
    customers: number;
    suppliers: number;
    expenses: number;
    staff: number;
    offers: number;
    stockAudits: number;
    badStock: number;
  };
  onClose?: () => void;
  isSuperAdmin?: boolean;
}

interface StorageBucket {
  label: string;
  bytes: number;
  keysCount: number;
  colorClass: string;
}

const TEMP_CACHE_KEY_PATTERNS = [
  'rofani_cloud_sync_cache',
  'rofani_sync_history',
  'retail_pos_scan_logs',
  'retail_pos_ai_cache',
  'retail_pos_search_cache',
  'retail_pos_sync_conflicts',
  'retail_pos_barcode_scan_logs',
  'retail_pos_ai_messages',
];

function formatKb(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const StorageAnalyzerTab: React.FC<StorageAnalyzerTabProps> = ({
  activeStoreId,
  storeName,
  counts,
  onClose,
  isSuperAdmin = false,
}) => {
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [browserQuota, setBrowserQuota] = useState<{ usage: number; quota: number } | null>(null);
  const [idbKeyCount, setIdbKeyCount] = useState<number | null>(null);
  const [isOffloading, setIsOffloading] = useState(false);
  const [clearFeedback, setClearFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    const handleUsageUpdated = () => setRefreshNonce((n) => n + 1);
    window.addEventListener(STORAGE_USAGE_UPDATED_EVENT, handleUsageUpdated);
    return () => window.removeEventListener(STORAGE_USAGE_UPDATED_EVENT, handleUsageUpdated);
  }, []);

  useEffect(() => {
    let active = true;
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          if (active && typeof est.usage === 'number' && typeof est.quota === 'number') {
            setBrowserQuota({ usage: est.usage, quota: est.quota });
          }
        })
        .catch(() => {});
    }
    getAllKeysFromIDB()
      .then((keys) => {
        if (active) setIdbKeyCount(keys.length);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [refreshNonce]);

  const analysis = useMemo(() => {
    const storeSuffix = `_${activeStoreId}`;
    let totalLsBytes = 0;
    let storeScopedBytes = 0;
    let tempCacheBytes = 0;
    let tempCacheKeys = 0;
    const keyEntries: Array<{ key: string; bytes: number }> = [];

    const bucketsMap = {
      catalog: { label: 'Products & Inventory', bytes: 0, keysCount: 0, colorClass: 'bg-emerald-500' },
      sales: { label: 'Sales & Receipts', bytes: 0, keysCount: 0, colorClass: 'bg-sky-500' },
      contacts: { label: 'Customers, Suppliers & Staff', bytes: 0, keysCount: 0, colorClass: 'bg-indigo-500' },
      settings: { label: 'Store Settings & Protection', bytes: 0, keysCount: 0, colorClass: 'bg-amber-500' },
      caches: { label: 'Temporary Sync / Search Caches', bytes: 0, keysCount: 0, colorClass: 'bg-slate-400' },
      other: { label: 'Other App State', bytes: 0, keysCount: 0, colorClass: 'bg-purple-500' },
    };

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        const val = localStorage.getItem(k) || '';
        const bytes = (k.length + val.length) * 2;
        totalLsBytes += bytes;
        keyEntries.push({ key: k, bytes });

        const belongsToStore =
          k.includes(storeSuffix) ||
          k.includes(activeStoreId) ||
          !k.includes('_store-');
        if (belongsToStore) {
          storeScopedBytes += bytes;
        }

        const kl = k.toLowerCase();
        const isTemp = TEMP_CACHE_KEY_PATTERNS.some((pat) => kl.includes(pat));
        if (isTemp) {
          tempCacheBytes += bytes;
          tempCacheKeys += 1;
          bucketsMap.caches.bytes += bytes;
          bucketsMap.caches.keysCount += 1;
        } else if (
          kl.includes('product') ||
          kl.includes('stock') ||
          kl.includes('restock') ||
          kl.includes('offer')
        ) {
          bucketsMap.catalog.bytes += bytes;
          bucketsMap.catalog.keysCount += 1;
        } else if (kl.includes('transaction') || kl.includes('sale') || kl.includes('draft')) {
          bucketsMap.sales.bytes += bytes;
          bucketsMap.sales.keysCount += 1;
        } else if (kl.includes('customer') || kl.includes('supplier') || kl.includes('staff') || kl.includes('user')) {
          bucketsMap.contacts.bytes += bytes;
          bucketsMap.contacts.keysCount += 1;
        } else if (kl.includes('setting') || kl.includes('feature') || kl.includes('control')) {
          bucketsMap.settings.bytes += bytes;
          bucketsMap.settings.keysCount += 1;
        } else {
          bucketsMap.other.bytes += bytes;
          bucketsMap.other.keysCount += 1;
        }
      }
    } catch {
      // Ignore storage access restriction
    }

    const buckets: StorageBucket[] = Object.values(bucketsMap);
    const largestKeys = [...keyEntries].sort((a, b) => b.bytes - a.bytes).slice(0, 6);
    const lsLimitBytes = 5 * 1024 * 1024; // Typical 5MB localStorage ceiling
    const lsPct = Math.min(100, Math.round((totalLsBytes / lsLimitBytes) * 100));

    return {
      totalLsBytes,
      storeScopedBytes,
      tempCacheBytes,
      tempCacheKeys,
      buckets,
      largestKeys,
      lsLimitBytes,
      lsPct,
    };
  }, [activeStoreId, refreshNonce]);

  const handleClearTempCaches = () => {
    const res = clearTransientLocalCaches();
    setRefreshNonce((n) => n + 1);
    setClearFeedback(
      res.clearedCount > 0
        ? `Cleared ${res.clearedCount} temporary cache entries (${res.freedKb} KB freed). Store records and settings stay intact.`
        : 'Temporary caches are already clean. All store sales, stock, and settings remain untouched.'
    );
  };

  const handleOffloadHeavyCache = async () => {
    setIsOffloading(true);
    try {
      const res = await offloadHeavyLocalStorageToIDB({ forceAllCollections: true });
      setRefreshNonce((n) => n + 1);
      setClearFeedback(
        res.offloadedCount > 0 || res.freedKb > 0
          ? `Moved ${res.offloadedCount} heavy dataset(s) safely into IndexedDB (${res.freedKb} KB freed from localStorage). Remaining localStorage: ${res.remainingUsedKb} KB.`
          : 'Heavy datasets are already stored safely in IndexedDB. Store Settings have plenty of localStorage headroom.'
      );
    } finally {
      setIsOffloading(false);
    }
  };

  const quotaPct = browserQuota && browserQuota.quota > 0
    ? Math.min(100, Math.round((browserQuota.usage / browserQuota.quota) * 100))
    : 0;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-5 text-slate-100 shadow-2xl">
      {/* Sticky Header with Refresh + Prominent Close (×) */}
      <div className="sticky top-0 z-10 -mx-4 sm:-mx-5 -mt-4 sm:-mt-5 px-4 sm:px-5 pt-4 sm:pt-5 pb-3.5 bg-slate-900/95 backdrop-blur-sm border-b border-slate-800 rounded-t-2xl flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5 text-sky-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-white">Store Storage Analyzer</h3>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              Offline cache &amp; local database breakdown for <strong className="text-slate-200">{storeName}</strong>
              {isSuperAdmin && (
                <>
                  {' '}
                  <span className="font-mono text-sky-400">({activeStoreId})</span>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setRefreshNonce((n) => n + 1)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
            title="Recalculate storage usage"
            aria-label="Recalculate storage usage"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600/20 border border-slate-700 hover:border-rose-500/40 text-slate-200 hover:text-rose-200 transition cursor-pointer"
              title="Close Store Storage Analyzer"
              aria-label="Close Store Storage Analyzer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {clearFeedback && (
        <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-700/60 text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{clearFeedback}</span>
        </div>
      )}

      {/* LocalStorage + IndexedDB Capacity Bars */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-200">LocalStorage Cache Footprint</span>
            <span className="font-mono font-bold text-sky-400">
              {formatKb(analysis.totalLsBytes)} / 5.00 MB ({analysis.lsPct}%)
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${
                analysis.lsPct > 80 ? 'bg-rose-500' : analysis.lsPct > 55 ? 'bg-amber-500' : 'bg-sky-500'
              }`}
              style={{ width: `${Math.max(2, analysis.lsPct)}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-400">
            Active Store Estimate: <strong className="text-slate-200 font-mono">{formatKb(analysis.storeScopedBytes)}</strong>
          </p>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-200">Browser Persistent Quota (IDB + Cache)</span>
            <span className="font-mono font-bold text-emerald-400">
              {browserQuota ? `${formatKb(browserQuota.usage)} (${quotaPct}%)` : 'Calculating...'}
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all"
              style={{ width: `${Math.max(2, quotaPct)}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-400 flex items-center justify-between gap-2">
            <span>
              Available Quota: <strong className="text-slate-200 font-mono">{browserQuota ? formatKb(browserQuota.quota) : 'Browser managed'}</strong>
            </span>
            {idbKeyCount !== null && (
              <span className="font-mono text-emerald-400">{idbKeyCount} IDB keys</span>
            )}
          </p>
        </div>
      </div>

      {/* Store Collection Record Counts */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
          <Database className="w-4 h-4 text-emerald-400" />
          <span>Active Store Collections ({isSuperAdmin ? activeStoreId : storeName})</span>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 text-center">
          {[
            { label: 'Products', value: counts.products },
            { label: 'Sales', value: counts.sales },
            { label: 'Customers', value: counts.customers },
            { label: 'Suppliers', value: counts.suppliers },
            { label: 'Expenses', value: counts.expenses },
            { label: 'Staff', value: counts.staff },
            { label: 'Offers', value: counts.offers },
            { label: 'Audits', value: counts.stockAudits },
            { label: 'Bad Stock', value: counts.badStock },
          ].map((stat) => (
            <div key={stat.label} className="bg-slate-900 border border-slate-800 rounded-xl p-2">
              <div className="text-sm font-black font-mono text-white">{stat.value}</div>
              <div className="text-[10px] text-slate-400 truncate">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5">
          <div className="text-xs font-bold text-slate-200 mb-1">Storage Breakdown by Module</div>
          {analysis.buckets.map((bucket) => (
            <div key={bucket.label} className="flex items-center justify-between text-xs py-1 border-b border-slate-800/60 last:border-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${bucket.colorClass}`} />
                <span className="text-slate-300 truncate">{bucket.label}</span>
              </div>
              <span className="font-mono text-slate-200 font-bold shrink-0">
                {formatKb(bucket.bytes)} <span className="text-slate-500 text-[10px]">({bucket.keysCount})</span>
              </span>
            </div>
          ))}
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5">
          <div className="text-xs font-bold text-slate-200 mb-1">Largest Cached Keys</div>
          {analysis.largestKeys.length === 0 ? (
            <div className="text-xs text-slate-500 py-4 text-center">No cached keys present.</div>
          ) : (
            analysis.largestKeys.map((entry) => (
              <div key={entry.key} className="flex items-center justify-between text-[11px] py-1 border-b border-slate-800/60 last:border-0 gap-2">
                <span className="font-mono text-slate-400 truncate">{entry.key}</span>
                <span className="font-mono text-sky-300 font-bold shrink-0">{formatKb(entry.bytes)}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Safe Cleanup & IndexedDB Offload Actions */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-xs">
            <div className="font-bold text-white">Safe Cache Cleanup &amp; IndexedDB Offload</div>
            <p className="text-slate-400 text-[11px] mt-0.5">
              Move heavy catalog/sales/backup caches out of 5MB <code className="text-sky-300">localStorage</code> into persistent IndexedDB, or clear temporary sync &amp; scan logs ({analysis.tempCacheKeys} keys • {formatKb(analysis.tempCacheBytes)}). Store Settings and all business data stay intact.
            </p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleOffloadHeavyCache}
            disabled={isOffloading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-extrabold transition cursor-pointer"
          >
            {isOffloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
            <span>{isOffloading ? 'Moving to IndexedDB...' : 'Offload Heavy Cache to IndexedDB'}</span>
          </button>
          <button
            type="button"
            onClick={handleClearTempCaches}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Temporary Caches Only</span>
          </button>
        </div>
      </div>

      {/* Bottom Sticky Back / Close Bar */}
      {onClose && (
        <div className="sticky bottom-0 z-10 -mx-4 sm:-mx-5 -mb-4 sm:-mb-5 px-4 sm:px-5 py-3 bg-slate-900/95 backdrop-blur-sm border-t border-slate-800 rounded-b-2xl flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-extrabold transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>
        </div>
      )}
    </div>
  );
};

