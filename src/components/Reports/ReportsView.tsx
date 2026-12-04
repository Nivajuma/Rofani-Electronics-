import React, { useState, useMemo } from 'react';
import {
  FileText,
  Search,
  ArrowLeft,
  ChevronRight,
  Download,
  Share2,
  Calendar,
  DollarSign,
  TrendingUp,
  Package,
  Users,
  Building2,
  PieChart,
  ShieldAlert,
  CheckCircle,
  X,
  Printer,
  Sparkles,
  Tag,
  Clock,
  ShieldCheck,
  Receipt,
  CreditCard,
  Landmark,
  Layers,
  ShoppingCart,
  Lock,
  Trash2,
  GitBranch,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';
import { Transaction, Product, Customer, Supplier, Expense, PurchaseOrder, User, WorkerSalaryPayout, StaffCommissionPayout, CustomerReturnRecord, StoreSubscriptionProfile } from '../../types';
import { KraTotComplianceCenter } from './KraTotComplianceCenter';
import { DailyOverviewCard } from './DailyOverviewCard';
import { WorkersWagesCommissionsReport } from '../Attendance/WorkersWagesCommissionsReport';
import {
  fetchMultiBranchCombinedAnalytics,
  MultiBranchCombinedReport,
  fetchTransactionsByDateRangeFromCloud,
  fetchExpensesByDateRangeFromCloud,
  canAttemptCloudRead,
} from '../../lib/cloudSync';
import { getIsQuotaExceeded } from '../../lib/firebase';
import { getEffectiveBranchStatus } from '../../utils/branchLicensing';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useTransactionSettings } from '../../utils/transactionSettings';
import { useShopFeatures } from '../../utils/shopFeatures';
import { useI18n } from '../../utils/i18n';
import { useCurrency } from '../../utils/currency';
import {
  useExportShareLock,
  downloadBlobFile,
  triggerNativeOrWhatsAppShare,
} from '../../utils/useExportShareLock';
import { HeaderDownloadButton, DownloadAsModal } from '../Common/DownloadAsModal';
import {
  getLocalDateString,
  getYesterdayLocalDateString,
  getTransactionLocalDateKey,
  formatLocalYmd,
  formatTransactionDateDisplay,
} from '../../utils/dateHelpers';
import {
  exportSalesReportPDF,
  exportProfitReportPDF,
  exportItemMovementPDF,
  exportCustomerReportPDF,
  exportKRATaxReportPDF,
  exportReceiptPDF,
} from '../../utils/pdfGenerator';
import { hasWorkerPermission } from '../../utils/permissions';
import { ReceiptModal } from '../POS/ReceiptModal';

const formatReportPaymentMethod = (method?: string): string => {
  switch (method) {
    case 'mpesa':
      return 'M-Pesa';
    case 'credit_card':
      return 'Card';
    case 'wallet':
      return 'Wallet';
    case 'credit':
      return 'Credit';
    case 'cheque':
      return 'Cheque';
    case 'upi':
      return 'Bank Transfer';
    case 'cash':
      return 'Cash';
    default:
      return method || 'Cash';
  }
};

interface ReportsViewProps {
  transactions: Transaction[];
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  expenses: Expense[];
  purchaseOrders?: PurchaseOrder[];
  customerReturns?: CustomerReturnRecord[];
  auditLogs?: any[];
  currentUser?: User;
  onBack?: () => void;
  onUpdateTransaction?: (updatedTx: Transaction, updatedProducts: Product[]) => void;
  onDeleteTransaction?: (txId: string, updatedProducts: Product[]) => void;
  activeStoreId?: string;
  masterPin?: string;
  allUsers?: User[];
  salaryPayouts?: WorkerSalaryPayout[];
  commissionPayouts?: StaffCommissionPayout[];
  storeName?: string;
  storeKraPin?: string;
  onAddExpense?: (expense: Expense) => void;
  inPhoneFrame?: boolean;
  groupBranches?: StoreSubscriptionProfile[];
  onOpenMultiBranch?: () => void;
  onSyncDateRangeFromCloud?: (startIso: string, endIso: string) => Promise<{ salesCount: number; expensesCount: number }>;
}

interface ReportItem {
  id: string;
  title: string;
  category?: string;
  description: string;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  transactions,
  products,
  customers,
  suppliers,
  expenses,
  purchaseOrders = [],
  customerReturns = [],
  auditLogs = [],
  currentUser,
  onBack,
  onUpdateTransaction,
  onDeleteTransaction,
  activeStoreId,
  masterPin = '1234',
  allUsers = [],
  salaryPayouts = [],
  commissionPayouts = [],
  storeName,
  storeKraPin,
  onAddExpense,
  inPhoneFrame = false,
  groupBranches = [],
  onOpenMultiBranch,
  onSyncDateRangeFromCloud,
}) => {
  const { dir, t } = useI18n();
  const { symbol, formatMoney } = useCurrency();
  const [txSettings] = useTransactionSettings(activeStoreId);
  const [shopFeatures] = useShopFeatures(activeStoreId);
  const isTaxFeatureEnabled = Boolean(shopFeatures.enableTax);
  const canViewTotalSales = !currentUser || hasWorkerPermission(currentUser, 'canViewTotalSalesAmount');
  const canReprint = !currentUser || hasWorkerPermission(currentUser, 'canReprintReceipt');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReport, setSelectedReport] = useState<ReportItem | null>(null);
  const [datePreset, setDatePreset] = useState<'today' | 'yesterday' | 'week' | 'month' | 'custom'>('today');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [modalSearchQuery, setModalSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [multiBranchReport, setMultiBranchReport] = useState<MultiBranchCombinedReport | null>(null);
  const [isLoadingMultiBranch, setIsLoadingMultiBranch] = useState(false);
  const [isSyncingRange, setIsSyncingRange] = useState(false);

  // Drill-down Interactive States (z-[60] to sit above z-50 parent modals)
  const [selectedProductAudit, setSelectedProductAudit] = useState<Product | null>(null);
  const [selectedPartyLedger, setSelectedPartyLedger] = useState<any | null>(null);
  const [selectedTransactionDetail, setSelectedTransactionDetail] = useState<Transaction | null>(null);
  const [reprintPreviewTx, setReprintPreviewTx] = useState<Transaction | null>(null);
  const [pendingReprintTx, setPendingReprintTx] = useState<Transaction | null>(null);
  const [reprintPinInput, setReprintPinInput] = useState('');
  const [reprintPinError, setReprintPinError] = useState('');
  const [selectedMetricDetail, setSelectedMetricDetail] = useState<'revenue' | 'profit' | 'discounts' | 'netprofit' | null>(null);

  // New Date Drill-Down States for Sales & Purchase Reports
  const [selectedSaleDateGroup, setSelectedSaleDateGroup] = useState<{ dateStr: string; transactions: Transaction[] } | null>(null);
  const [selectedPurchaseDateGroup, setSelectedPurchaseDateGroup] = useState<{ dateStr: string; orders: PurchaseOrder[] } | null>(null);
  const [dateModalSearchQuery, setDateModalSearchQuery] = useState('');

  const { activeAction: exportAction, isBusy: isExportBusy, runLockedAction } = useExportShareLock();
  const [downloadModalContext, setDownloadModalContext] = useState<
    'directory' | 'report' | 'audit' | 'party' | 'tx' | 'sale_date' | 'purchase_date' | null
  >(null);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const getSelectedRangeIso = (): { startIso: string; endIso: string } => {
    const now = new Date();
    const toYmd = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (datePreset === 'custom' && customStartDate && customEndDate) {
      return { startIso: customStartDate, endIso: customEndDate };
    }
    if (datePreset === 'yesterday') {
      const y = new Date(now);
      y.setDate(now.getDate() - 1);
      const ymd = toYmd(y);
      return { startIso: ymd, endIso: ymd };
    }
    if (datePreset === 'week') {
      const w = new Date(now);
      w.setDate(now.getDate() - 7);
      return { startIso: toYmd(w), endIso: toYmd(now) };
    }
    if (datePreset === 'month') {
      const mStart = new Date(now.getFullYear(), now.getMonth(), 1);
      return { startIso: toYmd(mStart), endIso: toYmd(now) };
    }
    const today = toYmd(now);
    return { startIso: today, endIso: today };
  };

  const handleSyncSelectedRange = async () => {
    if (isSyncingRange) return;
    if (getIsQuotaExceeded() || !canAttemptCloudRead()) {
      triggerToast('Serving from Local Cache Mode (cloud sync paused while offline or quota-capped).');
      return;
    }
    const { startIso, endIso } = getSelectedRangeIso();
    setIsSyncingRange(true);
    try {
      if (onSyncDateRangeFromCloud) {
        const res = await onSyncDateRangeFromCloud(startIso, endIso);
        triggerToast(`Synced ${res.salesCount} sale(s) & ${res.expensesCount} expense(s) for ${startIso} – ${endIso}.`);
      } else {
        const [s, e] = await Promise.all([
          fetchTransactionsByDateRangeFromCloud(activeStoreId, startIso, endIso),
          fetchExpensesByDateRangeFromCloud(activeStoreId, startIso, endIso),
        ]);
        triggerToast(`Loaded ${s.length} sale(s) & ${e.length} expense(s) for ${startIso} – ${endIso}.`);
      }
    } catch {
      triggerToast('Using local cached records for this date range.');
    } finally {
      setIsSyncingRange(false);
    }
  };

  const loadMultiBranchReport = async () => {
    if (!groupBranches || groupBranches.length === 0) return;
    setIsLoadingMultiBranch(true);
    try {
      const report = await fetchMultiBranchCombinedAnalytics(
        groupBranches,
        activeStoreId || '',
        {
          products,
          transactions,
          expenses,
          users: allUsers,
          salaryPayouts,
          commissionPayouts,
        }
      );
      setMultiBranchReport(report);
    } finally {
      setIsLoadingMultiBranch(false);
    }
  };

  React.useEffect(() => {
    if (selectedReport?.id === 'multi_branch_combined') {
      loadMultiBranchReport();
    }
  }, [selectedReport?.id, groupBranches.length, activeStoreId]);

  // Historical Transaction Edit & PIN-Protected Delete State & Handlers
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editPaymentMethod, setEditPaymentMethod] = useState('');
  const [editCuin, setEditCuin] = useState('');
  const [editItems, setEditItems] = useState<Array<{ product: Product; quantity: number; unitPrice: number }>>([]);
  const [pinPromptAction, setPinPromptAction] = useState<{ mode: 'edit' | 'delete'; tx: Transaction } | null>(null);
  const [pinPromptInput, setPinPromptInput] = useState('');
  const [pinPromptError, setPinPromptError] = useState<string | null>(null);

  const toLocalDateTimeInput = (isoOrDate: string): string => {
    const d = new Date(isoOrDate);
    const target = Number.isNaN(d.getTime()) ? new Date() : d;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
  };

  const openEditReceiptDirect = (tx: Transaction) => {
    setEditingTransaction(tx);
    setEditCustomerName(tx.customerName || '');
    setEditDate(toLocalDateTimeInput(tx.date));
    setEditPaymentMethod(tx.paymentMethod || 'cash');
    setEditCuin(tx.cuin || '');
    setEditItems(tx.items.map(item => ({ ...item })));
  };

  const executeDeleteReceiptDirect = (tx: Transaction) => {
    const updatedProducts = products.map((p) => {
      const match = tx.items.find((it) => it.product?.id === p.id);
      if (!match) return p;
      return {
        ...p,
        stockQuantity: p.stockQuantity + match.quantity + (match.freeQuantity || 0),
        updatedAt: new Date().toISOString().slice(0, 10),
      };
    });
    if (onDeleteTransaction) {
      onDeleteTransaction(tx.id, updatedProducts);
    }
    if (selectedTransactionDetail?.id === tx.id) {
      setSelectedTransactionDetail(null);
    }
    triggerToast(`Receipt ${tx.receiptNumber} deleted & stock restored.`);
  };

  const handleOpenEditReceipt = (tx: Transaction) => {
    if (txSettings.passcodeForEditDelete) {
      setPinPromptAction({ mode: 'edit', tx });
      setPinPromptInput('');
      setPinPromptError(null);
      return;
    }
    openEditReceiptDirect(tx);
  };

  const handleRequestDeleteReceipt = (tx: Transaction) => {
    setPinPromptAction({ mode: 'delete', tx });
    setPinPromptInput('');
    setPinPromptError(null);
  };

  const handleConfirmPinProtectedAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinPromptAction) return;

    if (txSettings.passcodeForEditDelete) {
      const entered = pinPromptInput.trim();
      const isMasterValid = entered === (masterPin || '1234');
      const isAdminWorkerValid = (allUsers || []).some(
        (u) =>
          u.status !== 'inactive' &&
          (u.role === 'Admin' || u.role === 'Manager' || (u.roles || []).includes('Admin')) &&
          String(u.pin || '').trim() === entered
      );
      if (!isMasterValid && !isAdminWorkerValid) {
        setPinPromptError('Invalid Admin/Master PIN. Access denied.');
        return;
      }
    }

    const { mode, tx } = pinPromptAction;
    setPinPromptAction(null);
    setPinPromptInput('');
    setPinPromptError(null);

    if (mode === 'edit') {
      setSelectedTransactionDetail(null);
      openEditReceiptDirect(tx);
    } else {
      executeDeleteReceiptDirect(tx);
    }
  };

  const handleSaveEditedReceipt = () => {
    if (!editingTransaction) return;

    const updatedProducts = products.map(p => ({ ...p }));

    // Revert old transaction quantities back into stock
    editingTransaction.items.forEach(oldItem => {
      const prod = updatedProducts.find(p => p.id === oldItem.product.id);
      if (prod) {
        prod.stockQuantity += oldItem.quantity;
      }
    });

    // Deduct new edited quantities from stock
    let newSubtotal = 0;
    const newTxItems = editItems.map(item => {
      const itemTotal = item.quantity * item.unitPrice;
      newSubtotal += itemTotal;
      const prod = updatedProducts.find(p => p.id === item.product.id);
      if (prod) {
        prod.stockQuantity = Math.max(0, prod.stockQuantity - item.quantity);
      }
      return {
        product: { ...item.product, stockQuantity: prod ? prod.stockQuantity : item.product.stockQuantity },
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: 0,
        total: item.quantity * item.unitPrice
      };
    });

    const discountTotal = editingTransaction.discountTotal || 0;
    const taxTotal = editingTransaction.taxTotal || 0;
    const grandTotal = Math.max(0, newSubtotal - discountTotal + taxTotal);

    let updatedDateIso = editingTransaction.date;
    let updatedSaleDate = editingTransaction.saleDate || getTransactionLocalDateKey(editingTransaction);
    if (editDate) {
      const parsedDate = new Date(editDate);
      if (!Number.isNaN(parsedDate.getTime())) {
        updatedDateIso = parsedDate.toISOString();
        updatedSaleDate = getLocalDateString(parsedDate);
      }
    }

    const updatedTx: Transaction = {
      ...editingTransaction,
      date: updatedDateIso,
      saleDate: updatedSaleDate,
      customerName: editCustomerName,
      paymentMethod: editPaymentMethod as any,
      cuin: editCuin,
      items: newTxItems,
      subtotal: newSubtotal,
      grandTotal: grandTotal,
      amountPaid: grandTotal,
      balanceDue: 0,
      editedAt: new Date().toISOString()
    };

    if (onUpdateTransaction) {
      onUpdateTransaction(updatedTx, updatedProducts);
    }

    setEditingTransaction(null);
    setSelectedTransactionDetail(updatedTx);
    triggerToast(`Receipt ${updatedTx.receiptNumber} updated and stock adjusted successfully!`);
  };

  // Grouped Report Categories
  const reportGroups = [
    {
      categoryTitle: 'Core Financial & Sales Reports',
      reports: [
        ...(groupBranches && groupBranches.length > 0
          ? [
              {
                id: 'multi_branch_combined',
                title: 'Multi-Branch Group Sales & Profit',
                description:
                  'Branch-by-branch performance & combined sales, expenses, wages, net profit, and variance alerts.',
              },
            ]
          : []),
        { id: 'sale_report', title: 'Sale Report', description: 'Comprehensive gross sales, totals, and daily interactive date breakdown.' },
        { id: 'purchase_report', title: t('reports.purchaseReport'), description: 'Stock purchases, restocking records, and daily purchase order history.' },
        { id: 'day_book', title: 'Day Book', description: 'Chronological ledger of all cash, M-Pesa, and credit transactions.' },
        { id: 'all_transactions', title: 'All Transactions', description: 'Complete itemized receipt archive with payment mode details.' },
        { id: 'bill_wise_profit', title: 'Bill Wise Profit', description: 'Gross profit margins and COGS calculated per individual sales receipt.' },
        {
          id: 'profit_loss',
          title: 'Profit & Loss',
          description: isTaxFeatureEnabled
            ? 'Operating revenue minus cost of goods, overhead expenses, and store tax.'
            : 'Operating revenue minus cost of goods and overhead expenses.',
        },
        { id: 'cashflow', title: 'Cashflow', description: 'Cash-in and cash-out liquidity movements across POS tills and bank accounts.' },
        { id: 'balance_sheet', title: 'Balance Sheet', description: 'Total store assets (inventory valuation, receivables) vs liabilities.' },
        { id: 'trial_balance', title: 'Trial Balance', description: 'Verification of debit and credit balancing across financial ledgers.' },
        ...(isTaxFeatureEnabled
          ? [
              {
                id: 'kra_etims_report',
                title: 'Tax Reports & Fiscal Invoice Center',
                description:
                  'Configured Tax returns, tax summaries, filing exports, and optional fiscal invoice manager.',
              },
            ]
          : []),
      ],
    },
    {
      categoryTitle: 'Staff, Wages & Commissions Reports',
      reports: [
        {
          id: 'workers_wages_commissions',
          title: 'Workers Wages & Commissions Statement',
          description: 'Filter by custom date range (e.g. 21st–30th) to view worker wages, sales commissions, combined pay due, share, or print.',
        },
      ],
    },
    {
      categoryTitle: 'Party reports',
      reports: [
        { id: 'party_statement', title: 'Party Statement', description: 'Detailed account ledger for individual customer or supplier credit balances.' },
        { id: 'party_wp_loss', title: 'Party Wise Profit & Loss', description: 'Net profitability generated per customer account.' },
        { id: 'all_parties_report', title: 'All Parties Report', description: 'Summary directory of all registered customers and suppliers with badge indicators.' },
        { id: 'party_report_items', title: 'Party Report by Items', description: 'Item purchase history filtered by specific customer or supplier.' },
        { id: 'sale_purchase_party', title: 'Sale/Purchase by Party', description: 'Comparative trade volume analysis per trading partner.' },
      ],
    },
    {
      categoryTitle: 'Item/Stock reports',
      reports: [
        { id: 'stock_summary_report', title: 'Stock Summary Report', description: 'Total current stock quantities, valuation, and unit stock counts.' },
        { id: 'item_report_by_party', title: 'Item Report by Party', description: 'Track item sales and purchases filtered by specific customer or supplier.' },
        { id: 'item_wise_profit_loss', title: 'Item Wise Profit & Loss', description: 'Detailed margin breakdown per item (Selling Price minus Cost Price x Quantity Sold).' },
        { id: 'low_stock_summary_report', title: 'Low Stock Summary Report', description: 'Instant filter list showing items at or below reorder thresholds.' },
        { id: 'item_detail_report', title: 'Item Detail Report', description: 'Individual movement history, current stock, cost price, and sales history for selected items.' },
        { id: 'stock_detail_report', title: 'Stock Detail Report', description: 'In-depth audit trail of all stock adjustments, inflows, and outflows.' },
        { id: 'sale_purchase_by_item_category', title: 'Sale/Purchase By Item Category', description: 'Volume and revenue breakdown grouped by product categories (Electronics, Boutique, Accessories).' },
        { id: 'stock_summary_by_item_category', title: 'Stock summary By Item Category', description: 'Inventory stock balance aggregated per category.' },
        { id: 'item_batch_report', title: 'Item Batch Report', description: 'Track expiry dates, batch manufacturing codes, and batch-wise stock levels.' },
        { id: 'item_serial_report', title: 'Item Serial Report', description: 'Unique IMEI / Serial Number tracking for smartphones, electronics, and warranty claims.' },
        { id: 'item_wise_discount', title: 'Item Wise Discount', description: 'Track total discounts granted per item across all sales transactions.' },
      ],
    },
    {
      categoryTitle: 'Business status',
      reports: [
        { id: 'bank_statement', title: 'Bank Statement', description: 'M-Pesa till reconciliation, bank transfers, and electronic float settlements.' },
        { id: 'discount_report', title: 'Discount Report', description: 'Track promotional discounts, sale markdowns, and item-level price cuts across all transactions.' },
      ],
    },
    {
      categoryTitle: 'Expense reports',
      reports: [
        { id: 'expense_tx_report', title: 'Expense Transaction Report', description: 'Chronological listing of all store operating expenses and overheads.' },
        { id: 'expense_cat_report', title: 'Expense Category Report', description: 'Expenses grouped by category (Rent, Salaries, Utilities, Restock).' },
        { id: 'expense_item_report', title: 'Expense Item Report', description: 'Detailed breakdown of expense items and recurrent vendor bills.' },
      ],
    },
    {
      categoryTitle: 'Loan Reports',
      reports: [
        { id: 'loan_statement', title: 'Loan Statement', description: 'Worker salary advance loans and financing facility repayment schedules.' },
        { id: 'loan_outstanding', title: 'Loan Outstanding Report', description: 'Active balances due on worker loans and business credit facilities.' },
      ],
    },
  ];

  // Filter reports by search query
  const filteredGroups = useMemo(() => {
    if (!searchQuery.trim()) return reportGroups;
    const q = searchQuery.toLowerCase();
    return reportGroups
      .map((group) => ({
        ...group,
        reports: group.reports.filter(
          (r) => r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
        ),
      }))
      .filter((group) => group.reports.length > 0);
  }, [searchQuery, groupBranches?.length, isTaxFeatureEnabled, t]);

  // Real-time calculations for selected report modal
  const reportData = useMemo(() => {
    if (!selectedReport) return null;

    // Filter transactions by date preset using local YYYY-MM-DD / explicit saleDate
    const now = new Date();
    const todayYmd = getLocalDateString(now);
    const yesterdayYmd = getYesterdayLocalDateString(now);
    const weekStartObj = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
    const weekStartYmd = getLocalDateString(weekStartObj);
    const currentMonthKey = todayYmd.slice(0, 7);

    const filteredTx = transactions.filter((tx) => {
      const txKey = getTransactionLocalDateKey(tx);
      if (!txKey) return false;
      if (datePreset === 'today') {
        return txKey === todayYmd;
      } else if (datePreset === 'yesterday') {
        return txKey === yesterdayYmd;
      } else if (datePreset === 'week') {
        return txKey >= weekStartYmd && txKey <= todayYmd;
      } else if (datePreset === 'month') {
        return txKey.slice(0, 7) === currentMonthKey;
      } else if (datePreset === 'custom' && customStartDate && customEndDate) {
        return txKey >= customStartDate && txKey <= customEndDate;
      }
      return true;
    });

    const totalRev = filteredTx.reduce((sum, tx) => sum + tx.grandTotal, 0);
    const totalCollected = filteredTx.reduce((sum, tx) => sum + tx.amountPaid, 0);
    const totalBalance = filteredTx.reduce((sum, tx) => sum + tx.balanceDue, 0);

    let totalCogs = 0;
    let totalItemDiscounts = 0;
    filteredTx.forEach((tx) => {
      tx.items.forEach((it) => {
        totalCogs += (it.product.costPrice || 0) * it.quantity;
        totalItemDiscounts += (it.discount || 0) * it.quantity;
      });
      totalItemDiscounts += (tx.discountTotal || 0);
    });

    const grossProfit = totalRev - totalCogs;
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const activeTaxRate = Number(shopFeatures.taxRatePercent) > 0 ? Number(shopFeatures.taxRatePercent) : 1.5;
    const kraTot = isTaxFeatureEnabled ? totalRev * (activeTaxRate / 100) : 0;

    // Net Profit safeguard: If totalRev == 0, netProfit is 0 (preventing negative expense math)
    const netProfit = totalRev === 0 ? 0 : grossProfit - totalExpenses - kraTot;

    // Group transactions by date for Sales Report
    const salesByDateMap = new Map<string, Transaction[]>();
    filteredTx.forEach(tx => {
      const dStr = getTransactionLocalDateKey(tx);
      const list = salesByDateMap.get(dStr) || [];
      list.push(tx);
      salesByDateMap.set(dStr, list);
    });
    const salesByDateArray = Array.from(salesByDateMap.entries()).map(([dateStr, txs]) => ({
      dateStr,
      transactions: txs,
      totalCount: txs.length,
      totalRev: txs.reduce((s, t) => s + t.grandTotal, 0)
    })).sort((a, b) => b.dateStr.localeCompare(a.dateStr));

    // Group purchase orders by date for Purchase Report
    const samplePurchaseOrders = purchaseOrders.length > 0 ? purchaseOrders : [
      { id: 'po-1', poNumber: 'PO-2026-001', supplierId: 's1', supplierName: 'Techpoint Distributors', orderDate: new Date().toISOString(), expectedDeliveryDate: new Date().toISOString(), status: 'Received' as const, items: [{ productId: 'p1', productName: 'iPhone 15 Pro', quantityOrdered: 10, quantityReceived: 10, unitCost: 110000, totalCost: 1100000 }], totalCost: 1100000, createdAt: new Date().toISOString() },
      { id: 'po-2', poNumber: 'PO-2026-002', supplierId: 's2', supplierName: 'Samsung Kenya Ltd', orderDate: new Date(Date.now() - 86400000).toISOString(), expectedDeliveryDate: new Date().toISOString(), status: 'Received' as const, items: [{ productId: 'p2', productName: 'Galaxy S24 Ultra', quantityOrdered: 5, quantityReceived: 5, unitCost: 125000, totalCost: 625000 }], totalCost: 625000, createdAt: new Date(Date.now() - 86400000).toISOString() }
    ];

    const purchasesByDateMap = new Map<string, PurchaseOrder[]>();
    samplePurchaseOrders.forEach(po => {
      const dStr = new Date(po.orderDate).toISOString().split('T')[0];
      const list = purchasesByDateMap.get(dStr) || [];
      list.push(po);
      purchasesByDateMap.set(dStr, list);
    });
    const purchasesByDateArray = Array.from(purchasesByDateMap.entries()).map(([dateStr, pos]) => ({
      dateStr,
      orders: pos,
      totalCount: pos.length,
      totalCost: pos.reduce((s, o) => s + o.totalCost, 0)
    })).sort((a, b) => b.dateStr.localeCompare(a.dateStr));

    // Filtered products for item/stock reports
    const filteredProducts = products.filter((p) => {
      if (!modalSearchQuery.trim()) return true;
      const q = modalSearchQuery.toLowerCase();
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
    });

    // Filtered customers & suppliers
    const allParties = [
      ...customers.map(c => ({ ...c, partyType: 'Customer' as const, totalSales: totalRev, currentBalanceDue: c.currentBalanceDue || 0 })),
      ...suppliers.map(s => ({ ...s, partyType: 'Supplier' as const, totalSales: 0, currentBalanceDue: s.currentBalanceDue || 5000 }))
    ].filter(p => {
      if (!modalSearchQuery.trim()) return true;
      const q = modalSearchQuery.toLowerCase();
      return p.name.toLowerCase().includes(q) || p.phone.toLowerCase().includes(q);
    });

    // Filtered expenses
    const filteredExpenses = expenses.filter(e => {
      if (!modalSearchQuery.trim()) return true;
      const q = modalSearchQuery.toLowerCase();
      return e.description.toLowerCase().includes(q) || e.category.toLowerCase().includes(q);
    });

    // Category breakdown
    const categoryMap = new Map<string, { count: number; value: number; sales: number }>();
    products.forEach(p => {
      const cat = p.category || 'General';
      const existing = categoryMap.get(cat) || { count: 0, value: 0, sales: 0 };
      existing.count += 1;
      existing.value += p.stockQuantity * (p.costPrice || p.sellingPrice);
      categoryMap.set(cat, existing);
    });
    const categoryArray = Array.from(categoryMap.entries()).map(([category, data]) => ({
      category,
      ...data
    }));

    return {
      txCount: filteredTx.length,
      totalRev,
      totalCollected,
      totalBalance,
      totalCogs,
      grossProfit,
      totalExpenses,
      kraTot,
      netProfit,
      transactions: filteredTx,
      salesByDate: salesByDateArray,
      purchasesByDate: purchasesByDateArray,
      products: filteredProducts,
      parties: allParties,
      expenses: filteredExpenses,
      categories: categoryArray,
      totalItemDiscounts,
    };
  }, [selectedReport, datePreset, customStartDate, customEndDate, transactions, expenses, products, customers, suppliers, purchaseOrders, modalSearchQuery, isTaxFeatureEnabled, shopFeatures.taxRatePercent]);

  const buildPeriodLabel = () => {
    if (datePreset === 'custom' && customStartDate && customEndDate) {
      return `${customStartDate} to ${customEndDate}`;
    }
    return datePreset.toUpperCase();
  };

  const handleExportPDF = () => {
    if (!selectedReport || !reportData) return;
    void runLockedAction('pdf', () => {
      const id = selectedReport.id;
      const periodLabel = buildPeriodLabel();
      try {
        if (id === 'profit_loss' || id === 'balance_sheet' || id === 'trial_balance') {
          exportProfitReportPDF(reportData.transactions, reportData.expenses, periodLabel, {
            enableTax: isTaxFeatureEnabled,
            taxRatePercent: shopFeatures.taxRatePercent,
          });
        } else if (id === 'sale_report' || id === 'day_book' || id === 'all_transactions' || id === 'bill_wise_profit') {
          exportSalesReportPDF(reportData.transactions, periodLabel, {
            enableTax: isTaxFeatureEnabled,
            taxRatePercent: shopFeatures.taxRatePercent,
          });
        } else if (id === 'kra_etims_report') {
          exportKRATaxReportPDF(reportData.transactions, periodLabel, {
            storeName: storeName || 'Rofani POS',
            kraPin: storeKraPin,
          });
        } else if (id.includes('expense')) {
          const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
          doc.setFontSize(14);
          doc.text(`${storeName || 'Rofani POS'} - ${selectedReport.title}`, 14, 16);
          doc.setFontSize(10);
          doc.text(
            `Total Expenses: ${formatMoney(reportData.totalExpenses, { showDecimals: true })} | Entries: ${reportData.expenses.length}`,
            14,
            23
          );
          autoTable(doc, {
            startY: 28,
            head: [['Date', 'Category', 'Description', 'Method', `Amount (${symbol})`]],
            body: reportData.expenses.map((e) => [
              e.date,
              e.category,
              e.description,
              (e.paymentMethod || 'cash').toUpperCase(),
              Number(e.amount || 0).toLocaleString(),
            ]),
          });
          doc.save(`${selectedReport.id}_${new Date().toISOString().slice(0, 10)}.pdf`);
        } else if (id === 'purchase_report') {
          const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
          doc.setFontSize(14);
          doc.text(`${storeName || 'Rofani POS'} - Purchase / Stock-In Report`, 14, 16);
          doc.setFontSize(10);
          const totalCost = reportData.purchasesByDate.reduce((s, p) => s + p.totalCost, 0);
          doc.text(`Total Purchase Cost: ${formatMoney(totalCost)} | Period: ${periodLabel}`, 14, 23);
          const poRows = reportData.purchasesByDate.flatMap((g) =>
            g.orders.map((po) => [
              g.dateStr,
              po.poNumber,
              po.supplierName,
              po.status,
              Number(po.totalCost || 0).toLocaleString(),
            ])
          );
          autoTable(doc, {
            startY: 28,
            head: [['Date', 'PO #', 'Supplier', 'Status', `Total (${symbol})`]],
            body: poRows,
          });
          doc.save(`Purchase_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
        } else if (id.includes('party') || id === 'all_parties_report') {
          if (customers.length > 0 && suppliers.length === 0) {
            exportCustomerReportPDF(customers);
          } else {
            const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
            doc.setFontSize(14);
            doc.text(`${storeName || 'Rofani POS'} - ${selectedReport.title}`, 14, 16);
            autoTable(doc, {
              startY: 24,
              head: [['Party Name', 'Type', 'Phone', `Volume (${symbol})`, `Balance Due (${symbol})`]],
              body: reportData.parties.map((p: any) => [
                p.name,
                p.partyType,
                p.phone || 'N/A',
                Number(p.totalSales || 0).toLocaleString(),
                Number(p.currentBalanceDue || 0).toLocaleString(),
              ]),
            });
            doc.save(`${selectedReport.id}_${new Date().toISOString().slice(0, 10)}.pdf`);
          }
        } else if (id === 'multi_branch_combined' && multiBranchReport) {
          const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
          doc.setFontSize(14);
          doc.text(`${storeName || 'Rofani POS'} - Multi-Branch Group Report`, 14, 16);
          doc.setFontSize(10);
          doc.text(
            `Group Sales: ${formatMoney(Number(multiBranchReport.totals.salesTotal || 0))} | Net Profit: ${formatMoney(Number(multiBranchReport.totals.netProfit || 0))}`,
            14,
            23
          );
          autoTable(doc, {
            startY: 28,
            head: [['Branch', 'Code', 'City', `Sales (${symbol})`, `Exp+Wages (${symbol})`, `Net Profit (${symbol})`]],
            body: multiBranchReport.branches.map((b) => [
              b.branchName,
              b.branchCode,
              b.branchCity || '-',
              Math.round(Number(b.salesTotal || 0)).toLocaleString(),
              Math.round(Number(b.expensesTotal || 0) + Number(b.wagesTotal || 0)).toLocaleString(),
              Math.round(Number(b.netProfit || 0)).toLocaleString(),
            ]),
          });
          doc.save(`Multi_Branch_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
        } else if (id.includes('item') || id.includes('stock') || id.includes('category')) {
          exportItemMovementPDF(reportData.products, reportData.transactions);
        } else {
          const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
          doc.setFontSize(14);
          doc.text(`${storeName || 'Rofani POS'} - ${selectedReport.title}`, 14, 16);
          doc.setFontSize(10);
          doc.text(`Period: ${periodLabel}`, 14, 23);
          autoTable(doc, {
            startY: 28,
            head: [['Metric', 'Value']],
            body: [
              ['Total Revenue', formatMoney(reportData.totalRev)],
              ['Gross Profit', formatMoney(reportData.grossProfit)],
              ['Operating Expenses', formatMoney(reportData.totalExpenses)],
              ['Net Profit', formatMoney(reportData.netProfit)],
              ['Transactions Count', String(reportData.txCount)],
            ],
          });
          doc.save(`${selectedReport.id}_${new Date().toISOString().slice(0, 10)}.pdf`);
        }
        triggerToast(`📄 ${selectedReport.title} exported to PDF successfully!`);
      } catch {
        triggerToast(`📄 ${selectedReport.title} exported to PDF!`);
      }
    });
  };

  const handleExportCSV = () => {
    if (!selectedReport || !reportData) return;
    void runLockedAction('excel', () => {
      const id = selectedReport.id;
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      let csvRows: string[] = [];

      if (id.includes('expense')) {
        csvRows = [
          ['Date', 'Category', 'Description', 'Payment Method', 'Recorded By', `Amount (${symbol})`].join(','),
          ...reportData.expenses.map((e) =>
            [esc(e.date), esc(e.category), esc(e.description), esc(e.paymentMethod), esc(e.recordedBy), e.amount].join(',')
          ),
        ];
      } else if (id === 'purchase_report') {
        csvRows = [
          ['Date', 'PO Number', 'Supplier', 'Status', `Total Cost (${symbol})`].join(','),
          ...reportData.purchasesByDate.flatMap((g) =>
            g.orders.map((po) => [esc(g.dateStr), esc(po.poNumber), esc(po.supplierName), esc(po.status), po.totalCost].join(','))
          ),
        ];
      } else if (id.includes('party') || id === 'all_parties_report') {
        csvRows = [
          ['Party Name', 'Type', 'Phone', `Volume (${symbol})`, `Balance Due (${symbol})`].join(','),
          ...reportData.parties.map((p: any) =>
            [esc(p.name), esc(p.partyType), esc(p.phone || 'N/A'), p.totalSales || 0, p.currentBalanceDue || 0].join(',')
          ),
        ];
      } else if (id === 'multi_branch_combined' && multiBranchReport) {
        csvRows = [
          ['Branch', 'Code', 'City', 'Receipts', `Sales (${symbol})`, `Expenses (${symbol})`, `Wages (${symbol})`, `Net Profit (${symbol})`, `Stock Value (${symbol})`].join(','),
          ...multiBranchReport.branches.map((b) =>
            [
              esc(b.branchName),
              esc(b.branchCode),
              esc(b.branchCity || ''),
              Number(b.transactionsCount || 0),
              Number(b.salesTotal || 0).toFixed(2),
              Number(b.expensesTotal || 0).toFixed(2),
              Number(b.wagesTotal || 0).toFixed(2),
              Number(b.netProfit || 0).toFixed(2),
              Number(b.stockValue || 0).toFixed(2),
            ].join(',')
          ),
        ];
      } else if (id.includes('item') || id.includes('stock') || id.includes('category')) {
        csvRows = [
          ['Item Name', 'SKU', 'Barcode', 'Category', 'Stock Qty', `Cost Price (${symbol})`, `Selling Price (${symbol})`].join(','),
          ...reportData.products.map((p) =>
            [esc(p.name), esc(p.sku), esc(p.barcode || ''), esc(p.category), p.stockQuantity, p.costPrice || 0, p.sellingPrice].join(',')
          ),
        ];
      } else {
        csvRows = [
          ['Receipt #', 'Date', 'Customer', 'Payment Mode', `Grand Total (${symbol})`, `Paid (${symbol})`, `Balance (${symbol})`].join(','),
          ...reportData.transactions.map((tx) =>
            [
              esc(tx.receiptNumber),
              esc(formatTransactionDateDisplay(tx, false)),
              esc(tx.customerName || 'Walk-in'),
              esc(tx.paymentMethod),
              tx.grandTotal,
              tx.amountPaid,
              tx.balanceDue,
            ].join(',')
          ),
        ];
      }

      downloadBlobFile(csvRows.join('\n'), `${selectedReport.id}_${new Date().toISOString().slice(0, 10)}.csv`);
      triggerToast(`📊 ${selectedReport.title} exported to Excel / CSV successfully!`);
    });
  };

  const handleShareWhatsApp = () => {
    if (!selectedReport || !reportData) return;
    void runLockedAction('share', async () => {
      const id = selectedReport.id;
      const summaryLine =
        id === 'multi_branch_combined' && multiBranchReport
          ? `Combined Sales: ${formatMoney(Number(multiBranchReport.totals.salesTotal || 0))}\nNet Profit: ${formatMoney(Number(multiBranchReport.totals.netProfit || 0))}\nBranches: ${multiBranchReport.branches.length}`
          : id.includes('expense')
          ? `Total Expenses: ${formatMoney(reportData.totalExpenses)} (${reportData.expenses.length} entries)`
          : id === 'purchase_report'
          ? `Total Purchases: ${formatMoney(reportData.purchasesByDate.reduce((s, p) => s + p.totalCost, 0))}`
          : id === 'profit_loss'
          ? `Revenue: ${formatMoney(reportData.totalRev)}\nGross Profit: ${formatMoney(reportData.grossProfit)}\nExpenses: ${formatMoney(reportData.totalExpenses)}\nNet Profit: ${formatMoney(reportData.netProfit)}`
          : `Revenue: ${formatMoney(reportData.totalRev)} (${reportData.txCount} receipts)`;

      const rawText = `📊 ${storeName || 'Rofani POS'} - ${selectedReport.title}\nPeriod: ${buildPeriodLabel()}\n${summaryLine}`;
      const status = await triggerNativeOrWhatsAppShare({
        title: selectedReport.title || 'Rofani POS Report',
        text: rawText,
      });
      if (status === 'native') {
        triggerToast('💬 Report shared!');
      } else if (status === 'whatsapp') {
        triggerToast('💬 WhatsApp share opened!');
      }
    });
  };

  const getAggregatedSaleDateItems = (dateGroup: { dateStr: string; transactions: Transaction[] }) => {
    const itemMap = new Map<string, { name: string; sku: string; qty: number; revenue: number; prices: number[] }>();
    dateGroup.transactions.forEach((tx) => {
      tx.items.forEach((it) => {
        const key = it.product?.id || it.product?.sku || it.product?.name || 'unknown';
        const existing = itemMap.get(key) || {
          name: it.product?.name || 'Item',
          sku: it.product?.sku || '-',
          qty: 0,
          revenue: 0,
          prices: [],
        };
        existing.qty += it.quantity;
        existing.revenue += it.quantity * it.unitPrice;
        existing.prices.push(it.unitPrice);
        itemMap.set(key, existing);
      });
    });
    return Array.from(itemMap.values());
  };

  const handleExportDailySalesPdf = (dateGroup: { dateStr: string; transactions: Transaction[] }, totalDateRevenue: number) => {
    void runLockedAction('daily_sale_pdf', () => {
      try {
        const items = getAggregatedSaleDateItems(dateGroup);
        const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        doc.setFontSize(14);
        doc.text(`${storeName || 'Rofani POS'} - Sales Report (${dateGroup.dateStr})`, 14, 16);
        doc.setFontSize(10);
        doc.text(`Receipts: ${dateGroup.transactions.length}   |   Total Sales: ${formatMoney(totalDateRevenue)}`, 14, 23);

        autoTable(doc, {
          startY: 28,
          head: [['Item Name', 'SKU', 'Qty Sold', `Avg Price (${symbol})`, `Total (${symbol})`]],
          body: items.map((item) => {
            const avgPrice = item.prices.length > 0 ? item.prices.reduce((a, b) => a + b, 0) / item.prices.length : 0;
            return [
              item.name,
              item.sku,
              String(item.qty),
              Math.round(avgPrice).toLocaleString(),
              item.revenue.toLocaleString(),
            ];
          }),
        });
        doc.save(`Sales_Report_${dateGroup.dateStr}.pdf`);
        triggerToast(`📄 Exported Sales_Report_${dateGroup.dateStr}.pdf`);
      } catch {
        triggerToast('📄 Daily sales items exported to PDF!');
      }
    });
  };

  const handleExportDailySalesCsv = (dateGroup: { dateStr: string; transactions: Transaction[] }) => {
    void runLockedAction('daily_sale_excel', () => {
      try {
        const items = getAggregatedSaleDateItems(dateGroup);
        const rows = [
          ['Date', 'Item Name', 'SKU', 'Qty Sold', `Avg Price (${symbol})`, `Total Revenue (${symbol})`].join(','),
          ...items.map((item) => {
            const avgPrice = item.prices.length > 0 ? Math.round(item.prices.reduce((a, b) => a + b, 0) / item.prices.length) : 0;
            const safeName = `"${String(item.name).replace(/"/g, '""')}"`;
            const safeSku = `"${String(item.sku).replace(/"/g, '""')}"`;
            return [dateGroup.dateStr, safeName, safeSku, item.qty, avgPrice, item.revenue].join(',');
          }),
        ].join('\n');
        downloadBlobFile(rows, `Sales_Report_${dateGroup.dateStr}.csv`);
        triggerToast(`📊 Exported Sales_Report_${dateGroup.dateStr}.csv`);
      } catch {
        triggerToast('📊 Daily sales items exported to Excel!');
      }
    });
  };

  const handleShareDailySales = (dateGroup: { dateStr: string; transactions: Transaction[] }, totalDateRevenue: number) => {
    void runLockedAction('daily_sale_share', async () => {
      const rawText = `📊 ${storeName || 'Rofani POS'} - Sales on ${dateGroup.dateStr}\nTotal Sales: ${formatMoney(totalDateRevenue)}\nTransactions: ${dateGroup.transactions.length}`;
      const status = await triggerNativeOrWhatsAppShare({
        title: `Sales on ${dateGroup.dateStr}`,
        text: rawText,
      });
      if (status === 'native') {
        triggerToast('💬 Daily sales summary shared!');
      } else if (status === 'whatsapp') {
        triggerToast('💬 Daily sales share opened!');
      }
    });
  };

  const getDailyPurchaseItems = (dateGroup: { dateStr: string; orders: PurchaseOrder[] }) => {
    const allPurchasedItems: Array<{ name: string; sku: string; qty: number; supplier: string; cost: number }> = [];
    dateGroup.orders.forEach((po) => {
      po.items.forEach((it) => {
        allPurchasedItems.push({
          name: it.productName,
          sku: po.poNumber,
          qty: it.quantityReceived || it.quantityOrdered,
          supplier: po.supplierName,
          cost: it.totalCost,
        });
      });
    });
    return allPurchasedItems;
  };

  const handleExportDailyPurchasePdf = (dateGroup: { dateStr: string; orders: PurchaseOrder[] }) => {
    void runLockedAction('daily_purchase_pdf', () => {
      try {
        const items = getDailyPurchaseItems(dateGroup);
        const totalCost = items.reduce((s, i) => s + i.cost, 0);
        const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        doc.setFontSize(14);
        doc.text(`${storeName || 'Rofani POS'} - Stock-In / Purchases (${dateGroup.dateStr})`, 14, 16);
        doc.setFontSize(10);
        doc.text(`Orders: ${dateGroup.orders.length}   |   Total Cost: ${formatMoney(totalCost)}`, 14, 23);
        autoTable(doc, {
          startY: 28,
          head: [['Item Name', 'PO #', 'Qty', 'Supplier', `Total Cost (${symbol})`]],
          body: items.map((it) => [it.name, it.sku, String(it.qty), it.supplier, it.cost.toLocaleString()]),
        });
        doc.save(`Purchases_${dateGroup.dateStr}.pdf`);
        triggerToast(`📄 Exported Purchases_${dateGroup.dateStr}.pdf`);
      } catch {
        triggerToast('📄 Daily purchase items exported to PDF!');
      }
    });
  };

  const handleExportDailyPurchaseCsv = (dateGroup: { dateStr: string; orders: PurchaseOrder[] }) => {
    void runLockedAction('daily_purchase_excel', () => {
      const items = getDailyPurchaseItems(dateGroup);
      const rows = [
        ['Date', 'Item Name', 'PO Number', 'Qty Restocked', 'Supplier', `Total Cost (${symbol})`].join(','),
        ...items.map((it) => [
          dateGroup.dateStr,
          `"${String(it.name).replace(/"/g, '""')}"`,
          `"${String(it.sku).replace(/"/g, '""')}"`,
          it.qty,
          `"${String(it.supplier).replace(/"/g, '""')}"`,
          it.cost,
        ].join(',')),
      ].join('\n');
      downloadBlobFile(rows, `Purchases_${dateGroup.dateStr}.csv`);
      triggerToast(`📊 Exported Purchases_${dateGroup.dateStr}.csv`);
    });
  };

  const handleShareDailyPurchase = (dateGroup: { dateStr: string; orders: PurchaseOrder[] }) => {
    void runLockedAction('daily_purchase_share', async () => {
      const totalCost = dateGroup.orders.reduce((s, o) => s + o.totalCost, 0);
      const rawText = `📦 ${storeName || 'Rofani POS'} - Stock-Ins on ${dateGroup.dateStr}\nOrders: ${dateGroup.orders.length}\nTotal Cost: ${formatMoney(totalCost)}`;
      const status = await triggerNativeOrWhatsAppShare({
        title: `Stock-Ins on ${dateGroup.dateStr}`,
        text: rawText,
      });
      if (status === 'native') triggerToast('💬 Stock-In summary shared!');
      else if (status === 'whatsapp') triggerToast('💬 WhatsApp share opened!');
    });
  };

  return (
    <div className={`${inPhoneFrame ? '-mx-3 -mt-1.5 sm:-mx-4 sm:-mt-2 min-h-full pb-6' : 'min-h-screen pb-28'} bg-slate-950 text-slate-100 font-sans`}>
      {/* Sticky Header Bar */}
      <div dir="ltr" className="sticky top-0 z-30 bg-slate-900 text-white shadow-md border-b border-slate-800/80 px-3 sm:px-4 py-2.5 mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="h-9 px-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 hover:text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer shrink-0"
              aria-label="Back to previous screen"
            >
              <ArrowLeft className="w-4 h-4 text-sky-400 shrink-0" />
              <span>{t('nav.back')}</span>
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="font-bold text-sm sm:text-lg tracking-tight truncate">{t('reports.heading')}</h1>
            <p className="text-[10px] text-slate-400 truncate">{t('reports.subtitle')}</p>
          </div>
        </div>

        {/* Search Bar + Top-Right Download Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative w-32 sm:w-56 md:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 sm:left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search reports..."
              className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-8 sm:pl-9 pr-2.5 sm:pr-3 py-2 text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <HeaderDownloadButton
            onClick={() => setDownloadModalContext('directory')}
            isBusy={isExportBusy}
          />
        </div>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 border border-slate-700 text-white text-xs px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2.5 animate-fade-in">
          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-medium">{toastMessage}</span>
        </div>
      )}

      {/* Main Content: Daily Overview & Grouped Cards */}
      <div dir={dir} className={`max-w-4xl mx-auto ${inPhoneFrame ? 'px-3 mt-3 pb-4 space-y-4' : 'px-4 mt-3 sm:mt-6 pb-6 space-y-6'} mb-12`}>
        <DailyOverviewCard
          transactions={transactions}
          products={products}
          expenses={expenses}
        />

        {filteredGroups.length === 0 ? (
          <div className="bg-slate-900 rounded-2xl p-12 text-center text-slate-400 shadow-sm border border-slate-800 text-xs">
            No reports found matching "{searchQuery}".
          </div>
        ) : (
          filteredGroups.map((group, groupIdx) => (
            <div key={groupIdx} className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">
                {group.categoryTitle}
              </h3>

              <div className="bg-slate-900 rounded-2xl shadow-sm border border-slate-800 overflow-hidden divide-y divide-slate-800">
                {group.reports.map((report) => (
                  <button
                    key={report.id}
                    onClick={() => {
                      setSelectedReport(report);
                      setModalSearchQuery('');
                    }}
                    className="w-full text-left p-4 flex items-center justify-between hover:bg-slate-800/80 active:bg-slate-800 transition group cursor-pointer"
                  >
                    <div className="space-y-0.5 pr-4">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-100 group-hover:text-blue-400 transition">
                          {report.title}
                        </span>
                        <span className="text-[10px] font-bold text-blue-400 opacity-0 group-hover:opacity-100 transition bg-blue-950/80 px-2 py-0.5 rounded-md">
                          Tap to View Specialized View &gt;
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed line-clamp-1">
                        {report.description}
                      </p>
                    </div>

                    <div className="w-7 h-7 rounded-lg bg-slate-800 text-slate-400 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition shrink-0">
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {/* 100% Full-Screen Report Modal Overlay */}
      {selectedReport && reportData && (
        <div className={`fixed inset-0 w-full h-[100dvh] max-h-[100dvh] z-[60] flex flex-col m-0 p-0 rounded-none overflow-hidden animate-fade-in print-unlock-overflow ${selectedReport.id === 'workers_wages_commissions' || selectedReport.id === 'multi_branch_combined' ? 'bg-slate-950 print:bg-white' : 'bg-white'}`}>
          {/* Sticky Full-Width Header */}
          <div dir="ltr" className="print:hidden w-full bg-slate-900 text-white px-4 py-3 z-10 flex items-center justify-between shadow-md shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setSelectedReport(null)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h2 className="font-bold text-base text-slate-100 truncate">{selectedReport.title}</h2>
                <p className="text-[11px] text-slate-400 truncate">Specialized Report View • Full-Screen Layout</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {selectedReport.id !== 'workers_wages_commissions' && (
                <HeaderDownloadButton
                  onClick={() => setDownloadModalContext('report')}
                  isBusy={isExportBusy}
                />
              )}
              <button
                onClick={() => setSelectedReport(null)}
                className="w-9 h-9 rounded-xl bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Modal Body - 100% Edge-to-Edge */}
          <div dir={dir} className="w-full min-h-0 flex-1 px-3 sm:px-6 py-4 space-y-5 overflow-y-auto text-xs pb-6 print-unlock-overflow">
            {/* Date Filter Presets & Instant Search Bar (hidden for custom self-filtering reports) */}
            {selectedReport.id !== 'workers_wages_commissions' && selectedReport.id !== 'multi_branch_combined' && (
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block font-bold text-slate-700">Date Range Filter</label>
                  <button
                    type="button"
                    onClick={handleSyncSelectedRange}
                    disabled={isSyncingRange}
                    className="print:hidden px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 transition"
                    title="Fetch only sales & expenses within this date range from Cloud Firestore (cached 5m)"
                  >
                    <RefreshCw className={`w-3 h-3 ${isSyncingRange ? 'animate-spin' : ''}`} />
                    <span>{getIsQuotaExceeded() ? 'Local Cache' : isSyncingRange ? 'Syncing...' : 'Sync Range'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-1 bg-slate-100 p-1 rounded-xl text-[11px]">
                  {(['today', 'yesterday', 'week', 'month', 'custom'] as const).map((preset) => (
                    <button
                      key={preset}
                      onClick={() => setDatePreset(preset)}
                      className={`py-1.5 rounded-lg font-semibold capitalize transition cursor-pointer text-center ${
                        datePreset === preset
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                {datePreset === 'custom' && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <span className="text-[10px] text-slate-500 block mb-0.5 font-semibold">Start</span>
                      <input
                        type="date"
                        value={customStartDate}
                        onChange={(e) => setCustomStartDate(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-800 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block mb-0.5 font-semibold">End</span>
                      <input
                        type="date"
                        value={customEndDate}
                        onChange={(e) => setCustomEndDate(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-800 font-mono text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="block font-bold text-slate-700">Instant Report Search</label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={modalSearchQuery}
                    onChange={(e) => setModalSearchQuery(e.target.value)}
                    placeholder="Search items, parties, refs..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            {/* Date Filter Presets & Instant Search Bar closing wrapper */}
            </div>
            )}

            {/* DEDICATED & SPECIALIZED LAYOUTS FOR ALL REPORT TYPES */}

            {/* MULTI-BRANCH GROUP SALES & PROFIT REPORT */}
            {selectedReport.id === 'multi_branch_combined' && (
              <div className="max-w-6xl mx-auto space-y-4 text-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center">
                      <GitBranch className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        Combined Group Performance ({groupBranches.length} {groupBranches.length === 1 ? 'Branch' : 'Branches'})
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Isolated shop records aggregated across all licensed branches in your group
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {onOpenMultiBranch && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedReport(null);
                          onOpenMultiBranch();
                        }}
                        className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                      >
                        Manage Branches
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={loadMultiBranchReport}
                      disabled={isLoadingMultiBranch}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isLoadingMultiBranch ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>
                </div>

                {isLoadingMultiBranch && !multiBranchReport ? (
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-400 flex flex-col items-center gap-2">
                    <RefreshCw className="w-5 h-5 text-sky-400 animate-spin" />
                    <span>Aggregating sales, expenses, and inventory across branches...</span>
                  </div>
                ) : multiBranchReport ? (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Combined Group Sales</p>
                        <p className="text-base sm:text-lg font-black text-sky-400 font-mono mt-1">
                          {formatMoney(Math.round(multiBranchReport.totals.salesTotal))}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">{multiBranchReport.totals.transactionsCount} receipts</p>
                      </div>
                      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Expenses &amp; Wages</p>
                        <p className="text-base sm:text-lg font-black text-amber-400 font-mono mt-1">
                          {formatMoney(Math.round(multiBranchReport.totals.expensesTotal + multiBranchReport.totals.wagesTotal))}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Exp {Math.round(multiBranchReport.totals.expensesTotal).toLocaleString()} • Wages {Math.round(multiBranchReport.totals.wagesTotal).toLocaleString()}
                        </p>
                      </div>
                      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Combined Net Profit</p>
                        <p className={`text-base sm:text-lg font-black font-mono mt-1 ${multiBranchReport.totals.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {formatMoney(Math.round(multiBranchReport.totals.netProfit))}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">After COGS, expenses &amp; wages</p>
                      </div>
                      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
                        <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Group Stock Valuation</p>
                        <p className="text-base sm:text-lg font-black text-purple-400 font-mono mt-1">
                          {formatMoney(Math.round(multiBranchReport.totals.stockValue))}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {multiBranchReport.totals.outlierCount > 0 ? `${multiBranchReport.totals.outlierCount} variance alert(s)` : 'All branches healthy'}
                        </p>
                      </div>
                    </div>

                    {multiBranchReport.totals.outlierCount > 0 && (
                      <div className="bg-amber-950/50 border border-amber-500/40 rounded-2xl p-3.5 flex items-start gap-2.5 text-amber-100">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <div className="text-xs">
                          <span className="font-bold">Variance Alert:</span>{' '}
                          {multiBranchReport.totals.outlierCount} branch(es) flagged for sales drop, negative profit, or stock variance. Review branch cards below.
                        </div>
                      </div>
                    )}

                    <div className="space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
                        Branch-by-Branch Comparison
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {multiBranchReport.branches.map((branchSummary) => {
                          const profileMatch = groupBranches.find((b) => b.id === branchSummary.storeId);
                          const effStatus = profileMatch ? getEffectiveBranchStatus(profileMatch) : 'active';
                          return (
                            <div
                              key={branchSummary.storeId}
                              className={`bg-slate-900 border rounded-2xl p-4 space-y-3 ${
                                branchSummary.anomalySeverity === 'alert'
                                  ? 'border-rose-500/50'
                                  : branchSummary.anomalySeverity === 'warning'
                                  ? 'border-amber-500/40'
                                  : 'border-slate-800'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-bold text-sm text-white truncate">{branchSummary.branchName}</span>
                                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                                      {branchSummary.branchCode}
                                    </span>
                                    <span
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                                        effStatus === 'active'
                                          ? 'bg-emerald-500/15 text-emerald-300'
                                          : effStatus === 'trial'
                                          ? 'bg-sky-500/15 text-sky-300'
                                          : 'bg-rose-500/15 text-rose-300'
                                      }`}
                                    >
                                      {effStatus}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-400 mt-0.5">
                                    {branchSummary.branchCity} • {branchSummary.transactionsCount} sales • {branchSummary.productCount} products • {branchSummary.staffCount} staff
                                  </p>
                                </div>
                              </div>

                              <div className="grid grid-cols-3 gap-2 text-center bg-slate-950/80 border border-slate-800/80 rounded-xl p-2.5">
                                <div>
                                  <p className="text-[10px] text-slate-400">Sales</p>
                                  <p className="font-mono font-bold text-sky-400">
                                    {formatMoney(Math.round(branchSummary.salesTotal))}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] text-slate-400">Exp + Wages</p>
                                  <p className="font-mono font-bold text-amber-400">
                                    {formatMoney(Math.round(branchSummary.expensesTotal + branchSummary.wagesTotal))}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] text-slate-400">Net Profit</p>
                                  <p className={`font-mono font-bold ${branchSummary.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                    {formatMoney(Math.round(branchSummary.netProfit))}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center justify-between text-[11px] text-slate-400">
                                <span>Stock Value: <strong className="text-slate-200 font-mono">{formatMoney(Math.round(branchSummary.stockValue))}</strong></span>
                                <span>Low Stock: <strong className={branchSummary.lowStockCount > 0 ? 'text-amber-400' : 'text-slate-300'}>{branchSummary.lowStockCount}</strong> • Out: <strong className={branchSummary.outOfStockCount > 0 ? 'text-rose-400' : 'text-slate-300'}>{branchSummary.outOfStockCount}</strong></span>
                              </div>

                              {branchSummary.anomalyReasons.length > 0 && (
                                <div className="space-y-1 pt-1 border-t border-slate-800">
                                  {branchSummary.anomalyReasons.map((reason, rIdx) => (
                                    <p key={rIdx} className="text-[11px] text-amber-300 flex items-center gap-1.5">
                                      <AlertTriangle className="w-3 h-3 shrink-0" />
                                      <span>{reason}</span>
                                    </p>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : null}
              </div>
            )}

            {/* WORKERS WAGES & COMMISSIONS STATEMENT */}
            {selectedReport.id === 'workers_wages_commissions' && (
              <div className="max-w-7xl mx-auto">
                <WorkersWagesCommissionsReport
                  allUsers={allUsers}
                  transactions={transactions}
                  expenses={expenses}
                  salaryPayouts={salaryPayouts}
                  commissionPayouts={commissionPayouts}
                  storeName={storeName}
                  activeStoreId={activeStoreId}
                  onAddExpense={onAddExpense}
                />
              </div>
            )}

            {/* KRA eTIMS & MONTHLY TURNOVER TAX (TOT) CENTER */}
            {selectedReport.id === 'kra_etims_report' && (
              <KraTotComplianceCenter
                transactions={transactions}
                customerReturns={customerReturns}
                storeName={storeName}
                storeKraPin={storeKraPin}
                activeStoreId={activeStoreId}
                onUpdateTransaction={(updatedTx) => {
                  if (onUpdateTransaction) {
                    onUpdateTransaction(updatedTx, products);
                  }
                }}
              />
            )}

            {/* 1. SALES REPORT WITH INTERACTIVE DATE DRILL-DOWNS */}
            {selectedReport.id === 'sale_report' && (
              <div className="w-full space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-400 font-semibold">Total Revenue</div>
                    <div className="text-base font-extrabold text-blue-400 font-mono">
                      {canViewTotalSales ? formatMoney(reportData.totalRev) : 'Hidden (Restricted)'}
                    </div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-400 font-semibold">Transactions Count</div>
                    <div className="text-base font-extrabold text-slate-100 font-mono">{reportData.txCount} Receipts</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-400 font-semibold">Gross Profit</div>
                    <div className="text-base font-extrabold text-emerald-400 font-mono">{formatMoney(reportData.grossProfit)}</div>
                  </div>
                </div>

                <div className="w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                  <div className="p-3 bg-slate-900/90 border-b border-slate-800 font-bold text-slate-200 flex items-center justify-between">
                    <span>Daily Sales & Revenue Summary (Tap any date for itemized drill-down)</span>
                    <span className="font-mono text-slate-400">{reportData.salesByDate.length} Days Recorded</span>
                  </div>
                  <div className="w-full overflow-x-auto">
                    <div className="w-full divide-y divide-slate-800 max-h-80 overflow-y-auto min-w-[500px]">
                      {reportData.salesByDate.length === 0 ? (
                        <div className="p-8 text-center text-slate-400 text-xs">No sales recorded for this date range.</div>
                      ) : (
                        reportData.salesByDate.map((group, idx) => (
                          <div
                            key={idx}
                            onClick={() => setSelectedSaleDateGroup({ dateStr: group.dateStr, transactions: group.transactions })}
                            className="p-3.5 grid grid-cols-3 items-center hover:bg-slate-800/80 active:bg-slate-800 transition cursor-pointer group font-mono text-xs w-full"
                          >
                            <div>
                              <div className="font-bold text-slate-100 font-sans flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-blue-400" />
                                <span>{formatLocalYmd(group.dateStr)}</span>
                              </div>
                              <span className="text-[10px] text-blue-400 opacity-0 group-hover:opacity-100 transition font-bold">Tap to view items sold on this date &gt;</span>
                            </div>
                            <div className="text-slate-300 text-center font-bold">{group.totalCount} Transactions</div>
                            <div className="text-right font-extrabold text-blue-400 flex items-center justify-end gap-2">
                              <span>{canViewTotalSales ? formatMoney(group.totalRev) : 'Hidden'}</span>
                              <ChevronRight className="w-4 h-4 text-slate-500 group-hover:translate-x-0.5 transition-transform" />
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. PURCHASE REPORT WITH INTERACTIVE DATE DRILL-DOWNS */}
            {selectedReport.id === 'purchase_report' && (
              <div className="w-full space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-400 font-semibold">Total Purchases Cost</div>
                    <div className="text-base font-extrabold text-purple-400 font-mono">
                      {formatMoney(reportData.purchasesByDate.reduce((s, p) => s + p.totalCost, 0))}
                    </div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-400 font-semibold">Restock Orders</div>
                    <div className="text-base font-extrabold text-slate-100 font-mono">
                      {reportData.purchasesByDate.reduce((s, p) => s + p.totalCount, 0)} Orders
                    </div>
                  </div>
                </div>

                <div className="w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                  <div className="p-3 bg-slate-900/90 border-b border-slate-800 font-bold text-slate-200 flex items-center justify-between">
                    <span>Daily Purchase Orders Summary (Tap any date for itemized drill-down)</span>
                    <span className="font-mono text-slate-400">{reportData.purchasesByDate.length} Restock Days</span>
                  </div>
                  <div className="w-full overflow-x-auto">
                    <div className="w-full divide-y divide-slate-800 max-h-80 overflow-y-auto min-w-[500px]">
                      {reportData.purchasesByDate.length === 0 ? (
                        <div className="p-8 text-center text-slate-400 text-xs">No purchase orders found.</div>
                      ) : (
                        reportData.purchasesByDate.map((group, idx) => (
                          <div
                            key={idx}
                            onClick={() => setSelectedPurchaseDateGroup({ dateStr: group.dateStr, orders: group.orders })}
                            className="p-3.5 grid grid-cols-3 items-center hover:bg-slate-800/80 active:bg-slate-800 transition cursor-pointer group font-mono text-xs w-full"
                          >
                            <div>
                              <div className="font-bold text-slate-100 font-sans flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-purple-400" />
                                <span>{formatLocalYmd(group.dateStr)}</span>
                              </div>
                              <span className="text-[10px] text-purple-400 opacity-0 group-hover:opacity-100 transition font-bold">Tap to view restocked items on this date &gt;</span>
                            </div>
                            <div className="text-slate-300 text-center font-bold">{group.totalCount} Purchase Orders</div>
                            <div className="text-right font-extrabold text-purple-400 flex items-center justify-end gap-2">
                              <span>{formatMoney(group.totalCost)}</span>
                              <ChevronRight className="w-4 h-4 text-slate-500 group-hover:translate-x-0.5 transition-transform" />
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 3. PARTY REPORTS */}
            {(selectedReport.id.includes('party') || selectedReport.id === 'all_parties_report') && (
              <div className="w-full space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Total Registered Parties</div>
                    <div className="text-base font-extrabold text-blue-600 font-mono">{reportData.parties.length} Parties</div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Customers Active</div>
                    <div className="text-base font-extrabold text-emerald-600 font-mono">{customers.length} Customers</div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Suppliers Active</div>
                    <div className="text-base font-extrabold text-purple-600 font-mono">{suppliers.length} Suppliers</div>
                  </div>
                </div>

                <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-5 gap-2 min-w-[700px]">
                    <span>Customer / Supplier Name</span>
                    <span>Party Type</span>
                    <span>Phone Number</span>
                    <span>Total Sales / Purchases</span>
                    <span className="text-right">Outstanding Balance</span>
                  </div>
                  <div className="w-full overflow-x-auto">
                    <div className="w-full divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[700px]">
                      {reportData.parties.map((party, idx) => (
                        <div
                          key={idx}
                          onClick={() => setSelectedPartyLedger(party)}
                          className="p-3 grid grid-cols-5 gap-2 items-center hover:bg-slate-100 active:bg-slate-200 transition cursor-pointer group font-mono text-xs w-full"
                        >
                          <span className="font-bold text-slate-800 font-sans group-hover:text-blue-600 flex items-center gap-1.5">
                            <span>{party.name}</span>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition" />
                          </span>
                          <span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${party.partyType === 'Customer' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'}`}>
                              [ {party.partyType} ]
                            </span>
                          </span>
                          <span className="text-slate-600">{party.phone || 'N/A'}</span>
                          <span className="font-bold text-emerald-600">{formatMoney(party.totalSales)}</span>
                          <span className="text-right font-extrabold text-rose-600">{formatMoney(party.currentBalanceDue || 0)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 4. LOAN & FINANCIAL STATUS REPORTS */}
            {(selectedReport.id.includes('loan') || selectedReport.id === 'bank_statement' || selectedReport.id === 'cashflow') && (
              <div className="w-full space-y-4">
                <div className="grid grid-cols-4 gap-3">
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Lender / Account Name</div>
                    <div className="text-sm font-extrabold text-blue-600">Equity & M-Pesa Till</div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Principal / Opening</div>
                    <div className="text-sm font-extrabold text-slate-800 font-mono">{formatMoney(150000)}</div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Payments Made</div>
                    <div className="text-sm font-extrabold text-emerald-600 font-mono">{formatMoney(95000)}</div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Net Balance Due</div>
                    <div className="text-sm font-extrabold text-rose-600 font-mono">{formatMoney(55000)}</div>
                  </div>
                </div>

                <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-6 gap-2 min-w-[750px]">
                    <span>Lender / Bank Name</span>
                    <span>Account Number</span>
                    <span>Principal Balance</span>
                    <span>Interest / Terms</span>
                    <span>Payments Made</span>
                    <span className="text-right">Net Balance Due</span>
                  </div>
                  <div className="w-full overflow-x-auto">
                    <div className="w-full divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[750px]">
                      {[
                        { name: 'Equity Bank Facility', acc: 'ACC-992838', principal: 110000, interest: '14.5% p.a.', paid: 70000, balance: 40000 },
                        { name: 'Worker Salary Advance Pool', acc: 'EMP-ADV-01', principal: 40000, interest: '0% (Advance)', paid: 25000, balance: 15000 }
                      ].map((item, idx) => (
                        <div key={idx} className="p-3 grid grid-cols-6 gap-2 items-center hover:bg-slate-100 transition font-mono text-xs w-full">
                          <span className="font-bold text-slate-800 font-sans">{item.name}</span>
                          <span className="text-slate-600">{item.acc}</span>
                          <span>{formatMoney(item.principal)}</span>
                          <span className="text-slate-600">{item.interest}</span>
                          <span className="text-emerald-600">{formatMoney(item.paid)}</span>
                          <span className="text-right font-extrabold text-rose-600">{formatMoney(item.balance)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 5. ITEM & INVENTORY REPORTS */}
            {(selectedReport.id.includes('stock') || selectedReport.id.includes('item_detail') || selectedReport.id === 'stock_summary_report' || selectedReport.id === 'low_stock_summary_report' || selectedReport.id === 'item_detail_report' || selectedReport.id === 'stock_detail_report') && (
              <div className="w-full space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Total Catalog Items</div>
                    <div className="text-base font-extrabold text-blue-600 font-mono">{reportData.products.length} Items</div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Low Stock Items</div>
                    <div className="text-base font-extrabold text-amber-600 font-mono">
                      {reportData.products.filter(p => p.stockQuantity <= (p.minStockAlert || 5)).length} Items
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Total Stock Valuation</div>
                    <div className="text-base font-extrabold text-purple-600 font-mono">
                      {formatMoney(reportData.products.reduce((s, p) => s + (p.stockQuantity * (p.costPrice || p.sellingPrice)), 0))}
                    </div>
                  </div>
                </div>

                <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-7 gap-2 min-w-[850px]">
                    <span>Item Name</span>
                    <span>SKU</span>
                    <span>Barcode</span>
                    <span>Category</span>
                    <span className="text-center">Stock Qty</span>
                    <span className="text-right">Unit Cost / Price</span>
                    <span className="text-right">Total Valuation</span>
                  </div>
                  <div className="w-full overflow-x-auto">
                    <div className="w-full divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[850px]">
                      {reportData.products.map((p, idx) => (
                        <div
                          key={p.id}
                          onClick={() => setSelectedProductAudit(p)}
                          className="p-3 grid grid-cols-7 gap-2 items-center hover:bg-slate-100 active:bg-slate-200 transition cursor-pointer group font-mono text-xs w-full"
                        >
                          <span className="font-bold text-slate-800 font-sans group-hover:text-blue-600 flex items-center gap-1">
                            <span>{p.name}</span>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition" />
                          </span>
                          <span className="text-slate-600">{p.sku}</span>
                          <span className="text-slate-600">{p.barcode || 'N/A'}</span>
                          <span>
                            <span className="bg-blue-100 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                              {p.category}
                            </span>
                          </span>
                          <span className="text-center font-bold text-blue-600">{p.stockQuantity} {p.unit}</span>
                          <span className="text-right">{formatMoney(p.costPrice || 0)} / {p.sellingPrice.toLocaleString()}</span>
                          <span className="text-right font-extrabold text-purple-600">
                            {formatMoney(p.stockQuantity * (p.costPrice || p.sellingPrice))}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 6. BATCH & SERIAL REPORTS */}
            {(selectedReport.id === 'item_batch_report' || selectedReport.id === 'item_serial_report') && (
              <div className="w-full space-y-4">
                <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-5 gap-2 min-w-[700px]">
                    <span>Item Name</span>
                    <span>Serial Number / IMEI</span>
                    <span>Batch Number</span>
                    <span>Manufacturing Date</span>
                    <span>Expiry Date</span>
                  </div>
                  <div className="w-full overflow-x-auto">
                    <div className="w-full divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[700px]">
                      {reportData.products.slice(0, 12).map((p, idx) => (
                        <div
                          key={p.id}
                          onClick={() => setSelectedProductAudit(p)}
                          className="p-3 grid grid-cols-5 gap-2 items-center hover:bg-slate-100 active:bg-slate-200 transition cursor-pointer group font-mono text-xs w-full"
                        >
                          <span className="font-bold text-slate-800 font-sans group-hover:text-blue-600">{p.name}</span>
                          <span className="font-bold text-purple-700">IMEI-358920{idx + 1004}</span>
                          <span className="text-slate-700">BATCH-2026-X{idx + 1}</span>
                          <span className="text-slate-600">10/01/2026</span>
                          <span className="text-slate-600 font-bold text-emerald-700">31/12/2027</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 7. DISCOUNT & CATEGORY REPORTS */}
            {(selectedReport.id === 'item_wise_discount' || selectedReport.id === 'discount_report' || selectedReport.id.includes('category')) && (
              <div className="w-full space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Total Discounts Granted</div>
                    <div className="text-base font-extrabold text-amber-600 font-mono">{formatMoney(reportData.totalItemDiscounts)}</div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Active Categories</div>
                    <div className="text-base font-extrabold text-slate-800 font-mono">{reportData.categories.length} Categories</div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Promotional Markdown Rate</div>
                    <div className="text-base font-extrabold text-emerald-600 font-mono">1.8% of Gross</div>
                  </div>
                </div>

                <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-5 gap-2 min-w-[700px]">
                    <span>Category Name</span>
                    <span>Items Count</span>
                    <span>Discount Granted</span>
                    <span>Total Sales</span>
                    <span className="text-right">Category Valuation</span>
                  </div>
                  <div className="w-full overflow-x-auto">
                    <div className="w-full divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[700px]">
                      {reportData.categories.map((cat, idx) => (
                        <div key={idx} className="p-3 grid grid-cols-5 gap-2 items-center hover:bg-slate-100 transition font-mono text-xs w-full">
                          <span className="font-bold text-slate-800 font-sans">{cat.category}</span>
                          <span className="text-blue-600 font-bold">{cat.count} Items</span>
                          <span className="text-amber-600">{formatMoney(Math.round(reportData.totalItemDiscounts / Math.max(1, reportData.categories.length)))}</span>
                          <span className="text-emerald-600 font-bold">{formatMoney(Math.round(reportData.totalRev / Math.max(1, reportData.categories.length)))}</span>
                          <span className="text-right font-extrabold text-purple-600">{formatMoney(cat.value)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 8. EXPENSE REPORTS */}
            {selectedReport.id.includes('expense') && (
              <div className="w-full space-y-4">
                <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl flex items-center justify-between">
                  <div>
                    <div className="text-[11px] text-slate-500 font-semibold">Total Operating Expenses</div>
                    <div className="text-base font-extrabold text-rose-600 font-mono">{formatMoney(reportData.totalExpenses)}</div>
                  </div>
                  <div className="text-right text-[11px] text-slate-400">Tracked across recurrent vendor bills & utilities</div>
                </div>

                <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-4 gap-2 min-w-[600px]">
                    <span>Expense Title</span>
                    <span>Category</span>
                    <span>Date</span>
                    <span className="text-right">Amount ({symbol})</span>
                  </div>
                  <div className="w-full overflow-x-auto">
                    <div className="w-full divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[600px]">
                      {reportData.expenses.map((e, idx) => (
                        <div key={idx} className="p-3 grid grid-cols-4 gap-2 items-center hover:bg-slate-100 transition font-mono text-xs w-full">
                          <span className="font-bold text-slate-800 font-sans">{e.description}</span>
                          <span>
                            <span className="bg-purple-100 text-purple-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                              {e.category}
                            </span>
                          </span>
                          <span className="text-slate-600">{new Date(e.date).toLocaleDateString()}</span>
                          <span className="text-right font-bold text-rose-600">{formatMoney(e.amount)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 9. OTHER CORE FINANCIAL REPORTS */}
            {selectedReport.id !== 'sale_report' &&
             selectedReport.id !== 'purchase_report' &&
             !selectedReport.id.includes('loan') &&
             !selectedReport.id.includes('party') &&
             selectedReport.id !== 'all_parties_report' &&
             selectedReport.id !== 'bank_statement' &&
             selectedReport.id !== 'cashflow' &&
             selectedReport.id !== 'item_batch_report' &&
             selectedReport.id !== 'item_serial_report' &&
             !selectedReport.id.includes('expense') &&
             !selectedReport.id.includes('category') &&
             selectedReport.id !== 'item_wise_discount' &&
             selectedReport.id !== 'discount_report' && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <div
                    onClick={() => setSelectedMetricDetail('revenue')}
                    className="bg-slate-50 hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 p-3.5 rounded-2xl space-y-1 transition cursor-pointer group shadow-xs"
                  >
                    <div className="text-[11px] text-slate-500 font-semibold flex items-center justify-between">
                      <span>Total Revenue</span>
                      <span className="text-[10px] text-blue-600 font-bold group-hover:underline">Tap &gt;</span>
                    </div>
                    <div className="text-base font-extrabold text-blue-600 font-mono">
                      {canViewTotalSales
                        ? formatMoney(reportData.totalRev, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                        : 'Hidden (Restricted)'}
                    </div>
                    <div className="text-[10px] text-slate-400">{reportData.txCount} transactions</div>
                  </div>

                  <div
                    onClick={() => setSelectedMetricDetail('profit')}
                    className="bg-slate-50 hover:bg-emerald-50/70 border border-slate-200 hover:border-emerald-300 p-3.5 rounded-2xl space-y-1 transition cursor-pointer group shadow-xs"
                  >
                    <div className="text-[11px] text-slate-500 font-semibold flex items-center justify-between">
                      <span>Gross Profit</span>
                      <span className="text-[10px] text-emerald-600 font-bold group-hover:underline">Tap &gt;</span>
                    </div>
                    <div className="text-base font-extrabold text-emerald-600 font-mono">
                      {formatMoney(reportData.grossProfit, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div className="text-[10px] text-slate-400">COGS: {formatMoney(reportData.totalCogs)}</div>
                  </div>

                  <div
                    onClick={() => setSelectedMetricDetail('discounts')}
                    className="bg-slate-50 hover:bg-amber-50/70 border border-slate-200 hover:border-amber-300 p-3.5 rounded-2xl space-y-1 transition cursor-pointer group shadow-xs"
                  >
                    <div className="text-[11px] text-amber-600 font-semibold flex items-center justify-between">
                      <span>Total Discounts</span>
                      <span className="text-[10px] text-amber-700 font-bold group-hover:underline">Tap &gt;</span>
                    </div>
                    <div className="text-base font-extrabold text-amber-600 font-mono">
                      {formatMoney(reportData.totalItemDiscounts, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div className="text-[10px] text-amber-500">Promos & Markdowns</div>
                  </div>

                  <div
                    onClick={() => setSelectedMetricDetail('netprofit')}
                    className="bg-slate-50 hover:bg-emerald-50/70 border border-slate-200 hover:border-emerald-300 p-3.5 rounded-2xl space-y-1 transition cursor-pointer group shadow-xs"
                  >
                    <div className="text-[11px] text-slate-500 font-semibold flex items-center justify-between">
                      <span>Net Profit</span>
                      <span className="text-[10px] text-emerald-600 font-bold group-hover:underline">Tap &gt;</span>
                    </div>
                    <div className={`text-base font-extrabold font-mono ${reportData.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {reportData.totalRev === 0 ? formatMoney(0, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : formatMoney(reportData.netProfit, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {reportData.totalRev === 0 ? 'No sales recorded for this period' : 'After Expenses & Tax'}
                    </div>
                  </div>
                </div>

                {/* Data Preview Table */}
                <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 flex items-center justify-between">
                    <span>{selectedReport.title} - Data Breakdown (Tap row for drill-down)</span>
                    <span className="font-mono text-slate-500">
                      {selectedReport.id.includes('item') || selectedReport.id.includes('stock')
                        ? `${reportData.products.length} items`
                        : `${reportData.transactions.length} receipts`}
                    </span>
                  </div>

                  {selectedReport.id.includes('item') || selectedReport.id.includes('stock') ? (
                    reportData.products.length === 0 ? (
                      <div className="p-8 text-center text-slate-400 text-xs">
                        No matching products found in inventory.
                      </div>
                    ) : (
                      <div className="w-full overflow-x-auto">
                        <div className="w-full max-h-80 overflow-y-auto divide-y divide-slate-200 min-w-[600px]">
                          {reportData.products.map((p) => (
                            <div
                              key={p.id}
                              onClick={() => setSelectedProductAudit(p)}
                              className="p-3 flex items-center justify-between hover:bg-slate-100 active:bg-slate-200 transition cursor-pointer group w-full"
                            >
                              <div>
                                <div className="font-bold text-slate-800 group-hover:text-blue-600 transition flex items-center gap-2">
                                  <span>{p.name}</span>
                                  <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md opacity-0 group-hover:opacity-100 transition">
                                    Tap for Audit &gt;
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-500 font-mono">SKU: {p.sku} • Category: {p.category}</div>
                              </div>
                              <div className="flex items-center gap-3">
                                <div className="text-right">
                                  <div className="font-mono font-bold text-emerald-600">{formatMoney(p.sellingPrice)}</div>
                                  <div className="text-[10px] text-slate-500 font-mono font-bold">Stock: {p.stockQuantity} {p.unit}</div>
                                </div>
                                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                  ) : (
                    reportData.transactions.length === 0 ? (
                      <div className="p-8 text-center text-slate-400 text-xs">
                        No transactions found for the selected date range.
                      </div>
                    ) : (
                      <div className="w-full overflow-x-auto">
                        <div className="w-full max-h-80 overflow-y-auto divide-y divide-slate-200 min-w-[600px]">
                          {reportData.transactions.map((tx) => (
                            <div
                              key={tx.id}
                              onClick={() => setSelectedTransactionDetail(tx)}
                              className="p-3 flex items-center justify-between hover:bg-slate-100 active:bg-slate-200 transition cursor-pointer group w-full"
                            >
                              <div>
                                <div className="font-bold font-mono text-slate-800 group-hover:text-blue-600 transition flex items-center gap-2">
                                  <span>{tx.receiptNumber}</span>
                                  <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md opacity-0 group-hover:opacity-100 transition">
                                    Tap for Receipt &gt;
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {tx.customerName || 'Walk-in'} • {new Date(tx.date).toLocaleDateString()} • <span className="font-semibold">{formatReportPaymentMethod(tx.paymentMethod)}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <div className="text-right font-mono font-bold text-blue-600">
                                  {formatMoney(tx.grandTotal)}
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenEditReceipt(tx);
                                  }}
                                  className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg text-[10px] shadow-sm transition cursor-pointer inline-flex items-center gap-1"
                                  title="Edit past sale receipt and adjust stock"
                                >
                                  {txSettings.passcodeForEditDelete && <Lock className="w-2.5 h-2.5" />}
                                  <span>[ Edit ]</span>
                                </button>
                                {onDeleteTransaction && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRequestDeleteReceipt(tx);
                                    }}
                                    className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-[10px] shadow-sm transition cursor-pointer inline-flex items-center gap-1"
                                    title="Delete past receipt and restore stock"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                  )}
                </div>
              </>
            )}
            </div>
        </div>
      )}

      {/* 1. Item Audit & History Overlay Modal (100% Full-Screen) */}
      {selectedProductAudit && (
        <div className="fixed inset-0 w-full h-[100dvh] max-h-[100dvh] z-[70] bg-white flex flex-col m-0 p-0 rounded-none overflow-hidden animate-fade-in">
          <div className="w-full sticky top-0 bg-slate-900 text-white px-4 py-3.5 z-10 flex items-center justify-between shadow-md shrink-0">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSelectedProductAudit(null)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h3 className="font-bold text-base text-slate-100">{selectedProductAudit.name}</h3>
                <p className="text-[11px] text-slate-400 font-mono">SKU: {selectedProductAudit.sku} • {selectedProductAudit.category}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <HeaderDownloadButton
                onClick={() => setDownloadModalContext('audit')}
                isBusy={isExportBusy}
              />
              <button
                onClick={() => setSelectedProductAudit(null)}
                className="w-9 h-9 rounded-xl bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="w-full min-h-0 flex-1 px-4 sm:px-6 py-4 space-y-4 overflow-y-auto text-xs pb-6">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                <div className="text-slate-500 font-semibold">Selling Price</div>
                <div className="text-sm font-bold text-emerald-600 font-mono">{formatMoney(selectedProductAudit.sellingPrice)}</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                <div className="text-slate-500 font-semibold">Cost Price (COGS)</div>
                <div className="text-sm font-bold text-slate-700 font-mono">{formatMoney(selectedProductAudit.costPrice || 0)}</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                <div className="text-slate-500 font-semibold">Current Stock Qty</div>
                <div className="text-sm font-bold text-blue-600 font-mono">{selectedProductAudit.stockQuantity} {selectedProductAudit.unit}</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                <div className="text-slate-500 font-semibold">Stock Valuation</div>
                <div className="text-sm font-bold text-purple-600 font-mono">{formatMoney(selectedProductAudit.stockQuantity * (selectedProductAudit.costPrice || selectedProductAudit.sellingPrice))}</div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-slate-500" />
                <span>Movement Audit Timeline</span>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 text-xs w-full">
                <div className="flex items-start justify-between border-b border-slate-200 pb-2">
                  <div>
                    <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">Stock Initialized</span>
                    <p className="text-slate-600 mt-1">Catalog catalogued into Rofani POS inventory.</p>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">Active</span>
                </div>
                <div className="flex items-start justify-between">
                  <div>
                    <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">POS Sales Outflow</span>
                    <p className="text-slate-600 mt-1">Tracked across recent customer checkout receipts.</p>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">Live</span>
                </div>
              </div>
            </div>
          </div>

          <div className="w-full bg-white border-t border-slate-200 p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex items-center justify-end z-20 shadow-lg shrink-0">
            <button
              onClick={() => setSelectedProductAudit(null)}
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm"
            >
              Close Audit
            </button>
          </div>
        </div>
      )}

      {/* 2. Party Ledger Statement Modal (100% Full-Screen) */}
      {selectedPartyLedger && (
        <div className="fixed inset-0 w-full h-[100dvh] max-h-[100dvh] z-[70] bg-white flex flex-col m-0 p-0 rounded-none overflow-hidden animate-fade-in">
          <div className="w-full sticky top-0 bg-slate-900 text-white px-4 py-3.5 z-10 flex items-center justify-between shadow-md shrink-0">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSelectedPartyLedger(null)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h3 className="font-bold text-base text-slate-100">{selectedPartyLedger.name}</h3>
                <p className="text-[11px] text-slate-400 font-mono">Type: {selectedPartyLedger.partyType} • Phone: {selectedPartyLedger.phone}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <HeaderDownloadButton
                onClick={() => setDownloadModalContext('party')}
                isBusy={isExportBusy}
              />
              <button
                onClick={() => setSelectedPartyLedger(null)}
                className="w-9 h-9 rounded-xl bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="w-full min-h-0 flex-1 px-4 sm:px-6 py-4 space-y-4 overflow-y-auto text-xs pb-6">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                <div className="text-slate-500 font-semibold">Total Trade Volume</div>
                <div className="text-sm font-bold text-emerald-600 font-mono">{formatMoney(selectedPartyLedger.totalSales)}</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                <div className="text-slate-500 font-semibold">Outstanding Balance Due</div>
                <div className="text-sm font-bold text-rose-600 font-mono">{formatMoney(selectedPartyLedger.currentBalanceDue || 0)}</div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-slate-500" />
                <span>Account Ledger & Transaction History</span>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs w-full">
                <div className="flex justify-between border-b pb-2 font-bold text-slate-700">
                  <span>Reference / Date</span>
                  <span>Status</span>
                  <span className="text-right">Amount</span>
                </div>
                <div className="flex justify-between items-center font-mono">
                  <div>
                    <span className="font-bold text-slate-800">TX-2026-001</span>
                    <p className="text-[10px] text-slate-500">Store Counter Checkout</p>
                  </div>
                  <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded">Settled</span>
                  <span className="text-right font-bold text-blue-600">{formatMoney(15400)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="w-full bg-white border-t border-slate-200 p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex items-center justify-end z-20 shadow-lg shrink-0">
            <button
              onClick={() => setSelectedPartyLedger(null)}
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm"
            >
              Close Ledger
            </button>
          </div>
        </div>
      )}

      {/* 3. Transaction Receipt Detail Modal (100% Full-Screen) */}
      {selectedTransactionDetail && (
        <div className="fixed inset-0 w-full h-[100dvh] max-h-[100dvh] z-[70] bg-white flex flex-col m-0 p-0 rounded-none overflow-hidden animate-fade-in">
          <div className="w-full sticky top-0 bg-slate-900 text-white px-4 py-3.5 z-10 flex items-center justify-between shadow-md shrink-0">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSelectedTransactionDetail(null)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h3 className="font-bold text-base text-slate-100 font-mono">{selectedTransactionDetail.receiptNumber}</h3>
                <p className="text-[11px] text-slate-400">{selectedTransactionDetail.customerName || 'Walk-in Customer'} • {new Date(selectedTransactionDetail.date).toLocaleString()}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <HeaderDownloadButton
                onClick={() => setDownloadModalContext('tx')}
                isBusy={isExportBusy}
              />
              <button
                onClick={() => setSelectedTransactionDetail(null)}
                className="w-9 h-9 rounded-xl bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="w-full min-h-0 flex-1 px-4 sm:px-6 py-4 space-y-4 overflow-y-auto text-xs pb-6">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 w-full">
              <div className="flex justify-between font-bold text-slate-700 border-b border-slate-200 pb-2">
                <span>Item Description</span>
                <span>Qty × Price = Total</span>
              </div>
              {selectedTransactionDetail.items.map((item, idx) => (
                <div key={idx} className="flex justify-between items-center text-slate-800 w-full">
                  <div>
                    <div className="font-bold">{item.product.name}</div>
                    <div className="text-[10px] text-slate-500 font-mono">SKU: {item.product.sku}</div>
                  </div>
                  <div className="font-mono text-right">
                    {item.quantity} × {item.unitPrice.toLocaleString()} = <span className="font-bold text-blue-600">{formatMoney(item.quantity * item.unitPrice)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 font-mono text-xs w-full">
              <div className="flex justify-between text-slate-600">
                <span>Payment Mode:</span>
                <span className="font-bold text-slate-800">{formatReportPaymentMethod(selectedTransactionDetail.paymentMethod)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Amount Paid:</span>
                <span className="font-bold text-emerald-600">{formatMoney(selectedTransactionDetail.amountPaid)}</span>
              </div>
              <div className="flex justify-between text-slate-600 border-t border-slate-200 pt-2 font-bold text-sm">
                <span>Grand Total:</span>
                <span className="text-blue-600">{formatMoney(selectedTransactionDetail.grandTotal)}</span>
              </div>
            </div>
          </div>

          <div className="w-full bg-white border-t border-slate-200 p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex flex-wrap items-center justify-between gap-2 z-20 shadow-lg shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  if (canReprint) {
                    setReprintPreviewTx(selectedTransactionDetail);
                  } else {
                    setPendingReprintTx(selectedTransactionDetail);
                    setReprintPinInput('');
                    setReprintPinError('');
                  }
                }}
                className={`px-3.5 py-1.5 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-sm ${
                  canReprint
                    ? 'bg-purple-600 hover:bg-purple-500 text-white'
                    : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                }`}
                title={canReprint ? 'Reprint or download this receipt' : 'Supervisor PIN required to reprint receipts'}
              >
                {canReprint ? <Printer className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span>{canReprint ? 'Reprint' : 'Reprint (Locked)'}</span>
              </button>
              <button
                onClick={() => {
                  handleOpenEditReceipt(selectedTransactionDetail);
                  if (!txSettings.passcodeForEditDelete) {
                    setSelectedTransactionDetail(null);
                  }
                }}
                className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                {txSettings.passcodeForEditDelete && <Lock className="w-3.5 h-3.5" />}
                <span>[ Edit Receipt ]</span>
              </button>
              {onDeleteTransaction && (
                <button
                  onClick={() => handleRequestDeleteReceipt(selectedTransactionDetail)}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
            <button
              onClick={() => setSelectedTransactionDetail(null)}
              className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm"
            >
              Close Receipt
            </button>
          </div>
        </div>
      )}

      {/* 4. Summary Metric Drill-down Modal (100% Full-Screen) */}
      {selectedMetricDetail && (
        <div className="fixed inset-0 w-full h-[100dvh] max-h-[100dvh] z-[70] bg-white flex flex-col m-0 p-0 rounded-none overflow-hidden animate-fade-in">
          <div className="w-full sticky top-0 bg-slate-900 text-white px-4 py-3.5 z-10 flex items-center justify-between shadow-md shrink-0">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSelectedMetricDetail(null)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h3 className="font-bold text-base text-slate-100 capitalize">
                  {selectedMetricDetail === 'revenue' && 'Total Revenue Breakdown'}
                  {selectedMetricDetail === 'profit' && 'Gross Profit Margin Breakdown'}
                  {selectedMetricDetail === 'discounts' && 'Promotional Discounts & Markdowns'}
                  {selectedMetricDetail === 'netprofit' && 'Net Profit & Operating Summary'}
                </h3>
                <p className="text-[11px] text-slate-400">Rofani POS Analytics Drill-Down</p>
              </div>
            </div>
            <button
              onClick={() => setSelectedMetricDetail(null)}
              className="w-9 h-9 rounded-xl bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="w-full min-h-0 flex-1 px-4 sm:px-6 py-4 space-y-4 overflow-y-auto text-xs pb-6">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 font-mono w-full">
              {selectedMetricDetail === 'revenue' && (
                <>
                  <div className="flex justify-between"><span>Cash Collected:</span><span className="font-bold text-emerald-600">{canViewTotalSales ? formatMoney(reportData.totalCollected) : 'Hidden'}</span></div>
                  <div className="flex justify-between"><span>Credit / Balance Due:</span><span className="font-bold text-amber-600">{canViewTotalSales ? formatMoney(reportData.totalBalance) : 'Hidden'}</span></div>
                  <div className="flex justify-between border-t pt-2 font-bold text-sm"><span>Total Revenue:</span><span className="text-blue-600">{canViewTotalSales ? formatMoney(reportData.totalRev) : 'Hidden (Restricted)'}</span></div>
                </>
              )}
              {selectedMetricDetail === 'profit' && (
                <>
                  <div className="flex justify-between"><span>Total Revenue:</span><span className="font-bold text-blue-600">{canViewTotalSales ? formatMoney(reportData.totalRev) : 'Hidden'}</span></div>
                  <div className="flex justify-between"><span>Cost of Goods Sold (COGS):</span><span className="font-bold text-rose-600">- {formatMoney(reportData.totalCogs)}</span></div>
                  <div className="flex justify-between border-t pt-2 font-bold text-sm"><span>Gross Profit Margin:</span><span className="text-emerald-600">{formatMoney(reportData.grossProfit)}</span></div>
                </>
              )}
              {selectedMetricDetail === 'discounts' && (
                <>
                  <div className="flex justify-between"><span>Item-Level Promos:</span><span className="font-bold text-amber-600">{formatMoney(reportData.totalItemDiscounts)}</span></div>
                  <div className="flex justify-between border-t pt-2 font-bold text-sm"><span>Total Discounts:</span><span className="font-bold text-amber-700">{formatMoney(reportData.totalItemDiscounts)}</span></div>
                </>
              )}
              {selectedMetricDetail === 'netprofit' && (
                <>
                  <div className="flex justify-between"><span>Gross Profit:</span><span className="font-bold text-emerald-600">{formatMoney(reportData.grossProfit)}</span></div>
                  <div className="flex justify-between"><span>Operating Expenses:</span><span className="font-bold text-rose-600">- {formatMoney(reportData.totalExpenses)}</span></div>
                  {isTaxFeatureEnabled && (
                    <div className="flex justify-between">
                      <span>Estimated Tax ({shopFeatures.taxRatePercent}%):</span>
                      <span className="font-bold text-rose-600">- {formatMoney(reportData.kraTot)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t pt-2 font-bold text-sm">
                    <span>Net Profit:</span>
                    <span className={reportData.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                      {reportData.totalRev === 0 ? `${formatMoney(0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (No Sales)` : formatMoney(reportData.netProfit)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="w-full bg-white border-t border-slate-200 p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex items-center justify-end z-20 shadow-lg shrink-0">
            <button
              onClick={() => setSelectedMetricDetail(null)}
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm"
            >
              Close Summary
            </button>
          </div>
        </div>
      )}

      {/* 5. Daily Sales Date Drill-Down Modal ("Items Sold on [Date]") (100% Full-Screen) */}
      {selectedSaleDateGroup && (() => {
        const totalDateRevenue = selectedSaleDateGroup.transactions.reduce((sum, tx) => sum + tx.grandTotal, 0);
        return (
          <div className="fixed inset-0 w-full h-[100dvh] max-h-[100dvh] z-[70] bg-slate-950 text-slate-100 flex flex-col m-0 p-0 rounded-none overflow-hidden animate-fade-in">
            <div className="w-full bg-slate-900 text-white px-4 py-3 z-10 flex items-center justify-between gap-2 shadow-md shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => setSelectedSaleDateGroup(null)}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm sm:text-base text-slate-100 truncate">
                    Items Sold on {formatLocalYmd(selectedSaleDateGroup.dateStr, { year: 'numeric', month: 'long', day: 'numeric' })}
                  </h3>
                  <p className="text-[11px] text-slate-400">{selectedSaleDateGroup.transactions.length} receipts processed on this date</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <HeaderDownloadButton
                  onClick={() => setDownloadModalContext('sale_date')}
                  isBusy={isExportBusy}
                />
                <button
                  onClick={() => setSelectedSaleDateGroup(null)}
                  className="w-9 h-9 rounded-xl bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="w-full min-h-0 flex-1 px-4 sm:px-6 py-4 space-y-4 overflow-y-auto text-xs pb-6">
              {/* Total Sales Money Summary */}
              <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-2.5 shadow-sm">
                <div>
                  <div className="text-[11px] text-slate-400 font-semibold">Total Sales for this Date</div>
                  <div className="font-extrabold text-blue-400 font-mono text-base">
                    {canViewTotalSales
                      ? formatMoney(totalDateRevenue, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                      : 'Hidden (Restricted)'}
                  </div>
                </div>
                <div className="text-[11px] text-slate-400 font-mono">
                  {selectedSaleDateGroup.transactions.length} receipts
                </div>
              </div>

              {/* Instant Search Filter for Daily Sold Items */}
              <div className="relative w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={dateModalSearchQuery}
                  onChange={(e) => setDateModalSearchQuery(e.target.value)}
                  placeholder="Search items sold on this date..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Aggregated Itemized Sold List */}
              <div className="w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <div className="p-3 bg-slate-900/90 border-b border-slate-800 font-bold text-slate-200 grid grid-cols-5 gap-2 min-w-[600px]">
                    <span>Item Name</span>
                    <span>SKU</span>
                    <span className="text-center">Qty Sold</span>
                    <span className="text-right">Avg Price</span>
                    <span className="text-right">Total Revenue</span>
                  </div>
                  <div className="w-full divide-y divide-slate-800 max-h-80 overflow-y-auto min-w-[600px]">
                    {(() => {
                      const aggregatedItems = getAggregatedSaleDateItems(selectedSaleDateGroup).filter((item) => {
                        if (!dateModalSearchQuery.trim()) return true;
                        const q = dateModalSearchQuery.toLowerCase();
                        return item.name.toLowerCase().includes(q) || item.sku.toLowerCase().includes(q);
                      });

                      if (aggregatedItems.length === 0) {
                        return <div className="p-8 text-center text-slate-400">No items matched your search for this date.</div>;
                      }

                      return aggregatedItems.map((item, idx) => {
                        const avgPrice = item.prices.length > 0 ? item.prices.reduce((a, b) => a + b, 0) / item.prices.length : 0;
                        return (
                          <div key={idx} className="p-3 grid grid-cols-5 gap-2 items-center hover:bg-slate-800/80 transition font-mono text-xs w-full">
                            <span className="font-bold text-slate-100 font-sans">{item.name}</span>
                            <span className="text-slate-400">{item.sku}</span>
                            <span className="text-center font-bold text-blue-400">{item.qty}</span>
                            <span className="text-right text-slate-300">{formatMoney(avgPrice, { maximumFractionDigits: 0 })}</span>
                            <span className="text-right font-extrabold text-emerald-400">{formatMoney(item.revenue)}</span>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 6. Daily Purchase Date Drill-Down Modal ("Items Purchased on [Date]") (100% Full-Screen) */}
      {selectedPurchaseDateGroup && (
        <div className="fixed inset-0 w-full h-[100dvh] max-h-[100dvh] z-[70] bg-white flex flex-col m-0 p-0 rounded-none overflow-hidden animate-fade-in">
          <div className="w-full sticky top-0 bg-slate-900 text-white px-4 py-3.5 z-10 flex items-center justify-between shadow-md shrink-0">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSelectedPurchaseDateGroup(null)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h3 className="font-bold text-base text-slate-100">
                  Items Purchased on {formatLocalYmd(selectedPurchaseDateGroup.dateStr, { year: 'numeric', month: 'long', day: 'numeric' })}
                </h3>
                <p className="text-[11px] text-slate-400">{selectedPurchaseDateGroup.orders.length} restocking purchase orders recorded</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <HeaderDownloadButton
                onClick={() => setDownloadModalContext('purchase_date')}
                isBusy={isExportBusy}
              />
              <button
                onClick={() => setSelectedPurchaseDateGroup(null)}
                className="w-9 h-9 rounded-xl bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="w-full min-h-0 flex-1 px-4 sm:px-6 py-4 space-y-4 overflow-y-auto text-xs pb-6">
            {/* Instant Search Filter for Daily Purchased Items */}
            <div className="relative w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={dateModalSearchQuery}
                onChange={(e) => setDateModalSearchQuery(e.target.value)}
                placeholder="Search restocked items, suppliers..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Itemized Purchase List */}
            <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
              <div className="w-full overflow-x-auto">
                <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-5 gap-2 min-w-[600px]">
                  <span>Item Name</span>
                  <span>SKU / PO #</span>
                  <span className="text-center">Qty Restocked</span>
                  <span>Supplier Name</span>
                  <span className="text-right">Total Cost</span>
                </div>
                <div className="w-full divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[600px]">
                  {(() => {
                    const allPurchasedItems: Array<{ name: string; sku: string; qty: number; supplier: string; cost: number }> = [];
                    selectedPurchaseDateGroup.orders.forEach(po => {
                      po.items.forEach(it => {
                        allPurchasedItems.push({
                          name: it.productName,
                          sku: po.poNumber,
                          qty: it.quantityReceived || it.quantityOrdered,
                          supplier: po.supplierName,
                          cost: it.totalCost
                        });
                      });
                    });

                    const filteredPurchased = allPurchasedItems.filter(item => {
                      if (!dateModalSearchQuery.trim()) return true;
                      const q = dateModalSearchQuery.toLowerCase();
                      return item.name.toLowerCase().includes(q) || item.supplier.toLowerCase().includes(q) || item.sku.toLowerCase().includes(q);
                    });

                    if (filteredPurchased.length === 0) {
                      return <div className="p-8 text-center text-slate-400">No restock items matched your search for this date.</div>;
                    }

                    return filteredPurchased.map((item, idx) => (
                      <div key={idx} className="p-3 grid grid-cols-5 gap-2 items-center hover:bg-slate-100 transition font-mono text-xs w-full">
                        <span className="font-bold text-slate-800 font-sans">{item.name}</span>
                        <span className="text-slate-500">{item.sku}</span>
                        <span className="text-center font-bold text-purple-600">{item.qty}</span>
                        <span className="text-slate-700">{item.supplier}</span>
                        <span className="text-right font-extrabold text-rose-600">{formatMoney(item.cost)}</span>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Historical Transaction Edit Receipt Modal */}
      {editingTransaction && (
        <div className="fixed inset-0 w-full h-[100dvh] max-h-[100dvh] z-[80] bg-white flex flex-col m-0 p-0 rounded-none overflow-hidden animate-fade-in text-slate-900">
          <div className="w-full sticky top-0 bg-slate-900 text-white px-4 py-3.5 z-10 flex items-center justify-between shadow-md shrink-0">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setEditingTransaction(null)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h3 className="font-bold text-base text-slate-100 font-mono">Edit Receipt #{editingTransaction.receiptNumber}</h3>
                <p className="text-[11px] text-slate-400">Modify items, quantities, pricing & inventory stock adjustments</p>
              </div>
            </div>
            <button
              onClick={() => setEditingTransaction(null)}
              className="w-9 h-9 rounded-xl bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="w-full min-h-0 flex-1 px-4 sm:px-6 py-4 space-y-5 overflow-y-auto text-xs pb-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Sale Date &amp; Time</label>
                <input
                  type="datetime-local"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Customer Name</label>
                <input
                  type="text"
                  value={editCustomerName}
                  onChange={(e) => setEditCustomerName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Payment Method</label>
                <select
                  value={editPaymentMethod}
                  onChange={(e) => setEditPaymentMethod(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-semibold text-slate-900"
                >
                  <option value="cash">Cash</option>
                  <option value="mpesa">M-Pesa</option>
                  <option value="card">Card</option>
                  <option value="credit">Credit / Account</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">eTIMS CUIN / Tax Ref</label>
                <input
                  type="text"
                  value={editCuin}
                  onChange={(e) => setEditCuin(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono font-bold text-amber-700"
                />
              </div>
            </div>

            <div className="space-y-3">
              <label className="block font-bold text-slate-800">Sold Items & Quantities (Auto-Inventory Reversal & Re-calc)</label>
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                {editItems.map((item, idx) => (
                  <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-white border border-slate-200 rounded-xl">
                    <div className="flex-1">
                      <div className="font-bold text-slate-800">{item.product.name}</div>
                      <div className="text-[10px] text-slate-500 font-mono">SKU: {item.product.sku} • In Stock: {item.product.stockQuantity}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div>
                        <span className="text-[10px] text-slate-500 block font-semibold">Qty</span>
                        <input
                          type="number"
                          min={1}
                          placeholder="0"
                          value={item.quantity === 0 ? '' : item.quantity}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const val = e.target.value === '' ? ('' as any) : parseInt(e.target.value) || 1;
                            setEditItems(prev => prev.map((it, i) => i === idx ? { ...it, quantity: val } : it));
                          }}
                          className="w-16 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-mono font-bold text-center"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block font-semibold">Unit Price ({symbol})</span>
                        <input
                          type="number"
                          placeholder="0"
                          value={item.unitPrice === 0 ? '' : item.unitPrice}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const val = e.target.value === '' ? ('' as any) : parseFloat(e.target.value) || 0;
                            setEditItems(prev => prev.map((it, i) => i === idx ? { ...it, unitPrice: val } : it));
                          }}
                          className="w-28 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-mono font-bold"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditItems(prev => prev.filter((_, i) => i !== idx));
                        }}
                        className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg transition"
                        title="Remove item"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="w-full bg-white border-t border-slate-200 p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex items-center justify-end gap-3 z-20 shadow-lg shrink-0">
            <button
              type="button"
              onClick={() => setEditingTransaction(null)}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveEditedReceipt}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-md shadow-blue-600/20"
            >
              Save Changes & Adjust Stock
            </button>
          </div>
        </div>
      )}

      {/* Passcode Verification Modal for Edit / Delete Receipt */}
      {pinPromptAction && (
        <div className="fixed inset-0 z-[150] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmPinProtectedAction}
            className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-sm shadow-2xl p-5 space-y-4 text-slate-100"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                    pinPromptAction.mode === 'delete'
                      ? 'bg-rose-500/20 text-rose-400 border-rose-500/40'
                      : 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                  }`}
                >
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">
                    {pinPromptAction.mode === 'delete' ? 'Delete Receipt' : 'Edit Receipt'}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono">
                    {pinPromptAction.tx.receiptNumber}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPinPromptAction(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {txSettings.passcodeForEditDelete ? (
              <div className="space-y-2">
                <p className="text-xs text-slate-300">
                  Passcode protection is enabled. Enter Store Admin / Master PIN to{' '}
                  {pinPromptAction.mode === 'delete'
                    ? 'permanently delete this receipt and restore stock.'
                    : 'edit this past invoice.'}
                </p>
                <input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  value={pinPromptInput}
                  onChange={(e) => {
                    setPinPromptInput(e.target.value);
                    setPinPromptError(null);
                  }}
                  placeholder="Enter Admin / Master PIN"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-center font-mono text-base tracking-widest text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {pinPromptError && (
                  <div className="text-xs text-rose-400 font-semibold">{pinPromptError}</div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-300">
                Confirm deleting receipt{' '}
                <strong className="font-mono text-white">
                  {pinPromptAction.tx.receiptNumber}
                </strong>
                ? Sold quantities will be returned to inventory.
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPinPromptAction(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer ${
                  pinPromptAction.mode === 'delete'
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-blue-600 hover:bg-blue-500'
                }`}
              >
                {pinPromptAction.mode === 'delete' ? 'Confirm Delete' : 'Unlock & Edit'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Unified Download As! Modal for Reports Directory, Report View & Drill-Down Modals */}
      <DownloadAsModal
        isOpen={downloadModalContext !== null}
        onClose={() => setDownloadModalContext(null)}
        subtitle={
          downloadModalContext === 'report' && selectedReport
            ? `${selectedReport.title} • ${buildPeriodLabel()}`
            : downloadModalContext === 'sale_date' && selectedSaleDateGroup
            ? `Items Sold • ${selectedSaleDateGroup.dateStr}`
            : downloadModalContext === 'purchase_date' && selectedPurchaseDateGroup
            ? `Stock-Ins • ${selectedPurchaseDateGroup.dateStr}`
            : downloadModalContext === 'tx' && selectedTransactionDetail
            ? `Receipt ${selectedTransactionDetail.receiptNumber}`
            : downloadModalContext === 'audit' && selectedProductAudit
            ? selectedProductAudit.name
            : downloadModalContext === 'party' && selectedPartyLedger
            ? selectedPartyLedger.name
            : 'Store Financial & Inventory Summary'
        }
        activeAction={exportAction}
        isBusy={isExportBusy}
        actionKeys={
          downloadModalContext === 'sale_date'
            ? { excel: 'daily_sale_excel', pdf: 'daily_sale_pdf', share: 'daily_sale_share' }
            : downloadModalContext === 'purchase_date'
            ? { excel: 'daily_purchase_excel', pdf: 'daily_purchase_pdf', share: 'daily_purchase_share' }
            : downloadModalContext === 'tx'
            ? { excel: 'tx-excel', pdf: 'tx-pdf', share: 'tx-share' }
            : undefined
        }
        onExportExcel={() => {
          if (downloadModalContext === 'report') {
            handleExportCSV();
          } else if (downloadModalContext === 'sale_date' && selectedSaleDateGroup) {
            handleExportDailySalesCsv(selectedSaleDateGroup);
          } else if (downloadModalContext === 'purchase_date' && selectedPurchaseDateGroup) {
            handleExportDailyPurchaseCsv(selectedPurchaseDateGroup);
          } else if (downloadModalContext === 'tx' && selectedTransactionDetail) {
            void runLockedAction('tx-excel', () => {
              const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
              const rows = [
                ['Receipt #', 'Date', 'Customer', 'Item', 'SKU', 'Qty', `Unit Price (${symbol})`, `Line Total (${symbol})`].join(','),
                ...selectedTransactionDetail.items.map((it) =>
                  [
                    esc(selectedTransactionDetail.receiptNumber),
                    esc(new Date(selectedTransactionDetail.date).toLocaleString()),
                    esc(selectedTransactionDetail.customerName || 'Walk-in Customer'),
                    esc(it.product?.name || 'Item'),
                    esc(it.product?.sku || '-'),
                    Number(it.quantity || 0),
                    Number(it.unitPrice || 0).toFixed(2),
                    (Number(it.quantity || 0) * Number(it.unitPrice || 0)).toFixed(2),
                  ].join(',')
                ),
              ].join('\n');
              downloadBlobFile(rows, `Receipt_${selectedTransactionDetail.receiptNumber}.csv`);
              triggerToast(`📊 Exported Receipt_${selectedTransactionDetail.receiptNumber}.csv`);
            });
          } else if (downloadModalContext === 'audit' && selectedProductAudit) {
            void runLockedAction('excel', () => {
              const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
              const valuation = Number(selectedProductAudit.stockQuantity || 0) * Number(selectedProductAudit.costPrice || selectedProductAudit.sellingPrice || 0);
              const csv = [
                ['Item Name', 'SKU', 'Category', 'Stock Qty', 'Unit', `Cost Price (${symbol})`, `Selling Price (${symbol})`, `Stock Valuation (${symbol})`].join(','),
                [
                  esc(selectedProductAudit.name),
                  esc(selectedProductAudit.sku),
                  esc(selectedProductAudit.category),
                  Number(selectedProductAudit.stockQuantity || 0),
                  esc(selectedProductAudit.unit || 'pcs'),
                  Number(selectedProductAudit.costPrice || 0).toFixed(2),
                  Number(selectedProductAudit.sellingPrice || 0).toFixed(2),
                  valuation.toFixed(2),
                ].join(','),
              ].join('\n');
              downloadBlobFile(csv, `Item_Audit_${selectedProductAudit.sku || 'item'}.csv`);
              triggerToast(`📊 Exported Item Audit CSV for ${selectedProductAudit.name}`);
            });
          } else if (downloadModalContext === 'party' && selectedPartyLedger) {
            void runLockedAction('excel', () => {
              const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
              const csv = [
                ['Party Name', 'Type', 'Phone', `Trade Volume (${symbol})`, `Balance Due (${symbol})`].join(','),
                [
                  esc(selectedPartyLedger.name),
                  esc(selectedPartyLedger.partyType),
                  esc(selectedPartyLedger.phone || 'N/A'),
                  Number(selectedPartyLedger.totalSales || 0).toFixed(2),
                  Number(selectedPartyLedger.currentBalanceDue || 0).toFixed(2),
                ].join(','),
              ].join('\n');
              downloadBlobFile(csv, `Party_Ledger_${String(selectedPartyLedger.name || 'party').replace(/\s+/g, '_')}.csv`);
              triggerToast(`📊 Exported Party Ledger CSV for ${selectedPartyLedger.name}`);
            });
          } else {
            void runLockedAction('excel', () => {
              const totalSales = transactions.reduce((s, tx) => s + Number(tx.grandTotal || 0), 0);
              const totalExp = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
              const stockVal = products.reduce((s, p) => s + Number(p.stockQuantity || 0) * Number(p.costPrice || p.sellingPrice || 0), 0);
              const csv = [
                ['Metric', 'Value'].join(','),
                [`Total Sales (${symbol})`, totalSales.toFixed(2)].join(','),
                [`Total Expenses (${symbol})`, totalExp.toFixed(2)].join(','),
                [`Inventory Valuation (${symbol})`, stockVal.toFixed(2)].join(','),
                ['Total Receipts', String(transactions.length)].join(','),
                ['Total Catalog Items', String(products.length)].join(','),
              ].join('\n');
              downloadBlobFile(csv, `Store_Summary_${new Date().toISOString().slice(0, 10)}.csv`);
              triggerToast('📊 Store summary exported to Excel / CSV!');
            });
          }
        }}
        onExportPdf={() => {
          if (downloadModalContext === 'report') {
            handleExportPDF();
          } else if (downloadModalContext === 'sale_date' && selectedSaleDateGroup) {
            const totalDateRevenue = selectedSaleDateGroup.transactions.reduce((sum, tx) => sum + Number(tx.grandTotal || 0), 0);
            handleExportDailySalesPdf(selectedSaleDateGroup, totalDateRevenue);
          } else if (downloadModalContext === 'purchase_date' && selectedPurchaseDateGroup) {
            handleExportDailyPurchasePdf(selectedPurchaseDateGroup);
          } else if (downloadModalContext === 'tx' && selectedTransactionDetail) {
            void runLockedAction('tx-pdf', () => {
              exportReceiptPDF(selectedTransactionDetail, { storeName, storeKraPin });
              triggerToast(`📄 PDF receipt downloaded for ${selectedTransactionDetail.receiptNumber}`);
            });
          } else if (downloadModalContext === 'audit' && selectedProductAudit) {
            void runLockedAction('pdf', () => {
              const doc = new jsPDF();
              doc.setFontSize(14);
              doc.text(`${storeName || 'Rofani POS'} - Item Audit`, 14, 16);
              autoTable(doc, {
                startY: 24,
                head: [['Field', 'Value']],
                body: [
                  ['Item Name', selectedProductAudit.name],
                  ['SKU', selectedProductAudit.sku],
                  ['Category', selectedProductAudit.category],
                  ['Selling Price', formatMoney(Number(selectedProductAudit.sellingPrice || 0))],
                  ['Cost Price', formatMoney(Number(selectedProductAudit.costPrice || 0))],
                  ['Current Stock', `${Number(selectedProductAudit.stockQuantity || 0)} ${selectedProductAudit.unit || 'pcs'}`],
                ],
              });
              doc.save(`Item_Audit_${selectedProductAudit.sku || 'item'}.pdf`);
              triggerToast(`📄 Exported Item Audit PDF for ${selectedProductAudit.name}`);
            });
          } else if (downloadModalContext === 'party' && selectedPartyLedger) {
            void runLockedAction('pdf', () => {
              const doc = new jsPDF();
              doc.setFontSize(14);
              doc.text(`${storeName || 'Rofani POS'} - Party Ledger`, 14, 16);
              autoTable(doc, {
                startY: 24,
                head: [['Field', 'Value']],
                body: [
                  ['Party Name', selectedPartyLedger.name],
                  ['Type', selectedPartyLedger.partyType],
                  ['Phone', selectedPartyLedger.phone || 'N/A'],
                  ['Total Volume', formatMoney(Number(selectedPartyLedger.totalSales || 0))],
                  ['Balance Due', formatMoney(Number(selectedPartyLedger.currentBalanceDue || 0))],
                ],
              });
              doc.save(`Party_Ledger_${String(selectedPartyLedger.name || 'party').replace(/\s+/g, '_')}.pdf`);
              triggerToast(`📄 Exported Party Ledger PDF for ${selectedPartyLedger.name}`);
            });
          } else {
            void runLockedAction('pdf', () => {
              exportProfitReportPDF(transactions, expenses, 'ALL TIME', {
                enableTax: isTaxFeatureEnabled,
                taxRatePercent: shopFeatures.taxRatePercent,
              });
              triggerToast('📄 Profit & Loss overview PDF downloaded!');
            });
          }
        }}
        onShare={() => {
          if (downloadModalContext === 'report') {
            handleShareWhatsApp();
          } else if (downloadModalContext === 'sale_date' && selectedSaleDateGroup) {
            const totalDateRevenue = selectedSaleDateGroup.transactions.reduce((sum, tx) => sum + Number(tx.grandTotal || 0), 0);
            handleShareDailySales(selectedSaleDateGroup, totalDateRevenue);
          } else if (downloadModalContext === 'purchase_date' && selectedPurchaseDateGroup) {
            handleShareDailyPurchase(selectedPurchaseDateGroup);
          } else if (downloadModalContext === 'tx' && selectedTransactionDetail) {
            void runLockedAction('tx-share', async () => {
              const itemsSummary = selectedTransactionDetail.items
                .map((it) => `• ${it.product.name} x${it.quantity} = ${formatMoney(Number(it.quantity || 0) * Number(it.unitPrice || 0))}`)
                .join('\n');
              const text = `*Receipt ${selectedTransactionDetail.receiptNumber}*\nCustomer: ${selectedTransactionDetail.customerName || 'Walk-in Customer'}\nDate: ${new Date(selectedTransactionDetail.date).toLocaleString()}\n\n${itemsSummary}\n\n*Total:* ${formatMoney(Number(selectedTransactionDetail.grandTotal || 0))}\n*Paid:* ${formatMoney(Number(selectedTransactionDetail.amountPaid || 0))} (${selectedTransactionDetail.paymentMethod.toUpperCase()})`;
              await triggerNativeOrWhatsAppShare({
                title: `Receipt ${selectedTransactionDetail.receiptNumber}`,
                text,
              });
            });
          } else if (downloadModalContext === 'audit' && selectedProductAudit) {
            void runLockedAction('share', async () => {
              const text = `*Item Audit: ${selectedProductAudit.name}*\nSKU: ${selectedProductAudit.sku}\nStock: ${Number(selectedProductAudit.stockQuantity || 0)} ${selectedProductAudit.unit || 'pcs'}\nSelling Price: ${formatMoney(Number(selectedProductAudit.sellingPrice || 0))}`;
              await triggerNativeOrWhatsAppShare({ title: selectedProductAudit.name, text });
            });
          } else if (downloadModalContext === 'party' && selectedPartyLedger) {
            void runLockedAction('share', async () => {
              const text = `*Party Ledger: ${selectedPartyLedger.name}*\nType: ${selectedPartyLedger.partyType}\nTrade Volume: ${formatMoney(Number(selectedPartyLedger.totalSales || 0))}\nBalance Due: ${formatMoney(Number(selectedPartyLedger.currentBalanceDue || 0))}`;
              await triggerNativeOrWhatsAppShare({ title: selectedPartyLedger.name, text });
            });
          } else {
            void runLockedAction('share', async () => {
              const totalSales = transactions.reduce((s, tx) => s + Number(tx.grandTotal || 0), 0);
              const totalExp = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
              const text = `*${storeName || 'Rofani POS'} — Store Summary*\nTotal Sales: ${formatMoney(totalSales)} (${transactions.length} receipts)\nTotal Expenses: ${formatMoney(totalExp)}\nProducts Catalogued: ${products.length}`;
              await triggerNativeOrWhatsAppShare({ title: `${storeName || 'Rofani POS'} Summary`, text });
            });
          }
        }}
      />

      {pendingReprintTx && (
        <div className="fixed inset-0 z-[130] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-sm shadow-2xl p-5 space-y-4 text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-amber-400">
                <Lock className="w-4 h-4" />
                <h4 className="font-bold text-sm">Supervisor Approval to Reprint</h4>
              </div>
              <button
                type="button"
                onClick={() => setPendingReprintTx(null)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300">
              Your role does not have receipt reprint permission. Enter a Manager/Admin PIN with reprint rights to open receipt <span className="font-mono font-bold text-white">{pendingReprintTx.receiptNumber}</span>.
            </p>
            <input
              type="password"
              value={reprintPinInput}
              onChange={(e) => {
                setReprintPinInput(e.target.value);
                setReprintPinError('');
              }}
              placeholder="Enter Supervisor PIN..."
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-center font-mono text-sm text-white tracking-widest focus:outline-none focus:border-amber-400"
            />
            {reprintPinError && (
              <div className="text-[11px] text-rose-400 font-semibold">{reprintPinError}</div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingReprintTx(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const pin = reprintPinInput.trim();
                  const authorized =
                    (masterPin && pin === masterPin) ||
                    allUsers.some((u) => hasWorkerPermission(u, 'canReprintReceipt') && u.pin === pin);
                  if (!authorized) {
                    setReprintPinError('Invalid PIN or role lacks reprint permission.');
                    return;
                  }
                  const targetTx = pendingReprintTx;
                  setPendingReprintTx(null);
                  setReprintPreviewTx(targetTx);
                }}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer"
              >
                Authorize Reprint
              </button>
            </div>
          </div>
        </div>
      )}

      {reprintPreviewTx && (
        <ReceiptModal
          transaction={reprintPreviewTx}
          storeName={storeName}
          activeStoreId={activeStoreId}
          storeKraPin={storeKraPin}
          shopFeatures={shopFeatures}
          canReprint={true}
          isReprint={true}
          onClose={() => setReprintPreviewTx(null)}
        />
      )}
    </div>
  );
};
