import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Package,
  Plus,
  Search,
  FileText,
  CheckCircle,
  Clock,
  XCircle,
  Truck,
  Building2,
  Phone,
  Mail,
  AlertCircle,
  AlertTriangle,
  Trash2,
  RotateCcw,
  Receipt,
  CreditCard,
  Wallet,
  Scan,
  ChevronDown,
  ChevronRight,
  X,
  PenTool,
  Printer,
  MoreVertical,
  Copy,
  Lock,
} from 'lucide-react';
import {
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseReturnRecord,
  PurchaseReturnItem,
  Supplier,
  Product,
  User,
  CashTransaction,
  PaymentMethod,
  PaymentBreakdown,
  BusinessTypeId,
  BankAccount,
} from '../../types';
import { useCurrency } from '../../utils/currency';
import { useItemSettings } from '../../utils/itemSettings';
import { useShopFeatures } from '../../utils/shopFeatures';
import { DEFAULT_BUSINESS_TYPE } from '../../utils/businessTypes';
import { findDuplicateSupplier } from '../../utils/deduplicate';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  useExportShareLock,
  downloadBlobFile,
  triggerNativeOrWhatsAppShare,
} from '../../utils/useExportShareLock';
import { HeaderDownloadButton, DownloadAsModal } from '../Common/DownloadAsModal';
import { AddEditProductModal } from './AddEditProductModal';
import { BarcodeScannerModal } from '../POS/BarcodeScannerModal';
import { DeliverySignaturePad, convertSignatureForWhitePaperPdf } from './DeliverySignaturePad';
import {
  isShopOwnerRole,
  canViewBuyingPricesPermission,
  canViewSupplierBillsPermission,
  canDeleteSupplierBillsPermission,
  canViewSupplierBalancesPermission,
  canCreatePurchaseOrdersPermission,
  canRecordSupplierPaymentsPermission,
} from '../../utils/permissions';

type PurchasingSubTab = 'pos_list' | 'purchase_bills' | 'payment_out' | 'purchase_returns' | 'suppliers';

interface PurchasingViewProps {
  purchaseOrders: PurchaseOrder[];
  setPurchaseOrders: React.Dispatch<React.SetStateAction<PurchaseOrder[]>>;
  purchaseReturns?: PurchaseReturnRecord[];
  cashTransactions?: CashTransaction[];
  suppliers: Supplier[];
  setSuppliers: React.Dispatch<React.SetStateAction<Supplier[]>>;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  categories?: any[];
  businessType?: BusinessTypeId;
  businessTypes?: BusinessTypeId[];
  customBusinessLines?: string[];
  currentUser: User;
  activeStoreId?: string;
  onSavePurchaseOrder?: (order: PurchaseOrder, options?: { isReceiveStockUpdate?: boolean }) => void;
  onDeletePurchaseOrder?: (poId: string) => void;
  onProcessPurchaseReturn?: (ret: PurchaseReturnRecord) => void;
  onDeletePurchaseReturn?: (returnId: string) => void;
  onRecordSupplierPayment?: (
    supplierId: string,
    amount: number,
    paymentMethod: PaymentMethod,
    reference?: string,
    notes?: string,
    options?: {
      skipBalanceDeduction?: boolean;
      sourceNameOverride?: string;
      bankAccountId?: string;
      bankAccountName?: string;
    }
  ) => void;
  onSaveProduct?: (product: Product) => void;
  onSaveSupplier?: (supplier: Supplier) => void;
  onOpenCategoryManager?: () => void;
  bankAccounts?: BankAccount[];
  navIntent?: {
    nonce: number;
    subTab?: PurchasingSubTab;
    statusFilter?: 'all' | 'Pending' | 'Received' | 'Cancelled';
    showPayablesDueOnly?: boolean;
  } | null;
  isQuotaExceeded?: boolean;
  isOffline?: boolean;
  isHydratingSuppliers?: boolean;
}

export const PurchasingView: React.FC<PurchasingViewProps> = ({
  purchaseOrders,
  setPurchaseOrders,
  purchaseReturns = [],
  cashTransactions = [],
  suppliers,
  setSuppliers,
  products,
  setProducts,
  categories = [],
  businessType = DEFAULT_BUSINESS_TYPE,
  businessTypes,
  customBusinessLines = [],
  currentUser,
  activeStoreId,
  onSavePurchaseOrder,
  onDeletePurchaseOrder,
  onProcessPurchaseReturn,
  onDeletePurchaseReturn,
  onRecordSupplierPayment,
  onSaveProduct,
  onSaveSupplier,
  onOpenCategoryManager,
  bankAccounts = [],
  navIntent,
  isQuotaExceeded = false,
  isOffline = false,
  isHydratingSuppliers = false,
}) => {
  const { symbol, formatMoney } = useCurrency();
  const isShopOwner = isShopOwnerRole(currentUser);
  const canSeeBuyingPrices = canViewBuyingPricesPermission(currentUser);
  const canViewSupplierBills = isShopOwner || canViewSupplierBillsPermission(currentUser);
  const canDeleteSupplierBills = isShopOwner || canDeleteSupplierBillsPermission(currentUser);
  const canViewSupplierBalances = isShopOwner || canViewSupplierBalancesPermission(currentUser);
  const canCreatePurchaseOrders = isShopOwner || canCreatePurchaseOrdersPermission(currentUser);
  const canRecordSupplierPayments = isShopOwner || canRecordSupplierPaymentsPermission(currentUser);
  const isSuppliersWaitingForSync =
    Boolean(isQuotaExceeded || isOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) &&
    suppliers.length === 0;
  const { activeAction: exportAction, isBusy: isExportBusy, runLockedAction } = useExportShareLock();
  const [downloadModalTarget, setDownloadModalTarget] = useState<'list' | 'po_details' | 'return_details' | null>(null);
  const [itemSettings] = useItemSettings(activeStoreId);
  const [shopFeatures] = useShopFeatures(activeStoreId);
  const showImageUI = shopFeatures.enableProductImages && itemSettings.enableProductImages;
  const showBarcodeUI = shopFeatures.enableBarcodeScanner;
  const autoZeroMargin = itemSettings.autoSetSellingPriceZeroMargin;

  const [subTab, setSubTab] = useState<PurchasingSubTab>('pos_list');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Pending' | 'Received' | 'Cancelled'>('all');
  const [showPayablesDueOnly, setShowPayablesDueOnly] = useState(false);
  const contentSectionRef = useRef<HTMLDivElement | null>(null);
  const [formBannerError, setFormBannerError] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const scrollContentIntoView = () => {
    window.requestAnimationFrame(() => {
      contentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  useEffect(() => {
    if (!navIntent?.nonce) return;
    if (navIntent.subTab) setSubTab(navIntent.subTab);
    if (navIntent.statusFilter) setStatusFilter(navIntent.statusFilter);
    if (typeof navIntent.showPayablesDueOnly === 'boolean') {
      setShowPayablesDueOnly(navIntent.showPayablesDueOnly);
    }
    scrollContentIntoView();
  }, [navIntent?.nonce]);

  // Dark inline confirmation modal state (replaces window.confirm / alert)
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    variant: 'emerald' | 'rose';
    onConfirm: () => void;
  } | null>(null);

  // Modal states
  const [showCreatePoModal, setShowCreatePoModal] = useState(false);
  const [createMode, setCreateMode] = useState<'po' | 'bill'>('po');
  const [selectedPoDetails, setSelectedPoDetails] = useState<PurchaseOrder | null>(null);
  const [selectedReturnDetails, setSelectedReturnDetails] = useState<PurchaseReturnRecord | null>(null);

  // Payment - Out Modal
  const [showPaymentOutModal, setShowPaymentOutModal] = useState(false);
  const [payOutSupplierId, setPayOutSupplierId] = useState('');
  const [payOutBillId, setPayOutBillId] = useState('');
  const [payOutAmount, setPayOutAmount] = useState('');
  const [payOutMethod, setPayOutMethod] = useState<PaymentMethod>('mpesa');
  const [payOutBankAccountId, setPayOutBankAccountId] = useState('');
  const [payOutRef, setPayOutRef] = useState('');
  const [payOutNotes, setPayOutNotes] = useState('');

  // Purchase Return (Debit Note) Modal
  const [showCreateReturnModal, setShowCreateReturnModal] = useState(false);
  const [retSupplierId, setRetSupplierId] = useState('');
  const [retLinkedPoNumber, setRetLinkedPoNumber] = useState('');
  const [retReason, setRetReason] = useState('Damaged on arrival');
  const [retSettlementMode, setRetSettlementMode] = useState<'reduce_payable' | 'cash_refund' | 'credit_note'>('reduce_payable');
  const [retNotes, setRetNotes] = useState('');
  const [retItems, setRetItems] = useState<{ productId: string; quantityReturned: number; unitCost: number }[]>([]);
  const [retProductQueries, setRetProductQueries] = useState<{ [index: number]: string }>({});
  const [openRetProductDropdown, setOpenRetProductDropdown] = useState<number | null>(null);

  // New PO / Direct Stock-In (Purchase Bill) Form State
  const [newPoSupplierId, setNewPoSupplierId] = useState('');
  const [newBillNumber, setNewBillNumber] = useState('');
  const [newBillPaymentStatus, setNewBillPaymentStatus] = useState<'Paid' | 'Partial' | 'Unpaid'>('Paid');
  const [newPoPaymentStatus, setNewPoPaymentStatus] = useState<'Paid' | 'Partial' | 'Unpaid'>('Unpaid');
  const [newBillAmountPaid, setNewBillAmountPaid] = useState('');
  const [newBillPaymentMethod, setNewBillPaymentMethod] = useState<'cash' | 'mpesa' | 'cheque' | 'split'>('cash');
  const [newBillBankAccountId, setNewBillBankAccountId] = useState('');
  const [paymentRefCode, setPaymentRefCode] = useState('');
  const [splitCashAmount, setSplitCashAmount] = useState('');
  const [splitMpesaAmount, setSplitMpesaAmount] = useState('');
  const lastEditedSplitRef = useRef<'cash' | 'mpesa'>('cash');
  const splitCashRef = useRef(splitCashAmount);
  const splitMpesaRef = useRef(splitMpesaAmount);
  splitCashRef.current = splitCashAmount;
  splitMpesaRef.current = splitMpesaAmount;
  const [logCashOutflow, setLogCashOutflow] = useState<boolean>(true);
  const defaultFutureDate = new Date(Date.now() + 7 * 86400000);
  const [newPoExpectedDate, setNewPoExpectedDate] = useState(
    defaultFutureDate.toISOString().slice(0, 10)
  );
  const [poYear, setPoYear] = useState(String(defaultFutureDate.getFullYear()));
  const [poMonth, setPoMonth] = useState(String(defaultFutureDate.getMonth() + 1).padStart(2, '0'));
  const [poDay, setPoDay] = useState(String(defaultFutureDate.getDate()).padStart(2, '0'));

  const handleDatePartChange = (part: 'year' | 'month' | 'day', val: string) => {
    let y = poYear;
    let m = poMonth;
    let d = poDay;
    if (part === 'year') y = val;
    if (part === 'month') m = val;
    if (part === 'day') d = val;

    setPoYear(y);
    setPoMonth(m);
    setPoDay(d);
    setNewPoExpectedDate(`${y}-${m}-${d}`);
  };

  const [newPoNotes, setNewPoNotes] = useState('');
  const [newPoSignerName, setNewPoSignerName] = useState('');
  const [newPoSignatureDataUrl, setNewPoSignatureDataUrl] = useState('');
  const [receivePoTarget, setReceivePoTarget] = useState<PurchaseOrder | null>(null);
  const [receivePoNotes, setReceivePoNotes] = useState('');
  const [receivePoSignerName, setReceivePoSignerName] = useState('');
  const [receivePoSignatureDataUrl, setReceivePoSignatureDataUrl] = useState('');
  const [isReceiveInputFocused, setIsReceiveInputFocused] = useState(false);
  const [poItems, setPoItems] = useState<
    { rowKey: string; productId: string; quantityOrdered: number; unitCost: number }[]
  >([]);
  const poRowKeyCounterRef = useRef(1);
  const createPoRowKey = () => `po-row-${poRowKeyCounterRef.current++}`;

  // Product Autocomplete Search States per Line Item
  const [productSearchQueries, setProductSearchQueries] = useState<{ [index: number]: string }>({});
  const [openProductDropdown, setOpenProductDropdown] = useState<number | null>(null);
  const [openRowMenuIdx, setOpenRowMenuIdx] = useState<number | null>(null);
  const [invalidLineKey, setInvalidLineKey] = useState<string | null>(null);
  const [isModalInputFocused, setIsModalInputFocused] = useState(false);
  const modalBlurTimerRef = useRef<number | null>(null);
  const modalScrollTimerRef = useRef<number | null>(null);
  const lineInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const pendingFocusRowKeyRef = useRef<string | null>(null);

  // Fast Entry Tools inside Create Stock-In / PO Modal (+ New Item & QR/Barcode Scanner)
  const [showQuickAddProductModal, setShowQuickAddProductModal] = useState(false);
  const [quickAddLineIndex, setQuickAddLineIndex] = useState<number | null>(null);
  const [quickAddPrefill, setQuickAddPrefill] = useState<{
    name: string;
    costPrice?: number;
    barcode?: string;
  }>({ name: '' });
  const [showBarcodeScannerModal, setShowBarcodeScannerModal] = useState(false);
  const [scannerTargetLineIndex, setScannerTargetLineIndex] = useState<number | null>(null);
  const [modalNotice, setModalNotice] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

  // On-the-fly Supplier Modal state
  const [showQuickSupplierModal, setShowQuickSupplierModal] = useState(false);
  const [quickSupName, setQuickSupName] = useState('');
  const [quickSupContact, setQuickSupContact] = useState('');
  const [quickSupPhone, setQuickSupPhone] = useState('');
  const [quickSupEmail, setQuickSupEmail] = useState('');
  const [quickSupAddress, setQuickSupAddress] = useState('');

  const regularPOs = useMemo(
    () => purchaseOrders.filter((po) => po.recordType !== 'bill'),
    [purchaseOrders]
  );

  const purchaseBills = useMemo(
    () => purchaseOrders.filter((po) => po.recordType === 'bill' || Boolean(po.billNumber)),
    [purchaseOrders]
  );

  const supplierPayOuts = useMemo(() => {
    return cashTransactions.filter(
      (c) =>
        c.type === 'CASH_OUT' &&
        (c.category.toLowerCase().includes('supplier') ||
          c.category.toLowerCase().includes('purchase') ||
          c.description.toLowerCase().includes('payable') ||
          c.referenceNo.startsWith('SUP-PAY'))
    );
  }, [cashTransactions]);

  const filteredPOs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return regularPOs.filter((po) => {
      const matchesSearch =
        !q ||
        po.poNumber.toLowerCase().includes(q) ||
        po.supplierName.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || po.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [regularPOs, searchTerm, statusFilter]);

  const filteredBills = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return purchaseBills.filter((bill) => {
      const matchesSearch =
        !q ||
        (bill.billNumber || bill.poNumber).toLowerCase().includes(q) ||
        bill.supplierName.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || bill.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [purchaseBills, searchTerm, statusFilter]);

  const filteredReturns = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return purchaseReturns.filter((r) => {
      if (!q) return true;
      return (
        r.debitNoteNumber.toLowerCase().includes(q) ||
        r.supplierName.toLowerCase().includes(q) ||
        (r.linkedPoNumber || '').toLowerCase().includes(q) ||
        (r.reason || '').toLowerCase().includes(q)
      );
    });
  }, [purchaseReturns, searchTerm]);

  const filteredPayOuts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return supplierPayOuts.filter((c) => {
      if (!q) return true;
      return (
        c.sourceDestination.toLowerCase().includes(q) ||
        c.referenceNo.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      );
    });
  }, [supplierPayOuts, searchTerm]);

  const suppliersWithPayablesCount = useMemo(
    () => suppliers.filter((s) => (s.currentBalanceDue || 0) > 0).length,
    [suppliers]
  );

  const filteredSuppliers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const base = showPayablesDueOnly
      ? suppliers
          .filter((s) => (s.currentBalanceDue || 0) > 0)
          .sort((a, b) => (b.currentBalanceDue || 0) - (a.currentBalanceDue || 0))
      : suppliers;
    if (!q) return base;
    return base.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.contactPerson || '').toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q)
    );
  }, [suppliers, searchTerm, showPayablesDueOnly]);

  // Statistics
  const totalPendingCount = useMemo(
    () => regularPOs.filter((p) => p.status === 'Pending').length,
    [regularPOs]
  );
  const totalReceivedValue = useMemo(
    () =>
      purchaseOrders
        .filter((p) => p.status === 'Received')
        .reduce((sum, p) => sum + (p.totalCost || 0), 0),
    [purchaseOrders]
  );
  const totalActivePOs = useMemo(
    () => regularPOs.filter((p) => p.status === 'Pending').reduce((sum, p) => sum + (p.totalCost || 0), 0),
    [regularPOs]
  );
  const totalPayablesDue = useMemo(
    () => suppliers.reduce((sum, s) => sum + Math.max(0, s.currentBalanceDue || 0), 0),
    [suppliers]
  );
  const totalReturnValue = useMemo(
    () => purchaseReturns.reduce((sum, r) => sum + (r.totalReturnAmount || 0), 0),
    [purchaseReturns]
  );

  // Add blank line item to New PO / Stock-In and auto-focus its search input
  const handleAddPoItemLine = () => {
    const newRowKey = createPoRowKey();
    const newIdx = poItems.length;
    pendingFocusRowKeyRef.current = newRowKey;
    setInvalidLineKey(null);
    setOpenRowMenuIdx(null);
    setPoItems((prev) => [
      ...prev,
      {
        rowKey: newRowKey,
        productId: '',
        quantityOrdered: 1,
        unitCost: 0,
      },
    ]);
    setProductSearchQueries((prev) => ({ ...prev, [newIdx]: '' }));
  };

  useEffect(() => {
    const targetKey = pendingFocusRowKeyRef.current;
    if (!targetKey) return;
    const targetIdx = poItems.findIndex((item) => item.rowKey === targetKey);
    if (targetIdx === -1) return;
    pendingFocusRowKeyRef.current = null;
    const rafId = window.requestAnimationFrame(() => {
      const inputEl = lineInputRefs.current[targetKey];
      if (inputEl) {
        inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        window.setTimeout(() => {
          inputEl.focus({ preventScroll: true });
          setOpenProductDropdown(targetIdx);
        }, 80);
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [poItems]);

  const handleUpdatePoItemLine = (
    index: number,
    field: 'productId' | 'quantityOrdered' | 'unitCost',
    value: any
  ) => {
    setPoItems((prev) => {
      const updated = [...prev];
      if (!updated[index]) return prev;
      if (field === 'productId') {
        const prod = products.find((p) => p.id === value);
        if (updated[index].rowKey === invalidLineKey) {
          setInvalidLineKey(null);
        }
        updated[index] = {
          ...updated[index],
          productId: value,
          unitCost: prod ? prod.costPrice || prod.buyingPrice || 0 : updated[index].unitCost,
        };
      } else {
        const parsed = Number(value);
        updated[index] = {
          ...updated[index],
          [field]: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
        };
      }
      return updated;
    });
  };

  const handleInsertBlankRowBelow = (index: number) => {
    const newRowKey = createPoRowKey();
    pendingFocusRowKeyRef.current = newRowKey;
    setPoItems((prev) => [
      ...prev.slice(0, index + 1),
      { rowKey: newRowKey, productId: '', quantityOrdered: 1, unitCost: 0 },
      ...prev.slice(index + 1),
    ]);
    setProductSearchQueries((prev) => {
      const next: { [k: number]: string } = {};
      Object.entries(prev).forEach(([kStr, v]) => {
        const k = Number(kStr);
        if (k <= index) next[k] = v;
        else next[k + 1] = v;
      });
      next[index + 1] = '';
      return next;
    });
    setOpenRowMenuIdx(null);
    setOpenProductDropdown(null);
    setInvalidLineKey(null);
  };

  const handleDuplicatePoItemLine = (index: number) => {
    const source = poItems[index];
    if (!source) return;
    const newRowKey = createPoRowKey();
    const sourceProd = products.find((p) => p.id === source.productId);
    const copiedQuery =
      productSearchQueries[index] !== undefined
        ? productSearchQueries[index]
        : sourceProd
        ? sourceProd.name
        : '';
    setPoItems((prev) => [
      ...prev.slice(0, index + 1),
      { ...source, rowKey: newRowKey },
      ...prev.slice(index + 1),
    ]);
    setProductSearchQueries((prev) => {
      const next: { [k: number]: string } = {};
      Object.entries(prev).forEach(([kStr, v]) => {
        const k = Number(kStr);
        if (k <= index) next[k] = v;
        else next[k + 1] = v;
      });
      next[index + 1] = copiedQuery;
      return next;
    });
    setOpenRowMenuIdx(null);
    setOpenProductDropdown(null);
    setInvalidLineKey(null);
  };

  const handleClearPoItemLine = (index: number) => {
    const target = poItems[index];
    if (!target) return;
    setPoItems((prev) =>
      prev.map((line, idx) =>
        idx === index
          ? { rowKey: line.rowKey, productId: '', quantityOrdered: 1, unitCost: 0 }
          : line
      )
    );
    setProductSearchQueries((prev) => ({ ...prev, [index]: '' }));
    setOpenRowMenuIdx(null);
    setOpenProductDropdown(index);
    setInvalidLineKey(null);
    window.requestAnimationFrame(() => {
      lineInputRefs.current[target.rowKey]?.focus({ preventScroll: true });
    });
  };

  const handleRemovePoItemLine = (index: number) => {
    const removedKey = poItems[index]?.rowKey;
    if (removedKey && removedKey === invalidLineKey) setInvalidLineKey(null);
    if (removedKey) delete lineInputRefs.current[removedKey];
    setPoItems((prev) => prev.filter((_, idx) => idx !== index));
    setProductSearchQueries((prev) => {
      const next: { [k: number]: string } = {};
      Object.entries(prev).forEach(([kStr, v]) => {
        const k = Number(kStr);
        if (k < index) next[k] = v;
        else if (k > index) next[k - 1] = v;
      });
      return next;
    });
    setOpenProductDropdown(null);
    setOpenRowMenuIdx(null);
  };

  const lookupProductByCode = (codeRaw: string): Product | undefined => {
    const norm = (s?: string) => (s || '').trim().toLowerCase();
    const strip0 = (s?: string) => norm(s).replace(/^0+/, '');
    const rawTrimmed = (codeRaw || '').trim();
    let targetCode = norm(rawTrimmed);
    if (!targetCode) return undefined;
    if (rawTrimmed.startsWith('{') && rawTrimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(rawTrimmed);
        const jsonCode = parsed?.qr || parsed?.code || parsed?.sku || parsed?.barcode || parsed?.id || parsed?.itemAudit;
        if (typeof jsonCode === 'string' && jsonCode.trim()) targetCode = norm(jsonCode);
      } catch {}
    } else {
      try {
        if (
          rawTrimmed.includes('itemAudit=') ||
          rawTrimmed.includes('qr=') ||
          rawTrimmed.includes('code=') ||
          rawTrimmed.includes('sku=')
        ) {
          const urlObj = new URL(rawTrimmed, window.location.origin);
          const extracted =
            urlObj.searchParams.get('itemAudit') ||
            urlObj.searchParams.get('qr') ||
            urlObj.searchParams.get('code') ||
            urlObj.searchParams.get('sku');
          if (extracted) targetCode = norm(extracted);
        }
      } catch {}
    }
    return products.find((p) => {
      const pId = norm(p.id);
      const pCode = norm(p.barcode);
      const pSku = norm(p.sku);
      if (pId === targetCode || pCode === targetCode || pSku === targetCode) return true;
      if (strip0(pCode) && strip0(pCode) === strip0(targetCode)) return true;
      if (pCode.length === 12 && '0' + pCode === targetCode) return true;
      if (targetCode.length === 12 && '0' + targetCode === pCode) return true;
      return false;
    });
  };

  const openQuickAddProductForLine = (lineIdx: number | null, overrideBarcode?: string) => {
    const rawQuery = lineIdx !== null ? (productSearchQueries[lineIdx] || '').trim() : '';
    const currentLineCost =
      lineIdx !== null && poItems[lineIdx] && poItems[lineIdx].unitCost > 0
        ? poItems[lineIdx].unitCost
        : undefined;
    setQuickAddLineIndex(lineIdx);
    setQuickAddPrefill({
      name: rawQuery,
      costPrice: currentLineCost,
      barcode: overrideBarcode,
    });
    setOpenProductDropdown(null);
    setShowQuickAddProductModal(true);
  };

  const handleQuickProductSaved = (savedProd: Product) => {
    if (onSaveProduct) {
      onSaveProduct(savedProd);
    } else {
      setProducts((prev) => {
        const exists = prev.some((p) => p.id === savedProd.id);
        return exists ? prev.map((p) => (p.id === savedProd.id ? savedProd : p)) : [savedProd, ...prev];
      });
    }

    const effectiveCost = savedProd.costPrice || savedProd.buyingPrice || 0;
    if (quickAddLineIndex !== null && quickAddLineIndex < poItems.length) {
      const targetIdx = quickAddLineIndex;
      setPoItems((prev) =>
        prev.map((line, i) =>
          i === targetIdx
            ? {
                ...line,
                productId: savedProd.id,
                unitCost: effectiveCost > 0 ? effectiveCost : line.unitCost,
              }
            : line
        )
      );
      setProductSearchQueries((prev) => ({ ...prev, [targetIdx]: savedProd.name }));
    } else {
      const newIdx = poItems.length;
      setPoItems((prev) => [
        ...prev,
        {
          rowKey: createPoRowKey(),
          productId: savedProd.id,
          quantityOrdered: 1,
          unitCost: effectiveCost > 0 ? effectiveCost : 0,
        },
      ]);
      setProductSearchQueries((prev) => ({ ...prev, [newIdx]: savedProd.name }));
    }
    setOpenProductDropdown(null);
    setShowQuickAddProductModal(false);
    setModalNotice({
      type: 'success',
      text: `Created "${savedProd.name}" in catalog and added to line items.`,
    });
  };

  const handleScanCodeInCreateModal = (rawCode: string) => {
    const cleanCode = rawCode.trim();
    if (!cleanCode) return;
    const matched = lookupProductByCode(cleanCode);

    if (matched) {
      const matchedCost = matched.costPrice || matched.buyingPrice || 0;
      if (scannerTargetLineIndex !== null && scannerTargetLineIndex < poItems.length) {
        const targetIdx = scannerTargetLineIndex;
        setPoItems((prev) =>
          prev.map((line, i) =>
            i === targetIdx
              ? {
                  ...line,
                  productId: matched.id,
                  unitCost: matchedCost > 0 ? matchedCost : line.unitCost,
                }
              : line
          )
        );
        setProductSearchQueries((prev) => ({ ...prev, [targetIdx]: matched.name }));
        setShowBarcodeScannerModal(false);
        setScannerTargetLineIndex(null);
      } else {
        const existingIdx = poItems.findIndex((l) => l.productId === matched.id);
        if (existingIdx > -1) {
          setPoItems((prev) =>
            prev.map((line, i) =>
              i === existingIdx ? { ...line, quantityOrdered: line.quantityOrdered + 1 } : line
            )
          );
        } else {
          const newIdx = poItems.length;
          setPoItems((prev) => [
            ...prev,
            {
              rowKey: createPoRowKey(),
              productId: matched.id,
              quantityOrdered: 1,
              unitCost: matchedCost,
            },
          ]);
          setProductSearchQueries((prev) => ({ ...prev, [newIdx]: matched.name }));
        }
      }
      setModalNotice({
        type: 'success',
        text: `Scanned "${matched.name}" (${matched.sku}) — added to items.`,
      });
      return;
    }

    // Code not in catalog: open + New quick-create pre-filled with scanned barcode
    const targetIdx = scannerTargetLineIndex;
    setShowBarcodeScannerModal(false);
    setScannerTargetLineIndex(null);
    openQuickAddProductForLine(targetIdx, cleanCode);
    setModalNotice({
      type: 'info',
      text: `Code "${cleanCode}" is not in catalog yet — pre-filled "+ New" item form.`,
    });
  };

  const modalTotalCost = useMemo(
    () => poItems.reduce((sum, line) => sum + line.quantityOrdered * line.unitCost, 0),
    [poItems]
  );
  const totalPoUnits = useMemo(
    () => poItems.reduce((sum, line) => sum + (Number(line.quantityOrdered) || 0), 0),
    [poItems]
  );
  const activeModalPaymentStatus = createMode === 'bill' ? newBillPaymentStatus : newPoPaymentStatus;
  const effectiveModalPaidTotal = useMemo(() => {
    if (activeModalPaymentStatus === 'Paid') return modalTotalCost;
    if (activeModalPaymentStatus === 'Partial') {
      return Math.min(modalTotalCost, Math.max(0, Number(newBillAmountPaid) || 0));
    }
    return 0;
  }, [activeModalPaymentStatus, modalTotalCost, newBillAmountPaid]);

  useEffect(() => {
    if (newBillPaymentMethod !== 'split' || activeModalPaymentStatus === 'Unpaid') return;
    const total = Math.max(0, Math.round(effectiveModalPaidTotal * 100) / 100);
    if (lastEditedSplitRef.current === 'mpesa') {
      const mpesa = Math.min(total, Math.max(0, Number(splitMpesaRef.current) || 0));
      const cash = Math.max(0, Math.round((total - mpesa) * 100) / 100);
      setSplitMpesaAmount(String(mpesa));
      setSplitCashAmount(String(cash));
    } else {
      const cash = Math.min(total, Math.max(0, Number(splitCashRef.current) || 0));
      const mpesa = Math.max(0, Math.round((total - cash) * 100) / 100);
      setSplitCashAmount(String(cash));
      setSplitMpesaAmount(String(mpesa));
    }
  }, [effectiveModalPaidTotal, newBillPaymentMethod, activeModalPaymentStatus]);

  const handlePaymentModeChange = (mode: 'cash' | 'mpesa' | 'cheque' | 'split') => {
    setNewBillPaymentMethod(mode);
    if (mode === 'split') {
      const total = Math.max(0, Math.round(effectiveModalPaidTotal * 100) / 100);
      const halfCash = total > 0 ? Math.round((total / 2) * 100) / 100 : 0;
      const halfMpesa = total > 0 ? Math.max(0, Math.round((total - halfCash) * 100) / 100) : 0;
      lastEditedSplitRef.current = 'cash';
      setSplitCashAmount(String(halfCash));
      setSplitMpesaAmount(String(halfMpesa));
    }
  };

  const handleSplitCashChange = (val: string) => {
    lastEditedSplitRef.current = 'cash';
    const total = Math.max(0, Math.round(effectiveModalPaidTotal * 100) / 100);
    if (val === '') {
      setSplitCashAmount('');
      setSplitMpesaAmount(String(total));
      return;
    }
    const parsed = Math.max(0, Number(val) || 0);
    if (parsed > total) {
      setSplitCashAmount(String(total));
      setSplitMpesaAmount('0');
    } else {
      setSplitCashAmount(val);
      setSplitMpesaAmount(String(Math.max(0, Math.round((total - parsed) * 100) / 100)));
    }
  };

  const handleSplitMpesaChange = (val: string) => {
    lastEditedSplitRef.current = 'mpesa';
    const total = Math.max(0, Math.round(effectiveModalPaidTotal * 100) / 100);
    if (val === '') {
      setSplitMpesaAmount('');
      setSplitCashAmount(String(total));
      return;
    }
    const parsed = Math.max(0, Number(val) || 0);
    if (parsed > total) {
      setSplitMpesaAmount(String(total));
      setSplitCashAmount('0');
    } else {
      setSplitMpesaAmount(val);
      setSplitCashAmount(String(Math.max(0, Math.round((total - parsed) * 100) / 100)));
    }
  };

  useEffect(() => {
    return () => {
      if (modalBlurTimerRef.current) window.clearTimeout(modalBlurTimerRef.current);
      if (modalScrollTimerRef.current) window.clearTimeout(modalScrollTimerRef.current);
    };
  }, []);

  const handleModalInputFocus = (el: HTMLElement | null, closeDropdown = false) => {
    if (modalBlurTimerRef.current) {
      window.clearTimeout(modalBlurTimerRef.current);
      modalBlurTimerRef.current = null;
    }
    if (closeDropdown) {
      setOpenProductDropdown(null);
    }
    setIsModalInputFocused(true);
    if (!el) return;
    if (modalScrollTimerRef.current) {
      window.clearTimeout(modalScrollTimerRef.current);
    }
    window.requestAnimationFrame(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    modalScrollTimerRef.current = window.setTimeout(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 220);
  };

  const handleModalInputBlur = () => {
    if (modalBlurTimerRef.current) {
      window.clearTimeout(modalBlurTimerRef.current);
    }
    modalBlurTimerRef.current = window.setTimeout(() => {
      setIsModalInputFocused(false);
    }, 160);
  };

  const openPaymentOutModal = (opts?: {
    supplierId?: string;
    billId?: string;
    amount?: string;
    ref?: string;
  }) => {
    if (!canRecordSupplierPayments) {
      setStatusFeedback('Locked: Requires Record Payment - Out permission from the store owner.');
      return;
    }
    setFormBannerError(null);
    setPayOutSupplierId(opts?.supplierId ?? (suppliers[0]?.id || ''));
    setPayOutBillId(opts?.billId ?? '');
    setPayOutAmount(opts?.amount ?? '');
    setPayOutRef(opts?.ref ?? '');
    setShowPaymentOutModal(true);
  };

  const openCreateModal = (mode: 'po' | 'bill') => {
    if (mode === 'po' && !canCreatePurchaseOrders) {
      setStatusFeedback('Locked: Requires Create Purchase Orders permission from the store owner.');
      return;
    }
    setFormBannerError(null);
    setModalNotice(null);
    setCreateMode(mode);
    setNewPoSupplierId('');
    setNewBillNumber(
      mode === 'bill'
        ? `BILL-${new Date().getFullYear()}-${String(purchaseBills.length + 101).padStart(3, '0')}`
        : ''
    );
    setNewBillPaymentStatus('Paid');
    setNewPoPaymentStatus('Unpaid');
    setNewBillAmountPaid('');
    setNewBillPaymentMethod('cash');
    setNewBillBankAccountId('');
    setPaymentRefCode('');
    setSplitCashAmount('');
    setSplitMpesaAmount('');
    lastEditedSplitRef.current = 'cash';
    setLogCashOutflow(true);
    setNewPoNotes('');
    setNewPoSignerName('');
    setNewPoSignatureDataUrl('');
    setOpenProductDropdown(null);
    setOpenRowMenuIdx(null);
    setInvalidLineKey(null);
    setIsModalInputFocused(false);
    lineInputRefs.current = {};
    pendingFocusRowKeyRef.current = null;
    setPoItems([
      {
        rowKey: createPoRowKey(),
        productId: '',
        quantityOrdered: 1,
        unitCost: 0,
      },
    ]);
    setProductSearchQueries({ 0: '' });
    setShowCreatePoModal(true);
  };

  const persistSupplierUpdate = (updatedSup: Supplier) => {
    if (onSaveSupplier) {
      onSaveSupplier(updatedSup);
    } else {
      setSuppliers((prev) => {
        const exists = prev.some((s) => s.id === updatedSup.id);
        return exists ? prev.map((s) => (s.id === updatedSup.id ? updatedSup : s)) : [updatedSup, ...prev];
      });
    }
  };

  // Submit New Purchase Order OR Direct Stock-In (Purchase Bill)
  const handleSaveNewPO = (e: React.FormEvent) => {
    e.preventDefault();
    setFormBannerError(null);
    setModalNotice(null);
    const isBill = createMode === 'bill';
    if (!isBill && !canCreatePurchaseOrders) {
      setModalNotice({
        type: 'error',
        text: 'Locked: Requires Create Purchase Orders permission from the store owner.',
      });
      return;
    }

    if (poItems.length === 0) {
      setModalNotice({ type: 'error', text: 'Please add at least one product line item.' });
      return;
    }

    const firstUnselectedIdx = poItems.findIndex(
      (line) => !line.productId || !products.some((p) => p.id === line.productId)
    );
    if (firstUnselectedIdx !== -1) {
      const badLine = poItems[firstUnselectedIdx];
      setInvalidLineKey(badLine.rowKey);
      setModalNotice({
        type: 'error',
        text: `Line #${firstUnselectedIdx + 1}: Select a product or remove the blank row before saving.`,
      });
      const inputEl = lineInputRefs.current[badLine.rowKey];
      if (inputEl) {
        inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        inputEl.focus({ preventScroll: true });
        setOpenProductDropdown(firstUnselectedIdx);
      }
      return;
    }

    const firstZeroQtyIdx = poItems.findIndex((line) => (Number(line.quantityOrdered) || 0) <= 0);
    if (firstZeroQtyIdx !== -1) {
      setInvalidLineKey(poItems[firstZeroQtyIdx].rowKey);
      setModalNotice({
        type: 'error',
        text: `Line #${firstZeroQtyIdx + 1}: Quantity must be at least 1.`,
      });
      return;
    }
    setInvalidLineKey(null);

    const orderItems: PurchaseOrderItem[] = poItems.map((line) => {
      const prod = products.find((p) => p.id === line.productId);
      return {
        productId: line.productId,
        productName: prod ? prod.name : 'Unknown Product',
        sku: prod ? prod.sku : 'SKU-GEN',
        imageUrl: prod ? prod.imageUrl : undefined,
        quantityOrdered: line.quantityOrdered,
        quantityReceived: isBill ? line.quantityOrdered : 0,
        unitCost: line.unitCost,
        totalCost: line.quantityOrdered * line.unitCost,
      };
    });

    const totalCost = orderItems.reduce((sum, item) => sum + item.totalCost, 0);
    const activeStatus = isBill ? newBillPaymentStatus : newPoPaymentStatus;
    const amountPaid =
      activeStatus === 'Paid'
        ? totalCost
        : activeStatus === 'Partial'
        ? Math.min(totalCost, Math.max(0, Number(newBillAmountPaid) || 0))
        : 0;
    const balanceDue = Math.max(0, totalCost - amountPaid);

    if (!isBill && !newPoSupplierId) {
      setModalNotice({
        type: 'error',
        text: 'Please select a supplier before submitting a Purchase Order.',
      });
      return;
    }

    if (isBill && balanceDue > 0 && !newPoSupplierId) {
      setModalNotice({
        type: 'error',
        text: 'Please select a supplier for Credit / Unpaid or Partial purchases so payables can be tracked.',
      });
      return;
    }

    const supplier = newPoSupplierId ? suppliers.find((s) => s.id === newPoSupplierId) : undefined;
    const effectiveSupplierId = supplier ? supplier.id : 'walk-in-cash-supplier';
    const effectiveSupplierName = supplier ? supplier.name : 'Walk-in / Direct Cash Purchase';
    const finalPaymentStatus: 'Paid' | 'Partial' | 'Unpaid' =
      balanceDue <= 0 ? 'Paid' : amountPaid > 0 ? 'Partial' : 'Unpaid';
    const shouldLogOutflow = amountPaid > 0 && logCashOutflow;
    const trimmedRef = paymentRefCode.trim();
    const isSplit = amountPaid > 0 && newBillPaymentMethod === 'split';
    const rawSplitCash = Math.max(0, Number(splitCashAmount) || 0);
    const rawSplitMpesa = Math.max(0, Number(splitMpesaAmount) || 0);
    const splitCashFinal = isSplit ? Math.min(amountPaid, rawSplitCash) : 0;
    const splitMpesaFinal = isSplit
      ? Math.max(0, Math.round((amountPaid - splitCashFinal) * 100) / 100)
      : 0;
    const paymentBreakdowns: PaymentBreakdown[] | undefined = isSplit
      ? [
          ...(splitCashFinal > 0 ? [{ method: 'cash' as PaymentMethod, amount: splitCashFinal }] : []),
          ...(splitMpesaFinal > 0
            ? [
                {
                  method: 'mpesa' as PaymentMethod,
                  amount: splitMpesaFinal,
                  ...(trimmedRef ? { reference: trimmedRef } : {}),
                },
              ]
            : []),
        ]
      : undefined;
    if (isSplit && paymentBreakdowns && paymentBreakdowns.length === 0 && rawSplitMpesa > 0) {
      paymentBreakdowns.push({ method: 'mpesa', amount: amountPaid });
    }

    const nowIso = new Date().toISOString();
    const docNum = isBill
      ? newBillNumber.trim() || `BILL-${new Date().getFullYear()}-${String(purchaseBills.length + 101).padStart(3, '0')}`
      : `PO-${new Date().getFullYear()}-${String(regularPOs.length + 101).padStart(3, '0')}`;

    const linkedBank =
      amountPaid > 0 && newBillPaymentMethod === 'cheque' && newBillBankAccountId
        ? bankAccounts.find((b) => b.id === newBillBankAccountId)
        : undefined;

    const newPO: PurchaseOrder = {
      id: `${isBill ? 'bill' : 'po'}-${Date.now()}`,
      poNumber: docNum,
      ...(isBill ? { billNumber: docNum, recordType: 'bill' as const } : { recordType: 'po' as const }),
      supplierId: effectiveSupplierId,
      supplierName: effectiveSupplierName,
      orderDate: nowIso.slice(0, 10),
      expectedDeliveryDate: newPoExpectedDate,
      status: isBill ? 'Received' : 'Pending',
      paymentStatus: finalPaymentStatus,
      amountPaid,
      balanceDue,
      ...(amountPaid > 0 ? { paymentMethod: newBillPaymentMethod } : {}),
      ...(linkedBank ? { bankAccountId: linkedBank.id, bankAccountName: linkedBank.name } : {}),
      ...(amountPaid > 0 && trimmedRef && (newBillPaymentMethod === 'mpesa' || newBillPaymentMethod === 'cheque')
        ? { paymentReference: trimmedRef }
        : {}),
      ...(paymentBreakdowns && paymentBreakdowns.length > 0 ? { paymentBreakdowns } : {}),
      loggedCashOutflow: shouldLogOutflow,
      ...(isBill
        ? {
            receivedAt: nowIso,
            receivedBy: currentUser.name,
          }
        : {}),
      items: orderItems,
      totalCost,
      notes: newPoNotes.trim() || undefined,
      ...(isBill && newPoSignatureDataUrl
        ? {
            signatureDataUrl: newPoSignatureDataUrl,
            signerName: newPoSignerName.trim() || currentUser.name,
            signedAt: nowIso,
          }
        : isBill && newPoSignerName.trim()
        ? { signerName: newPoSignerName.trim() }
        : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (onSavePurchaseOrder) {
      onSavePurchaseOrder(newPO, { isReceiveStockUpdate: isBill });
    } else {
      setPurchaseOrders((prev) => [newPO, ...prev]);
      if (isBill) {
        setProducts((prevProducts) =>
          prevProducts.map((prod) => {
            const billItem = orderItems.find((item) => item.productId === prod.id);
            if (!billItem) return prod;
            const newStock = (prod.stockQuantity || prod.stock || 0) + billItem.quantityOrdered;
            const applyZeroMarginPrice = autoZeroMargin && billItem.unitCost > 0;
            return {
              ...prod,
              stockQuantity: newStock,
              stock: newStock,
              costPrice: billItem.unitCost,
              buyingPrice: billItem.unitCost,
              ...(applyZeroMarginPrice ? { sellingPrice: billItem.unitCost, profitMargin: 0 } : {}),
              updatedAt: nowIso,
            };
          })
        );
      }
    }

    // Update registered supplier ledger safely:
    // - Direct Paid purchases or Paid-on-Order POs NEVER create debt in Suppliers Manager (balanceDue === 0)
    // - Unpaid/Partial POs do not add debt until received (handled in executeMarkAsReceived)
    if (supplier) {
      if (isBill) {
        persistSupplierUpdate({
          ...supplier,
          currentBalanceDue: (supplier.currentBalanceDue || 0) + balanceDue,
          totalSuppliedValue: (supplier.totalSuppliedValue || 0) + totalCost,
          updatedAt: nowIso,
        });
      } else if (finalPaymentStatus === 'Paid') {
        persistSupplierUpdate({
          ...supplier,
          totalSuppliedValue: (supplier.totalSuppliedValue || 0) + totalCost,
          updatedAt: nowIso,
        });
      }
    }

    if (shouldLogOutflow && onRecordSupplierPayment) {
      const baseDesc = isBill
        ? `Direct Stock-In ${docNum}${supplier ? ` (${supplier.name})` : ' (Walk-in Cash)'}`
        : `Purchase Order ${docNum} paid directly on order (${effectiveSupplierName})`;

      if (isSplit) {
        if (splitCashFinal > 0) {
          onRecordSupplierPayment(
            effectiveSupplierId,
            splitCashFinal,
            'cash',
            docNum,
            `${baseDesc} [Split: Cash]`,
            { skipBalanceDeduction: true, sourceNameOverride: effectiveSupplierName }
          );
        }
        if (splitMpesaFinal > 0) {
          onRecordSupplierPayment(
            effectiveSupplierId,
            splitMpesaFinal,
            'mpesa',
            trimmedRef || docNum,
            `${baseDesc} [Split: M-Pesa]`,
            { skipBalanceDeduction: true, sourceNameOverride: effectiveSupplierName }
          );
        }
      } else {
        onRecordSupplierPayment(
          effectiveSupplierId,
          amountPaid,
          newBillPaymentMethod as PaymentMethod,
          trimmedRef || docNum,
          baseDesc,
          {
            skipBalanceDeduction: true,
            sourceNameOverride: effectiveSupplierName,
            ...(linkedBank ? { bankAccountId: linkedBank.id, bankAccountName: linkedBank.name } : {}),
          }
        );
      }
    }

    setShowCreatePoModal(false);
    setNewPoSupplierId('');
    setPoItems([]);
    setProductSearchQueries({});
    setOpenProductDropdown(null);
    setOpenRowMenuIdx(null);
    setInvalidLineKey(null);
    lineInputRefs.current = {};
    pendingFocusRowKeyRef.current = null;
    setNewPoNotes('');
    setNewPoSignerName('');
    setNewPoSignatureDataUrl('');
    setNewBillBankAccountId('');
    setPaymentRefCode('');
    setSplitCashAmount('');
    setSplitMpesaAmount('');
    setModalNotice(null);
    setStatusFeedback(
      isBill
        ? `Stock-In ${docNum} saved (${finalPaymentStatus === 'Paid' ? 'Paid Directly' : finalPaymentStatus}) & synced ${orderItems.length} item(s) to inventory.`
        : `Purchase Order ${docNum} created (${finalPaymentStatus === 'Paid' ? 'Paid Directly on Order' : finalPaymentStatus === 'Partial' ? 'Partial Payment on Order' : 'Unpaid / Supplier Credit'}).`
    );
  };

  // Mark PO as Received -> Automate Stock Inflow Sync
  const executeMarkAsReceived = (
    po: PurchaseOrder,
    signOff?: { notes?: string; signerName?: string; signatureDataUrl?: string }
  ) => {
    const nowIso = new Date().toISOString();
    const cleanedNotes = signOff?.notes?.trim();
    const cleanedSigner = signOff?.signerName?.trim();
    const sigUrl = signOff?.signatureDataUrl || '';
    const updatedOrder: PurchaseOrder = {
      ...po,
      status: 'Received',
      receivedAt: nowIso,
      receivedBy: currentUser.name,
      notes: cleanedNotes ? cleanedNotes : po.notes,
      ...(sigUrl
        ? {
            signatureDataUrl: sigUrl,
            signerName: cleanedSigner || currentUser.name,
            signedAt: nowIso,
          }
        : cleanedSigner
        ? { signerName: cleanedSigner }
        : {}),
      updatedAt: nowIso,
      items: po.items.map((i) => ({ ...i, quantityReceived: i.quantityOrdered })),
    };

    if (onSavePurchaseOrder) {
      onSavePurchaseOrder(updatedOrder, { isReceiveStockUpdate: true });
    } else {
      setProducts((prevProducts) =>
        prevProducts.map((prod) => {
          const poItem = po.items.find((item) => item.productId === prod.id);
          if (!poItem) return prod;
          const newStock = (prod.stockQuantity || prod.stock || 0) + poItem.quantityOrdered;
          const applyZeroMarginPrice = autoZeroMargin && poItem.unitCost > 0;
          return {
            ...prod,
            stockQuantity: newStock,
            stock: newStock,
            costPrice: poItem.unitCost,
            buyingPrice: poItem.unitCost,
            ...(applyZeroMarginPrice ? { sellingPrice: poItem.unitCost, profitMargin: 0 } : {}),
            updatedAt: nowIso,
          };
        })
      );
      setPurchaseOrders((prev) => prev.map((item) => (item.id === po.id ? updatedOrder : item)));
    }

    // Only add payable debt on receipt if the PO was Unpaid / Partial (NEVER for Paid Directly on Order)
    const unpaidOnPo =
      po.paymentStatus === 'Paid' ? 0 : Math.max(0, po.balanceDue ?? po.totalCost ?? 0);
    if (po.supplierId && po.supplierId !== 'walk-in-cash-supplier') {
      const targetSupplier = suppliers.find((s) => s.id === po.supplierId);
      if (targetSupplier && unpaidOnPo > 0) {
        persistSupplierUpdate({
          ...targetSupplier,
          currentBalanceDue: (targetSupplier.currentBalanceDue || 0) + unpaidOnPo,
          totalSuppliedValue: (targetSupplier.totalSuppliedValue || 0) + (po.totalCost || 0),
          updatedAt: nowIso,
        });
      }
    }

    if (selectedPoDetails && selectedPoDetails.id === po.id) {
      setSelectedPoDetails(updatedOrder);
    }
    setStatusFeedback(`${po.poNumber} received — inventory stock & unit costs updated.`);
  };

  const handleMarkAsReceived = (po: PurchaseOrder) => {
    if (po.status === 'Received') {
      setFormBannerError(`${po.poNumber} has already been marked as received.`);
      return;
    }
    setReceivePoTarget(po);
    setReceivePoNotes(po.notes || '');
    setReceivePoSignerName('');
    setReceivePoSignatureDataUrl('');
    setIsReceiveInputFocused(false);
  };

  const handleSubmitReceivePo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!receivePoTarget) return;
    executeMarkAsReceived(receivePoTarget, {
      notes: receivePoNotes,
      signerName: receivePoSignerName,
      signatureDataUrl: receivePoSignatureDataUrl,
    });
    setReceivePoTarget(null);
    setReceivePoNotes('');
    setReceivePoSignerName('');
    setReceivePoSignatureDataUrl('');
    setIsReceiveInputFocused(false);
  };

  const handlePrintPoReceipt = () => {
    if (!selectedPoDetails || typeof document === 'undefined') return;
    document.body.classList.add('printing-po-receipt');
    const cleanup = () => {
      document.body.classList.remove('printing-po-receipt');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 1200);
    }, 60);
  };

  const handleCancelPO = (po: PurchaseOrder) => {
    if (po.status === 'Cancelled' || po.status === 'Received') return;
    setConfirmDialog({
      title: `Cancel ${po.poNumber}?`,
      message: `Marks Purchase Order ${po.poNumber} for ${po.supplierName} as Cancelled without adding stock or supplier debt.`,
      confirmLabel: 'Cancel PO',
      variant: 'rose',
      onConfirm: () => {
        const nowIso = new Date().toISOString();
        const cancelledOrder: PurchaseOrder = {
          ...po,
          status: 'Cancelled',
          updatedAt: nowIso,
        };
        if (onSavePurchaseOrder) {
          onSavePurchaseOrder(cancelledOrder, { isReceiveStockUpdate: false });
        } else {
          setPurchaseOrders((prev) => prev.map((item) => (item.id === po.id ? cancelledOrder : item)));
        }
        if (selectedPoDetails && selectedPoDetails.id === po.id) {
          setSelectedPoDetails(cancelledOrder);
        }
        setConfirmDialog(null);
        setStatusFeedback(`${po.poNumber} marked as Cancelled.`);
      },
    });
  };

  const handleDeletePO = (po: PurchaseOrder) => {
    if (!canDeleteSupplierBills) {
      setStatusFeedback('Locked: Requires Delete Supplier Bills permission from the store owner.');
      return;
    }
    setConfirmDialog({
      title: `Delete ${po.billNumber || po.poNumber}?`,
      message: 'This removes the record from this store ledger. Existing product stock quantities will not be altered.',
      confirmLabel: 'Delete Record',
      variant: 'rose',
      onConfirm: () => {
        if (onDeletePurchaseOrder) {
          onDeletePurchaseOrder(po.id);
        } else {
          setPurchaseOrders((prev) => prev.filter((p) => p.id !== po.id));
        }
        if (selectedPoDetails && selectedPoDetails.id === po.id) {
          setSelectedPoDetails(null);
        }
        setConfirmDialog(null);
        setStatusFeedback(`Deleted ${po.billNumber || po.poNumber}.`);
      },
    });
  };

  // Payment - Out handler
  const handleSubmitPaymentOut = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRecordSupplierPayments) {
      setFormBannerError('Locked: Requires Record Payment - Out permission from the store owner.');
      return;
    }
    setFormBannerError(null);
    const amt = Number(payOutAmount);
    if (!payOutSupplierId) {
      setFormBannerError('Select a supplier to pay.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormBannerError('Enter a valid payment amount greater than zero.');
      return;
    }

    const linkedPayOutBank =
      payOutMethod === 'cheque' && payOutBankAccountId
        ? bankAccounts.find((b) => b.id === payOutBankAccountId)
        : undefined;

    if (onRecordSupplierPayment) {
      onRecordSupplierPayment(
        payOutSupplierId,
        amt,
        payOutMethod,
        payOutRef.trim() || undefined,
        payOutNotes.trim() || undefined,
        linkedPayOutBank
          ? { bankAccountId: linkedPayOutBank.id, bankAccountName: linkedPayOutBank.name }
          : undefined
      );
    }

    // If linked to an unpaid/partial bill, update that bill's payment progress too
    if (payOutBillId) {
      const targetBill = purchaseOrders.find((o) => o.id === payOutBillId);
      if (targetBill) {
        const nextPaid = (targetBill.amountPaid || 0) + amt;
        const nextBalance = Math.max(0, (targetBill.totalCost || 0) - nextPaid);
        const updatedBill: PurchaseOrder = {
          ...targetBill,
          amountPaid: nextPaid,
          balanceDue: nextBalance,
          paymentStatus: nextBalance <= 0 ? 'Paid' : 'Partial',
          updatedAt: new Date().toISOString(),
        };
        if (onSavePurchaseOrder) {
          onSavePurchaseOrder(updatedBill, { isReceiveStockUpdate: false });
        } else {
          setPurchaseOrders((prev) => prev.map((p) => (p.id === updatedBill.id ? updatedBill : p)));
        }
      }
    }

    setShowPaymentOutModal(false);
    setPayOutSupplierId('');
    setPayOutBillId('');
    setPayOutAmount('');
    setPayOutBankAccountId('');
    setPayOutRef('');
    setPayOutNotes('');
    setStatusFeedback(`Recorded Payment - Out of ${formatMoney(amt)}.`);
  };

  // Purchase Return (Debit Note) helpers
  const openCreateReturnModal = () => {
    setFormBannerError(null);
    setRetSupplierId(suppliers[0]?.id || '');
    setRetLinkedPoNumber('');
    setRetReason('Damaged on arrival');
    setRetSettlementMode('reduce_payable');
    setRetNotes('');
    setRetProductQueries({});
    setRetItems(
      products.length > 0
        ? [
            {
              productId: products[0].id,
              quantityReturned: 1,
              unitCost: products[0].costPrice || products[0].buyingPrice || 0,
            },
          ]
        : []
    );
    setShowCreateReturnModal(true);
  };

  const handleAddRetItemLine = () => {
    if (products.length === 0) return;
    const first = products[0];
    setRetItems((prev) => [
      ...prev,
      {
        productId: first.id,
        quantityReturned: 1,
        unitCost: first.costPrice || first.buyingPrice || 0,
      },
    ]);
  };

  const handleUpdateRetItemLine = (
    index: number,
    field: 'productId' | 'quantityReturned' | 'unitCost',
    val: any
  ) => {
    setRetItems((prev) => {
      const next = [...prev];
      if (field === 'productId') {
        const prod = products.find((p) => p.id === val);
        next[index] = {
          ...next[index],
          productId: val,
          unitCost: prod ? prod.costPrice || prod.buyingPrice || 0 : next[index].unitCost,
        };
      } else {
        next[index] = {
          ...next[index],
          [field]: Math.max(0, Number(val) || 0),
        };
      }
      return next;
    });
  };

  const handleSubmitPurchaseReturn = (e: React.FormEvent) => {
    e.preventDefault();
    setFormBannerError(null);
    if (!retSupplierId) {
      setFormBannerError('Select a supplier for this Debit Note / Purchase Return.');
      return;
    }
    const validLines = retItems.filter((l) => l.productId && l.quantityReturned > 0);
    if (validLines.length === 0) {
      setFormBannerError('Add at least one item with return quantity > 0.');
      return;
    }

    const sup = suppliers.find((s) => s.id === retSupplierId);
    const items: PurchaseReturnItem[] = validLines.map((line) => {
      const prod = products.find((p) => p.id === line.productId);
      return {
        productId: line.productId,
        productName: prod?.name || 'Product',
        sku: prod?.sku || 'SKU',
        quantityReturned: line.quantityReturned,
        unitCost: line.unitCost,
        totalAmount: line.quantityReturned * line.unitCost,
      };
    });

    const totalReturnAmount = items.reduce((s, it) => s + it.totalAmount, 0);
    const debitNoteNumber = `DN-${new Date().getFullYear()}-${String(purchaseReturns.length + 101).padStart(3, '0')}`;
    const nowIso = new Date().toISOString();

    const record: PurchaseReturnRecord = {
      id: `dn-${Date.now()}`,
      debitNoteNumber,
      supplierId: retSupplierId,
      supplierName: sup?.name || 'Supplier',
      linkedPoNumber: retLinkedPoNumber.trim() || undefined,
      date: nowIso,
      items,
      totalReturnAmount,
      reason: retReason.trim() || 'Supplier return',
      settlementMode: retSettlementMode,
      notes: retNotes.trim() || undefined,
      recordedBy: currentUser.name,
      storeId: activeStoreId,
      updatedAt: nowIso,
    };

    if (onProcessPurchaseReturn) {
      onProcessPurchaseReturn(record);
    } else {
      // Fallback local deduction if handler not passed
      setProducts((prev) =>
        prev.map((prod) => {
          const matched = items.filter((it) => it.productId === prod.id);
          if (matched.length === 0) return prod;
          const totalOut = matched.reduce((s, m) => s + m.quantityReturned, 0);
          const nextStock = Math.max(0, (prod.stockQuantity || 0) - totalOut);
          return { ...prod, stockQuantity: nextStock, stock: nextStock, updatedAt: nowIso };
        })
      );
    }

    setShowCreateReturnModal(false);
    setSubTab('purchase_returns');
    setStatusFeedback(`Debit Note ${debitNoteNumber} issued (${formatMoney(totalReturnAmount)}) — stock deducted.`);
  };

  const duplicateQuickSupplierMatch = useMemo(() => {
    if (!showQuickSupplierModal) return null;
    if (!quickSupName.trim() && !quickSupPhone.trim()) return null;
    return findDuplicateSupplier({ name: quickSupName, phone: quickSupPhone }, suppliers);
  }, [showQuickSupplierModal, quickSupName, quickSupPhone, suppliers]);

  // Add Supplier on the fly
  const handleSaveQuickSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSupName.trim() || !quickSupPhone.trim()) {
      return;
    }
    if (duplicateQuickSupplierMatch) {
      return;
    }

    const newSup: Supplier = {
      id: `sup-${Date.now()}`,
      name: quickSupName.trim(),
      contactPerson: quickSupContact.trim() || 'Manager',
      phone: quickSupPhone.trim(),
      email: quickSupEmail.trim() || 'info@supplier.co.ke',
      address: quickSupAddress.trim() || 'Nairobi, Kenya',
      totalSuppliedValue: 0,
      currentBalanceDue: 0,
      paymentTerms: 'Net 30 Days',
      createdAt: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString(),
    };

    if (onSaveSupplier) {
      onSaveSupplier(newSup);
    } else {
      setSuppliers((prev) => [newSup, ...prev]);
    }
    setNewPoSupplierId(newSup.id);
    setShowQuickSupplierModal(false);
    setQuickSupName('');
    setQuickSupContact('');
    setQuickSupPhone('');
    setQuickSupEmail('');
    setQuickSupAddress('');
  };

  const handleExportPurchasingPdf = () =>
    runLockedAction('pdf', () => {
      const doc = new jsPDF();
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 210, 26, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      const titleMap: Record<PurchasingSubTab, string> = {
        pos_list: 'PURCHASE ORDERS',
        purchase_bills: 'PURCHASE BILLS & SUPPLIER INVOICES',
        payment_out: 'PAYMENT - OUT (SUPPLIER SETTLEMENTS)',
        purchase_returns: 'PURCHASE RETURNS (DEBIT NOTES)',
        suppliers: 'SUPPLIER DIRECTORY',
      };
      doc.text(titleMap[subTab], 14, 12);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(203, 213, 225);
      doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 20);

      if (subTab === 'pos_list') {
        autoTable(doc, {
          startY: 32,
          head: [['PO #', 'Supplier', 'Order Date', 'Expected', 'Items', 'Status', 'Total Cost']],
          body: filteredPOs.map((po) => [
            po.poNumber,
            po.supplierName,
            po.orderDate,
            po.expectedDeliveryDate || '-',
            String(po.items.length),
            po.status,
            formatMoney(po.totalCost, { showDecimals: true }),
          ]),
          theme: 'striped',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
          styles: { fontSize: 8, cellPadding: 2.5 },
        });
        doc.save(`Purchase_Orders_${new Date().toISOString().slice(0, 10)}.pdf`);
      } else if (subTab === 'purchase_bills') {
        autoTable(doc, {
          startY: 32,
          head: [['Bill #', 'Supplier', 'Date', 'Payment Status', 'Paid', 'Balance', 'Total']],
          body: filteredBills.map((b) => [
            b.billNumber || b.poNumber,
            b.supplierName,
            b.orderDate,
            b.paymentStatus || 'Paid',
            formatMoney(b.amountPaid ?? b.totalCost),
            formatMoney(b.balanceDue ?? 0),
            formatMoney(b.totalCost),
          ]),
          theme: 'striped',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
          styles: { fontSize: 8 },
        });
        doc.save(`Purchase_Bills_${new Date().toISOString().slice(0, 10)}.pdf`);
      } else if (subTab === 'payment_out') {
        autoTable(doc, {
          startY: 32,
          head: [['Date', 'Supplier / Payee', 'Ref #', 'Method', 'Amount']],
          body: filteredPayOuts.map((c) => [
            c.date.slice(0, 10),
            c.sourceDestination,
            c.referenceNo,
            c.paymentMethod.toUpperCase(),
            formatMoney(c.amount),
          ]),
          theme: 'striped',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
          styles: { fontSize: 8 },
        });
        doc.save(`Payment_Out_Ledger_${new Date().toISOString().slice(0, 10)}.pdf`);
      } else if (subTab === 'purchase_returns') {
        autoTable(doc, {
          startY: 32,
          head: [['Debit Note #', 'Supplier', 'Date', 'Reason', 'Settlement', 'Total Return']],
          body: filteredReturns.map((r) => [
            r.debitNoteNumber,
            r.supplierName,
            r.date.slice(0, 10),
            r.reason,
            r.settlementMode.replace('_', ' '),
            formatMoney(r.totalReturnAmount),
          ]),
          theme: 'striped',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
          styles: { fontSize: 8 },
        });
        doc.save(`Purchase_Returns_DebitNotes_${new Date().toISOString().slice(0, 10)}.pdf`);
      } else {
        autoTable(doc, {
          startY: 32,
          head: [['Supplier', 'Contact Person', 'Phone', 'Email', 'Terms', 'Balance Due']],
          body: filteredSuppliers.map((s) => [
            s.name,
            s.contactPerson || '-',
            s.phone || '-',
            s.email || '-',
            s.paymentTerms || 'Net 30',
            formatMoney(s.currentBalanceDue || 0, { showDecimals: true }),
          ]),
          theme: 'striped',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
          styles: { fontSize: 8, cellPadding: 2.5 },
        });
        doc.save(`Suppliers_Directory_${new Date().toISOString().slice(0, 10)}.pdf`);
      }
    });

  const handleExportPurchasingCsv = () =>
    runLockedAction('excel', () => {
      if (subTab === 'pos_list') {
        const headers = ['PO Number', 'Supplier', 'Order Date', 'Expected Delivery', 'Status', 'Items Count', 'Total Cost'];
        const rows = filteredPOs.map((po) => [
          po.poNumber,
          po.supplierName,
          po.orderDate,
          po.expectedDeliveryDate || '',
          po.status,
          po.items.length,
          Number(po.totalCost || 0).toFixed(2),
        ]);
        const csv = [headers, ...rows]
          .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
          .join('\n');
        downloadBlobFile(csv, `Purchase_Orders_${new Date().toISOString().slice(0, 10)}.csv`);
      } else if (subTab === 'purchase_bills') {
        const headers = ['Bill Number', 'Supplier', 'Date', 'Payment Status', 'Paid', 'Balance Due', 'Total Cost'];
        const rows = filteredBills.map((b) => [
          b.billNumber || b.poNumber,
          b.supplierName,
          b.orderDate,
          b.paymentStatus || 'Paid',
          Number(b.amountPaid ?? b.totalCost).toFixed(2),
          Number(b.balanceDue ?? 0).toFixed(2),
          Number(b.totalCost || 0).toFixed(2),
        ]);
        const csv = [headers, ...rows]
          .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
          .join('\n');
        downloadBlobFile(csv, `Purchase_Bills_${new Date().toISOString().slice(0, 10)}.csv`);
      } else if (subTab === 'payment_out') {
        const headers = ['Date', 'Supplier', 'Reference', 'Method', 'Amount', 'Notes'];
        const rows = filteredPayOuts.map((c) => [
          c.date.slice(0, 10),
          c.sourceDestination,
          c.referenceNo,
          c.paymentMethod,
          Number(c.amount || 0).toFixed(2),
          c.description,
        ]);
        const csv = [headers, ...rows]
          .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
          .join('\n');
        downloadBlobFile(csv, `Payment_Out_${new Date().toISOString().slice(0, 10)}.csv`);
      } else if (subTab === 'purchase_returns') {
        const headers = ['Debit Note #', 'Supplier', 'Date', 'Linked PO/Bill', 'Reason', 'Settlement', 'Amount'];
        const rows = filteredReturns.map((r) => [
          r.debitNoteNumber,
          r.supplierName,
          r.date.slice(0, 10),
          r.linkedPoNumber || '',
          r.reason,
          r.settlementMode,
          Number(r.totalReturnAmount || 0).toFixed(2),
        ]);
        const csv = [headers, ...rows]
          .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
          .join('\n');
        downloadBlobFile(csv, `Purchase_Returns_${new Date().toISOString().slice(0, 10)}.csv`);
      } else {
        const headers = ['Name', 'Contact Person', 'Phone', 'Email', 'Address', 'Terms', 'Balance Due'];
        const rows = filteredSuppliers.map((s) => [
          s.name,
          s.contactPerson || '',
          s.phone || '',
          s.email || '',
          s.address || '',
          s.paymentTerms || '',
          Number(s.currentBalanceDue || 0).toFixed(2),
        ]);
        const csv = [headers, ...rows]
          .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
          .join('\n');
        downloadBlobFile(csv, `Suppliers_${new Date().toISOString().slice(0, 10)}.csv`);
      }
    });

  const handleSharePurchasing = () =>
    runLockedAction('share', async () => {
      const text =
        subTab === 'purchase_bills'
          ? `*Purchase Bills Summary*\nBills Recorded: ${filteredBills.length}\nTotal Billed Value: ${formatMoney(filteredBills.reduce((s, b) => s + b.totalCost, 0))}`
          : subTab === 'purchase_returns'
          ? `*Purchase Returns (Debit Notes)*\nDebit Notes: ${filteredReturns.length}\nTotal Return Credit: ${formatMoney(totalReturnValue)}`
          : subTab === 'payment_out'
          ? `*Payment - Out Ledger*\nPayments Recorded: ${filteredPayOuts.length}\nTotal Paid Out: ${formatMoney(filteredPayOuts.reduce((s, p) => s + p.amount, 0))}`
          : subTab === 'pos_list'
          ? `*Purchase Orders & Stock-Ins*\nOrders Shown: ${filteredPOs.length}\nPending POs: ${totalPendingCount} (${formatMoney(totalActivePOs)})\nReceived Stock Value: ${formatMoney(totalReceivedValue)}`
          : `*Supplier Directory Summary*\nActive Suppliers: ${suppliers.length}\nTotal Balance Due: ${formatMoney(totalPayablesDue)}`;
      await triggerNativeOrWhatsAppShare({ title: 'Purchasing & Suppliers Summary', text });
    });

  return (
    <div className="space-y-6 pb-24">
      {/* Inline Status Feedback Banner */}
      {(statusFeedback || formBannerError) && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-medium ${
            formBannerError
              ? 'bg-rose-950/70 border-rose-500/40 text-rose-200'
              : 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {formBannerError ? (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{formBannerError || statusFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setFormBannerError(null);
              setStatusFeedback(null);
            }}
            className="text-slate-400 hover:text-white px-2 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header & Actions Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-1">
            <Truck className="w-4 h-4" />
            <span>Stock-Ins &amp; Orders</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Stock-Ins, Purchase Orders, Payment-Out &amp; Debit Notes
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Record direct purchases (+ Add Stock-Ins), order from suppliers (+ Order From Supplier), issue debit notes, and settle payables.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isShopOwner && (
            <HeaderDownloadButton
              onClick={() => setDownloadModalTarget('list')}
              isBusy={isExportBusy}
            />
          )}
          <button
            type="button"
            onClick={() => openCreateModal('bill')}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl shadow transition-all text-xs cursor-pointer"
          >
            <Receipt className="w-4 h-4" />
            <span>+ Add Stock-Ins</span>
          </button>
          <button
            type="button"
            disabled={!canRecordSupplierPayments}
            title={!canRecordSupplierPayments ? 'Requires Record Payment - Out permission' : 'Record supplier payment'}
            onClick={() => openPaymentOutModal({ supplierId: suppliers[0]?.id || '' })}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 font-semibold rounded-xl shadow transition-all text-xs ${
              canRecordSupplierPayments
                ? 'bg-amber-600 hover:bg-amber-500 text-white cursor-pointer'
                : 'bg-slate-800/80 text-slate-400 border border-slate-700 cursor-not-allowed opacity-75'
            }`}
          >
            {canRecordSupplierPayments ? (
              <CreditCard className="w-4 h-4" />
            ) : (
              <Lock className="w-4 h-4 text-amber-400" />
            )}
            <span>{canRecordSupplierPayments ? 'Payment - Out' : 'Payment Locked'}</span>
          </button>
          <button
            type="button"
            onClick={openCreateReturnModal}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-rose-600/90 hover:bg-rose-500 text-white font-semibold rounded-xl shadow transition-all text-xs cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Debit Note</span>
          </button>
          <button
            type="button"
            disabled={!canCreatePurchaseOrders}
            title={!canCreatePurchaseOrders ? 'Requires Create Purchase Orders permission' : 'Order from supplier'}
            onClick={() => openCreateModal('po')}
            className={`flex items-center gap-1.5 px-4 py-2.5 font-semibold rounded-xl shadow-lg transition-all text-xs ${
              canCreatePurchaseOrders
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                : 'bg-slate-800/80 text-slate-400 border border-slate-700 cursor-not-allowed opacity-75'
            }`}
          >
            {canCreatePurchaseOrders ? (
              <Plus className="w-4 h-4" />
            ) : (
              <Lock className="w-4 h-4 text-amber-400" />
            )}
            <span>{canCreatePurchaseOrders ? 'Order From Supplier' : 'PO Locked'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Clickable KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            setSubTab('pos_list');
            setStatusFilter('Pending');
            setShowPayablesDueOnly(false);
            scrollContentIntoView();
          }}
          className={`text-left rounded-2xl p-5 shadow-lg border transition-all duration-150 active:scale-[0.99] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 flex flex-col justify-between ${
            subTab === 'pos_list' && statusFilter === 'Pending'
              ? 'bg-slate-800 border-amber-500/70'
              : 'bg-slate-900/90 border-slate-800 hover:border-slate-700 hover:bg-slate-800/80'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">Pending Orders</span>
              <span className="p-2 bg-amber-500/10 text-amber-400 rounded-xl shrink-0">
                <Clock className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-bold text-white mt-3 tabular-nums">
              {totalPendingCount} POs
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
            <span className="text-xs text-slate-400 font-mono tabular-nums truncate">
              Value: {formatMoney(totalActivePOs)}
            </span>
            <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-400 shrink-0 whitespace-nowrap">
              View <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {canViewSupplierBalances ? (
          <button
            type="button"
            onClick={() => {
              setSubTab('purchase_bills');
              setStatusFilter('all');
              setShowPayablesDueOnly(false);
              scrollContentIntoView();
            }}
            className={`text-left rounded-2xl p-5 shadow-lg border transition-all duration-150 active:scale-[0.99] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 flex flex-col justify-between ${
              subTab === 'purchase_bills'
                ? 'bg-slate-800 border-emerald-500/70'
                : 'bg-slate-900/90 border-slate-800 hover:border-slate-700 hover:bg-slate-800/80'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">Received Stock &amp; Bills</span>
                <span className="p-2 bg-emerald-500/10 text-emerald-400 rounded-xl shrink-0">
                  <CheckCircle className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-bold text-white mt-3 tabular-nums">
                {formatMoney(totalReceivedValue)}
              </div>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
              <span className="text-xs text-emerald-400 truncate tabular-nums">
                {purchaseBills.length} direct stock-in(s)
              </span>
              <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-emerald-400 shrink-0 whitespace-nowrap">
                View <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>
        ) : (
          <div className="text-left rounded-2xl p-5 shadow-lg border border-slate-800 bg-slate-900/60 flex flex-col justify-between opacity-85">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">Received Stock &amp; Bills</span>
                <span className="p-2 bg-amber-500/10 text-amber-400 rounded-xl shrink-0">
                  <Lock className="w-4 h-4" />
                </span>
              </div>
              <div className="text-lg font-bold text-slate-300 mt-3 flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-amber-400" />
                <span>Owner PIN Locked</span>
              </div>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-800/80 text-xs text-slate-500">
              Requires Supplier Payables &amp; Balances
            </div>
          </div>
        )}

        {canViewSupplierBalances ? (
          <button
            type="button"
            onClick={() => {
              setSubTab('suppliers');
              setShowPayablesDueOnly(true);
              scrollContentIntoView();
            }}
            className={`text-left rounded-2xl p-5 shadow-lg border transition-all duration-150 active:scale-[0.99] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 flex flex-col justify-between ${
              subTab === 'suppliers' && showPayablesDueOnly
                ? 'bg-slate-800 border-blue-500/70'
                : 'bg-slate-900/90 border-slate-800 hover:border-slate-700 hover:bg-slate-800/80'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">Supplier Payables Due</span>
                <span className="p-2 bg-blue-500/10 text-blue-400 rounded-xl shrink-0">
                  <Wallet className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-bold text-white mt-3 tabular-nums">
                {formatMoney(totalPayablesDue)}
              </div>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-400 truncate tabular-nums">
                {suppliersWithPayablesCount} unpaid supplier(s)
              </span>
              <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-blue-400 shrink-0 whitespace-nowrap">
                View <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>
        ) : (
          <div className="text-left rounded-2xl p-5 shadow-lg border border-slate-800 bg-slate-900/60 flex flex-col justify-between opacity-85">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">Supplier Payables Due</span>
                <span className="p-2 bg-amber-500/10 text-amber-400 rounded-xl shrink-0">
                  <Lock className="w-4 h-4" />
                </span>
              </div>
              <div className="text-lg font-bold text-slate-300 mt-3 flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-amber-400" />
                <span>Owner PIN Locked</span>
              </div>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-800/80 text-xs text-slate-500">
              Requires Supplier Payables &amp; Balances
            </div>
          </div>
        )}

        {canViewSupplierBalances ? (
          <button
            type="button"
            onClick={() => {
              setSubTab('purchase_returns');
              setShowPayablesDueOnly(false);
              scrollContentIntoView();
            }}
            className={`text-left rounded-2xl p-5 shadow-lg border transition-all duration-150 active:scale-[0.99] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 flex flex-col justify-between ${
              subTab === 'purchase_returns'
                ? 'bg-slate-800 border-rose-500/70'
                : 'bg-slate-900/90 border-slate-800 hover:border-slate-700 hover:bg-slate-800/80'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">Debit Note Returns</span>
                <span className="p-2 bg-rose-500/10 text-rose-400 rounded-xl shrink-0">
                  <RotateCcw className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-bold text-white mt-3 tabular-nums">
                {formatMoney(totalReturnValue)}
              </div>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
              <span className="text-xs text-rose-300 truncate tabular-nums">
                {purchaseReturns.length} return(s) logged
              </span>
              <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-rose-400 shrink-0 whitespace-nowrap">
                View <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>
        ) : (
          <div className="text-left rounded-2xl p-5 shadow-lg border border-slate-800 bg-slate-900/60 flex flex-col justify-between opacity-85">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">Debit Note Returns</span>
                <span className="p-2 bg-amber-500/10 text-amber-400 rounded-xl shrink-0">
                  <Lock className="w-4 h-4" />
                </span>
              </div>
              <div className="text-lg font-bold text-slate-300 mt-3 flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-amber-400" />
                <span>Owner PIN Locked</span>
              </div>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-800/80 text-xs text-slate-500">
              Requires Supplier Payables &amp; Balances
            </div>
          </div>
        )}
      </div>

      {/* Sub-Tab Navigation & Filter Controls */}
      <div
        ref={contentSectionRef}
        className="scroll-mt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-900/80 border border-slate-800 rounded-xl p-3"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'pos_list' as const, label: `Purchase Orders (${regularPOs.length})` },
            { id: 'purchase_bills' as const, label: `Stock-Ins / Bills (${purchaseBills.length})` },
            { id: 'payment_out' as const, label: `Payment - Out (${supplierPayOuts.length})` },
            { id: 'purchase_returns' as const, label: `Purchase Return / Debit Note (${purchaseReturns.length})` },
            { id: 'suppliers' as const, label: isSuppliersWaitingForSync ? 'Suppliers (—)' : `Suppliers (${suppliers.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSubTab(t.id);
                setShowPayablesDueOnly(false);
                if (t.id === 'pos_list' || t.id === 'purchase_bills') {
                  setStatusFilter('all');
                }
              }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                subTab === t.id
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search ref #, supplier, reason..."
              className="pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 w-56 sm:w-64"
            />
          </div>

          {(subTab === 'pos_list' || subTab === 'purchase_bills') && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="all">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Received">Received</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          )}

          {subTab === 'suppliers' && (
            <div className="inline-flex items-center bg-slate-950 border border-slate-800 rounded-lg p-1 gap-1">
              <button
                type="button"
                onClick={() => setShowPayablesDueOnly(false)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  !showPayablesDueOnly
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {isSuppliersWaitingForSync ? 'All (—)' : `All (${suppliers.length})`}
              </button>
              <button
                type="button"
                onClick={() => setShowPayablesDueOnly(true)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  showPayablesDueOnly
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Payables Due ({suppliersWithPayablesCount})
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {subTab === 'pos_list' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
          {filteredPOs.length === 0 ? (
            <div className="p-10 sm:p-12 text-center space-y-3">
              <Package className="w-12 h-12 text-slate-600 mx-auto" />
              <h3 className="text-lg font-medium text-white">
                {statusFilter === 'Pending' ? 'No Pending Purchase Orders' : 'No Purchase Orders Found'}
              </h3>
              <p className="text-sm text-slate-400">
                {statusFilter === 'Pending'
                  ? 'All purchase orders have been received or cancelled. Place a new order or view all orders.'
                  : 'Place an order from a supplier to start tracking restock inflows.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {statusFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    Show All Statuses
                  </button>
                )}
                <button
                  type="button"
                  disabled={!canCreatePurchaseOrders}
                  title={!canCreatePurchaseOrders ? 'Requires Create Purchase Orders permission' : 'Order from supplier'}
                  onClick={() => openCreateModal('po')}
                  className={`px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 ${
                    canCreatePurchaseOrders
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                      : 'bg-slate-800/80 text-slate-400 border border-slate-700 cursor-not-allowed opacity-75'
                  }`}
                >
                  {canCreatePurchaseOrders ? '+ Order From Supplier' : (
                    <>
                      <Lock className="w-3.5 h-3.5 text-amber-400" />
                      <span>PO Locked</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Mobile Purchase Orders Card List */}
              <div className="md:hidden divide-y divide-slate-800">
                {filteredPOs.map((po) => {
                  const isReceived = po.status === 'Received';
                  const isCancelled = po.status === 'Cancelled';
                  const poPaidStatus = po.paymentStatus || 'Unpaid';
                  const poBal = po.balanceDue ?? (poPaidStatus === 'Paid' ? 0 : po.totalCost);
                  return (
                    <div key={`mob-po-${po.id}`} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-sm text-white">{po.poNumber}</span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                isReceived
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                  : isCancelled
                                  ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                              }`}
                            >
                              {po.status}
                            </span>
                          </div>
                          <p className="text-sm font-medium text-slate-200 truncate mt-0.5">{po.supplierName}</p>
                          <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                            Ordered: {po.orderDate} · Due: {po.expectedDeliveryDate || '—'} · {po.items.length} item(s)
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold text-white tabular-nums">{formatMoney(po.totalCost)}</div>
                          <span className="text-[11px] text-slate-400">
                            {poPaidStatus === 'Paid' ? 'Paid Directly' : poPaidStatus === 'Partial' ? 'Partial' : 'Credit / Unpaid'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!isReceived && !isCancelled && (
                          <button
                            type="button"
                            onClick={() => handleMarkAsReceived(po)}
                            className="flex-1 min-h-[40px] px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Receive Stock</span>
                          </button>
                        )}
                        {canViewSupplierBills && (
                          <button
                            type="button"
                            onClick={() => setSelectedPoDetails(po)}
                            className="min-h-[40px] px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                          >
                            View Items
                          </button>
                        )}
                        {!isReceived && !isCancelled && (
                          <button
                            type="button"
                            onClick={() => handleCancelPO(po)}
                            className="min-h-[40px] px-3 py-2 bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-700/50 rounded-xl text-xs font-semibold cursor-pointer"
                          >
                            Cancel PO
                          </button>
                        )}
                        {isReceived && poBal > 0 && poPaidStatus !== 'Paid' && po.supplierId !== 'walk-in-cash-supplier' && canRecordSupplierPayments && (
                          <button
                            type="button"
                            onClick={() =>
                              openPaymentOutModal({
                                supplierId: po.supplierId,
                                billId: po.id,
                                amount: String(poBal),
                                ref: po.poNumber,
                              })
                            }
                            className="min-h-[40px] px-3 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
                          >
                            Payment - Out
                          </button>
                        )}
                        {canDeleteSupplierBills && (
                          <button
                            type="button"
                            onClick={() => handleDeletePO(po)}
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-400 hover:text-rose-400 bg-slate-800 rounded-xl cursor-pointer"
                            title="Delete PO"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Purchase Orders Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400 text-xs uppercase tracking-wider">
                      <th className="py-3 px-4">PO Number</th>
                      <th className="py-3 px-4">Supplier Name</th>
                      <th className="py-3 px-4">Order Date</th>
                      <th className="py-3 px-4">Expected Delivery</th>
                      <th className="py-3 px-4">Total Cost</th>
                      <th className="py-3 px-4">Payment</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-sm">
                    {filteredPOs.map((po) => {
                      const isReceived = po.status === 'Received';
                      const isCancelled = po.status === 'Cancelled';
                      const poPaidStatus = po.paymentStatus || 'Unpaid';
                      const poBal = po.balanceDue ?? (poPaidStatus === 'Paid' ? 0 : po.totalCost);
                      return (
                        <tr key={po.id} className="hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 px-4 font-mono font-medium text-white">{po.poNumber}</td>
                          <td className="py-3 px-4 text-slate-200 font-medium">{po.supplierName}</td>
                          <td className="py-3 px-4 text-slate-400 tabular-nums">{po.orderDate}</td>
                          <td className="py-3 px-4 text-slate-400 tabular-nums">{po.expectedDeliveryDate}</td>
                          <td className="py-3 px-4 font-semibold text-white tabular-nums">
                            {formatMoney(po.totalCost)}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                poPaidStatus === 'Paid'
                                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  : poPaidStatus === 'Partial'
                                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                  : 'bg-slate-800 text-slate-300 border border-slate-700'
                              }`}
                            >
                              {poPaidStatus === 'Paid' ? 'Paid Directly' : poPaidStatus === 'Partial' ? 'Partial' : 'Credit / Unpaid'}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
                                isReceived
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                  : isCancelled
                                  ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                              }`}
                            >
                              {isReceived && <CheckCircle className="w-3 h-3" />}
                              {isCancelled && <XCircle className="w-3 h-3" />}
                              {!isReceived && !isCancelled && <Clock className="w-3 h-3" />}
                              <span>{po.status}</span>
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {canViewSupplierBills && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedPoDetails(po)}
                                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  View Items
                                </button>
                              )}
                              {!isReceived && !isCancelled && (
                                <button
                                  type="button"
                                  onClick={() => handleMarkAsReceived(po)}
                                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <CheckCircle className="w-3 h-3" />
                                  <span>Receive Stock</span>
                                </button>
                              )}
                              {!isReceived && !isCancelled && (
                                <button
                                  type="button"
                                  onClick={() => handleCancelPO(po)}
                                  className="px-2.5 py-1.5 bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-700/50 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  Cancel PO
                                </button>
                              )}
                              {isReceived && poBal > 0 && poPaidStatus !== 'Paid' && po.supplierId !== 'walk-in-cash-supplier' && canRecordSupplierPayments && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openPaymentOutModal({
                                      supplierId: po.supplierId,
                                      billId: po.id,
                                      amount: String(poBal),
                                      ref: po.poNumber,
                                    })
                                  }
                                  className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Pay Out
                                </button>
                              )}
                              {canDeleteSupplierBills && (
                                <button
                                  type="button"
                                  onClick={() => handleDeletePO(po)}
                                  className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                                  title="Delete PO"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {subTab === 'purchase_bills' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
          {!canViewSupplierBills ? (
            <div className="p-12 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto">
                <Lock className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-white">Supplier Bills Locked</h3>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Ask the store owner to unlock with Owner PIN or enable <span className="font-semibold text-slate-200">View Supplier Bills &amp; Items</span> under Staff &amp; Attendance.
              </p>
            </div>
          ) : filteredBills.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <h3 className="text-lg font-medium text-white">No Direct Stock-Ins / Bills Recorded</h3>
              <p className="text-sm text-slate-400 mt-1">
                Record direct cash, M-Pesa, bank, or credit supplier purchases to receive stock immediately.
              </p>
              <button
                type="button"
                onClick={() => openCreateModal('bill')}
                className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                + Add Stock-Ins
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Stock-Ins / Bills Card List */}
              <div className="md:hidden divide-y divide-slate-800">
                {filteredBills.map((bill) => {
                  const bal = bill.balanceDue ?? 0;
                  const pStatus = bill.paymentStatus || (bal > 0 ? 'Unpaid' : 'Paid');
                  return (
                    <div key={`mob-bill-${bill.id}`} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-sm text-blue-300">
                            {bill.billNumber || bill.poNumber}
                          </span>
                          <p className="text-sm font-medium text-white truncate">{bill.supplierName}</p>
                          <p className="text-[11px] text-slate-400 font-mono">
                            {bill.orderDate} · {pStatus === 'Paid' ? 'Paid Directly' : pStatus}
                            {bill.paymentMethod ? ` (${bill.paymentMethod.toUpperCase()})` : ''}
                            {bill.signatureDataUrl ? ' · Signed' : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0 font-mono tabular-nums">
                          {canViewSupplierBalances ? (
                            <>
                              <div className="text-sm font-bold text-white">{formatMoney(bill.totalCost)}</div>
                              {bal > 0 && (
                                <div className="text-[11px] text-amber-400 font-semibold">Due {formatMoney(bal)}</div>
                              )}
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-sans text-amber-400 font-semibold">
                              <Lock className="w-3 h-3" /> Locked
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedPoDetails(bill)}
                          className="min-h-[38px] px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                        >
                          View Items
                        </button>
                        {bal > 0 && canRecordSupplierPayments && (
                          <button
                            type="button"
                            onClick={() =>
                              openPaymentOutModal({
                                supplierId: bill.supplierId,
                                billId: bill.id,
                                amount: String(bal),
                                ref: bill.billNumber || bill.poNumber,
                              })
                            }
                            className="min-h-[38px] px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
                          >
                            Payment - Out
                          </button>
                        )}
                        {canDeleteSupplierBills && (
                          <button
                            type="button"
                            onClick={() => handleDeletePO(bill)}
                            className="ml-auto min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-slate-400 hover:text-rose-400 bg-slate-800 rounded-xl cursor-pointer"
                            title="Delete Bill"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400 text-xs uppercase tracking-wider">
                      <th className="py-3 px-4">Bill #</th>
                      <th className="py-3 px-4">Supplier</th>
                      <th className="py-3 px-4">Bill Date</th>
                      <th className="py-3 px-4 text-right">Bill Total</th>
                      <th className="py-3 px-4 text-right">Paid</th>
                      <th className="py-3 px-4 text-right">Balance Due</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-sm">
                    {filteredBills.map((bill) => {
                      const bal = bill.balanceDue ?? 0;
                      const pStatus = bill.paymentStatus || (bal > 0 ? 'Unpaid' : 'Paid');
                      return (
                        <tr key={bill.id} className="hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 px-4 font-mono font-semibold text-blue-300">
                            <div className="flex items-center gap-1.5">
                              <span>{bill.billNumber || bill.poNumber}</span>
                              {bill.signatureDataUrl && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[10px] text-emerald-400 font-sans font-semibold"
                                  title={bill.signerName ? `Signed by ${bill.signerName}` : 'Signed delivery receipt'}
                                >
                                  <PenTool className="w-3 h-3" />
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-white font-medium">{bill.supplierName}</td>
                          <td className="py-3 px-4 text-slate-400 tabular-nums">{bill.orderDate}</td>
                          <td className="py-3 px-4 text-right font-semibold text-white tabular-nums">
                            {canViewSupplierBalances ? formatMoney(bill.totalCost) : <span className="text-amber-400 text-xs inline-flex items-center gap-1"><Lock className="w-3 h-3" /> Locked</span>}
                          </td>
                          <td className="py-3 px-4 text-right text-emerald-400 tabular-nums">
                            {canViewSupplierBalances ? formatMoney(bill.amountPaid ?? bill.totalCost) : '—'}
                          </td>
                          <td className="py-3 px-4 text-right text-amber-400 font-semibold tabular-nums">
                            {canViewSupplierBalances ? formatMoney(bal) : '—'}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                pStatus === 'Paid'
                                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  : pStatus === 'Partial'
                                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                  : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                              }`}
                            >
                              {pStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedPoDetails(bill)}
                                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs cursor-pointer"
                              >
                                View
                              </button>
                              {bal > 0 && canRecordSupplierPayments && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openPaymentOutModal({
                                      supplierId: bill.supplierId,
                                      billId: bill.id,
                                      amount: String(bal),
                                      ref: bill.billNumber || bill.poNumber,
                                    })
                                  }
                                  className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
                                >
                                  Pay Out
                                </button>
                              )}
                              {canDeleteSupplierBills && (
                                <button
                                  type="button"
                                  onClick={() => handleDeletePO(bill)}
                                  className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg cursor-pointer"
                                  title="Delete Bill"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {subTab === 'payment_out' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
          {filteredPayOuts.length === 0 ? (
            <div className="p-12 text-center">
              <CreditCard className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <h3 className="text-lg font-medium text-white">No Supplier Payments Recorded Yet</h3>
              <p className="text-sm text-slate-400 mt-1">
                Log cash, M-Pesa, or bank payouts to suppliers to automatically reduce accounts payable.
              </p>
              <button
                type="button"
                disabled={!canRecordSupplierPayments}
                title={!canRecordSupplierPayments ? 'Requires Record Payment - Out permission' : 'Record supplier payment'}
                onClick={() => openPaymentOutModal({ supplierId: suppliers[0]?.id || '' })}
                className={`mt-4 px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 ${
                  canRecordSupplierPayments
                    ? 'bg-amber-600 hover:bg-amber-500 text-white cursor-pointer'
                    : 'bg-slate-800/80 text-slate-400 border border-slate-700 cursor-not-allowed opacity-75'
                }`}
              >
                {canRecordSupplierPayments ? '+ Record Payment - Out' : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-amber-400" />
                    <span>Payment - Out Locked</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400 text-xs uppercase tracking-wider">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Supplier / Payee</th>
                    <th className="py-3 px-4">Reference #</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4 text-right">Amount Paid Out</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-sm">
                  {filteredPayOuts.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-800/40">
                      <td className="py-3 px-4 text-slate-400 tabular-nums">{c.date.slice(0, 10)}</td>
                      <td className="py-3 px-4 font-semibold text-white">{c.sourceDestination}</td>
                      <td className="py-3 px-4 font-mono text-xs text-amber-300">{c.referenceNo}</td>
                      <td className="py-3 px-4 text-xs uppercase text-slate-300">{c.paymentMethod}</td>
                      <td className="py-3 px-4 text-xs text-slate-400">{c.description}</td>
                      <td className="py-3 px-4 text-right font-bold text-rose-400 tabular-nums">
                        {formatMoney(c.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'purchase_returns' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
          {filteredReturns.length === 0 ? (
            <div className="p-12 text-center">
              <RotateCcw className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <h3 className="text-lg font-medium text-white">No Purchase Returns (Debit Notes)</h3>
              <p className="text-sm text-slate-400 mt-1">
                Issue a Debit Note when returning damaged, expired, or excess stock back to a supplier.
              </p>
              <button
                type="button"
                onClick={openCreateReturnModal}
                className="mt-4 px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                + Issue Debit Note
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Debit Notes Card List */}
              <div className="md:hidden divide-y divide-slate-800">
                {filteredReturns.map((ret) => (
                  <div key={`mob-ret-${ret.id}`} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-sm text-rose-300">{ret.debitNoteNumber}</span>
                        <p className="text-sm font-medium text-white truncate">{ret.supplierName}</p>
                        <p className="text-[11px] text-slate-400 font-mono">
                          {ret.date.slice(0, 10)} · {ret.reason}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold text-white tabular-nums">
                          {formatMoney(ret.totalReturnAmount)}
                        </div>
                        <span className="text-[11px] text-slate-400 capitalize">
                          {ret.settlementMode.replace('_', ' ')}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedReturnDetails(ret)}
                        className="min-h-[38px] px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                      >
                        View
                      </button>
                      {onDeletePurchaseReturn && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDialog({
                              title: `Delete Debit Note ${ret.debitNoteNumber}?`,
                              message: 'Removes this return note from store history.',
                              confirmLabel: 'Delete Note',
                              variant: 'rose',
                              onConfirm: () => {
                                onDeletePurchaseReturn(ret.id);
                                setConfirmDialog(null);
                              },
                            })
                          }
                          className="ml-auto min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-slate-400 hover:text-rose-400 bg-slate-800 rounded-xl cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400 text-xs uppercase tracking-wider">
                      <th className="py-3 px-4">Debit Note #</th>
                      <th className="py-3 px-4">Supplier</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Reason</th>
                      <th className="py-3 px-4">Settlement</th>
                      <th className="py-3 px-4 text-right">Return Value</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-sm">
                    {filteredReturns.map((ret) => (
                      <tr key={ret.id} className="hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-mono font-semibold text-rose-300">
                          {ret.debitNoteNumber}
                        </td>
                        <td className="py-3 px-4 font-medium text-white">{ret.supplierName}</td>
                        <td className="py-3 px-4 text-slate-400 tabular-nums">{ret.date.slice(0, 10)}</td>
                        <td className="py-3 px-4 text-slate-300 text-xs">{ret.reason}</td>
                        <td className="py-3 px-4">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-200 border border-slate-700 capitalize">
                            {ret.settlementMode.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-white tabular-nums">
                          {formatMoney(ret.totalReturnAmount)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedReturnDetails(ret)}
                              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs cursor-pointer"
                            >
                              View
                            </button>
                            {onDeletePurchaseReturn && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDialog({
                                    title: `Delete Debit Note ${ret.debitNoteNumber}?`,
                                    message: 'Removes this return note from store history.',
                                    confirmLabel: 'Delete Note',
                                    variant: 'rose',
                                    onConfirm: () => {
                                      onDeletePurchaseReturn(ret.id);
                                      setConfirmDialog(null);
                                    },
                                  })
                                }
                                className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {subTab === 'suppliers' && (
        filteredSuppliers.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 sm:p-12 text-center space-y-3 shadow-xl">
            <Wallet className="w-12 h-12 text-slate-600 mx-auto" />
            <h3 className="text-lg font-medium text-white">
              {isHydratingSuppliers && suppliers.length === 0
                ? 'Loading cached suppliers...'
                : isSuppliersWaitingForSync
                ? 'Contacts waiting for cloud sync (data is safe in cloud)'
                : showPayablesDueOnly
                ? 'No Supplier Payables Due'
                : 'No Suppliers Found'}
            </h3>
            <p className="text-sm text-slate-400">
              {isHydratingSuppliers && suppliers.length === 0
                ? 'Checking local IndexedDB cache first.'
                : isSuppliersWaitingForSync
                ? 'Your supplier records are safely stored in the cloud and will appear automatically once cloud sync resumes.'
                : showPayablesDueOnly
                ? 'All supplier accounts are currently settled (KSh 0.00 balance due).'
                : 'Try adjusting your search or add a new supplier.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {showPayablesDueOnly && (
                <button
                  type="button"
                  onClick={() => setShowPayablesDueOnly(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Show All Suppliers ({suppliers.length})
                </button>
              )}
              <button
                type="button"
                disabled={!canRecordSupplierPayments}
                title={!canRecordSupplierPayments ? 'Requires Record Payment - Out permission' : 'Record supplier payment'}
                onClick={() => openPaymentOutModal({ supplierId: suppliers[0]?.id || '' })}
                className={`px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 ${
                  canRecordSupplierPayments
                    ? 'bg-amber-600 hover:bg-amber-500 text-white cursor-pointer'
                    : 'bg-slate-800/80 text-slate-400 border border-slate-700 cursor-not-allowed opacity-75'
                }`}
              >
                {canRecordSupplierPayments ? '+ Record Payment - Out' : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-amber-400" />
                    <span>Payment - Out Locked</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSuppliers.map((sup) => {
              const due = sup.currentBalanceDue || 0;
              return (
                <div
                  key={sup.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-white">{sup.name}</h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Contact: {sup.contactPerson}
                        </p>
                      </div>
                      <span className="p-2 bg-slate-800 text-emerald-400 rounded-xl">
                        <Building2 className="w-4 h-4" />
                      </span>
                    </div>

                    <div className="mt-4 space-y-2 text-xs text-slate-300">
                      <div className="flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-slate-500" />
                        <span>{sup.phone}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5 text-slate-500" />
                        <span className="truncate">{sup.email}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Building2 className="w-3.5 h-3.5 text-slate-500" />
                        <span className="truncate">{sup.address}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-800 flex items-center justify-between text-xs gap-2">
                    <div>
                      <span className="text-slate-500 block">Balance Due</span>
                      {canViewSupplierBalances ? (
                        <span
                          className={`font-bold tabular-nums ${
                            due > 0 ? 'text-amber-400' : 'text-emerald-400'
                          }`}
                        >
                          {formatMoney(due)}
                        </span>
                      ) : (
                        <span className="font-semibold text-amber-400 inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Locked
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!canRecordSupplierPayments}
                        title={!canRecordSupplierPayments ? 'Requires Record Payment - Out permission' : 'Record supplier payment'}
                        onClick={() =>
                          openPaymentOutModal({
                            supplierId: sup.id,
                            amount: due > 0 ? String(due) : '',
                          })
                        }
                        className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition inline-flex items-center gap-1.5 ${
                          !canRecordSupplierPayments
                            ? 'bg-slate-800/80 text-slate-400 border border-slate-700 cursor-not-allowed opacity-75'
                            : due > 0
                            ? 'bg-amber-600 hover:bg-amber-500 text-white shadow cursor-pointer'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer'
                        }`}
                      >
                        {!canRecordSupplierPayments && <Lock className="w-3 h-3 text-amber-400" />}
                        <span>
                          {canRecordSupplierPayments ? 'Record Payment (Payment - Out)' : 'Payment Locked'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* INLINE CONFIRMATION DIALOG */}
      {confirmDialog && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 pb-24 sm:pb-4 overflow-y-auto bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 my-auto">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className={`w-6 h-6 shrink-0 mt-0.5 ${
                  confirmDialog.variant === 'rose' ? 'text-rose-400' : 'text-emerald-400'
                }`}
              />
              <div>
                <h3 className="text-base font-bold text-white">{confirmDialog.title}</h3>
                <p className="text-xs text-slate-300 mt-1">{confirmDialog.message}</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDialog.onConfirm}
                className={`px-4 py-2 text-white rounded-xl text-xs font-semibold cursor-pointer ${
                  confirmDialog.variant === 'rose'
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE STOCK-IN (DIRECT PURCHASE) OR ORDER FROM SUPPLIER (PO) MODAL */}
      {showCreatePoModal && (
        <div
          className="fixed inset-0 z-[115] flex items-stretch sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-sm overflow-hidden"
          onClick={() => {
            if (openRowMenuIdx !== null) setOpenRowMenuIdx(null);
          }}
        >
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-2xl w-full max-w-3xl h-[100dvh] sm:h-[90dvh] max-h-[100dvh] sm:max-h-[90dvh] overflow-hidden shadow-2xl flex flex-col">
            {/* Pinned Header */}
            <div className="shrink-0 z-20 px-4 sm:px-6 pt-3.5 pb-3 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base sm:text-xl font-bold text-white truncate">
                  {createMode === 'bill'
                    ? 'Add Stock-Ins (Direct Supplier Purchase)'
                    : 'Order From Supplier (Purchase Order)'}
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 truncate">
                  {createMode === 'bill'
                    ? 'Receive stock immediately — Cash, M-Pesa, Bank, or Supplier Credit.'
                    : 'Place a purchase order with a supplier — credit or paid upfront.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpenProductDropdown(null);
                  setOpenRowMenuIdx(null);
                  setIsModalInputFocused(false);
                  setShowCreatePoModal(false);
                }}
                className="p-2 text-slate-400 hover:text-white rounded-lg cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div
              className={`flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-6 py-4 ${
                isModalInputFocused || openProductDropdown !== null ? 'pb-48' : 'pb-6'
              }`}
            >

            {modalNotice && (
              <div
                className={`mb-4 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
                  modalNotice.type === 'error'
                    ? 'bg-rose-950/75 border-rose-500/50 text-rose-200'
                    : modalNotice.type === 'info'
                    ? 'bg-sky-950/75 border-sky-500/50 text-sky-200'
                    : 'bg-emerald-950/75 border-emerald-500/50 text-emerald-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {modalNotice.type === 'error' ? (
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  ) : (
                    <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                  <span className="truncate">{modalNotice.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setModalNotice(null)}
                  className="text-slate-400 hover:text-white px-1 cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>
            )}

            <form id="po-create-form" onSubmit={handleSaveNewPO} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {createMode === 'bill'
                      ? 'Supplier (Optional for Walk-in Cash Purchases)'
                      : 'Select Supplier *'}
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <select
                        value={newPoSupplierId}
                        onChange={(e) => setNewPoSupplierId(e.target.value)}
                        required={createMode === 'po'}
                        className="w-full appearance-none bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 pr-9 text-sm text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                      >
                        <option value="">
                          {createMode === 'bill'
                            ? 'Walk-in / Direct Cash Purchase (No Supplier)'
                            : '-- Choose Supplier --'}
                        </option>
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.phone})
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowQuickSupplierModal(true)}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-medium shrink-0 cursor-pointer"
                    >
                      + New
                    </button>
                  </div>
                </div>

                {createMode === 'bill' ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Stock-In / Bill Reference #
                    </label>
                    <input
                      type="text"
                      value={newBillNumber}
                      onChange={(e) => setNewBillNumber(e.target.value)}
                      placeholder="BILL-2026-101"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 font-mono"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Expected Delivery Date
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      <select
                        value={poDay}
                        onChange={(e) => handleDatePartChange('day', e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-white"
                      >
                        {Array.from({ length: 31 }, (_, i) => {
                          const dayStr = String(i + 1).padStart(2, '0');
                          return (
                            <option key={dayStr} value={dayStr}>
                              Day {dayStr}
                            </option>
                          );
                        })}
                      </select>
                      <select
                        value={poMonth}
                        onChange={(e) => handleDatePartChange('month', e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-white"
                      >
                        {[
                          { val: '01', label: 'Jan' },
                          { val: '02', label: 'Feb' },
                          { val: '03', label: 'Mar' },
                          { val: '04', label: 'Apr' },
                          { val: '05', label: 'May' },
                          { val: '06', label: 'Jun' },
                          { val: '07', label: 'Jul' },
                          { val: '08', label: 'Aug' },
                          { val: '09', label: 'Sep' },
                          { val: '10', label: 'Oct' },
                          { val: '11', label: 'Nov' },
                          { val: '12', label: 'Dec' },
                        ].map((m) => (
                          <option key={m.val} value={m.val}>
                            {m.val} - {m.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={poYear}
                        onChange={(e) => handleDatePartChange('year', e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-white"
                      >
                        {[2026, 2027, 2028, 2029, 2030].map((yr) => (
                          <option key={yr} value={String(yr)}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* Sleek Payment Status & Method Card (Direct Stock-Ins & Purchase Orders) */}
              <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-slate-200 block">
                      Payment Status &amp; Method
                    </span>
                    {createMode === 'po' && (
                      <span className="text-[11px] text-slate-400">
                        Paid upfront orders never create fake debt in Suppliers Manager.
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      createMode === 'bill'
                        ? ([
                            { id: 'Paid', label: 'Paid Directly' },
                            { id: 'Partial', label: 'Partial' },
                            { id: 'Unpaid', label: 'Credit / Unpaid' },
                          ] as const)
                        : ([
                            { id: 'Paid', label: 'Paid Directly on Order' },
                            { id: 'Partial', label: 'Partial' },
                            { id: 'Unpaid', label: 'Credit / Unpaid' },
                          ] as const)
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          createMode === 'bill'
                            ? setNewBillPaymentStatus(st.id)
                            : setNewPoPaymentStatus(st.id)
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                          activeModalPaymentStatus === st.id
                            ? st.id === 'Paid'
                              ? 'bg-emerald-600 border-emerald-500 text-white'
                              : st.id === 'Partial'
                              ? 'bg-amber-600 border-amber-500 text-white'
                              : 'bg-rose-600 border-rose-500 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                {activeModalPaymentStatus !== 'Unpaid' && (
                  <div className="space-y-3 pt-2 border-t border-slate-800/80">
                    {activeModalPaymentStatus === 'Partial' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Amount Paid Now ({symbol})
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={newBillAmountPaid}
                            onChange={(e) => setNewBillAmountPaid(e.target.value)}
                            placeholder="Enter amount paid..."
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white tabular-nums focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div className="flex flex-col justify-end">
                          <div className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm flex items-center justify-between">
                            <span className="text-xs text-slate-400">Balance Due (Credit):</span>
                            <span className="font-bold text-amber-400 tabular-nums">
                              {formatMoney(Math.max(0, modalTotalCost - (Number(newBillAmountPaid) || 0)))}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Mode of Payment
                      </label>
                      <div className="relative">
                        <select
                          value={newBillPaymentMethod}
                          onChange={(e) =>
                            handlePaymentModeChange(
                              e.target.value as 'cash' | 'mpesa' | 'cheque' | 'split'
                            )
                          }
                          className="w-full appearance-none bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 pr-9 text-sm text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                        >
                          <option value="cash">Cash (Till / Drawer)</option>
                          <option value="mpesa">M-Pesa / Till / Paybill</option>
                          <option value="cheque">Bank Transfer / Cheque</option>
                          <option value="split">Split Payment (Cash + M-Pesa)</option>
                        </select>
                        <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>

                    {(newBillPaymentMethod === 'mpesa' || newBillPaymentMethod === 'cheque') && (
                      <div className="space-y-3">
                        {newBillPaymentMethod === 'cheque' && bankAccounts.length > 0 && (
                          <div>
                            <label className="block text-xs font-medium text-slate-300 mb-1">
                              Bank Account <span className="text-slate-500">(Optional)</span>
                            </label>
                            <select
                              value={newBillBankAccountId}
                              onChange={(e) => setNewBillBankAccountId(e.target.value)}
                              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                            >
                              <option value="">-- Select Bank Account --</option>
                              {bankAccounts.map((acct) => (
                                <option key={acct.id} value={acct.id}>
                                  {acct.name}
                                  {acct.accountNumber ? ` (${acct.accountNumber})` : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Transaction / Reference Code <span className="text-slate-500">(Optional)</span>
                          </label>
                          <input
                            type="text"
                            value={paymentRefCode}
                            onChange={(e) => setPaymentRefCode(e.target.value)}
                            placeholder={
                              newBillPaymentMethod === 'mpesa'
                                ? 'e.g. QJK82X90LM'
                                : 'e.g. EFT / Cheque #4021'
                            }
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white font-mono placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>
                    )}

                    {newBillPaymentMethod === 'split' && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Cash Amount ({symbol})
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={splitCashAmount}
                            onChange={(e) => handleSplitCashChange(e.target.value)}
                            placeholder="0"
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white tabular-nums focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            M-Pesa Amount ({symbol})
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={splitMpesaAmount}
                            onChange={(e) => handleSplitMpesaChange(e.target.value)}
                            placeholder="0"
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white tabular-nums focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>
                    )}

                    <label className="flex items-start gap-2.5 pt-0.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={logCashOutflow}
                        onChange={(e) => setLogCashOutflow(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-emerald-500 shrink-0"
                      />
                      <span className="text-xs text-slate-300 leading-snug">
                        <strong className="text-white">Also Log as Cash/M-Pesa Outflow</strong>{' '}
                        <span className="text-slate-400">
                          — records{' '}
                          {newBillPaymentMethod === 'split'
                            ? 'Cash + M-Pesa split outflows'
                            : newBillPaymentMethod === 'mpesa'
                            ? 'an M-Pesa outflow'
                            : newBillPaymentMethod === 'cheque'
                            ? 'a Bank / Cheque outflow'
                            : 'a Cash outflow'}{' '}
                          in cashbook &amp; Payment-Out ledger so your till balance stays accurate.
                        </span>
                      </span>
                    </label>
                  </div>
                )}
              </div>

              {/* Order / Stock-In Line Items (Compact, Scannable List for 50–200+ Items) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-white">
                      Line Items
                    </h3>
                    <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[11px] font-mono text-slate-300 tabular-nums">
                      {poItems.length} {poItems.length === 1 ? 'item' : 'items'} · {totalPoUnits} {totalPoUnits === 1 ? 'unit' : 'units'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {showBarcodeUI && (
                      <button
                        type="button"
                        onClick={() => {
                          setScannerTargetLineIndex(null);
                          setShowBarcodeScannerModal(true);
                        }}
                        className="px-2.5 py-1.5 bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/30 text-sky-300 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Scan className="w-3.5 h-3.5" />
                        <span>Scan QR</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openQuickAddProductForLine(null)}
                      className="px-2.5 py-1.5 bg-indigo-600/25 hover:bg-indigo-600/35 border border-indigo-500/35 text-indigo-200 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New</span>
                    </button>
                  </div>
                </div>

                {poItems.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-5 text-center border border-dashed border-slate-800 rounded-xl">
                    No items added yet. Scan a QR code, tap + New, or tap + Add Line in the bar below.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {poItems.map((line, idx) => {
                      const lineTotal = line.quantityOrdered * line.unitCost;
                      const selectedProd = products.find((p) => p.id === line.productId);
                      const isInvalid = line.rowKey === invalidLineKey;
                      const query =
                        productSearchQueries[idx] !== undefined
                          ? productSearchQueries[idx]
                          : selectedProd
                          ? selectedProd.name
                          : '';
                      const normalizedQuery = (query || '').trim().toLowerCase();
                      const filteredProducts = products.filter(
                        (p) =>
                          !normalizedQuery ||
                          p.name.toLowerCase().includes(normalizedQuery) ||
                          (p.sku && p.sku.toLowerCase().includes(normalizedQuery)) ||
                          (p.barcode && p.barcode.toLowerCase().includes(normalizedQuery))
                      );

                      return (
                        <div
                          key={line.rowKey}
                          className={`bg-slate-950 p-2.5 rounded-xl border space-y-2 relative transition-colors ${
                            isInvalid
                              ? 'border-rose-500/80 ring-1 ring-rose-500/30'
                              : selectedProd
                              ? 'border-slate-800 hover:border-slate-700'
                              : 'border-dashed border-slate-700'
                          } ${
                            openProductDropdown === idx || openRowMenuIdx === idx ? 'z-30' : 'z-0'
                          }`}
                        >
                          {/* Row 1: #Badge + Optional Thumb + Product Search + QR / +New / 3-dot Menu / Delete */}
                          <div className="flex items-center gap-1.5 relative">
                            <span
                              title={`Line #${idx + 1}`}
                              className={`min-w-[2rem] h-7 px-1.5 rounded-lg border text-[11px] font-bold font-mono flex items-center justify-center shrink-0 tabular-nums ${
                                isInvalid
                                  ? 'bg-rose-950/70 border-rose-500/60 text-rose-300'
                                  : selectedProd
                                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                                  : 'bg-slate-900 border-slate-700 text-slate-300'
                              }`}
                            >
                              #{idx + 1}
                            </span>

                            {showImageUI && (
                              <div className="w-7 h-7 rounded-md bg-slate-900 border border-slate-800 overflow-hidden hidden sm:flex items-center justify-center shrink-0">
                                {selectedProd?.imageUrl ? (
                                  <img
                                    src={selectedProd.imageUrl}
                                    alt={selectedProd.name}
                                    loading="lazy"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Package className="w-3.5 h-3.5 text-slate-500" />
                                )}
                              </div>
                            )}

                            <div className="flex-1 min-w-0 relative">
                              <input
                                ref={(el) => {
                                  if (el) lineInputRefs.current[line.rowKey] = el;
                                  else delete lineInputRefs.current[line.rowKey];
                                }}
                                type="text"
                                value={query}
                                onFocus={(e) => {
                                  setOpenRowMenuIdx(null);
                                  setOpenProductDropdown(idx);
                                  if (selectedProd && productSearchQueries[idx] === undefined) {
                                    setProductSearchQueries((prev) => ({ ...prev, [idx]: '' }));
                                  }
                                  handleModalInputFocus(e.currentTarget);
                                }}
                                onBlur={handleModalInputBlur}
                                onChange={(e) => {
                                  setProductSearchQueries((prev) => ({ ...prev, [idx]: e.target.value }));
                                  setOpenProductDropdown(idx);
                                }}
                                placeholder="Search product, SKU or QR..."
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 pr-7 focus:outline-none focus:border-emerald-500"
                              />
                              <Search className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500 pointer-events-none" />
                            </div>

                            {showBarcodeUI && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenRowMenuIdx(null);
                                  setScannerTargetLineIndex(idx);
                                  setShowBarcodeScannerModal(true);
                                }}
                                title="Scan QR code for this line"
                                className="p-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-400 rounded-lg shrink-0 cursor-pointer"
                              >
                                <Scan className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setOpenRowMenuIdx(null);
                                openQuickAddProductForLine(idx);
                              }}
                              title="Create new catalog item pre-filled with search text & unit cost"
                              className="px-2 py-1.5 bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-500/40 text-indigo-200 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer"
                            >
                              + New
                            </button>

                            {/* Subtle Row Actions Menu Trigger (Insert / Duplicate / Clear) */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenProductDropdown(null);
                                setOpenRowMenuIdx((prev) => (prev === idx ? null : idx));
                              }}
                              title="Row actions (Insert / Duplicate / Clear)"
                              aria-label={`Row #${idx + 1} actions`}
                              className={`p-1.5 rounded-lg border cursor-pointer shrink-0 transition-colors ${
                                openRowMenuIdx === idx
                                  ? 'bg-slate-800 border-slate-600 text-white'
                                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                              }`}
                            >
                              <MoreVertical className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleRemovePoItemLine(idx)}
                              title={`Remove line #${idx + 1}`}
                              aria-label={`Remove line #${idx + 1}`}
                              className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 rounded-lg shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>

                            {/* Full-row-width product search dropdown so SKU, BP, SP and Stock never truncate */}
                            {openProductDropdown === idx && (
                              <div className="absolute left-0 right-0 top-full mt-1.5 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl z-50 max-h-72 overflow-y-auto">
                                <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-700 bg-slate-900 sticky top-0 z-10">
                                  <span className="text-[11px] font-medium text-slate-300">
                                    {filteredProducts.length} match(es)
                                  </span>
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                      setOpenProductDropdown(null);
                                      setIsModalInputFocused(false);
                                    }}
                                    className="text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 cursor-pointer"
                                  >
                                    <X className="w-3 h-3" /> Close
                                  </button>
                                </div>
                                {filteredProducts.length === 0 ? (
                                  <div className="p-3 text-[11px] text-slate-300 text-center">
                                    No products found matching &ldquo;{query.trim()}&rdquo;
                                  </div>
                                ) : (
                                  filteredProducts.map((p) => {
                                    const bpValue = p.costPrice || p.buyingPrice || 0;
                                    const spValue = p.sellingPrice || 0;
                                    const stockQty = p.stockQuantity ?? p.stock ?? 0;
                                    return (
                                      <div
                                        key={p.id}
                                        onMouseDown={(e) => e.preventDefault()}
                                        onClick={() => {
                                          handleUpdatePoItemLine(idx, 'productId', p.id);
                                          setProductSearchQueries((prev) => ({ ...prev, [idx]: p.name }));
                                          setOpenProductDropdown(null);
                                          setIsModalInputFocused(false);
                                          (document.activeElement as HTMLElement | null)?.blur?.();
                                        }}
                                        className="px-3 py-2 text-xs text-slate-200 hover:bg-slate-700/80 cursor-pointer border-b border-slate-700/60 last:border-0"
                                      >
                                        <div className="flex items-start gap-2.5">
                                          {showImageUI && (
                                            <div className="w-8 h-8 rounded-md bg-slate-900 border border-slate-700 overflow-hidden flex items-center justify-center shrink-0 mt-0.5">
                                              {p.imageUrl ? (
                                                <img
                                                  src={p.imageUrl}
                                                  alt={p.name}
                                                  loading="lazy"
                                                  className="w-full h-full object-cover"
                                                />
                                              ) : (
                                                <Package className="w-3.5 h-3.5 text-slate-500" />
                                              )}
                                            </div>
                                          )}
                                          <div className="flex-1 min-w-0 space-y-0.5">
                                            <div className="flex items-center justify-between gap-2">
                                              <span className="font-semibold text-white truncate">
                                                {p.name}
                                              </span>
                                              <span className="text-[10px] text-emerald-400 font-mono shrink-0 whitespace-nowrap tabular-nums">
                                                Stock: {stockQty}
                                              </span>
                                            </div>
                                            <div className="text-[10px] text-slate-400 font-mono truncate">
                                              SKU: {p.sku}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums pt-0.5">
                                              {canSeeBuyingPrices && (
                                                <span className="text-slate-300 whitespace-nowrap">
                                                  BP: <span className="text-slate-100 font-medium">{formatMoney(bpValue)}</span>
                                                </span>
                                              )}
                                              <span className="text-cyan-300 font-semibold whitespace-nowrap">
                                                SP: {formatMoney(spValue)}
                                              </span>
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })
                                )}
                                <button
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => openQuickAddProductForLine(idx)}
                                  className="w-full px-3 py-2 bg-indigo-950/90 hover:bg-indigo-900 border-t border-indigo-500/40 text-indigo-200 text-xs font-semibold flex items-center justify-center gap-1.5 sticky bottom-0 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>
                                    {query.trim()
                                      ? `New "${query.trim()}" in Catalog`
                                      : 'New Catalog Item'}
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Row Actions Popover anchored cleanly below the card so it never covers the KSh total */}
                          {openRowMenuIdx === idx && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-0 top-full mt-1 w-48 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl py-1 z-30"
                            >
                              <button
                                type="button"
                                onClick={() => handleInsertBlankRowBelow(idx)}
                                className="w-full px-3 py-2 text-left text-xs text-emerald-300 hover:bg-slate-700/80 flex items-center gap-2 cursor-pointer font-medium"
                              >
                                <Plus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                <span>Insert Blank Row Below</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicatePoItemLine(idx)}
                                className="w-full px-3 py-2 text-left text-xs text-slate-200 hover:bg-slate-700/80 flex items-center gap-2 cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                <span>Duplicate Below</span>
                              </button>
                              <div className="my-1 border-t border-slate-700/70" />
                              <button
                                type="button"
                                onClick={() => handleClearPoItemLine(idx)}
                                className="w-full px-3 py-2 text-left text-xs text-amber-300 hover:bg-slate-700/80 flex items-center gap-2 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span>Clear Row</span>
                              </button>
                            </div>
                          )}

                          {/* Row 2: Compact Aligned Grid for Qty, Unit Cost, Total */}
                          <div className="grid grid-cols-[76px_1fr_auto] sm:grid-cols-[96px_140px_1fr] items-center gap-2 pl-0 sm:pl-9">
                            <div className="flex items-center gap-1.5">
                              <label className="text-[10px] font-medium text-slate-400 uppercase tracking-wide shrink-0">
                                Qty
                              </label>
                              <input
                                type="number"
                                min="1"
                                value={line.quantityOrdered === 0 ? '' : line.quantityOrdered}
                                placeholder="1"
                                onFocus={(e) => handleModalInputFocus(e.currentTarget, true)}
                                onBlur={handleModalInputBlur}
                                onChange={(e) =>
                                  handleUpdatePoItemLine(idx, 'quantityOrdered', e.target.value)
                                }
                                className="w-full min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white tabular-nums focus:outline-none focus:border-emerald-500"
                              />
                            </div>

                            <div className="flex items-center gap-1.5 min-w-0">
                              <label className="text-[10px] font-medium text-slate-400 uppercase tracking-wide shrink-0 whitespace-nowrap">
                                Cost ({symbol})
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={line.unitCost === 0 ? '' : line.unitCost}
                                placeholder="0"
                                onFocus={(e) => handleModalInputFocus(e.currentTarget, true)}
                                onBlur={handleModalInputBlur}
                                onChange={(e) =>
                                  handleUpdatePoItemLine(idx, 'unitCost', e.target.value)
                                }
                                className="w-full min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white placeholder-slate-600 tabular-nums focus:outline-none focus:border-emerald-500"
                              />
                            </div>

                            <div className="flex items-center justify-end gap-1.5 pl-1">
                              <span className="text-[10px] text-slate-500 hidden sm:inline">Line Total:</span>
                              <span className="text-xs font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                {formatMoney(lineTotal)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={newPoNotes}
                  onFocus={(e) => handleModalInputFocus(e.currentTarget, true)}
                  onBlur={handleModalInputBlur}
                  onChange={(e) => setNewPoNotes(e.target.value)}
                  placeholder="Delivery notes, supplier invoice memo..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>

              {createMode === 'bill' && (
                <DeliverySignaturePad
                  signerName={newPoSignerName}
                  onSignerNameChange={setNewPoSignerName}
                  signatureDataUrl={newPoSignatureDataUrl}
                  onSignatureChange={setNewPoSignatureDataUrl}
                  onInputFocus={(el) => handleModalInputFocus(el, true)}
                  onInputBlur={handleModalInputBlur}
                />
              )}

            </form>
            </div>

            {/* Sticky Bottom Bar — Running Totals + Instant + Add Line + Save */}
            <div className="shrink-0 z-20 border-t border-slate-800 bg-slate-900/95 backdrop-blur-md px-3.5 sm:px-6 py-2.5 sm:py-3 shadow-[0_-8px_24px_rgba(0,0,0,0.45)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center justify-between sm:justify-start gap-3 min-w-0">
                  <div className="flex items-center gap-2 text-[11px] sm:text-xs text-slate-300 tabular-nums">
                    <span className="font-semibold text-white">
                      {poItems.length} {poItems.length === 1 ? 'line' : 'lines'}
                    </span>
                    <span className="text-slate-600">•</span>
                    <span>
                      {totalPoUnits} {totalPoUnits === 1 ? 'unit' : 'units'}
                    </span>
                  </div>
                  <div className="text-sm sm:text-base font-bold text-white tabular-nums whitespace-nowrap">
                    <span className="text-slate-400 text-xs font-medium mr-1">Total:</span>
                    <span className="text-emerald-400">{formatMoney(modalTotalCost)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleAddPoItemLine}
                    className="px-3 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Line</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenProductDropdown(null);
                      setOpenRowMenuIdx(null);
                      setIsModalInputFocused(false);
                      setShowCreatePoModal(false);
                    }}
                    className="hidden sm:inline-flex px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-medium cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    form="po-create-form"
                    disabled={createMode === 'po' && !canCreatePurchaseOrders}
                    className={`flex-1 sm:flex-initial px-4 sm:px-5 py-2 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-lg whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
                      createMode === 'po' && !canCreatePurchaseOrders
                        ? 'bg-slate-700 text-slate-300 cursor-not-allowed opacity-75'
                        : createMode === 'bill'
                        ? 'bg-blue-600 hover:bg-blue-500 cursor-pointer'
                        : 'bg-emerald-600 hover:bg-emerald-500 cursor-pointer'
                    }`}
                  >
                    {createMode === 'po' && !canCreatePurchaseOrders && (
                      <Lock className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    <span className="sm:hidden">
                      {createMode === 'bill'
                        ? 'Save / Receive'
                        : canCreatePurchaseOrders
                        ? 'Submit Order'
                        : 'PO Locked'}
                    </span>
                    <span className="hidden sm:inline">
                      {createMode === 'bill'
                        ? 'Save Stock-In & Update Stock'
                        : canCreatePurchaseOrders
                        ? 'Submit Order From Supplier'
                        : 'Locked (No PO Permission)'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PAYMENT - OUT MODAL */}
      {showPaymentOutModal && canRecordSupplierPayments && (
        <div className="fixed inset-0 z-[115] flex items-stretch sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-sm overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-2xl w-full max-w-md h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] overflow-y-auto p-5 sm:p-6 pb-32 sm:pb-6 shadow-2xl">
            <div className="sticky top-0 z-20 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 px-5 sm:px-6 pt-5 pb-3 bg-slate-900/95 backdrop-blur-md flex items-center justify-between border-b border-slate-800 mb-4">
              <div>
                <h3 className="text-lg font-bold text-white">Record Payment - Out</h3>
                <p className="text-xs text-slate-400">Settle supplier balances or purchase bills.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentOutModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSubmitPaymentOut} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Supplier *</label>
                <select
                  value={payOutSupplierId}
                  onChange={(e) => setPayOutSupplierId(e.target.value)}
                  required
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                >
                  <option value="">-- Choose Supplier --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (Due: {formatMoney(s.currentBalanceDue || 0)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Amount ({symbol}) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={payOutAmount}
                    onChange={(e) => setPayOutAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Method</label>
                  <select
                    value={payOutMethod}
                    onChange={(e) => {
                      const nextMethod = e.target.value as PaymentMethod;
                      setPayOutMethod(nextMethod);
                      if (nextMethod !== 'cheque') setPayOutBankAccountId('');
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    <option value="mpesa">M-Pesa</option>
                    <option value="cash">Cash</option>
                    <option value="cheque">Cheque / Bank</option>
                  </select>
                </div>
              </div>
              {payOutMethod === 'cheque' && bankAccounts.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Bank Account <span className="text-slate-500">(Optional)</span>
                  </label>
                  <select
                    value={payOutBankAccountId}
                    onChange={(e) => setPayOutBankAccountId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white cursor-pointer"
                  >
                    <option value="">-- Select Bank Account --</option>
                    {bankAccounts.map((acct) => (
                      <option key={acct.id} value={acct.id}>
                        {acct.name}
                        {acct.accountNumber ? ` (${acct.accountNumber})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Reference / Receipt #
                </label>
                <input
                  type="text"
                  value={payOutRef}
                  onChange={(e) => setPayOutRef(e.target.value)}
                  placeholder="M-Pesa code or voucher #"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Notes</label>
                <input
                  type="text"
                  value={payOutNotes}
                  onChange={(e) => setPayOutNotes(e.target.value)}
                  placeholder="Optional payment note"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentOutModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canRecordSupplierPayments}
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Save Payment Out
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE PURCHASE RETURN (DEBIT NOTE) MODAL */}
      {showCreateReturnModal && (
        <div className="fixed inset-0 z-[115] flex items-stretch sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-sm overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-2xl w-full max-w-3xl h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] overflow-y-auto p-5 sm:p-6 pb-32 sm:pb-6 shadow-2xl">
            <div className="sticky top-0 z-20 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 px-5 sm:px-6 pt-5 pb-4 bg-slate-900/95 backdrop-blur-md flex items-center justify-between border-b border-slate-800 mb-5">
              <div>
                <h2 className="text-xl font-bold text-white">Issue Purchase Return (Debit Note)</h2>
                <p className="text-xs text-slate-400">
                  Deduct returned stock from inventory and adjust supplier payable or record cash refund.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateReturnModal(false)}
                className="p-2 text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitPurchaseReturn} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Supplier *</label>
                  <select
                    value={retSupplierId}
                    onChange={(e) => setRetSupplierId(e.target.value)}
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    <option value="">-- Choose Supplier --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Linked PO / Bill # (Optional)
                  </label>
                  <input
                    type="text"
                    value={retLinkedPoNumber}
                    onChange={(e) => setRetLinkedPoNumber(e.target.value)}
                    placeholder="e.g. PO-2026-101"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Return Reason</label>
                  <input
                    type="text"
                    value={retReason}
                    onChange={(e) => setRetReason(e.target.value)}
                    placeholder="Damaged, expired, wrong batch..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Settlement Mode
                  </label>
                  <select
                    value={retSettlementMode}
                    onChange={(e) => setRetSettlementMode(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    <option value="reduce_payable">Reduce Supplier Balance Due</option>
                    <option value="cash_refund">Cash Refund Received (Cash-In)</option>
                    <option value="credit_note">Supplier Credit Note for Next Order</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-300 uppercase">Returned Items</h4>
                  <button
                    type="button"
                    onClick={handleAddRetItemLine}
                    className="px-3 py-1 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 rounded-lg text-xs font-medium cursor-pointer"
                  >
                    + Add Item
                  </button>
                </div>
                {retItems.map((line, idx) => {
                  const selected = products.find((p) => p.id === line.productId);
                  const q =
                    retProductQueries[idx] !== undefined
                      ? retProductQueries[idx]
                      : selected?.name || '';
                  const matchedProds = products.filter(
                    (p) =>
                      p.name.toLowerCase().includes((q || '').toLowerCase()) ||
                      (p.sku || '').toLowerCase().includes((q || '').toLowerCase())
                  );
                  return (
                    <div
                      key={idx}
                      className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row items-center gap-3 relative"
                    >
                      <div className="flex-1 w-full relative">
                        <label className="block text-[10px] text-slate-400 mb-1">Product</label>
                        <input
                          type="text"
                          value={q}
                          onFocus={() => {
                            setOpenRetProductDropdown(idx);
                            setRetProductQueries((prev) => ({ ...prev, [idx]: '' }));
                          }}
                          onChange={(e) => {
                            setRetProductQueries((prev) => ({ ...prev, [idx]: e.target.value }));
                            setOpenRetProductDropdown(idx);
                          }}
                          placeholder="Search product..."
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                        {openRetProductDropdown === idx && (
                          <div className="absolute left-0 right-0 top-full mt-1 bg-slate-900 border border-slate-700 rounded-lg shadow-xl z-50 max-h-44 overflow-y-auto">
                            {matchedProds.map((p) => (
                              <div
                                key={p.id}
                                onClick={() => {
                                  handleUpdateRetItemLine(idx, 'productId', p.id);
                                  setRetProductQueries((prev) => ({ ...prev, [idx]: p.name }));
                                  setOpenRetProductDropdown(null);
                                }}
                                className="px-3 py-2 text-xs text-white hover:bg-slate-800 cursor-pointer flex justify-between"
                              >
                                <span>{p.name}</span>
                                <span className="text-slate-400 font-mono">Stock: {p.stockQuantity || 0}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="w-24">
                        <label className="block text-[10px] text-slate-400 mb-1">Return Qty</label>
                        <input
                          type="number"
                          min="1"
                          value={line.quantityReturned || ''}
                          onChange={(e) =>
                            handleUpdateRetItemLine(idx, 'quantityReturned', e.target.value)
                          }
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white tabular-nums"
                        />
                      </div>
                      <div className="w-28">
                        <label className="block text-[10px] text-slate-400 mb-1">
                          Unit Cost ({symbol})
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={line.unitCost || ''}
                          onChange={(e) => handleUpdateRetItemLine(idx, 'unitCost', e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white tabular-nums"
                        />
                      </div>
                      <div className="w-28 text-right">
                        <label className="block text-[10px] text-slate-400 mb-1">Credit</label>
                        <div className="text-xs font-bold text-rose-400 pt-1.5 tabular-nums">
                          {formatMoney(line.quantityReturned * line.unitCost)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRetItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Notes</label>
                <input
                  type="text"
                  value={retNotes}
                  onChange={(e) => setRetNotes(e.target.value)}
                  placeholder="Optional batch details or carrier info..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-800">
                <div className="text-sm font-bold text-white tabular-nums">
                  Debit Note Total:{' '}
                  <span className="text-rose-400">
                    {formatMoney(retItems.reduce((s, l) => s + l.quantityReturned * l.unitCost, 0))}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateReturnModal(false)}
                    className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Confirm Debit Note & Deduct Stock
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUICK ADD SUPPLIER MODAL */}
      {showQuickSupplierModal && (
        <div className="fixed inset-0 z-[125] flex items-stretch sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-sm overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-2xl w-full max-w-md h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] overflow-y-auto p-5 sm:p-6 pb-32 sm:pb-6 shadow-2xl">
            <div className="sticky top-0 z-20 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 px-5 sm:px-6 pt-5 pb-3 bg-slate-900/95 backdrop-blur-md flex items-center justify-between border-b border-slate-800 mb-4">
              <h3 className="text-lg font-bold text-white">Add New Supplier</h3>
              <button
                type="button"
                onClick={() => setShowQuickSupplierModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveQuickSupplier} className="space-y-4">
              {duplicateQuickSupplierMatch && (
                <div className="bg-amber-950/75 border border-amber-500/60 rounded-xl p-3 space-y-2 text-xs">
                  <div className="flex items-start gap-2 text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-bold text-amber-200">
                        Existing supplier found ({duplicateQuickSupplierMatch.matchReason})
                      </p>
                      <p className="text-[11px] text-amber-100/90">
                        <span className="font-semibold text-white">
                          {duplicateQuickSupplierMatch.existingRecord.name}
                        </span>
                        {' • '}Phone:{' '}
                        <span className="font-mono">
                          {duplicateQuickSupplierMatch.existingRecord.phone}
                        </span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNewPoSupplierId(duplicateQuickSupplierMatch.existingRecord.id);
                      setShowQuickSupplierModal(false);
                      setQuickSupName('');
                      setQuickSupContact('');
                      setQuickSupPhone('');
                      setQuickSupEmail('');
                      setQuickSupAddress('');
                    }}
                    className="w-full py-1.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs transition cursor-pointer"
                  >
                    Select Existing Supplier
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Supplier/Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={quickSupName}
                  onChange={(e) => setQuickSupName(e.target.value)}
                  placeholder="e.g. Nairobi Gadgets Wholesaler"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Contact Person</label>
                <input
                  type="text"
                  value={quickSupContact}
                  onChange={(e) => setQuickSupContact(e.target.value)}
                  placeholder="e.g. James Mwangi"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Phone Number *</label>
                <input
                  type="text"
                  required
                  value={quickSupPhone}
                  onChange={(e) => setQuickSupPhone(e.target.value)}
                  placeholder="+254 712 345678"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Email Address</label>
                <input
                  type="email"
                  value={quickSupEmail}
                  onChange={(e) => setQuickSupEmail(e.target.value)}
                  placeholder="sales@supplier.co.ke"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Address / Location</label>
                <input
                  type="text"
                  value={quickSupAddress}
                  onChange={(e) => setQuickSupAddress(e.target.value)}
                  placeholder="Luthuli Ave, Nairobi"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowQuickSupplierModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={Boolean(duplicateQuickSupplierMatch)}
                  className="px-4 py-2 bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECEIVE PURCHASE ORDER MODAL (WITH DELIVERY SIGN-OFF SIGNATURE PAD) */}
      {receivePoTarget && (
        <div className="fixed inset-0 z-[115] flex items-stretch sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-sm overflow-hidden">
          <div
            className={`bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-2xl w-full max-w-2xl h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] overflow-y-auto shadow-2xl p-5 sm:p-6 ${
              isReceiveInputFocused ? 'pb-48' : 'pb-32 sm:pb-6'
            }`}
          >
            <div className="sticky top-0 z-20 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 px-5 sm:px-6 pt-5 pb-4 bg-slate-900/95 backdrop-blur-md flex items-center justify-between border-b border-slate-800 mb-4">
              <div>
                <span className="text-xs font-mono text-emerald-400">{receivePoTarget.poNumber}</span>
                <h2 className="text-lg sm:text-xl font-bold text-white">Receive Purchase Order</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Add {receivePoTarget.items.length} item(s) from {receivePoTarget.supplierName} into stock &amp; capture optional delivery sign-off.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsReceiveInputFocused(false);
                  setReceivePoTarget(null);
                }}
                className="p-2 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitReceivePo} className="space-y-4">
              <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-300">Items to Sync to Inventory</span>
                  <span className="font-mono text-slate-400">
                    {receivePoTarget.paymentStatus === 'Paid'
                      ? 'Paid Directly'
                      : receivePoTarget.paymentStatus || 'Credit / Unpaid'}
                  </span>
                </div>
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-800/80 text-xs">
                  {receivePoTarget.items.map((item, idx) => (
                    <div key={idx} className="px-3.5 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-white truncate">{item.productName}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {item.quantityOrdered} × {formatMoney(item.unitCost)}
                        </div>
                      </div>
                      <span className="font-semibold text-emerald-400 tabular-nums shrink-0">
                        {formatMoney(item.totalCost)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={receivePoNotes}
                  onFocus={(e) => {
                    setIsReceiveInputFocused(true);
                    const el = e.currentTarget;
                    window.setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 180);
                  }}
                  onBlur={() => window.setTimeout(() => setIsReceiveInputFocused(false), 160)}
                  onChange={(e) => setReceivePoNotes(e.target.value)}
                  placeholder="Delivery condition, batch notes, supplier memo..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>

              <DeliverySignaturePad
                signerName={receivePoSignerName}
                onSignerNameChange={setReceivePoSignerName}
                signatureDataUrl={receivePoSignatureDataUrl}
                onSignatureChange={setReceivePoSignatureDataUrl}
                onInputFocus={(el) => {
                  setIsReceiveInputFocused(true);
                  window.setTimeout(() => el?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 180);
                }}
                onInputBlur={() => window.setTimeout(() => setIsReceiveInputFocused(false), 160)}
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-800">
                <div className="text-sm font-bold text-white tabular-nums">
                  Total:{' '}
                  <span className="text-emerald-400">{formatMoney(receivePoTarget.totalCost)}</span>
                </div>
                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsReceiveInputFocused(false);
                      setReceivePoTarget(null);
                    }}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-semibold shadow-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>Receive &amp; Sync Stock</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PO / BILL DETAILS MODAL */}
      {selectedPoDetails && canViewSupplierBills && (
        <div className="fixed inset-0 z-[110] flex items-stretch sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-sm overflow-hidden">
          <div className="print-po-modal-card bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-2xl w-full max-w-2xl h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] overflow-y-auto p-5 sm:p-6 pb-32 sm:pb-6 shadow-2xl print:bg-white print:text-slate-900 print:border-0 print:shadow-none">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 print:border-slate-300 mb-4">
              <div>
                <span className="text-xs font-mono text-emerald-400 print:text-slate-600">
                  {selectedPoDetails.recordType === 'bill' ? 'STOCK-IN / DELIVERY RECEIPT • ' : 'PURCHASE ORDER • '}
                  {selectedPoDetails.billNumber || selectedPoDetails.poNumber}
                </span>
                <h3 className="text-lg font-bold text-white print:text-slate-900">{selectedPoDetails.supplierName}</h3>
              </div>
              <div className="flex items-center gap-2 shrink-0 print-po-hide">
                <button
                  type="button"
                  onClick={handlePrintPoReceipt}
                  className="h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                  title="Print Delivery Receipt"
                >
                  <Printer className="w-4 h-4" />
                  <span className="hidden sm:inline">Print Receipt</span>
                </button>
                {isShopOwner && (
                  <HeaderDownloadButton
                    onClick={() => setDownloadModalTarget('po_details')}
                    isBusy={isExportBusy}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setSelectedPoDetails(null)}
                  className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-300 print:text-slate-800">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-slate-950 print:bg-slate-50 p-4 rounded-xl border border-slate-800 print:border-slate-300">
                <div>
                  <span className="text-xs text-slate-500 block">Order / Stock-In Date</span>
                  <span className="font-medium text-white print:text-slate-900">{selectedPoDetails.orderDate}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Expected Delivery</span>
                  <span className="font-medium text-white print:text-slate-900">
                    {selectedPoDetails.expectedDeliveryDate}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Stock Status</span>
                  <span className="font-semibold text-emerald-400 print:text-slate-900">{selectedPoDetails.status}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Payment Status</span>
                  <span className="font-semibold text-white print:text-slate-900">
                    {selectedPoDetails.paymentStatus === 'Paid'
                      ? 'Paid Directly'
                      : selectedPoDetails.paymentStatus || 'Unpaid'}
                    {selectedPoDetails.paymentMethod
                      ? selectedPoDetails.paymentMethod === 'split' && selectedPoDetails.paymentBreakdowns?.length
                        ? ` (${selectedPoDetails.paymentBreakdowns
                            .map((b) => `${b.method.toUpperCase()}: ${formatMoney(b.amount)}`)
                            .join(' + ')})`
                        : ` (${selectedPoDetails.paymentMethod.toUpperCase()})`
                      : ''}
                    {selectedPoDetails.paymentReference ? ` • Ref: ${selectedPoDetails.paymentReference}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Total Cost</span>
                  <span className="font-semibold text-white print:text-slate-900 tabular-nums">
                    {canViewSupplierBalances ? formatMoney(selectedPoDetails.totalCost) : 'Locked'}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Balance Due</span>
                  <span className="font-semibold text-amber-400 print:text-slate-900 tabular-nums">
                    {canViewSupplierBalances
                      ? formatMoney(
                          selectedPoDetails.balanceDue ??
                            (selectedPoDetails.paymentStatus === 'Paid' ? 0 : selectedPoDetails.totalCost)
                        )
                      : 'Locked'}
                  </span>
                </div>
              </div>

              <div className="border border-slate-800 print:border-slate-300 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 print:bg-slate-100 text-slate-400 print:text-slate-700 uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3 text-right">Qty</th>
                      <th className="py-2.5 px-3 text-right">Unit Cost</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 print:divide-slate-200">
                    {selectedPoDetails.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 px-3 font-medium text-white print:text-slate-900">
                          {item.productName}
                          <div className="text-[10px] text-slate-500 font-mono">SKU: {item.sku}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{item.quantityOrdered}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">
                          {formatMoney(item.unitCost)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-white print:text-slate-900 tabular-nums">
                          {formatMoney(item.totalCost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selectedPoDetails.notes && (
                <div className="bg-slate-950 print:bg-slate-50 p-3 rounded-xl border border-slate-800 print:border-slate-300">
                  <span className="text-xs text-slate-500 block mb-1">Notes</span>
                  <p className="text-xs text-slate-300 print:text-slate-800">{selectedPoDetails.notes}</p>
                </div>
              )}

              {(selectedPoDetails.signatureDataUrl ||
                selectedPoDetails.signerName ||
                selectedPoDetails.signedAt ||
                selectedPoDetails.receivedAt) && (
                <div className="bg-slate-950 print:bg-slate-50 p-4 rounded-xl border border-slate-800 print:border-slate-300 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PenTool className="w-3.5 h-3.5 text-emerald-400 print:text-slate-700" />
                      <span className="text-xs font-semibold text-slate-200 print:text-slate-900">
                        Delivery / Receiving Sign-Off
                      </span>
                    </div>
                    {(selectedPoDetails.signedAt || selectedPoDetails.receivedAt) && (
                      <span className="text-[11px] font-mono text-slate-400 print:text-slate-600">
                        {new Date(
                          selectedPoDetails.signedAt || selectedPoDetails.receivedAt || ''
                        ).toLocaleString()}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Signer Name / Role</span>
                      <span className="font-semibold text-white print:text-slate-900">
                        {selectedPoDetails.signerName ||
                          selectedPoDetails.receivedBy ||
                          'Receiving Staff'}
                      </span>
                    </div>
                    {selectedPoDetails.receivedBy && (
                      <div>
                        <span className="text-[11px] text-slate-500 block">Recorded By</span>
                        <span className="font-medium text-slate-300 print:text-slate-800">
                          {selectedPoDetails.receivedBy}
                        </span>
                      </div>
                    )}
                  </div>

                  {selectedPoDetails.signatureDataUrl && (
                    <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 print:bg-white print:border-slate-300">
                      <img
                        src={selectedPoDetails.signatureDataUrl}
                        alt={`Delivery signature by ${selectedPoDetails.signerName || 'signer'}`}
                        className="max-h-28 w-auto mx-auto object-contain print:invert"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="print-po-hide flex flex-wrap items-center justify-end gap-3 mt-6 pt-4 border-t border-slate-800">
              {selectedPoDetails.status === 'Pending' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleCancelPO(selectedPoDetails)}
                    className="px-4 py-2 bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-700/50 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Cancel PO</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMarkAsReceived(selectedPoDetails)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>Receive &amp; Sync Stock</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handlePrintPoReceipt}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedPoDetails(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DEBIT NOTE DETAILS MODAL */}
      {selectedReturnDetails && (
        <div className="fixed inset-0 z-[110] flex items-stretch sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-sm overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-2xl w-full max-w-2xl h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] overflow-y-auto p-5 sm:p-6 pb-32 sm:pb-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-4">
              <div>
                <span className="text-xs font-mono text-rose-400">
                  DEBIT NOTE • {selectedReturnDetails.debitNoteNumber}
                </span>
                <h3 className="text-lg font-bold text-white">{selectedReturnDetails.supplierName}</h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {isShopOwner && (
                  <HeaderDownloadButton
                    onClick={() => setDownloadModalTarget('return_details')}
                    isBusy={isExportBusy}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setSelectedReturnDetails(null)}
                  className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs mb-4">
              <div>
                <span className="text-slate-500 block">Date</span>
                <span className="text-white font-semibold">{selectedReturnDetails.date.slice(0, 10)}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Settlement</span>
                <span className="text-white font-semibold capitalize">
                  {selectedReturnDetails.settlementMode.replace('_', ' ')}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Reason</span>
                <span className="text-white">{selectedReturnDetails.reason}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Total Credit</span>
                <span className="text-rose-400 font-bold tabular-nums">
                  {formatMoney(selectedReturnDetails.totalReturnAmount)}
                </span>
              </div>
            </div>
            <div className="border border-slate-800 rounded-xl overflow-hidden mb-4">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3 text-right">Qty Returned</th>
                    <th className="py-2.5 px-3 text-right">Unit Cost</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {selectedReturnDetails.items.map((it, i) => (
                    <tr key={i}>
                      <td className="py-2.5 px-3 text-white font-medium">{it.productName}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{it.quantityReturned}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {formatMoney(it.unitCost)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-rose-300 font-semibold tabular-nums">
                        {formatMoney(it.totalAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedReturnDetails(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <DownloadAsModal
        isOpen={isShopOwner && downloadModalTarget !== null}
        onClose={() => setDownloadModalTarget(null)}
        subtitle={
          downloadModalTarget === 'po_details' && selectedPoDetails
            ? `${selectedPoDetails.billNumber || selectedPoDetails.poNumber} • ${selectedPoDetails.supplierName}`
            : downloadModalTarget === 'return_details' && selectedReturnDetails
            ? `${selectedReturnDetails.debitNoteNumber} • ${selectedReturnDetails.supplierName}`
            : `Purchasing Ledger`
        }
        activeAction={exportAction}
        isBusy={isExportBusy}
        actionKeys={
          downloadModalTarget === 'po_details'
            ? { excel: 'po-excel', pdf: 'po-pdf', share: 'po-share' }
            : downloadModalTarget === 'return_details'
            ? { excel: 'dn-excel', pdf: 'dn-pdf', share: 'dn-share' }
            : undefined
        }
        onExportExcel={() => {
          if (downloadModalTarget === 'po_details' && selectedPoDetails) {
            void runLockedAction('po-excel', () => {
              const po = selectedPoDetails;
              const headers = ['PO/Bill Number', 'Supplier', 'Product', 'SKU', 'Qty Ordered', 'Unit Cost', 'Total Cost'];
              const rows = po.items.map((it) => [
                po.billNumber || po.poNumber,
                po.supplierName,
                it.productName,
                it.sku,
                it.quantityOrdered,
                Number(it.unitCost || 0).toFixed(2),
                Number(it.totalCost || 0).toFixed(2),
              ]);
              const csv = [headers, ...rows]
                .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
                .join('\n');
              downloadBlobFile(csv, `${po.billNumber || po.poNumber}.csv`);
            });
          } else if (downloadModalTarget === 'return_details' && selectedReturnDetails) {
            void runLockedAction('dn-excel', () => {
              const dn = selectedReturnDetails;
              const headers = ['Debit Note #', 'Supplier', 'Product', 'SKU', 'Qty Returned', 'Unit Cost', 'Total'];
              const rows = dn.items.map((it) => [
                dn.debitNoteNumber,
                dn.supplierName,
                it.productName,
                it.sku,
                it.quantityReturned,
                Number(it.unitCost).toFixed(2),
                Number(it.totalAmount).toFixed(2),
              ]);
              const csv = [headers, ...rows]
                .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
                .join('\n');
              downloadBlobFile(csv, `${dn.debitNoteNumber}.csv`);
            });
          } else {
            handleExportPurchasingCsv();
          }
        }}
        onExportPdf={() => {
          if (downloadModalTarget === 'po_details' && selectedPoDetails) {
            void runLockedAction('po-pdf', async () => {
              const po = selectedPoDetails;
              const doc = new jsPDF();
              doc.setFillColor(15, 23, 42);
              doc.rect(0, 0, 210, 26, 'F');
              doc.setTextColor(255, 255, 255);
              doc.setFontSize(14);
              doc.setFont('helvetica', 'bold');
              doc.text(`${po.recordType === 'bill' ? 'STOCK-IN / DELIVERY RECEIPT' : 'PURCHASE ORDER'}: ${po.billNumber || po.poNumber}`, 14, 12);
              doc.setFontSize(9);
              doc.setFont('helvetica', 'normal');
              doc.setTextColor(203, 213, 225);
              doc.text(`Supplier: ${po.supplierName} | Date: ${po.orderDate} | Status: ${po.status}`, 14, 20);
              autoTable(doc, {
                startY: 32,
                head: [['Product', 'SKU', 'Qty', 'Unit Cost', 'Total Cost']],
                body: po.items.map((it) => [
                  it.productName,
                  it.sku,
                  String(it.quantityOrdered),
                  formatMoney(it.unitCost, { showDecimals: true }),
                  formatMoney(it.totalCost, { showDecimals: true }),
                ]),
                theme: 'striped',
                headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
                styles: { fontSize: 9 },
              });
              let cursorY = ((doc as any).lastAutoTable?.finalY ?? 60) + 8;
              doc.setFontSize(10);
              doc.setFont('helvetica', 'bold');
              doc.setTextColor(15, 23, 42);
              doc.text(`Total Cost: ${formatMoney(po.totalCost, { showDecimals: true })}`, 14, cursorY);
              cursorY += 7;
              if (po.notes) {
                doc.setFontSize(9);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(71, 85, 105);
                doc.text(`Notes: ${po.notes}`, 14, cursorY, { maxWidth: 180 });
                cursorY += 10;
              }
              if (po.signatureDataUrl || po.signerName || po.signedAt || po.receivedAt) {
                if (cursorY > 235) {
                  doc.addPage();
                  cursorY = 20;
                }
                doc.setDrawColor(203, 213, 225);
                doc.setFillColor(248, 250, 252);
                doc.roundedRect(14, cursorY, 182, po.signatureDataUrl ? 44 : 20, 2, 2, 'FD');
                doc.setFontSize(9);
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(15, 23, 42);
                doc.text('DELIVERY / RECEIVING SIGN-OFF', 18, cursorY + 7);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(71, 85, 105);
                const sigMeta = `Signer: ${po.signerName || po.receivedBy || 'Receiving Staff'}${
                  po.signedAt || po.receivedAt
                    ? `  |  Time: ${new Date(po.signedAt || po.receivedAt || '').toLocaleString()}`
                    : ''
                }`;
                doc.text(sigMeta, 18, cursorY + 13);
                if (po.signatureDataUrl) {
                  const darkInkSig = await convertSignatureForWhitePaperPdf(po.signatureDataUrl);
                  doc.addImage(darkInkSig, 'PNG', 18, cursorY + 16, 75, 24);
                }
              }
              doc.save(`${po.billNumber || po.poNumber}.pdf`);
            });
          } else if (downloadModalTarget === 'return_details' && selectedReturnDetails) {
            void runLockedAction('dn-pdf', () => {
              const dn = selectedReturnDetails;
              const doc = new jsPDF();
              doc.setFillColor(15, 23, 42);
              doc.rect(0, 0, 210, 26, 'F');
              doc.setTextColor(255, 255, 255);
              doc.setFontSize(14);
              doc.setFont('helvetica', 'bold');
              doc.text(`DEBIT NOTE: ${dn.debitNoteNumber}`, 14, 12);
              doc.setFontSize(9);
              doc.setFont('helvetica', 'normal');
              doc.setTextColor(203, 213, 225);
              doc.text(`Supplier: ${dn.supplierName} | Date: ${dn.date.slice(0, 10)} | Reason: ${dn.reason}`, 14, 20);
              autoTable(doc, {
                startY: 32,
                head: [['Product', 'SKU', 'Qty Returned', 'Unit Cost', 'Credit Total']],
                body: dn.items.map((it) => [
                  it.productName,
                  it.sku,
                  String(it.quantityReturned),
                  formatMoney(it.unitCost, { showDecimals: true }),
                  formatMoney(it.totalAmount, { showDecimals: true }),
                ]),
                theme: 'striped',
                headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
              });
              doc.save(`${dn.debitNoteNumber}.pdf`);
            });
          } else {
            handleExportPurchasingPdf();
          }
        }}
        onShare={() => {
          if (downloadModalTarget === 'po_details' && selectedPoDetails) {
            void runLockedAction('po-share', async () => {
              const po = selectedPoDetails;
              const lines = po.items
                .map((it) => `• ${it.productName} (${it.quantityOrdered} × ${formatMoney(it.unitCost)}) = ${formatMoney(it.totalCost)}`)
                .join('\n');
              const text = `*Purchase ${po.recordType === 'bill' ? 'Bill' : 'Order'} ${po.billNumber || po.poNumber}*\nSupplier: ${po.supplierName}\nStatus: ${po.status}\nDate: ${po.orderDate}\n\n${lines}\n\n*Total Cost:* ${formatMoney(po.totalCost)}`;
              await triggerNativeOrWhatsAppShare({ title: `Purchase ${po.billNumber || po.poNumber}`, text });
            });
          } else if (downloadModalTarget === 'return_details' && selectedReturnDetails) {
            void runLockedAction('dn-share', async () => {
              const dn = selectedReturnDetails;
              const lines = dn.items
                .map((it) => `• ${it.productName} (${it.quantityReturned} × ${formatMoney(it.unitCost)}) = ${formatMoney(it.totalAmount)}`)
                .join('\n');
              const text = `*Debit Note ${dn.debitNoteNumber}*\nSupplier: ${dn.supplierName}\nReason: ${dn.reason}\n\n${lines}\n\n*Total Credit:* ${formatMoney(dn.totalReturnAmount)}`;
              await triggerNativeOrWhatsAppShare({ title: `Debit Note ${dn.debitNoteNumber}`, text });
            });
          } else {
            handleSharePurchasing();
          }
        }}
      />

      {/* QR & BARCODE SCANNER FOR STOCK-INS & PURCHASE ORDERS */}
      {showBarcodeScannerModal && (
        <BarcodeScannerModal
          onScan={handleScanCodeInCreateModal}
          onClose={() => {
            setShowBarcodeScannerModal(false);
            setScannerTargetLineIndex(null);
          }}
          sampleBarcodes={products.slice(0, 8).map((p) => ({
            name: canSeeBuyingPrices ? `${p.name} (${formatMoney(p.costPrice || p.buyingPrice || 0)})` : p.name,
            barcode: p.barcode || p.sku,
          }))}
          products={products}
          mode="stocktake"
          defaultContinuous={scannerTargetLineIndex === null}
          title={
            createMode === 'bill'
              ? 'Scan QR for Stock-In'
              : 'Scan QR for Order'
          }
          subtitle="Scan product QR code to add or create catalog item"
        />
      )}

      {/* QUICK + NEW CATALOG ITEM MODAL (PRE-FILLED WITH SEARCH TEXT & COST PRICE) */}
      {showQuickAddProductModal && (
        <AddEditProductModal
          isOpen={showQuickAddProductModal}
          onClose={() => {
            setShowQuickAddProductModal(false);
            setQuickAddLineIndex(null);
          }}
          products={products}
          categories={categories}
          suppliers={suppliers}
          currentUser={currentUser}
          activeStoreId={activeStoreId}
          businessType={businessType}
          businessTypes={businessTypes}
          customBusinessLines={customBusinessLines}
          initialName={quickAddPrefill.name}
          initialCostPrice={quickAddPrefill.costPrice}
          initialBarcode={quickAddPrefill.barcode}
          defaultSupplierId={newPoSupplierId || undefined}
          onSaveProduct={(prod) => handleQuickProductSaved(prod)}
          onAddSupplier={(sup) => persistSupplierUpdate(sup)}
          onOpenCategoryManager={onOpenCategoryManager}
          onSelectExistingProduct={(existingProd) => {
            const targetIdx = quickAddLineIndex;
            const cost = existingProd.costPrice || existingProd.buyingPrice || 0;
            if (targetIdx !== null && targetIdx < poItems.length) {
              setPoItems((prev) =>
                prev.map((line, i) =>
                  i === targetIdx
                    ? { ...line, productId: existingProd.id, unitCost: cost > 0 ? cost : line.unitCost }
                    : line
                )
              );
              setProductSearchQueries((prev) => ({ ...prev, [targetIdx]: existingProd.name }));
            } else {
              const nextIdx = poItems.length;
              setPoItems((prev) => [
                ...prev,
                { rowKey: createPoRowKey(), productId: existingProd.id, quantityOrdered: 1, unitCost: cost },
              ]);
              setProductSearchQueries((prev) => ({ ...prev, [nextIdx]: existingProd.name }));
            }
            setShowQuickAddProductModal(false);
            setQuickAddLineIndex(null);
          }}
        />
      )}
    </div>
  );
};
