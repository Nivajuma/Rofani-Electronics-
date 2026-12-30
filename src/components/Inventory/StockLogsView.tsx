import React, { useMemo, useState } from 'react';
import {
  ClipboardList,
  RefreshCw,
  Filter,
  User as UserIcon,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  ShieldAlert,
  X,
} from 'lucide-react';
import { StockLogAction, StockLogEntry, User } from '../../types';
import { fetchStockLogsFromCloud } from '../../lib/cloudSync';

interface StockLogsViewProps {
  logs: StockLogEntry[];
  allUsers?: User[];
  currentUser?: User;
  activeStoreId?: string;
  canViewAllStockLogs: boolean;
  onMergeRemoteLogs?: (remoteLogs: StockLogEntry[]) => void;
}

const ACTION_OPTIONS: Array<'All' | StockLogAction> = [
  'All',
  'Stock Count',
  'Quick Restock',
  'Return',
  'Adjustment',
];

const ACTION_BADGE_STYLES: Record<StockLogAction, string> = {
  'Stock Count': 'bg-sky-950/80 border-sky-700/60 text-sky-300',
  'Quick Restock': 'bg-emerald-950/80 border-emerald-700/60 text-emerald-300',
  Return: 'bg-amber-950/80 border-amber-700/60 text-amber-300',
  Adjustment: 'bg-indigo-950/80 border-indigo-700/60 text-indigo-300',
};

function getLocalDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso || '').slice(0, 10);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso || '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const StockLogsView: React.FC<StockLogsViewProps> = ({
  logs,
  allUsers = [],
  currentUser,
  activeStoreId,
  canViewAllStockLogs,
  onMergeRemoteLogs,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>('all');
  const [selectedAction, setSelectedAction] = useState<'All' | StockLogAction>('All');
  const [remoteLogs, setRemoteLogs] = useState<StockLogEntry[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastFetchedLabel, setLastFetchedLabel] = useState<string>('');

  const scopedLogs = useMemo(() => {
    const map = new Map<string, StockLogEntry>();
    for (const entry of remoteLogs) {
      if (entry && entry.id) map.set(entry.id, entry);
    }
    for (const entry of logs) {
      if (entry && entry.id && !map.has(entry.id)) map.set(entry.id, entry);
    }
    const merged = Array.from(map.values()).sort(
      (a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
    );
    if (canViewAllStockLogs) return merged;
    if (!currentUser?.id) return [];
    return merged.filter((entry) => entry.workerId === currentUser.id);
  }, [logs, remoteLogs, canViewAllStockLogs, currentUser?.id]);

  const workerOptions = useMemo(() => {
    const byId = new Map<string, string>();
    for (const u of allUsers) {
      if (u?.id) byId.set(u.id, u.name || u.email || u.id);
    }
    if (canViewAllStockLogs) {
      for (const entry of scopedLogs) {
        if (entry.workerId && !byId.has(entry.workerId)) {
          byId.set(entry.workerId, entry.workerName || entry.workerId);
        }
      }
    }
    return Array.from(byId.entries()).map(([id, name]) => ({ id, name }));
  }, [allUsers, scopedLogs, canViewAllStockLogs]);

  const filteredLogs = useMemo(() => {
    return scopedLogs.filter((entry) => {
      if (selectedDate && getLocalDateKey(entry.timestamp) !== selectedDate) return false;
      if (canViewAllStockLogs && selectedWorkerId !== 'all' && entry.workerId !== selectedWorkerId) {
        return false;
      }
      if (selectedAction !== 'All' && entry.action !== selectedAction) return false;
      return true;
    });
  }, [scopedLogs, selectedDate, selectedWorkerId, selectedAction, canViewAllStockLogs]);

  const hasActiveFilters =
    Boolean(selectedDate) ||
    (canViewAllStockLogs && selectedWorkerId !== 'all') ||
    selectedAction !== 'All';

  const [hasMoreLogs, setHasMoreLogs] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const handleRefreshFromCloud = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      const pageSize = 40;
      const fetched = await fetchStockLogsFromCloud(
        activeStoreId,
        canViewAllStockLogs
          ? { maxItems: pageSize, allowManual: true }
          : currentUser?.id
          ? { workerId: currentUser.id, maxItems: pageSize, allowManual: true }
          : { maxItems: pageSize, allowManual: true }
      );
      setRemoteLogs(fetched);
      setHasMoreLogs(canViewAllStockLogs && fetched.length >= pageSize);
      if (onMergeRemoteLogs && fetched.length > 0) {
        onMergeRemoteLogs(fetched);
      }
      setLastFetchedLabel(
        new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleLoadOlderLogs = async () => {
    if (isLoadingMore || !canViewAllStockLogs) return;
    const oldest = remoteLogs[remoteLogs.length - 1]?.timestamp;
    if (!oldest) return;
    setIsLoadingMore(true);
    try {
      const pageSize = 40;
      const older = await fetchStockLogsFromCloud(activeStoreId, {
        maxItems: pageSize,
        beforeTimestamp: oldest,
        allowManual: true,
      });
      setRemoteLogs((prev) => {
        const seen = new Set(prev.map((l) => l.id));
        return [...prev, ...older.filter((l) => !seen.has(l.id))];
      });
      setHasMoreLogs(older.length >= pageSize);
      if (onMergeRemoteLogs && older.length > 0) {
        onMergeRemoteLogs(older);
      }
    } finally {
      setIsLoadingMore(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-sky-950 border border-sky-800 text-sky-400 rounded-xl shrink-0">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-extrabold text-base text-slate-100">
                {canViewAllStockLogs ? 'All Workers Stock Logs' : 'My Stock Logs'}
              </h2>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-slate-300">
                {filteredLogs.length} entries
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Read-only audit log of stock counts, quick restocks, returns, and adjustments.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!canViewAllStockLogs && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1.5 rounded-xl bg-amber-950/60 border border-amber-700/50 text-amber-300">
              <ShieldAlert className="w-3.5 h-3.5" />
              Own logs only
            </span>
          )}
          <button
            type="button"
            onClick={handleRefreshFromCloud}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-xs font-bold text-slate-100 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Loading...' : lastFetchedLabel ? `Refresh (${lastFetchedLabel})` : 'Load Cloud Logs'}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 shadow-md">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              Date
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
            />
          </div>

          {canViewAllStockLogs && (
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <UserIcon className="w-3 h-3" />
                Worker
              </label>
              <select
                value={selectedWorkerId}
                onChange={(e) => setSelectedWorkerId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
              >
                <option value="all">All Workers</option>
                {workerOptions.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Filter className="w-3 h-3" />
              Action Type
            </label>
            <select
              value={selectedAction}
              onChange={(e) => setSelectedAction(e.target.value as 'All' | StockLogAction)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
            >
              {ACTION_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSelectedDate('');
                  setSelectedWorkerId('all');
                  setSelectedAction('All');
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Clear Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table / Cards */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-lg">
        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <ClipboardList className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm font-bold text-slate-300">No stock logs match your filters</p>
            <p className="text-xs text-slate-500">
              {hasActiveFilters
                ? 'Try clearing filters or selecting a different date or action type.'
                : 'Stock counts, quick restocks, returns, and adjustments will appear here automatically.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-950/90 border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-3 font-bold">Date &amp; Time</th>
                    <th className="px-4 py-3 font-bold">Worker</th>
                    <th className="px-4 py-3 font-bold">Item</th>
                    <th className="px-4 py-3 font-bold">Action</th>
                    <th className="px-4 py-3 font-bold text-right">Prev</th>
                    <th className="px-4 py-3 font-bold text-right">New</th>
                    <th className="px-4 py-3 font-bold text-right">Diff</th>
                    <th className="px-4 py-3 font-bold">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredLogs.map((entry) => {
                    const diff = Number(entry.difference) || 0;
                    return (
                      <tr key={entry.id} className="hover:bg-slate-800/40 transition">
                        <td className="px-4 py-3 text-slate-300 whitespace-nowrap font-mono text-[11px]">
                          {formatDateTime(entry.timestamp)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-100 whitespace-nowrap">
                          {entry.workerName || 'Staff'}
                        </td>
                        <td className="px-4 py-3 text-slate-200 font-medium max-w-[220px] truncate" title={entry.itemName}>
                          {entry.itemName}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                              ACTION_BADGE_STYLES[entry.action] || 'bg-slate-800 border-slate-700 text-slate-300'
                            }`}
                          >
                            {entry.action}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-400">
                          {entry.previousQty}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-100 font-bold">
                          {entry.newQty}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-extrabold whitespace-nowrap">
                          {diff > 0 ? (
                            <span className="inline-flex items-center gap-0.5 text-emerald-400">
                              <ArrowUpRight className="w-3 h-3" />+{diff}
                            </span>
                          ) : diff < 0 ? (
                            <span className="inline-flex items-center gap-0.5 text-rose-400">
                              <ArrowDownRight className="w-3 h-3" />{diff}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-slate-400">
                              <Minus className="w-3 h-3" />0
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-300 max-w-[260px] break-words">
                          {entry.note || <span className="text-slate-600">—</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-800">
              {filteredLogs.map((entry) => {
                const diff = Number(entry.difference) || 0;
                return (
                  <div key={entry.id} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-100 truncate">
                          {entry.itemName}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {entry.workerName || 'Staff'} · <span className="font-mono">{formatDateTime(entry.timestamp)}</span>
                        </p>
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                          ACTION_BADGE_STYLES[entry.action] || 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        {entry.action}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-[11px] font-mono">
                      <span className="text-slate-400">
                        {entry.previousQty} → <strong className="text-slate-100">{entry.newQty}</strong>
                      </span>
                      <span
                        className={`font-extrabold ${
                          diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-rose-400' : 'text-slate-400'
                        }`}
                      >
                        {diff > 0 ? `+${diff}` : diff}
                      </span>
                    </div>

                    {entry.note && (
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        {entry.note}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
            {hasMoreLogs && (
              <div className="p-3 border-t border-slate-800 flex justify-center">
                <button
                  type="button"
                  onClick={() => void handleLoadOlderLogs()}
                  disabled={isLoadingMore}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 disabled:opacity-50 cursor-pointer"
                >
                  {isLoadingMore ? 'Loading older logs...' : 'Load older logs (40)'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
