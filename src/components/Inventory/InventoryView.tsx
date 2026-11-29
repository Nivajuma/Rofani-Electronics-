import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Package,
  Plus,
  Search,
  AlertTriangle,
  AlertCircle,
  Barcode,
  Printer,
  Edit2,
  Trash2,
  Filter,
  Sparkles,
  Wand2,
  X,
  Layers,
  ChevronRight,
  ChevronLeft,
  FileSpreadsheet,
  Download,
  List,
  LayoutGrid,
  Camera,
  Upload,
  Loader2,
  Image as ImageIcon,
  History,
  ArrowRightLeft,
  Building2,
  RefreshCw,
  Video,
  VideoOff,
  FolderTree,
  ChevronDown,
  ChevronUp,
  Tag,
  Percent,
  Eye,
  ZoomIn,
  Check,
  Images,
  Smartphone,
  Star,
  Zap,
  Gem,
  TrendingUp,
  DollarSign,
  Award,
  ShieldAlert,
  Save,
  Flame,
  Activity,
  QrCode,
  SlidersHorizontal,
  Truck,
  Calendar,
  RotateCcw,
  ArrowDown,
  ArrowUp,
  CheckSquare,
  GitMerge
} from 'lucide-react';
import { Product, Supplier, BarcodeScanLog, User, Transaction, RestockRecord, BusinessTypeId } from '../../types';
import { DEFAULT_BUSINESS_TYPE, getBusinessTypeConfig } from '../../utils/businessTypes';
import { generateAutoBarcode, printBarcodeLabels, printBatchBarcodes } from '../../utils/barcode';
import { calculateProfitMargin } from '../../utils/margin';
import { canDeleteInventory, canEditInventory, hasWorkerPermission } from '../../utils/permissions';
import { SpreadsheetImportModal } from './SpreadsheetImportModal';
import { ExcelSpreadsheetView } from './ExcelSpreadsheetView';
import { StockDensityHeatmap } from './StockDensityHeatmap';
import { ImageGeneratorModal } from './ImageGeneratorModal';
import { ProductQrCodeModal } from './ProductQrCodeModal';
import { ItemAuditMiniPage } from './ItemAuditMiniPage';
import {
  detectDuplicateProducts,
  deduplicateProducts,
  mergeProductGroup,
  DuplicateGroup,
} from '../../utils/deduplicate';
import { optimizeImageFile, optimizeImageDataUrl } from '../../utils/imageOptimizer';
import {
  isRateLimitTextOrStatus,
  parseAiHttpResponse,
  RATE_LIMIT_SCANNER_MESSAGE,
} from '../../utils/aiErrorHandling';
import { BarcodeScanHistoryModal, BarcodeScanHistoryView } from './BarcodeScanHistoryModal';
import { computeProductsPerformance, computePerformanceSummary, ProductPerformanceInfo } from '../../utils/salesPerformance';
import { useShopProtectionSettings, evaluateProductExpiry } from '../../utils/shopProtectionSettings';
import { useItemSettings } from '../../utils/itemSettings';
import {
  findConflictingProductWithImage,
  detectRepeatedItemPhotos,
  resolveRepeatedCatalogPhotos
} from '../../utils/productImages';
import { PredictiveRestockModal } from './PredictiveRestockModal';
import { calculateReplenishmentPlan } from '../../utils/replenishment';
import { AiReceiptScannerModal } from '../POS/AiReceiptScannerModal';
import { safeGetJSON, safeSetJSON } from '../../utils/safeStorage';
import { batchSaveProductsToCloud } from '../../lib/cloudSync';
import { LowStockTrendsCard } from './LowStockTrendsCard';
import { BulkEditProductsModal } from './BulkEditProductsModal';
import { InventoryAuditorModal } from './InventoryAuditorModal';
import { useI18n } from '../../utils/i18n';
import { useCurrency } from '../../utils/currency';
import { useExportShareLock } from '../../utils/useExportShareLock';
import { DownProgressLabel } from '../Common/ExportShareBar';

interface InventoryViewProps {
  products: Product[];
  categories: any[];
  suppliers: Supplier[];
  transactions?: Transaction[];
  onSaveProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onBatchDeleteProducts?: (productIds: string[], summaryLabel?: string) => Promise<void> | void;
  onBatchImportProducts?: (importedProducts: Product[], replaceExisting: boolean) => void;
  onBatchUpdateProducts?: (updatedProducts: Product[], summaryLabel?: string) => Promise<void> | void;
  onMergeAndDeleteProducts?: (
    updatedPrimaries: Product[],
    removedProductIds: string[],
    summaryLabel?: string
  ) => Promise<void> | void;
  onAddSupplier?: (supplier: Supplier) => void;
  initialShowLowStockOnly?: boolean;
  onViewProductHistory?: (product: Product) => void;
  onOpenStoreManagerModal?: () => void;
  currentUser?: User;
  allUsers?: User[];
  scanLogs?: BarcodeScanLog[];
  onRecordScanLog?: (log: BarcodeScanLog) => void;
  onClearScanLogs?: () => void;
  storeName?: string;
  onOpenAiAssistantWithPrompt?: (prompt: string) => void;
  restockRecords?: RestockRecord[];
  onAddRestock?: (
    productId: string,
    quantityAdded: number,
    unitCost: number,
    supplierName: string,
    batchNo: string,
    notes: string
  ) => void;
  onAdjustStockQuantity?: (productId: string, newQuantity: number, reason: string) => void;
  onOpenItemAuditMiniPage?: (product: Product) => void;
  onOpenCategoryManager?: () => void;
  activeStoreId?: string;
  businessType?: BusinessTypeId;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  products,
  categories,
  suppliers,
  transactions = [],
  onSaveProduct,
  onDeleteProduct,
  onBatchDeleteProducts,
  onBatchImportProducts,
  onBatchUpdateProducts,
  onMergeAndDeleteProducts,
  onAddSupplier,
  initialShowLowStockOnly = false,
  onViewProductHistory,
  onOpenStoreManagerModal,
  currentUser = {
    id: 'usr-1',
    name: 'John Doe (Admin)',
    role: 'Admin',
    email: 'admin@rofani.co.ke',
    pin: '1234',
  },
  allUsers = [],
  scanLogs = [],
  onRecordScanLog = () => {},
  onClearScanLogs = () => {},
  storeName = 'Rofani POS',
  onOpenAiAssistantWithPrompt,
  restockRecords = [],
  onAddRestock,
  onAdjustStockQuantity,
  onOpenItemAuditMiniPage,
  onOpenCategoryManager,
  activeStoreId,
  businessType = DEFAULT_BUSINESS_TYPE,
}) => {
  const { dir, t } = useI18n();
  const { formatMoney, symbol } = useCurrency();
  const { isBusy: isExportBusy, isActionActive, runLockedAction } = useExportShareLock();
  const businessTypeConfig = getBusinessTypeConfig(businessType);
  const [shopControls] = useShopProtectionSettings(activeStoreId);
  const [itemSettings] = useItemSettings(activeStoreId);
  const showImageUI = itemSettings.enableProductImages;
  const showBarcodeUI = itemSettings.barcodeScanning;
  const showExpiryUI = itemSettings.trackExpiryDate;
  const expiryAlertDays = itemSettings.expiryAlertDays;
  const autoZeroMargin = itemSettings.autoSetSellingPriceZeroMargin;
  const canSellBelowCost = itemSettings.canSellBelowBuyingPrice;
  const [showExpiringOnly, setShowExpiringOnly] = useState(false);

  useEffect(() => {
    if (!showExpiryUI && showExpiringOnly) {
      setShowExpiringOnly(false);
    }
  }, [showExpiryUI, showExpiringOnly]);

  const expiringSummary = React.useMemo(() => {
    let expired = 0;
    let expiringSoon = 0;
    if (!showExpiryUI) return { expired: 0, expiringSoon: 0, total: 0 };
    products.forEach((p) => {
      if (!p.expiryDate) return;
      const exp = evaluateProductExpiry(p.expiryDate, expiryAlertDays);
      if (exp.status === 'expired') expired++;
      else if (exp.status === 'expiring_soon') expiringSoon++;
    });
    return { expired, expiringSoon, total: expired + expiringSoon };
  }, [products, showExpiryUI, expiryAlertDays]);

  const [searchTerm, setSearchTerm] = useState(() =>
    safeGetJSON<string>('retail_pos_inv_search', '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_search', searchTerm);
  }, [searchTerm]);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchDropdownRef = useRef<HTMLDivElement>(null);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [showQuickSearchDropdown, setShowQuickSearchDropdown] = useState(false);

  // Keyboard shortcut: Press '/' or 'Ctrl+K' / 'Cmd+K' anywhere to focus the search bar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        setShowQuickSearchDropdown(true);
      }
      if (e.key === 'Escape') {
        setShowQuickSearchDropdown(false);
        setIsSearchFocused(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Click outside listener for quick search dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchDropdownRef.current &&
        !searchDropdownRef.current.contains(e.target as Node) &&
        searchInputRef.current &&
        !searchInputRef.current.contains(e.target as Node)
      ) {
        setShowQuickSearchDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [selectedCategory, setSelectedCategory] = useState(() =>
    safeGetJSON<string>('retail_pos_inv_category', 'All', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_category', selectedCategory);
  }, [selectedCategory]);

  const [selectedSubcategory, setSelectedSubcategory] = useState(() =>
    safeGetJSON<string>('retail_pos_inv_subcategory', 'All', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_subcategory', selectedSubcategory);
  }, [selectedSubcategory]);

  const [showLowStockOnly, setShowLowStockOnly] = useState(() =>
    safeGetJSON<boolean>('retail_pos_inv_low_stock', initialShowLowStockOnly, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_low_stock', showLowStockOnly);
  }, [showLowStockOnly]);

  const [performanceFilter, setPerformanceFilter] = useState<'All' | 'high_sales_high_profit' | 'low_sales' | 'high_sales_low_profit' | 'low_sales_high_profit' | 'unranked_no_sales'>(() =>
    safeGetJSON('retail_pos_inv_perf_filter', 'All')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_perf_filter', performanceFilter);
  }, [performanceFilter]);

  const [selectedSupplier, setSelectedSupplier] = useState<string>(() =>
    safeGetJSON<string>('retail_pos_inv_supplier', 'All', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_supplier', selectedSupplier);
  }, [selectedSupplier]);

  const [priceRange, setPriceRange] = useState<string>(() =>
    safeGetJSON<string>('retail_pos_inv_price_range', 'all', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_price_range', priceRange);
  }, [priceRange]);

  const [productAge, setProductAge] = useState<string>(() =>
    safeGetJSON<string>('retail_pos_inv_product_age', 'all', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_product_age', productAge);
  }, [productAge]);

  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);

  const allSuppliers = React.useMemo(() => {
    const set = new Set<string>();
    (products || []).forEach((p) => {
      if (p.supplierName && p.supplierName.trim()) {
        set.add(p.supplierName.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const activeAdvancedCount =
    (selectedSupplier !== 'All' ? 1 : 0) +
    (priceRange !== 'all' ? 1 : 0) +
    (productAge !== 'all' ? 1 : 0);

  // Sales Velocity & Profit Performance Analytics
  const performanceMap = React.useMemo(() => {
    return computeProductsPerformance(products, transactions);
  }, [products, transactions]);

  const performanceSummary = React.useMemo(() => {
    return computePerformanceSummary(performanceMap);
  }, [performanceMap]);

  // AI Predictive Replenishment & Stock Velocity Runway Analysis
  const replenishmentAnalysis = React.useMemo(() => {
    return calculateReplenishmentPlan(products, transactions, 21, 30);
  }, [products, transactions]);

  const criticalRestockCount =
    replenishmentAnalysis.summary.outOfStockCount + replenishmentAnalysis.summary.criticalCount;

  const [showPredictiveRestockModal, setShowPredictiveRestockModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_inv_show_restock_modal', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_show_restock_modal', showPredictiveRestockModal);
  }, [showPredictiveRestockModal]);

  const handleQuickRestockProduct = (
    productId: string,
    addedQuantity: number,
    reason: string = 'Store manager quick restock update',
    updatedUnitCost?: number
  ) => {
    const existing = products.find((p) => p.id === productId);
    if (!existing) return;
    const currentStock = Number(existing.stockQuantity ?? existing.stock ?? 0);
    const effectiveUnitCost =
      updatedUnitCost !== undefined && !isNaN(updatedUnitCost)
        ? Math.max(0, updatedUnitCost)
        : Number(existing.costPrice || existing.buyingPrice || 0);
    const shouldZeroMargin = autoZeroMargin && effectiveUnitCost > 0;
    const updatedProduct: Product = {
      ...existing,
      costPrice: effectiveUnitCost > 0 ? effectiveUnitCost : existing.costPrice,
      sellingPrice: shouldZeroMargin ? effectiveUnitCost : existing.sellingPrice,
      profitMargin: shouldZeroMargin ? 0 : existing.profitMargin,
      stockQuantity: currentStock + addedQuantity,
      stock: currentStock + addedQuantity,
      updatedAt: new Date().toISOString()
    };
    onSaveProduct(updatedProduct);

    // Also record restock / adjustment in restock records if prop available
    if (onAddRestock) {
      onAddRestock(
        existing.id,
        addedQuantity,
        effectiveUnitCost,
        existing.supplierName || 'General Stock Adjustment',
        `BATCH-${Date.now().toString().slice(-6)}`,
        `Reason: ${reason}`
      );
    }
  };

  // Interactive Quick Restock Modal States
  const [quickRestockModalProduct, setQuickRestockModalProduct] = useState<Product | null>(null);
  const [quickRestockAddAmount, setQuickRestockAddAmount] = useState<string>('10');
  const [quickRestockUnitCost, setQuickRestockUnitCost] = useState<string>('');
  const [quickRestockReason, setQuickRestockReason] = useState<string>('Supplier Delivery');
  const [quickRestockError, setQuickRestockError] = useState<string | null>(null);
  const [quickRestockSuccessToast, setQuickRestockSuccessToast] = useState<string | null>(null);
  const [productFormError, setProductFormError] = useState<string | null>(null);

  const openQuickRestockModal = (p: Product) => {
    setQuickRestockModalProduct(p);
    setQuickRestockAddAmount('10');
    setQuickRestockUnitCost(String(p.costPrice || p.buyingPrice || ''));
    setQuickRestockReason('Supplier Delivery');
    setQuickRestockError(null);
  };

  const handleSaveQuickRestockModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickRestockModalProduct) return;
    const addQty = parseInt(quickRestockAddAmount, 10);
    if (isNaN(addQty) || addQty <= 0) return;

    const parsedCost = parseFloat(quickRestockUnitCost);
    const effectiveCost = !isNaN(parsedCost) && parsedCost >= 0
      ? parsedCost
      : Number(quickRestockModalProduct.costPrice || quickRestockModalProduct.buyingPrice || 0);

    if (
      !autoZeroMargin &&
      !canSellBelowCost &&
      effectiveCost > 0 &&
      quickRestockModalProduct.sellingPrice > 0 &&
      effectiveCost > quickRestockModalProduct.sellingPrice
    ) {
      setQuickRestockError(
        `Blocked: Buying cost (${formatMoney(effectiveCost)}) cannot exceed selling price (${formatMoney(quickRestockModalProduct.sellingPrice)}) while "Can Sell Below Buying Price" is OFF.`
      );
      return;
    }

    handleQuickRestockProduct(quickRestockModalProduct.id, addQty, quickRestockReason, effectiveCost);
    setQuickRestockSuccessToast(
      `Successfully adjusted stock by +${addQty} ${quickRestockModalProduct.unit} for "${quickRestockModalProduct.name}"${
        autoZeroMargin && effectiveCost > 0 ? ` (Selling price auto-set to ${formatMoney(effectiveCost)} at 0% margin)` : ''
      }.`
    );
    setTimeout(() => setQuickRestockSuccessToast(null), 5000);
    setQuickRestockModalProduct(null);
    setQuickRestockAddAmount('10');
    setQuickRestockUnitCost('');
    setQuickRestockError(null);
    setQuickRestockReason('Supplier Delivery');
  };

  // Bulk Edit Selection State & Handlers
  const canBulkEditInventory = canEditInventory(currentUser.role);
  const [isBulkSelectMode, setIsBulkSelectMode] = useState<boolean>(false);
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(() => new Set());
  const [showBulkEditModal, setShowBulkEditModal] = useState<boolean>(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState<boolean>(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState<boolean>(false);

  useEffect(() => {
    setSelectedProductIds((prev) => {
      if (prev.size === 0) return prev;
      const validIds = new Set(products.map((p) => p.id));
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (validIds.has(id)) next.add(id);
        else changed = true;
      });
      return changed ? next : prev;
    });
  }, [products]);

  const selectedProductsList = React.useMemo(
    () => products.filter((p) => selectedProductIds.has(p.id)),
    [products, selectedProductIds]
  );

  const toggleProductSelection = (productId: string) => {
    setConfirmBulkDelete(false);
    setSelectedProductIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setConfirmBulkDelete(false);
    setSelectedProductIds(new Set());
    setIsBulkSelectMode(false);
  };

  const handleApplyBulkUpdate = async (updatedProducts: Product[], summaryLabel: string) => {
    if (onBatchUpdateProducts) {
      await onBatchUpdateProducts(updatedProducts, summaryLabel);
    } else {
      await batchSaveProductsToCloud(updatedProducts).catch(() => {});
      updatedProducts.forEach((p) => onSaveProduct(p));
    }
    setShowBulkEditModal(false);
    setSelectedProductIds(new Set());
    setIsBulkSelectMode(false);
    setAutoAddSuccessToast(
      `Batch updated ${updatedProducts.length} product(s): ${summaryLabel}.`
    );
    setTimeout(() => setAutoAddSuccessToast(null), 6000);
  };

  // Inventory Auditor (Loss-Making & Zero-Margin Items) State & Handlers
  const [showInventoryAuditorModal, setShowInventoryAuditorModal] = useState<boolean>(false);

  const lossMakingProductsCount = React.useMemo(
    () =>
      products.filter(
        (p) =>
          Number(p.sellingPrice || 0) <= Number(p.costPrice ?? p.buyingPrice ?? 0)
      ).length,
    [products]
  );

  const handleAuditorQuickMarkupSingle = async (updatedProduct: Product) => {
    const label = `Quick Mark-up: ${updatedProduct.name} → ${formatMoney(updatedProduct.sellingPrice)}`;
    if (onBatchUpdateProducts) {
      await onBatchUpdateProducts([updatedProduct], label);
    } else {
      onSaveProduct(updatedProduct);
    }
  };

  const handleAuditorQuickMarkupBatch = async (updatedProducts: Product[], summaryLabel: string) => {
    if (onBatchUpdateProducts) {
      await onBatchUpdateProducts(updatedProducts, summaryLabel);
    } else {
      await batchSaveProductsToCloud(updatedProducts).catch(() => {});
      updatedProducts.forEach((p) => onSaveProduct(p));
    }
    setAutoAddSuccessToast(
      `Inventory Auditor updated ${updatedProducts.length} product(s) to target minimum margin.`
    );
    setTimeout(() => setAutoAddSuccessToast(null), 6000);
  };

  // Sync state when initialShowLowStockOnly prop changes from parent
  React.useEffect(() => {
    if (initialShowLowStockOnly !== undefined) {
      setShowLowStockOnly(initialShowLowStockOnly);
    }
  }, [initialShowLowStockOnly]);

  // View Mode: 'standard' (table) vs 'cards' (card grid) vs 'excel' (grid) vs 'grouped' (hierarchy) vs 'scan_history' (barcode scan log) vs 'heatmap' (d3 stock density)
  const [inventoryViewMode, setInventoryViewMode] = useState<'standard' | 'cards' | 'excel' | 'grouped' | 'scan_history' | 'heatmap'>(() =>
    safeGetJSON<'standard' | 'cards' | 'excel' | 'grouped' | 'scan_history' | 'heatmap'>(
      'retail_pos_inventory_view_mode',
      'standard',
      (val) => ['standard', 'cards', 'excel', 'grouped', 'scan_history', 'heatmap'].includes(val)
    )
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inventory_view_mode', inventoryViewMode);
  }, [inventoryViewMode]);

  // Product QR Code Generation Modal state for Store Manager Audits
  const [qrModalProduct, setQrModalProduct] = useState<Product | null>(null);

  // Local Item Audit Mini-Page state
  const [localAuditProduct, setLocalAuditProduct] = useState<Product | null>(null);

  const [showScanHistoryModal, setShowScanHistoryModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_inv_show_scan_history_modal', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_show_scan_history_modal', showScanHistoryModal);
  }, [showScanHistoryModal]);

  // Custom Category & Subcategory Creation in Modal
  const [isCustomCategoryInput, setIsCustomCategoryInput] = useState(false);
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [isCustomSubcategoryInput, setIsCustomSubcategoryInput] = useState(false);
  const [customSubcategoryName, setCustomSubcategoryName] = useState('');

  // Custom Supplier Creation in Modal
  const [isCustomSupplierInput, setIsCustomSupplierInput] = useState(false);
  const [customSupplierName, setCustomSupplierName] = useState('');

  // Selected Supplier for AI Item Scans (Camera / Gallery / Batch)
  const [selectedScanSupplierId, setSelectedScanSupplierId] = useState<string>(() =>
    safeGetJSON<string>('retail_pos_inv_scan_supplier_id', suppliers[0]?.id || '', (val) => typeof val === 'string')
  );

  useEffect(() => {
    safeSetJSON('retail_pos_inv_scan_supplier_id', selectedScanSupplierId);
  }, [selectedScanSupplierId]);

  useEffect(() => {
    if (!selectedScanSupplierId && suppliers.length > 0) {
      setSelectedScanSupplierId(suppliers[0].id);
    }
  }, [suppliers, selectedScanSupplierId]);

  // Grouped View Collapsed Accordions State
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>(() =>
    safeGetJSON<Record<string, boolean>>('retail_pos_inv_collapsed_cats', {}, (val) => Boolean(val && typeof val === 'object'))
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_collapsed_cats', collapsedCategories);
  }, [collapsedCategories]);

  // Pagination & View State for 300+ items
  const [itemsPerPage, setItemsPerPage] = useState<number>(() =>
    safeGetJSON<number>('retail_pos_inv_items_per_page', 50, (val) => typeof val === 'number' && val >= 0)
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_items_per_page', itemsPerPage);
  }, [itemsPerPage]);

  const [currentPage, setCurrentPage] = useState<number>(() =>
    safeGetJSON<number>('retail_pos_inv_current_page', 1, (val) => typeof val === 'number' && val > 0)
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_current_page', currentPage);
  }, [currentPage]);

  const itemListTopRef = useRef<HTMLDivElement>(null);
  const itemListBottomRef = useRef<HTMLDivElement>(null);
  const itemListMenuRef = useRef<HTMLDivElement>(null);
  const [showItemListQuickMenu, setShowItemListQuickMenu] = useState(false);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (itemListMenuRef.current && !itemListMenuRef.current.contains(e.target as Node)) {
        setShowItemListQuickMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleScrollToItemListBottom = () => {
    setShowItemListQuickMenu(false);
    itemListBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleScrollToItemListTop = () => {
    setShowItemListQuickMenu(false);
    itemListTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const [showSheetImportModal, setShowSheetImportModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_inv_show_sheet_import', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_show_sheet_import', showSheetImportModal);
  }, [showSheetImportModal]);

  const [showImageStudioModal, setShowImageStudioModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_inv_show_image_studio', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_show_image_studio', showImageStudioModal);
  }, [showImageStudioModal]);

  // Modal State for New/Edit Item
  const [showModal, setShowModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_inv_show_modal', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_show_modal', showModal);
  }, [showModal]);

  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(() =>
    safeGetJSON<Partial<Product> | null>('retail_pos_inv_editing_product', null, (val) => Boolean(val && typeof val === 'object'))
  );
  useEffect(() => {
    safeSetJSON('retail_pos_inv_editing_product', editingProduct);
  }, [editingProduct]);

  // Camera & Gallery Upload Refs & State
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const batchGalleryInputRef = useRef<HTMLInputElement>(null);
  const modalAiCameraInputRef = useRef<HTMLInputElement>(null);
  const modalAiGalleryInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isAiIdentifying, setIsAiIdentifying] = useState(false);
  const [isBatchScanning, setIsBatchScanning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number; currentName?: string }>({
    current: 0,
    total: 0,
  });
  const [aiIdentifyResult, setAiIdentifyResult] = useState<string | null>(null);
  const [aiIdentifyError, setAiIdentifyError] = useState<string | null>(null);
  const [aiCooldownSeconds, setAiCooldownSeconds] = useState<number>(0);
  const aiScanInFlightRef = useRef<boolean>(false);
  const lastAiScanTapRef = useRef<number>(0);
  const lastFailedScanRef = useRef<{
    mode: 'modalReview' | 'fullScan';
    visionImageDataUrl: string;
    thumbnailDataUrl: string;
    targetProduct?: Partial<Product> | null;
    isManualInModal?: boolean;
    sourceFileName?: string;
  } | null>(null);

  useEffect(() => {
    if (aiCooldownSeconds <= 0) return;
    const timer = window.setTimeout(() => {
      setAiCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [aiCooldownSeconds]);

  const [aiModalReview, setAiModalReview] = useState<{
    name: string;
    category: string;
    subcategory: string;
    barcode: string;
    sku: string;
    unit: string;
    costPrice: string;
    sellingPrice: string;
    notes: string;
    attachThumbnail: boolean;
    thumbnailDataUrl: string;
    clarityWarning?: string;
    existingMatchName?: string;
  } | null>(null);
  const [autoSaveOnCameraSnap, setAutoSaveOnCameraSnap] = useState<boolean>(true);
  const [autoAddSuccessToast, setAutoAddSuccessToast] = useState<string | null>(null);

  // Auto Deduplicate Repeated Items & Manual Merge State
  const [showDeduplicateModal, setShowDeduplicateModal] = useState<boolean>(false);
  const [dedupeModalTab, setDedupeModalTab] = useState<'auto' | 'manual'>('auto');
  const [matchDuplicatesAcrossCategories, setMatchDuplicatesAcrossCategories] = useState<boolean>(false);
  const [customPrimaryByGroup, setCustomPrimaryByGroup] = useState<Record<string, string>>({});
  const [manualMergeIds, setManualMergeIds] = useState<string[]>([]);
  const [manualPrimaryId, setManualPrimaryId] = useState<string>('');
  const [manualMergeCombineStock, setManualMergeCombineStock] = useState<boolean>(true);
  const [manualMergeSearch, setManualMergeSearch] = useState<string>('');
  const [isDedupeBusy, setIsDedupeBusy] = useState<boolean>(false);
  const [dedupeError, setDedupeError] = useState<string | null>(null);
  const [showAiScanModal, setShowAiScanModal] = useState<boolean>(false);
  const [showReceiptScanModal, setShowReceiptScanModal] = useState<boolean>(false);
  const [isDragOverPhoto, setIsDragOverPhoto] = useState<boolean>(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);

  // Helper: Clean client-side product name from file name or retail context
  const cleanClientFileName = (fileName?: string, hintCategory: string = 'Electronics'): string => {
    if (!fileName) return `New ${hintCategory} Product`;
    let raw = fileName.trim().replace(/\.[a-zA-Z0-9]{2,5}$/i, '');
    raw = raw.replace(/^(Camera_Product|Camera_Snap|CameraSnap)[_\-\s\d]*/i, '');
    raw = raw.replace(/^(IMG|PXL|PHOTO|Screenshot|PIC|CAM|WP|DSC|DCIM)[_\-\s]+(\d+)*/i, '');
    raw = raw.replace(/^(IMG|PXL|PHOTO|Screenshot|PIC|CAM|WP|DSC|DCIM)(\d{4,})/i, '');
    const clean = raw.replace(/[_\-+.]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean || clean.length < 3 || /^\d+$/.test(clean)) {
      return `New ${hintCategory} Product`;
    }
    return clean
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  };

  // Core Requirement 2: Local Staged Draft Items from Camera/Gallery AI Scans (0 Quota Waste)
  const [draftItems, setDraftItems] = useState<Product[]>(() =>
    safeGetJSON<Product[]>('retail_pos_draft_items', [])
  );
  const [isCommittingDrafts, setIsCommittingDrafts] = useState(false);
  const [scannedReviewItem, setScannedReviewItem] = useState<Product | null>(null);

  useEffect(() => {
    safeSetJSON('retail_pos_draft_items', draftItems);
  }, [draftItems]);

  const handleCommitDraftItems = async () => {
    if (draftItems.length === 0) return;
    setIsCommittingDrafts(true);
    try {
      const itemsToCommit = draftItems.map((item) => {
        let cleanName = (item.name || '').trim();
        if (!cleanName || /^scanned item$/i.test(cleanName)) {
          cleanName = `New ${item.category || 'Retail'} Product #${(item.sku || '').slice(-4) || Math.floor(1000 + Math.random() * 9000)}`;
        }
        let cleanDesc = (item.description || '').trim();
        if (!cleanDesc || /^product photo captured/i.test(cleanDesc)) {
          cleanDesc = `${cleanName} (${item.category || 'Store Item'}). Ready for sale.`;
        }
        const nowIso = new Date().toISOString();
        return {
          ...item,
          name: cleanName,
          description: cleanDesc,
          createdAt: item.createdAt || nowIso,
          updatedAt: nowIso,
        };
      });

      if (onBatchImportProducts) {
        onBatchImportProducts(itemsToCommit, false);
      } else {
        await batchSaveProductsToCloud(itemsToCommit);
        itemsToCommit.forEach((p) => onSaveProduct(p));
      }
      setDraftItems([]);
      setScannedReviewItem(null);
      setAutoAddSuccessToast(
        `⚡ Successfully saved & synced ${itemsToCommit.length} staged draft item(s) to inventory via single atomic writeBatch! 0 quota wasted.`
      );
      setTimeout(() => setAutoAddSuccessToast(null), 8000);
    } catch (err) {
      console.error('Error committing draft items in batch:', err);
      setAutoAddSuccessToast('⚠️ Error syncing batch. Items are preserved in local draft storage.');
      setTimeout(() => setAutoAddSuccessToast(null), 8000);
    } finally {
      setIsCommittingDrafts(false);
    }
  };

  const handleRemoveDraftItem = (draftId: string) => {
    setDraftItems((prev) => prev.filter((d) => d.id !== draftId));
    if (scannedReviewItem?.id === draftId) {
      setScannedReviewItem(null);
    }
  };

  const duplicateGroups = React.useMemo(
    () =>
      detectDuplicateProducts(products, {
        matchNameAcrossCategories: matchDuplicatesAcrossCategories,
        stripCopySuffix: true,
      }),
    [products, matchDuplicatesAcrossCategories]
  );

  const getStockNum = (p: Product) => Number(p.stockQuantity ?? p.stock ?? 0) || 0;

  const resolveClusterMembers = (group: DuplicateGroup) => {
    const allMembers = [group.primaryItem, ...group.duplicateItems];
    const overridePrimaryId = customPrimaryByGroup[group.id];
    const chosenPrimary = allMembers.find((item) => item.id === overridePrimaryId) || group.primaryItem;
    const duplicates = allMembers.filter((item) => item.id !== chosenPrimary.id);
    const stockToMerge = duplicates.reduce((sum, item) => sum + getStockNum(item), 0);
    return {
      primaryItem: chosenPrimary,
      duplicateItems: duplicates,
      totalStockToMerge: stockToMerge,
    };
  };

  const totalDuplicateItemsToDelete = duplicateGroups.reduce((acc, g) => acc + g.duplicateItems.length, 0);
  const totalStockToMerge = duplicateGroups.reduce(
    (acc, g) => acc + resolveClusterMembers(g).totalStockToMerge,
    0
  );

  // Detect repeated photos across entire catalog
  const repeatedPhotoGroups = React.useMemo(() => {
    return detectRepeatedItemPhotos(products);
  }, [products]);

  const totalItemsWithRepeatedPhotos = repeatedPhotoGroups.reduce(
    (acc, g) => acc + g.products.length,
    0
  );

  const repeatedProductIds = React.useMemo(() => {
    const ids = new Set<string>();
    repeatedPhotoGroups.forEach((g) => {
      g.products.forEach((p) => ids.add(p.id));
    });
    return ids;
  }, [repeatedPhotoGroups]);

  const handleFixAllRepeatedPhotos = () => {
    const result = resolveRepeatedCatalogPhotos(products);
    if (result.fixedItemsCount === 0) return;

    if (onBatchImportProducts) {
      onBatchImportProducts(result.updatedProducts, true);
    } else {
      result.updatedProducts.forEach((p) => {
        onSaveProduct(p);
      });
    }

    setAutoAddSuccessToast(
      `✨ Reassigned ${result.fixedItemsCount} product photos with 100% unique studio photography!`
    );
  };

  const openDeduplicateModal = (tab: 'auto' | 'manual' = 'auto', preselectedIds?: string[]) => {
    setDedupeError(null);
    setDedupeModalTab(tab);
    if (preselectedIds && preselectedIds.length > 0) {
      const valid = products.filter((p) => preselectedIds.includes(p.id));
      setManualMergeIds(valid.map((p) => p.id));
      const bestDefault = [...valid].sort((a, b) => {
        const imgDiff = (b.imageUrl ? 1 : 0) - (a.imageUrl ? 1 : 0);
        if (imgDiff !== 0) return imgDiff;
        return getStockNum(b) - getStockNum(a);
      })[0];
      setManualPrimaryId(bestDefault?.id || valid[0]?.id || '');
    } else if (tab === 'manual' && manualMergeIds.length === 0 && selectedProductIds.size > 0) {
      const valid = products.filter((p) => selectedProductIds.has(p.id));
      setManualMergeIds(valid.map((p) => p.id));
      setManualPrimaryId(valid[0]?.id || '');
    }
    setShowDeduplicateModal(true);
  };

  const handleConfirmDeduplicate = async () => {
    if (duplicateGroups.length === 0 || isDedupeBusy) return;
    setIsDedupeBusy(true);
    setDedupeError(null);
    try {
      const updatedPrimaries: Product[] = [];
      const allRemovedIds: string[] = [];
      let totalMergedUnits = 0;

      duplicateGroups.forEach((group) => {
        const { primaryItem, duplicateItems } = resolveClusterMembers(group);
        const { mergedProduct, removedIds, mergedStockUnits } = mergeProductGroup(
          primaryItem,
          duplicateItems,
          { combineStock: true }
        );
        updatedPrimaries.push(mergedProduct);
        allRemovedIds.push(...removedIds);
        totalMergedUnits += mergedStockUnits;
      });

      if (allRemovedIds.length === 0) {
        setShowDeduplicateModal(false);
        return;
      }

      if (onMergeAndDeleteProducts) {
        await onMergeAndDeleteProducts(
          updatedPrimaries,
          allRemovedIds,
          `Auto-Deleted ${allRemovedIds.length} Duplicate Item(s) & Merged +${totalMergedUnits} Stock`
        );
      } else if (onBatchImportProducts) {
        const removedSet = new Set(allRemovedIds);
        const primaryMap = new Map(updatedPrimaries.map((p) => [p.id, p]));
        const cleaned = products
          .filter((p) => !removedSet.has(p.id))
          .map((p) => primaryMap.get(p.id) || p);
        onBatchImportProducts(cleaned, true);
      } else {
        const fallback = deduplicateProducts(products, {
          matchNameAcrossCategories: matchDuplicatesAcrossCategories,
        });
        fallback.groups.forEach((g) => {
          g.duplicateItems.forEach((d) => onDeleteProduct(d.id));
        });
      }

      setCustomPrimaryByGroup({});
      handleClearSelection();
      setShowDeduplicateModal(false);
      setAutoAddSuccessToast(
        `✨ Auto-deleted ${allRemovedIds.length} repeated items & merged +${totalMergedUnits} stock units into unique products!`
      );
      setTimeout(() => setAutoAddSuccessToast(null), 8000);
    } catch (err) {
      setDedupeError(err instanceof Error ? err.message : 'Failed to delete duplicate items. Please try again.');
    } finally {
      setIsDedupeBusy(false);
    }
  };

  const handleMergeSingleCluster = async (group: DuplicateGroup) => {
    if (isDedupeBusy) return;
    setIsDedupeBusy(true);
    setDedupeError(null);
    try {
      const { primaryItem, duplicateItems } = resolveClusterMembers(group);
      const { mergedProduct, removedIds, mergedStockUnits } = mergeProductGroup(
        primaryItem,
        duplicateItems,
        { combineStock: true }
      );

      if (onMergeAndDeleteProducts) {
        await onMergeAndDeleteProducts(
          [mergedProduct],
          removedIds,
          `Merged "${mergedProduct.name}" (${removedIds.length} duplicate removed, +${mergedStockUnits} stock)`
        );
      } else if (onBatchImportProducts) {
        const removedSet = new Set(removedIds);
        const cleaned = products
          .filter((p) => !removedSet.has(p.id))
          .map((p) => (p.id === mergedProduct.id ? mergedProduct : p));
        onBatchImportProducts(cleaned, true);
      }

      setAutoAddSuccessToast(
        `✨ Merged "${mergedProduct.name}" (+${mergedStockUnits} stock) & deleted ${removedIds.length} duplicate entry!`
      );
      setTimeout(() => setAutoAddSuccessToast(null), 7000);
    } catch (err) {
      setDedupeError(err instanceof Error ? err.message : 'Failed to merge duplicate group.');
    } finally {
      setIsDedupeBusy(false);
    }
  };

  const handleDeleteSingleDuplicateOnly = async (dup: Product) => {
    if (isDedupeBusy) return;
    setIsDedupeBusy(true);
    setDedupeError(null);
    try {
      if (onBatchDeleteProducts) {
        await onBatchDeleteProducts([dup.id], `Deleted Duplicate Item: ${dup.name}`);
      } else {
        onDeleteProduct(dup.id);
      }
      setAutoAddSuccessToast(`🗑️ Deleted duplicate item "${dup.name}" cleanly.`);
      setTimeout(() => setAutoAddSuccessToast(null), 6000);
    } catch (err) {
      setDedupeError(err instanceof Error ? err.message : `Failed to delete "${dup.name}".`);
    } finally {
      setIsDedupeBusy(false);
    }
  };

  const handleConfirmManualMerge = async () => {
    if (isDedupeBusy) return;
    const selectedItems = products.filter((p) => manualMergeIds.includes(p.id));
    if (selectedItems.length < 2) {
      setDedupeError('Select at least 2 items to merge together.');
      return;
    }
    const primaryItem = selectedItems.find((p) => p.id === manualPrimaryId) || selectedItems[0];
    const itemsToMerge = selectedItems.filter((p) => p.id !== primaryItem.id);
    if (itemsToMerge.length === 0) return;

    setIsDedupeBusy(true);
    setDedupeError(null);
    try {
      const { mergedProduct, removedIds, mergedStockUnits } = mergeProductGroup(
        primaryItem,
        itemsToMerge,
        { combineStock: manualMergeCombineStock }
      );

      if (onMergeAndDeleteProducts) {
        await onMergeAndDeleteProducts(
          [mergedProduct],
          removedIds,
          `Merged ${selectedItems.length} items into "${mergedProduct.name}" (${manualMergeCombineStock ? `+${mergedStockUnits} stock` : 'primary stock kept'})`
        );
      } else if (onBatchImportProducts) {
        const removedSet = new Set(removedIds);
        const cleaned = products
          .filter((p) => !removedSet.has(p.id))
          .map((p) => (p.id === mergedProduct.id ? mergedProduct : p));
        onBatchImportProducts(cleaned, true);
      }

      setManualMergeIds([]);
      setManualPrimaryId('');
      setManualMergeSearch('');
      handleClearSelection();
      setShowDeduplicateModal(false);
      setAutoAddSuccessToast(
        `✨ Merged ${itemsToMerge.length + 1} items into "${mergedProduct.name}" & deleted ${removedIds.length} duplicate(s)!`
      );
      setTimeout(() => setAutoAddSuccessToast(null), 8000);
    } catch (err) {
      setDedupeError(err instanceof Error ? err.message : 'Failed to merge selected items.');
    } finally {
      setIsDedupeBusy(false);
    }
  };

  const handleBulkDeleteSelected = async () => {
    if (selectedProductIds.size === 0 || isBulkDeleting) return;
    const ids = Array.from(selectedProductIds);
    setIsBulkDeleting(true);
    try {
      if (onBatchDeleteProducts) {
        await onBatchDeleteProducts(ids, `Bulk Deleted ${ids.length} Inventory Item(s)`);
      } else {
        ids.forEach((id) => onDeleteProduct(id));
      }
      handleClearSelection();
      setAutoAddSuccessToast(`🗑️ Permanently deleted ${ids.length} selected item(s) from inventory & cloud.`);
      setTimeout(() => setAutoAddSuccessToast(null), 7000);
    } finally {
      setIsBulkDeleting(false);
      setConfirmBulkDelete(false);
    }
  };

  // In-App Live WebCam Stream State & Refs (Zero-heap-spike camera)
  const [showLiveCameraModal, setShowLiveCameraModal] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraStreamError, setCameraStreamError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const startLiveCamera = async (facing: 'environment' | 'user' = 'environment') => {
    setCameraStreamError(null);
    setShowLiveCameraModal(true);

    try {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch (_) {}
        });
        mediaStreamRef.current = null;
      }

      if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('DEVICE_UNSUPPORTED');
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (firstErr: any) {
        // Fallback to basic video constraints if overconstrained
        if (firstErr?.name === 'OverconstrainedError' || firstErr?.name === 'ConstraintNotSatisfiedError') {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } else {
          throw firstErr;
        }
      }

      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current?.play().catch(() => {});
        };
        await videoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      console.warn('Live camera initialization failed:', err);
      let friendlyMessage = 'Unable to access camera. Please check camera permissions or choose a photo from the gallery.';

      const errorName = err?.name || '';
      const errorMessage = String(err?.message || '');

      if (
        errorName === 'NotAllowedError' ||
        errorName === 'PermissionDeniedError' ||
        errorMessage.toLowerCase().includes('denied') ||
        errorMessage.toLowerCase().includes('permission')
      ) {
        friendlyMessage = 'Camera permission was denied. Please allow camera access in your browser site settings or use Phone Gallery / Browse instead.';
      } else if (
        errorName === 'NotFoundError' ||
        errorName === 'DevicesNotFoundError' ||
        errorMessage.toLowerCase().includes('not found')
      ) {
        friendlyMessage = 'No camera or video capture hardware detected on this device. You can upload photos using Phone Gallery or Browse.';
      } else if (errorName === 'NotReadableError' || errorName === 'TrackStartError') {
        friendlyMessage = 'Camera is currently in use by another app or browser tab. Please close other camera apps and retry.';
      } else if (errorMessage === 'DEVICE_UNSUPPORTED' || errorName === 'TypeError') {
        friendlyMessage = 'Live camera stream is not supported on this browser or connection. Please use the Phone Gallery button to upload photos.';
      } else if (errorName === 'SecurityError') {
        friendlyMessage = 'Camera access is blocked by security or iframe permissions. Please use the Phone Gallery button.';
      } else if (err?.message) {
        friendlyMessage = `Camera error: ${err.message}. Please switch to Phone Gallery or Browse instead.`;
      }

      setCameraStreamError(friendlyMessage);
    }
  };

  const stopLiveCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setShowLiveCameraModal(false);
    setCameraStreamError(null);
  };

  // Ensure video element receives stream whenever modal mounts
  useEffect(() => {
    if (showLiveCameraModal && videoRef.current && mediaStreamRef.current) {
      if (videoRef.current.srcObject !== mediaStreamRef.current) {
        videoRef.current.srcObject = mediaStreamRef.current;
        videoRef.current.play().catch(() => {});
      }
    }
  }, [showLiveCameraModal]);

  // Clipboard paste support for photos (Ctrl+V / Cmd+V anywhere while adding/editing product)
  useEffect(() => {
    if (!showModal) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.indexOf('image') !== -1) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            processImageFile(file);
            break;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [showModal]);

  const captureLiveCameraSnap = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;

    let width = video.videoWidth || video.clientWidth || 640;
    let height = video.videoHeight || video.clientHeight || 480;

    if (width <= 10 || height <= 10) {
      alert('Camera is still focusing/loading. Please wait a second and tap snap again.');
      return;
    }

    // Downscale directly on capture for sharp packaging OCR while keeping payload compact
    const MAX_DIM = 800;
    if (width > MAX_DIM || height > MAX_DIM) {
      if (width > height) {
        height = Math.round((height * MAX_DIM) / width);
        width = MAX_DIM;
      } else {
        width = Math.round((width * MAX_DIM) / height);
        height = MAX_DIM;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false });

    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'medium';
      ctx.drawImage(video, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);

      // Clean up canvas and immediately release phone camera hardware sensor
      canvas.width = 0;
      canvas.height = 0;
      stopLiveCamera();

      if (dataUrl && dataUrl.length > 100) {
        const snapLabel = `Camera_Product_${Date.now()}`;
        if (showModal) {
          runModalAiScanFromDataUrl(dataUrl, dataUrl, snapLabel);
        } else {
          const activeSupplier = suppliers.find((s) => s.id === selectedScanSupplierId) || suppliers[0];
          setEditingProduct((prev) => {
            const base = prev || {
              id: `prod-${Date.now()}`,
              name: '',
              sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
              barcode: generateAutoBarcode(),
              category: categories[0]?.name || 'Electronics',
              subcategory: categories[0]?.subcategories[0] || 'General',
              sizeCapacity: '',
              costPrice: '' as any,
              sellingPrice: '' as any,
              stockQuantity: '' as any,
              minStockAlert: '' as any,
              unit: 'pcs',
              supplierId: activeSupplier?.id || '',
              supplierName: activeSupplier?.name || 'Direct Wholesale',
              description: '',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
            return { ...base, imageUrl: dataUrl };
          });

          handleAiIdentifyProduct(dataUrl, null, false, snapLabel);
        }
      }
    }
  };

  const toggleCameraFacing = () => {
    const nextFacing = cameraFacingMode === 'environment' ? 'user' : 'environment';
    setCameraFacingMode(nextFacing);
    startLiveCamera(nextFacing);
  };

  const normalizeAiUnit = (rawUnit?: string): string => {
    const u = String(rawUnit || 'pcs').trim().toLowerCase();
    if (u === 'piece' || u === 'pieces' || u === 'pc' || u === 'pcs') return 'pcs';
    if (u === 'box' || u === 'boxes' || u === 'carton' || u === 'cartons') return 'box';
    if (u === 'pack' || u === 'packs' || u === 'packet' || u === 'packets') return 'pack';
    if (u === 'kg' || u === 'kgs' || u === 'kilogram' || u === 'kilograms') return 'kg';
    if (u === 'm' || u === 'meter' || u === 'meters' || u === 'metre' || u === 'metres') return 'm';
    if (u === 'l' || u === 'liter' || u === 'liters' || u === 'litre' || u === 'litres') return 'liters';
    if (u === 'pair' || u === 'pairs') return 'pair';
    if (u === 'bottle' || u === 'bottles') return 'bottle';
    return u || 'pcs';
  };

  const runModalAiScanFromDataUrl = async (
    visionImageDataUrl: string,
    thumbnailDataUrl: string,
    sourceFileName?: string
  ) => {
    const now = Date.now();
    if (!visionImageDataUrl || aiScanInFlightRef.current || aiCooldownSeconds > 0) return;
    if (now - lastAiScanTapRef.current < 800) return;

    lastAiScanTapRef.current = now;
    aiScanInFlightRef.current = true;
    setIsAiIdentifying(true);
    setAiIdentifyError(null);
    setAiIdentifyResult(null);
    lastFailedScanRef.current = {
      mode: 'modalReview',
      visionImageDataUrl,
      thumbnailDataUrl,
      sourceFileName,
    };

    try {
      const storeCategories = Array.from(
        new Set([
          ...(consolidatedCategories || []).map((c) => c.name),
          ...(products || []).map((p) => p.category).filter(Boolean),
        ])
      );

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 22000);
      let response: Response;
      try {
        response = await fetch('/api/ai/identify-product', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            imageBase64: visionImageDataUrl,
            fileName: sourceFileName || '',
            hintCategory: editingProduct?.category || storeCategories[0] || 'Electronics',
            storeCategories,
            allowPartialOnUnclear: true,
            existingProducts: products.map((p) => ({
              id: p.id,
              name: p.name,
              sku: p.sku,
              barcode: p.barcode,
              sellingPrice: p.sellingPrice,
              costPrice: p.costPrice,
              category: p.category,
              stockQuantity: p.stockQuantity,
              unit: p.unit,
            })),
          }),
        });
      } finally {
        window.clearTimeout(timeoutId);
      }

      const parsed = await parseAiHttpResponse<any>(
        response,
        'Could not scan photo with AI. Ensure clear lighting or fill in the item fields manually.',
        RATE_LIMIT_SCANNER_MESSAGE
      );
      if (!parsed.ok || !parsed.data) {
        if (parsed.isRateLimited) {
          setAiCooldownSeconds(5);
        }
        setAiIdentifyError(parsed.errorMessage);
        return;
      }

      const data = parsed.data;
      lastFailedScanRef.current = null;

      const matchedCat =
        storeCategories.find(
          (c) => c.toLowerCase() === String(data.suggestedCategory || data.category || '').trim().toLowerCase()
        ) ||
        String(data.suggestedCategory || data.category || '').trim() ||
        editingProduct?.category ||
        storeCategories[0] ||
        'Electronics';

      const matchedProductObj = data.matchedProductId
        ? products.find((p) => p.id === data.matchedProductId)
        : undefined;

      const parsedPrice = Number(data.suggestedPriceKSh);
      const parsedCost = Number(data.suggestedCostKSh);

      setAiModalReview({
        name: String(data.suggestedName || data.name || '').trim(),
        category: matchedCat,
        subcategory: String(data.subcategory || '').trim() || editingProduct?.subcategory || 'General',
        barcode: String(data.suggestedBarcode || '').replace(/[^0-9A-Za-z\-]/g, '').trim(),
        sku: String(data.suggestedSku || '').trim(),
        unit: normalizeAiUnit(data.suggestedUnit || data.unit || editingProduct?.unit),
        costPrice: Number.isFinite(parsedCost) && parsedCost > 0 ? String(Math.round(parsedCost)) : '',
        sellingPrice: Number.isFinite(parsedPrice) && parsedPrice > 0 ? String(Math.round(parsedPrice)) : '',
        notes: String(data.suggestedNotes || data.description || '').trim(),
        attachThumbnail: Boolean(thumbnailDataUrl && thumbnailDataUrl.length < 95000),
        thumbnailDataUrl: thumbnailDataUrl || '',
        clarityWarning: data.isUnclearImage
          ? String(data.clarityMessage || '').trim() ||
            'Photo looks blurry or obscured. Review or edit the fields below before applying, or retake a clearer photo.'
          : undefined,
        existingMatchName: matchedProductObj?.name,
      });
    } catch (err: any) {
      const msg = String(err?.message || '');
      const hitRateLimit = isRateLimitTextOrStatus(undefined, msg);
      if (hitRateLimit) {
        setAiCooldownSeconds(5);
      }
      console.warn('Modal AI scan error:', msg || err);
      setAiIdentifyError(
        hitRateLimit
          ? RATE_LIMIT_SCANNER_MESSAGE
          : err?.name === 'AbortError'
          ? 'AI image scan timed out. Tap Retry or enter item details manually.'
          : msg || 'Unable to scan photo right now. Check your connection or enter item details manually.'
      );
    } finally {
      aiScanInFlightRef.current = false;
      setIsAiIdentifying(false);
    }
  };

  const handleModalAiFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/') && !file.name.match(/\.(jpg|jpeg|png|webp|gif|heic|heif|bmp|svg|avif)$/i)) {
      setAiIdentifyError('Please select a valid image file (JPG, PNG, WEBP, HEIC).');
      return;
    }

    setIsAiIdentifying(true);
    setAiIdentifyError(null);
    setAiIdentifyResult(null);

    try {
      const [visionDataUrl, thumbnailDataUrl] = await Promise.all([
        optimizeImageFile(file, 720, 0.8),
        optimizeImageFile(file, 320, 0.62),
      ]);

      if (!visionDataUrl || visionDataUrl.length < 50) {
        throw new Error('Could not read the selected photo.');
      }

      await runModalAiScanFromDataUrl(visionDataUrl, thumbnailDataUrl || visionDataUrl, file.name);
    } catch (err: any) {
      console.error('Error preparing image for AI scan:', err);
      setIsAiIdentifying(false);
      setAiIdentifyError('Could not process this image file. Please try taking a clearer photo.');
    }
  };

  const handleApplyAiReviewToForm = () => {
    if (!aiModalReview) return;
    const catName = aiModalReview.category.trim();
    const catInList = consolidatedCategories.find((c) => c.name.toLowerCase() === catName.toLowerCase());
    if (catName && !catInList) {
      setIsCustomCategoryInput(true);
      setCustomCategoryName(catName);
    } else if (catInList) {
      setIsCustomCategoryInput(false);
      setCustomCategoryName('');
    }

    const parsedCost = parseFloat(aiModalReview.costPrice);
    const parsedSelling = parseFloat(aiModalReview.sellingPrice);
    const hasCost = Number.isFinite(parsedCost) && parsedCost > 0;
    const hasSelling = Number.isFinite(parsedSelling) && parsedSelling > 0;

    setEditingProduct((prev) => {
      if (!prev) return prev;
      const nextCost = hasCost ? Math.round(parsedCost) : prev.costPrice;
      const numericCost = Number(nextCost) || 0;
      const nextSelling =
        autoZeroMargin && hasCost && numericCost > 0
          ? numericCost
          : hasSelling
          ? Math.round(parsedSelling)
          : prev.sellingPrice;
      const numericSelling = Number(nextSelling) || 0;
      const nextMargin =
        autoZeroMargin && numericCost > 0
          ? 0
          : numericCost > 0 && numericSelling > 0
          ? Math.round(((numericSelling - numericCost) / numericCost) * 100)
          : prev.profitMargin;

      return {
        ...prev,
        name: aiModalReview.name.trim() || prev.name || '',
        category: (catInList ? catInList.name : catName) || prev.category || 'Electronics',
        subcategory:
          aiModalReview.subcategory.trim() ||
          catInList?.subcategories?.[0] ||
          prev.subcategory ||
          'General',
        unit: aiModalReview.unit || prev.unit || 'pcs',
        barcode: aiModalReview.barcode.trim() || prev.barcode || '',
        sku: aiModalReview.sku.trim() || prev.sku || '',
        costPrice: nextCost,
        sellingPrice: nextSelling,
        profitMargin: nextMargin,
        description: aiModalReview.notes.trim() || prev.description || '',
        imageUrl:
          showImageUI && aiModalReview.attachThumbnail && aiModalReview.thumbnailDataUrl
            ? aiModalReview.thumbnailDataUrl
            : prev.imageUrl,
      };
    });

    const appliedLabel = aiModalReview.name.trim() || 'AI suggested fields';
    setAiModalReview(null);
    setAiIdentifyError(null);
    setAiIdentifyResult(`Applied verified AI details for "${appliedLabel}" to the form.`);
  };

  const handleAiIdentifyProduct = async (
    imageDataUrl: string,
    targetProduct?: Partial<Product> | null,
    isManualInModal: boolean = false,
    sourceFileName?: string
  ) => {
    const now = Date.now();
    if (!imageDataUrl || aiScanInFlightRef.current || aiCooldownSeconds > 0) return;
    if (now - lastAiScanTapRef.current < 800) return;

    lastAiScanTapRef.current = now;
    aiScanInFlightRef.current = true;
    setIsAiIdentifying(true);
    setAiIdentifyResult(null);
    setAiIdentifyError(null);
    lastFailedScanRef.current = {
      mode: 'fullScan',
      visionImageDataUrl: imageDataUrl,
      thumbnailDataUrl: imageDataUrl,
      targetProduct,
      isManualInModal,
      sourceFileName,
    };

    try {
      const activeSupplier = suppliers.find((s) => s.id === selectedScanSupplierId) || suppliers[0];
      const targetSupplierId = isManualInModal && targetProduct?.supplierId ? targetProduct.supplierId : (activeSupplier?.id || '');
      const targetSupplierName = isManualInModal && targetProduct?.supplierName ? targetProduct.supplierName : (activeSupplier?.name || 'Direct Wholesale');
      const storeCategories = Array.from(
        new Set([
          ...(categories || []).map((c) => c.name),
          ...(products || []).map((p) => p.category).filter(Boolean),
        ])
      );

      // Send existing product catalog from local React state/IndexedDB as context (ZERO Firestore reads)
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 22000);
      let response: Response;
      try {
        response = await fetch('/api/ai/identify-product', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            imageBase64: imageDataUrl,
            fileName: sourceFileName || '',
            hintCategory: storeCategories[0] || 'Electronics',
            storeCategories,
            existingProducts: products.map((p) => ({
              id: p.id,
              name: p.name,
              sku: p.sku,
              barcode: p.barcode,
              sellingPrice: p.sellingPrice,
              costPrice: p.costPrice,
              category: p.category,
              stockQuantity: p.stockQuantity,
              unit: p.unit,
            })),
          }),
        });
      } finally {
        window.clearTimeout(timeoutId);
      }

      const parsed = await parseAiHttpResponse<any>(
        response,
        `AI Vision could not identify this photo (HTTP ${response.status}). Ensure clear lighting or enter details manually.`,
        RATE_LIMIT_SCANNER_MESSAGE
      );
      const data = parsed.data;

      if (!parsed.ok || !data || !data.name) {
        if (parsed.isRateLimited) {
          setAiCooldownSeconds(5);
        }
        setAiIdentifyError(parsed.errorMessage);
        return;
      }

      lastFailedScanRef.current = null;

      const current = targetProduct || editingProduct;
      const itemName = String(data.name).trim();
      const itemCategory = (data.category && String(data.category).trim()) || current?.category || storeCategories[0] || 'Electronics';
      const itemSubcategory = (data.subcategory && String(data.subcategory).trim()) || current?.subcategory || categories[0]?.subcategories?.[0] || 'General';
      const itemSizeCapacity = data.sizeCapacity ? String(data.sizeCapacity).trim() : (current?.sizeCapacity || '');
      const itemUnit = data.unit ? String(data.unit).trim() : (current?.unit || 'pcs');
      const itemBarcode = data.suggestedBarcode
        ? String(data.suggestedBarcode).replace(/[^0-9A-Za-z\-]/g, '').trim()
        : '';

      const parsedPrice = Number(data.suggestedPriceKSh);
      const itemPrice = Number.isFinite(parsedPrice) && parsedPrice > 0
        ? Math.round(parsedPrice)
        : (Number(current?.sellingPrice) || 0);

      const parsedCost = Number(data.suggestedCostKSh);
      const itemCost = Number.isFinite(parsedCost) && parsedCost > 0
        ? Math.round(parsedCost)
        : (itemPrice > 0 ? Math.round(itemPrice * 0.72) : (Number(current?.costPrice) || 0));

      const itemDescription = data.description && String(data.description).trim()
        ? String(data.description).trim()
        : `${itemName} (${itemCategory} - ${itemSubcategory}).`;
      const itemSku = (data.suggestedSku && String(data.suggestedSku).trim()) || `ROF-${Math.floor(1000 + Math.random() * 9000)}`;

      if (showAiScanModal && !isManualInModal && !showModal) {
        const stagedDraftItem: Product = {
          id: current?.id && !current.id.startsWith('prod-') ? current.id : `prod-draft-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          name: itemName,
          sku: itemSku,
          barcode: itemBarcode || current?.barcode || generateAutoBarcode(),
          category: itemCategory,
          subcategory: itemSubcategory,
          sizeCapacity: itemSizeCapacity,
          description: itemDescription,
          costPrice: itemCost,
          sellingPrice: itemPrice,
          stockQuantity: current?.stockQuantity || 10,
          minStockAlert: current?.minStockAlert || 5,
          unit: itemUnit,
          supplierId: targetSupplierId,
          supplierName: targetSupplierName,
          imageUrl: imageDataUrl,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        setDraftItems((prev) => [stagedDraftItem, ...prev]);
        setScannedReviewItem(stagedDraftItem);
        setEditingProduct(null);
        setAutoAddSuccessToast(
          `✨ Identified: "${stagedDraftItem.name}" (${stagedDraftItem.category})${stagedDraftItem.sellingPrice > 0 ? ` @ ${formatMoney(stagedDraftItem.sellingPrice)}` : ''}. Review details below or save.`
        );
        setTimeout(() => setAutoAddSuccessToast(null), 8000);
      } else {
        setEditingProduct((prev) => {
          const base = prev || current || {
            id: `prod-${Date.now()}`,
            name: itemName,
            sku: itemSku,
            barcode: itemBarcode || generateAutoBarcode(),
            category: itemCategory,
            subcategory: itemSubcategory,
            sizeCapacity: itemSizeCapacity,
            costPrice: itemCost,
            sellingPrice: itemPrice,
            stockQuantity: 10,
            minStockAlert: 5,
            unit: itemUnit,
            supplierId: targetSupplierId,
            supplierName: targetSupplierName,
            description: itemDescription,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };

          return {
            ...base,
            name: itemName,
            category: itemCategory,
            subcategory: itemSubcategory,
            sizeCapacity: itemSizeCapacity || base.sizeCapacity || '',
            unit: itemUnit || base.unit || 'pcs',
            barcode: itemBarcode || base.barcode || generateAutoBarcode(),
            sellingPrice: itemPrice,
            costPrice: itemCost,
            description: itemDescription,
            sku: itemSku,
            supplierId: targetSupplierId,
            supplierName: targetSupplierName,
            imageUrl: imageDataUrl,
          };
        });
        setShowModal(true);
        setShowAiScanModal(false);
        setAiIdentifyResult(
          `✨ AI Scanned: "${itemName}" (${itemCategory})${itemPrice > 0 ? ` - Est. ${formatMoney(itemPrice)}` : ''}`
        );
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      const hitRateLimit = isRateLimitTextOrStatus(undefined, msg);
      if (hitRateLimit) {
        setAiCooldownSeconds(5);
      }
      console.warn('Error running AI Camera product identification:', msg || err);
      setAiIdentifyError(
        hitRateLimit
          ? RATE_LIMIT_SCANNER_MESSAGE
          : err?.name === 'AbortError'
          ? 'AI image scan timed out. Tap Retry or enter item details manually.'
          : msg || 'Unable to reach AI Vision service. Check your connection or enter details manually.'
      );
    } finally {
      aiScanInFlightRef.current = false;
      setIsAiIdentifying(false);
    }
  };

  const handleRetryFailedAiScan = () => {
    if (aiScanInFlightRef.current || isAiIdentifying || aiCooldownSeconds > 0) return;
    const last = lastFailedScanRef.current;
    if (!last) return;
    if (last.mode === 'modalReview') {
      runModalAiScanFromDataUrl(last.visionImageDataUrl, last.thumbnailDataUrl, last.sourceFileName);
    } else {
      handleAiIdentifyProduct(
        last.visionImageDataUrl,
        last.targetProduct,
        Boolean(last.isManualInModal),
        last.sourceFileName
      );
    }
  };

  const handleClearPhotoAndMemory = () => {
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';

    setEditingProduct((prev) => (prev ? { ...prev, imageUrl: '' } : null));
    setAiIdentifyResult(null);
    setAiIdentifyError(null);
    setIsAiIdentifying(false);
    setIsUploadingPhoto(false);
  };

  const processImageFile = async (file: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/') && !file.name.match(/\.(jpg|jpeg|png|webp|gif|heic|heif|bmp|svg|avif)$/i)) {
      setAiIdentifyError('Please select a valid image file (JPG, PNG, WEBP, GIF, HEIC).');
      return;
    }

    setIsUploadingPhoto(true);
    setAiIdentifyError(null);

    try {
      // 1. Optimize directly for crisp OCR/packaging recognition within compact payload size
      const compressedDataUrl = await optimizeImageFile(file, 720, 0.8);
      const thumbnailDataUrl = await optimizeImageFile(file, 320, 0.62);

      if (!compressedDataUrl || compressedDataUrl.length < 50) {
        throw new Error('Image could not be compressed');
      }

      if (showModal && !showAiScanModal) {
        setIsUploadingPhoto(false);
        await runModalAiScanFromDataUrl(compressedDataUrl, thumbnailDataUrl || compressedDataUrl, file.name);
        return;
      }

      // 2. Set the compressed image preview without fabricating a placeholder product name
      setEditingProduct((prev) => {
        const base = prev || {
          id: `prod-${Date.now()}`,
          name: '',
          sku: `ROF-${Math.floor(1000 + Math.random() * 9000)}`,
          barcode: generateAutoBarcode(),
          category: categories[0]?.name || 'Electronics',
          subcategory: categories[0]?.subcategories[0] || 'General',
          sizeCapacity: '',
          costPrice: 0,
          sellingPrice: 0,
          stockQuantity: 10,
          minStockAlert: 5,
          unit: 'pcs',
          supplierId: suppliers[0]?.id || '',
          supplierName: suppliers[0]?.name || 'Direct Wholesale',
          description: '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        return { ...base, imageUrl: thumbnailDataUrl || compressedDataUrl };
      });

      setIsUploadingPhoto(false);

      // 3. Run AI identification with the photo and pass the real file name
      if (showAiScanModal || !showModal) {
        handleAiIdentifyProduct(compressedDataUrl, null, false, file.name);
      }
    } catch (err) {
      console.error('Error optimizing image file:', err);
      setIsUploadingPhoto(false);
      setAiIdentifyError('Could not process this image file. Please try taking a fresh photo.');
    }
  };

  const handlePhotoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processImageFile(file);
    }
    e.target.value = '';
  };

  const handleBatchGalleryFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileList = Array.from(files) as File[];
    e.target.value = '';

    setIsBatchScanning(true);
    setAiIdentifyError(null);
    setBatchProgress({ current: 0, total: fileList.length });

    const newBatchDrafts: Product[] = [];
    const storeCategories = Array.from(
      new Set([
        ...(categories || []).map((c) => c.name),
        ...(products || []).map((p) => p.category).filter(Boolean),
      ])
    );
    let failedCount = 0;
    let firstErrorMessage = '';

    for (let i = 0; i < fileList.length; i++) {
      const file: File = fileList[i];
      setBatchProgress({
        current: i + 1,
        total: fileList.length,
        currentName: file.name,
      });

      try {
        const compressedDataUrl = await optimizeImageFile(file, 800, 0.8);
        if (!compressedDataUrl) continue;

        const response = await fetch('/api/ai/identify-product', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: compressedDataUrl,
            fileName: file.name,
            hintCategory: storeCategories[0] || 'Electronics',
            storeCategories,
            existingProducts: products.map((p) => ({
              id: p.id,
              name: p.name,
              sku: p.sku,
              barcode: p.barcode,
              sellingPrice: p.sellingPrice,
              costPrice: p.costPrice,
              category: p.category,
              stockQuantity: p.stockQuantity,
              unit: p.unit,
            })),
          }),
        });

        const parsed = await parseAiHttpResponse<any>(
          response,
          `AI Vision returned HTTP ${response.status}.`,
          RATE_LIMIT_SCANNER_MESSAGE
        );
        const data = parsed.data;
        if (!parsed.ok || !data || !data.name) {
          failedCount++;
          if (!firstErrorMessage) {
            firstErrorMessage = parsed.errorMessage;
          }
          if (parsed.isRateLimited) {
            setAiCooldownSeconds(5);
            break;
          }
          continue;
        }

        const activeSupplier = suppliers.find((s) => s.id === selectedScanSupplierId) || suppliers[0];
        const finalName = String(data.name).trim();
        const autoCategory = (data.category && String(data.category).trim()) || storeCategories[0] || 'Electronics';
        const autoSubcategory = (data.subcategory && String(data.subcategory).trim()) || categories[0]?.subcategories?.[0] || 'General';
        const parsedPrice = Number(data.suggestedPriceKSh);
        const autoPrice = Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.round(parsedPrice) : 0;
        const parsedCost = Number(data.suggestedCostKSh);
        const autoCost = Number.isFinite(parsedCost) && parsedCost > 0
          ? Math.round(parsedCost)
          : (autoPrice > 0 ? Math.round(autoPrice * 0.72) : 0);
        const autoDesc = (data.description && String(data.description).trim()) || `${finalName} (${autoCategory} - ${autoSubcategory}).`;
        const autoBarcode = data.suggestedBarcode
          ? String(data.suggestedBarcode).replace(/[^0-9A-Za-z\-]/g, '').trim()
          : '';

        const autoProduct: Product = {
          id: `prod-draft-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          name: finalName,
          sku: (data.suggestedSku && String(data.suggestedSku).trim()) || `ROF-${Math.floor(1000 + Math.random() * 9000)}`,
          barcode: autoBarcode || generateAutoBarcode(),
          category: autoCategory,
          subcategory: autoSubcategory,
          sizeCapacity: data.sizeCapacity ? String(data.sizeCapacity).trim() : '',
          description: autoDesc,
          costPrice: autoCost,
          sellingPrice: autoPrice,
          stockQuantity: 10,
          minStockAlert: 5,
          unit: data.unit ? String(data.unit).trim() : 'pcs',
          supplierId: activeSupplier?.id || '',
          supplierName: activeSupplier?.name || 'Direct Wholesale',
          imageUrl: compressedDataUrl,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        newBatchDrafts.push(autoProduct);
      } catch (err: any) {
        failedCount++;
        if (!firstErrorMessage) {
          firstErrorMessage = err?.message || 'Network or AI service error.';
        }
        console.error('Error processing batch gallery file:', file.name, err);
      }
    }

    if (newBatchDrafts.length > 0) {
      setDraftItems((prev) => [...newBatchDrafts, ...prev]);
    }

    setIsBatchScanning(false);

    if (failedCount > 0) {
      setAiIdentifyError(
        `${failedCount} of ${fileList.length} photo(s) could not be identified: ${firstErrorMessage}`
      );
      if (newBatchDrafts.length > 0) {
        setAutoAddSuccessToast(
          `📦 Staged ${newBatchDrafts.length} identified item(s) into local drafts.`
        );
        setTimeout(() => setAutoAddSuccessToast(null), 8000);
      }
      return;
    }

    setShowAiScanModal(false);
    if (newBatchDrafts.length > 0) {
      setAutoAddSuccessToast(
        `📦 Staged ${newBatchDrafts.length} item${newBatchDrafts.length > 1 ? 's' : ''} from gallery into local drafts! Click "Save & Sync Items" to commit via single batch write.`
      );
      setTimeout(() => setAutoAddSuccessToast(null), 8000);
    }
  };

  // Modal State for On-The-Fly New Supplier
  const [showAddSupplierModal, setShowAddSupplierModal] = useState(false);
  const [newSupName, setNewSupName] = useState('');
  const [newSupContact, setNewSupContact] = useState('');
  const [newSupPhone, setNewSupPhone] = useState('');
  const [newSupEmail, setNewSupEmail] = useState('');
  const [newSupAddress, setNewSupAddress] = useState('');

  const handleSaveNewSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupName.trim()) return;

    const createdSupplier: Supplier = {
      id: `sup-${Date.now()}`,
      name: newSupName.trim(),
      contactPerson: newSupContact.trim() || 'General Sales Dept',
      phone: newSupPhone.trim() || 'N/A',
      email: newSupEmail.trim() || 'contact@supplier.com',
      address: newSupAddress.trim() || 'Wholesale Industrial District',
      totalSuppliedValue: 0,
    };

    if (onAddSupplier) {
      onAddSupplier(createdSupplier);
    }

    if (editingProduct) {
      setEditingProduct((prev) =>
        prev
          ? {
              ...prev,
              supplierId: createdSupplier.id,
              supplierName: createdSupplier.name,
            }
          : prev
      );
    }

    setSelectedScanSupplierId(createdSupplier.id);
    setIsCustomSupplierInput(false);
    setCustomSupplierName('');

    setNewSupName('');
    setNewSupContact('');
    setNewSupPhone('');
    setNewSupEmail('');
    setNewSupAddress('');
    setShowAddSupplierModal(false);
    setAutoAddSuccessToast(`✨ Supplier "${createdSupplier.name}" added and assigned!`);
    setTimeout(() => setAutoAddSuccessToast(null), 5000);
  };

  // Consolidate categories from prop 'categories' and all categories & subcategories present in 'products'
  const consolidatedCategories = React.useMemo(() => {
    const categoryMap = new Map<string, Set<string>>();

    // 1. Add categories from categories prop
    (categories || []).forEach((cat: any) => {
      if (!cat.name) return;
      const cName = cat.name.trim();
      if (!categoryMap.has(cName)) {
        categoryMap.set(cName, new Set());
      }
      const subSet = categoryMap.get(cName)!;
      (cat.subcategories || []).forEach((sub: string) => {
        if (sub) subSet.add(sub.trim());
      });
    });

    // 2. Add categories and subcategories from products (including all imported items)
    (products || []).forEach((prod) => {
      const catName = prod.category ? prod.category.trim() : 'General';
      const subName = prod.subcategory ? prod.subcategory.trim() : '';
      if (!categoryMap.has(catName)) {
        categoryMap.set(catName, new Set());
      }
      if (subName) {
        categoryMap.get(catName)!.add(subName);
      }
    });

    // Convert map to array
    const result: { id: string; name: string; subcategories: string[] }[] = [];
    categoryMap.forEach((subSet, catName) => {
      const subs = Array.from(subSet).sort((a, b) => a.localeCompare(b));
      result.push({
        id: `cat-${catName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        name: catName,
        subcategories: subs.length > 0 ? subs : ['General'],
      });
    });

    return result.sort((a, b) => a.name.localeCompare(b.name));
  }, [categories, products]);

  // Available subcategories for dropdown filter
  const currentCategoryObj = consolidatedCategories.find((c) => c.name === selectedCategory);
  const availableSubcategories = currentCategoryObj ? currentCategoryObj.subcategories : [];

  // Smart Alphanumeric Normalizer (ignores hyphens, slashes, punctuation, extra spaces)
  const normalizeSearchText = (str: string) => (str || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  // Advanced Multi-Token & Attribute Search Matcher with relevance scoring
  const checkProductSearchMatch = React.useCallback((p: Product, rawQuery: string): { matched: boolean; score: number } => {
    const trimmed = rawQuery.trim().toLowerCase();
    if (!trimmed) return { matched: true, score: 0 };

    const rawBarcode = showBarcodeUI ? (p.barcode || '').toLowerCase() : '';
    const rawSku = (p.sku || '').toLowerCase();
    const rawName = (p.name || '').toLowerCase();
    const rawCat = (p.category || '').toLowerCase();
    const rawSub = (p.subcategory || '').toLowerCase();
    const rawSize = (p.sizeCapacity || '').toLowerCase();
    const rawDesc = (p.description || '').toLowerCase();
    const rawSupplier = (p.supplierName || '').toLowerCase();

    // 1. Exact Barcode or SKU match (Highest priority - instant barcode scanner hit)
    if ((showBarcodeUI && rawBarcode === trimmed) || rawSku === trimmed) {
      return { matched: true, score: 1000 };
    }
    if ((showBarcodeUI && rawBarcode.startsWith(trimmed)) || rawSku.startsWith(trimmed)) {
      return { matched: true, score: 800 };
    }

    // 2. Exact or prefix Name match
    if (rawName === trimmed) {
      return { matched: true, score: 600 };
    }
    if (rawName.startsWith(trimmed)) {
      return { matched: true, score: 500 };
    }

    // 3. Punctuation-agnostic alphanumeric match (e.g. "US001" matches "US-001", "typec" matches "type-c", "256gb" matches "256 gb")
    const normQuery = normalizeSearchText(trimmed);
    if (normQuery.length >= 2) {
      if ((showBarcodeUI && normalizeSearchText(rawBarcode).includes(normQuery)) || normalizeSearchText(rawSku).includes(normQuery)) {
        return { matched: true, score: 400 };
      }
      if (normalizeSearchText(rawName).includes(normQuery)) {
        return { matched: true, score: 350 };
      }
    }

    // 4. Multi-token search (Every space-separated word token must match in at least one attribute)
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const combinedText = `${rawName} ${rawSku} ${rawBarcode} ${rawCat} ${rawSub} ${rawSize} ${rawDesc} ${rawSupplier}`;
    const normCombined = normalizeSearchText(combinedText);

    const allTokensMatch = tokens.every((token) => {
      if (combinedText.includes(token)) return true;
      const normTok = normalizeSearchText(token);
      if (normTok.length >= 2 && normCombined.includes(normTok)) return true;
      // Singular / plural fallback (e.g. "chargers" matches "charger", "trousers" matches "trouser")
      if (token.endsWith('s') && token.length > 3 && combinedText.includes(token.slice(0, -1))) return true;
      if (token.endsWith('es') && token.length > 4 && combinedText.includes(token.slice(0, -2))) return true;
      return false;
    });

    if (allTokensMatch) {
      let score = 200;
      if (rawName.includes(trimmed)) score += 50;
      if (rawCat.includes(trimmed) || rawSub.includes(trimmed)) score += 30;
      if (rawSize.includes(trimmed)) score += 40;
      return { matched: true, score };
    }

    return { matched: false, score: 0 };
  }, [showBarcodeUI]);

  // Products matching search across ALL categories (to detect if category filter is hiding items)
  const globalSearchMatches = React.useMemo(() => {
    const query = searchTerm.trim();
    if (!query) return [];
    return products.filter((p) => {
      const outOfStockOk = hasWorkerPermission(currentUser, 'canViewOutOfStock') || p.stockQuantity > 0;
      return outOfStockOk && checkProductSearchMatch(p, query).matched;
    });
  }, [products, searchTerm, currentUser, checkProductSearchMatch]);

  // Filtered & Ranked list
  const filteredProducts = React.useMemo(() => {
    const scoredList: { product: Product; score: number }[] = [];

    products.forEach((p) => {
      const searchRes = checkProductSearchMatch(p, searchTerm);
      if (!searchRes.matched) return;

      const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
      const matchesSubCat = selectedSubcategory === 'All' || p.subcategory === selectedSubcategory;
      const matchesLowStock = !showLowStockOnly || p.stockQuantity <= p.minStockAlert;
      const matchesExpiring = !showExpiryUI || !showExpiringOnly || (() => {
        const exp = evaluateProductExpiry(p.expiryDate, expiryAlertDays);
        return exp.status === 'expired' || exp.status === 'expiring_soon';
      })();
      const matchesOutOfStockPerm = hasWorkerPermission(currentUser, 'canViewOutOfStock') || p.stockQuantity > 0;

      const matchesSupplier =
        selectedSupplier === 'All' || (p.supplierName && p.supplierName.trim() === selectedSupplier.trim());

      let matchesPrice = true;
      if (priceRange === 'under_500') matchesPrice = p.sellingPrice < 500;
      else if (priceRange === '500_2000') matchesPrice = p.sellingPrice >= 500 && p.sellingPrice <= 2000;
      else if (priceRange === '2000_10000') matchesPrice = p.sellingPrice > 2000 && p.sellingPrice <= 10000;
      else if (priceRange === 'over_10000') matchesPrice = p.sellingPrice > 10000;

      let matchesAge = true;
      if (productAge !== 'all' && p.createdAt) {
        const createdTime = new Date(p.createdAt).getTime();
        const diffMs = Date.now() - createdTime;
        const diffDays = diffMs / (1000 * 60 * 60 * 24);
        if (productAge === 'today') matchesAge = diffDays <= 1;
        else if (productAge === '7_days') matchesAge = diffDays <= 7;
        else if (productAge === '30_days') matchesAge = diffDays <= 30;
        else if (productAge === '90_days') matchesAge = diffDays <= 90;
        else if (productAge === 'older_90') matchesAge = diffDays > 90;
      }

      let matchesPerf = true;
      const perf = performanceMap[p.id];
      if (performanceFilter === 'high_sales_high_profit') {
        matchesPerf = perf?.tier === 'high_sales_high_profit';
      } else if (performanceFilter === 'low_sales') {
        matchesPerf = perf?.tier === 'low_sales_low_profit' || perf?.tier === 'low_sales_high_profit';
      } else if (performanceFilter === 'high_sales_low_profit') {
        matchesPerf = perf?.tier === 'high_sales_low_profit';
      } else if (performanceFilter === 'low_sales_high_profit') {
        matchesPerf = perf?.tier === 'low_sales_high_profit';
      } else if (performanceFilter === 'unranked_no_sales') {
        matchesPerf = perf?.tier === 'unranked_no_sales';
      }

      if (
        matchesCat &&
        matchesSubCat &&
        matchesLowStock &&
        matchesExpiring &&
        matchesOutOfStockPerm &&
        matchesSupplier &&
        matchesPrice &&
        matchesAge &&
        matchesPerf
      ) {
        scoredList.push({ product: p, score: searchRes.score });
      }
    });

    // If active search query, sort by relevance score descending so exact/best matches appear first
    if (searchTerm.trim()) {
      scoredList.sort((a, b) => b.score - a.score);
    }

    return scoredList.map((item) => item.product);
  }, [
    products,
    searchTerm,
    selectedCategory,
    selectedSubcategory,
    showLowStockOnly,
    showExpiringOnly,
    showExpiryUI,
    expiryAlertDays,
    currentUser,
    selectedSupplier,
    priceRange,
    productAge,
    performanceFilter,
    performanceMap,
    checkProductSearchMatch,
  ]);

  // Critical UX Fix: Always reset pagination page to 1 whenever search query or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedCategory, selectedSubcategory, showLowStockOnly, selectedSupplier, priceRange, productAge, performanceFilter]);

  // 1-Click Reset All Filters & Search
  const handleResetAllSearchAndFilters = () => {
    setSearchTerm('');
    setSelectedCategory('All');
    setSelectedSubcategory('All');
    setShowLowStockOnly(false);
    setSelectedSupplier('All');
    setPriceRange('all');
    setProductAge('all');
    setPerformanceFilter('All');
    setCurrentPage(1);
  };

  // Grouped products for Grouped Hierarchy View mode
  const groupedProducts = React.useMemo(() => {
    const groups: Record<string, Record<string, Product[]>> = {};

    filteredProducts.forEach((p) => {
      const cat = p.category ? p.category.trim() : 'Uncategorized';
      const sub = p.subcategory ? p.subcategory.trim() : 'General';

      if (!groups[cat]) {
        groups[cat] = {};
      }
      if (!groups[cat][sub]) {
        groups[cat][sub] = [];
      }
      groups[cat][sub].push(p);
    });

    return groups;
  }, [filteredProducts]);

  const toggleCategoryCollapse = (catName: string) => {
    setCollapsedCategories((prev) => ({ ...prev, [catName]: !prev[catName] }));
  };

  const handleExpandAllCategories = () => {
    setCollapsedCategories({});
  };

  const handleCollapseAllCategories = () => {
    const allCollapsed: Record<string, boolean> = {};
    Object.keys(groupedProducts).forEach((cat) => {
      allCollapsed[cat] = true;
    });
    setCollapsedCategories(allCollapsed);
  };

  // Calculate Pagination Slices with safe clamping (prevents empty table bug when search narrows items)
  const totalPages = itemsPerPage > 0 ? Math.max(1, Math.ceil(filteredProducts.length / itemsPerPage)) : 1;
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safeCurrentPage - 1) * itemsPerPage;
  const paginatedProducts =
    itemsPerPage > 0 ? filteredProducts.slice(startIndex, startIndex + itemsPerPage) : filteredProducts;

  // Role-checked Delete Product Handler
  const handleDeleteProductWithRoleCheck = (productId: string, productName: string) => {
    onDeleteProduct(productId);
  };

  // Open modal for NEW item
  const handleOpenNewModal = (prefillCategory?: string, prefillSubcategory?: string) => {
    if (!canEditInventory(currentUser.role)) {
      alert(`Access Denied: ${currentUser.role} accounts cannot add new inventory items. Manager, Admin, or Inventory Staff authorization required.`);
      return;
    }
    const autoCode = generateAutoBarcode();
    const defaultCat = prefillCategory || consolidatedCategories[0]?.name || 'Electronics';
    const defaultSub = prefillSubcategory || consolidatedCategories.find((c) => c.name === defaultCat)?.subcategories[0] || 'General';
    const activeScanSupplier = suppliers.find((s) => s.id === selectedScanSupplierId) || suppliers[0];
    const defaultSupId = activeScanSupplier?.id || suppliers[0]?.id || '';
    const defaultSupName = activeScanSupplier?.name || suppliers[0]?.name || 'Direct Wholesale';

    setIsCustomCategoryInput(false);
    setCustomCategoryName('');
    setIsCustomSubcategoryInput(false);
    setCustomSubcategoryName('');
    setIsCustomSupplierInput(false);
    setCustomSupplierName('');
    setShowAddSupplierModal(false);
    setShowLiveCameraModal(false);
    setShowDeduplicateModal(false);
    setShowImageStudioModal(false);
    setAiModalReview(null);
    setAiIdentifyError(null);
    setAiIdentifyResult(null);
    setProductFormError(null);

    setEditingProduct({
      id: `prod-${Date.now()}`,
      name: '',
      sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
      barcode: autoCode,
      category: defaultCat,
      subcategory: defaultSub,
      sizeCapacity: '',
      description: '',
      costPrice: '' as any,
      sellingPrice: '' as any,
      profitMargin: autoZeroMargin ? 0 : 30,
      stockQuantity: '' as any,
      minStockAlert: '' as any,
      unit: businessTypeConfig.defaultUnit || 'pcs',
      supplierId: defaultSupId,
      supplierName: defaultSupName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setShowModal(true);
  };

  // Open modal for EDITing item
  const handleOpenEditModal = (p: Product) => {
    if (!canEditInventory(currentUser.role)) {
      alert(`Access Denied: ${currentUser.role} accounts cannot modify inventory items. Manager, Admin, or Inventory Staff authorization required.`);
      return;
    }
    setIsCustomCategoryInput(false);
    setCustomCategoryName('');
    setIsCustomSubcategoryInput(false);
    setCustomSubcategoryName('');
    setIsCustomSupplierInput(false);
    setCustomSupplierName('');
    setShowAddSupplierModal(false);
    setShowLiveCameraModal(false);
    setShowDeduplicateModal(false);
    setShowImageStudioModal(false);
    setAiModalReview(null);
    setAiIdentifyError(null);
    setAiIdentifyResult(null);
    setProductFormError(null);
    setEditingProduct({
      ...p,
      costPrice: (p.costPrice === 0 || (p.costPrice as any) === '0' ? '' : p.costPrice) as any,
      sellingPrice: (p.sellingPrice === 0 || (p.sellingPrice as any) === '0' ? '' : p.sellingPrice) as any,
      profitMargin: p.profitMargin !== undefined ? p.profitMargin : (p.costPrice && p.costPrice > 0 ? Math.round(((p.sellingPrice - p.costPrice) / p.costPrice) * 100) : (autoZeroMargin ? 0 : 30)),
      stockQuantity: (p.stockQuantity === 0 || (p.stockQuantity as any) === '0' ? '' : p.stockQuantity) as any,
      minStockAlert: (p.minStockAlert === 0 || (p.minStockAlert as any) === '0' ? '' : p.minStockAlert) as any,
    });
    setShowModal(true);
  };

  // Save product submit
  const handleSubmitProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || !editingProduct.name) return;

    const finalCat = isCustomCategoryInput && customCategoryName.trim()
      ? customCategoryName.trim()
      : editingProduct.category || 'General';

    const finalSub = isCustomSubcategoryInput && customSubcategoryName.trim()
      ? customSubcategoryName.trim()
      : editingProduct.subcategory || 'General';

    const parseNum = (val: any, defaultVal = 0) => {
      if (val === '' || val === undefined || val === null) return defaultVal;
      const parsed = parseFloat(String(val));
      return isNaN(parsed) ? defaultVal : parsed;
    };

    const parseIntNum = (val: any, defaultVal = 0) => {
      if (val === '' || val === undefined || val === null) return defaultVal;
      const parsed = parseInt(String(val), 10);
      return isNaN(parsed) ? defaultVal : parsed;
    };

    let finalSupplierId = editingProduct.supplierId;
    let finalSupplierName = editingProduct.supplierName || 'Direct Wholesale';

    if (isCustomSupplierInput && customSupplierName.trim()) {
      const supName = customSupplierName.trim();
      const existing = suppliers.find(
        (s) => s.name.toLowerCase().trim() === supName.toLowerCase().trim()
      );
      if (existing) {
        finalSupplierId = existing.id;
        finalSupplierName = existing.name;
      } else {
        const createdSupplier: Supplier = {
          id: `sup-${Date.now()}`,
          name: supName,
          contactPerson: 'General Sales Dept',
          phone: 'N/A',
          email: 'contact@supplier.com',
          address: 'Wholesale Industrial District',
          totalSuppliedValue: 0,
        };
        if (onAddSupplier) {
          onAddSupplier(createdSupplier);
        }
        finalSupplierId = createdSupplier.id;
        finalSupplierName = createdSupplier.name;
        setSelectedScanSupplierId(createdSupplier.id);
      }
    } else if (!finalSupplierId && suppliers.length > 0) {
      finalSupplierId = suppliers[0].id;
      finalSupplierName = suppliers[0].name;
    }

    const cleanProdName = (editingProduct.name || '').trim();
    const finalProdName = (!cleanProdName || /^scanned\s*item$/i.test(cleanProdName) || /^unknown\s*product$/i.test(cleanProdName))
      ? `${finalCat} Item #${editingProduct.sku?.slice(-4) || '101'}`
      : cleanProdName;

    const cleanProdDesc = (editingProduct.description || '').trim();
    const finalProdDesc = (!cleanProdDesc || cleanProdDesc.toLowerCase() === finalProdName.toLowerCase())
      ? `${finalProdName} (${finalCat} - ${finalSub}). Saved to inventory.`
      : cleanProdDesc;

    const finalCost = parseNum(editingProduct.costPrice, 0);
    const finalSelling =
      autoZeroMargin && finalCost > 0 && (!editingProduct.sellingPrice || Number(editingProduct.sellingPrice) <= 0)
        ? finalCost
        : parseNum(editingProduct.sellingPrice, 0);

    if (!canSellBelowCost && finalCost > 0 && finalSelling > 0 && finalSelling < finalCost) {
      setProductFormError(
        `Blocked: Selling price (${formatMoney(finalSelling)}) cannot be lower than buying price (${formatMoney(finalCost)}) while "Can Sell Below Buying Price" is OFF.`
      );
      return;
    }
    setProductFormError(null);

    const parsedMarginNum = parseFloat(String(editingProduct.profitMargin));
    const safeDefaultMargin = autoZeroMargin ? 0 : 30;
    const computedMargin =
      finalCost > 0 && finalSelling > 0
        ? Math.round(((finalSelling - finalCost) / finalCost) * 100)
        : Number.isFinite(parsedMarginNum)
        ? parsedMarginNum
        : safeDefaultMargin;

    const nowIso = new Date().toISOString();
    const prodToSave: Product = {
      ...(editingProduct as Product),
      barcode: (editingProduct.barcode || editingProduct.sku || generateAutoBarcode()),
      name: finalProdName,
      description: finalProdDesc,
      category: finalCat,
      subcategory: finalSub,
      supplierId: finalSupplierId,
      supplierName: finalSupplierName,
      costPrice: finalCost,
      sellingPrice: finalSelling,
      profitMargin: computedMargin,
      stockQuantity: parseIntNum(editingProduct.stockQuantity, 0),
      minStockAlert: parseIntNum(editingProduct.minStockAlert, 0),
      expiryDate: editingProduct.expiryDate ? editingProduct.expiryDate.trim() : undefined,
      imageUrl: editingProduct.imageUrl || '',
      createdAt: editingProduct.createdAt || nowIso,
      updatedAt: nowIso,
    };

    onSaveProduct(prodToSave);
    setShowModal(false);
    setEditingProduct(null);
    setProductFormError(null);
    setIsCustomCategoryInput(false);
    setCustomCategoryName('');
    setIsCustomSubcategoryInput(false);
    setCustomSubcategoryName('');
    setIsCustomSupplierInput(false);
    setCustomSupplierName('');
  };

  // Generate barcode button in form
  const handleGenerateBarcodeInForm = () => {
    if (editingProduct) {
      setEditingProduct({
        ...editingProduct,
        barcode: generateAutoBarcode()
      });
    }
  };

  return (
    <div dir={dir} className="max-w-7xl mx-auto w-full px-1 sm:px-6 lg:px-8 py-2 sm:py-6 space-y-4 sm:space-y-6 flex-1 flex flex-col min-h-full pb-2 lg:pb-6">
      {/* Top Banner & View Mode Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-4 rounded-2xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-sky-950 border border-sky-800 text-sky-400 rounded-xl">
            <Package className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-bold text-lg text-slate-100 flex items-center gap-2">
              <span>{t('inventory.heading')}</span>
            </h2>
            <p className="text-xs text-slate-400">
              Manage 300+ items in Excel Grid layout or standard table view with AI Image Generation
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Tabs */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setInventoryViewMode('standard')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                inventoryViewMode === 'standard'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <List className="w-4 h-4" />
              <span>Standard Table</span>
            </button>

            <button
              id="btn-inventory-tab-cards"
              onClick={() => setInventoryViewMode('cards')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                inventoryViewMode === 'cards'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Visual Product Cards Grid with QR Code generators for store managers"
            >
              <LayoutGrid className="w-4 h-4" />
              <span>Product Cards</span>
            </button>

            <button
              onClick={() => setInventoryViewMode('excel')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                inventoryViewMode === 'excel'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Excel Grid View</span>
            </button>

            <button
              onClick={() => setInventoryViewMode('grouped')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                inventoryViewMode === 'grouped'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Grouped Hierarchy by Category & Sub-Category"
            >
              <FolderTree className="w-4 h-4" />
              <span>Grouped Hierarchy</span>
            </button>

            <button
              id="btn-inventory-tab-scan-history"
              onClick={() => setInventoryViewMode('scan_history')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                inventoryViewMode === 'scan_history'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Barcode Scanner History & Staff Audit Log"
            >
              <Barcode className="w-4 h-4" />
              <span>Scan History</span>
              {scanLogs.length > 0 && (
                <span className="bg-sky-400/20 text-sky-300 text-[10px] font-bold px-1.5 py-0.5 rounded-full border border-sky-400/30">
                  {scanLogs.length}
                </span>
              )}
            </button>

            <button
              id="btn-inventory-tab-heatmap"
              onClick={() => setInventoryViewMode('heatmap')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                inventoryViewMode === 'heatmap'
                  ? 'bg-gradient-to-r from-amber-600 via-rose-600 to-indigo-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Interactive D3 Category Stock Density & Inventory Imbalance Heatmap"
            >
              <Flame className="w-4 h-4 text-amber-400" />
              <span>Density Heatmap</span>
            </button>
          </div>

          {/* AI Predictive Restock Button */}
          <button
            id="btn-inventory-predictive-restock"
            onClick={() => setShowPredictiveRestockModal(true)}
            className="bg-gradient-to-r from-purple-600 via-indigo-600 to-sky-600 hover:from-purple-500 hover:to-sky-500 text-white font-extrabold px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg shadow-indigo-600/30 border border-indigo-400/40 relative cursor-pointer group"
            title="AI Predictive Restock: Real-time sales velocity analysis & smart replenishment suggestions"
          >
            <Sparkles className="w-4 h-4 text-amber-300 animate-pulse" />
            <span>Predictive Restock</span>
            {criticalRestockCount > 0 && (
              <span className="bg-rose-500 text-white text-[10px] font-black px-1.5 py-0.2 rounded-full shadow-sm animate-pulse">
                {criticalRestockCount}
              </span>
            )}
          </button>

          {onOpenStoreManagerModal && (
            <button
              id="btn-inventory-transfer-stock"
              onClick={onOpenStoreManagerModal}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg shadow-indigo-600/20"
              title="Transfer stock between store outlets and view branch inventory"
            >
              <ArrowRightLeft className="w-4 h-4" /> Transfer Stock / Outlets
            </button>
          )}

          {showBarcodeUI && (
            <button
              id="btn-inventory-open-scan-history-modal"
              onClick={() => setShowScanHistoryModal(true)}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg"
              title="Open Barcode Scanner History & Audit Log Modal"
            >
              <Barcode className="w-4 h-4 text-sky-400" />
              <span>Scan Log ({scanLogs.length})</span>
            </button>
          )}

          <button
            id="btn-inventory-import-sheet"
            onClick={() => setShowSheetImportModal(true)}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg shadow-emerald-600/20"
          >
            <FileSpreadsheet className="w-4 h-4" /> Import Sheet
          </button>

          {showBarcodeUI && hasWorkerPermission(currentUser, 'canGenerateBarcode') && (
            <button
              id="btn-inventory-print-barcodes"
              onClick={() => {
                const batchData = filteredProducts.map((p) => ({
                  name: p.name,
                  price: p.sellingPrice,
                  barcode: p.sku || p.barcode,
                  count: 1
                }));
                printBatchBarcodes(
                  batchData,
                  `Inventory QR Codes Catalog (${filteredProducts.length} items)`,
                  true,
                  safeGetJSON<string>('retail_pos_print_format_id', 'a4_40')
                );
              }}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg cursor-pointer"
              title="Print 1 QR code label for every item in current inventory view"
            >
              <QrCode className="w-4 h-4 text-sky-400" /> Print All QR Codes
            </button>
          )}

          <button
            id="btn-inventory-autodelete-duplicates"
            onClick={() => openDeduplicateModal(duplicateGroups.length > 0 ? 'auto' : 'manual')}
            className="bg-amber-950/80 hover:bg-amber-900 border border-amber-600/80 text-amber-200 font-extrabold px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg relative cursor-pointer"
            title="Scan inventory for repeated/duplicate items, auto-delete redundant copies, or manually merge selected items"
          >
            <Trash2 className="w-4 h-4 text-amber-400" />
            <span>Auto Delete Duplicates</span>
            {duplicateGroups.length > 0 && (
              <span className="bg-amber-500 text-slate-950 text-[10px] font-black px-1.5 py-0.2 rounded-full font-mono">
                {duplicateGroups.length}
              </span>
            )}
          </button>

          {canBulkEditInventory && (
            <button
              type="button"
              id="btn-inventory-bulk-edit"
              onClick={() => {
                if (selectedProductIds.size > 0) {
                  setShowBulkEditModal(true);
                } else {
                  setIsBulkSelectMode((prev) => !prev);
                }
              }}
              className={`font-bold px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg cursor-pointer border ${
                isBulkSelectMode || selectedProductIds.size > 0
                  ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 border-sky-300 font-black'
                  : 'bg-slate-800 hover:bg-slate-700 text-sky-300 border-sky-500/40'
              }`}
              title="Select multiple products to batch update selling prices or categories"
            >
              <CheckSquare className="w-4 h-4 shrink-0" />
              <span>
                {selectedProductIds.size > 0
                  ? `Bulk Edit (${selectedProductIds.size})`
                  : isBulkSelectMode
                  ? 'Selecting Items...'
                  : 'Bulk Edit'}
              </span>
            </button>
          )}

          {canBulkEditInventory && (
            <button
              type="button"
              id="btn-inventory-auditor"
              onClick={() => setShowInventoryAuditorModal(true)}
              className={`font-bold px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg cursor-pointer border relative ${
                lossMakingProductsCount > 0
                  ? 'bg-rose-950/85 hover:bg-rose-900 border-rose-500/60 text-rose-200'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-emerald-300'
              }`}
              title="Audit products selling at or below cost price and apply Quick Mark-up"
            >
              <ShieldAlert className={`w-4 h-4 shrink-0 ${lossMakingProductsCount > 0 ? 'text-rose-400' : 'text-emerald-400'}`} />
              <span>Inventory Auditor</span>
              {lossMakingProductsCount > 0 && (
                <span className="bg-rose-500 text-white text-[10px] font-black px-1.5 py-0.2 rounded-full font-mono tabular-nums">
                  {lossMakingProductsCount}
                </span>
              )}
            </button>
          )}

          {hasWorkerPermission(currentUser, 'canAddNewProducts') && (
            <>
              <button
                id="btn-inventory-add-item"
                onClick={() => handleOpenNewModal()}
                className="bg-sky-600 hover:bg-sky-500 text-white font-bold px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg shadow-sky-600/20"
              >
                <Plus className="w-4 h-4" /> {t('inventory.addNewItem')}
              </button>

              <button
                id="btn-inventory-receipt-scan"
                onClick={() => setShowReceiptScanModal(true)}
                className="bg-gradient-to-r from-purple-600 via-indigo-600 to-sky-600 hover:from-purple-500 hover:to-sky-500 text-white font-extrabold px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg shadow-purple-600/25 border border-purple-400/40 cursor-pointer"
                title="Scan physical receipt, supplier invoice or delivery note - AI automatically detects items and adds new items into stock!"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
                <span>🧾 AI Scan Receipt / Invoice</span>
              </button>

              <button
                id="btn-inventory-gallery-auto-add"
                onClick={() => {
                  setShowAiScanModal(true);
                  // Trigger gallery picker directly
                  galleryInputRef.current?.click();
                }}
                className="bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white font-extrabold px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-2 shadow-lg shadow-teal-600/20 border border-teal-400/40 cursor-pointer"
                title="Pick a photo from your mobile phone gallery - AI extracts specs & auto-adds to inventory!"
              >
                <Smartphone className="w-4 h-4 text-emerald-300" />
                <span>📱 Phone Gallery (AI Add)</span>
              </button>

              <button
                id="btn-inventory-camera-auto-add"
                onClick={() => {
                  setShowAiScanModal(true);
                }}
                className="bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black px-4 py-2 rounded-xl text-xs transition flex items-center gap-2 shadow-lg shadow-emerald-500/30 border border-emerald-300/50 cursor-pointer"
                title="Snap phone camera photo, choose from mobile gallery or batch add multiple items - AI will automatically identify, categorize & add items into stock!"
              >
                <Sparkles className="w-4 h-4 text-slate-950 animate-pulse" />
                <span>⚡ AI Vision Scanner</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Core Requirement 2: Staged AI Draft Items Banner & Single Atomic writeBatch Commit */}
      {draftItems.length > 0 && (
        <div className="bg-gradient-to-r from-emerald-950/95 via-slate-900 to-teal-950/90 border-2 border-emerald-500/70 p-4 sm:p-5 rounded-2xl shadow-2xl space-y-4 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center font-bold shrink-0">
                <Sparkles className="w-6 h-6 text-emerald-400 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-black text-sm sm:text-base text-white">
                    Staged AI Scanned Draft Items ({draftItems.length})
                  </h3>
                  <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold">
                    0 Quota Wasted (Local Staging)
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Extracted product details from camera & gallery scans are staged locally. Commit all items to Firestore in a single atomic <code className="text-emerald-300 font-mono">writeBatch()</code>.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleCommitDraftItems}
                disabled={isCommittingDrafts}
                className="px-4 py-2.5 bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-slate-950 font-black text-xs sm:text-sm rounded-xl shadow-lg shadow-emerald-900/50 flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                {isCommittingDrafts ? (
                  <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                ) : (
                  <Save className="w-4 h-4 text-slate-950" />
                )}
                <span>Save & Sync Items ({draftItems.length})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Discard all staged draft items?')) {
                    setDraftItems([]);
                  }
                }}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-rose-400 font-bold text-xs rounded-xl border border-slate-700 transition cursor-pointer"
              >
                Discard All
              </button>
            </div>
          </div>

          {/* Staged Items Preview Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-800/80">
            {draftItems.map((item, idx) => (
              <div
                key={item.id || idx}
                className="bg-slate-900/90 border border-slate-800 hover:border-slate-700 rounded-xl p-3 flex items-start gap-3 relative group shadow-sm"
              >
                {showImageUI && (
                  <div
                    onClick={() => {
                      if (item.imageUrl) {
                        setPreviewImage({ url: item.imageUrl, title: item.name });
                      }
                    }}
                    className="w-14 h-14 rounded-lg bg-slate-950 border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center cursor-pointer hover:opacity-80 transition"
                    title="Click to view photo"
                  >
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" />
                    ) : (
                      <Package className="w-5 h-5 text-slate-600" />
                    )}
                  </div>
                )}
                <div className="flex-1 min-w-0 space-y-1">
                  <div>
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftItems((prev) => prev.map((d) => (d.id === item.id ? { ...d, name: val } : d)));
                      }}
                      placeholder="Product / item name..."
                      className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-lg px-2 py-1 text-xs font-bold text-slate-100 focus:outline-none"
                      title="Click to edit item name before syncing"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                    <span className="bg-slate-800 px-1.5 py-0.5 rounded text-sky-300 font-mono">
                      {item.category}
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="text-slate-400 font-mono">{symbol}</span>
                      <input
                        type="number"
                        value={item.sellingPrice || ''}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          setDraftItems((prev) => prev.map((d) => (d.id === item.id ? { ...d, sellingPrice: val } : d)));
                        }}
                        className="w-16 bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded px-1.5 py-0.5 font-mono text-emerald-400 font-extrabold focus:outline-none"
                        title="Click to edit selling price"
                      />
                    </div>
                  </div>
                  {item.description && (
                    <p className="text-[10px] text-slate-400 truncate" title={item.description}>
                      {item.description}
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-1 items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProduct(item);
                      setShowModal(true);
                    }}
                    className="p-1 text-slate-400 hover:text-sky-400 hover:bg-slate-800 rounded-lg transition cursor-pointer"
                    title="Open in full product editor"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveDraftItem(item.id)}
                    className="p-1 text-slate-500 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition cursor-pointer"
                    title="Remove this draft item"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Repeated / Duplicate Items Alert Banner */}
      {duplicateGroups.length > 0 && (
        <div className="bg-gradient-to-r from-amber-950/90 via-slate-900 to-amber-950/90 border border-amber-500/80 p-4 rounded-2xl shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-amber-200">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/40 shrink-0">
              <AlertTriangle className="w-5 h-5 animate-pulse text-amber-400" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-amber-100 flex items-center gap-2">
                <span>Repeated / Duplicate Items Detected</span>
                <span className="bg-amber-500 text-slate-950 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                  {duplicateGroups.length} {duplicateGroups.length === 1 ? 'group' : 'groups'} ({totalDuplicateItemsToDelete} repeated items)
                </span>
              </h4>
              <p className="text-xs text-amber-300/80 mt-0.5">
                Found duplicate items matching barcode, SKU, or name. Auto-delete redundant copies and safely combine their stock quantities!
              </p>
            </div>
          </div>

          <button
            onClick={() => openDeduplicateModal('auto')}
            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold px-4 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg shadow-amber-500/20 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-slate-950" />
            <span>Auto Delete Repeated Items ({totalDuplicateItemsToDelete})</span>
          </button>
        </div>
      )}

      {/* Repeated Photos Alert Banner */}
      {showImageUI && totalItemsWithRepeatedPhotos > 0 && (
        <div className="bg-gradient-to-r from-purple-950/90 via-slate-900 to-indigo-950/90 border border-purple-500/80 p-4 rounded-2xl shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-purple-200">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-purple-500/20 text-purple-400 rounded-xl border border-purple-500/40 shrink-0">
              <ImageIcon className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-purple-100 flex items-center gap-2">
                <span>Repeated Product Photos Detected</span>
                <span className="bg-purple-500 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                  {repeatedPhotoGroups.length} photos shared across {totalItemsWithRepeatedPhotos} items
                </span>
              </h4>
              <p className="text-xs text-purple-300/80 mt-0.5">
                Multiple items are using identical stock photos. Reassign them automatically with distinct studio shots so every product has a unique photo!
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleFixAllRepeatedPhotos}
              className="bg-purple-600 hover:bg-purple-500 text-white font-extrabold px-4 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg shadow-purple-600/20 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Fix Repeated Photos (Make Unique)</span>
            </button>
          </div>
        </div>
      )}

      {/* Auto-Add AI Camera Success Toast Banner */}
      {autoAddSuccessToast && (
        <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-indigo-950 border border-emerald-500/80 p-4 rounded-2xl shadow-2xl flex items-center justify-between gap-3 text-emerald-300 font-extrabold text-xs animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <span className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl border border-emerald-500/40">
              <Sparkles className="w-5 h-5 animate-pulse text-amber-300" />
            </span>
            <span>{autoAddSuccessToast}</span>
          </div>
          <button
            onClick={() => setAutoAddSuccessToast(null)}
            className="px-3 py-1 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-slate-950 rounded-lg text-xs transition"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Low Stock Alert Notifications Banner */}
      {products.filter(p => p.stockQuantity <= (p.minStockAlert ?? 5)).length > 0 && (
        <div className="bg-gradient-to-r from-amber-950/90 via-slate-900 to-red-950/90 border border-amber-500/80 p-4 rounded-2xl shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-amber-200">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/40 shrink-0">
              <AlertTriangle className="w-5 h-5 animate-pulse text-amber-400" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-amber-100 flex items-center gap-2">
                <span>Low Stock Alert Notifications</span>
                <span className="bg-amber-500 text-slate-950 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                  {products.filter(p => p.stockQuantity <= (p.minStockAlert ?? 5)).length} items require reordering
                </span>
              </h4>
              <p className="text-xs text-amber-300/80 mt-0.5">
                Inventory stock levels have fallen to or below alert thresholds. Use 1-Click Quick Restock to immediately replenish inventory.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowPredictiveRestockModal(true)}
              className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold px-4 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg shadow-amber-500/20 cursor-pointer"
            >
              <Package className="w-4 h-4 text-slate-950" />
              <span>Predictive Restock Center ({products.filter(p => p.stockQuantity <= (p.minStockAlert ?? 5)).length})</span>
            </button>
            <button
              onClick={() => setShowLowStockOnly(true)}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold px-3 py-2.5 rounded-xl text-xs transition border border-slate-700 cursor-pointer"
            >
              View Low Stock Only
            </button>
          </div>
        </div>
      )}

      {inventoryViewMode === 'excel' ? (
        <ExcelSpreadsheetView
          products={products}
          categories={categories}
          suppliers={suppliers}
          transactions={transactions}
          onSaveProduct={onSaveProduct}
          onDeleteProduct={onDeleteProduct}
          onBatchDeleteProducts={onBatchDeleteProducts}
          onBatchImportProducts={onBatchImportProducts}
          showLowStockOnly={showLowStockOnly}
          onToggleLowStockOnly={() => setShowLowStockOnly(!showLowStockOnly)}
          onViewProductHistory={onViewProductHistory}
          activeStoreId={activeStoreId}
        />
      ) : inventoryViewMode === 'scan_history' ? (
        <BarcodeScanHistoryView
          scanLogs={scanLogs}
          products={products}
          currentUser={currentUser}
          allUsers={allUsers}
          onRecordScanLog={onRecordScanLog}
          onClearScanLogs={onClearScanLogs}
          onClose={() => setInventoryViewMode('standard')}
          onSelectProductForEdit={(prod) => {
            handleOpenEditModal(prod);
          }}
        />
      ) : inventoryViewMode === 'heatmap' ? (
        <StockDensityHeatmap
          products={products}
          categories={consolidatedCategories}
          transactions={transactions}
          selectedCategory={selectedCategory}
          onCategoryChange={(cat) => setSelectedCategory(cat)}
          onSelectProduct={(prod) => {
            handleOpenEditModal(prod);
          }}
          onFilterCatalogCategory={(cat) => {
            setSelectedCategory(cat);
            setInventoryViewMode('standard');
          }}
          onSwitchToStandard={(cat) => {
            if (cat) setSelectedCategory(cat);
            setInventoryViewMode('standard');
          }}
        />
      ) : (
        <>
          {/* Sales Performance & Profit Velocity KPI Matrix Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {/* 1. High Sales • High Profit (Top Performers) */}
            <button
              type="button"
              onClick={() => setPerformanceFilter(performanceFilter === 'high_sales_high_profit' ? 'All' : 'high_sales_high_profit')}
              className={`p-3.5 rounded-2xl border text-left transition relative overflow-hidden flex flex-col justify-between ${
                performanceFilter === 'high_sales_high_profit'
                  ? 'bg-emerald-950/70 border-emerald-400 ring-2 ring-emerald-500/40 shadow-lg shadow-emerald-950/50'
                  : 'bg-slate-900/90 border-emerald-500/40 hover:border-emerald-400 hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-950 text-emerald-300 border border-emerald-700">
                  <Star className="w-3 h-3 fill-emerald-400 text-emerald-400" /> Top Performer
                </span>
                <span className="text-[10px] font-mono font-bold text-emerald-400">
                  {performanceSummary.highSalesHighProfitUnits} sold
                </span>
              </div>
              <div>
                <div className="text-xl font-black text-white flex items-baseline gap-1.5">
                  <span>{performanceSummary.highSalesHighProfitCount}</span>
                  <span className="text-xs text-slate-400 font-normal">items</span>
                </div>
                <div className="text-[11px] font-bold text-emerald-300 line-clamp-1 mt-0.5">
                  High Sales & High Profit
                </div>
                <div className="text-[10px] text-slate-400 font-mono mt-1">
                  {formatMoney(performanceSummary.highSalesHighProfitProfit)} profit
                </div>
              </div>
            </button>

            {/* 2. Lower Sold Items (Slow Movers) */}
            <button
              type="button"
              onClick={() => setPerformanceFilter(performanceFilter === 'low_sales' ? 'All' : 'low_sales')}
              className={`p-3.5 rounded-2xl border text-left transition relative overflow-hidden flex flex-col justify-between ${
                performanceFilter === 'low_sales'
                  ? 'bg-amber-950/70 border-amber-400 ring-2 ring-amber-500/40 shadow-lg shadow-amber-950/50'
                  : 'bg-slate-900/90 border-amber-500/40 hover:border-amber-400 hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-950 text-amber-300 border border-amber-700">
                  <AlertTriangle className="w-3 h-3 text-amber-400" /> Lower Sold
                </span>
                <span className="text-[10px] font-mono font-bold text-amber-400">
                  Slow
                </span>
              </div>
              <div>
                <div className="text-xl font-black text-white flex items-baseline gap-1.5">
                  <span>{performanceSummary.lowSalesLowProfitCount + performanceSummary.lowSalesHighProfitCount}</span>
                  <span className="text-xs text-slate-400 font-normal">items</span>
                </div>
                <div className="text-[11px] font-bold text-amber-300 line-clamp-1 mt-0.5">
                  Lower Sold Items
                </div>
                <div className="text-[10px] text-slate-400 line-clamp-1 mt-1">
                  Low velocity movers
                </div>
              </div>
            </button>

            {/* 3. High Volume Driver (High Sales, Low Margin) */}
            <button
              type="button"
              onClick={() => setPerformanceFilter(performanceFilter === 'high_sales_low_profit' ? 'All' : 'high_sales_low_profit')}
              className={`p-3.5 rounded-2xl border text-left transition relative overflow-hidden flex flex-col justify-between ${
                performanceFilter === 'high_sales_low_profit'
                  ? 'bg-sky-950/70 border-sky-400 ring-2 ring-sky-500/40 shadow-lg shadow-sky-950/50'
                  : 'bg-slate-900/90 border-sky-500/30 hover:border-sky-400 hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-sky-950 text-sky-300 border border-sky-700">
                  <Zap className="w-3 h-3 text-sky-400" /> Volume Driver
                </span>
                <span className="text-[10px] font-mono font-bold text-sky-400">
                  Fast
                </span>
              </div>
              <div>
                <div className="text-xl font-black text-white flex items-baseline gap-1.5">
                  <span>{performanceSummary.highSalesLowProfitCount}</span>
                  <span className="text-xs text-slate-400 font-normal">items</span>
                </div>
                <div className="text-[11px] font-bold text-sky-300 line-clamp-1 mt-0.5">
                  High Sales, Lower Margin
                </div>
                <div className="text-[10px] text-slate-400 line-clamp-1 mt-1">
                  High turnover volume
                </div>
              </div>
            </button>

            {/* 4. High Margin Potential (Low Sales, High Profit) */}
            <button
              type="button"
              onClick={() => setPerformanceFilter(performanceFilter === 'low_sales_high_profit' ? 'All' : 'low_sales_high_profit')}
              className={`p-3.5 rounded-2xl border text-left transition relative overflow-hidden flex flex-col justify-between ${
                performanceFilter === 'low_sales_high_profit'
                  ? 'bg-purple-950/70 border-purple-400 ring-2 ring-purple-500/40 shadow-lg shadow-purple-950/50'
                  : 'bg-slate-900/90 border-purple-500/30 hover:border-purple-400 hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-950 text-purple-300 border border-purple-700">
                  <Gem className="w-3 h-3 text-purple-400" /> High Margin
                </span>
                <span className="text-[10px] font-mono font-bold text-purple-400">
                  Margin
                </span>
              </div>
              <div>
                <div className="text-xl font-black text-white flex items-baseline gap-1.5">
                  <span>{performanceSummary.lowSalesHighProfitCount}</span>
                  <span className="text-xs text-slate-400 font-normal">items</span>
                </div>
                <div className="text-[11px] font-bold text-purple-300 line-clamp-1 mt-0.5">
                  High Profit, Lower Sold
                </div>
                <div className="text-[10px] text-slate-400 line-clamp-1 mt-1">
                  High profit per unit
                </div>
              </div>
            </button>

            {/* 5. Unranked / No Sales Yet */}
            <button
              type="button"
              onClick={() => setPerformanceFilter(performanceFilter === 'unranked_no_sales' ? 'All' : 'unranked_no_sales')}
              className={`p-3.5 rounded-2xl border text-left transition relative overflow-hidden flex flex-col justify-between ${
                performanceFilter === 'unranked_no_sales'
                  ? 'bg-slate-800 border-slate-400 ring-2 ring-slate-500/40 shadow-lg'
                  : 'bg-slate-900/90 border-slate-800 hover:border-slate-600 hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-950 text-slate-400 border border-slate-800">
                  <Package className="w-3 h-3 text-slate-400" /> Unranked
                </span>
                <span className="text-[10px] font-mono font-bold text-slate-400">
                  0 sold
                </span>
              </div>
              <div>
                <div className="text-xl font-black text-white flex items-baseline gap-1.5">
                  <span>{performanceSummary.unrankedCount}</span>
                  <span className="text-xs text-slate-400 font-normal">items</span>
                </div>
                <div className="text-[11px] font-bold text-slate-300 line-clamp-1 mt-0.5">
                  No Sales Recorded
                </div>
                <div className="text-[10px] text-slate-500 line-clamp-1 mt-1">
                  New stock / pending
                </div>
              </div>
            </button>
          </div>

          {/* Low Stock Trends Visual Dashboard */}
          <LowStockTrendsCard
            products={products}
            onSelectProduct={(prod) => handleOpenEditModal(prod)}
            onViewLowStockOnly={() => setShowLowStockOnly(true)}
            onOpenRestockCenter={() => setShowPredictiveRestockModal(true)}
            activeLowStockFilter={showLowStockOnly}
          />

          {/* Filter & Search Bar */}
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Search */}
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder={showBarcodeUI ? "Search by Name, SKU, Barcode, Size, Category... (Press '/')" : "Search by Name, SKU, Size, Category... (Press '/')"}
                  value={searchTerm}
                  onFocus={() => {
                    setIsSearchFocused(true);
                    if (searchTerm.trim()) setShowQuickSearchDropdown(true);
                  }}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setShowQuickSearchDropdown(true);
                  }}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs pl-9 pr-9 py-2 rounded-xl focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                />
                {searchTerm ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      setShowQuickSearchDropdown(false);
                      searchInputRef.current?.focus();
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 rounded-full transition cursor-pointer"
                    title="Clear search query"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <span className="hidden sm:inline-block absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-500 bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded pointer-events-none">
                    /
                  </span>
                )}

                {/* Instant Quick-Results Spotlight Dropdown */}
                {showQuickSearchDropdown && searchTerm.trim().length >= 1 && (
                  <div
                    ref={searchDropdownRef}
                    className="absolute top-full left-0 right-0 mt-2 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl z-50 overflow-hidden backdrop-blur-md"
                  >
                    <div className="p-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-slate-200">
                        <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                        <span>Instant Search Results ({filteredProducts.length} items found)</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowQuickSearchDropdown(false)}
                        className="text-[11px] text-slate-400 hover:text-white transition cursor-pointer"
                      >
                        Close (Esc)
                      </button>
                    </div>

                    {filteredProducts.length === 0 ? (
                      <div className="p-5 text-center text-xs text-slate-400 space-y-2">
                        <p>No products matching "{searchTerm}" in current filters</p>
                        {globalSearchMatches.length > 0 && selectedCategory !== 'All' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCategory('All');
                              setSelectedSubcategory('All');
                              setShowQuickSearchDropdown(false);
                            }}
                            className="text-sky-400 hover:text-sky-300 font-bold underline cursor-pointer"
                          >
                            Click to view {globalSearchMatches.length} matching items across all categories
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/60 p-1">
                        {filteredProducts.slice(0, 6).map((p) => {
                          const isOut = p.stockQuantity <= 0;
                          const isLow = p.stockQuantity <= p.minStockAlert;

                          return (
                            <div
                              key={p.id}
                              className="p-2.5 hover:bg-slate-800/70 rounded-xl transition flex items-center justify-between gap-3 group cursor-pointer"
                              onClick={() => {
                                setShowQuickSearchDropdown(false);
                                if (onViewProductHistory) {
                                  onViewProductHistory(p);
                                } else {
                                  handleOpenEditModal(p);
                                }
                              }}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {showImageUI && (
                                  p.imageUrl ? (
                                    <img src={p.imageUrl} alt={p.name} className="w-9 h-9 rounded-lg object-cover bg-slate-950 shrink-0 border border-slate-800" />
                                  ) : (
                                    <div className="w-9 h-9 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                                      <Package className="w-4 h-4" />
                                    </div>
                                  )
                                )}
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-100 text-xs truncate">{p.name}</div>
                                  <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono flex-wrap">
                                    <span>SKU: {p.sku}</span>
                                    <span>•</span>
                                    <span className="text-sky-300">{p.category} {p.sizeCapacity ? `(${p.sizeCapacity})` : ''}</span>
                                    {showBarcodeUI && (
                                      <>
                                        <span>•</span>
                                        <span>Barcode: {p.barcode}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <div className="text-right">
                                  <div className="font-mono font-bold text-xs text-sky-400">
                                    {formatMoney(p.sellingPrice)}
                                  </div>
                                  <div className="text-[10px] font-mono">
                                    {isOut ? (
                                      <span className="text-rose-400 font-bold">0 units (Out)</span>
                                    ) : isLow ? (
                                      <span className="text-amber-400 font-bold">{p.stockQuantity} {p.unit} (Low)</span>
                                    ) : (
                                      <span className="text-emerald-400 font-bold">{p.stockQuantity} {p.unit}</span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 opacity-90 group-hover:opacity-100" onClick={(e) => e.stopPropagation()}>
                                  {onViewProductHistory && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setShowQuickSearchDropdown(false);
                                        onViewProductHistory(p);
                                      }}
                                      className="px-2 py-1 bg-slate-800 hover:bg-sky-600 hover:text-white text-slate-300 rounded-lg text-[10px] font-bold transition cursor-pointer"
                                      title="Audit Item"
                                    >
                                      Audit
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowQuickSearchDropdown(false);
                                      handleOpenEditModal(p);
                                    }}
                                    className="px-2 py-1 bg-slate-800 hover:bg-amber-600 hover:text-white text-slate-300 rounded-lg text-[10px] font-bold transition cursor-pointer"
                                    title="Edit Item"
                                  >
                                    Edit
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {filteredProducts.length > 6 && (
                      <div className="p-2 bg-slate-950 border-t border-slate-800 text-center text-[11px] text-slate-400">
                        Showing top 6 of <strong>{filteredProducts.length}</strong> items. View all in catalog below.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Category Dropdown */}
              <div className="md:col-span-3">
                <select
                  value={selectedCategory}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value);
                    setSelectedSubcategory('All');
                  }}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs px-3 py-2 rounded-xl focus:outline-none focus:border-sky-500"
                >
                  <option value="All">All Categories ({consolidatedCategories.length})</option>
                  {consolidatedCategories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Subcategory Dropdown */}
              <div className="md:col-span-2">
                <select
                  value={selectedSubcategory}
                  onChange={(e) => setSelectedSubcategory(e.target.value)}
                  disabled={selectedCategory === 'All'}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs px-3 py-2 rounded-xl focus:outline-none focus:border-sky-500 disabled:opacity-50"
                >
                  <option value="All">All Subcategories</option>
                  {availableSubcategories.map((sub: string) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>

              {/* Low Stock Toggle Button */}
              <div className="md:col-span-2">
                <button
                  onClick={() => setShowLowStockOnly(!showLowStockOnly)}
                  className={`w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                    showLowStockOnly
                      ? 'bg-amber-500 text-slate-950 shadow-md font-extrabold'
                      : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Low Stock Alerts</span>
                </button>
              </div>
            </div>

            {/* Advanced Filters Toggle & Collapsible Panel */}
            <div className="pt-2 border-t border-slate-800/80">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                      activeAdvancedCount > 0
                        ? 'bg-sky-950 text-sky-300 border-sky-700/80 shadow-sm'
                        : 'bg-slate-950 text-slate-400 hover:text-slate-200 border-slate-800'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                    <span>Advanced Filters (Price, Supplier, Age)</span>
                    {activeAdvancedCount > 0 && (
                      <span className="bg-sky-500 text-slate-950 px-1.5 py-0.2 rounded-full text-[10px] font-extrabold">
                        {activeAdvancedCount}
                      </span>
                    )}
                  </button>

                  {activeAdvancedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSupplier('All');
                        setPriceRange('all');
                        setProductAge('all');
                      }}
                      className="text-[11px] text-slate-400 hover:text-white underline transition cursor-pointer"
                    >
                      Reset Advanced
                    </button>
                  )}
                </div>

                {onOpenCategoryManager && (
                  <button
                    type="button"
                    onClick={onOpenCategoryManager}
                    title="Manage Store Categories & Subcategories"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition bg-slate-950 hover:bg-slate-800 text-sky-400 hover:text-sky-300 border border-slate-800 hover:border-slate-700 cursor-pointer shadow-sm ml-auto"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Manage Categories & Subcategories</span>
                  </button>
                )}
              </div>

              {showAdvancedFilters && (
                <div className="mt-3 p-3 bg-slate-950 border border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
                      <Truck className="w-3 h-3 text-sky-400" />
                      <span>Supplier Name</span>
                    </label>
                    <select
                      value={selectedSupplier}
                      onChange={(e) => setSelectedSupplier(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 text-white text-xs px-2.5 py-1.5 rounded-lg focus:outline-none focus:border-sky-500"
                    >
                      <option value="All">All Suppliers ({allSuppliers.length})</option>
                      {allSuppliers.map((sup) => (
                        <option key={sup} value={sup}>
                          {sup}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
                      <DollarSign className="w-3 h-3 text-emerald-400" />
                      <span>Price Range ({symbol})</span>
                    </label>
                    <select
                      value={priceRange}
                      onChange={(e) => setPriceRange(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 text-white text-xs px-2.5 py-1.5 rounded-lg focus:outline-none focus:border-sky-500"
                    >
                      <option value="all">All Prices</option>
                      <option value="under_500">Under {symbol} 500</option>
                      <option value="500_2000">{symbol} 500 - 2,000</option>
                      <option value="2000_10000">{symbol} 2,000 - 10,000</option>
                      <option value="over_10000">Over {symbol} 10,000</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-amber-400" />
                      <span>Product Age</span>
                    </label>
                    <select
                      value={productAge}
                      onChange={(e) => setProductAge(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 text-white text-xs px-2.5 py-1.5 rounded-lg focus:outline-none focus:border-sky-500"
                    >
                      <option value="all">All Time</option>
                      <option value="today">Added Today (24h)</option>
                      <option value="7_days">Last 7 Days</option>
                      <option value="30_days">Last 30 Days</option>
                      <option value="90_days">Last 90 Days</option>
                      <option value="older_90">Older than 90 Days</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Active Performance Filter Chips Row */}
            <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-800/80 text-xs">
              <span className="text-[11px] font-bold text-slate-400 mr-1">Performance Tier:</span>
              <button
                type="button"
                onClick={() => {
                  setPerformanceFilter('All');
                  setShowExpiringOnly(false);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  performanceFilter === 'All' && !showExpiringOnly
                    ? 'bg-slate-200 text-slate-950 shadow'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                All Items ({products.length})
              </button>

              {showExpiryUI && expiringSummary.total > 0 && (
                <button
                  type="button"
                  onClick={() => setShowExpiringOnly((prev) => !prev)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                    showExpiringOnly
                      ? 'bg-rose-500 text-white shadow-md font-black'
                      : 'bg-rose-950/70 text-rose-300 hover:bg-rose-900/70 border border-rose-500/40'
                  }`}
                >
                  <Calendar className="w-3 h-3" />
                  <span>
                    Expiry Alerts ({expiringSummary.expired} Expired / {expiringSummary.expiringSoon} Soon)
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setPerformanceFilter('high_sales_high_profit')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                  performanceFilter === 'high_sales_high_profit'
                    ? 'bg-emerald-500 text-slate-950 shadow-md font-black'
                    : 'bg-emerald-950/60 text-emerald-300 hover:bg-emerald-900/60 border border-emerald-800/80'
                }`}
              >
                <Star className="w-3 h-3 fill-current" />
                <span>⭐ High Sales & High Profit ({performanceSummary.highSalesHighProfitCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setPerformanceFilter('low_sales')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                  performanceFilter === 'low_sales'
                    ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                    : 'bg-amber-950/60 text-amber-300 hover:bg-amber-900/60 border border-amber-800/80'
                }`}
              >
                <AlertTriangle className="w-3 h-3" />
                <span>⚠️ Lower Sold Items ({performanceSummary.lowSalesLowProfitCount + performanceSummary.lowSalesHighProfitCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setPerformanceFilter('high_sales_low_profit')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                  performanceFilter === 'high_sales_low_profit'
                    ? 'bg-sky-500 text-slate-950 shadow-md font-black'
                    : 'bg-sky-950/60 text-sky-300 hover:bg-sky-900/60 border border-sky-800/80'
                }`}
              >
                <Zap className="w-3 h-3" />
                <span>⚡ High Volume ({performanceSummary.highSalesLowProfitCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setPerformanceFilter('low_sales_high_profit')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                  performanceFilter === 'low_sales_high_profit'
                    ? 'bg-purple-500 text-slate-950 shadow-md font-black'
                    : 'bg-purple-950/60 text-purple-300 hover:bg-purple-900/60 border border-purple-800/80'
                }`}
              >
                <Gem className="w-3 h-3" />
                <span>💎 High Margin ({performanceSummary.lowSalesHighProfitCount})</span>
              </button>

              {performanceFilter !== 'All' && (
                <button
                  type="button"
                  onClick={() => setPerformanceFilter('All')}
                  className="px-2 py-1 text-slate-400 hover:text-rose-400 text-xs flex items-center gap-1 ml-auto"
                >
                  <X className="w-3 h-3" /> Clear Filter
                </button>
              )}

              <button
                type="button"
                id="btn-inventory-quick-heatmap"
                onClick={() => setInventoryViewMode('heatmap')}
                className="px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 bg-gradient-to-r from-amber-600/30 to-rose-600/30 hover:from-amber-600/50 hover:to-rose-600/50 text-amber-200 border border-amber-500/40 ml-auto"
                title="Open interactive D3 Category Stock Density & Imbalance Heatmap"
              >
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                <span>Density Heatmap</span>
              </button>
            </div>
          </div>

          {/* Cross-Category Search Match Alert Banner */}
          {searchTerm.trim() !== '' && selectedCategory !== 'All' && (() => {
            const otherMatchesCount = globalSearchMatches.filter((p) => p.category !== selectedCategory).length;
            if (otherMatchesCount === 0) return null;
            return (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-200 shadow-sm animate-in fade-in duration-200">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    Found <strong>{otherMatchesCount}</strong> matching {otherMatchesCount === 1 ? 'item' : 'items'} in <strong>other categories</strong> outside "{selectedCategory}".
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('All');
                    setSelectedSubcategory('All');
                  }}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs transition cursor-pointer shadow flex items-center gap-1.5 shrink-0"
                >
                  <FolderTree className="w-3.5 h-3.5" />
                  <span>Search Across All Categories ({globalSearchMatches.length} total)</span>
                </button>
              </div>
            );
          })()}

          {/* Active Search & Filters Pills Bar */}
          {(searchTerm.trim() !== '' || selectedCategory !== 'All' || selectedSubcategory !== 'All' || showLowStockOnly || selectedSupplier !== 'All' || priceRange !== 'all' || productAge !== 'all' || performanceFilter !== 'All') && (
            <div className="bg-slate-900/90 border border-slate-800 p-3 rounded-2xl flex flex-wrap items-center justify-between gap-2.5 text-xs shadow-sm">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-400 mr-1">Active Filters:</span>
                {searchTerm.trim() !== '' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-950 text-sky-300 border border-sky-700/80 font-medium">
                    <Search className="w-3 h-3 text-sky-400" />
                    <span>"{searchTerm}"</span>
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="hover:text-white p-0.5 cursor-pointer"
                      title="Clear search term"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {selectedCategory !== 'All' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700">
                    <span>Category: {selectedCategory}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('All');
                        setSelectedSubcategory('All');
                      }}
                      className="hover:text-white p-0.5 cursor-pointer"
                      title="Clear category filter"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {selectedSubcategory !== 'All' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700">
                    <span>Sub: {selectedSubcategory}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedSubcategory('All')}
                      className="hover:text-white p-0.5 cursor-pointer"
                      title="Clear subcategory filter"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {showLowStockOnly && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-950/80 text-amber-300 border border-amber-700">
                    <AlertTriangle className="w-3 h-3" />
                    <span>Low Stock Only</span>
                    <button
                      type="button"
                      onClick={() => setShowLowStockOnly(false)}
                      className="hover:text-white p-0.5 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {selectedSupplier !== 'All' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700">
                    <span>Supplier: {selectedSupplier}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedSupplier('All')}
                      className="hover:text-white p-0.5 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {priceRange !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700">
                    <span>Price: {priceRange}</span>
                    <button
                      type="button"
                      onClick={() => setPriceRange('all')}
                      className="hover:text-white p-0.5 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {productAge !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700">
                    <span>Age: {productAge}</span>
                    <button
                      type="button"
                      onClick={() => setProductAge('all')}
                      className="hover:text-white p-0.5 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {performanceFilter !== 'All' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700">
                    <span>Tier: {performanceFilter}</span>
                    <button
                      type="button"
                      onClick={() => setPerformanceFilter('All')}
                      className="hover:text-white p-0.5 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 ml-auto">
                <span className="text-[11px] text-slate-400">
                  Found <strong className="text-white">{filteredProducts.length}</strong> of {products.length} products
                </span>
                <button
                  type="button"
                  onClick={handleResetAllSearchAndFilters}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm border border-slate-700"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-sky-400" />
                  <span>Clear All</span>
                </button>
              </div>
            </div>
          )}

      {/* Sticky Bulk Selection & Batch Edit Action Bar */}
      {canBulkEditInventory &&
        (isBulkSelectMode || selectedProductIds.size > 0) &&
        (inventoryViewMode === 'standard' ||
          inventoryViewMode === 'cards' ||
          inventoryViewMode === 'grouped') && (() => {
          const allPageSelected =
            paginatedProducts.length > 0 &&
            paginatedProducts.every((p) => selectedProductIds.has(p.id));
          const allFilteredSelected =
            filteredProducts.length > 0 &&
            filteredProducts.every((p) => selectedProductIds.has(p.id));

          return (
            <div className="sticky top-2 z-30 bg-slate-900/95 backdrop-blur-md border border-sky-500/50 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-xl text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/40 text-sky-300 font-black font-mono tabular-nums">
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>{selectedProductIds.size} selected</span>
                </span>

                {inventoryViewMode !== 'grouped' && paginatedProducts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProductIds((prev) => {
                        const next = new Set(prev);
                        if (allPageSelected) {
                          paginatedProducts.forEach((p) => next.delete(p.id));
                        } else {
                          paginatedProducts.forEach((p) => next.add(p.id));
                        }
                        return next;
                      });
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold cursor-pointer transition"
                  >
                    {allPageSelected
                      ? `Deselect Page (${paginatedProducts.length})`
                      : `Select Page (${paginatedProducts.length})`}
                  </button>
                )}

                {filteredProducts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (allFilteredSelected) {
                        setSelectedProductIds(new Set());
                      } else {
                        setSelectedProductIds(new Set(filteredProducts.map((p) => p.id)));
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 font-semibold cursor-pointer transition"
                  >
                    {allFilteredSelected
                      ? 'Deselect All Filtered'
                      : `Select All Filtered (${filteredProducts.length})`}
                  </button>
                )}

                {selectedProductIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedProductIds(new Set())}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white font-semibold cursor-pointer transition"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold cursor-pointer transition"
                >
                  Done
                </button>
                <button
                  type="button"
                  id="btn-bulk-merge-selected"
                  disabled={selectedProductIds.size < 2}
                  onClick={() => openDeduplicateModal('manual', Array.from(selectedProductIds))}
                  title={
                    selectedProductIds.size < 2
                      ? 'Select at least 2 items to merge into one'
                      : `Merge ${selectedProductIds.size} selected items into 1 and combine stock`
                  }
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black inline-flex items-center gap-1.5 shadow cursor-pointer transition"
                >
                  <GitMerge className="w-3.5 h-3.5" />
                  <span>Merge Selected ({selectedProductIds.size})</span>
                </button>
                {canDeleteInventory(currentUser.role) && (
                  confirmBulkDelete ? (
                    <div className="inline-flex items-center gap-1.5 bg-rose-950/90 border border-rose-500/70 rounded-xl p-1">
                      <button
                        type="button"
                        disabled={isBulkDeleting}
                        onClick={handleBulkDeleteSelected}
                        className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-black inline-flex items-center gap-1 cursor-pointer transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isBulkDeleting ? 'Deleting...' : `Confirm Delete (${selectedProductIds.size})`}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBulkDeleting}
                        onClick={() => setConfirmBulkDelete(false)}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold cursor-pointer transition"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      id="btn-bulk-delete-selected"
                      disabled={selectedProductIds.size === 0 || isBulkDeleting}
                      onClick={() => setConfirmBulkDelete(true)}
                      className="px-3.5 py-2 rounded-xl bg-rose-950 hover:bg-rose-900 border border-rose-700/80 disabled:opacity-40 text-rose-200 font-black inline-flex items-center gap-1.5 shadow cursor-pointer transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete ({selectedProductIds.size})</span>
                    </button>
                  )
                )}
                <button
                  type="button"
                  disabled={selectedProductIds.size === 0}
                  onClick={() => setShowBulkEditModal(true)}
                  className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-black inline-flex items-center gap-1.5 shadow cursor-pointer transition"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Edit Prices / Categories ({selectedProductIds.size})</span>
                </button>
              </div>
            </div>
          );
        })()}

      {/* GROUPED CATEGORY & SUBCATEGORY HIERARCHY ACCORDIONS OR STANDARD TABLE */}
      {inventoryViewMode === 'grouped' ? (
        <div className="space-y-6">
          {/* Expand / Collapse Controls & Header Bar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-3.5 rounded-2xl shadow-sm">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-300">
                Grouped Catalog Summary:
              </span>
              <span className="bg-sky-950 text-sky-300 border border-sky-800/80 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                {Object.keys(groupedProducts).length} Categories
              </span>
              <span className="bg-emerald-950 text-emerald-300 border border-emerald-800/80 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                {filteredProducts.length} Items Listed
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleExpandAllCategories}
                className="bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs font-bold px-3 py-1.5 rounded-xl transition flex items-center gap-1 shadow-sm"
              >
                <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
                <span>Expand All</span>
              </button>
              <button
                onClick={handleCollapseAllCategories}
                className="bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs font-bold px-3 py-1.5 rounded-xl transition flex items-center gap-1 shadow-sm"
              >
                <ChevronUp className="w-3.5 h-3.5 text-amber-400" />
                <span>Collapse All</span>
              </button>
            </div>
          </div>

          {Object.keys(groupedProducts).length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center text-slate-400 space-y-4">
              <FolderTree className="w-12 h-12 mx-auto text-slate-600 mb-2" />
              <div>
                <p className="font-extrabold text-slate-200 text-base">
                  {searchTerm.trim() ? `No items found matching "${searchTerm}"` : 'No items found matching current filters'}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Try checking spelling, or searching by SKU, barcode number, capacity/size, or supplier.
                </p>
              </div>

              {globalSearchMatches.length > 0 && selectedCategory !== 'All' && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl inline-flex flex-col sm:flex-row items-center gap-2 text-xs text-amber-200">
                  <span>Found <strong>{globalSearchMatches.length}</strong> matching item(s) in other categories!</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('All');
                      setSelectedSubcategory('All');
                    }}
                    className="px-3 py-1 bg-amber-500 text-slate-950 font-bold rounded-lg hover:bg-amber-400 transition cursor-pointer"
                  >
                    Show All Categories ({globalSearchMatches.length})
                  </button>
                </div>
              )}

              <div>
                <button
                  type="button"
                  onClick={handleResetAllSearchAndFilters}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition inline-flex items-center gap-2 shadow-lg cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Clear Search & Filters (Show All {products.length} Products)</span>
                </button>
              </div>
            </div>
          ) : (
            Object.entries(groupedProducts).map(([categoryName, subCategoryMap]) => {
              const isCollapsed = searchTerm.trim() ? false : Boolean(collapsedCategories[categoryName]);
              const allCatProducts = Object.values(subCategoryMap).flat();
              const totalCatStock = allCatProducts.reduce((sum, p) => sum + p.stockQuantity, 0);
              const totalCatValue = allCatProducts.reduce((sum, p) => sum + p.sellingPrice * p.stockQuantity, 0);

              return (
                <div
                  key={categoryName}
                  className="bg-slate-900 border border-slate-800/90 rounded-3xl overflow-hidden shadow-xl transition"
                >
                  {/* Category Header Banner */}
                  <div className="p-4 bg-slate-950/80 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => toggleCategoryCollapse(categoryName)}
                        className="p-2 bg-slate-800 hover:bg-slate-700 text-sky-400 rounded-xl transition"
                        title={isCollapsed ? 'Expand Category' : 'Collapse Category'}
                      >
                        {isCollapsed ? (
                          <ChevronRight className="w-5 h-5 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-5 h-5 text-sky-400" />
                        )}
                      </button>

                      <div className="flex items-center gap-2">
                        <div className="p-2 bg-sky-500/10 text-sky-400 rounded-xl border border-sky-500/20">
                          <FolderTree className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-extrabold text-base text-slate-100 flex items-center gap-2">
                            <span>{categoryName}</span>
                            <span className="bg-sky-500/20 border border-sky-500/30 text-sky-300 text-[10px] font-black px-2.5 py-0.5 rounded-full font-mono">
                              {Object.keys(subCategoryMap).length} Sub-Categories
                            </span>
                          </h3>
                          <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                            Total Items: <strong className="text-slate-200">{allCatProducts.length}</strong> • Stock:{' '}
                            <strong className="text-emerald-400">{totalCatStock.toLocaleString()} units</strong> • Value:{' '}
                            <strong className="text-sky-300">{formatMoney(totalCatValue)}</strong>
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <button
                        onClick={() => handleOpenNewModal(categoryName)}
                        className="bg-sky-950 hover:bg-sky-900 border border-sky-700/80 text-sky-300 font-extrabold px-3 py-1.5 rounded-xl text-xs transition flex items-center gap-1 shadow-sm"
                        title={`Add a new item directly under ${categoryName}`}
                      >
                        <Plus className="w-3.5 h-3.5 text-sky-400" />
                        <span>Add Item Here</span>
                      </button>

                      <button
                        onClick={() => toggleCategoryCollapse(categoryName)}
                        className="p-2 text-slate-400 hover:text-white"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="w-5 h-5" />
                        ) : (
                          <ChevronUp className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Accordion Body: Sub-Categories */}
                  {!isCollapsed && (
                    <div className="p-4 space-y-5 bg-slate-900/60">
                      {Object.entries(subCategoryMap).map(([subName, subProducts]) => {
                        const subStockTotal = subProducts.reduce((sum, p) => sum + p.stockQuantity, 0);
                        const subValuation = subProducts.reduce((sum, p) => sum + p.sellingPrice * p.stockQuantity, 0);

                        return (
                          <div
                            key={subName}
                            className="bg-slate-950/80 border border-slate-800/80 rounded-2xl overflow-hidden shadow-md"
                          >
                            {/* Subcategory Bar */}
                            <div className="px-4 py-2.5 bg-slate-900/90 border-b border-slate-800/80 flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2">
                                <Tag className="w-3.5 h-3.5 text-sky-400" />
                                <span className="font-extrabold text-slate-200 text-xs">
                                  {subName}
                                </span>
                                <span className="text-[10px] text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full font-mono">
                                  {subProducts.length} {subProducts.length === 1 ? 'item' : 'items'}
                                </span>
                              </div>

                              <div className="text-[11px] text-slate-400 font-mono flex items-center gap-3">
                                <span>Stock: <strong className="text-emerald-400">{subStockTotal} pcs</strong></span>
                                <span>Valuation: <strong className="text-sky-300">{formatMoney(subValuation)}</strong></span>
                              </div>
                            </div>

                            {/* Product Table Rows */}
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs text-slate-300">
                                <thead className="bg-slate-950/90 text-slate-400 text-[10px] uppercase font-bold tracking-wider border-b border-slate-800">
                                  <tr>
                                    {canBulkEditInventory && (
                                      <th className="p-2.5 w-10 text-center">
                                        <input
                                          type="checkbox"
                                          checked={subProducts.length > 0 && subProducts.every((sp) => selectedProductIds.has(sp.id))}
                                          onChange={() => {
                                            const allSubSelected = subProducts.every((sp) => selectedProductIds.has(sp.id));
                                            setSelectedProductIds((prev) => {
                                              const next = new Set(prev);
                                              if (allSubSelected) {
                                                subProducts.forEach((sp) => next.delete(sp.id));
                                              } else {
                                                subProducts.forEach((sp) => next.add(sp.id));
                                              }
                                              return next;
                                            });
                                          }}
                                          aria-label={`Select all items in ${subName}`}
                                          className="w-4 h-4 rounded border-slate-600 bg-slate-900 text-sky-500 focus:ring-sky-500 cursor-pointer"
                                        />
                                      </th>
                                    )}
                                    <th className="p-2.5">Product & SKU</th>
                                    <th className="p-2.5">Variant / Size</th>
                                    {showBarcodeUI && <th className="p-2.5">Barcode</th>}
                                    <th className="p-2.5 text-right">Cost Price</th>
                                    <th className="p-2.5 text-right">Selling Price</th>
                                    <th className="p-2.5 text-center">Margin %</th>
                                    <th className="p-2.5 text-center">Sales & Profit Tier</th>
                                    <th className="p-2.5 text-center">Stock Level</th>
                                    <th className="p-2.5 text-right">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/60">
                                  {subProducts.map((p) => {
                                    const isLow = p.stockQuantity <= p.minStockAlert;
                                    const isOut = p.stockQuantity <= 0;
                                    const marginInfo = calculateProfitMargin(p.costPrice, p.sellingPrice);
                                    const perf = performanceMap[p.id];
                                    const isRowSelected = selectedProductIds.has(p.id);

                                    return (
                                      <tr key={p.id} className={`hover:bg-slate-800/50 transition ${isRowSelected ? 'bg-sky-950/35' : ''} ${perf ? perf.accentBorderLeft : ''} ${perf ? perf.tableRowHighlight : ''}`}>
                                        {canBulkEditInventory && (
                                          <td className="p-2.5 text-center">
                                            <input
                                              type="checkbox"
                                              checked={isRowSelected}
                                              onChange={() => toggleProductSelection(p.id)}
                                              aria-label={`Select ${p.name}`}
                                              className="w-4 h-4 rounded border-slate-600 bg-slate-900 text-sky-500 focus:ring-sky-500 cursor-pointer"
                                            />
                                          </td>
                                        )}
                                        <td className="p-2.5">
                                          <div className="flex items-center gap-3">
                                            {showImageUI && (
                                              p.imageUrl ? (
                                                <div className="relative group/thumb shrink-0">
                                                  <img
                                                    src={p.imageUrl}
                                                    alt={p.name}
                                                    referrerPolicy="no-referrer"
                                                    onClick={() => setPreviewImage({ url: p.imageUrl!, title: p.name })}
                                                    className={`w-10 h-10 rounded-xl object-cover shadow-sm cursor-pointer group-hover/thumb:border-sky-400 transition ${
                                                      repeatedProductIds.has(p.id)
                                                        ? 'border-2 border-amber-500 ring-2 ring-amber-500/30'
                                                        : 'border border-slate-700'
                                                    }`}
                                                  />
                                                  {repeatedProductIds.has(p.id) && (
                                                    <div
                                                      title="Repeated Photo: This photo is shared by multiple items"
                                                      className="absolute -top-1.5 -left-1.5 bg-amber-500 text-slate-950 p-0.5 rounded-full shadow-md z-10"
                                                    >
                                                      <ShieldAlert className="w-2.5 h-2.5" />
                                                    </div>
                                                  )}
                                                  <button
                                                    type="button"
                                                    onClick={() => setPreviewImage({ url: p.imageUrl!, title: p.name })}
                                                    className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover/thumb:opacity-100 rounded-xl flex items-center justify-center text-white transition"
                                                    title="View Photo"
                                                  >
                                                    <Eye className="w-3.5 h-3.5 text-white drop-shadow" />
                                                  </button>
                                                </div>
                                              ) : (
                                                <button
                                                  type="button"
                                                  onClick={() => handleOpenEditModal(p)}
                                                  title="Add Item Photo"
                                                  className="w-10 h-10 rounded-xl bg-slate-950 border border-dashed border-slate-800 hover:border-sky-500/60 flex items-center justify-center text-slate-600 hover:text-sky-400 shrink-0 transition cursor-pointer"
                                                >
                                                  <ImageIcon className="w-4 h-4" />
                                                </button>
                                              )
                                            )}
                                            <div>
                                              <div className="font-bold text-slate-100">{p.name}</div>
                                              <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5 flex-wrap">
                                                <span>SKU: {p.sku} {p.supplierName ? `• ${p.supplierName}` : ''}</span>
                                                {showExpiryUI && p.expiryDate && (() => {
                                                  const exp = evaluateProductExpiry(p.expiryDate, expiryAlertDays);
                                                  if (exp.status === 'expired') {
                                                    return (
                                                      <span className="px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-600/50 font-bold">
                                                        Expired {exp.formattedDate}
                                                      </span>
                                                    );
                                                  }
                                                  if (exp.status === 'expiring_soon') {
                                                    return (
                                                      <span className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-600/50 font-bold">
                                                        Exp in {exp.daysRemaining}d ({exp.formattedDate})
                                                      </span>
                                                    );
                                                  }
                                                  return null;
                                                })()}
                                              </div>
                                            </div>
                                          </div>
                                        </td>
                                        <td className="p-2.5 font-mono text-[11px] text-slate-300">
                                          {p.sizeCapacity || '—'}
                                        </td>
                                        {showBarcodeUI && (
                                          <td className="p-2.5 font-mono text-[11px] text-slate-400">
                                            {p.barcode}
                                          </td>
                                        )}
                                        <td className="p-2.5 text-right font-mono text-slate-400">
                                          {formatMoney(p.costPrice, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                        </td>
                                        <td className="p-2.5 text-right font-mono font-bold text-sky-400">
                                          <div>
                                            {formatMoney(p.sellingPrice, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                          </div>
                                          {p.costPrice > 0 && p.sellingPrice > 0 && p.sellingPrice < p.costPrice && (
                                            <span className="inline-block mt-0.5 text-[9px] px-1.5 py-0.2 rounded bg-rose-950 text-rose-300 border border-rose-500/40 font-bold">
                                              Below Cost
                                            </span>
                                          )}
                                        </td>
                                        <td className="p-2.5 text-center font-mono font-bold text-[11px]">
                                          <span className={`px-2 py-0.5 rounded border text-[10px] ${marginInfo.badgeBg} ${marginInfo.badgeText} ${marginInfo.badgeBorder}`}>
                                            {marginInfo.marginPercent.toFixed(1)}%
                                          </span>
                                        </td>
                                        <td className="p-2.5 text-center">
                                          {perf && perf.tier !== 'unranked_no_sales' ? (
                                            <div className="inline-flex flex-col items-center gap-1">
                                              <span
                                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border shadow-sm ${perf.badgeBg} ${perf.badgeText} ${perf.badgeBorder}`}
                                                title={perf.description}
                                              >
                                                {perf.tier === 'high_sales_high_profit' && <Star className="w-2.5 h-2.5 fill-emerald-400 text-emerald-400 shrink-0" />}
                                                {perf.tier === 'low_sales_low_profit' && <AlertTriangle className="w-2.5 h-2.5 text-amber-400 shrink-0" />}
                                                {perf.tier === 'high_sales_low_profit' && <Zap className="w-2.5 h-2.5 text-sky-400 shrink-0" />}
                                                {perf.tier === 'low_sales_high_profit' && <Gem className="w-2.5 h-2.5 text-purple-400 shrink-0" />}
                                                <span>{perf.tierShortLabel}</span>
                                              </span>
                                              <span className="text-[9px] font-mono text-slate-400">
                                                {perf.unitsSold} sold • {formatMoney(perf.totalProfit)}
                                              </span>
                                            </div>
                                          ) : (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] bg-slate-800 text-slate-400 border border-slate-700 font-mono">
                                              0 sold
                                            </span>
                                          )}
                                        </td>
                                        <td className="p-2.5 text-center">
                                          {isOut ? (
                                            <span className="bg-rose-950 text-rose-300 border border-rose-800 px-2 py-0.5 rounded text-[10px] font-extrabold">
                                              OUT OF STOCK
                                            </span>
                                          ) : isLow ? (
                                            <span className="bg-amber-950 text-amber-300 border border-amber-800 px-2 py-0.5 rounded text-[10px] font-extrabold">
                                              LOW ({p.stockQuantity} {p.unit})
                                            </span>
                                          ) : (
                                            <span className="bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold">
                                              {p.stockQuantity} {p.unit}
                                            </span>
                                          )}
                                        </td>
                                        <td className="p-2.5 text-right">
                                          <div className="flex items-center justify-end gap-1">
                                            {showBarcodeUI && (
                                              <button
                                                onClick={() => setQrModalProduct(p)}
                                                title="Generate Manager Audit QR Code (History, Stock & Batches)"
                                                className="p-1 hover:bg-slate-800 text-sky-400 hover:text-sky-300 rounded transition cursor-pointer"
                                              >
                                                <QrCode className="w-3.5 h-3.5" />
                                              </button>
                                            )}
                                            {onViewProductHistory && (
                                              <button
                                                onClick={() => onViewProductHistory(p)}
                                                title="View Item Audit Logs & Sales History"
                                                className="p-1 hover:bg-slate-800 text-slate-400 hover:text-sky-400 rounded transition"
                                              >
                                                <History className="w-3.5 h-3.5" />
                                              </button>
                                            )}
                                            <button
                                              onClick={() => handleOpenEditModal(p)}
                                              title="Edit Item Details"
                                              className="p-1 hover:bg-slate-800 text-slate-400 hover:text-amber-400 rounded transition"
                                            >
                                              <Edit2 className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              onClick={() => handleDeleteProductWithRoleCheck(p.id, p.name)}
                                              title="Delete Item"
                                              className="p-1 hover:bg-slate-800 text-slate-400 hover:text-rose-400 rounded transition"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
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
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : inventoryViewMode === 'cards' ? (
        /* Visual Product Cards Grid View */
        <div ref={itemListTopRef} className="space-y-4">
          {/* Top Item List Bar with Downward Arrow Dropdown & Quick Jump (avoids scrolling down 25/50 cards) */}
          <div className="bg-slate-900 border border-slate-800 px-3.5 py-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-2.5 text-xs shadow-sm">
            <div className="flex items-center gap-2 flex-wrap relative" ref={itemListMenuRef}>
              <button
                type="button"
                id="btn-cards-list-downward-menu"
                onClick={() => setShowItemListQuickMenu((prev) => !prev)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-sky-500/40 text-slate-100 font-bold transition cursor-pointer shadow-sm"
                title="Open item count & page selector without scrolling down"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-sky-400" />
                <span>
                  Item List: {filteredProducts.length === 0 ? 0 : startIndex + 1}–
                  {itemsPerPage > 0 ? Math.min(startIndex + itemsPerPage, filteredProducts.length) : filteredProducts.length}{' '}
                  of {filteredProducts.length}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono text-[10px]">
                  {itemsPerPage === 0 ? 'All' : `${itemsPerPage}/pg`}
                </span>
                <ChevronDown className={`w-4 h-4 text-sky-400 transition-transform ${showItemListQuickMenu ? 'rotate-180' : ''}`} />
              </button>

              {showItemListQuickMenu && (
                <div className="absolute top-full left-0 mt-2 w-72 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl z-40 p-3 space-y-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Cards Per Page
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[10, 24, 25, 48, 50, 100, 0].map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => {
                            setItemsPerPage(count);
                            setCurrentPage(1);
                            setShowItemListQuickMenu(false);
                          }}
                          className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition cursor-pointer border ${
                            itemsPerPage === count
                              ? 'bg-sky-600 text-white border-sky-400 shadow'
                              : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                          }`}
                        >
                          {count === 0 ? `All (${filteredProducts.length})` : `${count}`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {itemsPerPage > 0 && totalPages > 1 && (
                    <div className="pt-2 border-t border-slate-800">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Jump to Page (1–{totalPages})
                      </div>
                      <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                        {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pg) => (
                          <button
                            key={pg}
                            type="button"
                            onClick={() => {
                              setCurrentPage(pg);
                              setShowItemListQuickMenu(false);
                            }}
                            className={`px-2 py-1 rounded-lg font-mono text-[11px] font-bold transition cursor-pointer border ${
                              safeCurrentPage === pg
                                ? 'bg-indigo-600 text-white border-indigo-400'
                                : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                            }`}
                          >
                            {pg}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={handleScrollToItemListBottom}
                      className="w-full py-1.5 px-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                      <span>Jump to Bottom of List</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              {itemsPerPage > 0 && totalPages > 1 && (
                <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 disabled:opacity-40 transition cursor-pointer"
                    title="Previous Page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2 font-mono font-bold text-slate-200 text-[11px]">
                    Page {safeCurrentPage}/{totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 disabled:opacity-40 transition cursor-pointer"
                    title="Next Page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                id="btn-cards-jump-down"
                onClick={handleScrollToItemListBottom}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 hover:text-white border border-sky-500/40 font-bold text-xs transition cursor-pointer"
                title="Jump down past the cards to bottom controls"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Down</span>
              </button>
            </div>
          </div>

          {paginatedProducts.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-12 text-center text-slate-400 space-y-4">
              <Package className="w-12 h-12 mx-auto text-slate-600 mb-2" />
              <div>
                <p className="font-extrabold text-slate-200 text-base">
                  {searchTerm.trim() ? `No items found matching "${searchTerm}"` : 'No items found matching current filters'}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Try checking spelling, or searching by SKU, barcode, capacity/size, or supplier.
                </p>
              </div>

              {globalSearchMatches.length > 0 && selectedCategory !== 'All' && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl inline-flex flex-col sm:flex-row items-center gap-2 text-xs text-amber-200">
                  <span>Found <strong>{globalSearchMatches.length}</strong> matching item(s) in other categories!</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('All');
                      setSelectedSubcategory('All');
                    }}
                    className="px-3 py-1 bg-amber-500 text-slate-950 font-bold rounded-lg hover:bg-amber-400 transition cursor-pointer"
                  >
                    Show All Categories ({globalSearchMatches.length})
                  </button>
                </div>
              )}

              <div>
                <button
                  type="button"
                  onClick={handleResetAllSearchAndFilters}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition inline-flex items-center gap-2 shadow-lg cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Clear Search & Filters (Show All {products.length} Products)</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {paginatedProducts.map((p, index) => {
                const isLow = p.stockQuantity <= p.minStockAlert;
                const isOut = p.stockQuantity <= 0;
                const perf = performanceMap[p.id];
                const margin = calculateProfitMargin(p.costPrice, p.sellingPrice);
                const isNewest = currentPage === 1 && index === 0 && searchTerm === '' && selectedCategory === 'All' && selectedSubcategory === 'All' && !showLowStockOnly;
                const isCardSelected = selectedProductIds.has(p.id);

                return (
                  <div
                    key={p.id}
                    className={`bg-slate-900 border rounded-2xl overflow-hidden shadow-lg hover:shadow-xl transition flex flex-col justify-between group ${
                      isCardSelected
                        ? 'border-sky-400 ring-2 ring-sky-500/50 shadow-[0_0_20px_rgba(14,165,233,0.28)]'
                        : isNewest
                        ? 'border-sky-500/80 ring-2 ring-sky-500/30 shadow-[0_0_25px_rgba(14,165,233,0.25)]'
                        : 'border-slate-800 hover:border-slate-700/80'
                    } ${perf ? perf.accentBorderLeft : ''}`}
                  >
                    {/* Card Top: Image (when enabled) & Status Badges */}
                    {showImageUI ? (
                      <div className="relative aspect-video sm:aspect-square bg-slate-950 flex items-center justify-center overflow-hidden border-b border-slate-800/80">
                        {canBulkEditInventory && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleProductSelection(p.id);
                            }}
                            aria-label={isCardSelected ? `Deselect ${p.name}` : `Select ${p.name}`}
                            className={`absolute top-2.5 right-2.5 z-30 w-8 h-8 rounded-xl border flex items-center justify-center shadow-lg transition cursor-pointer ${
                              isCardSelected
                                ? 'bg-sky-500 border-sky-300 text-slate-950'
                                : isBulkSelectMode
                                ? 'bg-slate-900/90 border-slate-500 text-slate-300 hover:border-sky-400'
                                : 'bg-slate-900/80 border-slate-600/80 text-slate-300 sm:opacity-0 sm:group-hover:opacity-100 hover:border-sky-400'
                            }`}
                            title="Select for Bulk Edit"
                          >
                            {isCardSelected ? (
                              <Check className="w-4 h-4 stroke-[3]" />
                            ) : (
                              <span className="w-3.5 h-3.5 rounded border-2 border-current" />
                            )}
                          </button>
                        )}
                        {isNewest && (
                          <div className={`absolute top-2.5 z-20 ${canBulkEditInventory ? 'right-12' : 'right-2.5'}`}>
                            <span className="bg-sky-500 text-slate-950 font-black text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full shadow-lg border border-sky-300 flex items-center gap-1">
                              <Sparkles className="w-3 h-3 fill-slate-950" /> New Arrival
                            </span>
                          </div>
                        )}
                        {p.imageUrl ? (
                          <>
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => setPreviewImage({ url: p.imageUrl!, title: p.name })}
                              className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-slate-950/70 hover:bg-slate-900 text-white backdrop-blur-sm opacity-0 group-hover:opacity-100 transition shadow cursor-pointer"
                              title="Preview Full Image"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <div className="flex flex-col items-center justify-center text-slate-600 group-hover:text-slate-400 transition">
                            <Package className="w-12 h-12 stroke-[1.5]" />
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(p)}
                              className="mt-2 text-[10px] font-bold text-sky-400 hover:underline cursor-pointer"
                            >
                              + Add Photo
                            </button>
                          </div>
                        )}

                        {/* Stock Level Badge Overlay */}
                        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1 items-start">
                          {isOut ? (
                            <span className="bg-rose-950/90 text-rose-300 border border-rose-700 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider backdrop-blur-sm shadow">
                              Out of Stock
                            </span>
                          ) : isLow ? (
                            <span className="bg-amber-950/90 text-amber-300 border border-amber-700 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider backdrop-blur-sm shadow flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 text-amber-400" />
                              Low Stock ({p.stockQuantity} {p.unit})
                            </span>
                          ) : (
                            <span className="bg-emerald-950/90 text-emerald-300 border border-emerald-700 px-2.5 py-0.5 rounded-full text-[10px] font-bold backdrop-blur-sm shadow">
                              {p.stockQuantity} {p.unit} in stock
                            </span>
                          )}

                          {perf && perf.tier !== 'unranked_no_sales' && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold border shadow-sm ${perf.badgeBg} ${perf.badgeText} ${perf.badgeBorder}`}
                              title={perf.description}
                            >
                              {perf.tier === 'high_sales_high_profit' && <Star className="w-3 h-3 fill-emerald-400 text-emerald-400" />}
                              {perf.tier === 'low_sales_low_profit' && <AlertTriangle className="w-3 h-3 text-amber-400" />}
                              {perf.tier === 'high_sales_low_profit' && <Zap className="w-3 h-3 text-sky-400" />}
                              {perf.tier === 'low_sales_high_profit' && <Gem className="w-3 h-3 text-purple-400" />}
                              <span>{perf.tierShortLabel}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 bg-slate-950/60 border-b border-slate-800/80 flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {isOut ? (
                            <span className="bg-rose-950/90 text-rose-300 border border-rose-700 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider">
                              Out of Stock
                            </span>
                          ) : isLow ? (
                            <span className="bg-amber-950/90 text-amber-300 border border-amber-700 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 text-amber-400" />
                              Low Stock ({p.stockQuantity} {p.unit})
                            </span>
                          ) : (
                            <span className="bg-emerald-950/90 text-emerald-300 border border-emerald-700 px-2 py-0.5 rounded-full text-[10px] font-bold">
                              {p.stockQuantity} {p.unit} in stock
                            </span>
                          )}
                          {isNewest && (
                            <span className="bg-sky-500 text-slate-950 font-black text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full flex items-center gap-1">
                              <Sparkles className="w-3 h-3 fill-slate-950" /> New
                            </span>
                          )}
                          {perf && perf.tier !== 'unranked_no_sales' && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold border ${perf.badgeBg} ${perf.badgeText} ${perf.badgeBorder}`}
                              title={perf.description}
                            >
                              <span>{perf.tierShortLabel}</span>
                            </span>
                          )}
                        </div>
                        {canBulkEditInventory && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleProductSelection(p.id);
                            }}
                            aria-label={isCardSelected ? `Deselect ${p.name}` : `Select ${p.name}`}
                            className={`w-7 h-7 rounded-lg border flex items-center justify-center transition cursor-pointer shrink-0 ${
                              isCardSelected
                                ? 'bg-sky-500 border-sky-300 text-slate-950'
                                : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-sky-400'
                            }`}
                            title="Select for Bulk Edit"
                          >
                            {isCardSelected ? (
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            ) : (
                              <span className="w-3 h-3 rounded border-2 border-current" />
                            )}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Card Content */}
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        {/* Category & Variant */}
                        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                          <span className="text-sky-400 font-semibold truncate max-w-[140px]">
                            {p.category} {p.subcategory ? `› ${p.subcategory}` : ''}
                          </span>
                          {p.sizeCapacity && (
                            <span className="bg-slate-950 border border-slate-800 px-1.5 py-0.5 rounded text-[10px] font-mono text-slate-300">
                              {p.sizeCapacity}
                            </span>
                          )}
                        </div>

                        {/* Title */}
                        <h3 className="font-bold text-white text-sm leading-snug line-clamp-2" title={p.name}>
                          {p.name}
                        </h3>

                        {/* SKU & Barcode */}
                        <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400 mt-1 flex-wrap">
                          <span className="truncate">SKU: <strong className="text-slate-300">{p.sku}</strong></span>
                          {showBarcodeUI && (
                            <>
                              <span>•</span>
                              <span className="truncate">Code: <strong className="text-sky-300">{p.barcode}</strong></span>
                            </>
                          )}
                          {showExpiryUI && p.expiryDate && (() => {
                            const exp = evaluateProductExpiry(p.expiryDate, expiryAlertDays);
                            if (exp.status === 'expired') {
                              return (
                                <span className="px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-600/50 font-bold">
                                  Expired {exp.formattedDate}
                                </span>
                              );
                            }
                            if (exp.status === 'expiring_soon') {
                              return (
                                <span className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-600/50 font-bold">
                                  Exp in {exp.daysRemaining}d
                                </span>
                              );
                            }
                            return null;
                          })()}
                        </div>
                      </div>

                      {/* Pricing & Stock Details */}
                      <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5 space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[10px] text-slate-400 uppercase font-mono">Retail Price</span>
                          <div className="text-right">
                            <span className={`text-base font-black font-mono ${p.costPrice > 0 && p.sellingPrice < p.costPrice ? 'text-rose-400' : 'text-emerald-400'}`}>
                              {formatMoney(p.sellingPrice)}
                            </span>
                            {p.costPrice > 0 && p.sellingPrice > 0 && p.sellingPrice < p.costPrice && (
                              <div className="text-[9px] font-bold text-rose-300">Below Cost!</div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                          <span>Cost: {formatMoney(p.costPrice)}</span>
                          <span className="text-sky-300 font-bold">{margin.marginPercent.toFixed(0)}% Margin</span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono pt-1 border-t border-slate-800/60">
                          <span>Stock: <strong className="text-slate-300">{p.stockQuantity} {p.unit}</strong></span>
                          <span>Min Alert: {p.minStockAlert}</span>
                        </div>
                      </div>

                      {/* Store Manager QR Code Generator Button & Actions */}
                      <div className="space-y-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openQuickRestockModal(p)}
                          className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-sm cursor-pointer"
                          title="Interactive Stock Adjustment / Quick Restock"
                        >
                          <Package className="w-4 h-4" />
                          <span>+ Edit / Add Stock</span>
                        </button>
                        {showBarcodeUI && (
                          <button
                            type="button"
                            onClick={() => setQrModalProduct(p)}
                            className="w-full py-2 px-3 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 hover:text-white border border-sky-500/30 hover:border-sky-400 text-xs font-extrabold flex items-center justify-center gap-2 transition shadow-sm cursor-pointer active:scale-95 group/btn"
                            title="Generate Store Manager QR Code: Scan to view item history, stock level & recent restock batches"
                          >
                            <QrCode className="w-4 h-4 text-sky-400 group-hover/btn:scale-110 transition" />
                            <span>Generate QR Code</span>
                          </button>
                        )}

                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (onOpenItemAuditMiniPage) onOpenItemAuditMiniPage(p);
                              else setLocalAuditProduct(p);
                            }}
                            className="text-[11px] font-semibold text-slate-400 hover:text-emerald-400 flex items-center gap-1 transition cursor-pointer"
                            title="Open Manager Stock & Batches Mini-Page"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Audit Mini-Page</span>
                          </button>

                          <div className="flex items-center gap-1">
                            {showBarcodeUI && (
                              <button
                                type="button"
                                onClick={() => setQrModalProduct(p)}
                                className="p-1.5 hover:bg-slate-800 text-sky-400 hover:text-sky-300 rounded-lg transition cursor-pointer"
                                title="Generate & Print QR Code Shelf Tag (QR + Price or QR Only)"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(p)}
                              className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-amber-400 rounded-lg transition cursor-pointer"
                              title="Edit Details"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProductWithRoleCheck(p.id, p.name)}
                              className="p-1.5 hover:bg-slate-800 text-slate-500 hover:text-rose-400 rounded-lg transition cursor-pointer"
                              title="Delete Item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Cards Grid Footer with Pagination Controls */}
          <div ref={itemListBottomRef} className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
            <div className="flex items-center gap-2 flex-wrap">
              <span>Show:</span>
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-slate-950 border border-slate-800 text-slate-200 text-xs px-2 py-1 rounded-lg focus:outline-none focus:border-sky-500"
              >
                <option value={10}>10 cards per page</option>
                <option value={24}>24 cards per page</option>
                <option value={25}>25 cards per page</option>
                <option value={48}>48 cards per page</option>
                <option value={50}>50 cards per page</option>
                <option value={96}>96 cards per page</option>
                <option value={0}>All ({filteredProducts.length})</option>
              </select>
              <span className="text-slate-500 hidden sm:inline">
                Showing {filteredProducts.length === 0 ? 0 : startIndex + 1} to{' '}
                {itemsPerPage > 0 ? Math.min(startIndex + itemsPerPage, filteredProducts.length) : filteredProducts.length}{' '}
                of {filteredProducts.length} items
              </span>
            </div>

            <div className="flex items-center gap-2">
              {itemsPerPage > 0 && totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-slate-800 hover:bg-slate-800 text-slate-300 disabled:opacity-40 transition cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-3 font-mono font-bold text-slate-200">
                    Page {safeCurrentPage} of {totalPages}
                  </span>
                  <button
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1.5 rounded-lg border border-slate-800 hover:bg-slate-800 text-slate-300 disabled:opacity-40 transition cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={handleScrollToItemListTop}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-sky-300 border border-slate-800 font-bold text-xs transition cursor-pointer"
                title="Back to top of item list"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                <span>Top</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Inventory Catalog Table (Standard View) */
        <div ref={itemListTopRef} className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl flex-1 flex flex-col">
        {/* Top Item List Bar with Downward Arrow Dropdown & Quick Jump (avoids scrolling down 25/50 rows) */}
        <div className="bg-slate-950/90 px-4 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-2 flex-wrap relative" ref={itemListMenuRef}>
            <button
              type="button"
              id="btn-table-list-downward-menu"
              onClick={() => setShowItemListQuickMenu((prev) => !prev)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-sky-500/40 text-slate-100 font-bold transition cursor-pointer shadow-sm"
              title="Open item count & page selector without scrolling down"
            >
              <List className="w-3.5 h-3.5 text-sky-400" />
              <span>
                Item List: {filteredProducts.length === 0 ? 0 : startIndex + 1}–
                {itemsPerPage > 0 ? Math.min(startIndex + itemsPerPage, filteredProducts.length) : filteredProducts.length}{' '}
                of {filteredProducts.length}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono text-[10px]">
                {itemsPerPage === 0 ? 'All' : `${itemsPerPage}/pg`}
              </span>
              <ChevronDown className={`w-4 h-4 text-sky-400 transition-transform ${showItemListQuickMenu ? 'rotate-180' : ''}`} />
            </button>

            {showItemListQuickMenu && (
              <div className="absolute top-full left-0 mt-2 w-72 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl z-40 p-3 space-y-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Items Per Page
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[10, 25, 50, 100, 300, 0].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => {
                          setItemsPerPage(count);
                          setCurrentPage(1);
                          setShowItemListQuickMenu(false);
                        }}
                        className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition cursor-pointer border ${
                          itemsPerPage === count
                            ? 'bg-sky-600 text-white border-sky-400 shadow'
                            : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                        }`}
                      >
                        {count === 0 ? `All (${filteredProducts.length})` : `${count}`}
                      </button>
                    ))}
                  </div>
                </div>

                {itemsPerPage > 0 && totalPages > 1 && (
                  <div className="pt-2 border-t border-slate-800">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Jump to Page (1–{totalPages})
                    </div>
                    <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                      {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pg) => (
                        <button
                          key={pg}
                          type="button"
                          onClick={() => {
                            setCurrentPage(pg);
                            setShowItemListQuickMenu(false);
                          }}
                          className={`px-2 py-1 rounded-lg font-mono text-[11px] font-bold transition cursor-pointer border ${
                            safeCurrentPage === pg
                              ? 'bg-indigo-600 text-white border-indigo-400'
                              : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                          }`}
                        >
                          {pg}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={handleScrollToItemListBottom}
                    className="w-full py-1.5 px-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                    <span>Jump to Bottom of List</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {itemsPerPage > 0 && totalPages > 1 && (
              <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  disabled={safeCurrentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 disabled:opacity-40 transition cursor-pointer"
                  title="Previous Page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 font-mono font-bold text-slate-200 text-[11px]">
                  Page {safeCurrentPage}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={safeCurrentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 disabled:opacity-40 transition cursor-pointer"
                  title="Next Page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              id="btn-table-jump-down"
              onClick={handleScrollToItemListBottom}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 hover:text-white border border-sky-500/40 font-bold text-xs transition cursor-pointer"
              title="Jump down past rows to bottom controls"
            >
              <ArrowDown className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Down</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-800">
              <tr>
                {canBulkEditInventory && (
                  <th className="p-3.5 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        paginatedProducts.length > 0 &&
                        paginatedProducts.every((p) => selectedProductIds.has(p.id))
                      }
                      onChange={() => {
                        const allSelected =
                          paginatedProducts.length > 0 &&
                          paginatedProducts.every((p) => selectedProductIds.has(p.id));
                        setSelectedProductIds((prev) => {
                          const next = new Set(prev);
                          if (allSelected) {
                            paginatedProducts.forEach((p) => next.delete(p.id));
                          } else {
                            paginatedProducts.forEach((p) => next.add(p.id));
                          }
                          return next;
                        });
                      }}
                      aria-label="Select all items on page"
                      title="Select all items on page"
                      className="w-4 h-4 rounded border-slate-600 bg-slate-900 text-sky-500 focus:ring-sky-500 cursor-pointer"
                    />
                  </th>
                )}
                <th className="p-3.5 w-16 text-center">Photo</th>
                <th className="p-3.5">Product & SKU</th>
                <th className="p-3.5">Category & Size</th>
                <th className="p-3.5">Barcode</th>
                <th className="p-3.5 text-right">Cost Price</th>
                <th className="p-3.5 text-right">Selling Price</th>
                <th className="p-3.5 text-center">Sales & Profit Tier</th>
                <th className="p-3.5 text-center">Stock Level</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {paginatedProducts.length === 0 ? (
                <tr>
                  <td colSpan={canBulkEditInventory ? 10 : 9} className="p-12 text-center text-slate-400">
                    <div className="max-w-md mx-auto space-y-3">
                      <Package className="w-10 h-10 mx-auto text-slate-600" />
                      <div>
                        <p className="font-bold text-slate-200 text-sm">
                          {searchTerm.trim() ? `No items found matching "${searchTerm}"` : 'No products matching current search filters'}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          Try searching with fewer words, or search by SKU, barcode, or size/capacity.
                        </p>
                      </div>

                      {globalSearchMatches.length > 0 && selectedCategory !== 'All' && (
                        <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-200">
                          <span>Found <strong>{globalSearchMatches.length}</strong> matching item(s) in other categories!</span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCategory('All');
                              setSelectedSubcategory('All');
                            }}
                            className="ml-2 underline font-bold text-amber-300 hover:text-white cursor-pointer"
                          >
                            Switch to All Categories
                          </button>
                        </div>
                      )}

                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={handleResetAllSearchAndFilters}
                          className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition inline-flex items-center gap-2 shadow cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Clear Search & Filters (Show All {products.length})</span>
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((p, index) => {
                  const isLow = p.stockQuantity <= p.minStockAlert;
                  const isOut = p.stockQuantity <= 0;
                  const perf = performanceMap[p.id];
                  const isNewest = currentPage === 1 && index === 0 && searchTerm === '' && selectedCategory === 'All' && selectedSubcategory === 'All' && !showLowStockOnly;
                  const isRowSelected = selectedProductIds.has(p.id);

                  return (
                    <tr key={p.id} className={`hover:bg-slate-800/50 transition ${isRowSelected ? 'bg-sky-950/35' : isNewest ? 'bg-sky-950/20' : ''} ${perf ? perf.accentBorderLeft : ''} ${perf ? perf.tableRowHighlight : ''}`}>
                      {canBulkEditInventory && (
                        <td className="p-3.5 text-center">
                          <input
                            type="checkbox"
                            checked={isRowSelected}
                            onChange={() => toggleProductSelection(p.id)}
                            aria-label={`Select ${p.name}`}
                            className="w-4 h-4 rounded border-slate-600 bg-slate-900 text-sky-500 focus:ring-sky-500 cursor-pointer"
                          />
                        </td>
                      )}
                      {/* Photo Thumbnail */}
                      {showImageUI && (
                        <td className="p-3.5 text-center">
                          {p.imageUrl ? (
                            <div className="relative group/thumb inline-block">
                              <img
                                src={p.imageUrl}
                                alt={p.name}
                                referrerPolicy="no-referrer"
                                onClick={() => setPreviewImage({ url: p.imageUrl!, title: p.name })}
                                className={`w-11 h-11 rounded-xl object-cover shadow-sm cursor-pointer group-hover/thumb:border-sky-400 group-hover/thumb:scale-105 transition duration-200 ${
                                  repeatedProductIds.has(p.id)
                                    ? 'border-2 border-amber-500 ring-2 ring-amber-500/30'
                                    : isNewest ? 'border-2 border-sky-400 ring-2 ring-sky-400/40' : 'border border-slate-700'
                                }`}
                              />
                              {repeatedProductIds.has(p.id) && (
                                <div
                                  title="Repeated Photo: This photo is shared by multiple items"
                                  className="absolute -top-1.5 -left-1.5 bg-amber-500 text-slate-950 p-0.5 rounded-full shadow-md z-10"
                                >
                                  <ShieldAlert className="w-3 h-3" />
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() => setPreviewImage({ url: p.imageUrl!, title: p.name })}
                                className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover/thumb:opacity-100 rounded-xl flex items-center justify-center text-white transition cursor-pointer"
                                title="View Full Size Photo"
                              >
                                <Eye className="w-4 h-4 text-white drop-shadow" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(p)}
                              title="Add Item Photo"
                              className="w-11 h-11 rounded-xl bg-slate-950 border border-dashed border-slate-800 hover:border-sky-500/60 flex flex-col items-center justify-center text-slate-600 hover:text-sky-400 mx-auto transition group/noimg cursor-pointer"
                            >
                              <ImageIcon className="w-4 h-4" />
                              <span className="text-[8px] mt-0.5 opacity-0 group-hover/noimg:opacity-100 transition font-bold">+Photo</span>
                            </button>
                          )}
                        </td>
                      )}

                      {/* Name & SKU */}
                      <td className="p-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-100 text-xs">{p.name}</span>
                          {isNewest && (
                            <span className="bg-sky-500 text-slate-950 font-black text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full shadow border border-sky-300 flex items-center gap-1 shrink-0">
                              <Sparkles className="w-2.5 h-2.5 fill-slate-950" /> New Arrival
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5 flex-wrap">
                          <span>SKU: {p.sku} {p.supplierName ? `• ${p.supplierName}` : ''}</span>
                          {showExpiryUI && p.expiryDate && (() => {
                            const exp = evaluateProductExpiry(p.expiryDate, expiryAlertDays);
                            if (exp.status === 'expired') {
                              return (
                                <span className="px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-600/50 font-bold">
                                  Expired {exp.formattedDate}
                                </span>
                              );
                            }
                            if (exp.status === 'expiring_soon') {
                              return (
                                <span className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-600/50 font-bold">
                                  Exp in {exp.daysRemaining}d ({exp.formattedDate})
                                </span>
                              );
                            }
                            return null;
                          })()}
                        </div>
                        {p.description && (
                          <div className="text-[10px] text-slate-500 line-clamp-1 italic mt-0.5">
                            {p.description}
                          </div>
                        )}
                      </td>

                      {/* Category & Subcategory & Size */}
                      <td className="p-3.5">
                        <div className="flex items-center gap-1 font-semibold text-sky-400">
                          <span>{p.category}</span>
                          {p.subcategory && (
                            <>
                              <ChevronRight className="w-3 h-3 text-slate-600" />
                              <span className="text-slate-300">{p.subcategory}</span>
                            </>
                          )}
                        </div>
                        {p.sizeCapacity && (
                          <span className="inline-block mt-1 bg-slate-800 border border-slate-700 text-slate-300 text-[10px] px-1.5 py-0.2 rounded font-mono">
                            {p.sizeCapacity}
                          </span>
                        )}
                      </td>

                      {/* SKU / QR Code & Print Shelf Tag Button */}
                      {showBarcodeUI && (
                        <td className="p-3.5 font-mono">
                          <div className="flex items-center gap-1.5">
                            <span className="bg-slate-950 border border-slate-800 px-2 py-1 rounded text-slate-200 text-[11px]">
                              {p.sku || p.barcode}
                            </span>
                            <button
                              onClick={() => setQrModalProduct(p)}
                              title="Generate & Print QR Code Shelf Tag"
                              className="p-1 hover:bg-slate-800 text-sky-400 hover:text-sky-300 rounded transition cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}

                      {/* Cost Price */}
                      <td className="p-3.5 text-right font-mono font-medium text-slate-400">
                        {formatMoney(p.costPrice, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </td>

                      {/* Selling Price */}
                      <td className="p-3.5 text-right font-mono font-bold text-slate-100 text-sm">
                        <div>
                          {formatMoney(p.sellingPrice, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                        </div>
                        {p.costPrice > 0 && p.sellingPrice > 0 && p.sellingPrice < p.costPrice && (
                          <span className="inline-block mt-0.5 text-[9px] px-1.5 py-0.2 rounded bg-rose-950 text-rose-300 border border-rose-500/40 font-bold">
                            Below Cost
                          </span>
                        )}
                      </td>

                      {/* Sales & Profit Tier Badge */}
                      <td className="p-3.5 text-center">
                        {perf && perf.tier !== 'unranked_no_sales' ? (
                          <div className="inline-flex flex-col items-center gap-1">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black border shadow-sm ${perf.badgeBg} ${perf.badgeText} ${perf.badgeBorder}`}
                              title={perf.description}
                            >
                              {perf.tier === 'high_sales_high_profit' && <Star className="w-3.5 h-3.5 fill-emerald-400 text-emerald-400 shrink-0" />}
                              {perf.tier === 'low_sales_low_profit' && <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                              {perf.tier === 'high_sales_low_profit' && <Zap className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                              {perf.tier === 'low_sales_high_profit' && <Gem className="w-3.5 h-3.5 text-purple-400 shrink-0" />}
                              <span>{perf.tierLabel}</span>
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              <strong className="text-slate-200">{perf.unitsSold} sold</strong> • {perf.marginPercent.toFixed(0)}% margin
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] bg-slate-800/80 text-slate-400 border border-slate-700 font-mono">
                            0 sold (Unranked)
                          </span>
                        )}
                      </td>

                      {/* Stock Level Badge */}
                      <td className="p-3.5 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold font-mono ${
                            isOut
                              ? 'bg-red-950/80 text-red-400 border border-red-800'
                              : isLow
                              ? 'bg-amber-950/80 text-amber-400 border border-amber-800'
                              : 'bg-emerald-950/80 text-emerald-400 border border-emerald-800'
                          }`}
                        >
                          {isLow && <AlertTriangle className="w-3 h-3" />}
                          {p.stockQuantity} {p.unit}
                        </span>
                        <div className="text-[9px] text-slate-500 mt-0.5">Min Alert: {p.minStockAlert}</div>
                      </td>

                      {/* Actions */}
                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {showBarcodeUI && (
                            <button
                              onClick={() => setQrModalProduct(p)}
                              title="Generate Product Audit QR Code (Scan for History, Stock & Batches)"
                              className="p-1.5 hover:bg-slate-800 text-sky-400 hover:text-sky-300 rounded-lg transition cursor-pointer"
                            >
                              <QrCode className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => {
                              if (onOpenItemAuditMiniPage) onOpenItemAuditMiniPage(p);
                              else setLocalAuditProduct(p);
                            }}
                            title="Open Manager Stock & Batches Mini-Page"
                            className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-emerald-400 rounded-lg transition cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleOpenEditModal(p)}
                            title="Edit Item Details"
                            className="p-1.5 hover:bg-slate-800 text-slate-300 hover:text-sky-400 rounded-lg transition cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteProductWithRoleCheck(p.id, p.name)}
                            title="Delete Item"
                            className="p-1.5 hover:bg-slate-800 text-slate-500 hover:text-rose-400 rounded-lg transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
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

        {/* Table Footer with Pagination Controls for 300+ items */}
        <div ref={itemListBottomRef} className="bg-slate-950 p-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-2 flex-wrap">
            <span>Show:</span>
            <select
              value={itemsPerPage}
              onChange={(e) => {
                setItemsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-slate-900 border border-slate-800 text-slate-200 text-xs px-2 py-1 rounded-lg focus:outline-none focus:border-sky-500"
            >
              <option value={10}>10 items per page</option>
              <option value={25}>25 items per page</option>
              <option value={50}>50 items per page</option>
              <option value={100}>100 items per page</option>
              <option value={300}>300 items per page</option>
              <option value={0}>All ({filteredProducts.length})</option>
            </select>
            <span className="text-slate-500 hidden sm:inline">
              Showing {filteredProducts.length === 0 ? 0 : startIndex + 1} to{' '}
              {itemsPerPage > 0 ? Math.min(startIndex + itemsPerPage, filteredProducts.length) : filteredProducts.length}{' '}
              of {filteredProducts.length} items
            </span>
          </div>

          <div className="flex items-center gap-2">
            {itemsPerPage > 0 && totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  disabled={safeCurrentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-800 hover:bg-slate-800 text-slate-300 disabled:opacity-40 transition cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 font-mono font-bold text-slate-200">
                  Page {safeCurrentPage} of {totalPages}
                </span>
                <button
                  disabled={safeCurrentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-slate-800 hover:bg-slate-800 text-slate-300 disabled:opacity-40 transition cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleScrollToItemListTop}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-sky-300 border border-slate-800 font-bold text-xs transition cursor-pointer"
              title="Back to top of item list"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span>Top</span>
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  )}

      {/* MODAL: ADD / EDIT PRODUCT */}
      {showModal && editingProduct && (
        <div
          className="fixed inset-0 z-[2000] bg-slate-950/90 flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowModal(false);
              setEditingProduct(null);
            }
          }}
        >
          <div
            dir={dir}
            className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-slate-100 my-auto relative z-[2010]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-slate-800 bg-slate-950/50 shrink-0">
              <div>
                <h3 className="font-bold text-slate-200 text-base">
                  {editingProduct.id?.startsWith('prod-') ? t('inventory.addNewInventoryItem') : t('inventory.editItemDetails')}
                </h3>
                <p className="text-[11px] text-slate-400">Use phone camera or enter product details manually</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowModal(false);
                    setEditingProduct(null);
                    setProductFormError(null);
                    setAiModalReview(null);
                    setAiIdentifyError(null);
                    setAiIdentifyResult(null);
                  }}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
                  title="Close Modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmitProduct} className="flex flex-col flex-1 overflow-hidden min-h-0">
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                {productFormError && (
                  <div className="bg-rose-950/90 border border-rose-500/70 rounded-xl px-3.5 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span className="font-semibold">{productFormError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setProductFormError(null)}
                      className="text-rose-300 hover:text-white p-1 shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {/* AI Image Scanner Bar & Non-Destructive Review Card */}
                <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-3.5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
                        <span>AI Item Image Scanner</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Snap packaging or upload a photo to extract item name, category, barcode, unit &amp; notes for review before applying.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isAiIdentifying || aiCooldownSeconds > 0}
                        onClick={() => modalAiCameraInputRef.current?.click()}
                        className="bg-blue-600/20 border border-blue-500/50 text-blue-300 hover:bg-blue-600/30 disabled:opacity-50 rounded-xl px-3 py-2 flex items-center gap-2 text-xs font-bold whitespace-nowrap cursor-pointer transition"
                      >
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>Scan with AI Camera</span>
                      </button>
                      <button
                        type="button"
                        disabled={isAiIdentifying || aiCooldownSeconds > 0}
                        onClick={() => modalAiGalleryInputRef.current?.click()}
                        className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 disabled:opacity-50 rounded-xl px-3 py-2 flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition"
                      >
                        <Upload className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                        <span>Upload Photo</span>
                      </button>
                      <button
                        type="button"
                        disabled={isAiIdentifying || aiCooldownSeconds > 0}
                        onClick={() => startLiveCamera('environment')}
                        className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 disabled:opacity-50 rounded-xl px-2.5 py-2 flex items-center gap-1 text-xs font-semibold whitespace-nowrap cursor-pointer transition"
                        title="Open live camera viewfinder"
                      >
                        <Video className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                        <span>Webcam</span>
                      </button>
                    </div>
                  </div>

                  {isAiIdentifying && (
                    <div className="bg-blue-950/60 border border-blue-500/40 rounded-xl px-3 py-2.5 text-xs text-blue-200 flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-blue-400 shrink-0" />
                      <span className="font-semibold">Scanning item with AI...</span>
                    </div>
                  )}

                  {aiIdentifyError && !isAiIdentifying && (
                    <div className="bg-rose-950/70 border border-rose-500/50 rounded-xl px-3 py-2.5 text-xs text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-start gap-2 min-w-0">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{aiIdentifyError}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                        {lastFailedScanRef.current && (
                          <button
                            type="button"
                            onClick={handleRetryFailedAiScan}
                            disabled={aiCooldownSeconds > 0 || isAiIdentifying}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-100 font-bold text-[11px] disabled:opacity-50 transition cursor-pointer"
                          >
                            {aiCooldownSeconds > 0 ? `Retry in ${aiCooldownSeconds}s` : 'Retry'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setAiIdentifyError(null)}
                          className="text-rose-300 hover:text-white p-1 shrink-0 cursor-pointer"
                          aria-label="Dismiss error"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {aiIdentifyResult && !isAiIdentifying && !aiModalReview && (
                    <div className="bg-emerald-950/70 border border-emerald-500/40 rounded-xl px-3 py-2 text-xs text-emerald-200 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{aiIdentifyResult}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAiIdentifyResult(null)}
                        className="text-emerald-300 hover:text-white p-1 shrink-0 cursor-pointer"
                        aria-label="Dismiss notice"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {aiModalReview && !isAiIdentifying && (
                    <div className="bg-slate-900 border border-blue-500/40 rounded-xl p-3.5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-blue-300 flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Review Extracted Details Before Applying</span>
                          </div>
                          {aiModalReview.existingMatchName && (
                            <p className="text-[11px] text-emerald-300 mt-0.5">
                              Matched catalog item: <strong>{aiModalReview.existingMatchName}</strong>
                            </p>
                          )}
                        </div>
                        {showImageUI && aiModalReview.thumbnailDataUrl && (
                          <img
                            src={aiModalReview.thumbnailDataUrl}
                            alt="Scanned item thumbnail"
                            className="w-11 h-11 rounded-lg object-cover border border-slate-700 shrink-0"
                          />
                        )}
                      </div>

                      {aiModalReview.clarityWarning && (
                        <div className="bg-amber-950/60 border border-amber-500/40 rounded-lg px-2.5 py-2 text-[11px] text-amber-200 flex items-start gap-2">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          <span>{aiModalReview.clarityWarning}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                            Extracted Item Name
                          </label>
                          <input
                            type="text"
                            value={aiModalReview.name}
                            placeholder="Verify or type product name..."
                            onChange={(e) =>
                              setAiModalReview((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                            Suggested Category
                          </label>
                          <select
                            value={aiModalReview.category}
                            onChange={(e) =>
                              setAiModalReview((prev) => (prev ? { ...prev, category: e.target.value } : prev))
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                          >
                            {consolidatedCategories.map((c) => (
                              <option key={c.id} value={c.name}>
                                {c.name}
                              </option>
                            ))}
                            {aiModalReview.category &&
                              !consolidatedCategories.some(
                                (c) => c.name.toLowerCase() === aiModalReview.category.toLowerCase()
                              ) && (
                                <option value={aiModalReview.category}>
                                  {aiModalReview.category} (New)
                                </option>
                              )}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                            Suggested Unit
                          </label>
                          <select
                            value={aiModalReview.unit}
                            onChange={(e) =>
                              setAiModalReview((prev) => (prev ? { ...prev, unit: e.target.value } : prev))
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                          >
                            <option value="pcs">pcs (Pieces)</option>
                            <option value="box">box (Boxes)</option>
                            <option value="pack">pack (Packs)</option>
                            <option value="kg">kg (Kilograms)</option>
                            <option value="m">m (Meters)</option>
                            <option value="liters">liters (L)</option>
                            <option value="pair">pair (Pairs)</option>
                            <option value="bottle">bottle (Bottles)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                            Barcode (if visible)
                          </label>
                          <input
                            type="text"
                            value={aiModalReview.barcode}
                            placeholder="Keep existing if blank"
                            onChange={(e) =>
                              setAiModalReview((prev) => (prev ? { ...prev, barcode: e.target.value } : prev))
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                            SKU Code
                          </label>
                          <input
                            type="text"
                            value={aiModalReview.sku}
                            placeholder="Auto SKU"
                            onChange={(e) =>
                              setAiModalReview((prev) => (prev ? { ...prev, sku: e.target.value } : prev))
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                            Est. Cost Price ({symbol})
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={aiModalReview.costPrice}
                            placeholder="Leave blank to keep typed"
                            onChange={(e) =>
                              setAiModalReview((prev) => (prev ? { ...prev, costPrice: e.target.value } : prev))
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                            Est. Selling Price ({symbol})
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={aiModalReview.sellingPrice}
                            placeholder="Leave blank to keep typed"
                            onChange={(e) =>
                              setAiModalReview((prev) => (prev ? { ...prev, sellingPrice: e.target.value } : prev))
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-blue-500"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                            Short Notes / Description
                          </label>
                          <input
                            type="text"
                            value={aiModalReview.notes}
                            placeholder="Specifications or variant notes..."
                            onChange={(e) =>
                              setAiModalReview((prev) => (prev ? { ...prev, notes: e.target.value } : prev))
                            }
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>

                      {showImageUI && aiModalReview.thumbnailDataUrl && (
                        <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={aiModalReview.attachThumbnail}
                            onChange={(e) =>
                              setAiModalReview((prev) =>
                                prev ? { ...prev, attachThumbnail: e.target.checked } : prev
                              )
                            }
                            className="rounded border-slate-600 bg-slate-950 text-blue-500"
                          />
                          <span>Attach compressed photo thumbnail (lightweight &amp; sync-safe)</span>
                        </label>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setAiModalReview(null)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer transition"
                        >
                          Discard
                        </button>
                        <button
                          type="button"
                          onClick={handleApplyAiReviewToForm}
                          className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Apply to Item Form</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Business-Type Contextual Tip Banner */}
                <div className="bg-slate-950/90 border border-sky-500/25 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] text-slate-300">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/30 text-sky-300 font-bold shrink-0">
                      <span>{businessTypeConfig.emoji}</span>
                      <span>{businessTypeConfig.shortLabel}</span>
                    </span>
                    <span>{businessTypeConfig.itemHints.helperBanner}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Name */}
                  <div className="sm:col-span-2">
                    <label className="block text-slate-200 font-bold mb-1 text-sm">
                      Product / Item Name <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      placeholder={businessTypeConfig.itemHints.namePlaceholder}
                      value={editingProduct.name || ''}
                      onChange={(e) =>
                        setEditingProduct((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                      }
                      className="w-full bg-slate-950 border-2 border-sky-500/70 focus:border-sky-400 rounded-xl px-3.5 py-2.5 text-slate-100 font-bold text-sm focus:outline-none shadow-sm shadow-sky-500/10 placeholder:text-slate-500 placeholder:font-normal"
                    />
                  </div>

                {/* Category */}
                <div>
                  <div className="flex items-center justify-between mb-1 gap-2">
                    <label className="text-slate-300 font-semibold">Category *</label>
                    <div className="flex items-center gap-1.5">
                      {onOpenCategoryManager && !isCustomCategoryInput && (
                        <button
                          type="button"
                          onClick={onOpenCategoryManager}
                          className="text-slate-300 hover:text-white font-bold text-[11px] flex items-center gap-1 transition bg-slate-800 hover:bg-slate-700 px-2 py-0.5 rounded-lg border border-slate-700 cursor-pointer"
                          title="Manage, rename, or delete categories & subcategories"
                        >
                          <Layers className="w-3 h-3 text-sky-400" /> Manage
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomCategoryInput(!isCustomCategoryInput);
                          if (!isCustomCategoryInput) {
                            setCustomCategoryName('');
                          }
                        }}
                        className="text-sky-400 hover:text-sky-300 font-bold text-[11px] flex items-center gap-1 transition bg-sky-950/60 hover:bg-sky-900/80 px-2 py-0.5 rounded-lg border border-sky-800/80 cursor-pointer"
                      >
                        {isCustomCategoryInput ? (
                          <span>← Select Existing</span>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" /> + New Category
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {isCustomCategoryInput ? (
                    <input
                      type="text"
                      required
                      placeholder="e.g. Groceries, Dairy, Beverages, Stationery..."
                      value={customCategoryName}
                      onChange={(e) => {
                        setCustomCategoryName(e.target.value);
                        setEditingProduct({
                          ...editingProduct,
                          category: e.target.value
                        });
                      }}
                      className="w-full bg-slate-950 border-2 border-sky-500 rounded-xl px-3 py-2 text-slate-100 font-bold text-xs focus:outline-none"
                    />
                  ) : (
                    <select
                      value={editingProduct.category || ''}
                      onChange={(e) => {
                        const catName = e.target.value;
                        if (catName === '__NEW__') {
                          setIsCustomCategoryInput(true);
                          setCustomCategoryName('');
                          return;
                        }
                        const catObj = consolidatedCategories.find((c) => c.name === catName);
                        setEditingProduct({
                          ...editingProduct,
                          category: catName,
                          subcategory: catObj?.subcategories[0] || 'General'
                        });
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500 font-medium"
                    >
                      {consolidatedCategories.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                      <option value="__NEW__" className="font-bold text-sky-400 bg-slate-900">
                        + Add Custom New Category...
                      </option>
                    </select>
                  )}
                </div>

                {/* Subcategory */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-slate-300 font-semibold">Subcategory</label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomSubcategoryInput(!isCustomSubcategoryInput);
                        if (!isCustomSubcategoryInput) {
                          setCustomSubcategoryName('');
                        }
                      }}
                      className="text-sky-400 hover:text-sky-300 font-bold text-[11px] flex items-center gap-1 transition bg-sky-950/60 hover:bg-sky-900/80 px-2 py-0.5 rounded-lg border border-sky-800/80"
                    >
                      {isCustomSubcategoryInput ? (
                        <span>← Select Existing</span>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" /> + New Subcategory
                        </>
                      )}
                    </button>
                  </div>

                  {isCustomSubcategoryInput ? (
                    <input
                      type="text"
                      placeholder={businessTypeConfig.itemHints.subcategoryPlaceholder}
                      value={customSubcategoryName}
                      onChange={(e) => {
                        setCustomSubcategoryName(e.target.value);
                        setEditingProduct({
                          ...editingProduct,
                          subcategory: e.target.value
                        });
                      }}
                      className="w-full bg-slate-950 border-2 border-sky-500 rounded-xl px-3 py-2 text-slate-100 font-bold text-xs focus:outline-none"
                    />
                  ) : (
                    <select
                      value={editingProduct.subcategory || ''}
                      onChange={(e) => {
                        const subName = e.target.value;
                        if (subName === '__NEW__') {
                          setIsCustomSubcategoryInput(true);
                          setCustomSubcategoryName('');
                          return;
                        }
                        setEditingProduct({ ...editingProduct, subcategory: subName });
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500 font-medium"
                    >
                      {(
                        consolidatedCategories.find((c) => c.name === editingProduct.category)?.subcategories || ['General']
                      ).map((sub: string) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                      <option value="__NEW__" className="font-bold text-sky-400 bg-slate-900">
                        + Add Custom New Subcategory...
                      </option>
                    </select>
                  )}
                </div>

                {/* Size / Capacity / Business Variant */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    {businessTypeConfig.itemHints.variantLabel}{' '}
                    <span className="text-slate-500 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder={businessTypeConfig.itemHints.variantPlaceholder}
                    value={editingProduct.sizeCapacity || ''}
                    onChange={(e) =>
                      setEditingProduct((prev) => (prev ? { ...prev, sizeCapacity: e.target.value } : prev))
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* SKU */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">SKU Code</label>
                  <input
                    type="text"
                    value={editingProduct.sku || ''}
                    onChange={(e) =>
                      setEditingProduct((prev) => (prev ? { ...prev, sku: e.target.value } : prev))
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* Item QR Code Identifier & QR Sheet Printer */}
                {showBarcodeUI && (
                  <div className="sm:col-span-2">
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-slate-300 font-semibold flex items-center gap-1.5">
                        <QrCode className="w-3.5 h-3.5 text-sky-400" />
                        <span>Item QR Code Identifier (SKU / Code)</span>
                      </label>
                      {hasWorkerPermission(currentUser, 'canGenerateBarcode') && (
                        <button
                          type="button"
                          onClick={handleGenerateBarcodeInForm}
                          className="text-sky-400 hover:underline flex items-center gap-1 font-semibold text-[11px] cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" /> Auto-Generate QR Code
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        placeholder="e.g. SKU-88912 or 8901234567891"
                        value={editingProduct.barcode || ''}
                        onChange={(e) =>
                          setEditingProduct((prev) => (prev ? { ...prev, barcode: e.target.value } : prev))
                        }
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono text-sm focus:outline-none focus:border-sky-500"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          printBarcodeLabels(
                            editingProduct.name || 'Sample Product',
                            editingProduct.sellingPrice || 0,
                            editingProduct.barcode || editingProduct.sku || 'ITEM-001',
                            8,
                            true
                          )
                        }
                        className="bg-sky-600 hover:bg-sky-500 text-white font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 whitespace-nowrap shadow-sm cursor-pointer"
                        title="Print QR Code Stickers with Price"
                      >
                        <QrCode className="w-4 h-4" /> Print QR Sheet
                      </button>
                    </div>
                  </div>
                )}

                {/* Cost Price */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Cost Price ({symbol})</label>
                  <input
                    type="number"
                    step="1"
                    placeholder="0"
                    value={
                      editingProduct.costPrice === null ||
                      editingProduct.costPrice === undefined ||
                      editingProduct.costPrice === 0 ||
                      (editingProduct.costPrice as any) === '0' ||
                      (editingProduct.costPrice as any) === ''
                        ? ''
                        : editingProduct.costPrice
                    }
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      setProductFormError(null);
                      let val = e.target.value;
                      if (val === '') {
                        setEditingProduct((prev) => (prev ? { ...prev, costPrice: '' as any } : prev));
                        return;
                      }
                      val = val.replace(/^0+(?=\d)/, '');
                      const costNum = parseFloat(val);
                      const validCost = isNaN(costNum) ? ('' as any) : costNum;
                      const rawMargin = parseFloat(String(editingProduct.profitMargin));
                      const margin = autoZeroMargin ? 0 : (Number.isFinite(rawMargin) ? rawMargin : 30);
                      const newSelling = typeof validCost === 'number' && validCost > 0
                        ? (autoZeroMargin ? validCost : Math.round(validCost * (1 + margin / 100)))
                        : editingProduct.sellingPrice;
                      setEditingProduct((prev) =>
                        prev
                          ? {
                              ...prev,
                              costPrice: val as any,
                              sellingPrice: newSelling,
                              profitMargin: autoZeroMargin ? 0 : prev.profitMargin,
                            }
                          : prev
                      );
                    }}
                    onBlur={(e) => {
                      const val = String(e.target.value).trim();
                      if (val === '' || val === '0') {
                        setEditingProduct((prev) => (prev ? { ...prev, costPrice: '' as any } : prev));
                      } else {
                        const parsed = parseFloat(val);
                        const validCost = isNaN(parsed) || parsed === 0 ? ('' as any) : Math.max(0, parsed);
                        const rawMargin = parseFloat(String(editingProduct.profitMargin));
                        const margin = autoZeroMargin ? 0 : (Number.isFinite(rawMargin) ? rawMargin : 30);
                        const newSelling = typeof validCost === 'number' && validCost > 0
                          ? (autoZeroMargin ? validCost : Math.round(validCost * (1 + margin / 100)))
                          : editingProduct.sellingPrice;
                        setEditingProduct((prev) =>
                          prev
                            ? {
                                ...prev,
                                costPrice: validCost,
                                sellingPrice: newSelling,
                                profitMargin: autoZeroMargin ? 0 : prev.profitMargin,
                              }
                            : prev
                        );
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* Profit Margin (%) Calculator Widget */}
                <div className="sm:col-span-2 bg-slate-950/80 border border-slate-800 p-3.5 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <Percent className="w-3.5 h-3.5 text-sky-400" />
                      <span>Automated Profit Margin / Markup (%)</span>
                    </label>
                    <div className="flex items-center gap-1 text-[10px] text-slate-400 font-mono flex-wrap">
                      <span>Quick Markup:</span>
                      {[20, 30, 40, 50, 100].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            setProductFormError(null);
                            const cost = parseFloat(String(editingProduct.costPrice)) || 0;
                            const newSelling = cost > 0 ? Math.round(cost * (1 + m / 100)) : (editingProduct.sellingPrice || 0);
                            setEditingProduct((prev) =>
                              prev ? { ...prev, profitMargin: m, sellingPrice: newSelling } : prev
                            );
                          }}
                          className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold cursor-pointer transition ${
                            editingProduct.profitMargin === m
                              ? 'bg-sky-600 text-white border-sky-400'
                              : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          {m}%
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 block mb-1">Margin Percentage (%)</label>
                      <input
                        type="number"
                        step="1"
                        placeholder={autoZeroMargin ? '0' : '30'}
                        value={
                          editingProduct.profitMargin === null ||
                          editingProduct.profitMargin === undefined ||
                          (editingProduct.profitMargin as any) === ''
                            ? ''
                            : editingProduct.profitMargin
                        }
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          setProductFormError(null);
                          const val = e.target.value;
                          const marginNum = val === '' ? 0 : parseFloat(val);
                          const cost = parseFloat(String(editingProduct.costPrice)) || 0;
                          const newSelling = cost > 0 ? Math.round(cost * (1 + (isNaN(marginNum) ? 0 : marginNum) / 100)) : (editingProduct.sellingPrice || 0);
                          setEditingProduct((prev) =>
                            prev ? { ...prev, profitMargin: val === '' ? ('' as any) : marginNum, sellingPrice: newSelling } : prev
                          );
                        }}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono text-sm focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 block mb-1">Formula Preview</label>
                      <div className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-300 font-mono text-xs flex items-center justify-between">
                        <span>Cost × (1 + Margin%)</span>
                        <span className="text-emerald-400 font-bold">
                          {formatMoney(parseFloat(String(editingProduct.costPrice)) || 0)} +{' '}
                          {editingProduct.profitMargin !== undefined && editingProduct.profitMargin !== null && (editingProduct.profitMargin as any) !== ''
                            ? editingProduct.profitMargin
                            : autoZeroMargin
                            ? 0
                            : 30}
                          %
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Selling Price */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Selling Price ({symbol})</label>
                  <input
                    type="number"
                    step="1"
                    placeholder="0"
                    value={
                      editingProduct.sellingPrice === null ||
                      editingProduct.sellingPrice === undefined ||
                      editingProduct.sellingPrice === 0 ||
                      (editingProduct.sellingPrice as any) === '0' ||
                      (editingProduct.sellingPrice as any) === ''
                        ? ''
                        : editingProduct.sellingPrice
                    }
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      setProductFormError(null);
                      let val = e.target.value;
                      if (val === '') {
                        setEditingProduct((prev) => (prev ? { ...prev, sellingPrice: '' as any } : prev));
                        return;
                      }
                      val = val.replace(/^0+(?=\d)/, '');
                      const sellingNum = parseFloat(val) || 0;
                      const cost = parseFloat(String(editingProduct.costPrice)) || 0;
                      const existingMargin = parseFloat(String(editingProduct.profitMargin));
                      const fallbackMargin = Number.isFinite(existingMargin) ? existingMargin : (autoZeroMargin ? 0 : 30);
                      const newMargin = cost > 0 ? Math.round(((sellingNum - cost) / cost) * 100) : fallbackMargin;
                      setEditingProduct((prev) => (prev ? { ...prev, sellingPrice: val as any, profitMargin: newMargin } : prev));
                    }}
                    onBlur={(e) => {
                      const val = String(e.target.value).trim();
                      if (val === '' || val === '0') {
                        setEditingProduct((prev) => (prev ? { ...prev, sellingPrice: '' as any } : prev));
                      } else {
                        const parsed = parseFloat(val);
                        const validSelling = isNaN(parsed) || parsed === 0 ? ('' as any) : Math.max(0, parsed);
                        const cost = parseFloat(String(editingProduct.costPrice)) || 0;
                        const existingMargin = parseFloat(String(editingProduct.profitMargin));
                        const fallbackMargin = Number.isFinite(existingMargin) ? existingMargin : (autoZeroMargin ? 0 : 30);
                        const newMargin = cost > 0 && typeof validSelling === 'number' ? Math.round(((validSelling - cost) / cost) * 100) : fallbackMargin;
                        setEditingProduct((prev) =>
                          prev ? { ...prev, sellingPrice: validSelling, profitMargin: newMargin } : prev
                        );
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono font-bold text-sky-400 focus:outline-none focus:border-sky-500"
                  />
                </div>

                {(() => {
                  const previewCost = parseFloat(String(editingProduct.costPrice)) || 0;
                  const previewSell = parseFloat(String(editingProduct.sellingPrice)) || 0;
                  return (
                    <>
                      {previewCost > 0 && previewSell > 0 && previewSell < previewCost && (
                        <div className="sm:col-span-2 bg-rose-950/75 border border-rose-500/60 rounded-xl px-3 py-2.5 text-xs text-rose-200 flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                          <span>
                            {canSellBelowCost
                              ? `Warning: Buying cost (${formatMoney(previewCost)}) is higher than selling price (${formatMoney(previewSell)}). Saving will create a negative profit of -${formatMoney(previewCost - previewSell)} per unit.`
                              : `Blocked by Item Settings: Buying cost (${formatMoney(previewCost)}) is higher than selling price (${formatMoney(previewSell)}). Increase selling price or lower buying cost before saving.`}
                          </span>
                        </div>
                      )}
                      {autoZeroMargin && (
                        <div className="sm:col-span-2 bg-indigo-950/60 border border-indigo-500/40 rounded-xl px-3 py-2 text-[11px] text-indigo-200 flex items-center gap-2">
                          <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                          <span>Auto 0% Margin is ON: Changing Cost Price automatically sets Selling Price equal to Buying Price (0% margin).</span>
                        </div>
                      )}
                    </>
                  );
                })()}

                {/* Stock Quantity */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-slate-300 font-semibold">Stock Quantity</label>
                    {!hasWorkerPermission(currentUser, 'canCountUpdateStockBalance') && (
                      <span className="text-[10px] text-amber-400 font-mono">Count/Update Restricted</span>
                    )}
                  </div>
                  <input
                    type="number"
                    step="1"
                    placeholder="0"
                    disabled={!hasWorkerPermission(currentUser, 'canCountUpdateStockBalance')}
                    value={
                      editingProduct.stockQuantity === null ||
                      editingProduct.stockQuantity === undefined ||
                      editingProduct.stockQuantity === 0 ||
                      (editingProduct.stockQuantity as any) === '0' ||
                      (editingProduct.stockQuantity as any) === ''
                        ? ''
                        : editingProduct.stockQuantity
                    }
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      let val = e.target.value;
                      if (val === '') {
                        setEditingProduct((prev) => (prev ? { ...prev, stockQuantity: '' as any } : prev));
                        return;
                      }
                      val = val.replace(/^0+(?=\d)/, '');
                      setEditingProduct((prev) => (prev ? { ...prev, stockQuantity: val as any } : prev));
                    }}
                    onBlur={(e) => {
                      const val = String(e.target.value).trim();
                      if (val === '' || val === '0') {
                        setEditingProduct((prev) => (prev ? { ...prev, stockQuantity: '' as any } : prev));
                      } else {
                        const parsed = parseInt(val, 10);
                        setEditingProduct((prev) =>
                          prev ? { ...prev, stockQuantity: isNaN(parsed) || parsed === 0 ? ('' as any) : parsed } : prev
                        );
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-800 disabled:opacity-60 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* Low Stock Threshold */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Min Stock Alert Limit</label>
                  <input
                    type="number"
                    step="1"
                    placeholder="0"
                    value={
                      editingProduct.minStockAlert === null ||
                      editingProduct.minStockAlert === undefined ||
                      editingProduct.minStockAlert === 0 ||
                      (editingProduct.minStockAlert as any) === '0' ||
                      (editingProduct.minStockAlert as any) === ''
                        ? ''
                        : editingProduct.minStockAlert
                    }
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      let val = e.target.value;
                      if (val === '') {
                        setEditingProduct((prev) => (prev ? { ...prev, minStockAlert: '' as any } : prev));
                        return;
                      }
                      val = val.replace(/^0+(?=\d)/, '');
                      setEditingProduct((prev) => (prev ? { ...prev, minStockAlert: val as any } : prev));
                    }}
                    onBlur={(e) => {
                      const val = String(e.target.value).trim();
                      if (val === '' || val === '0') {
                        setEditingProduct((prev) => (prev ? { ...prev, minStockAlert: '' as any } : prev));
                      } else {
                        const parsed = parseInt(val, 10);
                        setEditingProduct((prev) =>
                          prev ? { ...prev, minStockAlert: isNaN(parsed) || parsed === 0 ? ('' as any) : Math.max(0, parsed) } : prev
                        );
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* Unit */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-slate-300 font-semibold">Unit of Measure</label>
                    <span className="text-[10px] text-slate-400 font-mono">{businessTypeConfig.itemHints.unitHint}</span>
                  </div>
                  <select
                    value={editingProduct.unit || businessTypeConfig.defaultUnit || 'pcs'}
                    onChange={(e) => setEditingProduct({ ...editingProduct, unit: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                  >
                    <option value="pcs">Pieces (pcs)</option>
                    <option value="bag">Bag (bag)</option>
                    <option value="m">Meters (m)</option>
                    <option value="kg">Kilograms (kg)</option>
                    <option value="liters">Liters (L)</option>
                    <option value="box">Box (box)</option>
                    <option value="pack">Pack (pack)</option>
                    <option value="pair">Pair (pair)</option>
                    <option value="bottle">Bottle (bottle)</option>
                    <option value="roll">Roll (roll)</option>
                    <option value="sheet">Sheet (sheet)</option>
                    <option value="tin">Tin (tin)</option>
                    <option value="service">Service (service)</option>
                    <option value="boxes">Boxes (boxes)</option>
                    <option value="packs">Packs (packs)</option>
                  </select>
                </div>

                {/* Optional Expiry Date for Perishables / Tracked Items (shown only when enabled in Item Settings) */}
                {showExpiryUI && (
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1 gap-2 flex-wrap">
                      <label className="text-slate-300 font-semibold flex items-center gap-1.5 flex-wrap">
                        <Calendar className="w-3.5 h-3.5 text-amber-400" />
                        <span>Expiry Date</span>
                        {businessTypeConfig.suggestExpiryTracking ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-300">
                            Recommended for Pharmacy / Agrovet
                          </span>
                        ) : (
                          <span className="text-slate-500 font-normal">(Optional)</span>
                        )}
                      </label>
                      {editingProduct.expiryDate && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingProduct((prev) => (prev ? { ...prev, expiryDate: '' } : prev))
                          }
                          className="text-[11px] text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          Clear Date
                        </button>
                      )}
                    </div>
                    <input
                      type="date"
                      value={editingProduct.expiryDate || ''}
                      onChange={(e) =>
                        setEditingProduct((prev) =>
                          prev ? { ...prev, expiryDate: e.target.value } : prev
                        )
                      }
                      className={`w-full bg-slate-950 border rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-amber-500 ${
                        businessTypeConfig.suggestExpiryTracking && !editingProduct.expiryDate
                          ? 'border-amber-500/50'
                          : 'border-slate-800'
                      }`}
                    />
                    {businessTypeConfig.suggestExpiryTracking && !editingProduct.expiryDate && (
                      <p className="text-[10px] text-amber-300/90 mt-1">
                        Tip: Enter an expiry date to receive automatic near-expiry and expired batch warnings at checkout and in Inventory.
                      </p>
                    )}
                  </div>
                )}

                {/* KRA eTIMS Tax Classification Selector */}
                <div className="sm:col-span-2 bg-slate-950/80 border border-slate-800 p-3.5 rounded-2xl space-y-2">
                  <label className="block text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <Percent className="w-3.5 h-3.5 text-amber-400" />
                    <span>KRA eTIMS Tax Classification</span>
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: 'Standard VAT (16%)', label: '[ A ] Standard VAT (16%)' },
                      { id: 'Zero-Rated (0%)', label: '[ B ] Zero-Rated (0%)' },
                      { id: 'Exempt', label: '[ C ] Exempt' },
                      { id: 'Turnover Tax / Non-VAT', label: '[ E ] Turnover Tax / Non-VAT' },
                    ].map((taxOpt) => (
                      <button
                        key={taxOpt.id}
                        type="button"
                        onClick={() => setEditingProduct({ ...editingProduct, kraTaxType: taxOpt.id as any })}
                        className={`p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                          (editingProduct.kraTaxType || 'Standard VAT (16%)') === taxOpt.id
                            ? 'bg-amber-950/80 text-amber-200 border-amber-500 font-bold shadow-sm'
                            : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
                        }`}
                      >
                        {taxOpt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Supplier */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-slate-300 font-semibold flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-sky-400" />
                      <span>Supplier *</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomSupplierInput(!isCustomSupplierInput);
                        if (!isCustomSupplierInput) {
                          setCustomSupplierName('');
                        }
                      }}
                      className="text-sky-400 hover:text-sky-300 font-bold text-[11px] flex items-center gap-1 transition bg-sky-950/60 hover:bg-sky-900/80 px-2 py-0.5 rounded-lg border border-sky-800/80 cursor-pointer"
                    >
                      {isCustomSupplierInput ? (
                        <span>← Pick Existing</span>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" /> Add Supplier
                        </>
                      )}
                    </button>
                  </div>

                  {isCustomSupplierInput ? (
                    <div className="space-y-1.5">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          required
                          autoFocus
                          placeholder="Type new supplier name..."
                          value={customSupplierName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCustomSupplierName(val);
                            setEditingProduct((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    supplierName: val,
                                  }
                                : prev
                            );
                          }}
                          className="flex-1 bg-slate-950 border-2 border-sky-500 rounded-xl px-3 py-2 text-slate-100 font-bold text-xs focus:outline-none shadow-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAddSupplierModal(true)}
                          className="bg-slate-800 hover:bg-slate-700 text-sky-400 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border border-slate-700 shrink-0 cursor-pointer"
                          title="Open full supplier details form"
                        >
                          Details...
                        </button>
                      </div>
                      <p className="text-[10px] text-sky-300">
                        ✨ New supplier will be automatically created upon saving this item.
                      </p>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <select
                        value={editingProduct.supplierId || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '__NEW__') {
                            setShowAddSupplierModal(true);
                            return;
                          }
                          const sup = suppliers.find((s) => s.id === val);
                          setEditingProduct({
                            ...editingProduct,
                            supplierId: sup?.id || '',
                            supplierName: sup?.name || 'Direct Supplier',
                          });
                        }}
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                      >
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} {s.contactPerson && s.contactPerson !== 'N/A' ? `(${s.contactPerson})` : ''}
                          </option>
                        ))}
                        <option value="__NEW__" className="font-bold text-sky-400 bg-slate-900">
                          + Add New Supplier...
                        </option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setShowAddSupplierModal(true)}
                        className="bg-slate-800 hover:bg-slate-700 text-sky-400 px-3 py-2 rounded-xl text-xs font-bold border border-slate-700 shrink-0 flex items-center gap-1 cursor-pointer"
                        title="Add new supplier"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Product Image Section with Live Preview, Upload, Camera, AI Studio & Drag-and-Drop */}
                {showImageUI && (
                  <div className="sm:col-span-2 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-slate-200 font-bold text-xs">
                      Product Photo
                    </label>
                    <span className="text-[10px] text-slate-400">
                      Supports JPG, PNG, WEBP, Camera snap, URL or Ctrl+V paste
                    </span>
                  </div>

                  {/* AI Vision Status Notification */}
                  {isAiIdentifying ? (
                    <div className="bg-sky-950/80 border border-sky-800 p-2.5 rounded-xl text-xs text-sky-300 flex items-center gap-2 animate-pulse">
                      <Loader2 className="w-4 h-4 animate-spin text-sky-400 shrink-0" />
                      <span>Gemini AI Vision analyzing photo... Auto-suggesting item name, category & pricing...</span>
                    </div>
                  ) : aiIdentifyError ? (
                    <div className="bg-rose-950/85 border border-rose-500/60 p-2.5 rounded-xl text-xs text-rose-200 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>{aiIdentifyError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAiIdentifyError(null)}
                        className="text-rose-300 hover:text-white p-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : aiIdentifyResult ? (
                    <div className="bg-emerald-950/80 border border-emerald-800 p-2.5 rounded-xl text-xs text-emerald-300 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{aiIdentifyResult}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAiIdentifyResult(null)}
                        className="text-emerald-400 hover:text-white p-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : null}

                  {/* Photo Dropzone & Controls */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragOverPhoto(true);
                    }}
                    onDragLeave={() => setIsDragOverPhoto(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragOverPhoto(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) processImageFile(file);
                    }}
                    className={`border-2 border-dashed rounded-2xl p-3.5 transition-all ${
                      isDragOverPhoto
                        ? 'border-emerald-400 bg-emerald-950/40'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      {/* Image Thumbnail or Upload Trigger */}
                      {isUploadingPhoto ? (
                        <div className="w-20 h-20 rounded-2xl bg-slate-900 flex flex-col items-center justify-center text-sky-400 shrink-0 border border-slate-800">
                          <Loader2 className="w-6 h-6 animate-spin mb-1" />
                          <span className="text-[9px] text-slate-400">Loading...</span>
                        </div>
                      ) : editingProduct.imageUrl ? (
                        <div className="relative group shrink-0">
                          <img
                            src={editingProduct.imageUrl}
                            alt="Product Preview"
                            referrerPolicy="no-referrer"
                            className="w-20 h-20 rounded-2xl object-cover border-2 border-emerald-500/80 shadow-md cursor-pointer hover:opacity-90 transition"
                            onClick={() =>
                              setPreviewImage({
                                url: editingProduct.imageUrl!,
                                title: editingProduct.name || 'Product Photo Preview'
                              })
                            }
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewImage({
                                url: editingProduct.imageUrl!,
                                title: editingProduct.name || 'Product Photo Preview'
                              })
                            }
                            className="absolute bottom-1 right-1 bg-slate-950/80 hover:bg-slate-900 text-white p-1 rounded-lg shadow-sm border border-slate-700 transition"
                            title="View Full Size"
                          >
                            <ZoomIn className="w-3 h-3 text-slate-200" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingProduct({ ...editingProduct, imageUrl: '' })}
                            className="absolute -top-2 -right-2 bg-rose-600 hover:bg-rose-500 text-white p-1 rounded-full shadow-lg transition"
                            title="Remove Photo"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div
                          onClick={() => galleryInputRef.current?.click()}
                          className="w-20 h-20 rounded-2xl bg-slate-900 hover:bg-slate-850 border border-dashed border-slate-700 hover:border-emerald-500 flex flex-col items-center justify-center text-slate-400 hover:text-emerald-400 shrink-0 cursor-pointer transition group"
                          title="Click to select image file"
                        >
                          <Upload className="w-6 h-6 mb-1 text-slate-500 group-hover:text-emerald-400 group-hover:-translate-y-0.5 transition" />
                          <span className="text-[10px] font-bold">Add Photo</span>
                        </div>
                      )}

                      {/* Action Buttons & URL Input */}
                      <div className="flex-1 w-full space-y-2.5">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              startLiveCamera('environment');
                            }}
                            className="bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-700/80 text-emerald-300 font-extrabold px-2.5 py-2 rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-sm cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            Live Camera
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              galleryInputRef.current?.click();
                            }}
                            className="bg-sky-950/90 hover:bg-sky-900 border border-sky-700/80 text-sky-300 font-extrabold px-2.5 py-2 rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-sm cursor-pointer"
                            title="Choose photo from mobile phone gallery or browse computer files"
                          >
                            <Smartphone className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            Phone Gallery
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setShowImageStudioModal(true);
                            }}
                            className="bg-purple-950/90 hover:bg-purple-900 border border-purple-700/80 text-purple-300 font-extrabold px-2.5 py-2 rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-sm cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                            AI Studio
                          </button>

                          {editingProduct.imageUrl ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleClearPhotoAndMemory();
                              }}
                              title="Clear photo"
                              className="bg-rose-950/80 hover:bg-rose-900 border border-rose-800/80 text-rose-300 font-bold px-2.5 py-2 rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-sm cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                              Remove
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                galleryInputRef.current?.click();
                              }}
                              className="bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-semibold px-2.5 py-2 rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-sm cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              Browse
                            </button>
                          )}
                        </div>

                        {/* Image URL Input & AI Vision Auto-fill Trigger */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span>Image URL or drop / paste photo here:</span>
                            {editingProduct.imageUrl && !isAiIdentifying && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  runModalAiScanFromDataUrl(
                                    editingProduct.imageUrl!,
                                    editingProduct.imageUrl!,
                                    editingProduct.name || 'product-photo'
                                  );
                                }}
                                className="text-[10px] text-emerald-400 hover:text-emerald-300 font-extrabold flex items-center gap-1 bg-emerald-950 border border-emerald-800 px-2.5 py-0.5 rounded-lg transition hover:bg-emerald-900 cursor-pointer"
                              >
                                <Wand2 className="w-3 h-3" /> Auto-Fill Details with AI
                              </button>
                            )}
                          </div>
                          <div className="relative">
                            <input
                              type="text"
                              placeholder="https://images.unsplash.com/photo-..."
                              value={editingProduct.imageUrl || ''}
                              onChange={(e) =>
                                setEditingProduct((prev) => (prev ? { ...prev, imageUrl: e.target.value } : prev))
                              }
                              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 text-xs focus:outline-none focus:border-sky-500 font-mono"
                            />
                            {editingProduct.imageUrl && (
                              <button
                                type="button"
                                onClick={() => setEditingProduct({ ...editingProduct, imageUrl: '' })}
                                className="absolute right-2 top-2 text-slate-400 hover:text-white"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          {(() => {
                            if (!editingProduct.imageUrl) return null;
                            const conflict = findConflictingProductWithImage(
                              editingProduct.imageUrl,
                              editingProduct.id,
                              products
                            );
                            if (!conflict) return null;
                            return (
                              <div className="flex items-center gap-1.5 text-[11px] text-amber-400 bg-amber-950/40 border border-amber-800/60 px-2.5 py-1.5 rounded-lg mt-1">
                                <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                                <span>
                                  Repeated photo: Already used by <strong className="text-white font-medium">"{conflict.name}"</strong>
                                </span>
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                )}

                {/* Description */}
                <div className="sm:col-span-2">
                  <label className="block text-slate-300 font-semibold mb-1">Item Description</label>
                  <textarea
                    rows={2}
                    placeholder="Brief description of specifications or usage instructions..."
                    value={editingProduct.description || ''}
                    onChange={(e) =>
                      setEditingProduct((prev) => (prev ? { ...prev, description: e.target.value } : prev))
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* Bulk Barcode Image Generator & PDF Label Download Integration */}
                {showBarcodeUI && (
                <div className="sm:col-span-2 bg-slate-950/90 border border-sky-900/60 rounded-2xl p-4 space-y-3 shadow-lg">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="p-2 bg-sky-950/80 text-sky-400 rounded-xl border border-sky-800/80">
                        <QrCode className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-200 text-xs">Barcode & PDF Label Generator</h4>
                        <p className="text-[11px] text-slate-400">Instantly generate barcodes and download printable PDF sheets for this product or newly added stock</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isExportBusy}
                        aria-busy={isActionActive('label-pdf')}
                        onClick={() => {
                          void runLockedAction('label-pdf', () => {
                            const code = editingProduct.sku || editingProduct.barcode || generateAutoBarcode();
                            if (!editingProduct.sku && !editingProduct.barcode) {
                              setEditingProduct(prev => prev ? { ...prev, sku: code, barcode: code } : prev);
                            }
                            printBatchBarcodes(
                              [{ name: editingProduct.name || 'New Product', price: editingProduct.sellingPrice || 0, barcode: code, count: 1 }],
                              `${editingProduct.name || 'Product'} Barcode Label`,
                              true,
                              safeGetJSON<string>('retail_pos_print_format_id', 'a4_40')
                            );
                          });
                        }}
                        className="bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition shadow-sm cursor-pointer disabled:cursor-not-allowed"
                        title="Download printable PDF label for this item"
                      >
                        {isActionActive('label-pdf') ? (
                          <DownProgressLabel text="PDF..." />
                        ) : (
                          <>
                            <Download className="w-3.5 h-3.5" /> Download PDF Label
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={isExportBusy}
                        aria-busy={isActionActive('bulk-label-pdf')}
                        onClick={() => {
                          void runLockedAction('bulk-label-pdf', () => {
                            const batchData = products.slice(0, 20).map(p => ({
                              name: p.name,
                              price: p.sellingPrice,
                              barcode: p.sku || p.barcode,
                              count: 1
                            }));
                            printBatchBarcodes(
                              batchData,
                              `Inventory Bulk Barcode Labels (${products.length} Items)`,
                              true,
                              safeGetJSON<string>('retail_pos_print_format_id', 'a4_40')
                            );
                          });
                        }}
                        className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 border border-slate-700 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition shadow-sm cursor-pointer disabled:cursor-not-allowed"
                        title="Download bulk PDF sheets for all recent inventory products"
                      >
                        {isActionActive('bulk-label-pdf') ? (
                          <DownProgressLabel text="PDF..." />
                        ) : (
                          <>
                            <Layers className="w-3.5 h-3.5 text-sky-400" /> Bulk PDF Sheet
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 bg-slate-900/80 px-3 py-2 rounded-xl border border-slate-800 font-mono">
                    <span>SKU / Barcode: <strong className="text-sky-300">{editingProduct.sku || editingProduct.barcode || 'Will auto-generate on save'}</strong></span>
                    <span>Retail Price: <strong className="text-emerald-400">{formatMoney(editingProduct.sellingPrice || 0)}</strong></span>
                  </div>
                </div>
                )}
              </div>
            </div>

              <div className="p-4 border-t border-slate-800 bg-slate-950/50 flex justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setEditingProduct(null);
                  }}
                  className="bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-slate-200 font-bold px-5 py-2.5 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-sky-600 hover:bg-sky-500 text-white font-bold px-6 py-2.5 rounded-xl transition shadow-lg shadow-sky-600/20 cursor-pointer"
                >
                  Save Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* MODAL: SPREADSHEET / BULK 300+ ITEMS IMPORTER */}
      <SpreadsheetImportModal
        isOpen={showSheetImportModal}
        onClose={() => setShowSheetImportModal(false)}
        suppliers={suppliers}
        categories={categories}
        onImportProducts={(newProds, replace) => {
          if (onBatchImportProducts) {
            onBatchImportProducts(newProds, replace);
          } else {
            newProds.forEach((p) => onSaveProduct(p));
          }
        }}
      />

      {/* MODAL: AI PRODUCT IMAGE STUDIO */}
      {showImageUI && (
        <ImageGeneratorModal
          isOpen={showImageStudioModal}
          onClose={() => setShowImageStudioModal(false)}
          product={editingProduct as Product}
          allProducts={products}
          onApplyImage={(_, imgUrl) => {
            if (editingProduct) {
              setEditingProduct({ ...editingProduct, imageUrl: imgUrl });
            }
          }}
          onBulkApplyImages={(imageMap) => {
            products.forEach((p) => {
              if (imageMap[p.id]) {
                onSaveProduct({ ...p, imageUrl: imageMap[p.id] });
              }
            });
          }}
        />
      )}

      {/* MODAL: ADD NEW SUPPLIER ON THE FLY */}
      {showAddSupplierModal && (
        <div
          className="fixed inset-0 z-[3000] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowAddSupplierModal(false);
            }
          }}
        >
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden text-slate-100 p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center border border-sky-500/30">
                  <Plus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-100">Add New Supplier</h3>
                  <p className="text-[10px] text-slate-400">Register new wholesale vendor on the fly</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddSupplierModal(false)}
                className="p-1.5 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewSupplier} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Supplier / Vendor Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kenya Wholesale Distributors Ltd"
                  value={newSupName}
                  onChange={(e) => setNewSupName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Contact Representative</label>
                  <input
                    type="text"
                    placeholder="e.g. John Kamau"
                    value={newSupContact}
                    onChange={(e) => setNewSupContact(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Phone Number</label>
                  <input
                    type="text"
                    placeholder="e.g. +254 712 345 678"
                    value={newSupPhone}
                    onChange={(e) => setNewSupPhone(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Email Address</label>
                <input
                  type="email"
                  placeholder="e.g. sales@wholesaler.com"
                  value={newSupEmail}
                  onChange={(e) => setNewSupEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Physical Address / City</label>
                <input
                  type="text"
                  placeholder="e.g. Industrial Area, Nairobi"
                  value={newSupAddress}
                  onChange={(e) => setNewSupAddress(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSupplierModal(false)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold py-2 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-sky-600 hover:bg-sky-500 text-white font-bold py-2 rounded-xl transition shadow-lg shadow-sky-600/20"
                >
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: LIVE WEBCAM SCANNER (Zero-Heap Memory Mode) */}
      {showLiveCameraModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col relative z-[10000]" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="p-4 border-b border-slate-800/80 flex items-center justify-between bg-slate-950/50">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                  <Camera className="w-4 h-4 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    Live WebCam AI Vision
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Instant scan frame — zero device RAM pressure
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={stopLiveCamera}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Video Viewport Container */}
            <div className="relative bg-black flex items-center justify-center aspect-video sm:aspect-[4/3] w-full overflow-hidden">
              {cameraStreamError ? (
                <div className="p-6 text-center text-rose-300 space-y-3.5 max-w-md mx-auto">
                  <VideoOff className="w-12 h-12 text-rose-400 mx-auto opacity-90 animate-pulse" />
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-white">Camera Access Notice</h4>
                    <p className="text-xs text-slate-300 leading-relaxed">{cameraStreamError}</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        startLiveCamera(cameraFacingMode);
                      }}
                      className="bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-extrabold text-xs px-3.5 py-2 rounded-xl transition shadow flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retry Camera
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        stopLiveCamera();
                        galleryInputRef.current?.click();
                      }}
                      className="bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs px-3.5 py-2 rounded-xl transition shadow flex items-center gap-1.5 cursor-pointer"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      Phone Gallery
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        stopLiveCamera();
                        cameraInputRef.current?.click();
                      }}
                      className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs px-3 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Native Camera File
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  {/* Camera Aiming Reticle Overlay */}
                  <div className="absolute inset-0 pointer-events-none border-2 border-emerald-500/40 rounded-2xl m-6 flex items-center justify-center">
                    <div className="w-full max-w-[200px] aspect-square border-2 border-dashed border-emerald-400/70 rounded-xl flex items-center justify-center">
                      <Sparkles className="w-6 h-6 text-emerald-400/60 animate-ping" />
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Controls */}
            <div className="p-4 bg-slate-950/80 border-t border-slate-800/80 flex items-center justify-between gap-2 sm:gap-3">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  toggleCameraFacing();
                }}
                title="Switch rear/front camera"
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 p-3 rounded-2xl transition flex items-center gap-1.5 text-xs font-bold cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 text-sky-400" />
                <span className="hidden sm:inline">Flip Camera</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  captureLiveCameraSnap();
                }}
                disabled={!!cameraStreamError}
                className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold py-3.5 px-3 rounded-2xl transition flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/30 text-xs sm:text-sm cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-emerald-200 animate-bounce" />
                Snap & AI Auto-Scan Product
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  stopLiveCamera();
                }}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 p-3 rounded-2xl transition text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: AUTO DELETE REPEATED ITEMS & MANUAL MERGE */}
      {showDeduplicateModal && (
        <div
          className="fixed inset-0 z-[1050] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => !isDedupeBusy && setShowDeduplicateModal(false)}
        >
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30 shrink-0">
                  <GitMerge className="w-5 h-5 text-amber-400" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-white truncate">
                    Delete Duplicate Items &amp; Merge Stock
                  </h3>
                  <p className="text-xs text-slate-400 truncate">
                    Removes duplicate items permanently across local storage &amp; Cloud Firestore
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDedupeBusy}
                onClick={() => setShowDeduplicateModal(false)}
                className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mode Tabs */}
            <div className="px-4 sm:px-5 pt-3 pb-2 bg-slate-950/40 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex bg-slate-950 border border-slate-800 rounded-xl p-1 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setDedupeModalTab('auto');
                    setDedupeError(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    dedupeModalTab === 'auto'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Auto-Detected ({duplicateGroups.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDedupeModalTab('manual');
                    setDedupeError(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    dedupeModalTab === 'manual'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <GitMerge className="w-3.5 h-3.5" />
                  <span>Manual Merge ({manualMergeIds.length})</span>
                </button>
              </div>

              {dedupeModalTab === 'auto' && (
                <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={matchDuplicatesAcrossCategories}
                    onChange={(e) => setMatchDuplicatesAcrossCategories(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-950 text-amber-500 focus:ring-amber-500"
                  />
                  <span>Match same name across categories</span>
                </label>
              )}
            </div>

            {/* Error Notice */}
            {dedupeError && (
              <div className="mx-5 mt-3 bg-rose-950/70 border border-rose-700/80 text-rose-200 px-3.5 py-2.5 rounded-xl text-xs flex items-center justify-between gap-2">
                <span>{dedupeError}</span>
                <button
                  type="button"
                  onClick={() => setDedupeError(null)}
                  className="text-rose-300 hover:text-white shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Modal Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
              {dedupeModalTab === 'auto' ? (
                duplicateGroups.length === 0 ? (
                  <div className="py-8 text-center space-y-3">
                    <div className="w-14 h-14 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto border border-emerald-500/30">
                      <Sparkles className="w-7 h-7" />
                    </div>
                    <h4 className="text-base font-bold text-white">No Exact Auto-Detected Duplicates</h4>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      No exact barcode, SKU, or identical name matches found. If you have items with slightly different names or barcodes that you still want to merge or delete, use <strong className="text-sky-300">Manual Merge</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={() => setDedupeModalTab('manual')}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs transition cursor-pointer"
                    >
                      <GitMerge className="w-4 h-4" />
                      <span>Switch to Manual Merge / Delete</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="bg-amber-950/40 border border-amber-800/60 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-200">
                      <div>
                        <span className="font-extrabold text-amber-300 text-sm block">Deduplication Summary</span>
                        <span>
                          Found <strong className="text-white">{duplicateGroups.length} duplicate groups</strong> containing{' '}
                          <strong className="text-amber-300">{totalDuplicateItemsToDelete} repeated entries</strong>.
                        </span>
                      </div>
                      <div className="text-right bg-amber-900/60 border border-amber-700/80 px-3 py-1.5 rounded-xl font-mono text-xs shrink-0">
                        <div className="text-amber-300 font-bold">+{totalStockToMerge} Units</div>
                        <div className="text-[10px] text-amber-400/80">Stock to Merge</div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h5 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                        Detected Duplicate Clusters ({duplicateGroups.length})
                      </h5>

                      <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                        {duplicateGroups.map((group) => {
                          const resolved = resolveClusterMembers(group);
                          const primaryStock = getStockNum(resolved.primaryItem);
                          return (
                            <div key={group.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-800/80 pb-2">
                                <span className="font-bold text-white flex items-center gap-2 flex-wrap">
                                  <span>{resolved.primaryItem.name}</span>
                                  <span className="text-[10px] font-mono bg-slate-800 px-2 py-0.5 rounded text-sky-300">
                                    {group.matchReason}
                                  </span>
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className="text-emerald-400 font-extrabold font-mono text-[11px]">
                                    Combined: {primaryStock + resolved.totalStockToMerge} {resolved.primaryItem.unit || 'pcs'}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isDedupeBusy}
                                    onClick={() => handleMergeSingleCluster(group)}
                                    className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/40 font-bold text-[10px] transition cursor-pointer"
                                    title="Merge and delete duplicates for this item only"
                                  >
                                    Merge Cluster
                                  </button>
                                </div>
                              </div>

                              {/* Primary Item Kept */}
                              <div className="flex items-center justify-between gap-2 bg-emerald-950/30 border border-emerald-800/40 rounded-xl p-2.5 text-xs text-emerald-200">
                                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                  <span className="bg-emerald-500/20 text-emerald-400 font-extrabold text-[10px] px-2 py-0.5 rounded shrink-0">
                                    KEEP (Primary)
                                  </span>
                                  <span className="font-semibold truncate">{resolved.primaryItem.name}</span>
                                  <span className="text-[10px] text-slate-400 font-mono">
                                    ({resolved.primaryItem.sku}) • {formatMoney(resolved.primaryItem.sellingPrice)}
                                  </span>
                                </div>
                                <span className="font-bold font-mono text-emerald-400 shrink-0">
                                  Stock: {primaryStock}
                                </span>
                              </div>

                              {/* Duplicate Items */}
                              <div className="space-y-1.5 pl-3 border-l-2 border-amber-500/40">
                                {resolved.duplicateItems.map((dup) => {
                                  const dupStock = getStockNum(dup);
                                  return (
                                    <div key={dup.id} className="flex flex-wrap items-center justify-between gap-2 bg-rose-950/20 border border-rose-900/40 rounded-xl p-2 text-xs text-rose-300">
                                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                        <span className="bg-rose-500/20 text-rose-400 font-bold text-[10px] px-2 py-0.5 rounded shrink-0">
                                          DELETE &amp; MERGE
                                        </span>
                                        <span className="truncate">{dup.name}</span>
                                        <span className="text-[10px] text-slate-400 font-mono">
                                          ({dup.sku}) • {formatMoney(dup.sellingPrice)}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <span className="font-bold font-mono text-amber-400 text-[11px]">
                                          +{dupStock} stock
                                        </span>
                                        <button
                                          type="button"
                                          disabled={isDedupeBusy}
                                          onClick={() =>
                                            setCustomPrimaryByGroup((prev) => ({
                                              ...prev,
                                              [group.id]: dup.id,
                                            }))
                                          }
                                          className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-semibold cursor-pointer transition"
                                          title="Keep this item as Primary instead"
                                        >
                                          Keep Instead
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isDedupeBusy}
                                          onClick={() => handleDeleteSingleDuplicateOnly(dup)}
                                          className="p-1 rounded bg-rose-950/80 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-800/60 cursor-pointer transition"
                                          title="Delete this duplicate entry without adding its stock"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )
              ) : (
                /* Manual Merge & Delete Tab */
                (() => {
                  const q = manualMergeSearch.trim().toLowerCase();
                  const selectedManualItems = products.filter((p) => manualMergeIds.includes(p.id));
                  const filteredManualPool = products
                    .filter((p) => {
                      if (!q) return true;
                      return (
                        (p.name || '').toLowerCase().includes(q) ||
                        (p.sku || '').toLowerCase().includes(q) ||
                        (p.barcode || '').toLowerCase().includes(q) ||
                        (p.category || '').toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 60);
                  const activePrimary =
                    selectedManualItems.find((p) => p.id === manualPrimaryId) || selectedManualItems[0] || null;
                  const mergedPreview =
                    activePrimary && selectedManualItems.length >= 2
                      ? mergeProductGroup(
                          activePrimary,
                          selectedManualItems.filter((p) => p.id !== activePrimary.id),
                          { combineStock: manualMergeCombineStock }
                        )
                      : null;

                  return (
                    <div className="space-y-3.5 text-xs">
                      <div className="bg-sky-950/35 border border-sky-800/50 rounded-2xl p-3.5 text-sky-100 space-y-1">
                        <div className="font-bold text-sky-300">Merge Any 2+ Items Into One</div>
                        <p className="text-[11px] text-slate-300">
                          Pick 2 or more items below, choose which item to <strong className="text-emerald-300">KEEP as Primary</strong>, and permanently delete the duplicate copies.
                        </p>
                      </div>

                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={manualMergeSearch}
                          onChange={(e) => setManualMergeSearch(e.target.value)}
                          placeholder="Search items by name, SKU, barcode, or category..."
                          className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
                        />
                      </div>

                      {/* Selected Items to Merge + Primary Picker */}
                      {selectedManualItems.length > 0 && (
                        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-200">
                              Selected Items ({selectedManualItems.length}) — Choose Primary to Keep:
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setManualMergeIds([]);
                                setManualPrimaryId('');
                              }}
                              className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                            >
                              Clear Selection
                            </button>
                          </div>

                          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                            {selectedManualItems.map((item) => {
                              const isPrimary = activePrimary?.id === item.id;
                              return (
                                <div
                                  key={item.id}
                                  className={`flex items-center justify-between gap-2 p-2 rounded-xl border ${
                                    isPrimary
                                      ? 'bg-emerald-950/35 border-emerald-700/60 text-emerald-100'
                                      : 'bg-rose-950/20 border-rose-900/40 text-rose-200'
                                  }`}
                                >
                                  <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                                    <input
                                      type="radio"
                                      name="manual-merge-primary"
                                      checked={isPrimary}
                                      onChange={() => setManualPrimaryId(item.id)}
                                      className="text-emerald-500 focus:ring-emerald-500 shrink-0"
                                    />
                                    <span className="truncate font-semibold">{item.name}</span>
                                    <span className="text-[10px] text-slate-400 font-mono shrink-0">
                                      {item.sku} • Stock: {getStockNum(item)} • {formatMoney(item.sellingPrice)}
                                    </span>
                                  </label>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span
                                      className={`text-[10px] font-black px-2 py-0.5 rounded ${
                                        isPrimary
                                          ? 'bg-emerald-500/20 text-emerald-300'
                                          : 'bg-rose-500/20 text-rose-300'
                                      }`}
                                    >
                                      {isPrimary ? 'KEEP' : 'DELETE'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setManualMergeIds((prev) => prev.filter((id) => id !== item.id))
                                      }
                                      className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                                      title="Remove from selection"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <label className="flex items-center gap-2 pt-1 text-[11px] text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={manualMergeCombineStock}
                              onChange={(e) => setManualMergeCombineStock(e.target.checked)}
                              className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-900 text-sky-500"
                            />
                            <span>Combine stock quantities into Primary item</span>
                          </label>

                          {mergedPreview && (
                            <div className="bg-emerald-950/30 border border-emerald-800/50 rounded-xl px-3 py-2 text-[11px] text-emerald-200 flex items-center justify-between gap-2">
                              <span>
                                Final kept item: <strong className="text-white">{mergedPreview.mergedProduct.name}</strong>
                              </span>
                              <span className="font-mono font-bold text-emerald-300">
                                Final Stock: {mergedPreview.mergedProduct.stockQuantity} {mergedPreview.mergedProduct.unit || 'pcs'}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Searchable Catalog Pool */}
                      <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1 border border-slate-800 rounded-2xl p-2 bg-slate-950/60">
                        {filteredManualPool.length === 0 ? (
                          <div className="py-6 text-center text-slate-500">No items matching "{manualMergeSearch}".</div>
                        ) : (
                          filteredManualPool.map((item) => {
                            const checked = manualMergeIds.includes(item.id);
                            return (
                              <label
                                key={item.id}
                                className={`flex items-center justify-between gap-2 p-2 rounded-xl cursor-pointer transition ${
                                  checked ? 'bg-sky-950/40 border border-sky-700/60' : 'hover:bg-slate-800/60 border border-transparent'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      setManualMergeIds((prev) => {
                                        if (prev.includes(item.id)) {
                                          const next = prev.filter((id) => id !== item.id);
                                          if (manualPrimaryId === item.id) {
                                            setManualPrimaryId(next[0] || '');
                                          }
                                          return next;
                                        }
                                        const next = [...prev, item.id];
                                        if (!manualPrimaryId) setManualPrimaryId(item.id);
                                        return next;
                                      });
                                    }}
                                    className="w-4 h-4 rounded border-slate-600 bg-slate-900 text-sky-500 shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="font-semibold text-slate-100 truncate">{item.name}</div>
                                    <div className="text-[10px] text-slate-400 font-mono truncate">
                                      {item.category} • SKU: {item.sku} • Barcode: {item.barcode}
                                    </div>
                                  </div>
                                </div>
                                <div className="text-right font-mono text-[11px] shrink-0">
                                  <div className="text-sky-300 font-bold">{formatMoney(item.sellingPrice)}</div>
                                  <div className="text-slate-400">Qty: {getStockNum(item)}</div>
                                </div>
                              </label>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })()
              )}
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                disabled={isDedupeBusy}
                onClick={() => setShowDeduplicateModal(false)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold px-4 py-2.5 rounded-xl text-xs transition cursor-pointer"
              >
                Close
              </button>

              {dedupeModalTab === 'auto' && duplicateGroups.length > 0 && (
                <button
                  type="button"
                  disabled={isDedupeBusy}
                  onClick={handleConfirmDeduplicate}
                  className="bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-extrabold px-5 py-2.5 rounded-xl text-xs transition shadow-lg shadow-amber-500/20 flex items-center gap-2 cursor-pointer"
                >
                  {isDedupeBusy ? <Loader2 className="w-4 h-4 animate-spin text-slate-950" /> : <Sparkles className="w-4 h-4 text-slate-950" />}
                  <span>
                    {isDedupeBusy
                      ? 'Deleting & Merging...'
                      : `Confirm & Auto-Delete Repeated Items (${totalDuplicateItemsToDelete})`}
                  </span>
                </button>
              )}

              {dedupeModalTab === 'manual' && manualMergeIds.length >= 2 && (
                <button
                  type="button"
                  disabled={isDedupeBusy}
                  onClick={handleConfirmManualMerge}
                  className="bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-extrabold px-5 py-2.5 rounded-xl text-xs transition shadow-lg shadow-sky-500/20 flex items-center gap-2 cursor-pointer"
                >
                  {isDedupeBusy ? <Loader2 className="w-4 h-4 animate-spin text-slate-950" /> : <GitMerge className="w-4 h-4 text-slate-950" />}
                  <span>
                    {isDedupeBusy
                      ? 'Merging & Deleting...'
                      : `Merge & Delete ${manualMergeIds.length - 1} Duplicate${manualMergeIds.length - 1 === 1 ? '' : 's'}`}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DEDICATED AI ITEM SCANNER & PHOTO UPLOAD */}
      {showAiScanModal && (
        <div className="fixed inset-0 z-[1050] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[92vh]" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-emerald-500/20 text-emerald-400 rounded-xl flex items-center justify-center border border-emerald-500/30">
                  <Sparkles className="w-5 h-5 text-emerald-400 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    AI Product Vision Scanner
                  </h3>
                  <p className="text-xs text-slate-400">
                    Pick photos from mobile gallery or snap with camera to auto-add items into stock
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAiScanModal(false);
                  setIsAiIdentifying(false);
                  setIsBatchScanning(false);
                  setAiIdentifyError(null);
                }}
                className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 overflow-y-auto">
              {/* Batch Processing Progress Bar */}
              {isBatchScanning ? (
                <div className="bg-sky-950/90 border border-sky-700/80 p-4 rounded-2xl space-y-2.5 shadow-lg animate-in fade-in">
                  <div className="flex items-center justify-between text-xs font-bold text-sky-200">
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                      <span>Extracting photo {batchProgress.current} of {batchProgress.total}...</span>
                    </span>
                    <span className="font-mono text-emerald-400">
                      {Math.round((batchProgress.current / (batchProgress.total || 1)) * 100)}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden border border-sky-800/80">
                    <div
                      className="bg-gradient-to-r from-emerald-500 to-sky-400 h-full transition-all duration-300 rounded-full"
                      style={{
                        width: `${Math.max(5, Math.round((batchProgress.current / (batchProgress.total || 1)) * 100))}%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-sky-300/80 italic truncate">
                    Processing: {batchProgress.currentName || 'Product photo'} - AI extracting details & adding to catalog...
                  </p>
                </div>
              ) : isAiIdentifying ? (
                <div className="bg-sky-950/90 border border-sky-700/80 p-3.5 rounded-2xl text-xs text-sky-200 flex items-center gap-3 animate-pulse shadow-md">
                  <Loader2 className="w-5 h-5 animate-spin text-sky-400 shrink-0" />
                  <div>
                    <p className="font-bold text-sky-100">Gemini AI Vision Analyzing Product...</p>
                    <p className="text-[11px] text-sky-300/90">Identifying brand, model, category, wholesale cost & retail price in Kenya.</p>
                  </div>
                </div>
              ) : isUploadingPhoto ? (
                <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-2xl text-xs text-slate-300 flex items-center gap-3">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-400 shrink-0" />
                  <span>Processing image file from device...</span>
                </div>
              ) : null}

              {aiIdentifyError && (
                <div className="bg-rose-950/85 border border-rose-500/60 p-3.5 rounded-2xl text-xs text-rose-200 flex items-start justify-between gap-2.5 shadow-md">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div className="space-y-1.5 min-w-0">
                      <p className="font-bold text-rose-100">AI Photo Scan Notice</p>
                      <p className="text-[11px] text-rose-200/90 leading-relaxed">{aiIdentifyError}</p>
                      {lastFailedScanRef.current && (
                        <button
                          type="button"
                          onClick={handleRetryFailedAiScan}
                          disabled={aiCooldownSeconds > 0 || isAiIdentifying}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-100 font-bold text-[11px] disabled:opacity-50 transition cursor-pointer"
                        >
                          {aiCooldownSeconds > 0 ? `Retry in ${aiCooldownSeconds}s` : 'Retry'}
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAiIdentifyError(null)}
                    className="text-rose-300 hover:text-white p-0.5 shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Target Supplier Selection & Add New Supplier for AI Scanned Items */}
              <div className="bg-slate-950/80 border border-slate-800 p-3.5 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-sky-400" />
                    <span>Assigned Supplier for Scanned Items</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAddSupplierModal(true)}
                    className="text-sky-400 hover:text-sky-300 font-bold text-[11px] flex items-center gap-1 transition bg-sky-950/80 hover:bg-sky-900 px-2.5 py-1 rounded-lg border border-sky-800/80 cursor-pointer shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add New Supplier
                  </button>
                </div>

                <div className="flex gap-2 items-center">
                  <select
                    value={selectedScanSupplierId || (suppliers[0]?.id || '')}
                    onChange={(e) => {
                      if (e.target.value === '__NEW__') {
                        setShowAddSupplierModal(true);
                        return;
                      }
                      setSelectedScanSupplierId(e.target.value);
                    }}
                    className="flex-1 bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-500 font-medium"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.contactPerson && s.contactPerson !== 'N/A' ? `(${s.contactPerson})` : ''}
                      </option>
                    ))}
                    <option value="__NEW__" className="font-bold text-sky-400 bg-slate-800">
                      + Add New Supplier...
                    </option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowAddSupplierModal(true)}
                    className="p-2 bg-slate-800 hover:bg-slate-700 text-sky-400 border border-slate-700 rounded-xl transition cursor-pointer"
                    title="Add new supplier on the fly"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 flex items-center justify-between">
                  <span>Items captured from Camera or Gallery will automatically be linked to this supplier.</span>
                  {selectedScanSupplierId && (
                    <span className="text-emerald-400 font-semibold truncate ml-1">
                      Active: {suppliers.find((s) => s.id === selectedScanSupplierId)?.name || 'Direct Wholesale'}
                    </span>
                  )}
                </p>
              </div>

              {/* Live Identified Item Review & Instant Edit Card */}
              {scannedReviewItem && (
                <div className="bg-gradient-to-br from-emerald-950/95 via-slate-900 to-teal-950/90 border-2 border-emerald-500/80 p-4 rounded-2xl space-y-3 shadow-2xl animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-400 animate-pulse" />
                      <h4 className="text-xs font-black text-emerald-300 uppercase tracking-wider">
                        ✨ Product Identified — Review & Confirm Details
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setScannedReviewItem(null)}
                      className="text-slate-400 hover:text-white text-xs px-2 py-0.5 rounded-lg hover:bg-slate-800 transition cursor-pointer"
                    >
                      Hide Card
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3.5 items-start">
                    {scannedReviewItem.imageUrl && (
                      <div className="relative group shrink-0 self-center sm:self-start">
                        <img
                          src={scannedReviewItem.imageUrl}
                          alt={scannedReviewItem.name}
                          className="w-24 h-24 rounded-xl object-cover border-2 border-emerald-500/70 shadow-md"
                        />
                        <button
                          type="button"
                          onClick={() => setPreviewImage({ url: scannedReviewItem.imageUrl!, title: scannedReviewItem.name })}
                          className="absolute bottom-1 right-1 bg-slate-950/80 hover:bg-slate-900 text-white p-1 rounded-md shadow-sm border border-slate-700"
                          title="Enlarge"
                        >
                          <ZoomIn className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                    <div className="flex-1 space-y-2.5 w-full min-w-0">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-black text-white flex items-center gap-1.5">
                            <span>Item Name</span>
                            <span className="text-[10px] text-emerald-400 font-normal">(AI / Context detected)</span>
                          </label>
                          <span className="text-[10px] text-sky-400 font-mono">
                            {scannedReviewItem.sku || 'Auto SKU'}
                          </span>
                        </div>
                        <input
                          type="text"
                          required
                          value={scannedReviewItem.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScannedReviewItem((prev) => (prev ? { ...prev, name: val } : prev));
                            setDraftItems((prev) => prev.map((d) => (d.id === scannedReviewItem.id ? { ...d, name: val } : d)));
                          }}
                          placeholder="Type or refine product name..."
                          className="w-full bg-slate-950 border-2 border-emerald-500 focus:border-emerald-400 rounded-xl px-3 py-2 text-xs text-white font-bold focus:outline-none shadow-sm"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">
                            Category
                          </label>
                          <select
                            value={scannedReviewItem.category}
                            onChange={(e) => {
                              const val = e.target.value;
                              setScannedReviewItem((prev) => (prev ? { ...prev, category: val } : prev));
                              setDraftItems((prev) => prev.map((d) => (d.id === scannedReviewItem.id ? { ...d, category: val } : d)));
                            }}
                            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-[11px] text-slate-200 font-medium"
                          >
                            {consolidatedCategories.map((c) => (
                              <option key={c.id || c.name} value={c.name}>{c.name}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">
                            Selling Price ({symbol})
                          </label>
                          <input
                            type="number"
                            value={scannedReviewItem.sellingPrice || ''}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              setScannedReviewItem((prev) => (prev ? { ...prev, sellingPrice: val } : prev));
                              setDraftItems((prev) => prev.map((d) => (d.id === scannedReviewItem.id ? { ...d, sellingPrice: val } : d)));
                            }}
                            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-[11px] text-emerald-400 font-bold font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">
                            Cost Price ({symbol})
                          </label>
                          <input
                            type="number"
                            value={scannedReviewItem.costPrice || ''}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              setScannedReviewItem((prev) => (prev ? { ...prev, costPrice: val } : prev));
                              setDraftItems((prev) => prev.map((d) => (d.id === scannedReviewItem.id ? { ...d, costPrice: val } : d)));
                            }}
                            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-[11px] text-slate-300 font-mono"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">
                          Description / Specifications
                        </label>
                        <input
                          type="text"
                          value={scannedReviewItem.description || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScannedReviewItem((prev) => (prev ? { ...prev, description: val } : prev));
                            setDraftItems((prev) => prev.map((d) => (d.id === scannedReviewItem.id ? { ...d, description: val } : d)));
                          }}
                          placeholder="Features, material, color, size specifications..."
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-300"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setAutoAddSuccessToast(`✓ Verified & staged in drafts: "${scannedReviewItem.name}"`);
                            setTimeout(() => setAutoAddSuccessToast(null), 4000);
                            setScannedReviewItem(null);
                          }}
                          className="bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-black px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer shadow-md"
                        >
                          <Check className="w-3.5 h-3.5" /> Stage to Drafts
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const cleanName = (scannedReviewItem.name || '').trim();
                            const finalName = (!cleanName || /^scanned\s*item$/i.test(cleanName) || /^unknown\s*product$/i.test(cleanName))
                              ? `${scannedReviewItem.category || 'General'} Item #${scannedReviewItem.sku?.slice(-4) || '101'}`
                              : cleanName;
                            const cleanDesc = (scannedReviewItem.description || '').trim();
                            const finalDesc = (!cleanDesc || cleanDesc.toLowerCase() === finalName.toLowerCase())
                              ? `${finalName} (${scannedReviewItem.category || 'General'}). Scanned from photo.`
                              : cleanDesc;
                            const productToSave: Product = {
                              ...scannedReviewItem,
                              name: finalName,
                              description: finalDesc,
                              imageUrl: scannedReviewItem.imageUrl || '',
                            };
                            onSaveProduct(productToSave);
                            setDraftItems((prev) => prev.filter((d) => d.id !== scannedReviewItem.id));
                            setScannedReviewItem(null);
                            setShowAiScanModal(false);
                            setAutoAddSuccessToast(`⚡ Saved "${finalName}" directly into catalog!`);
                            setTimeout(() => setAutoAddSuccessToast(null), 5000);
                          }}
                          className="bg-teal-600 hover:bg-teal-500 text-slate-950 font-black px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer shadow-md"
                        >
                          <Save className="w-3.5 h-3.5" /> Save Direct to Catalog
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(scannedReviewItem);
                            setShowModal(true);
                            setShowAiScanModal(false);
                          }}
                          className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-sky-400" /> Full Edit Form...
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Main Selection Actions */}
              <div className="grid grid-cols-1 gap-2.5">
                {/* 1. Mobile Phone Gallery Pick (Single) */}
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="bg-gradient-to-r from-teal-950/80 to-slate-950 hover:from-teal-900/90 hover:to-slate-900 border-2 border-teal-500/60 hover:border-teal-400 p-4 rounded-2xl flex items-center gap-3.5 text-left transition shadow-md group cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-xl bg-teal-500/20 text-teal-300 flex items-center justify-center border border-teal-500/40 group-hover:scale-105 transition shrink-0">
                    <Smartphone className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-white group-hover:text-teal-200 flex items-center gap-1.5">
                        <span>Choose from Phone Gallery / Albums</span>
                      </h4>
                      <span className="text-[10px] font-bold bg-teal-500/20 text-teal-300 px-2 py-0.5 rounded-md border border-teal-500/30">
                        1 Photo
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Select any photo from your mobile gallery; AI will instantly identify & auto-add to inventory
                    </p>
                  </div>
                </button>

                {/* 2. Batch Multiple Gallery Photos Selection */}
                <button
                  type="button"
                  onClick={() => batchGalleryInputRef.current?.click()}
                  className="bg-gradient-to-r from-emerald-950/80 to-slate-950 hover:from-emerald-900/90 hover:to-slate-900 border-2 border-emerald-500/60 hover:border-emerald-400 p-4 rounded-2xl flex items-center gap-3.5 text-left transition shadow-md group cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center border border-emerald-500/40 group-hover:scale-105 transition shrink-0">
                    <Images className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-white group-hover:text-emerald-200 flex items-center gap-1.5">
                        <span>Batch Gallery Photos (AI Multi-Add)</span>
                      </h4>
                      <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-md border border-emerald-500/30">
                        Multiple
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Select 2, 5, or 10+ photos from your phone gallery to auto-extract and add all items in bulk
                    </p>
                  </div>
                </button>

                {/* 3. Take Live Camera Photo */}
                <button
                  type="button"
                  onClick={() => {
                    startLiveCamera('environment');
                  }}
                  className="bg-slate-950 hover:bg-slate-850 border border-slate-800 hover:border-sky-500/60 p-3.5 rounded-2xl flex items-center gap-3.5 text-left transition group cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center border border-sky-500/40 group-hover:scale-105 transition shrink-0">
                    <Camera className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h5 className="text-xs font-bold text-slate-200 group-hover:text-white">
                      Live In-App Camera Viewfinder
                    </h5>
                    <p className="text-[11px] text-slate-400">
                      Live hardware stream with zero memory spike & instantaneous snapshot
                    </p>
                  </div>
                </button>
              </div>

              {/* Drag & Drop Upload Zone for Desktop */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOverPhoto(true);
                }}
                onDragLeave={() => setIsDragOverPhoto(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOverPhoto(false);
                  const files = e.dataTransfer.files;
                  if (files && files.length > 1) {
                    const syntheticEvent = { target: { files, value: '' } } as any;
                    handleBatchGalleryFilesSelected(syntheticEvent);
                  } else if (files && files[0]) {
                    processImageFile(files[0]);
                  }
                }}
                onClick={() => galleryInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-4 sm:p-5 text-center cursor-pointer transition-all ${
                  isDragOverPhoto
                    ? 'border-emerald-400 bg-emerald-950/50 scale-[1.01]'
                    : 'border-slate-800 hover:border-emerald-500/70 bg-slate-950/60 hover:bg-slate-950/90'
                }`}
              >
                <div className="flex items-center justify-center gap-2 text-xs font-bold text-slate-300">
                  <Upload className="w-4 h-4 text-emerald-400" />
                  <span>Or drag & drop photo files directly here</span>
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  Supports JPG, PNG, WEBP, GIF, SVG, HEIC / Phone camera roll photos
                </p>
              </div>

              {/* Paste URL */}
              <div className="bg-slate-950/70 border border-slate-800/90 p-3 rounded-2xl space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-300">
                  Or Paste an Online Product Image URL:
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    id="input-ai-image-url"
                    placeholder="https://example.com/product-image.jpg"
                    className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const target = e.currentTarget.value.trim();
                        if (target) {
                          handleAiIdentifyProduct(target);
                        }
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const input = document.getElementById('input-ai-image-url') as HTMLInputElement;
                      const url = input?.value.trim();
                      if (url) {
                        handleAiIdentifyProduct(url);
                      } else {
                        alert('Please enter an image URL.');
                      }
                    }}
                    className="bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold px-3 py-2 rounded-xl text-xs transition cursor-pointer"
                  >
                    Scan URL
                  </button>
                </div>
              </div>

              {/* Core Requirement 2: Staged Draft Items in Modal */}
              {draftItems.length > 0 && (
                <div className="bg-emerald-950/80 border border-emerald-500/60 p-3.5 rounded-2xl space-y-2.5 shadow-md">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{draftItems.length} Staged Draft Item{draftItems.length > 1 ? 's' : ''} Ready</span>
                    </span>
                    <span className="text-[10px] text-emerald-300 font-mono">
                      Single writeBatch()
                    </span>
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                    {draftItems.map((d) => (
                      <div
                        key={d.id}
                        onClick={() => setScannedReviewItem(d)}
                        className={`flex items-center justify-between gap-2 p-2 rounded-xl border text-xs cursor-pointer transition ${
                          scannedReviewItem?.id === d.id
                            ? 'bg-emerald-950/90 border-emerald-500 shadow-sm'
                            : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                        }`}
                        title="Click to review/edit this staged item"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {d.imageUrl && (
                            <img src={d.imageUrl} alt="" className="w-8 h-8 rounded-lg object-cover border border-slate-700 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-slate-100 truncate text-[11px]">{d.name}</p>
                            <p className="text-[10px] text-slate-400 font-mono">{formatMoney(d.sellingPrice)} • {d.category}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setScannedReviewItem(d);
                            }}
                            className="text-slate-400 hover:text-emerald-400 p-1 transition cursor-pointer"
                            title="Review details"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveDraftItem(d.id);
                            }}
                            className="text-slate-500 hover:text-rose-400 p-1 transition cursor-pointer"
                            title="Remove draft"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowAiScanModal(false);
                  setIsAiIdentifying(false);
                  setIsBatchScanning(false);
                }}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold px-4 py-2 rounded-xl text-xs transition cursor-pointer"
              >
                Close
              </button>

              {draftItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    handleCommitDraftItems();
                    setShowAiScanModal(false);
                  }}
                  disabled={isCommittingDrafts}
                  className="bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-slate-950 font-black px-4 py-2 rounded-xl text-xs transition flex items-center gap-2 shadow-lg shadow-emerald-900/40 cursor-pointer disabled:opacity-50"
                >
                  {isCommittingDrafts ? (
                    <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                  ) : (
                    <Save className="w-4 h-4 text-slate-950" />
                  )}
                  <span>Save & Sync Items ({draftItems.length})</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: IMAGE PREVIEW LIGHTBOX */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[3000] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full overflow-hidden shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0 pr-4">
                <ImageIcon className="w-4 h-4 text-sky-400 shrink-0" />
                <h4 className="font-bold text-sm text-slate-200 truncate">{previewImage.title}</h4>
              </div>
              <button
                onClick={() => setPreviewImage(null)}
                className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center bg-slate-950/60 max-h-[75vh] overflow-hidden">
              <img
                src={previewImage.url}
                alt={previewImage.title}
                referrerPolicy="no-referrer"
                className="max-h-[68vh] w-auto max-w-full rounded-2xl object-contain border border-slate-800 shadow-2xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL: BARCODE SCAN HISTORY & STAFF AUDIT LOG */}
      <BarcodeScanHistoryModal
        isOpen={showScanHistoryModal}
        onClose={() => setShowScanHistoryModal(false)}
        scanLogs={scanLogs}
        products={products}
        currentUser={currentUser}
        allUsers={allUsers}
        onRecordScanLog={onRecordScanLog}
        onClearScanLogs={onClearScanLogs}
        onSelectProductForEdit={(prod) => {
          setShowScanHistoryModal(false);
          handleOpenEditModal(prod);
        }}
      />

      {/* MODAL: AI PREDICTIVE RESTOCK & INVENTORY REPLENISHMENT */}
      <PredictiveRestockModal
        isOpen={showPredictiveRestockModal}
        onClose={() => setShowPredictiveRestockModal(false)}
        products={products}
        transactions={transactions}
        storeName={storeName}
        onQuickRestockProduct={handleQuickRestockProduct}
        onOpenAiAssistantWithPrompt={onOpenAiAssistantWithPrompt}
        currentUser={currentUser}
      />

      {/* MODAL: AI MULTIMODAL RECEIPT & INVOICE SCANNER */}
      {showReceiptScanModal && (
        <AiReceiptScannerModal
          products={products}
          categories={categories}
          onAddItemsToReceipt={(items) => {
            items.forEach(({ product }) => onSaveProduct(product));
          }}
          onAddNewProduct={(prod) => {
            onSaveProduct(prod);
          }}
          onBatchAddNewProducts={(newProducts) => {
            if (onBatchImportProducts) {
              onBatchImportProducts(newProducts.map((p) => p.product), false);
            } else {
              newProducts.forEach(({ product }) => onSaveProduct(product));
            }
          }}
          onClose={() => setShowReceiptScanModal(false)}
        />
      )}

      {/* Product QR Code Generator Modal for Store Managers */}
      {showBarcodeUI && (
        <ProductQrCodeModal
          isOpen={Boolean(qrModalProduct)}
          onClose={() => setQrModalProduct(null)}
          product={qrModalProduct}
          storeName={storeName}
          onOpenMiniPage={(p) => {
            setQrModalProduct(null);
            if (onOpenItemAuditMiniPage) {
              onOpenItemAuditMiniPage(p);
            } else {
              setLocalAuditProduct(p);
            }
          }}
        />
      )}

      {/* Item Audit Mini-Page Terminal (showing history, current stock level, and recent restock batches) */}
      {localAuditProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950 overflow-y-auto animate-in fade-in duration-200">
          <ItemAuditMiniPage
            product={localAuditProduct}
            restockRecords={restockRecords || []}
            transactions={transactions}
            storeName={storeName}
            currentUser={currentUser}
            activeStoreId={activeStoreId}
            onBack={() => setLocalAuditProduct(null)}
            onAddRestock={onAddRestock}
            onAdjustStockQuantity={onAdjustStockQuantity}
          />
        </div>
      )}

      {/* INTERACTIVE QUICK RESTOCK / STOCK ADJUSTMENT MODAL */}
      {quickRestockModalProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl relative">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-bold">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">Quick Stock Restock & Adjustment</h3>
                  <p className="text-xs text-slate-400 font-mono">Instant Inventory Balance Update</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickRestockModalProduct(null)}
                className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
              <div className="text-[11px] font-mono text-sky-400 font-bold uppercase">
                {quickRestockModalProduct.category} {quickRestockModalProduct.subcategory ? `• ${quickRestockModalProduct.subcategory}` : ''}
              </div>
              <h4 className="font-bold text-white text-sm">{quickRestockModalProduct.name}</h4>
              <div className="flex items-center justify-between text-xs font-mono pt-1 border-t border-slate-800/80">
                <span className="text-slate-400">Current Stock:</span>
                <span className={quickRestockModalProduct.stockQuantity <= 0 ? 'text-rose-400 font-black' : 'text-emerald-400 font-black'}>
                  {quickRestockModalProduct.stockQuantity} {quickRestockModalProduct.unit} {quickRestockModalProduct.stockQuantity <= 0 ? '(OUT OF STOCK)' : ''}
                </span>
              </div>
            </div>

            <form onSubmit={handleSaveQuickRestockModal} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Select or Enter Quantity to Add</label>
                <div className="grid grid-cols-4 gap-2">
                  {['5', '10', '25', '50'].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setQuickRestockAddAmount(val)}
                      className={`py-2 rounded-xl text-xs font-mono font-bold transition border cursor-pointer ${
                        quickRestockAddAmount === val
                          ? 'bg-emerald-600 border-emerald-500 text-white shadow-md'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      +{val}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Custom Quantity Addition</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-400 font-black">+</span>
                  <input
                    type="number"
                    min="1"
                    value={quickRestockAddAmount === '0' || quickRestockAddAmount === '' ? '' : quickRestockAddAmount}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setQuickRestockAddAmount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
                    placeholder="Enter quantity..."
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">
                  Buying / Unit Cost ({symbol})
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={quickRestockUnitCost}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    setQuickRestockUnitCost(e.target.value);
                    setQuickRestockError(null);
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
                  placeholder="Optional unit buying cost..."
                />
                {(() => {
                  const parsedCost = parseFloat(quickRestockUnitCost);
                  const effectiveCost = !isNaN(parsedCost) && parsedCost >= 0
                    ? parsedCost
                    : Number(quickRestockModalProduct.costPrice || quickRestockModalProduct.buyingPrice || 0);
                  const currentSell = Number(quickRestockModalProduct.sellingPrice || 0);
                  if (autoZeroMargin && effectiveCost > 0) {
                    return (
                      <div className="text-[11px] bg-indigo-950/60 border border-indigo-500/40 text-indigo-200 rounded-xl px-3 py-2 flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span>Auto 0% Margin is ON: Selling price will update to {formatMoney(effectiveCost)} (0% margin).</span>
                      </div>
                    );
                  }
                  if (effectiveCost > 0 && currentSell > 0 && effectiveCost > currentSell) {
                    return (
                      <div className="text-[11px] bg-rose-950/75 border border-rose-500/60 text-rose-200 rounded-xl px-3 py-2 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        <span>
                          {canSellBelowCost
                            ? `Warning: Buying cost (${formatMoney(effectiveCost)}) is higher than current selling price (${formatMoney(currentSell)}).`
                            : `Blocked: Buying cost (${formatMoney(effectiveCost)}) exceeds selling price (${formatMoney(currentSell)}) while "Can Sell Below Buying Price" is OFF.`}
                        </span>
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Reason for Adjustment</label>
                <select
                  value={quickRestockReason}
                  onChange={(e) => setQuickRestockReason(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 font-medium"
                >
                  <option value="Supplier Delivery">Supplier Delivery</option>
                  <option value="Damaged">Damaged / Write-Off</option>
                  <option value="Returned">Customer Returned</option>
                  <option value="Internal Use">Internal Use / Sample</option>
                  <option value="Physical Count Variance">Physical Count Variance Audit</option>
                  <option value="Other">Other Adjustment</option>
                </select>
              </div>

              {quickRestockError && (
                <div className="text-xs bg-rose-950/90 border border-rose-500/70 text-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{quickRestockError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickRestockModalProduct(null)}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black transition shadow-lg shadow-emerald-600/30 cursor-pointer flex items-center gap-1.5"
                >
                  <Package className="w-4 h-4" />
                  <span>Update Stock Level</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: BULK EDIT SELLING PRICES & CATEGORIES */}
      {showBulkEditModal && selectedProductsList.length > 0 && (
        <BulkEditProductsModal
          selectedProducts={selectedProductsList}
          categories={consolidatedCategories}
          canSellBelowBuyingPrice={canSellBelowCost}
          onClose={() => setShowBulkEditModal(false)}
          onApplyBatch={handleApplyBulkUpdate}
        />
      )}

      {/* MODAL: INVENTORY AUDITOR (LOSS-MAKING & ZERO-MARGIN ITEMS) */}
      {showInventoryAuditorModal && (
        <InventoryAuditorModal
          products={products}
          onClose={() => setShowInventoryAuditorModal(false)}
          onQuickMarkupSingle={handleAuditorQuickMarkupSingle}
          onQuickMarkupBatch={handleAuditorQuickMarkupBatch}
          onEditProduct={(prod) => {
            setShowInventoryAuditorModal(false);
            handleOpenEditModal(prod);
          }}
        />
      )}

      {/* Permanently Mounted Hidden File Inputs for Device Camera & File Picker */}
      <input
        type="file"
        ref={cameraInputRef}
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handlePhotoSelected}
      />
      <input
        type="file"
        ref={galleryInputRef}
        accept="image/*"
        className="hidden"
        onChange={handlePhotoSelected}
      />
      <input
        type="file"
        ref={batchGalleryInputRef}
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleBatchGalleryFilesSelected}
      />
      <input
        type="file"
        ref={modalAiCameraInputRef}
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleModalAiFileSelected}
      />
      <input
        type="file"
        ref={modalAiGalleryInputRef}
        accept="image/*"
        className="hidden"
        onChange={handleModalAiFileSelected}
      />
    </div>
  );
};
