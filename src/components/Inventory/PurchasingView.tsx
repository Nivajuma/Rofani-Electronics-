import React, { useState, useMemo } from 'react';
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
} from '../../types';
import { useCurrency } from '../../utils/currency';
import { useItemSettings } from '../../utils/itemSettings';
import { findDuplicateSupplier } from '../../utils/deduplicate';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  useExportShareLock,
  downloadBlobFile,
  triggerNativeOrWhatsAppShare,
} from '../../utils/useExportShareLock';
import { HeaderDownloadButton, DownloadAsModal } from '../Common/DownloadAsModal';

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
    options?: { skipBalanceDeduction?: boolean }
  ) => void;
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
  currentUser,
  activeStoreId,
  onSavePurchaseOrder,
  onDeletePurchaseOrder,
  onProcessPurchaseReturn,
  onDeletePurchaseReturn,
  onRecordSupplierPayment,
}) => {
  const { symbol, formatMoney } = useCurrency();
  const { activeAction: exportAction, isBusy: isExportBusy, runLockedAction } = useExportShareLock();
  const [downloadModalTarget, setDownloadModalTarget] = useState<'list' | 'po_details' | 'return_details' | null>(null);
  const [itemSettings] = useItemSettings(activeStoreId);
  const showImageUI = itemSettings.enableProductImages;
  const autoZeroMargin = itemSettings.autoSetSellingPriceZeroMargin;

  const [subTab, setSubTab] = useState<PurchasingSubTab>('pos_list');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Pending' | 'Received' | 'Cancelled'>('all');
  const [formBannerError, setFormBannerError] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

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

  // New PO / Purchase Bill Form State
  const [newPoSupplierId, setNewPoSupplierId] = useState('');
  const [newBillNumber, setNewBillNumber] = useState('');
  const [newBillPaymentStatus, setNewBillPaymentStatus] = useState<'Paid' | 'Partial' | 'Unpaid'>('Paid');
  const [newBillAmountPaid, setNewBillAmountPaid] = useState('');
  const [newBillPaymentMethod, setNewBillPaymentMethod] = useState<PaymentMethod>('mpesa');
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
  const [poItems, setPoItems] = useState<
    { productId: string; quantityOrdered: number; unitCost: number }[]
  >([]);

  // Product Autocomplete Search States per Line Item
  const [productSearchQueries, setProductSearchQueries] = useState<{ [index: number]: string }>({});
  const [openProductDropdown, setOpenProductDropdown] = useState<number | null>(null);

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

  const filteredSuppliers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.contactPerson || '').toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q)
    );
  }, [suppliers, searchTerm]);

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

  // Add Item to New PO / Bill
  const handleAddPoItemLine = () => {
    if (products.length === 0) return;
    const firstProd = products[0];
    setPoItems((prev) => [
      ...prev,
      {
        productId: firstProd.id,
        quantityOrdered: 10,
        unitCost: firstProd.costPrice || firstProd.buyingPrice || 1000,
      },
    ]);
  };

  const handleUpdatePoItemLine = (
    index: number,
    field: 'productId' | 'quantityOrdered' | 'unitCost',
    value: any
  ) => {
    setPoItems((prev) => {
      const updated = [...prev];
      if (field === 'productId') {
        const prod = products.find((p) => p.id === value);
        updated[index] = {
          ...updated[index],
          productId: value,
          unitCost: prod ? prod.costPrice || prod.buyingPrice || 1000 : updated[index].unitCost,
        };
      } else {
        updated[index] = {
          ...updated[index],
          [field]: Number(value) >= 0 ? Number(value) : 0,
        };
      }
      return updated;
    });
  };

  const handleRemovePoItemLine = (index: number) => {
    setPoItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const openCreateModal = (mode: 'po' | 'bill') => {
    setFormBannerError(null);
    setCreateMode(mode);
    setNewBillNumber(
      mode === 'bill'
        ? `BILL-${new Date().getFullYear()}-${String(purchaseBills.length + 101).padStart(3, '0')}`
        : ''
    );
    setNewBillPaymentStatus('Paid');
    setNewBillAmountPaid('');
    setNewBillPaymentMethod('mpesa');
    setPoItems(
      products.length > 0
        ? [
            {
              productId: products[0].id,
              quantityOrdered: 10,
              unitCost: products[0].costPrice || products[0].buyingPrice || 1000,
            },
          ]
        : []
    );
    setProductSearchQueries({});
    setShowCreatePoModal(true);
  };

  // Submit New Purchase Order OR Purchase Bill
  const handleSaveNewPO = (e: React.FormEvent) => {
    e.preventDefault();
    setFormBannerError(null);
    if (!newPoSupplierId) {
      setFormBannerError('Please select a supplier before saving.');
      return;
    }
    if (poItems.length === 0) {
      setFormBannerError('Please add at least one product line item.');
      return;
    }

    const supplier = suppliers.find((s) => s.id === newPoSupplierId);
    const supplierName = supplier ? supplier.name : 'Unknown Supplier';

    const orderItems: PurchaseOrderItem[] = poItems.map((line) => {
      const prod = products.find((p) => p.id === line.productId);
      return {
        productId: line.productId,
        productName: prod ? prod.name : 'Unknown Product',
        sku: prod ? prod.sku : 'SKU-GEN',
        imageUrl: prod ? prod.imageUrl : undefined,
        quantityOrdered: line.quantityOrdered,
        quantityReceived: createMode === 'bill' ? line.quantityOrdered : 0,
        unitCost: line.unitCost,
        totalCost: line.quantityOrdered * line.unitCost,
      };
    });

    const totalCost = orderItems.reduce((sum, item) => sum + item.totalCost, 0);
    const nowIso = new Date().toISOString();
    const isBill = createMode === 'bill';
    const docNum = isBill
      ? newBillNumber.trim() || `BILL-${new Date().getFullYear()}-${String(purchaseBills.length + 101).padStart(3, '0')}`
      : `PO-${new Date().getFullYear()}-${String(regularPOs.length + 101).padStart(3, '0')}`;

    const amountPaid = isBill
      ? newBillPaymentStatus === 'Paid'
        ? totalCost
        : newBillPaymentStatus === 'Partial'
        ? Math.min(totalCost, Math.max(0, Number(newBillAmountPaid) || 0))
        : 0
      : 0;
    const balanceDue = Math.max(0, totalCost - amountPaid);

    const newPO: PurchaseOrder = {
      id: `${isBill ? 'bill' : 'po'}-${Date.now()}`,
      poNumber: docNum,
      ...(isBill ? { billNumber: docNum, recordType: 'bill' as const } : { recordType: 'po' as const }),
      supplierId: newPoSupplierId,
      supplierName,
      orderDate: nowIso.slice(0, 10),
      expectedDeliveryDate: newPoExpectedDate,
      status: isBill ? 'Received' : 'Pending',
      ...(isBill
        ? {
            paymentStatus: balanceDue <= 0 ? 'Paid' : amountPaid > 0 ? 'Partial' : 'Unpaid',
            amountPaid,
            balanceDue,
            paymentMethod: newBillPaymentMethod,
            receivedAt: nowIso,
            receivedBy: currentUser.name,
          }
        : {}),
      items: orderItems,
      totalCost,
      notes: newPoNotes.trim() || undefined,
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

    if (isBill && balanceDue > 0) {
      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === newPoSupplierId
            ? {
                ...s,
                currentBalanceDue: (s.currentBalanceDue || 0) + balanceDue,
                totalSuppliedValue: (s.totalSuppliedValue || 0) + totalCost,
                updatedAt: nowIso,
              }
            : s
        )
      );
    } else if (isBill) {
      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === newPoSupplierId
            ? {
                ...s,
                totalSuppliedValue: (s.totalSuppliedValue || 0) + totalCost,
                updatedAt: nowIso,
              }
            : s
        )
      );
    }

    if (isBill && amountPaid > 0 && onRecordSupplierPayment) {
      onRecordSupplierPayment(
        newPoSupplierId,
        amountPaid,
        newBillPaymentMethod,
        docNum,
        `Purchase Bill ${docNum} upfront settlement`,
        { skipBalanceDeduction: true }
      );
    }

    setShowCreatePoModal(false);
    setNewPoSupplierId('');
    setPoItems([]);
    setNewPoNotes('');
    setStatusFeedback(
      isBill
        ? `Purchase Bill ${docNum} saved & synced ${orderItems.length} item(s) to inventory.`
        : `Purchase Order ${docNum} created.`
    );
  };

  // Mark PO as Received -> Automate Stock Inflow Sync
  const executeMarkAsReceived = (po: PurchaseOrder) => {
    const nowIso = new Date().toISOString();
    const updatedOrder: PurchaseOrder = {
      ...po,
      status: 'Received',
      receivedAt: nowIso,
      receivedBy: currentUser.name,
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
    setConfirmDialog({
      title: `Receive ${po.poNumber}?`,
      message: `This will add all ${po.items.length} item(s) from ${po.supplierName} into store stock and update buying cost prices.`,
      confirmLabel: 'Receive & Sync Stock',
      variant: 'emerald',
      onConfirm: () => {
        executeMarkAsReceived(po);
        setConfirmDialog(null);
      },
    });
  };

  const handleDeletePO = (po: PurchaseOrder) => {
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

    if (onRecordSupplierPayment) {
      onRecordSupplierPayment(
        payOutSupplierId,
        amt,
        payOutMethod,
        payOutRef.trim() || undefined,
        payOutNotes.trim() || undefined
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
    };

    setSuppliers((prev) => [newSup, ...prev]);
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
            <span>Supply Chain & Purchasing</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Purchase Bills, Orders, Payment-Out & Debit Notes
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Record supplier bills, track purchase orders, issue debit note returns, and settle payables.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <HeaderDownloadButton
            onClick={() => setDownloadModalTarget('list')}
            isBusy={isExportBusy}
          />
          <button
            type="button"
            onClick={() => openCreateModal('bill')}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl shadow transition-all text-xs cursor-pointer"
          >
            <Receipt className="w-4 h-4" />
            <span>+ Purchase Bill</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFormBannerError(null);
              setPayOutSupplierId(suppliers[0]?.id || '');
              setShowPaymentOutModal(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-amber-600 hover:bg-amber-500 text-white font-semibold rounded-xl shadow transition-all text-xs cursor-pointer"
          >
            <CreditCard className="w-4 h-4" />
            <span>Payment - Out</span>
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
            onClick={() => openCreateModal('po')}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl shadow-lg transition-all text-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Purchase Order</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase">Pending Orders</span>
            <span className="p-2 bg-amber-500/10 text-amber-400 rounded-xl">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold text-white mt-3 tabular-nums">
            {totalPendingCount} POs
          </div>
          <p className="text-xs text-slate-400 mt-1 font-mono">
            Value: {formatMoney(totalActivePOs)}
          </p>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase">Received Stock & Bills</span>
            <span className="p-2 bg-emerald-500/10 text-emerald-400 rounded-xl">
              <CheckCircle className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold text-white mt-3 tabular-nums">
            {formatMoney(totalReceivedValue)}
          </div>
          <p className="text-xs text-emerald-400 mt-1">
            {purchaseBills.length} direct bill(s) synced
          </p>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase">Supplier Payables Due</span>
            <span className="p-2 bg-blue-500/10 text-blue-400 rounded-xl">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold text-white mt-3 tabular-nums">
            {formatMoney(totalPayablesDue)}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Across {suppliers.length} supplier account(s)
          </p>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase">Debit Note Returns</span>
            <span className="p-2 bg-rose-500/10 text-rose-400 rounded-xl">
              <RotateCcw className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold text-white mt-3 tabular-nums">
            {formatMoney(totalReturnValue)}
          </div>
          <p className="text-xs text-rose-300 mt-1">
            {purchaseReturns.length} purchase return(s) logged
          </p>
        </div>
      </div>

      {/* Sub-Tab Navigation & Filter Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-900/80 border border-slate-800 rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'pos_list' as const, label: `Purchase Orders (${regularPOs.length})` },
            { id: 'purchase_bills' as const, label: `Purchase Bills (${purchaseBills.length})` },
            { id: 'payment_out' as const, label: `Payment - Out (${supplierPayOuts.length})` },
            { id: 'purchase_returns' as const, label: `Purchase Return / Debit Note (${purchaseReturns.length})` },
            { id: 'suppliers' as const, label: `Suppliers (${suppliers.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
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
        </div>
      </div>

      {/* Main Content Area */}
      {subTab === 'pos_list' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
          {filteredPOs.length === 0 ? (
            <div className="p-12 text-center">
              <Package className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <h3 className="text-lg font-medium text-white">No Purchase Orders Found</h3>
              <p className="text-sm text-slate-400 mt-1">
                Create a purchase order to start tracking supplier restock inflows.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400 text-xs uppercase tracking-wider">
                    <th className="py-3 px-4">PO Number</th>
                    <th className="py-3 px-4">Supplier Name</th>
                    <th className="py-3 px-4">Order Date</th>
                    <th className="py-3 px-4">Expected Delivery</th>
                    <th className="py-3 px-4">Total Cost</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-sm">
                  {filteredPOs.map((po) => {
                    const isReceived = po.status === 'Received';
                    const isCancelled = po.status === 'Cancelled';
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
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${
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
                            <button
                              type="button"
                              onClick={() => setSelectedPoDetails(po)}
                              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                            >
                              View
                            </button>
                            {!isReceived && !isCancelled && (
                              <button
                                type="button"
                                onClick={() => handleMarkAsReceived(po)}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle className="w-3 h-3" />
                                <span>Receive</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeletePO(po)}
                              className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                              title="Delete PO"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'purchase_bills' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
          {filteredBills.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <h3 className="text-lg font-medium text-white">No Purchase Bills Recorded</h3>
              <p className="text-sm text-slate-400 mt-1">
                Record direct supplier invoices to receive stock immediately and track unpaid balances.
              </p>
              <button
                type="button"
                onClick={() => openCreateModal('bill')}
                className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                + Record Purchase Bill
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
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
                          {bill.billNumber || bill.poNumber}
                        </td>
                        <td className="py-3 px-4 text-white font-medium">{bill.supplierName}</td>
                        <td className="py-3 px-4 text-slate-400 tabular-nums">{bill.orderDate}</td>
                        <td className="py-3 px-4 text-right font-semibold text-white tabular-nums">
                          {formatMoney(bill.totalCost)}
                        </td>
                        <td className="py-3 px-4 text-right text-emerald-400 tabular-nums">
                          {formatMoney(bill.amountPaid ?? bill.totalCost)}
                        </td>
                        <td className="py-3 px-4 text-right text-amber-400 font-semibold tabular-nums">
                          {formatMoney(bal)}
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
                            {bal > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayOutSupplierId(bill.supplierId);
                                  setPayOutBillId(bill.id);
                                  setPayOutAmount(String(bal));
                                  setPayOutRef(bill.billNumber || bill.poNumber);
                                  setShowPaymentOutModal(true);
                                }}
                                className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
                              >
                                Pay Out
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeletePO(bill)}
                              className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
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
                onClick={() => {
                  setPayOutSupplierId(suppliers[0]?.id || '');
                  setShowPaymentOutModal(true);
                }}
                className="mt-4 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                + Record Payment - Out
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
            <div className="overflow-x-auto">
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
          )}
        </div>
      )}

      {subTab === 'suppliers' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSuppliers.map((sup) => (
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
                  <span className="text-amber-400 font-bold tabular-nums">
                    {formatMoney(sup.currentBalanceDue || 0)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPayOutSupplierId(sup.id);
                      setPayOutAmount(sup.currentBalanceDue ? String(sup.currentBalanceDue) : '');
                      setShowPaymentOutModal(true);
                    }}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Pay Out
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* INLINE CONFIRMATION DIALOG */}
      {confirmDialog && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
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

      {/* CREATE PURCHASE ORDER OR PURCHASE BILL MODAL */}
      {showCreatePoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 pb-20">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-6">
              <div>
                <h2 className="text-xl font-bold text-white">
                  {createMode === 'bill' ? 'Record Supplier Purchase Bill' : 'Create Purchase Order'}
                </h2>
                <p className="text-xs text-slate-400">
                  {createMode === 'bill'
                    ? 'Receive stock immediately with invoice/payment status.'
                    : 'Order inventory items from registered suppliers.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreatePoModal(false)}
                className="p-2 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveNewPO} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Select Supplier *
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      value={newPoSupplierId}
                      onChange={(e) => setNewPoSupplierId(e.target.value)}
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value="">-- Choose Supplier --</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.phone})
                        </option>
                      ))}
                    </select>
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
                      Supplier Bill / Invoice Number *
                    </label>
                    <input
                      type="text"
                      value={newBillNumber}
                      onChange={(e) => setNewBillNumber(e.target.value)}
                      required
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

              {createMode === 'bill' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-950/70 p-3 rounded-xl border border-slate-800">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Payment Status
                    </label>
                    <select
                      value={newBillPaymentStatus}
                      onChange={(e) => setNewBillPaymentStatus(e.target.value as any)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white"
                    >
                      <option value="Paid">Paid in Full</option>
                      <option value="Partial">Partial Payment</option>
                      <option value="Unpaid">Credit / Unpaid</option>
                    </select>
                  </div>
                  {newBillPaymentStatus === 'Partial' && (
                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">
                        Amount Paid ({symbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={newBillAmountPaid}
                        onChange={(e) => setNewBillAmountPaid(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white tabular-nums"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Payment Method
                    </label>
                    <select
                      value={newBillPaymentMethod}
                      onChange={(e) => setNewBillPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white"
                    >
                      <option value="mpesa">M-Pesa</option>
                      <option value="cash">Cash</option>
                      <option value="cheque">Cheque / Bank</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Order Line Items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">Line Items</h3>
                  <button
                    type="button"
                    onClick={handleAddPoItemLine}
                    className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                {poItems.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-4 text-center border border-dashed border-slate-800 rounded-xl">
                    No items added yet. Click Add Item above.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {poItems.map((line, idx) => {
                      const lineTotal = line.quantityOrdered * line.unitCost;
                      const selectedProd = products.find((p) => p.id === line.productId);
                      const query =
                        productSearchQueries[idx] !== undefined
                          ? productSearchQueries[idx]
                          : selectedProd
                          ? selectedProd.name
                          : '';
                      const filteredProducts = products.filter(
                        (p) =>
                          p.name.toLowerCase().includes((query || '').toLowerCase()) ||
                          (p.sku && p.sku.toLowerCase().includes((query || '').toLowerCase()))
                      );

                      return (
                        <div
                          key={idx}
                          className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2 relative"
                        >
                          <div className="flex flex-col sm:flex-row items-center gap-3 relative">
                            {showImageUI && (
                              <div className="w-10 h-10 rounded-lg bg-slate-900 border border-slate-800 overflow-hidden flex items-center justify-center shrink-0">
                                {selectedProd?.imageUrl ? (
                                  <img
                                    src={selectedProd.imageUrl}
                                    alt={selectedProd.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Package className="w-5 h-5 text-slate-500" />
                                )}
                              </div>
                            )}
                            <div className="flex-1 w-full relative">
                              <label className="block text-[10px] text-slate-400 mb-1">
                                Product (Search Name / SKU)
                              </label>
                              <div className="relative">
                                <input
                                  type="text"
                                  value={query}
                                  onFocus={() => {
                                    setOpenProductDropdown(idx);
                                    setProductSearchQueries((prev) => ({ ...prev, [idx]: '' }));
                                  }}
                                  onChange={(e) => {
                                    setProductSearchQueries((prev) => ({ ...prev, [idx]: e.target.value }));
                                    setOpenProductDropdown(idx);
                                  }}
                                  placeholder="Search product or SKU..."
                                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white pr-7"
                                />
                                <Search className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500 pointer-events-none" />
                              </div>

                              {openProductDropdown === idx && (
                                <div className="absolute left-0 right-0 top-full mt-1 bg-slate-900 border border-slate-700 rounded-lg shadow-2xl z-50 max-h-48 overflow-y-auto">
                                  {filteredProducts.length === 0 ? (
                                    <div className="p-2 text-[11px] text-slate-400 text-center">
                                      No products found
                                    </div>
                                  ) : (
                                    filteredProducts.map((p) => (
                                      <div
                                        key={p.id}
                                        onClick={() => {
                                          handleUpdatePoItemLine(idx, 'productId', p.id);
                                          setProductSearchQueries((prev) => ({ ...prev, [idx]: p.name }));
                                          setOpenProductDropdown(null);
                                        }}
                                        className="px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer flex items-center justify-between border-b border-slate-800/50 last:border-0"
                                      >
                                        <div>
                                          <span className="font-medium text-white">{p.name}</span>
                                          <span className="text-[10px] text-slate-400 block font-mono">
                                            SKU: {p.sku}
                                          </span>
                                        </div>
                                        <span className="text-[10px] text-emerald-400 font-mono">
                                          Stock: {p.stockQuantity || p.stock || 0}
                                        </span>
                                      </div>
                                    ))
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="w-24">
                              <label className="block text-[10px] text-slate-400 mb-1">Qty</label>
                              <input
                                type="number"
                                min="1"
                                value={line.quantityOrdered === 0 ? '' : line.quantityOrdered}
                                onChange={(e) =>
                                  handleUpdatePoItemLine(idx, 'quantityOrdered', e.target.value)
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
                                value={line.unitCost === 0 ? '' : line.unitCost}
                                onChange={(e) =>
                                  handleUpdatePoItemLine(idx, 'unitCost', e.target.value)
                                }
                                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white tabular-nums"
                              />
                            </div>

                            <div className="w-28 text-right">
                              <label className="block text-[10px] text-slate-400 mb-1">Total</label>
                              <div className="text-xs font-bold text-emerald-400 pt-1.5 tabular-nums">
                                {formatMoney(lineTotal)}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRemovePoItemLine(idx)}
                              className="p-2 text-slate-500 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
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
                  onChange={(e) => setNewPoNotes(e.target.value)}
                  placeholder="Delivery notes, supplier invoice memo..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-800">
                <div className="text-sm font-bold text-white tabular-nums">
                  Total:{' '}
                  <span className="text-emerald-400">
                    {formatMoney(poItems.reduce((s, l) => s + l.quantityOrdered * l.unitCost, 0))}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCreatePoModal(false)}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={`px-6 py-2 text-white rounded-xl text-sm font-semibold shadow-lg cursor-pointer ${
                      createMode === 'bill'
                        ? 'bg-blue-600 hover:bg-blue-500'
                        : 'bg-emerald-600 hover:bg-emerald-500'
                    }`}
                  >
                    {createMode === 'bill' ? 'Save Bill & Receive Stock' : 'Submit Purchase Order'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PAYMENT - OUT MODAL */}
      {showPaymentOutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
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
                    onChange={(e) => setPayOutMethod(e.target.value as PaymentMethod)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
                  >
                    <option value="mpesa">M-Pesa</option>
                    <option value="cash">Cash</option>
                    <option value="cheque">Cheque / Bank</option>
                  </select>
                </div>
              </div>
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
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-5">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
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

      {/* PO / BILL DETAILS MODAL */}
      {selectedPoDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-4">
              <div>
                <span className="text-xs font-mono text-emerald-400">
                  {selectedPoDetails.billNumber || selectedPoDetails.poNumber}
                </span>
                <h3 className="text-lg font-bold text-white">{selectedPoDetails.supplierName}</h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <HeaderDownloadButton
                  onClick={() => setDownloadModalTarget('po_details')}
                  isBusy={isExportBusy}
                />
                <button
                  type="button"
                  onClick={() => setSelectedPoDetails(null)}
                  className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-300">
              <div className="grid grid-cols-2 gap-4 bg-slate-950 p-4 rounded-xl border border-slate-800">
                <div>
                  <span className="text-xs text-slate-500 block">Order / Bill Date</span>
                  <span className="font-medium text-white">{selectedPoDetails.orderDate}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Expected Delivery</span>
                  <span className="font-medium text-white">
                    {selectedPoDetails.expectedDeliveryDate}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Status</span>
                  <span className="font-semibold text-emerald-400">{selectedPoDetails.status}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Total Cost</span>
                  <span className="font-semibold text-white tabular-nums">
                    {formatMoney(selectedPoDetails.totalCost)}
                  </span>
                </div>
              </div>

              <div className="border border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3 text-right">Qty</th>
                      <th className="py-2.5 px-3 text-right">Unit Cost</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {selectedPoDetails.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 px-3 font-medium text-white">
                          {item.productName}
                          <div className="text-[10px] text-slate-500 font-mono">SKU: {item.sku}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{item.quantityOrdered}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">
                          {formatMoney(item.unitCost)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-white tabular-nums">
                          {formatMoney(item.totalCost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selectedPoDetails.notes && (
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-xs text-slate-500 block mb-1">Notes</span>
                  <p className="text-xs text-slate-300">{selectedPoDetails.notes}</p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 mt-6 pt-4 border-t border-slate-800">
              {selectedPoDetails.status === 'Pending' && (
                <button
                  type="button"
                  onClick={() => handleMarkAsReceived(selectedPoDetails)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>Mark as Received (Sync Stock)</span>
                </button>
              )}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-4">
              <div>
                <span className="text-xs font-mono text-rose-400">
                  DEBIT NOTE • {selectedReturnDetails.debitNoteNumber}
                </span>
                <h3 className="text-lg font-bold text-white">{selectedReturnDetails.supplierName}</h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <HeaderDownloadButton
                  onClick={() => setDownloadModalTarget('return_details')}
                  isBusy={isExportBusy}
                />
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
        isOpen={downloadModalTarget !== null}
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
            void runLockedAction('po-pdf', () => {
              const po = selectedPoDetails;
              const doc = new jsPDF();
              doc.setFillColor(15, 23, 42);
              doc.rect(0, 0, 210, 26, 'F');
              doc.setTextColor(255, 255, 255);
              doc.setFontSize(14);
              doc.setFont('helvetica', 'bold');
              doc.text(`${po.recordType === 'bill' ? 'PURCHASE BILL' : 'PURCHASE ORDER'}: ${po.billNumber || po.poNumber}`, 14, 12);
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
    </div>
  );
};
