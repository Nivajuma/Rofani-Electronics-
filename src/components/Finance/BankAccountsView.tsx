import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Landmark,
  Lock,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  BankAccount,
  CashTransaction,
  Expense,
  PurchaseOrder,
  Transaction,
  User,
} from '../../types';
import { useCurrency } from '../../utils/currency';
import {
  BankAccountMovement,
  computeBankAccountsSummary,
} from '../../utils/bankAccounts';
import { isShopOwnerRole } from '../../utils/permissions';
import { OwnerPinPromptModal } from '../Auth/OwnerPinPromptModal';

interface BankAccountsViewProps {
  bankAccounts: BankAccount[];
  transactions: Transaction[];
  expenses: Expense[];
  purchaseOrders?: PurchaseOrder[];
  cashTransactions: CashTransaction[];
  currentUser: User;
  allUsers?: User[];
  masterPin?: string;
  storeName?: string;
  activeStoreId?: string;
  inPhoneFrame?: boolean;
  onSaveBankAccount: (account: BankAccount) => void;
  onDeleteBankAccount: (accountId: string) => void;
  onAddCashTransaction: (tx: CashTransaction) => void;
  onDeleteCashTransaction: (txId: string) => void;
  onBack?: () => void;
  onCloseHome?: () => void;
  onOpenCashInHand?: () => void;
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

const QUICK_BANK_PRESETS: Array<{ name: string; type: BankAccount['accountType'] }> = [
  { name: 'Co-op Bank', type: 'Bank' },
  { name: 'Equity Bank', type: 'Bank' },
  { name: 'KCB', type: 'Bank' },
  { name: 'M-Pesa Paybill / Till', type: 'M-Pesa Paybill / Till' },
];

export const BankAccountsView: React.FC<BankAccountsViewProps> = ({
  bankAccounts,
  transactions,
  expenses,
  purchaseOrders = [],
  cashTransactions,
  currentUser,
  allUsers = [],
  masterPin,
  storeName,
  activeStoreId,
  inPhoneFrame = false,
  onSaveBankAccount,
  onDeleteBankAccount,
  onAddCashTransaction,
  onDeleteCashTransaction,
  onBack,
  onCloseHome,
  onOpenCashInHand,
}) => {
  const { formatMoney, symbol } = useCurrency();
  const [ownerUnlocked, setOwnerUnlocked] = useState(false);
  const [showOwnerPinModal, setShowOwnerPinModal] = useState(false);
  const hasOwnerBankAccess = isShopOwnerRole(currentUser) || ownerUnlocked;

  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [accountSearchQuery, setAccountSearchQuery] = useState('');

  // Ledger Drill-down filters
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerDateFilter, setLedgerDateFilter] = useState<
    'all' | 'today' | 'week' | 'month' | 'custom'
  >('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'in' | 'out'>('all');

  // Add/Edit Bank Account Modal State
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<BankAccount | null>(null);
  const [formName, setFormName] = useState('');
  const [formAccountType, setFormAccountType] =
    useState<BankAccount['accountType']>('Bank');
  const [formAccountNumber, setFormAccountNumber] = useState('');
  const [formOpeningBalance, setFormOpeningBalance] = useState('0');
  const [formOpeningDate, setFormOpeningDate] = useState(getTodayYmd());
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState('');

  // Bank Entry Modal (Direct Deposit/Withdrawal OR Cash In-Hand Transfer)
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [entryMode, setEntryMode] = useState<'deposit' | 'withdrawal'>('deposit');
  const [entrySourceChannel, setEntrySourceChannel] = useState<'direct' | 'cash_in_hand'>(
    'direct'
  );
  const [entryAmount, setEntryAmount] = useState('');
  const [entryParty, setEntryParty] = useState('');
  const [entryDate, setEntryDate] = useState(getTodayYmd());
  const [entryReference, setEntryReference] = useState('');
  const [entryNotes, setEntryNotes] = useState('');
  const [entryError, setEntryError] = useState('');

  // Inline Delete Confirmations
  const [confirmDeleteAccountId, setConfirmDeleteAccountId] = useState<string | null>(null);
  const [confirmDeleteTxId, setConfirmDeleteTxId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const summary = useMemo(
    () =>
      computeBankAccountsSummary({
        bankAccounts,
        transactions,
        expenses,
        purchaseOrders,
        cashTransactions,
      }),
    [bankAccounts, transactions, expenses, purchaseOrders, cashTransactions]
  );

  const selectedSummary = useMemo(() => {
    if (!selectedAccountId) return null;
    return summary.byId[selectedAccountId] || null;
  }, [selectedAccountId, summary.byId]);

  const filteredAccounts = useMemo(() => {
    const q = accountSearchQuery.trim().toLowerCase();
    if (!q) return summary.accounts;
    return summary.accounts.filter((item) => {
      const hay = [
        item.account.name,
        item.account.accountNumber || '',
        item.account.accountType || '',
        item.account.notes || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [summary.accounts, accountSearchQuery]);

  const filteredMovements = useMemo(() => {
    if (!selectedSummary) return [];
    const todayYmd = getTodayYmd();
    const now = new Date();
    const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const weekAgoYmd = getLocalYmdFromInput(weekAgo.getTime());
    const monthStartYmd = getLocalYmdFromInput(monthStart.getTime());
    const term = ledgerSearch.trim().toLowerCase();

    return selectedSummary.movements.filter((m) => {
      if (directionFilter !== 'all' && m.direction !== directionFilter) return false;

      if (ledgerDateFilter !== 'all') {
        const itemYmd = getLocalYmdFromInput(m.date);
        if (!itemYmd) return false;
        if (ledgerDateFilter === 'today' && itemYmd !== todayYmd) return false;
        if (ledgerDateFilter === 'week' && (itemYmd < weekAgoYmd || itemYmd > todayYmd)) {
          return false;
        }
        if (ledgerDateFilter === 'month' && (itemYmd < monthStartYmd || itemYmd > todayYmd)) {
          return false;
        }
        if (ledgerDateFilter === 'custom') {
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
  }, [
    selectedSummary,
    directionFilter,
    ledgerDateFilter,
    customStartDate,
    customEndDate,
    ledgerSearch,
  ]);

  const filteredTotals = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    filteredMovements.forEach((m) => {
      if (m.direction === 'in') totalIn += m.amount;
      else totalOut += m.amount;
    });
    return { totalIn, totalOut };
  }, [filteredMovements]);

  const openAddBankModal = () => {
    setEditingAccount(null);
    setFormName('');
    setFormAccountType('Bank');
    setFormAccountNumber('');
    setFormOpeningBalance('0');
    setFormOpeningDate(getTodayYmd());
    setFormNotes('');
    setFormError('');
    setShowAccountModal(true);
  };

  const openEditBankModal = (account: BankAccount) => {
    setEditingAccount(account);
    setFormName(account.name || '');
    setFormAccountType(account.accountType || 'Bank');
    setFormAccountNumber(account.accountNumber || '');
    setFormOpeningBalance(
      Number.isFinite(account.openingBalance) ? String(account.openingBalance) : '0'
    );
    setFormOpeningDate(account.openingDate || getTodayYmd());
    setFormNotes(account.notes || '');
    setFormError('');
    setShowAccountModal(true);
  };

  const handleSaveAccountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    if (!cleanName) {
      setFormError('Enter a Bank or Account display name.');
      return;
    }

    const parsedOpening =
      formOpeningBalance.trim() === '' ? 0 : parseFloat(formOpeningBalance);
    if (!Number.isFinite(parsedOpening)) {
      setFormError('Enter a valid numeric Opening Balance (0 or higher).');
      return;
    }

    const nowIso = new Date().toISOString();
    const accountPayload: BankAccount = {
      id:
        editingAccount?.id ||
        `bank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      accountNumber: formAccountNumber.trim() || undefined,
      accountType: formAccountType || 'Bank',
      openingBalance: parsedOpening,
      openingDate: formOpeningDate || getTodayYmd(),
      notes: formNotes.trim() || undefined,
      storeId: editingAccount?.storeId || activeStoreId,
      createdAt: editingAccount?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    onSaveBankAccount(accountPayload);
    setShowAccountModal(false);
    showToast(
      editingAccount
        ? `Updated ${accountPayload.name}`
        : `Added ${accountPayload.name} to Bank Accounts`
    );
  };

  const openBankEntryModal = (mode: 'deposit' | 'withdrawal') => {
    if (!selectedSummary) return;
    setEntryMode(mode);
    setEntrySourceChannel('direct');
    setEntryAmount('');
    setEntryParty('');
    setEntryDate(getTodayYmd());
    setEntryReference(
      `${mode === 'deposit' ? 'BDEP' : 'BWDR'}-${Math.floor(10000 + Math.random() * 90000)}`
    );
    setEntryNotes('');
    setEntryError('');
    setShowEntryModal(true);
  };

  const handleSaveBankEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSummary) return;
    const amt = parseFloat(entryAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setEntryError('Enter a valid amount greater than 0.');
      return;
    }

    const account = selectedSummary.account;
    const nowIso = combineDateWithCurrentTimeIso(entryDate);
    const refNo =
      entryReference.trim() ||
      `BNK-${Math.floor(10000 + Math.random() * 90000)}`;
    const isMpesaAccount = account.accountType === 'M-Pesa Paybill / Till';

    if (entrySourceChannel === 'cash_in_hand') {
      const isCashToBank = entryMode === 'deposit';
      const tx: CashTransaction = {
        id: `ct-trf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: isCashToBank ? 'CASH_OUT' : 'CASH_IN',
        category: isCashToBank
          ? isMpesaAccount
            ? 'Transfer to M-Pesa Account'
            : 'Bank Deposit (Vault to Bank)'
          : 'Bank Withdrawal to Vault',
        amount: amt,
        date: nowIso,
        sourceDestination: account.name,
        destinationAccount: account.name,
        bankAccountId: account.id,
        bankAccountName: account.name,
        referenceNo: refNo,
        paymentMethod: 'cash',
        description: isCashToBank
          ? `Cash In-Hand deposit into ${account.name}`
          : `Bank withdrawal from ${account.name} to Cash In-Hand`,
        recordedBy: `${currentUser.name} (${currentUser.role})`,
        status: 'Completed',
        notes: entryNotes.trim() || undefined,
        entryKind: 'bank_transfer',
        transferDirection: isCashToBank ? 'cash_to_bank' : 'bank_to_cash',
        transferTargetChannel: isMpesaAccount ? 'mpesa' : 'bank_transfer',
        storeId: activeStoreId,
        updatedAt: new Date().toISOString(),
      };
      onAddCashTransaction(tx);
      setShowEntryModal(false);
      showToast(
        isCashToBank
          ? `Deposited ${formatMoney(amt, { showDecimals: true })} from Cash In-Hand to ${account.name}`
          : `Withdrew ${formatMoney(amt, { showDecimals: true })} from ${account.name} to Cash In-Hand`
      );
      return;
    }

    const partyLabel =
      entryParty.trim() ||
      (entryMode === 'deposit' ? 'Direct Bank Deposit' : 'Direct Bank Payment / Withdrawal');

    const tx: CashTransaction = {
      id: `ct-bnk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: entryMode === 'deposit' ? 'CASH_IN' : 'CASH_OUT',
      category: entryMode === 'deposit' ? 'Owner Capital / Equity' : 'Other Cash Out',
      amount: amt,
      date: nowIso,
      sourceDestination: partyLabel,
      destinationAccount: account.name,
      bankAccountId: account.id,
      bankAccountName: account.name,
      referenceNo: refNo,
      paymentMethod: isMpesaAccount ? 'mpesa' : 'bank_transfer',
      description: `${entryMode === 'deposit' ? 'Bank Deposit' : 'Bank Withdrawal'} (${account.name}) • ${partyLabel}`,
      recordedBy: `${currentUser.name} (${currentUser.role})`,
      status: 'Completed',
      notes: entryNotes.trim() || undefined,
      entryKind: 'bank_direct',
      storeId: activeStoreId,
      updatedAt: new Date().toISOString(),
    };
    onAddCashTransaction(tx);
    setShowEntryModal(false);
    showToast(
      `Recorded ${formatMoney(amt, { showDecimals: true })} ${
        entryMode === 'deposit' ? 'deposit into' : 'withdrawal from'
      } ${account.name}`
    );
  };

  const handleHeaderBack = () => {
    if (selectedAccountId) {
      setSelectedAccountId(null);
      setLedgerSearch('');
      setDirectionFilter('all');
      setLedgerDateFilter('all');
      return;
    }
    onBack?.();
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

  const getMovementBadgeLabel = (m: BankAccountMovement): string => {
    if (m.source === 'sale') return m.category || 'Sale';
    if (m.source === 'expense') return 'Expense';
    if (m.source === 'purchase_order') return 'Stock-In Payment';
    return m.category;
  };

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
          {(onBack || selectedAccountId) && (
            <button
              type="button"
              onClick={handleHeaderBack}
              className="h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer shrink-0"
              aria-label="Back to previous screen"
            >
              <ArrowLeft className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Back</span>
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-sm sm:text-base font-extrabold text-white tracking-tight truncate">
              {selectedSummary ? selectedSummary.account.name : 'Bank Accounts'}
            </h1>
            <p className="text-[11px] text-slate-400 truncate">
              {selectedSummary
                ? `${selectedSummary.account.accountType || 'Bank'}${
                    selectedSummary.account.accountNumber
                      ? ` • A/C ${selectedSummary.account.accountNumber}`
                      : ''
                  }`
                : `${storeName || 'Active Store'} • Connected Accounts & Banking Ledger`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!selectedSummary && onOpenCashInHand && (
            <button
              type="button"
              onClick={onOpenCashInHand}
              className="h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              title="Open Cash In-Hand"
            >
              <Wallet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="hidden sm:inline">Cash In-Hand</span>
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

      {/* Main Content */}
      {!hasOwnerBankAccess ? (
        <div className="flex-1 w-full max-w-md mx-auto px-4 py-12 flex items-center justify-center">
          <div className="w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center mx-auto">
              <Lock className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-extrabold text-white">Bank Accounts Locked</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Store bank balances, Paybill/Till accounts, and bank transfers require the Store Owner PIN.
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowOwnerPinModal(true)}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Unlock with Store Owner PIN</span>
              </button>
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer transition"
                >
                  Go Back
                </button>
              )}
            </div>
          </div>
          <OwnerPinPromptModal
            isOpen={showOwnerPinModal}
            onClose={() => setShowOwnerPinModal(false)}
            allUsers={allUsers}
            masterPin={masterPin}
            title="Unlock Bank Accounts"
            description="Enter the Store Owner PIN to access store bank accounts and transfers."
            onAuthorized={() => {
              setOwnerUnlocked(true);
              setShowOwnerPinModal(false);
            }}
          />
        </div>
      ) : selectedSummary ? (
        /* ========================================================= */
        /* SELECTED BANK ACCOUNT DRILL-DOWN LEDGER                    */
        /* ========================================================= */
        <div className="flex-1 w-full max-w-3xl mx-auto px-3 sm:px-5 pt-3.5 pb-32 space-y-4">
          {/* Account Hero Balance Card */}
          <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-sky-950/80 border border-sky-700/60 text-sky-300">
                    {selectedSummary.account.accountType || 'Bank'}
                  </span>
                  {selectedSummary.account.accountNumber && (
                    <span className="text-[11px] font-mono text-slate-400">
                      #{selectedSummary.account.accountNumber}
                    </span>
                  )}
                </div>
                <div
                  className={`text-3xl sm:text-4xl font-black font-mono tabular-nums tracking-tight mt-2 ${
                    selectedSummary.currentBalance < 0 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {selectedSummary.currentBalance < 0 ? '-' : ''}
                  {formatMoney(Math.abs(selectedSummary.currentBalance), {
                    showDecimals: true,
                  })}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Opening Balance + Bank Inflows − Bank Outflows
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditBankModal(selectedSummary.account)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white cursor-pointer transition"
                  title="Edit Bank Account"
                  aria-label="Edit Bank Account"
                >
                  <Pencil className="w-4 h-4 text-sky-400" />
                </button>
                {confirmDeleteAccountId === selectedSummary.account.id ? (
                  <div className="flex items-center gap-1 bg-slate-950 border border-rose-500/40 rounded-xl p-1">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteBankAccount(selectedSummary.account.id);
                        setConfirmDeleteAccountId(null);
                        setSelectedAccountId(null);
                        showToast(`Deleted ${selectedSummary.account.name}`);
                      }}
                      className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAccountId(null)}
                      className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px] font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAccountId(selectedSummary.account.id)}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-rose-950/80 border border-slate-700 hover:border-rose-600/60 text-slate-300 hover:text-rose-400 cursor-pointer transition"
                    title="Delete Bank Account"
                    aria-label="Delete Bank Account"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800/80">
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-2.5 py-2">
                <p className="text-[10px] text-slate-400 font-semibold">Opening</p>
                <p className="text-xs font-bold text-slate-200 font-mono tabular-nums mt-0.5 truncate">
                  {formatMoney(selectedSummary.openingBalance, { showDecimals: true })}
                </p>
              </div>
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-2.5 py-2">
                <p className="text-[10px] text-slate-400 font-semibold">Inflows (+)</p>
                <p className="text-xs font-bold text-emerald-400 font-mono tabular-nums mt-0.5 truncate">
                  {formatMoney(selectedSummary.totalInflows, { showDecimals: true })}
                </p>
              </div>
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-2.5 py-2">
                <p className="text-[10px] text-slate-400 font-semibold">Outflows (-)</p>
                <p className="text-xs font-bold text-rose-400 font-mono tabular-nums mt-0.5 truncate">
                  {formatMoney(selectedSummary.totalOutflows, { showDecimals: true })}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => openBankEntryModal('deposit')}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/20 cursor-pointer transition active:scale-[0.98]"
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>Deposit (+)</span>
              </button>
              <button
                type="button"
                onClick={() => openBankEntryModal('withdrawal')}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-rose-300 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition active:scale-[0.98]"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Withdraw / Pay (-)</span>
              </button>
            </div>
          </section>

          {/* Search & Filters */}
          <section className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 space-y-2.5 shadow-md">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={ledgerSearch}
                onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Search party, ref #, sale receipt, or notes..."
                className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-9 pr-9 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/50 focus:border-sky-500"
              />
              {ledgerSearch && (
                <button
                  type="button"
                  onClick={() => setLedgerSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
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
                    onClick={() => setLedgerDateFilter(preset.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition cursor-pointer border ${
                      ledgerDateFilter === preset.id
                        ? 'bg-sky-600/25 border-sky-500/60 text-sky-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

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

            {ledgerDateFilter === 'custom' && (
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

          {/* Banking Transactions List */}
          <section className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-lg">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-900/80">
              <div>
                <h2 className="text-xs sm:text-sm font-extrabold text-white tracking-tight">
                  Banking Transactions
                </h2>
                <p className="text-[11px] text-slate-400">
                  {filteredMovements.length} entr{filteredMovements.length === 1 ? 'y' : 'ies'}
                  {(ledgerSearch || ledgerDateFilter !== 'all' || directionFilter !== 'all') &&
                    ` • In +${formatMoney(filteredTotals.totalIn)} / Out -${formatMoney(
                      filteredTotals.totalOut
                    )}`}
                </p>
              </div>
            </div>

            {filteredMovements.length === 0 ? (
              <div className="px-4 py-12 text-center space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-slate-800/80 border border-slate-700/70 flex items-center justify-center mx-auto text-slate-400">
                  <Landmark className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-slate-200">
                  No banking transactions recorded
                </p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Deposits from Cash In-Hand, bank sales, stock-in payments, and bank expenses for{' '}
                  {selectedSummary.account.name} appear here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/90">
                {filteredMovements.map((m) => {
                  const isIn = m.direction === 'in';
                  return (
                    <div
                      key={m.id}
                      className="px-3.5 sm:px-4 py-3 flex items-start justify-between gap-3 hover:bg-slate-800/40 transition"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div
                          className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                            isIn
                              ? 'bg-emerald-950/70 border-emerald-700/50 text-emerald-400'
                              : 'bg-rose-950/70 border-rose-700/50 text-rose-400'
                          }`}
                        >
                          {isIn ? (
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
                              {getMovementBadgeLabel(m)}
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
                                  showToast('Banking entry removed');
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
                              onClick={() => setConfirmDeleteTxId(m.originalCashTxId!)}
                              className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800 transition cursor-pointer"
                              title="Delete entry"
                              aria-label="Delete entry"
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
      ) : bankAccounts.length === 0 ? (
        /* ========================================================= */
        /* CLEAN EMPTY-STATE ONBOARDING SCREEN (+ Add Bank)          */
        /* ========================================================= */
        <div className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 pt-6 pb-36 flex flex-col justify-between">
          <div className="space-y-6 my-auto">
            {/* Hero Bank Illustration / Icon */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 text-center shadow-2xl space-y-4">
              <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-sky-500/20 via-indigo-500/15 to-emerald-500/15 border border-sky-500/30 flex items-center justify-center mx-auto shadow-lg shadow-sky-950/50 relative">
                <Landmark className="w-10 h-10 text-sky-400" strokeWidth={1.75} />
                <span className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-md border-2 border-slate-900">
                  <ShieldCheck className="w-4 h-4" />
                </span>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                  Set Up Store Bank Accounts
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
                  Connect your shop&apos;s bank accounts, Paybill, or Till numbers to track live balances and cash-to-bank deposits accurately.
                </p>
              </div>
            </div>

            {/* Two Feature Highlight Cards */}
            <div className="space-y-3">
              <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-4 flex items-center gap-3.5 shadow-md">
                <div className="w-11 h-11 rounded-xl bg-sky-950/90 border border-sky-700/60 text-sky-400 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-white">Add your bank account.</p>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Save Co-op, Equity, KCB, or M-Pesa Paybill/Till with opening balance.
                  </p>
                </div>
              </div>

              <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-4 flex items-center gap-3.5 shadow-md">
                <div className="w-11 h-11 rounded-xl bg-emerald-950/90 border border-emerald-700/60 text-emerald-400 flex items-center justify-center shrink-0">
                  <Landmark className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-white">
                    Record all your banking transactions.
                  </p>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Auto-sync cash deposits, bank transfers, POS cheques, stock-ins, and expenses.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ========================================================= */
        /* CONNECTED BANK ACCOUNTS LIST                              */
        /* ========================================================= */
        <div className="flex-1 w-full max-w-3xl mx-auto px-3 sm:px-5 pt-3.5 pb-36 space-y-4">
          {/* Combined Bank Balance Summary Card */}
          <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Total Bank Balance
                </p>
                <div
                  className={`text-3xl sm:text-4xl font-black font-mono tabular-nums tracking-tight mt-1 ${
                    summary.totalCombinedBalance < 0 ? 'text-rose-400' : 'text-sky-400'
                  }`}
                >
                  {summary.totalCombinedBalance < 0 ? '-' : ''}
                  {formatMoney(Math.abs(summary.totalCombinedBalance), {
                    showDecimals: true,
                  })}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Across {summary.accounts.length} connected account
                  {summary.accounts.length === 1 ? '' : 's'}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-sky-950/80 border border-sky-800/70 text-sky-400 shrink-0">
                <Landmark className="w-5 h-5" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80">
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-3 py-2">
                <p className="text-[10px] text-slate-400 font-semibold">Total Inflows (+)</p>
                <p className="text-xs font-bold text-emerald-400 font-mono tabular-nums mt-0.5">
                  {formatMoney(summary.totalCombinedInflows, { showDecimals: true })}
                </p>
              </div>
              <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-3 py-2">
                <p className="text-[10px] text-slate-400 font-semibold">Total Outflows (-)</p>
                <p className="text-xs font-bold text-rose-400 font-mono tabular-nums mt-0.5">
                  {formatMoney(summary.totalCombinedOutflows, { showDecimals: true })}
                </p>
              </div>
            </div>
          </section>

          {/* Search Accounts */}
          {summary.accounts.length > 2 && (
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={accountSearchQuery}
                onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                onChange={(e) => setAccountSearchQuery(e.target.value)}
                placeholder="Search bank name, till, or account number..."
                className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-9 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
              />
              {accountSearchQuery && (
                <button
                  type="button"
                  onClick={() => setAccountSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Account Cards */}
          <div className="space-y-3">
            {filteredAccounts.map((item) => {
              const isMpesa = item.account.accountType === 'M-Pesa Paybill / Till';
              return (
                <div
                  key={item.account.id}
                  className="bg-slate-900 border border-slate-800 hover:border-sky-500/50 rounded-2xl p-4 shadow-md transition"
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAccountId(item.account.id);
                        setLedgerSearch('');
                        setDirectionFilter('all');
                        setLedgerDateFilter('all');
                      }}
                      className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                          isMpesa
                            ? 'bg-emerald-950/80 border-emerald-700/60 text-emerald-400'
                            : 'bg-sky-950/80 border-sky-700/60 text-sky-400'
                        }`}
                      >
                        {isMpesa ? (
                          <Smartphone className="w-5 h-5" />
                        ) : (
                          <Landmark className="w-5 h-5" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                            {item.account.name}
                          </h3>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-slate-300">
                            {item.account.accountType || 'Bank'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate">
                          {item.account.accountNumber
                            ? `A/C / Till: ${item.account.accountNumber} • `
                            : ''}
                          Opening: {formatMoney(item.openingBalance, { showDecimals: true })}
                        </p>
                      </div>
                    </button>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span
                        className={`text-sm sm:text-base font-black font-mono tabular-nums ${
                          item.currentBalance < 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {item.currentBalance < 0 ? '-' : ''}
                        {formatMoney(Math.abs(item.currentBalance), {
                          showDecimals: true,
                        })}
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditBankModal(item.account)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
                          title="Edit Bank Account"
                          aria-label={`Edit ${item.account.name}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAccountId(item.account.id);
                            setLedgerSearch('');
                            setDirectionFilter('all');
                            setLedgerDateFilter('all');
                          }}
                          className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-300 text-[11px] font-bold cursor-pointer"
                        >
                          <span>View</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Centered + Add Bank Pill Button Above Bottom Navigation Bar */}
      {hasOwnerBankAccess && !selectedSummary && (
        <div
          className={`sticky z-30 mt-auto px-4 pb-3 flex justify-center pointer-events-none ${
            inPhoneFrame ? 'bottom-[70px]' : 'bottom-[72px] lg:bottom-5'
          }`}
        >
          <button
            type="button"
            onClick={openAddBankModal}
            className="pointer-events-auto min-h-[48px] px-7 py-3 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-2xl shadow-rose-950/60 border border-rose-400/30 transition active:scale-[0.97] cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" strokeWidth={2.5} />
            <span>+ Add Bank</span>
          </button>
        </div>
      )}

      {/* ADD / EDIT BANK ACCOUNT MODAL */}
      {showAccountModal && (
        <div className="fixed inset-0 z-[200] bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-2 sticky top-0 bg-slate-900 z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-950/80 border border-sky-700/60 text-sky-400 flex items-center justify-center">
                  <Landmark className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-white">
                    {editingAccount ? 'Edit Bank Account' : 'Add Bank Account'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Saved strictly to this store ({storeName || 'Active Store'})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAccountSubmit} className="p-5 pb-28 sm:pb-5 space-y-4">
              {/* Account Type */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Account Type
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['Bank', 'M-Pesa Paybill / Till', 'SACCO'] as const).map((typeOption) => (
                    <button
                      key={typeOption}
                      type="button"
                      onClick={() => setFormAccountType(typeOption)}
                      className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer transition text-center ${
                        formAccountType === typeOption
                          ? 'bg-sky-600/20 border-sky-500 text-sky-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {typeOption === 'M-Pesa Paybill / Till' ? 'M-Pesa Paybill/Till' : typeOption}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bank / Account Display Name */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Bank / Account Display Name *
                </label>
                <input
                  type="text"
                  value={formName}
                  onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                  onChange={(e) => {
                    setFormName(e.target.value);
                    setFormError('');
                  }}
                  placeholder="e.g. Co-op Bank, Equity Bank, KCB, M-Pesa Paybill"
                  required
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                />
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_BANK_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => {
                        setFormName(preset.name);
                        setFormAccountType(preset.type);
                        setFormError('');
                      }}
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-300 cursor-pointer"
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Account Number / Till Number */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Account Number / Till Number (Optional)
                </label>
                <input
                  type="text"
                  value={formAccountNumber}
                  onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                  onChange={(e) => setFormAccountNumber(e.target.value)}
                  placeholder="e.g. 01148920041200 or Paybill 247247"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-mono text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                />
              </div>

              {/* Opening Balance + Opening Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Opening Balance ({symbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={formOpeningBalance}
                    onFocus={(e) => {
                      e.currentTarget.select();
                      scrollFieldIntoViewOnMobile(e.currentTarget);
                    }}
                    onChange={(e) => {
                      setFormOpeningBalance(e.target.value);
                      setFormError('');
                    }}
                    placeholder="0"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-extrabold font-mono text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Opening Date
                  </label>
                  <input
                    type="date"
                    value={formOpeningDate}
                    onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                    onChange={(e) => setFormOpeningDate(e.target.value)}
                    required
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-sky-500/60"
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
                  value={formNotes}
                  onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Branch name, currency, or account purpose"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                />
              </div>

              {formError && <p className="text-xs font-bold text-rose-400">{formError}</p>}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAccountModal(false)}
                  className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs shadow-lg shadow-sky-600/25 cursor-pointer"
                >
                  {editingAccount ? 'Save Changes' : 'Save Bank Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECORD BANK DEPOSIT / WITHDRAWAL MODAL */}
      {showEntryModal && selectedSummary && (
        <div className="fixed inset-0 z-[200] bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-2 sticky top-0 bg-slate-900 z-10">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                    entryMode === 'deposit'
                      ? 'bg-emerald-950/80 border-emerald-700/60 text-emerald-400'
                      : 'bg-rose-950/80 border-rose-700/60 text-rose-400'
                  }`}
                >
                  {entryMode === 'deposit' ? (
                    <ArrowDownLeft className="w-4 h-4" />
                  ) : (
                    <ArrowUpRight className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-white">
                    {entryMode === 'deposit' ? 'Record Bank Deposit (+)' : 'Record Withdrawal (-)'}
                  </h3>
                  <p className="text-[11px] text-slate-400 truncate">
                    {selectedSummary.account.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowEntryModal(false)}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBankEntry} className="p-5 pb-28 sm:pb-5 space-y-4">
              {/* Source / Channel */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {entryMode === 'deposit' ? 'Funds Source' : 'Withdrawal Destination'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEntrySourceChannel('direct')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold cursor-pointer transition ${
                      entrySourceChannel === 'direct'
                        ? 'bg-sky-600/20 border-sky-500 text-sky-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {entryMode === 'deposit' ? 'External / Direct Deposit' : 'Direct Bank Payout'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntrySourceChannel('cash_in_hand')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold cursor-pointer transition ${
                      entrySourceChannel === 'cash_in_hand'
                        ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {entryMode === 'deposit' ? 'Cash In-Hand → Bank' : 'Bank → Cash In-Hand'}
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
                    Current: {formatMoney(selectedSummary.currentBalance, { showDecimals: true })}
                  </span>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={entryAmount}
                  onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                  onChange={(e) => {
                    setEntryAmount(e.target.value);
                    setEntryError('');
                  }}
                  placeholder="0.00"
                  required
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-base font-extrabold text-white font-mono placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                />
              </div>

              {entrySourceChannel === 'direct' && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {entryMode === 'deposit' ? 'Depositor / Source' : 'Payee / Reason'}
                  </label>
                  <input
                    type="text"
                    value={entryParty}
                    onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                    onChange={(e) => setEntryParty(e.target.value)}
                    placeholder={
                      entryMode === 'deposit'
                        ? 'e.g. Owner Capital Deposit, Settlement Batch'
                        : 'e.g. Bank Charges, Rent Standing Order, Owner Draw'
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Date
                  </label>
                  <input
                    type="date"
                    value={entryDate}
                    onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                    onChange={(e) => setEntryDate(e.target.value)}
                    required
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Reference / Slip #
                  </label>
                  <input
                    type="text"
                    value={entryReference}
                    onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                    onChange={(e) => setEntryReference(e.target.value)}
                    placeholder="e.g. EFT-9921"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={entryNotes}
                  onFocus={(e) => scrollFieldIntoViewOnMobile(e.currentTarget)}
                  onChange={(e) => setEntryNotes(e.target.value)}
                  placeholder="Optional details"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                />
              </div>

              {entryError && <p className="text-xs font-bold text-rose-400">{entryError}</p>}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowEntryModal(false)}
                  className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`py-3 rounded-xl text-white font-extrabold text-xs shadow-lg cursor-pointer ${
                    entryMode === 'deposit'
                      ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/25'
                      : 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/25'
                  }`}
                >
                  Save Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
