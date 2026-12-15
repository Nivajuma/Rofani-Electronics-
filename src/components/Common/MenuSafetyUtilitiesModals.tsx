import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Calendar,
  Check,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  BankAccount,
  CashTransaction,
  ClosedFinancialYear,
  Customer,
  Expense,
  Product,
  PurchaseOrder,
  RecycleBinEntry,
  RecycleBinRecordType,
  StoreDocumentDraft,
  Supplier,
  Transaction,
  User,
} from '../../types';
import { formatMoney, getActiveStoreCurrency } from '../../utils/currency';
import { getTransactionLocalDateKey } from '../../utils/dateHelpers';
import { computeCashInHandSummary } from '../../utils/cashInHand';
import { computeBankAccountsSummary } from '../../utils/bankAccounts';
import {
  StoreVerificationReport,
  verifyStoreIntegrity,
} from '../../utils/dataVerification';
import {
  formatLastBackupTimestamp,
  parseStoreBackupFile,
  ParsedBackupPreview,
  triggerBrowserDownload,
} from '../../utils/storeBackup';
import { safeGetJSON, safeSetJSON } from '../../utils/safeStorage';
import { SearchableCustomerPickerModal } from './SearchableCustomerPickerModal';

/* =========================================================================
   1. VERIFY MY DATA MODAL
   ========================================================================= */

interface VerifyDataModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeName: string;
  products: Product[];
  transactions: Transaction[];
  expenses: Expense[];
  cashTransactions: CashTransaction[];
  bankAccounts: BankAccount[];
  purchaseOrders: PurchaseOrder[];
  customers: Customer[];
  suppliers: Supplier[];
  onAutoFixReconcile: () => Promise<{ fixedProducts: number; fixedSales: number; fixedParties: number }>;
}

export const VerifyDataModal: React.FC<VerifyDataModalProps> = ({
  isOpen,
  onClose,
  storeName,
  products,
  transactions,
  expenses,
  cashTransactions,
  bankAccounts,
  purchaseOrders,
  customers,
  suppliers,
  onAutoFixReconcile,
}) => {
  const currency = getActiveStoreCurrency();
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [isFixing, setIsFixing] = useState(false);
  const [fixMessage, setFixMessage] = useState<string | null>(null);

  const report: StoreVerificationReport = useMemo(
    () =>
      verifyStoreIntegrity({
        products,
        transactions,
        expenses,
        cashTransactions,
        bankAccounts,
        purchaseOrders,
        customers,
        suppliers,
        currency,
      }),
    [
      products,
      transactions,
      expenses,
      cashTransactions,
      bankAccounts,
      purchaseOrders,
      customers,
      suppliers,
      currency,
      refreshNonce,
    ]
  );

  if (!isOpen) return null;

  const handleAutoFix = async () => {
    setIsFixing(true);
    setFixMessage(null);
    try {
      const res = await onAutoFixReconcile();
      setRefreshNonce((n) => n + 1);
      const total = res.fixedProducts + res.fixedSales + res.fixedParties;
      setFixMessage(
        total > 0
          ? `Reconciled ${res.fixedProducts} product(s), ${res.fixedSales} receipt(s), and ${res.fixedParties} balance(s).`
          : 'All fixable stock and ledger fields are already synchronized.'
      );
    } catch (err: any) {
      setFixMessage(err?.message || 'Could not apply auto-fix.');
    } finally {
      setIsFixing(false);
    }
  };

  const handleDownloadReport = () => {
    const lines = [
      `ROFANI POS — DATA VERIFICATION & RECONCILIATION AUDIT`,
      `Store: ${storeName}`,
      `Checked At: ${new Date(report.checkedAt).toLocaleString()}`,
      `Health Score: ${report.healthScore}%`,
      `Total Issues: ${report.totalIssues}`,
      '',
      `RECONCILED TOTALS:`,
      `- Products Count: ${report.reconciledTotals.productsCount} (${report.reconciledTotals.totalStockUnits} units)`,
      `- Stock Value (Cost): ${formatMoney(report.reconciledTotals.stockValueAtCost, { currency })}`,
      `- Stock Value (Selling): ${formatMoney(report.reconciledTotals.stockValueAtSelling, { currency })}`,
      `- Cash In-Hand Balance: ${formatMoney(report.reconciledTotals.cashInHandBalance, { currency })}`,
      `- Combined Bank Balance: ${formatMoney(report.reconciledTotals.bankAccountsBalance, { currency })}`,
      `- Total Sales Revenue: ${formatMoney(report.reconciledTotals.totalSalesRevenue, { currency })}`,
      `- Customer Receivables: ${formatMoney(report.reconciledTotals.totalReceivables, { currency })}`,
      `- Supplier Payables: ${formatMoney(report.reconciledTotals.totalPayables, { currency })}`,
      '',
      `DETAILED CHECKS:`,
      ...report.checks.flatMap((c) => [
        `[${c.status.toUpperCase()}] ${c.title}: ${c.summary}`,
        ...c.details.map((d) => `   • ${d}`),
      ]),
    ];
    triggerBrowserDownload(
      lines.join('\n'),
      `Rofani_Verify_Data_${new Date().toISOString().slice(0, 10)}.txt`,
      'text/plain;charset=utf-8'
    );
  };

  return (
    <div
      className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] bg-[#0f172a] border border-slate-700 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 bg-[#1e293b] border-b border-slate-700/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white truncate">
                Verify My Data
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Stock, Cash In-Hand &amp; Bank ledger reconciliation for {storeName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
            aria-label="Close Verify My Data"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 pb-28 sm:pb-4 space-y-4">
          {/* Health Summary Strip */}
          <div className="bg-[#1e293b] border border-slate-700 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-14 h-14 rounded-2xl flex flex-col items-center justify-center font-mono font-black border ${
                  report.healthScore >= 90
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : report.healthScore >= 70
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                }`}
              >
                <span className="text-lg leading-none">{report.healthScore}%</span>
                <span className="text-[9px] uppercase font-sans mt-0.5 opacity-80">Health</span>
              </div>
              <div>
                <div className="text-sm font-bold text-white">
                  {report.totalIssues === 0
                    ? 'All Store Ledgers Balanced'
                    : `${report.totalIssues} Anomaly Item(s) Detected`}
                </div>
                <div className="text-[11px] text-slate-400">
                  Cash In-Hand: <strong className="text-emerald-300 font-mono">{formatMoney(report.reconciledTotals.cashInHandBalance, { currency })}</strong> · Bank:{' '}
                  <strong className="text-sky-300 font-mono">{formatMoney(report.reconciledTotals.bankAccountsBalance, { currency })}</strong>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setRefreshNonce((n) => n + 1)}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Re-check</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadReport}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-sky-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Log</span>
              </button>
            </div>
          </div>

          {fixMessage && (
            <div className="bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{fixMessage}</span>
            </div>
          )}

          {/* Reconciled Snapshot Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Inventory Cost
              </div>
              <div className="text-sm font-bold font-mono text-white mt-0.5">
                {formatMoney(report.reconciledTotals.stockValueAtCost, { currency })}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {report.reconciledTotals.totalStockUnits} total units
              </div>
            </div>
            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Cash In-Hand
              </div>
              <div className="text-sm font-bold font-mono text-emerald-300 mt-0.5">
                {formatMoney(report.reconciledTotals.cashInHandBalance, { currency })}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Drawer net balance</div>
            </div>
            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Bank &amp; Paybill
              </div>
              <div className="text-sm font-bold font-mono text-sky-300 mt-0.5">
                {formatMoney(report.reconciledTotals.bankAccountsBalance, { currency })}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {bankAccounts.length} linked account(s)
              </div>
            </div>
            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Credit &amp; Payables
              </div>
              <div className="text-xs font-bold font-mono text-amber-300 mt-0.5">
                AR: {formatMoney(report.reconciledTotals.totalReceivables, { currency })}
              </div>
              <div className="text-[10px] font-mono text-rose-300 mt-0.5">
                AP: {formatMoney(report.reconciledTotals.totalPayables, { currency })}
              </div>
            </div>
          </div>

          {/* Checks Breakdown */}
          <div className="space-y-2">
            {report.checks.map((chk) => (
              <div
                key={chk.id}
                className={`rounded-xl border p-3 ${
                  chk.status === 'error'
                    ? 'bg-rose-950/25 border-rose-500/40'
                    : chk.status === 'warning'
                    ? 'bg-amber-950/20 border-amber-500/35'
                    : 'bg-[#1e293b] border-slate-700/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {chk.status === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          chk.status === 'error' ? 'text-rose-400' : 'text-amber-400'
                        }`}
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">{chk.title}</div>
                      <div className="text-[11px] text-slate-300 mt-0.5">{chk.summary}</div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase shrink-0 ${
                      chk.status === 'ok'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : chk.status === 'error'
                        ? 'bg-rose-500/15 text-rose-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {chk.status === 'ok' ? 'Verified' : `${chk.affectedCount} Issue`}
                  </span>
                </div>
                {chk.details.length > 0 && (
                  <div className="mt-2 pl-6 space-y-0.5 text-[11px] text-slate-400 font-mono">
                    {chk.details.map((d, i) => (
                      <div key={i} className="truncate">
                        • {d}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="px-4 py-3 bg-[#1e293b] border-t border-slate-700/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {report.fixableIssuesCount > 0 ? (
            <button
              type="button"
              disabled={isFixing}
              onClick={handleAutoFix}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isFixing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wrench className="w-4 h-4" />}
              <span>Auto-Fix {report.fixableIssuesCount} Sync Issue(s)</span>
            </button>
          ) : (
            <span className="text-xs text-emerald-300 font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Store data integrity verified
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

/* =========================================================================
   2. 30-DAY RECYCLE BIN MODAL
   ========================================================================= */

interface RecycleBinModalProps {
  isOpen: boolean;
  onClose: () => void;
  entries: RecycleBinEntry[];
  onRestoreEntry: (entry: RecycleBinEntry) => void;
  onDeletePermanent: (entryId: string) => void;
  onEmptyBin: () => void;
}

export const RecycleBinModal: React.FC<RecycleBinModalProps> = ({
  isOpen,
  onClose,
  entries,
  onRestoreEntry,
  onDeletePermanent,
  onEmptyBin,
}) => {
  const currency = getActiveStoreCurrency();
  const [filterType, setFilterType] = useState<'all' | RecycleBinRecordType>('all');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmEmptyAll, setConfirmEmptyAll] = useState(false);

  const activeEntries = useMemo(() => {
    const now = Date.now();
    return entries
      .filter((e) => {
        const expMs = Date.parse(e.expiresAt || '');
        return !Number.isFinite(expMs) || expMs > now;
      })
      .sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt));
  }, [entries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeEntries.filter((e) => {
      if (filterType !== 'all' && e.recordType !== filterType) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        String(e.subtitle || '').toLowerCase().includes(q) ||
        String(e.deletedBy || '').toLowerCase().includes(q)
      );
    });
  }, [activeEntries, filterType, search]);

  if (!isOpen) return null;

  const daysRemaining = (expiresAt: string) => {
    const ms = Date.parse(expiresAt) - Date.now();
    if (!Number.isFinite(ms)) return 30;
    return Math.max(1, Math.ceil(ms / 86400000));
  };

  return (
    <div
      className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] bg-[#0f172a] border border-slate-700 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 bg-[#1e293b] border-b border-slate-700/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white truncate">
                Recycle Bin (30-Day Recovery)
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {activeEntries.length} recoverable item(s) · Auto-purged after 30 days
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
            aria-label="Close Recycle Bin"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 bg-[#1e293b]/60 border-b border-slate-800 space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search deleted products, sales, or expenses..."
              className="w-full bg-[#0f172a] border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['all', 'All'],
                  ['product', 'Items'],
                  ['transaction', 'Sales'],
                  ['expense', 'Expenses'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilterType(key)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    filterType === key
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-[#0f172a] text-slate-300 border border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeEntries.length > 0 && (
              confirmEmptyAll ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onEmptyBin();
                      setConfirmEmptyAll(false);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Confirm Empty Bin
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyAll(false)}
                    className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmEmptyAll(true)}
                  className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 text-[11px] font-bold cursor-pointer"
                >
                  Empty Bin
                </button>
              )
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 pb-28 sm:pb-4 space-y-2.5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#1e293b] border border-slate-700 flex items-center justify-center mx-auto text-slate-500">
                <Trash2 className="w-6 h-6" />
              </div>
              <div className="text-sm font-bold text-slate-200">Recycle Bin is Empty</div>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                Deleted products, sales receipts, and expenses stay safely recoverable here for 30 days.
              </p>
            </div>
          ) : (
            filtered.map((entry) => {
              const days = daysRemaining(entry.expiresAt);
              const badgeColor =
                entry.recordType === 'product'
                  ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                  : entry.recordType === 'transaction'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-rose-500/15 text-rose-300 border-rose-500/30';
              return (
                <div
                  key={entry.id}
                  className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${badgeColor}`}
                      >
                        {entry.recordType === 'transaction' ? 'Sale' : entry.recordType}
                      </span>
                      <span className="text-xs font-bold text-white truncate">{entry.title}</span>
                    </div>
                    {entry.subtitle && (
                      <div className="text-[11px] text-slate-300 truncate">{entry.subtitle}</div>
                    )}
                    <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-2">
                      <span>Deleted {formatLastBackupTimestamp(entry.deletedAt)}</span>
                      <span>• By {entry.deletedBy || 'Staff'}</span>
                      <span className="text-amber-300 font-semibold">{days}d left</span>
                      {typeof entry.amount === 'number' && (
                        <span className="font-mono font-bold text-slate-200">
                          {formatMoney(entry.amount, { currency })}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRestoreEntry(entry)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore</span>
                    </button>
                    {confirmDeleteId === entry.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          onDeletePermanent(entry.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(entry.id)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/60 border border-slate-700 text-rose-300 cursor-pointer"
                        title="Delete permanently"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

/* =========================================================================
   3. CLOSE FINANCIAL YEAR MODAL
   ========================================================================= */

interface CloseFinancialYearModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeName: string;
  currentUser: User;
  allUsers: User[];
  masterPin: string;
  products: Product[];
  transactions: Transaction[];
  expenses: Expense[];
  cashTransactions: CashTransaction[];
  bankAccounts: BankAccount[];
  purchaseOrders: PurchaseOrder[];
  customers: Customer[];
  suppliers: Supplier[];
  closedYears: ClosedFinancialYear[];
  onConfirmCloseFinancialYear: (
    closure: ClosedFinancialYear,
    options: { carryForwardBalances: boolean }
  ) => Promise<void>;
}

export const CloseFinancialYearModal: React.FC<CloseFinancialYearModalProps> = ({
  isOpen,
  onClose,
  storeName,
  currentUser,
  allUsers,
  masterPin,
  products,
  transactions,
  expenses,
  cashTransactions,
  bankAccounts,
  purchaseOrders,
  customers,
  suppliers,
  closedYears,
  onConfirmCloseFinancialYear,
}) => {
  const currency = getActiveStoreCurrency();
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<string>(String(currentYear));
  const [periodStart, setPeriodStart] = useState<string>(`${currentYear}-01-01`);
  const [periodEnd, setPeriodEnd] = useState<string>(`${currentYear}-12-31`);
  const [carryForward, setCarryForward] = useState(true);
  const [notes, setNotes] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleYearPreset = (yr: string) => {
    setSelectedYear(yr);
    if (yr !== 'custom') {
      setPeriodStart(`${yr}-01-01`);
      setPeriodEnd(`${yr}-12-31`);
    }
  };

  const previewStats = useMemo(() => {
    const productCostMap = new Map<string, number>(
      products.map((p) => [p.id, Math.max(0, Number(p.costPrice || 0))])
    );
    const inPeriod = (rawDate?: string) => {
      if (!rawDate) return false;
      const d = String(rawDate).slice(0, 10);
      return (!periodStart || d >= periodStart) && (!periodEnd || d <= periodEnd);
    };
    const periodSales = transactions.filter((tx) =>
      inPeriod(getTransactionLocalDateKey(tx) || tx.date)
    );
    const periodExpenses = expenses.filter((e) => inPeriod(e.date));

    const totalRevenue = periodSales.reduce(
      (s, tx) => s + Math.max(0, Number(tx.grandTotal ?? tx.total ?? 0)),
      0
    );
    let totalCogs = 0;
    periodSales.forEach((tx) => {
      (tx.items || []).forEach((it) => {
        const qty = Math.max(0, Number(it.quantity || 0));
        const unitCost =
          Number(
            (it as any).costPrice ??
              it.product?.costPrice ??
              (it.product?.id ? productCostMap.get(it.product.id) : undefined) ??
              0
          ) || 0;
        totalCogs += qty * unitCost;
      });
    });
    const totalExpenses = periodExpenses.reduce((s, e) => s + Math.max(0, Number(e.amount || 0)), 0);
    const netProfit = totalRevenue - totalCogs - totalExpenses;

    const closingStockUnits = products.reduce(
      (s, p) => s + Math.max(0, Number(p.stockQuantity || 0)),
      0
    );
    const closingStockValue = products.reduce(
      (s, p) => s + Math.max(0, Number(p.stockQuantity || 0)) * Math.max(0, Number(p.costPrice || 0)),
      0
    );
    const cashSummary = computeCashInHandSummary({
      transactions,
      expenses,
      cashTransactions,
    });
    const bankSummary = computeBankAccountsSummary({
      bankAccounts,
      transactions,
      expenses,
      purchaseOrders,
      cashTransactions,
    });
    const closingCustomerReceivables = customers.reduce(
      (s, c) => s + Math.max(0, Number(c.currentBalanceDue || 0)),
      0
    );
    const closingSupplierPayables = suppliers.reduce(
      (s, sup) => s + Math.max(0, Number(sup.currentBalanceDue || 0)),
      0
    );

    return {
      salesCount: periodSales.length,
      totalRevenue,
      totalCogs,
      totalExpenses,
      netProfit,
      closingStockUnits,
      closingStockValue,
      closingCashInHand: cashSummary.currentCashBalance,
      closingBankBalance: bankSummary.totalCombinedBalance,
      closingCustomerReceivables,
      closingSupplierPayables,
    };
  }, [
    products,
    transactions,
    expenses,
    cashTransactions,
    bankAccounts,
    purchaseOrders,
    customers,
    suppliers,
    periodStart,
    periodEnd,
  ]);

  if (!isOpen) return null;

  const handleExportClosureCsv = (c: ClosedFinancialYear) => {
    const rows = [
      ['Field', 'Value'],
      ['Store', storeName],
      ['Financial Year Label', c.label],
      ['Period Start', c.periodStart],
      ['Period End', c.periodEnd],
      ['Closed At', c.closedAt],
      ['Closed By', c.closedBy],
      [`Total Revenue (${currency})`, c.totalRevenue],
      [`Total COGS (${currency})`, c.totalCogs],
      [`Operating Expenses (${currency})`, c.totalExpenses],
      [`Net Profit (${currency})`, c.netProfit],
      [`Closing Stock Valuation (${currency})`, c.closingStockValue],
      ['Closing Stock Units', c.closingStockUnits],
      [`Closing Cash In-Hand (${currency})`, c.closingCashInHand],
      [`Closing Bank Balance (${currency})`, c.closingBankBalance],
      [`Customer Receivables (${currency})`, c.closingCustomerReceivables],
      [`Supplier Payables (${currency})`, c.closingSupplierPayables],
      ['Carry Forward Applied', c.carryForwardApplied ? 'Yes' : 'No'],
      ['Notes', c.notes || ''],
    ];
    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    triggerBrowserDownload(
      csv,
      `Rofani_Financial_Year_${c.label.replace(/\s+/g, '_')}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  const handleConfirmClose = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!periodStart || !periodEnd || periodEnd < periodStart) {
      setErrorMsg('Please choose a valid financial year date range.');
      return;
    }

    const enteredPin = pinInput.trim();
    const activeMaster = (masterPin || '').trim();
    const isMasterValid = Boolean(activeMaster) && enteredPin === activeMaster;
    const isAdminWorkerValid = allUsers.some(
      (u) =>
        u.status !== 'inactive' &&
        (u.role === 'Admin' || u.role === 'Manager' || (u.roles || []).includes('Admin')) &&
        String(u.pin || '').trim() === enteredPin
    );
    if (!enteredPin || (!isMasterValid && !isAdminWorkerValid)) {
      setErrorMsg('Enter your Admin / Store Master PIN to authorize closing this financial year.');
      return;
    }

    const label =
      selectedYear !== 'custom'
        ? `FY ${selectedYear}`
        : `FY ${periodStart} to ${periodEnd}`;

    const closure: ClosedFinancialYear = {
      id: `fy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      periodStart,
      periodEnd,
      closedAt: new Date().toISOString(),
      closedBy: currentUser.name,
      totalRevenue: previewStats.totalRevenue,
      totalCogs: previewStats.totalCogs,
      totalExpenses: previewStats.totalExpenses,
      netProfit: previewStats.netProfit,
      closingStockValue: previewStats.closingStockValue,
      closingStockUnits: previewStats.closingStockUnits,
      closingCashInHand: previewStats.closingCashInHand,
      closingBankBalance: previewStats.closingBankBalance,
      closingCustomerReceivables: previewStats.closingCustomerReceivables,
      closingSupplierPayables: previewStats.closingSupplierPayables,
      productsCount: products.length,
      salesCount: previewStats.salesCount,
      carryForwardApplied: carryForward,
      notes: notes.trim() || undefined,
    };

    setIsSubmitting(true);
    try {
      await onConfirmCloseFinancialYear(closure, { carryForwardBalances: carryForward });
      handleExportClosureCsv(closure);
      setPinInput('');
      setNotes('');
      setSuccessMsg(`${label} closed & archived cleanly! Summary CSV downloaded.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to archive financial year.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] bg-[#0f172a] border border-slate-700 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 bg-[#1e293b] border-b border-slate-700/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-300 shrink-0">
              <Archive className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white truncate">
                Close Financial Year
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Archive year-end P&amp;L and carry forward closing stock &amp; cash/bank balances
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
            aria-label="Close Financial Year Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirmClose} className="flex-1 overflow-y-auto p-4 pb-28 sm:pb-4 space-y-4">
          {successMsg && (
            <div className="bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="bg-rose-950/60 border border-rose-500/40 text-rose-200 rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Year selector */}
          <div className="bg-[#1e293b] border border-slate-700/80 rounded-2xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-sky-400" />
                Financial Period
              </span>
              <div className="flex items-center gap-1.5">
                {[String(currentYear), String(currentYear - 1), 'custom'].map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => handleYearPreset(yr)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      selectedYear === yr
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-[#0f172a] text-slate-300 border border-slate-700'
                    }`}
                  >
                    {yr === 'custom' ? 'Custom Dates' : `FY ${yr}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Period Start</label>
                <input
                  type="date"
                  value={periodStart}
                  onChange={(e) => {
                    setSelectedYear('custom');
                    setPeriodStart(e.target.value);
                  }}
                  className="w-full bg-[#0f172a] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Period End</label>
                <input
                  type="date"
                  value={periodEnd}
                  onChange={(e) => {
                    setSelectedYear('custom');
                    setPeriodEnd(e.target.value);
                  }}
                  className="w-full bg-[#0f172a] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>
          </div>

          {/* Closing Snapshot Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-3">
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Period Sales</div>
              <div className="text-sm font-bold font-mono text-white mt-0.5">
                {formatMoney(previewStats.totalRevenue, { currency })}
              </div>
              <div className="text-[10px] text-slate-400">{previewStats.salesCount} receipts</div>
            </div>
            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-3">
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Net Profit</div>
              <div
                className={`text-sm font-bold font-mono mt-0.5 ${
                  previewStats.netProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {formatMoney(previewStats.netProfit, { currency })}
              </div>
              <div className="text-[10px] text-slate-400">After COGS &amp; expenses</div>
            </div>
            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-3">
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Closing Stock</div>
              <div className="text-sm font-bold font-mono text-sky-300 mt-0.5">
                {formatMoney(previewStats.closingStockValue, { currency })}
              </div>
              <div className="text-[10px] text-slate-400">
                {previewStats.closingStockUnits} units carried
              </div>
            </div>
            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-3">
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Cash In-Hand</div>
              <div className="text-sm font-bold font-mono text-emerald-300 mt-0.5">
                {formatMoney(previewStats.closingCashInHand, { currency })}
              </div>
            </div>
            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-3">
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Bank Balances</div>
              <div className="text-sm font-bold font-mono text-sky-300 mt-0.5">
                {formatMoney(previewStats.closingBankBalance, { currency })}
              </div>
            </div>
            <div className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-3">
              <div className="text-[10px] text-slate-400 uppercase font-semibold">AR / AP</div>
              <div className="text-xs font-bold font-mono text-amber-300 mt-0.5">
                +{formatMoney(previewStats.closingCustomerReceivables, { currency })}
              </div>
              <div className="text-[10px] font-mono text-rose-300">
                -{formatMoney(previewStats.closingSupplierPayables, { currency })}
              </div>
            </div>
          </div>

          {/* Carry forward & PIN */}
          <div className="bg-[#1e293b] border border-slate-700/80 rounded-2xl p-3.5 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={carryForward}
                onChange={(e) => setCarryForward(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-sky-500"
              />
              <div>
                <div className="text-xs font-bold text-white">
                  Carry forward closing stock &amp; opening cash/bank balances cleanly
                </div>
                <div className="text-[11px] text-slate-400">
                  Archives this financial year snapshot in Cloud Firestore ({storeName}) and downloads the annual CSV ledger without deleting existing historical items or accounts.
                </div>
              </div>
            </label>

            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Closing Notes (Optional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Audited with stock count variance reconciled"
                className="w-full bg-[#0f172a] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>

            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                Admin / Store Master PIN *
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Enter Admin PIN to close year"
                  className="w-full bg-[#0f172a] border border-slate-700 rounded-xl pl-9 pr-10 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Previously Closed Years */}
          {closedYears.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-300">Closed Financial Year Archives</div>
              {closedYears.map((fy) => (
                <div
                  key={fy.id}
                  className="bg-[#1e293b] border border-slate-700/80 rounded-xl p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white flex items-center gap-2">
                      <span>{fy.label}</span>
                      <span className="text-[10px] font-mono text-emerald-300">
                        Profit {formatMoney(fy.netProfit, { currency })}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {fy.periodStart} → {fy.periodEnd} · Closed by {fy.closedBy}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleExportClosureCsv(fy)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-sky-300 inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Archive className="w-4 h-4" />}
              <span>Close &amp; Archive Financial Year</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* =========================================================================
   4. DIRECT MENU RESTORE BACKUP MODAL
   ========================================================================= */

interface MenuRestoreBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeName: string;
  allUsers: User[];
  masterPin: string;
  onRestoreBackupPayload: (payload: any, options: { mode: 'merge' | 'replace' }) => void;
}

export const MenuRestoreBackupModal: React.FC<MenuRestoreBackupModalProps> = ({
  isOpen,
  onClose,
  storeName,
  allUsers,
  masterPin,
  onRestoreBackupPayload,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<ParsedBackupPreview | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = parseStoreBackupFile(String(ev.target?.result || ''), file.name);
        setPreview(parsed);
        setRestoreMode('merge');
        setPinInput('');
      } catch (err: any) {
        setErrorMsg(err?.message || 'Invalid backup .json file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview) return;
    setErrorMsg(null);
    const enteredPin = pinInput.trim();
    const activeMaster = (masterPin || '').trim();
    const isMasterValid = Boolean(activeMaster) && enteredPin === activeMaster;
    const isAdminValid = allUsers.some(
      (u) =>
        u.status !== 'inactive' &&
        (u.role === 'Admin' || u.role === 'Manager' || (u.roles || []).includes('Admin')) &&
        String(u.pin || '').trim() === enteredPin
    );
    if (!enteredPin || (!isMasterValid && !isAdminValid)) {
      setErrorMsg('Enter your Admin / Store Master PIN to restore this backup.');
      return;
    }

    try {
      onRestoreBackupPayload(preview.importPayload, { mode: restoreMode });
      setSuccessMsg(
        `Backup ${restoreMode === 'replace' ? 'restored' : 'merged'} into ${storeName} (${preview.productsCount} items, ${preview.salesCount} sales).`
      );
      setPreview(null);
      setPinInput('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Restore failed.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] bg-[#0f172a] border border-slate-700 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 bg-[#1e293b] border-b border-slate-700/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">Restore Backup (.JSON)</h3>
              <p className="text-[11px] text-slate-400">Target store: {storeName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 pb-28 sm:pb-4 overflow-y-auto space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />

          {successMsg && (
            <div className="bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 rounded-xl p-3 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="bg-rose-950/60 border border-rose-500/40 text-rose-200 rounded-xl p-3 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!preview ? (
            <div className="bg-[#1e293b] border border-dashed border-slate-600 rounded-2xl p-6 text-center space-y-3">
              <Upload className="w-9 h-9 text-sky-400 mx-auto" />
              <div className="text-xs font-bold text-white">
                Select a Rofani POS Backup (.json) file from your phone or computer
              </div>
              <p className="text-[11px] text-slate-400">
                You will preview item/sales counts and choose Merge or Full Replace before anything changes.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Choose Backup File</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleConfirmRestore} className="space-y-3">
              <div className="bg-[#1e293b] border border-slate-700 rounded-2xl p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white truncate">{preview.fileName}</span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[11px] font-bold text-sky-400 hover:underline shrink-0 cursor-pointer"
                  >
                    Change File
                  </button>
                </div>
                <div className="text-[11px] text-slate-400">
                  Source: <strong className="text-slate-200">{preview.sourceStoreName}</strong> ·{' '}
                  {preview.exportedAt ? formatLastBackupTimestamp(preview.exportedAt) : 'Unknown date'}
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="bg-[#0f172a] rounded-xl p-2 border border-slate-800">
                    <div className="text-sm font-bold text-white font-mono">{preview.productsCount}</div>
                    <div className="text-[10px] text-slate-400">Items</div>
                  </div>
                  <div className="bg-[#0f172a] rounded-xl p-2 border border-slate-800">
                    <div className="text-sm font-bold text-white font-mono">{preview.salesCount}</div>
                    <div className="text-[10px] text-slate-400">Sales</div>
                  </div>
                  <div className="bg-[#0f172a] rounded-xl p-2 border border-slate-800">
                    <div className="text-sm font-bold text-white font-mono">{preview.customersCount}</div>
                    <div className="text-[10px] text-slate-400">Customers</div>
                  </div>
                  <div className="bg-[#0f172a] rounded-xl p-2 border border-slate-800">
                    <div className="text-sm font-bold text-white font-mono">{preview.expensesCount}</div>
                    <div className="text-[10px] text-slate-400">Expenses</div>
                  </div>
                  <div className="bg-[#0f172a] rounded-xl p-2 border border-slate-800">
                    <div className="text-sm font-bold text-white font-mono">{preview.suppliersCount}</div>
                    <div className="text-[10px] text-slate-400">Suppliers</div>
                  </div>
                  <div className="bg-[#0f172a] rounded-xl p-2 border border-slate-800">
                    <div className="text-sm font-bold text-white font-mono">{preview.bankAccountsCount || 0}</div>
                    <div className="text-[10px] text-slate-400">Banks</div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRestoreMode('merge')}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                    restoreMode === 'merge'
                      ? 'bg-sky-500/15 border-sky-500 text-white'
                      : 'bg-[#1e293b] border-slate-700 text-slate-300'
                  }`}
                >
                  <div className="text-xs font-bold">Safely Merge</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Add missing records without wiping newer items
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setRestoreMode('replace')}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                    restoreMode === 'replace'
                      ? 'bg-amber-500/15 border-amber-500 text-white'
                      : 'bg-[#1e293b] border-slate-700 text-slate-300'
                  }`}
                >
                  <div className="text-xs font-bold">Full Store Replace</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Overwrite collections with this snapshot
                  </div>
                </button>
              </div>

              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Admin / Store Master PIN *</label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="Enter Admin PIN"
                    className="w-full bg-[#1e293b] border border-slate-700 rounded-xl pl-9 pr-10 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer"
                >
                  Restore Backup Now
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

/* =========================================================================
   5. ESTIMATE / QUOTATION & DELIVERY NOTE MODAL
   ========================================================================= */

interface QuotationDeliveryNoteModalProps {
  isOpen: boolean;
  initialMode: 'quotation' | 'delivery_note';
  onClose: () => void;
  storeName: string;
  storeId: string;
  currentUser: User;
  products: Product[];
  customers: Customer[];
  onAddCustomer?: (customer: Customer) => void;
  onConvertToSale?: () => void;
}

export const QuotationDeliveryNoteModal: React.FC<QuotationDeliveryNoteModalProps> = ({
  isOpen,
  initialMode,
  onClose,
  storeName,
  storeId,
  currentUser,
  products,
  customers,
  onAddCustomer,
  onConvertToSale,
}) => {
  const currency = getActiveStoreCurrency();
  const storageKey = `rofani_pos_docs_${storeId || 'default'}`;
  const [docType, setDocType] = useState<'quotation' | 'delivery_note'>(initialMode);
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [notes, setNotes] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [lines, setLines] = useState<StoreDocumentDraft['items']>([]);
  const [savedDocs, setSavedDocs] = useState<StoreDocumentDraft[]>(() =>
    safeGetJSON<StoreDocumentDraft[]>(storageKey, [])
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [showCustomerPicker, setShowCustomerPicker] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setDocType(initialMode);
      setNotice(null);
    }
  }, [isOpen, initialMode]);

  const filteredProducts = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 8);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          String(p.sku || '').toLowerCase().includes(q) ||
          String(p.barcode || '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [products, itemSearch]);

  if (!isOpen) return null;

  const addProductLine = (p: Product) => {
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.productId === p.id);
      if (idx >= 0) {
        return prev.map((l, i) => (i === idx ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          quantity: 1,
          unitPrice: Number(p.sellingPrice || 0),
          unit: p.unit || 'pcs',
        },
      ];
    });
  };

  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0);

  const handleSaveDocument = (andPrint = false) => {
    if (lines.length === 0) {
      setNotice('Add at least one item before saving.');
      return;
    }
    const prefix = docType === 'quotation' ? 'QT' : 'DN';
    const draft: StoreDocumentDraft = {
      id: `${prefix.toLowerCase()}-${Date.now()}`,
      docType,
      docNumber: `${prefix}-${String(savedDocs.length + 1).padStart(4, '0')}`,
      date: new Date().toISOString().slice(0, 10),
      validUntil: docType === 'quotation' ? validUntil || undefined : undefined,
      customerId: customerId || undefined,
      customerName: customerName.trim() || 'Walk-in Customer',
      customerPhone: customerPhone.trim() || undefined,
      deliveryAddress: deliveryAddress.trim() || undefined,
      items: lines,
      subtotal,
      notes: notes.trim() || undefined,
      createdBy: currentUser.name,
      createdAt: new Date().toISOString(),
    };
    const next = [draft, ...savedDocs].slice(0, 50);
    setSavedDocs(next);
    safeSetJSON(storageKey, next);
    setLines([]);
    setNotice(`${docType === 'quotation' ? 'Estimate / Quotation' : 'Delivery Note'} ${draft.docNumber} saved!`);

    const htmlText = [
      `${storeName} — ${docType === 'quotation' ? 'ESTIMATE / QUOTATION' : 'DELIVERY NOTE'}`,
      `Document #: ${draft.docNumber} | Date: ${draft.date}`,
      `Customer: ${draft.customerName}${draft.customerPhone ? ` (${draft.customerPhone})` : ''}`,
      draft.deliveryAddress ? `Delivery Address: ${draft.deliveryAddress}` : '',
      draft.validUntil ? `Valid Until: ${draft.validUntil}` : '',
      '----------------------------------------',
      ...draft.items.map(
        (it) =>
          `${it.name} x ${it.quantity} ${it.unit || ''} @ ${formatMoney(it.unitPrice, { currency })} = ${formatMoney(
            it.quantity * it.unitPrice,
            { currency }
          )}`
      ),
      '----------------------------------------',
      `TOTAL: ${formatMoney(draft.subtotal, { currency })}`,
      draft.notes ? `Notes: ${draft.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    if (andPrint) {
      triggerBrowserDownload(htmlText, `${draft.docNumber}_${draft.date}.txt`, 'text/plain;charset=utf-8');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] bg-[#0f172a] border border-slate-700 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 bg-[#1e293b] border-b border-slate-700/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                {docType === 'quotation' ? 'Estimate / Quotation' : 'Delivery Note'}
              </h3>
              <p className="text-[11px] text-slate-400">{storeName} · Commercial Documents</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 pb-28 sm:pb-4 space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDocType('quotation')}
              className={`py-2 rounded-xl font-bold border cursor-pointer ${
                docType === 'quotation'
                  ? 'bg-sky-500 text-slate-950 border-sky-400'
                  : 'bg-[#1e293b] text-slate-300 border-slate-700'
              }`}
            >
              Estimate / Quotation
            </button>
            <button
              type="button"
              onClick={() => setDocType('delivery_note')}
              className={`py-2 rounded-xl font-bold border cursor-pointer ${
                docType === 'delivery_note'
                  ? 'bg-sky-500 text-slate-950 border-sky-400'
                  : 'bg-[#1e293b] text-slate-300 border-slate-700'
              }`}
            >
              Delivery Note
            </button>
          </div>

          {notice && (
            <div className="bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 rounded-xl px-3 py-2 flex items-center justify-between">
              <span>{notice}</span>
              {onConvertToSale && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onConvertToSale();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold text-[11px] cursor-pointer"
                >
                  Open POS Sale
                </button>
              )}
            </div>
          )}

          <div className="bg-[#1e293b] border border-slate-700/80 rounded-2xl p-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Customer</label>
                <button
                  type="button"
                  onClick={() => setShowCustomerPicker(true)}
                  className="w-full bg-[#0f172a] hover:bg-slate-800 border border-slate-700 hover:border-sky-500 rounded-xl px-3 py-2 text-xs text-white flex items-center justify-between gap-2 text-left transition cursor-pointer"
                >
                  <span className="truncate font-semibold">
                    {(() => {
                      const found = customers.find((c) => c.id === customerId);
                      if (found) {
                        return `${found.name}${found.phone && found.phone !== 'N/A' ? ` (${found.phone})` : ''}`;
                      }
                      return customerName || 'Walk-in / Custom Customer';
                    })()}
                  </span>
                  <Search className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                </button>
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Customer / Recipient Name</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full bg-[#0f172a] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Phone (optional)"
                className="w-full bg-[#0f172a] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500"
              />
              {docType === 'quotation' ? (
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  aria-label="Valid Until"
                  className="w-full bg-[#0f172a] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              ) : (
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Delivery address / Rider destination"
                  className="w-full bg-[#0f172a] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500"
                />
              )}
            </div>
          </div>

          {/* Product Picker */}
          <div className="bg-[#1e293b] border border-slate-700/80 rounded-2xl p-3 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                placeholder="Search item to add to document..."
                className="w-full bg-[#0f172a] border border-slate-700 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-slate-500"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
              {filteredProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProductLine(p)}
                  className="px-2.5 py-2 rounded-xl bg-[#0f172a] hover:bg-slate-800 border border-slate-800 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="truncate font-semibold text-white">{p.name}</span>
                  <span className="font-mono text-sky-300 shrink-0">
                    +{formatMoney(Number(p.sellingPrice || 0), { currency })}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Selected Lines */}
          {lines.length > 0 && (
            <div className="bg-[#1e293b] border border-slate-700/80 rounded-2xl p-3 space-y-2">
              {lines.map((line, idx) => (
                <div
                  key={line.productId}
                  className="flex items-center justify-between gap-2 bg-[#0f172a] border border-slate-800 rounded-xl px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-white truncate">{line.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      @ {formatMoney(line.unitPrice, { currency })}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min={1}
                      value={line.quantity}
                      onChange={(e) => {
                        const qty = Math.max(1, Number(e.target.value || 1));
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, quantity: qty } : l))
                        );
                      }}
                      className="w-14 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-center font-mono text-white"
                    />
                    <span className="font-mono font-bold text-emerald-300 min-w-[70px] text-right">
                      {formatMoney(line.quantity * line.unitPrice, { currency })}
                    </span>
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between pt-1 border-t border-slate-700/70">
                <span className="font-bold text-slate-300">Document Total</span>
                <span className="text-base font-black font-mono text-white">
                  {formatMoney(subtotal, { currency })}
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => handleSaveDocument(true)}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-sky-300 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save &amp; Download</span>
            </button>
            <button
              type="button"
              onClick={() => handleSaveDocument(false)}
              className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Save {docType === 'quotation' ? 'Quotation' : 'Delivery Note'}</span>
            </button>
          </div>

          {savedDocs.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-800">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Recent Saved Documents ({savedDocs.length})
              </div>
              {savedDocs.slice(0, 6).map((d) => (
                <div
                  key={d.id}
                  className="bg-[#1e293b] border border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">
                      {d.docNumber} · {d.customerName}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {d.docType === 'quotation' ? 'Quotation' : 'Delivery Note'} · {d.date} · {d.items.length} item(s)
                    </div>
                  </div>
                  <div className="font-mono font-bold text-emerald-300 shrink-0">
                    {formatMoney(d.subtotal, { currency })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <SearchableCustomerPickerModal
        isOpen={showCustomerPicker}
        onClose={() => setShowCustomerPicker(false)}
        customers={customers}
        selectedCustomerId={customerId}
        onSelectCustomer={(cust) => {
          setCustomerId(cust.id);
          setCustomerName(cust.name);
          setCustomerPhone(cust.phone && cust.phone !== 'N/A' ? cust.phone : '');
        }}
        onAddCustomer={onAddCustomer}
        title={`Select Customer (${docType === 'quotation' ? 'Estimate / Quotation' : 'Delivery Note'})`}
        extraTopOption={{
          id: '',
          label: 'Walk-in / Custom Customer',
          subtitle: 'Enter recipient name manually on the document',
        }}
        isExtraTopOptionSelected={customerId === ''}
        onSelectExtraTopOption={() => {
          setCustomerId('');
          setCustomerName('Walk-in Customer');
          setCustomerPhone('');
        }}
      />
    </div>
  );
};
