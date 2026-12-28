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
  CheckCircle2,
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
  GitMerge,
  MoreVertical,
  Lock
} from 'lucide-react';
import {
  Product,
  Supplier,
  BarcodeScanLog,
  User,
  Transaction,
  RestockRecord,
  BusinessTypeId,
  OfferDeal,
  StockCountAudit,
  StockAuditLog,
  BadStockRecord,
  PurchaseOrder,
  CustomerReturnRecord,
  PurchaseReturnRecord,
  StockLogEntry,
} from '../../types';
import { computeProductMovementMap } from '../../utils/productHistory';
import { DEFAULT_BUSINESS_TYPE, getCombinedBusinessTypeExperience } from '../../utils/businessTypes';
import { generateAutoBarcode, printBarcodeLabels, printBatchBarcodes } from '../../utils/barcode';
import { calculateProfitMargin } from '../../utils/margin';
import {
  canDeleteInventory,
  canEditInventory,
  hasWorkerPermission,
  canViewGrossProfit,
  canEditCostPrices,
  canBulkImportProductsPermission,
  canQuickRestockPermission,
  canPerformStockCountsPermission,
  canViewAllStockLogsPermission,
  isShopOwnerRole,
} from '../../utils/permissions';
import { SpreadsheetImportModal } from './SpreadsheetImportModal';
import { ExcelSpreadsheetView } from './ExcelSpreadsheetView';
import { StockDensityHeatmap } from './StockDensityHeatmap';
import { ImageGeneratorModal } from './ImageGeneratorModal';
import { AddEditProductModal } from './AddEditProductModal';
import { ProductQrCodeModal } from './ProductQrCodeModal';
import { ItemAuditMiniPage } from './ItemAuditMiniPage';
import { OffersManagerPanel } from './OffersManagerPanel';
import { PhysicalStockCountView } from './PhysicalStockCountView';
import { BadStockPanel } from './BadStockPanel';
import { StockLogsView } from './StockLogsView';
import {
  detectDuplicateProducts,
  deduplicateProducts,
  mergeProductGroup,
  DuplicateGroup,
} from '../../utils/deduplicate';
import {
  optimizeImageFile,
  optimizeProductPhotoForCloud,
  compressVideoFrameForCloud,
  compressImageDataUrlForCloud,
} from '../../utils/imageOptimizer';
import {
  formatFriendlyAiError,
  isRateLimitTextOrStatus,
  parseAiHttpResponse,
  RATE_LIMIT_SCANNER_MESSAGE,
} from '../../utils/aiErrorHandling';
import { BarcodeScanHistoryModal, BarcodeScanHistoryView } from './BarcodeScanHistoryModal';
import { computeProductsPerformance, computePerformanceSummary, ProductPerformanceInfo } from '../../utils/salesPerformance';
import { useShopProtectionSettings, evaluateProductExpiry } from '../../utils/shopProtectionSettings';
import { useItemSettings } from '../../utils/itemSettings';
import { useShopFeatures } from '../../utils/shopFeatures';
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
import { findDuplicateProduct, findDuplicateSupplier } from '../../utils/deduplicate';
import { LowStockTrendsCard } from './LowStockTrendsCard';
import { BulkEditProductsModal } from './BulkEditProductsModal';
import { InventoryAuditorModal } from './InventoryAuditorModal';
import { useI18n } from '../../utils/i18n';
import { useCurrency } from '../../utils/currency';
import { useExportShareLock } from '../../utils/useExportShareLock';
import { DownProgressLabel } from '../Common/ExportShareBar';
import { getOrCreateDeviceId } from '../../utils/deviceId';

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
    notes: string,
    options?: {
      costUpdateMode?: 'keep' | 'replace' | 'weighted';
      supplierId?: string;
      receiptRef?: string;
      skipExpense?: boolean;
      usedOwnerPin?: boolean;
      skipAuditLog?: boolean;
    }
  ) => void;
  onAdjustStockQuantity?: (
    productId: string,
    newQuantity: number,
    reason: string,
    options?: { usedOwnerPin?: boolean }
  ) => void;
  onOpenItemAuditMiniPage?: (product: Product) => void;
  onOpenCategoryManager?: () => void;
  activeStoreId?: string;
  businessType?: BusinessTypeId;
  businessTypes?: BusinessTypeId[];
  customBusinessLines?: string[];
  offers?: OfferDeal[];
  onAddOffer?: (offer: Omit<OfferDeal, 'id'>) => void;
  onToggleOffer?: (offerId: string) => void;
  onDeleteOffer?: (offerId: string) => void;
  stockAudits?: StockCountAudit[];
  stockAuditLogs?: StockAuditLog[];
  onRecordStockAuditLog?: (entry: StockAuditLog) => void;
  stockLogs?: StockLogEntry[];
  onRecordStockLog?: (entry: StockLogEntry) => void;
  onApplyStockAdjustment?: (updatedProducts: Product[], audit: StockCountAudit) => void;
  badStockRecords?: BadStockRecord[];
  onAddBadStock?: (record: Omit<BadStockRecord, 'id'>) => void;
  onDeleteBadStock?: (recordId: string) => void;
  purchaseOrders?: PurchaseOrder[];
  customerReturns?: CustomerReturnRecord[];
  purchaseReturns?: PurchaseReturnRecord[];
  navIntent?: {
    nonce: number;
    filter: 'all' | 'low_stock' | 'out_of_stock' | 'dead_stock' | 'stock_value' | 'profit_estimate';
    openImport?: boolean;
  } | null;
  onOpenQrGenerator?: () => void;
  masterPin?: string;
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
  businessTypes,
  customBusinessLines = [],
  offers = [],
  onAddOffer,
  onToggleOffer,
  onDeleteOffer,
  stockAudits = [],
  stockAuditLogs = [],
  onRecordStockAuditLog,
  stockLogs = [],
  onRecordStockLog,
  onApplyStockAdjustment,
  badStockRecords = [],
  onAddBadStock,
  onDeleteBadStock,
  purchaseOrders = [],
  customerReturns = [],
  purchaseReturns = [],
  navIntent,
  onOpenQrGenerator,
  masterPin = '',
}) => {
  const { dir, t } = useI18n();
  const { formatMoney, symbol } = useCurrency();
  const { isBusy: isExportBusy, isActionActive, runLockedAction } = useExportShareLock();
  const businessTypeConfig = getCombinedBusinessTypeExperience(
    businessTypes,
    customBusinessLines,
    businessType
  );
  const [shopControls] = useShopProtectionSettings(activeStoreId);
  const [itemSettings] = useItemSettings(activeStoreId);
  const [shopFeatures] = useShopFeatures(activeStoreId);
  const showImageUI = shopFeatures.enableProductImages;
  const showBarcodeUI = shopFeatures.enableBarcodeScanner;
  const showExpiryUI = shopFeatures.enableExpiryManagement;
  const showWholesaleUI = shopFeatures.enableWholesalePricing;
  const showAdvancedTools = shopFeatures.enableAdvancedInventoryAiTools;
  const expiryAlertDays = itemSettings.expiryAlertDays;
  const autoZeroMargin = itemSettings.autoSetSellingPriceZeroMargin;
  const canSellBelowCost = shopFeatures.allowSellBelowBuyingPrice;
  const canViewStockQty = hasWorkerPermission(currentUser, 'canViewStockBalance');
  const canManageOffers = hasWorkerPermission(currentUser, 'canCreateOffers');
  const canRecordBadStock = hasWorkerPermission(currentUser, 'canAddBadStock');
  const isShopOwner = Boolean(currentUser && isShopOwnerRole(currentUser));
  const [ownerPinUnlocked, setOwnerPinUnlocked] = useState(false);
  const [showInventoryPinModal, setShowInventoryPinModal] = useState(false);
  const [inventoryPinInput, setInventoryPinInput] = useState('');
  const [inventoryPinError, setInventoryPinError] = useState('');
  const [pendingInventoryPinAction, setPendingInventoryPinAction] = useState<(() => void) | null>(null);
  const effectiveOwnerUnlocked = isShopOwner || ownerPinUnlocked;
  const canViewProfit = Boolean(
    effectiveOwnerUnlocked || (currentUser && canViewGrossProfit(currentUser))
  );
  const canSeeCost = Boolean(
    effectiveOwnerUnlocked || (currentUser && canEditCostPrices(currentUser))
  );
  const canBulkImport = Boolean(
    effectiveOwnerUnlocked || canBulkImportProductsPermission(currentUser)
  );
  const canQuickRestock = Boolean(
    effectiveOwnerUnlocked || canQuickRestockPermission(currentUser)
  );
  const canDoStockCounts = Boolean(
    effectiveOwnerUnlocked || canPerformStockCountsPermission(currentUser)
  );
  const canViewAllStockLogs = Boolean(
    effectiveOwnerUnlocked || canViewAllStockLogsPermission(currentUser)
  );
  const canOpenStockLogsTab = Boolean(canViewAllStockLogs || canDoStockCounts);
  const requestOwnerPinForInventoryAction = (action: () => void) => {
    setPendingInventoryPinAction(() => action);
    setInventoryPinInput('');
    setInventoryPinError('');
    setShowInventoryPinModal(true);
  };
  const handleVerifyInventoryOwnerPin = (e: React.FormEvent) => {
    e.preventDefault();
    const entered = inventoryPinInput.trim();
    if (!entered) {
      setInventoryPinError('Please enter the Owner PIN.');
      return;
    }
    const cleanMaster = String(masterPin || '').trim();
    const matchesMaster = Boolean(cleanMaster && entered === cleanMaster);
    const matchesOwnerUser = (allUsers || []).some(
      (u) => u && isShopOwnerRole(u) && String(u.pin || '').trim() === entered
    );
    if (matchesMaster || matchesOwnerUser) {
      setOwnerPinUnlocked(true);
      setShowInventoryPinModal(false);
      setInventoryPinInput('');
      setInventoryPinError('');
      const pending = pendingInventoryPinAction;
      setPendingInventoryPinAction(null);
      if (pending) pending();
      return;
    }
    setInventoryPinError('Invalid Owner PIN. Please try again.');
  };
  const [activeInventoryTab, setActiveInventoryTab] = useState<'stock' | 'offers' | 'stock_counts' | 'stock_logs' | 'bad_stock'>('stock');
  const [showExpiringOnly, setShowExpiringOnly] = useState(false);

  useEffect(() => {
    if (!showExpiryUI && showExpiringOnly) {
      setShowExpiringOnly(false);
    }
  }, [showExpiryUI, showExpiringOnly]);

  useEffect(() => {
    if (activeInventoryTab === 'stock_counts' && !canDoStockCounts) {
      setActiveInventoryTab('stock');
    } else if (activeInventoryTab === 'stock_logs' && !canOpenStockLogsTab) {
      setActiveInventoryTab('stock');
    }
  }, [activeInventoryTab, canDoStockCounts, canOpenStockLogsTab]);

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
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState<string>(searchTerm);
  useEffect(() => {
    if (searchTerm === '') {
      setDebouncedSearchTerm('');
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchTerm]);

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

  const [showOutOfStockOnly, setShowOutOfStockOnly] = useState<boolean>(false);
  const [showDeadStockOnly, setShowDeadStockOnly] = useState<boolean>(false);
  const [stockSortMode, setStockSortMode] = useState<'default' | 'stock_value' | 'profit_estimate'>('default');
  const itemListTopRef = useRef<HTMLDivElement>(null);
  const [showMoreToolsDrawer, setShowMoreToolsDrawer] = useState<boolean>(false);
  const [showInsightsDrawer, setShowInsightsDrawer] = useState<boolean>(false);

  const scrollItemListIntoView = () => {
    setTimeout(() => {
      itemListTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  useEffect(() => {
    if (!navIntent?.nonce) return;
    setActiveInventoryTab('stock');
    setShowExpiringOnly(false);
    setShowLowStockOnly(navIntent.filter === 'low_stock');
    setShowOutOfStockOnly(navIntent.filter === 'out_of_stock');
    setShowDeadStockOnly(navIntent.filter === 'dead_stock');
    setStockSortMode(
      canViewProfit && navIntent.filter === 'stock_value'
        ? 'stock_value'
        : canViewProfit && navIntent.filter === 'profit_estimate'
        ? 'profit_estimate'
        : 'default'
    );
    if (navIntent.openImport && canBulkImport) {
      setShowSheetImportModal(true);
    }
    scrollItemListIntoView();
  }, [navIntent?.nonce, canBulkImport]);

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

  const movementMap = React.useMemo(
    () =>
      computeProductMovementMap(
        products,
        transactions,
        restockRecords,
        purchaseOrders,
        badStockRecords,
        customerReturns,
        purchaseReturns
      ),
    [products, transactions, restockRecords, purchaseOrders, badStockRecords, customerReturns, purchaseReturns]
  );

  const inventoryStockCounts = React.useMemo(() => {
    const canViewOut = hasWorkerPermission(currentUser, 'canViewOutOfStock');
    let allCount = 0;
    let lowCount = 0;
    let outCount = 0;
    let stockValueTotal = 0;
    let profitEstimateTotal = 0;
    let deadStockCount = 0;
    products.forEach((p) => {
      const qty = Number(p.stockQuantity ?? p.stock ?? 0);
      const minAlert = Number(p.minStockAlert ?? 5);
      const unitCost = Math.max(0, Number(p.costPrice ?? p.buyingPrice ?? 0));
      const unitPrice = Math.max(0, Number(p.sellingPrice ?? 0));
      if (!canViewOut && qty <= 0) return;
      allCount += 1;
      if (qty <= 0) outCount += 1;
      else if (qty <= minAlert) lowCount += 1;
      if (qty > 0) {
        stockValueTotal += unitCost * qty;
        profitEstimateTotal += (unitPrice - unitCost) * qty;
        const mov = movementMap[p.id];
        if ((mov?.outQty || 0) === 0) {
          deadStockCount += 1;
        }
      }
    });
    return { allCount, lowCount, outCount, stockValueTotal, profitEstimateTotal, deadStockCount };
  }, [products, currentUser, movementMap]);

  const [actionSheetProduct, setActionSheetProduct] = useState<Product | null>(null);
  const [deleteConfirmProduct, setDeleteConfirmProduct] = useState<Product | null>(null);
  const [deletePermissionNotice, setDeletePermissionNotice] = useState<string | null>(null);
  const isOwnerOrAdmin = isShopOwnerRole(currentUser);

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
    reason: string = '',
    updatedUnitCost?: number
  ) => {
    if (!canQuickRestock) {
      requestOwnerPinForInventoryAction(() => {});
      return;
    }
    const cleanNote = String(reason || '').trim();
    if (addedQuantity <= 0 || cleanNote.length < 3) {
      setQuickRestockError('Please enter a quantity > 0 and a note/reason (at least 3 characters).');
      return;
    }
    const existing = products.find((p) => p.id === productId);
    if (!existing) return;
    const beforeQty = Number(existing.stockQuantity ?? existing.stock ?? 0);
    const afterQty = beforeQty + addedQuantity;
    const nowIso = new Date().toISOString();
    const effectiveUnitCost =
      updatedUnitCost !== undefined && !isNaN(updatedUnitCost)
        ? Math.max(0, updatedUnitCost)
        : Number(existing.costPrice || existing.buyingPrice || 0);
    const shouldZeroMargin = autoZeroMargin && effectiveUnitCost > 0;
    const shouldAutoMarkup = !shouldZeroMargin && shopFeatures.enableAutoMarkupPercent && effectiveUnitCost > 0;
    const nextMargin = shouldZeroMargin
      ? 0
      : shouldAutoMarkup
      ? Math.max(0, Number(shopFeatures.autoMarkupPercent) || 0)
      : existing.profitMargin;
    const nextSellingPrice = shouldZeroMargin
      ? effectiveUnitCost
      : shouldAutoMarkup
      ? Math.round(effectiveUnitCost * (1 + (Number(nextMargin) || 0) / 100))
      : existing.sellingPrice;
    const updatedProduct: Product = {
      ...existing,
      costPrice: effectiveUnitCost > 0 ? effectiveUnitCost : existing.costPrice,
      sellingPrice: nextSellingPrice,
      profitMargin: nextMargin,
      stockQuantity: afterQty,
      stock: afterQty,
      updatedAt: nowIso
    };
    onSaveProduct(updatedProduct);

    const usedOwnerPin = Boolean(!isShopOwner && ownerPinUnlocked);
    const auditEntry: StockAuditLog = {
      id: `sal-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      storeId: activeStoreId,
      productId: existing.id,
      sku: existing.sku || '',
      itemName: existing.name,
      deltaQty: addedQuantity,
      beforeQty,
      afterQty,
      note: cleanNote,
      actorId: currentUser?.id || 'unknown',
      actorName: currentUser?.name || 'Staff',
      role: currentUser?.customRoleTitle || currentUser?.role || 'Staff',
      usedOwnerPin,
      deviceId: getOrCreateDeviceId(),
      createdAt: nowIso,
    };
    if (onRecordStockAuditLog) {
      onRecordStockAuditLog(auditEntry);
    }
    if (onRecordStockLog) {
      onRecordStockLog({
        id: `sl-qr-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        storeId: activeStoreId,
        timestamp: nowIso,
        workerId: currentUser?.id || 'unknown',
        workerName: currentUser?.name || 'Staff',
        itemId: existing.id,
        itemName: existing.name,
        action: 'Quick Restock',
        previousQty: beforeQty,
        newQty: afterQty,
        difference: addedQuantity,
        note: cleanNote,
      });
    }

    // Also record restock / adjustment in restock records if prop available (skipAuditLog avoids duplicate entry)
    if (onAddRestock) {
      onAddRestock(
        existing.id,
        addedQuantity,
        effectiveUnitCost,
        existing.supplierName || 'General Stock Adjustment',
        `BATCH-${Date.now().toString().slice(-6)}`,
        cleanNote,
        { usedOwnerPin, skipAuditLog: Boolean(onRecordStockAuditLog) }
      );
    }
  };

  // Interactive Quick Restock Modal States
  const QUICK_RESTOCK_NOTE_CHIPS = ['Delivery', 'Return', 'Recount', 'Transfer'] as const;
  const [quickRestockModalProduct, setQuickRestockModalProduct] = useState<Product | null>(null);
  const [quickRestockAddAmount, setQuickRestockAddAmount] = useState<string>('10');
  const [quickRestockUnitCost, setQuickRestockUnitCost] = useState<string>('');
  const [quickRestockReason, setQuickRestockReason] = useState<string>('');
  const [quickRestockError, setQuickRestockError] = useState<string | null>(null);
  const [quickRestockSuccessToast, setQuickRestockSuccessToast] = useState<string | null>(null);
  const [productFormError, setProductFormError] = useState<string | null>(null);

  const openQuickRestockModal = (p: Product) => {
    if (!canQuickRestock) {
      requestOwnerPinForInventoryAction(() => {
        setQuickRestockModalProduct(p);
        setQuickRestockAddAmount('10');
        setQuickRestockUnitCost(String(p.costPrice || p.buyingPrice || ''));
        setQuickRestockReason('');
        setQuickRestockError(null);
      });
      return;
    }
    setQuickRestockModalProduct(p);
    setQuickRestockAddAmount('10');
    setQuickRestockUnitCost(String(p.costPrice || p.buyingPrice || ''));
    setQuickRestockReason('');
    setQuickRestockError(null);
  };

  const handleSaveQuickRestockModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickRestockModalProduct) return;
    if (!canQuickRestock) {
      requestOwnerPinForInventoryAction(() => {});
      return;
    }
    const addQty = parseInt(quickRestockAddAmount, 10);
    if (isNaN(addQty) || addQty <= 0) {
      setQuickRestockError('Please enter a quantity greater than 0.');
      return;
    }
    const trimmedNote = quickRestockReason.trim();
    if (trimmedNote.length < 3) {
      setQuickRestockError('A reason / note (at least 3 characters) is required for every stock adjustment.');
      return;
    }

    const parsedCost = parseFloat(quickRestockUnitCost);
    const effectiveCost = !isNaN(parsedCost) && parsedCost >= 0
      ? parsedCost
      : Number(quickRestockModalProduct.costPrice || quickRestockModalProduct.buyingPrice || 0);

    const shouldZeroMargin = autoZeroMargin && effectiveCost > 0;
    const shouldAutoMarkup = !shouldZeroMargin && shopFeatures.enableAutoMarkupPercent && effectiveCost > 0;
    const effectiveNextSellingPrice = shouldZeroMargin
      ? effectiveCost
      : shouldAutoMarkup
      ? Math.round(effectiveCost * (1 + (Number(shopFeatures.autoMarkupPercent) || 0) / 100))
      : quickRestockModalProduct.sellingPrice;

    if (
      !shouldZeroMargin &&
      !canSellBelowCost &&
      effectiveCost > 0 &&
      effectiveNextSellingPrice > 0 &&
      effectiveCost > effectiveNextSellingPrice
    ) {
      setQuickRestockError(
        `Blocked: Buying cost (${formatMoney(effectiveCost)}) cannot exceed selling price (${formatMoney(effectiveNextSellingPrice)}) while "Can Sell Below Buying Price" is OFF.`
      );
      return;
    }

    handleQuickRestockProduct(quickRestockModalProduct.id, addQty, quickRestockReason, effectiveCost);
    setQuickRestockSuccessToast(
      `Successfully adjusted stock by +${addQty} ${quickRestockModalProduct.unit} for "${quickRestockModalProduct.name}"${
        shouldZeroMargin
          ? ` (Selling price auto-set to ${formatMoney(effectiveCost)} at 0% margin)`
          : shouldAutoMarkup
          ? ` (Selling price auto-set to ${formatMoney(effectiveNextSellingPrice)} at +${shopFeatures.autoMarkupPercent}% markup)`
          : ''
      }.`
    );
    setTimeout(() => setQuickRestockSuccessToast(null), 5000);
    setQuickRestockModalProduct(null);
    setQuickRestockAddAmount('10');
    setQuickRestockUnitCost('');
    setQuickRestockError(null);
    setQuickRestockReason('');
  };

  // Bulk Edit Selection State & Handlers
  const canBulkEditInventory = canEditInventory(currentUser);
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
      if (initialShowLowStockOnly) {
        setShowOutOfStockOnly(false);
      }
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

  useEffect(() => {
    if (!showAdvancedTools && (inventoryViewMode === 'excel' || inventoryViewMode === 'heatmap')) {
      setInventoryViewMode('standard');
    }
  }, [showAdvancedTools, inventoryViewMode]);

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

  useEffect(() => {
    if (!canBulkImport && showSheetImportModal) {
      setShowSheetImportModal(false);
    }
  }, [canBulkImport, showSheetImportModal]);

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
  const [aiDuplicateProduct, setAiDuplicateProduct] = useState<Product | null>(null);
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
      const preparedItems = draftItems.map((item) => {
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

      const itemsToCommit: Product[] = [];
      const blockedDuplicates: string[] = [];
      for (const candidate of preparedItems) {
        const dup = findDuplicateProduct(candidate, [...products, ...itemsToCommit]);
        if (dup) {
          blockedDuplicates.push(`"${candidate.name}" (${dup.matchReason})`);
        } else {
          itemsToCommit.push(candidate);
        }
      }

      if (itemsToCommit.length === 0) {
        setAutoAddSuccessToast(
          `Blocked ${blockedDuplicates.length} duplicate draft item(s) matching existing store inventory.`
        );
        setTimeout(() => setAutoAddSuccessToast(null), 7000);
        setIsCommittingDrafts(false);
        return;
      }

      if (onBatchImportProducts) {
        onBatchImportProducts(itemsToCommit, false);
      } else {
        await batchSaveProductsToCloud(itemsToCommit);
      }
      setDraftItems([]);
      setScannedReviewItem(null);
      setAutoAddSuccessToast(
        blockedDuplicates.length > 0
          ? `⚡ Saved ${itemsToCommit.length} unique item(s). Blocked ${blockedDuplicates.length} duplicate(s) already in store.`
          : `⚡ Successfully saved & synced ${itemsToCommit.length} staged draft item(s) to inventory via single atomic writeBatch! 0 quota wasted.`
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
        friendlyMessage =
          'Camera permission was denied or blocked in your browser. Open Browser Site Settings (tap the lock/tune icon next to the URL), set Camera to "Allow", then tap Retry Camera — or use Phone Gallery / Browse below.';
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
        friendlyMessage = 'Camera access is blocked by browser or embedded frame permissions. Allow Camera in browser Site Settings or use Phone Gallery.';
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
    const dataUrl = compressVideoFrameForCloud(videoRef.current);
    if (!dataUrl) {
      setAiIdentifyError('Camera is still focusing/loading. Please wait a second and tap snap again.');
      return;
    }

    stopLiveCamera();

    if (dataUrl.length > 100) {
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
      const timeoutId = window.setTimeout(() => controller.abort(), 30000);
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
        attachThumbnail: Boolean(thumbnailDataUrl && thumbnailDataUrl.length < 350000),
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
          : formatFriendlyAiError(
              err,
              'Unable to scan photo right now. Check your connection or enter item details manually.',
              undefined,
              RATE_LIMIT_SCANNER_MESSAGE
            )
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
        optimizeImageFile(file, 1024, 0.75),
        optimizeImageFile(file, 300, 0.7),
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
      const timeoutId = window.setTimeout(() => controller.abort(), 30000);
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
          : formatFriendlyAiError(
              err,
              'Unable to reach AI Vision service. Check your connection or enter details manually.',
              undefined,
              RATE_LIMIT_SCANNER_MESSAGE
            )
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
      // 1. Optimize directly for crisp OCR/packaging recognition AND compact cloud-syncable thumbnail
      const [compressedDataUrl, thumbnailDataUrl] = await Promise.all([
        optimizeImageFile(file, 1024, 0.75),
        optimizeProductPhotoForCloud(file),
      ]);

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
        const compressedDataUrl = await optimizeImageFile(file, 1024, 0.75);
        if (!compressedDataUrl) continue;

        const batchController = new AbortController();
        const batchTimeoutId = window.setTimeout(() => batchController.abort(), 30000);
        let response: Response;
        try {
          response = await fetch('/api/ai/identify-product', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: batchController.signal,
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
        } finally {
          window.clearTimeout(batchTimeoutId);
        }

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

        const cloudThumbDataUrl = await compressImageDataUrlForCloud(compressedDataUrl);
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
          imageUrl: cloudThumbDataUrl || compressedDataUrl,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        newBatchDrafts.push(autoProduct);
      } catch (err: any) {
        failedCount++;
        if (!firstErrorMessage) {
          firstErrorMessage = formatFriendlyAiError(
            err,
            'AI service took too long or could not read this photo.',
            undefined,
            RATE_LIMIT_SCANNER_MESSAGE
          );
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
  const [supplierModalDupError, setSupplierModalDupError] = useState<string | null>(null);

  const duplicateInlineSupplierMatch = React.useMemo(() => {
    if (!showAddSupplierModal) return null;
    return findDuplicateSupplier({ name: newSupName, phone: newSupPhone }, suppliers);
  }, [showAddSupplierModal, newSupName, newSupPhone, suppliers]);

  const handleSaveNewSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupName.trim()) return;

    const dupSup = findDuplicateSupplier({ name: newSupName, phone: newSupPhone }, suppliers);
    if (dupSup) {
      setSupplierModalDupError(
        `Duplicate supplier blocked (${dupSup.matchReason}): "${dupSup.existingRecord.name}" already exists.`
      );
      return;
    }
    setSupplierModalDupError(null);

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
    const query = debouncedSearchTerm.trim();
    if (!query) return [];
    return products.filter((p) => {
      const outOfStockOk = hasWorkerPermission(currentUser, 'canViewOutOfStock') || p.stockQuantity > 0;
      return outOfStockOk && checkProductSearchMatch(p, query).matched;
    });
  }, [products, debouncedSearchTerm, currentUser, checkProductSearchMatch]);

  // Filtered & Ranked list
  const filteredProducts = React.useMemo(() => {
    const scoredList: { product: Product; score: number }[] = [];

    products.forEach((p) => {
      const searchRes = checkProductSearchMatch(p, debouncedSearchTerm);
      if (!searchRes.matched) return;

      const qtyVal = Number(p.stockQuantity ?? p.stock ?? 0);
      const minAlertVal = Number(p.minStockAlert ?? 5);
      const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
      const matchesSubCat = selectedSubcategory === 'All' || p.subcategory === selectedSubcategory;
      const matchesLowStock = !showLowStockOnly || (qtyVal > 0 && qtyVal <= minAlertVal);
      const matchesOutOfStockOnly = !showOutOfStockOnly || qtyVal <= 0;
      const matchesDeadStockOnly = !showDeadStockOnly || (qtyVal > 0 && (movementMap[p.id]?.outQty || 0) === 0);
      const matchesExpiring = !showExpiryUI || !showExpiringOnly || (() => {
        const exp = evaluateProductExpiry(p.expiryDate, expiryAlertDays);
        return exp.status === 'expired' || exp.status === 'expiring_soon';
      })();
      const matchesOutOfStockPerm = hasWorkerPermission(currentUser, 'canViewOutOfStock') || qtyVal > 0;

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
      if (canViewProfit) {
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
      }

      const matchesSortModeStock =
        !canViewProfit ||
        (stockSortMode !== 'stock_value' && stockSortMode !== 'profit_estimate') ||
        qtyVal > 0;

      if (
        matchesCat &&
        matchesSubCat &&
        matchesLowStock &&
        matchesOutOfStockOnly &&
        matchesDeadStockOnly &&
        matchesSortModeStock &&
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

    // Sort by search score first if searching, else apply KPI valuation/profit sort if active
    if (debouncedSearchTerm.trim()) {
      scoredList.sort((a, b) => b.score - a.score);
    } else if (stockSortMode === 'stock_value') {
      scoredList.sort((a, b) => {
        const valA = Math.max(0, Number(a.product.stockQuantity ?? a.product.stock ?? 0)) * Math.max(0, Number(a.product.costPrice ?? a.product.buyingPrice ?? 0));
        const valB = Math.max(0, Number(b.product.stockQuantity ?? b.product.stock ?? 0)) * Math.max(0, Number(b.product.costPrice ?? b.product.buyingPrice ?? 0));
        return valB - valA;
      });
    } else if (stockSortMode === 'profit_estimate') {
      scoredList.sort((a, b) => {
        const qtyA = Math.max(0, Number(a.product.stockQuantity ?? a.product.stock ?? 0));
        const qtyB = Math.max(0, Number(b.product.stockQuantity ?? b.product.stock ?? 0));
        const profA = (Math.max(0, Number(a.product.sellingPrice ?? 0)) - Math.max(0, Number(a.product.costPrice ?? a.product.buyingPrice ?? 0))) * qtyA;
        const profB = (Math.max(0, Number(b.product.sellingPrice ?? 0)) - Math.max(0, Number(b.product.costPrice ?? b.product.buyingPrice ?? 0))) * qtyB;
        return profB - profA;
      });
    }

    return scoredList.map((item) => item.product);
  }, [
    products,
    debouncedSearchTerm,
    selectedCategory,
    selectedSubcategory,
    showLowStockOnly,
    showOutOfStockOnly,
    showDeadStockOnly,
    stockSortMode,
    showExpiringOnly,
    showExpiryUI,
    expiryAlertDays,
    currentUser,
    selectedSupplier,
    priceRange,
    productAge,
    performanceFilter,
    performanceMap,
    movementMap,
    checkProductSearchMatch,
  ]);

  // Critical UX Fix: Always reset pagination page to 1 whenever search query or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchTerm, selectedCategory, selectedSubcategory, showLowStockOnly, showOutOfStockOnly, showDeadStockOnly, stockSortMode, showExpiringOnly, selectedSupplier, priceRange, productAge, performanceFilter]);

  // 1-Click Reset All Filters & Search
  const handleResetAllSearchAndFilters = () => {
    setSearchTerm('');
    setDebouncedSearchTerm('');
    setSelectedCategory('All');
    setSelectedSubcategory('All');
    setShowLowStockOnly(false);
    setShowOutOfStockOnly(false);
    setShowDeadStockOnly(false);
    setStockSortMode('default');
    setShowExpiringOnly(false);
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

  // Role-checked Delete Product Handler (never deletes immediately — requires Owner/Admin + confirmation modal)
  const handleDeleteProductWithRoleCheck = (productId: string, productName?: string) => {
    if (!isShopOwnerRole(currentUser)) {
      setDeletePermissionNotice(
        `Access Denied: Only Owner or Admin accounts can delete "${productName || 'catalog items'}".`
      );
      return;
    }
    const target = products.find((p) => p.id === productId);
    if (!target) {
      setDeletePermissionNotice('Could not find this item to delete. Please refresh the inventory list.');
      return;
    }
    setDeletePermissionNotice(null);
    setDeleteConfirmProduct(target);
  };

  // Open modal for NEW item
  const handleOpenNewModal = (prefillCategory?: string, prefillSubcategory?: string) => {
    if (!canEditInventory(currentUser)) {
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
    if (!canEditInventory(currentUser)) {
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

  const hasAnyActiveFilter =
    searchTerm.trim() !== '' ||
    selectedCategory !== 'All' ||
    selectedSubcategory !== 'All' ||
    showLowStockOnly ||
    showOutOfStockOnly ||
    showDeadStockOnly ||
    stockSortMode !== 'default' ||
    showExpiringOnly ||
    selectedSupplier !== 'All' ||
    priceRange !== 'all' ||
    productAge !== 'all' ||
    performanceFilter !== 'All';

  const insightsBadgeCount =
    activeAdvancedCount +
    (selectedSubcategory !== 'All' ? 1 : 0) +
    (performanceFilter !== 'All' ? 1 : 0) +
    (showExpiringOnly ? 1 : 0);

  const moreToolsAlertCount = showAdvancedTools
    ? (duplicateGroups.length > 0 ? 1 : 0) +
      (showImageUI && totalItemsWithRepeatedPhotos > 0 ? 1 : 0) +
      (canBulkEditInventory && lossMakingProductsCount > 0 ? 1 : 0)
    : 0;

  return (
    <div dir={dir} className="max-w-7xl mx-auto w-full px-1.5 sm:px-6 lg:px-8 py-2 sm:py-5 space-y-3 flex-1 flex flex-col min-h-full pb-24 lg:pb-6">
      {/* Top Stock & Inventory Tab Switcher */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-1.5 flex flex-wrap gap-1.5 shadow-md">
        {(
          [
            { key: 'stock', label: 'My Stock', count: products.length },
            { key: 'offers', label: 'Offers', count: offers.filter((o) => o.active).length },
            ...(canDoStockCounts
              ? [{ key: 'stock_counts' as const, label: 'Stock Counts', count: stockAudits.length }]
              : []),
            ...(canOpenStockLogsTab
              ? [
                  {
                    key: 'stock_logs' as const,
                    label: 'Stock Logs',
                    count: canViewAllStockLogs
                      ? stockLogs.length
                      : stockLogs.filter((l) => l.workerId === currentUser?.id).length,
                  },
                ]
              : []),
            { key: 'bad_stock', label: 'Bad / Damaged Stock', count: badStockRecords.length },
          ] as Array<{ key: 'stock' | 'offers' | 'stock_counts' | 'stock_logs' | 'bad_stock'; label: string; count: number }>
        ).map((tab) => {
          const isActive = activeInventoryTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveInventoryTab(tab.key)}
              className={`flex-1 min-w-[120px] px-3 py-2 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                isActive
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <span className="truncate">{tab.label}</span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md ${
                  isActive ? 'bg-slate-950/40 text-white' : 'bg-slate-950 text-slate-400'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {activeInventoryTab === 'stock' && (
        <>
      {/* 1. Compact Top Summary Strip & Primary Actions (First Screen) */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 space-y-2.5 shadow-lg">
        {/* Interactive 6-KPI Summary Strip: All Items / Stock Value / Profit Estimate / Low Stock / Out of Stock / Dead Stock */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <button
            type="button"
            id="btn-inventory-stat-all"
            onClick={() => {
              setShowLowStockOnly(false);
              setShowOutOfStockOnly(false);
              setShowDeadStockOnly(false);
              setStockSortMode('default');
              setShowExpiringOnly(false);
              if (inventoryViewMode === 'heatmap' || inventoryViewMode === 'scan_history') {
                setInventoryViewMode('standard');
              }
              scrollItemListIntoView();
            }}
            className={`px-2.5 py-2 rounded-xl border text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-1 ${
              !showLowStockOnly && !showOutOfStockOnly && !showDeadStockOnly && stockSortMode === 'default' && !showExpiringOnly
                ? 'bg-sky-600/20 border-sky-400 text-white shadow-sm'
                : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:bg-slate-800/70 hover:text-white'
            }`}
          >
            <div className="flex items-center justify-between gap-1 w-full">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider truncate">All Items</span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-400 shrink-0">View <ChevronRight className="w-3 h-3" /></span>
            </div>
            <span className="text-xs sm:text-sm font-extrabold font-mono tabular-nums text-white">
              {inventoryStockCounts.allCount} items
            </span>
          </button>

          {canSeeCost && (
            <button
              type="button"
              id="btn-inventory-stat-value"
              onClick={() => {
                setShowLowStockOnly(false);
                setShowOutOfStockOnly(false);
                setShowDeadStockOnly(false);
                setShowExpiringOnly(false);
                setStockSortMode((prev) => (prev === 'stock_value' ? 'default' : 'stock_value'));
                if (inventoryViewMode === 'heatmap' || inventoryViewMode === 'scan_history') {
                  setInventoryViewMode('standard');
                }
                scrollItemListIntoView();
              }}
              className={`px-2.5 py-2 rounded-xl border text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-1 ${
                stockSortMode === 'stock_value'
                  ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200 shadow-sm'
                  : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-indigo-500/50 hover:text-indigo-200'
              }`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider truncate">Stock Value</span>
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-400 shrink-0">View <ChevronRight className="w-3 h-3" /></span>
              </div>
              <span className="text-xs sm:text-sm font-extrabold font-mono tabular-nums text-indigo-300 truncate">
                {formatMoney(inventoryStockCounts.stockValueTotal)}
              </span>
            </button>
          )}

          {canViewProfit && (
            <button
              type="button"
              id="btn-inventory-stat-profit"
              onClick={() => {
                setShowLowStockOnly(false);
                setShowOutOfStockOnly(false);
                setShowDeadStockOnly(false);
                setShowExpiringOnly(false);
                setStockSortMode((prev) => (prev === 'profit_estimate' ? 'default' : 'profit_estimate'));
                if (inventoryViewMode === 'heatmap' || inventoryViewMode === 'scan_history') {
                  setInventoryViewMode('standard');
                }
                scrollItemListIntoView();
              }}
              className={`px-2.5 py-2 rounded-xl border text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-1 ${
                stockSortMode === 'profit_estimate'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-sm'
                  : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-emerald-500/50 hover:text-emerald-200'
              }`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider truncate">Profit Est.</span>
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-400 shrink-0">View <ChevronRight className="w-3 h-3" /></span>
              </div>
              <span className="text-xs sm:text-sm font-extrabold font-mono tabular-nums text-emerald-300 truncate">
                {formatMoney(inventoryStockCounts.profitEstimateTotal)}
              </span>
            </button>
          )}

          <button
            type="button"
            id="btn-inventory-stat-low"
            onClick={() => {
              setShowOutOfStockOnly(false);
              setShowDeadStockOnly(false);
              setStockSortMode('default');
              setShowExpiringOnly(false);
              setShowLowStockOnly((prev) => !prev);
              if (inventoryViewMode === 'heatmap' || inventoryViewMode === 'scan_history') {
                setInventoryViewMode('standard');
              }
              scrollItemListIntoView();
            }}
            className={`px-2.5 py-2 rounded-xl border text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-1 ${
              showLowStockOnly
                ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-sm'
                : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-amber-500/50 hover:text-amber-200'
            }`}
          >
            <div className="flex items-center justify-between gap-1 w-full">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider truncate">Low Stock</span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-400 shrink-0">View <ChevronRight className="w-3 h-3" /></span>
            </div>
            <span
              className={`text-xs sm:text-sm font-extrabold font-mono tabular-nums ${
                inventoryStockCounts.lowCount > 0 ? 'text-amber-400' : 'text-slate-400'
              }`}
            >
              {inventoryStockCounts.lowCount} items
            </span>
          </button>

          <button
            type="button"
            id="btn-inventory-stat-out"
            onClick={() => {
              setShowLowStockOnly(false);
              setShowDeadStockOnly(false);
              setStockSortMode('default');
              setShowExpiringOnly(false);
              setShowOutOfStockOnly((prev) => !prev);
              if (inventoryViewMode === 'heatmap' || inventoryViewMode === 'scan_history') {
                setInventoryViewMode('standard');
              }
              scrollItemListIntoView();
            }}
            className={`px-2.5 py-2 rounded-xl border text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-1 ${
              showOutOfStockOnly
                ? 'bg-rose-500/20 border-rose-400 text-rose-200 shadow-sm'
                : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-rose-500/50 hover:text-rose-200'
            }`}
          >
            <div className="flex items-center justify-between gap-1 w-full">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider truncate">Out of Stock</span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-400 shrink-0">View <ChevronRight className="w-3 h-3" /></span>
            </div>
            <span
              className={`text-xs sm:text-sm font-extrabold font-mono tabular-nums ${
                inventoryStockCounts.outCount > 0 ? 'text-rose-400' : 'text-slate-400'
              }`}
            >
              {inventoryStockCounts.outCount} items
            </span>
          </button>

          <button
            type="button"
            id="btn-inventory-stat-dead"
            onClick={() => {
              setShowLowStockOnly(false);
              setShowOutOfStockOnly(false);
              setStockSortMode('default');
              setShowExpiringOnly(false);
              setShowDeadStockOnly((prev) => !prev);
              if (inventoryViewMode === 'heatmap' || inventoryViewMode === 'scan_history') {
                setInventoryViewMode('standard');
              }
              scrollItemListIntoView();
            }}
            className={`px-2.5 py-2 rounded-xl border text-left transition active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-1 ${
              showDeadStockOnly
                ? 'bg-purple-500/20 border-purple-400 text-purple-200 shadow-sm'
                : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-purple-500/50 hover:text-purple-200'
            }`}
          >
            <div className="flex items-center justify-between gap-1 w-full">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider truncate">Dead Stock</span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-purple-400 shrink-0">View <ChevronRight className="w-3 h-3" /></span>
            </div>
            <span
              className={`text-xs sm:text-sm font-extrabold font-mono tabular-nums ${
                inventoryStockCounts.deadStockCount > 0 ? 'text-purple-300' : 'text-slate-400'
              }`}
            >
              {inventoryStockCounts.deadStockCount} items
            </span>
          </button>
        </div>

        {/* Clean Crisp Primary Actions: + Add Item | AI Scan | More Tools ▾ */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2">
          {hasWorkerPermission(currentUser, 'canAddNewProducts') && (
            <>
              <button
                type="button"
                id="btn-inventory-add-item"
                onClick={() => handleOpenNewModal()}
                className="flex-1 sm:flex-initial min-w-fit bg-sky-600 hover:bg-sky-500 text-white font-bold px-2.5 sm:px-3.5 py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-1 shadow-sm whitespace-nowrap cursor-pointer"
              >
                <span>+ Add Item</span>
              </button>

              <button
                type="button"
                id="btn-inventory-camera-auto-add"
                onClick={() => setShowAiScanModal(true)}
                className="flex-1 sm:flex-initial min-w-fit bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold px-2.5 sm:px-3.5 py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-sm whitespace-nowrap cursor-pointer"
                title="Snap camera photo, choose from gallery, or batch add multiple items with AI"
              >
                <Camera className="w-3.5 h-3.5 shrink-0" />
                <span>AI Scan</span>
              </button>
            </>
          )}

          <button
            type="button"
            id="btn-inventory-more-tools"
            onClick={() => setShowMoreToolsDrawer((prev) => !prev)}
            aria-expanded={showMoreToolsDrawer}
            className={`flex-1 sm:flex-initial min-w-fit font-bold px-2.5 sm:px-3.5 py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-1 border whitespace-nowrap cursor-pointer ${
              showMoreToolsDrawer
                ? 'bg-slate-800 border-sky-500/60 text-white'
                : 'bg-slate-800/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            <span>More Tools</span>
            {moreToolsAlertCount > 0 && (
              <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0">
                {moreToolsAlertCount}
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                showMoreToolsDrawer ? 'rotate-180 text-sky-400' : 'text-slate-400'
              }`}
            />
          </button>
        </div>

        {/* 2A. Collapsible Secondary Tools Drawer (Collapsed by Default) */}
        {showMoreToolsDrawer && (
          <div className="pt-2.5 border-t border-slate-800 space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                id="btn-inventory-import-sheet"
                disabled={!canBulkImport}
                title={!canBulkImport ? 'Requires Bulk Import Products (CSV/Sheet) permission' : 'Import products from CSV / Sheet'}
                onClick={() => {
                  if (!canBulkImport) return;
                  setShowSheetImportModal(true);
                }}
                className={`font-semibold px-3 py-2 rounded-xl text-xs transition flex items-center gap-2 whitespace-nowrap border ${
                  canBulkImport
                    ? 'bg-slate-950 hover:bg-slate-800 text-emerald-300 border-slate-800 cursor-pointer'
                    : 'bg-slate-950/60 text-slate-500 border-slate-800/80 cursor-not-allowed opacity-70'
                }`}
              >
                {canBulkImport ? (
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                )}
                <span className="truncate">{canBulkImport ? 'Import Sheet' : 'Import Locked'}</span>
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
                  className={`font-semibold px-3 py-2 rounded-xl text-xs transition flex items-center gap-2 cursor-pointer border whitespace-nowrap ${
                    isBulkSelectMode || selectedProductIds.size > 0
                      ? 'bg-sky-500 text-slate-950 border-sky-300 font-bold'
                      : 'bg-slate-950 hover:bg-slate-800 text-sky-300 border-slate-800'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {selectedProductIds.size > 0
                      ? `Bulk Edit (${selectedProductIds.size})`
                      : isBulkSelectMode
                      ? 'Selecting Items...'
                      : 'Bulk Edit'}
                  </span>
                </button>
              )}

              {onOpenStoreManagerModal && (
                <button
                  type="button"
                  id="btn-inventory-transfer-stock"
                  onClick={onOpenStoreManagerModal}
                  className="bg-slate-950 hover:bg-slate-800 text-indigo-300 border border-slate-800 font-semibold px-3 py-2 rounded-xl text-xs transition flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span className="truncate">Transfer Stock / Outlets</span>
                </button>
              )}

              {showBarcodeUI && hasWorkerPermission(currentUser, 'canGenerateBarcode') && (
                <button
                  type="button"
                  id="btn-inventory-print-barcodes"
                  onClick={() => {
                    if (onOpenQrGenerator) {
                      onOpenQrGenerator();
                      setShowMoreToolsDrawer(false);
                      return;
                    }
                    const batchData = filteredProducts.map((p) => ({
                      name: p.name,
                      price: p.sellingPrice,
                      barcode: p.barcode || p.sku || p.id,
                      sku: p.sku,
                      count: 1,
                    }));
                    printBatchBarcodes(
                      batchData,
                      `Inventory QR Codes Catalog (${filteredProducts.length} items)`,
                      true,
                      safeGetJSON<string>('retail_pos_print_format_id', 'a4_40')
                    );
                  }}
                  className="bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-800 font-semibold px-3 py-2 rounded-xl text-xs transition flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <QrCode className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="truncate">QR Generator</span>
                </button>
              )}

              {showAdvancedTools && (
                <button
                  type="button"
                  id="btn-inventory-autodelete-duplicates"
                  onClick={() => openDeduplicateModal(duplicateGroups.length > 0 ? 'auto' : 'manual')}
                  className={`font-semibold px-3 py-2 rounded-xl text-xs transition flex items-center justify-between gap-1.5 cursor-pointer border whitespace-nowrap ${
                    duplicateGroups.length > 0
                      ? 'bg-amber-950/60 hover:bg-amber-900/70 border-amber-600/60 text-amber-200'
                      : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Trash2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">Auto Delete Duplicates</span>
                  </span>
                  {duplicateGroups.length > 0 && (
                    <span className="bg-amber-500 text-slate-950 text-[10px] font-bold px-1.5 rounded font-mono tabular-nums shrink-0">
                      {duplicateGroups.length}
                    </span>
                  )}
                </button>
              )}

              {showAdvancedTools && showImageUI && (
                <button
                  type="button"
                  id="btn-inventory-fix-photos"
                  onClick={handleFixAllRepeatedPhotos}
                  disabled={totalItemsWithRepeatedPhotos === 0}
                  className={`font-semibold px-3 py-2 rounded-xl text-xs transition flex items-center justify-between gap-1.5 border whitespace-nowrap ${
                    totalItemsWithRepeatedPhotos > 0
                      ? 'bg-purple-950/60 hover:bg-purple-900/70 border-purple-500/60 text-purple-200 cursor-pointer'
                      : 'bg-slate-950 border-slate-800 text-slate-500 cursor-default'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <ImageIcon className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    <span className="truncate">Fix Repeated Photos</span>
                  </span>
                  {totalItemsWithRepeatedPhotos > 0 && (
                    <span className="bg-purple-500 text-white text-[10px] font-bold px-1.5 rounded font-mono tabular-nums shrink-0">
                      {totalItemsWithRepeatedPhotos}
                    </span>
                  )}
                </button>
              )}

              {showAdvancedTools && canBulkEditInventory && canViewProfit && (
                <button
                  type="button"
                  id="btn-inventory-auditor"
                  onClick={() => setShowInventoryAuditorModal(true)}
                  className={`font-semibold px-3 py-2 rounded-xl text-xs transition flex items-center justify-between gap-1.5 cursor-pointer border whitespace-nowrap ${
                    lossMakingProductsCount > 0
                      ? 'bg-rose-950/60 hover:bg-rose-900/70 border-rose-500/60 text-rose-200'
                      : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-emerald-300'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <ShieldAlert className={`w-3.5 h-3.5 shrink-0 ${lossMakingProductsCount > 0 ? 'text-rose-400' : 'text-emerald-400'}`} />
                    <span className="truncate">Inventory Auditor</span>
                  </span>
                  {lossMakingProductsCount > 0 && (
                    <span className="bg-rose-500 text-white text-[10px] font-bold px-1.5 rounded font-mono tabular-nums shrink-0">
                      {lossMakingProductsCount}
                    </span>
                  )}
                </button>
              )}

              {showBarcodeUI && (
                <button
                  type="button"
                  id="btn-inventory-open-scan-history-modal"
                  onClick={() => setShowScanHistoryModal(true)}
                  className="bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-800 font-semibold px-3 py-2 rounded-xl text-xs transition flex items-center justify-between gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <QrCode className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="truncate">QR Scan Log</span>
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                    {scanLogs.length}
                  </span>
                </button>
              )}

              {showAdvancedTools && (
                <button
                  type="button"
                  id="btn-inventory-predictive-restock"
                  onClick={() => setShowPredictiveRestockModal(true)}
                  className="bg-slate-950 hover:bg-slate-800 text-indigo-300 border border-slate-800 font-semibold px-3 py-2 rounded-xl text-xs transition flex items-center justify-between gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">Predictive Restock</span>
                  </span>
                  {criticalRestockCount > 0 && (
                    <span className="bg-rose-500 text-white text-[10px] font-bold px-1.5 rounded font-mono tabular-nums shrink-0">
                      {criticalRestockCount}
                    </span>
                  )}
                </button>
              )}

              {hasWorkerPermission(currentUser, 'canAddNewProducts') && (
                <>
                  <button
                    type="button"
                    id="btn-inventory-receipt-scan"
                    onClick={() => setShowReceiptScanModal(true)}
                    className="bg-slate-950 hover:bg-slate-800 text-purple-300 border border-slate-800 font-semibold px-3 py-2 rounded-xl text-xs transition flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    <span className="truncate">AI Scan Receipt</span>
                  </button>

                  <button
                    type="button"
                    id="btn-inventory-gallery-auto-add"
                    onClick={() => {
                      setShowAiScanModal(true);
                      galleryInputRef.current?.click();
                    }}
                    className="bg-slate-950 hover:bg-slate-800 text-teal-300 border border-slate-800 font-semibold px-3 py-2 rounded-xl text-xs transition flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Smartphone className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                    <span className="truncate">Phone Gallery (AI)</span>
                  </button>
                </>
              )}

              {onOpenCategoryManager && (
                <button
                  type="button"
                  onClick={onOpenCategoryManager}
                  className="bg-slate-950 hover:bg-slate-800 text-sky-300 border border-slate-800 font-semibold px-3 py-2 rounded-xl text-xs transition flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="truncate">Manage Categories</span>
                </button>
              )}
            </div>

            {/* Extra View Switchers */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80 text-[11px]">
              <span className="text-slate-400 font-semibold mr-1">Views:</span>
              {showAdvancedTools && canViewProfit && (
                <button
                  type="button"
                  onClick={() => {
                    setInventoryViewMode('excel');
                    setShowMoreToolsDrawer(false);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                    inventoryViewMode === 'excel'
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel Grid</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setInventoryViewMode('grouped');
                  setShowMoreToolsDrawer(false);
                }}
                className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                  inventoryViewMode === 'grouped'
                    ? 'bg-sky-600 text-white border-sky-500'
                    : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                }`}
              >
                <FolderTree className="w-3.5 h-3.5" />
                <span>Grouped Hierarchy</span>
              </button>
              {showBarcodeUI && (
                <button
                  type="button"
                  id="btn-inventory-tab-scan-history"
                  onClick={() => {
                    setInventoryViewMode('scan_history');
                    setShowMoreToolsDrawer(false);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                    inventoryViewMode === 'scan_history'
                      ? 'bg-sky-600 text-white border-sky-500'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>QR Scan History</span>
                </button>
              )}
              {showAdvancedTools && canViewProfit && (
                <button
                  type="button"
                  id="btn-inventory-tab-heatmap"
                  onClick={() => {
                    setInventoryViewMode('heatmap');
                    setShowMoreToolsDrawer(false);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                    inventoryViewMode === 'heatmap'
                      ? 'bg-amber-600 text-white border-amber-500'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  <span>Density Heatmap</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Transient Staged AI Draft Items Banner (only shown when user has active scanned drafts) */}
      {draftItems.length > 0 && (
        <div className="bg-slate-900 border-2 border-emerald-500/70 p-4 rounded-2xl shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center font-bold shrink-0">
                <Sparkles className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-white">
                  Staged AI Scanned Draft Items ({draftItems.length})
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Extracted items are staged locally. Save to sync all to inventory.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleCommitDraftItems}
                disabled={isCommittingDrafts}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs rounded-xl shadow flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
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
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-rose-400 font-bold text-xs rounded-xl border border-slate-700 transition cursor-pointer"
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
                className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex items-start gap-3 relative"
              >
                {showImageUI && (
                  <div
                    onClick={() => {
                      if (item.imageUrl) {
                        setPreviewImage({ url: item.imageUrl, title: item.name });
                      }
                    }}
                    className="w-12 h-12 rounded-lg bg-slate-900 border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center cursor-pointer"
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
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftItems((prev) => prev.map((d) => (d.id === item.id ? { ...d, name: val } : d)));
                    }}
                    placeholder="Product / item name..."
                    className="w-full bg-slate-900 border border-slate-700 focus:border-emerald-500 rounded-lg px-2 py-1 text-xs font-bold text-slate-100 focus:outline-none"
                  />
                  <div className="flex items-center gap-1.5 text-[10px]">
                    <span className="text-sky-300 font-mono truncate">{item.category}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-400 font-mono">{symbol}</span>
                    <input
                      type="number"
                      value={item.sellingPrice || ''}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setDraftItems((prev) => prev.map((d) => (d.id === item.id ? { ...d, sellingPrice: val } : d)));
                      }}
                      className="w-16 bg-slate-900 border border-slate-700 focus:border-emerald-500 rounded px-1.5 py-0.5 font-mono text-emerald-400 font-extrabold focus:outline-none"
                    />
                  </div>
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

      {/* Auto-Add / Batch Action Toast Banner (only shown transiently when active) */}
      {autoAddSuccessToast && (
        <div className="bg-slate-900 border border-emerald-500/70 p-3 rounded-2xl shadow-lg flex items-center justify-between gap-3 text-emerald-300 font-bold text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{autoAddSuccessToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setAutoAddSuccessToast(null)}
            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs transition cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 3. Immediate Search, Category Selector, View Toggle (Cards / Table) & Collapsible Insights Drawer */}
      <div className="bg-slate-900 border border-slate-800 p-3 rounded-2xl space-y-2.5 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center gap-2">
          {/* Search Input */}
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder={showBarcodeUI ? "Search Name, SKU, QR Code, Category..." : "Search Name, SKU, Category..."}
              value={searchTerm}
              onFocus={() => {
                setIsSearchFocused(true);
                if (searchTerm.trim()) setShowQuickSearchDropdown(true);
              }}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setShowQuickSearchDropdown(true);
              }}
              className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs pl-9 pr-9 py-2.5 rounded-xl focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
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
                className="absolute top-full left-0 right-0 mt-2 bg-slate-900 border border-slate-700 rounded-2xl z-50 overflow-hidden"
              >
                <div className="p-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-slate-200">
                    <Search className="w-3.5 h-3.5 text-sky-400" />
                    <span>Search Results ({filteredProducts.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowQuickSearchDropdown(false)}
                    className="text-[11px] text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    Close (Esc)
                  </button>
                </div>

                {filteredProducts.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-400 space-y-2">
                    <p>No products matching &quot;{searchTerm}&quot; in current filters</p>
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
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-800 p-1">
                    {filteredProducts.slice(0, 6).map((p) => {
                      const isOut = p.stockQuantity <= 0;
                      const isLow = p.stockQuantity <= p.minStockAlert;

                      return (
                        <div
                          key={p.id}
                          className="p-2.5 hover:bg-slate-800 rounded-xl flex items-center justify-between gap-3 group cursor-pointer"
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
                                <img
                                  src={p.imageUrl}
                                  alt={p.name}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-9 h-9 rounded-lg object-cover bg-slate-950 shrink-0 border border-slate-800 block"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                                  <Package className="w-4 h-4" />
                                </div>
                              )
                            )}
                            <div className="min-w-0">
                              <div className="font-bold text-slate-100 text-xs truncate">{p.name}</div>
                              <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono flex-wrap">
                                <span>{p.sku}</span>
                                <span aria-hidden="true">·</span>
                                <span className="text-sky-300">{p.category}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <div className="text-right font-mono tabular-nums">
                              <div className="font-bold text-xs text-sky-400">
                                {formatMoney(p.sellingPrice)}
                              </div>
                              <div className="text-[10px]">
                                {isOut ? (
                                  <span className="text-rose-400 font-bold">0 (Out)</span>
                                ) : isLow ? (
                                  <span className="text-amber-400 font-bold">{p.stockQuantity} {p.unit}</span>
                                ) : (
                                  <span className="text-emerald-400 font-bold">{p.stockQuantity} {p.unit}</span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowQuickSearchDropdown(false);
                                handleOpenEditModal(p);
                              }}
                              className="px-2 py-1 bg-slate-800 hover:bg-amber-600 hover:text-white text-slate-300 rounded-lg text-[10px] font-bold transition cursor-pointer"
                            >
                              Edit
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Category Selector + Cards / Table Toggle */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <select
              aria-label="Filter by category"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setSelectedSubcategory('All');
              }}
              className="flex-1 min-w-[165px] md:w-52 bg-slate-950 border border-slate-800 text-slate-200 text-xs font-medium px-2.5 sm:px-3 py-2.5 rounded-xl focus:outline-none focus:border-sky-500"
            >
              <option value="All">All Categories ({consolidatedCategories.length})</option>
              {consolidatedCategories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            {/* Compact View Toggle: Cards / Table */}
            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 shrink-0 ml-auto">
              <button
                type="button"
                id="btn-inventory-tab-cards"
                onClick={() => setInventoryViewMode('cards')}
                className={`px-2 sm:px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 sm:gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  inventoryViewMode === 'cards'
                    ? 'bg-sky-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                <span>Cards</span>
              </button>

              <button
                type="button"
                id="btn-inventory-tab-standard"
                onClick={() => setInventoryViewMode('standard')}
                className={`px-2 sm:px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 sm:gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  inventoryViewMode === 'standard'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5 shrink-0" />
                <span>Table</span>
              </button>
            </div>
          </div>
        </div>

        {/* Collapsible Insights & Advanced Filters Trigger Row */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs">
          <button
            type="button"
            id="btn-inventory-insights-drawer"
            onClick={() => setShowInsightsDrawer((prev) => !prev)}
            aria-expanded={showInsightsDrawer}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl font-semibold border transition cursor-pointer whitespace-nowrap ${
              showInsightsDrawer || insightsBadgeCount > 0
                ? 'bg-slate-800 border-sky-500/50 text-sky-300'
                : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-slate-300'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>Insights &amp; Advanced Filters</span>
            {insightsBadgeCount > 0 && (
              <span className="bg-sky-500 text-slate-950 px-1.5 rounded text-[10px] font-bold font-mono tabular-nums">
                {insightsBadgeCount}
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                showInsightsDrawer ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div ref={itemListTopRef} className="flex items-center gap-2 text-[11px] text-slate-400 ml-auto scroll-mt-4">
            {hasAnyActiveFilter && (
              <button
                type="button"
                onClick={handleResetAllSearchAndFilters}
                className="px-2.5 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-300 font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Show All</span>
              </button>
            )}
            <span className="font-mono tabular-nums whitespace-nowrap">
              {filteredProducts.length}/{inventoryStockCounts.allCount}
            </span>
          </div>
        </div>

        {/* 2B. Collapsible Insights & Advanced Filters Drawer (Collapsed by Default) */}
        {showInsightsDrawer && (
          <div className="pt-3 border-t border-slate-800 space-y-4">
            {/* Advanced Filters Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-slate-950 border border-slate-800 rounded-xl p-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Subcategory
                </label>
                <select
                  value={selectedSubcategory}
                  onChange={(e) => setSelectedSubcategory(e.target.value)}
                  disabled={selectedCategory === 'All'}
                  className="w-full bg-slate-900 border border-slate-700 text-white text-xs px-2.5 py-1.5 rounded-lg focus:outline-none focus:border-sky-500 disabled:opacity-50"
                >
                  <option value="All">All Subcategories</option>
                  {availableSubcategories.map((sub: string) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
                  <Truck className="w-3 h-3 text-sky-400" />
                  <span>Supplier</span>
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

              {(showExpiryUI && expiringSummary.total > 0) || onOpenCategoryManager ? (
                <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                  {showExpiryUI && expiringSummary.total > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowExpiringOnly((prev) => !prev)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer ${
                        showExpiringOnly
                          ? 'bg-rose-500 text-white shadow'
                          : 'bg-rose-950/70 text-rose-300 hover:bg-rose-900/70 border border-rose-500/40'
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>
                        Expiry Alerts ({expiringSummary.expired} Expired / {expiringSummary.expiringSoon} Soon)
                      </span>
                    </button>
                  )}

                  {onOpenCategoryManager && (
                    <button
                      type="button"
                      onClick={onOpenCategoryManager}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition bg-slate-900 hover:bg-slate-800 text-sky-400 border border-slate-700 cursor-pointer ml-auto"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Manage Categories &amp; Subcategories</span>
                    </button>
                  )}
                </div>
              ) : null}
            </div>

            {/* Sales Performance Cards (Top Performer, Lower Sold, Volume Driver, High Margin, Unranked; Owner/Admin only) */}
            {canViewProfit && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Performance Insights
                </span>
                <div className="flex items-center gap-2">
                  {performanceFilter !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setPerformanceFilter('All')}
                      className="text-[11px] text-rose-400 hover:text-rose-300 font-semibold cursor-pointer"
                    >
                      Clear Tier
                    </button>
                  )}
                  {showAdvancedTools && (
                    <button
                      type="button"
                      id="btn-inventory-quick-heatmap"
                      onClick={() => {
                        setInventoryViewMode('heatmap');
                        setShowInsightsDrawer(false);
                      }}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 cursor-pointer"
                    >
                      <Flame className="w-3.5 h-3.5 text-amber-400" />
                      <span>Density Heatmap</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPerformanceFilter(performanceFilter === 'high_sales_high_profit' ? 'All' : 'high_sales_high_profit')}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    performanceFilter === 'high_sales_high_profit'
                      ? 'bg-emerald-950/70 border-emerald-400 ring-1 ring-emerald-500/40'
                      : 'bg-slate-950 border-slate-800 hover:border-emerald-500/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-emerald-300">
                    <span className="inline-flex items-center gap-1">
                      <Star className="w-3 h-3 fill-emerald-400 text-emerald-400" /> Top Performer
                    </span>
                    <span className="font-mono tabular-nums text-[10px] text-emerald-400">
                      {performanceSummary.highSalesHighProfitUnits} sold
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-1">
                    <span className="text-lg font-extrabold font-mono tabular-nums text-white">
                      {performanceSummary.highSalesHighProfitCount}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono tabular-nums truncate">
                      {formatMoney(performanceSummary.highSalesHighProfitProfit)}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPerformanceFilter(performanceFilter === 'low_sales' ? 'All' : 'low_sales')}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    performanceFilter === 'low_sales'
                      ? 'bg-amber-950/70 border-amber-400 ring-1 ring-amber-500/40'
                      : 'bg-slate-950 border-slate-800 hover:border-amber-500/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-amber-300">
                    <span className="inline-flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 text-amber-400" /> Lower Sold
                    </span>
                    <span className="font-mono text-[10px] text-amber-400">Slow</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-1">
                    <span className="text-lg font-extrabold font-mono tabular-nums text-white">
                      {performanceSummary.lowSalesLowProfitCount + performanceSummary.lowSalesHighProfitCount}
                    </span>
                    <span className="text-[10px] text-slate-400">Low velocity</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPerformanceFilter(performanceFilter === 'high_sales_low_profit' ? 'All' : 'high_sales_low_profit')}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    performanceFilter === 'high_sales_low_profit'
                      ? 'bg-sky-950/70 border-sky-400 ring-1 ring-sky-500/40'
                      : 'bg-slate-950 border-slate-800 hover:border-sky-500/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-sky-300">
                    <span className="inline-flex items-center gap-1">
                      <Zap className="w-3 h-3 text-sky-400" /> Volume Driver
                    </span>
                    <span className="font-mono text-[10px] text-sky-400">Fast</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-1">
                    <span className="text-lg font-extrabold font-mono tabular-nums text-white">
                      {performanceSummary.highSalesLowProfitCount}
                    </span>
                    <span className="text-[10px] text-slate-400">High turnover</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPerformanceFilter(performanceFilter === 'low_sales_high_profit' ? 'All' : 'low_sales_high_profit')}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    performanceFilter === 'low_sales_high_profit'
                      ? 'bg-purple-950/70 border-purple-400 ring-1 ring-purple-500/40'
                      : 'bg-slate-950 border-slate-800 hover:border-purple-500/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-purple-300">
                    <span className="inline-flex items-center gap-1">
                      <Gem className="w-3 h-3 text-purple-400" /> High Margin
                    </span>
                    <span className="font-mono text-[10px] text-purple-400">Margin</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-1">
                    <span className="text-lg font-extrabold font-mono tabular-nums text-white">
                      {performanceSummary.lowSalesHighProfitCount}
                    </span>
                    <span className="text-[10px] text-slate-400">High profit/unit</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPerformanceFilter(performanceFilter === 'unranked_no_sales' ? 'All' : 'unranked_no_sales')}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    performanceFilter === 'unranked_no_sales'
                      ? 'bg-slate-800 border-slate-400 ring-1 ring-slate-500/40'
                      : 'bg-slate-950 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <Package className="w-3 h-3 text-slate-400" /> Unranked
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">0 sold</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-1">
                    <span className="text-lg font-extrabold font-mono tabular-nums text-white">
                      {performanceSummary.unrankedCount}
                    </span>
                    <span className="text-[10px] text-slate-400">No sales yet</span>
                  </div>
                </button>
              </div>
            </div>
            )}

            {/* Low Stock Trends Visual Dashboard (inside collapsed Insights drawer) */}
            <LowStockTrendsCard
              products={products}
              onSelectProduct={(prod) => handleOpenEditModal(prod)}
              onViewLowStockOnly={() => {
                setShowOutOfStockOnly(false);
                setShowLowStockOnly(true);
                setShowInsightsDrawer(false);
              }}
              onOpenRestockCenter={showAdvancedTools ? () => setShowPredictiveRestockModal(true) : undefined}
              activeLowStockFilter={showLowStockOnly}
            />
          </div>
        )}
      </div>

      {/* Cross-Category Search Match Helper (only shown when user searches inside a category and hits exist elsewhere) */}
      {searchTerm.trim() !== '' && selectedCategory !== 'All' && (() => {
        const otherMatchesCount = globalSearchMatches.filter((p) => p.category !== selectedCategory).length;
        if (otherMatchesCount === 0) return null;
        return (
          <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-amber-200">
            <span>
              Found <strong>{otherMatchesCount}</strong> matching {otherMatchesCount === 1 ? 'item' : 'items'} outside &quot;{selectedCategory}&quot;.
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSelectedSubcategory('All');
              }}
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition cursor-pointer shrink-0"
            >
              Show All Categories ({globalSearchMatches.length})
            </button>
          </div>
        );
      })()}

      {canViewProfit && inventoryViewMode === 'excel' ? (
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
      ) : canViewProfit && inventoryViewMode === 'heatmap' ? (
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
            <div className="sticky top-2 z-30 bg-slate-900 border border-sky-500/60 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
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
                            <strong className="text-emerald-400">
                              {canViewStockQty ? `${totalCatStock.toLocaleString()} units` : 'Hidden'}
                            </strong>
                            {canSeeCost && (
                              <>
                                {' '}• Value:{' '}
                                <strong className="text-sky-300">
                                  {canViewStockQty ? formatMoney(totalCatValue) : 'Hidden'}
                                </strong>
                              </>
                            )}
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
                                <span>Stock: <strong className="text-emerald-400">{canViewStockQty ? `${subStockTotal} pcs` : 'Hidden'}</strong></span>
                                {canSeeCost && (
                                  <span>Valuation: <strong className="text-sky-300">{canViewStockQty ? formatMoney(subValuation) : 'Hidden'}</strong></span>
                                )}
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
                                    {showBarcodeUI && <th className="p-2.5">QR Code</th>}
                                    {canSeeCost && <th className="p-2.5 text-right">Cost Price</th>}
                                    <th className="p-2.5 text-right">Selling Price</th>
                                    {canViewProfit && <th className="p-2.5 text-center">Margin %</th>}
                                    {canViewProfit && <th className="p-2.5 text-center">Sales & Profit Tier</th>}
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
                                            <div className="flex items-center gap-1.5">
                                              <span className="truncate max-w-[110px]">{p.barcode || p.sku}</span>
                                              <button
                                                type="button"
                                                onClick={() => setQrModalProduct(p)}
                                                title="Preview & Print QR Code"
                                                className="p-1 hover:bg-slate-800 text-sky-400 hover:text-sky-300 rounded transition cursor-pointer shrink-0"
                                              >
                                                <QrCode className="w-3.5 h-3.5" />
                                              </button>
                                            </div>
                                          </td>
                                        )}
                                        {canSeeCost && (
                                          <td className="p-2.5 text-right font-mono text-slate-400">
                                            {formatMoney(p.costPrice, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                          </td>
                                        )}
                                        <td className="p-2.5 text-right font-mono font-bold text-sky-400">
                                          <div>
                                            {formatMoney(p.sellingPrice, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                          </div>
                                          {showWholesaleUI && Number(p.wholesalePrice) > 0 && (
                                            <div className="text-[10px] text-amber-300 font-mono">
                                              WS: {formatMoney(Number(p.wholesalePrice), { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                            </div>
                                          )}
                                          {canSeeCost && p.costPrice > 0 && p.sellingPrice > 0 && p.sellingPrice < p.costPrice && (
                                            <span className="inline-block mt-0.5 text-[9px] px-1.5 py-0.2 rounded bg-rose-950 text-rose-300 border border-rose-500/40 font-bold">
                                              Below Cost
                                            </span>
                                          )}
                                        </td>
                                        {canViewProfit && (
                                          <td className="p-2.5 text-center font-mono font-bold text-[11px]">
                                            <span className={`px-2 py-0.5 rounded border text-[10px] ${marginInfo.badgeBg} ${marginInfo.badgeText} ${marginInfo.badgeBorder}`}>
                                              {marginInfo.marginPercent.toFixed(1)}%
                                            </span>
                                          </td>
                                        )}
                                        {canViewProfit && (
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
                                        )}
                                        <td className="p-2.5 text-center">
                                          {!canViewStockQty ? (
                                            <span className="bg-slate-800 text-slate-400 border border-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">
                                              Hidden
                                            </span>
                                          ) : (
                                            <div className="space-y-1">
                                              <span
                                                className={`px-2 py-0.5 rounded text-[10px] font-bold inline-block ${
                                                  isOut
                                                    ? 'bg-rose-950 text-rose-300 border border-rose-800 font-extrabold'
                                                    : isLow
                                                    ? 'bg-amber-950 text-amber-300 border border-amber-800 font-extrabold'
                                                    : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                                }`}
                                              >
                                                {isOut ? 'OUT OF STOCK' : isLow ? `LOW (${p.stockQuantity} ${p.unit})` : `${p.stockQuantity} ${p.unit}`}
                                              </span>
                                              {(() => {
                                                const mv = movementMap[p.id];
                                                if (!mv) return null;
                                                return (
                                                  <div className="text-[9px] font-mono tabular-nums text-slate-400 flex items-center justify-center gap-1.5">
                                                    <span className="text-emerald-400">IN {mv.inQty}</span>
                                                    <span>·</span>
                                                    <span className="text-sky-400">OUT {mv.outQty}</span>
                                                    <span>·</span>
                                                    <span className="text-rose-400">BAD {mv.badQty}</span>
                                                  </div>
                                                );
                                              })()}
                                            </div>
                                          )}
                                        </td>
                                        <td className="p-2.5 text-right">
                                          <div className="flex items-center justify-end gap-1">
                                            {onViewProductHistory && (
                                              <button
                                                type="button"
                                                onClick={() => onViewProductHistory(p)}
                                                title="Product History & Analysis"
                                                className="p-1.5 hover:bg-slate-800 text-slate-300 hover:text-sky-400 rounded transition cursor-pointer"
                                              >
                                                <History className="w-3.5 h-3.5" />
                                              </button>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() => setActionSheetProduct(p)}
                                              aria-label={`Manage ${p.name}`}
                                              title={`Manage ${p.name}`}
                                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center hover:bg-slate-800 text-slate-300 hover:text-white rounded-lg transition cursor-pointer"
                                            >
                                              <MoreVertical className="w-4 h-4" />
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
          <div className="bg-slate-900 border border-slate-800 px-3.5 py-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2 flex-wrap relative" ref={itemListMenuRef}>
              <button
                type="button"
                id="btn-cards-list-downward-menu"
                onClick={() => setShowItemListQuickMenu((prev) => !prev)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-sky-500/40 text-slate-100 font-bold transition-colors cursor-pointer"
                title="Open item count & page selector without scrolling down"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-sky-400" />
                <span>
                  Item List: {filteredProducts.length === 0 ? 0 : startIndex + 1}–
                  {itemsPerPage > 0 ? Math.min(startIndex + itemsPerPage, filteredProducts.length) : filteredProducts.length}{' '}
                  of {filteredProducts.length}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-sky-950 text-sky-300 font-mono text-[10px]">
                  {itemsPerPage === 0 ? 'All' : `${itemsPerPage}/pg`}
                </span>
                <ChevronDown className={`w-4 h-4 text-sky-400 ${showItemListQuickMenu ? 'rotate-180' : ''}`} />
              </button>

              {showItemListQuickMenu && (
                <div className="absolute top-full left-0 mt-2 w-72 bg-slate-900 border border-slate-700 rounded-2xl z-40 p-3 space-y-3">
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

            <div className="flex flex-wrap items-center gap-2 ml-auto shrink-0">
              {itemsPerPage > 0 && totalPages > 1 && (
                <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 shrink-0">
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 disabled:opacity-40 transition cursor-pointer"
                    title="Previous Page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2 font-mono font-bold text-slate-200 text-[11px] whitespace-nowrap">
                    Page {safeCurrentPage}/{totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 disabled:opacity-40 transition cursor-pointer"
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
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 hover:text-white border border-sky-500/40 font-bold text-xs transition cursor-pointer whitespace-nowrap shrink-0"
                title="Jump down past the cards to bottom controls"
              >
                <ArrowDown className="w-3.5 h-3.5 shrink-0" />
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
                  Try checking spelling, or searching by SKU, QR code, capacity/size, or supplier.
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
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 items-stretch min-w-0">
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
                    className={`relative bg-slate-800 border rounded-2xl overflow-hidden flex flex-col justify-between min-w-0 group ${
                      isCardSelected
                        ? 'border-sky-400'
                        : isNewest
                        ? 'border-sky-500'
                        : 'border-slate-700 hover:border-slate-600'
                    } ${perf ? perf.accentBorderLeft : ''}`}
                  >
                    {/* Card Top: Image (when enabled) & Status Badges */}
                    {showImageUI ? (
                      <div className="relative w-full aspect-square bg-slate-900 flex items-center justify-center overflow-hidden border-b border-slate-700 shrink-0">
                        {canBulkEditInventory && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleProductSelection(p.id);
                            }}
                            aria-label={isCardSelected ? `Deselect ${p.name}` : `Select ${p.name}`}
                            className={`absolute top-2.5 right-2.5 z-30 w-8 h-8 rounded-xl border flex items-center justify-center cursor-pointer ${
                              isCardSelected
                                ? 'bg-sky-500 border-sky-300 text-slate-950'
                                : isBulkSelectMode
                                ? 'bg-slate-900 border-slate-500 text-slate-300 hover:border-sky-400'
                                : 'bg-slate-900 border-slate-600 text-slate-300 hidden sm:flex sm:group-hover:flex hover:border-sky-400'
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
                            <span className="bg-sky-500 text-slate-950 font-black text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-md border border-sky-300 flex items-center gap-1">
                              <Sparkles className="w-3 h-3 fill-slate-950" /> New Arrival
                            </span>
                          </div>
                        )}
                        {p.imageUrl ? (
                          <>
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover block"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => setPreviewImage({ url: p.imageUrl!, title: p.name })}
                              className="hidden sm:flex absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white border border-slate-700 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                              title="Preview Full Image"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <div className="flex flex-col items-center justify-center text-slate-500">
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
                          {!canViewStockQty ? (
                            <span className="bg-slate-900 text-slate-300 border border-slate-700 px-2 py-0.5 rounded-md text-[10px] font-bold">
                              Stock: Hidden
                            </span>
                          ) : isOut ? (
                            <span className="bg-rose-950 text-rose-300 border border-rose-700 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider">
                              Out of Stock
                            </span>
                          ) : isLow ? (
                            <span className="bg-amber-950 text-amber-300 border border-amber-700 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 text-amber-400" />
                              Low Stock ({p.stockQuantity} {p.unit})
                            </span>
                          ) : (
                            <span className="bg-emerald-950 text-emerald-300 border border-emerald-700 px-2 py-0.5 rounded-md text-[10px] font-bold">
                              {p.stockQuantity} {p.unit} in stock
                            </span>
                          )}

                          {canViewProfit && perf && perf.tier !== 'unranked_no_sales' && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold border ${perf.badgeBg} ${perf.badgeText} ${perf.badgeBorder}`}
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
                      <div className="p-3 bg-slate-900 border-b border-slate-700 flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {!canViewStockQty ? (
                            <span className="bg-slate-950 text-slate-400 border border-slate-700 px-2 py-0.5 rounded-full text-[10px] font-bold">
                              Stock: Hidden
                            </span>
                          ) : isOut ? (
                            <span className="bg-rose-950 text-rose-300 border border-rose-700 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider">
                              Out of Stock
                            </span>
                          ) : isLow ? (
                            <span className="bg-amber-950 text-amber-300 border border-amber-700 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 text-amber-400" />
                              Low Stock ({p.stockQuantity} {p.unit})
                            </span>
                          ) : (
                            <span className="bg-emerald-950 text-emerald-300 border border-emerald-700 px-2 py-0.5 rounded-full text-[10px] font-bold">
                              {p.stockQuantity} {p.unit} in stock
                            </span>
                          )}
                          {isNewest && (
                            <span className="bg-sky-500 text-slate-950 font-black text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full flex items-center gap-1">
                              <Sparkles className="w-3 h-3 fill-slate-950" /> New
                            </span>
                          )}
                          {canViewProfit && perf && perf.tier !== 'unranked_no_sales' && (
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
                            className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                              isCardSelected
                                ? 'bg-sky-500 border-sky-300 text-slate-950'
                                : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-sky-400'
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
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3 min-w-0">
                      <div className="min-w-0">
                        {/* Category & Variant */}
                        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1 min-w-0">
                          <span className="text-sky-400 font-semibold truncate max-w-[140px]">
                            {p.category} {p.subcategory ? `› ${p.subcategory}` : ''}
                          </span>
                          {p.sizeCapacity && (
                            <span className="bg-slate-950 border border-slate-800 px-1.5 py-0.5 rounded text-[10px] font-mono text-slate-300 shrink-0">
                              {p.sizeCapacity}
                            </span>
                          )}
                        </div>

                        {/* Title */}
                        <h3 className="font-bold text-white text-sm leading-snug line-clamp-2 break-words" title={p.name}>
                          {p.name}
                        </h3>

                        {/* SKU & QR Code */}
                        <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400 mt-1 flex-wrap">
                          <span className="truncate">SKU: <strong className="text-slate-300">{p.sku}</strong></span>
                          {showBarcodeUI && (
                            <>
                              <span>•</span>
                              <button
                                type="button"
                                onClick={() => setQrModalProduct(p)}
                                className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 hover:underline truncate cursor-pointer"
                                title="View or print QR code"
                              >
                                <QrCode className="w-3 h-3 shrink-0" />
                                <span className="truncate">QR: <strong>{p.barcode || p.sku}</strong></span>
                              </button>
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

                      {/* Pricing & Stock Movement Stats (BP, SP, IN, OUT, BAD, BALANCE) */}
                      {(() => {
                        const mv = movementMap[p.id] || {
                          inQty: 0,
                          outQty: 0,
                          badQty: 0,
                          balance: Number(p.stockQuantity ?? p.stock ?? 0) || 0,
                        };
                        return (
                          <div className="bg-slate-900 border border-slate-700 rounded-xl p-2.5 space-y-2">
                            <div className="grid grid-cols-2 gap-2 items-start">
                              {canSeeCost ? (
                                <div>
                                  <span className="text-[10px] text-slate-400 font-mono block">BP (Buying)</span>
                                  <span className="text-xs font-bold font-mono tabular-nums text-slate-200">
                                    {formatMoney(p.costPrice)}
                                  </span>
                                </div>
                              ) : (
                                <div>
                                  <span className="text-[10px] text-slate-400 font-mono block">Unit</span>
                                  <span className="text-xs font-bold font-mono text-slate-300">
                                    {p.unit || 'pcs'}
                                  </span>
                                </div>
                              )}
                              <div className="text-right">
                                <span className="text-[10px] text-slate-400 font-mono block">SP (Selling)</span>
                                <span
                                  className={`text-sm font-black font-mono tabular-nums ${
                                    canSeeCost && p.costPrice > 0 && p.sellingPrice < p.costPrice ? 'text-rose-400' : 'text-emerald-400'
                                  }`}
                                >
                                  {formatMoney(p.sellingPrice)}
                                </span>
                                {showWholesaleUI && Number(p.wholesalePrice) > 0 && (
                                  <div className="text-[10px] text-amber-300 font-mono font-bold">
                                    WS: {formatMoney(Number(p.wholesalePrice))}
                                  </div>
                                )}
                              </div>
                            </div>

                            {canSeeCost && p.costPrice > 0 && p.sellingPrice > 0 && p.sellingPrice < p.costPrice && (
                              <div className="text-[10px] font-bold text-rose-300">Below Cost!</div>
                            )}

                            <div className="grid grid-cols-4 gap-1 pt-2 border-t border-slate-800 text-center font-mono tabular-nums">
                              <div>
                                <span className="text-[9px] text-slate-400 block">IN</span>
                                <span className="text-[11px] font-bold text-emerald-400">{mv.inQty}</span>
                              </div>
                              <div>
                                <span className="text-[9px] text-slate-400 block">OUT</span>
                                <span className="text-[11px] font-bold text-sky-400">{mv.outQty}</span>
                              </div>
                              <div>
                                <span className="text-[9px] text-slate-400 block">BAD</span>
                                <span className="text-[11px] font-bold text-rose-400">{mv.badQty}</span>
                              </div>
                              <div>
                                <span className="text-[9px] text-slate-400 block">BALANCE</span>
                                <span className="text-[11px] font-bold text-white">
                                  {canViewStockQty ? mv.balance : '—'}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Actions Row with Three-Dot Sheet Trigger (⋮) */}
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center gap-1.5">
                          {canQuickRestock ? (
                            <button
                              type="button"
                              onClick={() => openQuickRestockModal(p)}
                              className="flex-1 min-h-[40px] py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                              title="Interactive Stock Adjustment / Quick Restock"
                            >
                              <Package className="w-4 h-4 shrink-0" />
                              <span className="truncate">+ Stock</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openQuickRestockModal(p)}
                              className="flex-1 min-h-[40px] py-2 px-3 rounded-xl bg-amber-950/50 hover:bg-amber-900/60 border border-amber-800/70 text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                              title="Owner PIN required for Quick Restock (+ Stock)"
                            >
                              <Lock className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">Owner PIN</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setActionSheetProduct(p)}
                            aria-label={`Open actions menu for ${p.name}`}
                            title={`Manage ${p.name}`}
                            className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-900 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between pt-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              if (onViewProductHistory) {
                                onViewProductHistory(p);
                              } else {
                                setLocalAuditProduct(p);
                              }
                            }}
                            className="font-semibold text-sky-400 hover:text-sky-300 flex items-center gap-1 transition cursor-pointer"
                            title="Open Product History & Analysis"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>History</span>
                          </button>

                          {canViewProfit && (
                            <span className="text-slate-400 font-mono text-[10px] tabular-nums">
                              {margin.marginPercent.toFixed(0)}% margin
                            </span>
                          )}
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

          <div className="flex flex-wrap items-center gap-2 ml-auto shrink-0">
            {itemsPerPage > 0 && totalPages > 1 && (
              <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 shrink-0">
                <button
                  type="button"
                  disabled={safeCurrentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 disabled:opacity-40 transition cursor-pointer"
                  title="Previous Page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 font-mono font-bold text-slate-200 text-[11px] whitespace-nowrap">
                  Page {safeCurrentPage}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={safeCurrentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 disabled:opacity-40 transition cursor-pointer"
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 hover:text-white border border-sky-500/40 font-bold text-xs transition cursor-pointer whitespace-nowrap shrink-0"
              title="Jump down past rows to bottom controls"
            >
              <ArrowDown className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Down</span>
            </button>
          </div>
        </div>

        {/* Mobile-Friendly Product Row List (< md) */}
        <div className="md:hidden divide-y divide-slate-800 flex-1">
          {paginatedProducts.length === 0 ? (
            <div className="p-8 text-center text-slate-400 space-y-3">
              <Package className="w-9 h-9 mx-auto text-slate-600" />
              <p className="font-bold text-slate-200 text-sm">
                {searchTerm.trim() ? `No items found matching "${searchTerm}"` : 'No products matching current filters'}
              </p>
              <button
                type="button"
                onClick={handleResetAllSearchAndFilters}
                className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Filters ({products.length})</span>
              </button>
            </div>
          ) : (
            paginatedProducts.map((p) => {
              const isLow = p.stockQuantity <= p.minStockAlert;
              const isOut = p.stockQuantity <= 0;
              const mv = movementMap[p.id] || {
                inQty: 0,
                outQty: 0,
                badQty: 0,
                balance: Number(p.stockQuantity ?? p.stock ?? 0) || 0,
              };
              const isRowSelected = selectedProductIds.has(p.id);
              return (
                <div
                  key={`mob-row-${p.id}`}
                  className={`p-3.5 space-y-2.5 transition ${isRowSelected ? 'bg-sky-950/30' : 'bg-slate-900'}`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {canBulkEditInventory && (
                        <input
                          type="checkbox"
                          checked={isRowSelected}
                          onChange={() => toggleProductSelection(p.id)}
                          aria-label={`Select ${p.name}`}
                          className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-sky-500 shrink-0 cursor-pointer"
                        />
                      )}
                      {showImageUI && (
                        <div className="w-11 h-11 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center shrink-0">
                          {p.imageUrl ? (
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Package className="w-5 h-5 text-slate-500" />
                          )}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (onViewProductHistory) {
                              onViewProductHistory(p);
                            } else {
                              setLocalAuditProduct(p);
                            }
                          }}
                          className="text-left font-bold text-sm text-white hover:text-sky-400 transition line-clamp-1 block w-full cursor-pointer"
                        >
                          {p.name}
                        </button>
                        <div className="text-[11px] text-slate-400 font-mono truncate">
                          {p.sku || 'No SKU'} · {p.category || 'General'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (onViewProductHistory) {
                            onViewProductHistory(p);
                          } else {
                            setLocalAuditProduct(p);
                          }
                        }}
                        title="Product History & Analysis"
                        aria-label={`View history for ${p.name}`}
                        className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-400 flex items-center justify-center cursor-pointer"
                      >
                        <History className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActionSheetProduct(p)}
                        aria-label={`Manage ${p.name}`}
                        title={`Manage ${p.name}`}
                        className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* BP, SP & IN / OUT / BAD / BALANCE Row */}
                  <div className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <div className="flex items-center gap-3">
                      {canSeeCost && (
                        <span className="text-slate-400">
                          BP <strong className="text-slate-200">{formatMoney(p.costPrice, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</strong>
                        </span>
                      )}
                      <span className="text-slate-400">
                        SP <strong className="text-emerald-400">{formatMoney(p.sellingPrice, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-emerald-400">IN {mv.inQty}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-sky-400">OUT {mv.outQty}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-rose-400">BAD {mv.badQty}</span>
                      <span className="text-slate-600">·</span>
                      <span
                        className={`font-bold ${
                          !canViewStockQty
                            ? 'text-slate-400'
                            : isOut
                            ? 'text-rose-400'
                            : isLow
                            ? 'text-amber-400'
                            : 'text-white'
                        }`}
                      >
                        BAL {canViewStockQty ? mv.balance : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden md:block overflow-x-auto flex-1">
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
                {showBarcodeUI && <th className="p-3.5">QR Code</th>}
                {canSeeCost && <th className="p-3.5 text-right">Cost Price</th>}
                <th className="p-3.5 text-right">Selling Price</th>
                {canViewProfit && <th className="p-3.5 text-center">Sales & Profit Tier</th>}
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
                          Try searching with fewer words, or search by SKU, QR code, or size/capacity.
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
                      {canSeeCost && (
                        <td className="p-3.5 text-right font-mono font-medium text-slate-400">
                          {formatMoney(p.costPrice, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                        </td>
                      )}

                      {/* Selling Price */}
                      <td className="p-3.5 text-right font-mono font-bold text-slate-100 text-sm">
                        <div>
                          {formatMoney(p.sellingPrice, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                        </div>
                        {showWholesaleUI && Number(p.wholesalePrice) > 0 && (
                          <div className="text-[10px] text-amber-300 font-mono">
                            WS: {formatMoney(Number(p.wholesalePrice), { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                          </div>
                        )}
                        {canSeeCost && p.costPrice > 0 && p.sellingPrice > 0 && p.sellingPrice < p.costPrice && (
                          <span className="inline-block mt-0.5 text-[9px] px-1.5 py-0.2 rounded bg-rose-950 text-rose-300 border border-rose-500/40 font-bold">
                            Below Cost
                          </span>
                        )}
                      </td>

                      {/* Sales & Profit Tier Badge */}
                      {canViewProfit && (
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
                      )}

                      {/* Stock Level & Movement Indicators (IN, OUT, BAD, BALANCE) */}
                      <td className="p-3.5 text-center">
                        {canViewStockQty ? (
                          <div className="space-y-1">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold font-mono tabular-nums ${
                                isOut
                                  ? 'bg-red-950/80 text-red-400 border border-red-800'
                                  : isLow
                                  ? 'bg-amber-950/80 text-amber-400 border border-amber-800'
                                  : 'bg-emerald-950/80 text-emerald-400 border border-emerald-800'
                              }`}
                            >
                              {isLow && <AlertTriangle className="w-3 h-3" />}
                              BAL {p.stockQuantity} {p.unit}
                            </span>
                            {(() => {
                              const mv = movementMap[p.id];
                              if (!mv) return null;
                              return (
                                <div className="text-[10px] font-mono tabular-nums text-slate-400 flex items-center justify-center gap-1.5">
                                  <span className="text-emerald-400">IN {mv.inQty}</span>
                                  <span>·</span>
                                  <span className="text-sky-400">OUT {mv.outQty}</span>
                                  <span>·</span>
                                  <span className="text-rose-400">BAD {mv.badQty}</span>
                                </div>
                              );
                            })()}
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-800 text-slate-400 border border-slate-700">
                            Hidden
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {onViewProductHistory && (
                            <button
                              type="button"
                              onClick={() => onViewProductHistory(p)}
                              title="Product History & Analysis"
                              className="p-2 hover:bg-slate-800 text-slate-300 hover:text-sky-400 rounded-lg transition cursor-pointer"
                            >
                              <History className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setActionSheetProduct(p)}
                            aria-label={`Manage ${p.name}`}
                            title={`Manage ${p.name}`}
                            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center hover:bg-slate-800 text-slate-300 hover:text-white rounded-lg transition cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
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
        </>
      )}

      {activeInventoryTab === 'offers' && (
        <OffersManagerPanel
          offers={offers}
          products={products}
          canManageOffers={canManageOffers}
          onAddOffer={(offer) => onAddOffer?.(offer)}
          onToggleOffer={(id) => onToggleOffer?.(id)}
          onDeleteOffer={(id) => onDeleteOffer?.(id)}
        />
      )}

      {activeInventoryTab === 'stock_counts' && canDoStockCounts && (
        <PhysicalStockCountView
          products={products}
          currentUser={currentUser}
          stockAudits={stockAudits}
          canPerformStockCount={canDoStockCounts}
          canViewStockQty={canViewStockQty}
          onApplyStockAdjustment={(updated, audit) => onApplyStockAdjustment?.(updated, audit)}
        />
      )}

      {activeInventoryTab === 'stock_logs' && canOpenStockLogsTab && (
        <StockLogsView
          logs={stockLogs}
          allUsers={allUsers}
          currentUser={currentUser}
          activeStoreId={activeStoreId}
          canViewAllStockLogs={canViewAllStockLogs}
        />
      )}

      {activeInventoryTab === 'bad_stock' && (
        <BadStockPanel
          badStockRecords={badStockRecords}
          products={products}
          currentUser={currentUser}
          canRecordBadStock={canRecordBadStock}
          canViewStockQty={canViewStockQty}
          onAddBadStock={(rec) => onAddBadStock?.(rec)}
          onDeleteBadStock={onDeleteBadStock}
        />
      )}

      {/* MODAL: ADD / EDIT PRODUCT (Shared with POS Quick-Add Flow) */}
      <AddEditProductModal
        isOpen={Boolean(showModal && editingProduct)}
        onClose={() => {
          setShowModal(false);
          setEditingProduct(null);
          setProductFormError(null);
          setAiModalReview(null);
          setAiIdentifyError(null);
          setAiIdentifyResult(null);
        }}
        products={products}
        categories={categories}
        suppliers={suppliers}
        currentUser={currentUser}
        activeStoreId={activeStoreId}
        businessType={businessType}
        businessTypes={businessTypes}
        customBusinessLines={customBusinessLines}
        initialProduct={editingProduct}
        defaultSupplierId={selectedScanSupplierId}
        onSaveProduct={(savedProd) => {
          onSaveProduct(savedProd);
          setShowModal(false);
          setEditingProduct(null);
        }}
        onAddSupplier={(sup) => {
          if (onAddSupplier) onAddSupplier(sup);
          setSelectedScanSupplierId(sup.id);
        }}
        onAddRestock={onAddRestock}
        onOpenCategoryManager={onOpenCategoryManager}
        closeOnSelectExisting={false}
        onSelectExistingProduct={(existingProd) => {
          setShowAiScanModal(false);
          setScannedReviewItem(null);
          setAiDuplicateProduct(null);
          handleOpenEditModal(existingProd);
          setAutoAddSuccessToast(
            `Opened existing item "${existingProd.name}" (Stock: ${existingProd.stockQuantity} ${existingProd.unit || 'pcs'}, Price: ${formatMoney(existingProd.sellingPrice)}).`
          );
          setTimeout(() => setAutoAddSuccessToast(null), 5000);
        }}
      />
      {/* MODAL: SPREADSHEET / BULK 300+ ITEMS IMPORTER */}
      <SpreadsheetImportModal
        isOpen={showSheetImportModal && canBulkImport}
        canImport={canBulkImport}
        onClose={() => setShowSheetImportModal(false)}
        suppliers={suppliers}
        categories={categories}
        existingProducts={products}
        onImportProducts={(newProds, replace) => {
          if (!canBulkImport) return;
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
              {(supplierModalDupError || duplicateInlineSupplierMatch) && (
                <div className="bg-amber-950/90 border border-amber-500/70 rounded-xl p-3 text-xs text-amber-100 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-bold text-amber-200">
                        {duplicateInlineSupplierMatch
                          ? `Existing Supplier Found (${duplicateInlineSupplierMatch.matchReason})`
                          : 'Duplicate Supplier Blocked'}
                      </div>
                      <p className="text-[11px] text-slate-200">
                        {duplicateInlineSupplierMatch
                          ? `${duplicateInlineSupplierMatch.existingRecord.name} • Phone: ${duplicateInlineSupplierMatch.existingRecord.phone || 'N/A'}`
                          : supplierModalDupError}
                      </p>
                    </div>
                    {duplicateInlineSupplierMatch && (
                      <button
                        type="button"
                        onClick={() => {
                          const existing = duplicateInlineSupplierMatch.existingRecord;
                          setSelectedScanSupplierId(existing.id);
                          if (editingProduct) {
                            setEditingProduct((prev) =>
                              prev ? { ...prev, supplierId: existing.id, supplierName: existing.name } : prev
                            );
                          }
                          setShowAddSupplierModal(false);
                          setSupplierModalDupError(null);
                          setNewSupName('');
                          setNewSupPhone('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] shrink-0 cursor-pointer"
                      >
                        Select Existing
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Supplier / Vendor Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kenya Wholesale Distributors Ltd"
                  value={newSupName}
                  onChange={(e) => {
                    setNewSupName(e.target.value);
                    setSupplierModalDupError(null);
                  }}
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
                <div className="p-5 sm:p-6 text-center text-rose-300 space-y-3 max-w-md mx-auto">
                  <VideoOff className="w-10 h-10 text-rose-400 mx-auto opacity-90" />
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-white">Camera Permission or Access Blocked</h4>
                    <p className="text-xs text-slate-300 leading-relaxed">{cameraStreamError}</p>
                  </div>
                  <div className="bg-slate-950/90 border border-slate-700 rounded-xl p-2.5 text-left text-[11px] text-slate-300 space-y-1">
                    <div className="font-bold text-amber-300">How to enable Camera in Browser Site Settings:</div>
                    <div>1. Tap the Lock / Tune icon next to the address bar.</div>
                    <div>2. Open Permissions or Site Settings → Camera → Allow.</div>
                    <div>3. Tap Retry Camera below, or choose Phone Gallery / Native Camera File.</div>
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
                      No exact QR code, SKU, or identical name matches found. If you have items with slightly different names or codes that you still want to merge or delete, use <strong className="text-sky-300">Manual Merge</strong>.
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
                          placeholder="Search items by name, SKU, QR code, or category..."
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
                                      {item.category} • SKU: {item.sku} • QR: {item.barcode}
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
                  setAiDuplicateProduct(null);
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
                      <div className="flex flex-wrap items-center gap-2">
                        {aiDuplicateProduct && (
                          <button
                            type="button"
                            onClick={() => {
                              const target = aiDuplicateProduct;
                              setShowAiScanModal(false);
                              setScannedReviewItem(null);
                              setAiIdentifyError(null);
                              setAiDuplicateProduct(null);
                              handleOpenEditModal(target);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] transition cursor-pointer"
                          >
                            Select / View Existing Item
                          </button>
                        )}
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
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAiIdentifyError(null);
                      setAiDuplicateProduct(null);
                    }}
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
                            const dupMatch = findDuplicateProduct(productToSave, products, productToSave.id);
                            if (dupMatch) {
                              const existing = dupMatch.existingProduct;
                              setAiDuplicateProduct(existing);
                              setAiIdentifyError(
                                `Duplicate Item Blocked (${dupMatch.matchReason}): "${existing.name}" already exists in inventory (Stock: ${existing.stockQuantity} ${existing.unit || 'pcs'}, Price: ${formatMoney(existing.sellingPrice)}).`
                              );
                              return;
                            }
                            setAiDuplicateProduct(null);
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
        onQuickRestockProduct={canQuickRestock ? handleQuickRestockProduct : undefined}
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
            const dup = findDuplicateProduct(prod, products);
            if (dup) {
              setAutoAddSuccessToast(
                `Blocked duplicate scanned item "${prod.name}" (${dup.matchReason}) — existing item "${dup.existingProduct.name}" preserved.`
              );
              setTimeout(() => setAutoAddSuccessToast(null), 5000);
              return;
            }
            onSaveProduct(prod);
          }}
          onBatchAddNewProducts={(newProducts) => {
            const uniqueProducts: Product[] = [];
            let blockedCount = 0;
            newProducts.forEach(({ product }) => {
              const dup = findDuplicateProduct(product, [...products, ...uniqueProducts]);
              if (dup) {
                blockedCount++;
              } else {
                uniqueProducts.push(product);
              }
            });
            if (uniqueProducts.length > 0) {
              if (onBatchImportProducts) {
                onBatchImportProducts(uniqueProducts, false);
              } else {
                uniqueProducts.forEach((p) => onSaveProduct(p));
              }
            }
            if (blockedCount > 0) {
              setAutoAddSuccessToast(
                `Added ${uniqueProducts.length} unique item(s). Blocked ${blockedCount} duplicate(s) already in store.`
              );
              setTimeout(() => setAutoAddSuccessToast(null), 6000);
            }
          }}
          onClose={() => setShowReceiptScanModal(false)}
        />
      )}

      {/* Product QR Code Modal */}
      <ProductQrCodeModal
        isOpen={Boolean(qrModalProduct)}
        onClose={() => setQrModalProduct(null)}
        product={qrModalProduct}
        storeName={storeName}
        onUpdateProduct={(updatedProd) => {
          onSaveProduct(updatedProd);
          setQrModalProduct(updatedProd);
        }}
        onOpenBatchQrGenerator={onOpenQrGenerator}
        onOpenMiniPage={(p) => {
          setQrModalProduct(null);
          if (onOpenItemAuditMiniPage) {
            onOpenItemAuditMiniPage(p);
          } else {
            setLocalAuditProduct(p);
          }
        }}
      />

      {/* Item Audit Mini-Page Terminal (showing history, current stock level, and recent restock batches) */}
      {localAuditProduct && (
        <div className="fixed inset-0 z-[245] bg-slate-950 overflow-y-auto pb-28 sm:pb-6 animate-in fade-in duration-200">
          <ItemAuditMiniPage
            product={localAuditProduct}
            restockRecords={restockRecords || []}
            transactions={transactions}
            storeName={storeName}
            currentUser={currentUser}
            activeStoreId={activeStoreId}
            onBack={() => setLocalAuditProduct(null)}
            onAddRestock={canQuickRestock ? onAddRestock : undefined}
            onAdjustStockQuantity={canQuickRestock ? onAdjustStockQuantity : undefined}
            stockAuditLogs={stockAuditLogs}
            ownerPinUnlocked={effectiveOwnerUnlocked}
          />
        </div>
      )}

      {/* INTERACTIVE QUICK RESTOCK / STOCK ADJUSTMENT MODAL */}
      {quickRestockModalProduct && (
        <div className="fixed inset-0 z-[115] bg-slate-950/90 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden animate-in fade-in duration-200">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl max-w-md w-full p-4 sm:p-6 pb-32 sm:pb-6 space-y-5 shadow-2xl relative h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] overflow-y-auto">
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
                  const shouldAutoMarkup = !autoZeroMargin && shopFeatures.enableAutoMarkupPercent && effectiveCost > 0;
                  const currentSell = shouldAutoMarkup
                    ? Math.round(effectiveCost * (1 + (Number(shopFeatures.autoMarkupPercent) || 0) / 100))
                    : Number(quickRestockModalProduct.sellingPrice || 0);
                  if (autoZeroMargin && effectiveCost > 0) {
                    return (
                      <div className="text-[11px] bg-indigo-950/60 border border-indigo-500/40 text-indigo-200 rounded-xl px-3 py-2 flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span>Auto 0% Margin is ON: Selling price will update to {formatMoney(effectiveCost)} (0% margin).</span>
                      </div>
                    );
                  }
                  if (shouldAutoMarkup) {
                    return (
                      <div className="text-[11px] bg-sky-950/60 border border-sky-500/40 text-sky-200 rounded-xl px-3 py-2 flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        <span>Auto Markup ({shopFeatures.autoMarkupPercent}%) is ON: Selling price will update to {formatMoney(currentSell)}.</span>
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

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
                  <span>Reason / Audit Note <span className="text-rose-400">*</span></span>
                  <span className="text-[10px] font-mono text-slate-500">Min 3 chars</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_RESTOCK_NOTE_CHIPS.map((chip) => {
                    const isSelected = quickRestockReason.trim().toLowerCase() === chip.toLowerCase();
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => {
                          setQuickRestockReason(chip);
                          setQuickRestockError(null);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-600 border-emerald-500 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
                <textarea
                  rows={2}
                  required
                  value={quickRestockReason}
                  onChange={(e) => {
                    setQuickRestockReason(e.target.value);
                    setQuickRestockError(null);
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 resize-none"
                  placeholder="Required note (e.g. Delivery note #104, shelf recount, return from client...)"
                  maxLength={500}
                />
                <p className="text-[10px] text-slate-500 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                  <span>Saved permanently to the append-only Stock Audit Log with your name &amp; timestamp.</span>
                </p>
              </div>

              {quickRestockError && (
                <div className="text-xs bg-rose-950/90 border border-rose-500/70 text-rose-200 rounded-xl px-3 py-2 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{quickRestockError}</span>
                </div>
              )}

              {(() => {
                const parsedQty = parseInt(quickRestockAddAmount, 10);
                const isFormValid =
                  !isNaN(parsedQty) && parsedQty > 0 && quickRestockReason.trim().length >= 3;
                return (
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
                      disabled={!isFormValid}
                      className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed text-white rounded-xl text-xs font-black transition shadow-lg shadow-emerald-600/30 cursor-pointer flex items-center gap-1.5"
                    >
                      <Package className="w-4 h-4" />
                      <span>Update Stock Level</span>
                    </button>
                  </div>
                );
              })()}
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

      {/* Sleek Dark-Mode Three-Dot Action Sheet (Manage [Product Name]) */}
      {actionSheetProduct && (() => {
        const sheetProd = actionSheetProduct;
        const sheetMv = movementMap[sheetProd.id] || {
          inQty: 0,
          outQty: 0,
          badQty: 0,
          balance: Number(sheetProd.stockQuantity ?? sheetProd.stock ?? 0) || 0,
        };
        return (
          <div
            className="fixed inset-0 z-[95] bg-slate-950/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setActionSheetProduct(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Manage ${sheetProd.name}`}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md bg-slate-900 border-t sm:border border-slate-700 rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-4 text-slate-100"
            >
              {/* Drag Handle on Mobile */}
              <div className="w-10 h-1.5 bg-slate-700 rounded-full mx-auto sm:hidden" />

              {/* Header */}
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
                <div className="flex items-center gap-3 min-w-0">
                  {showImageUI && sheetProd.imageUrl ? (
                    <img
                      src={sheetProd.imageUrl}
                      alt={sheetProd.name}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-xl object-cover border border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-sky-400 shrink-0">
                      <Package className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-white truncate">
                      Manage {sheetProd.name}
                    </h3>
                    <div className="text-[11px] font-mono text-slate-400 tabular-nums flex items-center gap-1.5 flex-wrap">
                      {canSeeCost && (
                        <>
                          <span>BP {formatMoney(sheetProd.costPrice)}</span>
                          <span>·</span>
                        </>
                      )}
                      <span className="text-emerald-400">SP {formatMoney(sheetProd.sellingPrice)}</span>
                      <span>·</span>
                      <span>BAL {canViewStockQty ? `${sheetMv.balance} ${sheetProd.unit || 'pcs'}` : 'Hidden'}</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActionSheetProduct(null)}
                  aria-label="Close menu"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Action Rows */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = sheetProd;
                    setActionSheetProduct(null);
                    setDeletePermissionNotice(null);
                    window.requestAnimationFrame(() => {
                      try {
                        if (onViewProductHistory) {
                          onViewProductHistory(target);
                        } else {
                          setLocalAuditProduct(target);
                        }
                      } catch (err: any) {
                        setDeletePermissionNotice(
                          err?.message
                            ? `Could not open Product History: ${err.message}`
                            : 'Could not open Product History for this item.'
                        );
                      }
                    });
                  }}
                  className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-left flex items-center justify-between gap-3 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center">
                      <History className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-sm font-bold text-white block">Product History</span>
                      <span className="text-[11px] text-slate-400">
                        Sales, IN, Bad stock, charts &amp; profit analysis
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = sheetProd;
                    setActionSheetProduct(null);
                    openQuickRestockModal(target);
                  }}
                  className={`w-full min-h-[48px] px-4 py-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                    canQuickRestock
                      ? 'bg-emerald-950/50 hover:bg-emerald-950 border-emerald-700/70'
                      : 'bg-amber-950/35 hover:bg-amber-950/60 border-amber-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                        canQuickRestock
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                          : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                      }`}
                    >
                      {canQuickRestock ? <Package className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    </div>
                    <div>
                      <span
                        className={`text-sm font-bold block ${
                          canQuickRestock ? 'text-emerald-200' : 'text-amber-300'
                        }`}
                      >
                        Quick Restock / Adjust Stock
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {canQuickRestock
                          ? 'Add incoming units or adjust balance'
                          : 'Owner PIN required'}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className={`w-4 h-4 ${canQuickRestock ? 'text-emerald-400' : 'text-amber-400'}`} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = sheetProd;
                    setActionSheetProduct(null);
                    handleOpenEditModal(target);
                  }}
                  className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-left flex items-center justify-between gap-3 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
                      <Edit2 className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-sm font-bold text-white block">Edit</span>
                      <span className="text-[11px] text-slate-400">
                        Update name, prices, photo, category &amp; stock alert
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = sheetProd;
                    setActionSheetProduct(null);
                    setQrModalProduct(target);
                  }}
                  className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-left flex items-center justify-between gap-3 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
                      <QrCode className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-sm font-bold text-white block">Generate QR Code</span>
                      <span className="text-[11px] text-slate-400">
                        View, customize &amp; print QR shelf label tags
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = sheetProd;
                    setActionSheetProduct(null);
                    handleDeleteProductWithRoleCheck(target.id, target.name);
                  }}
                  className={`w-full min-h-[48px] px-4 py-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                    isOwnerOrAdmin
                      ? 'bg-rose-950/50 hover:bg-rose-950 border-rose-800/70'
                      : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700/80 opacity-80'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                        isOwnerOrAdmin
                          ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                          : 'bg-slate-700/50 border-slate-600/50 text-slate-400'
                      }`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </div>
                    <div>
                      <span
                        className={`text-sm font-bold block ${
                          isOwnerOrAdmin ? 'text-rose-300' : 'text-slate-300'
                        }`}
                      >
                        Delete
                      </span>
                      <span
                        className={`text-[11px] ${
                          isOwnerOrAdmin ? 'text-rose-400/80' : 'text-slate-400'
                        }`}
                      >
                        {isOwnerOrAdmin
                          ? 'Remove item from active store catalog'
                          : 'Owner / Admin permission required'}
                      </span>
                    </div>
                  </div>
                  <ChevronRight
                    className={`w-4 h-4 ${isOwnerOrAdmin ? 'text-rose-400' : 'text-slate-500'}`}
                  />
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Local Owner PIN Gate Modal for Quick Restock / Stock Adjustments (never elevates worker role) */}
      {showInventoryPinModal && (
        <div
          className="fixed inset-0 z-[270] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowInventoryPinModal(false)}
        >
          <form
            onSubmit={handleVerifyInventoryOwnerPin}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-slate-900 border border-amber-500/40 rounded-2xl p-5 space-y-4 shadow-2xl text-slate-100"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Owner PIN Required</h3>
                  <p className="text-[11px] text-slate-400">
                    Unlock quick restock &amp; stock adjustments
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInventoryPinModal(false)}
                className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                autoFocus
                value={inventoryPinInput}
                onChange={(e) => {
                  setInventoryPinInput(e.target.value);
                  setInventoryPinError('');
                }}
                placeholder="Enter Owner PIN"
                className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-3 py-2.5 text-center font-mono text-lg tracking-widest text-white focus:outline-none"
              />
              {inventoryPinError && (
                <p className="text-[11px] text-rose-400 mt-1.5 text-center font-semibold">
                  {inventoryPinError}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowInventoryPinModal(false)}
                className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer"
              >
                Unlock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dark-Mode Delete Confirmation Safeguard Modal (Owner/Admin Only) */}
      {deleteConfirmProduct && (() => {
        const confirmProd = deleteConfirmProduct;
        const confirmBalance =
          movementMap[confirmProd.id]?.balance ??
          (Number(confirmProd.stockQuantity ?? confirmProd.stock ?? 0) || 0);
        const confirmUnit = confirmProd.unit || 'pcs';
        return (
          <div
            className="fixed inset-0 z-[260] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setDeleteConfirmProduct(null)}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-product-confirm-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-slate-900 border border-rose-500/40 rounded-3xl p-5 sm:p-6 space-y-4 text-slate-100 shadow-2xl"
            >
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 id="delete-product-confirm-title" className="text-base font-bold text-white">
                    Confirm Item Deletion
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Are you sure you want to remove this item from your active store catalog?
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteConfirmProduct(null)}
                  aria-label="Cancel deletion"
                  className="min-h-[36px] min-w-[36px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-1.5">
                <div className="text-sm font-bold text-white break-words">{confirmProd.name}</div>
                <div className="text-xs font-mono text-amber-400 tabular-nums font-bold">
                  BAL {confirmBalance} {confirmUnit}
                </div>
                <p className="text-[11px] text-slate-400">
                  This item will be moved out of active sales and inventory lists.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmProduct(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!isShopOwnerRole(currentUser)) {
                      setDeleteConfirmProduct(null);
                      setDeletePermissionNotice(
                        `Access Denied: Only Owner or Admin accounts can delete "${confirmProd.name}".`
                      );
                      return;
                    }
                    const targetId = confirmProd.id;
                    setDeleteConfirmProduct(null);
                    onDeleteProduct(targetId);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Yes, Delete Item</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Visible Permission / Action Error Notice */}
      {deletePermissionNotice && (
        <div
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[270] w-[calc(100%-2rem)] max-w-md bg-slate-900 border border-rose-500/60 text-rose-200 rounded-2xl p-3.5 shadow-2xl flex items-start gap-3 text-xs"
          role="alert"
        >
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span className="flex-1 break-words">{deletePermissionNotice}</span>
          <button
            type="button"
            onClick={() => setDeletePermissionNotice(null)}
            aria-label="Dismiss notice"
            className="text-slate-400 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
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
