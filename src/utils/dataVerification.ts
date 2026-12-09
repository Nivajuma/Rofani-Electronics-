import {
  BankAccount,
  CashTransaction,
  Customer,
  Expense,
  Product,
  PurchaseOrder,
  Supplier,
  Transaction,
} from '../types';
import { computeCashInHandSummary } from './cashInHand';
import { computeBankAccountsSummary } from './bankAccounts';
import { formatMoney } from './currency';

export type VerificationSeverity = 'ok' | 'warning' | 'error';

export interface VerificationCheckItem {
  id: string;
  category: 'inventory' | 'cash_bank' | 'sales_parties';
  title: string;
  status: VerificationSeverity;
  summary: string;
  affectedCount: number;
  details: string[];
  autoFixable?: boolean;
}

export interface StoreVerificationReport {
  checkedAt: string;
  healthScore: number;
  totalIssues: number;
  fixableIssuesCount: number;
  checks: VerificationCheckItem[];
  reconciledTotals: {
    productsCount: number;
    totalStockUnits: number;
    stockValueAtSelling: number;
    stockValueAtCost: number;
    cashInHandBalance: number;
    bankAccountsBalance: number;
    totalSalesRevenue: number;
    totalReceivables: number;
    totalPayables: number;
  };
}

export function verifyStoreIntegrity(params: {
  products: Product[];
  transactions: Transaction[];
  expenses: Expense[];
  cashTransactions: CashTransaction[];
  bankAccounts: BankAccount[];
  purchaseOrders: PurchaseOrder[];
  customers: Customer[];
  suppliers: Supplier[];
  currency?: string;
}): StoreVerificationReport {
  const {
    products = [],
    transactions = [],
    expenses = [],
    cashTransactions = [],
    bankAccounts = [],
    purchaseOrders = [],
    customers = [],
    suppliers = [],
    currency,
  } = params;

  const checks: VerificationCheckItem[] = [];

  // 1. Inventory: stockQuantity vs legacy stock field alignment
  const stockMismatchProducts = products.filter((p) => {
    const sq = Number(p.stockQuantity ?? 0);
    const legacyStock = typeof p.stock === 'number' ? p.stock : sq;
    return !Number.isFinite(sq) || !Number.isFinite(legacyStock) || Math.abs(sq - legacyStock) > 0.0001;
  });
  checks.push({
    id: 'inv-stock-sync',
    category: 'inventory',
    title: 'Stock Quantity Field Synchronization',
    status: stockMismatchProducts.length > 0 ? 'warning' : 'ok',
    summary:
      stockMismatchProducts.length > 0
        ? `${stockMismatchProducts.length} product(s) have stockQuantity/stock field mismatch or NaN values.`
        : `All ${products.length} item stock counters are aligned.`,
    affectedCount: stockMismatchProducts.length,
    details: stockMismatchProducts
      .slice(0, 12)
      .map(
        (p) =>
          `${p.name}: stockQuantity=${String(p.stockQuantity)}, legacy=${String(p.stock)}`
      ),
    autoFixable: stockMismatchProducts.length > 0,
  });

  // 2. Inventory: Negative stock quantities
  const negativeStockProducts = products.filter((p) => Number(p.stockQuantity || 0) < 0);
  checks.push({
    id: 'inv-negative-stock',
    category: 'inventory',
    title: 'Negative Stock Quantities',
    status: negativeStockProducts.length > 0 ? 'error' : 'ok',
    summary:
      negativeStockProducts.length > 0
        ? `${negativeStockProducts.length} item(s) have negative stock balances.`
        : 'Zero negative stock balances detected.',
    affectedCount: negativeStockProducts.length,
    details: negativeStockProducts
      .slice(0, 12)
      .map((p) => `${p.name}: ${Number(p.stockQuantity || 0)} ${p.unit || 'pcs'}`),
    autoFixable: negativeStockProducts.length > 0,
  });

  // 3. Inventory: Pricing sanity (sellingPrice <= 0 or below costPrice)
  const pricingIssues = products.filter((p) => {
    const sp = Number(p.sellingPrice || 0);
    const cp = Number(p.costPrice || 0);
    return sp <= 0 || (cp > 0 && sp < cp);
  });
  checks.push({
    id: 'inv-pricing-sanity',
    category: 'inventory',
    title: 'Buying vs Selling Price Integrity',
    status: pricingIssues.length > 0 ? 'warning' : 'ok',
    summary:
      pricingIssues.length > 0
        ? `${pricingIssues.length} item(s) have selling price <= 0 or below buying price.`
        : 'All product buying & selling prices look healthy.',
    affectedCount: pricingIssues.length,
    details: pricingIssues
      .slice(0, 12)
      .map(
        (p) =>
          `${p.name}: BP ${formatMoney(Number(p.costPrice || 0), { currency })} vs SP ${formatMoney(Number(p.sellingPrice || 0), { currency })}`
      ),
  });

  // 4. Inventory: Missing SKU or Barcode
  const missingIdentifierProducts = products.filter(
    (p) => !String(p.sku || '').trim() && !String(p.barcode || '').trim()
  );
  checks.push({
    id: 'inv-missing-sku',
    category: 'inventory',
    title: 'SKU & Barcode Coverage',
    status: missingIdentifierProducts.length > 0 ? 'warning' : 'ok',
    summary:
      missingIdentifierProducts.length > 0
        ? `${missingIdentifierProducts.length} item(s) lack both SKU and Barcode.`
        : 'All items have an assigned SKU or Barcode.',
    affectedCount: missingIdentifierProducts.length,
    details: missingIdentifierProducts.slice(0, 12).map((p) => p.name),
    autoFixable: missingIdentifierProducts.length > 0,
  });

  // 5. Cash & Bank: Cash In-Hand reconciliation
  const cashSummary = computeCashInHandSummary({
    transactions,
    expenses,
    cashTransactions,
  });
  checks.push({
    id: 'cash-in-hand-ledger',
    category: 'cash_bank',
    title: 'Cash In-Hand Drawer Balance',
    status: cashSummary.currentCashBalance < 0 ? 'warning' : 'ok',
    summary:
      cashSummary.currentCashBalance < 0
        ? `Cash In-Hand is negative (${formatMoney(cashSummary.currentCashBalance, { currency })}). Verify cash expenses or bank deposits.`
        : `Cash In-Hand verified at ${formatMoney(cashSummary.currentCashBalance, { currency })} across ${cashSummary.movements.length} cash movement(s).`,
    affectedCount: cashSummary.currentCashBalance < 0 ? 1 : 0,
    details:
      cashSummary.currentCashBalance < 0
        ? [
            `Cash Inflows: ${formatMoney(cashSummary.totalCashInflows, { currency })}`,
            `Cash Outflows: ${formatMoney(cashSummary.totalCashOutflows, { currency })}`,
          ]
        : [],
  });

  // 6. Cash & Bank: Bank Accounts reconciliation & orphaned links
  const bankSummary = computeBankAccountsSummary({
    bankAccounts,
    transactions,
    expenses,
    purchaseOrders,
    cashTransactions,
  });
  const negativeBanks = bankSummary.accounts.filter((a) => a.currentBalance < 0);
  const accountIds = new Set(bankAccounts.map((a) => a.id));
  const orphanedTransfers = cashTransactions.filter(
    (c) => c.bankAccountId && !accountIds.has(c.bankAccountId)
  );
  const bankIssueCount = negativeBanks.length + orphanedTransfers.length;
  checks.push({
    id: 'bank-accounts-ledger',
    category: 'cash_bank',
    title: 'Bank & Paybill Ledger Reconciliation',
    status: bankIssueCount > 0 ? 'warning' : 'ok',
    summary:
      bankAccounts.length === 0
        ? 'No bank or Paybill accounts configured yet.'
        : bankIssueCount > 0
        ? `${negativeBanks.length} negative bank balance(s), ${orphanedTransfers.length} unlinked bank reference(s).`
        : `${bankAccounts.length} bank account(s) verified · Combined balance ${formatMoney(bankSummary.totalCombinedBalance, { currency })}.`,
    affectedCount: bankIssueCount,
    details: [
      ...negativeBanks.map(
        (b) => `${b.account.name}: ${formatMoney(b.currentBalance, { currency })}`
      ),
      ...orphanedTransfers
        .slice(0, 8)
        .map(
          (c) => `Missing account link on ${c.category} (${formatMoney(c.amount, { currency })})`
        ),
    ],
  });

  // 7. Sales Receipt Totals Check
  const invalidSales = transactions.filter((tx) => {
    const gt = Number(tx.grandTotal ?? 0);
    const paid = Number(tx.amountPaid ?? 0);
    const due = Number(tx.balanceDue ?? 0);
    if (!Number.isFinite(gt) || gt < 0) return true;
    if (tx.paymentStatus === 'Paid' && due > 0.5) return true;
    if (due > 0 && Math.abs(paid + due - gt) > 1) return true;
    return false;
  });
  checks.push({
    id: 'sales-receipt-math',
    category: 'sales_parties',
    title: 'Sales Receipt Payment Math',
    status: invalidSales.length > 0 ? 'warning' : 'ok',
    summary:
      invalidSales.length > 0
        ? `${invalidSales.length} receipt(s) have payment/balance status discrepancies.`
        : `All ${transactions.length} sales receipts balanced cleanly.`,
    affectedCount: invalidSales.length,
    details: invalidSales
      .slice(0, 12)
      .map(
        (tx) =>
          `${tx.receiptNumber || tx.id}: Total ${formatMoney(tx.grandTotal || 0, { currency })}, Paid ${formatMoney(tx.amountPaid || 0, { currency })}, Due ${formatMoney(tx.balanceDue || 0, { currency })}`
      ),
    autoFixable: invalidSales.length > 0,
  });

  // 8. Customer & Supplier Balance Consistency
  const negativePartyBalances = [
    ...customers
      .filter((c) => Number(c.currentBalanceDue || 0) < 0)
      .map((c) => `Customer ${c.name}: ${formatMoney(c.currentBalanceDue || 0, { currency })}`),
    ...suppliers
      .filter((s) => Number(s.currentBalanceDue || 0) < 0)
      .map((s) => `Supplier ${s.name}: ${formatMoney(s.currentBalanceDue || 0, { currency })}`),
  ];
  checks.push({
    id: 'parties-balances',
    category: 'sales_parties',
    title: 'Customer & Supplier Balance Integrity',
    status: negativePartyBalances.length > 0 ? 'warning' : 'ok',
    summary:
      negativePartyBalances.length > 0
        ? `${negativePartyBalances.length} customer/supplier profile(s) have negative debt/payable values.`
        : `${customers.length} customers and ${suppliers.length} suppliers verified.`,
    affectedCount: negativePartyBalances.length,
    details: negativePartyBalances.slice(0, 12),
    autoFixable: negativePartyBalances.length > 0,
  });

  const totalIssues = checks.reduce((s, c) => s + (c.status === 'ok' ? 0 : Math.max(1, c.affectedCount)), 0);
  const fixableIssuesCount = checks
    .filter((c) => c.autoFixable && c.affectedCount > 0)
    .reduce((s, c) => s + c.affectedCount, 0);

  const errorChecks = checks.filter((c) => c.status === 'error').length;
  const warningChecks = checks.filter((c) => c.status === 'warning').length;
  const healthScore = Math.max(15, Math.min(100, 100 - errorChecks * 20 - warningChecks * 8));

  const totalStockUnits = products.reduce((s, p) => s + Math.max(0, Number(p.stockQuantity || 0)), 0);
  const stockValueAtSelling = products.reduce(
    (s, p) => s + Math.max(0, Number(p.stockQuantity || 0)) * Math.max(0, Number(p.sellingPrice || 0)),
    0
  );
  const stockValueAtCost = products.reduce(
    (s, p) => s + Math.max(0, Number(p.stockQuantity || 0)) * Math.max(0, Number(p.costPrice || 0)),
    0
  );
  const totalSalesRevenue = transactions.reduce(
    (s, tx) => s + Math.max(0, Number(tx.grandTotal ?? tx.total ?? 0)),
    0
  );
  const totalReceivables = customers.reduce(
    (s, c) => s + Math.max(0, Number(c.currentBalanceDue || 0)),
    0
  );
  const totalPayables = suppliers.reduce(
    (s, sup) => s + Math.max(0, Number(sup.currentBalanceDue || 0)),
    0
  );

  return {
    checkedAt: new Date().toISOString(),
    healthScore,
    totalIssues,
    fixableIssuesCount,
    checks,
    reconciledTotals: {
      productsCount: products.length,
      totalStockUnits,
      stockValueAtSelling,
      stockValueAtCost,
      cashInHandBalance: cashSummary.currentCashBalance,
      bankAccountsBalance: bankSummary.totalCombinedBalance,
      totalSalesRevenue,
      totalReceivables,
      totalPayables,
    },
  };
}

export function buildReconciledProductFixes(products: Product[]): Product[] {
  const nowIso = new Date().toISOString();
  const changed: Product[] = [];
  products.forEach((p, idx) => {
    const rawQty = Number(p.stockQuantity ?? p.stock ?? 0);
    const safeQty = Number.isFinite(rawQty) ? Math.max(0, rawQty) : 0;
    const needsQtySync = p.stockQuantity !== safeQty || p.stock !== safeQty;
    const missingSku = !String(p.sku || '').trim() && !String(p.barcode || '').trim();
    if (needsQtySync || missingSku) {
      const nextSku =
        String(p.sku || '').trim() ||
        `SKU-${String(p.name || 'ITEM')
          .replace(/[^a-zA-Z0-9]/g, '')
          .slice(0, 4)
          .toUpperCase() || 'POS'}-${String(idx + 1).padStart(3, '0')}`;
      changed.push({
        ...p,
        stockQuantity: safeQty,
        stock: safeQty,
        sku: missingSku ? nextSku : p.sku,
        updatedAt: nowIso,
      });
    }
  });
  return changed;
}

const escapeCsv = (val: unknown): string => {
  const s = val === null || val === undefined ? '' : String(val);
  return `"${s.replace(/"/g, '""')}"`;
};

export function buildProductsCatalogCSV(params: {
  products: Product[];
  suppliers?: Supplier[];
  currency?: string;
}): string {
  const { products = [], suppliers = [], currency = 'KES' } = params;
  const supById = new Map(suppliers.map((s) => [s.id, s.name]));
  const headers = [
    'ID',
    'Item Name',
    'Category',
    'Subcategory',
    'SKU',
    'Barcode',
    `Buying Price (${currency})`,
    `Selling Price (${currency})`,
    `Wholesale Price (${currency})`,
    'Stock Balance',
    'Min Stock Alert',
    'Unit',
    'Supplier',
    'Expiry Date',
  ];
  const lines = [headers.map(escapeCsv).join(',')];
  products.forEach((p) => {
    const supName = p.supplierName || (p.supplierId ? supById.get(p.supplierId) || p.supplierId : '');
    lines.push(
      [
        p.id,
        p.name,
        p.category || 'General',
        p.subcategory || '',
        p.sku || '',
        p.barcode || '',
        Number(p.costPrice ?? 0),
        Number(p.sellingPrice ?? 0),
        Number(p.wholesalePrice ?? 0),
        Number(p.stockQuantity ?? 0),
        Number(p.minStockAlert ?? 0),
        p.unit || 'pcs',
        supName,
        p.expiryDate || '',
      ]
        .map(escapeCsv)
        .join(',')
    );
  });
  return lines.join('\n');
}
