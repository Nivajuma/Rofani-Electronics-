import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  Minus,
  Search,
  Filter,
  Download,
  Printer,
  Landmark,
  Building2,
  FileText,
  CreditCard,
  DollarSign,
  X,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  Sparkles,
  Layers,
  Trash2,
  Check,
  Truck,
  Scale,
  Receipt,
  History,
  Coins,
  PieChart,
  ArrowRight,
  ShieldCheck,
  Package,
  Users,
  Smartphone,
  Calendar,
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Lock,
  RotateCcw,
} from 'lucide-react';
import {
  CashTransaction,
  CashInCategory,
  CashOutCategory,
  User,
  Product,
  Customer,
  Supplier,
  Transaction,
  Expense,
  FinancingFacility,
  FacilityRepayment
} from '../../types';
import { LoansAndChamaView } from './LoansAndChamaView';
import { DenominationReconciliationView } from './DenominationReconciliationView';
import { safeGetJSON, safeSetJSON } from '../../utils/safeStorage';
import { useCurrency } from '../../utils/currency';
import { useExportShareLock, downloadBlobFile, triggerNativeOrWhatsAppShare } from '../../utils/useExportShareLock';
import { computeCashInHandSummary } from '../../utils/cashInHand';
import { HeaderDownloadButton, DownloadAsModal } from '../Common/DownloadAsModal';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { isShopOwnerRole } from '../../utils/permissions';
import { OwnerPinPromptModal } from '../Auth/OwnerPinPromptModal';

interface CashManagementViewProps {
  cashTransactions: CashTransaction[];
  financingFacilities?: FinancingFacility[];
  currentUser: User;
  allUsers?: User[];
  masterPin?: string;
  products?: Product[];
  customers?: Customer[];
  suppliers?: Supplier[];
  transactions?: Transaction[];
  expenses?: Expense[];
  onAddCashTransaction: (tx: CashTransaction) => void;
  onDeleteCashTransaction: (txId: string) => void;
  onSaveSupplier?: (supplier: Supplier) => void;
  onRecordSupplierPayment?: (supplierId: string, amount: number, paymentMethod?: string, referenceNo?: string) => void;
  onSaveFinancingFacility?: (facility: FinancingFacility) => void;
  onDeleteFinancingFacility?: (facilityId: string) => void;
  onRecordFacilityRepayment?: (facilityId: string, repayment: FacilityRepayment, autoLogCashOut?: boolean) => void;
  onDisburseFacilityFunds?: (facilityId: string, amount: number, ref: string, autoLogCashIn?: boolean) => void;
  onBack?: () => void;
  onOpenCashInHand?: () => void;
  onOpenBankAccounts?: () => void;
  navIntent?: {
    nonce: number;
    tab?: 'ledger' | 'loans' | 'payables' | 'denominations' | 'balancesheet';
    typeFilter?: 'ALL' | 'CASH_IN' | 'CASH_OUT';
    paymentMethodFilter?: 'ALL' | 'cash' | 'mpesa' | 'bank_transfer' | 'cheque';
  } | null;
}

const safeNum = (val: unknown): number => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const parsed = parseFloat(val.replace(/,/g, '').trim());
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const CASH_IN_CATEGORIES: CashInCategory[] = [
  'Bank Loan',
  'Chama / Merry-Go-Round Payout',
  'SACCO / Microfinance Loan',
  'Mobile / Digital Loan',
  'Owner Capital / Equity',
  'Bank Withdrawal to Vault',
  'Customer Debt Payment',
  'Asset Sale',
  'Refund Received',
  'Other Cash In',
];

const CASH_OUT_CATEGORIES: CashOutCategory[] = [
  'Bank Deposit (Vault to Bank)',
  'Transfer to M-Pesa Account',
  'Bank / SACCO Loan Repayment',
  'Chama Contribution / Table Banking',
  'Mobile Loan Repayment',
  'Supplier Cash Payment',
  'Petty Cash Payout',
  'Owner Drawings / Dividends',
  'Tax Payment',
  'Cash Drawer Adjustment (Reduce)',
  'Other Cash Out',
];

export const CashManagementView: React.FC<CashManagementViewProps> = ({
  cashTransactions,
  financingFacilities = [],
  currentUser,
  allUsers = [],
  masterPin,
  products = [],
  customers = [],
  suppliers = [],
  transactions = [],
  expenses = [],
  onAddCashTransaction,
  onDeleteCashTransaction,
  onSaveSupplier,
  onRecordSupplierPayment,
  onSaveFinancingFacility,
  onDeleteFinancingFacility,
  onRecordFacilityRepayment,
  onDisburseFacilityFunds,
  onBack,
  onOpenCashInHand,
  onOpenBankAccounts,
  navIntent,
}) => {
  const { formatMoney, symbol, currency } = useCurrency();
  const { activeAction: exportAction, isBusy: isExportBusy, runLockedAction } = useExportShareLock();
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [ownerUnlocked, setOwnerUnlocked] = useState(false);
  const [pendingOwnerAction, setPendingOwnerAction] = useState<
    null | { type: 'cash_in' } | { type: 'cash_out' } | { type: 'balancesheet' } | { type: 'delete_tx'; txId: string }
  >(null);
  const canManageOwnerCash = isShopOwnerRole(currentUser) || ownerUnlocked;

  // Main Tab Navigation
  const VALID_CASH_TABS = ['ledger', 'loans', 'payables', 'denominations', 'balancesheet'] as const;
  type CashTab = (typeof VALID_CASH_TABS)[number];

  const [activeTab, setActiveTab] = useState<CashTab>(() => {
    const saved = safeGetJSON<CashTab>('retail_pos_cash_active_tab', 'ledger', (val) => VALID_CASH_TABS.includes(val));
    if (saved === 'balancesheet' && !isShopOwnerRole(currentUser)) return 'ledger';
    return saved;
  });
  useEffect(() => {
    safeSetJSON('retail_pos_cash_active_tab', activeTab);
  }, [activeTab]);

  // Search and Filter States for Ledger
  const [searchTerm, setSearchTerm] = useState(() =>
    safeGetJSON<string>('retail_pos_cash_search', '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_cash_search', searchTerm);
  }, [searchTerm]);

  const [typeFilter, setTypeFilter] = useState<'ALL' | 'CASH_IN' | 'CASH_OUT'>(() =>
    safeGetJSON<'ALL' | 'CASH_IN' | 'CASH_OUT'>('retail_pos_cash_type_filter', 'ALL', (val) =>
      ['ALL', 'CASH_IN', 'CASH_OUT'].includes(val)
    )
  );
  useEffect(() => {
    safeSetJSON('retail_pos_cash_type_filter', typeFilter);
  }, [typeFilter]);

  const [categoryFilter, setCategoryFilter] = useState<string>(() =>
    safeGetJSON<string>('retail_pos_cash_cat_filter', 'ALL', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_cash_cat_filter', categoryFilter);
  }, [categoryFilter]);

  const [dateFilter, setDateFilter] = useState<'ALL' | 'TODAY' | 'WEEK' | 'MONTH'>(() =>
    safeGetJSON<'ALL' | 'TODAY' | 'WEEK' | 'MONTH'>('retail_pos_cash_date_filter', 'ALL', (val) =>
      ['ALL', 'TODAY', 'WEEK', 'MONTH'].includes(val)
    )
  );
  useEffect(() => {
    safeSetJSON('retail_pos_cash_date_filter', dateFilter);
  }, [dateFilter]);

  const [paymentMethodFilter, setPaymentMethodFilter] = useState<'ALL' | 'cash' | 'mpesa' | 'bank_transfer' | 'cheque'>('ALL');
  const cashSectionRef = useRef<HTMLDivElement>(null);

  const scrollCashSectionIntoView = () => {
    setTimeout(() => {
      cashSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  useEffect(() => {
    if (!navIntent?.nonce) return;
    if (navIntent.tab) {
      if (navIntent.tab === 'balancesheet' && !canManageOwnerCash) {
        setPendingOwnerAction({ type: 'balancesheet' });
      } else {
        setActiveTab(navIntent.tab);
      }
    }
    if (navIntent.typeFilter) setTypeFilter(navIntent.typeFilter);
    if (navIntent.paymentMethodFilter) setPaymentMethodFilter(navIntent.paymentMethodFilter);
    scrollCashSectionIntoView();
  }, [navIntent?.nonce]);

  // Modal States
  const [showCashInModal, setShowCashInModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_cash_show_cash_in', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_cash_show_cash_in', showCashInModal);
  }, [showCashInModal]);

  const [showCashOutModal, setShowCashOutModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_cash_show_cash_out', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_cash_show_cash_out', showCashOutModal);
  }, [showCashOutModal]);
  const [selectedTxForVoucher, setSelectedTxForVoucher] = useState<CashTransaction | null>(null);
  const [selectedSupplierForPay, setSelectedSupplierForPay] = useState<Supplier | null>(null);
  const [supplierPayAmount, setSupplierPayAmount] = useState('');
  const [supplierPayMethod, setSupplierPayMethod] = useState<'cash' | 'mpesa' | 'bank_transfer' | 'cheque'>('cash');
  const [supplierPayRef, setSupplierPayRef] = useState('');

  // Cash In Form State
  const [inCategory, setInCategory] = useState<CashInCategory>('Bank Loan');
  const [inAmount, setInAmount] = useState('');
  const [inSource, setInSource] = useState('KCB Bank Kenya Ltd');
  const [inRefNo, setInRefNo] = useState(`DISB-${Math.floor(1000 + Math.random() * 9000)}`);
  const [inMethod, setInMethod] = useState<'cash' | 'mpesa' | 'bank_transfer' | 'cheque'>('bank_transfer');
  const [inDescription, setInDescription] = useState('');
  const [inNotes, setInNotes] = useState('');

  // Cash Out Form State
  const [outCategory, setOutCategory] = useState<CashOutCategory>('Bank / SACCO Loan Repayment');
  const [outAmount, setOutAmount] = useState('');
  const [outDestination, setOutDestination] = useState('KCB Bank Kenya Ltd');
  const [outRefNo, setOutRefNo] = useState(`PV-${Math.floor(1000 + Math.random() * 9000)}`);
  const [outMethod, setOutMethod] = useState<'cash' | 'mpesa' | 'bank_transfer' | 'cheque'>('bank_transfer');
  const [outDescription, setOutDescription] = useState('');
  const [outNotes, setOutNotes] = useState('');

  // --- EXECUTIVE FINANCIAL CALCULATIONS ---
  const totalCashIn = useMemo(() => {
    return cashTransactions
      .filter((t) => t.type === 'CASH_IN')
      .reduce((sum, t) => sum + safeNum(t.amount), 0);
  }, [cashTransactions]);

  const totalCashOut = useMemo(() => {
    return cashTransactions
      .filter((t) => t.type === 'CASH_OUT')
      .reduce((sum, t) => sum + safeNum(t.amount), 0);
  }, [cashTransactions]);

  const cashInHandSummary = useMemo(
    () =>
      computeCashInHandSummary({
        transactions,
        expenses,
        cashTransactions,
      }),
    [transactions, expenses, cashTransactions]
  );

  // POS Direct Cash Inflows (cash sales)
  const posCashSales = cashInHandSummary.cashSalesTotal;

  // Cash Paid Expenses
  const cashExpensesTotal = cashInHandSummary.cashExpensesTotal;

  // Total Loans & Chama Inflows Specifically
  const totalFinancingInflows = useMemo(() => {
    return cashTransactions
      .filter(
        (t) =>
          t.type === 'CASH_IN' &&
          (t.category === 'Bank Loan' ||
            t.category === 'Chama / Merry-Go-Round Payout' ||
            t.category === 'SACCO / Microfinance Loan' ||
            t.category === 'Mobile / Digital Loan')
      )
      .reduce((sum, t) => sum + safeNum(t.amount), 0);
  }, [cashTransactions]);

  // Total Financing Repayments Outflows
  const totalFinancingRepayments = useMemo(() => {
    return cashTransactions
      .filter(
        (t) =>
          t.type === 'CASH_OUT' &&
          (t.category === 'Bank Loan Repayment' ||
            t.category === 'Bank / SACCO Loan Repayment' ||
            t.category === 'Chama Contribution / Table Banking' ||
            t.category === 'Mobile Loan Repayment')
      )
      .reduce((sum, t) => sum + safeNum(t.amount), 0);
  }, [cashTransactions]);

  // Net Cash In-Hand / Register Balance
  const netVaultBalance = cashInHandSummary.currentCashBalance;

  // Supplier Payables Total
  const totalSupplierPayables = useMemo(() => {
    return suppliers.reduce((sum, s) => sum + safeNum(s.currentBalanceDue ?? s.currentBalance), 0);
  }, [suppliers]);

  // Outstanding Loan / Chama Debt Total
  const totalOutstandingLoanDebt = useMemo(() => {
    return financingFacilities.reduce((sum, f) => sum + safeNum(f.balanceRemaining), 0);
  }, [financingFacilities]);

  // Customer Receivables Total
  const totalCustomerReceivables = useMemo(() => {
    return customers.reduce((sum, c) => sum + safeNum(c.currentBalanceDue ?? c.debtBalance), 0);
  }, [customers]);

  // Inventory Cost Valuation Total
  const totalInventoryCost = useMemo(() => {
    return products.reduce(
      (sum, p) => sum + safeNum(p.costPrice ?? p.buyingPrice) * safeNum(p.stockQuantity ?? p.stock),
      0
    );
  }, [products]);

  // Filtered Ledger Transactions
  const filteredTransactions = useMemo(() => {
    return cashTransactions.filter((tx) => {
      // Type filter
      if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;

      // Payment method / channel filter
      if (paymentMethodFilter !== 'ALL') {
        const pm = String(tx.paymentMethod || '').toLowerCase();
        if (paymentMethodFilter === 'cash' && pm !== 'cash' && !pm.includes('drawer')) return false;
        if (paymentMethodFilter === 'mpesa' && !pm.includes('mpesa') && !pm.includes('till') && !pm.includes('paybill')) return false;
        if (paymentMethodFilter === 'bank_transfer' && !pm.includes('bank') && !pm.includes('cheque') && !pm.includes('card')) return false;
        if (paymentMethodFilter === 'cheque' && pm !== 'cheque') return false;
      }

      // Category filter
      if (categoryFilter !== 'ALL' && tx.category !== categoryFilter) return false;

      // Date filter
      if (dateFilter !== 'ALL') {
        const txDate = new Date(tx.date);
        const now = new Date();
        if (dateFilter === 'TODAY') {
          if (txDate.toDateString() !== now.toDateString()) return false;
        } else if (dateFilter === 'WEEK') {
          const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          if (txDate < oneWeekAgo) return false;
        } else if (dateFilter === 'MONTH') {
          const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          if (txDate < oneMonthAgo) return false;
        }
      }

      // Search term
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchesDesc = (tx.description || '').toLowerCase().includes(term);
        const matchesSource = (tx.sourceDestination || '').toLowerCase().includes(term);
        const matchesRef = (tx.referenceNo || '').toLowerCase().includes(term);
        const matchesCat = (tx.category || '').toLowerCase().includes(term);
        const matchesAmt = safeNum(tx.amount).toString().includes(term);
        const matchesUser = (tx.recordedBy || '').toLowerCase().includes(term);
        if (!matchesDesc && !matchesSource && !matchesRef && !matchesCat && !matchesAmt && !matchesUser) {
          return false;
        }
      }

      return true;
    });
  }, [cashTransactions, typeFilter, paymentMethodFilter, categoryFilter, dateFilter, searchTerm]);

  // Quick Preset Handlers for Cash In Modal
  const loadCashInPreset = (preset: 'KCB_LOAN' | 'CHAMA_PAYOUT' | 'SACCO_LOAN' | 'MSHWARI' | 'OWNER_CAPITAL' | 'CUST_DEBT' | 'BANK_DRAW') => {
    if (preset === 'KCB_LOAN') {
      setInCategory('Bank Loan');
      setInSource('KCB Bank Kenya Ltd (SME Business Expansion Loan)');
      setInRefNo(`LOAN-KCB-${Math.floor(1000 + Math.random() * 9000)}`);
      setInAmount('500000');
      setInMethod('bank_transfer');
      setInDescription('Bank loan disbursement received for boutique inventory expansion & shop renovation');
      setInNotes('Approved 24-month term loan at 13% APR.');
    } else if (preset === 'CHAMA_PAYOUT') {
      setInCategory('Chama / Merry-Go-Round Payout');
      setInSource('Ushirika Entrepreneurs Chama Investment Group');
      setInRefNo(`CHAMA-USH-${Math.floor(1000 + Math.random() * 9000)}`);
      setInAmount('200000');
      setInMethod('mpesa');
      setInDescription('Monthly Chama merry-go-round lump-sum payout received for wholesale stock discounts');
      setInNotes('Received directly on M-Pesa business till.');
    } else if (preset === 'SACCO_LOAN') {
      setInCategory('SACCO / Microfinance Loan');
      setInSource('Stima DT SACCO Society (Working Capital Facility)');
      setInRefNo(`SACCO-${Math.floor(1000 + Math.random() * 9000)}`);
      setInAmount('300000');
      setInMethod('bank_transfer');
      setInDescription('SACCO emergency stock development loan credit received into business bank account');
      setInNotes('Member dividend-backed 12-month facility.');
    } else if (preset === 'MSHWARI') {
      setInCategory('Mobile / Digital Loan');
      setInSource('Safaricom Lipa Na M-Pesa Merchant Business Float');
      setInRefNo(`MPESA-FUL-${Math.floor(1000 + Math.random() * 9000)}`);
      setInAmount('80000');
      setInMethod('mpesa');
      setInDescription('Short-term weekend stock purchase float advance from NCBA/Safaricom');
      setInNotes('30-day merchant facility.');
    } else if (preset === 'OWNER_CAPITAL') {
      setInCategory('Owner Capital / Equity');
      setInSource('Managing Director Capital Injection');
      setInRefNo(`CAP-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`);
      setInAmount('150000');
      setInMethod('bank_transfer');
      setInDescription('Direct equity contribution for store liquidity, emergency buffer & operational float');
    } else if (preset === 'CUST_DEBT') {
      setInCategory('Customer Debt Payment');
      setInSource('Wholesale Credit Customer');
      setInRefNo(`MPESA-SETTLE-${Math.floor(1000 + Math.random() * 9000)}`);
      setInAmount('25000');
      setInMethod('mpesa');
      setInDescription('Customer settled outstanding store ledger credit balance for previous wholesale purchase');
    } else if (preset === 'BANK_DRAW') {
      setInCategory('Bank Withdrawal to Vault');
      setInSource('Equity Bank Corporate Account');
      setInRefNo(`WITHDRAW-${Math.floor(1000 + Math.random() * 9000)}`);
      setInAmount('100000');
      setInMethod('cash');
      setInDescription('Cash withdrawal from bank account to replenish physical register cash drawer & petty cash safe');
    }
  };

  // Quick Preset Handlers for Cash Out Modal
  const loadCashOutPreset = (preset: 'BANK_REPAY' | 'CHAMA_CONTRIB' | 'MOB_REPAY' | 'BANK_DEPOSIT' | 'SUPPLIER_PAY' | 'PETTY_CASH' | 'OWNER_DRAW' | 'TAX_PAY') => {
    if (preset === 'BANK_REPAY') {
      setOutCategory('Bank / SACCO Loan Repayment');
      setOutDestination('KCB Bank Kenya Ltd Loan A/C #110029301');
      setOutRefNo(`EFT-KCB-${Math.floor(1000 + Math.random() * 9000)}`);
      setOutAmount('24500');
      setOutMethod('bank_transfer');
      setOutDescription('KCB SME Expansion Loan Monthly Installment Standing Order (Principal + Interest)');
    } else if (preset === 'CHAMA_CONTRIB') {
      setOutCategory('Chama Contribution / Table Banking');
      setOutDestination('Ushirika Entrepreneurs Chama Group');
      setOutRefNo(`MPESA-CHM-${Math.floor(1000 + Math.random() * 9000)}`);
      setOutAmount('35000');
      setOutMethod('mpesa');
      setOutDescription('Monthly Chama savings share contribution & table banking loan repayment installment');
    } else if (preset === 'MOB_REPAY') {
      setOutCategory('Mobile Loan Repayment');
      setOutDestination('Safaricom / NCBA Merchant Credit Facility');
      setOutRefNo(`MPESA-CLR-${Math.floor(1000 + Math.random() * 9000)}`);
      setOutAmount('86400');
      setOutMethod('mpesa');
      setOutDescription('Full settlement and clearance of weekend merchant float advance');
    } else if (preset === 'BANK_DEPOSIT') {
      setOutCategory('Bank Deposit (Vault to Bank)');
      setOutDestination('Equity Bank Corporate Account (HQ CBD Branch)');
      setOutRefNo(`SLIP-EQB-${Math.floor(10000 + Math.random() * 90000)}`);
      setOutAmount('180000');
      setOutMethod('cash');
      setOutDescription('End-of-day physical cash vault & drawer deposit banked at Equity Bank branch');
    } else if (preset === 'SUPPLIER_PAY') {
      setOutCategory('Supplier Cash Payment');
      setOutDestination('East Africa Fashion Wholesalers');
      setOutRefNo(`PV-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`);
      setOutAmount('45000');
      setOutMethod('cash');
      setOutDescription('Payment voucher for urgent boutique stock replenishment delivery');
    } else if (preset === 'PETTY_CASH') {
      setOutCategory('Petty Cash Payout');
      setOutDestination('Store Operations & Courier Supplies');
      setOutRefNo(`PETTY-${Math.floor(1000 + Math.random() * 9000)}`);
      setOutAmount('4200');
      setOutMethod('cash');
      setOutDescription('Cash payout for receipt rolls, cleaning detergents, courier parcels & drinking water');
    } else if (preset === 'OWNER_DRAW') {
      setOutCategory('Owner Drawings / Dividends');
      setOutDestination('Director Personal Account');
      setOutRefNo(`DRAW-${Math.floor(1000 + Math.random() * 9000)}`);
      setOutAmount('50000');
      setOutMethod('bank_transfer');
      setOutDescription('Owner monthly profit draw / personal drawings');
    } else if (preset === 'TAX_PAY') {
      setOutCategory('Tax Payment');
      setOutDestination('Kenya Revenue Authority (KRA) / County Government');
      setOutRefNo(`KRA-PRN-${Math.floor(100000 + Math.random() * 900000)}`);
      setOutAmount('15000');
      setOutMethod('bank_transfer');
      setOutDescription('Monthly Turnover Tax (TOT) / County Single Business Permit fee payment');
    }
  };

  // Submit Cash In
  const handleCashInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(inAmount);
    if (isNaN(amt) || amt <= 0) return;

    const newTx: CashTransaction = {
      id: `ct-${Date.now()}`,
      type: 'CASH_IN',
      category: inCategory,
      amount: amt,
      date: new Date().toISOString(),
      sourceDestination: inSource.trim() || 'Unknown Source',
      referenceNo: inRefNo.trim() || `REF-${Math.floor(1000 + Math.random() * 9000)}`,
      paymentMethod: inMethod,
      description: inDescription.trim() || `${inCategory} Inflow`,
      recordedBy: currentUser.name,
      status: 'Completed',
      notes: inNotes.trim() || undefined,
    };

    onAddCashTransaction(newTx);
    setShowCashInModal(false);
    // Reset Form
    setInAmount('');
    setInDescription('');
    setInNotes('');
  };

  // Submit Cash Out
  const handleCashOutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(outAmount);
    if (isNaN(amt) || amt <= 0) return;

    const newTx: CashTransaction = {
      id: `ct-${Date.now()}`,
      type: 'CASH_OUT',
      category: outCategory,
      amount: amt,
      date: new Date().toISOString(),
      sourceDestination: outDestination.trim() || 'Unknown Destination',
      referenceNo: outRefNo.trim() || `PV-${Math.floor(1000 + Math.random() * 9000)}`,
      paymentMethod: outMethod,
      description: outDescription.trim() || `${outCategory} Outflow`,
      recordedBy: currentUser.name,
      status: 'Completed',
      notes: outNotes.trim() || undefined,
    };

    onAddCashTransaction(newTx);
    setShowCashOutModal(false);
    // Reset Form
    setOutAmount('');
    setOutDescription('');
    setOutNotes('');
  };

  // Export Ledger to CSV
  const handleExportCSV = () => {
    return runLockedAction('csv', () => {
      const headers = ['ID', 'Type', 'Category', `Amount (${currency})`, 'Date', 'Source/Destination', 'Reference No', 'Payment Method', 'Description', 'Recorded By', 'Status', 'Notes'];
      const rows = filteredTransactions.map((tx) => [
        tx.id,
        tx.type,
        `"${tx.category.replace(/"/g, '""')}"`,
        tx.amount.toFixed(2),
        `"${new Date(tx.date).toLocaleString()}"`,
        `"${tx.sourceDestination.replace(/"/g, '""')}"`,
        `"${tx.referenceNo.replace(/"/g, '""')}"`,
        tx.paymentMethod,
        `"${tx.description.replace(/"/g, '""')}"`,
        `"${tx.recordedBy.replace(/"/g, '""')}"`,
        tx.status,
        `"${(tx.notes || '').replace(/"/g, '""')}"`,
      ]);

      downloadBlobFile(
        [headers.join(','), ...rows.map((e) => e.join(','))].join('\n'),
        `cashflow_ledger_${new Date().toISOString().slice(0, 10)}.csv`
      );
    });
  };

  // Submit Supplier Settle Modal
  const handleSupplierPaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplierForPay) return;
    const amt = parseFloat(supplierPayAmount);
    if (isNaN(amt) || amt <= 0) return;

    if (onRecordSupplierPayment) {
      onRecordSupplierPayment(selectedSupplierForPay.id, amt, supplierPayMethod, supplierPayRef);
    } else if (onSaveSupplier) {
      const newBal = Math.max(0, (selectedSupplierForPay.currentBalance || 0) - amt);
      onSaveSupplier({
        ...selectedSupplierForPay,
        currentBalance: newBal,
      });
    }

    // Auto-create Cash Out transaction
    const cashOutTx: CashTransaction = {
      id: `ct-${Date.now()}`,
      type: 'CASH_OUT',
      category: 'Supplier Cash Payment',
      amount: amt,
      date: new Date().toISOString(),
      sourceDestination: selectedSupplierForPay.name,
      referenceNo: supplierPayRef.trim() || `PV-SUP-${Math.floor(1000 + Math.random() * 9000)}`,
      paymentMethod: supplierPayMethod,
      description: `Payment for stock invoice to supplier ${selectedSupplierForPay.name}`,
      recordedBy: currentUser.name,
      status: 'Completed',
    };
    onAddCashTransaction(cashOutTx);

    setSelectedSupplierForPay(null);
    setSupplierPayAmount('');
    setSupplierPayRef('');
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* ========================================================= */}
      {/* 1. TOP HEADER & FAST ACTION BUTTONS */}
      {/* ========================================================= */}
      <div className="bg-slate-900 border border-slate-800 p-4 sm:p-6 rounded-3xl shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 hover:text-white text-xs font-bold inline-flex items-center gap-1.5 min-h-[38px] cursor-pointer transition active:scale-95 shrink-0"
                aria-label="Back to previous screen"
              >
                <ArrowLeft className="w-4 h-4 text-sky-400" />
                <span>Back</span>
              </button>
            )}
            <div className="flex items-center gap-2 text-sky-400 font-extrabold text-xs uppercase tracking-wider">
              <Wallet className="w-4 h-4" /> Treasury &amp; Liquidity Management
            </div>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-100 tracking-tight">Cash In &amp; Cash Out Management</h2>
          <p className="text-xs text-slate-400 mt-1">
            Track bank loans, chama merry-go-round payouts, SACCO facilities, supplier cash vouchers, bank deposits &amp; vault liquidity
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {onOpenBankAccounts && (
            <button
              type="button"
              onClick={onOpenBankAccounts}
              className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 font-extrabold px-4 py-2.5 rounded-2xl text-xs transition flex items-center gap-2 active:scale-95 cursor-pointer"
            >
              <Landmark className="w-4 h-4 text-sky-400" />
              <span>Bank Accounts</span>
            </button>
          )}
          {onOpenCashInHand && (
            <button
              type="button"
              onClick={onOpenCashInHand}
              className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 font-extrabold px-4 py-2.5 rounded-2xl text-xs transition flex items-center gap-2 active:scale-95 cursor-pointer"
            >
              <Wallet className="w-4 h-4 text-emerald-400" />
              <span>Cash In-Hand</span>
            </button>
          )}

          <button
            onClick={() => {
              if (!canManageOwnerCash) {
                setPendingOwnerAction({ type: 'cash_in' });
                return;
              }
              setInRefNo(`DISB-${Math.floor(1000 + Math.random() * 9000)}`);
              setShowCashInModal(true);
            }}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold px-4 py-2.5 rounded-2xl text-xs transition flex items-center gap-2 shadow-lg shadow-emerald-600/25 active:scale-95 cursor-pointer"
          >
            <ArrowDownLeft className="w-4 h-4" />
            <span>+ Record Cash In</span>
            {!canManageOwnerCash && <Lock className="w-3.5 h-3.5 text-amber-200" />}
          </button>

          <button
            onClick={() => {
              if (!canManageOwnerCash) {
                setPendingOwnerAction({ type: 'cash_out' });
                return;
              }
              setOutRefNo(`PV-${Math.floor(1000 + Math.random() * 9000)}`);
              setShowCashOutModal(true);
            }}
            className="bg-rose-600 hover:bg-rose-500 text-white font-extrabold px-4 py-2.5 rounded-2xl text-xs transition flex items-center gap-2 shadow-lg shadow-rose-600/25 active:scale-95 cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>- Record Cash Out</span>
            {!canManageOwnerCash && <Lock className="w-3.5 h-3.5 text-amber-200" />}
          </button>

          <HeaderDownloadButton
            onClick={() => setIsDownloadModalOpen(true)}
            isBusy={isExportBusy}
          />
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2. EXECUTIVE METRICS GRID */}
      {/* ========================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Net Vault / Cash In-Hand Balance */}
        <button
          type="button"
          onClick={() => {
            if (onOpenCashInHand) {
              onOpenCashInHand();
            } else {
              setActiveTab('ledger');
              setTypeFilter('ALL');
              setPaymentMethodFilter('ALL');
              scrollCashSectionIntoView();
            }
          }}
          className={`bg-slate-900 border p-5 rounded-3xl space-y-2 relative overflow-hidden shadow-lg group text-left transition active:scale-[0.99] cursor-pointer ${
            activeTab === 'ledger' && typeFilter === 'ALL' && paymentMethodFilter === 'ALL'
              ? 'border-emerald-500/60 ring-1 ring-emerald-500/30'
              : 'border-slate-800 hover:border-emerald-500/40'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold w-full">
            <span>Cash In-Hand / Register Cash</span>
            <div className="p-2 bg-emerald-950/80 border border-emerald-800/80 text-emerald-400 rounded-xl">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-black text-emerald-400 font-mono tracking-tight tabular-nums">
            {formatMoney(netVaultBalance, { showDecimals: true })}
          </div>
          <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 w-full">
            <span className="truncate">POS Sales: {formatMoney(posCashSales)}</span>
            <span className="inline-flex items-center gap-0.5 text-emerald-400 font-bold shrink-0">
              <span>{onOpenCashInHand ? 'Manage' : 'View'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* Total Cash Inflows */}
        <button
          type="button"
          onClick={() => {
            setActiveTab('ledger');
            setTypeFilter('CASH_IN');
            scrollCashSectionIntoView();
          }}
          className={`bg-slate-900 border p-5 rounded-3xl space-y-2 relative overflow-hidden shadow-lg group text-left transition active:scale-[0.99] cursor-pointer ${
            activeTab === 'ledger' && typeFilter === 'CASH_IN'
              ? 'border-sky-500/60 ring-1 ring-sky-500/30'
              : 'border-slate-800 hover:border-sky-500/40'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold w-full">
            <span>Total Cash Inflows</span>
            <div className="p-2 bg-sky-950/80 border border-sky-800/80 text-sky-400 rounded-xl">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-black text-sky-400 font-mono tracking-tight tabular-nums">
            {formatMoney(totalCashIn, { showDecimals: true })}
          </div>
          <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 w-full">
            <span className="truncate">Loans &amp; Chama: {formatMoney(totalFinancingInflows)}</span>
            <span className="inline-flex items-center gap-0.5 text-sky-400 font-bold shrink-0">
              <span>View</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* Total Cash Outflows */}
        <button
          type="button"
          onClick={() => {
            setActiveTab('ledger');
            setTypeFilter('CASH_OUT');
            scrollCashSectionIntoView();
          }}
          className={`bg-slate-900 border p-5 rounded-3xl space-y-2 relative overflow-hidden shadow-lg group text-left transition active:scale-[0.99] cursor-pointer ${
            activeTab === 'ledger' && typeFilter === 'CASH_OUT'
              ? 'border-rose-500/60 ring-1 ring-rose-500/30'
              : 'border-slate-800 hover:border-rose-500/40'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold w-full">
            <span>Total Cash Outflows</span>
            <div className="p-2 bg-rose-950/80 border border-rose-800/80 text-rose-400 rounded-xl">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-black text-rose-400 font-mono tracking-tight tabular-nums">
            {formatMoney(totalCashOut, { showDecimals: true })}
          </div>
          <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 w-full">
            <span className="truncate">Debt &amp; Chama Repaid: {formatMoney(totalFinancingRepayments)}</span>
            <span className="inline-flex items-center gap-0.5 text-rose-400 font-bold shrink-0">
              <span>View</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* Bank & Chama Debt Outstanding */}
        <button
          type="button"
          onClick={() => {
            setActiveTab('loans');
            scrollCashSectionIntoView();
          }}
          className={`bg-slate-900 border p-5 rounded-3xl space-y-2 relative overflow-hidden shadow-lg group text-left transition active:scale-[0.99] cursor-pointer ${
            activeTab === 'loans'
              ? 'border-amber-500/60 ring-1 ring-amber-500/30'
              : 'border-slate-800 hover:border-amber-500/40'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold w-full">
            <span>Bank &amp; Chama Liabilities</span>
            <div className="p-2 bg-amber-950/80 border border-amber-800/80 text-amber-400 rounded-xl">
              <Landmark className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-black text-amber-400 font-mono tracking-tight tabular-nums">
            {formatMoney(totalOutstandingLoanDebt, { showDecimals: true })}
          </div>
          <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 w-full">
            <span className="truncate">{financingFacilities.filter((f) => (f.balanceRemaining || 0) > 0).length} Active Facilities</span>
            <span className="inline-flex items-center gap-0.5 text-amber-400 font-bold shrink-0">
              <span>View</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>
      </div>

      {/* ========================================================= */}
      {/* 3. NAVIGATION SUB-TABS */}
      {/* ========================================================= */}
      <div ref={cashSectionRef} className="flex items-center gap-2 border-b border-slate-800 pb-2 overflow-x-auto scroll-mt-4">
        <button
          onClick={() => setActiveTab('ledger')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold transition shrink-0 ${
            activeTab === 'ledger'
              ? 'bg-sky-600 text-white shadow-lg shadow-sky-600/20'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Cashflow Ledger & Vouchers</span>
          <span className="bg-slate-950/60 px-2 py-0.5 rounded-full text-[10px] font-mono">
            {cashTransactions.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('loans')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold transition shrink-0 ${
            activeTab === 'loans'
              ? 'bg-sky-600 text-white shadow-lg shadow-sky-600/20'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
          }`}
        >
          <Landmark className="w-4 h-4 text-amber-400" />
          <span>Bank Loans & Chama Facilities</span>
          <span className="bg-amber-950 text-amber-300 border border-amber-800 px-2 py-0.5 rounded-full text-[10px] font-mono">
            {financingFacilities.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('payables')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold transition shrink-0 ${
            activeTab === 'payables'
              ? 'bg-sky-600 text-white shadow-lg shadow-sky-600/20'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
          }`}
        >
          <Truck className="w-4 h-4 text-purple-400" />
          <span>Supplier Payables & Invoices</span>
          <span className="bg-purple-950 text-purple-300 border border-purple-800 px-2 py-0.5 rounded-full text-[10px] font-mono">
            {formatMoney(totalSupplierPayables)}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('denominations')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold transition shrink-0 ${
            activeTab === 'denominations'
              ? 'bg-sky-600 text-white shadow-lg shadow-sky-600/20'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
          }`}
        >
          <Coins className="w-4 h-4 text-emerald-400" />
          <span>Till & Vault Denomination Audit</span>
        </button>

        <button
          onClick={() => {
            if (!canManageOwnerCash) {
              setPendingOwnerAction({ type: 'balancesheet' });
              return;
            }
            setActiveTab('balancesheet');
          }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold transition shrink-0 cursor-pointer ${
            activeTab === 'balancesheet'
              ? 'bg-sky-600 text-white shadow-lg shadow-sky-600/20'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
          }`}
        >
          <Scale className="w-4 h-4 text-indigo-400" />
          <span>Balance Sheet &amp; Financial Position</span>
          {!canManageOwnerCash && <Lock className="w-3.5 h-3.5 text-amber-400" />}
        </button>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: CASHFLOW LEDGER & VOUCHERS */}
      {/* ========================================================= */}
      {activeTab === 'ledger' && (
        <div className="space-y-4">
          {/* SEARCH & FILTERS BAR */}
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
              <input
                type="text"
                placeholder="Search transaction reference, description, source, payee, category or amount..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Type Filter Buttons */}
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  onClick={() => setTypeFilter('ALL')}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition ${
                    typeFilter === 'ALL' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  All ({cashTransactions.length})
                </button>
                <button
                  onClick={() => setTypeFilter('CASH_IN')}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition flex items-center gap-1 ${
                    typeFilter === 'CASH_IN' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'text-slate-400 hover:text-emerald-400'
                  }`}
                >
                  + Cash In ({cashTransactions.filter((t) => t.type === 'CASH_IN').length})
                </button>
                <button
                  onClick={() => setTypeFilter('CASH_OUT')}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition flex items-center gap-1 ${
                    typeFilter === 'CASH_OUT' ? 'bg-rose-950 text-rose-300 border border-rose-800' : 'text-slate-400 hover:text-rose-400'
                  }`}
                >
                  - Cash Out ({cashTransactions.filter((t) => t.type === 'CASH_OUT').length})
                </button>
              </div>

              {/* Category Dropdown */}
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
              >
                <option value="ALL">All Categories</option>
                <optgroup label="Cash In Categories">
                  {CASH_IN_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Cash Out Categories">
                  {CASH_OUT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </optgroup>
              </select>

              {/* Payment Channel Quick Filter */}
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                {(
                  [
                    { key: 'ALL', label: 'All Channels' },
                    { key: 'cash', label: 'Cash' },
                    { key: 'mpesa', label: 'M-Pesa' },
                    { key: 'bank_transfer', label: 'Bank' },
                  ] as const
                ).map((ch) => (
                  <button
                    key={ch.key}
                    type="button"
                    onClick={() => setPaymentMethodFilter(ch.key)}
                    className={`px-2 py-1 text-[11px] font-bold rounded-lg transition cursor-pointer ${
                      paymentMethodFilter === ch.key ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {ch.label}
                  </button>
                ))}
              </div>

              {/* Date Filter Dropdown */}
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as any)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
              >
                <option value="ALL">All Time</option>
                <option value="TODAY">Today</option>
                <option value="WEEK">Past 7 Days</option>
                <option value="MONTH">Past 30 Days</option>
              </select>

              {(typeFilter !== 'ALL' || paymentMethodFilter !== 'ALL' || categoryFilter !== 'ALL' || dateFilter !== 'ALL' || searchTerm.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setTypeFilter('ALL');
                    setPaymentMethodFilter('ALL');
                    setCategoryFilter('ALL');
                    setDateFilter('ALL');
                    setSearchTerm('');
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-300 text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Show All</span>
                </button>
              )}
            </div>
          </div>

          {/* TRANSACTIONS TABLE */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-800">
                  <tr>
                    <th className="p-4">Type</th>
                    <th className="p-4">Category</th>
                    <th className="p-4">Source / Destination</th>
                    <th className="p-4">Reference No</th>
                    <th className="p-4">Payment Method</th>
                    <th className="p-4 text-right">Amount ({symbol})</th>
                    <th className="p-4">Date & Time</th>
                    <th className="p-4">Recorded By</th>
                    <th className="p-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 font-medium">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-12 text-center text-slate-500">
                        <Wallet className="w-12 h-12 mx-auto text-slate-600 mb-2" />
                        <p className="text-sm font-bold text-slate-400">No cash transactions match your filter criteria.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tx) => {
                      const isIn = tx.type === 'CASH_IN';
                      return (
                        <tr key={tx.id} className="hover:bg-slate-850/60 transition group">
                          {/* Type */}
                          <td className="p-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                                isIn
                                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/80'
                                  : 'bg-rose-950 text-rose-300 border border-rose-800/80'
                              }`}
                            >
                              {isIn ? <ArrowDownLeft className="w-3 h-3" /> : <ArrowUpRight className="w-3 h-3" />}
                              {isIn ? '+ CASH IN' : '- CASH OUT'}
                            </span>
                          </td>

                          {/* Category */}
                          <td className="p-4 font-bold text-slate-200">
                            {tx.category}
                            {tx.facilityId && (
                              <span className="block text-[10px] text-amber-400 font-mono">Linked Facility</span>
                            )}
                          </td>

                          {/* Source / Destination */}
                          <td className="p-4 text-slate-300">
                            <div className="font-semibold">{tx.sourceDestination}</div>
                            <div className="text-[11px] text-slate-500 truncate max-w-xs">{tx.description}</div>
                          </td>

                          {/* Reference No */}
                          <td className="p-4 font-mono text-slate-400 text-[11px]">{tx.referenceNo}</td>

                          {/* Payment Method */}
                          <td className="p-4 capitalize text-slate-300">
                            <span className="bg-slate-950 px-2 py-1 rounded-lg border border-slate-800 text-[11px] font-mono">
                              {tx.paymentMethod.replace('_', ' ')}
                            </span>
                          </td>

                          {/* Amount */}
                          <td
                            className={`p-4 text-right font-black font-mono text-sm ${
                              isIn ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {isIn ? '+' : '-'}{formatMoney(safeNum(tx.amount), { showDecimals: true })}
                          </td>

                          {/* Date */}
                          <td className="p-4 text-slate-400 text-[11px] font-mono whitespace-nowrap">
                            {new Date(tx.date).toLocaleDateString()} {new Date(tx.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </td>

                          {/* Recorded By */}
                          <td className="p-4 text-slate-400">{tx.recordedBy}</td>

                          {/* Actions */}
                          <td className="p-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => setSelectedTxForVoucher(tx)}
                                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-sky-400 rounded-lg transition border border-slate-700"
                                title="Print Official Cash Receipt / Payment Voucher"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>

                              <button
                                onClick={() => {
                                  if (!canManageOwnerCash) {
                                    setPendingOwnerAction({ type: 'delete_tx', txId: tx.id });
                                    return;
                                  }
                                  onDeleteCashTransaction(tx.id);
                                }}
                                className="p-1.5 hover:bg-rose-950/60 text-slate-500 hover:text-rose-400 rounded-lg transition cursor-pointer"
                                title="Delete Transaction"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: BANK LOANS & CHAMA FACILITIES */}
      {/* ========================================================= */}
      {activeTab === 'loans' && (
        <LoansAndChamaView
          facilities={financingFacilities}
          currentUser={currentUser}
          onSaveFacility={onSaveFinancingFacility || (() => {})}
          onDeleteFacility={onDeleteFinancingFacility || (() => {})}
          onRecordRepayment={onRecordFacilityRepayment || (() => {})}
          onDisburseFunds={onDisburseFacilityFunds || (() => {})}
          onAddCashTransaction={onAddCashTransaction}
        />
      )}

      {/* ========================================================= */}
      {/* TAB 3: SUPPLIER PAYABLES & INVOICES */}
      {/* ========================================================= */}
      {activeTab === 'payables' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-purple-400 font-extrabold text-xs uppercase tracking-wider mb-1">
                <Truck className="w-4 h-4" /> Supplier Credit & Account Payables
              </div>
              <h3 className="text-2xl font-black text-slate-100">Trade Creditors & Supplier Payables</h3>
              <p className="text-xs text-slate-400 mt-1">
                Manage supplier credit balances and issue cash payment vouchers for stock replenishments
              </p>
            </div>

            <div className="bg-slate-950 border border-slate-800 p-4 rounded-2xl font-mono text-xs text-right">
              <span className="text-slate-400 block text-[10px]">Total Supplier Credit Outstanding:</span>
              <strong className="text-2xl font-black text-rose-400">
                {formatMoney(totalSupplierPayables, { showDecimals: true })}
              </strong>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {suppliers.map((sup) => {
              const supBalance = safeNum(sup.currentBalanceDue ?? sup.currentBalance);
              const owesBalance = supBalance > 0;
              return (
                <div
                  key={sup.id}
                  className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-3 shadow-lg flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-extrabold text-sm text-slate-100">{sup.name}</h4>
                        <p className="text-xs text-slate-400">{sup.contactPerson || 'Account Representative'}</p>
                      </div>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          owesBalance ? 'bg-rose-950 text-rose-300 border border-rose-800' : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                        }`}
                      >
                        {owesBalance ? 'Payment Due' : 'Cleared'}
                      </span>
                    </div>

                    <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800/80 font-mono text-xs space-y-1.5">
                      <div className="flex justify-between text-slate-400">
                        <span>Phone / Contact:</span>
                        <span className="text-slate-200">{sup.phone}</span>
                      </div>
                      <div className="flex justify-between text-slate-400">
                        <span>Payment Terms:</span>
                        <span className="text-slate-200">{sup.paymentTerms || 'Net 30'}</span>
                      </div>
                      <div className="pt-1 border-t border-slate-850 flex justify-between items-center">
                        <span className="text-slate-400 uppercase text-[10px] font-sans font-bold">Outstanding Owed:</span>
                        <strong className={`text-base font-black ${owesBalance ? 'text-rose-400' : 'text-emerald-400'}`}>
                          {formatMoney(supBalance)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedSupplierForPay(sup);
                      setSupplierPayAmount(supBalance.toString());
                      setSupplierPayRef(`PV-${Math.floor(1000 + Math.random() * 9000)}`);
                    }}
                    className="w-full bg-rose-600 hover:bg-rose-500 text-white font-extrabold py-2 px-3 rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-lg shadow-rose-600/20"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>Issue Payment Voucher (-Cash Out)</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 4: DENOMINATIONS & VAULT AUDIT */}
      {/* ========================================================= */}
      {activeTab === 'denominations' && (
        <DenominationReconciliationView
          systemCashBalance={netVaultBalance}
          currentUser={currentUser}
        />
      )}

      {/* ========================================================= */}
      {/* TAB 5: BALANCE SHEET & FINANCIAL POSITION */}
      {/* ========================================================= */}
      {activeTab === 'balancesheet' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-indigo-400 font-extrabold text-xs uppercase tracking-wider mb-1">
                <Scale className="w-4 h-4" /> Statement of Financial Position
              </div>
              <h3 className="text-2xl font-black text-slate-100">Live Balance Sheet & Net Working Capital</h3>
              <p className="text-xs text-slate-400 mt-1">
                Real-time assessment of Current Assets, Liabilities & Owner's Equity based on your live inventory, ledger & loans
              </p>
            </div>

            <button
              onClick={() => window.print()}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold px-4 py-2.5 rounded-2xl text-xs transition flex items-center gap-1.5 shadow-lg shadow-indigo-600/25"
            >
              <Printer className="w-4 h-4" />
              <span>Print Balance Sheet</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ASSETS COLUMN */}
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h4 className="font-black text-base text-emerald-400 flex items-center gap-2">
                  <ArrowDownLeft className="w-5 h-5" /> CURRENT ASSETS
                </h4>
                <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-950/80 border border-emerald-800 px-3 py-1 rounded-xl">
                  Total: {formatMoney(netVaultBalance + totalCustomerReceivables + totalInventoryCost, { showDecimals: true })}
                </span>
              </div>

              <div className="space-y-3 font-mono text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('denominations');
                    scrollCashSectionIntoView();
                  }}
                  className="w-full text-left bg-slate-950 hover:bg-slate-900 p-4 rounded-2xl border border-slate-800/80 hover:border-emerald-500/40 flex justify-between items-center transition cursor-pointer"
                >
                  <div>
                    <span className="font-bold text-slate-200 block text-sm">Cash in Vault &amp; Drawer Float</span>
                    <span className="text-[10px] text-slate-400 font-sans">Physical and till liquid funds</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <strong className="text-emerald-400 text-base font-black">
                      {formatMoney(netVaultBalance, { showDecimals: true })}
                    </strong>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('ledger');
                    setCategoryFilter('Customer Debt Payment');
                    scrollCashSectionIntoView();
                  }}
                  className="w-full text-left bg-slate-950 hover:bg-slate-900 p-4 rounded-2xl border border-slate-800/80 hover:border-emerald-500/40 flex justify-between items-center transition cursor-pointer"
                >
                  <div>
                    <span className="font-bold text-slate-200 block text-sm">Accounts Receivable (Customer Credit)</span>
                    <span className="text-[10px] text-slate-400 font-sans">Debts owed by store customers</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <strong className="text-emerald-400 text-base font-black">
                      {formatMoney(totalCustomerReceivables, { showDecimals: true })}
                    </strong>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </div>
                </button>

                <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800/80 flex justify-between items-center">
                  <div>
                    <span className="font-bold text-slate-200 block text-sm">Merchandise Inventory (At Cost Valuation)</span>
                    <span className="text-[10px] text-slate-400 font-sans">
                      {products.reduce((s, p) => s + safeNum(p.stockQuantity ?? p.stock), 0)} items in stock
                    </span>
                  </div>
                  <strong className="text-emerald-400 text-base font-black">
                    {formatMoney(totalInventoryCost, { showDecimals: true })}
                  </strong>
                </div>
              </div>
            </div>

            {/* LIABILITIES COLUMN */}
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h4 className="font-black text-base text-rose-400 flex items-center gap-2">
                  <ArrowUpRight className="w-5 h-5" /> CURRENT LIABILITIES
                </h4>
                <span className="text-xs font-mono font-bold text-rose-400 bg-rose-950/80 border border-rose-800 px-3 py-1 rounded-xl">
                  Total: {formatMoney(totalOutstandingLoanDebt + totalSupplierPayables, { showDecimals: true })}
                </span>
              </div>

              <div className="space-y-3 font-mono text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('loans');
                    scrollCashSectionIntoView();
                  }}
                  className="w-full text-left bg-slate-950 hover:bg-slate-900 p-4 rounded-2xl border border-slate-800/80 hover:border-rose-500/40 flex justify-between items-center transition cursor-pointer"
                >
                  <div>
                    <span className="font-bold text-slate-200 block text-sm">Bank Loans &amp; Chama Borrowings</span>
                    <span className="text-[10px] text-slate-400 font-sans">KCB, Chamas, SACCOs &amp; Mobile facilities</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <strong className="text-rose-400 text-base font-black">
                      {formatMoney(totalOutstandingLoanDebt, { showDecimals: true })}
                    </strong>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('payables');
                    scrollCashSectionIntoView();
                  }}
                  className="w-full text-left bg-slate-950 hover:bg-slate-900 p-4 rounded-2xl border border-slate-800/80 hover:border-rose-500/40 flex justify-between items-center transition cursor-pointer"
                >
                  <div>
                    <span className="font-bold text-slate-200 block text-sm">Accounts Payable (Supplier Credit)</span>
                    <span className="text-[10px] text-slate-400 font-sans">Invoices owed to stock suppliers</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <strong className="text-rose-400 text-base font-black">
                      {formatMoney(totalSupplierPayables, { showDecimals: true })}
                    </strong>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </div>
                </button>
              </div>

              {/* NET WORKING CAPITAL CARD */}
              <div className="pt-3 border-t border-slate-800">
                <div className="bg-indigo-950/40 border border-indigo-800 p-4 rounded-2xl flex justify-between items-center font-mono">
                  <div>
                    <span className="font-black text-indigo-300 block text-sm">Net Business Working Capital</span>
                    <span className="text-[10px] text-slate-400 font-sans">Total Assets minus Total Current Liabilities</span>
                  </div>
                  <strong className="text-indigo-300 text-lg font-black">
                    {formatMoney((netVaultBalance + totalCustomerReceivables + totalInventoryCost) - (totalOutstandingLoanDebt + totalSupplierPayables), { showDecimals: true })}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: RECORD CASH IN */}
      {/* ========================================================= */}
      {showCashInModal && (
        <div className="fixed inset-0 z-[115] bg-slate-950/90 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl w-full max-w-2xl shadow-2xl overflow-y-auto text-slate-100 p-4 sm:p-6 pb-32 sm:pb-6 space-y-5 h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh]">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-emerald-950 text-emerald-400 border border-emerald-800 rounded-2xl">
                  <ArrowDownLeft className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-100">Record Cash In (Inflow)</h3>
                  <p className="text-xs text-slate-400">Receive bank loans, chama payouts, owner capital or debt settlements</p>
                </div>
              </div>
              <button
                onClick={() => setShowCashInModal(false)}
                className="p-1.5 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Presets */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                ⚡ Quick Kenyan Inflow Presets:
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => loadCashInPreset('KCB_LOAN')}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 px-2.5 py-1.5 rounded-lg transition font-bold"
                >
                  🏦 KCB Bank Loan
                </button>
                <button
                  type="button"
                  onClick={() => loadCashInPreset('CHAMA_PAYOUT')}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 px-2.5 py-1.5 rounded-lg transition font-bold"
                >
                  🤝 Chama Payout
                </button>
                <button
                  type="button"
                  onClick={() => loadCashInPreset('SACCO_LOAN')}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 px-2.5 py-1.5 rounded-lg transition font-bold"
                >
                  🏛️ Stima SACCO
                </button>
                <button
                  type="button"
                  onClick={() => loadCashInPreset('MSHWARI')}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-purple-300 border border-slate-700 px-2.5 py-1.5 rounded-lg transition font-bold"
                >
                  📱 M-Pesa Float
                </button>
                <button
                  type="button"
                  onClick={() => loadCashInPreset('OWNER_CAPITAL')}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 px-2.5 py-1.5 rounded-lg transition font-bold"
                >
                  💼 Owner Capital
                </button>
                <button
                  type="button"
                  onClick={() => loadCashInPreset('BANK_DRAW')}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-teal-300 border border-slate-700 px-2.5 py-1.5 rounded-lg transition font-bold"
                >
                  🏦 Bank to Vault Draw
                </button>
              </div>
            </div>

            <form onSubmit={handleCashInSubmit} className="space-y-4 text-xs font-semibold">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Inflow Category *</label>
                  <select
                    value={inCategory}
                    onChange={(e) => setInCategory(e.target.value as CashInCategory)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500"
                  >
                    {CASH_IN_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Amount ({symbol}) *</label>
                  <input
                    type="number"
                    step="1"
                    required
                    placeholder="0"
                    value={inAmount === '0' || inAmount === '' ? '' : inAmount}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setInAmount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-emerald-400 font-mono font-bold text-base focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Source / Payer Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. KCB Bank / Ushirika Chama"
                    value={inSource}
                    onChange={(e) => setInSource(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Reference / Slip No</label>
                  <input
                    type="text"
                    placeholder="e.g. DISB-9921"
                    value={inRefNo}
                    onChange={(e) => setInRefNo(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Payment Method</label>
                  <select
                    value={inMethod}
                    onChange={(e) => setInMethod(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500 capitalize"
                  >
                    <option value="bank_transfer">Bank Transfer / EFT</option>
                    <option value="mpesa">M-Pesa Mobile Till</option>
                    <option value="cash">Cash Vault Drawer</option>
                    <option value="cheque">Bank Cheque</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Description / Purpose *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. KCB SME Loan disbursement received for inventory expansion"
                  value={inDescription}
                  onChange={(e) => setInDescription(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Additional Notes / Terms (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="e.g. 24-month term loan at 13% APR, monthly standing order"
                  value={inNotes}
                  onChange={(e) => setInNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCashInModal(false)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-2.5 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold py-2.5 rounded-xl transition shadow-lg shadow-emerald-600/20"
                >
                  Post Cash In (+ Inflow)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: RECORD CASH OUT */}
      {/* ========================================================= */}
      {showCashOutModal && (
        <div className="fixed inset-0 z-[115] bg-slate-950/90 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl w-full max-w-2xl shadow-2xl overflow-y-auto text-slate-100 p-4 sm:p-6 pb-32 sm:pb-6 space-y-5 h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh]">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-rose-950 text-rose-400 border border-rose-800 rounded-2xl">
                  <ArrowUpRight className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-100">Record Cash Out (Payment Voucher)</h3>
                  <p className="text-xs text-slate-400">Pay loan installments, chama contributions, supplier invoices, bank deposits</p>
                </div>
              </div>
              <button
                onClick={() => setShowCashOutModal(false)}
                className="p-1.5 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Presets */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                ⚡ Quick Kenyan Outflow Presets:
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => loadCashOutPreset('BANK_REPAY')}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-rose-300 border border-slate-700 px-2.5 py-1.5 rounded-lg transition font-bold"
                >
                  🏦 Bank Loan Repayment
                </button>
                <button
                  type="button"
                  onClick={() => loadCashOutPreset('CHAMA_CONTRIB')}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 px-2.5 py-1.5 rounded-lg transition font-bold"
                >
                  🤝 Chama Contribution
                </button>
                <button
                  type="button"
                  onClick={() => loadCashOutPreset('MOB_REPAY')}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-purple-300 border border-slate-700 px-2.5 py-1.5 rounded-lg transition font-bold"
                >
                  📱 Mobile Float Repay
                </button>
                <button
                  type="button"
                  onClick={() => loadCashOutPreset('BANK_DEPOSIT')}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 px-2.5 py-1.5 rounded-lg transition font-bold"
                >
                  🏦 Bank Vault Cash
                </button>
                <button
                  type="button"
                  onClick={() => loadCashOutPreset('SUPPLIER_PAY')}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 px-2.5 py-1.5 rounded-lg transition font-bold"
                >
                  🛒 Supplier Payment
                </button>
                <button
                  type="button"
                  onClick={() => loadCashOutPreset('PETTY_CASH')}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 px-2.5 py-1.5 rounded-lg transition font-bold"
                >
                  🧾 Petty Cash Payout
                </button>
              </div>
            </div>

            <form onSubmit={handleCashOutSubmit} className="space-y-4 text-xs font-semibold">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Outflow Category *</label>
                  <select
                    value={outCategory}
                    onChange={(e) => setOutCategory(e.target.value as CashOutCategory)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-rose-500"
                  >
                    {CASH_OUT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Amount ({symbol}) *</label>
                  <input
                    type="number"
                    step="1"
                    required
                    placeholder="0"
                    value={outAmount === '0' || outAmount === '' ? '' : outAmount}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setOutAmount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-rose-400 font-mono font-bold text-base focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Payee / Destination *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. KCB Bank Loan A/C / Supplier Name"
                    value={outDestination}
                    onChange={(e) => setOutDestination(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Payment Voucher / Slip No</label>
                  <input
                    type="text"
                    placeholder="e.g. PV-2026-081"
                    value={outRefNo}
                    onChange={(e) => setOutRefNo(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-rose-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Payment Method</label>
                  <select
                    value={outMethod}
                    onChange={(e) => setOutMethod(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-rose-500 capitalize"
                  >
                    <option value="bank_transfer">Bank Transfer / EFT</option>
                    <option value="mpesa">M-Pesa Mobile Till</option>
                    <option value="cash">Cash Vault Drawer</option>
                    <option value="cheque">Bank Cheque</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Description / Purpose *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Monthly loan installment standing order repayment"
                  value={outDescription}
                  onChange={(e) => setOutDescription(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Additional Notes (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Verified by accountant and store manager"
                  value={outNotes}
                  onChange={(e) => setOutNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCashOutModal(false)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-2.5 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-rose-600 hover:bg-rose-500 text-white font-extrabold py-2.5 rounded-xl transition shadow-lg shadow-rose-600/20"
                >
                  Post Payment Voucher (- Outflow)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: OFFICIAL PRINTABLE RECEIPT / PAYMENT VOUCHER */}
      {/* ========================================================= */}
      {selectedTxForVoucher && (
        <div className="fixed inset-0 z-[115] bg-slate-950/90 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl w-full max-w-lg shadow-2xl overflow-y-auto text-slate-100 p-4 sm:p-6 pb-32 sm:pb-6 space-y-5 h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh]">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-sky-400 font-extrabold text-xs uppercase tracking-wider">
                <Receipt className="w-4 h-4" /> Official Accounting Voucher
              </div>
              <button
                type="button"
                onClick={() => setSelectedTxForVoucher(null)}
                className="p-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-300 hover:text-white transition cursor-pointer"
                aria-label="Close voucher modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* PRINTABLE VOUCHER CONTENT */}
            <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800 font-mono text-xs space-y-4 text-slate-300">
              <div className="text-center border-b border-slate-800 pb-3 space-y-1">
                <h4 className="text-base font-black text-slate-100 tracking-wider">ROFANI POS</h4>
                <p className="text-[11px] text-slate-400 font-sans font-bold">
                  {selectedTxForVoucher.type === 'CASH_IN' ? 'OFFICIAL CASH RECEIPT VOUCHER' : 'OFFICIAL PAYMENT VOUCHER'}
                </p>
                <p className="text-[10px] text-slate-500">Voucher Ref: {selectedTxForVoucher.referenceNo}</p>
              </div>

              <div className="space-y-2 font-sans">
                <div className="flex justify-between">
                  <span className="text-slate-400">Date & Time:</span>
                  <span className="font-bold text-slate-200">{new Date(selectedTxForVoucher.date).toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Category:</span>
                  <span className="font-bold text-slate-200">{selectedTxForVoucher.category}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">{selectedTxForVoucher.type === 'CASH_IN' ? 'Received From:' : 'Paid To / Destination:'}</span>
                  <span className="font-bold text-slate-200">{selectedTxForVoucher.sourceDestination}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Payment Mode:</span>
                  <span className="font-bold text-slate-200 uppercase">{selectedTxForVoucher.paymentMethod.replace('_', ' ')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Recorded By:</span>
                  <span className="font-bold text-slate-200">{selectedTxForVoucher.recordedBy}</span>
                </div>
              </div>

              <div className="p-3 bg-slate-900 rounded-xl border border-slate-850 font-sans space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Description & Particulars:</span>
                <p className="text-xs text-slate-200 font-medium">{selectedTxForVoucher.description}</p>
                {selectedTxForVoucher.notes && (
                  <p className="text-[11px] text-slate-400 italic">Notes: {selectedTxForVoucher.notes}</p>
                )}
              </div>

              {/* Amount Box */}
              <div className="p-4 bg-slate-900/80 rounded-2xl border-2 border-slate-800 flex justify-between items-center font-mono">
                <span className="text-xs uppercase font-bold text-slate-400 font-sans">Total Amount:</span>
                <strong
                  className={`text-xl font-black ${
                    selectedTxForVoucher.type === 'CASH_IN' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatMoney(safeNum(selectedTxForVoucher.amount), { showDecimals: true })}
                </strong>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-4 pt-4 text-[10px] text-slate-400 font-sans border-t border-slate-800">
                <div className="space-y-4">
                  <div className="border-b border-slate-700 h-6"></div>
                  <span>Prepared By / Officer Signature</span>
                </div>
                <div className="space-y-4">
                  <div className="border-b border-slate-700 h-6"></div>
                  <span>Authorized / Approver Signature</span>
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => window.print()}
                className="flex-1 bg-sky-600 hover:bg-sky-500 text-white font-extrabold py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Print Official Voucher
              </button>
              <button
                onClick={() => setSelectedTxForVoucher(null)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold px-4 py-2.5 rounded-xl text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 4: SUPPLIER SETTLE PAYMENT */}
      {/* ========================================================= */}
      {selectedSupplierForPay && (
        <div className="fixed inset-0 z-[115] bg-slate-950/90 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl w-full max-w-md shadow-2xl overflow-y-auto text-slate-100 p-4 sm:p-6 pb-32 sm:pb-6 space-y-5 h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh]">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-rose-950 text-rose-400 border border-rose-800 rounded-2xl">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-100">Settle Supplier Invoice</h3>
                  <p className="text-xs text-slate-400">{selectedSupplierForPay.name}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedSupplierForPay(null)}
                className="p-1.5 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-950 p-3.5 rounded-2xl border border-slate-800 font-mono text-xs flex justify-between items-center">
              <span className="text-slate-400">Current Balance Owed:</span>
              <strong className="text-rose-400 text-base font-black">
                {formatMoney(selectedSupplierForPay.currentBalance || 0)}
              </strong>
            </div>

            <form onSubmit={handleSupplierPaymentSubmit} className="space-y-4 text-xs font-semibold">
              <div>
                <label className="block text-slate-300 mb-1">Payment Amount ({symbol}) *</label>
                <input
                  type="number"
                  step="1"
                  required
                  placeholder="0"
                  value={supplierPayAmount === '0' || supplierPayAmount === '' ? '' : supplierPayAmount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setSupplierPayAmount(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-rose-400 font-mono font-bold text-base focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Payment Method</label>
                  <select
                    value={supplierPayMethod}
                    onChange={(e) => setSupplierPayMethod(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-rose-500 capitalize"
                  >
                    <option value="cash">Cash Vault Drawer</option>
                    <option value="mpesa">M-Pesa Mobile Till</option>
                    <option value="bank_transfer">Bank Transfer / EFT</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Voucher Ref No</label>
                  <input
                    type="text"
                    placeholder="e.g. PV-2026-091"
                    value={supplierPayRef}
                    onChange={(e) => setSupplierPayRef(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-rose-500 font-mono"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedSupplierForPay(null)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-2.5 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-rose-600 hover:bg-rose-500 text-white font-extrabold py-2.5 rounded-xl transition shadow-lg shadow-rose-600/20"
                >
                  Confirm Settle Voucher
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DownloadAsModal
        isOpen={isDownloadModalOpen}
        onClose={() => setIsDownloadModalOpen(false)}
        subtitle={`Cash In & Cash Out (${filteredTransactions.length} entries)`}
        activeAction={exportAction}
        isBusy={isExportBusy}
        actionKeys={{ excel: 'csv', pdf: 'pdf', share: 'share' }}
        onExportExcel={handleExportCSV}
        onExportPdf={() =>
          runLockedAction('pdf', () => {
            const doc = new jsPDF();
            doc.setFillColor(15, 23, 42);
            doc.rect(0, 0, 210, 26, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text('CASH IN & CASH OUT MANAGEMENT LEDGER', 14, 12);
            doc.setFontSize(9);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(203, 213, 225);
            doc.text(
              `Net Vault: ${formatMoney(Number(netVaultBalance || 0))} | Inflows: ${formatMoney(Number(totalCashIn || 0))} | Outflows: ${formatMoney(Number(totalCashOut || 0))}`,
              14,
              20
            );
            autoTable(doc, {
              startY: 32,
              head: [['Type', 'Category', 'Party / Source', 'Method', 'Date', 'Amount']],
              body: filteredTransactions.map((tx) => [
                tx.type,
                tx.category,
                tx.sourceDestination || '-',
                tx.paymentMethod || '-',
                new Date(tx.date).toLocaleDateString(),
                formatMoney(Number(tx.amount || 0), { showDecimals: true }),
              ]),
              theme: 'striped',
              headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
              styles: { fontSize: 8, cellPadding: 2.5 },
            });
            doc.save(`Cashflow_Ledger_${new Date().toISOString().slice(0, 10)}.pdf`);
          })
        }
        onShare={() =>
          runLockedAction('share', async () => {
            const text = `*Cash In & Cash Out Summary*\nNet Vault Balance: ${formatMoney(Number(netVaultBalance || 0), { showDecimals: true })}\nTotal Cash In: ${formatMoney(Number(totalCashIn || 0), { showDecimals: true })}\nTotal Cash Out: ${formatMoney(Number(totalCashOut || 0), { showDecimals: true })}\nLedger Entries: ${filteredTransactions.length}`;
            await triggerNativeOrWhatsAppShare({ title: 'Cashflow & Vault Summary', text });
          })
        }
      />
      <OwnerPinPromptModal
        isOpen={Boolean(pendingOwnerAction)}
        onClose={() => setPendingOwnerAction(null)}
        allUsers={allUsers}
        masterPin={masterPin}
        title="Store Owner PIN Required"
        description={
          pendingOwnerAction?.type === 'balancesheet'
            ? 'Enter the Store Owner PIN to view the Balance Sheet & Financial Position.'
            : pendingOwnerAction?.type === 'delete_tx'
            ? 'Enter the Store Owner PIN to delete a cash transaction.'
            : 'Enter the Store Owner PIN to record cash inflows, withdrawals, or drawer adjustments.'
        }
        onAuthorized={() => {
          const action = pendingOwnerAction;
          setOwnerUnlocked(true);
          setPendingOwnerAction(null);
          if (!action) return;
          if (action.type === 'cash_in') {
            setInRefNo(`DISB-${Math.floor(1000 + Math.random() * 9000)}`);
            setShowCashInModal(true);
          } else if (action.type === 'cash_out') {
            setOutRefNo(`PV-${Math.floor(1000 + Math.random() * 9000)}`);
            setShowCashOutModal(true);
          } else if (action.type === 'balancesheet') {
            setActiveTab('balancesheet');
          } else if (action.type === 'delete_tx') {
            onDeleteCashTransaction(action.txId);
          }
        }}
      />
    </div>
  );
};
