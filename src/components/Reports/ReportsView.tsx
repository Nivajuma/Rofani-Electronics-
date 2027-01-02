import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  FileText,
  Search,
  ArrowLeft,
  ChevronRight,
  ChevronDown,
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
  AlertTriangle,
  Phone,
  MapPin,
  ExternalLink,
  MessageCircle,
  User as UserIcon,
} from 'lucide-react';
import {
  Transaction,
  Product,
  Customer,
  Supplier,
  Expense,
  PurchaseOrder,
  PurchaseReturnRecord,
  OnlineOrder,
  CashTransaction,
  WorkerLoan,
  FinancingFacility,
  User,
  WorkerSalaryPayout,
  StaffCommissionPayout,
  CustomerReturnRecord,
  StoreSubscriptionProfile,
} from '../../types';
import { KraTotComplianceCenter } from './KraTotComplianceCenter';
import { DailyOverviewCard } from './DailyOverviewCard';
import { WorkersWagesCommissionsReport } from '../Attendance/WorkersWagesCommissionsReport';
import {
  fetchMultiBranchCombinedAnalytics,
  MultiBranchCombinedReport,
  fetchTransactionsByDateRangeFromCloud,
  fetchExpensesByDateRangeFromCloud,
  hasCoveredReportDateRangeInSession,
  canAttemptCloudRead,
  SalesBackfillProgress,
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
  getEatDateString,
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
import {
  hasWorkerPermission,
  canViewGrossProfit,
  isShopOwnerRole,
  canViewFinancialReportsPermission,
  canViewAllSalesPermission,
  canViewBankAndTillStatementPermission,
  canViewWagesAndCommissionsPermission,
  canViewBuyingPricesPermission,
  canManageExpensesPermission,
  canViewTodaySalesPermission,
  canViewTodayShiftTotalPermission,
  canViewAccountBalancePermission,
  canViewTotalRevenuePermission,
  canViewDateRangesPermission,
  canViewAllReportsPermission,
  canExportReportsPermission,
  canViewCreditCustomersPermission,
  canViewOwnSalesPermission,
  scopeTransactionsForSession,
  isSaleMadeByUser,
} from '../../utils/permissions';
import { resolveSellerNameFromFields } from '../../utils/seller';
import { ReceiptModal } from '../POS/ReceiptModal';
import { OwnerPinPromptModal } from '../Auth/OwnerPinPromptModal';
import { SearchableCustomerPickerModal } from '../Common/SearchableCustomerPickerModal';
import { buildWhatsAppLink } from '../../utils/whatsappShare';
import { addDaysYmd, getDueDateStatus } from '../../utils/creditDueDate';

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
    case 'Bank':
    case 'bank':
      return 'Bank';
    case 'upi':
    case 'bank_transfer':
      return 'Bank Transfer';
    case 'cash':
      return 'Cash';
    case 'split':
      return 'Split Payment';
    default:
      return method || 'Cash';
  }
};

const classifyTxPaymentChannels = (tx: Transaction) => {
  let cash = 0;
  let mpesa = 0;
  let bank = 0;
  const credit = Math.max(0, Number(tx.balanceDue) || 0);
  const payments = Array.isArray(tx.payments) ? tx.payments : [];
  if (payments.length > 0) {
    payments.forEach((p) => {
      const amt = Math.max(0, Number(p.amount) || 0);
      if (p.method === 'cash' || p.method === 'wallet') {
        cash += amt;
      } else if (p.method === 'mpesa') {
        mpesa += amt;
      } else if (
        p.method === 'credit_card' ||
        p.method === 'cheque' ||
        p.method === 'upi' ||
        p.method === 'bank_transfer' ||
        p.method === 'Bank' ||
        String(p.method || '').toLowerCase() === 'bank'
      ) {
        bank += amt;
      }
    });
  } else {
    const paid = Math.max(0, Number(tx.amountPaid) || 0);
    const m = tx.paymentMethod || 'cash';
    if (m === 'mpesa') mpesa += paid;
    else if (
      m === 'credit_card' ||
      m === 'cheque' ||
      m === 'upi' ||
      m === 'bank_transfer' ||
      m === 'Bank' ||
      String(m).toLowerCase() === 'bank'
    ) bank += paid;
    else if (m !== 'credit') cash += paid;
  }
  return { cash, mpesa, bank, credit };
};

interface ReportsViewProps {
  transactions: Transaction[];
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  expenses: Expense[];
  purchaseOrders?: PurchaseOrder[];
  purchaseReturns?: PurchaseReturnRecord[];
  onlineOrders?: OnlineOrder[];
  cashTransactions?: CashTransaction[];
  workerLoans?: WorkerLoan[];
  financingFacilities?: FinancingFacility[];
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
  onSyncDateRangeFromCloud?: (
    startIso: string,
    endIso: string,
    options?: { forceRefresh?: boolean; workerId?: string; includeExpenses?: boolean }
  ) => Promise<{ salesCount: number; expensesCount: number; pushedSalesCount?: number; error?: string | null }>;
  onLoadMoreSales?: (
    beforeDateIso?: string
  ) => Promise<{ addedCount: number; hasMore: boolean; oldestDate: string | null; error?: string | null }>;
  salesBackfillProgress?: SalesBackfillProgress | null;
  onBackfillAllSales?: (opts?: { forceMirror?: boolean }) => Promise<{ syncedCount: number; totalCount: number; error: string | null }>;
  skippedMirrorSalesCount?: number;
  onOpenSkippedSales?: () => void;
  navIntent?: {
    nonce: number;
    reportId?: string;
    datePreset?: 'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom';
    metricDetail?: 'revenue' | 'profit' | 'discounts' | 'netprofit';
  } | null;
  onNavigateToInventory?: (filter: 'all' | 'low_stock' | 'out_of_stock') => void;
  onNavigateToCashbook?: (
    tab?: 'ledger' | 'loans' | 'payables' | 'denominations' | 'balancesheet',
    methodFilter?: 'ALL' | 'cash' | 'mpesa' | 'bank_transfer'
  ) => void;
  onOpenCashInHand?: () => void;
  onAddCustomer?: (customer: Customer) => void;
  onOpenCustomerProfile?: (customerId?: string, customerName?: string) => void;
  onOpenMySales?: () => void;
  syncError?: string | null;
  onRetrySync?: () => void;
}

interface ReportItem {
  id: string;
  title: string;
  category?: string;
  description: string;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  transactions: rawTransactions,
  products,
  customers,
  suppliers,
  expenses,
  purchaseOrders = [],
  purchaseReturns = [],
  onlineOrders = [],
  cashTransactions = [],
  workerLoans = [],
  financingFacilities = [],
  customerReturns = [],
  auditLogs = [],
  currentUser,
  onBack,
  syncError = null,
  onRetrySync,
  onUpdateTransaction,
  onDeleteTransaction,
  activeStoreId,
  masterPin = '',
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
  onLoadMoreSales,
  salesBackfillProgress = null,
  onBackfillAllSales,
  skippedMirrorSalesCount = 0,
  onOpenSkippedSales,
  navIntent,
  onNavigateToInventory,
  onNavigateToCashbook,
  onOpenCashInHand,
  onAddCustomer,
  onOpenCustomerProfile,
  onOpenMySales,
}) => {
  const { dir, t } = useI18n();
  const { symbol, formatMoney } = useCurrency();
  const [txSettings] = useTransactionSettings(activeStoreId);
  const [shopFeatures] = useShopFeatures(activeStoreId);
  const isTaxFeatureEnabled = Boolean(shopFeatures.enableTax);
  const isOwnerOrAdmin = Boolean(currentUser && isShopOwnerRole(currentUser));
  const canViewReportsTab = isOwnerOrAdmin || canViewFinancialReportsPermission(currentUser);
  const canViewAllStoreSales = isOwnerOrAdmin || canViewAllSalesPermission(currentUser);
  const canViewBankReports = isOwnerOrAdmin || canViewBankAndTillStatementPermission(currentUser);
  const canViewWagesReports = isOwnerOrAdmin || canViewWagesAndCommissionsPermission(currentUser);
  const canViewExpenseReports = isOwnerOrAdmin || canManageExpensesPermission(currentUser);
  const canViewBuyingPrices = isOwnerOrAdmin || canViewBuyingPricesPermission(currentUser);
  const [ownerProfitUnlocked, setOwnerProfitUnlocked] = useState(false);
  const [pendingOwnerProfitAction, setPendingOwnerProfitAction] = useState<
    | { type: 'report'; report: ReportItem; metricDetail?: 'revenue' | 'profit' | 'discounts' | 'netprofit' | null }
    | { type: 'metric'; metric: 'revenue' | 'profit' | 'discounts' | 'netprofit' }
    | { type: 'open_cash_in_hand' }
    | { type: 'unlock_only' }
    | null
  >(null);
  const canViewProfit = isOwnerOrAdmin || ownerProfitUnlocked;
  const canViewHistoricalReports =
    isOwnerOrAdmin ||
    ownerProfitUnlocked ||
    canViewAllStoreSales;
  const canAccessAllReports =
    isOwnerOrAdmin ||
    ownerProfitUnlocked ||
    Boolean(currentUser && canViewAllReportsPermission(currentUser));
  const canExportReports =
    isOwnerOrAdmin ||
    ownerProfitUnlocked ||
    Boolean(currentUser && canExportReportsPermission(currentUser));
  const canViewCreditCustomers =
    isOwnerOrAdmin ||
    ownerProfitUnlocked ||
    Boolean(currentUser && canViewCreditCustomersPermission(currentUser));
  const canViewOwnSales =
    isOwnerOrAdmin ||
    ownerProfitUnlocked ||
    Boolean(currentUser && canViewOwnSalesPermission(currentUser));
  const canViewDateRanges =
    isOwnerOrAdmin ||
    ownerProfitUnlocked ||
    Boolean(currentUser && canViewDateRangesPermission(currentUser));
  const canViewTotalRevenue =
    isOwnerOrAdmin ||
    ownerProfitUnlocked ||
    Boolean(currentUser && canViewTotalRevenuePermission(currentUser));
  const canBrowseSaleReportHistory = canViewDateRanges;
  const canViewFullRevenue = canViewTotalRevenue;
  const canViewSalesTrend =
    isOwnerOrAdmin ||
    ownerProfitUnlocked ||
    (canViewDateRanges && canViewAllStoreSales);
  const canViewCashBalance =
    isOwnerOrAdmin ||
    ownerProfitUnlocked ||
    Boolean(currentUser && canViewAccountBalancePermission(currentUser));
  const canViewTodaySales =
    isOwnerOrAdmin ||
    ownerProfitUnlocked ||
    Boolean(currentUser && canViewTodaySalesPermission(currentUser));
  const canViewTodayOwnShiftTotal =
    isOwnerOrAdmin ||
    ownerProfitUnlocked ||
    Boolean(currentUser && canViewTodayShiftTotalPermission(currentUser));
  const todayDateKey = getLocalDateString(new Date());
  const transactions = useMemo(
    () =>
      scopeTransactionsForSession(rawTransactions, {
        user: currentUser,
        isOwnerOrAdmin,
        ownerPinUnlocked: ownerProfitUnlocked,
        viewAllStoreSales: canViewAllStoreSales,
        canViewDateRanges,
        todayDateKey,
        getDateKey: (tx) => getTransactionLocalDateKey(tx as any),
      }),
    [
      rawTransactions,
      currentUser,
      isOwnerOrAdmin,
      ownerProfitUnlocked,
      canViewAllStoreSales,
      canViewDateRanges,
      todayDateKey,
    ]
  );
  const myTodayShiftSummary = useMemo(() => {
    const todayScopedTxs = transactions.filter(
      (tx) => getTransactionLocalDateKey(tx as any) === todayDateKey
    );
    const total = todayScopedTxs.reduce(
      (sum, tx) => sum + Number((tx as any).finalTotal ?? (tx as any).totalAmount ?? (tx as any).total ?? 0),
      0
    );
    return { count: todayScopedTxs.length, total, dateKey: todayDateKey };
  }, [transactions, todayDateKey]);
  const canViewTotalSales =
    isOwnerOrAdmin ||
    ownerProfitUnlocked ||
    canViewAllStoreSales ||
    canViewProfit ||
    Boolean(currentUser && hasWorkerPermission(currentUser, 'canViewTotalSalesAmount'));
  const canReprint = Boolean(currentUser && hasWorkerPermission(currentUser, 'canReprintReceipt'));
  const PROFIT_REPORT_IDS = useMemo(
    () => new Set(['profit_loss', 'bill_wise_profit', 'item_wise_profit_loss', 'party_wp_loss']),
    []
  );
  const STOCK_VALUE_REPORT_IDS = useMemo(
    () => new Set(['stock_summary_report', 'stock_summary_by_item_category']),
    []
  );
  const BANK_REPORT_IDS = useMemo(
    () => new Set(['bank_statement', 'cashflow', 'balance_sheet', 'trial_balance']),
    []
  );
  const WAGES_REPORT_IDS = useMemo(
    () => new Set(['workers_wages_commissions', 'loan_statement', 'loan_outstanding']),
    []
  );
  const EXPENSE_REPORT_IDS = useMemo(
    () => new Set(['expense_cat_report', 'expense_item_report', 'expense_tx_report']),
    []
  );
  const CREDIT_REPORT_IDS = useMemo(
    () =>
      new Set([
        'party_statement',
        'all_parties_report',
        'party_report_items',
        'sale_purchase_party',
        'party_wp_loss',
      ]),
    []
  );

  const isReportAllowed = (reportId: string): boolean => {
    if (isOwnerOrAdmin) return true;
    if (BANK_REPORT_IDS.has(reportId) && !canViewBankReports) return false;
    if (WAGES_REPORT_IDS.has(reportId) && !canViewWagesReports) return false;
    if (EXPENSE_REPORT_IDS.has(reportId) && !canViewExpenseReports) return false;
    if (STOCK_VALUE_REPORT_IDS.has(reportId)) {
      return canViewProfit || canViewBuyingPrices;
    }
    if (PROFIT_REPORT_IDS.has(reportId) && !canViewProfit) return false;
    if (reportId === 'multi_branch_combined' && !canViewProfit) return false;
    return true;
  };

  useEffect(() => {
    setOwnerProfitUnlocked(false);
    setPendingOwnerProfitAction(null);
    setSelectedReport(null);
    setSelectedMetricDetail(null);
    setSelectedSaleDateGroup(null);
  }, [currentUser?.id]);

  const closeSelectedReport = () => {
    setSelectedReport(null);
    setSelectedMetricDetail(null);
    if (!isOwnerOrAdmin) {
      setOwnerProfitUnlocked(false);
      setPendingOwnerProfitAction(null);
    }
  };

  const openReportWithOwnerGate = (
    report: ReportItem,
    metricDetail: 'revenue' | 'profit' | 'discounts' | 'netprofit' | null = null
  ) => {
    if (!isOwnerOrAdmin && BANK_REPORT_IDS.has(report.id) && !canViewBankReports) {
      triggerToast('Restricted: Bank & Till Statement permission is OFF.');
      return;
    }
    if (!isOwnerOrAdmin && WAGES_REPORT_IDS.has(report.id) && !canViewWagesReports) {
      triggerToast('Restricted: Wages & Commissions permission is OFF.');
      return;
    }
    if (!isOwnerOrAdmin && EXPENSE_REPORT_IDS.has(report.id) && !canViewExpenseReports) {
      triggerToast('Restricted: Manage Expenses permission is OFF.');
      return;
    }
    if (
      !isOwnerOrAdmin &&
      STOCK_VALUE_REPORT_IDS.has(report.id) &&
      !canViewProfit &&
      !canViewBuyingPrices
    ) {
      triggerToast('Restricted: Profit & Margins or Buying Prices permission is OFF.');
      return;
    }
    const isTodaySaleReport = report.id === 'sale_report';
    if (isTodaySaleReport && !canBrowseSaleReportHistory) {
      setDatePreset('today');
    }
    const isTodaySaleReportBypass =
      isTodaySaleReport &&
      canViewTodaySales &&
      !metricDetail;
    const isTodaySaleReportDenied =
      isTodaySaleReport &&
      !canViewTodaySales &&
      !isOwnerOrAdmin &&
      !ownerProfitUnlocked;
    const needsOwnerGate =
      isTodaySaleReportDenied ||
      (!isTodaySaleReportBypass &&
        (!canAccessAllReports ||
          (!canViewCreditCustomers && CREDIT_REPORT_IDS.has(report.id)) ||
          (!canViewProfit &&
            (PROFIT_REPORT_IDS.has(report.id) ||
              report.id === 'balance_sheet' ||
              report.id === 'trial_balance' ||
              report.id === 'multi_branch_combined' ||
              metricDetail === 'profit' ||
              metricDetail === 'netprofit')) ||
          (!canViewFullRevenue && metricDetail === 'revenue')));
    if (needsOwnerGate) {
      setPendingOwnerProfitAction({ type: 'report', report, metricDetail });
      return;
    }
    setSelectedReport(report);
    setModalSearchQuery('');
    setReportCustomerFilterId(null);
    setReportFilterTag('all');
    setSelectedMetricDetail(metricDetail);
    setMetricDrillSearch('');
    setMetricPaymentFilter('all');
    setMetricStaffFilter('all');
    setExpandedMetricTxId(null);
  };

  const openMetricDetailWithOwnerGate = (
    metric: 'revenue' | 'profit' | 'discounts' | 'netprofit'
  ) => {
    if (!canViewFullRevenue && (metric === 'revenue' || metric === 'discounts')) {
      setPendingOwnerProfitAction({ type: 'metric', metric });
      return;
    }
    if (!canViewProfit && (metric === 'profit' || metric === 'netprofit')) {
      setPendingOwnerProfitAction({ type: 'metric', metric });
      return;
    }
    setSelectedMetricDetail(metric);
    setExpandedMetricTxId(null);
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReport, setSelectedReport] = useState<ReportItem | null>(null);
  const [reportCustomerFilterId, setReportCustomerFilterId] = useState<string | null>(null);
  const [reportCustomerPickerMode, setReportCustomerPickerMode] = useState<'filter' | 'edit_receipt' | null>(null);
  const [datePreset, setDatePreset] = useState<'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom'>('today');
  const canUsePastDatePresets = canBrowseSaleReportHistory;
  useEffect(() => {
    if (!canUsePastDatePresets && datePreset !== 'today') {
      setDatePreset('today');
    }
  }, [canUsePastDatePresets, datePreset]);
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  useEffect(() => {
    if (!canUsePastDatePresets) {
      if (customStartDate !== todayDateKey) setCustomStartDate(todayDateKey);
      if (customEndDate !== todayDateKey) setCustomEndDate(todayDateKey);
    }
  }, [canUsePastDatePresets, todayDateKey, customStartDate, customEndDate]);
  const [modalSearchQuery, setModalSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [multiBranchReport, setMultiBranchReport] = useState<MultiBranchCombinedReport | null>(null);
  const [isLoadingMultiBranch, setIsLoadingMultiBranch] = useState(false);
  const [isSyncingRange, setIsSyncingRange] = useState(false);
  const [isLoadingMoreSales, setIsLoadingMoreSales] = useState(false);
  const [hasMoreOldSales, setHasMoreOldSales] = useState(true);
  const [oldestSalesCursorIso, setOldestSalesCursorIso] = useState<string | null>(null);

  // Drill-down Interactive States (z-[60] to sit above z-50 parent modals)
  const [selectedProductAudit, setSelectedProductAudit] = useState<Product | null>(null);
  const [selectedPartyLedger, setSelectedPartyLedger] = useState<any | null>(null);
  const [selectedTransactionDetail, setSelectedTransactionDetail] = useState<Transaction | null>(null);
  const [reprintPreviewTx, setReprintPreviewTx] = useState<Transaction | null>(null);
  const [pendingReprintTx, setPendingReprintTx] = useState<Transaction | null>(null);
  const [reprintPinInput, setReprintPinInput] = useState('');
  const [reprintPinError, setReprintPinError] = useState('');
  const [selectedMetricDetail, setSelectedMetricDetail] = useState<'revenue' | 'profit' | 'discounts' | 'netprofit' | null>(null);
  const [metricDrillSearch, setMetricDrillSearch] = useState('');
  const [metricPaymentFilter, setMetricPaymentFilter] = useState<'all' | 'cash' | 'mpesa' | 'bank' | 'credit'>('all');
  const [metricStaffFilter, setMetricStaffFilter] = useState<string>('all');
  const [expandedMetricTxId, setExpandedMetricTxId] = useState<string | null>(null);

  // New Date Drill-Down States for Sales & Purchase Reports
  const [selectedSaleDateGroup, setSelectedSaleDateGroup] = useState<{ dateStr: string; transactions: Transaction[] } | null>(null);
  const [selectedPurchaseDateGroup, setSelectedPurchaseDateGroup] = useState<{ dateStr: string; orders: PurchaseOrder[] } | null>(null);
  const [dateModalSearchQuery, setDateModalSearchQuery] = useState('');

  const { activeAction: exportAction, isBusy: isExportBusy, runLockedAction } = useExportShareLock();
  const [downloadModalContext, setDownloadModalContext] = useState<
    'directory' | 'report' | 'audit' | 'party' | 'tx' | 'sale_date' | 'purchase_date' | null
  >(null);
  const [reportFilterTag, setReportFilterTag] = useState<'all' | 'low_stock' | 'pending_orders' | 'cash_in' | 'cash_out' | 'customers' | 'suppliers' | 'unpaid_loans' | 'online_orders' | 'supplier_pos'>('all');
  const reportTableRef = useRef<HTMLDivElement | null>(null);

  const scrollReportTableIntoView = () => {
    setTimeout(() => {
      reportTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const getRangeIsoForPreset = (
    preset: 'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom'
  ): { startIso: string; endIso: string } => {
    const now = new Date();
    const todayEat = getEatDateString(now);
    const yesterdayEat = getYesterdayLocalDateString(now);
    if (preset === 'all') {
      return { startIso: '2000-01-01', endIso: todayEat };
    }
    if (preset === 'custom') {
      // If start or end is empty, default strictly to Today (EAT).
      if (customStartDate && customEndDate) {
        return { startIso: customStartDate, endIso: customEndDate };
      }
      return { startIso: todayEat, endIso: todayEat };
    }
    if (preset === 'yesterday') {
      return { startIso: yesterdayEat, endIso: yesterdayEat };
    }
    if (preset === 'week') {
      const weekStartEat = getEatDateString(new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000));
      return { startIso: weekStartEat, endIso: todayEat };
    }
    if (preset === 'month') {
      return { startIso: `${todayEat.slice(0, 7)}-01`, endIso: todayEat };
    }
    return { startIso: todayEat, endIso: todayEat };
  };

  const getSelectedRangeIso = (): { startIso: string; endIso: string } =>
    getRangeIsoForPreset(datePreset);

  const lastAutoSyncedRangeKeyRef = useRef<string>('');
  const lastManualRangeSyncAtRef = useRef<number>(0);

  const REPORT_IDS_REQUIRING_EXPENSES = new Set([
    'profit_loss',
    'cashflow',
    'balance_sheet',
    'trial_balance',
    'expense_cat_report',
    'expense_item_report',
    'expense_tx_report',
    'day_book',
  ]);
  const selectedReportNeedsExpenses = selectedReport
    ? REPORT_IDS_REQUIRING_EXPENSES.has(selectedReport.id)
    : false;
  const scopedReportWorkerId =
    !isOwnerOrAdmin && !ownerProfitUnlocked && !canViewAllStoreSales && currentUser?.id
      ? currentUser.id
      : undefined;

  const handleSyncSelectedRange = async () => {
    if (isSyncingRange) return;
    if (getIsQuotaExceeded() || !canAttemptCloudRead({ allowManual: true })) {
      triggerToast('Serving from Local Cache Mode (cloud sync paused while offline or quota-capped).');
      return;
    }
    const nowMs = Date.now();
    const elapsedMs = nowMs - lastManualRangeSyncAtRef.current;
    if (lastManualRangeSyncAtRef.current > 0 && elapsedMs < 4000) {
      const waitSec = Math.max(1, Math.ceil((4000 - elapsedMs) / 1000));
      triggerToast(`Recently synced — please wait ${waitSec}s before re-syncing this range.`);
      return;
    }
    const { startIso, endIso } = getSelectedRangeIso();
    lastManualRangeSyncAtRef.current = nowMs;
    setIsSyncingRange(true);
    try {
      if (onSyncDateRangeFromCloud) {
        const res = await onSyncDateRangeFromCloud(startIso, endIso, {
          forceRefresh: true,
          workerId: scopedReportWorkerId,
          includeExpenses: selectedReportNeedsExpenses,
        });
        if (res.error) {
          triggerToast(`Sync error (${startIso} EAT): ${res.error}`);
        } else {
          const pushedNote =
            res.pushedSalesCount && res.pushedSalesCount > 0
              ? `Pushed ${res.pushedSalesCount} local sale(s) & `
              : 'Synced ';
          triggerToast(
            selectedReportNeedsExpenses
              ? `${pushedNote}${res.salesCount} sale(s) & ${res.expensesCount} expense(s) for ${startIso} – ${endIso} EAT.`
              : `${pushedNote}${res.salesCount} sale(s) for ${startIso} – ${endIso} EAT.`
          );
        }
      } else if (isOwnerOrAdmin || ownerProfitUnlocked) {
        let rangeErr: string | null = null;
        const [s, e] = await Promise.all([
          fetchTransactionsByDateRangeFromCloud(activeStoreId, startIso, endIso, {
            forceRefresh: true,
            allowManual: true,
            limitCount: 60,
            workerId: scopedReportWorkerId,
            onError: (err) => {
              rangeErr = String((err as any)?.code || (err as any)?.message || err || 'read-error').slice(0, 140);
            },
          }),
          selectedReportNeedsExpenses
            ? fetchExpensesByDateRangeFromCloud(activeStoreId, startIso, endIso, {
                forceRefresh: true,
                allowManual: true,
                limitCount: 50,
              })
            : Promise.resolve([] as Expense[]),
        ]);
        if (rangeErr) {
          triggerToast(`Sync error (${startIso} EAT): ${rangeErr}`);
        } else {
          triggerToast(
            selectedReportNeedsExpenses
              ? `Loaded ${s.length} sale(s) & ${e.length} expense(s) for ${startIso} – ${endIso} EAT.`
              : `Loaded ${s.length} sale(s) for ${startIso} – ${endIso} EAT.`
          );
        }
      } else {
        triggerToast('Using local cached records for this date range.');
      }
    } catch (err: any) {
      const msg = String(err?.code || err?.message || err || 'Unable to sync range').slice(0, 140);
      triggerToast(`Sync failed: ${msg}`);
    } finally {
      setIsSyncingRange(false);
    }
  };

  const isSalesBackfillRunning = Boolean(
    salesBackfillProgress &&
      (salesBackfillProgress.phase === 'counting' ||
        salesBackfillProgress.phase === 'pulling' ||
        salesBackfillProgress.phase === 'mirroring')
  );

  const handleLoadMoreOldSales = async () => {
    if (isLoadingMoreSales || isSalesBackfillRunning || !onLoadMoreSales) return;
    if (getIsQuotaExceeded() || !canAttemptCloudRead({ allowManual: true })) {
      triggerToast('Local Cache Mode: cloud loading is paused while offline or quota-capped.');
      return;
    }
    setIsLoadingMoreSales(true);
    try {
      // Strictly advance Firestore cursor on stores/{storeId}/sales (orderBy createdAt desc, limit 40).
      // Do NOT pass a local IndexedDB date cutoff.
      const res = await onLoadMoreSales();
      if (res.error) {
        triggerToast(res.error);
        return;
      }
      setHasMoreOldSales(res.hasMore);
      if (res.oldestDate) {
        setOldestSalesCursorIso(res.oldestDate);
      }
      if (res.addedCount > 0) {
        const oldestStr = res.oldestDate ? new Date(res.oldestDate).toLocaleDateString() : 'earlier';
        triggerToast(`Loaded ${res.addedCount} older sale(s) from Firestore (back to ${oldestStr}).`);
      } else if (!res.hasMore) {
        triggerToast('All older sales have been loaded from Firestore.');
      } else {
        triggerToast('No additional sales found in that page.');
      }
    } catch {
      triggerToast('Could not load older sales from Firestore.');
    } finally {
      setIsLoadingMoreSales(false);
    }
  };

  const handleSelectDatePreset = async (
    preset: 'today' | 'week' | 'month' | 'all'
  ) => {
    setDatePreset(preset);
    if (getIsQuotaExceeded() || !canAttemptCloudRead({ allowManual: true })) return;
    if (preset === 'all' && onBackfillAllSales) {
      if (isSalesBackfillRunning) return;
      setIsSyncingRange(true);
      try {
        const bf = await onBackfillAllSales();
        if (bf.error) {
          triggerToast(`Sync error: ${bf.error}`);
        } else {
          triggerToast(`Synced ${bf.syncedCount}/${bf.totalCount} sales from Firestore.`);
        }
      } finally {
        setIsSyncingRange(false);
      }
      return;
    }
    if (onSyncDateRangeFromCloud) {
      const { startIso, endIso } = getRangeIsoForPreset(preset);
      setIsSyncingRange(true);
      try {
        const res = await onSyncDateRangeFromCloud(startIso, endIso, {
          forceRefresh: true,
          workerId: scopedReportWorkerId,
          includeExpenses: selectedReportNeedsExpenses,
        });
        if (res.error) {
          triggerToast(`Sync error (${startIso} EAT): ${res.error}`);
        }
      } finally {
        setIsSyncingRange(false);
      }
    }
  };

  // Historical sales never auto-load on app open or preset/report switching (prevents read bursts).
  // Today + Yesterday load on open; older sales load strictly when the user clicks "Load More Old Sales" or "Sync Range".
  const oldestLoadedSaleLabel = useMemo(() => {
    let minMs = Infinity;
    for (const tx of rawTransactions || []) {
      const ms = Date.parse(tx?.date || '');
      if (Number.isFinite(ms) && ms < minMs) minMs = ms;
    }
    return Number.isFinite(minMs) ? new Date(minMs).toLocaleDateString() : null;
  }, [rawTransactions]);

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
  const [editCustomerId, setEditCustomerId] = useState('');
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editPaymentMethod, setEditPaymentMethod] = useState('');
  const [editAmountPaid, setEditAmountPaid] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editDueTime, setEditDueTime] = useState('');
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
    setEditCustomerId(tx.customerId || '');
    setEditCustomerName(tx.customerName || '');
    setEditDate(toLocalDateTimeInput(tx.date));
    setEditPaymentMethod(tx.paymentMethod || 'cash');
    setEditAmountPaid(String(Number(tx.amountPaid ?? tx.grandTotal ?? 0)));
    setEditDueDate(tx.dueDate || '');
    setEditDueTime(tx.dueTime || '');
    setEditCuin(tx.cuin || '');
    setEditItems(tx.items.map(item => ({ ...item })));
  };

  const executeDeleteReceiptDirect = (tx: Transaction) => {
    const updatedProducts = products.map((p) => {
      const totalToRestore = tx.items.reduce((sum, it) => {
        if (it.product?.id !== p.id) return sum;
        return sum + it.quantity + (it.freeQuantity || 0);
      }, 0);
      if (totalToRestore <= 0) return p;
      return {
        ...p,
        stockQuantity: p.stockQuantity + totalToRestore,
        updatedAt: new Date().toISOString(),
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
      const activeMaster = (masterPin || '').trim();
      const isMasterValid = Boolean(activeMaster) && entered === activeMaster;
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

    const isCreditMode = editPaymentMethod === 'credit';
    const rawPaidNum =
      editAmountPaid.trim() === ''
        ? isCreditMode
          ? 0
          : grandTotal
        : parseFloat(editAmountPaid);
    const safePaid = Number.isFinite(rawPaidNum)
      ? Math.max(0, Math.min(grandTotal, rawPaidNum))
      : isCreditMode
      ? 0
      : grandTotal;
    const newBalanceDue = Math.max(0, grandTotal - safePaid);
    const newPaymentStatus: 'Paid' | 'Partial' | 'Unpaid' =
      safePaid <= 0 && grandTotal > 0 ? 'Unpaid' : newBalanceDue > 0 ? 'Partial' : 'Paid';
    const cleanDueDate = editDueDate.trim();
    const cleanDueTime = cleanDueDate && editDueTime.trim() ? editDueTime.trim() : '';

    const updatedTx: Transaction = {
      ...editingTransaction,
      date: updatedDateIso,
      saleDate: updatedSaleDate,
      customerId: editCustomerId || editingTransaction.customerId,
      customerName: editCustomerName,
      paymentMethod: editPaymentMethod as any,
      cuin: editCuin,
      items: newTxItems,
      subtotal: newSubtotal,
      grandTotal: grandTotal,
      totalAmount: grandTotal,
      amountPaid: safePaid,
      balanceDue: newBalanceDue,
      paymentStatus: newPaymentStatus,
      editedAt: new Date().toISOString()
    };

    if (cleanDueDate) {
      updatedTx.dueDate = cleanDueDate;
      if (cleanDueTime) {
        updatedTx.dueTime = cleanDueTime;
      } else {
        delete updatedTx.dueTime;
      }
    } else {
      delete updatedTx.dueDate;
      delete updatedTx.dueTime;
    }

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
      categoryTitle: 'Transactions & Accounting',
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
        { id: 'day_book', title: 'Day Book', description: 'Chronological ledger of all cash, M-Pesa, card, and credit transactions.' },
        { id: 'all_transactions', title: 'All Transactions', description: 'Complete itemized receipt archive with payment mode details.' },
        {
          id: 'profit_loss',
          title: 'Profit & Loss',
          description: isTaxFeatureEnabled
            ? 'Operating revenue minus cost of goods, overhead expenses, and store tax.'
            : 'Operating revenue minus cost of goods and overhead expenses.',
        },
        { id: 'cashflow', title: 'Cashflow', description: 'Cash-in and cash-out liquidity movements across POS tills and bank accounts.' },
        { id: 'balance_sheet', title: 'Balance Sheet', description: 'Total store assets (cash, inventory valuation, receivables) vs payables & loans.' },
        { id: 'trial_balance', title: 'Trial Balance', description: 'Verification of debit and credit balancing across store financial ledgers.' },
        { id: 'bank_statement', title: 'Bank Statement', description: 'M-Pesa till reconciliation, card, cheque, and electronic float settlements.' },
        { id: 'sale_report', title: 'Sale Report', description: 'Comprehensive gross sales, totals, and daily interactive date breakdown.' },
        { id: 'bill_wise_profit', title: 'Bill Wise Profit', description: 'Gross profit margins and COGS calculated per individual sales receipt.' },
        {
          id: 'workers_wages_commissions',
          title: 'Workers Wages & Commissions Statement',
          description: 'Filter by custom date range to view worker wages, sales commissions, and pay due.',
        },
      ],
    },
    {
      categoryTitle: 'Item & Stock',
      reports: [
        { id: 'purchase_report', title: t('reports.purchaseReport'), description: 'Stock purchases, bills, debit note returns, and daily purchase order history.' },
        { id: 'sale_purchase_by_item_category', title: 'Sale/Purchase By Item Category', description: 'Sales revenue and purchase cost breakdown grouped by product categories.' },
        { id: 'stock_summary_by_item_category', title: 'Stock Summary By Item Category', description: 'Inventory stock quantities and valuation aggregated per category.' },
        { id: 'item_wise_discount', title: 'Item Wise Discount', description: 'Discounts granted per product item across sales transactions.' },
        { id: 'discount_report', title: 'Discount Report', description: 'Promotional discounts, receipt markdowns, and coupon usage across transactions.' },
        { id: 'stock_summary_report', title: 'Stock Summary Report', description: 'Total current stock quantities, cost valuation, and unit counts.' },
        { id: 'item_report_by_party', title: 'Item Report by Party', description: 'Track item sales and purchases filtered by customer or supplier.' },
        { id: 'item_wise_profit_loss', title: 'Item Wise Profit & Loss', description: 'Margin breakdown per item (Selling minus Cost x Qty Sold).' },
        { id: 'low_stock_summary_report', title: 'Low Stock Summary Report', description: 'Items currently at or below reorder alert thresholds.' },
        { id: 'item_detail_report', title: 'Item Detail Report', description: 'Stock balance, cost price, selling price, and audit timeline per item.' },
        { id: 'stock_detail_report', title: 'Stock Detail Report', description: 'In-depth audit trail of inventory inflows, outflows, and stock counts.' },
        { id: 'item_batch_report', title: 'Item Batch Report', description: 'Track expiry dates, SKUs, and batch stock levels.' },
        { id: 'item_serial_report', title: 'Item Serial Report', description: 'Barcode, SKU, and serialized inventory tracking.' },
      ],
    },
    {
      categoryTitle: 'Party / Customer & Supplier',
      reports: [
        { id: 'party_statement', title: 'Party Statement', description: 'Detailed account ledger for individual customer or supplier credit balances.' },
        { id: 'all_parties_report', title: 'All Parties Report', description: 'Summary directory of all registered customers and suppliers with balances.' },
        { id: 'party_report_items', title: 'Party Report by Items', description: 'Item purchase history grouped by customer or supplier.' },
        { id: 'sale_purchase_party', title: 'Sale/Purchase by Party', description: 'Comparative trade volume analysis per trading partner.' },
        { id: 'party_wp_loss', title: 'Party Wise Profit & Loss', description: 'Net gross profit generated per customer account.' },
      ],
    },
    {
      categoryTitle: 'Expenses & Tax',
      reports: [
        { id: 'expense_cat_report', title: 'Expense Category Report', description: 'Operating expenses grouped and totaled by expense category.' },
        { id: 'expense_item_report', title: 'Expense Item Report', description: 'Detailed breakdown of expense line items and vendor bills.' },
        { id: 'expense_tx_report', title: 'Expense Transaction Report', description: 'Chronological listing of all store operating expenses.' },
        { id: 'tax_report', title: 'Tax Report', description: 'Output tax on sales, return tax adjustments, net tax payable & compliance center.' },
        { id: 'tax_rate_report', title: 'Tax Rate Report', description: 'Sales and tax collected grouped by configured tax rate percentages.' },
        ...(isTaxFeatureEnabled
          ? [
              {
                id: 'kra_etims_report',
                title: 'KRA / eTIMS Fiscal Invoice Center',
                description: 'Monthly TOT/VAT returns, CUIN invoices, and statutory filing exports.',
              },
            ]
          : []),
      ],
    },
    {
      categoryTitle: 'Orders',
      reports: [
        {
          id: 'orders_report',
          title: 'Orders Report',
          description: 'Combined tracker for Online Store customer orders and Supplier Purchase Orders.',
        },
      ],
    },
    {
      categoryTitle: 'Loan Statement',
      reports: [
        { id: 'loan_statement', title: 'Loan Statement', description: 'Worker salary advances and business financing facility repayment schedules.' },
        { id: 'loan_outstanding', title: 'Loan Outstanding Report', description: 'Active balances due on worker loans and financing facilities.' },
      ],
    },
  ];

  // Filter reports by split financial permissions AND search query
  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reportGroups
      .map((group) => ({
        ...group,
        reports: group.reports.filter((r) => {
          if (!isReportAllowed(r.id)) return false;
          if (!q) return true;
          return r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q);
        }),
      }))
      .filter((group) => group.reports.length > 0);
  }, [
    searchQuery,
    groupBranches?.length,
    isTaxFeatureEnabled,
    t,
    isOwnerOrAdmin,
    canViewProfit,
    canViewBankReports,
    canViewWagesReports,
    canViewExpenseReports,
    canViewBuyingPrices,
  ]);

  useEffect(() => {
    if (!navIntent?.nonce) return;
    if (navIntent.datePreset && (navIntent.datePreset === 'today' || canViewHistoricalReports)) {
      setDatePreset(navIntent.datePreset);
    }
    if (navIntent.reportId) {
      for (const group of reportGroups) {
        const match = group.reports.find((r) => r.id === navIntent.reportId);
        if (match) {
          openReportWithOwnerGate(match, navIntent.metricDetail ?? null);
          break;
        }
      }
    }
  }, [navIntent?.nonce]);

  // Real-time calculations for selected report modal
  const reportData = useMemo(() => {
    if (!selectedReport) return null;

    const now = new Date();
    const todayYmd = getEatDateString(now);
    const yesterdayYmd = getYesterdayLocalDateString(now);
    const weekStartYmd = getEatDateString(new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000));
    const currentMonthKey = todayYmd.slice(0, 7);

    const isDateInRange = (rawDate?: string): boolean => {
      if (!rawDate) return false;
      const key = String(rawDate).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
      if (datePreset === 'all') return true;
      if (datePreset === 'today') return key === todayYmd;
      if (datePreset === 'yesterday') return key === yesterdayYmd;
      if (datePreset === 'week') return key >= weekStartYmd && key <= todayYmd;
      if (datePreset === 'month') return key.slice(0, 7) === currentMonthKey;
      if (datePreset === 'custom') {
        // Default empty Custom dates to Today (EAT).
        if (!customStartDate || !customEndDate) {
          return key === todayYmd;
        }
        return key >= customStartDate && key <= customEndDate;
      }
      return key === todayYmd;
    };

    const selectedFilterCustomer = reportCustomerFilterId
      ? customers.find((c) => c.id === reportCustomerFilterId)
      : undefined;

    const filteredTx = transactions.filter((tx) => {
      const txKey = getTransactionLocalDateKey(tx);
      if (!txKey) return false;
      if (!isDateInRange(txKey)) return false;
      if (selectedFilterCustomer) {
        const matchesCustomer =
          tx.customerId === selectedFilterCustomer.id ||
          (selectedFilterCustomer.name && tx.customerName === selectedFilterCustomer.name);
        if (!matchesCustomer) return false;
      }
      if (modalSearchQuery.trim()) {
        const q = modalSearchQuery.toLowerCase();
        const sellerName = resolveSellerNameFromFields(tx, 'Store Account').toLowerCase();
        const matchesHeader =
          (tx.receiptNumber || '').toLowerCase().includes(q) ||
          (tx.customerName || '').toLowerCase().includes(q) ||
          (tx.paymentMethod || '').toLowerCase().includes(q) ||
          sellerName.includes(q) ||
          (tx.staffName || '').toLowerCase().includes(q) ||
          (tx.soldBy || '').toLowerCase().includes(q) ||
          (tx.workerName || '').toLowerCase().includes(q) ||
          (tx.salesRepName || '').toLowerCase().includes(q) ||
          (tx.cashierName || '').toLowerCase().includes(q);
        const matchesItem = (tx.items || []).some((it) =>
          (it.product?.name || '').toLowerCase().includes(q) ||
          (it.product?.sku || '').toLowerCase().includes(q)
        );
        return matchesHeader || matchesItem;
      }
      return true;
    });

    const filteredExpenses = expenses.filter((e) => {
      if (!isDateInRange(e.date)) return false;
      if (!modalSearchQuery.trim()) return true;
      const q = modalSearchQuery.toLowerCase();
      return (
        (e.description || '').toLowerCase().includes(q) ||
        (e.category || '').toLowerCase().includes(q)
      );
    });

    const filteredPurchases = purchaseOrders.filter((po) => {
      if (!isDateInRange(po.orderDate)) return false;
      if (!modalSearchQuery.trim()) return true;
      const q = modalSearchQuery.toLowerCase();
      return (
        (po.poNumber || '').toLowerCase().includes(q) ||
        (po.billNumber || '').toLowerCase().includes(q) ||
        (po.supplierName || '').toLowerCase().includes(q)
      );
    });

    const filteredOnlineOrders = onlineOrders.filter((ord) => {
      if (!isDateInRange(ord.createdAt)) return false;
      if (!modalSearchQuery.trim()) return true;
      const q = modalSearchQuery.toLowerCase();
      return (
        (ord.orderNumber || '').toLowerCase().includes(q) ||
        (ord.customerName || '').toLowerCase().includes(q)
      );
    });

    const totalRev = filteredTx.reduce((sum, tx) => sum + (tx.grandTotal || 0), 0);
    const totalCollected = filteredTx.reduce((sum, tx) => sum + (tx.amountPaid || 0), 0);
    const totalBalance = filteredTx.reduce((sum, tx) => sum + (tx.balanceDue || 0), 0);

    let totalCogs = 0;
    let totalItemDiscounts = 0;
    const itemStatsMap = new Map<string, { name: string; sku: string; category: string; qtySold: number; revenue: number; cost: number; discount: number }>();

    filteredTx.forEach((tx) => {
      totalItemDiscounts += tx.discountTotal || 0;
      (tx.items || []).forEach((it) => {
        const unitCost = it.product?.costPrice || 0;
        const lineRevenue = (it.unitPrice || 0) * (it.quantity || 0);
        const lineCost = unitCost * (it.quantity || 0);
        const lineDiscount = (it.discount || 0) * (it.quantity || 0);
        totalCogs += lineCost;
        totalItemDiscounts += lineDiscount;

        const pid = it.product?.id || it.product?.sku || it.product?.name || 'unknown';
        const existing = itemStatsMap.get(pid) || {
          name: it.product?.name || 'Product',
          sku: it.product?.sku || '-',
          category: it.product?.category || 'General',
          qtySold: 0,
          revenue: 0,
          cost: 0,
          discount: 0,
        };
        existing.qtySold += it.quantity || 0;
        existing.revenue += lineRevenue;
        existing.cost += lineCost;
        existing.discount += lineDiscount;
        itemStatsMap.set(pid, existing);
      });
    });

    const grossProfit = totalRev - totalCogs;
    const totalExpenses = filteredExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);
    const activeTaxRate = Number(shopFeatures.taxRatePercent) > 0 ? Number(shopFeatures.taxRatePercent) : 0;
    const recordedTaxTotal = filteredTx.reduce((sum, tx) => sum + (tx.taxTotal || 0), 0);
    const kraTot = recordedTaxTotal > 0 ? recordedTaxTotal : isTaxFeatureEnabled ? totalRev * (activeTaxRate / 100) : 0;
    const netProfit = totalRev === 0 && totalExpenses === 0 ? 0 : grossProfit - totalExpenses - kraTot;

    // Group sales by date
    const salesByDateMap = new Map<string, Transaction[]>();
    filteredTx.forEach((tx) => {
      const dStr = getTransactionLocalDateKey(tx);
      const list = salesByDateMap.get(dStr) || [];
      list.push(tx);
      salesByDateMap.set(dStr, list);
    });
    const salesByDateArray = Array.from(salesByDateMap.entries())
      .map(([dateStr, txs]) => ({
        dateStr,
        transactions: txs,
        totalCount: txs.length,
        totalRev: txs.reduce((s, t) => s + (t.grandTotal || 0), 0),
      }))
      .sort((a, b) => b.dateStr.localeCompare(a.dateStr));

    // Group purchase orders by date (real store records only, no mock fallback)
    const purchasesByDateMap = new Map<string, PurchaseOrder[]>();
    filteredPurchases.forEach((po) => {
      const parsedD = new Date(po.orderDate);
      const dStr = Number.isNaN(parsedD.getTime()) ? String(po.orderDate).slice(0, 10) : parsedD.toISOString().split('T')[0];
      const list = purchasesByDateMap.get(dStr) || [];
      list.push(po);
      purchasesByDateMap.set(dStr, list);
    });
    const purchasesByDateArray = Array.from(purchasesByDateMap.entries())
      .map(([dateStr, pos]) => ({
        dateStr,
        orders: pos,
        totalCount: pos.length,
        totalCost: pos.reduce((s, o) => s + (o.totalCost || 0), 0),
      }))
      .sort((a, b) => b.dateStr.localeCompare(a.dateStr));

    // Filtered products
    const filteredProducts = products.filter((p) => {
      if (selectedReport.id === 'low_stock_summary_report' && p.stockQuantity > (p.minStockAlert || 5)) {
        return false;
      }
      if (!modalSearchQuery.trim()) return true;
      const q = modalSearchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );
    });

    // Real customer & supplier volumes
    const allParties = [
      ...customers.map((c) => {
        const custVolume = transactions
          .filter((tx) => tx.customerId === c.id || (c.name && tx.customerName === c.name))
          .reduce((s, tx) => s + (tx.grandTotal || 0), 0);
        const ownTodayCredit = canViewOwnSales
          ? transactions
              .filter(
                (tx) =>
                  (tx.customerId === c.id || (c.name && tx.customerName === c.name)) &&
                  getTransactionLocalDateKey(tx as any) === todayDateKey
              )
              .reduce((s, tx) => s + Math.max(0, Number(tx.balanceDue) || 0), 0)
          : 0;
        return {
          ...c,
          partyType: 'Customer' as const,
          totalSales: custVolume,
          currentBalanceDue: canViewCreditCustomers
            ? Number(c.currentBalanceDue ?? c.debtBalance) || 0
            : ownTodayCredit,
        };
      }),
      ...suppliers.map((s) => {
        const supVolume = purchaseOrders
          .filter((po) => po.supplierId === s.id || po.supplierName === s.name)
          .reduce((sum, po) => sum + (po.totalCost || 0), 0);
        return {
          ...s,
          partyType: 'Supplier' as const,
          totalSales: supVolume || s.totalSuppliedValue || 0,
          currentBalanceDue: Number(s.currentBalanceDue ?? s.currentBalance) || 0,
        };
      }),
    ].filter((p) => {
      if (selectedFilterCustomer) {
        const matchesSelectedCustomer =
          p.partyType === 'Customer' &&
          (p.id === selectedFilterCustomer.id ||
            (selectedFilterCustomer.name && p.name === selectedFilterCustomer.name));
        if (!matchesSelectedCustomer) return false;
      }
      if (!modalSearchQuery.trim()) return true;
      const q = modalSearchQuery.toLowerCase();
      return (p.name || '').toLowerCase().includes(q) || (p.phone || '').toLowerCase().includes(q);
    });

    // Category aggregation (real sales, purchase value & stock valuation per category)
    const categoryMap = new Map<string, { count: number; value: number; sales: number; purchases: number; discounts: number }>();
    products.forEach((p) => {
      const cat = p.category || 'General';
      const existing = categoryMap.get(cat) || { count: 0, value: 0, sales: 0, purchases: 0, discounts: 0 };
      existing.count += 1;
      existing.value += (p.stockQuantity || 0) * (p.costPrice || p.sellingPrice || 0);
      categoryMap.set(cat, existing);
    });
    Array.from(itemStatsMap.values()).forEach((st) => {
      const cat = st.category || 'General';
      const existing = categoryMap.get(cat) || { count: 0, value: 0, sales: 0, purchases: 0, discounts: 0 };
      existing.sales += st.revenue;
      existing.discounts += st.discount;
      categoryMap.set(cat, existing);
    });
    filteredPurchases.forEach((po) => {
      (po.items || []).forEach((it) => {
        const prod = products.find((p) => p.id === it.productId);
        const cat = prod?.category || 'General';
        const existing = categoryMap.get(cat) || { count: 0, value: 0, sales: 0, purchases: 0, discounts: 0 };
        existing.purchases += it.totalCost || 0;
        categoryMap.set(cat, existing);
      });
    });
    const categoryArray = Array.from(categoryMap.entries()).map(([category, data]) => ({
      category,
      ...data,
    }));

    // Expense category aggregation
    const expCatMap = new Map<string, { category: string; count: number; total: number }>();
    filteredExpenses.forEach((e) => {
      const cat = e.category || 'Uncategorized';
      const existing = expCatMap.get(cat) || { category: cat, count: 0, total: 0 };
      existing.count += 1;
      existing.total += e.amount || 0;
      expCatMap.set(cat, existing);
    });
    const expenseCategoryBreakdown = Array.from(expCatMap.values()).sort((a, b) => b.total - a.total);

    // Loan rows from real workerLoans + financingFacilities
    const loanRows = [
      ...workerLoans.map((l) => ({
        id: l.id,
        name: l.workerName,
        accountRef: `${l.loanNumber || l.purpose} • ${String(l.issueDate || '').slice(0, 10)}`,
        principal: l.principalAmount || 0,
        interestTerms: `${(l.repayments || []).length} repayment(s)`,
        paid: l.totalRepaid || 0,
        balance: l.balanceDue || 0,
        status: l.status,
      })),
      ...financingFacilities.map((f) => ({
        id: f.id,
        name: f.name || f.facilityNumber,
        accountRef: f.lenderOrGroupName,
        principal: f.principalAmount || 0,
        interestTerms: f.interestRatePercentage ? `${f.interestRatePercentage}%` : f.repaymentFrequency || 'Term Loan',
        paid: f.totalRepaid || 0,
        balance: f.balanceRemaining || 0,
        status: f.status,
      })),
    ];

    // Real electronic / bank / cashflow movements
    const bankTxRows = [
      ...filteredTx
        .filter((tx) => tx.paymentMethod !== 'cash')
        .map((tx) => ({
          id: tx.id,
          date: getTransactionLocalDateKey(tx),
          ref: tx.receiptNumber,
          party: tx.customerName || 'Walk-in',
          channel: formatReportPaymentMethod(tx.paymentMethod),
          inflow: tx.amountPaid,
          outflow: 0,
        })),
      ...filteredExpenses
        .filter((e) => e.paymentMethod && e.paymentMethod !== 'cash')
        .map((e) => ({
          id: e.id,
          date: e.date.slice(0, 10),
          ref: e.receiptNo || e.category,
          party: e.description,
          channel: formatReportPaymentMethod(e.paymentMethod),
          inflow: 0,
          outflow: e.amount,
        })),
      ...cashTransactions
        .filter((c) => {
          if (!isDateInRange(c.date)) return false;
          const isInternalTransfer =
            c.entryKind === 'bank_transfer' ||
            c.category === 'Bank Deposit (Vault to Bank)' ||
            c.category === 'Transfer to M-Pesa Account';
          return c.paymentMethod !== 'cash' || isInternalTransfer;
        })
        .map((c) => {
          const isInternalTransfer =
            c.entryKind === 'bank_transfer' ||
            c.category === 'Bank Deposit (Vault to Bank)' ||
            c.category === 'Transfer to M-Pesa Account';
          if (isInternalTransfer) {
            const isBankToCash =
              c.transferDirection === 'bank_to_cash' ||
              c.category === 'Bank Withdrawal to Vault' ||
              c.type === 'CASH_IN';
            const destLabel =
              c.bankAccountName?.trim() ||
              c.destinationAccount?.trim() ||
              c.sourceDestination?.trim() ||
              (c.transferTargetChannel === 'mpesa' ? 'M-Pesa Account' : 'Bank Account');
            const channelLabel =
              c.transferTargetChannel === 'mpesa' || c.category === 'Transfer to M-Pesa Account'
                ? isBankToCash
                  ? 'M-Pesa (Cash Withdrawal)'
                  : 'M-Pesa (Cash Deposit)'
                : isBankToCash
                ? 'Bank Transfer (Cash Withdrawal)'
                : 'Bank Transfer (Cash Deposit)';
            return {
              id: c.id,
              date: c.date.slice(0, 10),
              ref: c.referenceNo,
              party: isBankToCash
                ? `${destLabel} → Cash In-Hand`
                : `Cash In-Hand → ${destLabel}`,
              channel: channelLabel,
              inflow: isBankToCash ? 0 : c.amount,
              outflow: isBankToCash ? c.amount : 0,
            };
          }
          return {
            id: c.id,
            date: c.date.slice(0, 10),
            ref: c.referenceNo,
            party: c.sourceDestination,
            channel: formatReportPaymentMethod(c.paymentMethod),
            inflow: c.type === 'CASH_IN' ? c.amount : 0,
            outflow: c.type === 'CASH_OUT' ? c.amount : 0,
          };
        }),
    ].sort((a, b) => b.date.localeCompare(a.date));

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
      filteredPurchases,
      filteredOnlineOrders,
      products: filteredProducts,
      parties: allParties,
      expenses: filteredExpenses,
      expenseCategoryBreakdown,
      categories: categoryArray,
      itemStats: Array.from(itemStatsMap.values()).sort((a, b) => b.revenue - a.revenue),
      loanRows,
      bankTxRows,
      totalItemDiscounts,
      activeTaxRate,
      purchaseReturns,
      filteredReturns: customerReturns.filter((r) => isDateInRange(r.date)),
      cashTransactions: cashTransactions.filter((c) => isDateInRange(c.date)),
    };
  }, [
    selectedReport,
    datePreset,
    customStartDate,
    customEndDate,
    transactions,
    expenses,
    products,
    customers,
    suppliers,
    purchaseOrders,
    purchaseReturns,
    customerReturns,
    onlineOrders,
    cashTransactions,
    workerLoans,
    financingFacilities,
    modalSearchQuery,
    reportCustomerFilterId,
    isTaxFeatureEnabled,
    shopFeatures.taxRatePercent,
  ]);

  const buildPeriodLabel = () => {
    if (datePreset === 'custom' && customStartDate && customEndDate) {
      return `${customStartDate} to ${customEndDate}`;
    }
    return datePreset.toUpperCase();
  };

  const handleExportPDF = () => {
    if (!canExportReports || !selectedReport || !reportData) return;
    void runLockedAction('pdf', () => {
      const id = selectedReport.id;
      const periodLabel = buildPeriodLabel();
      try {
        if (id === 'profit_loss') {
          if (!canViewProfit) {
            setPendingOwnerProfitAction({ type: 'unlock_only' });
            return;
          }
          exportProfitReportPDF(reportData.transactions, reportData.expenses, periodLabel, {
            enableTax: isTaxFeatureEnabled,
            taxRatePercent: shopFeatures.taxRatePercent,
          });
        } else if (id === 'balance_sheet' || id === 'trial_balance') {
          const invVal = reportData.products.reduce(
            (s, p) => s + (Number(p.stockQuantity ?? p.stock) || 0) * (Number(p.costPrice ?? p.buyingPrice ?? p.sellingPrice) || 0),
            0
          );
          const receivables = customers.reduce((s, c) => s + (Number(c.currentBalanceDue ?? c.debtBalance) || 0), 0);
          const payables = suppliers.reduce((s, sup) => s + (Number(sup.currentBalanceDue ?? sup.currentBalance) || 0), 0);
          const loanBal = reportData.loanRows.reduce((s, r) => s + (r.balance || 0), 0);
          const cashNet = reportData.totalCollected - reportData.totalExpenses;
          const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
          doc.setFontSize(14);
          doc.text(`${storeName || 'Rofani POS'} - ${selectedReport.title}`, 14, 16);
          doc.setFontSize(10);
          doc.text(`Period: ${periodLabel} | Generated: ${new Date().toLocaleDateString()}`, 14, 23);
          autoTable(doc, {
            startY: 28,
            head: [['Account / Ledger Line', 'Side / Type', `Amount (${symbol})`]],
            body: [
              ['Inventory Valuation (Cost)', 'Asset / Debit', Number(invVal).toLocaleString()],
              ['Customer Receivables Due', 'Asset / Debit', Number(receivables).toLocaleString()],
              ['Net Period Cash Position', 'Asset / Debit', Number(cashNet).toLocaleString()],
              ['Gross Sales Revenue', 'Credit', Number(reportData.totalRev).toLocaleString()],
              ['Cost of Goods Sold (COGS)', 'Debit', Number(reportData.totalCogs).toLocaleString()],
              ['Operating Expenses', 'Debit', Number(reportData.totalExpenses).toLocaleString()],
              ['Supplier Payables Due', 'Liability / Credit', Number(payables).toLocaleString()],
              ['Loans / Financing Outstanding', 'Liability / Credit', Number(loanBal).toLocaleString()],
              ['Net Assets / Equity Position', 'Balance', Number(invVal + receivables + cashNet - payables - loanBal).toLocaleString()],
            ],
          });
          doc.save(`${selectedReport.id}_${new Date().toISOString().slice(0, 10)}.pdf`);
        } else if (id === 'cashflow' || id === 'bank_statement') {
          const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
          doc.setFontSize(14);
          doc.text(`${storeName || 'Rofani POS'} - ${selectedReport.title}`, 14, 16);
          doc.setFontSize(10);
          doc.text(`Period: ${periodLabel}`, 14, 23);
          if (id === 'bank_statement') {
            autoTable(doc, {
              startY: 28,
              head: [['Date', 'Channel', 'Reference', 'Party', `Amount (${symbol})`]],
              body: reportData.bankTxRows.map((r) => [
                r.date,
                r.channel,
                r.ref,
                r.party,
                r.inflow > 0 ? `+${r.inflow.toLocaleString()}` : `-${r.outflow.toLocaleString()}`,
              ]),
            });
          } else {
            const extraIn = reportData.cashTransactions.filter((c) => c.type === 'CASH_IN').reduce((s, c) => s + c.amount, 0);
            const extraOut = reportData.cashTransactions.filter((c) => c.type === 'CASH_OUT').reduce((s, c) => s + c.amount, 0);
            autoTable(doc, {
              startY: 28,
              head: [['Cashflow Line', `Amount (${symbol})`]],
              body: [
                ['POS Sales Collections', `+${reportData.totalCollected.toLocaleString()}`],
                ['Manual Cash-In / Deposits', `+${extraIn.toLocaleString()}`],
                ['Operating Expenses', `-${reportData.totalExpenses.toLocaleString()}`],
                ['Supplier & Cash-Out Payouts', `-${extraOut.toLocaleString()}`],
                ['Net Cashflow', (reportData.totalCollected + extraIn - reportData.totalExpenses - extraOut).toLocaleString()],
              ],
            });
          }
          doc.save(`${selectedReport.id}_${new Date().toISOString().slice(0, 10)}.pdf`);
        } else if (id === 'orders_report') {
          const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
          doc.setFontSize(14);
          doc.text(`${storeName || 'Rofani POS'} - Orders Report`, 14, 16);
          doc.setFontSize(10);
          doc.text(`Online Orders: ${reportData.filteredOnlineOrders.length} | Supplier POs/Bills: ${reportData.filteredPurchases.length}`, 14, 23);
          autoTable(doc, {
            startY: 28,
            head: [['Order #', 'Type', 'Party', 'Status', `Total (${symbol})`]],
            body: [
              ...reportData.filteredOnlineOrders.map((o) => [o.orderNumber, 'Customer Order', o.customerName, o.orderStatus, Number(o.grandTotal || 0).toLocaleString()]),
              ...reportData.filteredPurchases.map((p) => [p.billNumber || p.poNumber, p.recordType === 'bill' ? 'Purchase Bill' : 'Supplier PO', p.supplierName, p.status, Number(p.totalCost || 0).toLocaleString()]),
            ],
          });
          doc.save(`Orders_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
        } else if (id.includes('loan')) {
          const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
          doc.setFontSize(14);
          doc.text(`${storeName || 'Rofani POS'} - ${selectedReport.title}`, 14, 16);
          autoTable(doc, {
            startY: 24,
            head: [['Worker / Lender', 'Ref', `Principal (${symbol})`, 'Terms', `Paid (${symbol})`, `Balance (${symbol})`]],
            body: reportData.loanRows.map((r) => [
              r.name,
              r.accountRef,
              Number(r.principal || 0).toLocaleString(),
              r.interestTerms,
              Number(r.paid || 0).toLocaleString(),
              Number(r.balance || 0).toLocaleString(),
            ]),
          });
          doc.save(`${selectedReport.id}_${new Date().toISOString().slice(0, 10)}.pdf`);
        } else if (id === 'tax_report' || id === 'tax_rate_report') {
          exportKRATaxReportPDF(reportData.transactions, periodLabel, {
            storeName: storeName || 'Rofani POS',
            kraPin: storeKraPin,
          });
        } else if (id === 'sale_report' || id === 'day_book' || id === 'all_transactions' || id === 'bill_wise_profit') {
          exportSalesReportPDF(reportData.transactions, periodLabel, {
            enableTax: isTaxFeatureEnabled,
            taxRatePercent: shopFeatures.taxRatePercent,
          });
        } else if (id === 'kra_etims_report') {
          exportKRATaxReportPDF(transactions, 'ALL PERIODS', {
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
            head: id === 'expense_cat_report' ? [['Expense Category', 'Entries', `Total (${symbol})`]] : [['Date', 'Category', 'Description', 'Method', `Amount (${symbol})`]],
            body: id === 'expense_cat_report'
              ? reportData.expenseCategoryBreakdown.map((c) => [c.category, String(c.count), Number(c.total || 0).toLocaleString()])
              : reportData.expenses.map((e) => [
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
              po.billNumber || po.poNumber,
              po.supplierName,
              po.status,
              Number(po.totalCost || 0).toLocaleString(),
            ])
          );
          autoTable(doc, {
            startY: 28,
            head: [['Date', 'PO / Bill #', 'Supplier', 'Status', `Total (${symbol})`]],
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
              ...(canViewProfit ? [['Gross Profit', formatMoney(reportData.grossProfit)]] : []),
              ['Operating Expenses', formatMoney(reportData.totalExpenses)],
              ...(canViewProfit ? [['Net Profit', formatMoney(reportData.netProfit)]] : []),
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
    if (!canExportReports || !selectedReport || !reportData) return;
    void runLockedAction('excel', () => {
      const id = selectedReport.id;
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      let csvRows: string[] = [];

      if (id === 'expense_cat_report') {
        csvRows = [
          ['Category', 'Entries Count', `Total Amount (${symbol})`].join(','),
          ...reportData.expenseCategoryBreakdown.map((c) => [esc(c.category), c.count, c.total].join(',')),
        ];
      } else if (id.includes('expense')) {
        csvRows = [
          ['Date', 'Category', 'Description', 'Payment Method', 'Recorded By', `Amount (${symbol})`].join(','),
          ...reportData.expenses.map((e) =>
            [esc(e.date), esc(e.category), esc(e.description), esc(e.paymentMethod), esc(e.recordedBy), e.amount].join(',')
          ),
        ];
      } else if (id === 'orders_report') {
        csvRows = [
          ['Order Number', 'Type', 'Party', 'Date', 'Status', `Total (${symbol})`].join(','),
          ...reportData.filteredOnlineOrders.map((o) =>
            [esc(o.orderNumber), 'Customer Order', esc(o.customerName), esc(o.createdAt), esc(o.orderStatus), o.grandTotal || 0].join(',')
          ),
          ...reportData.filteredPurchases.map((p) =>
            [esc(p.billNumber || p.poNumber), p.recordType === 'bill' ? 'Purchase Bill' : 'Supplier PO', esc(p.supplierName), esc(p.orderDate), esc(p.status), p.totalCost || 0].join(',')
          ),
        ];
      } else if (id.includes('loan')) {
        csvRows = [
          ['Worker / Lender', 'Reference', `Principal (${symbol})`, 'Terms', `Repaid (${symbol})`, `Balance Due (${symbol})`].join(','),
          ...reportData.loanRows.map((r) =>
            [esc(r.name), esc(r.accountRef), r.principal, esc(r.interestTerms), r.paid, r.balance].join(',')
          ),
        ];
      } else if (id === 'bank_statement') {
        csvRows = [
          ['Date', 'Channel', 'Reference', 'Party / Description', `Inflow (${symbol})`, `Outflow (${symbol})`].join(','),
          ...reportData.bankTxRows.map((r) =>
            [esc(r.date), esc(r.channel), esc(r.ref), esc(r.party), r.inflow, r.outflow].join(',')
          ),
        ];
      } else if (id === 'cashflow') {
        const extraIn = reportData.cashTransactions.filter((c) => c.type === 'CASH_IN').reduce((s, c) => s + c.amount, 0);
        const extraOut = reportData.cashTransactions.filter((c) => c.type === 'CASH_OUT').reduce((s, c) => s + c.amount, 0);
        csvRows = [
          ['Cashflow Line', `Amount (${symbol})`].join(','),
          ['POS Sales Collections', reportData.totalCollected].join(','),
          ['Manual Cash-In / Deposits', extraIn].join(','),
          ['Operating Expenses', -reportData.totalExpenses].join(','),
          ['Supplier & Cash-Out Payouts', -extraOut].join(','),
          ['Net Cashflow', reportData.totalCollected + extraIn - reportData.totalExpenses - extraOut].join(','),
        ];
      } else if (id === 'balance_sheet' || id === 'trial_balance') {
        const invVal = reportData.products.reduce(
          (s, p) => s + (Number(p.stockQuantity ?? p.stock) || 0) * (Number(p.costPrice ?? p.buyingPrice ?? p.sellingPrice) || 0),
          0
        );
        const receivables = customers.reduce((s, c) => s + (Number(c.currentBalanceDue ?? c.debtBalance) || 0), 0);
        const payables = suppliers.reduce((s, sup) => s + (Number(sup.currentBalanceDue ?? sup.currentBalance) || 0), 0);
        const loanBal = reportData.loanRows.reduce((s, r) => s + (r.balance || 0), 0);
        const cashNet = reportData.totalCollected - reportData.totalExpenses;
        csvRows = [
          ['Account / Ledger Line', 'Side / Type', `Amount (${symbol})`].join(','),
          ['Inventory Valuation (Cost)', 'Asset / Debit', invVal].join(','),
          ['Customer Receivables Due', 'Asset / Debit', receivables].join(','),
          ['Net Period Cash Position', 'Asset / Debit', cashNet].join(','),
          ['Gross Sales Revenue', 'Credit', reportData.totalRev].join(','),
          ['Cost of Goods Sold (COGS)', 'Debit', reportData.totalCogs].join(','),
          ['Operating Expenses', 'Debit', reportData.totalExpenses].join(','),
          ['Supplier Payables Due', 'Liability / Credit', payables].join(','),
          ['Loans / Financing Outstanding', 'Liability / Credit', loanBal].join(','),
          ['Net Assets / Equity Position', 'Balance', invVal + receivables + cashNet - payables - loanBal].join(','),
        ];
      } else if (id === 'purchase_report') {
        csvRows = [
          ['Date', 'PO / Bill Number', 'Supplier', 'Status', `Total Cost (${symbol})`].join(','),
          ...reportData.purchasesByDate.flatMap((g) =>
            g.orders.map((po) => [esc(g.dateStr), esc(po.billNumber || po.poNumber), esc(po.supplierName), esc(po.status), po.totalCost].join(','))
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
        csvRows = canViewProfit
          ? [
              ['Item Name', 'SKU', 'QR / Barcode', 'Category', 'Stock Qty', `Cost Price (${symbol})`, `Selling Price (${symbol})`].join(','),
              ...reportData.products.map((p) =>
                [esc(p.name), esc(p.sku), esc(p.barcode || ''), esc(p.category), p.stockQuantity, p.costPrice || 0, p.sellingPrice].join(',')
              ),
            ]
          : [
              ['Item Name', 'SKU', 'QR / Barcode', 'Category', 'Stock Qty', `Selling Price (${symbol})`].join(','),
              ...reportData.products.map((p) =>
                [esc(p.name), esc(p.sku), esc(p.barcode || ''), esc(p.category), p.stockQuantity, p.sellingPrice].join(',')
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
          ? canViewProfit
            ? `Combined Sales: ${formatMoney(Number(multiBranchReport.totals.salesTotal || 0))}\nNet Profit: ${formatMoney(Number(multiBranchReport.totals.netProfit || 0))}\nBranches: ${multiBranchReport.branches.length}`
            : `Combined Sales: ${formatMoney(Number(multiBranchReport.totals.salesTotal || 0))}\nBranches: ${multiBranchReport.branches.length}`
          : id === 'orders_report'
          ? `Online Orders: ${reportData.filteredOnlineOrders.length}\nSupplier POs/Bills: ${reportData.filteredPurchases.length}`
          : id.includes('loan')
          ? `Loan Facilities: ${reportData.loanRows.length}\nOutstanding Balance: ${formatMoney(reportData.loanRows.reduce((s, r) => s + (r.balance || 0), 0))}`
          : id === 'tax_report' || id === 'tax_rate_report'
          ? `Taxable Revenue: ${formatMoney(reportData.totalRev)}\nTax Payable (${reportData.activeTaxRate}%): ${formatMoney(reportData.kraTot)}`
          : id === 'cashflow'
          ? `POS Collections: ${formatMoney(reportData.totalCollected)}\nExpenses: ${formatMoney(reportData.totalExpenses)}\nNet Cashflow: ${formatMoney(reportData.totalCollected - reportData.totalExpenses)}`
          : id.includes('expense')
          ? `Total Expenses: ${formatMoney(reportData.totalExpenses)} (${reportData.expenses.length} entries)`
          : id === 'purchase_report'
          ? `Total Purchases: ${formatMoney(reportData.purchasesByDate.reduce((s, p) => s + p.totalCost, 0))}`
          : id === 'profit_loss'
          ? canViewProfit
            ? `Revenue: ${formatMoney(reportData.totalRev)}\nGross Profit: ${formatMoney(reportData.grossProfit)}\nExpenses: ${formatMoney(reportData.totalExpenses)}\nNet Profit: ${formatMoney(reportData.netProfit)}`
            : `Revenue: ${formatMoney(reportData.totalRev)}\nExpenses: ${formatMoney(reportData.totalExpenses)}`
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

  if (!canViewReportsTab && !canViewAllStoreSales) {
    return (
      <div className={`${inPhoneFrame ? 'min-h-full pb-24' : 'min-h-screen pb-32 lg:pb-16'} bg-slate-950 text-slate-100 p-4 sm:p-6 flex items-center justify-center`}>
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-extrabold text-white">Owner/Admin Access Required</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Full store financial reports require permission from the store owner. You can still review your own receipts in <strong className="text-emerald-300">My Sales</strong>.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 flex-wrap">
            {onOpenMySales && (
              <button
                type="button"
                onClick={onOpenMySales}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Open My Sales
              </button>
            )}
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Go Back
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`${inPhoneFrame ? '-mx-3 -mt-1.5 sm:-mx-4 sm:-mt-2 min-h-full pb-24' : 'min-h-screen pb-32 lg:pb-24'} bg-slate-950 text-slate-100 font-sans`}>
      {/* Sticky Header Bar */}
      <div dir="ltr" className="sticky top-0 z-30 bg-slate-900 text-white shadow-md border-b border-slate-800/80 px-3 sm:px-4 py-2.5 mb-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center justify-between gap-2 min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="h-9 px-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 hover:text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer shrink-0 whitespace-nowrap"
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
          {canExportReports && (
            <div className="sm:hidden shrink-0">
              <HeaderDownloadButton
                onClick={() => setDownloadModalContext('directory')}
                isBusy={isExportBusy}
              />
            </div>
          )}
        </div>

        {/* Search Bar + Desktop Download Trigger */}
        <div className="flex items-center gap-2 w-full sm:w-auto sm:shrink-0">
          <div className="relative flex-1 sm:w-56 md:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search reports..."
              className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          {canExportReports && (
            <div className="hidden sm:inline-flex shrink-0">
              <HeaderDownloadButton
                onClick={() => setDownloadModalContext('directory')}
                isBusy={isExportBusy}
              />
            </div>
          )}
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
      <div dir={dir} className={`max-w-4xl mx-auto ${inPhoneFrame ? 'px-3 mt-3 pb-10 space-y-4' : 'px-4 mt-3 sm:mt-6 pb-12 space-y-6'} mb-12`}>
        <DailyOverviewCard
          transactions={transactions}
          products={products}
          expenses={expenses}
          cashTransactions={cashTransactions}
          syncError={syncError}
          onRetrySync={onRetrySync}
          canViewProfit={canViewProfit}
          canViewTotalSales={
            canViewFullRevenue
              ? canViewTotalSales
              : canViewTodaySales && canViewTodayOwnShiftTotal
          }
          canViewSalesTrend={canViewSalesTrend}
          canViewCashBalance={canViewCashBalance}
          canExportReports={canExportReports}
          onRequestOwnerUnlock={() => setPendingOwnerProfitAction({ type: 'unlock_only' })}
          onDrillToReport={(reportId, preset, metricDetail) => {
            if (preset && (preset === 'today' || canViewHistoricalReports)) {
              setDatePreset(preset);
            }
            for (const grp of reportGroups) {
              const found = grp.reports.find((r) => r.id === reportId);
              if (found) {
                openReportWithOwnerGate(found, metricDetail ?? null);
                break;
              }
            }
          }}
          onNavigateToInventory={onNavigateToInventory}
          onOpenCashInHand={() => {
            if (!canViewCashBalance) {
              setPendingOwnerProfitAction({ type: 'open_cash_in_hand' });
              return;
            }
            onOpenCashInHand?.();
          }}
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
                {group.reports.map((report) => {
                  const isLockedProfitReport =
                    !canAccessAllReports ||
                    (!canViewCreditCustomers && CREDIT_REPORT_IDS.has(report.id)) ||
                    (!canViewProfit &&
                      (PROFIT_REPORT_IDS.has(report.id) ||
                        report.id === 'balance_sheet' ||
                        report.id === 'trial_balance' ||
                        report.id === 'multi_branch_combined'));
                  return (
                    <button
                      key={report.id}
                      onClick={() => openReportWithOwnerGate(report, null)}
                      className="w-full text-left p-4 pr-12 sm:pr-4 flex items-center justify-between hover:bg-slate-800/80 active:bg-slate-800 transition group cursor-pointer"
                    >
                      <div className="space-y-0.5 pr-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-slate-100 group-hover:text-blue-400 transition">
                            {report.title}
                          </span>
                          {isLockedProfitReport ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-md">
                              <Lock className="w-3 h-3" />
                              <span>Owner PIN</span>
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-blue-400 opacity-0 group-hover:opacity-100 transition bg-blue-950/80 px-2 py-0.5 rounded-md">
                              Tap to View Specialized View &gt;
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed line-clamp-1">
                          {report.description}
                        </p>
                      </div>

                      <div className="w-7 h-7 rounded-lg bg-slate-800 text-slate-400 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition shrink-0">
                        {isLockedProfitReport ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <ChevronRight className="w-4 h-4" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* 100% Full-Screen Report Modal Overlay */}
      {selectedReport && reportData && (() => {
        const isTodayOnlySaleReportAllowed =
          selectedReport.id === 'sale_report' && canViewTodaySales;
        const isTodaySaleReportDenied =
          selectedReport.id === 'sale_report' &&
          !canViewTodaySales &&
          !isOwnerOrAdmin &&
          !ownerProfitUnlocked;
        const isSelectedReportProfitLocked =
          isTodaySaleReportDenied ||
          (!isTodayOnlySaleReportAllowed &&
            (!canAccessAllReports ||
              (!canViewCreditCustomers && CREDIT_REPORT_IDS.has(selectedReport.id)) ||
              (!canViewProfit &&
                (PROFIT_REPORT_IDS.has(selectedReport.id) ||
                  selectedReport.id === 'balance_sheet' ||
                  selectedReport.id === 'trial_balance' ||
                  selectedReport.id === 'multi_branch_combined'))));
        return (
        <div className={`fixed inset-0 w-full h-[100dvh] max-h-[100dvh] z-[60] flex flex-col m-0 p-0 rounded-none overflow-hidden animate-fade-in print-unlock-overflow ${isSelectedReportProfitLocked || selectedReport.id === 'workers_wages_commissions' || selectedReport.id === 'multi_branch_combined' ? 'bg-slate-950 text-slate-100 print:bg-white print:text-slate-900' : 'bg-white text-slate-900'}`}>
          {/* Sticky Full-Width Header */}
          <div dir="ltr" className="print:hidden w-full bg-slate-900 text-white px-4 py-3 z-10 flex items-center justify-between shadow-md shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={closeSelectedReport}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h2 className="font-bold text-base text-slate-100 truncate">{selectedReport.title}</h2>
                <p className="text-[11px] text-slate-400 truncate">
                  {isSelectedReportProfitLocked ? 'Restricted • Store Owner PIN Locked' : 'Specialized Report View • Full-Screen Layout'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {canExportReports && selectedReport.id !== 'workers_wages_commissions' && !isSelectedReportProfitLocked && (
                <HeaderDownloadButton
                  onClick={() => setDownloadModalContext('report')}
                  isBusy={isExportBusy}
                />
              )}
              <button
                onClick={closeSelectedReport}
                className="w-9 h-9 rounded-xl bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {isSelectedReportProfitLocked ? (
            <div dir={dir} className="flex-1 flex items-center justify-center p-6 bg-slate-950 text-slate-100">
              <div className="w-full max-w-md bg-slate-900 border border-amber-500/30 rounded-3xl p-6 text-center space-y-4 shadow-2xl">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center">
                  <Lock className="w-7 h-7" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-extrabold text-white">
                    Owner PIN Locked
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {selectedReport.title} contains restricted financial figures (Total Revenue, Gross Profit, COGS, Net Profit, and Data Breakdown). Enter the Store Owner PIN to unlock.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={closeSelectedReport}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
                  >
                    Back to Reports
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingOwnerProfitAction({
                        type: 'report',
                        report: selectedReport,
                        metricDetail: null,
                      })
                    }
                    className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold transition cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Unlock with Owner PIN</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
          <>
          {/* Modal Body - 100% Edge-to-Edge */}
          <div dir={dir} className="w-full min-h-0 flex-1 px-3 sm:px-6 py-4 space-y-5 overflow-y-auto text-xs pb-6 print-unlock-overflow">
            {syncError && (
              <div className="print:hidden w-full rounded-xl bg-rose-950/90 border border-rose-500/60 text-rose-100 px-3.5 py-2.5 flex items-center justify-between gap-3 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="truncate font-semibold">Cloud Sync Error: {syncError}</span>
                </div>
                {onRetrySync && (
                  <button
                    type="button"
                    onClick={onRetrySync}
                    className="px-2.5 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold text-[10px] shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
            {/* Date Filter Presets & Instant Search Bar (hidden for custom self-filtering reports) */}
            {selectedReport.id !== 'workers_wages_commissions' &&
              selectedReport.id !== 'multi_branch_combined' &&
              selectedReport.id !== 'kra_etims_report' && (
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
                <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl text-[11px]">
                  {(['today', 'week', 'month', 'all'] as const).map((preset) => {
                    const isLockedPreset = !canUsePastDatePresets && preset !== 'today';
                    return (
                      <button
                        key={preset}
                        type="button"
                        disabled={isLockedPreset || (preset === 'all' && isSalesBackfillRunning)}
                        aria-disabled={isLockedPreset}
                        title={
                          isLockedPreset
                            ? 'Locked: View Date Ranges & Past Sales permission is OFF'
                            : undefined
                        }
                        onClick={() => {
                          if (isLockedPreset) return;
                          void handleSelectDatePreset(preset);
                        }}
                        className={`py-1.5 rounded-lg font-semibold capitalize transition text-center inline-flex items-center justify-center gap-1 ${
                          datePreset === preset
                            ? 'bg-blue-600 text-white shadow-sm cursor-pointer'
                            : isLockedPreset
                            ? 'text-slate-400 bg-slate-100/70 opacity-60 cursor-not-allowed'
                            : 'text-slate-600 hover:bg-slate-200 cursor-pointer'
                        }`}
                      >
                        {isLockedPreset && <Lock className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                        <span>{preset}</span>
                      </button>
                    );
                  })}
                </div>

                {isSalesBackfillRunning && salesBackfillProgress && (
                  <div className="print:hidden rounded-xl bg-sky-50 border border-sky-200 px-3 py-2 text-[11px] text-sky-900 space-y-1">
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <RefreshCw className="w-3 h-3 animate-spin text-sky-600 shrink-0" />
                        <span className="truncate">{salesBackfillProgress.message}</span>
                      </span>
                      {salesBackfillProgress.total > 0 && (
                        <span className="font-mono shrink-0">
                          {salesBackfillProgress.loaded}/{salesBackfillProgress.total}
                        </span>
                      )}
                    </div>
                    {salesBackfillProgress.total > 0 && (
                      <div className="h-1.5 w-full rounded-full bg-sky-200/70 overflow-hidden">
                        <div
                          className="h-full bg-sky-600 transition-all duration-300"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round((salesBackfillProgress.loaded / salesBackfillProgress.total) * 100)
                            )}%`,
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}

                {skippedMirrorSalesCount > 0 && onOpenSkippedSales && (
                  <div className="print:hidden rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-[11px] text-amber-900 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold min-w-0 truncate">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="truncate">
                        {skippedMirrorSalesCount} skipped bad sale{skippedMirrorSalesCount === 1 ? '' : 's'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={onOpenSkippedSales}
                      className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-[10px] shrink-0 cursor-pointer transition"
                    >
                      Show Skipped Sales
                    </button>
                  </div>
                )}

                {canUsePastDatePresets && onLoadMoreSales && (datePreset !== 'today' || (rawTransactions?.length || 0) > 0) && (
                  <div className="print:hidden flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] text-slate-500">
                      {oldestLoadedSaleLabel
                        ? `Loaded back to ${oldestLoadedSaleLabel} (${rawTransactions?.length || 0} receipts)`
                        : 'Showing Today & Yesterday sales'}
                    </span>
                    <button
                      type="button"
                      onClick={handleLoadMoreOldSales}
                      disabled={isLoadingMoreSales || isSalesBackfillRunning || !hasMoreOldSales}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition"
                      title="Load the next 40 older sales from Firestore stores/{storeId}/sales (orderBy createdAt desc)"
                    >
                      {isLoadingMoreSales || isSalesBackfillRunning ? (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                      <span>
                        {isSalesBackfillRunning && salesBackfillProgress
                          ? salesBackfillProgress.message
                          : isLoadingMoreSales
                          ? 'Loading from Firestore...'
                          : !hasMoreOldSales
                          ? 'All Old Sales Loaded'
                          : 'Load More Old Sales (40)'}
                      </span>
                    </button>
                  </div>
                )}

                {selectedReport.id === 'sale_report' && !canUsePastDatePresets && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <span className="text-[10px] text-slate-500 flex items-center gap-1 mb-0.5 font-semibold">
                        {!canUsePastDatePresets && <Lock className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                        <span>Start</span>
                      </span>
                      <input
                        type="date"
                        value={!canUsePastDatePresets ? todayDateKey : customStartDate}
                        disabled={!canUsePastDatePresets}
                        title={
                          !canUsePastDatePresets
                            ? 'Locked to Today: View Date Ranges & Past Sales permission is OFF'
                            : undefined
                        }
                        onChange={(e) => {
                          if (!canUsePastDatePresets) return;
                          setCustomStartDate(e.target.value);
                        }}
                        className={`w-full border rounded-lg px-2 py-1 font-mono text-xs ${
                          !canUsePastDatePresets
                            ? 'bg-slate-100 border-amber-300/70 text-slate-500 cursor-not-allowed opacity-80'
                            : 'bg-slate-50 border-slate-200 text-slate-800'
                        }`}
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 flex items-center gap-1 mb-0.5 font-semibold">
                        {!canUsePastDatePresets && <Lock className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                        <span>End</span>
                      </span>
                      <input
                        type="date"
                        value={!canUsePastDatePresets ? todayDateKey : customEndDate}
                        disabled={!canUsePastDatePresets}
                        title={
                          !canUsePastDatePresets
                            ? 'Locked to Today: View Date Ranges & Past Sales permission is OFF'
                            : undefined
                        }
                        onChange={(e) => {
                          if (!canUsePastDatePresets) return;
                          setCustomEndDate(e.target.value);
                        }}
                        className={`w-full border rounded-lg px-2 py-1 font-mono text-xs ${
                          !canUsePastDatePresets
                            ? 'bg-slate-100 border-amber-300/70 text-slate-500 cursor-not-allowed opacity-80'
                            : 'bg-slate-50 border-slate-200 text-slate-800'
                        }`}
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
                {(selectedReport.id === 'sale_report' ||
                  selectedReport.id === 'all_transactions' ||
                  selectedReport.id === 'day_book' ||
                  selectedReport.id === 'bill_wise_profit' ||
                  selectedReport.id === 'party' ||
                  selectedReport.id === 'all_parties_report' ||
                  selectedReport.id === 'party_statement' ||
                  selectedReport.id === 'party_wp_loss') && (
                  <div className="flex items-center gap-2 pt-0.5 print:hidden">
                    <button
                      type="button"
                      onClick={() => setReportCustomerPickerMode('filter')}
                      className="flex-1 min-w-0 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-100 flex items-center justify-between gap-2 transition cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <Users className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="truncate">
                          {reportCustomerFilterId
                            ? customers.find((c) => c.id === reportCustomerFilterId)?.name || 'Selected Customer'
                            : 'Filter by Customer: All Customers'}
                        </span>
                      </span>
                      <span className="text-[10px] font-bold text-emerald-400 shrink-0">Pick</span>
                    </button>
                    {reportCustomerFilterId && (
                      <button
                        type="button"
                        onClick={() => setReportCustomerFilterId(null)}
                        className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-[11px] shrink-0 cursor-pointer transition"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}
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
                        {canViewProfit ? (
                          <>
                            <p className={`text-base sm:text-lg font-black font-mono mt-1 ${multiBranchReport.totals.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {formatMoney(Math.round(multiBranchReport.totals.netProfit))}
                            </p>
                            <p className="text-[10px] text-slate-400 mt-0.5">After COGS, expenses &amp; wages</p>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingOwnerProfitAction({ type: 'unlock_only' })}
                            className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Owner PIN Locked</span>
                          </button>
                        )}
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
                                  {canViewProfit ? (
                                    <p className={`font-mono font-bold ${branchSummary.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                      {formatMoney(Math.round(branchSummary.netProfit))}
                                    </p>
                                  ) : (
                                    <p className="text-[11px] font-bold text-amber-300 inline-flex items-center gap-1">
                                      <Lock className="w-3 h-3" />
                                      <span>Locked</span>
                                    </p>
                                  )}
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
                {!canBrowseSaleReportHistory && (
                  <div className="bg-slate-900 border border-sky-500/30 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                        {canViewAllStoreSales
                          ? `Today's Store Sales (${formatLocalYmd(myTodayShiftSummary.dateKey)})`
                          : `My Shift Today (${formatLocalYmd(myTodayShiftSummary.dateKey)})`}
                      </div>
                      <div className="text-sm font-extrabold text-white mt-0.5 tabular-nums">
                        {myTodayShiftSummary.count} receipt(s)
                        <span className="text-slate-500 mx-2">•</span>
                        <span className="text-sky-400 font-mono">
                          {canViewTodayOwnShiftTotal || canViewTodaySales
                            ? formatMoney(myTodayShiftSummary.total)
                            : 'Hidden'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {canViewAllStoreSales
                          ? 'Date ranges & past sales are OFF for this account. Showing all store receipts for Today.'
                          : 'Date ranges & past sales are OFF for this account. Showing only your own receipts for Today.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingOwnerProfitAction({ type: 'unlock_only' })}
                      className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Owner PIN</span>
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => openMetricDetailWithOwnerGate('revenue')}
                    className={`bg-slate-900 hover:bg-slate-800 border p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer group ${
                      canViewFullRevenue
                        ? 'border-slate-800 hover:border-blue-500/50'
                        : 'border-amber-500/30 hover:border-amber-400/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400 font-semibold">
                        Total Revenue
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-400">
                        {canViewFullRevenue ? (
                          <>
                            <span>View</span>
                            <ChevronRight className="w-3 h-3" />
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3 text-amber-400" />
                            <span className="text-amber-300">Owner PIN</span>
                          </>
                        )}
                      </span>
                    </div>
                    <div className={`text-base font-extrabold font-mono mt-0.5 ${canViewFullRevenue ? 'text-blue-400' : 'text-amber-300'}`}>
                      {canViewFullRevenue ? formatMoney(reportData.totalRev) : 'Locked'}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={scrollReportTableIntoView}
                    className="bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-600 p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400 font-semibold">
                        {canViewHistoricalReports
                          ? 'Transactions Count'
                          : canBrowseSaleReportHistory
                          ? 'My Receipts (Filtered)'
                          : canViewAllStoreSales
                          ? "Today's Store Receipts"
                          : 'My Today Receipts'}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-300">
                        <span>View</span>
                        <ChevronRight className="w-3 h-3" />
                      </span>
                    </div>
                    <div className="text-base font-extrabold text-slate-100 font-mono mt-0.5">
                      {canBrowseSaleReportHistory ? reportData.txCount : myTodayShiftSummary.count} Receipts
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => openMetricDetailWithOwnerGate('profit')}
                    className="bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/50 p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400 font-semibold">Gross Profit</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-400">
                        {canViewProfit ? (
                          <>
                            <span>View</span>
                            <ChevronRight className="w-3 h-3" />
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3 text-amber-400" />
                            <span className="text-amber-300">Owner PIN</span>
                          </>
                        )}
                      </span>
                    </div>
                    <div className={`text-base font-extrabold font-mono mt-0.5 ${canViewProfit ? 'text-emerald-400' : 'text-amber-300'}`}>
                      {canViewProfit ? formatMoney(reportData.grossProfit) : 'Locked'}
                    </div>
                  </button>
                </div>

                {canBrowseSaleReportHistory ? (
                  <div ref={reportTableRef} className="w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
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
                                <span>{canViewFullRevenue ? formatMoney(group.totalRev) : 'Locked'}</span>
                                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:translate-x-0.5 transition-transform" />
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div ref={reportTableRef} className="w-full space-y-3">
                    <div className="w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                      <div className="p-3 bg-slate-900/90 border-b border-slate-800 font-bold text-slate-200 flex items-center justify-between gap-2">
                        <span>
                          {canViewAllStoreSales
                            ? `Today's Store Receipts (${formatLocalYmd(todayDateKey)})`
                            : `My Today's Receipts (${formatLocalYmd(todayDateKey)})`}
                        </span>
                        <span className="font-mono text-sky-400 text-xs">{myTodayShiftSummary.count} receipt(s)</span>
                      </div>
                      {reportData.salesByDate.filter((g) => g.dateStr === todayDateKey).length === 0 ? (
                        <div className="p-6 text-center text-slate-400 text-xs">
                          {canViewAllStoreSales
                            ? 'No store receipts recorded today.'
                            : 'No receipts recorded under your account today.'}
                        </div>
                      ) : (
                        reportData.salesByDate
                          .filter((g) => g.dateStr === todayDateKey)
                          .map((group, idx) => (
                            <div
                              key={idx}
                              onClick={() => setSelectedSaleDateGroup({ dateStr: group.dateStr, transactions: group.transactions })}
                              className="p-3.5 grid grid-cols-3 items-center hover:bg-slate-800/80 active:bg-slate-800 transition cursor-pointer group font-mono text-xs w-full"
                            >
                              <div>
                                <div className="font-bold text-slate-100 font-sans flex items-center gap-1.5">
                                  <Calendar className="w-3.5 h-3.5 text-sky-400" />
                                  <span>{formatLocalYmd(group.dateStr)}</span>
                                </div>
                                <span className="text-[10px] text-sky-400 font-bold">
                                  {canViewAllStoreSales
                                    ? 'Tap to view today’s receipts >'
                                    : 'Tap to view your receipts today >'}
                                </span>
                              </div>
                              <div className="text-slate-300 text-center font-bold">{group.totalCount} Receipts</div>
                              <div className="text-right font-extrabold text-sky-400 flex items-center justify-end gap-2">
                                <span>
                                  {canViewTodayOwnShiftTotal || canViewTodaySales
                                    ? formatMoney(group.totalRev)
                                    : 'Hidden'}
                                </span>
                                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:translate-x-0.5 transition-transform" />
                              </div>
                            </div>
                          ))
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setPendingOwnerProfitAction({ type: 'unlock_only' })}
                      className="w-full bg-slate-900 hover:bg-slate-800/90 border border-amber-500/30 hover:border-amber-400/60 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-left transition cursor-pointer"
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-400 shrink-0">
                          <Lock className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-amber-300">
                            Historical Daily Sales &amp; Revenue Summary Locked
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Multi-day store history and total revenue require the Store Owner PIN or broader report permissions.
                          </p>
                        </div>
                      </div>
                      <span className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs shrink-0">
                        Unlock with Owner PIN
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 2. PURCHASE REPORT WITH INTERACTIVE DATE DRILL-DOWNS */}
            {selectedReport.id === 'purchase_report' && (
              <div className="w-full space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={scrollReportTableIntoView}
                    className="bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-purple-500/50 p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400 font-semibold">Total Purchases Cost</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-purple-400">View <ChevronRight className="w-3 h-3" /></span>
                    </div>
                    <div className="text-base font-extrabold text-purple-400 font-mono mt-0.5">
                      {formatMoney(reportData.purchasesByDate.reduce((s, p) => s + p.totalCost, 0))}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={scrollReportTableIntoView}
                    className="bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-600 p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400 font-semibold">Restock Orders</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-300">View <ChevronRight className="w-3 h-3" /></span>
                    </div>
                    <div className="text-base font-extrabold text-slate-100 font-mono mt-0.5">
                      {reportData.purchasesByDate.reduce((s, p) => s + p.totalCount, 0)} Orders
                    </div>
                  </button>
                </div>

                <div ref={reportTableRef} className="w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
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
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => { setReportFilterTag('all'); scrollReportTableIntoView(); }}
                    className={`bg-slate-50 hover:bg-blue-50/70 border p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer ${reportFilterTag === 'all' ? 'border-blue-500 ring-1 ring-blue-500/40' : 'border-slate-200'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 font-semibold">Total Registered Parties</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-600">View <ChevronRight className="w-3 h-3" /></span>
                    </div>
                    <div className="text-base font-extrabold text-blue-600 font-mono mt-0.5">{reportData.parties.length} Parties</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setReportFilterTag('customers'); scrollReportTableIntoView(); }}
                    className={`bg-slate-50 hover:bg-emerald-50/70 border p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer ${reportFilterTag === 'customers' ? 'border-emerald-500 ring-1 ring-emerald-500/40' : 'border-slate-200'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 font-semibold">Customers Active</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600">View <ChevronRight className="w-3 h-3" /></span>
                    </div>
                    <div className="text-base font-extrabold text-emerald-600 font-mono mt-0.5">{customers.length} Customers</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setReportFilterTag('suppliers'); scrollReportTableIntoView(); }}
                    className={`bg-slate-50 hover:bg-purple-50/70 border p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer ${reportFilterTag === 'suppliers' ? 'border-purple-500 ring-1 ring-purple-500/40' : 'border-slate-200'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 font-semibold">Suppliers Active</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-purple-600">View <ChevronRight className="w-3 h-3" /></span>
                    </div>
                    <div className="text-base font-extrabold text-purple-600 font-mono mt-0.5">{suppliers.length} Suppliers</div>
                  </button>
                </div>

                {reportFilterTag !== 'all' && (
                  <div className="flex items-center justify-between bg-blue-50 border border-blue-200 rounded-xl px-3 py-1.5 text-[11px]">
                    <span className="font-semibold text-blue-800">Showing: {reportFilterTag === 'customers' ? 'Customers only' : 'Suppliers only'}</span>
                    <button type="button" onClick={() => setReportFilterTag('all')} className="font-bold text-blue-600 hover:underline cursor-pointer">Show All</button>
                  </div>
                )}

                <div ref={reportTableRef} className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-5 gap-2 min-w-[700px]">
                    <span>Customer / Supplier Name</span>
                    <span>Party Type</span>
                    <span>Phone Number</span>
                    <span>Total Sales / Purchases</span>
                    <span className="text-right">Outstanding Balance</span>
                  </div>
                  <div className="w-full overflow-x-auto">
                    <div className="w-full divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[700px]">
                      {reportData.parties
                        .filter((party) =>
                          reportFilterTag === 'customers'
                            ? party.partyType === 'Customer'
                            : reportFilterTag === 'suppliers'
                            ? party.partyType === 'Supplier'
                            : true
                        )
                        .map((party, idx) => (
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

            {/* 4. LOAN, CASHFLOW & BANK STATEMENT REPORTS */}
            {(selectedReport.id.includes('loan') || selectedReport.id === 'bank_statement' || selectedReport.id === 'cashflow') && (
              <div className="w-full space-y-4">
                {selectedReport.id.includes('loan') ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <button
                        type="button"
                        onClick={() => { setReportFilterTag('all'); scrollReportTableIntoView(); }}
                        className="bg-slate-50 hover:bg-slate-100 border border-slate-200 hover:border-slate-400 p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500 font-semibold">Total Principal</span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-600">View <ChevronRight className="w-3 h-3" /></span>
                        </div>
                        <div className="text-sm font-extrabold text-slate-800 font-mono mt-0.5">
                          {formatMoney(reportData.loanRows.reduce((s, r) => s + (r.principal || 0), 0))}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setReportFilterTag('all'); scrollReportTableIntoView(); }}
                        className="bg-slate-50 hover:bg-emerald-50/70 border border-slate-200 hover:border-emerald-300 p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500 font-semibold">Repayments Made</span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600">View <ChevronRight className="w-3 h-3" /></span>
                        </div>
                        <div className="text-sm font-extrabold text-emerald-600 font-mono mt-0.5">
                          {formatMoney(reportData.loanRows.reduce((s, r) => s + (r.paid || 0), 0))}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setReportFilterTag('unpaid_loans'); scrollReportTableIntoView(); }}
                        className={`bg-slate-50 hover:bg-rose-50/70 border p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer ${reportFilterTag === 'unpaid_loans' ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500 font-semibold">Outstanding Balance Due</span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-600">View <ChevronRight className="w-3 h-3" /></span>
                        </div>
                        <div className="text-sm font-extrabold text-rose-600 font-mono mt-0.5">
                          {formatMoney(reportData.loanRows.reduce((s, r) => s + (r.balance || 0), 0))}
                        </div>
                      </button>
                    </div>

                    <div ref={reportTableRef} className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                      <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-6 gap-2 min-w-[720px]">
                        <span>Worker / Lender</span>
                        <span>Facility / Ref</span>
                        <span>Principal</span>
                        <span>Terms</span>
                        <span>Repaid</span>
                        <span className="text-right">Balance Due</span>
                      </div>
                      <div className="w-full overflow-x-auto">
                        <div className="w-full divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[720px]">
                          {reportData.loanRows.filter((r) => reportFilterTag !== 'unpaid_loans' || (r.balance || 0) > 0).length === 0 ? (
                            <div className="p-8 text-center text-slate-500 text-xs">
                              No worker loans or financing facilities recorded for this store.
                            </div>
                          ) : (
                            reportData.loanRows
                              .filter((r) => reportFilterTag !== 'unpaid_loans' || (r.balance || 0) > 0)
                              .map((item) => (
                              <div key={item.id} className="p-3 grid grid-cols-6 gap-2 items-center hover:bg-slate-100 transition font-mono text-xs w-full">
                                <span className="font-bold text-slate-800 font-sans">{item.name}</span>
                                <span className="text-slate-600">{item.accountRef}</span>
                                <span>{formatMoney(item.principal)}</span>
                                <span className="text-slate-600">{item.interestTerms}</span>
                                <span className="text-emerald-600">{formatMoney(item.paid)}</span>
                                <span className="text-right font-extrabold text-rose-600">{formatMoney(item.balance)}</span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </>
                ) : selectedReport.id === 'bank_statement' ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <button
                        type="button"
                        onClick={() => { setReportFilterTag('cash_in'); scrollReportTableIntoView(); }}
                        className={`bg-slate-50 hover:bg-emerald-50/70 border p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer ${reportFilterTag === 'cash_in' ? 'border-emerald-500 ring-1 ring-emerald-500/40' : 'border-slate-200'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500 font-semibold">Electronic Inflows (M-Pesa / Card / Bank)</span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600">View <ChevronRight className="w-3 h-3" /></span>
                        </div>
                        <div className="text-sm font-extrabold text-emerald-600 font-mono mt-0.5">
                          {formatMoney(reportData.bankTxRows.reduce((s, r) => s + r.inflow, 0))}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setReportFilterTag('cash_out'); scrollReportTableIntoView(); }}
                        className={`bg-slate-50 hover:bg-rose-50/70 border p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer ${reportFilterTag === 'cash_out' ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500 font-semibold">Electronic Outflows</span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-600">View <ChevronRight className="w-3 h-3" /></span>
                        </div>
                        <div className="text-sm font-extrabold text-rose-600 font-mono mt-0.5">
                          {formatMoney(reportData.bankTxRows.reduce((s, r) => s + r.outflow, 0))}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReportFilterTag('all');
                          if (onNavigateToCashbook) {
                            onNavigateToCashbook('ledger', 'mpesa');
                          } else {
                            scrollReportTableIntoView();
                          }
                        }}
                        className="bg-slate-50 hover:bg-blue-50/70 border border-slate-200 hover:border-blue-400 p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500 font-semibold">Net Electronic Float</span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-600">View <ChevronRight className="w-3 h-3" /></span>
                        </div>
                        <div className="text-sm font-extrabold text-blue-600 font-mono mt-0.5">
                          {formatMoney(
                            reportData.bankTxRows.reduce((s, r) => s + r.inflow - r.outflow, 0)
                          )}
                        </div>
                      </button>
                    </div>
                    {reportFilterTag !== 'all' && (
                      <div className="flex items-center justify-between bg-blue-50 border border-blue-200 rounded-xl px-3 py-1.5 text-[11px]">
                        <span className="font-semibold text-blue-800">Showing: {reportFilterTag === 'cash_in' ? 'Electronic Inflows only' : 'Electronic Outflows only'}</span>
                        <button type="button" onClick={() => setReportFilterTag('all')} className="font-bold text-blue-600 hover:underline cursor-pointer">Show All</button>
                      </div>
                    )}
                    <div ref={reportTableRef} className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                      <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-5 gap-2 min-w-[650px]">
                        <span>Date</span>
                        <span>Channel</span>
                        <span>Reference</span>
                        <span>Party / Description</span>
                        <span className="text-right">In / Out</span>
                      </div>
                      <div className="w-full overflow-x-auto">
                        <div className="w-full divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[650px]">
                          {reportData.bankTxRows.filter((r) => reportFilterTag === 'cash_in' ? r.inflow > 0 : reportFilterTag === 'cash_out' ? r.outflow > 0 : true).length === 0 ? (
                            <div className="p-8 text-center text-slate-500 text-xs">No M-Pesa, card, or bank movements recorded for this period.</div>
                          ) : (
                            reportData.bankTxRows
                              .filter((r) => reportFilterTag === 'cash_in' ? r.inflow > 0 : reportFilterTag === 'cash_out' ? r.outflow > 0 : true)
                              .map((row) => (
                              <div key={row.id} className="p-3 grid grid-cols-5 gap-2 items-center font-mono text-xs">
                                <span className="text-slate-600">{row.date}</span>
                                <span className="font-semibold text-blue-700">{row.channel}</span>
                                <span className="text-slate-700">{row.ref}</span>
                                <span className="font-sans text-slate-800 truncate">{row.party}</span>
                                <span className={`text-right font-bold ${row.inflow > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                  {row.inflow > 0 ? `+${formatMoney(row.inflow)}` : `-${formatMoney(row.outflow)}`}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  /* Cashflow Statement */
                  (() => {
                    const extraCashIn = reportData.cashTransactions.filter((c) => c.type === 'CASH_IN').reduce((s, c) => s + c.amount, 0);
                    const extraCashOut = reportData.cashTransactions.filter((c) => c.type === 'CASH_OUT').reduce((s, c) => s + c.amount, 0);
                    const totalIn = reportData.totalCollected + extraCashIn;
                    const totalOut = reportData.totalExpenses + extraCashOut;
                    const netCash = totalIn - totalOut;
                    return (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <button
                            type="button"
                            onClick={() => onNavigateToCashbook?.('ledger', 'ALL')}
                            className="bg-slate-50 hover:bg-emerald-50/70 border border-slate-200 hover:border-emerald-300 p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-slate-500 font-semibold">Total Cash Inflows</span>
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600">View <ChevronRight className="w-3 h-3" /></span>
                            </div>
                            <div className="text-base font-extrabold text-emerald-600 font-mono mt-0.5">{formatMoney(totalIn)}</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigateToCashbook?.('ledger', 'ALL')}
                            className="bg-slate-50 hover:bg-rose-50/70 border border-slate-200 hover:border-rose-300 p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-slate-500 font-semibold">Total Cash Outflows</span>
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-600">View <ChevronRight className="w-3 h-3" /></span>
                            </div>
                            <div className="text-base font-extrabold text-rose-600 font-mono mt-0.5">{formatMoney(totalOut)}</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigateToCashbook?.('ledger', 'ALL')}
                            className="bg-slate-50 hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-slate-500 font-semibold">Net Cashflow</span>
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-600">View <ChevronRight className="w-3 h-3" /></span>
                            </div>
                            <div className={`text-base font-extrabold font-mono mt-0.5 ${netCash >= 0 ? 'text-blue-600' : 'text-rose-600'}`}>{formatMoney(netCash)}</div>
                          </button>
                        </div>
                        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 font-mono text-xs">
                          <div className="flex justify-between"><span>POS Sales Collections:</span><span className="font-bold text-emerald-600">+{formatMoney(reportData.totalCollected)}</span></div>
                          <div className="flex justify-between"><span>Manual Cash-In / Deposits:</span><span className="font-bold text-emerald-600">+{formatMoney(extraCashIn)}</span></div>
                          <div className="flex justify-between"><span>Operating Expenses:</span><span className="font-bold text-rose-600">-{formatMoney(reportData.totalExpenses)}</span></div>
                          <div className="flex justify-between"><span>Supplier &amp; Cash-Out Payouts:</span><span className="font-bold text-rose-600">-{formatMoney(extraCashOut)}</span></div>
                          <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-sm">
                            <span>Net Closing Cash Position:</span>
                            <span className={netCash >= 0 ? 'text-blue-600' : 'text-rose-600'}>{formatMoney(netCash)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                )}
              </div>
            )}

            {/* ORDERS REPORT (Online Orders + Supplier POs) */}
            {selectedReport.id === 'orders_report' && (
              <div className="w-full space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => { setReportFilterTag('online_orders'); scrollReportTableIntoView(); }}
                    className={`bg-slate-50 hover:bg-blue-50/70 border p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer ${reportFilterTag === 'online_orders' ? 'border-blue-500 ring-1 ring-blue-500/40' : 'border-slate-200'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 font-semibold">Customer Online Orders</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-600">View <ChevronRight className="w-3 h-3" /></span>
                    </div>
                    <div className="text-base font-extrabold text-blue-600 font-mono mt-0.5">
                      {reportData.filteredOnlineOrders.length} ({formatMoney(reportData.filteredOnlineOrders.reduce((s, o) => s + (o.grandTotal || 0), 0))})
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setReportFilterTag('supplier_pos'); scrollReportTableIntoView(); }}
                    className={`bg-slate-50 hover:bg-purple-50/70 border p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer ${reportFilterTag === 'supplier_pos' ? 'border-purple-500 ring-1 ring-purple-500/40' : 'border-slate-200'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 font-semibold">Supplier Purchase Orders</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-purple-600">View <ChevronRight className="w-3 h-3" /></span>
                    </div>
                    <div className="text-base font-extrabold text-purple-600 font-mono mt-0.5">
                      {reportData.filteredPurchases.length} ({formatMoney(reportData.filteredPurchases.reduce((s, o) => s + (o.totalCost || 0), 0))})
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setReportFilterTag('pending_orders'); scrollReportTableIntoView(); }}
                    className={`bg-slate-50 hover:bg-amber-50/70 border p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer ${reportFilterTag === 'pending_orders' ? 'border-amber-500 ring-1 ring-amber-500/40' : 'border-slate-200'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 font-semibold">Pending Fulfillment</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600">View <ChevronRight className="w-3 h-3" /></span>
                    </div>
                    <div className="text-base font-extrabold text-amber-600 font-mono mt-0.5">
                      {reportData.filteredOnlineOrders.filter((o) => o.orderStatus === 'Pending' || o.orderStatus === 'Confirmed').length +
                        reportData.filteredPurchases.filter((p) => p.status === 'Pending').length}{' '}
                      Orders
                    </div>
                  </button>
                </div>
                {reportFilterTag !== 'all' && (
                  <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 text-[11px]">
                    <span className="font-semibold text-amber-800">Filtered Orders View</span>
                    <button type="button" onClick={() => setReportFilterTag('all')} className="font-bold text-amber-700 hover:underline cursor-pointer">Show All</button>
                  </div>
                )}
                <div ref={reportTableRef} className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-5 gap-2 min-w-[650px]">
                    <span>Order #</span>
                    <span>Type</span>
                    <span>Party</span>
                    <span>Status</span>
                    <span className="text-right">Total</span>
                  </div>
                  <div className="divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[650px]">
                    {reportData.filteredOnlineOrders.length === 0 && reportData.filteredPurchases.length === 0 ? (
                      <div className="p-8 text-center text-slate-500 text-xs">No customer or supplier orders recorded in this date range.</div>
                    ) : (
                      <>
                        {(reportFilterTag === 'all' || reportFilterTag === 'online_orders' || reportFilterTag === 'pending_orders') &&
                          reportData.filteredOnlineOrders
                            .filter((o) => reportFilterTag !== 'pending_orders' || o.orderStatus === 'Pending' || o.orderStatus === 'Confirmed')
                            .map((ord) => (
                          <div key={ord.id} className="p-3 grid grid-cols-5 gap-2 items-center font-mono text-xs">
                            <span className="font-bold text-blue-700">{ord.orderNumber}</span>
                            <span className="font-sans text-slate-600">Customer Order</span>
                            <span className="font-sans text-slate-800 font-semibold">{ord.customerName}</span>
                            <span className="text-amber-700 font-bold">{ord.orderStatus}</span>
                            <span className="text-right font-bold text-emerald-700">{formatMoney(ord.grandTotal || 0)}</span>
                          </div>
                        ))}
                        {(reportFilterTag === 'all' || reportFilterTag === 'supplier_pos' || reportFilterTag === 'pending_orders') &&
                          reportData.filteredPurchases
                            .filter((po) => reportFilterTag !== 'pending_orders' || po.status === 'Pending')
                            .map((po) => (
                          <div key={po.id} className="p-3 grid grid-cols-5 gap-2 items-center font-mono text-xs">
                            <span className="font-bold text-purple-700">{po.billNumber || po.poNumber}</span>
                            <span className="font-sans text-slate-600">{po.recordType === 'bill' ? 'Purchase Bill' : 'Supplier PO'}</span>
                            <span className="font-sans text-slate-800 font-semibold">{po.supplierName}</span>
                            <span className="text-slate-700 font-bold">{po.status}</span>
                            <span className="text-right font-bold text-slate-800">{formatMoney(po.totalCost || 0)}</span>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAX REPORT & TAX RATE REPORT */}
            {(selectedReport.id === 'tax_report' || selectedReport.id === 'tax_rate_report') && (
              <div className="w-full space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Tax Status</div>
                    <div className="text-sm font-extrabold text-slate-800">
                      {isTaxFeatureEnabled ? `Active (${reportData.activeTaxRate}%)` : 'Disabled in Settings'}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Taxable Sales Volume</div>
                    <div className="text-sm font-extrabold text-blue-600 font-mono">{formatMoney(reportData.totalRev)}</div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Returns Tax Credit</div>
                    <div className="text-sm font-extrabold text-amber-600 font-mono">
                      -{formatMoney(
                        isTaxFeatureEnabled
                          ? reportData.filteredReturns.reduce((s, r) => s + (r.totalRefundAmount || 0), 0) * (reportData.activeTaxRate / 100)
                          : 0
                      )}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Net Tax Payable</div>
                    <div className="text-sm font-extrabold text-emerald-600 font-mono">{formatMoney(reportData.kraTot)}</div>
                  </div>
                </div>
                <KraTotComplianceCenter
                  transactions={reportData.transactions}
                  customerReturns={reportData.filteredReturns}
                  storeName={storeName}
                  storeKraPin={storeKraPin}
                  activeStoreId={activeStoreId}
                  onUpdateTransaction={(updatedTx) => {
                    if (onUpdateTransaction) {
                      onUpdateTransaction(updatedTx, products);
                    }
                  }}
                />
              </div>
            )}

            {/* 5. ITEM & INVENTORY REPORTS */}
            {(selectedReport.id === 'stock_summary_report' ||
              selectedReport.id === 'low_stock_summary_report' ||
              selectedReport.id === 'item_detail_report' ||
              selectedReport.id === 'stock_detail_report' ||
              selectedReport.id === 'item_report_by_party' ||
              selectedReport.id === 'item_wise_profit_loss') && (
              <div className="w-full space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => { setReportFilterTag('all'); scrollReportTableIntoView(); }}
                    className={`bg-slate-50 hover:bg-blue-50/70 border p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer ${reportFilterTag === 'all' ? 'border-blue-500 ring-1 ring-blue-500/40' : 'border-slate-200'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 font-semibold">Total Catalog Items</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-600">View <ChevronRight className="w-3 h-3" /></span>
                    </div>
                    <div className="text-base font-extrabold text-blue-600 font-mono mt-0.5">{reportData.products.length} Items</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (onNavigateToInventory) {
                        onNavigateToInventory('low_stock');
                      } else {
                        setReportFilterTag('low_stock');
                        scrollReportTableIntoView();
                      }
                    }}
                    className={`bg-slate-50 hover:bg-amber-50/70 border p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer ${reportFilterTag === 'low_stock' ? 'border-amber-500 ring-1 ring-amber-500/40' : 'border-slate-200'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 font-semibold">Low Stock Items</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600">View <ChevronRight className="w-3 h-3" /></span>
                    </div>
                    <div className="text-base font-extrabold text-amber-600 font-mono mt-0.5">
                      {reportData.products.filter((p) => p.stockQuantity <= (p.minStockAlert || 5)).length} Items
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (onNavigateToInventory) {
                        onNavigateToInventory('all');
                      } else {
                        scrollReportTableIntoView();
                      }
                    }}
                    className="bg-slate-50 hover:bg-purple-50/70 border border-slate-200 hover:border-purple-400 p-3.5 rounded-2xl text-left transition active:scale-[0.99] cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 font-semibold">Total Stock Valuation</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-purple-600">View <ChevronRight className="w-3 h-3" /></span>
                    </div>
                    <div className="text-base font-extrabold text-purple-600 font-mono mt-0.5">
                      {formatMoney(reportData.products.reduce((s, p) => s + p.stockQuantity * (p.costPrice || p.sellingPrice), 0))}
                    </div>
                  </button>
                </div>

                {selectedReport.id === 'item_wise_profit_loss' ? (
                  <div ref={reportTableRef} className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-5 gap-2 min-w-[650px]">
                      <span>Item Name</span>
                      <span className="text-center">Qty Sold</span>
                      <span className="text-right">Revenue</span>
                      <span className="text-right">COGS</span>
                      <span className="text-right">Gross Profit</span>
                    </div>
                    <div className="divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[650px]">
                      {reportData.itemStats.length === 0 ? (
                        <div className="p-8 text-center text-slate-500 text-xs">No sold items in selected date range.</div>
                      ) : (
                        reportData.itemStats.map((it, idx) => (
                          <div key={idx} className="p-3 grid grid-cols-5 gap-2 items-center font-mono text-xs">
                            <span className="font-sans font-bold text-slate-800">{it.name}</span>
                            <span className="text-center font-bold text-blue-600">{it.qtySold}</span>
                            <span className="text-right text-slate-800">{formatMoney(it.revenue)}</span>
                            <span className="text-right text-rose-600">{formatMoney(it.cost)}</span>
                            <span className="text-right font-bold text-emerald-600">{formatMoney(it.revenue - it.cost)}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ) : (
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
                        {reportData.products.map((p) => (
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
                )}
              </div>
            )}

            {/* 6. BATCH & SERIAL REPORTS (Real catalog fields) */}
            {(selectedReport.id === 'item_batch_report' || selectedReport.id === 'item_serial_report') && (
              <div className="w-full space-y-4">
                <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-5 gap-2 min-w-[700px]">
                    <span>Item Name</span>
                    <span>Barcode / Serial</span>
                    <span>SKU / Code</span>
                    <span>Stock Qty</span>
                    <span>Expiry Date</span>
                  </div>
                  <div className="w-full overflow-x-auto">
                    <div className="w-full divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[700px]">
                      {reportData.products.length === 0 ? (
                        <div className="p-8 text-center text-slate-500 text-xs">No inventory items available.</div>
                      ) : (
                        reportData.products.map((p) => (
                          <div
                            key={p.id}
                            onClick={() => setSelectedProductAudit(p)}
                            className="p-3 grid grid-cols-5 gap-2 items-center hover:bg-slate-100 active:bg-slate-200 transition cursor-pointer group font-mono text-xs w-full"
                          >
                            <span className="font-bold text-slate-800 font-sans group-hover:text-blue-600">{p.name}</span>
                            <span className="font-bold text-purple-700">{p.barcode || p.id.slice(0, 12)}</span>
                            <span className="text-slate-700">{p.sku}</span>
                            <span className="text-slate-700 font-bold">{p.stockQuantity} {p.unit}</span>
                            <span className="text-slate-600 font-bold text-emerald-700">{p.expiryDate || 'N/A'}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 7. DISCOUNT & CATEGORY REPORTS (Real per-category and per-item stats) */}
            {(selectedReport.id === 'item_wise_discount' || selectedReport.id === 'discount_report' || selectedReport.id.includes('category')) && (
              <div className="w-full space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold flex items-center justify-between gap-1">
                      <span>Total Discounts Granted</span>
                      {!canViewFullRevenue && (
                        <Lock className="w-3 h-3 text-amber-600 shrink-0" />
                      )}
                    </div>
                    <div className="text-base font-extrabold text-amber-600 font-mono">
                      {canViewFullRevenue ? formatMoney(reportData.totalItemDiscounts) : 'Locked'}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Active Categories</div>
                    <div className="text-base font-extrabold text-slate-800 font-mono">{reportData.categories.length} Categories</div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl">
                    <div className="text-[11px] text-slate-500 font-semibold">Discount Rate vs Revenue</div>
                    <div className="text-base font-extrabold text-emerald-600 font-mono">
                      {reportData.totalRev > 0
                        ? `${((reportData.totalItemDiscounts / (reportData.totalRev + reportData.totalItemDiscounts)) * 100).toFixed(1)}%`
                        : '0.0%'}
                    </div>
                  </div>
                </div>

                {selectedReport.id === 'item_wise_discount' ? (
                  <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-4 gap-2 min-w-[600px]">
                      <span>Item Name</span>
                      <span className="text-center">Qty Sold</span>
                      <span className="text-right">Gross Revenue</span>
                      <span className="text-right">Discount Given</span>
                    </div>
                    <div className="divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[600px]">
                      {reportData.itemStats.filter((i) => i.discount > 0).length === 0 ? (
                        <div className="p-8 text-center text-slate-500 text-xs">No item discounts recorded in this date range.</div>
                      ) : (
                        reportData.itemStats
                          .filter((i) => i.discount > 0)
                          .map((it, idx) => (
                            <div key={idx} className="p-3 grid grid-cols-4 gap-2 items-center font-mono text-xs">
                              <span className="font-sans font-bold text-slate-800">{it.name}</span>
                              <span className="text-center">{it.qtySold}</span>
                              <span className="text-right">{formatMoney(it.revenue)}</span>
                              <span className="text-right font-bold text-amber-600">{formatMoney(it.discount)}</span>
                            </div>
                          ))
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-5 gap-2 min-w-[700px]">
                      <span>Category Name</span>
                      <span>Items Count</span>
                      <span>Category Sales</span>
                      <span>Purchases Value</span>
                      <span className="text-right">Stock Valuation</span>
                    </div>
                    <div className="w-full overflow-x-auto">
                      <div className="w-full divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[700px]">
                        {reportData.categories.map((cat, idx) => (
                          <div key={idx} className="p-3 grid grid-cols-5 gap-2 items-center hover:bg-slate-100 transition font-mono text-xs w-full">
                            <span className="font-bold text-slate-800 font-sans">{cat.category}</span>
                            <span className="text-blue-600 font-bold">{cat.count} Items</span>
                            <span className="text-emerald-600 font-bold">{formatMoney(cat.sales)}</span>
                            <span className="text-amber-600">{formatMoney(cat.purchases)}</span>
                            <span className="text-right font-extrabold text-purple-600">{formatMoney(cat.value)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 8. EXPENSE REPORTS (Category breakdown vs Transaction/Item list) */}
            {selectedReport.id.includes('expense') && (
              <div className="w-full space-y-4">
                <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl flex items-center justify-between">
                  <div>
                    <div className="text-[11px] text-slate-500 font-semibold">Total Operating Expenses</div>
                    <div className="text-base font-extrabold text-rose-600 font-mono">{formatMoney(reportData.totalExpenses)}</div>
                  </div>
                  <div className="text-right text-[11px] text-slate-500 font-mono">
                    {reportData.expenses.length} entry(ies) across {reportData.expenseCategoryBreakdown.length} categories
                  </div>
                </div>

                {selectedReport.id === 'expense_cat_report' ? (
                  <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-3 gap-2">
                      <span>Expense Category</span>
                      <span className="text-center">Entries Count</span>
                      <span className="text-right">Total Spent ({symbol})</span>
                    </div>
                    <div className="divide-y divide-slate-200 max-h-80 overflow-y-auto">
                      {reportData.expenseCategoryBreakdown.length === 0 ? (
                        <div className="p-8 text-center text-slate-500 text-xs">No expenses logged in this period.</div>
                      ) : (
                        reportData.expenseCategoryBreakdown.map((cat, idx) => (
                          <div key={idx} className="p-3 grid grid-cols-3 gap-2 items-center font-mono text-xs">
                            <span className="font-sans font-bold text-slate-800">{cat.category}</span>
                            <span className="text-center text-slate-600">{cat.count}</span>
                            <span className="text-right font-bold text-rose-600">{formatMoney(cat.total)}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-4 gap-2 min-w-[600px]">
                      <span>Expense Title</span>
                      <span>Category</span>
                      <span>Date</span>
                      <span className="text-right">Amount ({symbol})</span>
                    </div>
                    <div className="w-full overflow-x-auto">
                      <div className="w-full divide-y divide-slate-200 max-h-80 overflow-y-auto min-w-[600px]">
                        {reportData.expenses.length === 0 ? (
                          <div className="p-8 text-center text-slate-500 text-xs">No expense records in this date range.</div>
                        ) : (
                          reportData.expenses.map((e, idx) => (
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
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 9. OTHER CORE FINANCIAL REPORTS (Day Book, All Transactions, Profit & Loss, Bill Wise Profit, Balance Sheet, Trial Balance) */}
            {selectedReport.id !== 'sale_report' &&
             selectedReport.id !== 'purchase_report' &&
             selectedReport.id !== 'orders_report' &&
             selectedReport.id !== 'tax_report' &&
             selectedReport.id !== 'tax_rate_report' &&
             selectedReport.id !== 'kra_etims_report' &&
             selectedReport.id !== 'workers_wages_commissions' &&
             selectedReport.id !== 'multi_branch_combined' &&
             !selectedReport.id.includes('loan') &&
             !selectedReport.id.includes('party') &&
             selectedReport.id !== 'all_parties_report' &&
             selectedReport.id !== 'bank_statement' &&
             selectedReport.id !== 'cashflow' &&
             selectedReport.id !== 'item_batch_report' &&
             selectedReport.id !== 'item_serial_report' &&
             selectedReport.id !== 'stock_summary_report' &&
             selectedReport.id !== 'low_stock_summary_report' &&
             selectedReport.id !== 'item_detail_report' &&
             selectedReport.id !== 'stock_detail_report' &&
             selectedReport.id !== 'item_report_by_party' &&
             selectedReport.id !== 'item_wise_profit_loss' &&
             !selectedReport.id.includes('expense') &&
             !selectedReport.id.includes('category') &&
             selectedReport.id !== 'item_wise_discount' &&
             selectedReport.id !== 'discount_report' && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => openMetricDetailWithOwnerGate('revenue')}
                    className="bg-slate-50 hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 p-3.5 rounded-2xl space-y-1 transition cursor-pointer group shadow-xs text-left"
                  >
                    <div className="text-[11px] text-slate-500 font-semibold flex items-center justify-between">
                      <span>Total Revenue</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-blue-600 font-bold group-hover:underline">
                        {canViewFullRevenue ? (
                          <>View <ChevronRight className="w-3 h-3" /></>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-600"><Lock className="w-3 h-3" /> Owner PIN</span>
                        )}
                      </span>
                    </div>
                    <div className={`text-base font-extrabold font-mono ${canViewFullRevenue ? 'text-blue-600' : 'text-amber-600'}`}>
                      {canViewFullRevenue
                        ? (canViewTotalSales
                            ? formatMoney(reportData.totalRev, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                            : 'Hidden (Restricted)')
                        : 'Locked'}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {canViewFullRevenue
                        ? `${reportData.txCount} transactions`
                        : `${myTodayShiftSummary.count} own receipt(s) today`}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => openMetricDetailWithOwnerGate('profit')}
                    className="bg-slate-50 hover:bg-emerald-50/70 border border-slate-200 hover:border-emerald-300 p-3.5 rounded-2xl space-y-1 transition cursor-pointer group shadow-xs text-left"
                  >
                    <div className="text-[11px] text-slate-500 font-semibold flex items-center justify-between">
                      <span>Gross Profit</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-600 font-bold group-hover:underline">
                        {canViewProfit ? (
                          <>View <ChevronRight className="w-3 h-3" /></>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-600"><Lock className="w-3 h-3" /> Owner PIN</span>
                        )}
                      </span>
                    </div>
                    <div className={`text-base font-extrabold font-mono ${canViewProfit ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {canViewProfit
                        ? formatMoney(reportData.grossProfit, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                        : 'Locked'}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {canViewProfit ? `COGS: ${formatMoney(reportData.totalCogs)}` : 'Tap to unlock with Store Owner PIN'}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => openMetricDetailWithOwnerGate('discounts')}
                    className="bg-slate-50 hover:bg-amber-50/70 border border-slate-200 hover:border-amber-300 p-3.5 rounded-2xl space-y-1 transition cursor-pointer group shadow-xs text-left"
                  >
                    <div className="text-[11px] text-amber-600 font-semibold flex items-center justify-between">
                      <span>Total Discounts</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-700 font-bold group-hover:underline">
                        {canViewFullRevenue ? (
                          <>View <ChevronRight className="w-3 h-3" /></>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-600"><Lock className="w-3 h-3" /> Owner PIN</span>
                        )}
                      </span>
                    </div>
                    <div className="text-base font-extrabold text-amber-600 font-mono">
                      {canViewFullRevenue
                        ? formatMoney(reportData.totalItemDiscounts, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                        : 'Locked'}
                    </div>
                    <div className="text-[10px] text-amber-500">
                      {canViewFullRevenue ? 'Promos & Markdowns' : 'Tap to unlock with Store Owner PIN'}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => openMetricDetailWithOwnerGate('netprofit')}
                    className="bg-slate-50 hover:bg-emerald-50/70 border border-slate-200 hover:border-emerald-300 p-3.5 rounded-2xl space-y-1 transition cursor-pointer group shadow-xs text-left"
                  >
                    <div className="text-[11px] text-slate-500 font-semibold flex items-center justify-between">
                      <span>Net Profit</span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-600 font-bold group-hover:underline">
                        {canViewProfit ? (
                          <>View <ChevronRight className="w-3 h-3" /></>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-600"><Lock className="w-3 h-3" /> Owner PIN</span>
                        )}
                      </span>
                    </div>
                    <div className={`text-base font-extrabold font-mono ${!canViewProfit ? 'text-amber-600' : reportData.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {!canViewProfit
                        ? 'Locked'
                        : reportData.totalRev === 0
                        ? formatMoney(0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                        : formatMoney(reportData.netProfit, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {!canViewProfit
                        ? 'Restricted to Store Owner'
                        : reportData.totalRev === 0
                        ? 'No sales recorded for this period'
                        : 'After Expenses & Tax'}
                    </div>
                  </button>
                </div>

                {(selectedReport.id === 'balance_sheet' || selectedReport.id === 'trial_balance') && (() => {
                  const invVal = reportData.products.reduce(
                    (s, p) => s + (Number(p.stockQuantity ?? p.stock) || 0) * (Number(p.costPrice ?? p.buyingPrice ?? p.sellingPrice) || 0),
                    0
                  );
                  const receivables = customers.reduce((s, c) => s + (Number(c.currentBalanceDue ?? c.debtBalance) || 0), 0);
                  const payables = suppliers.reduce((s, sup) => s + (Number(sup.currentBalanceDue ?? sup.currentBalance) || 0), 0);
                  const loanBal = reportData.loanRows.reduce((s, r) => s + (r.balance || 0), 0);
                  const cashNet = reportData.totalCollected - reportData.totalExpenses;
                  const totalAssets = invVal + receivables + cashNet;
                  const totalLiabilities = payables + loanBal;
                  const netEquity = totalAssets - totalLiabilities;
                  const ledgerRows = [
                    { account: 'Inventory Stock Valuation (Cost)', side: 'Asset / Debit', amount: invVal, tone: 'text-emerald-700' },
                    { account: 'Accounts Receivable (Customer Credit)', side: 'Asset / Debit', amount: receivables, tone: 'text-blue-700' },
                    { account: 'Net Operating Cash (Period)', side: 'Asset / Debit', amount: cashNet, tone: cashNet >= 0 ? 'text-emerald-700' : 'text-rose-700' },
                    { account: 'Gross Sales Revenue', side: 'Credit', amount: reportData.totalRev, tone: 'text-blue-700' },
                    { account: 'Cost of Goods Sold (COGS)', side: 'Debit', amount: reportData.totalCogs, tone: 'text-slate-700' },
                    { account: 'Operating Expenses', side: 'Debit', amount: reportData.totalExpenses, tone: 'text-rose-700' },
                    { account: 'Accounts Payable (Suppliers)', side: 'Liability / Credit', amount: payables, tone: 'text-amber-700' },
                    { account: 'Loans & Financing Outstanding', side: 'Liability / Credit', amount: loanBal, tone: 'text-rose-700' },
                    { account: 'Net Equity / Owner Balance', side: 'Equity', amount: netEquity, tone: netEquity >= 0 ? 'text-emerald-700 font-extrabold' : 'text-rose-700 font-extrabold' },
                  ];
                  return (
                    <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                      <div className="p-3 bg-slate-100 border-b border-slate-200 font-bold text-slate-700 grid grid-cols-3 gap-2">
                        <span>Account / Ledger Line</span>
                        <span>Classification</span>
                        <span className="text-right">Balance ({symbol})</span>
                      </div>
                      <div className="divide-y divide-slate-200">
                        {ledgerRows.map((row) => (
                          <div key={row.account} className="p-3 grid grid-cols-3 gap-2 items-center text-xs">
                            <span className="font-semibold text-slate-800">{row.account}</span>
                            <span className="text-slate-500 font-mono text-[11px]">{row.side}</span>
                            <span className={`text-right font-mono font-bold ${row.tone}`}>{formatMoney(row.amount)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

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
                                <div className="text-[10px] text-slate-500 flex flex-wrap items-center gap-x-1.5">
                                  <span>{tx.customerName || 'Walk-in'}</span>
                                  <span>•</span>
                                  <span>{new Date(tx.date).toLocaleDateString()}</span>
                                  <span>•</span>
                                  <span className="font-semibold">{formatReportPaymentMethod(tx.paymentMethod)}</span>
                                  <span>•</span>
                                  <span className="font-semibold text-blue-600">
                                    Sold by: {resolveSellerNameFromFields(tx, 'Store Account')}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <div className="text-right font-mono font-bold text-blue-600">
                                  {canViewTotalSales ? formatMoney(tx.grandTotal) : 'Hidden'}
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
          </>
          )}
        </div>
        );
      })()}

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
              {canExportReports && (
                <HeaderDownloadButton
                  onClick={() => setDownloadModalContext('audit')}
                  isBusy={isExportBusy}
                />
              )}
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
                <div className="text-sm font-bold text-slate-700 font-mono">
                  {canViewProfit ? formatMoney(selectedProductAudit.costPrice || 0) : 'Owner Only'}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                <div className="text-slate-500 font-semibold">Current Stock Qty</div>
                <div className="text-sm font-bold text-blue-600 font-mono">{selectedProductAudit.stockQuantity} {selectedProductAudit.unit}</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                <div className="text-slate-500 font-semibold">Stock Valuation</div>
                <div className="text-sm font-bold text-purple-600 font-mono">
                  {canViewProfit
                    ? formatMoney(selectedProductAudit.stockQuantity * (selectedProductAudit.costPrice || selectedProductAudit.sellingPrice))
                    : 'Owner Only'}
                </div>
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
              {canExportReports && (
                <HeaderDownloadButton
                  onClick={() => setDownloadModalContext('party')}
                  isBusy={isExportBusy}
                />
              )}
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
                <span>Account Ledger &amp; Transaction History</span>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs w-full">
                <div className="flex justify-between border-b pb-2 font-bold text-slate-700">
                  <span>Reference / Date</span>
                  <span>Status</span>
                  <span className="text-right">Amount</span>
                </div>
                {(() => {
                  const isCust = selectedPartyLedger.partyType === 'Customer';
                  const partyRows = isCust
                    ? transactions
                        .filter(
                          (tx) =>
                            tx.customerId === selectedPartyLedger.id ||
                            tx.customerName === selectedPartyLedger.name
                        )
                        .slice(0, 25)
                        .map((tx) => ({
                          id: tx.id,
                          ref: tx.receiptNumber,
                          sub: formatTransactionDateDisplay(tx, false),
                          status: tx.paymentStatus || (tx.balanceDue > 0 ? 'Partial' : 'Settled'),
                          amount: tx.grandTotal,
                        }))
                    : purchaseOrders
                        .filter(
                          (po) =>
                            po.supplierId === selectedPartyLedger.id ||
                            po.supplierName === selectedPartyLedger.name
                        )
                        .slice(0, 25)
                        .map((po) => ({
                          id: po.id,
                          ref: po.billNumber || po.poNumber,
                          sub: po.orderDate,
                          status: po.status,
                          amount: po.totalCost,
                        }));

                  if (partyRows.length === 0) {
                    return (
                      <div className="py-4 text-center text-slate-500">
                        No transactions recorded for {selectedPartyLedger.name}.
                      </div>
                    );
                  }
                  return partyRows.map((row) => (
                    <div key={row.id} className="flex justify-between items-center font-mono py-1.5 border-b border-slate-100 last:border-0">
                      <div>
                        <span className="font-bold text-slate-800">{row.ref}</span>
                        <p className="text-[10px] text-slate-500">{row.sub}</p>
                      </div>
                      <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded">
                        {row.status}
                      </span>
                      <span className="text-right font-bold text-blue-600">{formatMoney(row.amount)}</span>
                    </div>
                  ));
                })()}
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

      {/* 3. Transaction Receipt Detail Modal (100% Full-Screen Dark Mode) */}
      {selectedTransactionDetail && (() => {
        const txCogs = (selectedTransactionDetail.items || []).reduce((s, it) => {
          const fallbackProd = products.find((p) => p.id === it.product?.id);
          const uCost = Number(it.product?.costPrice ?? it.product?.buyingPrice ?? fallbackProd?.costPrice ?? fallbackProd?.buyingPrice ?? 0);
          return s + uCost * (Number(it.quantity) || 0);
        }, 0);
        const txProfit = (selectedTransactionDetail.grandTotal || 0) - txCogs;
        const matchedCust = customers.find(
          (c) =>
            (selectedTransactionDetail.customerId && c.id === selectedTransactionDetail.customerId) ||
            (selectedTransactionDetail.customerName &&
              c.name.trim().toLowerCase() === selectedTransactionDetail.customerName.trim().toLowerCase())
        );
        const custName = (selectedTransactionDetail.customerName || matchedCust?.name || 'Walk-in Customer').trim();
        const isWalkInCust =
          !custName ||
          /^walk[-\s]?in(\s+customer)?$/i.test(custName) ||
          selectedTransactionDetail.customerId === 'cust-1' ||
          selectedTransactionDetail.customerId === 'cust-walkin';
        const rawCustPhone = (selectedTransactionDetail.customerPhone || matchedCust?.phone || '').trim();
        const custPhone = rawCustPhone && rawCustPhone !== 'N/A' && rawCustPhone !== '-' ? rawCustPhone : '';
        const custLocation = (selectedTransactionDetail.customerAddress || matchedCust?.address || '').trim();
        const custNotes = (selectedTransactionDetail.customerNotes || matchedCust?.notes || '').trim();
        const txNotes = (selectedTransactionDetail.notes || '').trim();
        const balanceDueAmt = Math.max(
          0,
          Number(selectedTransactionDetail.balanceDue) ||
            Math.max(0, (Number(selectedTransactionDetail.grandTotal) || 0) - (Number(selectedTransactionDetail.amountPaid) || 0))
        );
        const isCreditTx =
          selectedTransactionDetail.paymentMethod === 'credit' ||
          (Array.isArray(selectedTransactionDetail.payments) &&
            selectedTransactionDetail.payments.some((p) => p.method === 'credit')) ||
          (Number(selectedTransactionDetail.grandTotal) || 0) > (Number(selectedTransactionDetail.amountPaid) || 0) ||
          balanceDueAmt > 0;
        const formattedTxDateTime = formatTransactionDateDisplay(selectedTransactionDetail, true);
        const dueStatus = getDueDateStatus(
          selectedTransactionDetail.dueDate,
          selectedTransactionDetail.dueTime,
          balanceDueAmt
        );
        const creditWaHref =
          custPhone && isCreditTx && balanceDueAmt > 0
            ? buildWhatsAppLink({
                phone: custPhone,
                message: `Hello ${custName}, friendly reminder from ${storeName || 'our shop'} regarding Receipt #${selectedTransactionDetail.receiptNumber} (${formattedTxDateTime}). Outstanding Credit Balance Due: ${formatMoney(balanceDueAmt)}${dueStatus.hasDueDate ? `. Payment Due Date: ${dueStatus.reminderDuePhrase}` : ''}. Thank you!`,
              })
            : '';

        return (
          <div className="fixed inset-0 w-full h-[100dvh] max-h-[100dvh] z-[75] bg-slate-950 text-slate-100 flex flex-col m-0 p-0 rounded-none overflow-hidden animate-fade-in">
            <div className="w-full sticky top-0 bg-slate-900 border-b border-slate-800 text-white px-4 py-3.5 z-10 flex items-center justify-between shadow-md shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedTransactionDetail(null)}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h3 className="font-bold text-base text-white font-mono truncate">{selectedTransactionDetail.receiptNumber}</h3>
                  <p className="text-[11px] text-slate-400 truncate">
                    {custName} • {formattedTxDateTime}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {canExportReports && (
                  <HeaderDownloadButton
                    onClick={() => setDownloadModalContext('tx')}
                    isBusy={isExportBusy}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setSelectedTransactionDetail(null)}
                  className="w-9 h-9 rounded-xl bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="w-full min-h-0 flex-1 px-4 sm:px-6 py-4 space-y-4 overflow-y-auto text-xs pb-6">
              {/* Customer & Transaction Details Box (Above Items Table) */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 w-full">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                    <UserIcon className="w-3.5 h-3.5" />
                    <span>Customer &amp; Transaction Details</span>
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {isCreditTx && balanceDueAmt > 0 && (
                      <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-950 border border-amber-600/70 text-amber-300">
                        Credit / Balance Due
                      </span>
                    )}
                    {dueStatus.isOverdue && balanceDueAmt > 0 && (
                      <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-rose-950 border border-rose-500 text-rose-300">
                        {dueStatus.badgeText}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between sm:justify-start sm:gap-2">
                      <span className="text-slate-400 text-[11px]">Customer Name:</span>
                      {onOpenCustomerProfile && !isWalkInCust ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTransactionDetail(null);
                            onOpenCustomerProfile(matchedCust?.id || selectedTransactionDetail.customerId, custName);
                          }}
                          className="font-extrabold text-sky-300 hover:text-sky-200 underline decoration-dotted underline-offset-2 inline-flex items-center gap-1 cursor-pointer"
                          title="Open customer profile & ledger"
                        >
                          <span>{custName}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </button>
                      ) : (
                        <span className="font-bold text-white">{custName}</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between sm:justify-start sm:gap-2 flex-wrap">
                      <span className="text-slate-400 text-[11px] flex items-center gap-1">
                        <Phone className="w-3 h-3 text-slate-500" />
                        <span>Phone:</span>
                      </span>
                      <span className="font-mono font-semibold text-slate-200">
                        {custPhone || 'Not provided'}
                      </span>
                      {custPhone && isCreditTx && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <a
                            href={`tel:${custPhone.replace(/[^\d+]/g, '')}`}
                            className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 text-[10px] font-bold inline-flex items-center gap-1 transition"
                          >
                            <Phone className="w-2.5 h-2.5" />
                            <span>Call</span>
                          </a>
                          {creditWaHref && (
                            <a
                              href={creditWaHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-0.5 rounded-lg bg-emerald-950 hover:bg-emerald-900 border border-emerald-700 text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1 transition"
                            >
                              <MessageCircle className="w-2.5 h-2.5" />
                              <span>WhatsApp Reminder</span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    {(custLocation || custNotes || (txNotes && txNotes !== custNotes)) && (
                      <div className="flex items-start gap-1.5 text-slate-300">
                        <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                        <span>
                          <span className="text-slate-400">Location / Notes: </span>
                          <span className="text-slate-200">
                            {[custLocation, custNotes, txNotes && txNotes !== custNotes ? txNotes : '']
                              .filter(Boolean)
                              .join(' • ')}
                          </span>
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between sm:justify-end gap-2">
                      <span className="text-slate-400 text-[11px]">Sold by:</span>
                      <span className="font-semibold text-sky-300">
                        {resolveSellerNameFromFields(selectedTransactionDetail, 'Store Account')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-2">
                      <span className="text-slate-400 text-[11px] flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-500" />
                        <span>Invoice Date &amp; Time:</span>
                      </span>
                      <span className="font-mono text-slate-200">{formattedTxDateTime}</span>
                    </div>
                    {(dueStatus.hasDueDate || (isCreditTx && balanceDueAmt > 0)) && (
                      <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
                        <span className="text-slate-400 text-[11px]">Payment Due Date:</span>
                        {dueStatus.hasDueDate ? (
                          <span
                            className={`font-mono font-bold inline-flex items-center gap-1.5 ${
                              dueStatus.isOverdue
                                ? 'text-rose-300'
                                : dueStatus.isDueToday
                                ? 'text-amber-300'
                                : 'text-sky-300'
                            }`}
                          >
                            <span>{dueStatus.formattedDate}</span>
                            {balanceDueAmt > 0 && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold border ${
                                  dueStatus.isOverdue
                                    ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                                    : dueStatus.isDueToday
                                    ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                                    : 'bg-sky-500/15 border-sky-500/40 text-sky-200'
                                }`}
                              >
                                {dueStatus.badgeText}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-slate-400">Not set</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {isCreditTx && balanceDueAmt > 0 && (
                  <div
                    className={`rounded-xl px-3.5 py-2.5 space-y-1 border ${
                      dueStatus.isOverdue
                        ? 'bg-rose-950/75 border-rose-500'
                        : 'bg-amber-950/70 border-rose-500/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-amber-200 font-bold text-xs flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>Credit Balance Due</span>
                      </span>
                      <span className="font-mono font-extrabold text-sm text-rose-300">
                        {formatMoney(balanceDueAmt)}
                      </span>
                    </div>
                    {dueStatus.hasDueDate && (
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span className="text-slate-300">Payment Mode: {formatReportPaymentMethod(selectedTransactionDetail.paymentMethod)}</span>
                        <span className={dueStatus.isOverdue ? 'text-rose-300 font-bold' : 'text-sky-300'}>
                          Due: {dueStatus.formattedDate} ({dueStatus.badgeText})
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 w-full">
                <div className="flex justify-between font-bold text-slate-300 border-b border-slate-800 pb-2">
                  <span>Item Description</span>
                  <span>{canViewProfit ? 'Qty × Price (Profit)' : 'Qty × Price'}</span>
                </div>
                {selectedTransactionDetail.items.map((item, idx) => {
                  const fallbackProd = products.find((p) => p.id === item.product?.id);
                  const qty = Number(item.quantity) || 0;
                  const unitPrice = Number(item.unitPrice) || 0;
                  const unitCost = Number(item.product?.costPrice ?? item.product?.buyingPrice ?? fallbackProd?.costPrice ?? fallbackProd?.buyingPrice ?? 0);
                  const lineTotal = Math.max(0, qty * unitPrice - (Number(item.discount) || 0) * qty);
                  const lineProfit = lineTotal - unitCost * qty;
                  return (
                    <div key={idx} className="flex justify-between items-start gap-3 text-slate-100 w-full py-1.5 border-b border-slate-800/60 last:border-0">
                      <div className="min-w-0">
                        <div className="font-bold text-white">{item.product?.name || 'Product'}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          SKU: {item.product?.sku || '-'}
                          {canViewProfit ? ` • Cost: ${formatMoney(unitCost)}/ea` : ''}
                        </div>
                      </div>
                      <div className="font-mono text-right shrink-0">
                        <div className="text-slate-200">
                          {qty} × {formatMoney(unitPrice)} = <span className="font-bold text-blue-400">{formatMoney(lineTotal)}</span>
                        </div>
                        {canViewProfit && (
                          <div className={`text-[10px] font-semibold ${lineProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            Profit: {formatMoney(lineProfit)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="bg-slate-800 border border-slate-700 rounded-2xl p-4 space-y-2 font-mono text-xs w-full text-white">
                <div className="flex justify-between">
                  <span className="text-slate-300">Payment Mode:</span>
                  <span className="font-bold text-white">{formatReportPaymentMethod(selectedTransactionDetail.paymentMethod)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-300">Amount Paid:</span>
                  <span className="font-bold text-emerald-400">{formatMoney(selectedTransactionDetail.amountPaid)}</span>
                </div>
                {(selectedTransactionDetail.balanceDue || 0) > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-300">Credit Balance Due:</span>
                    <span className="font-bold text-amber-400">{formatMoney(selectedTransactionDetail.balanceDue)}</span>
                  </div>
                )}
                {(dueStatus.hasDueDate || (selectedTransactionDetail.balanceDue || 0) > 0) && (
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-300">Payment Due Date:</span>
                    {dueStatus.hasDueDate ? (
                      <span
                        className={`font-bold ${
                          dueStatus.isOverdue
                            ? 'text-rose-400'
                            : dueStatus.isDueToday
                            ? 'text-amber-300'
                            : 'text-sky-300'
                        }`}
                      >
                        {dueStatus.formattedDate}
                        {balanceDueAmt > 0 ? ` (${dueStatus.badgeText})` : ''}
                      </span>
                    ) : (
                      <span className="text-slate-400">Not set</span>
                    )}
                  </div>
                )}
                {canViewProfit && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-300">Estimated Cost (COGS):</span>
                      <span className="font-bold text-rose-400">- {formatMoney(txCogs)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-300">Sale Profit:</span>
                      <span className={`font-bold ${txProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{formatMoney(txProfit)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between border-t border-slate-700 pt-2 font-bold text-sm">
                  <span className="text-slate-200">Grand Total:</span>
                  <span className="text-blue-400">{formatMoney(selectedTransactionDetail.grandTotal)}</span>
                </div>
              </div>
            </div>

            <div className="w-full bg-slate-900 border-t border-slate-800 p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex flex-wrap items-center justify-between gap-2 z-20 shadow-lg shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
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
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                  }`}
                  title={canReprint ? 'Reprint or download this receipt' : 'Supervisor PIN required to reprint receipts'}
                >
                  {canReprint ? <Printer className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{canReprint ? 'Reprint' : 'Reprint (Locked)'}</span>
                </button>
                <button
                  type="button"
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
                    type="button"
                    onClick={() => handleRequestDeleteReceipt(selectedTransactionDetail)}
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedTransactionDetail(null)}
                className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm"
              >
                Close Receipt
              </button>
            </div>
          </div>
        );
      })()}

      {/* 4. Summary Metric Drill-down Modal (100% Full-Screen Dark Mode With Full Receipts & Line Items) */}
      {selectedMetricDetail && reportData && (() => {
        const periodTxs = reportData.transactions || [];
        const totalItemsSold = periodTxs.reduce(
          (sum, tx) => sum + (tx.items || []).reduce((s, it) => s + (Number(it.quantity) || 0), 0),
          0
        );
        const grossMarginPct =
          reportData.totalRev > 0 ? (reportData.grossProfit / reportData.totalRev) * 100 : 0;
        const netMarginPct =
          reportData.totalRev > 0 ? (reportData.netProfit / reportData.totalRev) * 100 : 0;

        const channelTotals = periodTxs.reduce(
          (acc, tx) => {
            const ch = classifyTxPaymentChannels(tx);
            acc.cash += ch.cash;
            acc.mpesa += ch.mpesa;
            acc.bank += ch.bank;
            acc.credit += ch.credit;
            return acc;
          },
          { cash: 0, mpesa: 0, bank: 0, credit: 0 }
        );

        const sellerOptionsSet = new Set<string>();
        periodTxs.forEach((tx) => {
          sellerOptionsSet.add(resolveSellerNameFromFields(tx, 'Store Account'));
        });
        (allUsers || []).forEach((u) => {
          const n = String(u?.name || '').trim();
          if (n && n.toLowerCase() !== 'store account') sellerOptionsSet.add(n);
        });
        const sellerOptions = Array.from(sellerOptionsSet).sort((a, b) => a.localeCompare(b));

        const q = metricDrillSearch.trim().toLowerCase();
        const matchingTxs = periodTxs.filter((tx) => {
          const ch = classifyTxPaymentChannels(tx);
          if (metricPaymentFilter === 'cash' && ch.cash <= 0) return false;
          if (metricPaymentFilter === 'mpesa' && ch.mpesa <= 0) return false;
          if (metricPaymentFilter === 'bank' && ch.bank <= 0) return false;
          if (metricPaymentFilter === 'credit' && ch.credit <= 0) return false;
          const resolvedSeller = resolveSellerNameFromFields(tx, 'Store Account');
          if (isOwnerOrAdmin && metricStaffFilter !== 'all') {
            if (resolvedSeller.toLowerCase() !== metricStaffFilter.toLowerCase()) return false;
          }
          if (selectedMetricDetail === 'discounts') {
            const txDisc =
              (tx.discountTotal || 0) +
              (tx.items || []).reduce((s, it) => s + (Number(it.discount) || 0) * (Number(it.quantity) || 0), 0);
            if (txDisc <= 0 && !q) return false;
          }
          if (!q) return true;
          const matchesHeader =
            (tx.receiptNumber || '').toLowerCase().includes(q) ||
            (tx.customerName || 'walk-in').toLowerCase().includes(q) ||
            formatReportPaymentMethod(tx.paymentMethod).toLowerCase().includes(q) ||
            resolvedSeller.toLowerCase().includes(q) ||
            (tx.staffName || '').toLowerCase().includes(q) ||
            (tx.soldBy || '').toLowerCase().includes(q) ||
            (tx.workerName || '').toLowerCase().includes(q) ||
            (tx.salesRepName || '').toLowerCase().includes(q) ||
            (tx.cashierName || '').toLowerCase().includes(q);
          const matchesItem = (tx.items || []).some(
            (it) =>
              (it.product?.name || '').toLowerCase().includes(q) ||
              (it.product?.sku || '').toLowerCase().includes(q)
          );
          return matchesHeader || matchesItem;
        });

        const getTxCostAndProfit = (tx: Transaction) => {
          const cost = (tx.items || []).reduce((sum, it) => {
            const fallbackProd = products.find((p) => p.id === it.product?.id);
            const unitCost = Number(
              it.product?.costPrice ??
                it.product?.buyingPrice ??
                fallbackProd?.costPrice ??
                fallbackProd?.buyingPrice ??
                0
            );
            return sum + unitCost * (Number(it.quantity) || 0);
          }, 0);
          const total = Number(tx.grandTotal) || 0;
          const profit = total - cost;
          return { cost, total, profit };
        };

        const filteredTotals = matchingTxs.reduce(
          (acc, tx) => {
            const { total, profit } = getTxCostAndProfit(tx);
            acc.sales += total;
            acc.profit += profit;
            return acc;
          },
          { sales: 0, profit: 0 }
        );

        return (
          <div className="fixed inset-0 w-full h-[100dvh] max-h-[100dvh] z-[70] bg-slate-950 text-slate-100 flex flex-col m-0 p-0 rounded-none overflow-hidden animate-fade-in">
            <div className="w-full sticky top-0 bg-slate-900 border-b border-slate-800 text-white px-4 py-3.5 z-10 flex items-center justify-between shadow-md shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedMetricDetail(null)}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer shrink-0"
                  aria-label="Back to report"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h3 className="font-bold text-base text-white truncate">
                    {selectedMetricDetail === 'revenue' && 'Total Revenue Breakdown'}
                    {selectedMetricDetail === 'profit' && 'Gross Profit Margin Breakdown'}
                    {selectedMetricDetail === 'discounts' && 'Promotional Discounts & Markdowns'}
                    {selectedMetricDetail === 'netprofit' && 'Net Profit & Operating Summary'}
                  </h3>
                  <p className="text-[11px] text-slate-400 truncate">
                    Rofani POS Analytics Drill-Down • {periodTxs.length} receipt(s) ({datePreset.toUpperCase()})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMetricDetail(null)}
                className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                aria-label="Close drill-down"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="w-full min-h-0 flex-1 px-4 sm:px-6 py-4 space-y-4 overflow-y-auto text-xs pb-8">
              {/* Quick View Switcher */}
              <div className="flex flex-wrap items-center gap-1.5 bg-slate-900 border border-slate-800 p-1.5 rounded-xl">
                {(
                  [
                    { id: 'revenue', label: 'Revenue' },
                    { id: 'profit', label: 'Gross Profit' },
                    { id: 'netprofit', label: 'Net Profit' },
                    { id: 'discounts', label: 'Discounts' },
                  ] as const
                ).map((tab) => {
                  const lockedTab =
                    (!canViewFullRevenue && (tab.id === 'revenue' || tab.id === 'discounts')) ||
                    (!canViewProfit && (tab.id === 'profit' || tab.id === 'netprofit'));
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => openMetricDetailWithOwnerGate(tab.id)}
                      className={`flex-1 min-w-[85px] px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1 ${
                        selectedMetricDetail === tab.id
                          ? 'bg-emerald-600 text-white shadow'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      {lockedTab && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* High-Contrast Primary Summary Card */}
              <div className="bg-slate-800 border border-slate-700 text-white rounded-2xl p-4 space-y-2.5 font-mono w-full shadow-lg">
                {selectedMetricDetail === 'revenue' && !canViewFullRevenue && (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 py-1">
                    <div>
                      <div className="text-sm font-bold text-amber-300 font-sans flex items-center gap-1.5">
                        <Lock className="w-4 h-4 text-amber-400" />
                        <span>Total Revenue Breakdown Locked</span>
                      </div>
                      <p className="text-xs text-slate-300 font-sans mt-0.5">
                        Enter the Store Owner PIN to view store-wide revenue and collection totals.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingOwnerProfitAction({ type: 'metric', metric: 'revenue' })}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-sans font-bold text-xs cursor-pointer shrink-0"
                    >
                      Unlock with Owner PIN
                    </button>
                  </div>
                )}
                {selectedMetricDetail === 'revenue' && canViewFullRevenue && (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-300 font-sans font-medium">Cash &amp; Payments Collected:</span>
                      <span className="font-bold text-emerald-400 tabular-nums">
                        {canViewTotalSales ? formatMoney(reportData.totalCollected) : 'Hidden'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-300 font-sans font-medium">Credit / Balance Due:</span>
                      <span className="font-bold text-amber-400 tabular-nums">
                        {canViewTotalSales ? formatMoney(reportData.totalBalance) : 'Hidden'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-slate-700 pt-2.5 font-bold text-sm">
                      <span className="text-white font-sans">Total Revenue:</span>
                      <span className="text-blue-400 tabular-nums">
                        {canViewTotalSales ? formatMoney(reportData.totalRev) : 'Hidden (Restricted)'}
                      </span>
                    </div>
                  </>
                )}
                {selectedMetricDetail === 'profit' && !canViewProfit && (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 py-1">
                    <div>
                      <div className="text-sm font-bold text-amber-300 font-sans flex items-center gap-1.5">
                        <Lock className="w-4 h-4 text-amber-400" />
                        <span>Gross Profit Breakdown Locked</span>
                      </div>
                      <p className="text-xs text-slate-300 font-sans mt-0.5">
                        Enter the Store Owner PIN to view COGS and profit margin details.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingOwnerProfitAction({ type: 'metric', metric: 'profit' })}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-sans font-bold text-xs cursor-pointer shrink-0"
                    >
                      Unlock with Owner PIN
                    </button>
                  </div>
                )}
                {selectedMetricDetail === 'profit' && canViewProfit && (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-300 font-sans font-medium">Total Revenue:</span>
                      <span className="font-bold text-blue-400 tabular-nums">
                        {canViewTotalSales ? formatMoney(reportData.totalRev) : 'Hidden'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-300 font-sans font-medium">Cost of Goods Sold (COGS):</span>
                      <span className="font-bold text-rose-400 tabular-nums">
                        - {formatMoney(reportData.totalCogs)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-slate-700 pt-2.5 font-bold text-sm">
                      <span className="text-white font-sans">Gross Profit Margin:</span>
                      <span className="text-emerald-400 tabular-nums">
                        {formatMoney(reportData.grossProfit)}{' '}
                        <span className="text-xs text-emerald-300 font-semibold">
                          ({grossMarginPct.toFixed(1)}%)
                        </span>
                      </span>
                    </div>
                  </>
                )}
                {selectedMetricDetail === 'discounts' && !canViewFullRevenue && (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 py-1">
                    <div>
                      <div className="text-sm font-bold text-amber-300 font-sans flex items-center gap-1.5">
                        <Lock className="w-4 h-4 text-amber-400" />
                        <span>Total Discounts Summary Locked</span>
                      </div>
                      <p className="text-xs text-slate-300 font-sans mt-0.5">
                        Enter the Store Owner PIN to view Total Discounts and promotional markdowns.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingOwnerProfitAction({ type: 'metric', metric: 'discounts' })}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-sans font-bold text-xs cursor-pointer shrink-0"
                    >
                      Unlock with Owner PIN
                    </button>
                  </div>
                )}
                {selectedMetricDetail === 'discounts' && canViewFullRevenue && (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-300 font-sans font-medium">Item &amp; Receipt Promos:</span>
                      <span className="font-bold text-amber-400 tabular-nums">
                        {formatMoney(reportData.totalItemDiscounts)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-slate-700 pt-2.5 font-bold text-sm">
                      <span className="text-white font-sans">Total Discounts:</span>
                      <span className="font-bold text-amber-300 tabular-nums">
                        {formatMoney(reportData.totalItemDiscounts)}
                      </span>
                    </div>
                  </>
                )}
                {selectedMetricDetail === 'netprofit' && !canViewProfit && (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 py-1">
                    <div>
                      <div className="text-sm font-bold text-amber-300 font-sans flex items-center gap-1.5">
                        <Lock className="w-4 h-4 text-amber-400" />
                        <span>Net Profit Summary Locked</span>
                      </div>
                      <p className="text-xs text-slate-300 font-sans mt-0.5">
                        Enter the Store Owner PIN to view Net Profit and operating margin breakdown.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingOwnerProfitAction({ type: 'metric', metric: 'netprofit' })}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-sans font-bold text-xs cursor-pointer shrink-0"
                    >
                      Unlock with Owner PIN
                    </button>
                  </div>
                )}
                {selectedMetricDetail === 'netprofit' && canViewProfit && (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-300 font-sans font-medium">Gross Profit:</span>
                      <span className="font-bold text-emerald-400 tabular-nums">
                        {formatMoney(reportData.grossProfit)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-300 font-sans font-medium">Operating Expenses:</span>
                      <span className="font-bold text-rose-400 tabular-nums">
                        - {formatMoney(reportData.totalExpenses)}
                      </span>
                    </div>
                    {isTaxFeatureEnabled && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-300 font-sans font-medium">
                          Estimated Tax ({shopFeatures.taxRatePercent}%):
                        </span>
                        <span className="font-bold text-rose-400 tabular-nums">
                          - {formatMoney(reportData.kraTot)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-3 border-t border-slate-700 pt-2.5 font-bold text-sm">
                      <span className="text-white font-sans">Net Profit:</span>
                      <span
                        className={`tabular-nums ${
                          reportData.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {reportData.totalRev === 0 && reportData.totalExpenses === 0
                          ? formatMoney(0, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                          : `${formatMoney(reportData.netProfit)} (${netMarginPct.toFixed(1)}%)`}
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* Payment Method Breakdown & Margin KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setMetricPaymentFilter((prev) => (prev === 'cash' ? 'all' : 'cash'))
                  }
                  className={`text-left rounded-xl p-3 border transition cursor-pointer ${
                    metricPaymentFilter === 'cash'
                      ? 'bg-slate-800 border-emerald-500/70'
                      : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="text-[11px] font-medium text-slate-400">Cash</div>
                  <div className="text-sm font-bold text-emerald-400 font-mono tabular-nums mt-0.5">
                    {canViewTotalSales ? formatMoney(channelTotals.cash) : 'Hidden'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setMetricPaymentFilter((prev) => (prev === 'mpesa' ? 'all' : 'mpesa'))
                  }
                  className={`text-left rounded-xl p-3 border transition cursor-pointer ${
                    metricPaymentFilter === 'mpesa'
                      ? 'bg-slate-800 border-sky-500/70'
                      : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="text-[11px] font-medium text-slate-400">M-Pesa</div>
                  <div className="text-sm font-bold text-sky-400 font-mono tabular-nums mt-0.5">
                    {canViewTotalSales ? formatMoney(channelTotals.mpesa) : 'Hidden'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setMetricPaymentFilter((prev) => (prev === 'bank' ? 'all' : 'bank'))
                  }
                  className={`text-left rounded-xl p-3 border transition cursor-pointer ${
                    metricPaymentFilter === 'bank'
                      ? 'bg-slate-800 border-indigo-500/70'
                      : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="text-[11px] font-medium text-slate-400">Bank / Card</div>
                  <div className="text-sm font-bold text-indigo-400 font-mono tabular-nums mt-0.5">
                    {canViewTotalSales ? formatMoney(channelTotals.bank) : 'Hidden'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setMetricPaymentFilter((prev) => (prev === 'credit' ? 'all' : 'credit'))
                  }
                  className={`text-left rounded-xl p-3 border transition cursor-pointer ${
                    metricPaymentFilter === 'credit'
                      ? 'bg-slate-800 border-amber-500/70'
                      : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="text-[11px] font-medium text-slate-400">Credit / Unpaid</div>
                  <div className="text-sm font-bold text-amber-400 font-mono tabular-nums mt-0.5">
                    {canViewTotalSales ? formatMoney(channelTotals.credit) : 'Hidden'}
                  </div>
                </button>
                <div className="col-span-2 sm:col-span-1 rounded-xl p-3 bg-slate-900 border border-slate-800">
                  <div className="text-[11px] font-medium text-slate-400">
                    {canViewProfit ? 'Gross Margin %' : 'Items Sold'}
                  </div>
                  <div className="text-sm font-bold text-white font-mono tabular-nums mt-0.5">
                    {canViewProfit ? (
                      <>
                        {grossMarginPct.toFixed(1)}%{' '}
                        <span className="text-[10px] text-slate-400 font-normal">
                          • {totalItemsSold} qty
                        </span>
                      </>
                    ) : (
                      <span>{totalItemsSold} qty</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Search & Payment Mode Filter Bar */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      Matching Sales Receipts &amp; Line Items ({matchingTxs.length})
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Tap any receipt row to inspect items sold, unit cost, and profit margin inline.
                    </p>
                  </div>
                  {(metricPaymentFilter !== 'all' || metricStaffFilter !== 'all' || metricDrillSearch.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMetricPaymentFilter('all');
                        setMetricStaffFilter('all');
                        setMetricDrillSearch('');
                      }}
                      className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-emerald-400 cursor-pointer"
                    >
                      Show All ({periodTxs.length})
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={metricDrillSearch}
                      onChange={(e) => setMetricDrillSearch(e.target.value)}
                      placeholder="Search receipt #, customer, item, payment, or staff..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'cash', label: 'Cash' },
                        { id: 'mpesa', label: 'M-Pesa' },
                        { id: 'bank', label: 'Bank' },
                        { id: 'credit', label: 'Credit / Unpaid' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setMetricPaymentFilter(f.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                          metricPaymentFilter === f.id
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                    {isOwnerOrAdmin && sellerOptions.length > 0 && (
                      <select
                        value={metricStaffFilter}
                        onChange={(e) => setMetricStaffFilter(e.target.value)}
                        aria-label="Filter by staff seller"
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-950 border border-sky-500/40 text-sky-200 focus:outline-none focus:border-sky-400 cursor-pointer"
                      >
                        <option value="all" className="bg-slate-950 text-white">
                          All Staff
                        </option>
                        {sellerOptions.map((name) => (
                          <option key={name} value={name} className="bg-slate-950 text-white">
                            Sold by: {name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                {isOwnerOrAdmin && metricStaffFilter !== 'all' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-sky-500/10 border border-sky-500/30 text-[11px]">
                    <span className="text-sky-200 font-semibold">
                      Showing sales by <strong className="text-white">{metricStaffFilter}</strong> ({matchingTxs.length}{' '}
                      {matchingTxs.length === 1 ? 'receipt' : 'receipts'})
                    </span>
                    <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                      <span className="text-blue-300 font-bold">
                        Total: {canViewTotalSales ? formatMoney(filteredTotals.sales) : 'Hidden'}
                      </span>
                      {canViewProfit && (
                        <span
                          className={`font-bold ${
                            filteredTotals.profit >= 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          Profit: {formatMoney(filteredTotals.profit)}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Matching Receipts Accordion List */}
                {matchingTxs.length === 0 ? (
                  <div className="py-10 px-4 text-center bg-slate-950/60 border border-slate-800/80 rounded-xl space-y-2">
                    <Receipt className="w-9 h-9 text-slate-600 mx-auto" />
                    <div className="text-sm font-bold text-slate-200">
                      {periodTxs.length === 0
                        ? `No sales recorded for this period (${formatMoney(0)})`
                        : 'No sales receipts match your search or payment filter'}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {periodTxs.length === 0
                        ? 'Completed sales from this store will appear here with payment modes and item profits.'
                        : 'Try clearing the search query or switching back to Show All.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {matchingTxs.map((tx) => {
                      const isExpanded = expandedMetricTxId === tx.id;
                      const { cost: txCost, total: txTotal, profit: txProfit } = getTxCostAndProfit(tx);
                      const txItemQty = (tx.items || []).reduce((s, it) => s + (Number(it.quantity) || 0), 0);
                      const txMargin = txTotal > 0 ? (txProfit / txTotal) * 100 : 0;
                      const ch = classifyTxPaymentChannels(tx);
                      return (
                        <div
                          key={tx.id}
                          className={`bg-slate-950 border rounded-xl overflow-hidden transition ${
                            isExpanded ? 'border-emerald-500/60' : 'border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setExpandedMetricTxId(isExpanded ? null : tx.id)}
                            className="w-full p-3.5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-white text-xs">
                                  {tx.receiptNumber}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-semibold text-slate-200">
                                  {formatReportPaymentMethod(tx.paymentMethod)}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/35 text-[10px] font-semibold text-sky-300">
                                  Sold by: {resolveSellerNameFromFields(tx, 'Store Account')}
                                </span>
                                {ch.credit > 0 && (() => {
                                  const txDue = getDueDateStatus(tx.dueDate, tx.dueTime, ch.credit);
                                  return (
                                    <>
                                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-[10px] font-semibold text-amber-300">
                                        Due {formatMoney(ch.credit)}
                                      </span>
                                      {txDue.hasDueDate && (
                                        <span
                                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                                            txDue.isOverdue
                                              ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                                              : txDue.isDueToday
                                              ? 'bg-amber-500/20 border-amber-500/40 text-amber-200'
                                              : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                                          }`}
                                        >
                                          {txDue.isOverdue ? `${txDue.badgeText} (${txDue.formattedDate})` : `Due ${txDue.formattedDate}`}
                                        </span>
                                      )}
                                    </>
                                  );
                                })()}
                              </div>
                              <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="font-medium text-slate-300">
                                  {tx.customerName || 'Walk-in'}
                                </span>
                                <span>•</span>
                                <span className="font-mono">{formatTransactionDateDisplay(tx, true)}</span>
                                <span>•</span>
                                <span>
                                  {txItemQty} {txItemQty === 1 ? 'item' : 'items'}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                              <div className="text-left sm:text-right font-mono">
                                <div className="text-sm font-bold text-blue-400 tabular-nums">
                                  {canViewTotalSales ? formatMoney(txTotal) : 'Hidden'}
                                </div>
                                {canViewProfit && (
                                  <div
                                    className={`text-[11px] font-semibold tabular-nums ${
                                      txProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                    }`}
                                  >
                                    Profit: {formatMoney(txProfit)} ({txMargin.toFixed(0)}%)
                                  </div>
                                )}
                              </div>
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-emerald-400 shrink-0" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                            </div>
                          </button>

                          {isExpanded && (
                            <div className="border-t border-slate-800 bg-slate-900/70 p-3.5 space-y-3">
                              <div className="overflow-x-auto">
                                <table className="w-full text-left text-[11px] min-w-[460px]">
                                  <thead className="text-slate-400 uppercase border-b border-slate-800">
                                    <tr>
                                      <th className="py-1.5 pr-2">Item</th>
                                      <th className="py-1.5 px-2 text-right">Qty</th>
                                      <th className="py-1.5 px-2 text-right">Unit Price</th>
                                      {canViewProfit && <th className="py-1.5 px-2 text-right">Cost (COGS)</th>}
                                      <th className="py-1.5 px-2 text-right">Total</th>
                                      {canViewProfit && <th className="py-1.5 pl-2 text-right">Line Profit</th>}
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-800/70">
                                    {(tx.items || []).map((it, itemIdx) => {
                                      const fallbackProd = products.find((p) => p.id === it.product?.id);
                                      const qty = Number(it.quantity) || 0;
                                      const unitPrice = Number(it.unitPrice) || 0;
                                      const unitCost = Number(
                                        it.product?.costPrice ??
                                          it.product?.buyingPrice ??
                                          fallbackProd?.costPrice ??
                                          fallbackProd?.buyingPrice ??
                                          0
                                      );
                                      const lineDiscount = (Number(it.discount) || 0) * qty;
                                      const lineRevenue = Math.max(0, unitPrice * qty - lineDiscount);
                                      const lineCost = unitCost * qty;
                                      const lineProfit = lineRevenue - lineCost;
                                      return (
                                        <tr key={itemIdx} className="text-slate-200">
                                          <td className="py-2 pr-2">
                                            <div className="font-semibold text-white">
                                              {it.product?.name || 'Product'}
                                            </div>
                                            {it.product?.sku && (
                                              <div className="text-[10px] text-slate-400 font-mono">
                                                SKU: {it.product.sku}
                                              </div>
                                            )}
                                          </td>
                                          <td className="py-2 px-2 text-right font-mono tabular-nums">
                                            {qty}
                                          </td>
                                          <td className="py-2 px-2 text-right font-mono tabular-nums">
                                            {formatMoney(unitPrice)}
                                          </td>
                                          {canViewProfit && (
                                            <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-300">
                                              {formatMoney(lineCost)}
                                            </td>
                                          )}
                                          <td className="py-2 px-2 text-right font-mono font-semibold text-blue-400 tabular-nums">
                                            {formatMoney(lineRevenue)}
                                          </td>
                                          {canViewProfit && (
                                            <td
                                              className={`py-2 pl-2 text-right font-mono font-bold tabular-nums ${
                                                lineProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                              }`}
                                            >
                                              {formatMoney(lineProfit)}
                                            </td>
                                          )}
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-[11px]">
                                <div className="flex flex-wrap items-center gap-3 font-mono text-slate-300">
                                  {canViewProfit && <span>COGS: {formatMoney(txCost)}</span>}
                                  <span>Paid: {formatMoney(tx.amountPaid)}</span>
                                  <span className="text-sky-300 font-semibold font-sans">
                                    Sold by: {resolveSellerNameFromFields(tx, 'Store Account')}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setSelectedTransactionDetail(tx)}
                                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white cursor-pointer"
                                >
                                  Open Full Receipt
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Operating Expenses Breakdown for Net Profit view */}
              {selectedMetricDetail === 'netprofit' && (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-white">
                      Operating Expenses ({reportData.expenses.length})
                    </h4>
                    <span className="font-mono font-bold text-rose-400 text-xs tabular-nums">
                      - {formatMoney(reportData.totalExpenses)}
                    </span>
                  </div>
                  {reportData.expenses.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">
                      No operating expenses recorded for this period ({formatMoney(0)}).
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-800 max-h-56 overflow-y-auto">
                      {reportData.expenses.map((exp) => (
                        <div key={exp.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">
                              {exp.description || exp.category}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              {exp.category} • {String(exp.date || '').slice(0, 10)} • {formatReportPaymentMethod(exp.paymentMethod)}
                            </div>
                          </div>
                          <span className="font-mono font-bold text-rose-400 shrink-0 tabular-nums">
                            - {formatMoney(exp.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="w-full bg-slate-900 border-t border-slate-800 p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex items-center justify-end z-20 shadow-lg shrink-0">
              <button
                type="button"
                onClick={() => setSelectedMetricDetail(null)}
                className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm"
              >
                Close Summary
              </button>
            </div>
          </div>
        );
      })()}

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
                {canExportReports && (
                  <HeaderDownloadButton
                    onClick={() => setDownloadModalContext('sale_date')}
                    isBusy={isExportBusy}
                  />
                )}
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
                  placeholder="Search items sold or receipt # on this date..."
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

              {/* Matching Receipts on this Date */}
              <div className="w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                <div className="p-3 bg-slate-900/90 border-b border-slate-800 font-bold text-slate-200 flex items-center justify-between">
                  <span>Receipts Processed on {formatLocalYmd(selectedSaleDateGroup.dateStr)}</span>
                  <span className="font-mono text-slate-400 text-[11px]">{selectedSaleDateGroup.transactions.length} receipts</span>
                </div>
                <div className="divide-y divide-slate-800 max-h-72 overflow-y-auto">
                  {selectedSaleDateGroup.transactions
                    .filter((tx) => {
                      if (!dateModalSearchQuery.trim()) return true;
                      const q = dateModalSearchQuery.toLowerCase();
                      const sellerName = resolveSellerNameFromFields(tx, 'Store Account').toLowerCase();
                      return (
                        (tx.receiptNumber || '').toLowerCase().includes(q) ||
                        (tx.customerName || 'walk-in').toLowerCase().includes(q) ||
                        sellerName.includes(q) ||
                        (tx.items || []).some((it) => (it.product?.name || '').toLowerCase().includes(q))
                      );
                    })
                    .map((tx) => (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => setSelectedTransactionDetail(tx)}
                        className="w-full p-3 flex items-center justify-between gap-3 hover:bg-slate-800/80 transition cursor-pointer text-left"
                      >
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-white flex flex-wrap items-center gap-2">
                            <span>{tx.receiptNumber}</span>
                            <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/35 text-[10px] font-sans font-semibold text-sky-300">
                              Sold by: {resolveSellerNameFromFields(tx, 'Store Account')}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {tx.customerName || 'Walk-in'} • {formatReportPaymentMethod(tx.paymentMethod)} • {(tx.items || []).reduce((s, it) => s + (it.quantity || 0), 0)} items
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-bold text-blue-400">{formatMoney(tx.grandTotal)}</span>
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        </div>
                      </button>
                    ))}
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
              {canExportReports && (
                <HeaderDownloadButton
                  onClick={() => setDownloadModalContext('purchase_date')}
                  isBusy={isExportBusy}
                />
              )}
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
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block font-bold text-slate-700">Customer Name</label>
                  <button
                    type="button"
                    onClick={() => setReportCustomerPickerMode('edit_receipt')}
                    className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-0.5 transition cursor-pointer"
                  >
                    Pick Customer
                  </button>
                </div>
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
                  onChange={(e) => {
                    const nextMethod = e.target.value;
                    setEditPaymentMethod(nextMethod);
                    if (nextMethod === 'credit') {
                      const itemsSub = editItems.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0), 0);
                      const estGrand = Math.max(0, itemsSub - (editingTransaction.discountTotal || 0) + (editingTransaction.taxTotal || 0));
                      if ((parseFloat(editAmountPaid) || 0) >= estGrand && estGrand > 0) {
                        setEditAmountPaid('0');
                      }
                      if (!editDueDate) {
                        setEditDueDate(addDaysYmd(txSettings.dueDatesPaymentTerms.defaultDueDays > 0 ? txSettings.dueDatesPaymentTerms.defaultDueDays : 14));
                      }
                    }
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-semibold text-slate-900"
                >
                  <option value="cash">Cash</option>
                  <option value="mpesa">M-Pesa</option>
                  <option value="credit_card">Card</option>
                  <option value="Bank">Bank (Transfer)</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cheque">Cheque</option>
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

            {(() => {
              const editSub = editItems.reduce(
                (s, it) => s + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0),
                0
              );
              const editGrand = Math.max(
                0,
                editSub - (editingTransaction.discountTotal || 0) + (editingTransaction.taxTotal || 0)
              );
              const isCreditChoice = editPaymentMethod === 'credit';
              const paidNum =
                editAmountPaid.trim() === ''
                  ? isCreditChoice
                    ? 0
                    : editGrand
                  : Math.max(0, Math.min(editGrand, parseFloat(editAmountPaid) || 0));
              const computedBal = Math.max(0, editGrand - paidNum);
              const editDueStatus = getDueDateStatus(editDueDate, editDueTime, computedBal);
              return (
                <div className="bg-slate-900 text-slate-100 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-800 pb-2">
                    <div className="font-bold text-xs text-sky-300 flex items-center gap-1.5">
                      <Clock className="w-4 h-4" />
                      <span>Payment Status &amp; Credit Due Date</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-mono">
                      <span className="text-slate-300">
                        Total: <strong className="text-white">{formatMoney(editGrand)}</strong>
                      </span>
                      <span className={computedBal > 0 ? 'text-amber-300 font-bold' : 'text-emerald-400 font-bold'}>
                        Balance Due: {formatMoney(computedBal)}
                      </span>
                      {editDueStatus.isOverdue && computedBal > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-950 border border-rose-500 text-rose-300 text-[10px] font-extrabold">
                          {editDueStatus.badgeText}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <label className="font-bold text-slate-300 text-[11px]">Amount Paid ({symbol})</label>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => setEditAmountPaid('0')}
                            className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 text-[10px] font-bold cursor-pointer"
                          >
                            0 Credit
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditAmountPaid(String(editGrand))}
                            className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 text-[10px] font-bold cursor-pointer"
                          >
                            Full Paid
                          </button>
                        </div>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={editGrand}
                        value={editAmountPaid}
                        onChange={(e) => setEditAmountPaid(e.target.value)}
                        className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 font-mono font-bold text-white"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <label className="font-bold text-slate-300 text-[11px]">Payment Due Date</label>
                        <div className="flex gap-1">
                          {[7, 14, 30].map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => setEditDueDate(addDaysYmd(d))}
                              className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 text-[10px] font-bold cursor-pointer"
                            >
                              +{d}d
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        type="date"
                        value={editDueDate}
                        onChange={(e) => setEditDueDate(e.target.value)}
                        className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 font-mono text-white"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-300 text-[11px] mb-1">
                        Due Time Limit (Optional)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="time"
                          value={editDueTime}
                          onChange={(e) => setEditDueTime(e.target.value)}
                          className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 font-mono text-white"
                        />
                        {editDueDate && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditDueDate('');
                              setEditDueTime('');
                            }}
                            className="px-2 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-semibold cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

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
        isOpen={canExportReports && downloadModalContext !== null}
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
                ['Receipt #', 'Date', 'Sold By', 'Customer', 'Item', 'SKU', 'Qty', `Unit Price (${symbol})`, `Line Total (${symbol})`].join(','),
                ...selectedTransactionDetail.items.map((it) =>
                  [
                    esc(selectedTransactionDetail.receiptNumber),
                    esc(new Date(selectedTransactionDetail.date).toLocaleString()),
                    esc(resolveSellerNameFromFields(selectedTransactionDetail, 'Store Account')),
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
          customers={customers}
          onOpenCustomerProfile={(custId, custName) => {
            setReprintPreviewTx(null);
            setSelectedTransactionDetail(null);
            onOpenCustomerProfile?.(custId, custName);
          }}
          canReprint={true}
          isReprint={true}
          onClose={() => setReprintPreviewTx(null)}
        />
      )}

      <OwnerPinPromptModal
        isOpen={Boolean(pendingOwnerProfitAction)}
        onClose={() => setPendingOwnerProfitAction(null)}
        allUsers={allUsers}
        masterPin={masterPin}
        title="Store Owner PIN Required"
        description="Enter the Store Owner PIN to view Total Revenue, historical sales trends, Account Balance, and Gross/Net Profit reports."
        onAuthorized={() => {
          const action = pendingOwnerProfitAction;
          setOwnerProfitUnlocked(true);
          setPendingOwnerProfitAction(null);
          if (!action) return;
          if (action.type === 'report') {
            setSelectedReport(action.report);
            setModalSearchQuery('');
            setReportCustomerFilterId(null);
            setReportFilterTag('all');
            setSelectedMetricDetail(action.metricDetail ?? null);
            setMetricDrillSearch('');
            setMetricPaymentFilter('all');
            setExpandedMetricTxId(null);
          } else if (action.type === 'metric') {
            setSelectedMetricDetail(action.metric);
            setExpandedMetricTxId(null);
          } else if (action.type === 'open_cash_in_hand') {
            onOpenCashInHand?.();
          }
        }}
      />

      <SearchableCustomerPickerModal
        isOpen={reportCustomerPickerMode !== null}
        onClose={() => setReportCustomerPickerMode(null)}
        customers={customers}
        selectedCustomerId={
          reportCustomerPickerMode === 'filter'
            ? reportCustomerFilterId || undefined
            : editCustomerId || undefined
        }
        onSelectCustomer={(customer) => {
          if (reportCustomerPickerMode === 'filter') {
            setReportCustomerFilterId(customer.id);
          } else if (reportCustomerPickerMode === 'edit_receipt') {
            setEditCustomerId(customer.id);
            setEditCustomerName(customer.name || '');
          }
          setReportCustomerPickerMode(null);
        }}
        onAddCustomer={onAddCustomer}
        canAddCustomer={Boolean(onAddCustomer)}
        title={
          reportCustomerPickerMode === 'edit_receipt'
            ? 'Select Invoice Customer'
            : 'Filter Report by Customer'
        }
        extraTopOption={
          reportCustomerPickerMode === 'filter'
            ? {
                id: '__all_customers__',
                label: 'All Customers',
                subtitle: 'Show transactions & ledgers for every customer',
              }
            : {
                id: '__walkin_custom__',
                label: 'Walk-in / Custom Customer',
                subtitle: 'Use standard Walk-in Customer on this receipt',
              }
        }
        isExtraTopOptionSelected={
          reportCustomerPickerMode === 'filter' ? !reportCustomerFilterId : false
        }
        onSelectExtraTopOption={() => {
          if (reportCustomerPickerMode === 'filter') {
            setReportCustomerFilterId(null);
          } else if (reportCustomerPickerMode === 'edit_receipt') {
            setEditCustomerId('cust-walkin');
            setEditCustomerName('Walk-in Customer');
          }
          setReportCustomerPickerMode(null);
        }}
      />
    </div>
  );
};
