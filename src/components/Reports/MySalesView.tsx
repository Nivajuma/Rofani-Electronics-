import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Eye,
  Lock,
  Printer,
  Receipt,
  Search,
  ShoppingBag,
  Smartphone,
  User as UserIcon,
  Wallet,
  X,
} from 'lucide-react';
import { Transaction, User } from '../../types';
import { useCurrency } from '../../utils/currency';
import {
  formatTransactionDateDisplay,
  getLocalDateString,
  getTransactionLocalDateKey,
  getYesterdayLocalDateString,
} from '../../utils/dateHelpers';
import {
  canViewAllSalesPermission,
  canViewOwnSalesPermission,
  canViewTodayShiftTotalPermission,
  isSaleMadeByUser,
} from '../../utils/permissions';
import { resolveSellerNameFromFields } from '../../utils/seller';

interface MySalesViewProps {
  transactions: Transaction[];
  currentUser: User | null | undefined;
  currentUserEmail?: string | null;
  onViewReceipt?: (tx: Transaction) => void;
  onBack?: () => void;
  canViewAllSales?: boolean;
  canViewOwnSales?: boolean;
  canViewTodayShiftTotal?: boolean;
  inPhoneFrame?: boolean;
}

type DatePreset = 'today' | 'yesterday' | 'week' | 'month' | 'all';

const getPaymentBadge = (method?: string) => {
  const m = String(method || 'cash').toLowerCase();
  if (m === 'mpesa' || m.includes('m-pesa')) {
    return {
      label: 'M-Pesa',
      className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
      icon: Smartphone,
    };
  }
  if (m === 'credit_card' || m === 'card' || m === 'bank' || m === 'bank_transfer') {
    return {
      label: m === 'bank' || m === 'bank_transfer' ? 'Bank' : 'Card',
      className: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
      icon: CreditCard,
    };
  }
  if (m === 'credit') {
    return {
      label: 'Credit',
      className: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
      icon: Receipt,
    };
  }
  return {
    label: 'Cash',
    className: 'bg-slate-800 text-slate-200 border-slate-700',
    icon: Wallet,
  };
};

const getLineUnitPrice = (item: Transaction['items'][number]): number => {
  const maybeItem = item as any;
  if (typeof maybeItem.unitPrice === 'number' && Number.isFinite(maybeItem.unitPrice)) {
    return maybeItem.unitPrice;
  }
  if (typeof maybeItem.price === 'number' && Number.isFinite(maybeItem.price)) {
    return maybeItem.price;
  }
  return Number(item.product?.sellingPrice || 0);
};

export const MySalesView: React.FC<MySalesViewProps> = ({
  transactions,
  currentUser,
  currentUserEmail,
  onViewReceipt,
  onBack,
  canViewAllSales: canViewAllSalesProp,
  canViewOwnSales: canViewOwnSalesProp,
  canViewTodayShiftTotal: canViewTodayShiftTotalProp,
  inPhoneFrame = false,
}) => {
  const { formatMoney } = useCurrency();

  // All hooks declared unconditionally at the top
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [datePreset, setDatePreset] = useState<DatePreset>('today');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null);

  const allowOwnSales = canViewOwnSalesProp ?? canViewOwnSalesPermission(currentUser);
  const allowTodayShiftTotal =
    canViewTodayShiftTotalProp ?? canViewTodayShiftTotalPermission(currentUser);
  const allowAllSales = canViewAllSalesProp ?? canViewAllSalesPermission(currentUser);
  const canShowReceiptList = allowOwnSales || allowAllSales;
  const canShowShiftTotals = allowTodayShiftTotal || allowAllSales;
  const activeScope: 'mine' | 'all' =
    allowAllSales && (scope === 'all' || (!allowOwnSales && !allowTodayShiftTotal)) ? 'all' : 'mine';

  const dateKeys = useMemo(() => {
    const today = getLocalDateString();
    const yesterday = getYesterdayLocalDateString();
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - 6);
    const weekStartStr = getLocalDateString(weekStart);
    const monthStartStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    return { today, yesterday, weekStartStr, monthStartStr };
  }, []);

  const filteredTransactions = useMemo(() => {
    if (!canShowReceiptList && !canShowShiftTotals) return [];
    const q = searchQuery.trim().toLowerCase();

    return transactions
      .filter((tx) => {
        if (!tx) return false;
        if (activeScope === 'mine') {
          if (!isSaleMadeByUser(tx as any, currentUser, currentUserEmail)) {
            return false;
          }
        }

        if (datePreset !== 'all') {
          const txDateKey = getTransactionLocalDateKey(tx);
          if (!txDateKey) return false;
          if (datePreset === 'today' && txDateKey !== dateKeys.today) return false;
          if (datePreset === 'yesterday' && txDateKey !== dateKeys.yesterday) return false;
          if (datePreset === 'week' && txDateKey < dateKeys.weekStartStr) return false;
          if (datePreset === 'month' && txDateKey < dateKeys.monthStartStr) return false;
        }

        if (q) {
          const receiptNo = String(tx.receiptNumber || tx.id || '').toLowerCase();
          const customer = String(tx.customerName || '').toLowerCase();
          const seller = String(
            resolveSellerNameFromFields(tx as any) || (tx as any).soldBy || ''
          ).toLowerCase();
          const itemHit = (tx.items || []).some((it) =>
            String(it.product?.name || '').toLowerCase().includes(q)
          );
          if (!receiptNo.includes(q) && !customer.includes(q) && !seller.includes(q) && !itemHit) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        const ta = new Date(a.timestamp || 0).getTime();
        const tb = new Date(b.timestamp || 0).getTime();
        return tb - ta;
      });
  }, [
    transactions,
    allowOwnSales,
    allowAllSales,
    activeScope,
    currentUser,
    currentUserEmail,
    datePreset,
    dateKeys,
    searchQuery,
  ]);

  const summary = useMemo(() => {
    let totalAmount = 0;
    let totalUnits = 0;
    let cash = 0;
    let mpesa = 0;
    let card = 0;
    let credit = 0;

    filteredTransactions.forEach((tx) => {
      const grand = Number(tx.grandTotal || 0);
      totalAmount += grand;
      (tx.items || []).forEach((it) => {
        totalUnits += Number(it.quantity || 0);
      });

      const method = String(tx.paymentMethod || 'cash').toLowerCase();
      if (method === 'mpesa' || method.includes('m-pesa')) {
        mpesa += grand;
      } else if (
        method === 'credit_card' ||
        method === 'card' ||
        method === 'bank' ||
        method === 'bank_transfer'
      ) {
        card += grand;
      } else if (method === 'credit') {
        credit += grand;
      } else {
        cash += grand;
      }
    });

    return {
      receiptCount: filteredTransactions.length,
      totalUnits,
      totalAmount,
      cash,
      mpesa,
      card,
      credit,
    };
  }, [filteredTransactions]);

  const presetLabels: { id: DatePreset; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'yesterday', label: 'Yesterday' },
    { id: 'week', label: 'This Week' },
    { id: 'month', label: 'This Month' },
    { id: 'all', label: 'All' },
  ];

  const currentPeriodLabel =
    presetLabels.find((p) => p.id === datePreset)?.label || 'Today';

  if (!canShowReceiptList && !canShowShiftTotals) {
    return (
      <div
        className={`${
          inPhoneFrame ? 'min-h-full pb-24' : 'min-h-screen pb-32 lg:pb-16'
        } bg-slate-950 text-slate-100 p-4 sm:p-6 flex items-center justify-center`}
      >
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-extrabold text-white">
              My Sales Disabled by Store Owner
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Your account currently does not have permission to view sales receipts.
              Ask the store owner to enable <strong className="text-slate-200">My Sales &amp; Receipts</strong> in Settings → Workers.
            </p>
          </div>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold rounded-xl inline-flex items-center gap-2 transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-sky-400" />
              <span>Go Back</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${
        inPhoneFrame ? '-mx-3 -mt-1.5 sm:-mx-4 sm:-mt-2 min-h-full pb-24' : 'min-h-screen pb-32 lg:pb-24'
      } bg-slate-950 text-slate-100 font-sans`}
    >
      {/* Sticky Header */}
      <div className="sticky top-0 z-30 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-3 sm:px-5 py-3 shadow-md">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="h-9 px-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-sky-400" />
                <span>Back</span>
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-extrabold text-white tracking-tight truncate flex items-center gap-2">
                <Receipt className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400 shrink-0" />
                <span>
                  {activeScope === 'all' ? 'Store Sales Receipts' : 'My Sales & Receipts'}
                </span>
              </h1>
              <p className="text-[11px] text-slate-400 truncate">
                {activeScope === 'all'
                  ? `Showing all store receipts · ${currentPeriodLabel}`
                  : `Showing sales recorded by ${currentUser?.name || 'you'} · ${currentPeriodLabel}`}
              </p>
            </div>
          </div>

          {allowAllSales && allowOwnSales && (
            <div className="inline-flex p-1 bg-slate-950 border border-slate-800 rounded-xl shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setScope('mine')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  activeScope === 'mine'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                My Sales
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  activeScope === 'all'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                All Store Sales
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-3 sm:px-5 pt-4 space-y-4">
        {/* Date Presets + Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0 mr-0.5" />
            {presetLabels.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setDatePreset(preset.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition cursor-pointer ${
                  datePreset === preset.id
                    ? 'bg-sky-600 border-sky-500 text-white shadow-sm'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search receipt #, item, customer..."
              className="w-full bg-slate-900 border border-slate-800 focus:border-sky-500 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* KPI Summary Strip (gated by canViewTodayShiftTotal / canViewAllSales) */}
        {canShowShiftTotals && (
          <>
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4">
                <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400">
                  {activeScope === 'all' ? 'Receipts' : 'My Receipts'}
                </div>
                <div className="text-lg sm:text-2xl font-black text-white font-mono mt-1 tabular-nums">
                  {summary.receiptCount}
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4">
                <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400">
                  Items Sold
                </div>
                <div className="text-lg sm:text-2xl font-black text-sky-400 font-mono mt-1 tabular-nums">
                  {summary.totalUnits}
                </div>
              </div>

              <div className="bg-slate-900 border border-emerald-900/60 rounded-2xl p-3 sm:p-4">
                <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-emerald-400/90">
                  {activeScope === 'all' ? 'Sales Total' : 'My Sales Total'}
                </div>
                <div className="text-base sm:text-2xl font-black text-emerald-400 font-mono mt-1 tabular-nums truncate">
                  {formatMoney(summary.totalAmount)}
                </div>
              </div>
            </div>

            {/* Payment Breakdown Chips */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 font-mono">
                Cash: <strong className="text-white">{formatMoney(summary.cash)}</strong>
              </span>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-800/60 text-emerald-300 font-mono">
                M-Pesa: <strong className="text-emerald-200">{formatMoney(summary.mpesa)}</strong>
              </span>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-sky-950/60 border border-sky-800/60 text-sky-300 font-mono">
                Card/Bank: <strong className="text-sky-200">{formatMoney(summary.card)}</strong>
              </span>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-amber-950/60 border border-amber-800/60 text-amber-300 font-mono">
                Credit: <strong className="text-amber-200">{formatMoney(summary.credit)}</strong>
              </span>
            </div>
          </>
        )}

        {/* Receipt List (gated by canViewOwnSales / canViewAllSales) */}
        {!canShowReceiptList ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-1.5">
            <Lock className="w-6 h-6 text-slate-500 mx-auto" />
            <h3 className="text-sm font-bold text-slate-200">
              Itemized Receipts Hidden
            </h3>
            <p className="text-xs text-slate-400">
              Only your shift cash/M-Pesa balancing totals are enabled for this account.
            </p>
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 sm:p-12 text-center space-y-2">
            <ShoppingBag className="w-9 h-9 text-slate-600 mx-auto" />
            <h3 className="text-sm font-bold text-slate-200">
              No sales receipts found
            </h3>
            <p className="text-xs text-slate-400">
              {searchQuery
                ? 'Try clearing your search filter or picking a wider date range.'
                : activeScope === 'all'
                ? `No store sales recorded for ${currentPeriodLabel}.`
                : `No personal sales recorded for ${currentPeriodLabel}.`}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredTransactions.map((tx) => {
              const isExpanded = expandedTxId === tx.id;
              const badge = getPaymentBadge(tx.paymentMethod);
              const PayIcon = badge.icon;
              const sellerLabel =
                resolveSellerNameFromFields(tx as any) ||
                (tx as any).staffName ||
                (tx as any).cashierName ||
                (tx as any).soldBy ||
                currentUser?.name ||
                'Staff';
              const itemCount = (tx.items || []).reduce(
                (acc, it) => acc + Number(it.quantity || 0),
                0
              );

              return (
                <div
                  key={tx.id}
                  className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl overflow-hidden transition"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedTxId(isExpanded ? null : tx.id)}
                    className="w-full p-3.5 sm:p-4 text-left flex items-start justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1.5 flex-1">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="font-mono font-extrabold text-sm text-white">
                          #{tx.receiptNumber || tx.id.slice(-6)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${badge.className}`}
                        >
                          <PayIcon className="w-3 h-3" />
                          <span>{badge.label}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-sky-300">
                          <UserIcon className="w-3 h-3 text-sky-400" />
                          <span>Sold by: {sellerLabel}</span>
                        </span>
                      </div>

                      <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
                        <span>{formatTransactionDateDisplay(tx, true)}</span>
                        <span>•</span>
                        <span className="text-slate-300 font-medium">
                          {tx.customerName || 'Walk-in Customer'}
                        </span>
                        <span>•</span>
                        <span className="font-mono text-slate-300">
                          {itemCount} {itemCount === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div className="font-mono font-black text-sm sm:text-base text-emerald-400 tabular-nums">
                          {formatMoney(Number(tx.grandTotal || 0))}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {isExpanded ? 'Hide items' : 'View items'}
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-slate-800 bg-slate-950/70 px-3.5 sm:px-4 py-3 space-y-3">
                      <div className="space-y-1.5">
                        {(tx.items || []).map((item, idx) => {
                          const qty = Number(item.quantity || 0);
                          const unitPrice = getLineUnitPrice(item);
                          const lineTotal =
                            typeof (item as any).total === 'number'
                              ? (item as any).total
                              : qty * unitPrice;

                          return (
                            <div
                              key={`${tx.id}-line-${idx}`}
                              className="flex items-center justify-between gap-2 text-xs py-1 border-b border-slate-800/60 last:border-b-0"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="font-semibold text-slate-200 truncate">
                                  {item.product?.name || 'Item'}
                                </div>
                                <div className="text-[11px] font-mono text-slate-400">
                                  {qty} × {formatMoney(unitPrice)}
                                </div>
                              </div>
                              <div className="font-mono font-bold text-slate-100 shrink-0 tabular-nums">
                                {formatMoney(lineTotal)}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                        <div className="text-[11px] text-slate-400">
                          {Number(tx.discountTotal || 0) > 0 && (
                            <span className="mr-3">
                              Discount:{' '}
                              <strong className="text-amber-300 font-mono">
                                -{formatMoney(Number(tx.discountTotal || 0))}
                              </strong>
                            </span>
                          )}
                          <span>
                            Total:{' '}
                            <strong className="text-emerald-400 font-mono">
                              {formatMoney(Number(tx.grandTotal || 0))}
                            </strong>
                          </span>
                        </div>

                        {onViewReceipt && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onViewReceipt(tx);
                            }}
                            className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View / Reprint Receipt</span>
                            <Printer className="w-3 h-3 opacity-80" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
