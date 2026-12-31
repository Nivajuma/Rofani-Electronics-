import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Landmark,
  Lock,
  Search,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { BankAccount, CashTransaction, Expense, Transaction, User } from '../../types';
import { useCurrency } from '../../utils/currency';
import { computeCashInHandSummary, CashInHandMovement } from '../../utils/cashInHand';
import { isShopOwnerRole } from '../../utils/permissions';
import { OwnerPinPromptModal } from '../Auth/OwnerPinPromptModal';

interface CashInHandViewProps {
  transactions: Transaction[];
  expenses: Expense[];
  cashTransactions: CashTransaction[];
  bankAccounts?: BankAccount[];
  currentUser: User;
  allUsers?: User[];
  masterPin?: string;
  storeName?: string;
  activeStoreId?: string;
  inPhoneFrame?: boolean;
  onAddCashTransaction: (tx: CashTransaction) => void;
  onDeleteCashTransaction: (txId: string) => void;
  onBack?: () => void;
  onCloseHome?: () => void;
  onOpenCashbook?: () => void;
  onOpenBankAccounts?: () => void;
}

const getTodayYmd = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getLocalYmdFromInput = (val: string | number | undefined): string => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) {
    return String(val).slice(0, 10);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const combineDateWithCurrentTimeIso = (ymd: string): string => {
  const cleanYmd = (ymd || '').trim();
  const todayYmd = getTodayYmd();
  if (!cleanYmd || cleanYmd === todayYmd) {
    return new Date().toISOString();
  }
  const [y, m, d] = cleanYmd.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return new Date().toISOString();
  const now = new Date();
  const combined = new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds());
  return Number.isNaN(combined.getTime()) ? new Date().toISOString() : combined.toISOString();
};

const scrollFieldIntoViewOnMobile = (el: HTMLElement | null) => {
  if (!el) return;
  setTimeout(() => {
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch {}
  }, 180);
};

export const CashInHandView: React.FC<CashInHandViewProps> = ({
  transactions,
  expenses,
  cashTransactions,
  bankAccounts = [],
  currentUser,
  allUsers = [],
  masterPin,
  storeName,
  activeStoreId,
  inPhoneFrame = false,
  onAddCashTransaction,
  onDeleteCashTransaction,
  onBack,
  onCloseHome,
  onOpenCashbook,
  onOpenBankAccounts,
}) => {
  const { formatMoney, symbol } = useCurrency();

  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month' | 'custom'>('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'in' | 'out'>('all');

  // Owner PIN gate for Cash Adjustments, Bank Transfers & Deletions
  const [ownerUnlocked, setOwnerUnlocked] = useState(false);
  const [pendingOwnerAction, setPendingOwnerAction] = useState<
    null | { type: 'bank_transfer' } | { type: 'adjust_cash' } | { type: 'delete_tx'; txId: string }
  >(null);
  const canManageOwnerCash = isShopOwnerRole(currentUser) || ownerUnlocked;

  // Modals
  const [showBankTransferModal, setShowBankTransferModal] = useState(false);
  const [showAdjustCashModal, setShowAdjustCashModal] = useState(false);
  const [confirmDeleteTxId, setConfirmDeleteTxId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Bank Transfer Modal Form State
  const [transferDirection, setTransferDirection] = useState<'cash_to_bank' | 'bank_to_cash'>('cash_to_bank');
  const [transferChannel, setTransferChannel] = useState<'bank_transfer' | 'mpesa'>('bank_transfer');
  const [selectedBankAccountId, setSelectedBankAccountId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDestination, setTransferDestination] = useState('');
  const [transferDate, setTransferDate] = useState(getTodayYmd());
  const [transferReference, setTransferReference] = useState('');
  const [transferNotes, setTransferNotes] = useState('');
  const [transferError, setTransferError] = useState('');

  // Adjust Cash Modal Form State
  const [adjustMode, setAdjustMode] = useState<'add' | 'reduce'>('add');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustDate, setAdjustDate] = useState(getTodayYmd());
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustError, setAdjustError] = useState('');

  const searchWrapperRef = useRef<HTMLDivElement>(null);

  const summary = useMemo(
    () =>
      computeCashInHandSummary({
        transactions,
        expenses,
        cashTransactions,
        storeId: activeStoreId,
      }),
    [transactions, expenses, cashTransactions, activeStoreId]
  );

  const filteredMovements = useMemo(() => {
    const todayYmd = getTodayYmd();
    const now = new Date();
    const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const weekAgoYmd = getLocalYmdFromInput(weekAgo.getTime());
    const monthStartYmd = getLocalYmdFromInput(monthStart.getTime());
    const term = searchQuery.trim().toLowerCase();

    return summary.movements.filter((m) => {
      if (directionFilter !== 'all' && m.direction !== directionFilter) return false;

      if (dateFilter !== 'all') {
        const itemYmd = getLocalYmdFromInput(m.date);
        if (!itemYmd) return false;
        if (dateFilter === 'today' && itemYmd !== todayYmd) return false;
        if (dateFilter === 'week' && (itemYmd < weekAgoYmd || itemYmd > todayYmd)) return false;
        if (dateFilter === 'month' && (itemYmd < monthStartYmd || itemYmd > todayYmd)) return false;
        if (dateFilter === 'custom') {
          if (customStartDate && itemYmd < customStartDate) return false;
          if (customEndDate && itemYmd > customEndDate) return false;
        }
      }

      if (term) {
        const hay = [
          m.title,
          m.party,
          m.category,
          m.referenceNo,
          m.notes || '',
          m.amount.toString(),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(term)) return false;
      }

      return true;
    });
  }, [summary.movements, directionFilter, dateFilter, customStartDate, customEndDate, searchQuery]);

  const filteredTotals = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    filteredMovements.forEach((m) => {
      if (m.direction === 'in') totalIn += m.amount;
      else totalOut += m.amount;
    });
    return { totalIn, totalOut };
  }, [filteredMovements]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const launchBankTransferModal = () => {
    const firstBank = bankAccounts[0] || null;
    setTransferDirection('cash_to_bank');
    setTransferChannel(
      firstBank?.accountType === 'M-Pesa Paybill / Till' ? 'mpesa' : 'bank_transfer'
    );
    setSelectedBankAccountId(firstBank ? firstBank.id : '');
    setTransferAmount('');
    setTransferDestination(firstBank ? firstBank.name : '');
    setTransferDate(getTodayYmd());
    setTransferReference(`DEP-${Math.floor(10000 + Math.random() * 90000)}`);
    setTransferNotes('');
    setTransferError('');
    setShowBankTransferModal(true);
  };

  const launchAdjustCashModal = () => {
    setAdjustMode('add');
    setAdjustAmount('');
    setAdjustDate(getTodayYmd());
    setAdjustReason('');
    setAdjustError('');
    setShowAdjustCashModal(true);
  };

  const openBankTransferModal = () => {
    if (!canManageOwnerCash) {
      setPendingOwnerAction({ type: 'bank_transfer' });
      return;
    }
    launchBankTransferModal();
  };

  const openAdjustCashModal = () => {
    if (!canManageOwnerCash) {
      setPendingOwnerAction({ type: 'adjust_cash' });
      return;
    }
    launchAdjustCashModal();
  };

  const handleSaveBankTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(transferAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setTransferError('Enter a valid transfer amount greater than 0.');
      return;
    }

    const matchedBank = selectedBankAccountId
      ? bankAccounts.find((b) => b.id === selectedBankAccountId) || null
      : null;

    const dest = (matchedBank?.name || transferDestination).trim();
    if (!dest) {
      setTransferError('Select or enter a Bank or M-Pesa account.');
      return;
    }

    const nowIso = combineDateWithCurrentTimeIso(transferDate);
    const isWithdrawalToCash = transferDirection === 'bank_to_cash';
    const refNo =
      transferReference.trim() ||
      `${isWithdrawalToCash ? 'WDR' : transferChannel === 'mpesa' ? 'MPESA' : 'SLIP'}-${Math.floor(
        10000 + Math.random() * 90000
      )}`;

    const tx: CashTransaction = {
      id: `ct-trf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: isWithdrawalToCash ? 'CASH_IN' : 'CASH_OUT',
      category: isWithdrawalToCash
        ? 'Bank Withdrawal to Vault'
        : transferChannel === 'mpesa'
        ? 'Transfer to M-Pesa Account'
        : 'Bank Deposit (Vault to Bank)',
      amount: amt,
      date: nowIso,
      sourceDestination: dest,
      destinationAccount: dest,
      ...(matchedBank ? { bankAccountId: matchedBank.id, bankAccountName: matchedBank.name } : {}),
      referenceNo: refNo,
      paymentMethod: 'cash',
      description: isWithdrawalToCash
        ? `Bank withdrawal from ${dest} to Cash In-Hand`
        : `Cash In-Hand transfer to ${dest} (${
            transferChannel === 'mpesa' ? 'M-Pesa Account' : 'Bank Account'
          })`,
      recordedBy: `${currentUser.name} (${currentUser.role})`,
      status: 'Completed',
      notes: transferNotes.trim() || undefined,
      entryKind: 'bank_transfer',
      transferDirection,
      transferTargetChannel: transferChannel,
      storeId: activeStoreId,
      updatedAt: new Date().toISOString(),
    };

    onAddCashTransaction(tx);
    setShowBankTransferModal(false);
    showToast(
      isWithdrawalToCash
        ? `Withdrew ${formatMoney(amt, { showDecimals: true })} from ${dest} to Cash In-Hand`
        : `Transferred ${formatMoney(amt, { showDecimals: true })} to ${dest}`
    );
  };

  const handleSaveCashAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(adjustAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setAdjustError('Enter a valid adjustment amount greater than 0.');
      return;
    }
    const reason = adjustReason.trim();
    if (!reason) {
      setAdjustError('Enter a reason for this cash adjustment.');
      return;
    }

    const isAdd = adjustMode === 'add';
    const nowIso = combineDateWithCurrentTimeIso(adjustDate);

    const tx: CashTransaction = {
      id: `ct-adj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: isAdd ? 'CASH_IN' : 'CASH_OUT',
      category: isAdd ? 'Cash Drawer Adjustment (Add)' : 'Cash Drawer Adjustment (Reduce)',
      amount: amt,
      date: nowIso,
      sourceDestination: reason,
      referenceNo: `ADJ-${Math.floor(1000 + Math.random() * 9000)}`,
      paymentMethod: 'cash',
      description: isAdd ? `Opening Float / Cash Top-Up: ${reason}` : `Drawer Reduction: ${reason}`,
      recordedBy: `${currentUser.name} (${currentUser.role})`,
      status: 'Completed',
      notes: reason,
      entryKind: 'cash_adjustment',
      storeId: activeStoreId,
      updatedAt: new Date().toISOString(),
    };

    onAddCashTransaction(tx);
    setShowAdjustCashModal(false);
    showToast(
      `${isAdd ? 'Added' : 'Reduced'} ${formatMoney(amt, { showDecimals: true })} (${reason})`
    );
  };

  const formatMovementDateTime = (dateStr: string): string => {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return String(dateStr || '');
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getBadgeLabel = (m: CashInHandMovement): string => {
    if (m.entryKind === 'pos_sale') return 'POS Sale';
    if (m.entryKind === 'expense') return 'Cash Expense';
    if (m.entryKind === 'bank_transfer') {
      return m.transferTargetChannel === 'mpesa' ? 'M-Pesa Deposit' : 'Bank Transfer';
    }
    if (m.entryKind === 'cash_adjustment') return 'Drawer Adjustment';
    return m.category;
  };

  const parsedTransferNum = parseFloat(transferAmount);
  const projectedBalanceAfterTransfer =
    Number.isFinite(parsedTransferNum) && parsedTransferNum > 0
      ? transferDirection === 'bank_to_cash'
        ? summary.currentCashBalance + parsedTransferNum
        : summary.currentCashBalance - parsedTransferNum
      : summary.currentCashBalance;

  const parsedAdjustNum = parseFloat(adjustAmount);
  const projectedBalanceAfterAdjust = Number.isFinite(parsedAdjustNum) && parsedAdjustNum > 0
    ? adjustMode === 'add'
      ? summary.currentCashBalance + parsedAdjustNum
      : summary.currentCashBalance - parsedAdjustNum
    : summary.currentCashBalance;

  return (
    <div
      className={`${
        inPhoneFrame ? '-mx-3 -mt-1.5 sm:-mx-4 sm:-mt-2 min-h-full' : 'min-h-screen'
      } bg-slate-950 text-slate-100 flex flex-col font-sans`}
    >
      {/* Sticky Dark Top Header */}
      <header
        dir="ltr"
        className="sticky top-0 z-30 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 shadow-sm"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer shrink-0"
              aria-label="Back to previous screen"
            >
              <ArrowLeft className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Back</span>
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-sm sm:text-base font-extrabold text-white tracking-tight truncate">
              Cash In-Hand
            </h1>
            <p className="text-[11px] text-slate-400 truncate">
              {storeName || 'Active Store'} • Physical Register &amp; Vault
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenBankAccounts && (
            <button
              type="button"
              onClick={onOpenBankAccounts}
              className="h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              title="Open Bank Accounts"
            >
              <Landmark className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="hidden sm:inline">Banks</span>
            </button>
          )}
          {onOpenCashbook && (
            <button
              type="button"
              onClick={onOpenCashbook}
              className="h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              title="Open Cashbook & Loans"
            >
              <Wallet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="hidden sm:inline">Cashbook</span>
            </button>
          )}
          {onCloseHome && (
            <button
              type="button"
              onClick={onCloseHome}
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
              title="Close to Home POS"
              aria-label="Close to Home POS"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="mx-3 sm:mx-auto sm:max-w-3xl sm:w-full mt-3 px-3.5 py-2.5 rounded-xl bg-emerald-950/90 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-2 shadow-lg">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">{toastMsg}</span>
        </div>
      )}

      {/* Main Scrollable Content */}
      <div className="flex-1 w-full max-w-3xl mx-auto px-3 sm:px-5 pt-3.5 pb-36 space-y-4">
        {/* Prominent Current Cash Balance Summary Card */}
        <section
          aria-label="Current Cash Balance"
          className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3.5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Current Cash Balance
              </p>
              <div
                className={`text-3xl sm:text-4xl font-black font-mono tabular-nums tracking-tight mt-1 ${
                  summary.currentCashBalance < 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {summary.currentCashBalance < 0 ? '-' : ''}
                {formatMoney(Math.abs(summary.currentCashBalance), { showDecimals: true })}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Live net cash from cash sales, inflows, expenses, transfers &amp; drawer adjustments
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-950/80 border border-emerald-800/70 text-emerald-400 shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-800/80">
            <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-2.5 py-2">
              <p className="text-[10px] text-slate-400 font-semibold">Cash Sales (+)</p>
              <p className="text-xs font-bold text-emerald-400 font-mono tabular-nums mt-0.5">
                {formatMoney(summary.cashSalesTotal, { showDecimals: true })}
              </p>
            </div>
            <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-2.5 py-2">
              <p className="text-[10px] text-slate-400 font-semibold">Cash In / Float (+)</p>
              <p className="text-xs font-bold text-sky-400 font-mono tabular-nums mt-0.5">
                {formatMoney(summary.manualCashInTotal, { showDecimals: true })}
              </p>
            </div>
            <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-2.5 py-2">
              <p className="text-[10px] text-slate-400 font-semibold">Expenses &amp; Out (-)</p>
              <p className="text-xs font-bold text-rose-400 font-mono tabular-nums mt-0.5">
                {formatMoney(
                  summary.cashExpensesTotal + (summary.manualCashOutTotal - summary.bankTransfersTotal),
                  { showDecimals: true }
                )}
              </p>
            </div>
            <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-2.5 py-2">
              <p className="text-[10px] text-slate-400 font-semibold">Bank / M-Pesa (-)</p>
              <p className="text-xs font-bold text-amber-300 font-mono tabular-nums mt-0.5">
                {formatMoney(summary.bankTransfersTotal, { showDecimals: true })}
              </p>
            </div>
          </div>
        </section>

        {/* Search & Date/Direction Filter Bar */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 space-y-2.5 shadow-md">
          <div ref={searchWrapperRef} className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, party, receipt ref, or notes..."
              className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-9 pr-9 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/50 focus:border-sky-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Date Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'all', label: 'All Time' },
                  { id: 'today', label: 'Today' },
                  { id: 'week', label: 'This Week' },
                  { id: 'month', label: 'This Month' },
                  { id: 'custom', label: 'Custom' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setDateFilter(preset.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition cursor-pointer border ${
                    dateFilter === preset.id
                      ? 'bg-sky-600/25 border-sky-500/60 text-sky-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Direction Toggle */}
            <div className="inline-flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 shrink-0">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'in', label: 'In (+)' },
                  { id: 'out', label: 'Out (-)' },
                ] as const
              ).map((dir) => (
                <button
                  key={dir.id}
                  type="button"
                  onClick={() => setDirectionFilter(dir.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                    directionFilter === dir.id
                      ? dir.id === 'in'
                        ? 'bg-emerald-600/25 text-emerald-300'
                        : dir.id === 'out'
                        ? 'bg-rose-600/25 text-rose-300'
                        : 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {dir.label}
                </button>
              ))}
            </div>
          </div>

          {dateFilter === 'custom' && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">From</label>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">To</label>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                />
              </div>
            </div>
          )}
        </section>

        {/* Chronological Transaction Details List */}
        <section
          aria-label="Transaction Details"
          className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-lg"
        >
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-900/80">
            <div>
              <h2 className="text-xs sm:text-sm font-extrabold text-white tracking-tight">
                Transaction Details
              </h2>
              <p className="text-[11px] text-slate-400">
                {filteredMovements.length} entr{filteredMovements.length === 1 ? 'y' : 'ies'}
                {(searchQuery || dateFilter !== 'all' || directionFilter !== 'all') &&
                  ` • In +${formatMoney(filteredTotals.totalIn)} / Out -${formatMoney(filteredTotals.totalOut)}`}
              </p>
            </div>
          </div>

          {filteredMovements.length === 0 ? (
            <div className="px-4 py-12 text-center space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-slate-800/80 border border-slate-700/70 flex items-center justify-center mx-auto text-slate-400">
                <Wallet className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-slate-200">No cash transactions recorded</p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                {summary.movements.length === 0
                  ? 'Cash sales, drawer adjustments, and bank/M-Pesa transfers for this store will appear here.'
                  : 'Try clearing your search or changing the selected date filter.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/90">
              {filteredMovements.map((m) => {
                const isIn = m.direction === 'in';
                const isTransfer = m.entryKind === 'bank_transfer';
                const isAdjust = m.entryKind === 'cash_adjustment';
                return (
                  <div
                    key={m.id}
                    className="px-3.5 sm:px-4 py-3 flex items-start justify-between gap-3 hover:bg-slate-800/40 transition"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                          isTransfer
                            ? 'bg-amber-950/60 border-amber-700/50 text-amber-300'
                            : isAdjust
                            ? 'bg-sky-950/60 border-sky-700/50 text-sky-300'
                            : isIn
                            ? 'bg-emerald-950/70 border-emerald-700/50 text-emerald-400'
                            : 'bg-rose-950/70 border-rose-700/50 text-rose-400'
                        }`}
                      >
                        {isTransfer ? (
                          m.transferTargetChannel === 'mpesa' ? (
                            <Smartphone className="w-4 h-4" />
                          ) : (
                            <Landmark className="w-4 h-4" />
                          )
                        ) : isAdjust ? (
                          <SlidersHorizontal className="w-4 h-4" />
                        ) : isIn ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-xs sm:text-sm font-bold text-white truncate">
                            {m.title}
                          </p>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-slate-300 shrink-0">
                            {getBadgeLabel(m)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-slate-500" />
                            {formatMovementDateTime(m.date)}
                          </span>
                          {m.referenceNo && (
                            <span className="font-mono text-[10px] text-slate-400">
                              • Ref: {m.referenceNo}
                            </span>
                          )}
                        </div>
                        {m.notes && (
                          <p className="text-[11px] text-slate-400 line-clamp-1">{m.notes}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span
                        className={`text-xs sm:text-sm font-extrabold font-mono tabular-nums ${
                          isIn ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isIn ? '+' : '-'}
                        {formatMoney(m.amount, { showDecimals: true })}
                      </span>

                      {m.deletable && m.originalCashTxId && (
                        confirmDeleteTxId === m.originalCashTxId ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteCashTransaction(m.originalCashTxId!);
                                setConfirmDeleteTxId(null);
                                showToast('Cash entry removed');
                              }}
                              className="px-2 py-0.5 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTxId(null)}
                              className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (!canManageOwnerCash) {
                                setPendingOwnerAction({ type: 'delete_tx', txId: m.originalCashTxId! });
                                return;
                              }
                              setConfirmDeleteTxId(m.originalCashTxId!);
                            }}
                            className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800 transition cursor-pointer"
                            title="Delete cash entry"
                            aria-label="Delete cash entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Fixed / Sticky Bottom Dual Action Bar Positioned Above Mobile Bottom Navigation */}
      <div
        className={`sticky z-30 mt-auto px-3 sm:px-5 pb-3 pointer-events-none ${
          inPhoneFrame ? 'bottom-[70px]' : 'bottom-[72px] lg:bottom-4'
        }`}
      >
        <div className="max-w-3xl mx-auto pointer-events-auto bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-2xl p-2 shadow-2xl grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={openBankTransferModal}
            className="min-h-[46px] px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer"
          >
            <Landmark className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Bank Transfer</span>
            {!canManageOwnerCash && <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
          </button>

          <button
            type="button"
            onClick={openAdjustCashModal}
            className="min-h-[46px] px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition active:scale-[0.98] cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span>Adjust Cash</span>
            {!canManageOwnerCash && <Lock className="w-3.5 h-3.5 text-amber-200 shrink-0" />}
          </button>
        </div>
      </div>

      {/* BANK TRANSFER MODAL (Cash In-Hand -> Bank or M-Pesa Account) */}
      {showBankTransferModal && (
        <div className="fixed inset-0 z-[200] bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-2 sticky top-0 bg-slate-900 z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-950/80 border border-sky-700/60 text-sky-400 flex items-center justify-center">
                  <Landmark className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-white">Bank Transfer</h3>
                  <p className="text-[11px] text-slate-400">
                    Move cash from Cash In-Hand to Bank or M-Pesa float
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBankTransferModal(false)}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close Bank Transfer modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBankTransfer} className="p-5 pb-28 sm:pb-5 space-y-4">
              {/* Direction Toggle: Cash -> Bank Deposit OR Bank -> Cash Withdrawal */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Transfer Direction
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTransferDirection('cash_to_bank')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      transferDirection === 'cash_to_bank'
                        ? 'bg-sky-600/20 border-sky-500 text-sky-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>Cash → Bank Deposit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTransferDirection('bank_to_cash')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      transferDirection === 'bank_to_cash'
                        ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                    <span>Bank → Cash Withdraw</span>
                  </button>
                </div>
              </div>

              {/* Target Account Type Selector */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Account Channel
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTransferChannel('bank_transfer')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      transferChannel === 'bank_transfer'
                        ? 'bg-sky-600/20 border-sky-500 text-sky-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Landmark className="w-3.5 h-3.5" />
                    <span>Bank Account</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTransferChannel('mpesa')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      transferChannel === 'mpesa'
                        ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>M-Pesa Account</span>
                  </button>
                </div>
              </div>

              {/* Saved Store Bank Account Selector */}
              {bankAccounts.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Saved Bank / Till Account
                    </label>
                    {onOpenBankAccounts && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowBankTransferModal(false);
                          onOpenBankAccounts();
                        }}
                        className="text-[11px] font-bold text-sky-400 hover:underline cursor-pointer"
                      >
                        Manage Banks
                      </button>
                    )}
                  </div>
                  <select
                    value={selectedBankAccountId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedBankAccountId(nextId);
                      const chosen = bankAccounts.find((b) => b.id === nextId);
                      if (chosen) {
                        setTransferDestination(chosen.name);
                        setTransferChannel(
                          chosen.accountType === 'M-Pesa Paybill / Till'
                            ? 'mpesa'
                            : 'bank_transfer'
                        );
                      }
                      setTransferError('');
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                  >
                    {bankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                        {b.accountNumber ? ` (${b.accountNumber})` : ''}
                      </option>
                    ))}
                    <option value="">-- Enter Custom Account Name --</option>
                  </select>
                </div>
              )}

              {/* Amount */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Amount ({symbol}) *
                  </label>
                  <span className="text-[11px] text-slate-400 font-mono">
                    Cash In-Hand: {formatMoney(summary.currentCashBalance, { showDecimals: true })}
                  </span>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={transferAmount}
                  onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                  onChange={(e) => {
                    setTransferAmount(e.target.value);
                    setTransferError('');
                  }}
                  placeholder="0.00"
                  required
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-base font-extrabold text-white font-mono placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                />
                {Number.isFinite(parsedTransferNum) && parsedTransferNum > 0 && (
                  <p className="text-[11px] text-slate-400">
                    New Cash In-Hand Balance:{' '}
                    <span
                      className={`font-bold font-mono ${
                        projectedBalanceAfterTransfer < 0 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {formatMoney(projectedBalanceAfterTransfer, { showDecimals: true })}
                    </span>{' '}
                    •{' '}
                    {transferDirection === 'bank_to_cash'
                      ? `Deducts -${formatMoney(parsedTransferNum, { showDecimals: true })} from Bank`
                      : `Credits +${formatMoney(parsedTransferNum, { showDecimals: true })} to Bank`}
                  </p>
                )}
              </div>

              {/* Destination / Account Name */}
              {(!selectedBankAccountId || bankAccounts.length === 0) && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {transferDirection === 'bank_to_cash' ? 'Source Account *' : 'Destination Account *'}
                    </label>
                    {bankAccounts.length === 0 && onOpenBankAccounts && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowBankTransferModal(false);
                          onOpenBankAccounts();
                        }}
                        className="text-[11px] font-bold text-sky-400 hover:underline cursor-pointer"
                      >
                        + Add Bank Account
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={transferDestination}
                    onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                    onChange={(e) => {
                      setTransferDestination(e.target.value);
                      setTransferError('');
                    }}
                    placeholder={
                      transferChannel === 'mpesa'
                        ? 'e.g. M-Pesa Till / Paybill Business Account'
                        : 'e.g. Equity Bank Business A/C'
                    }
                    required
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {(transferChannel === 'mpesa'
                      ? ['M-Pesa Business Till', 'M-Pesa Paybill Float', 'M-Pesa Agent Float']
                      : ['Co-op Bank', 'Equity Bank', 'KCB']
                    ).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setTransferDestination(preset)}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-300 cursor-pointer"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Date + Deposit Slip / Reference # */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Date
                  </label>
                  <input
                    type="date"
                    value={transferDate}
                    onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                    onChange={(e) => setTransferDate(e.target.value)}
                    required
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Deposit Slip / Reference #
                  </label>
                  <input
                    type="text"
                    value={transferReference}
                    onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                    onChange={(e) => setTransferReference(e.target.value)}
                    placeholder="e.g. SLIP-88412"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                  />
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={transferNotes}
                  onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="End-of-day banking or M-Pesa float deposit"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                />
              </div>

              <div className="rounded-xl bg-slate-950/80 border border-slate-800 px-3 py-2 text-[11px] text-slate-400">
                Recorded as an internal cash-to-float transfer — not counted as a business expense.
              </div>

              {transferError && (
                <p className="text-xs font-bold text-rose-400">{transferError}</p>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowBankTransferModal(false)}
                  className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs shadow-lg shadow-sky-600/25 cursor-pointer"
                >
                  Confirm Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADJUST CASH MODAL (Add Cash Opening Float / Top-Up OR Reduce Cash) */}
      {showAdjustCashModal && (
        <div className="fixed inset-0 z-[200] bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-2 sticky top-0 bg-slate-900 z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-950/80 border border-emerald-700/60 text-emerald-400 flex items-center justify-center">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-white">Adjust Cash</h3>
                  <p className="text-[11px] text-slate-400">
                    Add opening float / top-up or reduce register cash
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAdjustCashModal(false)}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close Adjust Cash modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCashAdjustment} className="p-5 pb-28 sm:pb-5 space-y-4">
              {/* Mode Selector */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Adjustment Type
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustMode('add')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold text-left flex items-center gap-2 cursor-pointer transition ${
                      adjustMode === 'add'
                        ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <ArrowDownLeft className="w-4 h-4 shrink-0" />
                    <span>Add Cash (Opening Float / Top-Up)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustMode('reduce')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold text-left flex items-center gap-2 cursor-pointer transition ${
                      adjustMode === 'reduce'
                        ? 'bg-rose-600/20 border-rose-500 text-rose-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <ArrowUpRight className="w-4 h-4 shrink-0" />
                    <span>Reduce Cash (Drawer Adjustment)</span>
                  </button>
                </div>
              </div>

              {/* Amount */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Amount ({symbol}) *
                  </label>
                  <span className="text-[11px] text-slate-400 font-mono">
                    Current: {formatMoney(summary.currentCashBalance, { showDecimals: true })}
                  </span>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={adjustAmount}
                  onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                  onChange={(e) => {
                    setAdjustAmount(e.target.value);
                    setAdjustError('');
                  }}
                  placeholder="0.00"
                  required
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-base font-extrabold text-white font-mono placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                />
                {Number.isFinite(parsedAdjustNum) && parsedAdjustNum > 0 && (
                  <p className="text-[11px] text-slate-400">
                    New Current Cash Balance:{' '}
                    <span
                      className={`font-bold font-mono ${
                        projectedBalanceAfterAdjust < 0 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {formatMoney(projectedBalanceAfterAdjust, { showDecimals: true })}
                    </span>
                  </p>
                )}
              </div>

              {/* Date */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Date
                </label>
                <input
                  type="date"
                  value={adjustDate}
                  onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                  onChange={(e) => setAdjustDate(e.target.value)}
                  required
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                />
              </div>

              {/* Reason */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Reason *
                </label>
                <input
                  type="text"
                  value={adjustReason}
                  onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                  onChange={(e) => {
                    setAdjustReason(e.target.value);
                    setAdjustError('');
                  }}
                  placeholder={
                    adjustMode === 'add'
                      ? 'e.g. Opening till float, Owner cash top-up'
                      : 'e.g. Drawer cash count adjustment, Change correction'
                  }
                  required
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                />
                <div className="flex flex-wrap gap-1.5">
                  {(adjustMode === 'add'
                    ? ['Opening Till Float', 'Owner Cash Top-Up', 'Change Float Replenishment']
                    : ['Drawer Count Variance', 'Safe Withdrawal Correction', 'Cash Audit Adjustment']
                  ).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAdjustReason(preset)}
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-300 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {adjustError && (
                <p className="text-xs font-bold text-rose-400">{adjustError}</p>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAdjustCashModal(false)}
                  className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`py-3 rounded-xl text-white font-extrabold text-xs shadow-lg cursor-pointer ${
                    adjustMode === 'add'
                      ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/25'
                      : 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/25'
                  }`}
                >
                  {adjustMode === 'add' ? 'Add Cash' : 'Reduce Cash'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <OwnerPinPromptModal
        isOpen={Boolean(pendingOwnerAction)}
        onClose={() => setPendingOwnerAction(null)}
        allUsers={allUsers}
        masterPin={masterPin}
        title="Store Owner PIN Required"
        description={
          pendingOwnerAction?.type === 'bank_transfer'
            ? 'Enter the Store Owner PIN to transfer cash between Cash In-Hand and Bank/M-Pesa.'
            : pendingOwnerAction?.type === 'adjust_cash'
            ? 'Enter the Store Owner PIN to add or reduce register cash adjustments.'
            : 'Enter the Store Owner PIN to delete a cash movement entry.'
        }
        onAuthorized={() => {
          const action = pendingOwnerAction;
          setOwnerUnlocked(true);
          setPendingOwnerAction(null);
          if (!action) return;
          if (action.type === 'bank_transfer') launchBankTransferModal();
          else if (action.type === 'adjust_cash') launchAdjustCashModal();
          else if (action.type === 'delete_tx') setConfirmDeleteTxId(action.txId);
        }}
      />
    </div>
  );
};
