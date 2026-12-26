import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Users,
  Building2,
  Search,
  Plus,
  Filter,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  Phone,
  Mail,
  MapPin,
  FileSpreadsheet,
  Download,
  MessageCircle,
  Eye,
  Edit2,
  Trash2,
  CreditCard,
  Package,
  Layers,
  ArrowUpDown,
  FileText,
  Sparkles,
  Smartphone,
  MessageSquare,
  CheckSquare,
  Square,
  MinusSquare,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  X,
  Send,
  Check,
  Share2,
  Clock,
  Wallet,
  RotateCcw,
  MessageSquareWarning,
  PackageCheck,
  ShoppingBag,
  ArrowLeft,
  Bell,
  CloudOff,
  RefreshCw,
  Lock,
} from 'lucide-react';
import {
  Customer,
  Supplier,
  Transaction,
  Product,
  User,
  PaymentMethod,
  CashTransaction,
  CustomerDepositRecord,
  CustomerComplaint,
  CustomerReturnRecord,
  CustomerReturnItem,
  ReturnRefundMode,
} from '../../types';
import {
  exportCustomerReportPDF,
  exportCustomerReturnPDF,
  exportSupplierReportPDF,
  exportReceiptPDF,
} from '../../utils/pdfGenerator';
import { useCurrency } from '../../utils/currency';
import { useExportShareLock, downloadBlobFile, triggerNativeOrWhatsAppShare } from '../../utils/useExportShareLock';
import { DownProgressLabel } from '../Common/ExportShareBar';
import { HeaderDownloadButton, DownloadAsModal } from '../Common/DownloadAsModal';
import { CustomerEditModal } from './CustomerEditModal';
import { CustomerDebtPaymentModal } from './CustomerDebtPaymentModal';
import { CustomerDetailsModal } from './CustomerDetailsModal';
import { CustomerContactsListModal } from './CustomerContactsListModal';
import { CustomerDepositModal } from './CustomerDepositModal';
import { CustomerReturnModal } from './CustomerReturnModal';
import { CustomerComplaintModal } from './CustomerComplaintModal';
import { SupplierEditModal } from './SupplierEditModal';
import { SupplierPaymentModal } from './SupplierPaymentModal';
import { SupplierDetailsModal } from './SupplierDetailsModal';
import { SupplierPaymentHistoryModal } from './SupplierPaymentHistoryModal';
import { ContactsImportExportModal } from './ContactsImportExportModal';
import { PhonebookImportModal } from './PhonebookImportModal';
import { CustomerPromotionGeneratorModal } from '../Marketing/CustomerPromotionGeneratorModal';
import { BulkCustomerSmsModal, BulkSmsAudienceFilter } from '../Marketing/BulkCustomerSmsModal';
import { WhatsAppMarketingSection } from './WhatsAppMarketingSection';
import { SearchableCustomerPickerModal } from '../Common/SearchableCustomerPickerModal';
import { safeGetJSON, safeSetJSON } from '../../utils/safeStorage';
import { OfferDeal } from '../../types';
import { getDueDateStatus, resolveCustomerCreditDueInfo } from '../../utils/creditDueDate';
import {
  isShopOwnerRole,
  canViewCreditCustomersPermission,
  canViewOwnSalesPermission,
  scopeTransactionsForSession,
} from '../../utils/permissions';

interface CustomersSuppliersViewProps {
  customers: Customer[];
  suppliers: Supplier[];
  transactions: Transaction[];
  cashTransactions: CashTransaction[];
  products: Product[];
  currentUser: User;
  offers?: OfferDeal[];
  customerDeposits?: CustomerDepositRecord[];
  customerComplaints?: CustomerComplaint[];
  customerReturns?: CustomerReturnRecord[];
  storeId?: string;
  storeName?: string;
  storeKraPin?: string;
  onSaveCustomer: (customer: Customer) => void;
  onDeleteCustomer: (id: string) => void;
  onSaveSupplier: (supplier: Supplier) => void;
  onDeleteSupplier: (id: string) => void;
  onRecordCustomerDebtPayment: (
    customerId: string,
    amount: number,
    paymentMethod: PaymentMethod,
    reference?: string,
    notes?: string
  ) => void;
  onRecordCustomerDepositOrPayment?: (params: {
    customerId: string;
    mode: 'deposit' | 'partial_payment';
    amount: number;
    paymentMethod: PaymentMethod | 'store_credit';
    linkedTransactionId?: string;
    referenceNo?: string;
    notes?: string;
  }) => void;
  onProcessCustomerReturn?: (params: {
    customer: Customer;
    transaction: Transaction;
    items: CustomerReturnItem[];
    refundMode: ReturnRefundMode;
    cashRefundAmount: number;
    cashRefundChannel?: 'cash' | 'mpesa';
    cashRefundRef?: string;
    reason: string;
    notes?: string;
  }) => CustomerReturnRecord | void;
  onSaveCustomerComplaint?: (complaint: CustomerComplaint) => void;
  onRecordSupplierPayment: (
    supplierId: string,
    amount: number,
    paymentMethod: PaymentMethod,
    reference?: string,
    notes?: string
  ) => void;
  onImportCustomers: (newCustomers: Customer[]) => void;
  onImportSuppliers: (newSuppliers: Supplier[]) => void;
  onNavigateToRestock?: (supplierName: string) => void;
  onNavigateToInventory?: () => void;
  onBack?: () => void;
  navIntent?: {
    nonce: number;
    tab?: 'customers' | 'suppliers' | 'whatsapp';
    subView?: 'directory' | 'sales_partial' | 'deposits' | 'returns' | 'complaints' | 'reminders';
    customerFilter?: 'all' | 'debt' | 'clear';
    supplierFilter?: 'all' | 'payable' | 'clear';
    openCustomerId?: string;
    openCustomerName?: string;
    resetModals?: boolean;
  } | null;
  isQuotaExceeded?: boolean;
  isOffline?: boolean;
  isHydratingContacts?: boolean;
  onRetryCloudSync?: () => Promise<any> | void;
}

export const CustomersSuppliersView: React.FC<CustomersSuppliersViewProps> = ({
  customers,
  suppliers,
  transactions,
  cashTransactions,
  products,
  currentUser,
  offers,
  customerDeposits = [],
  customerComplaints = [],
  customerReturns = [],
  storeId = 'default',
  storeName,
  storeKraPin,
  onSaveCustomer,
  onDeleteCustomer,
  onSaveSupplier,
  onDeleteSupplier,
  onRecordCustomerDebtPayment,
  onRecordCustomerDepositOrPayment,
  onProcessCustomerReturn,
  onSaveCustomerComplaint,
  onRecordSupplierPayment,
  onImportCustomers,
  onImportSuppliers,
  onNavigateToRestock,
  onNavigateToInventory,
  onBack,
  navIntent,
  isQuotaExceeded = false,
  isOffline = false,
  isHydratingContacts = false,
  onRetryCloudSync,
}) => {
  const { formatMoney, symbol } = useCurrency();
  const isShopOwner = isShopOwnerRole(currentUser);
  const canViewCreditCustomers = isShopOwner || canViewCreditCustomersPermission(currentUser);
  const canViewOwnSales = isShopOwner || canViewOwnSalesPermission(currentUser);
  const todayDateKey = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const ownTodayCreditByCustomer = useMemo(() => {
    const map = new Map<string, number>();
    if (!canViewOwnSales) return map;
    const ownTodayTxs = scopeTransactionsForSession(transactions, {
      user: currentUser,
      isOwnerOrAdmin: isShopOwner,
      ownerPinUnlocked: false,
      viewAllStoreSales: false,
      canViewDateRanges: false,
      todayDateKey,
      getDateKey: (tx) => String(tx.date || '').slice(0, 10),
    });
    ownTodayTxs.forEach((tx) => {
      const due = Math.max(0, Number(tx.balanceDue) || 0);
      if (due <= 0) return;
      if (tx.customerId) {
        map.set(tx.customerId, (map.get(tx.customerId) || 0) + due);
      }
      if (tx.customerName) {
        const key = `name:${tx.customerName.trim().toLowerCase()}`;
        map.set(key, (map.get(key) || 0) + due);
      }
    });
    return map;
  }, [transactions, currentUser, isShopOwner, canViewOwnSales, todayDateKey]);
  const getVisibleCustomerDebt = (c: Customer): number => {
    if (canViewCreditCustomers) return Number(c.currentBalanceDue || 0);
    if (!canViewOwnSales) return 0;
    const byId = ownTodayCreditByCustomer.get(c.id) || 0;
    const byName = c.name ? ownTodayCreditByCustomer.get(`name:${c.name.trim().toLowerCase()}`) || 0 : 0;
    return Math.max(byId, byName);
  };
  const { activeAction: exportAction, isBusy: isExportBusy, runLockedAction } = useExportShareLock();
  const [isRetryingSync, setIsRetryingSync] = useState(false);
  const isOfflineOrQuotaMode = Boolean(
    isQuotaExceeded || isOffline || (typeof navigator !== 'undefined' && !navigator.onLine)
  );
  const isCustomersWaitingForSync = isOfflineOrQuotaMode && customers.length === 0;
  const isSuppliersWaitingForSync = isOfflineOrQuotaMode && suppliers.length === 0;
  const isAnyContactsWaitingForSync = isCustomersWaitingForSync || isSuppliersWaitingForSync;
  const handleRetrySyncClick = async () => {
    if (!onRetryCloudSync || isRetryingSync) return;
    setIsRetryingSync(true);
    try {
      await onRetryCloudSync();
    } finally {
      setIsRetryingSync(false);
    }
  };
  const [isHeaderDownloadOpen, setIsHeaderDownloadOpen] = useState(false);
  // Main Tab: 'customers', 'suppliers', or 'whatsapp'
  const [activeTab, setActiveTab] = useState<'customers' | 'suppliers' | 'whatsapp'>(() =>
    safeGetJSON<'customers' | 'suppliers' | 'whatsapp'>('retail_pos_contacts_active_tab', 'customers', (val) =>
      val === 'customers' || val === 'suppliers' || val === 'whatsapp'
    )
  );
  useEffect(() => {
    safeSetJSON('retail_pos_contacts_active_tab', activeTab);
  }, [activeTab]);

  // Search & Filters (debounce filtering & storage writes while keeping input instant)
  const [searchQuery, setSearchQuery] = useState(() =>
    safeGetJSON<string>('retail_pos_contacts_search', '', (val) => typeof val === 'string')
  );
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(searchQuery);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);
  useEffect(() => {
    safeSetJSON('retail_pos_contacts_search', debouncedSearchQuery);
  }, [debouncedSearchQuery]);

  const [customerFilter, setCustomerFilter] = useState<'all' | 'debt' | 'clear' | 'vip' | 'wholesaler' | 'corporate'>(() =>
    safeGetJSON('retail_pos_contacts_cust_filter', 'all')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_contacts_cust_filter', customerFilter);
  }, [customerFilter]);

  const [supplierFilter, setSupplierFilter] = useState<'all' | 'payable' | 'clear'>(() =>
    safeGetJSON('retail_pos_contacts_supp_filter', 'all')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_contacts_supp_filter', supplierFilter);
  }, [supplierFilter]);

  const [sortBy, setSortBy] = useState<'name' | 'debt' | 'volume'>(() =>
    safeGetJSON<'name' | 'debt' | 'volume'>('retail_pos_contacts_sort_by', 'debt', (val) =>
      ['name', 'debt', 'volume'].includes(val)
    )
  );
  useEffect(() => {
    safeSetJSON('retail_pos_contacts_sort_by', sortBy);
  }, [sortBy]);

  // Alphabetical A-Z Quick-Jump Filter
  const [activeLetter, setActiveLetter] = useState<string>(() =>
    safeGetJSON<string>('retail_pos_contacts_letter_filter', 'ALL')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_contacts_letter_filter', activeLetter);
  }, [activeLetter]);

  // High-Performance Pagination (20, 50, 100, 200 per page)
  const [pageSize, setPageSize] = useState<number>(() =>
    safeGetJSON<number>('retail_pos_contacts_page_size', 50, (val) => [20, 50, 100, 200].includes(val))
  );
  useEffect(() => {
    safeSetJSON('retail_pos_contacts_page_size', pageSize);
  }, [pageSize]);

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [jumpPageInput, setJumpPageInput] = useState<string>('');

  // Bulk Selection Control
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<Set<string>>(() => new Set());
  const [preselectedMarketingIds, setPreselectedMarketingIds] = useState<string[] | undefined>(undefined);

  // Modal States (transient — never auto-reopen Payment-In or Edit modals on Contacts navigation)
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [isCustomerEditOpen, setIsCustomerEditOpen] = useState<boolean>(false);

  const [payingCustomer, setPayingCustomer] = useState<Customer | null>(null);
  const [isCustomerPayOpen, setIsCustomerPayOpen] = useState<boolean>(false);

  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null);
  const [isCustomerDetailsOpen, setIsCustomerDetailsOpen] = useState<boolean>(false);

  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [isSupplierEditOpen, setIsSupplierEditOpen] = useState<boolean>(false);

  const [payingSupplier, setPayingSupplier] = useState<Supplier | null>(null);
  const [isSupplierPayOpen, setIsSupplierPayOpen] = useState<boolean>(false);

  const [viewingSupplier, setViewingSupplier] = useState<Supplier | null>(null);
  const [isSupplierDetailsOpen, setIsSupplierDetailsOpen] = useState<boolean>(false);

  const [viewingSupplierHistory, setViewingSupplierHistory] = useState<Supplier | null>(null);
  const [isSupplierHistoryOpen, setIsSupplierHistoryOpen] = useState(false);

  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [isPhonebookModalOpen, setIsPhonebookModalOpen] = useState(false);
  const [isPromoGeneratorOpen, setIsPromoGeneratorOpen] = useState(false);
  const [selectedPromoCustomer, setSelectedPromoCustomer] = useState<Customer | null>(null);
  const [isBulkSmsOpen, setIsBulkSmsOpen] = useState(false);
  const [bulkSmsPreselectedIds, setBulkSmsPreselectedIds] = useState<string[] | undefined>(undefined);
  const [bulkSmsInitialFilter, setBulkSmsInitialFilter] = useState<BulkSmsAudienceFilter>('all');

  // Customer contactsList and Delete Confirmation States
  const [selectedCustomerForContactsList, setSelectedCustomerForContactsList] = useState<Customer | null>(null);
  const [isCustomerContactsListOpen, setIsCustomerContactsListOpen] = useState(false);
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
  const [supplierToDelete, setSupplierToDelete] = useState<Supplier | null>(null);
  const [deleteNoticeMessage, setDeleteNoticeMessage] = useState<string | null>(null);
  const [toastNotice, setToastNotice] = useState<string | null>(null);

  // Customer Sub-View & New Modal States (Sales/Partial Payments, Deposits, Returns & Restock, Complaints, Due Reminders)
  const [customerSubView, setCustomerSubView] = useState<
    'directory' | 'sales_partial' | 'deposits' | 'returns' | 'complaints' | 'reminders'
  >('directory');
  const [dueReminderFilter, setDueReminderFilter] = useState<'all' | 'overdue' | 'due_soon'>('all');
  const listSectionRef = useRef<HTMLDivElement>(null);

  const scrollContactsListIntoView = () => {
    setTimeout(() => {
      listSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const closeAllTransientModals = () => {
    setIsCustomerEditOpen(false);
    setEditingCustomer(null);
    setIsCustomerPayOpen(false);
    setPayingCustomer(null);
    setIsCustomerDetailsOpen(false);
    setViewingCustomer(null);
    setIsSupplierEditOpen(false);
    setEditingSupplier(null);
    setIsSupplierPayOpen(false);
    setPayingSupplier(null);
    setIsSupplierDetailsOpen(false);
    setViewingSupplier(null);
    setIsSupplierHistoryOpen(false);
    setViewingSupplierHistory(null);
    setIsDepositModalOpen(false);
    setDepositModalCustomer(null);
    setIsDepositCustomerPickerOpen(false);
    setIsReturnModalOpen(false);
    setReturnModalCustomer(null);
    setIsComplaintModalOpen(false);
    setComplaintModalCustomer(null);
    setIsBulkSmsOpen(false);
    setIsPromoGeneratorOpen(false);
    setIsPhonebookModalOpen(false);
    setIsImportExportOpen(false);
    setIsCustomerContactsListOpen(false);
  };

  useEffect(() => {
    if (!navIntent?.nonce) return;
    if (navIntent.resetModals || (!navIntent.openCustomerId && !navIntent.openCustomerName)) {
      closeAllTransientModals();
    }
    if (navIntent.tab) setActiveTab(navIntent.tab);
    if (navIntent.subView) setCustomerSubView(navIntent.subView);
    if (navIntent.customerFilter) setCustomerFilter(navIntent.customerFilter);
    if (navIntent.supplierFilter) setSupplierFilter(navIntent.supplierFilter);
    setActiveLetter('ALL');
    if (navIntent.customerFilter === 'debt' || navIntent.supplierFilter === 'payable') {
      setSortBy('debt');
    }
    if (navIntent.openCustomerId || navIntent.openCustomerName) {
      setActiveTab('customers');
      setCustomerSubView('directory');
      const targetNameLower = (navIntent.openCustomerName || '').trim().toLowerCase();
      const matched =
        customers.find((c) => navIntent.openCustomerId && c.id === navIntent.openCustomerId) ||
        customers.find(
          (c) =>
            targetNameLower &&
            !/^walk[-\s]?in(\s+customer)?$/i.test(targetNameLower) &&
            c.name.trim().toLowerCase() === targetNameLower
        );
      if (matched) {
        setViewingCustomer(matched);
        setIsCustomerDetailsOpen(true);
      } else if (targetNameLower && !/^walk[-\s]?in(\s+customer)?$/i.test(targetNameLower)) {
        setSearchQuery(navIntent.openCustomerName || '');
      }
      scrollContactsListIntoView();
    } else if (navIntent.customerFilter === 'debt' || navIntent.supplierFilter === 'payable') {
      scrollContactsListIntoView();
    }
  }, [navIntent?.nonce]);
  const [complaintStatusFilter, setComplaintStatusFilter] = useState<
    'ALL' | 'Open' | 'In Review' | 'Escalated' | 'Resolved'
  >('ALL');
  const [salesStatusFilter, setSalesStatusFilter] = useState<'ALL' | 'Partial' | 'Unpaid' | 'Paid'>('ALL');

  const [depositModalCustomer, setDepositModalCustomer] = useState<Customer | null>(null);
  const [depositModalMode, setDepositModalMode] = useState<'deposit' | 'partial_payment'>('deposit');
  const [depositModalTxId, setDepositModalTxId] = useState<string | undefined>(undefined);
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const [isDepositCustomerPickerOpen, setIsDepositCustomerPickerOpen] = useState(false);

  const [returnModalCustomer, setReturnModalCustomer] = useState<Customer | null>(null);
  const [returnModalTxId, setReturnModalTxId] = useState<string | undefined>(undefined);
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);

  const [complaintModalCustomer, setComplaintModalCustomer] = useState<Customer | null>(null);
  const [editingComplaint, setEditingComplaint] = useState<CustomerComplaint | null>(null);
  const [isComplaintModalOpen, setIsComplaintModalOpen] = useState(false);

  // 1. Calculate Customer Metrics
  const customerMetrics = useMemo(() => {
    const totalCount = customers.length;
    const debtors = customers.filter((c) => getVisibleCustomerDebt(c) > 0);
    const totalDebt = debtors.reduce((sum, c) => sum + getVisibleCustomerDebt(c), 0);
    const totalDepositsHeld = customers.reduce((sum, c) => sum + (c.depositBalance || 0), 0);
    const totalLifetimeSales = customers.reduce((sum, c) => sum + (c.totalPurchases || 0), 0);
    const avgSpend = totalCount > 0 ? Math.round(totalLifetimeSales / totalCount) : 0;
    const openComplaintsCount = customerComplaints.filter((c) => c.status !== 'Resolved').length;
    const totalRestockedUnits = customerReturns.reduce((s, r) => s + (r.restockedTotalUnits || 0), 0);
    return {
      totalCount,
      debtorsCount: debtors.length,
      totalDebt,
      totalDepositsHeld,
      totalLifetimeSales,
      avgSpend,
      openComplaintsCount,
      totalRestockedUnits,
    };
  }, [customers, customerComplaints, customerReturns, canViewCreditCustomers, canViewOwnSales, ownTodayCreditByCustomer]);

  // 2. Calculate Supplier Metrics
  const supplierMetrics = useMemo(() => {
    const totalCount = suppliers.length;
    const payables = suppliers.filter((s) => (s.currentBalanceDue || 0) > 0);
    const totalPayable = payables.reduce((sum, s) => sum + (s.currentBalanceDue || 0), 0);
    const totalSupplied = suppliers.reduce((sum, s) => sum + (s.totalSuppliedValue || 0), 0);
    return { totalCount, payablesCount: payables.length, totalPayable, totalSupplied };
  }, [suppliers]);

  // Alphabet letters list & live distribution counts
  const alphabetLetters = useMemo(() => [
    'ALL', '#', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
    'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'
  ], []);

  const letterCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: customers.length, '#': 0 };
    for (let i = 65; i <= 90; i++) {
      counts[String.fromCharCode(i)] = 0;
    }
    customers.forEach((c) => {
      const firstChar = (c.name || '').trim().charAt(0).toUpperCase();
      if (firstChar >= 'A' && firstChar <= 'Z') {
        counts[firstChar] = (counts[firstChar] || 0) + 1;
      } else if (firstChar) {
        counts['#'] = (counts['#'] || 0) + 1;
      }
    });
    return counts;
  }, [customers]);

  // 3. Filtered Customers with Instant Search & A-Z Jump
  const filteredCustomers = useMemo(() => {
    let result = [...customers];

    if (debouncedSearchQuery.trim()) {
      const q = debouncedSearchQuery.toLowerCase().trim();
      result = result.filter(
        (c) =>
          (c.name || '').toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q) ||
          (c.email && c.email.toLowerCase().includes(q)) ||
          (c.address && c.address.toLowerCase().includes(q)) ||
          (c.kraPin && c.kraPin.toLowerCase().includes(q))
      );
    }

    if (customerFilter === 'debt') {
      result = result.filter((c) => (canViewCreditCustomers ? getVisibleCustomerDebt(c) > 0 : false));
    } else if (customerFilter === 'clear') {
      result = result.filter((c) => getVisibleCustomerDebt(c) <= 0);
    } else if (customerFilter === 'vip') {
      result = result.filter((c) => c.customerType === 'VIP');
    } else if (customerFilter === 'wholesaler') {
      result = result.filter((c) => c.customerType === 'Wholesaler');
    } else if (customerFilter === 'corporate') {
      result = result.filter((c) => c.customerType === 'Corporate');
    }

    // A-Z Alphabetical Quick-Jump Filter
    if (activeLetter !== 'ALL') {
      if (activeLetter === '#') {
        result = result.filter((c) => {
          const firstChar = (c.name || '').trim().charAt(0).toUpperCase();
          return !(firstChar >= 'A' && firstChar <= 'Z');
        });
      } else {
        result = result.filter((c) => (c.name || '').trim().toUpperCase().startsWith(activeLetter));
      }
    }

    // Sort
    result.sort((a, b) => {
      if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
      if (sortBy === 'debt') return (b.currentBalanceDue || 0) - (a.currentBalanceDue || 0);
      if (sortBy === 'volume') return (b.totalPurchases || 0) - (a.totalPurchases || 0);
      return 0;
    });

    return result;
  }, [customers, debouncedSearchQuery, customerFilter, activeLetter, sortBy]);

  // Reset pagination to page 1 whenever search, category filter, letter, or sort changes
  useEffect(() => {
    setCurrentPage(1);
    setJumpPageInput('');
  }, [debouncedSearchQuery, customerFilter, activeLetter, sortBy, pageSize]);

  // Pagination Window Slice (Crucial for 1,600+ contacts performance)
  const totalFilteredCustomers = filteredCustomers.length;
  const totalPages = Math.max(1, Math.ceil(totalFilteredCustomers / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalFilteredCustomers);

  const paginatedCustomers = useMemo(() => {
    return filteredCustomers.slice(startIndex, endIndex);
  }, [filteredCustomers, startIndex, endIndex]);

  // Bulk Selection States & Helpers
  const isPageSelected = useMemo(() => {
    if (paginatedCustomers.length === 0) return false;
    return paginatedCustomers.every((c) => selectedCustomerIds.has(c.id));
  }, [paginatedCustomers, selectedCustomerIds]);

  const isPageIndeterminate = useMemo(() => {
    if (paginatedCustomers.length === 0) return false;
    const someSelected = paginatedCustomers.some((c) => selectedCustomerIds.has(c.id));
    return someSelected && !isPageSelected;
  }, [paginatedCustomers, selectedCustomerIds, isPageSelected]);

  const isAllFilteredSelected = useMemo(() => {
    if (filteredCustomers.length === 0) return false;
    return filteredCustomers.length === selectedCustomerIds.size && filteredCustomers.every((c) => selectedCustomerIds.has(c.id));
  }, [filteredCustomers, selectedCustomerIds]);

  const handleToggleSelectPage = () => {
    setSelectedCustomerIds((prev) => {
      const next = new Set(prev);
      if (isPageSelected) {
        paginatedCustomers.forEach((c) => next.delete(c.id));
      } else {
        paginatedCustomers.forEach((c) => next.add(c.id));
      }
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedCustomerIds((prev) => {
      const next = new Set(prev);
      filteredCustomers.forEach((c) => next.add(c.id));
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedCustomerIds(new Set());
  };

  const handleToggleCustomer = (id: string) => {
    setSelectedCustomerIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleLaunchWhatsAppBlast = () => {
    if (selectedCustomerIds.size === 0) return;
    setPreselectedMarketingIds(Array.from(selectedCustomerIds));
    setActiveTab('whatsapp');
  };

  const handleLaunchBulkSms = (preselectedIds?: string[], filter: BulkSmsAudienceFilter = 'all') => {
    setBulkSmsPreselectedIds(preselectedIds && preselectedIds.length > 0 ? preselectedIds : undefined);
    setBulkSmsInitialFilter(filter);
    setIsBulkSmsOpen(true);
  };

  const handleExportSelectedCSV = () =>
    runLockedAction('bulk-excel', () => {
      const selectedList = customers.filter((c) => selectedCustomerIds.has(c.id));
      if (selectedList.length === 0) return;
      const headers = ['Name', 'Phone', 'Email', 'Customer Type', 'Address', 'KRA PIN', `Lifetime Purchases (${symbol})`, `Current Balance Due (${symbol})`];
      const rows = selectedList.map((c) => [
        `"${(c.name || '').replace(/"/g, '""')}"`,
        `"${(c.phone || '').replace(/"/g, '""')}"`,
        `"${(c.email || '').replace(/"/g, '""')}"`,
        `"${(c.customerType || 'Individual').replace(/"/g, '""')}"`,
        `"${(c.address || '').replace(/"/g, '""')}"`,
        `"${(c.kraPin || '').replace(/"/g, '""')}"`,
        (c.totalPurchases || 0).toString(),
        (c.currentBalanceDue || 0).toString(),
      ]);
      const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      downloadBlobFile(csvContent, `Selected_Customers_${new Date().toISOString().split('T')[0]}.csv`);
    });

  const handleExportSelectedPDF = () =>
    runLockedAction('bulk-pdf', () => {
      const selectedList = customers.filter((c) => selectedCustomerIds.has(c.id));
      if (selectedList.length === 0) return;
      exportCustomerReportPDF(selectedList);
    });

  // 4. Filtered Suppliers
  const filteredSuppliers = useMemo(() => {
    let result = [...suppliers];

    if (debouncedSearchQuery.trim()) {
      const q = debouncedSearchQuery.toLowerCase().trim();
      result = result.filter(
        (s) =>
          (s.name || '').toLowerCase().includes(q) ||
          (s.contactPerson || '').toLowerCase().includes(q) ||
          (s.phone || '').toLowerCase().includes(q) ||
          (s.email || '').toLowerCase().includes(q) ||
          (s.address || '').toLowerCase().includes(q) ||
          (s.categorySpecialty && s.categorySpecialty.toLowerCase().includes(q))
      );
    }

    if (supplierFilter === 'payable') {
      result = result.filter((s) => (s.currentBalanceDue || 0) > 0);
    } else if (supplierFilter === 'clear') {
      result = result.filter((s) => (s.currentBalanceDue || 0) <= 0);
    }

    // Sort
    result.sort((a, b) => {
      if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
      if (sortBy === 'debt') return (b.currentBalanceDue || 0) - (a.currentBalanceDue || 0);
      if (sortBy === 'volume') return (b.totalSuppliedValue || 0) - (a.totalSuppliedValue || 0);
      return 0;
    });

    return result;
  }, [suppliers, debouncedSearchQuery, supplierFilter, sortBy]);

  const sanitizePhoneForDial = (phone?: string): string => {
    if (!phone || phone === 'N/A') return '';
    const trimmed = phone.trim();
    const cleaned = trimmed.replace(/[^\d+]/g, '');
    return cleaned.replace(/\+/g, '').length >= 7 ? cleaned : '';
  };

  const buildCustomerReminderMessage = (c: Customer): string => {
    const debt = c.currentBalanceDue || 0;
    const dueInfo = resolveCustomerCreditDueInfo(c, transactions);
    const dueSnippet =
      debt > 0 && dueInfo.status.hasDueDate
        ? ` Payment Due Date: ${dueInfo.status.reminderDuePhrase}.`
        : '';
    return debt > 0
      ? `Hello ${c.name}, greeting from ${storeName || 'Rofani POS'}. Reminder of your pending balance: ${formatMoney(debt)}.${dueSnippet} Paybill 247247 Acc 0180293. Thank you!`
      : `Hello ${c.name}, thank you for choosing ${storeName || 'Rofani POS'}! Let us know if you need any new arrivals.`;
  };

  const getCustomerSmsHref = (c: Customer): string => {
    const dial = sanitizePhoneForDial(c.phone);
    if (!dial) return '';
    const body = encodeURIComponent(buildCustomerReminderMessage(c));
    return `sms:${dial}?body=${body}`;
  };

  // Quick WhatsApp helpers
  const handleQuickWhatsAppCustomer = (c: Customer) => {
    if (!c.phone || c.phone === 'N/A') return;
    const clean = c.phone.replace(/[^0-9]/g, '');
    const msg = encodeURIComponent(buildCustomerReminderMessage(c));
    window.open(`https://wa.me/${clean}?text=${msg}`, '_blank');
  };

  const handleQuickWhatsAppSupplier = (s: Supplier) => {
    if (!s.phone || s.phone === 'N/A') return;
    const clean = s.phone.replace(/[^0-9]/g, '');
    const msg = encodeURIComponent(`Hello ${s.contactPerson || s.name}, this is ${storeName || 'Rofani POS'} regarding product supply and catalog restock.`);
    window.open(`https://wa.me/${clean}?text=${msg}`, '_blank');
  };

  const handleDeleteCustomerPrompt = (c: Customer) => {
    if (c.id === 'cust-1' || c.name.toLowerCase().includes('walk-in')) {
      setDeleteNoticeMessage('The default Walk-in Customer profile is required by the POS and cannot be deleted.');
      return;
    }
    setCustomerToDelete(c);
  };

  const handleConfirmDeleteCustomer = () => {
    if (!customerToDelete) return;
    const cName = customerToDelete.name;
    onDeleteCustomer(customerToDelete.id);
    setCustomerToDelete(null);
    setToastNotice(`✨ Customer "${cName}" removed successfully.`);
    setTimeout(() => setToastNotice(null), 3500);
  };

  const handleDeleteSupplierPrompt = (s: Supplier) => {
    setSupplierToDelete(s);
  };

  const handleConfirmDeleteSupplier = () => {
    if (!supplierToDelete) return;
    const sName = supplierToDelete.name;
    onDeleteSupplier(supplierToDelete.id);
    setSupplierToDelete(null);
    setToastNotice(`✨ Supplier "${sName}" was successfully deleted.`);
    setTimeout(() => setToastNotice(null), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Toast Notice */}
      {toastNotice && (
        <div className="p-3.5 bg-emerald-950/80 border border-emerald-800 rounded-2xl flex items-center justify-between text-xs font-bold text-emerald-300 shadow-lg animate-in fade-in">
          <span>{toastNotice}</span>
          <button
            onClick={() => setToastNotice(null)}
            className="text-slate-400 hover:text-white p-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* Sticky Top Header & Primary Tabs */}
      <div className="sticky top-0 z-20 bg-slate-900/95 backdrop-blur-md border border-slate-800 p-4 rounded-3xl shadow-xl space-y-3">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 hover:text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap"
                aria-label="Back"
              >
                <ArrowLeft className="w-4 h-4 text-sky-400" />
                <span>Back</span>
              </button>
            )}
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-sky-600 to-indigo-600 flex items-center justify-center text-white font-extrabold shadow-lg shadow-sky-600/20 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-black text-slate-100 truncate">
                Contacts &amp; CRM
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {isCustomersWaitingForSync
                  ? 'Customers waiting for cloud sync'
                  : `${customers.length.toLocaleString()} customers`}
                {' • '}
                {isSuppliersWaitingForSync
                  ? 'Suppliers waiting for cloud sync'
                  : `${suppliers.length.toLocaleString()} suppliers`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (activeTab === 'suppliers') {
                setEditingSupplier(null);
                setIsSupplierEditOpen(true);
              } else {
                setEditingCustomer(null);
                setIsCustomerEditOpen(true);
              }
            }}
            className="px-3.5 py-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 shadow-lg shadow-sky-600/25 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add Contact</span>
          </button>
        </div>

        {/* Primary Tabs: All Customers, Suppliers, Debtors / Credit Owing, Due Reminders (+ WhatsApp Marketing) */}
        <div className="flex items-center gap-1.5 bg-slate-950 p-1.5 rounded-2xl border border-slate-800 overflow-x-auto scrollbar-thin scrollbar-thumb-slate-700">
          <button
            type="button"
            onClick={() => {
              setActiveTab('customers');
              setCustomerSubView('directory');
              setCustomerFilter('all');
            }}
            className={`px-3.5 py-2 rounded-xl font-bold text-xs transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'customers' && customerSubView === 'directory' && customerFilter !== 'debt'
                ? 'bg-sky-600 text-white shadow-md shadow-sky-600/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>
              {isCustomersWaitingForSync ? 'All Customers (—)' : `All Customers (${customers.length})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('suppliers');
            }}
            className={`px-3.5 py-2 rounded-xl font-bold text-xs transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'suppliers'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>
              {isSuppliersWaitingForSync ? 'Suppliers (—)' : `Suppliers (${suppliers.length})`}
            </span>
            {supplierMetrics.payablesCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white font-mono font-black">
                {supplierMetrics.payablesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('customers');
              setCustomerSubView('directory');
              setCustomerFilter('debt');
              setSortBy('debt');
            }}
            className={`px-3.5 py-2 rounded-xl font-bold text-xs transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'customers' && customerSubView === 'directory' && customerFilter === 'debt'
                ? 'bg-rose-600 text-white shadow-md shadow-rose-600/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {canViewCreditCustomers ? (
              <AlertTriangle className="w-3.5 h-3.5" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span>Debtors / Credit Owing</span>
            {canViewCreditCustomers && customerMetrics.debtorsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white font-mono font-black">
                {customerMetrics.debtorsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('customers');
              setCustomerSubView('reminders');
            }}
            className={`px-3.5 py-2 rounded-xl font-bold text-xs transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'customers' && customerSubView === 'reminders'
                ? 'bg-amber-600 text-white shadow-md shadow-amber-600/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Due Reminders</span>
            {customerMetrics.debtorsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500 text-slate-950 font-mono font-black">
                {customerMetrics.debtorsCount}
              </span>
            )}
          </button>

          <button
            id="tab-whatsapp-marketing"
            type="button"
            onClick={() => {
              setActiveTab('whatsapp');
              setSearchQuery('');
            }}
            className={`px-3.5 py-2 rounded-xl font-bold text-xs transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'whatsapp'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
            <span>WhatsApp Marketing</span>
          </button>
        </div>
      </div>

      {/* Clear Cloud-Sync Notice Banner when Contacts Cache is Empty in Offline / Quota Mode */}
      {isAnyContactsWaitingForSync && !isHydratingContacts && (
        <div className="p-4 bg-amber-950/50 border border-amber-500/40 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
              <CloudOff className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-extrabold text-amber-200">
                Contacts waiting for cloud sync (data is safe in cloud)
              </h3>
              <p className="text-[11px] text-amber-200/80 mt-0.5">
                {isQuotaExceeded
                  ? 'Local Cache Mode is active while the daily cloud quota resets. Cached contacts appear immediately here once downloaded.'
                  : 'Your device is currently offline. Previously cached contacts remain available locally and cloud contacts will sync when reconnected.'}
              </p>
            </div>
          </div>
          {onRetryCloudSync && (
            <button
              type="button"
              onClick={handleRetrySyncClick}
              disabled={isRetryingSync}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 transition shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRetryingSync ? 'animate-spin' : ''}`} />
              <span>{isRetryingSync ? 'Checking...' : 'Retry Cloud Sync'}</span>
            </button>
          )}
        </div>
      )}

      {/* Tab Content Display */}
      {activeTab === 'whatsapp' ? (
        <WhatsAppMarketingSection
          customers={customers}
          transactions={transactions}
          products={products}
          offers={offers}
          currentUser={currentUser}
          initialSelectedCustomerIds={preselectedMarketingIds}
        />
      ) : (
        <>
          {/* KPI Metrics Strip */}
          {activeTab === 'customers' ? (
          <>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => {
              setCustomerSubView('directory');
              setCustomerFilter('all');
              setActiveLetter('ALL');
              scrollContactsListIntoView();
            }}
            className={`bg-slate-900 hover:bg-slate-800/80 border p-4 rounded-2xl shadow-sm text-left transition active:scale-[0.99] cursor-pointer ${
              customerSubView === 'directory' && customerFilter === 'all'
                ? 'border-sky-500/60 ring-1 ring-sky-500/30'
                : 'border-slate-800 hover:border-sky-500/40'
            }`}
          >
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
              <span>Total Customers</span>
              <Users className="w-4 h-4 text-sky-400" />
            </div>
            <div className="text-2xl font-black text-slate-100 font-mono mt-1 tabular-nums">
              {isCustomersWaitingForSync ? 'Pending' : customerMetrics.totalCount.toLocaleString()}
            </div>
            <div className="flex items-center justify-between gap-1 mt-0.5">
              <span className="text-[10px] text-slate-500 truncate">
                {isCustomersWaitingForSync
                  ? 'Waiting for cloud sync'
                  : 'Active directory accounts'}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-400 shrink-0">View <ChevronRight className="w-3 h-3" /></span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCustomerSubView('directory');
              setCustomerFilter('debt');
              setSortBy('debt');
              setActiveLetter('ALL');
              scrollContactsListIntoView();
            }}
            className={`bg-slate-900 hover:bg-slate-800/80 border p-4 rounded-2xl shadow-sm text-left transition active:scale-[0.99] cursor-pointer ${
              customerSubView === 'directory' && customerFilter === 'debt'
                ? 'border-rose-500/60 ring-1 ring-rose-500/30'
                : 'border-slate-800 hover:border-rose-500/40'
            }`}
          >
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
              <span>Outstanding Debt (Credit)</span>
              {canViewCreditCustomers ? (
                <AlertTriangle className="w-4 h-4 text-rose-400" />
              ) : (
                <Lock className="w-4 h-4 text-amber-400" />
              )}
            </div>
            <div className={`text-2xl font-black font-mono mt-1 tabular-nums ${canViewCreditCustomers ? 'text-rose-400' : 'text-amber-300'}`}>
              {canViewCreditCustomers
                ? formatMoney(customerMetrics.totalDebt, { showDecimals: true })
                : 'Locked'}
            </div>
            <div className="flex items-center justify-between gap-1 mt-0.5">
              <span className="text-[10px] text-rose-400/80 truncate">
                {canViewCreditCustomers
                  ? `${customerMetrics.debtorsCount} customer${customerMetrics.debtorsCount !== 1 ? 's' : ''} owe credit`
                  : 'View Customers on Credit is OFF'}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-400 shrink-0">
                {canViewCreditCustomers ? <>View <ChevronRight className="w-3 h-3" /></> : <>Owner Only</>}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCustomerSubView('deposits');
              scrollContactsListIntoView();
            }}
            className={`bg-slate-900 hover:bg-slate-800/80 border p-4 rounded-2xl shadow-sm text-left transition active:scale-[0.99] cursor-pointer ${
              customerSubView === 'deposits'
                ? 'border-emerald-500/60 ring-1 ring-emerald-500/30'
                : 'border-slate-800 hover:border-emerald-500/40'
            }`}
          >
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
              <span>Deposits &amp; Partial Credit</span>
              <Wallet className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-black text-emerald-400 font-mono mt-1 tabular-nums">
              {formatMoney(customerMetrics.totalDepositsHeld, { showDecimals: true })}
            </div>
            <div className="flex items-center justify-between gap-1 mt-0.5">
              <span className="text-[10px] text-slate-500 truncate">
                {customerDeposits.length} deposit/partial entries
              </span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-400 shrink-0">View <ChevronRight className="w-3 h-3" /></span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCustomerSubView('returns');
              scrollContactsListIntoView();
            }}
            className={`bg-slate-900 hover:bg-slate-800/80 border p-4 rounded-2xl shadow-sm text-left transition active:scale-[0.99] cursor-pointer ${
              customerSubView === 'returns' || customerSubView === 'complaints'
                ? 'border-amber-500/60 ring-1 ring-amber-500/30'
                : 'border-slate-800 hover:border-amber-500/40'
            }`}
          >
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
              <span>Returns &amp; Complaints</span>
              <RotateCcw className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-2xl font-black text-amber-300 font-mono mt-1 tabular-nums">
              {customerReturns.length}{' '}
              <span className="text-xs font-bold text-slate-400">
                / {customerMetrics.openComplaintsCount} open
              </span>
            </div>
            <div className="flex items-center justify-between gap-1 mt-0.5">
              <span className="text-[10px] text-emerald-400 truncate">
                +{customerMetrics.totalRestockedUnits} units restocked
              </span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-400 shrink-0">View <ChevronRight className="w-3 h-3" /></span>
            </div>
          </button>
        </div>

        {/* Customers Workspace Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-2 bg-slate-950 p-1.5 rounded-2xl border border-slate-800 text-xs">
          {[
            { id: 'directory', label: 'Customer Directory', count: isCustomersWaitingForSync ? '—' : customers.length, icon: Users },
            {
              id: 'sales_partial',
              label: 'Sales & Partial Payments',
              count: transactions.filter((t) => (t.balanceDue || 0) > 0).length,
              icon: ShoppingBag,
            },
            { id: 'deposits', label: 'Deposits & Ledger', count: customerDeposits.length, icon: Wallet },
            { id: 'returns', label: 'Goods Returns & Stock Restore', count: customerReturns.length, icon: RotateCcw },
            {
              id: 'complaints',
              label: 'Complaints',
              count: customerMetrics.openComplaintsCount,
              icon: MessageSquareWarning,
            },
          ].map((sub) => {
            const Icon = sub.icon;
            const active = customerSubView === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => setCustomerSubView(sub.id as any)}
                className={`px-3.5 py-2 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  active
                    ? 'bg-sky-600 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{sub.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                    active ? 'bg-slate-950/50 text-white' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {sub.count}
                </span>
              </button>
            );
          })}
        </div>
      </>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => {
              setSupplierFilter('all');
              scrollContactsListIntoView();
            }}
            className={`bg-slate-900 hover:bg-slate-800/80 border p-4 rounded-2xl shadow-sm text-left transition active:scale-[0.99] cursor-pointer ${
              supplierFilter === 'all'
                ? 'border-indigo-500/60 ring-1 ring-indigo-500/30'
                : 'border-slate-800 hover:border-indigo-500/40'
            }`}
          >
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
              <span>Total Registered Vendors</span>
              <Building2 className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="text-2xl font-black text-slate-100 font-mono mt-1 tabular-nums">
              {isSuppliersWaitingForSync ? 'Pending' : supplierMetrics.totalCount}
            </div>
            <div className="flex items-center justify-between gap-1 mt-0.5">
              <span className="text-[10px] text-slate-500 truncate">
                {isSuppliersWaitingForSync ? 'Waiting for cloud sync' : 'Approved suppliers'}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-400 shrink-0">View <ChevronRight className="w-3 h-3" /></span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSupplierFilter('payable');
              setSortBy('debt');
              scrollContactsListIntoView();
            }}
            className={`bg-slate-900 hover:bg-slate-800/80 border p-4 rounded-2xl shadow-sm text-left transition active:scale-[0.99] cursor-pointer ${
              supplierFilter === 'payable'
                ? 'border-rose-500/60 ring-1 ring-rose-500/30'
                : 'border-slate-800 hover:border-rose-500/40'
            }`}
          >
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
              <span>Accounts Payable (Owed)</span>
              <AlertTriangle className="w-4 h-4 text-rose-400" />
            </div>
            <div className="text-2xl font-black text-rose-400 font-mono mt-1 tabular-nums">
              {formatMoney(supplierMetrics.totalPayable, { showDecimals: true })}
            </div>
            <div className="flex items-center justify-between gap-1 mt-0.5">
              <span className="text-[10px] text-rose-400/80 truncate">
                {supplierMetrics.payablesCount} vendor credit balances
              </span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-400 shrink-0">View <ChevronRight className="w-3 h-3" /></span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSupplierFilter('all');
              setSortBy('volume');
              scrollContactsListIntoView();
            }}
            className="bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-500/40 p-4 rounded-2xl shadow-sm text-left transition active:scale-[0.99] cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
              <span>Total Restock Procured</span>
              <Package className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-black text-emerald-400 font-mono mt-1 tabular-nums">
              {formatMoney(supplierMetrics.totalSupplied, { showDecimals: true })}
            </div>
            <div className="flex items-center justify-between gap-1 mt-0.5">
              <span className="text-[10px] text-slate-500 truncate">Total inventory supply value</span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-400 shrink-0">View <ChevronRight className="w-3 h-3" /></span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onNavigateToInventory) {
                onNavigateToInventory();
              } else {
                setSupplierFilter('all');
                scrollContactsListIntoView();
              }
            }}
            className="bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-indigo-500/40 p-4 rounded-2xl shadow-sm text-left transition active:scale-[0.99] cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
              <span>Catalog Coverage</span>
              <Layers className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="text-2xl font-black text-slate-100 font-mono mt-1 tabular-nums">
              {products.filter((p) => p.supplierName).length} Products
            </div>
            <div className="flex items-center justify-between gap-1 mt-0.5">
              <span className="text-[10px] text-slate-500 truncate">Mapped to suppliers</span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-400 shrink-0">View <ChevronRight className="w-3 h-3" /></span>
            </div>
          </button>
        </div>
      )}

      {/* Control Bar: Search, Filters, Sort & Action Buttons */}
      <div ref={listSectionRef} className="bg-slate-900 border border-slate-800 p-4 rounded-3xl space-y-4 scroll-mt-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Instant Search Input Bar */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search 1,000+ contacts by name or phone..."
              className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-2xl pl-10 pr-28 py-2.5 text-xs text-slate-100 placeholder-slate-500 outline-none transition"
            />
            <div className="absolute right-2.5 top-2 flex items-center gap-1.5">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-1 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded-lg transition cursor-pointer"
                  title="Clear search query"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-slate-400">
                {activeTab === 'customers'
                  ? `${totalFilteredCustomers.toLocaleString()} found`
                  : `${filteredSuppliers.length.toLocaleString()} found`}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              id="btn-import-phonebook-contacts"
              onClick={() => setIsPhonebookModalOpen(true)}
              className="px-3.5 py-2.5 bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white rounded-2xl text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-sky-600/20 active:scale-95 cursor-pointer"
              title="Directly import contacts from your phone book or .vcf file"
            >
              <Smartphone className="w-4 h-4 text-white" />
              <span>📱 Import from Phone Book</span>
            </button>

            {isShopOwner && (
              <>
                <button
                  onClick={() => setIsImportExportOpen(true)}
                  className="px-3.5 py-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 rounded-2xl text-xs font-semibold transition flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-4 h-4 text-sky-400" />
                  <span>Import / Export CSV</span>
                </button>

                <HeaderDownloadButton
                  onClick={() => setIsHeaderDownloadOpen(true)}
                  isBusy={isExportBusy}
                />
              </>
            )}

            {activeTab === 'customers' && (
              <>
                <button
                  id="btn-bulk-customer-sms"
                  type="button"
                  onClick={() =>
                    handleLaunchBulkSms(
                      undefined,
                      customerFilter === 'debt' ? 'credit' : 'all'
                    )
                  }
                  className="px-3.5 py-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-2xl text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-sky-600/20 active:scale-95 cursor-pointer"
                  title="Send Bulk Customer SMS & Promo Messages via Phone Queue or Bulk SMS Gateway"
                >
                  <MessageSquare className="w-4 h-4 text-white" />
                  <span>Bulk SMS &amp; Promo</span>
                </button>

                <button
                  id="btn-whatsapp-marketing-shortcut"
                  onClick={() => setActiveTab('whatsapp')}
                  className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-emerald-600/20 active:scale-95 cursor-pointer"
                  title="Filter customers & broadcast WhatsApp Offer Deals"
                >
                  <MessageSquare className="w-4 h-4 text-white" />
                  <span>💬 WhatsApp Deals</span>
                </button>

                <button
                  id="btn-ai-customer-promotions"
                  onClick={() => {
                    setSelectedPromoCustomer(null);
                    setIsPromoGeneratorOpen(true);
                  }}
                  className="px-4 py-2.5 bg-gradient-to-r from-purple-600 via-indigo-600 to-sky-600 hover:from-purple-500 hover:to-sky-500 text-white rounded-2xl text-xs font-extrabold transition flex items-center gap-1.5 shadow-lg shadow-indigo-600/30 border border-indigo-400/40 cursor-pointer"
                  title="AI Customer Promotion Generator: Create targeted SMS, WhatsApp, and discount campaigns"
                >
                  <Sparkles className="w-4 h-4 text-amber-300 animate-pulse" />
                  <span>AI Promo Generator</span>
                </button>
              </>
            )}

            {activeTab === 'customers' ? (
              <button
                onClick={() => {
                  setEditingCustomer(null);
                  setIsCustomerEditOpen(true);
                }}
                className="px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-2xl text-xs font-bold transition flex items-center gap-1.5 shadow-lg shadow-sky-600/20"
              >
                <Plus className="w-4 h-4" />
                <span>Add Customer</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  setEditingSupplier(null);
                  setIsSupplierEditOpen(true);
                }}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl text-xs font-bold transition flex items-center gap-1.5 shadow-lg shadow-indigo-600/20"
              >
                <Plus className="w-4 h-4" />
                <span>Add Supplier</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Pills & Sorting */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-800/80 text-xs">
          {activeTab === 'customers' ? (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-slate-500 font-semibold mr-1">Filter:</span>
              <button
                onClick={() => setCustomerFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  customerFilter === 'all'
                    ? 'bg-sky-600 text-white font-bold'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {isCustomersWaitingForSync ? 'All (—)' : `All (${customers.length})`}
              </button>
              {canViewCreditCustomers && (
                <button
                  onClick={() => setCustomerFilter('debt')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                    customerFilter === 'debt'
                      ? 'bg-rose-600 text-white font-bold'
                      : 'bg-slate-950 text-rose-400 hover:text-rose-300 border border-slate-800'
                  }`}
                >
                  Owes Debt ({customerMetrics.debtorsCount})
                </button>
              )}
              <button
                onClick={() => setCustomerFilter('clear')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  customerFilter === 'clear'
                    ? 'bg-emerald-600 text-white font-bold'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                Zero Debt
              </button>
              <button
                onClick={() => setCustomerFilter('vip')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  customerFilter === 'vip'
                    ? 'bg-amber-600 text-white font-bold'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                VIP
              </button>
              <button
                onClick={() => setCustomerFilter('wholesaler')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  customerFilter === 'wholesaler'
                    ? 'bg-indigo-600 text-white font-bold'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                Wholesalers
              </button>
              <button
                onClick={() => setCustomerFilter('corporate')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  customerFilter === 'corporate'
                    ? 'bg-purple-600 text-white font-bold'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                Corporate
              </button>
              {(customerFilter !== 'all' || activeLetter !== 'ALL' || searchQuery.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomerFilter('all');
                    setActiveLetter('ALL');
                    setSearchQuery('');
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-300 inline-flex items-center gap-1 transition cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Show All</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-slate-500 font-semibold mr-1">Filter:</span>
              <button
                onClick={() => setSupplierFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  supplierFilter === 'all'
                    ? 'bg-indigo-600 text-white font-bold'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {isSuppliersWaitingForSync ? 'All (—)' : `All (${suppliers.length})`}
              </button>
              <button
                onClick={() => setSupplierFilter('payable')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  supplierFilter === 'payable'
                    ? 'bg-rose-600 text-white font-bold'
                    : 'bg-slate-950 text-rose-400 hover:text-rose-300 border border-slate-800'
                }`}
              >
                Payable Due ({supplierMetrics.payablesCount})
              </button>
              <button
                onClick={() => setSupplierFilter('clear')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  supplierFilter === 'clear'
                    ? 'bg-emerald-600 text-white font-bold'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                Fully Paid
              </button>
              {(supplierFilter !== 'all' || searchQuery.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setSupplierFilter('all');
                    setSearchQuery('');
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-300 inline-flex items-center gap-1 transition cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Show All</span>
                </button>
              )}
            </div>
          )}

          {/* Sort Selector */}
          <div className="flex items-center gap-2">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-[11px] text-slate-400 font-semibold">Sort by:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1 text-slate-200 text-xs outline-none transition font-semibold cursor-pointer"
            >
              <option value="debt">Highest Debt / Payable</option>
              <option value="volume">Highest Sales / Volume</option>
              <option value="name">Name (A-Z)</option>
            </select>
          </div>
        </div>

        {/* Alphabetical A-Z Quick-Jump Navigation Bar */}
        {activeTab === 'customers' && (
          <div className="pt-3 border-t border-slate-800/80">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                <span>A-Z Index Jump:</span>
                {activeLetter !== 'ALL' && (
                  <span className="text-sky-400 font-mono font-bold normal-case">
                    (Filtering names starting with "{activeLetter}")
                  </span>
                )}
              </div>
              {activeLetter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setActiveLetter('ALL')}
                  className="text-[11px] text-rose-400 hover:text-rose-300 font-semibold cursor-pointer transition flex items-center gap-1"
                >
                  <X className="w-3 h-3" /> Reset to All Letters
                </button>
              )}
            </div>
            <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-thin scrollbar-thumb-slate-700">
              {alphabetLetters.map((letter) => {
                const count = letterCounts[letter] || 0;
                const isSelected = activeLetter === letter;
                const isDisabled = letter !== 'ALL' && count === 0;

                return (
                  <button
                    key={letter}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => setActiveLetter(letter)}
                    title={isDisabled ? `No contacts starting with ${letter}` : `${count} contact${count !== 1 ? 's' : ''} starting with ${letter}`}
                    className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold transition flex items-center justify-center shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30 ring-1 ring-sky-400'
                        : isDisabled
                        ? 'bg-slate-950/40 text-slate-700 border border-slate-900 cursor-not-allowed opacity-40'
                        : 'bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <span>{letter}</span>
                    {letter !== 'ALL' && count > 0 && (
                      <span className={`ml-1 text-[9px] px-1 py-0.2 rounded-full font-mono ${
                        isSelected ? 'bg-sky-700 text-sky-100' : 'bg-slate-900 text-slate-400'
                      }`}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bulk Selection Control Toolbar */}
      {activeTab === 'customers' && selectedCustomerIds.size > 0 && (
        <div className="bg-gradient-to-r from-sky-950/90 via-slate-900 to-indigo-950/90 border border-sky-500/40 p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-xl shadow-sky-950/50">
          <div className="flex items-center gap-3">
            <div className="px-3 py-1 rounded-xl bg-sky-500/20 border border-sky-500/30 text-sky-300 text-xs font-mono font-extrabold flex items-center gap-1.5">
              <CheckSquare className="w-4 h-4 text-sky-400" />
              <span>{selectedCustomerIds.size.toLocaleString()} Selected</span>
            </div>
            <span className="text-xs text-slate-400 hidden sm:inline">
              of {totalFilteredCustomers.toLocaleString()} matching customers
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {!isAllFilteredSelected && (
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              >
                <span>Select All Filtered ({totalFilteredCustomers.toLocaleString()})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleLaunchBulkSms(Array.from(selectedCustomerIds), 'manual')}
              className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 shadow-md shadow-sky-600/30 active:scale-95 cursor-pointer"
              title="Open Bulk Customer SMS with selected customers"
            >
              <MessageSquare className="w-4 h-4 text-white" />
              <span>Bulk SMS ({selectedCustomerIds.size.toLocaleString()})</span>
            </button>

            <button
              type="button"
              onClick={handleLaunchWhatsAppBlast}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 shadow-md shadow-emerald-600/30 active:scale-95 cursor-pointer"
              title="Open WhatsApp Marketing with this cohort pre-selected"
            >
              <MessageSquare className="w-4 h-4 text-white" />
              <span>💬 Send WhatsApp Blast ({selectedCustomerIds.size.toLocaleString()})</span>
            </button>

            {isShopOwner && (
              <>
                <button
                  type="button"
                  disabled={isExportBusy}
                  onClick={handleExportSelectedCSV}
                  className="px-3 py-1.5 bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-xl text-xs font-semibold transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {exportAction === 'bulk-excel' ? (
                    <DownProgressLabel text="Excel..." />
                  ) : (
                    <>
                      <FileSpreadsheet className="w-3.5 h-3.5 text-sky-400" />
                      <span>Export CSV</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={isExportBusy}
                  onClick={handleExportSelectedPDF}
                  className="px-3 py-1.5 bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-xl text-xs font-semibold transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {exportAction === 'bulk-pdf' ? (
                    <DownProgressLabel text="PDF..." />
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Export PDF</span>
                    </>
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleClearSelection}
              className="px-2.5 py-1.5 bg-slate-950 hover:bg-rose-950/60 text-slate-400 hover:text-rose-300 border border-slate-800 rounded-xl text-xs font-semibold transition flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Deselect All</span>
            </button>
          </div>
        </div>
      )}

      {/* Select All Filtered Helper Banner */}
      {activeTab === 'customers' && isPageSelected && totalFilteredCustomers > paginatedCustomers.length && (
        <div className="bg-sky-950/40 border border-sky-800/60 px-4 py-2.5 rounded-2xl flex items-center justify-between text-xs text-sky-200">
          <div className="flex items-center gap-2">
            <span>All <strong>{paginatedCustomers.length}</strong> customers on page {safeCurrentPage} are selected.</span>
            {!isAllFilteredSelected ? (
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                className="text-sky-400 hover:text-sky-300 underline font-bold cursor-pointer ml-1"
              >
                Select all {totalFilteredCustomers.toLocaleString()} customers matching this filter
              </button>
            ) : (
              <span className="text-emerald-400 font-bold ml-1">✓ All {totalFilteredCustomers.toLocaleString()} customers selected!</span>
            )}
          </div>
          <button
            type="button"
            onClick={handleClearSelection}
            className="text-slate-400 hover:text-slate-200 text-xs font-semibold cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}

      {/* Main Data Table */}
      {activeTab === 'customers' ? (
        customerSubView === 'sales_partial' ? (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-sky-400" />
                  <span>Customer Sales &amp; Partial Payments Tracker</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Track full, partial, and unpaid customer credit invoices and record installment payments or returns directly.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(['ALL', 'Partial', 'Unpaid', 'Paid'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSalesStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                      salesStatusFilter === st
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-950 text-slate-400 border border-slate-800'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-800">
              <table className="w-full text-left text-xs text-slate-300 min-w-[780px]">
                <thead className="bg-slate-950 text-[10px] uppercase text-slate-400 font-bold border-b border-slate-800">
                  <tr>
                    <th className="p-3">Receipt # &amp; Date</th>
                    <th className="p-3">Customer</th>
                    <th className="p-3 text-right">Total</th>
                    <th className="p-3 text-right">Paid</th>
                    <th className="p-3 text-right">Balance Due</th>
                    <th className="p-3 text-center">Status</th>
                    <th className="p-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {transactions
                    .filter((tx) => {
                      if (salesStatusFilter !== 'ALL' && tx.paymentStatus !== salesStatusFilter) return false;
                      if (!searchQuery.trim()) return true;
                      const q = searchQuery.toLowerCase();
                      return (
                        tx.receiptNumber.toLowerCase().includes(q) ||
                        (tx.customerName || '').toLowerCase().includes(q) ||
                        (tx.customerPhone || '').toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 60)
                    .map((tx) => {
                      const matchedCust =
                        customers.find((c) => c.id === tx.customerId) ||
                        customers.find((c) => c.name.toLowerCase() === (tx.customerName || '').toLowerCase()) ||
                        customers[0];
                      return (
                        <tr key={tx.id} className="hover:bg-slate-800/40">
                          <td className="p-3 font-mono">
                            <div className="font-bold text-sky-400">{tx.receiptNumber}</div>
                            <div className="text-[10px] text-slate-500">{new Date(tx.date).toLocaleString()}</div>
                          </td>
                          <td className="p-3">
                            <div className="font-bold text-white">{tx.customerName || 'Walk-in Customer'}</div>
                            {tx.customerPhone && tx.customerPhone !== 'N/A' && (
                              <div className="text-[10px] font-mono text-slate-400">{tx.customerPhone}</div>
                            )}
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-white">
                            {formatMoney(tx.grandTotal, { showDecimals: true })}
                          </td>
                          <td className="p-3 text-right font-mono text-emerald-400">
                            {formatMoney(tx.amountPaid, { showDecimals: true })}
                          </td>
                          <td className={`p-3 text-right font-mono font-extrabold ${tx.balanceDue > 0 ? 'text-rose-400' : 'text-slate-500'}`}>
                            <div>{formatMoney(tx.balanceDue, { showDecimals: true })}</div>
                            {tx.balanceDue > 0 && tx.dueDate && (() => {
                              const txDue = getDueDateStatus(tx.dueDate, tx.dueTime, tx.balanceDue);
                              return (
                                <div className={`text-[10px] font-semibold mt-0.5 ${txDue.isOverdue ? 'text-rose-300' : 'text-sky-300'}`}>
                                  Due {txDue.formattedDate}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="p-3 text-center">
                            <div className="flex flex-col items-center gap-1">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  tx.paymentStatus === 'Paid'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : tx.paymentStatus === 'Partial'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                {tx.paymentStatus}
                              </span>
                              {tx.balanceDue > 0 && tx.dueDate && (() => {
                                const txDue = getDueDateStatus(tx.dueDate, tx.dueTime, tx.balanceDue);
                                if (!txDue.isOverdue && !txDue.isDueToday) return null;
                                return (
                                  <span
                                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold border ${
                                      txDue.isOverdue
                                        ? 'bg-rose-950 text-rose-200 border-rose-500'
                                        : 'bg-amber-950 text-amber-200 border-amber-500'
                                    }`}
                                  >
                                    {txDue.badgeText}
                                  </span>
                                );
                              })()}
                            </div>
                            {tx.returnStatus && tx.returnStatus !== 'None' && (
                              <div className="text-[9px] text-amber-300 mt-0.5 font-bold">{tx.returnStatus}</div>
                            )}
                          </td>
                          <td className="p-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {tx.balanceDue > 0 && matchedCust && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDepositModalCustomer(matchedCust);
                                    setDepositModalMode('partial_payment');
                                    setDepositModalTxId(tx.id);
                                    setIsDepositModalOpen(true);
                                  }}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-bold cursor-pointer"
                                >
                                  Partial Pay
                                </button>
                              )}
                              {matchedCust && tx.returnStatus !== 'Full Return' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReturnModalCustomer(matchedCust);
                                    setReturnModalTxId(tx.id);
                                    setIsReturnModalOpen(true);
                                  }}
                                  className="px-2.5 py-1 bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-500/40 rounded-lg text-[10px] font-bold cursor-pointer"
                                >
                                  Return
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => exportReceiptPDF(tx, { storeName, storeKraPin })}
                                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-sky-400 rounded-lg cursor-pointer"
                                title="Download Receipt PDF"
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        ) : customerSubView === 'deposits' ? (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-400" />
                  <span>Customer Deposits &amp; Partial Payments Ledger</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Track advance prepayments, partial invoice settlements, and store deposit credits applied at checkout.
                </p>
              </div>
              {customers.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (customers.length > 1) {
                      setIsDepositCustomerPickerOpen(true);
                    } else {
                      setDepositModalCustomer(customers[0]);
                      setDepositModalMode('deposit');
                      setDepositModalTxId(undefined);
                      setIsDepositModalOpen(true);
                    }
                  }}
                  className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Record New Deposit / Partial Pay
                </button>
              )}
            </div>

            {customerDeposits.length === 0 ? (
              <div className="p-12 text-center bg-slate-950/60 border border-slate-800 rounded-2xl text-slate-400 text-xs">
                No customer deposits or partial invoice payments recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-800">
                <table className="w-full text-left text-xs text-slate-300 min-w-[740px]">
                  <thead className="bg-slate-950 text-[10px] uppercase text-slate-400 font-bold border-b border-slate-800">
                    <tr>
                      <th className="p-3">Ref # &amp; Date</th>
                      <th className="p-3">Customer</th>
                      <th className="p-3">Entry Type</th>
                      <th className="p-3">Channel &amp; Ref</th>
                      <th className="p-3">Linked Invoice / Notes</th>
                      <th className="p-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {customerDeposits.map((dep) => (
                      <tr key={dep.id} className="hover:bg-slate-800/40">
                        <td className="p-3 font-mono">
                          <div className="font-bold text-sky-400">{dep.receiptRef}</div>
                          <div className="text-[10px] text-slate-500">{new Date(dep.date).toLocaleString()}</div>
                        </td>
                        <td className="p-3 font-bold text-white">{dep.customerName}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-emerald-300 uppercase">
                            {dep.type.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="p-3 font-mono text-[11px]">
                          {dep.paymentMethod.toUpperCase()} {dep.referenceNo ? `(${dep.referenceNo})` : ''}
                        </td>
                        <td className="p-3 text-[11px] text-slate-400">
                          {dep.linkedReceiptNumber && (
                            <span className="font-mono text-amber-300 mr-2">Inv: {dep.linkedReceiptNumber}</span>
                          )}
                          {dep.notes || `By ${dep.recordedBy}`}
                        </td>
                        <td className="p-3 text-right font-mono font-extrabold text-emerald-400">
                          {formatMoney(dep.amount, { showDecimals: true })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : customerSubView === 'returns' ? (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-amber-400" />
                  <span>Customer Goods Returns &amp; Stock Restoration Workflow</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Handle partial or full returns, cash/M-Pesa payouts or store credit, and verify exactly how resellable items return to inventory.
                </p>
              </div>
              {customers.length > 0 && transactions.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setReturnModalCustomer(customers[0]);
                    setReturnModalTxId(transactions[0]?.id);
                    setIsReturnModalOpen(true);
                  }}
                  className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" /> Process Goods Return
                </button>
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-700/40 text-xs text-emerald-200 flex items-start gap-2.5">
              <PackageCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong>How Returned Items Go Back Into Stock:</strong> Each returned line item is inspected on the return screen. Items marked{' '}
                <span className="text-emerald-300 font-bold">Resellable</span> automatically add their returned quantity back to{' '}
                <code className="font-mono text-[11px]">stockQuantity</code> (logged in the Security &amp; Stock Audit Trail), while{' '}
                <span className="text-rose-300 font-bold">Damaged / Defective</span> units are quarantined with <strong>0</strong> units added back to sellable inventory.
              </div>
            </div>

            {customerReturns.length === 0 ? (
              <div className="p-12 text-center bg-slate-950/60 border border-slate-800 rounded-2xl text-slate-400 text-xs">
                No customer goods returns processed yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {customerReturns.map((ret) => (
                  <div key={ret.id} className="p-4 bg-slate-950 border border-slate-800 rounded-2xl space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-amber-300">{ret.returnNumber}</span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-800 text-sky-300 font-mono text-[10px] font-bold">
                          Credit Note: {ret.creditNoteNumber}
                        </span>
                        <span className="text-white font-bold">{ret.customerName}</span>
                        <span className="text-slate-500 font-mono">Orig: {ret.originalReceiptNumber}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-extrabold text-amber-300">
                          {formatMoney(ret.totalRefundAmount, { showDecimals: true })}
                        </span>
                        <button
                          type="button"
                          onClick={() => exportCustomerReturnPDF(ret, { storeName, storeKraPin })}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-sky-300 rounded-lg text-[10px] font-bold cursor-pointer"
                        >
                          Download PDF
                        </button>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-400 flex flex-wrap gap-3">
                      <span>Date: {new Date(ret.date).toLocaleString()}</span>
                      <span>Mode: <strong className="text-slate-200">{ret.refundMode.replace(/_/g, ' ').toUpperCase()}</strong></span>
                      {ret.cashRefundAmount > 0 && <span>Cash/M-Pesa Out: <strong className="text-amber-300">{formatMoney(ret.cashRefundAmount)}</strong></span>}
                      {ret.creditIssuedAmount > 0 && <span>Deposit Credit: <strong className="text-emerald-300">{formatMoney(ret.creditIssuedAmount)}</strong></span>}
                      {ret.debtReducedAmount > 0 && <span>Debt Reduced: <strong className="text-sky-300">{formatMoney(ret.debtReducedAmount)}</strong></span>}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {ret.items.map((it) => (
                        <span
                          key={it.productId}
                          className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border ${
                            it.addedBackToStock
                              ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                              : 'bg-rose-950/60 border-rose-800/60 text-rose-300'
                          }`}
                        >
                          {it.productName} x{it.quantityReturned}:{' '}
                          {it.addedBackToStock
                            ? `Restocked +${it.quantityReturned}${it.stockAfterReturn !== undefined ? ` (Stock -> ${it.stockAfterReturn})` : ''}`
                            : 'Damaged Write-Off (0 Restocked)'}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : customerSubView === 'complaints' ? (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                  <MessageSquareWarning className="w-4 h-4 text-rose-400" />
                  <span>Customer Complaints &amp; Resolution Desk</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Track open issues, product defects, billing queries, and resolution notes per customer.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(['ALL', 'Open', 'In Review', 'Escalated', 'Resolved'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setComplaintStatusFilter(st)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      complaintStatusFilter === st
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-950 text-slate-400 border border-slate-800'
                    }`}
                  >
                    {st}
                  </button>
                ))}
                {customers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setComplaintModalCustomer(customers[0]);
                      setEditingComplaint(null);
                      setIsComplaintModalOpen(true);
                    }}
                    className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Log Complaint
                  </button>
                )}
              </div>
            </div>

            {customerComplaints.filter(
              (c) => complaintStatusFilter === 'ALL' || c.status === complaintStatusFilter
            ).length === 0 ? (
              <div className="p-12 text-center bg-slate-950/60 border border-slate-800 rounded-2xl text-slate-400 text-xs">
                No customer complaints match this filter.
              </div>
            ) : (
              <div className="space-y-2.5">
                {customerComplaints
                  .filter((c) => complaintStatusFilter === 'ALL' || c.status === complaintStatusFilter)
                  .map((cmp) => {
                    const matchedCust = customers.find((cu) => cu.id === cmp.customerId) || customers[0];
                    return (
                      <div key={cmp.id} className="p-4 bg-slate-950 border border-slate-800 rounded-2xl space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-rose-400">{cmp.complaintNumber}</span>
                            <span className="font-bold text-white">{cmp.subject}</span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px]">
                              {cmp.category}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[10px] font-bold">
                              {cmp.priority}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                cmp.status === 'Resolved'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : cmp.status === 'Escalated'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {cmp.status}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setComplaintModalCustomer(matchedCust);
                                setEditingComplaint(cmp);
                                setIsComplaintModalOpen(true);
                              }}
                              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-sky-300 rounded-lg text-[10px] font-bold cursor-pointer"
                            >
                              Manage / Resolve
                            </button>
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Customer: <strong className="text-slate-200">{cmp.customerName}</strong>
                          {cmp.linkedReceiptNumber && ` • Receipt: ${cmp.linkedReceiptNumber}`}
                          {cmp.productName && ` • Product: ${cmp.productName}`}
                        </div>
                        <p className="text-slate-300">{cmp.description}</p>
                        {cmp.resolutionNotes && (
                          <div className="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-800/40 text-emerald-300 text-[11px]">
                            Resolution: {cmp.resolutionNotes}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        ) : customerSubView === 'reminders' ? (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl p-4 space-y-4">
            {!canViewCreditCustomers ? (
              <div className="p-8 text-center space-y-2.5">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
                  <Lock className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-white">Customers on Credit Locked</h4>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  The &ldquo;View Customers on Credit&rdquo; permission is OFF for this account. Ask the store owner to enable it in Staff &amp; Attendance.
                </p>
              </div>
            ) : (() => {
              const allDebtorRecords = customers
                .filter((c) => (c.currentBalanceDue || 0) > 0)
                .map((c) => ({
                  customer: c,
                  debt: c.currentBalanceDue || 0,
                  dueInfo: resolveCustomerCreditDueInfo(c, transactions),
                }))
                .filter(({ customer: c }) => {
                  if (!searchQuery.trim()) return true;
                  const q = searchQuery.toLowerCase().trim();
                  return (
                    c.name.toLowerCase().includes(q) ||
                    (c.phone || '').toLowerCase().includes(q)
                  );
                })
                .filter(({ dueInfo }) => {
                  if (dueReminderFilter === 'overdue') return dueInfo.status.isOverdue;
                  if (dueReminderFilter === 'due_soon') return dueInfo.status.isDueToday || (dueInfo.status.hasDueDate && !dueInfo.status.isOverdue);
                  return true;
                })
                .sort((a, b) => {
                  const score = (d: typeof a) =>
                    d.dueInfo.status.isOverdue ? 0 : d.dueInfo.status.isDueToday ? 1 : d.dueInfo.status.hasDueDate ? 2 : 3;
                  const diff = score(a) - score(b);
                  return diff !== 0 ? diff : b.debt - a.debt;
                });

              const overdueCount = allDebtorRecords.filter((r) => r.dueInfo.status.isOverdue).length;
              const reminderCustomerIds = allDebtorRecords.map((r) => r.customer.id);

              return (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                        <Bell className="w-4 h-4 text-amber-400" />
                        <span>Credit Due Payment Reminders</span>
                        {overdueCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/40">
                            {overdueCount} Overdue
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Follow up unpaid credit balances via one-tap Call, WhatsApp, SMS, or Bulk SMS, or collect Payment-In.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {([
                        { id: 'all', label: 'All Credit Owing' },
                        { id: 'overdue', label: 'Overdue Only' },
                        { id: 'due_soon', label: 'Scheduled / Due Today' },
                      ] as const).map((pill) => (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setDueReminderFilter(pill.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                            dueReminderFilter === pill.id
                              ? 'bg-amber-600 text-white'
                              : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                          }`}
                        >
                          {pill.label}
                        </button>
                      ))}
                      {reminderCustomerIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleLaunchBulkSms(reminderCustomerIds, 'credit')}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Bulk SMS ({reminderCustomerIds.length})</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {allDebtorRecords.length === 0 ? (
                    <div className="p-12 text-center bg-slate-950/60 border border-slate-800 rounded-2xl text-slate-400 text-xs">
                      No credit balances match this due reminder filter.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                      {allDebtorRecords.map(({ customer: c, debt, dueInfo }) => {
                        const dialPhone = sanitizePhoneForDial(c.phone);
                        const smsHref = getCustomerSmsHref(c);
                        return (
                          <div
                            key={c.id}
                            className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 flex flex-col justify-between"
                          >
                            <div className="space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-rose-600 to-amber-600 flex items-center justify-center text-white font-extrabold text-xs shrink-0">
                                    {c.name.slice(0, 2).toUpperCase()}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-100 text-sm truncate">{c.name}</div>
                                    <div className="text-[11px] font-mono text-slate-400 truncate">
                                      {c.phone && c.phone !== 'N/A' ? c.phone : 'No phone number'}
                                    </div>
                                  </div>
                                </div>
                                {dueInfo.status.hasDueDate ? (
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${
                                      dueInfo.status.isOverdue
                                        ? 'bg-rose-950 text-rose-200 border-rose-500'
                                        : dueInfo.status.isDueToday
                                        ? 'bg-amber-950 text-amber-200 border-amber-500'
                                        : 'bg-sky-950 text-sky-200 border-sky-500/60'
                                    }`}
                                  >
                                    {dueInfo.status.badgeText || `Due ${dueInfo.status.formattedDate}`}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 shrink-0">
                                    Credit Owing
                                  </span>
                                )}
                              </div>

                              <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs">
                                <div>
                                  <span className="text-[10px] text-slate-400 block">Total Purchases</span>
                                  <span className="font-mono font-bold text-slate-100">
                                    {formatMoney(c.totalPurchases || 0)}
                                  </span>
                                </div>
                                <div className="text-right">
                                  <span className="text-[10px] text-slate-400 block">Outstanding Debt</span>
                                  <span className="font-mono font-black text-rose-400">
                                    {formatMoney(debt, { showDecimals: true })}
                                  </span>
                                </div>
                              </div>

                              {dialPhone && (
                                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
                                  <a
                                    href={`tel:${dialPhone}`}
                                    className="py-1.5 px-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300 flex items-center justify-center gap-1 transition"
                                  >
                                    <Phone className="w-3.5 h-3.5" />
                                    <span>Call</span>
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleQuickWhatsAppCustomer(c)}
                                    className="py-1.5 px-2 rounded-xl bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/60 text-emerald-300 flex items-center justify-center gap-1 transition cursor-pointer"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    <span>WhatsApp</span>
                                  </button>
                                  <a
                                    href={smsHref}
                                    className="py-1.5 px-2 rounded-xl bg-sky-950/70 hover:bg-sky-900 border border-sky-700/60 text-sky-300 flex items-center justify-center gap-1 transition"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                    <span>SMS</span>
                                  </a>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setViewingCustomer(c);
                                  setIsCustomerDetailsOpen(true);
                                }}
                                className="flex-1 py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition"
                              >
                                <Eye className="w-3.5 h-3.5 text-sky-400" />
                                <span>View Ledger / Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPayingCustomer(c);
                                  setIsCustomerPayOpen(true);
                                }}
                                className="flex-1 py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1 shadow-sm cursor-pointer transition"
                              >
                                <DollarSign className="w-3.5 h-3.5" />
                                <span>Settle Debt (Payment-In)</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        ) : (
        <div>
          {filteredCustomers.length === 0 ? (
            <div className="p-16 text-center bg-slate-900 border border-slate-800 rounded-3xl">
              {isHydratingContacts && customers.length === 0 ? (
                <>
                  <RefreshCw className="w-10 h-10 mx-auto text-sky-400 mb-3 animate-spin" />
                  <h3 className="font-bold text-slate-200 text-base">Loading cached contacts...</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Checking local IndexedDB cache first.
                  </p>
                </>
              ) : isCustomersWaitingForSync ? (
                <>
                  <CloudOff className="w-12 h-12 mx-auto text-amber-400 mb-3" />
                  <h3 className="font-bold text-amber-200 text-base">
                    Contacts waiting for cloud sync (data is safe in cloud)
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                    Your customer records are safely stored in the cloud and will appear automatically once cloud sync resumes.
                  </p>
                </>
              ) : (
                <>
                  <Users className="w-12 h-12 mx-auto text-slate-600 mb-3" />
                  <h3 className="font-bold text-slate-200 text-base">No customers match your criteria</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Try adjusting your search query or filter settings, or add a new customer.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
              {/* Select Page Bar */}
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={handleToggleSelectPage}
                  className="inline-flex items-center gap-2 text-slate-300 hover:text-white font-semibold cursor-pointer"
                >
                  {isPageSelected ? (
                    <CheckSquare className="w-4 h-4 text-sky-400" />
                  ) : isPageIndeterminate ? (
                    <MinusSquare className="w-4 h-4 text-sky-400" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-500" />
                  )}
                  <span>{isPageSelected ? 'Deselect Page' : `Select Page (${paginatedCustomers.length})`}</span>
                </button>
                <span className="text-[11px] font-mono text-slate-400">
                  {totalFilteredCustomers.toLocaleString()} contact{totalFilteredCustomers === 1 ? '' : 's'}
                </span>
              </div>

              {/* Contact Cards Grid */}
              <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {paginatedCustomers.map((c) => {
                  const debt = getVisibleCustomerDebt(c);
                  const isSelected = selectedCustomerIds.has(c.id);
                  const creditDueInfo = canViewCreditCustomers && debt > 0 ? resolveCustomerCreditDueInfo(c, transactions) : null;
                  const dialPhone = sanitizePhoneForDial(c.phone);
                  const smsHref = getCustomerSmsHref(c);

                  return (
                    <div
                      key={c.id}
                      className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition ${
                        isSelected
                          ? 'bg-sky-950/35 border-sky-500/60 ring-1 ring-sky-500/30'
                          : 'bg-slate-950/90 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="space-y-3">
                        {/* Card Top: Checkbox, Avatar, Name & Status */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => handleToggleCustomer(c.id)}
                              className="mt-0.5 p-1 hover:bg-slate-800 rounded-lg transition cursor-pointer shrink-0"
                              title={isSelected ? 'Deselect Customer' : 'Select Customer'}
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-sky-400" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-600 hover:text-slate-400" />
                              )}
                            </button>
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-600 to-indigo-600 flex items-center justify-center text-white font-extrabold text-xs shadow-md shadow-sky-600/20 shrink-0">
                              {c.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <h4 className="font-bold text-slate-100 text-sm truncate">{c.name}</h4>
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-sky-500/10 text-sky-400 border border-sky-500/20">
                                  {c.customerType || 'Individual'}
                                </span>
                                {c.address && (
                                  <span className="text-[10px] text-slate-400 truncate max-w-[140px] flex items-center gap-0.5">
                                    <MapPin className="w-2.5 h-2.5 shrink-0" />
                                    {c.address}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {debt > 0 ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 shrink-0">
                              {creditDueInfo?.status.isOverdue ? 'Overdue' : 'Credit Due'}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                              Clear
                            </span>
                          )}
                        </div>

                        {/* Phone Number & One-Tap Call / WhatsApp / SMS */}
                        <div className="bg-slate-900 border border-slate-800/90 rounded-xl p-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono font-semibold text-slate-200 truncate">
                              {c.phone && c.phone !== 'N/A' ? c.phone : 'No phone number'}
                            </span>
                            {c.contactsList && c.contactsList.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCustomerForContactsList(c);
                                  setIsCustomerContactsListOpen(true);
                                }}
                                className="px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 text-[10px] font-bold cursor-pointer shrink-0"
                              >
                                +{c.contactsList.length - 1} more
                              </button>
                            )}
                          </div>
                          {dialPhone ? (
                            <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
                              <a
                                href={`tel:${dialPhone}`}
                                className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 flex items-center justify-center gap-1 transition"
                              >
                                <Phone className="w-3 h-3" />
                                <span>Call</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => handleQuickWhatsAppCustomer(c)}
                                className="py-1.5 px-2 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/60 text-emerald-300 flex items-center justify-center gap-1 transition cursor-pointer"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>WhatsApp</span>
                              </button>
                              <a
                                href={smsHref}
                                className="py-1.5 px-2 rounded-lg bg-sky-950/70 hover:bg-sky-900 border border-sky-700/60 text-sky-300 flex items-center justify-center gap-1 transition"
                              >
                                <MessageSquare className="w-3 h-3" />
                                <span>SMS</span>
                              </a>
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-500">Add a phone number to enable Call, WhatsApp &amp; SMS</div>
                          )}
                        </div>

                        {/* Total Purchases & Outstanding Debt */}
                        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-900 border border-slate-800/90 text-xs">
                          <div>
                            <span className="text-[10px] text-slate-400 block">Total Purchases</span>
                            <span className="font-mono font-bold text-slate-100">
                              {formatMoney(c.totalPurchases || 0, { showDecimals: true })}
                            </span>
                            {(c.depositBalance || 0) > 0 && (
                              <span className="block text-[10px] text-emerald-400 font-bold">
                                Deposit: {formatMoney(c.depositBalance || 0)}
                              </span>
                            )}
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] text-slate-400 block">
                              {canViewCreditCustomers ? 'Outstanding Debt' : 'My Credit Today'}
                            </span>
                            <span className={`font-mono font-black ${debt > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                              {canViewCreditCustomers || canViewOwnSales
                                ? formatMoney(debt, { showDecimals: true })
                                : 'Locked'}
                            </span>
                            {debt > 0 && creditDueInfo?.status.hasDueDate && (
                              <span
                                className={`block text-[10px] font-semibold ${
                                  creditDueInfo.status.isOverdue ? 'text-rose-300' : 'text-sky-300'
                                }`}
                              >
                                Due: {creditDueInfo.status.formattedDate}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Primary Card Actions: View Ledger / Edit + Settle Debt (Payment-In) */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setViewingCustomer(c);
                              setIsCustomerDetailsOpen(true);
                            }}
                            className="flex-1 py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition"
                          >
                            <Eye className="w-3.5 h-3.5 text-sky-400" />
                            <span>View Ledger / Edit</span>
                          </button>

                          {debt > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPayingCustomer(c);
                                setIsCustomerPayOpen(true);
                              }}
                              className="flex-1 py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1 shadow-sm cursor-pointer transition"
                            >
                              <DollarSign className="w-3.5 h-3.5" />
                              <span>Settle Debt (Payment-In)</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setDepositModalCustomer(c);
                                setDepositModalMode('deposit');
                                setDepositModalTxId(undefined);
                                setIsDepositModalOpen(true);
                              }}
                              className="flex-1 py-2 px-2.5 rounded-xl bg-sky-600/90 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1 shadow-sm cursor-pointer transition"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                              <span>Payment-In / Deposit</span>
                            </button>
                          )}
                        </div>

                        {/* Secondary Quick Tools */}
                        <div className="flex items-center justify-end gap-1 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCustomer(c);
                              setIsCustomerEditOpen(true);
                            }}
                            title="Edit Customer Details"
                            className="p-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-lg transition cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReturnModalCustomer(c);
                              setReturnModalTxId(undefined);
                              setIsReturnModalOpen(true);
                            }}
                            title="Process Goods Return & Stock Restoration"
                            className="p-1.5 bg-slate-900 hover:bg-amber-900/50 border border-slate-800 text-amber-300 rounded-lg transition cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPromoCustomer(c);
                              setIsPromoGeneratorOpen(true);
                            }}
                            title={`Generate AI Promotion for ${c.name}`}
                            className="p-1.5 bg-slate-900 hover:bg-purple-900/50 border border-slate-800 text-purple-300 rounded-lg transition cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                          </button>
                          {c.id !== 'cust-1' && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomerPrompt(c)}
                              title="Delete Customer Profile"
                              className="p-1.5 bg-slate-900 hover:bg-rose-900/60 border border-slate-800 text-slate-400 hover:text-rose-300 rounded-lg transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* High-Performance Pagination Bar */}
              <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
                {/* Summary & Page Size selector */}
                <div className="flex items-center gap-4 flex-wrap">
                  <span className="text-slate-400">
                    Showing <strong className="text-white font-mono">{totalFilteredCustomers === 0 ? 0 : startIndex + 1}</strong> –{' '}
                    <strong className="text-white font-mono">{endIndex}</strong> of{' '}
                    <strong className="text-sky-400 font-mono">{totalFilteredCustomers.toLocaleString()}</strong> customers
                  </span>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-500 font-semibold">Per Page:</span>
                    <select
                      value={pageSize}
                      onChange={(e) => setPageSize(Number(e.target.value))}
                      className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1 text-slate-200 text-xs font-mono font-bold outline-none cursor-pointer hover:border-slate-700"
                    >
                      <option value={20}>20</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                      <option value={200}>200</option>
                    </select>
                  </div>
                </div>

                {/* Page Navigation Controls */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {/* First Page */}
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage(1)}
                    className="p-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                    title="First Page"
                  >
                    <ChevronsLeft className="w-4 h-4" />
                  </button>

                  {/* Previous Page */}
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed transition flex items-center gap-1 cursor-pointer"
                    title="Previous Page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span className="hidden sm:inline">Prev</span>
                  </button>

                  {/* Numbered Page Buttons with Ellipses */}
                  {(() => {
                    const pages: (number | string)[] = [];
                    const maxButtons = 7;
                    if (totalPages <= maxButtons) {
                      for (let i = 1; i <= totalPages; i++) pages.push(i);
                    } else {
                      pages.push(1);
                      if (safeCurrentPage > 3) {
                        pages.push('...');
                      }
                      const start = Math.max(2, safeCurrentPage - 1);
                      const end = Math.min(totalPages - 1, safeCurrentPage + 1);
                      for (let i = start; i <= end; i++) {
                        if (!pages.includes(i)) pages.push(i);
                      }
                      if (safeCurrentPage < totalPages - 2) {
                        pages.push('...');
                      }
                      if (!pages.includes(totalPages)) pages.push(totalPages);
                    }
                    return pages.map((p, idx) => {
                      if (p === '...') {
                        return (
                          <span key={`ellipsis-${idx}`} className="px-2 py-1 text-slate-600 font-mono">
                            ...
                          </span>
                        );
                      }
                      const isCurrent = p === safeCurrentPage;
                      return (
                        <button
                          key={`page-${p}`}
                          type="button"
                          onClick={() => setCurrentPage(Number(p))}
                          className={`min-w-8 h-8 rounded-xl font-mono text-xs font-bold transition flex items-center justify-center cursor-pointer ${
                            isCurrent
                              ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30 ring-1 ring-sky-400'
                              : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800'
                          }`}
                        >
                          {p}
                        </button>
                      );
                    });
                  })()}

                  {/* Next Page */}
                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed transition flex items-center gap-1 cursor-pointer"
                    title="Next Page"
                  >
                    <span className="hidden sm:inline">Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  {/* Last Page */}
                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage(totalPages)}
                    className="p-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                    title="Last Page"
                  >
                    <ChevronsRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Direct Jump-to-Page Input */}
                {totalPages > 3 && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const num = parseInt(jumpPageInput, 10);
                      if (!isNaN(num) && num >= 1 && num <= totalPages) {
                        setCurrentPage(num);
                        setJumpPageInput('');
                      }
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <span className="text-[11px] text-slate-500">Jump to:</span>
                    <input
                      type="number"
                      min={1}
                      max={totalPages}
                      value={jumpPageInput}
                      onChange={(e) => setJumpPageInput(e.target.value)}
                      placeholder={safeCurrentPage.toString()}
                      className="w-14 bg-slate-900 border border-slate-800 rounded-xl px-2 py-1 text-slate-200 text-xs font-mono text-center outline-none focus:border-sky-500"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-sky-400 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      Go
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
        )
      ) : (
        <div>
          {filteredSuppliers.length === 0 ? (
            <div className="p-16 text-center bg-slate-900 border border-slate-800 rounded-3xl">
              {isHydratingContacts && suppliers.length === 0 ? (
                <>
                  <RefreshCw className="w-10 h-10 mx-auto text-indigo-400 mb-3 animate-spin" />
                  <h3 className="font-bold text-slate-200 text-base">Loading cached suppliers...</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Checking local IndexedDB cache first.
                  </p>
                </>
              ) : isSuppliersWaitingForSync ? (
                <>
                  <CloudOff className="w-12 h-12 mx-auto text-amber-400 mb-3" />
                  <h3 className="font-bold text-amber-200 text-base">
                    Contacts waiting for cloud sync (data is safe in cloud)
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                    Your supplier records are safely stored in the cloud and will appear automatically once cloud sync resumes.
                  </p>
                </>
              ) : (
                <>
                  <Building2 className="w-12 h-12 mx-auto text-slate-600 mb-3" />
                  <h3 className="font-bold text-slate-200 text-base">No suppliers match your criteria</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Try adjusting your search query or add a new supplier/vendor profile.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredSuppliers.map((s) => {
                const debt = s.currentBalanceDue || 0;
                const dialPhone = sanitizePhoneForDial(s.phone);
                const smsBody = encodeURIComponent(
                  `Hello ${s.contactPerson || s.name}, this is ${storeName || 'Rofani POS'} regarding product supply and catalog restock.`
                );
                const smsHref = dialPhone ? `sms:${dialPhone}?body=${smsBody}` : '';

                return (
                  <div
                    key={s.id}
                    className="bg-slate-950/90 border border-slate-800 hover:border-slate-700 rounded-2xl p-4 flex flex-col justify-between gap-3 transition"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center text-white font-extrabold text-xs shadow-md shadow-indigo-600/20 shrink-0">
                            <Building2 className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-bold text-slate-100 text-sm truncate">{s.name}</h4>
                            <div className="text-[11px] text-slate-400 truncate">
                              {s.contactPerson || 'Primary Contact'}
                              {s.categorySpecialty ? ` • ${s.categorySpecialty}` : ''}
                            </div>
                          </div>
                        </div>
                        {debt > 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 shrink-0">
                            Payable Due
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                            Settled
                          </span>
                        )}
                      </div>

                      <div className="bg-slate-900 border border-slate-800/90 rounded-xl p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-semibold text-slate-200 truncate">
                            {s.phone && s.phone !== 'N/A' ? s.phone : 'No phone number'}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {s.paymentTerms || 'Net 30 Days'}
                          </span>
                        </div>
                        {dialPhone && (
                          <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
                            <a
                              href={`tel:${dialPhone}`}
                              className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 flex items-center justify-center gap-1 transition"
                            >
                              <Phone className="w-3 h-3" />
                              <span>Call</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => handleQuickWhatsAppSupplier(s)}
                              className="py-1.5 px-2 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/60 text-emerald-300 flex items-center justify-center gap-1 transition cursor-pointer"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>WhatsApp</span>
                            </button>
                            <a
                              href={smsHref}
                              className="py-1.5 px-2 rounded-lg bg-sky-950/70 hover:bg-sky-900 border border-sky-700/60 text-sky-300 flex items-center justify-center gap-1 transition"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>SMS</span>
                            </a>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-900 border border-slate-800/90 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-400 block">Total Supplied</span>
                          <span className="font-mono font-bold text-slate-100">
                            {formatMoney(s.totalSuppliedValue || 0, { showDecimals: true })}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 block">Payable Owed</span>
                          <span className={`font-mono font-black ${debt > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                            {formatMoney(debt, { showDecimals: true })}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setViewingSupplier(s);
                            setIsSupplierDetailsOpen(true);
                          }}
                          className="flex-1 py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition"
                        >
                          <Eye className="w-3.5 h-3.5 text-indigo-400" />
                          <span>View Ledger / Edit</span>
                        </button>
                        {debt > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setPayingSupplier(s);
                              setIsSupplierPayOpen(true);
                            }}
                            className="flex-1 py-2 px-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center justify-center gap-1 shadow-sm cursor-pointer transition"
                          >
                            <DollarSign className="w-3.5 h-3.5" />
                            <span>Pay Balance</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setViewingSupplierHistory(s);
                              setIsSupplierHistoryOpen(true);
                            }}
                            className="flex-1 py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>History</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-1 pt-0.5">
                        {debt > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setViewingSupplierHistory(s);
                              setIsSupplierHistoryOpen(true);
                            }}
                            title="View Supplier Payment History"
                            className="p-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-sky-400 rounded-lg transition cursor-pointer"
                          >
                            <Clock className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSupplier(s);
                            setIsSupplierEditOpen(true);
                          }}
                          title="Edit Supplier Profile"
                          className="p-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-lg transition cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSupplierPrompt(s)}
                          title="Delete Supplier"
                          className="p-1.5 bg-slate-900 hover:bg-rose-900/60 border border-slate-800 text-slate-400 hover:text-rose-300 rounded-lg transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  )}

      {/* Sub-Modals */}
      <CustomerEditModal
        isOpen={isCustomerEditOpen}
        onClose={() => {
          setIsCustomerEditOpen(false);
          setEditingCustomer(null);
        }}
        customer={editingCustomer}
        customers={customers}
        onSave={onSaveCustomer}
        onSelectExistingCustomer={(existingCust) => {
          setIsCustomerEditOpen(false);
          setEditingCustomer(null);
          setViewingCustomer(existingCust);
          setIsCustomerDetailsOpen(true);
        }}
      />

      <CustomerDebtPaymentModal
        isOpen={isCustomerPayOpen}
        onClose={() => {
          setIsCustomerPayOpen(false);
          setPayingCustomer(null);
        }}
        customer={payingCustomer}
        currentUser={currentUser}
        onRecordPayment={onRecordCustomerDebtPayment}
      />

      <CustomerDetailsModal
        isOpen={isCustomerDetailsOpen}
        onClose={() => {
          setIsCustomerDetailsOpen(false);
          setViewingCustomer(null);
        }}
        customer={viewingCustomer}
        transactions={transactions}
        deposits={customerDeposits}
        returns={customerReturns}
        complaints={customerComplaints}
        onOpenEdit={(c) => {
          setEditingCustomer(c);
          setIsCustomerEditOpen(true);
        }}
        onOpenRepayment={(c) => {
          setPayingCustomer(c);
          setIsCustomerPayOpen(true);
        }}
        onOpenDeposit={(c, mode = 'deposit', txId) => {
          setDepositModalCustomer(c);
          setDepositModalMode(mode);
          setDepositModalTxId(txId);
          setIsDepositModalOpen(true);
        }}
        onOpenReturn={(c, txId) => {
          setReturnModalCustomer(c);
          setReturnModalTxId(txId);
          setIsReturnModalOpen(true);
        }}
        onOpenComplaint={(c, existingCmp) => {
          setComplaintModalCustomer(c);
          setEditingComplaint(existingCmp || null);
          setIsComplaintModalOpen(true);
        }}
        onOpenContactsList={(c) => {
          setIsCustomerDetailsOpen(false);
          setSelectedCustomerForContactsList(c);
          setIsCustomerContactsListOpen(true);
        }}
      />

      {onRecordCustomerDepositOrPayment && (
        <>
          <CustomerDepositModal
            isOpen={isDepositModalOpen}
            onClose={() => {
              setIsDepositModalOpen(false);
              setDepositModalCustomer(null);
              setDepositModalTxId(undefined);
            }}
            customer={depositModalCustomer}
            customers={customers}
            onSelectCustomer={(cust) => setDepositModalCustomer(cust)}
            onAddCustomer={onSaveCustomer}
            transactions={transactions}
            currentUser={currentUser}
            initialMode={depositModalMode}
            initialTransactionId={depositModalTxId}
            onRecordDepositOrPayment={onRecordCustomerDepositOrPayment}
          />
          <SearchableCustomerPickerModal
            isOpen={isDepositCustomerPickerOpen}
            onClose={() => setIsDepositCustomerPickerOpen(false)}
            customers={customers}
            onSelectCustomer={(cust) => {
              setDepositModalCustomer(cust);
              setDepositModalMode('deposit');
              setDepositModalTxId(undefined);
              setIsDepositModalOpen(true);
            }}
            onAddCustomer={onSaveCustomer}
            title="Select Customer (Payment-In / Deposit)"
          />
        </>
      )}

      {onProcessCustomerReturn && (
        <CustomerReturnModal
          isOpen={isReturnModalOpen}
          onClose={() => {
            setIsReturnModalOpen(false);
            setReturnModalCustomer(null);
            setReturnModalTxId(undefined);
          }}
          customer={returnModalCustomer}
          transactions={transactions}
          products={products}
          existingReturns={customerReturns}
          currentUser={currentUser}
          initialTransactionId={returnModalTxId}
          storeName={storeName}
          storeKraPin={storeKraPin}
          onProcessReturn={onProcessCustomerReturn}
        />
      )}

      {onSaveCustomerComplaint && (
        <CustomerComplaintModal
          isOpen={isComplaintModalOpen}
          onClose={() => {
            setIsComplaintModalOpen(false);
            setComplaintModalCustomer(null);
            setEditingComplaint(null);
          }}
          customer={complaintModalCustomer}
          complaintToEdit={editingComplaint}
          transactions={transactions}
          products={products}
          currentUser={currentUser}
          onSaveComplaint={onSaveCustomerComplaint}
        />
      )}

      <CustomerContactsListModal
        isOpen={isCustomerContactsListOpen}
        onClose={() => {
          setIsCustomerContactsListOpen(false);
          setSelectedCustomerForContactsList(null);
        }}
        customer={selectedCustomerForContactsList}
        onSaveCustomer={(updated) => {
          onSaveCustomer(updated);
          setSelectedCustomerForContactsList(updated);
        }}
      />

      <SupplierEditModal
        isOpen={isSupplierEditOpen}
        onClose={() => {
          setIsSupplierEditOpen(false);
          setEditingSupplier(null);
        }}
        supplier={editingSupplier}
        suppliers={suppliers}
        onSave={onSaveSupplier}
        onDeleteSupplier={handleDeleteSupplierPrompt}
        onSelectExistingSupplier={(existingSup) => {
          setIsSupplierEditOpen(false);
          setEditingSupplier(null);
          setViewingSupplier(existingSup);
          setIsSupplierDetailsOpen(true);
        }}
      />

      <SupplierPaymentModal
        isOpen={isSupplierPayOpen}
        onClose={() => {
          setIsSupplierPayOpen(false);
          setPayingSupplier(null);
        }}
        supplier={payingSupplier}
        currentUser={currentUser}
        onRecordPayment={onRecordSupplierPayment}
      />

      <SupplierDetailsModal
        isOpen={isSupplierDetailsOpen}
        onClose={() => {
          setIsSupplierDetailsOpen(false);
          setViewingSupplier(null);
        }}
        supplier={viewingSupplier}
        products={products}
        onOpenEdit={(s) => {
          setEditingSupplier(s);
          setIsSupplierEditOpen(true);
        }}
        onOpenPayment={(s) => {
          setPayingSupplier(s);
          setIsSupplierPayOpen(true);
        }}
        onNavigateToRestock={onNavigateToRestock}
        onDeleteSupplier={handleDeleteSupplierPrompt}
      />

      <SupplierPaymentHistoryModal
        isOpen={isSupplierHistoryOpen}
        onClose={() => {
          setIsSupplierHistoryOpen(false);
          setViewingSupplierHistory(null);
        }}
        supplier={viewingSupplierHistory}
        cashTransactions={cashTransactions}
        onOpenPayment={(s) => {
          setPayingSupplier(s);
          setIsSupplierPayOpen(true);
        }}
      />

      <ContactsImportExportModal
        isOpen={isImportExportOpen}
        onClose={() => setIsImportExportOpen(false)}
        targetType={activeTab === 'suppliers' ? 'suppliers' : 'customers'}
        customers={customers}
        suppliers={suppliers}
        onImportCustomers={onImportCustomers}
        onImportSuppliers={onImportSuppliers}
        onOpenPhonebook={() => setIsPhonebookModalOpen(true)}
      />

      {/* MODAL: DIRECT PHONEBOOK CONTACTS IMPORTER */}
      <PhonebookImportModal
        isOpen={isPhonebookModalOpen}
        onClose={() => setIsPhonebookModalOpen(false)}
        defaultTarget={activeTab === 'suppliers' ? 'suppliers' : 'customers'}
        customers={customers}
        suppliers={suppliers}
        onImportCustomers={onImportCustomers}
        onImportSuppliers={onImportSuppliers}
      />

      {/* MODAL: AI CUSTOMER PROMOTION & MARKETING GENERATOR */}
      <CustomerPromotionGeneratorModal
        isOpen={isPromoGeneratorOpen}
        onClose={() => {
          setIsPromoGeneratorOpen(false);
          setSelectedPromoCustomer(null);
        }}
        customers={customers}
        products={products}
        initialCustomer={selectedPromoCustomer}
        currentUser={currentUser}
        onAddCustomer={onSaveCustomer}
      />

      {/* MODAL: BULK CUSTOMER SMS & PROMO MESSAGING */}
      <BulkCustomerSmsModal
        isOpen={isBulkSmsOpen}
        onClose={() => setIsBulkSmsOpen(false)}
        storeId={storeId || 'default'}
        storeName={storeName || 'Our Shop'}
        customers={customers}
        transactions={transactions}
        initialSelectedCustomerIds={bulkSmsPreselectedIds}
        initialFilter={bulkSmsInitialFilter}
      />

      {/* MODAL: DELETE CUSTOMER CONFIRMATION */}
      {customerToDelete && (
        <div
          className="fixed inset-0 z-[125] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 pb-24 sm:pb-4 overflow-y-auto"
          onClick={() => setCustomerToDelete(null)}
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 relative text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setCustomerToDelete(null)}
              className="absolute top-4 right-4 p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
              aria-label="Close delete customer dialog"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3 pr-8">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-slate-100">
                  Delete Customer Profile?
                </h3>
                <p className="text-xs text-slate-400">
                  Permanent removal from directory &amp; cloud database
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Customer:</span>
                <span className="font-bold text-slate-200">{customerToDelete.name}</span>
              </div>
              <div className="flex items-center justify-between font-mono">
                <span className="text-slate-400">Phone:</span>
                <span className="text-emerald-400">{customerToDelete.phone || 'N/A'}</span>
              </div>
              {customerToDelete.contactsList && customerToDelete.contactsList.length > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Saved Contacts:</span>
                  <span className="text-sky-400 font-semibold">{customerToDelete.contactsList.length} numbers</span>
                </div>
              )}
              {(customerToDelete.currentBalanceDue || 0) > 0 && (
                <div className="p-2.5 bg-rose-950/50 border border-rose-800/80 rounded-xl text-rose-300 text-xs flex items-center gap-2 mt-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>
                    Warning: Customer has outstanding debt of <strong>{formatMoney(customerToDelete.currentBalanceDue || 0)}</strong>.
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCustomerToDelete(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-xl text-xs transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteCustomer}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs transition shadow-lg shadow-rose-600/25 cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Customer</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DELETE SUPPLIER CONFIRMATION */}
      {supplierToDelete && (
        <div
          className="fixed inset-0 z-[125] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 pb-24 sm:pb-4 overflow-y-auto"
          onClick={() => setSupplierToDelete(null)}
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 relative text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSupplierToDelete(null)}
              className="absolute top-4 right-4 p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
              aria-label="Close delete supplier dialog"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3 pr-8">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-slate-100">
                  Delete Supplier Profile?
                </h3>
                <p className="text-xs text-slate-400">
                  Remove {supplierToDelete.name} from directory
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Supplier:</span>
                <span className="font-bold text-slate-200">{supplierToDelete.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Contact Agent:</span>
                <span className="text-slate-300">{supplierToDelete.contactPerson || 'N/A'}</span>
              </div>
              <div className="flex items-center justify-between font-mono">
                <span className="text-slate-400">Phone:</span>
                <span className="text-emerald-400">{supplierToDelete.phone || 'N/A'}</span>
              </div>
            </div>

            {(() => {
              const linkedCount = products.filter(
                (p) =>
                  p.supplierName &&
                  p.supplierName.trim().toLowerCase() === supplierToDelete.name.trim().toLowerCase()
              ).length;
              if (linkedCount === 0) return null;
              return (
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl space-y-1 text-xs text-amber-200">
                  <div className="flex items-center gap-1.5 font-bold text-amber-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{linkedCount} {linkedCount === 1 ? 'product is' : 'products are'} currently linked to this supplier</span>
                  </div>
                  <p className="text-[11px] text-amber-200/80">
                    Their supplier name will automatically be reset to "Direct Wholesale" so all inventory history stays safe.
                  </p>
                </div>
              );
            })()}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSupplierToDelete(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-xl text-xs transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteSupplier}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs transition shadow-lg shadow-rose-600/25 cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Supplier</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PROTECTED RECORD NOTICE */}
      {deleteNoticeMessage && (
        <div
          className="fixed inset-0 z-[125] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 pb-24 sm:pb-4 overflow-y-auto"
          onClick={() => setDeleteNoticeMessage(null)}
        >
          <div
            className="relative bg-slate-900 border border-slate-800 rounded-3xl max-w-sm w-full p-6 shadow-2xl text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setDeleteNoticeMessage(null)}
              className="absolute top-3.5 right-3.5 p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
              aria-label="Close notice dialog"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="w-12 h-12 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-center text-amber-400 mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-bold text-slate-100 text-sm">Protected System Record</h4>
              <p className="text-xs text-slate-400 mt-1">{deleteNoticeMessage}</p>
            </div>
            <button
              type="button"
              onClick={() => setDeleteNoticeMessage(null)}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-xl text-xs transition cursor-pointer"
            >
              Understood
            </button>
          </div>
        </div>
      )}

      <DownloadAsModal
        isOpen={isShopOwner && isHeaderDownloadOpen}
        onClose={() => setIsHeaderDownloadOpen(false)}
        subtitle={
          activeTab === 'suppliers'
            ? `Suppliers Directory (${suppliers.length})`
            : `Customers Directory (${customers.length})`
        }
        activeAction={exportAction}
        isBusy={isExportBusy}
        actionKeys={{
          excel: 'header-excel',
          pdf: 'header-pdf',
          share: 'header-share',
        }}
        onExportExcel={() =>
          runLockedAction('header-excel', () => {
            const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
            if (activeTab === 'suppliers') {
              const headers = ['Supplier Name', 'Contact Person', 'Phone', 'Email', 'Address', 'Terms', `Balance Due (${symbol})`];
              const rows = suppliers.map((s) => [
                esc(s.name),
                esc(s.contactPerson || ''),
                esc(s.phone || ''),
                esc(s.email || ''),
                esc(s.address || ''),
                esc(s.paymentTerms || 'Net 30'),
                Number(s.currentBalanceDue || 0).toFixed(2),
              ]);
              downloadBlobFile([headers.join(','), ...rows.map((r) => r.join(','))].join('\n'), `Suppliers_Directory_${new Date().toISOString().slice(0, 10)}.csv`);
            } else {
              const headers = ['Customer Name', 'Phone', 'Email', 'Type', `Total Purchases (${symbol})`, `Balance Due (${symbol})`];
              const rows = customers.map((c) => [
                esc(c.name),
                esc(c.phone || ''),
                esc(c.email || ''),
                esc(c.customerType || 'Individual'),
                Number(c.totalPurchases || 0).toFixed(2),
                Number(c.currentBalanceDue || 0).toFixed(2),
              ]);
              downloadBlobFile([headers.join(','), ...rows.map((r) => r.join(','))].join('\n'), `Customers_Directory_${new Date().toISOString().slice(0, 10)}.csv`);
            }
          })
        }
        onExportPdf={() =>
          runLockedAction('header-pdf', () => {
            if (activeTab === 'suppliers') {
              exportSupplierReportPDF(suppliers);
            } else {
              exportCustomerReportPDF(customers);
            }
          })
        }
        onShare={() =>
          runLockedAction('header-share', async () => {
            if (activeTab === 'suppliers') {
              const totalDue = suppliers.reduce((s, sup) => s + Number(sup.currentBalanceDue || 0), 0);
              const text = `*${storeName || 'Rofani POS'} — Suppliers Summary*\nTotal Suppliers: ${suppliers.length}\nTotal Payable Due: ${formatMoney(totalDue)}`;
              await triggerNativeOrWhatsAppShare({ title: 'Suppliers Directory Summary', text });
            } else {
              const totalDue = customers.reduce((s, c) => s + Number(c.currentBalanceDue || 0), 0);
              const text = `*${storeName || 'Rofani POS'} — Customers Summary*\nTotal Customers: ${customers.length}\nTotal Credit Receivables: ${formatMoney(totalDue)}`;
              await triggerNativeOrWhatsAppShare({ title: 'Customers Directory Summary', text });
            }
          })
        }
      />
    </div>
  );
};
