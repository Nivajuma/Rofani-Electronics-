import {
  BankAccount,
  CashTransaction,
  Expense,
  PurchaseOrder,
  Transaction,
} from '../types';

export interface BankAccountMovement {
  id: string;
  bankAccountId: string;
  source: 'sale' | 'expense' | 'cash_tx' | 'purchase_order';
  direction: 'in' | 'out';
  title: string;
  party: string;
  category: string;
  referenceNo: string;
  date: string;
  timestamp: number;
  amount: number;
  notes?: string;
  deletable: boolean;
  originalCashTxId?: string;
}

export interface BankAccountLedgerSummary {
  account: BankAccount;
  openingBalance: number;
  totalInflows: number;
  totalOutflows: number;
  currentBalance: number;
  movements: BankAccountMovement[];
}

export interface AllBankAccountsSummary {
  totalCombinedBalance: number;
  totalCombinedInflows: number;
  totalCombinedOutflows: number;
  accounts: BankAccountLedgerSummary[];
  byId: Record<string, BankAccountLedgerSummary>;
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

const normalizeName = (val?: string | null): string =>
  String(val || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

export const formatBankAccountLabel = (account: BankAccount): string => {
  const num = account.accountNumber?.trim();
  return num ? `${account.name} (${num})` : account.name;
};

const isInternalBankTransferEntry = (c: CashTransaction): boolean =>
  c.entryKind === 'bank_transfer' ||
  c.category === 'Bank Deposit (Vault to Bank)' ||
  c.category === 'Transfer to M-Pesa Account' ||
  c.category === 'Bank Withdrawal to Vault';

/**
 * Matches a record against one of the store's configured bankAccounts
 * using explicit bankAccountId first, and falling back cleanly to exact normalized account name
 * only when the record does not already reference a different bankAccountId.
 */
function resolveMatchedAccountId(
  accounts: BankAccount[],
  bankAccountId?: string,
  candidateNames: Array<string | undefined> = []
): string | null {
  if (bankAccountId && accounts.some((a) => a.id === bankAccountId)) {
    return bankAccountId;
  }
  if (bankAccountId) {
    // Explicit foreign or deleted account ID — do not re-assign by name
    return null;
  }
  for (const raw of candidateNames) {
    const norm = normalizeName(raw);
    if (!norm) continue;
    const found = accounts.find((a) => normalizeName(a.name) === norm || normalizeName(formatBankAccountLabel(a)) === norm);
    if (found) return found.id;
  }
  return null;
}

export function computeBankAccountsSummary(params: {
  bankAccounts: BankAccount[];
  transactions: Transaction[];
  expenses: Expense[];
  purchaseOrders?: PurchaseOrder[];
  cashTransactions: CashTransaction[];
}): AllBankAccountsSummary {
  const {
    bankAccounts = [],
    transactions = [],
    expenses = [],
    purchaseOrders = [],
    cashTransactions = [],
  } = params;

  const byId: Record<string, BankAccountLedgerSummary> = {};
  bankAccounts.forEach((account) => {
    const openingBalance = safeNumber(account.openingBalance);
    byId[account.id] = {
      account,
      openingBalance,
      totalInflows: 0,
      totalOutflows: 0,
      currentBalance: openingBalance,
      movements: [],
    };
  });

  const pushMovement = (movement: BankAccountMovement) => {
    const bucket = byId[movement.bankAccountId];
    if (!bucket) return;
    if (movement.direction === 'in') {
      bucket.totalInflows += movement.amount;
    } else {
      bucket.totalOutflows += movement.amount;
    }
    bucket.movements.push(movement);
  };

  if (bankAccounts.length === 0) {
    return {
      totalCombinedBalance: 0,
      totalCombinedInflows: 0,
      totalCombinedOutflows: 0,
      accounts: [],
      byId,
    };
  }

  // 1. Sales (POS Transactions paid via a linked Bank / Cheque / M-Pesa Paybill account)
  transactions.forEach((tx) => {
    const customerLabel = tx.customerName?.trim() || 'Walk-in Customer';
    const refNo = tx.receiptNumber || tx.id;
    const baseTimestamp = parseTimestamp(tx.date);

    if (Array.isArray(tx.payments) && tx.payments.length > 0) {
      tx.payments.forEach((p, idx) => {
        const amt = Math.max(0, safeNumber(p.amount));
        if (amt <= 0) return;
        const methodLower = String(p.method || '').toLowerCase();
        if (methodLower === 'cash' || methodLower === 'credit' || methodLower === 'wallet') return;

        const targetId = resolveMatchedAccountId(
          bankAccounts,
          p.bankAccountId || tx.bankAccountId,
          [p.bankAccountName, tx.bankAccountName]
        );
        if (!targetId) return;

        pushMovement({
          id: `sale-${tx.id}-${idx}`,
          bankAccountId: targetId,
          source: 'sale',
          direction: 'in',
          title: `POS Sale • ${customerLabel}`,
          party: customerLabel,
          category:
            methodLower === 'cheque'
              ? 'Cheque Sale'
              : methodLower === 'mpesa'
              ? 'M-Pesa Paybill / Till Sale'
              : 'Bank Transfer Sale',
          referenceNo: p.reference?.trim() || refNo,
          date: tx.date,
          timestamp: baseTimestamp,
          amount: amt,
          notes: `Receipt #${refNo}`,
          deletable: false,
        });
      });
      return;
    }

    const txMethod = String(tx.paymentMethod || '').toLowerCase();
    if (!txMethod || txMethod === 'cash' || txMethod === 'credit' || txMethod === 'wallet') return;
    const paid = Math.max(0, safeNumber(tx.amountPaid ?? tx.grandTotal ?? tx.total));
    if (paid <= 0) return;
    const targetId = resolveMatchedAccountId(bankAccounts, tx.bankAccountId, [tx.bankAccountName]);
    if (!targetId) return;

    pushMovement({
      id: `sale-${tx.id}`,
      bankAccountId: targetId,
      source: 'sale',
      direction: 'in',
      title: `POS Sale • ${customerLabel}`,
      party: customerLabel,
      category: txMethod === 'cheque' ? 'Cheque Sale' : 'Bank Sale',
      referenceNo: refNo,
      date: tx.date,
      timestamp: baseTimestamp,
      amount: paid,
      notes: `Receipt #${refNo}`,
      deletable: false,
    });
  });

  // 2. Expenses paid from a linked Bank Account
  expenses.forEach((exp) => {
    const amt = Math.max(0, safeNumber(exp.amount));
    if (amt <= 0) return;
    const methodLower = String(exp.paymentMethod || '').toLowerCase();
    if (methodLower === 'cash') return;

    const targetId = resolveMatchedAccountId(bankAccounts, exp.bankAccountId, [exp.bankAccountName]);
    if (!targetId) return;

    pushMovement({
      id: `exp-${exp.id}`,
      bankAccountId: targetId,
      source: 'expense',
      direction: 'out',
      title: exp.description?.trim() || exp.category || 'Expense Payment',
      party: exp.category || 'Operating Expense',
      category: exp.category || 'Expense',
      referenceNo: exp.receiptNo || '',
      date: exp.date,
      timestamp: parseTimestamp(exp.date),
      amount: amt,
      notes: exp.recordedBy ? `Paid by ${exp.recordedBy}` : undefined,
      deletable: false,
    });
  });

  // 3. CashTransactions: covers Cash In-Hand <-> Bank Transfers, Direct Bank Entries, and Supplier Payments
  cashTransactions.forEach((c) => {
    const amt = Math.max(0, safeNumber(c.amount));
    if (amt <= 0) return;

    const isTransfer = isInternalBankTransferEntry(c);
    const targetId = resolveMatchedAccountId(bankAccounts, c.bankAccountId, [
      c.bankAccountName,
      c.destinationAccount,
      c.sourceDestination,
    ]);
    if (!targetId) return;

    if (isTransfer) {
      const isBankToCash =
        c.transferDirection === 'bank_to_cash' ||
        c.category === 'Bank Withdrawal to Vault' ||
        c.type === 'CASH_IN';
      pushMovement({
        id: `ctx-${c.id}`,
        bankAccountId: targetId,
        source: 'cash_tx',
        direction: isBankToCash ? 'out' : 'in',
        title: isBankToCash ? 'Withdrawal to Cash In-Hand' : 'Deposit from Cash In-Hand',
        party: 'Cash In-Hand / Vault',
        category: isBankToCash ? 'Bank → Cash Withdrawal' : 'Cash → Bank Deposit',
        referenceNo: c.referenceNo || '',
        date: c.date,
        timestamp: parseTimestamp(c.date),
        amount: amt,
        notes: c.notes || c.description,
        deletable: true,
        originalCashTxId: c.id,
      });
      return;
    }

    // Non-internal CashTransaction: ignore physical 'cash' entries (already cash drawer only)
    if (String(c.paymentMethod || '').toLowerCase() === 'cash') return;

    const isIn = c.type === 'CASH_IN';
    pushMovement({
      id: `ctx-${c.id}`,
      bankAccountId: targetId,
      source: 'cash_tx',
      direction: isIn ? 'in' : 'out',
      title: c.sourceDestination?.trim() || c.description?.trim() || c.category,
      party: c.sourceDestination?.trim() || c.category,
      category: c.category,
      referenceNo: c.referenceNo || '',
      date: c.date,
      timestamp: parseTimestamp(c.date),
      amount: amt,
      notes: c.notes || c.description,
      deletable: true,
      originalCashTxId: c.id,
    });
  });

  // 4. Stock-Ins / Purchase Orders paid from a Bank Account WITHOUT loggedCashOutflow
  //    (When loggedCashOutflow is true, the outflow is already captured by its CashTransaction above.)
  purchaseOrders.forEach((po) => {
    if (po.loggedCashOutflow) return;
    const amt = Math.max(0, safeNumber(po.amountPaid));
    if (amt <= 0) return;

    const targetId = resolveMatchedAccountId(bankAccounts, po.bankAccountId, [po.bankAccountName]);
    if (!targetId) return;

    const methodLower = String(po.paymentMethod || '').toLowerCase();
    if (methodLower === 'cash') return;

    pushMovement({
      id: `po-${po.id}`,
      bankAccountId: targetId,
      source: 'purchase_order',
      direction: 'out',
      title: `Stock-In ${po.billNumber || po.poNumber} • ${po.supplierName}`,
      party: po.supplierName || 'Supplier',
      category: 'Supplier Stock-In / PO Payment',
      referenceNo: po.paymentReference || po.billNumber || po.poNumber,
      date: po.receivedAt || po.orderDate || po.createdAt,
      timestamp: parseTimestamp(po.receivedAt || po.orderDate || po.createdAt),
      amount: amt,
      notes: po.notes,
      deletable: false,
    });
  });

  const accounts: BankAccountLedgerSummary[] = bankAccounts.map((account) => {
    const summary = byId[account.id];
    summary.movements.sort((a, b) => {
      if (b.timestamp !== a.timestamp) return b.timestamp - a.timestamp;
      return String(b.id).localeCompare(String(a.id));
    });
    summary.currentBalance =
      summary.openingBalance + summary.totalInflows - summary.totalOutflows;
    return summary;
  });

  const totalCombinedBalance = accounts.reduce((s, a) => s + a.currentBalance, 0);
  const totalCombinedInflows = accounts.reduce((s, a) => s + a.totalInflows, 0);
  const totalCombinedOutflows = accounts.reduce((s, a) => s + a.totalOutflows, 0);

  return {
    totalCombinedBalance,
    totalCombinedInflows,
    totalCombinedOutflows,
    accounts,
    byId,
  };
}
