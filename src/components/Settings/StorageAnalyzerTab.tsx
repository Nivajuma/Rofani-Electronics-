import React, { useEffect, useMemo, useState } from 'react';
import {
  HardDrive,
  Trash2,
  RefreshCw,
  CheckCircle2,
  Database,
  ShieldCheck,
  X,
} from 'lucide-react';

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
  const [clearFeedback, setClearFeedback] = useState<string | null>(null);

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
    let clearedCount = 0;
    let freedBytes = 0;
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        const kl = k.toLowerCase();
        if (TEMP_CACHE_KEY_PATTERNS.some((pat) => kl.includes(pat))) {
          const val = localStorage.getItem(k) || '';
          freedBytes += (k.length + val.length) * 2;
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => {
        localStorage.removeItem(k);
        clearedCount += 1;
      });
    } catch {
      // Ignore
    }
    setRefreshNonce((n) => n + 1);
    setClearFeedback(
      clearedCount > 0
        ? `Cleared ${clearedCount} temporary cache entries (${formatKb(freedBytes)} freed). Store records were preserved safely.`
        : 'Temporary caches are already clean. All store sales and stock records remain untouched.'
    );
  };

  const quotaPct = browserQuota && browserQuota.quota > 0
    ? Math.min(100, Math.round((browserQuota.usage / browserQuota.quota) * 100))
    : 0;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-5 text-slate-100">
      <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5 text-sky-400" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-white">Store Storage Analyzer</h3>
            <p className="text-xs text-slate-400 mt-0.5">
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
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
            title="Recalculate storage usage"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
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
          <p className="text-[11px] text-slate-400">
            Available Quota: <strong className="text-slate-200 font-mono">{browserQuota ? formatKb(browserQuota.quota) : 'Browser managed'}</strong>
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

      {/* Safe Temp Cache Clear Action */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-xs">
            <div className="font-bold text-white">Safe Cache Cleanup</div>
            <p className="text-slate-400 text-[11px] mt-0.5">
              Clears temporary sync logs, AI response caches, and scan logs ({analysis.tempCacheKeys} keys •{' '}
              {formatKb(analysis.tempCacheBytes)}). Your sales, inventory, customers, and settings stay intact.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleClearTempCaches}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold transition cursor-pointer shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Clear Temporary Caches Only</span>
        </button>
      </div>
    </div>
  );
};
