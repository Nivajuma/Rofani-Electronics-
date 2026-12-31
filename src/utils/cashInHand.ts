import { CashTransaction, Expense, Transaction } from '../types';
import { getActiveTenantStoreId } from './tenantScope';

export interface CashInHandMovement {
  id: string;
  source: 'sale' | 'expense' | 'cash_tx';
  direction: 'in' | 'out';
  title: string;
  party: string;
  category: string;
  referenceNo: string;
  date: string;
  timestamp: number;
  amount: number;
  notes?: string;
  entryKind: 'pos_sale' | 'expense' | 'bank_transfer' | 'cash_adjustment' | 'standard';
  transferTargetChannel?: 'bank_transfer' | 'mpesa';
  destinationAccount?: string;
  deletable: boolean;
  originalCashTxId?: string;
}

export interface CashInHandSummary {
  currentCashBalance: number;
  totalCashInflows: number;
  totalCashOutflows: number;
  cashSalesTotal: number;
  manualCashInTotal: number;
  cashExpensesTotal: number;
  manualCashOutTotal: number;
  bankTransfersTotal: number;
  adjustmentsNet: number;
  movements: CashInHandMovement[];
  baselineBalance?: number;
  baselineAsOfTimestamp?: number;
}

export interface CashBalanceSummarySnapshot {
  balance: number;
  asOfTimestamp: number;
  updatedAt: string;
}

const CASH_BALANCE_SUMMARY_PREFIX = 'rofani_cash_balance_summary_v1_';

export function loadCachedCashBalanceSummary(storeId?: string | null): CashBalanceSummarySnapshot | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const key = `${CASH_BALANCE_SUMMARY_PREFIX}${(storeId || 'default').trim()}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.balance === 'number' &&
      Number.isFinite(parsed.balance) &&
      typeof parsed.asOfTimestamp === 'number' &&
      Number.isFinite(parsed.asOfTimestamp)
    ) {
      return {
        balance: parsed.balance,
        asOfTimestamp: parsed.asOfTimestamp,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date(parsed.asOfTimestamp).toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCashBalanceSummary(storeId: string | null | undefined, snapshot: CashBalanceSummarySnapshot): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (!Number.isFinite(snapshot.balance) || !Number.isFinite(snapshot.asOfTimestamp)) return;
    const key = `${CASH_BALANCE_SUMMARY_PREFIX}${(storeId || 'default').trim()}`;
    window.localStorage.setItem(key, JSON.stringify(snapshot));
  } catch {}
}

const safeNumber = (val: unknown): number => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const parsed = parseFloat(val.replace(/,/g, '').trim());
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const parseTimestamp = (dateInput: string | number | undefined): number => {
  if (typeof dateInput === 'number') return Number.isFinite(dateInput) ? dateInput : 0;
  if (!dateInput) return 0;
  const ms = Date.parse(String(dateInput));
  return Number.isFinite(ms) ? ms : 0;
};

export const isPhysicalCashMethod = (method?: string | null): boolean => {
  const m = String(method || '').trim().toLowerCase();
  if (!m) return false;
  if (
    m.includes('mpesa') ||
    m.includes('m-pesa') ||
    m.includes('bank') ||
    m.includes('credit') ||
    m.includes('cheque') ||
    m.includes('card') ||
    m.includes('wallet')
  ) {
    return false;
  }
  return m === 'cash' || m.includes('drawer') || m.includes('till_cash');
};

export const isBankTransferCashEntry = (c: CashTransaction): boolean =>
  c.entryKind === 'bank_transfer' ||
  c.category === 'Bank Deposit (Vault to Bank)' ||
  c.category === 'Transfer to M-Pesa Account';

export const isCashAdjustmentEntry = (c: CashTransaction): boolean =>
  c.entryKind === 'cash_adjustment' ||
  c.category === 'Cash Drawer Adjustment (Add)' ||
  c.category === 'Cash Drawer Adjustment (Reduce)';

export function getNetCashCollectedFromSale(tx: Transaction): number {
  const grandTotal = Math.max(0, safeNumber(tx.grandTotal ?? tx.total ?? (tx as any).totalAmount));

  if (Array.isArray(tx.payments) && tx.payments.length > 0) {
    let rawCash = 0;
    let totalTendered = 0;
    tx.payments.forEach((p) => {
      const amt = Math.max(0, safeNumber(p.amount));
      totalTendered += amt;
      if (String(p.method || '').toLowerCase() === 'cash') {
        rawCash += amt;
      }
    });
    if (rawCash <= 0) return 0;
    const explicitChange = Math.max(0, safeNumber((tx as any).changeReturned ?? (tx as any).changeGiven));
    const excessTender = grandTotal > 0 ? Math.max(0, totalTendered - grandTotal) : 0;
    const changeDeducted = Math.max(explicitChange, excessTender);
    return Math.max(0, rawCash - changeDeducted);
  }

  const pm = String(tx.paymentMethod || '').toLowerCase();
  if (pm && pm !== 'cash' && !pm.includes('drawer')) {
    return 0;
  }

  const paid = Math.max(0, safeNumber(tx.amountPaid ?? tx.grandTotal ?? tx.total ?? (tx as any).totalAmount));
  if (grandTotal > 0 && paid > grandTotal) {
    return grandTotal;
  }
  return paid;
}

export function computeCashInHandSummary(params: {
  transactions: Transaction[];
  expenses: Expense[];
  cashTransactions: CashTransaction[];
  storeId?: string | null;
  summaryBaseline?: CashBalanceSummarySnapshot | null;
}): CashInHandSummary {
  const { transactions = [], expenses = [], cashTransactions = [], storeId } = params;
  const resolvedBaseline =
    params.summaryBaseline === undefined
      ? loadCachedCashBalanceSummary(storeId || getActiveTenantStoreId())
      : params.summaryBaseline;
  const baselineCutoffMs =
    resolvedBaseline && Number.isFinite(resolvedBaseline.balance) && Number.isFinite(resolvedBaseline.asOfTimestamp)
      ? resolvedBaseline.asOfTimestamp
      : 0;
  const hasValidBaseline = baselineCutoffMs > 0;

  const movements: CashInHandMovement[] = [];
  let cashSalesTotal = 0;
  let manualCashInTotal = 0;
  let cashExpensesTotal = 0;
  let manualCashOutTotal = 0;
  let bankTransfersTotal = 0;
  let adjustmentsNet = 0;

  transactions.forEach((tx) => {
    const cashAmt = getNetCashCollectedFromSale(tx);
    if (cashAmt <= 0) return;
    cashSalesTotal += cashAmt;
    const customerLabel = tx.customerName ? tx.customerName.trim() : '';
    const itemCount = Array.isArray(tx.items)
      ? tx.items.reduce((s, it) => s + Math.max(0, Number(it.quantity || 0)), 0)
      : 0;
    movements.push({
      id: `sale-${tx.id}`,
      source: 'sale',
      direction: 'in',
      title: customerLabel ? `Cash Sale • ${customerLabel}` : 'POS Cash Sale',
      party: customerLabel || 'Walk-in Customer',
      category: 'POS Cash Sale',
      referenceNo: tx.receiptNumber || tx.id,
      date: tx.date,
      timestamp: parseTimestamp(tx.date),
      amount: cashAmt,
      notes: `${itemCount} item${itemCount === 1 ? '' : 's'}${(tx.salesRepName || tx.cashierName) ? ` • ${tx.salesRepName || tx.cashierName}` : ''}`,
      entryKind: 'pos_sale',
      deletable: false,
    });
  });

  expenses.forEach((exp) => {
    if (!isPhysicalCashMethod(exp.paymentMethod)) return;
    const amt = Math.max(0, safeNumber(exp.amount));
    if (amt <= 0) return;
    cashExpensesTotal += amt;
    movements.push({
      id: `exp-${exp.id}`,
      source: 'expense',
      direction: 'out',
      title: exp.description?.trim() || exp.category || 'Cash Expense',
      party: exp.category || 'Operating Expense',
      category: exp.category || 'Expense',
      referenceNo: exp.receiptNo || '',
      date: exp.date,
      timestamp: parseTimestamp(exp.date),
      amount: amt,
      notes: exp.recordedBy ? `Recorded by ${exp.recordedBy}` : undefined,
      entryKind: 'expense',
      deletable: false,
    });
  });

  cashTransactions.forEach((c) => {
    if (!isPhysicalCashMethod(c.paymentMethod)) return;
    const amt = Math.max(0, safeNumber(c.amount));
    if (amt <= 0) return;

    const isTransfer = isBankTransferCashEntry(c);
    const isAdjust = isCashAdjustmentEntry(c);
    const entryKind: CashInHandMovement['entryKind'] = isTransfer
      ? 'bank_transfer'
      : isAdjust
      ? 'cash_adjustment'
      : 'standard';

    if (c.type === 'CASH_IN') {
      manualCashInTotal += amt;
      if (isAdjust) adjustmentsNet += amt;
    } else {
      manualCashOutTotal += amt;
      if (isTransfer) bankTransfersTotal += amt;
      if (isAdjust) adjustmentsNet -= amt;
    }

    let title = c.sourceDestination?.trim() || c.description?.trim() || c.category;
    if (isTransfer) {
      const dest =
        c.bankAccountName?.trim() ||
        c.destinationAccount?.trim() ||
        c.sourceDestination?.trim() ||
        (c.transferTargetChannel === 'mpesa' ? 'M-Pesa Account' : 'Bank Account');
      const isWithdrawalToCash =
        c.type === 'CASH_IN' ||
        c.transferDirection === 'bank_to_cash' ||
        c.category === 'Bank Withdrawal to Vault';
      title = isWithdrawalToCash ? `Withdrawal from ${dest}` : `Transfer to ${dest}`;
    } else if (isAdjust) {
      const reason = c.sourceDestination?.trim() || c.description?.trim() || 'Drawer Adjustment';
      title = c.type === 'CASH_IN' ? `Cash Adjustment (+) • ${reason}` : `Cash Adjustment (-) • ${reason}`;
    }

    movements.push({
      id: `ctx-${c.id}`,
      source: 'cash_tx',
      direction: c.type === 'CASH_IN' ? 'in' : 'out',
      title,
      party: c.destinationAccount?.trim() || c.sourceDestination?.trim() || c.category,
      category: c.category,
      referenceNo: c.referenceNo || '',
      date: c.date,
      timestamp: parseTimestamp(c.date),
      amount: amt,
      notes: c.notes || (c.description && c.description !== title ? c.description : undefined),
      entryKind,
      transferTargetChannel:
        c.transferTargetChannel ||
        (c.category === 'Transfer to M-Pesa Account' ? 'mpesa' : isTransfer ? 'bank_transfer' : undefined),
      destinationAccount: c.destinationAccount || c.sourceDestination,
      deletable: true,
      originalCashTxId: c.id,
    });
  });

  movements.sort((a, b) => {
    if (b.timestamp !== a.timestamp) return b.timestamp - a.timestamp;
    return String(b.id).localeCompare(String(a.id));
  });

  let deltaInflows = 0;
  let deltaOutflows = 0;
  if (hasValidBaseline) {
    movements.forEach((m) => {
      if (m.timestamp > baselineCutoffMs) {
        if (m.direction === 'in') deltaInflows += m.amount;
        else deltaOutflows += m.amount;
      }
    });
  }

  const totalCashInflows = hasValidBaseline
    ? (resolvedBaseline!.balance >= 0 ? resolvedBaseline!.balance : 0) + deltaInflows
    : cashSalesTotal + manualCashInTotal;
  const totalCashOutflows = hasValidBaseline
    ? (resolvedBaseline!.balance < 0 ? Math.abs(resolvedBaseline!.balance) : 0) + deltaOutflows
    : cashExpensesTotal + manualCashOutTotal;
  const currentCashBalance = hasValidBaseline
    ? resolvedBaseline!.balance + deltaInflows - deltaOutflows
    : totalCashInflows - totalCashOutflows;

  return {
    currentCashBalance,
    totalCashInflows,
    totalCashOutflows,
    cashSalesTotal,
    manualCashInTotal,
    cashExpensesTotal,
    manualCashOutTotal,
    bankTransfersTotal,
    adjustmentsNet,
    movements,
    ...(hasValidBaseline
      ? {
          baselineBalance: resolvedBaseline!.balance,
          baselineAsOfTimestamp: baselineCutoffMs,
        }
      : {}),
  };
}

/**
 * Single shared Cash in Hand formula used by both Dashboard and Reports.
 * Formula: Opening Cash + Cash Sales - Cash Expenses - Cash Removed.
 * - Defaults Opening Cash to 0 when empty/missing (never stock value).
 * - Excludes stock purchases and entries where paymentMethod is missing or not Cash (M-Pesa, Bank, Credit, Cheque, Card, Wallet).
 * - Always passes summaryBaseline: null so a stale localStorage balance snapshot cannot diverge between Dashboard and Reports.
 */
export function getCashInHand(params: {
  openingCash?: number | string | null;
  transactions?: Transaction[];
  expenses?: Expense[];
  cashTransactions?: CashTransaction[];
}): number {
  const rawOpening = params.openingCash;
  const openingCash =
    rawOpening === null || rawOpening === undefined || rawOpening === ''
      ? 0
      : safeNumber(rawOpening);

  const summary = computeCashInHandSummary({
    transactions: params.transactions ?? [],
    expenses: params.expenses ?? [],
    cashTransactions: params.cashTransactions ?? [],
    summaryBaseline: null,
  });

  const cashRemoved = summary.manualCashOutTotal - summary.manualCashInTotal;
  return openingCash + summary.cashSalesTotal - summary.cashExpensesTotal - cashRemoved;
}

