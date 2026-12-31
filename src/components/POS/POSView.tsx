import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ROFANI_FLUSH_DRAFTS_EVENT, setAppCheckoutBusy } from '../../utils/useAppUpdate';
import {
  Search,
  Scan,
  QrCode,
  Plus,
  Minus,
  Trash2,
  User,
  CreditCard,
  DollarSign,
  Smartphone,
  CheckCircle,
  CheckCircle2,
  AlertCircle,
  ShoppingBag,
  Percent,
  Banknote,
  Tag,
  Coins,
  X,
  WifiOff,
  Wifi,
  UserPlus,
  LayoutGrid,
  List,
  ShieldCheck,
  Lock,
  Award,
  Calendar,
  Package,
  RotateCcw,
  Sparkles,
  Image as ImageIcon,
  Star,
  MoreVertical,
  Zap,
  Gem,
  AlertTriangle,
  TrendingUp,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Flame,
  Clock,
  SlidersHorizontal,
  Truck,
  ReceiptText,
  FileSpreadsheet,
  ArrowDown,
  ArrowUp,
  Landmark,
  Pencil
} from 'lucide-react';
import {
  Product,
  CartItem,
  Customer,
  PaymentMethod,
  PaymentBreakdown,
  Transaction,
  User as Employee,
  BarcodeScanLog,
  Expense,
  RestockRecord,
  OnlineOrder,
  PurchaseOrder,
  CashTransaction,
  CustomerReturnRecord,
  EtimsComplianceConfig,
  Supplier,
  BusinessTypeId,
  BankAccount,
} from '../../types';
import { DEFAULT_BUSINESS_TYPE } from '../../utils/businessTypes';
import { AddEditProductModal } from '../Inventory/AddEditProductModal';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { AiReceiptScannerModal } from './AiReceiptScannerModal';
import { isLegacyRofaniStoreBrand } from '../../lib/cloudSync';
import { ReceiptModal } from './ReceiptModal';
import { MpesaPromptModal } from './MpesaPromptModal';
import { SmsDeliveryLogsModal } from './SmsDeliveryLogsModal';
import { KraTotComplianceCenter } from '../Reports/KraTotComplianceCenter';
import { HomepageSummaryStrip } from './HomepageSummaryStrip';
import { isAutoSmsEnabled, setAutoSmsEnabled, sendTransactionSummarySms } from '../../utils/smsService';
import { computeProductsPerformance, ProductPerformanceInfo } from '../../utils/salesPerformance';
import {
  canApplyDiscountsPermission,
  canViewAllExpensesPermission,
  canViewAllSalesPermission,
  canViewBankAndTillStatementPermission,
  canViewBuyingPricesPermission,
  canViewCreditCustomersPermission,
  canViewProfitAndMarginsPermission,
  canViewSupplierBalancesPermission,
  canViewSupplierBillsPermission,
  hasWorkerPermission,
  isShopOwnerRole,
  requiresReferenceForDigitalSalesPermission,
} from '../../utils/permissions';
import { resolveActiveCheckoutSeller } from '../../utils/seller';
import { isContactPickerSupported, pickFromDevicePhonebook, parseContactFile } from '../../utils/phoneContacts';
import { useNetworkStatus } from '../../utils/offlineSync';
import { safeGetJSON, safeSetJSON, safeRemove } from '../../utils/safeStorage';
import { getSharedAudioContext } from '../../utils/uiFeedback';
import { findDuplicateProduct, findDuplicateCustomer } from '../../utils/deduplicate';
import { refreshFirestoreConnection } from '../../lib/firebase';
import { getMemoryCachedImage } from '../../utils/imageStorage';
import { POSProductListRow, POSProductGridCard } from './POSProductItem';
import { SearchableCustomerPickerModal } from '../Common/SearchableCustomerPickerModal';
import {
  useTransactionSettings,
  getActiveFirmPrefixes,
  formatDocumentNumberWithPrefix,
  getLast5SalePricesForProduct,
} from '../../utils/transactionSettings';
import {
  useShopProtectionSettings,
  evaluateProductExpiry,
} from '../../utils/shopProtectionSettings';
import {
  useItemSettings,
  loadItemSettings,
} from '../../utils/itemSettings';
import {
  useShopFeatures,
  loadShopFeatures,
} from '../../utils/shopFeatures';
import { useI18n } from '../../utils/i18n';
import { useCurrency } from '../../utils/currency';
import {
  getLocalDateString,
  getYesterdayLocalDateString,
  getTransactionLocalDateKey,
  parseLocalYmd,
} from '../../utils/dateHelpers';
import {
  addDaysYmd,
  getDueDateStatus,
} from '../../utils/creditDueDate';

const SEARCH_RESULT_PAGE_SIZE = 25;
const ACTIVE_SALE_DRAFT_KEY = 'retail_pos_active_sale_draft';
const isPersistablePosStore = (storeId?: string) => {
  const clean = (storeId || '').trim();
  return Boolean(clean && clean !== 'default' && clean !== '__unauthenticated__');
};
const getPosDraftStorageKey = (storeId?: string) =>
  `${ACTIVE_SALE_DRAFT_KEY}_${(storeId || '__unauthenticated__').trim() || '__unauthenticated__'}`;
const getPosQuickAddDraftKey = (storeId?: string) =>
  `retail_pos_quick_add_item_draft_${(storeId || '__unauthenticated__').trim() || '__unauthenticated__'}`;
const getPosPrefsStorageKey = (storeId?: string) =>
  `retail_pos_pos_prefs_${(storeId || '__unauthenticated__').trim() || '__unauthenticated__'}`;
const LEGACY_POS_CACHE_KEYS = [
  ACTIVE_SALE_DRAFT_KEY,
  'retail_pos_active_cart',
  'retail_pos_active_pos_customer',
  'retail_pos_pos_mobile_tab',
  'retail_pos_pos_discount_amount',
  'retail_pos_pos_discount_mode',
  'retail_pos_pos_discount_input',
  'retail_pos_pos_markup_amount',
  'retail_pos_pos_markup_input',
  'retail_pos_pos_tax_rate',
  'retail_pos_pos_sale_notes',
  'retail_pos_pos_sale_date',
  'retail_pos_pos_sales_rep_id',
  'retail_pos_pos_payment_entries',
  'retail_pos_pos_show_checkout',
];

interface PosUiPrefs {
  viewMode: 'list' | 'grid';
  showFavoritesGrid: boolean;
  favoritesSectionView: 'all' | 'top_selling' | 'recently_added';
}

interface ActiveSaleDraft {
  cart: CartItem[];
  selectedCustomer: Customer | null;
  selectedCartItemId: string | null;
  mobileTab: 'catalog' | 'cart';
  priceMode?: 'retail' | 'wholesale';
  searchTerm?: string;
  selectedCategory?: string;
  performanceFilter?: 'All' | 'high_sales_high_profit' | 'low_sales' | 'high_sales_low_profit' | 'low_sales_high_profit';
  selectedSupplier?: string;
  priceRange?: string;
  productAge?: string;
  showAdvancedFilters?: boolean;
  discountAmount: number;
  discountMode: 'fixed' | 'percentage';
  discountInputVal: string;
  saleMarkupAmount: number;
  saleMarkupInputVal: string;
  taxRate: number;
  saleNotes: string;
  saleDate: string;
  selectedSalesRepId: string;
  paymentEntries?: PaymentBreakdown[];
  hasCustomPaymentSelection?: boolean;
  applyDepositAmount?: number;
  showCheckoutModal?: boolean;
  showQuickAddItemModal?: boolean;
  quickAddInitialName?: string;
  showAddCustomerModal?: boolean;
  newCustName?: string;
  newCustPhone?: string;
  newCustEmail?: string;
  isEtimsRequested?: boolean;
  customerKraPin?: string;
  billingPartyName?: string;
  customerPoNumber?: string;
  customerPoDate?: string;
  paymentDiscountAmount?: number;
  linkedInvoiceRef?: string;
  dueDateInput?: string;
  dueTimeInput?: string;
  paymentTermsInput?: string;
  transportMode?: string;
  transportDriverName?: string;
  transportVehicleRef?: string;
  additionalChargeLabel?: string;
  additionalChargeAmount?: number;
  additionalFieldsValues?: Record<string, string>;
  updatedAt: number;
}

interface POSViewProps {
  products: Product[];
  categories: any[];
  customers: Customer[];
  currentUser: Employee;
  allUsers?: Employee[];
  transactions?: Transaction[];
  onCompleteSale: (transaction: Transaction, updatedProducts: Product[], updatedCustomers: Customer[]) => void;
  onAddCustomer: (customer: Customer) => void;
  onRecordScanLog?: (log: BarcodeScanLog) => void;
  newSaleTrigger?: number;
  onNewSaleStarted?: () => void;
  onSaveProduct?: (product: Product) => void;
  onBatchImportProducts?: (products: Product[], replaceExisting: boolean) => void;
  suppliers?: Supplier[];
  onAddSupplier?: (supplier: Supplier) => void;
  onOpenCategoryManager?: () => void;
  businessType?: BusinessTypeId;
  businessTypes?: BusinessTypeId[];
  customBusinessLines?: string[];
  inPhoneFrame?: boolean;
  onMobileSearchActiveChange?: (active: boolean) => void;
  onMobileCartOpenChange?: (isOpen: boolean) => void;
  onMobileCartSummaryChange?: (summary: {
    itemCount: number;
    subtotal: number;
    discountTotal: number;
    grandTotal: number;
    hasCartItems: boolean;
  }) => void;
  externalScanTrigger?: number;
  externalAiScanTrigger?: number;
  externalManualBarcodeRequest?: { code: string; nonce: number } | null;
  externalQuickDiscountRequest?: { mode: 'fixed' | 'percentage'; value: number; nonce: number } | null;
  externalClearDiscountTrigger?: number;
  storeName?: string;
  activeStoreId?: string;
  storeKraPin?: string;
  requirePinOnStartup?: boolean;
  expenses?: Expense[];
  restockRecords?: RestockRecord[];
  onlineOrders?: OnlineOrder[];
  purchaseOrders?: PurchaseOrder[];
  cashTransactions?: CashTransaction[];
  customerReturns?: CustomerReturnRecord[];
  bankAccounts?: BankAccount[];
  onOpenCustomerProfile?: (customerId?: string, customerName?: string) => void;
  onSummaryCardDrillDown?: (cardKey: import('./HomepageSummaryStrip').HomepageSummaryCardKey) => void;
  masterPin?: string;
}

const getCartLinePriceKey = (unitPrice: number): string =>
  Number(Number(unitPrice || 0).toFixed(2)).toString();

const makeCartLineId = (productId: string, unitPrice: number): string =>
  `${productId}::${getCartLinePriceKey(unitPrice)}`;

const getCartLineKey = (item: CartItem): string =>
  item.lineId || makeCartLineId(item.product.id, item.unitPrice);

const getTotalQtyForProduct = (
  items: CartItem[],
  productId: string,
  excludeLineKey?: string
): number =>
  items.reduce((sum, item) => {
    if (item.product.id !== productId) return sum;
    if (excludeLineKey && getCartLineKey(item) === excludeLineKey) return sum;
    return sum + item.quantity;
  }, 0);

const getTotalStockDeductionForProduct = (
  items: CartItem[],
  productId: string
): number =>
  items.reduce((sum, item) => {
    if (item.product.id !== productId) return sum;
    return sum + item.quantity + (item.freeQuantity || 0);
  }, 0);

const isProductSelectedInCart = (
  selectedKey: string | null,
  productId: string,
  cartItems: CartItem[]
): boolean => {
  if (!selectedKey) return false;
  if (selectedKey === productId) return true;
  return cartItems.some(
    (item) => item.product.id === productId && getCartLineKey(item) === selectedKey
  );
};

const getCartItemCatalogSellingPrice = (item: CartItem): number => {
  const tierPrice =
    item.priceTier === 'wholesale' && Number(item.product.wholesalePrice) > 0
      ? Number(item.product.wholesalePrice)
      : Number(item.product.sellingPrice) || 0;
  const orig = Number(item.originalPrice);
  return Number.isFinite(orig) && orig > 0 ? orig : tierPrice;
};

const hasActualItemDiscountOrMarkdown = (item: CartItem): boolean => {
  const lineDiscount = Number(item.discount) || 0;
  if (lineDiscount > 0) return true;
  const catalogSP = getCartItemCatalogSellingPrice(item);
  const effectiveUnitPrice = Number(item.unitPrice) || 0;
  return catalogSP > 0 && effectiveUnitPrice < catalogSP - 0.01;
};

export const POSView: React.FC<POSViewProps> = ({
  products,
  categories,
  customers,
  currentUser,
  allUsers = [],
  transactions = [],
  onCompleteSale,
  onAddCustomer,
  onRecordScanLog,
  newSaleTrigger,
  onNewSaleStarted,
  onSaveProduct,
  onBatchImportProducts,
  suppliers = [],
  onAddSupplier,
  onOpenCategoryManager,
  businessType = DEFAULT_BUSINESS_TYPE,
  businessTypes,
  customBusinessLines = [],
  inPhoneFrame = false,
  onMobileSearchActiveChange,
  onMobileCartOpenChange,
  onMobileCartSummaryChange,
  externalScanTrigger,
  externalAiScanTrigger,
  externalManualBarcodeRequest,
  externalQuickDiscountRequest,
  externalClearDiscountTrigger,
  storeName = 'Rofani POS',
  activeStoreId,
  storeKraPin,
  requirePinOnStartup = true,
  expenses = [],
  restockRecords = [],
  onlineOrders = [],
  purchaseOrders = [],
  cashTransactions = [],
  customerReturns = [],
  bankAccounts = [],
  onOpenCustomerProfile,
  onSummaryCardDrillDown,
  masterPin = '',
}) => {
  const { dir, t } = useI18n();
  const { symbol, formatMoney } = useCurrency();
  const [txSettings] = useTransactionSettings(activeStoreId);
  const [shopControls] = useShopProtectionSettings(activeStoreId);
  const [itemSettings] = useItemSettings(activeStoreId);
  const [shopFeatures] = useShopFeatures(activeStoreId);
  const storeDraftKey = getPosDraftStorageKey(activeStoreId);
  const quickAddDraftKey = getPosQuickAddDraftKey(activeStoreId);
  const storePrefsKey = getPosPrefsStorageKey(activeStoreId);
  const showProductImages = shopFeatures.enableProductImages;
  const enableBarcode = shopFeatures.enableBarcodeScanner && itemSettings.barcodeScanning && txSettings.enableBarcodeScanning;
  const canSellBelowBuyingPrice = shopFeatures.allowSellBelowBuyingPrice;
  const enableCacheOnCart = shopFeatures.enableCartDraftCache;
  const discountsEnabled = shopFeatures.enableDiscounts;
  const itemWiseDiscountEnabled = discountsEnabled && itemSettings.itemWiseDiscount;
  const globalItemDiscountPct =
    discountsEnabled && itemSettings.enableGlobalItemDiscount
      ? Math.max(0, Math.min(100, Number(itemSettings.globalItemDiscountPercent) || 0))
      : 0;
  const enableExpiryTracking = shopFeatures.enableExpiryManagement;
  const expiryAlertDays = itemSettings.expiryAlertDays;
  const isShopOwner = isShopOwnerRole(currentUser);
  const [ownerPinUnlocked, setOwnerPinUnlocked] = useState(false);
  const [backdatePinUnlocked, setBackdatePinUnlocked] = useState(false);
  const [showBackdatePinModal, setShowBackdatePinModal] = useState(false);
  const [backdatePinInput, setBackdatePinInput] = useState('');
  const [backdatePinError, setBackdatePinError] = useState('');
  const canApplyDiscounts = Boolean(
    isShopOwner || ownerPinUnlocked || canApplyDiscountsPermission(currentUser)
  );
  const canLowerPriceBelowSelling = canApplyDiscounts;
  const canViewCostAndProfit = isShopOwner;
  const canViewProfitPreview = Boolean(
    isShopOwner || ownerPinUnlocked || canViewProfitAndMarginsPermission(currentUser)
  );
  const canBackdateEntries = Boolean(
    isShopOwner || backdatePinUnlocked || hasWorkerPermission(currentUser, 'canBackdateEntries')
  );
  const canViewTotalSales = isShopOwner && hasWorkerPermission(currentUser, 'canViewTotalSalesAmount');
  const canViewStockQty = hasWorkerPermission(currentUser, 'canViewStockBalance');
  const canGiveUnlimitedDiscounts = Boolean(
    isShopOwner || ownerPinUnlocked || hasWorkerPermission(currentUser, 'canGiveUnlimitedDiscounts')
  );
  const canAddCatalogItem = Boolean(
    isShopOwner || ownerPinUnlocked || hasWorkerPermission(currentUser, 'canAddNewProducts')
  );
  const canUseAiReceiptScan = Boolean(isShopOwner || ownerPinUnlocked);
  const canViewSmsLogs = Boolean(isShopOwner || ownerPinUnlocked);
  const canUseWholesalePricing = Boolean(
    isShopOwner || ownerPinUnlocked || canViewBuyingPricesPermission(currentUser)
  );
  const canSummaryCashInHand = Boolean(
    isShopOwner || ownerPinUnlocked || canViewBankAndTillStatementPermission(currentUser)
  );
  const canSummaryToPay = Boolean(
    isShopOwner || ownerPinUnlocked || canViewSupplierBalancesPermission(currentUser)
  );
  const canSummaryToReceive = Boolean(
    isShopOwner || ownerPinUnlocked || canViewCreditCustomersPermission(currentUser)
  );
  const canSummaryStockIn = Boolean(
    isShopOwner ||
      ownerPinUnlocked ||
      hasWorkerPermission(currentUser, 'canAddStockIn') ||
      canViewSupplierBillsPermission(currentUser)
  );
  const canSummaryExpenses = Boolean(
    isShopOwner || ownerPinUnlocked || canViewAllExpensesPermission(currentUser)
  );
  const canSummaryOrders = Boolean(
    isShopOwner || ownerPinUnlocked || hasWorkerPermission(currentUser, 'canManageCustomerOrders')
  );
  const canSummaryAllSales = Boolean(
    isShopOwner || ownerPinUnlocked || canViewAllSalesPermission(currentUser)
  );

  const [kraTaxModeSetting, setKraTaxModeSetting] = useState<'none' | 'tot' | 'vat'>(() =>
    safeGetJSON<'none' | 'tot' | 'vat'>('rofani_settings_tax_mode', 'none')
  );
  useEffect(() => {
    const syncTaxMode = () => {
      setKraTaxModeSetting(safeGetJSON<'none' | 'tot' | 'vat'>('rofani_settings_tax_mode', 'none'));
    };
    window.addEventListener('rofani:transaction-settings-updated', syncTaxMode);
    window.addEventListener('storage', syncTaxMode);
    return () => {
      window.removeEventListener('rofani:transaction-settings-updated', syncTaxMode);
      window.removeEventListener('storage', syncTaxMode);
    };
  }, []);

  const customSettingsShopName = safeGetJSON<string>('rofani_settings_shop_name', '');
  const resolvedStoreName = (() => {
    if (customSettingsShopName && !isLegacyRofaniStoreBrand(customSettingsShopName)) {
      return customSettingsShopName.trim();
    }
    if (storeName && !isLegacyRofaniStoreBrand(storeName)) {
      return storeName.trim();
    }
    return 'Rofani POS';
  })();
  // Network Connectivity Status
  const { isOnline } = useNetworkStatus();

  const initialSavedDraftRef = useRef<ActiveSaleDraft | null>(null);
  const hasRestoredSavedDraftRef = useRef<boolean>(false);
  if (initialSavedDraftRef.current === null) {
    const initialCartCacheEnabled =
      isPersistablePosStore(activeStoreId) && loadShopFeatures(activeStoreId).enableCartDraftCache;
    const loadedDraft = initialCartCacheEnabled
      ? safeGetJSON<ActiveSaleDraft | null>(
          storeDraftKey,
          null,
          (val) => Boolean(val && typeof val === 'object' && Array.isArray(val.cart))
        )
      : null;
    if (loadedDraft) {
      hasRestoredSavedDraftRef.current = true;
      initialSavedDraftRef.current = loadedDraft;
    } else {
      initialSavedDraftRef.current = {
        cart: [],
        selectedCustomer: null,
        selectedCartItemId: null,
        mobileTab: 'catalog',
        priceMode: 'retail',
        searchTerm: '',
        selectedCategory: 'All',
        performanceFilter: 'All',
        selectedSupplier: 'All',
        priceRange: 'all',
        productAge: 'all',
        showAdvancedFilters: false,
        discountAmount: 0,
        discountMode: 'fixed',
        discountInputVal: '',
        saleMarkupAmount: 0,
        saleMarkupInputVal: '',
        taxRate: 0,
        saleNotes: '',
        saleDate: '',
        selectedSalesRepId: currentUser.id,
        paymentEntries: undefined,
        hasCustomPaymentSelection: false,
        applyDepositAmount: 0,
        showCheckoutModal: false,
        showQuickAddItemModal: false,
        quickAddInitialName: '',
        showAddCustomerModal: false,
        newCustName: '',
        newCustPhone: '',
        newCustEmail: '',
        updatedAt: Date.now(),
      };
    }
  }

  const initialPrefsRef = useRef<PosUiPrefs | null>(null);
  if (initialPrefsRef.current === null) {
    const storedPrefs = safeGetJSON<Partial<PosUiPrefs> | null>(storePrefsKey, null);
    initialPrefsRef.current = {
      viewMode: storedPrefs?.viewMode === 'grid' || storedPrefs?.viewMode === 'list'
        ? storedPrefs.viewMode
        : safeGetJSON<'list' | 'grid'>('retail_pos_pos_view_mode', 'list', (val) => val === 'list' || val === 'grid'),
      showFavoritesGrid: typeof storedPrefs?.showFavoritesGrid === 'boolean'
        ? storedPrefs.showFavoritesGrid
        : safeGetJSON<boolean>('retail_pos_pos_show_favorites', true, (val) => typeof val === 'boolean'),
      favoritesSectionView: storedPrefs?.favoritesSectionView && ['all', 'top_selling', 'recently_added'].includes(storedPrefs.favoritesSectionView)
        ? storedPrefs.favoritesSectionView
        : safeGetJSON<'all' | 'top_selling' | 'recently_added'>('retail_pos_pos_fav_view', 'all', (val) =>
            ['all', 'top_selling', 'recently_added'].includes(val)
          ),
    };
  }

  // Search & Filter State (Immediate input text + 200ms debounced catalog query, persisted per store)
  const [searchTerm, setSearchTerm] = useState<string>(() =>
    typeof initialSavedDraftRef.current?.searchTerm === 'string'
      ? initialSavedDraftRef.current.searchTerm
      : ''
  );
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState<string>(searchTerm);

  useEffect(() => {
    if (searchTerm === '') {
      setDebouncedSearchTerm('');
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const [selectedCategory, setSelectedCategory] = useState<string>(() =>
    typeof initialSavedDraftRef.current?.selectedCategory === 'string'
      ? initialSavedDraftRef.current.selectedCategory
      : 'All'
  );

  const [viewMode, setViewMode] = useState<'list' | 'grid'>(() =>
    initialPrefsRef.current?.viewMode === 'grid' ? 'grid' : 'list'
  );

  const [performanceFilter, setPerformanceFilter] = useState<'All' | 'high_sales_high_profit' | 'low_sales' | 'high_sales_low_profit' | 'low_sales_high_profit'>(() =>
    initialSavedDraftRef.current?.performanceFilter || 'All'
  );

  // Mobile responsive view mode ('catalog' or 'cart') for effortless mobile POS operation
  const [mobileTab, setMobileTab] = useState<'catalog' | 'cart'>(() =>
    initialSavedDraftRef.current?.mobileTab === 'cart' ? 'cart' : 'catalog'
  );

  // Retail vs Wholesale price tier mode (always accessible on Sell screen)
  const [priceMode, setPriceMode] = useState<'retail' | 'wholesale'>(() =>
    initialSavedDraftRef.current?.priceMode === 'wholesale' ? 'wholesale' : 'retail'
  );

  useEffect(() => {
    if (priceMode === 'wholesale' && !canUseWholesalePricing) {
      setPriceMode('retail');
    }
  }, [priceMode, canUseWholesalePricing]);

  const handleSwitchPriceMode = (nextMode: 'retail' | 'wholesale') => {
    if (nextMode === 'wholesale' && !canUseWholesalePricing) return;
    setPriceMode(nextMode);
    setCart((prev) => {
      const merged: CartItem[] = [];
      for (const item of prev) {
        const hasWholesale = Number(item.product.wholesalePrice) > 0;
        const targetPrice =
          nextMode === 'wholesale' && hasWholesale
            ? Number(item.product.wholesalePrice)
            : item.product.sellingPrice;
        const nextLineId = makeCartLineId(item.product.id, targetPrice);
        const existingIdx = merged.findIndex(
          (m) => m.product.id === item.product.id && Math.abs(m.unitPrice - targetPrice) < 0.005
        );
        if (existingIdx > -1) {
          const existing = merged[existingIdx];
          const combinedQty = Math.min(
            item.product.stockQuantity,
            existing.quantity + item.quantity
          );
          const safeDisc = Math.min(targetPrice, existing.discount || item.discount || 0);
          merged[existingIdx] = {
            ...existing,
            lineId: nextLineId,
            quantity: combinedQty,
            freeQuantity: (existing.freeQuantity || 0) + (item.freeQuantity || 0) || undefined,
            discount: safeDisc,
            total: (targetPrice - safeDisc) * combinedQty,
          };
        } else {
          const safeDisc = Math.min(targetPrice, item.discount || 0);
          merged.push({
            ...item,
            lineId: nextLineId,
            unitPrice: targetPrice,
            priceTier: nextMode === 'wholesale' && hasWholesale ? 'wholesale' : 'retail',
            discount: safeDisc,
            total: (targetPrice - safeDisc) * item.quantity,
          });
        }
      }
      return merged;
    });
  };

  const [isKeyboardActive, setIsKeyboardActive] = useState<boolean>(false);
  const [isSearchFocused, setIsSearchFocused] = useState<boolean>(false);
  const [visibleResultsLimit, setVisibleResultsLimit] = useState<number>(SEARCH_RESULT_PAGE_SIZE);
  const [phoneOverlayRoot, setPhoneOverlayRoot] = useState<HTMLElement | null>(null);
  const searchBarContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const hasAutoScrolledOnFocusRef = useRef<boolean>(false);
  const [showSalesInfo, setShowSalesInfo] = useState<boolean>(false);
  const [showRepModal, setShowRepModal] = useState<boolean>(false);
  const [showTopRightMenu, setShowTopRightMenu] = useState<boolean>(false);

  const isMobileSearchActive = isSearchFocused || searchTerm.trim().length > 0;

  useEffect(() => {
    onMobileSearchActiveChange?.(isMobileSearchActive);
  }, [isMobileSearchActive, onMobileSearchActiveChange]);

  useEffect(() => {
    return () => {
      onMobileSearchActiveChange?.(false);
    };
  }, [onMobileSearchActiveChange]);

  useLayoutEffect(() => {
    if (inPhoneFrame && typeof document !== 'undefined') {
      setPhoneOverlayRoot(document.getElementById('phone-frame-overlay-root'));
    } else {
      setPhoneOverlayRoot(null);
    }
  }, [inPhoneFrame]);

  // Trigger instant scroll alignment only ONCE when the input first receives focus, avoiding smooth-scroll compositor tearing during mobile keyboard resize
  const handleSearchFocus = () => {
    setIsSearchFocused(true);
    setIsKeyboardActive(true);
    if (hasAutoScrolledOnFocusRef.current) return;
    hasAutoScrolledOnFocusRef.current = true;

    setTimeout(() => {
      const target = searchBarContainerRef.current;
      if (!target) return;

      let scrollParent: HTMLElement | null = target.parentElement;
      while (scrollParent) {
        const style = window.getComputedStyle(scrollParent);
        const canScrollY =
          (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
          scrollParent.scrollHeight > scrollParent.clientHeight;
        if (canScrollY) break;
        scrollParent = scrollParent.parentElement;
      }

      if (scrollParent) {
        if (scrollParent.scrollTop <= 12) return;
      } else if (window.scrollY <= 12) {
        return;
      }

      target.scrollIntoView({ behavior: 'auto', block: 'start' });
    }, 60);
  };

  const handleSearchBlur = () => {
    setIsKeyboardActive(false);
    setTimeout(() => {
      if (document.activeElement !== searchInputRef.current) {
        setIsSearchFocused(false);
        hasAutoScrolledOnFocusRef.current = false;
      }
    }, 140);
  };

  const handleClearSearch = () => {
    setSearchTerm('');
    setDebouncedSearchTerm('');
    setIsSearchFocused(false);
    setIsKeyboardActive(false);
    hasAutoScrolledOnFocusRef.current = false;
    searchInputRef.current?.blur();
  };

  const [selectedSupplier, setSelectedSupplier] = useState<string>(() =>
    typeof initialSavedDraftRef.current?.selectedSupplier === 'string'
      ? initialSavedDraftRef.current.selectedSupplier
      : 'All'
  );

  const [priceRange, setPriceRange] = useState<string>(() =>
    typeof initialSavedDraftRef.current?.priceRange === 'string'
      ? initialSavedDraftRef.current.priceRange
      : 'all'
  );

  const [productAge, setProductAge] = useState<string>(() =>
    typeof initialSavedDraftRef.current?.productAge === 'string'
      ? initialSavedDraftRef.current.productAge
      : 'all'
  );

  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(() =>
    Boolean(initialSavedDraftRef.current?.showAdvancedFilters)
  );
  const posItemListRef = useRef<HTMLDivElement>(null);

  const handleScrollPosListDown = () => {
    const el = posItemListRef.current;
    if (!el) return;
    el.scrollBy({ top: 380, behavior: 'smooth' });
  };

  const handleScrollPosListBottom = () => {
    const el = posItemListRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  const handleScrollPosListTop = () => {
    const el = posItemListRef.current;
    if (!el) return;
    el.scrollTo({ top: 0, behavior: 'smooth' });
  };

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

  // Sales Velocity and Margin Performance Map
  const performanceMap = React.useMemo(() => {
    return computeProductsPerformance(products, transactions);
  }, [products, transactions]);

  // Performance Tally Counts
  const performanceCounts = React.useMemo(() => {
    let highSalesHighProfit = 0;
    let lowSales = 0;
    let highVolume = 0;
    let highMargin = 0;

    Object.values(performanceMap).forEach((p) => {
      if (p.tier === 'high_sales_high_profit') highSalesHighProfit++;
      if (p.tier === 'low_sales_low_profit' || p.tier === 'low_sales_high_profit') lowSales++;
      if (p.tier === 'high_sales_low_profit') highVolume++;
      if (p.tier === 'low_sales_high_profit') highMargin++;
    });

    return { highSalesHighProfit, lowSales, highVolume, highMargin };
  }, [performanceMap]);

  // Favorites Grid Visibility State - Persisted per store to LocalStorage
  const [showFavoritesGrid, setShowFavoritesGrid] = useState<boolean>(() =>
    initialPrefsRef.current?.showFavoritesGrid ?? true
  );

  // Aggregate item frequency and units sold from transactions
  const salesCountMap = React.useMemo(() => {
    const map: Record<string, number> = {};
    (transactions || []).forEach((tx) => {
      (tx.items || []).forEach((item) => {
        const pId = item.product?.id;
        if (pId) {
          map[pId] = (map[pId] || 0) + (Number(item.quantity) || 1);
        }
      });
    });
    return map;
  }, [transactions]);

  // Top 10 Most Frequently Sold Items ("Favorites") for one-click selection
  const favoriteProducts = React.useMemo(() => {
    const sorted = [...products].sort((a, b) => {
      const soldA = salesCountMap[a.id] ?? (performanceMap[a.id]?.unitsSold ?? 0);
      const soldB = salesCountMap[b.id] ?? (performanceMap[b.id]?.unitsSold ?? 0);
      if (soldB !== soldA) return soldB - soldA;
      // In-stock items prioritized
      return (b.stockQuantity || 0) - (a.stockQuantity || 0);
    });

    return sorted.slice(0, 10);
  }, [products, salesCountMap, performanceMap]);

  const favoriteProductIds = React.useMemo(() => {
    return new Set(favoriteProducts.map((p) => p.id));
  }, [favoriteProducts]);

  // 5 Most Recently Created Products for faster access to new inventory
  const recentlyAddedProducts = React.useMemo(() => {
    const sorted = [...products].sort((a, b) => {
      // Prioritize createdAt timestamp
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (!isNaN(timeA) && !isNaN(timeB) && timeB !== timeA) {
        return timeB - timeA;
      }
      // If timestamps are equal or missing, check updatedAt
      const updatedA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const updatedB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      if (!isNaN(updatedA) && !isNaN(updatedB) && updatedB !== updatedA) {
        return updatedB - updatedA;
      }
      return b.id.localeCompare(a.id);
    });
    return sorted.slice(0, 5);
  }, [products]);

  const recentlyAddedProductIds = React.useMemo(() => {
    return new Set(recentlyAddedProducts.map((p) => p.id));
  }, [recentlyAddedProducts]);

  // Favorites Grid Section Selector: 'all' (Both Top 10 & Recently Added) vs 'top_selling' vs 'recently_added'
  const [favoritesSectionView, setFavoritesSectionView] = useState<'all' | 'top_selling' | 'recently_added'>(() =>
    initialPrefsRef.current?.favoritesSectionView || 'all'
  );

  // Persist per-store lightweight UI preferences (grid/list, favorites strip) across reloads & completed sales
  useEffect(() => {
    safeSetJSON(storePrefsKey, {
      viewMode,
      showFavoritesGrid,
      favoritesSectionView,
    } satisfies PosUiPrefs);
  }, [storePrefsKey, viewMode, showFavoritesGrid, favoritesSectionView]);

  // Cart State - Restored from per-store active sale draft when Enable Cache On Cart is active
  const [cart, setCart] = useState<CartItem[]>(() =>
    Array.isArray(initialSavedDraftRef.current?.cart) ? initialSavedDraftRef.current.cart : []
  );

  // Selected item ID during sale for visual highlight & auditory cue
  const [selectedCartItemId, setSelectedCartItemId] = useState<string | null>(
    () => initialSavedDraftRef.current?.selectedCartItemId || null
  );

  // Subtle audio cue whenever an item is selected or added during sales
  const playItemSelectAudioCue = React.useCallback(() => {
    try {
      const ctx = getSharedAudioContext();
      if (ctx) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        // Subtle, crisp pleasant tap (sine wave glides 880Hz -> 1100Hz in 35ms)
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1100, ctx.currentTime + 0.035);

        // Soft, non-intrusive volume (0.09 gain) with quick smooth decay
        gain.gain.setValueAtTime(0.09, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.075);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start();
        osc.stop(ctx.currentTime + 0.075);
      }
    } catch (_) {
      // Audio playback suppressed if browser prevents autoplay
    }

    if ('vibrate' in navigator) {
      try {
        navigator.vibrate(20);
      } catch (_) {}
    }
  }, []);

  // Sync selectedCartItemId if item line is no longer in cart
  useEffect(() => {
    if (cart.length === 0) {
      setSelectedCartItemId(null);
    } else if (
      selectedCartItemId &&
      !cart.some(
        (item) =>
          getCartLineKey(item) === selectedCartItemId ||
          item.product.id === selectedCartItemId
      )
    ) {
      const last = cart[cart.length - 1];
      setSelectedCartItemId(last ? getCartLineKey(last) : null);
    }
  }, [cart, selectedCartItemId]);

  const [selectedCustomer, setSelectedCustomer] = useState<Customer>(() => {
    const defaultCust = customers[0] || { id: 'cust-1', name: 'Walk-in Customer', phone: 'N/A', totalPurchases: 0, currentBalanceDue: 0 };
    const saved = initialSavedDraftRef.current?.selectedCustomer;
    if (saved && saved.id) {
      const fresh = customers.find((c) => c.id === saved.id);
      return fresh || saved;
    }
    return defaultCust;
  });

  const [discountAmount, setDiscountAmount] = useState<number>(
    () => initialSavedDraftRef.current?.discountAmount ?? 0
  );

  const [discountMode, setDiscountMode] = useState<'fixed' | 'percentage'>(
    () => initialSavedDraftRef.current?.discountMode ?? 'fixed'
  );

  const [discountInputVal, setDiscountInputVal] = useState<string>(
    () => initialSavedDraftRef.current?.discountInputVal ?? ''
  );

  const [saleMarkupInputVal, setSaleMarkupInputVal] = useState<string>(
    () => initialSavedDraftRef.current?.saleMarkupInputVal ?? ''
  );

  const [saleMarkupAmount, setSaleMarkupAmount] = useState<number>(
    () => initialSavedDraftRef.current?.saleMarkupAmount ?? 0
  );

  const [taxRate, setTaxRate] = useState<number>(
    () => initialSavedDraftRef.current?.taxRate ?? 0
  );

  // Item-Level Manual Discount State
  const [editingItemDiscountId, setEditingItemDiscountId] = useState<string | null>(null);
  const [itemDiscountMode, setItemDiscountMode] = useState<'fixed' | 'percentage'>('fixed');
  const [itemDiscountInputVal, setItemDiscountInputVal] = useState<string>('');

  // Admin Discount Authorization State ("Only admin can give discount")
  const adminUsers = allUsers.filter((u) => u.role === 'Admin');
  const [discountAuthorizedBy, setDiscountAuthorizedBy] = useState<string | null>(
    currentUser.role === 'Admin' ? `${currentUser.name} (Admin)` : null
  );
  const [showAdminDiscountAuthModal, setShowAdminDiscountAuthModal] = useState(false);
  const [selectedAdminId, setSelectedAdminId] = useState<string>(adminUsers[0]?.id || '');
  const [adminPinInput, setAdminPinInput] = useState<string>('');
  const [adminAuthError, setAdminAuthError] = useState<string>('');
  const [supervisorDiscountMode, setSupervisorDiscountMode] = useState<'fixed' | 'percentage'>('fixed');
  const [tempDiscountVal, setTempDiscountVal] = useState<number>(100);
  const [pendingDiscountOverride, setPendingDiscountOverride] = useState<{
    kind: 'item' | 'sale' | 'payment';
    productId?: string;
    lineKey?: string;
    mode: 'fixed' | 'percentage';
    value: number;
  } | null>(null);

  // Guard state for selling below buying price when shopControls.canSellBelowBuyingPrice is OFF
  const [belowCostOverrideAuthorizedBy, setBelowCostOverrideAuthorizedBy] = useState<string | null>(null);
  const [showBelowCostOverrideModal, setShowBelowCostOverrideModal] = useState(false);
  const [belowCostPinInput, setBelowCostPinInput] = useState('');
  const [belowCostPinError, setBelowCostPinError] = useState('');
  const [pendingBelowCostPayments, setPendingBelowCostPayments] = useState<PaymentBreakdown[] | undefined>(undefined);

  // Guard state for Credit Customer Required (blocking anonymous Walk-in credit sales)
  const [creditCustName, setCreditCustName] = useState('');
  const [creditCustPhone, setCreditCustPhone] = useState('');
  const [creditCustLocation, setCreditCustLocation] = useState('');
  const [creditCustError, setCreditCustError] = useState('');
  const creditCustomerSectionRef = useRef<HTMLDivElement | null>(null);

  // Guard state for KSh 0 selling price confirmation before completing sale
  const [showZeroPriceWarningModal, setShowZeroPriceWarningModal] = useState(false);
  const [pendingZeroPricePayments, setPendingZeroPricePayments] = useState<PaymentBreakdown[] | undefined>(undefined);
  const [zeroPriceDraftInputs, setZeroPriceDraftInputs] = useState<Record<string, string>>({});

  // Sales Representative Attributed to this Sale (defaults to current logged-in user)
  const [selectedSalesRepId, setSelectedSalesRepId] = useState<string>(
    () => initialSavedDraftRef.current?.selectedSalesRepId || currentUser.id
  );

  const selectedSalesRep = (allUsers || []).find((u) => u.id === selectedSalesRepId) || currentUser;

  // Active Sales Rep Today's Commission Stats
  const todayStr = getLocalDateString();
  const repTodayTx = transactions.filter(
    (tx) => (tx.salesRepId === selectedSalesRep.id || (!tx.salesRepId && (tx.cashierId === selectedSalesRep.id || tx.cashierName === selectedSalesRep.name))) &&
      getTransactionLocalDateKey(tx) === todayStr
  );
  const repTodaySales = repTodayTx.reduce((sum, tx) => sum + tx.grandTotal, 0);

  // Helper to compute commission dynamically based on worker model
  const calculateWorkerCommission = (worker: Employee, saleAmount: number, itemsList: CartItem[]) => {
    const commType = worker.commissionType || 'percentage';

    if (commType === 'fixed_per_sale') {
      const fixed = worker.fixedCommissionPerSale || 50;
      const rate = saleAmount > 0 ? parseFloat(((fixed / saleAmount) * 100).toFixed(2)) : 0;
      return {
        amount: fixed,
        rate,
        modelDescription: `Fixed ${formatMoney(fixed)}/sale`
      };
    }

    if (commType === 'profit_share') {
      const profitRate = worker.profitShareRate || 15;
      let totalProfit = 0;
      itemsList.forEach((item) => {
        const itemProfit = ((item.unitPrice - item.discount) - (item.product.costPrice || 0)) * item.quantity;
        totalProfit += Math.max(0, itemProfit);
      });
      const amount = Math.round(totalProfit * (profitRate / 100));
      const rate = saleAmount > 0 ? parseFloat(((amount / saleAmount) * 100).toFixed(2)) : 0;
      return {
        amount,
        rate,
        modelDescription: `${profitRate}% Margin Profit Share`
      };
    }

    if (commType === 'tiered' && worker.commissionTiers && worker.commissionTiers.length > 0) {
      const projected = repTodaySales + saleAmount;
      let activeTier = worker.commissionTiers[0];
      for (const t of worker.commissionTiers) {
        if (projected >= t.minSales && (t.maxSales === undefined || projected <= t.maxSales)) {
          activeTier = t;
          break;
        }
      }
      if (projected > (worker.commissionTiers[worker.commissionTiers.length - 1].minSales || 0)) {
        activeTier = worker.commissionTiers[worker.commissionTiers.length - 1];
      }
      const rate = activeTier.rate;
      const amount = Math.round(saleAmount * (rate / 100));
      return {
        amount,
        rate,
        modelDescription: `Tiered (${rate}%)`
      };
    }

    // Default: percentage
    const rate = worker.commissionRate !== undefined ? worker.commissionRate : 5;
    const amount = Math.round(saleAmount * (rate / 100));
    return {
      amount,
      rate,
      modelDescription: `${rate}% Sales Volume`
    };
  };

  // Modals State
  const [showScanner, setShowScanner] = useState(false);
  const [showAiReceiptScanner, setShowAiReceiptScanner] = useState(false);
  const [showQuickAddItemModal, setShowQuickAddItemModal] = useState<boolean>(() =>
    Boolean(initialSavedDraftRef.current?.showQuickAddItemModal)
  );
  const [quickAddInitialName, setQuickAddInitialName] = useState<string>(() =>
    typeof initialSavedDraftRef.current?.quickAddInitialName === 'string'
      ? initialSavedDraftRef.current.quickAddInitialName
      : ''
  );

  const openQuickAddProductModal = (prefillName?: string) => {
    const cleanName = (prefillName !== undefined ? prefillName : searchTerm).trim();
    setQuickAddInitialName(cleanName);
    setShowQuickAddItemModal(true);
  };
  const [showCheckoutModal, setShowCheckoutModal] = useState<boolean>(() =>
    Boolean(initialSavedDraftRef.current?.showCheckoutModal)
  );

  const [completedTx, setCompletedTx] = useState<Transaction | null>(null);
  const [showAddCustomerModal, setShowAddCustomerModal] = useState<boolean>(() =>
    Boolean(initialSavedDraftRef.current?.showAddCustomerModal)
  );
  const [showCustomerPickerModal, setShowCustomerPickerModal] = useState<boolean>(false);
  const [showNewSaleConfirmModal, setShowNewSaleConfirmModal] = useState(false);
  const [posNotice, setPosNotice] = useState<{ message: string; type: 'success' | 'warning' | 'info' } | null>(null);

  // M-PESA STK Push Modal State
  const [showMpesaPromptModal, setShowMpesaPromptModal] = useState(false);
  const [mpesaPromptAmount, setMpesaPromptAmount] = useState<number>(0);
  const [mpesaActiveRowIndex, setMpesaActiveRowIndex] = useState<number | null>(null);
  const [isDirectMpesaCheckout, setIsDirectMpesaCheckout] = useState(false);

  // Automated Transaction Summary SMS State
  const [showSmsLogsModal, setShowSmsLogsModal] = useState(false);
  const [autoSmsSummary, setAutoSmsSummary] = useState(isAutoSmsEnabled());

  // KRA e-TIMS (Optional per Customer) & KRA TOT Compliance States
  const getDefaultEtimsPolicy = () => {
    try {
      const saved = safeGetJSON<any>('printAndTaxSettings', null);
      return saved?.defaultEtimsPolicy === 'always';
    } catch {
      return false;
    }
  };
  const [isEtimsRequested, setIsEtimsRequested] = useState<boolean>(() => {
    if (typeof initialSavedDraftRef.current?.isEtimsRequested === 'boolean') {
      return initialSavedDraftRef.current.isEtimsRequested;
    }
    return getDefaultEtimsPolicy();
  });
  const [customerKraPin, setCustomerKraPin] = useState<string>(
    () => initialSavedDraftRef.current?.customerKraPin ?? ''
  );
  const [showKraTotModal, setShowKraTotModal] = useState(false);

  // Extended Transaction Settings Checkout & Cart States (Restored from draft when saved)
  const [last5RatesItemId, setLast5RatesItemId] = useState<string | null>(null);
  const [billingPartyName, setBillingPartyName] = useState<string>(
    () => initialSavedDraftRef.current?.billingPartyName ?? ''
  );
  const [customerPoNumber, setCustomerPoNumber] = useState<string>(
    () => initialSavedDraftRef.current?.customerPoNumber ?? ''
  );
  const [customerPoDate, setCustomerPoDate] = useState<string>(
    () => initialSavedDraftRef.current?.customerPoDate ?? ''
  );
  const [paymentDiscountAmount, setPaymentDiscountAmount] = useState<number>(
    () => initialSavedDraftRef.current?.paymentDiscountAmount ?? 0
  );
  const [linkedInvoiceRef, setLinkedInvoiceRef] = useState<string>(
    () => initialSavedDraftRef.current?.linkedInvoiceRef ?? ''
  );
  const [dueDateInput, setDueDateInput] = useState<string>(
    () => initialSavedDraftRef.current?.dueDateInput ?? ''
  );
  const [dueTimeInput, setDueTimeInput] = useState<string>(
    () => initialSavedDraftRef.current?.dueTimeInput ?? ''
  );
  const dueDateInputRef = useRef<HTMLInputElement>(null);
  const dueTimeInputRef = useRef<HTMLInputElement>(null);
  const [paymentTermsInput, setPaymentTermsInput] = useState<string>(
    () => initialSavedDraftRef.current?.paymentTermsInput ?? (txSettings.dueDatesPaymentTerms.defaultTerms || 'Net 14 Days')
  );
  const getDefaultCreditDueDays = (): number => {
    const configured = Number(txSettings.dueDatesPaymentTerms.defaultDueDays);
    return Number.isFinite(configured) && configured > 0 ? configured : 14;
  };
  const [transportMode, setTransportMode] = useState<string>(
    () => initialSavedDraftRef.current?.transportMode ?? (txSettings.transportationDetails.defaultMode || 'Boda Boda')
  );
  const [transportDriverName, setTransportDriverName] = useState<string>(
    () => initialSavedDraftRef.current?.transportDriverName ?? ''
  );
  const [transportVehicleRef, setTransportVehicleRef] = useState<string>(
    () => initialSavedDraftRef.current?.transportVehicleRef ?? ''
  );
  const [additionalChargeLabel, setAdditionalChargeLabel] = useState<string>(
    () => initialSavedDraftRef.current?.additionalChargeLabel ?? (txSettings.additionalCharges.defaultLabel || 'Delivery / Packaging Fee')
  );
  const [additionalChargeAmount, setAdditionalChargeAmount] = useState<number>(() => {
    if (typeof initialSavedDraftRef.current?.additionalChargeAmount === 'number') {
      return initialSavedDraftRef.current.additionalChargeAmount;
    }
    return txSettings.additionalCharges.enabled ? (txSettings.additionalCharges.defaultAmount || 0) : 0;
  });
  const [additionalFieldsValues, setAdditionalFieldsValues] = useState<Record<string, string>>(
    () => initialSavedDraftRef.current?.additionalFieldsValues ?? {}
  );

  const prevTxSyncKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const syncKey = JSON.stringify([
      txSettings.dueDatesPaymentTerms.enabled,
      txSettings.dueDatesPaymentTerms.defaultTerms,
      txSettings.dueDatesPaymentTerms.defaultDueDays,
      txSettings.transportationDetails.defaultMode,
      txSettings.additionalCharges.enabled,
      txSettings.additionalCharges.defaultLabel,
      txSettings.additionalCharges.defaultAmount,
    ]);
    const isInitialRun = prevTxSyncKeyRef.current === null;
    const txChanged = prevTxSyncKeyRef.current !== syncKey;
    prevTxSyncKeyRef.current = syncKey;

    if (isInitialRun && hasRestoredSavedDraftRef.current) {
      return;
    }
    if (!isInitialRun && !txChanged) {
      return;
    }

    if (isInitialRun || txChanged) {
      setPaymentTermsInput((prev) =>
        isInitialRun && prev ? prev : (txSettings.dueDatesPaymentTerms.defaultTerms || 'Net 14 Days')
      );
      if (txSettings.dueDatesPaymentTerms.enabled && txSettings.dueDatesPaymentTerms.defaultDueDays > 0 && !dueDateInput) {
        setDueDateInput(addDaysYmd(txSettings.dueDatesPaymentTerms.defaultDueDays));
      }
      setTransportMode((prev) =>
        isInitialRun && prev ? prev : (txSettings.transportationDetails.defaultMode || 'Boda Boda')
      );
      setAdditionalChargeLabel((prev) =>
        isInitialRun && prev ? prev : (txSettings.additionalCharges.defaultLabel || 'Delivery / Packaging Fee')
      );
      setAdditionalChargeAmount(
        txSettings.additionalCharges.enabled ? (txSettings.additionalCharges.defaultAmount || 0) : 0
      );
    }
  }, [
    txSettings.dueDatesPaymentTerms.enabled,
    txSettings.dueDatesPaymentTerms.defaultTerms,
    txSettings.dueDatesPaymentTerms.defaultDueDays,
    txSettings.transportationDetails.defaultMode,
    txSettings.additionalCharges.enabled,
    txSettings.additionalCharges.defaultLabel,
    txSettings.additionalCharges.defaultAmount,
  ]);

  // Add multiple items to cart (e.g. from AI vision scanner)
  const handleAddMultipleToCart = (itemsToAdd: { product: Product; quantity: number }[]) => {
    if (!itemsToAdd || itemsToAdd.length === 0) return;

    let lastAddedLineId: string | null = null;
    setCart((prev) => {
      let updated = [...prev];
      itemsToAdd.forEach(({ product, quantity }) => {
        const targetUnitPrice = product.sellingPrice;
        const targetLineId = makeCartLineId(product.id, targetUnitPrice);
        const otherQty = getTotalQtyForProduct(updated, product.id, targetLineId);
        const existingIdx = updated.findIndex(
          (item) =>
            item.product.id === product.id &&
            Math.abs(item.unitPrice - targetUnitPrice) < 0.005
        );
        if (existingIdx > -1) {
          const existing = updated[existingIdx];
          const maxForLine = Math.max(0, product.stockQuantity - otherQty);
          const newQty = Math.min(existing.quantity + quantity, maxForLine);
          updated[existingIdx] = {
            ...existing,
            lineId: getCartLineKey(existing),
            quantity: newQty,
            total: (existing.unitPrice - existing.discount) * newQty,
          };
          lastAddedLineId = getCartLineKey(updated[existingIdx]);
        } else {
          const remaining = Math.max(0, product.stockQuantity - getTotalQtyForProduct(updated, product.id));
          if (remaining <= 0) return;
          const qty = Math.min(quantity, remaining);
          const autoDisc =
            globalItemDiscountPct > 0
              ? Math.min(targetUnitPrice, Math.round((globalItemDiscountPct / 100) * targetUnitPrice))
              : 0;
          updated.push({
            lineId: targetLineId,
            product,
            quantity: qty,
            unitPrice: targetUnitPrice,
            discount: autoDisc,
            total: Math.max(0, targetUnitPrice - autoDisc) * qty,
          });
          lastAddedLineId = targetLineId;
        }
      });
      return updated;
    });

    if (lastAddedLineId) {
      setSelectedCartItemId(lastAddedLineId);
      playItemSelectAudioCue();
    }

    const totalQty = itemsToAdd.reduce((sum, item) => sum + item.quantity, 0);
    setPosNotice({
      type: 'success',
      message: `✨ AI identified & added ${totalQty} item(s) directly to the receipt!`,
    });
    setTimeout(() => setPosNotice(null), 3500);
  };

  // Handle adding a brand new product detected by AI Receipt Scanner
  const handleAddNewProductFromAiReceipt = (
    newProduct: Product,
    andAddToCart: boolean = true,
    quantity: number = 1
  ) => {
    const rawName = (newProduct.name || '').trim();
    const cleanName = (!rawName || /^scanned\s*item$/i.test(rawName) || /^unknown\s*product$/i.test(rawName))
      ? `${newProduct.category || 'General'} Item #${newProduct.sku?.slice(-4) || '101'}`
      : rawName;

    const rawDesc = (newProduct.description || '').trim();
    const cleanDesc = (!rawDesc || rawDesc.toLowerCase() === cleanName.toLowerCase())
      ? `${cleanName} (${newProduct.category || 'General'}). Added via AI scanner.`
      : rawDesc;

    const sanitizedProduct: Product = {
      ...newProduct,
      name: cleanName,
      description: cleanDesc,
      imageUrl: newProduct.imageUrl || '',
    };

    const existingMatch = findDuplicateProduct(sanitizedProduct, products);
    if (existingMatch) {
      const existing = existingMatch.existingProduct;
      if (andAddToCart) {
        if (existing.stockQuantity > 0) {
          handleAddMultipleToCart([{ product: existing, quantity }]);
          setPosNotice({
            type: 'warning',
            message: `Blocked duplicate item ("${existing.name}" already exists by ${existingMatch.matchReason} • Stock: ${existing.stockQuantity}). Added existing item to receipt instead.`,
          });
        } else {
          setPosNotice({
            type: 'warning',
            message: `Blocked duplicate item: "${existing.name}" already exists (${existingMatch.matchReason}) and is currently out of stock.`,
          });
        }
      } else {
        setPosNotice({
          type: 'warning',
          message: `Blocked duplicate item: "${existing.name}" already exists in store inventory (${existingMatch.matchReason}).`,
        });
      }
      setTimeout(() => setPosNotice(null), 4500);
      return;
    }

    // 1. Save new product to store catalog & cloud sync
    if (onSaveProduct) {
      onSaveProduct(sanitizedProduct);
    }

    // 2. Add to sales receipt cart if requested
    if (andAddToCart) {
      handleAddMultipleToCart([{ product: sanitizedProduct, quantity }]);
    }

    setPosNotice({
      type: 'success',
      message: `✨ Added "${sanitizedProduct.name}" to store inventory${andAddToCart ? ' & sales receipt' : ''}!`,
    });
    setTimeout(() => setPosNotice(null), 3500);
  };

  // Handle batch adding multiple new products detected by AI Receipt Scanner
  const handleBatchAddNewProductsFromAiReceipt = (
    newItems: { product: Product; quantity: number }[],
    andAddToCart: boolean = true
  ) => {
    if (!newItems || newItems.length === 0) return;

    const sanitizedItems = newItems.map((item, idx) => {
      const p = item.product;
      const rawName = (p.name || '').trim();
      const cleanName = (!rawName || /^scanned\s*item$/i.test(rawName) || /^unknown\s*product/i.test(rawName))
        ? `${p.category || 'General'} Item #${idx + 1}`
        : rawName;

      const rawDesc = (p.description || '').trim();
      const cleanDesc = (!rawDesc || rawDesc.toLowerCase() === cleanName.toLowerCase())
        ? `${cleanName} (${p.category || 'General'}). Added via AI scanner.`
        : rawDesc;

      return {
        quantity: item.quantity,
        product: {
          ...p,
          name: cleanName,
          description: cleanDesc,
          imageUrl: p.imageUrl || '',
        },
      };
    });

    const uniqueNewItems: { product: Product; quantity: number }[] = [];
    const matchedExistingForCart: { product: Product; quantity: number }[] = [];
    let skippedDupCount = 0;
    const acceptedProducts: Product[] = [...products];

    sanitizedItems.forEach((item) => {
      const dup = findDuplicateProduct(item.product, acceptedProducts);
      if (dup) {
        skippedDupCount += 1;
        if (andAddToCart && dup.existingProduct.stockQuantity > 0) {
          matchedExistingForCart.push({ product: dup.existingProduct, quantity: item.quantity });
        }
      } else {
        acceptedProducts.push(item.product);
        uniqueNewItems.push(item);
      }
    });

    const productsToSave = uniqueNewItems.map((item) => item.product);
    if (productsToSave.length > 0) {
      if (onBatchImportProducts) {
        onBatchImportProducts(productsToSave, false);
      } else if (onSaveProduct) {
        productsToSave.forEach((p) => onSaveProduct(p));
      }
    }

    if (andAddToCart) {
      const cartItems = [...uniqueNewItems, ...matchedExistingForCart];
      if (cartItems.length > 0) {
        handleAddMultipleToCart(cartItems);
      }
    }

    if (skippedDupCount > 0 && productsToSave.length === 0) {
      setPosNotice({
        type: 'warning',
        message: `Blocked ${skippedDupCount} duplicate item(s) already in store inventory.${andAddToCart && matchedExistingForCart.length > 0 ? ` Added ${matchedExistingForCart.length} existing item(s) to receipt instead.` : ''}`,
      });
    } else if (skippedDupCount > 0) {
      setPosNotice({
        type: 'info',
        message: `✨ Added ${productsToSave.length} new product(s); skipped ${skippedDupCount} duplicate(s) already in store.`,
      });
    } else {
      setPosNotice({
        type: 'success',
        message: `✨ Added ${productsToSave.length} new product(s) to store catalog${andAddToCart ? ' & sales receipt' : ''}!`,
      });
    }
    setTimeout(() => setPosNotice(null), 4000);
  };

  // Handle saving a quick-added item from POS Checkout mode and optionally adding to current cart
  const handleQuickAddProductSaved = (savedProduct: Product, options?: { addToCart: boolean }) => {
    onSaveProduct?.(savedProduct);
    setShowQuickAddItemModal(false);
    handleClearSearch();

    if (options?.addToCart) {
      const effectiveStock = Math.max(1, Number(savedProduct.stockQuantity || 0));
      const cartReadyProduct: Product =
        savedProduct.stockQuantity >= 1
          ? savedProduct
          : { ...savedProduct, stockQuantity: effectiveStock };

      const targetLineId = makeCartLineId(cartReadyProduct.id, cartReadyProduct.sellingPrice);
      setCart((prev) => {
        const existingIdx = prev.findIndex(
          (item) =>
            item.product.id === cartReadyProduct.id &&
            Math.abs(item.unitPrice - cartReadyProduct.sellingPrice) < 0.005
        );
        if (existingIdx > -1) {
          const existing = prev[existingIdx];
          const otherQty = getTotalQtyForProduct(prev, cartReadyProduct.id, getCartLineKey(existing));
          const maxForLine = Math.max(1, cartReadyProduct.stockQuantity - otherQty);
          const newQty = Math.min(existing.quantity + 1, maxForLine);
          const updated = [...prev];
          updated[existingIdx] = {
            ...existing,
            lineId: getCartLineKey(existing),
            product: cartReadyProduct,
            quantity: newQty,
            total: Math.max(0, existing.unitPrice - existing.discount) * newQty,
          };
          return updated;
        }
        const autoDisc =
          globalItemDiscountPct > 0
            ? Math.min(
                cartReadyProduct.sellingPrice,
                Math.round((globalItemDiscountPct / 100) * cartReadyProduct.sellingPrice)
              )
            : 0;
        return [
          ...prev,
          {
            lineId: targetLineId,
            product: cartReadyProduct,
            quantity: 1,
            unitPrice: cartReadyProduct.sellingPrice,
            discount: autoDisc,
            total: Math.max(0, cartReadyProduct.sellingPrice - autoDisc),
          },
        ];
      });
      setSelectedCartItemId(targetLineId);
      playItemSelectAudioCue();
      setPosNotice({
        type: 'success',
        message: `Added "${savedProduct.name}" to inventory & current sale cart!`,
      });
    } else {
      setPosNotice({
        type: 'success',
        message: `Saved "${savedProduct.name}" to store inventory!`,
      });
    }
    setTimeout(() => setPosNotice(null), 3500);
  };

  const getPreferredDefaultPaymentMethod = (): PaymentMethod =>
    txSettings.cashSaleByDefault
      ? 'cash'
      : ((txSettings.defaultPaymentMethod as PaymentMethod) || 'mpesa');

  const resetActiveSaleDraftState = (options?: { preserveReceiptPreview?: boolean }) => {
    const defaultCustomer =
      customers[0] || { id: 'cust-1', name: 'Walk-in Customer', phone: 'N/A', totalPurchases: 0, currentBalanceDue: 0 };
    const preferredMethod = getPreferredDefaultPaymentMethod();
    const todayLocal = getLocalDateString();
    const defaultAddCharge = txSettings.additionalCharges.enabled
      ? (txSettings.additionalCharges.defaultAmount || 0)
      : 0;
    const defaultAddLabel = txSettings.additionalCharges.defaultLabel || 'Delivery / Packaging Fee';
    const defaultTerms = txSettings.dueDatesPaymentTerms.defaultTerms || 'Net 14 Days';
    const defaultTransport = txSettings.transportationDetails.defaultMode || 'Boda Boda';
    let defaultDue = '';
    if (txSettings.dueDatesPaymentTerms.enabled && txSettings.dueDatesPaymentTerms.defaultDueDays > 0) {
      defaultDue = addDaysYmd(txSettings.dueDatesPaymentTerms.defaultDueDays);
    }

    setCart([]);
    setSelectedCartItemId(null);
    setSelectedCustomer(defaultCustomer);
    setDiscountAmount(0);
    setDiscountInputVal('');
    setDiscountMode('fixed');
    setSaleMarkupAmount(0);
    setSaleMarkupInputVal('');
    setTaxRate(0);
    setEditingItemDiscountId(null);
    setItemDiscountInputVal('');
    if (currentUser.role !== 'Admin') {
      setDiscountAuthorizedBy(null);
    }
    setBelowCostOverrideAuthorizedBy(null);
    setBackdatePinUnlocked(false);
    setShowBackdatePinModal(false);
    setBackdatePinInput('');
    setBackdatePinError('');
    setCreditCustName('');
    setCreditCustPhone('');
    setCreditCustLocation('');
    setCreditCustError('');
    setShowZeroPriceWarningModal(false);
    setPendingZeroPricePayments(undefined);
    setZeroPriceDraftInputs({});
    setSearchTerm('');
    setDebouncedSearchTerm('');
    setIsSearchFocused(false);
    setSelectedCategory('All');
    setPerformanceFilter('All');
    setSelectedSupplier('All');
    setPriceRange('all');
    setProductAge('all');
    setShowAdvancedFilters(false);
    setShowCheckoutModal(false);
    setShowMpesaPromptModal(false);
    setShowNewSaleConfirmModal(false);
    setShowQuickAddItemModal(false);
    setQuickAddInitialName('');
    setShowAddCustomerModal(false);
    setNewCustName('');
    setNewCustPhone('');
    setNewCustEmail('');
    setCustPhonebookNotice('');
    setApplyDepositAmount(0);
    setHasCustomPaymentSelection(false);
    setPaymentEntries([{ method: preferredMethod, amount: 0, reference: '' }]);
    setSaleNotes('');
    setSelectedSalesRepId(currentUser.id);
    setBillingPartyName('');
    setCustomerPoNumber('');
    setCustomerPoDate('');
    setPaymentDiscountAmount(0);
    setLinkedInvoiceRef('');
    setDueDateInput(defaultDue);
    setDueTimeInput('');
    setPaymentTermsInput(defaultTerms);
    setTransportMode(defaultTransport);
    setTransportDriverName('');
    setTransportVehicleRef('');
    setAdditionalChargeLabel(defaultAddLabel);
    setAdditionalChargeAmount(defaultAddCharge);
    setAdditionalFieldsValues({});
    setIsEtimsRequested(getDefaultEtimsPolicy());
    setCustomerKraPin('');
    setLast5RatesItemId(null);
    setSaleDate(todayLocal);
    setMobileTab('catalog');
    setPriceMode('retail');
    if (!options?.preserveReceiptPreview) {
      setCompletedTx(null);
    }
    hasRestoredSavedDraftRef.current = false;
    skipNextUnmountFlushRef.current = true;
    safeRemove(storeDraftKey);
    safeRemove(quickAddDraftKey);
    safeRemove(ACTIVE_SALE_DRAFT_KEY);
    safeRemove('retail_pos_pos_search');
  };

  // Core New Sale / Clear Cart Action Execution
  const executeNewSale = () => {
    resetActiveSaleDraftState();
    setPosNotice({ message: 'New sale initialized! Register is fresh and ready for items.', type: 'success' });
    setTimeout(() => {
      setPosNotice(null);
    }, 3500);
    if (onNewSaleStarted) {
      onNewSaleStarted();
    }
  };

  // Trigger New Sale / Clear Cart with guard if cart already contains items
  const handleTriggerNewSale = () => {
    if (cart.length > 0) {
      setShowNewSaleConfirmModal(true);
    } else {
      executeNewSale();
    }
  };

  // Sync with external new sale trigger (from top header or sidebar) — consume only once per trigger
  const handledNewSaleTriggerRef = useRef<number>(0);
  useEffect(() => {
    if (newSaleTrigger && newSaleTrigger > 0 && newSaleTrigger !== handledNewSaleTriggerRef.current) {
      handledNewSaleTriggerRef.current = newSaleTrigger;
      if (cartRef.current.length > 0) {
        setShowNewSaleConfirmModal(true);
        if (onNewSaleStarted) {
          onNewSaleStarted();
        }
      } else {
        executeNewSale();
      }
    }
  }, [newSaleTrigger]);

  // New Customer Form State
  const [newCustName, setNewCustName] = useState<string>(
    () => initialSavedDraftRef.current?.newCustName ?? ''
  );
  const [newCustPhone, setNewCustPhone] = useState<string>(
    () => initialSavedDraftRef.current?.newCustPhone ?? ''
  );
  const [newCustEmail, setNewCustEmail] = useState<string>(
    () => initialSavedDraftRef.current?.newCustEmail ?? ''
  );
  const [custPhonebookNotice, setCustPhonebookNotice] = useState('');
  const posCustVcfInputRef = React.useRef<HTMLInputElement>(null);

  const handlePickPhoneContactForPOS = async () => {
    setCustPhonebookNotice('');
    if (isContactPickerSupported()) {
      try {
        const picked = await pickFromDevicePhonebook(false);
        if (picked.length > 0) {
          const c = picked[0];
          setNewCustName(c.name || '');
          if (c.phone && c.phone !== 'N/A') setNewCustPhone(c.phone);
          if (c.email) setNewCustEmail(c.email);
          setCustPhonebookNotice(`✨ Auto-filled ${c.name} from phone book!`);
          setTimeout(() => setCustPhonebookNotice(''), 4000);
        }
      } catch {
        setCustPhonebookNotice('📱 Select your phone contacts file (.vcf / .csv) to auto-fill.');
        posCustVcfInputRef.current?.click();
      }
    } else {
      setCustPhonebookNotice('📱 Select your phone contacts file (.vcf / .csv) to auto-fill.');
      posCustVcfInputRef.current?.click();
    }
  };

  const handlePOSVcfUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const parsed = parseContactFile(text);
      if (parsed.length > 0) {
        const c = parsed[0];
        setNewCustName(c.name || '');
        if (c.phone && c.phone !== 'N/A') setNewCustPhone(c.phone);
        if (c.email) setNewCustEmail(c.email);
        setCustPhonebookNotice(`✨ Imported ${c.name} from contact card file!`);
        setTimeout(() => setCustPhonebookNotice(''), 4000);
      } else {
        setCustPhonebookNotice('No valid contact found in this file.');
      }
    };
    reader.readAsText(file);
    if (posCustVcfInputRef.current) posCustVcfInputRef.current.value = '';
  };

  // Payment Breakdown State for Partial Payments & Custom Selection Guard
  const [hasCustomPaymentSelection, setHasCustomPaymentSelection] = useState<boolean>(() =>
    Boolean(initialSavedDraftRef.current?.hasCustomPaymentSelection)
  );
  const [paymentEntries, setPaymentEntries] = useState<PaymentBreakdown[]>(() =>
    Array.isArray(initialSavedDraftRef.current?.paymentEntries) && initialSavedDraftRef.current.paymentEntries.length > 0
      ? initialSavedDraftRef.current.paymentEntries
      : [{ method: getPreferredDefaultPaymentMethod(), amount: 0, reference: '' }]
  );

  useEffect(() => {
    if (!hasCustomPaymentSelection && cart.length === 0 && !showCheckoutModal) {
      const preferred: PaymentMethod = getPreferredDefaultPaymentMethod();
      setPaymentEntries((prev) => {
        if (prev.length === 1 && prev[0].amount === 0 && prev[0].method !== preferred) {
          return [{ ...prev[0], method: preferred }];
        }
        return prev;
      });
    }
  }, [hasCustomPaymentSelection, txSettings.cashSaleByDefault, txSettings.defaultPaymentMethod, cart.length, showCheckoutModal]);

  const [applyDepositAmount, setApplyDepositAmount] = useState<number>(
    () => initialSavedDraftRef.current?.applyDepositAmount ?? 0
  );

  const [saleNotes, setSaleNotes] = useState<string>(
    () => initialSavedDraftRef.current?.saleNotes ?? ''
  );

  // One-time Sale Price / Grand Total Override Modal (strictly "This sale only" — never modifies master catalog)
  const [priceOverrideModal, setPriceOverrideModal] = useState<{
    mode: 'item' | 'grand_total';
    product?: Product;
    lineKey?: string;
    isSplit?: boolean;
    inputValue: string;
    quantity: number;
    isInCart: boolean;
    originalPrice: number;
  } | null>(null);

  const getInitialSafeSaleDate = (draft: ActiveSaleDraft | null | undefined): string => {
    const todayLocal = getLocalDateString();
    if (!draft) return todayLocal;
    const draftDate = draft.saleDate;
    if (typeof draftDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(draftDate)) {
      return todayLocal;
    }
    // Never carry a backdated saleDate across calendar days or into a new empty shift
    if (draft.updatedAt) {
      const draftSavedDay = getLocalDateString(new Date(draft.updatedAt));
      if (draftSavedDay !== todayLocal) {
        return todayLocal;
      }
    }
    if ((!draft.cart || draft.cart.length === 0) && draftDate !== todayLocal) {
      return todayLocal;
    }
    return draftDate > todayLocal ? todayLocal : draftDate;
  };

  const [saleDate, setSaleDate] = useState<string>(() =>
    getInitialSafeSaleDate(initialSavedDraftRef.current)
  );
  const lastActiveCalendarDayRef = useRef<string>(getLocalDateString());
  const prevShiftUserIdRef = useRef<string>(currentUser.id);

  // Automatically reset Backdate Mode to Today whenever the calendar day rolls over
  // (app reopened next morning, tab resumed past midnight, or kept open overnight)
  useEffect(() => {
    const resetIfNewDay = () => {
      const todayLocal = getLocalDateString();
      if (lastActiveCalendarDayRef.current !== todayLocal) {
        lastActiveCalendarDayRef.current = todayLocal;
        setSaleDate(todayLocal);
      }
    };
    const handleVisibility = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        resetIfNewDay();
      }
    };
    resetIfNewDay();
    const intervalId = window.setInterval(resetIfNewDay, 60000);
    window.addEventListener('focus', resetIfNewDay);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', resetIfNewDay);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Never leave Backdate Mode stuck across worker/admin shift switches
  useEffect(() => {
    if (prevShiftUserIdRef.current !== currentUser.id) {
      prevShiftUserIdRef.current = currentUser.id;
      setSaleDate(getLocalDateString());
    }
  }, [currentUser.id]);

  const buildCurrentDraftPayload = (): ActiveSaleDraft => ({
    cart,
    selectedCustomer,
    selectedCartItemId,
    mobileTab,
    priceMode,
    searchTerm,
    selectedCategory,
    performanceFilter,
    selectedSupplier,
    priceRange,
    productAge,
    showAdvancedFilters,
    discountAmount,
    discountMode,
    discountInputVal,
    saleMarkupAmount,
    saleMarkupInputVal,
    taxRate,
    saleNotes,
    saleDate,
    selectedSalesRepId,
    paymentEntries,
    hasCustomPaymentSelection,
    applyDepositAmount,
    showCheckoutModal,
    showQuickAddItemModal,
    quickAddInitialName,
    showAddCustomerModal,
    newCustName,
    newCustPhone,
    newCustEmail,
    isEtimsRequested,
    customerKraPin,
    billingPartyName,
    customerPoNumber,
    customerPoDate,
    paymentDiscountAmount,
    linkedInvoiceRef,
    dueDateInput,
    dueTimeInput,
    paymentTermsInput,
    transportMode,
    transportDriverName,
    transportVehicleRef,
    additionalChargeLabel,
    additionalChargeAmount,
    additionalFieldsValues,
    updatedAt: Date.now(),
  });

  const hasActiveDraftData = (draft: ActiveSaleDraft): boolean => {
    const todayLocal = getLocalDateString();
    const defaultCustId = customers[0]?.id || 'cust-1';
    const defaultAdditionalAmt = txSettings.additionalCharges.enabled
      ? (txSettings.additionalCharges.defaultAmount || 0)
      : 0;
    const defaultAdditionalLbl = txSettings.additionalCharges.defaultLabel || 'Delivery / Packaging Fee';
    const defaultTerms = txSettings.dueDatesPaymentTerms.defaultTerms || 'Net 14 Days';
    const defaultTransport = txSettings.transportationDetails.defaultMode || 'Boda Boda';
    const hasCustomFields = Boolean(
      draft.additionalFieldsValues &&
        Object.values(draft.additionalFieldsValues).some((v) => typeof v === 'string' && v.trim().length > 0)
    );
    const hasPaymentRefOrSplit = Boolean(
      draft.hasCustomPaymentSelection ||
        (Array.isArray(draft.paymentEntries) &&
          (draft.paymentEntries.length > 1 ||
            draft.paymentEntries.some((p) => (Number(p.amount) || 0) > 0 || Boolean(p.reference?.trim()))))
    );

    return Boolean(
      (draft.cart && draft.cart.length > 0) ||
        (draft.searchTerm && draft.searchTerm.length > 0) ||
        (draft.selectedCategory && draft.selectedCategory !== 'All') ||
        (draft.performanceFilter && draft.performanceFilter !== 'All') ||
        (draft.selectedSupplier && draft.selectedSupplier !== 'All') ||
        (draft.priceRange && draft.priceRange !== 'all') ||
        (draft.productAge && draft.productAge !== 'all') ||
        draft.showAdvancedFilters ||
        (draft.selectedCustomer && draft.selectedCustomer.id !== defaultCustId) ||
        draft.mobileTab === 'cart' ||
        draft.discountAmount > 0 ||
        (draft.discountInputVal && draft.discountInputVal.length > 0) ||
        draft.saleMarkupAmount > 0 ||
        (draft.saleMarkupInputVal && draft.saleMarkupInputVal.length > 0) ||
        draft.taxRate > 0 ||
        (draft.saleNotes && draft.saleNotes.length > 0) ||
        (draft.saleDate && draft.saleDate.length === 10 && draft.saleDate !== todayLocal) ||
        (draft.selectedSalesRepId && draft.selectedSalesRepId !== currentUser.id) ||
        hasPaymentRefOrSplit ||
        (draft.applyDepositAmount || 0) > 0 ||
        draft.showCheckoutModal ||
        draft.showQuickAddItemModal ||
        draft.showAddCustomerModal ||
        Boolean(draft.newCustName?.trim() || draft.newCustPhone?.trim() || draft.newCustEmail?.trim()) ||
        Boolean(draft.customerKraPin?.trim()) ||
        (typeof draft.isEtimsRequested === 'boolean' && draft.isEtimsRequested !== getDefaultEtimsPolicy()) ||
        Boolean(draft.billingPartyName?.trim()) ||
        Boolean(draft.customerPoNumber?.trim()) ||
        Boolean(draft.customerPoDate) ||
        (draft.paymentDiscountAmount || 0) > 0 ||
        Boolean(draft.linkedInvoiceRef?.trim()) ||
        Boolean(draft.transportDriverName?.trim() || draft.transportVehicleRef?.trim()) ||
        (typeof draft.transportMode === 'string' && draft.transportMode !== defaultTransport) ||
        Boolean(draft.dueTimeInput?.trim()) ||
        (typeof draft.paymentTermsInput === 'string' && draft.paymentTermsInput !== defaultTerms) ||
        (typeof draft.additionalChargeLabel === 'string' && draft.additionalChargeLabel !== defaultAdditionalLbl) ||
        (typeof draft.additionalChargeAmount === 'number' && draft.additionalChargeAmount !== defaultAdditionalAmt) ||
        hasCustomFields
    );
  };

  const applySavedDraftToState = (saved: ActiveSaleDraft | null, targetStoreId?: string) => {
    const defaultCust =
      customers[0] || { id: 'cust-1', name: 'Walk-in Customer', phone: 'N/A', totalPurchases: 0, currentBalanceDue: 0 };
    const prefs = safeGetJSON<Partial<PosUiPrefs> | null>(getPosPrefsStorageKey(targetStoreId), null);
    if (prefs?.viewMode === 'list' || prefs?.viewMode === 'grid') {
      setViewMode(prefs.viewMode);
    }
    if (typeof prefs?.showFavoritesGrid === 'boolean') {
      setShowFavoritesGrid(prefs.showFavoritesGrid);
    }
    if (prefs?.favoritesSectionView && ['all', 'top_selling', 'recently_added'].includes(prefs.favoritesSectionView)) {
      setFavoritesSectionView(prefs.favoritesSectionView);
    }

    if (saved) {
      hasRestoredSavedDraftRef.current = true;
      setCart(saved.cart || []);
      const matchedCustomer = saved.selectedCustomer?.id
        ? customers.find((c) => c.id === saved.selectedCustomer?.id) || saved.selectedCustomer
        : defaultCust;
      setSelectedCustomer(matchedCustomer);
      setSelectedCartItemId(saved.selectedCartItemId || null);
      setMobileTab(saved.mobileTab === 'cart' ? 'cart' : 'catalog');
      setPriceMode(
        saved.priceMode === 'wholesale' && loadShopFeatures(targetStoreId).enableWholesalePricing
          ? 'wholesale'
          : 'retail'
      );
      const restoredSearch = typeof saved.searchTerm === 'string' ? saved.searchTerm : '';
      setSearchTerm(restoredSearch);
      setDebouncedSearchTerm(restoredSearch);
      setSelectedCategory(typeof saved.selectedCategory === 'string' ? saved.selectedCategory : 'All');
      setPerformanceFilter(saved.performanceFilter || 'All');
      setSelectedSupplier(typeof saved.selectedSupplier === 'string' ? saved.selectedSupplier : 'All');
      setPriceRange(typeof saved.priceRange === 'string' ? saved.priceRange : 'all');
      setProductAge(typeof saved.productAge === 'string' ? saved.productAge : 'all');
      setShowAdvancedFilters(Boolean(saved.showAdvancedFilters));
      setDiscountAmount(saved.discountAmount ?? 0);
      setDiscountMode(saved.discountMode === 'percentage' ? 'percentage' : 'fixed');
      setDiscountInputVal(saved.discountInputVal ?? '');
      setSaleMarkupAmount(saved.saleMarkupAmount ?? 0);
      setSaleMarkupInputVal(saved.saleMarkupInputVal ?? '');
      setTaxRate(saved.taxRate ?? 0);
      setSaleNotes(saved.saleNotes ?? '');
      setSaleDate(getInitialSafeSaleDate(saved));
      setSelectedSalesRepId(saved.selectedSalesRepId || currentUser.id);
      setHasCustomPaymentSelection(Boolean(saved.hasCustomPaymentSelection));
      setPaymentEntries(
        Array.isArray(saved.paymentEntries) && saved.paymentEntries.length > 0
          ? saved.paymentEntries
          : [{ method: getPreferredDefaultPaymentMethod(), amount: 0, reference: '' }]
      );
      setApplyDepositAmount(saved.applyDepositAmount ?? 0);
      setShowCheckoutModal(Boolean(saved.showCheckoutModal));
      setShowQuickAddItemModal(Boolean(saved.showQuickAddItemModal));
      setQuickAddInitialName(typeof saved.quickAddInitialName === 'string' ? saved.quickAddInitialName : '');
      setShowAddCustomerModal(Boolean(saved.showAddCustomerModal));
      setNewCustName(saved.newCustName ?? '');
      setNewCustPhone(saved.newCustPhone ?? '');
      setNewCustEmail(saved.newCustEmail ?? '');
      setIsEtimsRequested(
        typeof saved.isEtimsRequested === 'boolean' ? saved.isEtimsRequested : getDefaultEtimsPolicy()
      );
      setCustomerKraPin(saved.customerKraPin ?? '');
      setBillingPartyName(saved.billingPartyName ?? '');
      setCustomerPoNumber(saved.customerPoNumber ?? '');
      setCustomerPoDate(saved.customerPoDate ?? '');
      setPaymentDiscountAmount(saved.paymentDiscountAmount ?? 0);
      setLinkedInvoiceRef(saved.linkedInvoiceRef ?? '');
      setDueDateInput(saved.dueDateInput ?? '');
      setDueTimeInput(saved.dueTimeInput ?? '');
      setPaymentTermsInput(
        saved.paymentTermsInput ?? (txSettings.dueDatesPaymentTerms.defaultTerms || 'Net 14 Days')
      );
      setTransportMode(
        saved.transportMode ?? (txSettings.transportationDetails.defaultMode || 'Boda Boda')
      );
      setTransportDriverName(saved.transportDriverName ?? '');
      setTransportVehicleRef(saved.transportVehicleRef ?? '');
      setAdditionalChargeLabel(
        saved.additionalChargeLabel ?? (txSettings.additionalCharges.defaultLabel || 'Delivery / Packaging Fee')
      );
      setAdditionalChargeAmount(
        typeof saved.additionalChargeAmount === 'number'
          ? saved.additionalChargeAmount
          : txSettings.additionalCharges.enabled
          ? (txSettings.additionalCharges.defaultAmount || 0)
          : 0
      );
      setAdditionalFieldsValues(saved.additionalFieldsValues ?? {});
    } else {
      hasRestoredSavedDraftRef.current = false;
      setCart([]);
      setSelectedCustomer(defaultCust);
      setSelectedCartItemId(null);
      setMobileTab('catalog');
      setPriceMode('retail');
      setSearchTerm('');
      setDebouncedSearchTerm('');
      setSelectedCategory('All');
      setPerformanceFilter('All');
      setSelectedSupplier('All');
      setPriceRange('all');
      setProductAge('all');
      setShowAdvancedFilters(false);
      setDiscountAmount(0);
      setDiscountMode('fixed');
      setDiscountInputVal('');
      setSaleMarkupAmount(0);
      setSaleMarkupInputVal('');
      setTaxRate(0);
      setSaleNotes('');
      setSaleDate(getLocalDateString());
      setBackdatePinUnlocked(false);
      setShowBackdatePinModal(false);
      setBackdatePinInput('');
      setBackdatePinError('');
      setSelectedSalesRepId(currentUser.id);
      setHasCustomPaymentSelection(false);
      setPaymentEntries([{ method: getPreferredDefaultPaymentMethod(), amount: 0, reference: '' }]);
      setApplyDepositAmount(0);
      setShowCheckoutModal(false);
      setShowQuickAddItemModal(false);
      setQuickAddInitialName('');
      setShowAddCustomerModal(false);
      setNewCustName('');
      setNewCustPhone('');
      setNewCustEmail('');
      setIsEtimsRequested(getDefaultEtimsPolicy());
      setCustomerKraPin('');
      setBillingPartyName('');
      setCustomerPoNumber('');
      setCustomerPoDate('');
      setPaymentDiscountAmount(0);
      setLinkedInvoiceRef('');
      setDueDateInput('');
      setDueTimeInput('');
      setPaymentTermsInput(txSettings.dueDatesPaymentTerms.defaultTerms || 'Net 14 Days');
      setTransportMode(txSettings.transportationDetails.defaultMode || 'Boda Boda');
      setTransportDriverName('');
      setTransportVehicleRef('');
      setAdditionalChargeLabel(txSettings.additionalCharges.defaultLabel || 'Delivery / Packaging Fee');
      setAdditionalChargeAmount(
        txSettings.additionalCharges.enabled ? (txSettings.additionalCharges.defaultAmount || 0) : 0
      );
      setAdditionalFieldsValues({});
    }
  };

  // Unified Sale Draft Refs for synchronous flush on store switch / tab unmount / browser reload
  const cartRef = useRef<CartItem[]>(cart);
  cartRef.current = cart;
  const skipNextUnmountFlushRef = useRef<boolean>(false);

  const latestDraftRef = useRef<ActiveSaleDraft>(buildCurrentDraftPayload());
  latestDraftRef.current = buildCurrentDraftPayload();

  // Restore / isolate active sale draft cleanly when switching stores (flush previous store first)
  const prevStoreIdRef = useRef<string | undefined>(activeStoreId);
  useEffect(() => {
    if (prevStoreIdRef.current === activeStoreId) return;
    const prevKey = getPosDraftStorageKey(prevStoreIdRef.current);
    const prevCacheEnabled =
      isPersistablePosStore(prevStoreIdRef.current) &&
      loadShopFeatures(prevStoreIdRef.current).enableCartDraftCache;
    if (prevCacheEnabled && hasActiveDraftData(latestDraftRef.current)) {
      safeSetJSON(prevKey, { ...latestDraftRef.current, updatedAt: Date.now() });
    }

    prevStoreIdRef.current = activeStoreId;
    const nextCacheEnabled =
      isPersistablePosStore(activeStoreId) && loadShopFeatures(activeStoreId).enableCartDraftCache;
    const nextKey = getPosDraftStorageKey(activeStoreId);
    const saved = nextCacheEnabled
      ? safeGetJSON<ActiveSaleDraft | null>(
          nextKey,
          null,
          (val) => Boolean(val && typeof val === 'object' && Array.isArray(val.cart))
        )
      : null;

    applySavedDraftToState(saved, activeStoreId);
  }, [activeStoreId, customers, currentUser.id]);

  // Persist unified draft immediately per store whenever any selling input changes
  useEffect(() => {
    if (!isPersistablePosStore(activeStoreId)) return;
    if (!enableCacheOnCart) {
      safeRemove(storeDraftKey);
      LEGACY_POS_CACHE_KEYS.forEach((k) => safeRemove(k));
      return;
    }
    const payload = buildCurrentDraftPayload();
    if (!hasActiveDraftData(payload)) {
      safeRemove(storeDraftKey);
      return;
    }
    skipNextUnmountFlushRef.current = false;
    safeSetJSON(storeDraftKey, payload);
  }, [
    enableCacheOnCart,
    storeDraftKey,
    cart,
    selectedCustomer,
    selectedCartItemId,
    mobileTab,
    priceMode,
    searchTerm,
    selectedCategory,
    performanceFilter,
    selectedSupplier,
    priceRange,
    productAge,
    showAdvancedFilters,
    discountAmount,
    discountMode,
    discountInputVal,
    saleMarkupAmount,
    saleMarkupInputVal,
    taxRate,
    saleNotes,
    saleDate,
    selectedSalesRepId,
    paymentEntries,
    hasCustomPaymentSelection,
    applyDepositAmount,
    showCheckoutModal,
    showQuickAddItemModal,
    quickAddInitialName,
    showAddCustomerModal,
    newCustName,
    newCustPhone,
    newCustEmail,
    isEtimsRequested,
    customerKraPin,
    billingPartyName,
    customerPoNumber,
    customerPoDate,
    paymentDiscountAmount,
    linkedInvoiceRef,
    dueDateInput,
    dueTimeInput,
    paymentTermsInput,
    transportMode,
    transportDriverName,
    transportVehicleRef,
    additionalChargeLabel,
    additionalChargeAmount,
    additionalFieldsValues,
  ]);

  // Flush unsaved draft on sleep/background/pagehide/beforeunload/unmount & restore on wake (`visible`)
  useEffect(() => {
    const flushActiveDraftToStorage = () => {
      if (!isPersistablePosStore(activeStoreId) || !enableCacheOnCart || skipNextUnmountFlushRef.current) return;
      try {
        const snapshot = {
          ...latestDraftRef.current,
          updatedAt: Date.now(),
        };
        if (hasActiveDraftData(snapshot)) {
          safeSetJSON(storeDraftKey, snapshot);
        }
      } catch {}
    };

    const handlePosVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushActiveDraftToStorage();
      } else if (document.visibilityState === 'visible') {
        // Guard: if browser suspended and dropped in-memory draft while saved draft exists, restore without wiping
        if (enableCacheOnCart && cartRef.current.length === 0) {
          const savedDraft = safeGetJSON<ActiveSaleDraft | null>(
            storeDraftKey,
            null,
            (val) => Boolean(val && typeof val === 'object' && Array.isArray(val.cart))
          );
          if (savedDraft && hasActiveDraftData(savedDraft)) {
            applySavedDraftToState(savedDraft, activeStoreId);
          }
        }
        // Silently wake Firestore network channel without touching local cart state
        refreshFirestoreConnection().catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', handlePosVisibilityChange);
    window.addEventListener('pagehide', flushActiveDraftToStorage);
    window.addEventListener('beforeunload', flushActiveDraftToStorage);
    window.addEventListener(ROFANI_FLUSH_DRAFTS_EVENT, flushActiveDraftToStorage);
    return () => {
      flushActiveDraftToStorage();
      document.removeEventListener('visibilitychange', handlePosVisibilityChange);
      window.removeEventListener('pagehide', flushActiveDraftToStorage);
      window.removeEventListener('beforeunload', flushActiveDraftToStorage);
      window.removeEventListener(ROFANI_FLUSH_DRAFTS_EVENT, flushActiveDraftToStorage);
    };
  }, [enableCacheOnCart, storeDraftKey, activeStoreId]);

  const buildFinalTxDate = (dateVal: string): { isoDate: string; timestamp: number; saleDate: string } => {
    const now = new Date();
    const todayLocal = getLocalDateString(now);
    if (!dateVal || !dateVal.trim()) {
      return { isoDate: now.toISOString(), timestamp: now.getTime(), saleDate: todayLocal };
    }
    const clean = dateVal.trim();
    // Format: YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
      const clamped = !canBackdateEntries || clean > todayLocal ? todayLocal : clean;
      if (clamped === todayLocal) {
        return { isoDate: now.toISOString(), timestamp: now.getTime(), saleDate: todayLocal };
      }
      const [y, m, d] = clamped.split('-').map(Number);
      const target = new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds());
      return { isoDate: target.toISOString(), timestamp: target.getTime(), saleDate: clamped };
    }
    // Format: YYYY-MM-DDTHH:mm
    if (clean.includes('T')) {
      const target = new Date(clean);
      if (!isNaN(target.getTime())) {
        return { isoDate: target.toISOString(), timestamp: target.getTime(), saleDate: getLocalDateString(target) };
      }
    }
    const target = new Date(clean);
    if (!isNaN(target.getTime())) {
      return { isoDate: target.toISOString(), timestamp: target.getTime(), saleDate: getLocalDateString(target) };
    }
    return { isoDate: now.toISOString(), timestamp: now.getTime(), saleDate: todayLocal };
  };

  // Consolidate categories from categories prop and all unique categories in products
  const allCategoryNames = React.useMemo(() => {
    const namesSet = new Set<string>();
    (categories || []).forEach((c) => {
      if (c.name) namesSet.add(c.name.trim());
    });
    (products || []).forEach((p) => {
      if (p.category) namesSet.add(p.category.trim());
    });
    return Array.from(namesSet).sort((a, b) => a.localeCompare(b));
  }, [categories, products]);

  // Reset pagination cap to top 25 whenever search query or catalog filters change
  useEffect(() => {
    setVisibleResultsLimit(SEARCH_RESULT_PAGE_SIZE);
  }, [debouncedSearchTerm, selectedCategory, selectedSupplier, priceRange, productAge, performanceFilter]);

  // Memoized Filtered Products using 200ms debounced search query
  const filteredProducts = React.useMemo(() => {
    const normalizedQuery = debouncedSearchTerm.trim().toLowerCase();
    return products.filter((p) => {
      const matchesSearch =
        !normalizedQuery ||
        p.name.toLowerCase().includes(normalizedQuery) ||
        p.sku.toLowerCase().includes(normalizedQuery) ||
        (enableBarcode && p.barcode.toLowerCase().includes(normalizedQuery)) ||
        p.category.toLowerCase().includes(normalizedQuery) ||
        (p.supplierName && p.supplierName.toLowerCase().includes(normalizedQuery));

      const matchesCat =
        selectedCategory === 'All'
          ? true
          : selectedCategory === 'Favorites'
          ? favoriteProductIds.has(p.id)
          : selectedCategory === 'Recently Added'
          ? recentlyAddedProductIds.has(p.id)
          : p.category === selectedCategory;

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
      }

      return matchesSearch && matchesCat && matchesSupplier && matchesPrice && matchesAge && matchesPerf;
    });
  }, [
    products,
    debouncedSearchTerm,
    enableBarcode,
    selectedCategory,
    favoriteProductIds,
    recentlyAddedProductIds,
    selectedSupplier,
    priceRange,
    productAge,
    performanceFilter,
    performanceMap,
  ]);

  // Cap rendered DOM nodes to top 25 items (+ Show more) for instant mobile rendering
  const visibleProducts = React.useMemo(
    () => filteredProducts.slice(0, visibleResultsLimit),
    [filteredProducts, visibleResultsLimit]
  );

  // O(1) lookup maps so React.memo product rows only re-render when their own qty or override price changes
  const cartQtyMap = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.product.id, (map.get(item.product.id) || 0) + item.quantity);
    }
    return map;
  }, [cart]);

  const cartPriceMap = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.product.id, item.unitPrice);
    }
    return map;
  }, [cart]);

  // Add Item to Cart (stable callback identity so React.memo rows skip re-renders while typing)
  const handleAddToCart = React.useCallback(
    (product: Product) => {
      if (product.stockQuantity <= 0) {
        setPosNotice({
          type: 'info',
          message: `Out of stock: ${product.name} currently has 0 items available.`,
        });
        return;
      }

      if (enableExpiryTracking && product.expiryDate) {
        const expiryInfo = evaluateProductExpiry(product.expiryDate, expiryAlertDays);
        if (expiryInfo.status === 'expired') {
          setPosNotice({
            type: 'warning',
            message: `Expiry Alert: "${product.name}" expired on ${expiryInfo.formattedDate}. Inspect stock before selling.`,
          });
        } else if (expiryInfo.status === 'expiring_soon') {
          setPosNotice({
            type: 'warning',
            message: `Expiring Soon: "${product.name}" expires in ${expiryInfo.daysRemaining} day(s) (${expiryInfo.formattedDate}).`,
          });
        }
      }

      const isWholesaleTier =
        priceMode === 'wholesale' && Number(product.wholesalePrice) > 0;
      const activeUnitPrice = isWholesaleTier
        ? Number(product.wholesalePrice)
        : product.sellingPrice;
      const targetLineId = makeCartLineId(product.id, activeUnitPrice);

      setSelectedCartItemId(targetLineId);
      playItemSelectAudioCue();

      setCart((prev) => {
        const totalQtyForProduct = getTotalQtyForProduct(prev, product.id);
        if (totalQtyForProduct >= product.stockQuantity) {
          setPosNotice({
            type: 'info',
            message: `Stock limit reached: Only ${product.stockQuantity} ${product.unit} available for ${product.name}.`,
          });
          return prev;
        }
        const existingIndex = prev.findIndex(
          (item) =>
            item.product.id === product.id &&
            Math.abs(item.unitPrice - activeUnitPrice) < 0.005
        );
        if (existingIndex > -1) {
          const existing = prev[existingIndex];
          const updated = [...prev];
          const newQty = existing.quantity + 1;
          updated[existingIndex] = {
            ...existing,
            lineId: getCartLineKey(existing),
            quantity: newQty,
            total: (existing.unitPrice - existing.discount) * newQty,
          };
          return updated;
        } else {
          const autoDisc =
            globalItemDiscountPct > 0
              ? Math.min(activeUnitPrice, Math.round((globalItemDiscountPct / 100) * activeUnitPrice))
              : 0;
          return [
            ...prev,
            {
              lineId: targetLineId,
              product,
              quantity: 1,
              unitPrice: activeUnitPrice,
              priceTier: isWholesaleTier ? 'wholesale' : 'retail',
              discount: autoDisc,
              total: Math.max(0, activeUnitPrice - autoDisc),
            },
          ];
        }
      });
    },
    [
      playItemSelectAudioCue,
      enableExpiryTracking,
      globalItemDiscountPct,
      priceMode,
    ]
  );

  // Barcode Scanned Handler with smart normalization (trim, leading zeros, UPC/EAN, and QR audit links)
  const handleBarcodeScan = (barcodeRaw: string) => {
    if (!enableBarcode) return;
    let barcode = (barcodeRaw || '').trim();
    if (!barcode) return;

    if (barcode.startsWith('{') && barcode.endsWith('}')) {
      try {
        const parsed = JSON.parse(barcode);
        const jsonCode = parsed?.qr || parsed?.code || parsed?.sku || parsed?.barcode || parsed?.id || parsed?.itemAudit;
        if (typeof jsonCode === 'string' && jsonCode.trim()) {
          barcode = jsonCode.trim();
        }
      } catch (_) {}
    } else if (barcode.includes('itemAudit=') || barcode.includes('qr=') || barcode.includes('code=') || barcode.includes('sku=')) {
      try {
        const urlObj = new URL(barcode, window.location.origin);
        const extracted =
          urlObj.searchParams.get('itemAudit') ||
          urlObj.searchParams.get('qr') ||
          urlObj.searchParams.get('code') ||
          urlObj.searchParams.get('sku');
        if (extracted) barcode = extracted.trim();
      } catch (_) {}
    }

    const norm = (s?: string) => (s || '').trim().toLowerCase();
    const strip0 = (s?: string) => norm(s).replace(/^0+/, '');

    const found = products.find((p) => {
      const pId = norm(p.id);
      const pCode = norm(p.barcode);
      const pSku = norm(p.sku);
      const bCode = norm(barcode);
      if (pId === bCode || pCode === bCode || pSku === bCode) return true;
      if (strip0(pCode) && strip0(pCode) === strip0(bCode)) return true;
      if (pCode.length === 12 && '0' + pCode === bCode) return true;
      if (bCode.length === 12 && '0' + bCode === pCode) return true;
      return false;
    });

    if (onRecordScanLog) {
      onRecordScanLog({
        id: `scan-pos-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        barcode,
        productId: found?.id,
        productName: found ? found.name : `Unregistered QR Code (${barcode})`,
        category: found?.category || 'General',
        sku: found?.sku,
        sellingPrice: found?.sellingPrice,
        costPrice: found?.costPrice,
        stockQuantity: found?.stockQuantity,
        imageUrl: found?.imageUrl,
        scannedAt: new Date().toISOString(),
        userId: (selectedSalesRep || currentUser).id,
        userName: (selectedSalesRep || currentUser).name,
        userRole: (selectedSalesRep || currentUser).role,
        scanLocation: 'pos',
        deviceType: 'camera',
        actionTaken: found ? 'added_to_cart' : 'lookup_failed',
        notes: found ? `Scanned QR at POS checkout: added to cart` : `QR code not found in catalog`,
      });
    }

    if (found) {
      handleAddToCart(found);
      setPosNotice({
        type: 'success',
        message: `Added "${found.name}" (${formatMoney(found.sellingPrice)}) to cart!`
      });
      setTimeout(() => setPosNotice(null), 3500);
    } else {
      setPosNotice({
        type: 'info',
        message: `Scanned code "${barcode}" is not registered in your catalog.`
      });
      setTimeout(() => setPosNotice(null), 4000);
    }
  };

  // Quick Enter key handler in search input: auto-adds if exact barcode/SKU or single match (bypasses 200ms debounce for barcode guns)
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const trimmed = e.currentTarget.value.trim().toLowerCase();
      if (!trimmed) return;

      const exactMatch = products.find(
        (p) => (enableBarcode && p.barcode.toLowerCase() === trimmed) || p.sku.toLowerCase() === trimmed
      );
      if (exactMatch) {
        handleAddToCart(exactMatch);
        setSearchTerm('');
        setDebouncedSearchTerm('');
        return;
      }

      const instantMatches = products.filter(
        (p) =>
          p.name.toLowerCase().includes(trimmed) ||
          p.sku.toLowerCase().includes(trimmed) ||
          (enableBarcode && p.barcode.toLowerCase().includes(trimmed))
      );
      if (instantMatches.length === 1) {
        handleAddToCart(instantMatches[0]);
        setSearchTerm('');
        setDebouncedSearchTerm('');
      }
    }
  };

  // Cart Qty updates (keyed by lineKey; enforces combined stock limit across all split lines)
  const updateCartQty = (lineKeyOrProductId: string, delta: number) => {
    setSelectedCartItemId(lineKeyOrProductId);
    playItemSelectAudioCue();
    setCart((prev) => {
      return prev
        .map((item) => {
          const itemKey = getCartLineKey(item);
          if (itemKey === lineKeyOrProductId || item.product.id === lineKeyOrProductId && !prev.some((c) => getCartLineKey(c) === lineKeyOrProductId)) {
            const newQty = item.quantity + delta;
            if (delta > 0) {
              const otherQty = getTotalQtyForProduct(prev, item.product.id, itemKey);
              if (otherQty + newQty > item.product.stockQuantity) {
                setPosNotice({
                  type: 'info',
                  message: `Stock limit reached: Only ${item.product.stockQuantity} ${item.product.unit} available across all lines for ${item.product.name}.`,
                });
                return item;
              }
            }
            if (newQty <= 0) return null; // remove
            return {
              ...item,
              lineId: itemKey,
              quantity: newQty,
              total: (item.unitPrice - item.discount) * newQty,
            };
          }
          return item;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  const removeFromCart = (lineKeyOrProductId: string) => {
    setCart((prev) => {
      const matchesExactKey = prev.some((item) => getCartLineKey(item) === lineKeyOrProductId);
      return prev.filter((item) =>
        matchesExactKey
          ? getCartLineKey(item) !== lineKeyOrProductId
          : item.product.id !== lineKeyOrProductId
      );
    });
    if (editingItemDiscountId === lineKeyOrProductId) {
      setEditingItemDiscountId(null);
    }
    if (selectedCartItemId === lineKeyOrProductId) {
      setSelectedCartItemId(null);
    }
  };

  // Item-level manual discount updater (keyed by lineKey)
  const handleUpdateItemDiscount = (lineKeyOrProductId: string, discountPerUnit: number) => {
    setCart((prev) => {
      const matchesExactKey = prev.some((item) => getCartLineKey(item) === lineKeyOrProductId);
      return prev.map((item) => {
        const isMatch = matchesExactKey
          ? getCartLineKey(item) === lineKeyOrProductId
          : item.product.id === lineKeyOrProductId;
        if (isMatch) {
          const safeDiscount = Math.max(0, Math.min(item.unitPrice, discountPerUnit));
          return {
            ...item,
            discount: safeDiscount,
            total: (item.unitPrice - safeDiscount) * item.quantity,
          };
        }
        return item;
      });
    });
  };

  // Item-level manual custom unit price override (keeps stable lineId while typing inline; never alters catalog)
  const handleUpdateItemUnitPrice = (lineKeyOrProductId: string, newUnitPrice: number) => {
    const safePrice = Math.max(0, newUnitPrice);
    if (!canLowerPriceBelowSelling) {
      const targetItem =
        cartRef.current.find((item) => getCartLineKey(item) === lineKeyOrProductId) ||
        cartRef.current.find((item) => item.product.id === lineKeyOrProductId);
      if (targetItem) {
        const baseCatalogPrice = getCartItemCatalogSellingPrice(targetItem);
        if (baseCatalogPrice > 0 && safePrice < baseCatalogPrice - 0.01) {
          setPosNotice({
            type: 'info',
            message: `Lowering ${targetItem.product.name} below ${formatMoney(baseCatalogPrice)} requires Owner PIN.`,
          });
          setPendingDiscountOverride(null);
          setTempDiscountVal(0);
          setAdminPinInput('');
          setAdminAuthError('');
          setShowAdminDiscountAuthModal(true);
          return;
        }
      }
    }
    setCart((prev) => {
      const matchesExactKey = prev.some((item) => getCartLineKey(item) === lineKeyOrProductId);
      return prev.map((item) => {
        const isMatch = matchesExactKey
          ? getCartLineKey(item) === lineKeyOrProductId
          : item.product.id === lineKeyOrProductId;
        if (isMatch) {
          const safeDiscount = Math.min(safePrice, item.discount);
          const baseCatalogPrice =
            item.originalPrice ??
            (item.priceTier === 'wholesale' && Number(item.product.wholesalePrice) > 0
              ? Number(item.product.wholesalePrice)
              : item.product.sellingPrice);
          return {
            ...item,
            lineId: getCartLineKey(item),
            unitPrice: safePrice,
            originalPrice: baseCatalogPrice,
            soldPrice: safePrice,
            discount: safeDiscount,
            total: (safePrice - safeDiscount) * item.quantity,
          };
        }
        return item;
      });
    });
  };

  // Open compact one-time sale price override modal from item cards or specific checkout/cart lines
  const openQuickPriceOverrideForProduct = React.useCallback(
    (product: Product, targetLineKey?: string) => {
      if (product.stockQuantity <= 0) {
        setPosNotice({
          type: 'info',
          message: `Out of stock: ${product.name} currently has 0 items available.`,
        });
        return;
      }
      const existing = targetLineKey
        ? cartRef.current.find((item) => getCartLineKey(item) === targetLineKey)
        : cartRef.current.find((item) => item.product.id === product.id);
      const isWholesaleTier =
        priceMode === 'wholesale' && Number(product.wholesalePrice) > 0;
      const catalogPrice = isWholesaleTier
        ? Number(product.wholesalePrice)
        : product.sellingPrice;
      const currentEffective = existing ? existing.unitPrice : catalogPrice;
      const origPrice = existing?.originalPrice ?? catalogPrice;
      setPriceOverrideModal({
        mode: 'item',
        product,
        lineKey: targetLineKey,
        isSplit: false,
        inputValue: currentEffective > 0 ? String(currentEffective) : '',
        quantity: existing ? Math.max(1, existing.quantity) : 1,
        isInCart: Boolean(existing),
        originalPrice: origPrice,
      });
    },
    [priceMode]
  );

  // Item-level custom fields updaters (Free Qty, Count, Tax Mode)
  const handleUpdateItemMeta = (
    lineKeyOrProductId: string,
    patch: Partial<Pick<CartItem, 'freeQuantity' | 'customCount' | 'taxModeOnRate'>>
  ) => {
    setCart((prev) => {
      const matchesExactKey = prev.some((item) => getCartLineKey(item) === lineKeyOrProductId);
      return prev.map((item) => {
        const isMatch = matchesExactKey
          ? getCartLineKey(item) === lineKeyOrProductId
          : item.product.id === lineKeyOrProductId;
        return isMatch ? { ...item, ...patch } : item;
      });
    });
  };

  // Calculate Subtotals & Totals
  const grossSubtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const itemDiscountsTotal = cart.reduce((sum, item) => sum + (item.discount || 0) * item.quantity, 0);
  const itemsSubtotal = cart.reduce((sum, item) => sum + item.total, 0);

  // Compute sale-level manual or percentage discount (when Transaction wise Discount is enabled)
  let numDiscount = 0;
  const parsedSaleInput = parseFloat(discountInputVal);
  if (!isNaN(parsedSaleInput) && parsedSaleInput > 0) {
    if (discountMode === 'percentage') {
      numDiscount = Math.round((parsedSaleInput / 100) * itemsSubtotal);
    } else {
      numDiscount = Math.min(itemsSubtotal, parsedSaleInput);
    }
  } else if (discountAmount > 0 && !discountInputVal) {
    numDiscount = Math.min(itemsSubtotal, discountAmount);
  }

  const totalDiscount = itemDiscountsTotal + numDiscount;
  const subtotal = grossSubtotal; // Gross subtotal
  const afterDiscountAmount = Math.max(0, itemsSubtotal - numDiscount);

  const activeAdditionalCharge =
    txSettings.additionalCharges.enabled ? Math.max(0, Number(additionalChargeAmount) || 0) : 0;
  const activePaymentDiscount =
    discountsEnabled && txSettings.discountDuringPayment
      ? Math.max(0, Number(paymentDiscountAmount) || 0)
      : 0;

  // Store-controlled Tax Calculation (Tax Feature OFF = 0 tax everywhere; ON = configured rate & inclusive/exclusive)
  const configuredTaxRate = shopFeatures.enableTax
    ? Math.max(0, Number(shopFeatures.taxRatePercent) || 0)
    : 0;
  const isTaxExclusive = shopFeatures.enableTax && shopFeatures.taxPricingMode === 'exclusive';
  const exclusiveVatAddOn = isTaxExclusive
    ? Math.max(0, afterDiscountAmount * (configuredTaxRate / 100))
    : 0;
  const extractedInclusiveTax =
    shopFeatures.enableTax && !isTaxExclusive && configuredTaxRate > 0
      ? Math.max(0, afterDiscountAmount - afterDiscountAmount / (1 + configuredTaxRate / 100))
      : 0;
  const displayTaxAmount = Number(
    (isTaxExclusive ? exclusiveVatAddOn : extractedInclusiveTax).toFixed(2)
  );
  const taxTotal = shopFeatures.enableTax ? displayTaxAmount : 0;

  const rawGrandTotal = Math.max(
    0,
    afterDiscountAmount + exclusiveVatAddOn + activeAdditionalCharge - activePaymentDiscount
  );
  const grandTotal = txSettings.roundOffTransactionAmount
    ? Math.round(rawGrandTotal)
    : rawGrandTotal;
  const roundOffAmount = Number((grandTotal - rawGrandTotal).toFixed(2));

  // Open Grand Total override modal from Checkout screen
  const openGrandTotalOverride = () => {
    if (cart.length === 0) return;
    setPriceOverrideModal({
      mode: 'grand_total',
      inputValue: grandTotal > 0 ? String(grandTotal) : '',
      quantity: 1,
      isInCart: true,
      originalPrice: grandTotal,
    });
  };

  // Apply one-time sale price & quantity override for a single item (keys cart lines by (productId, unitPrice))
  const handleApplyOneTimeItemPrice = (
    product: Product,
    rawPrice: number,
    rawQty = 1,
    options?: { lineKey?: string; forceSplit?: boolean }
  ) => {
    const safePrice = Math.max(0, Number(rawPrice) || 0);
    const totalAvailableStock = Math.max(0, Number(product.stockQuantity) || 0);
    const isWholesaleTier =
      priceMode === 'wholesale' && Number(product.wholesalePrice) > 0;
    const catalogPrice = isWholesaleTier
      ? Number(product.wholesalePrice)
      : product.sellingPrice;
    if (!canLowerPriceBelowSelling && catalogPrice > 0 && safePrice < catalogPrice - 0.01) {
      setPosNotice({
        type: 'info',
        message: `Lowering ${product.name} below ${formatMoney(catalogPrice)} requires Owner PIN.`,
      });
      setPendingDiscountOverride(null);
      setTempDiscountVal(0);
      setAdminPinInput('');
      setAdminAuthError('');
      setShowAdminDiscountAuthModal(true);
      return;
    }
    const currentCart = cartRef.current;
    const targetLineId = makeCartLineId(product.id, safePrice);
    const prevGrand = grandTotal;
    let deltaProjected = 0;

    // 1. Explicit Split / Add at another price -> always add a separate line (or top up matching price line)
    if (options?.forceSplit) {
      const usedQty = getTotalQtyForProduct(currentCart, product.id);
      const remainingStock = Math.max(0, totalAvailableStock - usedQty);
      if (remainingStock <= 0) {
        setPosNotice({
          type: 'info',
          message: `No remaining stock for ${product.name}. Reduce the existing line quantity before splitting.`,
        });
        return;
      }
      const safeQty = Math.max(1, Math.min(remainingStock, Math.floor(Number(rawQty) || 1)));
      const matchingPriceLine = currentCart.find(
        (item) =>
          item.product.id === product.id &&
          Math.abs(item.unitPrice - safePrice) < 0.005
      );
      if (matchingPriceLine) {
        const matchKey = getCartLineKey(matchingPriceLine);
        const nextQty = matchingPriceLine.quantity + safeQty;
        const safeDiscount = Math.min(safePrice, matchingPriceLine.discount);
        const nextTotalLine = (safePrice - safeDiscount) * nextQty;
        deltaProjected = nextTotalLine - matchingPriceLine.total;
        setCart((prev) =>
          prev.map((item) =>
            getCartLineKey(item) === matchKey
              ? {
                  ...item,
                  lineId: matchKey,
                  quantity: nextQty,
                  unitPrice: safePrice,
                  soldPrice: safePrice,
                  discount: safeDiscount,
                  total: nextTotalLine,
                }
              : item
          )
        );
        setSelectedCartItemId(matchKey);
        setPosNotice({
          type: 'info',
          message: `Added +${safeQty} to "${product.name}" @ ${formatMoney(safePrice)} line (now ${nextQty}× ${formatMoney(safePrice)}).`,
        });
      } else {
        const nextTotalLine = safePrice * safeQty;
        deltaProjected = nextTotalLine;
        setCart((prev) => [
          ...prev,
          {
            lineId: targetLineId,
            product,
            quantity: safeQty,
            unitPrice: safePrice,
            originalPrice: catalogPrice,
            soldPrice: safePrice,
            priceTier: isWholesaleTier ? 'wholesale' : 'retail',
            discount: 0,
            total: nextTotalLine,
          },
        ]);
        setSelectedCartItemId(targetLineId);
        playItemSelectAudioCue();
        setPosNotice({
          type: 'info',
          message: `Split "${product.name}" — added separate line (${safeQty}× ${formatMoney(safePrice)}).`,
        });
      }
    } else if (options?.lineKey) {
      // 2. Editing a specific existing cart line
      const existing = currentCart.find((item) => getCartLineKey(item) === options.lineKey);
      if (!existing) {
        handleApplyOneTimeItemPrice(product, safePrice, rawQty, { forceSplit: true });
        return;
      }
      const otherQty = getTotalQtyForProduct(currentCart, product.id, options.lineKey);
      const maxForLine = Math.max(1, totalAvailableStock - otherQty);
      const safeQty = Math.max(1, Math.min(maxForLine, Math.floor(Number(rawQty) || 1)));
      const origPrice = existing.originalPrice ?? catalogPrice;
      const otherSamePriceLine = currentCart.find(
        (item) =>
          getCartLineKey(item) !== options.lineKey &&
          item.product.id === product.id &&
          Math.abs(item.unitPrice - safePrice) < 0.005
      );
      if (otherSamePriceLine) {
        const otherKey = getCartLineKey(otherSamePriceLine);
        const combinedQty = Math.min(
          totalAvailableStock,
          otherSamePriceLine.quantity + safeQty
        );
        const safeDiscount = Math.min(safePrice, otherSamePriceLine.discount || existing.discount || 0);
        const nextTotalLine = (safePrice - safeDiscount) * combinedQty;
        deltaProjected = nextTotalLine - (existing.total + otherSamePriceLine.total);
        setCart((prev) =>
          prev
            .filter((item) => getCartLineKey(item) !== options.lineKey)
            .map((item) =>
              getCartLineKey(item) === otherKey
                ? {
                    ...item,
                    lineId: targetLineId,
                    quantity: combinedQty,
                    unitPrice: safePrice,
                    originalPrice: origPrice,
                    soldPrice: safePrice,
                    discount: safeDiscount,
                    freeQuantity: (item.freeQuantity || 0) + (existing.freeQuantity || 0) || undefined,
                    total: nextTotalLine,
                  }
                : item
            )
        );
        setSelectedCartItemId(targetLineId);
        setPosNotice({
          type: 'info',
          message: `Combined "${product.name}" lines @ ${formatMoney(safePrice)} (${combinedQty}× total).`,
        });
      } else {
        const safeDiscount = Math.min(safePrice, existing.discount);
        const nextTotalLine = (safePrice - safeDiscount) * safeQty;
        deltaProjected = nextTotalLine - existing.total;
        setCart((prev) =>
          prev.map((item) =>
            getCartLineKey(item) === options.lineKey
              ? {
                  ...item,
                  lineId: targetLineId,
                  quantity: safeQty,
                  unitPrice: safePrice,
                  originalPrice: origPrice,
                  soldPrice: safePrice,
                  discount: safeDiscount,
                  total: nextTotalLine,
                }
              : item
          )
        );
        setSelectedCartItemId(targetLineId);
        setPosNotice({
          type: 'info',
          message: `Updated "${product.name}" (${safeQty}× ${formatMoney(safePrice)} — this sale only, catalog stays ${formatMoney(origPrice)}).`,
        });
      }
    } else {
      // 3. Opened from catalog card -> key by (productId, unitPrice) so different prices stay separate lines
      const existingSamePrice = currentCart.find(
        (item) =>
          item.product.id === product.id &&
          Math.abs(item.unitPrice - safePrice) < 0.005
      );
      if (existingSamePrice) {
        const existingKey = getCartLineKey(existingSamePrice);
        const otherQty = getTotalQtyForProduct(currentCart, product.id, existingKey);
        const maxForLine = Math.max(1, totalAvailableStock - otherQty);
        const safeQty = Math.max(1, Math.min(maxForLine, Math.floor(Number(rawQty) || 1)));
        const safeDiscount = Math.min(safePrice, existingSamePrice.discount);
        const nextTotalLine = (safePrice - safeDiscount) * safeQty;
        deltaProjected = nextTotalLine - existingSamePrice.total;
        const origPrice = existingSamePrice.originalPrice ?? catalogPrice;
        setCart((prev) =>
          prev.map((item) =>
            getCartLineKey(item) === existingKey
              ? {
                  ...item,
                  lineId: targetLineId,
                  quantity: safeQty,
                  unitPrice: safePrice,
                  originalPrice: origPrice,
                  soldPrice: safePrice,
                  discount: safeDiscount,
                  total: nextTotalLine,
                }
              : item
          )
        );
        setSelectedCartItemId(targetLineId);
        setPosNotice({
          type: 'info',
          message: `Updated "${product.name}" (${safeQty}× ${formatMoney(safePrice)} — this sale only, catalog stays ${formatMoney(origPrice)}).`,
        });
      } else {
        const usedQty = getTotalQtyForProduct(currentCart, product.id);
        const remainingStock = Math.max(0, totalAvailableStock - usedQty);
        if (remainingStock <= 0) {
          setPosNotice({
            type: 'info',
            message: `Stock limit reached: Only ${totalAvailableStock} ${product.unit} available for ${product.name}.`,
          });
          return;
        }
        const safeQty = Math.max(1, Math.min(remainingStock, Math.floor(Number(rawQty) || 1)));
        const nextTotalLine = safePrice * safeQty;
        deltaProjected = nextTotalLine;
        setSelectedCartItemId(targetLineId);
        playItemSelectAudioCue();
        setCart((prev) => [
          ...prev,
          {
            lineId: targetLineId,
            product,
            quantity: safeQty,
            unitPrice: safePrice,
            originalPrice: catalogPrice,
            soldPrice: safePrice,
            priceTier: isWholesaleTier ? 'wholesale' : 'retail',
            discount: 0,
            total: nextTotalLine,
          },
        ]);
        const hasOtherPriceLine = currentCart.some((item) => item.product.id === product.id);
        setPosNotice({
          type: 'info',
          message: hasOtherPriceLine
            ? `Added separate line for "${product.name}" (${safeQty}× ${formatMoney(safePrice)}).`
            : `Added "${product.name}" (${safeQty}× ${formatMoney(safePrice)} — this sale only, catalog stays ${formatMoney(catalogPrice)}).`,
        });
      }
    }

    if (
      showCheckoutModal &&
      paymentEntries.length === 1 &&
      paymentEntries[0].method !== 'credit' &&
      paymentEntries[0].method !== 'wallet'
    ) {
      const projected = Math.max(0, Number((prevGrand + deltaProjected).toFixed(2)));
      setPaymentEntries([{ ...paymentEntries[0], amount: projected }]);
    }
  };

  // Apply one-time Grand Total override across cart items (records originalPrice/soldPrice, never touches catalog)
  const handleApplyGrandTotalOverride = (rawTargetTotal: number) => {
    if (cart.length === 0) return;
    const targetTotal = Math.max(0, Number(rawTargetTotal) || 0);
    if (!canLowerPriceBelowSelling && targetTotal < grandTotal - 0.01) {
      setPosNotice({
        type: 'info',
        message: `Lowering grand total below ${formatMoney(grandTotal)} requires Owner PIN.`,
      });
      setPendingDiscountOverride(null);
      setTempDiscountVal(0);
      setAdminPinInput('');
      setAdminAuthError('');
      setShowAdminDiscountAuthModal(true);
      return;
    }
    const desiredAfterDiscount =
      isTaxExclusive && configuredTaxRate > 0
        ? Math.max(0, (targetTotal - activeAdditionalCharge + activePaymentDiscount) / (1 + configuredTaxRate / 100))
        : Math.max(0, targetTotal - activeAdditionalCharge + activePaymentDiscount);
    const desiredItemsSubtotal = Math.max(0, desiredAfterDiscount + numDiscount);

    setCart((prev) => {
      if (prev.length === 0) return prev;
      const baseSum = prev.reduce((sum, item) => sum + item.total, 0);
      let runningLineSum = 0;

      return prev.map((item, idx) => {
        const origPrice =
          item.originalPrice ??
          (item.priceTier === 'wholesale' && Number(item.product.wholesalePrice) > 0
            ? Number(item.product.wholesalePrice)
            : item.product.sellingPrice);
        const qty = Math.max(1, item.quantity);
        let nextLineTotal = 0;
        if (idx === prev.length - 1) {
          nextLineTotal = Math.max(0, Number((desiredItemsSubtotal - runningLineSum).toFixed(2)));
        } else if (baseSum > 0) {
          nextLineTotal = Math.max(0, Number(((item.total / baseSum) * desiredItemsSubtotal).toFixed(2)));
          runningLineSum += nextLineTotal;
        } else {
          nextLineTotal = 0;
        }
        const nextUnitPrice = Number((nextLineTotal / qty).toFixed(2));
        return {
          ...item,
          unitPrice: nextUnitPrice,
          originalPrice: origPrice,
          soldPrice: nextUnitPrice,
          discount: 0,
          total: nextLineTotal,
        };
      });
    });

    if (
      paymentEntries.length === 1 &&
      paymentEntries[0].method !== 'credit' &&
      paymentEntries[0].method !== 'wallet'
    ) {
      setPaymentEntries([{ ...paymentEntries[0], amount: targetTotal }]);
    }

    setPosNotice({
      type: 'info',
      message: `Sale total adjusted to ${formatMoney(targetTotal)} (this sale only — catalog prices unchanged).`,
    });
  };

  // Owner-only live profit estimation (hidden for non-Admin Cashiers when PIN lock active)
  const cartCostTotal = cart.reduce(
    (sum, item) =>
      sum + (Number(item.product.costPrice) || 0) * (item.quantity + (item.freeQuantity || 0)),
    0
  );
  const estimatedCartProfit = Number(
    (afterDiscountAmount - activePaymentDiscount - cartCostTotal).toFixed(2)
  );
  const estimatedProfitMarginPct =
    afterDiscountAmount > 0 ? Math.round((estimatedCartProfit / afterDiscountAmount) * 100) : 0;

  const isAnyCheckoutSheetOpen = mobileTab === 'cart' || showCheckoutModal || showMpesaPromptModal;

  useEffect(() => {
    setAppCheckoutBusy(Boolean(showCheckoutModal || showMpesaPromptModal));
    return () => {
      setAppCheckoutBusy(false);
    };
  }, [showCheckoutModal, showMpesaPromptModal]);

  useEffect(() => {
    onMobileCartOpenChange?.(isAnyCheckoutSheetOpen);
  }, [isAnyCheckoutSheetOpen, onMobileCartOpenChange]);

  useEffect(() => {
    return () => {
      onMobileCartOpenChange?.(false);
    };
  }, [onMobileCartOpenChange]);

  useEffect(() => {
    const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    onMobileCartSummaryChange?.({
      itemCount,
      subtotal: itemsSubtotal,
      discountTotal: totalDiscount,
      grandTotal,
      hasCartItems: cart.length > 0,
    });
  }, [cart, itemsSubtotal, totalDiscount, grandTotal, onMobileCartSummaryChange]);

  const handledScanNonceRef = useRef<number>(0);
  useEffect(() => {
    if (externalScanTrigger && externalScanTrigger !== handledScanNonceRef.current) {
      handledScanNonceRef.current = externalScanTrigger;
      if (enableBarcode) {
        setShowScanner(true);
      }
    }
  }, [externalScanTrigger, enableBarcode]);

  const handledAiScanNonceRef = useRef<number>(0);
  useEffect(() => {
    if (externalAiScanTrigger && externalAiScanTrigger !== handledAiScanNonceRef.current) {
      handledAiScanNonceRef.current = externalAiScanTrigger;
      setShowAiReceiptScanner(true);
    }
  }, [externalAiScanTrigger]);

  const handledManualBarcodeNonceRef = useRef<number>(0);
  useEffect(() => {
    if (
      externalManualBarcodeRequest &&
      externalManualBarcodeRequest.code &&
      externalManualBarcodeRequest.nonce !== handledManualBarcodeNonceRef.current
    ) {
      handledManualBarcodeNonceRef.current = externalManualBarcodeRequest.nonce;
      if (enableBarcode) {
        handleBarcodeScan(externalManualBarcodeRequest.code);
      }
    }
  }, [externalManualBarcodeRequest, enableBarcode]);

  const handledDiscountNonceRef = useRef<number>(0);
  useEffect(() => {
    if (
      externalQuickDiscountRequest &&
      externalQuickDiscountRequest.nonce !== handledDiscountNonceRef.current
    ) {
      handledDiscountNonceRef.current = externalQuickDiscountRequest.nonce;
      const { mode, value } = externalQuickDiscountRequest;
      const pctEquivalent =
        mode === 'percentage'
          ? value
          : itemsSubtotal > 0
          ? (value / itemsSubtotal) * 100
          : 0;
      const needsSupervisorCapOverride =
        !canApplyDiscounts ||
        (pctEquivalent > 10 && !canGiveUnlimitedDiscounts);

      if (!needsSupervisorCapOverride) {
        setDiscountMode(mode);
        setDiscountInputVal(String(value));
        const computed =
          mode === 'percentage'
            ? Math.round((Math.min(100, value) / 100) * itemsSubtotal)
            : Math.min(itemsSubtotal, value);
        setDiscountAmount(computed);
        setPosNotice({
          type: 'success',
          message:
            mode === 'percentage'
              ? `Quick Discount applied: ${value}% off (${formatMoney(computed)})`
              : `Quick Discount applied: -${formatMoney(computed)}`,
        });
        setTimeout(() => setPosNotice(null), 3500);
      } else {
        setPendingDiscountOverride({ kind: 'sale', mode, value });
        setSupervisorDiscountMode(mode);
        setTempDiscountVal(value);
        setAdminPinInput('');
        setAdminAuthError('');
        setShowAdminDiscountAuthModal(true);
      }
    }
  }, [externalQuickDiscountRequest, currentUser, itemsSubtotal, canApplyDiscounts, canGiveUnlimitedDiscounts]);

  const handledClearDiscountNonceRef = useRef<number>(0);
  useEffect(() => {
    if (
      externalClearDiscountTrigger &&
      externalClearDiscountTrigger !== handledClearDiscountNonceRef.current
    ) {
      handledClearDiscountNonceRef.current = externalClearDiscountTrigger;
      setDiscountAmount(0);
      setDiscountInputVal('');
      setDiscountMode('fixed');
      if (currentUser.role !== 'Admin') {
        setDiscountAuthorizedBy(null);
      }
    }
  }, [externalClearDiscountTrigger, currentUser.role]);

  const currentCartComm = calculateWorkerCommission(selectedSalesRep, grandTotal, cart);
  const repTodayComm = repTodayTx.reduce((sum, tx) => {
    return sum + (tx.cashierCommissionAmount || Math.round(tx.grandTotal * ((tx.cashierCommissionRate || 5) / 100)));
  }, 0);

  const liveSelectedCustomer =
    customers.find((c) => c.id === selectedCustomer.id) || selectedCustomer;
  const availableCustomerDeposit = Math.max(0, Number(liveSelectedCustomer?.depositBalance) || 0);

  // Auto-populate Payment Due Date (+14 Days or store setting) whenever Credit / Partial Payment becomes active
  useEffect(() => {
    if (cart.length === 0) return;
    const cashPaidSum = paymentEntries.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const depApplied = Math.min(availableCustomerDeposit, Math.max(0, Number(applyDepositAmount) || 0), grandTotal);
    const isCreditOrPartialActive =
      paymentEntries.some((p) => p.method === 'credit') ||
      (showCheckoutModal && cashPaidSum + depApplied < grandTotal);
    if (isCreditOrPartialActive && !dueDateInput) {
      setDueDateInput(addDaysYmd(getDefaultCreditDueDays(), saleDate || undefined));
    }
  }, [
    cart.length,
    paymentEntries,
    applyDepositAmount,
    availableCustomerDeposit,
    grandTotal,
    showCheckoutModal,
    dueDateInput,
    saleDate,
    txSettings.dueDatesPaymentTerms.defaultDueDays,
  ]);

  const computeCartTaxBreakdown = () => {
    if (!shopFeatures.enableTax) {
      return {
        vat16Total: 0,
        zeroRatedTotal: 0,
        exemptTotal: grandTotal,
        totTotal: 0,
      };
    }
    const rate = Math.max(0, Number(shopFeatures.taxRatePercent) || 0);
    const computedVat =
      shopFeatures.taxPricingMode === 'exclusive'
        ? Number((afterDiscountAmount * (rate / 100)).toFixed(2))
        : rate > 0
        ? Number((afterDiscountAmount - afterDiscountAmount / (1 + rate / 100)).toFixed(2))
        : 0;
    return {
      vat16Total: computedVat,
      zeroRatedTotal: 0,
      exemptTotal: 0,
      totTotal: 0,
    };
  };

  // Open Checkout Modal (preserving any user-selected payment method, split rows, or backdated date)
  const handleOpenCheckout = () => {
    if (cart.length === 0) return;
    const preferredMethod: PaymentMethod = getPreferredDefaultPaymentMethod();
    setPaymentEntries((prev) => {
      if (hasCustomPaymentSelection && prev.length > 0) {
        if (prev.length === 1) {
          const existingAmt = Number(prev[0].amount) || 0;
          const appliedDep = Math.min(availableCustomerDeposit, Math.max(0, Number(applyDepositAmount) || 0), grandTotal);
          return [
            {
              ...prev[0],
              amount: existingAmt > 0 ? existingAmt : Math.max(0, grandTotal - appliedDep),
            },
          ];
        }
        return prev;
      }
      return [{ method: preferredMethod, amount: grandTotal, reference: '' }];
    });
    if (!hasCustomPaymentSelection) {
      setApplyDepositAmount(0);
    }
    // Ensure Today / safe date and clear stale PIN error flags on checkout open
    const todayLocal = getLocalDateString();
    if (
      !saleDate ||
      !/^\d{4}-\d{2}-\d{2}$/.test(saleDate.trim()) ||
      saleDate.trim() > todayLocal ||
      (!canBackdateEntries && saleDate.trim() < todayLocal)
    ) {
      setSaleDate(todayLocal);
    }
    setBackdatePinError('');
    setAdminAuthError('');
    setBelowCostPinError('');
    setShowCheckoutModal(true);
  };

  // Add Payment Entry row (Multi / Split payment)
  const addPaymentRow = () => {
    const currentPaidSum = paymentEntries.reduce((sum, p) => sum + (p.amount || 0), 0);
    const remaining = Math.max(0, grandTotal - currentPaidSum);
    setHasCustomPaymentSelection(true);
    setPaymentEntries((prev) => [...prev, { method: 'mpesa', amount: remaining, reference: '' }]);
  };

  const removePaymentRow = (index: number) => {
    setHasCustomPaymentSelection(true);
    setPaymentEntries((prev) => prev.filter((_, i) => i !== index));
  };

  const updatePaymentRow = (index: number, field: keyof PaymentBreakdown, value: any) => {
    setHasCustomPaymentSelection(true);
    setPaymentEntries((prev) => {
      const updated = [...prev];
      const nextRow: PaymentBreakdown = { ...updated[index], [field]: value };
      if (field === 'method' && !['cheque', 'upi', 'bank_transfer', 'Bank', 'credit_card', 'mpesa'].includes(String(value))) {
        delete nextRow.bankAccountId;
        delete nextRow.bankAccountName;
      }
      updated[index] = nextRow;
      return updated;
    });
  };

  const updatePaymentRowBank = (index: number, bankAccountId: string) => {
    const selectedBank = bankAccounts.find((b) => b.id === bankAccountId);
    setHasCustomPaymentSelection(true);
    setPaymentEntries((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        bankAccountId: selectedBank ? selectedBank.id : undefined,
        bankAccountName: selectedBank ? selectedBank.name : undefined,
      };
      return updated;
    });
  };

  // Direct 1-Tap M-PESA STK Push Prompt for Current Cart
  const handleOpenMpesaStkPushDirect = () => {
    if (cart.length === 0) return;
    if (zeroPriceCartItems.length > 0) {
      const initialInputs: Record<string, string> = {};
      zeroPriceCartItems.forEach((it) => {
        initialInputs[getCartLineKey(it)] = String(Number(it.unitPrice) || 0);
      });
      setZeroPriceDraftInputs(initialInputs);
      setPendingZeroPricePayments(undefined);
      setShowZeroPriceWarningModal(true);
      return;
    }
    setMpesaPromptAmount(grandTotal);
    setMpesaActiveRowIndex(null);
    setIsDirectMpesaCheckout(true);
    setShowMpesaPromptModal(true);
  };

  // Callback when customer finishes PIN on phone
  const handleMpesaPromptSuccess = (receiptCode: string, phone: string, paidAmount: number, sms?: string) => {
    if (mpesaActiveRowIndex !== null) {
      // Update specific row in checkout modal
      setPaymentEntries((prev) =>
        prev.map((row, idx) => {
          if (idx === mpesaActiveRowIndex) {
            return {
              ...row,
              method: 'mpesa',
              amount: paidAmount,
              reference: receiptCode,
            };
          }
          return row;
        })
      );
      setPosNotice({
        message: `M-PESA prompt verified! Code: ${receiptCode} (${formatMoney(paidAmount)})`,
        type: 'success',
      });
    } else {
      // Direct M-Pesa sale
      setPaymentEntries([
        {
          method: 'mpesa',
          amount: paidAmount,
          reference: receiptCode,
        },
      ]);
      setPosNotice({
        message: `M-PESA STK payment confirmed for ${phone}! Code: ${receiptCode}`,
        type: 'success',
      });
    }
  };

  // Instant finalize sale directly after customer enters M-Pesa PIN
  const handleMpesaDirectFinalize = (receiptCode: string, phone: string) => {
    const { isoDate: finalTxDate, timestamp: finalTxTimestamp, saleDate: finalSaleDate } = buildFinalTxDate(saleDate);

    const txDateObj = parseLocalYmd(finalSaleDate) || new Date(finalTxDate);
    const activePrefixes = getActiveFirmPrefixes(txSettings, activeStoreId);
    const receiptNo = formatDocumentNumberWithPrefix(activePrefixes.saleInvoice, txDateObj);

    const effectiveEtims = shopFeatures.enableTax && isEtimsRequested;
    const cuin = effectiveEtims ? `CUIN-2026-${Math.floor(100000 + Math.random() * 900000)}` : undefined;
    const cusn = effectiveEtims ? `CUSN-KENYA-${Math.floor(10000000 + Math.random() * 90000000)}` : undefined;
    const taxBreakdown = computeCartTaxBreakdown();
    const etimsCfg = safeGetJSON<EtimsComplianceConfig | null>('rofani_kra_etims_config', null);

    const linkedMpesaAccount = bankAccounts.find(
      (acct) => acct.accountType === 'M-Pesa Paybill / Till'
    );

    const newTx: Transaction = {
      id: `tx-${Date.now()}`,
      receiptNumber: receiptNo,
      date: finalTxDate,
      saleDate: finalSaleDate,
      timestamp: finalTxTimestamp,
      updatedAt: new Date().toISOString(),
      items: [...cart],
      subtotal,
      discountTotal: totalDiscount,
      discountAuthorizedBy: totalDiscount > 0 ? (discountAuthorizedBy || `${currentUser.name} (Admin)`) : undefined,
      taxTotal,
      grandTotal,
      totalAmount: grandTotal,
      amountPaid: grandTotal,
      balanceDue: 0,
      paymentStatus: 'Paid',
      paymentMethod: 'mpesa',
      ...(linkedMpesaAccount
        ? {
            bankAccountId: linkedMpesaAccount.id,
            bankAccountName: linkedMpesaAccount.name,
          }
        : {}),
      payments: [
        {
          method: 'mpesa',
          amount: grandTotal,
          reference: receiptCode,
          ...(linkedMpesaAccount
            ? {
                bankAccountId: linkedMpesaAccount.id,
                bankAccountName: linkedMpesaAccount.name,
              }
            : {}),
        },
      ],
      customerId: selectedCustomer.id,
      customerName: selectedCustomer.name,
      customerPhone: phone || selectedCustomer.phone,
      ...(selectedCustomer.address ? { customerAddress: selectedCustomer.address } : {}),
      ...(selectedCustomer.notes ? { customerNotes: selectedCustomer.notes } : {}),
      ...(() => {
        const seller = resolveActiveCheckoutSeller({
          currentUser,
          selectedSalesRep,
          isOwnerAccount: isShopOwner,
        });
        return {
          cashierName: seller.staffName,
          cashierId: currentUser.id,
          salesRepId: selectedSalesRep.id,
          salesRepName: seller.staffName,
          workerId: seller.staffId,
          workerName: seller.staffName,
          soldBy: seller.staffName,
          staffId: seller.staffId,
          staffName: seller.staffName,
          staffRole: seller.staffRole,
        };
      })(),
      cashierCommissionRate: currentCartComm.rate,
      cashierCommissionAmount: currentCartComm.amount,
      commissionModelApplied: currentCartComm.modelDescription,
      notes: `Lipa Na M-PESA STK Push (${receiptCode}) - Customer: ${phone}`,
      isEtimsRequested: effectiveEtims,
      customerKraPin: effectiveEtims && customerKraPin ? customerKraPin.trim() : undefined,
      cuin,
      cusn,
      etimsComplianceMode: effectiveEtims
        ? etimsCfg?.integrationMode === 'vscu_connected'
          ? 'vscu_certified'
          : 'etims_ready'
        : undefined,
      taxBreakdown,
      billingPartyName: txSettings.enableBillingPartyName && billingPartyName.trim() ? billingPartyName.trim() : undefined,
      customerPoNumber: txSettings.enableCustomerPoDetails && customerPoNumber.trim() ? customerPoNumber.trim() : undefined,
      customerPoDate: txSettings.enableCustomerPoDetails && customerPoDate ? customerPoDate : undefined,
      roundOffAmount: roundOffAmount !== 0 ? roundOffAmount : undefined,
      additionalChargeLabel: activeAdditionalCharge > 0 ? additionalChargeLabel : undefined,
      additionalChargeAmount: activeAdditionalCharge > 0 ? activeAdditionalCharge : undefined,
      termsAndConditionsText: txSettings.termsAndConditions.enabled ? txSettings.termsAndConditions.text : undefined,
      showTimeOnReceipt: txSettings.addTimeOnTransactions,
      hideInvoiceNumber: !txSettings.enableInvoiceBillNumber,
      customCountLabel: txSettings.enableItemCountColumn ? txSettings.customCountLabel : undefined,
    };

    // Update Product Stock Levels (sum ALL cart lines for the same productId, including free bonus quantities)
    const updatedProducts = products.map((prod) => {
      const totalDeducted = getTotalStockDeductionForProduct(cart, prod.id);
      if (totalDeducted > 0) {
        return {
          ...prod,
          stockQuantity: Math.max(0, prod.stockQuantity - totalDeducted),
          updatedAt: new Date().toISOString(),
        };
      }
      return prod;
    });

    // Update Customer Purchases
    const updatedCustomers = customers.map((cust) => {
      if (cust.id === selectedCustomer.id) {
        return {
          ...cust,
          totalPurchases: cust.totalPurchases + grandTotal,
        };
      }
      return cust;
    });

    onCompleteSale(newTx, updatedProducts, updatedCustomers);

    setPosNotice({
      type: 'success',
      message: `Payment Confirmed! Sale ${newTx.receiptNumber} completed via M-PESA (${receiptCode}).`,
    });

    // Automated Transaction Summary SMS Notification via Mock Gateway
    const targetPhone = phone || selectedCustomer.phone;
    if (autoSmsSummary && targetPhone && targetPhone !== 'N/A') {
      sendTransactionSummarySms(newTx, targetPhone, { storeName: resolvedStoreName })
        .then((res) => {
          setPosNotice({
            type: 'success',
            message: `Payment Confirmed! Sale ${newTx.receiptNumber} completed (${receiptCode}) & summary SMS sent to ${res.record.formattedPhone}.`,
          });
        })
        .catch((err) => {
          console.warn('Automated SMS notification warning:', err);
        });
    }

    resetActiveSaleDraftState({ preserveReceiptPreview: true });
    if (shopFeatures.enableReceiptAndPrinter && hasWorkerPermission(currentUser, 'canPreviewReceipt')) {
      setCompletedTx(newTx);
    } else {
      executeNewSale();
    }
  };

  // Supervisor / Admin Discount PIN verification handler
  const handleVerifyAdminPinForDiscount = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminAuthError('');

    const val = Math.max(0, Number(tempDiscountVal) || 0);
    const pending = pendingDiscountOverride;
    const targetPct = (() => {
      if (pending?.kind === 'item') {
        const item = pending.lineKey
          ? cart.find((c) => getCartLineKey(c) === pending.lineKey)
          : cart.find((c) => c.product.id === pending.productId);
        if (!item || item.unitPrice <= 0) return 0;
        return supervisorDiscountMode === 'percentage' ? val : (val / item.unitPrice) * 100;
      }
      if (pending?.kind === 'payment') {
        return afterDiscountAmount > 0
          ? supervisorDiscountMode === 'percentage'
            ? val
            : (val / afterDiscountAmount) * 100
          : 0;
      }
      return supervisorDiscountMode === 'percentage'
        ? val
        : itemsSubtotal > 0
        ? (val / itemsSubtotal) * 100
        : 0;
    })();

    const cleanPin = adminPinInput.trim();
    const cleanMasterPin = String(masterPin || '').trim();
    const isMasterPinMatch = Boolean(cleanMasterPin && cleanPin === cleanMasterPin);
    const matchedOwnerUser = allUsers.find(
      (u) => isShopOwnerRole(u) && String(u.pin || '').trim() === cleanPin && cleanPin.length > 0
    );
    const requiresUnlimited = targetPct > 10;
    const matchedSupervisor =
      matchedOwnerUser ||
      allUsers.find(
        (u) =>
          String(u.pin || '').trim() === cleanPin &&
          cleanPin.length > 0 &&
          (requiresUnlimited
            ? hasWorkerPermission(u, 'canGiveUnlimitedDiscounts')
            : canApplyDiscountsPermission(u) || hasWorkerPermission(u, 'canGiveDiscounts'))
      );

    if (isMasterPinMatch || matchedSupervisor) {
      if (isMasterPinMatch || matchedOwnerUser) {
        // Temporary local checkout unlock only — never elevates worker role/session
        setOwnerPinUnlocked(true);
      }
      setDiscountAuthorizedBy(
        matchedSupervisor
          ? `${matchedSupervisor.name} (${matchedSupervisor.customRoleTitle || matchedSupervisor.role})`
          : 'Owner PIN'
      );
      if (pending?.kind === 'item' && (pending.lineKey || pending.productId)) {
        const targetKey = pending.lineKey || pending.productId!;
        const targetItem = pending.lineKey
          ? cart.find((c) => getCartLineKey(c) === pending.lineKey)
          : cart.find((c) => c.product.id === pending.productId);
        if (targetItem) {
          const discPerUnit =
            supervisorDiscountMode === 'percentage'
              ? Math.round((Math.min(100, val) / 100) * targetItem.unitPrice)
              : Math.min(targetItem.unitPrice, val);
          handleUpdateItemDiscount(targetKey, discPerUnit);
        }
        setEditingItemDiscountId(null);
      } else if (pending?.kind === 'payment') {
        const computedPayDisc =
          supervisorDiscountMode === 'percentage'
            ? Math.round((Math.min(100, val) / 100) * afterDiscountAmount)
            : Math.min(afterDiscountAmount, val);
        setPaymentDiscountAmount(computedPayDisc);
      } else if (pending || val > 0) {
        if (supervisorDiscountMode === 'percentage') {
          setDiscountMode('percentage');
          setDiscountInputVal(String(val));
          const computedAmt = Math.round((Math.min(100, val) / 100) * itemsSubtotal);
          setDiscountAmount(computedAmt);
        } else {
          setDiscountMode('fixed');
          setDiscountInputVal(String(val));
          setDiscountAmount(Math.min(itemsSubtotal, val));
        }
      }
      setPendingDiscountOverride(null);
      setShowAdminDiscountAuthModal(false);
      setAdminPinInput('');
    } else {
      setAdminAuthError(
        requiresUnlimited
          ? 'Invalid PIN! Owner PIN or Unlimited Discount (>10%) permission required.'
          : 'Invalid Security PIN! Owner PIN or authorized discount permission required.'
      );
    }
  };

  // Items currently priced below buying cost (for Margin Protection)
  const belowCostCartItems = React.useMemo(() => {
    return cart.filter((item) => {
      const cost = Number(item.product.costPrice) || 0;
      if (cost <= 0) return false;
      const netUnitRate = item.unitPrice - (item.discount || 0);
      return netUnitRate < cost;
    });
  }, [cart]);

  // Items currently priced at KSh 0 (or 0 net rate) requiring explicit cashier confirmation
  const zeroPriceCartItems = React.useMemo(() => {
    return cart.filter((item) => {
      const unit = Number(item.unitPrice) || 0;
      const netUnit = Math.max(0, unit - (Number(item.discount) || 0));
      return unit <= 0 || netUnit <= 0;
    });
  }, [cart]);

  const isAnonymousOrMissingPhoneCustomer = (cust?: Customer | null): boolean => {
    if (!cust) return true;
    const cleanName = (cust.name || '').trim();
    const cleanPhone = (cust.phone || '').trim();
    const isGenericWalkIn =
      cust.id === 'cust-1' ||
      cust.id === 'cust-walkin' ||
      /^walk[-\s]?in(\s+customer)?$/i.test(cleanName);
    if (isGenericWalkIn || !cleanName) return true;
    if (
      !cleanPhone ||
      cleanPhone === 'N/A' ||
      cleanPhone === '-' ||
      cleanPhone.replace(/\D/g, '').length < 7
    ) {
      return true;
    }
    return false;
  };

  const resolveInlineCreditCustomer = ():
    | { ok: true; customer: Customer }
    | { ok: false; error: string } => {
    const selectedIsGenericWalkIn =
      !selectedCustomer ||
      selectedCustomer.id === 'cust-1' ||
      selectedCustomer.id === 'cust-walkin' ||
      /^walk[-\s]?in(\s+customer)?$/i.test((selectedCustomer.name || '').trim());

    const typedName = creditCustName.trim();
    const typedPhone = creditCustPhone.trim();
    const typedLocation = creditCustLocation.trim();

    const finalName = selectedIsGenericWalkIn
      ? typedName
      : typedName || (selectedCustomer.name || '').trim();
    const finalPhone =
      typedPhone ||
      (selectedCustomer.phone && selectedCustomer.phone !== 'N/A' && selectedCustomer.phone !== '-'
        ? selectedCustomer.phone.trim()
        : '');

    if (!finalName || /^walk[-\s]?in(\s+customer)?$/i.test(finalName)) {
      return {
        ok: false,
        error: 'Credit / partial sales require a real Customer Name and Phone Number (cannot save as Walk-in Customer).',
      };
    }
    if (!finalPhone || finalPhone === 'N/A' || finalPhone.replace(/\D/g, '').length < 7) {
      return {
        ok: false,
        error: `Please enter a valid Phone Number for credit customer "${finalName}".`,
      };
    }

    if (!selectedIsGenericWalkIn && selectedCustomer) {
      const updatedCustomer: Customer = {
        ...selectedCustomer,
        name: finalName,
        phone: finalPhone,
        ...(typedLocation ? { address: typedLocation } : {}),
      };
      setSelectedCustomer(updatedCustomer);
      setCreditCustError('');
      setCreditCustName('');
      setCreditCustPhone('');
      setCreditCustLocation('');
      return { ok: true, customer: updatedCustomer };
    }

    const existingDuplicateMatch = findDuplicateCustomer(
      { name: finalName, phone: finalPhone },
      customers
    );
    if (existingDuplicateMatch?.existingRecord) {
      const matchedCust = existingDuplicateMatch.existingRecord;
      const mergedExisting: Customer = {
        ...matchedCust,
        phone: matchedCust.phone && matchedCust.phone !== 'N/A' ? matchedCust.phone : finalPhone,
        ...(typedLocation && !matchedCust.address ? { address: typedLocation } : {}),
      };
      setSelectedCustomer(mergedExisting);
      setCreditCustError('');
      setCreditCustName('');
      setCreditCustPhone('');
      setCreditCustLocation('');
      return { ok: true, customer: mergedExisting };
    }

    const newCustomer: Customer = {
      id: `cust-${Date.now()}`,
      name: finalName,
      phone: finalPhone,
      ...(typedLocation ? { address: typedLocation } : {}),
      totalPurchases: 0,
      currentBalanceDue: 0,
      createdAt: new Date().toISOString(),
    };
    onAddCustomer(newCustomer);
    setSelectedCustomer(newCustomer);
    setCreditCustError('');
    setCreditCustName('');
    setCreditCustPhone('');
    setCreditCustLocation('');
    return { ok: true, customer: newCustomer };
  };

  useEffect(() => {
    if (belowCostCartItems.length === 0 && belowCostOverrideAuthorizedBy) {
      setBelowCostOverrideAuthorizedBy(null);
    }
  }, [belowCostCartItems.length, belowCostOverrideAuthorizedBy]);

  const requireDigitalPaymentRef = Boolean(
    requiresReferenceForDigitalSalesPermission(currentUser)
  );
  const requiresPaymentReference = (method: PaymentMethod): boolean =>
    requireDigitalPaymentRef &&
    ['Bank', 'bank_transfer', 'cheque', 'mpesa', 'upi'].includes(String(method || ''));

  const missingReferencePaymentMethods = React.useMemo(() => {
    if (!requireDigitalPaymentRef) return [];
    const missing = new Set<string>();
    paymentEntries.forEach((p) => {
      if (!requiresPaymentReference(p.method)) return;
      const amt = Number(p.amount) || 0;
      const isOnlyRow = paymentEntries.length === 1 && applyDepositAmount < grandTotal;
      if ((amt > 0 || isOnlyRow) && !String(p.reference || '').trim()) {
        if (p.method === 'mpesa') missing.add('Mobile');
        else if (p.method === 'cheque') missing.add('Cheque');
        else missing.add('Bank');
      }
    });
    return Array.from(missing);
  }, [requireDigitalPaymentRef, paymentEntries, applyDepositAmount, grandTotal]);

  const hasMissingPaymentReference = missingReferencePaymentMethods.length > 0;

  const hasStaffId = Boolean(currentUser && String(currentUser.id || '').trim());
  const canProcessSales = Boolean(
    isShopOwner || ownerPinUnlocked || backdatePinUnlocked || hasWorkerPermission(currentUser, 'canMakeSales')
  );
  const todayLocalForValidation = getLocalDateString();
  const hasInvalidUnlockedDate = Boolean(
    canBackdateEntries &&
      saleDate &&
      saleDate.trim() &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(saleDate.trim()) || saleDate.trim() > todayLocalForValidation)
  );

  const cartCheckoutBlockReason: string | null =
    cart.length === 0
      ? 'Add at least one item to start checkout.'
      : !hasStaffId
      ? 'Missing staff ID — please sign in again.'
      : !canProcessSales
      ? 'Selling permission is off for this staff role.'
      : hasInvalidUnlockedDate
      ? 'Invalid sale date — reset Sale Date to Today.'
      : null;

  const mpesaModalBlockReason: string | null =
    cart.length === 0
      ? 'Add at least one item to send an M-Pesa Push.'
      : !hasStaffId
      ? 'Missing staff ID — please sign in again.'
      : !canProcessSales
      ? 'Selling permission is off for this staff role.'
      : null;

  const checkoutSubmitBlockReason: string | null =
    cart.length === 0
      ? 'Add at least one item to complete the sale.'
      : !hasStaffId
      ? 'Missing staff ID — please sign in again.'
      : !canProcessSales
      ? 'Selling permission is off for this staff role.'
      : hasInvalidUnlockedDate
      ? 'Invalid sale date — reset Sale Date to Today.'
      : hasMissingPaymentReference
      ? `Enter Reference / Receipt No. for ${missingReferencePaymentMethods.join(', ')} to enable Complete Sale.`
      : null;

  // Process Final Sale (supports optional direct override payments e.g. 1-tap Mobile Cash checkout)
  const handleFinalizeSale = (
    overridePayments?: PaymentBreakdown[] | unknown,
    skipBelowCostGuard?: boolean,
    skipZeroPriceGuard?: boolean
  ) => {
    if (!cart || cart.length === 0) {
      setPosNotice({ message: 'Cannot complete sale: Receipt cart is empty. Please add items first.', type: 'warning' });
      setShowCheckoutModal(false);
      return;
    }

    const activePayments = Array.isArray(overridePayments)
      ? (overridePayments as PaymentBreakdown[])
      : paymentEntries;

    const appliedDeposit = Array.isArray(overridePayments)
      ? 0
      : Math.min(availableCustomerDeposit, Math.max(0, Number(applyDepositAmount) || 0), grandTotal);
    const missingRefMethods = Array.from(
      new Set(
        activePayments
          .filter((p) => {
            if (!requiresPaymentReference(p.method)) return false;
            const amt = Number(p.amount) || 0;
            const isOnlyRow = activePayments.length === 1 && appliedDeposit < grandTotal;
            return (amt > 0 || isOnlyRow) && !String(p.reference || '').trim();
          })
          .map((p) => (p.method === 'mpesa' ? 'Mobile' : p.method === 'cheque' ? 'Cheque' : 'Bank'))
      )
    );
    if (missingRefMethods.length > 0) {
      setPosNotice({
        type: 'warning',
        message: `Enter Reference / Receipt No. for ${missingRefMethods.join(', ')} before completing this sale.`,
      });
      setShowCheckoutModal(true);
      return;
    }
    const cashAndDigitalPaid = activePayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const totalPaid = cashAndDigitalPaid + appliedDeposit;
    const balanceDue = Math.max(0, grandTotal - totalPaid);
    const isCreditOrPartialSale =
      activePayments.some((p) => p.method === 'credit') || balanceDue > 0;

    let activeCustomer = selectedCustomer;
    if (isCreditOrPartialSale && isAnonymousOrMissingPhoneCustomer(activeCustomer)) {
      const resolved = resolveInlineCreditCustomer();
      if ('error' in resolved) {
        setCreditCustError(resolved.error);
        setPosNotice({ type: 'warning', message: resolved.error });
        setShowCheckoutModal(true);
        setTimeout(() => {
          creditCustomerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 80);
        return;
      }
      activeCustomer = resolved.customer;
    }

    if (!skipZeroPriceGuard && zeroPriceCartItems.length > 0) {
      const initialInputs: Record<string, string> = {};
      zeroPriceCartItems.forEach((it) => {
        initialInputs[getCartLineKey(it)] = String(Number(it.unitPrice) || 0);
      });
      setZeroPriceDraftInputs(initialInputs);
      setPendingZeroPricePayments(
        Array.isArray(overridePayments) ? (overridePayments as PaymentBreakdown[]) : undefined
      );
      setShowZeroPriceWarningModal(true);
      return;
    }

    if (
      !canApplyDiscounts &&
      !discountAuthorizedBy &&
      (numDiscount > 0 ||
        activePaymentDiscount > 0 ||
        cart.some((it) => hasActualItemDiscountOrMarkdown(it)))
    ) {
      setPendingDiscountOverride(null);
      setTempDiscountVal(0);
      setAdminPinInput('');
      setAdminAuthError('');
      setShowAdminDiscountAuthModal(true);
      return;
    }

    if (
      !skipBelowCostGuard &&
      !canSellBelowBuyingPrice &&
      belowCostCartItems.length > 0 &&
      !belowCostOverrideAuthorizedBy
    ) {
      setPendingBelowCostPayments(
        Array.isArray(overridePayments) ? (overridePayments as PaymentBreakdown[]) : undefined
      );
      setBelowCostPinInput('');
      setBelowCostPinError('');
      setShowBelowCostOverrideModal(true);
      return;
    }

    let paymentStatus: 'Paid' | 'Partial' | 'Unpaid' = 'Paid';

    if (totalPaid === 0) {
      paymentStatus = 'Unpaid';
    } else if (balanceDue > 0) {
      paymentStatus = 'Partial';
    }

    const { isoDate: finalTxDate, timestamp: finalTxTimestamp, saleDate: finalSaleDate } = buildFinalTxDate(saleDate);

    const txDateObj = parseLocalYmd(finalSaleDate) || new Date(finalTxDate);
    const activePrefixes = getActiveFirmPrefixes(txSettings, activeStoreId);
    const receiptNo = formatDocumentNumberWithPrefix(activePrefixes.saleInvoice, txDateObj);

    const currentCommRate = currentCartComm.rate;
    const currentCommAmount = currentCartComm.amount;

    const effectiveEtims = shopFeatures.enableTax && isEtimsRequested;
    const cuin = effectiveEtims ? `CUIN-2026-${Math.floor(100000 + Math.random() * 900000)}` : undefined;
    const cusn = effectiveEtims ? `CUSN-KENYA-${Math.floor(10000000 + Math.random() * 90000000)}` : undefined;
    const taxBreakdown = computeCartTaxBreakdown();
    const etimsCfg = safeGetJSON<EtimsComplianceConfig | null>('rofani_kra_etims_config', null);

    const effectiveCustomerName = activeCustomer.name;
    const effectiveCustomerPhone = activeCustomer.phone;

    const enabledCustomFieldPairs = txSettings.additionalFields.enabled
      ? txSettings.additionalFields.fields
          .filter((f) => f.enabled)
          .map((f) => ({
            label: f.label,
            value: (additionalFieldsValues[f.id] ?? f.defaultValue ?? '').trim(),
          }))
          .filter((f) => f.value.length > 0)
      : [];

    const normalizedPayments: PaymentBreakdown[] = activePayments
      .map((p) => ({ ...p, amount: Number(p.amount) || 0 }))
      .filter((p) => p.amount > 0);
    if (appliedDeposit > 0 && !normalizedPayments.some((p) => p.method === 'wallet')) {
      normalizedPayments.push({
        method: 'wallet',
        amount: appliedDeposit,
        reference: 'Customer Wallet',
      });
    }
    const primaryPaymentMethod: PaymentMethod =
      activePayments[0]?.method || (appliedDeposit > 0 ? 'wallet' : 'cash');
    const primaryLinkedBank = normalizedPayments.find((p) => Boolean(p.bankAccountId));

    const newTx: Transaction = {
      id: `tx-${Date.now()}`,
      receiptNumber: receiptNo,
      date: finalTxDate,
      saleDate: finalSaleDate,
      timestamp: finalTxTimestamp,
      updatedAt: new Date().toISOString(),
      items: [...cart],
      subtotal,
      discountTotal: totalDiscount + activePaymentDiscount,
      discountAuthorizedBy:
        totalDiscount + activePaymentDiscount > 0
          ? (discountAuthorizedBy || `${currentUser.name} (Admin)`)
          : undefined,
      taxTotal,
      grandTotal,
      totalAmount: grandTotal,
      amountPaid: totalPaid,
      balanceDue,
      paymentStatus,
      depositAppliedAmount: appliedDeposit > 0 ? appliedDeposit : undefined,
      payments: normalizedPayments,
      paymentMethod: primaryPaymentMethod,
      ...(primaryLinkedBank?.bankAccountId
        ? {
            bankAccountId: primaryLinkedBank.bankAccountId,
            bankAccountName: primaryLinkedBank.bankAccountName,
          }
        : {}),
      customerId: activeCustomer.id,
      customerName: effectiveCustomerName,
      customerPhone: effectiveCustomerPhone,
      ...(activeCustomer.address ? { customerAddress: activeCustomer.address } : {}),
      ...(activeCustomer.notes ? { customerNotes: activeCustomer.notes } : {}),
      ...(() => {
        const seller = resolveActiveCheckoutSeller({
          currentUser,
          selectedSalesRep,
          isOwnerAccount: isShopOwner,
        });
        return {
          cashierName: seller.staffName,
          cashierId: currentUser.id,
          salesRepId: selectedSalesRep.id,
          salesRepName: seller.staffName,
          workerId: seller.staffId,
          workerName: seller.staffName,
          soldBy: seller.staffName,
          staffId: seller.staffId,
          staffName: seller.staffName,
          staffRole: seller.staffRole,
        };
      })(),
      cashierCommissionRate: currentCommRate,
      cashierCommissionAmount: currentCommAmount,
      commissionModelApplied: currentCartComm.modelDescription,
      notes: saleNotes,
      isEtimsRequested: effectiveEtims,
      customerKraPin: effectiveEtims && customerKraPin ? customerKraPin.trim() : undefined,
      cuin,
      cusn,
      etimsComplianceMode: effectiveEtims
        ? etimsCfg?.integrationMode === 'vscu_connected'
          ? 'vscu_certified'
          : 'etims_ready'
        : undefined,
      taxBreakdown,
      billingPartyName: txSettings.enableBillingPartyName && billingPartyName.trim() ? billingPartyName.trim() : undefined,
      customerPoNumber: txSettings.enableCustomerPoDetails && customerPoNumber.trim() ? customerPoNumber.trim() : undefined,
      customerPoDate: txSettings.enableCustomerPoDetails && customerPoDate ? customerPoDate : undefined,
      roundOffAmount: roundOffAmount !== 0 ? roundOffAmount : undefined,
      paymentDiscount: activePaymentDiscount > 0 ? activePaymentDiscount : undefined,
      linkedInvoiceRef: txSettings.linkPaymentsToInvoices && linkedInvoiceRef.trim() ? linkedInvoiceRef.trim() : undefined,
      ...((): Partial<Transaction> => {
        const defaultCreditDays = getDefaultCreditDueDays();
        const computedDue =
          isCreditOrPartialSale || txSettings.dueDatesPaymentTerms.enabled
            ? (dueDateInput.trim() || (isCreditOrPartialSale ? addDaysYmd(defaultCreditDays, finalSaleDate) : ''))
            : '';
        const computedTime = computedDue && dueTimeInput.trim() ? dueTimeInput.trim() : '';
        const computedTerms =
          txSettings.dueDatesPaymentTerms.enabled && paymentTermsInput.trim()
            ? paymentTermsInput.trim()
            : isCreditOrPartialSale && computedDue
            ? (paymentTermsInput.trim() || `Net ${defaultCreditDays} Days`)
            : '';
        return {
          ...(computedDue ? { dueDate: computedDue } : {}),
          ...(computedTime ? { dueTime: computedTime } : {}),
          ...(computedTerms ? { paymentTerms: computedTerms } : {}),
        };
      })(),
      termsAndConditionsText: txSettings.termsAndConditions.enabled ? txSettings.termsAndConditions.text : undefined,
      additionalFieldsValues: enabledCustomFieldPairs.length > 0 ? enabledCustomFieldPairs : undefined,
      transportationDetails:
        txSettings.transportationDetails.enabled && (transportDriverName.trim() || transportVehicleRef.trim())
          ? {
              deliveryMode: transportMode,
              driverName: transportDriverName.trim() || undefined,
              vehicleNumber: transportVehicleRef.trim() || undefined,
            }
          : undefined,
      additionalChargeLabel: activeAdditionalCharge > 0 ? additionalChargeLabel : undefined,
      additionalChargeAmount: activeAdditionalCharge > 0 ? activeAdditionalCharge : undefined,
      showTimeOnReceipt: txSettings.addTimeOnTransactions,
      hideInvoiceNumber: !txSettings.enableInvoiceBillNumber,
      customCountLabel: txSettings.enableItemCountColumn ? txSettings.customCountLabel : undefined,
    };

    // Save directly to localStorage keys pos_store_sales & retail_pos_transactions immediately
    try {
      const existingSales = safeGetJSON<Transaction[]>('pos_store_sales', safeGetJSON<Transaction[]>('retail_pos_transactions', []));
      const updatedSales = [newTx, ...existingSales.filter((t) => t.id !== newTx.id)];
      safeSetJSON('pos_store_sales', updatedSales);
      safeSetJSON('retail_pos_transactions', updatedSales);
    } catch (err) {
      console.warn('Could not update localStorage sales:', err);
    }

    // Update Product Stock Levels (sum ALL cart lines for the same productId, including free bonus quantities)
    const updatedProducts = products.map((prod) => {
      const totalDeducted = getTotalStockDeductionForProduct(cart, prod.id);
      if (totalDeducted > 0) {
        return {
          ...prod,
          stockQuantity: Math.max(0, prod.stockQuantity - totalDeducted),
          updatedAt: new Date().toISOString()
        };
      }
      return prod;
    });

    // Update Customer Purchase History, Deposit Wallet & Credit Balance (including newly created inline credit customer)
    const baseCustomersList = customers.some((c) => c.id === activeCustomer.id)
      ? customers
      : [...customers, activeCustomer];
    const updatedCustomers = baseCustomersList.map((cust) => {
      if (cust.id === activeCustomer.id) {
        const nextBal = cust.currentBalanceDue + balanceDue;
        const saleDueDate = newTx.dueDate;
        const saleDueTime = newTx.dueTime;
        const hasCreditDue = isCreditOrPartialSale && Boolean(saleDueDate);
        const keepEarlierExistingDue =
          hasCreditDue &&
          cust.currentBalanceDue > 0 &&
          Boolean(cust.creditDueDate) &&
          String(cust.creditDueDate) < String(saleDueDate);
        return {
          ...cust,
          phone: activeCustomer.phone || cust.phone,
          ...(activeCustomer.address ? { address: activeCustomer.address } : {}),
          totalPurchases: cust.totalPurchases + grandTotal,
          currentBalanceDue: nextBal,
          depositBalance: Math.max(0, (cust.depositBalance || 0) - appliedDeposit),
          ...(hasCreditDue && saleDueDate
            ? {
                creditDueDate: keepEarlierExistingDue ? cust.creditDueDate : saleDueDate,
                ...(keepEarlierExistingDue
                  ? cust.creditDueTime
                    ? { creditDueTime: cust.creditDueTime }
                    : {}
                  : saleDueTime
                  ? { creditDueTime: saleDueTime }
                  : {}),
              }
            : {}),
        };
      }
      return cust;
    });

    try {
      onCompleteSale(newTx, updatedProducts, updatedCustomers);
    } catch (err) {
      console.error('Error invoking onCompleteSale callback:', err);
      setPosNotice({ message: 'Error recording sale transaction. Please check inputs and retry.', type: 'warning' });
      return;
    }

    // Automated Transaction Summary SMS Notification via Mock Gateway
    if (autoSmsSummary && newTx.customerPhone && newTx.customerPhone !== 'N/A') {
      sendTransactionSummarySms(newTx, newTx.customerPhone, { storeName: resolvedStoreName })
        .then((res) => {
          setPosNotice({
            type: 'success',
            message: `Sale ${newTx.receiptNumber} completed! 📱 Automated summary SMS delivered to ${res.record.formattedPhone} (${res.record.id}).`,
          });
        })
        .catch((err) => {
          console.warn('Automated SMS notification warning:', err);
        });
    }

    resetActiveSaleDraftState({ preserveReceiptPreview: true });
    if (shopFeatures.enableReceiptAndPrinter && hasWorkerPermission(currentUser, 'canPreviewReceipt')) {
      setCompletedTx(newTx);
    } else {
      setPosNotice({
        type: 'success',
        message: `Sale ${newTx.receiptNumber} completed and recorded successfully!`
      });
      executeNewSale();
    }
  };

  // Live duplicate customer detection in POS modal
  const duplicatePosCustomerMatch = React.useMemo(() => {
    if (!showAddCustomerModal) return null;
    if (!newCustName.trim() && !newCustPhone.trim()) return null;
    return findDuplicateCustomer(
      { name: newCustName, phone: newCustPhone },
      customers
    );
  }, [showAddCustomerModal, newCustName, newCustPhone, customers]);

  const handleSelectExistingPosCustomer = (existing: Customer) => {
    setSelectedCustomer(existing);
    setShowAddCustomerModal(false);
    setNewCustName('');
    setNewCustPhone('');
    setNewCustEmail('');
    setCustPhonebookNotice('');
    setPosNotice({
      type: 'info',
      message: `Selected existing customer "${existing.name}" (${existing.phone}).`,
    });
    setTimeout(() => setPosNotice(null), 3500);
  };

  // Create new customer submit
  const handleCreateCustomerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    const dup = findDuplicateCustomer(
      { name: newCustName, phone: newCustPhone },
      customers
    );
    if (dup) {
      setCustPhonebookNotice(
        `Blocked duplicate: "${dup.existingRecord.name}" (${dup.existingRecord.phone}) already exists (${dup.matchReason}).`
      );
      return;
    }
    const created: Customer = {
      id: `cust-${Date.now()}`,
      name: newCustName.trim(),
      phone: newCustPhone.trim() || 'N/A',
      email: newCustEmail.trim() || undefined,
      totalPurchases: 0,
      currentBalanceDue: 0
    };
    onAddCustomer(created);
    setSelectedCustomer(created);
    setShowAddCustomerModal(false);
    setNewCustName('');
    setNewCustPhone('');
    setNewCustEmail('');
    setCustPhonebookNotice('');
  };

  const renderCartPanel = () => (
    <div className="space-y-4">
      {/* Single Consolidated Top Cart Header Row (Mobile Drawer & Compact Viewports) */}
      <div className={`${inPhoneFrame ? 'flex' : 'lg:hidden flex'} items-center justify-between gap-2 pb-2.5 border-b border-slate-800`}>
        <button
          type="button"
          onClick={() => setMobileTab('catalog')}
          className="text-xs font-bold text-sky-400 hover:text-sky-300 flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-sky-950/60 border border-sky-900/60 cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span>Back to Catalog</span>
        </button>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleTriggerNewSale}
            className="text-xs font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 py-1.5 px-2.5 rounded-lg bg-emerald-950/60 border border-emerald-900/60 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Reset / New Sale</span>
          </button>
          <button
            type="button"
            id="btn-mobile-drawer-minimize"
            onClick={() => setMobileTab('catalog')}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
            title="Minimize / Close Cart"
            aria-label="Close Cart Drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Header & Customer Picker */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3 relative">
        <div className="flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-sky-400" />
          <h3 className="font-bold text-sm text-slate-100">Receipt Order Cart</h3>
        </div>
        <div className="flex items-center gap-1.5 relative">
          {cart.length > 0 && (
            <button
              type="button"
              id="btn-pos-clear-cart-header"
              onClick={handleTriggerNewSale}
              className={`${inPhoneFrame ? 'hidden' : 'hidden lg:inline-flex'} items-center gap-1 bg-rose-950/70 hover:bg-rose-900 border border-rose-800/80 text-rose-300 hover:text-white font-bold px-2 py-1 rounded-lg text-xs transition cursor-pointer`}
              title="Clear Cart & Reset Sale Draft"
            >
              <Trash2 className="w-3 h-3 shrink-0" />
              <span>Clear Cart</span>
            </button>
          )}

          {canUseAiReceiptScan && (
            <button
              id="btn-pos-ai-scan-cart"
              type="button"
              onClick={() => setShowAiReceiptScanner(true)}
              className="bg-purple-950/80 hover:bg-purple-900 border border-purple-700/80 text-purple-300 font-bold px-2 py-1 rounded-lg text-xs transition flex items-center gap-1 shadow-sm cursor-pointer"
              title="Scan items with AI"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">AI Add</span>
            </button>
          )}

          <span className="bg-sky-950 border border-sky-800 text-sky-300 text-xs px-2 py-1 rounded-lg font-mono font-bold">
            {cart.reduce((sum, item) => sum + item.quantity, 0)}
          </span>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowTopRightMenu(!showTopRightMenu)}
              className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition cursor-pointer"
              title="Quick Tools & Utilities"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {showTopRightMenu && (
              <div className="absolute right-0 top-full mt-2 w-48 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-50 p-1.5 space-y-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setShowTopRightMenu(false);
                    handleTriggerNewSale();
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-800 rounded-lg text-slate-200 flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
                  <span>New Sale (Reset)</span>
                </button>
                {canUseAiReceiptScan && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowTopRightMenu(false);
                      setShowAiReceiptScanner(true);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-slate-800 rounded-lg text-slate-200 flex items-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                    <span>AI Camera Scan</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowTopRightMenu(false);
                    setShowRepModal(true);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-800 rounded-lg text-slate-200 flex items-center gap-2 cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-sky-400" />
                  <span>Change Sales Rep</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Customer Selection Row (Searchable Dark-Mode Modal Trigger) */}
      <div className="bg-slate-950 p-2 rounded-xl border border-slate-800 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setShowCustomerPickerModal(true)}
          className="flex items-center justify-between gap-2 flex-1 min-w-0 px-2 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 hover:border-sky-500/60 transition text-left cursor-pointer"
          title="Search or switch customer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <User className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-slate-100 text-xs font-bold truncate">
                {selectedCustomer.name}
              </div>
              <div className="text-[10px] text-slate-400 font-mono truncate">
                {selectedCustomer.phone && selectedCustomer.phone !== 'N/A'
                  ? selectedCustomer.phone
                  : 'Walk-in / No phone'}
                {(liveSelectedCustomer?.currentBalanceDue || 0) > 0
                  ? ` • Debt: ${formatMoney(liveSelectedCustomer.currentBalanceDue)}`
                  : ''}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0 text-[10px] font-bold text-sky-400">
            <Search className="w-3.5 h-3.5" />
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </div>
        </button>

        {hasWorkerPermission(currentUser, 'canViewManageCustomers') && (
          <button
            type="button"
            onClick={() => setShowAddCustomerModal(true)}
            title="Add New Customer"
            className="p-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-400 rounded-lg transition cursor-pointer shrink-0"
          >
            <UserPlus className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Cart Itemized List */}
      <div className={`space-y-2 ${inPhoneFrame ? '' : 'lg:max-h-96 lg:overflow-y-auto'} pr-1`}>
        {cart.length === 0 ? (
          <div className="text-center py-10 space-y-3 border-2 border-dashed border-slate-800 rounded-2xl">
            <ShoppingBag className="w-8 h-8 text-slate-600 mx-auto" />
            <div>
              <p className="text-xs text-slate-400 font-medium">Cart is empty</p>
              <p className="text-[11px] text-slate-500">Scan QR code, tap products, or use AI camera scan to build receipt</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {canUseAiReceiptScan && (
                <button
                  type="button"
                  onClick={() => setShowAiReceiptScanner(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-extrabold shadow-md shadow-purple-600/25 transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
                  <span>AI Scan & Auto-Add Items</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setMobileTab('catalog')}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold shadow-md transition cursor-pointer"
              >
                <Package className="w-3.5 h-3.5" />
                <span>Browse Products Catalog</span>
              </button>
            </div>
          </div>
        ) : (
          cart.map((item) => {
            const lineKey = getCartLineKey(item);
            const isSelected = selectedCartItemId === lineKey;
            const hasSplitSibling = cart.some(
              (c) => c.product.id === item.product.id && getCartLineKey(c) !== lineKey
            );
            return (
              <div
                key={lineKey}
                onClick={() => {
                  setSelectedCartItemId(lineKey);
                  playItemSelectAudioCue();
                }}
                className={`p-2.5 rounded-xl space-y-2 text-xs shadow-md transition-all duration-200 cursor-pointer relative border ${
                  isSelected
                    ? 'bg-sky-950/50 border-sky-400 ring-2 ring-sky-400/60 shadow-lg shadow-sky-950/80'
                    : 'bg-slate-950 border-slate-800 hover:border-slate-700 hover:bg-slate-900/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-0 flex-wrap">
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-black bg-sky-500 text-slate-950 shadow-sm shrink-0 animate-pulse">
                        ● Selected
                      </span>
                    )}
                    <h4 className={`font-bold text-xs sm:text-sm leading-snug break-words truncate ${isSelected ? 'text-sky-200 font-black' : 'text-slate-100'}`}>
                      {item.product.name}
                    </h4>
                    {hasSplitSibling && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-sky-950/90 text-sky-300 border border-sky-600/60 shrink-0">
                        @{formatMoney(item.unitPrice)}
                      </span>
                    )}
                    {item.priceTier === 'wholesale' && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-950/90 text-amber-300 border border-amber-600/60 shrink-0">
                        Wholesale
                      </span>
                    )}
                    {(Number(item.product.costPrice) || 0) > 0 &&
                      item.unitPrice - (item.discount || 0) < Number(item.product.costPrice) && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-950/90 text-rose-300 border border-rose-500/40 shrink-0">
                          Below Buying Cost
                        </span>
                      )}
                    {enableExpiryTracking && item.product.expiryDate && (() => {
                      const exp = evaluateProductExpiry(item.product.expiryDate, expiryAlertDays);
                      if (exp.status === 'expired') {
                        return (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-950/90 text-rose-300 border border-rose-500/40 shrink-0">
                            Expired ({exp.formattedDate})
                          </span>
                        );
                      }
                      if (exp.status === 'expiring_soon') {
                        return (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-950/90 text-amber-300 border border-amber-500/40 shrink-0">
                            Expires in {exp.daysRemaining}d
                          </span>
                        );
                      }
                      return null;
                    })()}
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFromCart(lineKey);
                    }}
                    className="p-1 hover:bg-rose-950/50 text-slate-400 hover:text-rose-400 rounded transition shrink-0 border border-slate-800 cursor-pointer"
                    title="Remove item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

              <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-900 flex-wrap">
                <div className="flex items-center gap-1 bg-slate-900 border border-sky-800/80 px-2 py-1 rounded-lg">
                  <span className="text-[10px] text-slate-400 font-bold whitespace-nowrap">Price ({symbol}):</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    readOnly={!canLowerPriceBelowSelling}
                    value={item.unitPrice === 0 ? '' : item.unitPrice}
                    onClick={(e) => {
                      if (!canLowerPriceBelowSelling) {
                        e.stopPropagation();
                        openQuickPriceOverrideForProduct(item.product, lineKey);
                      }
                    }}
                    onFocus={(e) => {
                      if (!canLowerPriceBelowSelling) {
                        e.target.blur();
                        return;
                      }
                      e.target.select();
                      setIsKeyboardActive(true);
                      const inputEl = e.currentTarget;
                      setTimeout(() => {
                        if (inputEl && inputEl.isConnected) {
                          inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }
                      }, 300);
                    }}
                    onBlur={() => setIsKeyboardActive(false)}
                    onChange={(e) => {
                      if (!canLowerPriceBelowSelling) return;
                      const val = e.target.value;
                      const num = val === '' ? 0 : parseFloat(val);
                      handleUpdateItemUnitPrice(lineKey, isNaN(num) ? 0 : num);
                    }}
                    className={`w-20 bg-slate-950 border border-sky-700/60 text-sky-300 font-extrabold px-1.5 py-0.5 rounded text-xs outline-none font-mono focus:border-sky-400 ${
                      !canLowerPriceBelowSelling ? 'cursor-pointer' : ''
                    }`}
                    title={canLowerPriceBelowSelling ? 'Selling Unit Price' : 'Selling Unit Price (cannot lower below selling price without Owner PIN)'}
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openQuickPriceOverrideForProduct(item.product, lineKey);
                    }}
                    className="p-1 rounded bg-slate-950 hover:bg-sky-950 border border-slate-700 hover:border-sky-500/70 text-sky-400 cursor-pointer shrink-0"
                    title="Edit or split at another price"
                    aria-label={`Edit or split price for ${item.product.name}`}
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 bg-slate-900 px-1.5 py-0.5 rounded-lg border border-slate-800">
                    <button
                      onClick={() => updateCartQty(lineKey, -1)}
                      className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-bold font-mono text-slate-100 px-1 text-xs">{item.quantity}</span>
                    <button
                      onClick={() => updateCartQty(lineKey, 1)}
                      className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-right font-extrabold text-emerald-400 font-mono text-xs min-w-[70px]">
                    {formatMoney(item.total, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              {/* Dynamic Transaction Settings Item Controls (Tax Mode, Cost Price, Last 5 Rates, Free Qty, Count) */}
              {((shopFeatures.enableTax && txSettings.allowTaxInclusiveExclusiveOnRate) ||
                (txSettings.displayPurchasePrice && canViewCostAndProfit) ||
                txSettings.showLast5SalePrices ||
                txSettings.enableFreeItemQuantity ||
                txSettings.enableItemCountColumn) && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-900/90 text-[10px]"
                >
                  {shopFeatures.enableTax && txSettings.allowTaxInclusiveExclusiveOnRate && (
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateItemMeta(lineKey, {
                          taxModeOnRate:
                            item.taxModeOnRate === 'exclusive' ? 'inclusive' : 'exclusive',
                        })
                      }
                      className={`px-2 py-0.5 rounded-md font-bold border transition cursor-pointer ${
                        item.taxModeOnRate === 'exclusive'
                          ? 'bg-amber-950/70 text-amber-300 border-amber-700'
                          : 'bg-slate-900 text-sky-300 border-slate-700'
                      }`}
                      title="Toggle Inclusive vs Exclusive tax on this item's rate"
                    >
                      {item.taxModeOnRate === 'exclusive' ? 'Tax Excl.' : 'Tax Incl.'}
                    </button>
                  )}

                  {txSettings.displayPurchasePrice && canViewCostAndProfit && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-slate-300 font-mono">
                      Cost: {formatMoney(item.product.costPrice || 0)}
                    </span>
                  )}

                  {txSettings.showLast5SalePrices && (
                    <button
                      type="button"
                      onClick={() =>
                        setLast5RatesItemId((prev) =>
                          prev === lineKey ? null : lineKey
                        )
                      }
                      className="px-2 py-0.5 rounded-md bg-indigo-950/70 hover:bg-indigo-900 text-indigo-300 border border-indigo-700/70 font-semibold transition cursor-pointer"
                    >
                      Last 5 Rates ▾
                    </button>
                  )}

                  {txSettings.enableFreeItemQuantity && (
                    <label className="inline-flex items-center gap-1 bg-slate-900 border border-slate-700 px-1.5 py-0.5 rounded-md">
                      <span className="text-emerald-400 font-bold">Free Qty:</span>
                      <input
                        type="number"
                        min={0}
                        value={item.freeQuantity ?? 0}
                        onChange={(e) =>
                          handleUpdateItemMeta(lineKey, {
                            freeQuantity: Math.max(0, parseInt(e.target.value, 10) || 0),
                          })
                        }
                        className="w-10 bg-slate-950 border border-slate-700 rounded px-1 text-center font-mono text-white"
                      />
                    </label>
                  )}

                  {txSettings.enableItemCountColumn && (
                    <label className="inline-flex items-center gap-1 bg-slate-900 border border-slate-700 px-1.5 py-0.5 rounded-md">
                      <span className="text-sky-300 font-bold">
                        {txSettings.customCountLabel || 'Count'}:
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={item.customCount ?? 1}
                        onChange={(e) =>
                          handleUpdateItemMeta(lineKey, {
                            customCount: Math.max(0, parseInt(e.target.value, 10) || 0),
                          })
                        }
                        className="w-10 bg-slate-950 border border-slate-700 rounded px-1 text-center font-mono text-white"
                      />
                    </label>
                  )}
                </div>
              )}

              {/* Last 5 Sale Prices Negotiation Lookup Popover */}
              {txSettings.showLast5SalePrices && last5RatesItemId === lineKey && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="p-2 bg-slate-900 border border-indigo-700/60 rounded-xl space-y-1 text-[10px]"
                >
                  <div className="flex items-center justify-between text-indigo-300 font-bold">
                    <span>Recent Sale Prices ({item.product.name})</span>
                    <button
                      type="button"
                      onClick={() => setLast5RatesItemId(null)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                  {(() => {
                    const historyRates = getLast5SalePricesForProduct(
                      item.product.id,
                      transactions,
                      selectedCustomer.id
                    );
                    if (historyRates.length === 0) {
                      return (
                        <div className="text-slate-400 italic">
                          No previous recorded sales found for this item yet.
                        </div>
                      );
                    }
                    return (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {historyRates.map((hr, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              handleUpdateItemUnitPrice(lineKey, hr.unitPrice);
                              setLast5RatesItemId(null);
                            }}
                            className="px-2 py-1 rounded-lg bg-slate-950 hover:bg-indigo-950 border border-slate-700 hover:border-indigo-500 text-slate-200 font-mono cursor-pointer transition"
                            title={`Sold to ${hr.customerName} on ${new Date(hr.date).toLocaleDateString()} (${hr.receiptNumber})`}
                          >
                            <span className="font-bold text-emerald-400">
                              {formatMoney(hr.unitPrice)}
                            </span>{' '}
                            <span className="text-slate-400">({hr.customerName.split(' ')[0]})</span>
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Item Discount Action Bar & Editor — only show PIN badge if an actual discount or below-SP price exists */}
              {(canApplyDiscounts ? itemWiseDiscountEnabled : hasActualItemDiscountOrMarkdown(item)) && (
                <>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-900 text-[11px]">
                    <div className="flex items-center gap-2">
                      {canApplyDiscounts ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (editingItemDiscountId === lineKey) {
                              setEditingItemDiscountId(null);
                            } else {
                              setEditingItemDiscountId(lineKey);
                              setItemDiscountMode('fixed');
                              setItemDiscountInputVal(item.discount > 0 ? String(item.discount) : '');
                            }
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold transition cursor-pointer ${
                            item.discount > 0
                              ? 'bg-amber-950/70 border border-amber-800 text-amber-300 hover:bg-amber-900'
                              : 'bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800'
                          }`}
                          title="Set manual cash or % discount for this specific item"
                        >
                          <Tag className="w-3 h-3 text-amber-400" />
                          <span>{item.discount > 0 ? `Item Disc: -${formatMoney(item.discount * item.quantity)}` : 'Give Item Discount'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setPendingDiscountOverride(null);
                            setTempDiscountVal(0);
                            setAdminPinInput('');
                            setAdminAuthError('');
                            setShowAdminDiscountAuthModal(true);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-amber-950/40 border border-amber-900/60 text-amber-400 hover:bg-amber-900/60 transition cursor-pointer"
                          title="Owner PIN required for this discount or below-selling-price adjustment"
                        >
                          <Lock className="w-3 h-3 text-amber-400" />
                          <span>Request Manager Discount PIN</span>
                        </button>
                      )}
                      {item.discount > 0 && canApplyDiscounts && (
                        <button
                          type="button"
                          onClick={() => handleUpdateItemDiscount(lineKey, 0)}
                          className="text-[10px] text-rose-400 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    {item.discount > 0 && (
                      <span className="text-[10px] text-emerald-400 font-mono">
                        Saved {formatMoney(item.discount * item.quantity)}
                      </span>
                    )}
                  </div>

                  {/* Inline Item Discount Popover/Editor */}
                  {editingItemDiscountId === lineKey && canApplyDiscounts && (
                    <div className="p-2.5 bg-slate-900/90 rounded-xl border border-amber-800/60 space-y-2 mt-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-amber-300 text-[11px] flex items-center gap-1">
                          <Tag className="w-3 h-3" /> Manual Item Discount: {item.product.name}
                        </span>
                        <div className="flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-[10px]">
                          <button
                            type="button"
                            onClick={() => setItemDiscountMode('fixed')}
                            className={`px-2 py-0.5 rounded font-bold transition cursor-pointer ${
                              itemDiscountMode === 'fixed' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            Manual {symbol}
                          </button>
                          <button
                            type="button"
                            onClick={() => setItemDiscountMode('percentage')}
                            className={`px-2 py-0.5 rounded font-bold transition cursor-pointer ${
                              itemDiscountMode === 'percentage' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            % Off
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 text-[10px] font-mono font-bold">
                            {itemDiscountMode === 'fixed' ? symbol : '%'}
                          </span>
                          <input
                            type="number"
                            min="0"
                            max={itemDiscountMode === 'fixed' ? item.unitPrice : 100}
                            value={itemDiscountInputVal === '0' || itemDiscountInputVal === '' ? '' : itemDiscountInputVal}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => setItemDiscountInputVal(e.target.value)}
                            placeholder={itemDiscountMode === 'fixed' ? 'e.g. 50' : 'e.g. 10'}
                            className="w-full bg-slate-950 border border-slate-700 pl-9 pr-2 py-1 rounded-lg text-xs font-mono font-bold text-amber-300 focus:outline-none focus:border-amber-400"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const val = parseFloat(itemDiscountInputVal) || 0;
                            const pctVal =
                              itemDiscountMode === 'percentage'
                                ? val
                                : item.unitPrice > 0
                                ? (val / item.unitPrice) * 100
                                : 0;
                            if (pctVal > 10 && !canGiveUnlimitedDiscounts) {
                              setPendingDiscountOverride({
                                kind: 'item',
                                productId: item.product.id,
                                lineKey,
                                mode: itemDiscountMode,
                                value: val,
                              });
                              setSupervisorDiscountMode(itemDiscountMode);
                              setTempDiscountVal(val);
                              setAdminPinInput('');
                              setAdminAuthError('');
                              setShowAdminDiscountAuthModal(true);
                              return;
                            }
                            let discPerUnit = 0;
                            if (itemDiscountMode === 'percentage') {
                              discPerUnit = Math.round((val / 100) * item.unitPrice);
                            } else {
                              discPerUnit = Math.min(item.unitPrice, val);
                            }
                            handleUpdateItemDiscount(lineKey, discPerUnit);
                            setEditingItemDiscountId(null);
                          }}
                          className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition cursor-pointer"
                        >
                          Apply
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingItemDiscountId(null)}
                          className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg transition cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      {/* Quick Chips for Item Discount */}
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        <span className="text-[10px] text-slate-500">Quick:</span>
                        {itemDiscountMode === 'fixed' ? (
                          [20, 50, 100, 200, 500].map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => {
                                const pctVal = item.unitPrice > 0 ? (amt / item.unitPrice) * 100 : 0;
                                if (pctVal > 10 && !canGiveUnlimitedDiscounts) {
                                  setPendingDiscountOverride({
                                    kind: 'item',
                                    productId: item.product.id,
                                    lineKey,
                                    mode: 'fixed',
                                    value: amt,
                                  });
                                  setSupervisorDiscountMode('fixed');
                                  setTempDiscountVal(amt);
                                  setAdminPinInput('');
                                  setAdminAuthError('');
                                  setShowAdminDiscountAuthModal(true);
                                  return;
                                }
                                setItemDiscountInputVal(String(amt));
                                handleUpdateItemDiscount(lineKey, Math.min(item.unitPrice, amt));
                                setEditingItemDiscountId(null);
                              }}
                              className="px-1.5 py-0.5 bg-slate-950 hover:bg-amber-950 border border-slate-800 hover:border-amber-700 text-slate-300 hover:text-amber-300 text-[10px] rounded font-mono transition cursor-pointer"
                            >
                              -{formatMoney(amt)}
                            </button>
                          ))
                        ) : (
                          [5, 10, 15, 20, 50].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => {
                                if (pct > 10 && !canGiveUnlimitedDiscounts) {
                                  setPendingDiscountOverride({
                                    kind: 'item',
                                    productId: item.product.id,
                                    lineKey,
                                    mode: 'percentage',
                                    value: pct,
                                  });
                                  setSupervisorDiscountMode('percentage');
                                  setTempDiscountVal(pct);
                                  setAdminPinInput('');
                                  setAdminAuthError('');
                                  setShowAdminDiscountAuthModal(true);
                                  return;
                                }
                                setItemDiscountInputVal(String(pct));
                                const disc = Math.round((pct / 100) * item.unitPrice);
                                handleUpdateItemDiscount(lineKey, disc);
                                setEditingItemDiscountId(null);
                              }}
                              className="px-1.5 py-0.5 bg-slate-950 hover:bg-amber-950 border border-slate-800 hover:border-amber-700 text-slate-300 hover:text-amber-300 text-[10px] rounded font-mono transition cursor-pointer"
                            >
                              {pct}% off
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })
        )}
      </div>

      {/* Compact Sales Rep Chip */}
      <div className="bg-slate-950 p-2 rounded-xl border border-slate-800 text-xs">
        <button
          type="button"
          onClick={() => setShowRepModal(true)}
          className="w-full flex items-center justify-between text-slate-300 hover:text-white transition cursor-pointer"
        >
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-sky-400" />
            <span>Rep: <strong className="text-white">{selectedSalesRep.name}</strong></span>
          </div>
          <div className="flex items-center gap-1.5 font-mono">
            <span className="text-emerald-400 font-bold">+{formatMoney(currentCartComm.amount)}</span>
            <span className="text-[10px] bg-slate-900 border border-slate-700 px-1.5 py-0.5 rounded text-sky-400">Change ▾</span>
          </div>
        </button>
      </div>

      {/* Financial Summary */}
      <div className="bg-slate-950/80 p-3 rounded-2xl border border-slate-800 space-y-2.5 text-xs">
        {/* Transaction-wise Discount Control — only show locked badge if an actual cart discount > 0 exists */}
        {discountsEnabled && txSettings.enableTransactionWiseDiscount && cart.length > 0 && (canApplyDiscounts || numDiscount > 0) && (
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
            <span className="text-[11px] font-semibold text-slate-300">{t('pos.discount')}:</span>
            {canApplyDiscounts ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDiscountMode((m) => (m === 'fixed' ? 'percentage' : 'fixed'))}
                  className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[10px] font-bold text-amber-300 cursor-pointer"
                >
                  {discountMode === 'percentage' ? '%' : symbol}
                </button>
                <input
                  type="number"
                  min={0}
                  value={discountInputVal}
                  onChange={(e) => {
                    const val = e.target.value;
                    const num = parseFloat(val) || 0;
                    const pctEquiv =
                      discountMode === 'percentage'
                        ? num
                        : itemsSubtotal > 0
                        ? (num / itemsSubtotal) * 100
                        : 0;
                    if (pctEquiv > 10 && !canGiveUnlimitedDiscounts) {
                      setPendingDiscountOverride({ kind: 'sale', mode: discountMode, value: num });
                      setSupervisorDiscountMode(discountMode);
                      setTempDiscountVal(num);
                      setAdminPinInput('');
                      setAdminAuthError('');
                      setShowAdminDiscountAuthModal(true);
                      return;
                    }
                    setDiscountInputVal(val);
                    setDiscountAmount(
                      discountMode === 'percentage'
                        ? Math.round((Math.min(100, num) / 100) * itemsSubtotal)
                        : Math.min(itemsSubtotal, num)
                    );
                  }}
                  placeholder="0"
                  className="w-20 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-amber-300 text-right focus:outline-none focus:border-amber-500"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPendingDiscountOverride(null);
                  setTempDiscountVal(0);
                  setAdminPinInput('');
                  setAdminAuthError('');
                  setShowAdminDiscountAuthModal(true);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-950/40 border border-amber-900/60 text-amber-400 hover:bg-amber-900/60 text-[10px] font-bold transition cursor-pointer"
                title="Owner PIN required to apply cart discounts"
              >
                <Lock className="w-3 h-3" />
                <span>Owner PIN</span>
              </button>
            )}
          </div>
        )}

        {/* Additional Charges Control */}
        {txSettings.additionalCharges.enabled && cart.length > 0 && (
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
            <input
              type="text"
              value={additionalChargeLabel}
              onChange={(e) => setAdditionalChargeLabel(e.target.value)}
              className="flex-1 min-w-0 bg-transparent border-b border-slate-800 text-[11px] font-semibold text-slate-300 focus:outline-none focus:border-blue-500"
            />
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[10px] text-slate-400 font-mono">+{symbol}</span>
              <input
                type="number"
                min={0}
                value={additionalChargeAmount === 0 ? '' : additionalChargeAmount}
                onChange={(e) => setAdditionalChargeAmount(Math.max(0, parseFloat(e.target.value) || 0))}
                placeholder="0"
                className="w-20 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-sky-300 text-right focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>
        )}

        <div className="space-y-1.5 font-mono pt-1 text-slate-300">
          <div className="flex justify-between text-slate-400">
            <span>{t('pos.subtotal')}:</span>
            <span>{formatMoney(itemsSubtotal, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>

          {totalDiscount > 0 && (
            <div className="flex justify-between text-emerald-400">
              <span>Customer Savings:</span>
              <span>-{formatMoney(totalDiscount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          )}

          {activeAdditionalCharge > 0 && (
            <div className="flex justify-between text-sky-300">
              <span>{additionalChargeLabel}:</span>
              <span>+{formatMoney(activeAdditionalCharge, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          )}

          {shopFeatures.enableTax && (
            <div className="flex justify-between items-center text-amber-400/90 text-[11px]">
              <span className="flex items-center gap-1.5">
                <span>
                  Tax ({configuredTaxRate}% {isTaxExclusive ? 'Excl.' : 'Incl.'}):
                </span>
                <button
                  type="button"
                  onClick={() => setShowKraTotModal(true)}
                  className="text-[10px] text-amber-300 hover:text-white font-bold underline cursor-pointer"
                  title="View Sales Tax & Levy Summary"
                >
                  Tax Summary ↗
                </button>
              </span>
              <span className="font-mono font-bold">
                {formatMoney(displayTaxAmount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          )}

          {txSettings.roundOffTransactionAmount && roundOffAmount !== 0 && (
            <div className="flex justify-between text-slate-400 text-[11px]">
              <span>Round Off:</span>
              <span>{roundOffAmount > 0 ? '+' : ''}{formatMoney(roundOffAmount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          )}

          <div className="border-t border-slate-800 pt-2 flex items-center justify-between text-white font-sans">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wide">{t('pos.grandTotal')}:</span>
            <span className="text-2xl font-black text-sky-400 font-mono">
              {formatMoney(grandTotal, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          {txSettings.showProfitOnSaleInvoice && canViewProfitPreview && cart.length > 0 && (
            <div className="mt-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-700/50 flex items-center justify-between text-[11px]">
              <span className="font-sans font-semibold text-emerald-300">
                Est. Owner Profit ({estimatedProfitMarginPct}%):
              </span>
              <span className={`font-mono font-extrabold ${estimatedCartProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {formatMoney(estimatedCartProfit, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Checkout Action Buttons */}
      <div className="space-y-2">
        {!isOnline && (
          <div className="flex items-center gap-2 p-2 bg-amber-500/15 border border-amber-500/40 text-amber-300 rounded-xl text-xs">
            <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{t('pos.offlineMode')}</span>
          </div>
        )}

        {/* 8 Payment Modes & Order Note Draft Bar (Auto-Saved Per Store) */}
        <div className="bg-slate-900 p-3 rounded-2xl border border-slate-800 space-y-2.5">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] text-slate-400 font-semibold">
                Payment Mode (8 Options)
              </label>
              <span className="text-[10px] font-mono text-sky-400 font-bold uppercase">
                {paymentEntries.length > 1
                  ? `Split (${paymentEntries.length})`
                  : paymentEntries[0]?.method === 'mpesa'
                  ? 'Mobile (M-Pesa)'
                  : paymentEntries[0]?.method === 'credit_card'
                  ? 'Card'
                  : paymentEntries[0]?.method === 'Bank' || paymentEntries[0]?.method === 'bank_transfer'
                  ? 'Bank (Transfer)'
                  : paymentEntries[0]?.method || 'Cash'}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { key: 'cash', label: 'Cash', icon: '💵' },
                  { key: 'mpesa', label: 'Mobile', icon: '📱' },
                  { key: 'credit_card', label: 'Card', icon: '💳' },
                  { key: 'wallet', label: 'Wallet', icon: '👛' },
                  { key: 'split', label: 'Split', icon: '🔀' },
                  { key: 'credit', label: 'Credit', icon: '📝' },
                  { key: 'cheque', label: 'Cheque', icon: '📜' },
                  { key: 'Bank', label: 'Bank', icon: 'bank' },
                ] as const
              ).map((pm) => {
                const isSplitActive = pm.key === 'split' && paymentEntries.length > 1;
                const isSingleActive =
                  pm.key !== 'split' &&
                  paymentEntries.length === 1 &&
                  (paymentEntries[0]?.method === pm.key ||
                    (pm.key === 'Bank' && paymentEntries[0]?.method === 'bank_transfer'));
                const isActive = isSplitActive || isSingleActive;
                return (
                  <button
                    key={pm.key}
                    type="button"
                    onClick={() => {
                      setHasCustomPaymentSelection(true);
                      if (pm.key === 'split') {
                        setPaymentEntries((prev) => {
                          if (prev.length >= 2) return prev;
                          const half = Math.floor(grandTotal / 2);
                          return [
                            { method: 'cash', amount: half, reference: '' },
                            { method: 'mpesa', amount: Math.max(0, grandTotal - half), reference: '' },
                          ];
                        });
                        setApplyDepositAmount(0);
                        setShowCheckoutModal(true);
                        return;
                      }
                      if (pm.key === 'wallet') {
                        const isWalkIn =
                          !selectedCustomer ||
                          selectedCustomer.id === 'cust-1' ||
                          selectedCustomer.id === 'cust-walkin' ||
                          /walk[-\s]?in/i.test(selectedCustomer.name || '');
                        if (isWalkIn || availableCustomerDeposit <= 0) {
                          setPosNotice({
                            type: 'warning',
                            message: isWalkIn
                              ? 'Select a registered customer with Wallet deposit credit before choosing Wallet payment.'
                              : `${selectedCustomer.name} has ${formatMoney(0)} wallet credit available.`,
                          });
                          return;
                        }
                        const maxWallet = Math.min(availableCustomerDeposit, grandTotal);
                        setApplyDepositAmount(maxWallet);
                        setPaymentEntries([
                          { method: 'wallet', amount: 0, reference: 'Customer Wallet' },
                        ]);
                        if (maxWallet < grandTotal) {
                          setShowCheckoutModal(true);
                        }
                        return;
                      }
                      if (pm.key === 'credit') {
                        setApplyDepositAmount(0);
                        setPaymentEntries([
                          { method: 'credit', amount: 0, reference: 'Credit Account' },
                        ]);
                        if (isAnonymousOrMissingPhoneCustomer(selectedCustomer)) {
                          setCreditCustError('');
                          setShowCheckoutModal(true);
                          setPosNotice({
                            type: 'warning',
                            message: 'Credit sales require a named Customer & Phone Number. Pick or enter customer details in Checkout.',
                          });
                        }
                        return;
                      }
                      setApplyDepositAmount(0);
                      setPaymentEntries([
                        { method: pm.key, amount: grandTotal > 0 ? grandTotal : 0, reference: '' },
                      ]);
                    }}
                    className={`px-1.5 py-1.5 rounded-xl border text-[10px] font-bold transition flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                      isActive
                        ? 'bg-sky-600 border-sky-400 text-white shadow-sm'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                    }`}
                  >
                    {pm.icon === 'bank' ? (
                      <Landmark className="w-3.5 h-3.5 leading-none shrink-0" />
                    ) : (
                      <span className="text-xs leading-none">{pm.icon}</span>
                    )}
                    <span className="truncate max-w-full">{pm.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {paymentEntries.length === 1 &&
            (paymentEntries[0]?.method === 'Bank' || paymentEntries[0]?.method === 'bank_transfer') && (
              <div>
                <label className="text-[11px] text-sky-300 font-semibold block mb-1">
                  Bank Name / Reference No. (Optional)
                </label>
                <input
                  type="text"
                  aria-label="Bank Name or Reference Number"
                  value={paymentEntries[0]?.reference || ''}
                  onChange={(e) => updatePaymentRow(0, 'reference', e.target.value)}
                  placeholder="e.g. Equity, KCB, Co-op, PesaLink ref..."
                  className="w-full bg-slate-950 border border-sky-500/40 text-slate-100 placeholder-slate-500 px-2.5 py-2 rounded-xl text-xs font-mono focus:outline-none focus:border-sky-400"
                />
              </div>
            )}

          <div>
            <label className="text-[11px] text-slate-400 font-semibold block mb-1">
              Sale / Customer Note
            </label>
            <input
              type="text"
              aria-label="Sale Note"
              value={saleNotes}
              onChange={(e) => setSaleNotes(e.target.value)}
              placeholder="Optional note or remark..."
              className="w-full bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 px-2.5 py-2 rounded-xl text-xs focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        {renderMobileDateSelector()}

        {cartCheckoutBlockReason && (
          <div className="text-[11px] text-amber-300 bg-amber-950/40 border border-amber-800/70 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 font-medium truncate">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{cartCheckoutBlockReason}</span>
          </div>
        )}

        {paymentEntries.length === 1 &&
        (paymentEntries[0]?.method === 'Bank' || paymentEntries[0]?.method === 'bank_transfer') ? (
          <div>
            <button
              id="btn-pos-checkout"
              type="button"
              disabled={Boolean(cartCheckoutBlockReason)}
              title={cartCheckoutBlockReason || undefined}
              onClick={handleOpenCheckout}
              className="w-full bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-2.5 px-3 rounded-xl shadow-sm transition flex items-center justify-center gap-1.5 text-xs sm:text-sm cursor-pointer"
            >
              <Landmark className="w-4 h-4 shrink-0" />
              <span className="truncate">{t('pos.completeSale')}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              id="btn-pos-mpesa-fast-prompt"
              type="button"
              disabled={Boolean(cartCheckoutBlockReason)}
              title={cartCheckoutBlockReason || undefined}
              onClick={handleOpenMpesaStkPushDirect}
              className="bg-emerald-600 hover:bg-emerald-500 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-2.5 px-3 rounded-xl shadow-sm transition flex items-center justify-center gap-1.5 text-xs sm:text-sm border border-emerald-400/40 cursor-pointer"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span className="truncate">{t('pos.mpesaPush')}</span>
            </button>

            <button
              id="btn-pos-checkout"
              type="button"
              disabled={Boolean(cartCheckoutBlockReason)}
              title={cartCheckoutBlockReason || undefined}
              onClick={handleOpenCheckout}
              className="bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-2.5 px-3 rounded-xl shadow-sm transition flex items-center justify-center gap-1.5 text-xs sm:text-sm cursor-pointer"
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              <span className="truncate">{t('pos.completeSale')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const renderMobileDateSelector = () => {
    const todayLocalDate = getLocalDateString();
    const yesterdayLocalDate = getYesterdayLocalDateString();
    const canBackdate = canBackdateEntries;
    const effectiveSaleDate =
      saleDate && /^\d{4}-\d{2}-\d{2}$/.test(saleDate) && saleDate <= todayLocalDate
        ? saleDate
        : todayLocalDate;
    const isBackdated = effectiveSaleDate < todayLocalDate;

    const openBackdateOwnerPin = () => {
      setBackdatePinInput('');
      setBackdatePinError('');
      setShowBackdatePinModal(true);
    };

    const displayFormatted = (() => {
      const dt = parseLocalYmd(effectiveSaleDate);
      if (!dt) return effectiveSaleDate;
      return dt.toLocaleDateString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    })();

    return (
      <div className="bg-slate-900 p-3 rounded-2xl border border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs text-slate-300 font-semibold flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-sky-400" />
            <span>Sale Date / Backdate Mode</span>
          </label>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
              isBackdated
                ? 'bg-amber-950/80 border-amber-700/70 text-amber-300'
                : 'bg-emerald-950/70 border-emerald-800/70 text-emerald-300'
            }`}
          >
            {isBackdated ? 'Backdated' : 'Today'}
          </span>
        </div>

        {/* Full Past-Date Picker + Compact Today / Yesterday Quick-Select Pills */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <input
            type="date"
            aria-label="Sale Date"
            disabled={!canBackdate}
            value={effectiveSaleDate}
            max={todayLocalDate}
            onChange={(e) => {
              if (!canBackdate) return;
              const val = e.target.value;
              if (!val) {
                setSaleDate(todayLocalDate);
                return;
              }
              setSaleDate(val > todayLocalDate ? todayLocalDate : val);
            }}
            className="flex-1 min-w-[148px] bg-slate-950 border border-slate-800 text-slate-100 px-3 py-2 rounded-xl text-xs font-mono font-bold outline-none focus:border-sky-500 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer [color-scheme:dark]"
          />

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (!canBackdate && isBackdated) {
                  openBackdateOwnerPin();
                  return;
                }
                setSaleDate(todayLocalDate);
                if (isBackdated) {
                  setPosNotice({
                    type: 'success',
                    message: `Sale date reset to Today (${todayLocalDate}).`,
                  });
                }
              }}
              className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                effectiveSaleDate === todayLocalDate
                  ? 'bg-emerald-600/25 border-emerald-500/70 text-emerald-300 shadow-sm'
                  : 'bg-slate-950 hover:bg-slate-800 border-emerald-500/60 text-emerald-300'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              disabled={!canBackdate}
              onClick={() => {
                if (!canBackdate) {
                  openBackdateOwnerPin();
                  return;
                }
                setSaleDate(yesterdayLocalDate);
              }}
              title={!canBackdate ? 'Owner PIN required to select Yesterday' : 'Switch sale date to Yesterday'}
              className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border transition inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                effectiveSaleDate === yesterdayLocalDate
                  ? 'bg-amber-500/25 border-amber-500/70 text-amber-300 shadow-sm'
                  : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-slate-300'
              }`}
            >
              {!canBackdate && <Lock className="w-2.5 h-2.5 text-slate-400 shrink-0" />}
              <span>Yesterday</span>
            </button>
          </div>
        </div>

        {/* Active Date Display Confirmation Badge */}
        <div
          className={`p-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs border ${
            !canBackdate && isBackdated
              ? 'bg-amber-950/40 border-amber-700/70'
              : 'bg-sky-950/40 border-sky-800/60'
          }`}
        >
          <span className="text-slate-300 text-[11px] font-medium">
            {canBackdate ? 'Selected Sale Date:' : 'Sale Date (Backdate Locked):'}
          </span>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <span className={`font-bold font-mono text-right ${!canBackdate && isBackdated ? 'text-amber-300' : 'text-sky-300'}`}>
              {displayFormatted} <span className="text-slate-400 font-normal">({effectiveSaleDate})</span>
            </span>
            {!canBackdate && (
              <button
                type="button"
                onClick={openBackdateOwnerPin}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                  isBackdated
                    ? 'bg-amber-950/60 hover:bg-amber-900/70 border-amber-700/70 text-amber-200'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                }`}
              >
                <Lock className="w-2.5 h-2.5 shrink-0" />
                <span>Unlock / Reset to Today</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div dir={dir} className="max-w-7xl mx-auto w-full px-1 sm:px-6 lg:px-8 py-2 sm:py-6 space-y-3 lg:space-y-4 flex flex-col pb-4 lg:pb-6">
      {/* Toast Notice Banner (New Sale / Feedback) */}
      {posNotice && (
        <div
          className={`p-3 rounded-2xl border text-xs font-semibold flex items-center justify-between shadow-lg transition-all animate-fade-in ${
            posNotice.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-800 text-emerald-300'
              : 'bg-sky-950/90 border-sky-800 text-sky-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{posNotice.message}</span>
          </div>
          <button onClick={() => setPosNotice(null)} className="text-slate-400 hover:text-white p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* POS Offline Visual Indicator Banner */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="bg-amber-500/15 border-2 border-amber-500/60 rounded-2xl p-3 flex items-center justify-between gap-3 text-xs text-amber-200 shadow-md animate-pulse"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/40">
              <WifiOff className="w-4 h-4 text-amber-400" />
            </div>
            <div className="min-w-0">
              <span className="font-extrabold text-amber-300 text-xs sm:text-sm block leading-tight">
                You are currently offline
              </span>
              <span className="text-[11px] sm:text-xs text-amber-200/90 leading-tight block mt-0.5">
                Any actions performed will only sync once a stable connection is re-established.
              </span>
            </div>
          </div>
          <span className="bg-amber-500 text-slate-950 px-2.5 py-1 rounded-xl text-[10px] font-black shrink-0 uppercase tracking-wider hidden sm:inline-block shadow-sm">
            Local Safe Mode
          </span>
        </div>
      )}

      {/* Live Customizable Shop Summary Cards */}
      {!isMobileSearchActive && (
        <HomepageSummaryStrip
          toggles={shopControls.homepageSummaryCards}
          transactions={transactions}
          customers={customers}
          suppliers={suppliers}
          expenses={expenses}
          restockRecords={restockRecords}
          onlineOrders={onlineOrders}
          purchaseOrders={purchaseOrders}
          cashTransactions={cashTransactions}
          canViewProfit={canViewCostAndProfit}
          canViewTotalSales={canSummaryAllSales || canViewTotalSales}
          canViewCashInHand={canSummaryCashInHand}
          canViewToPay={canSummaryToPay}
          canViewToReceive={canSummaryToReceive}
          canViewStockIn={canSummaryStockIn}
          canViewExpenses={canSummaryExpenses}
          canViewOrders={canSummaryOrders}
          isShopOwner={isShopOwner}
          onCardClick={onSummaryCardDrillDown}
        />
      )}

      {/* MOBILE SEGMENTED VIEW SWITCHER: CATALOG VS CART/CHECKOUT (Hidden while compact mobile search is active) */}
      {!isMobileSearchActive && (
      <div className={`${inPhoneFrame ? 'flex' : 'lg:hidden flex'} items-center p-1 bg-slate-900 border border-slate-800 rounded-xl gap-1 shadow-sm`}>
        <button
          type="button"
          id="btn-mobile-tab-catalog"
          onClick={() => setMobileTab('catalog')}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
            mobileTab === 'catalog'
              ? 'bg-sky-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Catalog ({filteredProducts.length})</span>
        </button>

        <button
          type="button"
          id="btn-mobile-tab-cart"
          onClick={() => setMobileTab('cart')}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 relative cursor-pointer ${
            mobileTab === 'cart'
              ? 'bg-sky-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Cart & Sale ({cart.reduce((s, i) => s + i.quantity, 0)})</span>
          {cart.length > 0 && (
            <span className="font-mono text-emerald-400 font-extrabold ml-1">
              • {formatMoney(grandTotal)}
            </span>
          )}
        </button>
      </div>
      )}

      <div className={inPhoneFrame ? 'flex flex-col gap-3' : 'flex flex-col lg:grid lg:grid-cols-12 gap-3 lg:gap-6 lg:items-start'}>
        {/* LEFT 7 COLS: PRODUCT CATALOG & SEARCH */}
        <div
          className={
            inPhoneFrame
              ? 'space-y-3 flex flex-col min-w-0'
              : `lg:col-span-7 space-y-3 lg:space-y-4 min-w-0 ${mobileTab === 'catalog' ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'}`
          }
        >
          {/* SEARCH BAR, STATUS BAR, & COMPACT ACTION ROW */}
          <div
            ref={searchBarContainerRef}
            className={`order-1 relative shrink-0 overflow-visible z-30 bg-slate-900 p-2.5 sm:p-3 rounded-2xl border border-slate-800 space-y-2.5 ${
              inPhoneFrame ? '' : 'lg:sticky lg:top-2'
            }`}
          >
            {/* Dedicated Full-Width Search Input Bar with Scroll-to-Top Focus & Quick Scan Button */}
            <div className="w-full flex items-center gap-2">
              <div className="relative flex-1 min-w-0 flex items-center">
                <Search className="w-4 h-4 text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder={enableBarcode ? t('pos.searchPlaceholder') : "Search products by Name or SKU..."}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onFocus={handleSearchFocus}
                  onBlur={handleSearchBlur}
                  onKeyDown={handleSearchKeyDown}
                  className="w-full bg-slate-950 border border-slate-700/80 text-white placeholder-slate-400 text-base sm:text-xs pl-10 pr-9 py-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500 transition shadow-inner font-medium"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
                {(searchTerm || isSearchFocused) && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleClearSearch}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
                    title="Clear search & close keyboard"
                    aria-label="Clear search query"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {enableBarcode && (
                <button
                  id="btn-pos-quick-scan"
                  type="button"
                  onClick={() => setShowScanner(true)}
                  className="bg-sky-600 hover:bg-sky-500 text-white font-bold px-3.5 py-2.5 rounded-xl text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  title="Open QR code camera scanner to add items to the current transaction"
                  aria-label="Quick Scan QR code"
                >
                  <Scan className="w-4 h-4 shrink-0" />
                  <span>Quick Scan</span>
                </button>
              )}
            </div>

            {/* Active search pill right below search bar — full height, zero clipping */}
            {searchTerm && (
              <div className="flex items-center justify-between gap-2 text-xs bg-sky-950 border border-sky-700 px-3 py-2 rounded-xl text-sky-300 shrink-0 overflow-visible">
                <div className="flex items-center gap-1.5 min-w-0 flex-1 flex-wrap">
                  <Search className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="text-slate-300 text-[11px] shrink-0">Searching:</span>
                  <span className="font-bold text-white truncate max-w-[140px] sm:max-w-xs">"{searchTerm}"</span>
                  <span className="text-sky-300 font-mono font-bold text-[11px] shrink-0">
                    ({filteredProducts.length} {filteredProducts.length === 1 ? 'item' : 'items'})
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {cart.length > 0 && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        handleClearSearch();
                        setMobileTab('cart');
                      }}
                      className="text-[11px] font-bold text-emerald-300 hover:text-white flex items-center gap-1 bg-emerald-950 px-2.5 py-1 rounded-lg border border-emerald-600 cursor-pointer"
                    >
                      <span>Cart ({cart.reduce((s, i) => s + i.quantity, 0)})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleClearSearch}
                    className="text-[11px] font-bold text-sky-300 hover:text-white flex items-center gap-1 bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                </div>
              </div>
            )}

            {/* Compact action bar right below the search bar: crisp non-truncating buttons on mobile */}
            <div
              className={`items-center justify-between gap-1.5 flex-wrap sm:flex-nowrap shrink-0 ${
                isMobileSearchActive ? (inPhoneFrame ? 'hidden' : 'hidden lg:flex') : 'flex'
              }`}
            >
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                {/* Prominent New Sale Button */}
                <button
                  id="btn-pos-new-sale-catalog"
                  onClick={handleTriggerNewSale}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold px-2.5 sm:px-3 py-1.5 rounded-xl text-xs transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  title="Start a fresh new sale (clears cart)"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>New Sale</span>
                </button>

                {/* Compact Quick Add Item Button (requires Add New Products or Owner/Admin) */}
                {onSaveProduct && canAddCatalogItem && (
                  <button
                    id="btn-pos-quick-add-item"
                    type="button"
                    onClick={() => openQuickAddProductModal(searchTerm.trim())}
                    className="bg-sky-950 hover:bg-sky-900 border border-sky-600 text-sky-300 hover:text-white font-extrabold px-2.5 sm:px-3 py-1.5 rounded-xl text-xs transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    title="Quickly add a new item to store inventory and active sale cart"
                  >
                    <Plus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Add Item</span>
                  </button>
                )}

                {/* AI Camera Scan to Receipt Button (Admin/Owner only) */}
                {canUseAiReceiptScan && (
                  <button
                    id="btn-pos-ai-scan-receipt"
                    type="button"
                    onClick={() => setShowAiReceiptScanner(true)}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold px-2.5 sm:px-3 py-1.5 rounded-xl text-xs transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    title="AI Visual Scanner: Point camera at counter items or order sheet to automatically add to receipt"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="sm:hidden">AI Scan</span>
                    <span className="hidden sm:inline">AI Scan to Receipt</span>
                  </button>
                )}

                {/* Retail / Wholesale Price Tier Toggle (Wholesale restricted unless allowed) */}
                {canUseWholesalePricing && (
                  <div
                    className="inline-flex items-center bg-slate-950 p-0.5 rounded-xl border border-slate-700/80 shrink-0"
                    role="group"
                    aria-label="Pricing mode"
                  >
                    <button
                      type="button"
                      onClick={() => handleSwitchPriceMode('retail')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                        priceMode === 'retail'
                          ? 'bg-sky-600 text-white shadow-sm'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Retail
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchPriceMode('wholesale')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                        priceMode === 'wholesale'
                          ? 'bg-amber-500 text-slate-950 shadow-sm'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Wholesale
                    </button>
                  </div>
                )}

                {/* Scan QR Code (Tablet/Desktop) */}
                {enableBarcode && (
                  <button
                    id="btn-pos-scan-barcode"
                    onClick={() => setShowScanner(true)}
                    className="hidden sm:flex bg-sky-600 hover:bg-sky-500 text-white font-semibold px-3 py-1.5 rounded-xl text-xs transition items-center gap-1.5 shadow-md shadow-sky-600/20 whitespace-nowrap shrink-0 cursor-pointer"
                    title="Scan QR Code"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Scan QR</span>
                  </button>
                )}

                {/* Transaction SMS Logs Button (Admin/Owner only) */}
                {canViewSmsLogs && (
                  <button
                    id="btn-pos-view-sms-logs"
                    onClick={() => setShowSmsLogsModal(true)}
                    className="bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-800 text-indigo-300 font-bold px-2.5 py-1.5 rounded-xl text-xs transition flex items-center gap-1 shrink-0 shadow-sm cursor-pointer whitespace-nowrap"
                    title="View Automated Transaction Summary SMS Delivery Logs"
                  >
                    <Smartphone className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span className="hidden sm:inline">SMS Logs</span>
                  </button>
                )}
              </div>

              {/* Grid / List View Toggle */}
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 shrink-0 ml-auto">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title="List Form View (Compact table for 300+ items)"
                  className={`p-1.5 rounded-lg transition cursor-pointer ${
                    viewMode === 'list' ? 'bg-sky-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Grid Cards View"
                  className={`p-1.5 rounded-lg transition cursor-pointer ${
                    viewMode === 'grid' ? 'bg-sky-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Compact Top Sellers Horizontal Scrollable Chips Bar (hidden during mobile compact search) */}
            {favoriteProducts.length > 0 && (
              <div
                className={`items-center gap-1.5 overflow-x-auto pb-0.5 pt-0.5 no-scrollbar text-xs shrink-0 ${
                  isMobileSearchActive ? (inPhoneFrame ? 'hidden' : 'hidden lg:flex') : 'flex'
                }`}
              >
                <span className="text-[10px] font-extrabold text-amber-400 shrink-0 flex items-center gap-1 bg-amber-950/70 border border-amber-800 px-2 py-1 rounded-xl">
                  <Flame className="w-3 h-3 text-amber-400" /> Top Sellers:
                </span>
                {favoriteProducts.slice(0, 10).map((p, index) => {
                  const inCartQty = cartQtyMap.get(p.id) || 0;
                  const isSelected = isProductSelectedInCart(selectedCartItemId, p.id, cart);
                  return (
                    <button
                      key={`top-chip-${p.id}`}
                      type="button"
                      onClick={() => handleAddToCart(p)}
                      className={`px-2 py-1 rounded-xl whitespace-nowrap text-xs font-bold transition-colors flex items-center gap-1 border cursor-pointer select-none shrink-0 ${
                        isSelected
                          ? 'bg-sky-500 text-slate-950 border-sky-300 font-black'
                          : inCartQty > 0
                          ? 'bg-amber-500 text-slate-950 border-amber-400 font-extrabold'
                          : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-slate-200 hover:text-white'
                      }`}
                      title={`Add 1x ${p.name} (${formatMoney(p.sellingPrice)})`}
                    >
                      <span className="text-[9px] font-mono opacity-70">#{index + 1}</span>
                      <span className="max-w-[100px] truncate">{p.name}</span>
                      <span className={`font-mono font-bold ${isSelected ? 'text-slate-950' : 'text-emerald-400'}`}>{formatMoney(p.sellingPrice)}</span>
                      {isSelected ? (
                        <span className="ml-0.5 px-1 bg-slate-950 text-sky-300 rounded text-[9px] font-mono font-bold">
                          ●{inCartQty}
                        </span>
                      ) : inCartQty > 0 ? (
                        <span className="ml-0.5 px-1 bg-slate-950 text-amber-300 rounded text-[9px] font-mono">
                          ✓{inCartQty}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Advanced Filters Toggle & Collapsible Panel (hidden during mobile compact search) */}
            <div
              className={`pt-0.5 shrink-0 ${
                isMobileSearchActive ? (inPhoneFrame ? 'hidden' : 'hidden lg:block') : ''
              }`}
            >
              <div className="flex items-center justify-between">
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
                  <span>Advanced Filters</span>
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
                    className="text-[11px] text-slate-400 hover:text-white underline transition"
                  >
                    Reset Advanced
                  </button>
                )}
              </div>

              {showAdvancedFilters && (
                <div className="mt-2.5 p-3 bg-slate-950 border border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-3">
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
          </div>

          {/* Velocity Filters, Category Pills & Favorites & Quick Access (hidden on mobile during compact search so results snap directly under search bar) */}
          <div
            className={`${searchTerm.trim() ? 'order-3' : 'order-2'} space-y-3 shrink-0 ${
              isMobileSearchActive ? (inPhoneFrame ? 'hidden' : 'hidden lg:block') : ''
            }`}
          >
          {/* Sales & Profit Velocity Performance Filter Pills (Owner/Admin only) */}
          {canViewCostAndProfit && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
            <span className="text-[11px] font-bold text-slate-400 mr-1 shrink-0 flex items-center gap-1 whitespace-nowrap">
              <TrendingUp className="w-3.5 h-3.5 text-slate-400" /> Sales &amp; Profit:
            </span>
            <button
              type="button"
              onClick={() => setPerformanceFilter('All')}
              className={`px-2.5 py-1 rounded-xl whitespace-nowrap shrink-0 font-bold text-[11px] transition ${
                performanceFilter === 'All'
                  ? 'bg-slate-200 text-slate-900 font-extrabold shadow-sm'
                  : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              All Items ({products.length})
            </button>
            <button
              type="button"
              onClick={() => setPerformanceFilter(performanceFilter === 'high_sales_high_profit' ? 'All' : 'high_sales_high_profit')}
              className={`px-2.5 py-1 rounded-xl whitespace-nowrap shrink-0 font-extrabold text-[11px] flex items-center gap-1 transition shadow-sm ${
                performanceFilter === 'high_sales_high_profit'
                  ? 'bg-emerald-500 text-slate-950 ring-2 ring-emerald-400'
                  : 'bg-emerald-950/90 text-emerald-300 border border-emerald-500/70 hover:bg-emerald-900/80'
              }`}
            >
              <Star className="w-3 h-3 fill-current shrink-0" />
              <span>⭐ High Sales &amp; High Profit ({performanceCounts.highSalesHighProfit})</span>
            </button>
            <button
              type="button"
              onClick={() => setPerformanceFilter(performanceFilter === 'low_sales' ? 'All' : 'low_sales')}
              className={`px-2.5 py-1 rounded-xl whitespace-nowrap shrink-0 font-extrabold text-[11px] flex items-center gap-1 transition shadow-sm ${
                performanceFilter === 'low_sales'
                  ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-400'
                  : 'bg-amber-950/90 text-amber-300 border border-amber-500/70 hover:bg-amber-900/80'
              }`}
            >
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>⚠️ Lower Sold Items ({performanceCounts.lowSales})</span>
            </button>
            {performanceCounts.highVolume > 0 && (
              <button
                type="button"
                onClick={() => setPerformanceFilter(performanceFilter === 'high_sales_low_profit' ? 'All' : 'high_sales_low_profit')}
                className={`px-2.5 py-1 rounded-xl whitespace-nowrap shrink-0 font-extrabold text-[11px] flex items-center gap-1 transition ${
                  performanceFilter === 'high_sales_low_profit'
                    ? 'bg-sky-500 text-slate-950 ring-2 ring-sky-400'
                    : 'bg-sky-950/90 text-sky-300 border border-sky-500/70 hover:bg-sky-900/80'
                }`}
              >
                <Zap className="w-3 h-3 shrink-0" />
                <span>⚡ High Volume ({performanceCounts.highVolume})</span>
              </button>
            )}
            {performanceCounts.highMargin > 0 && (
              <button
                type="button"
                onClick={() => setPerformanceFilter(performanceFilter === 'low_sales_high_profit' ? 'All' : 'low_sales_high_profit')}
                className={`px-2.5 py-1 rounded-xl whitespace-nowrap shrink-0 font-extrabold text-[11px] flex items-center gap-1 transition ${
                  performanceFilter === 'low_sales_high_profit'
                    ? 'bg-purple-500 text-slate-950 ring-2 ring-purple-400'
                    : 'bg-purple-950/90 text-purple-300 border border-purple-500/70 hover:bg-purple-900/80'
                }`}
              >
                <Gem className="w-3 h-3 shrink-0" />
                <span>💎 High Margin ({performanceCounts.highMargin})</span>
              </button>
            )}
          </div>
          )}

          {/* Category Filter Pills */}
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar text-xs">
            <button
              id="btn-pos-category-all"
              onClick={() => setSelectedCategory('All')}
              className={`px-3 py-1.5 rounded-xl whitespace-nowrap shrink-0 font-medium transition cursor-pointer ${
                selectedCategory === 'All'
                  ? 'bg-sky-600 text-white font-semibold'
                  : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              All Items ({products.length})
            </button>

            {/* Favorites Category Filter Pill */}
            {favoriteProducts.length > 0 && (
              <button
                id="btn-pos-category-favorites"
                onClick={() => setSelectedCategory('Favorites')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap shrink-0 font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  selectedCategory === 'Favorites'
                    ? 'bg-amber-500 text-slate-950 font-black ring-2 ring-amber-400 shadow-md'
                    : 'bg-amber-950/80 border border-amber-600/60 text-amber-300 hover:bg-amber-900/80'
                }`}
                title="Filter catalog to top 10 most frequently sold items"
              >
                <Star className="w-3.5 h-3.5 fill-current shrink-0" />
                <span>⭐ Favorites ({favoriteProducts.length})</span>
              </button>
            )}

            {/* Recently Added Category Filter Pill */}
            {recentlyAddedProducts.length > 0 && (
              <button
                id="btn-pos-category-recently-added"
                onClick={() => setSelectedCategory('Recently Added')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap shrink-0 font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  selectedCategory === 'Recently Added'
                    ? 'bg-sky-500 text-slate-950 font-black ring-2 ring-sky-400 shadow-md'
                    : 'bg-sky-950/80 border border-sky-600/60 text-sky-300 hover:bg-sky-900/80'
                }`}
                title="Filter catalog to 5 most recently created products"
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>✨ Recently Added ({recentlyAddedProducts.length})</span>
              </button>
            )}

            {allCategoryNames.map((catName) => (
              <button
                key={catName}
                onClick={() => setSelectedCategory(catName)}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap shrink-0 font-medium transition cursor-pointer ${
                  selectedCategory === catName
                    ? 'bg-sky-600 text-white font-semibold'
                    : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {catName}
              </button>
            ))}
          </div>

          {/* FAVORITES & QUICK-ACCESS GRID: Top 10 Most Frequently Sold Items & 5 Most Recently Created Products */}
          {(favoriteProducts.length > 0 || recentlyAddedProducts.length > 0) && (
            <div
              id="pos-favorites-grid-container"
              className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-3.5 shadow-md space-y-3"
            >
              {/* Header with Title, Section Switcher, and Collapse/Expand Toggle */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-slate-800/80">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                    <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-xs sm:text-sm font-extrabold text-white flex items-center gap-1.5">
                        Favorites & Quick Access
                      </h4>
                      <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-[10px]">
                        <button
                          type="button"
                          id="btn-fav-view-all"
                          onClick={() => setFavoritesSectionView('all')}
                          className={`px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
                            favoritesSectionView === 'all'
                              ? 'bg-slate-800 text-white shadow-xs'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Show Both
                        </button>
                        <button
                          type="button"
                          id="btn-fav-view-top"
                          onClick={() => setFavoritesSectionView('top_selling')}
                          className={`px-2 py-0.5 rounded-md font-bold transition flex items-center gap-1 cursor-pointer ${
                            favoritesSectionView === 'top_selling'
                              ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                              : 'text-amber-300 hover:text-white'
                          }`}
                        >
                          <Flame className="w-2.5 h-2.5" />
                          Top 10 Sellers
                        </button>
                        <button
                          type="button"
                          id="btn-fav-view-recent"
                          onClick={() => setFavoritesSectionView('recently_added')}
                          className={`px-2 py-0.5 rounded-md font-bold transition flex items-center gap-1 cursor-pointer ${
                            favoritesSectionView === 'recently_added'
                              ? 'bg-sky-500 text-slate-950 font-black shadow-xs'
                              : 'text-sky-300 hover:text-white'
                          }`}
                        >
                          <Clock className="w-2.5 h-2.5" />
                          Recently Added (5)
                        </button>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-400">
                      One-click instant selection: tap any item below to add it directly to cart
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <span className="text-[10px] text-slate-400 font-mono hidden md:inline">
                    One-click add +1
                  </span>
                  <button
                    type="button"
                    id="btn-toggle-favorites-grid"
                    onClick={() => setShowFavoritesGrid(!showFavoritesGrid)}
                    className="p-1.5 px-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                    title={showFavoritesGrid ? 'Collapse Favorites Grid' : 'Expand Favorites Grid'}
                  >
                    <span>{showFavoritesGrid ? 'Hide' : 'Show Grid'}</span>
                    {showFavoritesGrid ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Collapsible Content */}
              {showFavoritesGrid && (
                <div className="space-y-4">
                  {/* SECTION 1: TOP 10 FREQUENTLY SOLD ITEMS */}
                  {(favoritesSectionView === 'all' || favoritesSectionView === 'top_selling') && favoriteProducts.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Flame className="w-3.5 h-3.5 text-amber-400" />
                          <span className="text-xs font-bold text-slate-200">
                            Top 10 Fast-Selling Items
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            (Ranked by Sales Frequency)
                          </span>
                        </div>
                        {favoritesSectionView === 'all' && recentlyAddedProducts.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setFavoritesSectionView('recently_added')}
                            className="text-[10px] text-sky-400 hover:text-sky-300 font-semibold flex items-center gap-0.5 cursor-pointer"
                          >
                            <span>Jump to Recently Added (5)</span>
                            <Clock className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      {/* 10 Items Cards Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 items-stretch">
                        {favoriteProducts.map((p, index) => {
                          const isOutOfStock = p.stockQuantity <= 0;
                          const isLowStock = p.stockQuantity <= p.minStockAlert;
                          const unitsSold = salesCountMap[p.id] ?? (performanceMap[p.id]?.unitsSold ?? 0);
                          const inCartQty = cartQtyMap.get(p.id) || 0;
                          const isSelected = isProductSelectedInCart(selectedCartItemId, p.id, cart);

                          return (
                            <button
                              key={`fav-card-${p.id}`}
                              type="button"
                              onClick={() => handleAddToCart(p)}
                              className={`text-left p-2.5 rounded-xl border transition-colors flex flex-col justify-between min-w-0 group relative overflow-hidden cursor-pointer select-none ${
                                isOutOfStock
                                  ? 'bg-slate-900 border-slate-800 opacity-60'
                                  : isSelected
                                  ? 'bg-slate-800 border-sky-400'
                                  : inCartQty > 0
                                  ? 'bg-slate-800 border-amber-500'
                                  : 'bg-slate-800 border-slate-700 hover:border-slate-600'
                              }`}
                              title={`Click to add 1x ${p.name} (${unitsSold} sold)`}
                            >
                              {/* Top Ribbon: Rank Badge (#1 - #10) & In-Cart Status */}
                              <div className="flex items-center justify-between gap-1 w-full mb-1 min-w-0">
                                <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700 flex items-center gap-0.5 min-w-0">
                                  <span>#{index + 1}</span>
                                  {unitsSold > 0 && <span className="opacity-80 font-normal truncate max-w-[55px]">• {unitsSold} sold</span>}
                                </span>

                                {isSelected ? (
                                  <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded-md bg-sky-400 text-slate-950 border border-sky-200 shrink-0">
                                    ● {inCartQty}
                                  </span>
                                ) : inCartQty > 0 ? (
                                  <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded-md bg-emerald-950 text-emerald-300 border border-emerald-600 shrink-0">
                                    ✓ {inCartQty}
                                  </span>
                                ) : isOutOfStock ? (
                                  <span className="text-[8px] font-bold px-1 py-0.5 rounded bg-rose-950 text-rose-400 border border-rose-800 shrink-0">
                                    Out
                                  </span>
                                ) : isLowStock ? (
                                  <span className="text-[8px] font-bold px-1 py-0.5 rounded bg-amber-950 text-amber-400 border border-amber-800 shrink-0">
                                    Low
                                  </span>
                                ) : null}
                              </div>

                              {/* Middle: Thumbnail & Product Name */}
                              <div className="flex items-center gap-2 my-1 min-w-0">
                                {showProductImages && (() => {
                                  const favImg =
                                    (typeof p.imageUrl === 'string' && p.imageUrl.trim()) ||
                                    (typeof (p as any).photoUrl === 'string' && (p as any).photoUrl.trim()) ||
                                    (typeof (p as any).thumbnail === 'string' && (p as any).thumbnail.trim()) ||
                                    getMemoryCachedImage(p.id) ||
                                    '';
                                  return (
                                    <div className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                                      {favImg ? (
                                        <img
                                          src={favImg}
                                          alt={p.name}
                                          loading="lazy"
                                          decoding="async"
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover block"
                                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                        />
                                      ) : (
                                        <Package className="w-4 h-4 text-slate-500" />
                                      )}
                                    </div>
                                  );
                                })()}
                                <div className="min-w-0 flex-1">
                                  <p className="font-bold text-white text-[11px] truncate leading-tight group-hover:text-amber-300">
                                    {p.name}
                                  </p>
                                  <p className="text-[9px] text-slate-400 font-mono truncate">
                                    {p.category}
                                  </p>
                                </div>
                              </div>

                              {/* Bottom: Price & One-Click Add Indicator */}
                              <div className="flex items-center justify-between gap-1 mt-1 pt-1.5 border-t border-slate-700/80 w-full min-w-0">
                                <span className="font-mono tabular-nums font-extrabold text-emerald-400 text-xs truncate">
                                  {formatMoney(p.sellingPrice)}
                                </span>

                                <span className="text-[9px] font-bold text-slate-300 group-hover:text-slate-950 flex items-center gap-0.5 bg-slate-900 group-hover:bg-amber-500 px-1.5 py-0.5 rounded shrink-0">
                                  <Plus className="w-2.5 h-2.5" /> Add
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* SECTION 2: RECENTLY ADDED (5 Most Recently Created Products for Fast Access to New Inventory) */}
                  {(favoritesSectionView === 'all' || favoritesSectionView === 'recently_added') && recentlyAddedProducts.length > 0 && (
                    <div
                      id="pos-favorites-recently-added-section"
                      className="space-y-2 pt-2 border-t border-slate-800/80"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-5 h-5 rounded-md bg-sky-500/20 text-sky-400 flex items-center justify-center">
                            <Clock className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <span className="text-xs font-extrabold text-white">
                              Recently Added
                            </span>
                            <span className="ml-2 text-[10px] font-mono font-bold bg-sky-950 text-sky-300 border border-sky-700 px-1.5 py-0.5 rounded-md">
                              5 Newest Products
                            </span>
                          </div>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">
                          Fast one-click access to new inventory
                        </span>
                      </div>

                      {/* 5 Recently Added Cards Grid: Responsive 2 on mobile, 3 on tablet, 5 on desktop */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 items-stretch">
                        {recentlyAddedProducts.map((p, index) => {
                          const isOutOfStock = p.stockQuantity <= 0;
                          const inCartQty = cartQtyMap.get(p.id) || 0;
                          const isSelected = isProductSelectedInCart(selectedCartItemId, p.id, cart);
                          const formattedDate = p.createdAt ? p.createdAt.slice(0, 10) : 'New Stock';

                          return (
                            <button
                              key={`recent-card-${p.id}`}
                              type="button"
                              onClick={() => handleAddToCart(p)}
                              className={`text-left p-2.5 rounded-xl border transition-colors flex flex-col justify-between min-w-0 group relative overflow-hidden cursor-pointer select-none ${
                                isOutOfStock
                                  ? 'bg-slate-900 border-slate-800 opacity-60'
                                  : isSelected
                                  ? 'bg-slate-800 border-sky-400'
                                  : inCartQty > 0
                                  ? 'bg-slate-800 border-sky-500'
                                  : 'bg-slate-800 border-slate-700 hover:border-sky-500'
                              }`}
                              title={`Click to add recently added item: ${p.name}`}
                            >
                              {/* Top Ribbon: NEW Badge with Date & In-Cart Status */}
                              <div className="flex items-center justify-between gap-1 w-full mb-1 min-w-0">
                                <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-700 flex items-center gap-1 shrink-0">
                                  <Sparkles className="w-2.5 h-2.5 text-sky-400" />
                                  <span>NEW #{index + 1}</span>
                                </span>

                                {isSelected ? (
                                  <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded-md bg-sky-400 text-slate-950 border border-sky-200 shrink-0">
                                    ● {inCartQty}
                                  </span>
                                ) : inCartQty > 0 ? (
                                  <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded-md bg-emerald-950 text-emerald-300 border border-emerald-600 shrink-0">
                                    ✓ {inCartQty}
                                  </span>
                                ) : (
                                  <span className="text-[9px] font-mono text-slate-400 truncate max-w-[65px]">
                                    {formattedDate}
                                  </span>
                                )}
                              </div>

                              {/* Middle: Thumbnail & Product Name */}
                              <div className="flex items-center gap-2 my-1 min-w-0">
                                {showProductImages && (() => {
                                  const recentImg =
                                    (typeof p.imageUrl === 'string' && p.imageUrl.trim()) ||
                                    (typeof (p as any).photoUrl === 'string' && (p as any).photoUrl.trim()) ||
                                    (typeof (p as any).thumbnail === 'string' && (p as any).thumbnail.trim()) ||
                                    getMemoryCachedImage(p.id) ||
                                    '';
                                  return (
                                    <div className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                                      {recentImg ? (
                                        <img
                                          src={recentImg}
                                          alt={p.name}
                                          loading="lazy"
                                          decoding="async"
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover block"
                                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                        />
                                      ) : (
                                        <Package className="w-4 h-4 text-slate-500" />
                                      )}
                                    </div>
                                  );
                                })()}
                                <div className="min-w-0 flex-1">
                                  <p className="font-bold text-white text-[11px] truncate leading-tight group-hover:text-sky-300">
                                    {p.name}
                                  </p>
                                  <div className="flex items-center gap-1 text-[9px] text-slate-400 font-mono truncate">
                                    <span className="truncate">{p.category}</span>
                                    <span>•</span>
                                    <span className="text-slate-300">{p.stockQuantity} {p.unit}</span>
                                  </div>
                                </div>
                              </div>

                              {/* Bottom: Price & One-Click Add Indicator */}
                              <div className="flex items-center justify-between gap-1 mt-1 pt-1.5 border-t border-slate-700/80 w-full min-w-0">
                                <span className="font-mono tabular-nums font-extrabold text-emerald-400 text-xs truncate">
                                  {formatMoney(p.sellingPrice)}
                                </span>

                                <span className="text-[9px] font-bold text-slate-300 group-hover:text-slate-950 flex items-center gap-0.5 bg-slate-900 group-hover:bg-sky-500 px-1.5 py-0.5 rounded shrink-0">
                                  <Plus className="w-2.5 h-2.5" /> Add
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          </div>

          {/* Item List / Search Results Section (appears immediately below search bar when searching) */}
          <div className={`${searchTerm.trim() ? 'order-2' : 'order-3'} space-y-3 min-w-0`}>
          {/* Item List Quick Downward-Arrow Navigation Bar */}
          <div className="bg-slate-900 border border-slate-800 px-3 py-2 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-300 font-bold whitespace-nowrap">
              <Package className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>
                Item List ({filteredProducts.length}
                {filteredProducts.length > visibleProducts.length ? ` • showing top ${visibleProducts.length}` : ''})
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap ml-auto">
              {onSaveProduct && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => openQuickAddProductModal(searchTerm.trim())}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-950 hover:bg-emerald-900 text-emerald-300 hover:text-white border border-emerald-700 font-bold text-[11px] transition-colors cursor-pointer whitespace-nowrap"
                  title="Quickly add a new item to inventory"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>Add Item</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleScrollPosListDown}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-950 hover:bg-sky-900 text-sky-300 hover:text-white border border-sky-700 font-bold text-[11px] transition-colors cursor-pointer whitespace-nowrap"
                title="Scroll down item list"
              >
                <ArrowDown className="w-3.5 h-3.5 shrink-0" />
                <span>Down</span>
              </button>
              <button
                type="button"
                onClick={handleScrollPosListBottom}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 font-bold text-[11px] transition-colors cursor-pointer whitespace-nowrap"
                title="Jump to bottom of item list"
              >
                <ChevronDown className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="hidden sm:inline">Bottom</span>
              </button>
              <button
                type="button"
                onClick={handleScrollPosListTop}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 font-bold text-[11px] transition-colors cursor-pointer whitespace-nowrap"
                title="Back to top of item list"
              >
                <ArrowUp className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="hidden sm:inline">Top</span>
              </button>
            </div>
          </div>

          {/* Product Items Display (List Form vs Grid) — Capped to 25 rendered nodes + Show more */}
          {viewMode === 'list' ? (
            <div ref={posItemListRef} className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto lg:flex-1 lg:min-h-0 lg:max-h-[calc(100vh-280px)] lg:overflow-y-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950 text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-800 sticky top-0 z-10">
                  <tr>
                    <th className="p-3">Item Name & SKU</th>
                    <th className="p-3">Category / Size</th>
                    <th className="p-3 text-right">Price</th>
                    <th className="p-3 text-center">Stock</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {visibleProducts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-500">
                        <div className="flex flex-col items-center justify-center gap-3">
                          <div className="text-sm font-semibold text-slate-300">
                            {debouncedSearchTerm !== searchTerm
                              ? `Searching "${searchTerm}"...`
                              : `No items matching "${debouncedSearchTerm}".`}
                          </div>
                          {debouncedSearchTerm === searchTerm && searchTerm.trim() && (
                            <div className="flex flex-wrap items-center justify-center gap-2">
                              {onSaveProduct && (
                                <button
                                  type="button"
                                  onClick={() => openQuickAddProductModal(searchTerm.trim())}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs transition-colors cursor-pointer"
                                >
                                  <Plus className="w-4 h-4 shrink-0" />
                                  <span>Add &quot;{searchTerm.trim()}&quot; to Inventory</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={handleClearSearch}
                                className="inline-flex items-center gap-1 text-xs font-bold text-sky-400 hover:text-sky-300 bg-sky-950 border border-sky-800 px-3 py-2 rounded-xl transition-colors cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Clear Search</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    visibleProducts.map((p) => (
                      <POSProductListRow
                        key={p.id}
                        product={p}
                        perf={canViewCostAndProfit ? performanceMap[p.id] : undefined}
                        inCartQty={cartQtyMap.get(p.id) || 0}
                        cartUnitPrice={cartPriceMap.get(p.id)}
                        isSelected={isProductSelectedInCart(selectedCartItemId, p.id, cart)}
                        onAddToCart={handleAddToCart}
                        onQuickPriceOverride={openQuickPriceOverrideForProduct}
                        showImages={showProductImages}
                        showBarcode={enableBarcode}
                        priceMode={priceMode}
                        hideStockBalance={!canViewStockQty}
                        hideProfitPerf={!canViewCostAndProfit}
                      />
                    ))
                  )}
                </tbody>
              </table>

              {filteredProducts.length > visibleProducts.length && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-3 py-2.5 bg-slate-950 border-t border-slate-800 text-xs">
                  <span className="text-slate-400 font-mono text-[11px]">
                    Showing <span className="text-white font-bold">{visibleProducts.length}</span> of{' '}
                    <span className="text-sky-400 font-bold">{filteredProducts.length}</span> matching items
                  </span>
                  <button
                    type="button"
                    id="btn-pos-show-more-results"
                    onClick={() => setVisibleResultsLimit((prev) => prev + SEARCH_RESULT_PAGE_SIZE)}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>
                      Show more ({Math.min(SEARCH_RESULT_PAGE_SIZE, filteredProducts.length - visibleProducts.length)} more)
                    </span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Product Cards Grid */
            <div ref={posItemListRef} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 items-stretch content-start min-w-0 lg:flex-1 lg:max-h-[calc(100vh-280px)] lg:overflow-y-auto lg:pr-1">
              {visibleProducts.length === 0 ? (
                <div className="col-span-full py-10 text-center text-slate-500 bg-slate-900 rounded-2xl border border-dashed border-slate-800 p-6 space-y-3">
                  <Search className="w-7 h-7 text-slate-600 mx-auto" />
                  <p className="text-sm font-semibold text-slate-300">
                    {debouncedSearchTerm !== searchTerm
                      ? `Searching "${searchTerm}"...`
                      : `No items matching "${debouncedSearchTerm}"`}
                  </p>
                  {debouncedSearchTerm === searchTerm && (
                    <p className="text-xs text-slate-500">
                      {enableBarcode ? 'Check spelling or try searching by SKU or QR code' : 'Check spelling or try searching by item name or SKU'}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {debouncedSearchTerm === searchTerm && searchTerm.trim() && onSaveProduct && (
                      <button
                        type="button"
                        onClick={() => openQuickAddProductModal(searchTerm.trim())}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4 shrink-0" />
                        <span>Add &quot;{searchTerm.trim()}&quot; to Inventory</span>
                      </button>
                    )}
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={handleClearSearch}
                        className="inline-flex items-center gap-1 text-xs font-bold text-sky-400 hover:text-sky-300 bg-sky-950 border border-sky-800 px-3 py-2 rounded-xl transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Clear Search</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {visibleProducts.map((p) => (
                    <POSProductGridCard
                      key={p.id}
                      product={p}
                      perf={canViewCostAndProfit ? performanceMap[p.id] : undefined}
                      inCartQty={cartQtyMap.get(p.id) || 0}
                      cartUnitPrice={cartPriceMap.get(p.id)}
                      isSelected={isProductSelectedInCart(selectedCartItemId, p.id, cart)}
                      onAddToCart={handleAddToCart}
                      onQuickPriceOverride={openQuickPriceOverrideForProduct}
                      showImages={showProductImages}
                      showBarcode={enableBarcode}
                      priceMode={priceMode}
                      hideStockBalance={!canViewStockQty}
                      hideProfitPerf={!canViewCostAndProfit}
                    />
                  ))}

                  {filteredProducts.length > visibleProducts.length && (
                    <div className="col-span-full flex flex-col sm:flex-row items-center justify-between gap-2 px-3 py-2.5 bg-slate-900 border border-slate-800 rounded-2xl text-xs">
                      <span className="text-slate-400 font-mono text-[11px]">
                        Showing <span className="text-white font-bold">{visibleProducts.length}</span> of{' '}
                        <span className="text-sky-400 font-bold">{filteredProducts.length}</span> matching items
                      </span>
                      <button
                        type="button"
                        id="btn-pos-show-more-results-grid"
                        onClick={() => setVisibleResultsLimit((prev) => prev + SEARCH_RESULT_PAGE_SIZE)}
                        className="w-full sm:w-auto px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>
                          Show more ({Math.min(SEARCH_RESULT_PAGE_SIZE, filteredProducts.length - visibleProducts.length)} more)
                        </span>
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          </div>

        </div>

        {/* RIGHT 5 COLS: POS RECEIPT CART & CHECKOUT PANEL (DESKTOP ONLY) */}
        <div
          className={
            inPhoneFrame
              ? 'hidden'
              : 'lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-4 hidden lg:block'
          }
        >
          {renderCartPanel()}
        </div>
      </div>

      {/* COMPACT FLOATING CART PILL (COLLAPSED STATE): Hidden when cart is empty OR during active mobile search */}
      {(() => {
        if (cart.length === 0 || isMobileSearchActive || mobileTab === 'cart') return null;
        const totalUnits = cart.reduce((sum, item) => sum + item.quantity, 0);
        const pillMarkup = (
          <div
            className={
              inPhoneFrame
                ? 'pointer-events-auto absolute bottom-[7.5rem] left-3 right-3 z-40'
                : 'lg:hidden fixed bottom-[7.5rem] left-3 right-3 z-40'
            }
          >
            <button
              type="button"
              id="btn-mobile-floating-cart-pill"
              onClick={() => setMobileTab('cart')}
              className="w-full bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-sky-500 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              {/* Left: Cart icon + item count badge */}
              <div className="flex items-center gap-2 shrink-0">
                <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <span className="bg-sky-500/20 text-sky-300 border border-sky-500/40 px-2 py-0.5 rounded-lg text-xs font-mono font-black">
                  {totalUnits} {totalUnits === 1 ? 'item' : 'items'}
                </span>
              </div>

              {/* Center: Total amount in bold cyan/green */}
              <div className="text-sm font-black font-mono text-emerald-400 truncate px-1">
                {formatMoney(grandTotal, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>

              {/* Right: View Cart ^ expand button */}
              <span className="inline-flex items-center gap-1 bg-sky-600 text-white text-xs font-extrabold px-3 py-1.5 rounded-xl shadow-sm shrink-0">
                <span>View Cart</span>
                <ChevronUp className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        );

        return inPhoneFrame && phoneOverlayRoot ? createPortal(pillMarkup, phoneOverlayRoot) : pillMarkup;
      })()}

      {/* EXPANDABLE SLIDE-UP MOBILE SELLING CART BOTTOM SHEET (EXPANDED STATE) */}
      {(() => {
        if (mobileTab !== 'cart') return null;
        const drawerMarkup = (
          <div
            className={
              inPhoneFrame
                ? 'pointer-events-auto absolute inset-0 z-[110] flex flex-col justify-end bg-slate-950/75 backdrop-blur-sm animate-fade-in'
                : 'lg:hidden fixed inset-0 z-[110] flex flex-col justify-end bg-slate-950/75 backdrop-blur-sm animate-fade-in'
            }
            onClick={() => setMobileTab('catalog')}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="rounded-t-2xl bg-slate-900 border-t border-slate-700 shadow-2xl w-full max-h-[90dvh] flex flex-col text-slate-100 overflow-hidden"
            >
              {/* Drag indicator handle */}
              <div className="pt-2 pb-1 flex justify-center shrink-0">
                <span className="w-10 h-1 rounded-full bg-slate-700" />
              </div>

              {/* Scrollable Receipt Order Cart Body */}
              <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-1.5 pb-28">
                {renderCartPanel()}
              </div>
            </div>
          </div>
        );

        return inPhoneFrame && phoneOverlayRoot ? createPortal(drawerMarkup, phoneOverlayRoot) : drawerMarkup;
      })()}

      {/* MODAL 1: CHECKOUT & MULTI-PAYMENT / PARTIAL PAYMENT */}
      {showCheckoutModal && (
        <div className="fixed inset-0 z-[120] bg-slate-950/85 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
          <div dir={dir} className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-slate-100 flex flex-col h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh]">
            <div className="sticky top-0 z-20 shrink-0 p-4 border-b border-slate-800 bg-slate-950/95 backdrop-blur-md flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setBackdatePinUnlocked(false);
                    setShowCheckoutModal(false);
                  }}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition flex items-center gap-1 text-xs font-bold shrink-0 cursor-pointer"
                  title="Back to Cart"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span className="sm:hidden">Back</span>
                </button>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-200 text-base truncate">{t('pos.completePayment')}</h3>
                  <p className="text-xs text-slate-400 truncate">Multi-payment mode &amp; partial payments allowed</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBackdatePinUnlocked(false);
                  setShowCheckoutModal(false);
                }}
                className="p-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-slate-300 hover:text-white transition shrink-0 cursor-pointer"
                aria-label="Close checkout"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Offline Checkout Notice */}
            {!isOnline && (
              <div
                role="status"
                aria-live="polite"
                className="bg-amber-500/15 border-b-2 border-amber-500/40 px-4 py-2.5 text-amber-300 text-xs font-semibold flex items-center gap-2.5 shrink-0"
              >
                <WifiOff className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />
                <div>
                  <span className="font-extrabold text-amber-200 mr-1.5">You are currently offline:</span>
                  <span>
                    Any actions performed will only sync once a stable connection is re-established.
                  </span>
                </div>
              </div>
            )}

            <div className="p-4 sm:p-5 pb-32 sm:pb-5 overflow-y-auto space-y-4 flex-1 min-h-0">
              {/* Grand Total Summary Box (tap Grand Total to override for this sale only) */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-400">{t('pos.totalBillAmount')}</div>
                    <button
                      type="button"
                      onClick={openGrandTotalOverride}
                      className="group inline-flex items-center gap-1.5 text-left rounded-lg hover:bg-slate-900/90 -mx-1.5 px-1.5 py-0.5 transition cursor-pointer"
                      title="Tap to override Grand Total for this sale only"
                    >
                      <span className="text-2xl font-extrabold text-sky-400 font-mono group-hover:text-sky-300">
                        {formatMoney(grandTotal, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <Pencil className="w-3.5 h-3.5 text-sky-400/80 group-hover:text-sky-300 shrink-0" />
                    </button>
                    {shopFeatures.enableTax && (
                      <div className="text-[11px] text-amber-400 font-mono mt-0.5">
                        {`${isTaxExclusive ? 'Excl.' : 'Incl.'} Tax (${configuredTaxRate}%): ${formatMoney(displayTaxAmount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                      </div>
                    )}
                  </div>
                  <div className="text-right text-xs space-y-1">
                    <div>
                      <span className="text-slate-400">{t('pos.customer')}: </span>
                      <button
                        type="button"
                        onClick={() => setShowCustomerPickerModal(true)}
                        className="font-semibold text-sky-300 hover:text-sky-200 underline decoration-dotted underline-offset-2 cursor-pointer"
                        title="Tap to change customer"
                      >
                        {selectedCustomer.name}
                      </button>
                    </div>
                    <div>
                      <span className="text-slate-400">{t('pos.salesRep')}: </span>
                      <span className="font-semibold text-indigo-300">{selectedSalesRep.name}</span>
                    </div>
                    <div className="text-[11px] font-mono text-emerald-400 font-bold">
                      Rep Commission: {formatMoney(currentCartComm.amount)} ({currentCartComm.modelDescription})
                    </div>
                  </div>
                </div>

                {/* Quick line-item price override strip (this sale only) */}
                {cart.length > 0 && (
                  <div className="pt-2.5 border-t border-slate-800/90 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-semibold uppercase tracking-wide">
                      <span>Items ({cart.length}) • Tap price to adjust</span>
                      <span className="text-sky-400/90 normal-case font-medium">This sale only</span>
                    </div>
                    <div className="max-h-28 overflow-y-auto space-y-1 pr-0.5">
                      {cart.map((it) => {
                        const lineKey = getCartLineKey(it);
                        const baseCatalog =
                          it.originalPrice ??
                          (it.priceTier === 'wholesale' && Number(it.product.wholesalePrice) > 0
                            ? Number(it.product.wholesalePrice)
                            : it.product.sellingPrice);
                        const isOverridden = Math.abs(it.unitPrice - baseCatalog) > 0.01;
                        return (
                          <div
                            key={lineKey}
                            className="flex items-center justify-between gap-2 text-[11px] bg-slate-900/70 border border-slate-800 rounded-lg px-2.5 py-1.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-slate-200 font-semibold">
                                {it.quantity}× {it.product.name}
                              </div>
                              {isOverridden && (
                                <div className="text-[10px] font-mono text-sky-400">
                                  Std: {formatMoney(baseCatalog)} • {it.unitPrice > baseCatalog ? '+' : ''}
                                  {formatMoney(it.unitPrice - baseCatalog)} ea
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => openQuickPriceOverrideForProduct(it.product, lineKey)}
                              className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono font-bold text-[11px] transition cursor-pointer ${
                                isOverridden
                                  ? 'bg-sky-950/90 border-sky-500/70 text-sky-300'
                                  : 'bg-slate-950 border-slate-700 hover:border-sky-500/60 text-white'
                              }`}
                              title="Tap to adjust or split unit price for this sale only"
                            >
                              <span>{formatMoney(it.unitPrice)}</span>
                              <Pencil className="w-2.5 h-2.5 text-sky-400 shrink-0" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Customer Advance Deposit Wallet Application */}
              {availableCustomerDeposit > 0 && (
                <div className="bg-emerald-950/30 border border-emerald-500/40 rounded-xl p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-emerald-300">
                        Customer Advance Deposit / Store Credit Available
                      </div>
                      <div className="text-[11px] text-emerald-200/80">
                        Wallet Balance: <strong className="font-mono">{formatMoney(availableCustomerDeposit)}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const maxApplicable = Math.min(availableCustomerDeposit, grandTotal);
                          setApplyDepositAmount(maxApplicable);
                          if (paymentEntries.length === 1) {
                            setPaymentEntries([{ ...paymentEntries[0], amount: Math.max(0, grandTotal - maxApplicable) }]);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer"
                      >
                        Apply Max ({formatMoney(Math.min(availableCustomerDeposit, grandTotal))})
                      </button>
                      {applyDepositAmount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setApplyDepositAmount(0);
                            if (paymentEntries.length === 1) {
                              setPaymentEntries([{ ...paymentEntries[0], amount: grandTotal }]);
                            }
                          }}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-[11px] cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-300">Apply Deposit Amount:</span>
                    <div className="relative flex-1 max-w-[180px]">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[10px]">{symbol}</span>
                      <input
                        type="number"
                        min={0}
                        max={Math.min(availableCustomerDeposit, grandTotal)}
                        value={applyDepositAmount === 0 ? '' : applyDepositAmount}
                        placeholder="0"
                        onChange={(e) => {
                          const capped = Math.min(
                            availableCustomerDeposit,
                            grandTotal,
                            Math.max(0, parseFloat(e.target.value) || 0)
                          );
                          setApplyDepositAmount(capped);
                          if (paymentEntries.length === 1) {
                            setPaymentEntries([{ ...paymentEntries[0], amount: Math.max(0, grandTotal - capped) }]);
                          }
                        }}
                        className="w-full bg-slate-900 border border-emerald-700/60 text-emerald-200 pl-9 pr-2 py-1.5 rounded-lg font-mono font-bold text-xs focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Payment Methods Rows */}
              <div className="space-y-3">
                <div className="flex justify-between items-center text-xs font-semibold text-slate-300">
                  <span>{t('pos.paymentBreakdown')}</span>
                  <button onClick={addPaymentRow} className="text-sky-400 hover:underline flex items-center gap-1 cursor-pointer">
                    <Plus className="w-3.5 h-3.5" /> {t('pos.addSplitMethod')}
                  </button>
                </div>

                {/* 8 Quick Payment Mode Buttons in Checkout Modal (4x2 Grid) */}
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { key: 'cash', label: 'Cash', icon: '💵' },
                      { key: 'mpesa', label: 'Mobile', icon: '📱' },
                      { key: 'credit_card', label: 'Card', icon: '💳' },
                      { key: 'wallet', label: 'Wallet', icon: '👛' },
                      { key: 'split', label: 'Split', icon: '🔀' },
                      { key: 'credit', label: 'Credit', icon: '📝' },
                      { key: 'cheque', label: 'Cheque', icon: '📜' },
                      { key: 'Bank', label: 'Bank', icon: 'bank' },
                    ] as const
                  ).map((pm) => {
                    const isSplitActive = pm.key === 'split' && paymentEntries.length > 1;
                    const isSingleActive =
                      pm.key !== 'split' &&
                      paymentEntries.length === 1 &&
                      (paymentEntries[0]?.method === pm.key ||
                        (pm.key === 'Bank' && paymentEntries[0]?.method === 'bank_transfer'));
                    const isActive = isSplitActive || isSingleActive;
                    return (
                      <button
                        key={pm.key}
                        type="button"
                        onClick={() => {
                          setHasCustomPaymentSelection(true);
                          if (pm.key === 'split') {
                            setPaymentEntries((prev) => {
                              if (prev.length >= 2) return prev;
                              const half = Math.floor(grandTotal / 2);
                              return [
                                { method: 'cash', amount: half, reference: '' },
                                { method: 'mpesa', amount: Math.max(0, grandTotal - half), reference: '' },
                              ];
                            });
                            setApplyDepositAmount(0);
                            return;
                          }
                          if (pm.key === 'wallet') {
                            const isWalkIn =
                              !selectedCustomer ||
                              selectedCustomer.id === 'cust-1' ||
                              selectedCustomer.id === 'cust-walkin' ||
                              /walk[-\s]?in/i.test(selectedCustomer.name || '');
                            if (isWalkIn || availableCustomerDeposit <= 0) {
                              setPosNotice({
                                type: 'warning',
                                message: isWalkIn
                                  ? 'Select a registered customer with Wallet credit to use Wallet payment.'
                                  : `${selectedCustomer.name} has no Wallet credit balance.`,
                              });
                              return;
                            }
                            const maxWallet = Math.min(availableCustomerDeposit, grandTotal);
                            setApplyDepositAmount(maxWallet);
                            setPaymentEntries([{ method: 'wallet', amount: 0, reference: 'Customer Wallet' }]);
                            return;
                          }
                          if (pm.key === 'credit') {
                            setApplyDepositAmount(0);
                            setPaymentEntries([{ method: 'credit', amount: 0, reference: 'Credit Account' }]);
                            if (isAnonymousOrMissingPhoneCustomer(selectedCustomer)) {
                              setCreditCustError('');
                              setTimeout(() => {
                                creditCustomerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              }, 60);
                            }
                            return;
                          }
                          setApplyDepositAmount(0);
                          setPaymentEntries([{ method: pm.key, amount: grandTotal, reference: '' }]);
                        }}
                        className={`px-1.5 py-2 rounded-xl border text-[10px] font-bold transition flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                          isActive
                            ? 'bg-sky-600 border-sky-400 text-white shadow-sm'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                        }`}
                      >
                        {pm.icon === 'bank' ? (
                          <Landmark className="w-3.5 h-3.5 leading-none shrink-0" />
                        ) : (
                          <span className="text-xs leading-none">{pm.icon}</span>
                        )}
                        <span className="truncate max-w-full">{pm.label}</span>
                      </button>
                    );
                  })}
                </div>

                {paymentEntries.map((p, idx) => (
                  <div key={idx} className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center gap-2">
                      <select
                        value={p.method}
                        onChange={(e) => updatePaymentRow(idx, 'method', e.target.value as PaymentMethod)}
                        className="bg-slate-900 border border-slate-700 text-slate-200 text-xs p-2 rounded-lg focus:outline-none capitalize font-semibold"
                      >
                        <option value="cash">💵 {t('pos.cash')}</option>
                        <option value="mpesa">📱 Mobile ({t('pos.mpesa')})</option>
                        <option value="credit_card">💳 Card</option>
                        <option value="wallet">👛 Wallet</option>
                        <option value="credit">📝 Credit</option>
                        <option value="cheque">📜 {t('pos.cheque')}</option>
                        <option value="Bank">🏦 Bank</option>
                        <option value="upi">📲 {t('pos.bankTransfer')}</option>
                      </select>

                      <div className="relative flex-1">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[10px]">{symbol}</span>
                        <input
                          type="number"
                          step="1"
                          placeholder={p.method === 'credit' ? '0 (On Credit)' : 'Amount'}
                          value={p.amount === 0 ? '' : (p.amount ?? '')}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => updatePaymentRow(idx, 'amount', e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 text-slate-200 pl-9 pr-2 py-2 rounded-lg font-mono focus:outline-none focus:border-sky-500 text-xs font-bold"
                        />
                      </div>

                      {paymentEntries.length > 1 && (
                        <button onClick={() => removePaymentRow(idx)} className="p-2 hover:bg-slate-800 text-rose-400 rounded-lg">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Reference info for Bank / cheque / M-Pesa / UPI / Card / Credit */}
                    {['Bank', 'bank_transfer', 'cheque', 'mpesa', 'upi', 'credit_card', 'credit'].includes(p.method) && (() => {
                      const isRefRequired = requiresPaymentReference(p.method);
                      const isRefMissing =
                        isRefRequired &&
                        ((Number(p.amount) || 0) > 0 || (paymentEntries.length === 1 && applyDepositAmount < grandTotal)) &&
                        !String(p.reference || '').trim();
                      return (
                        <div className="space-y-1">
                          <label
                            className={`text-[10px] font-bold flex items-center justify-between ${
                              isRefMissing
                                ? 'text-amber-300'
                                : isRefRequired
                                ? 'text-emerald-400'
                                : 'text-slate-400'
                            }`}
                          >
                            <span>
                              {isRefRequired
                                ? 'Reference / Receipt No. *'
                                : 'Reference / Receipt No. (Optional)'}
                            </span>
                            {isRefRequired && (
                              <span>{isRefMissing ? 'Required to complete sale' : 'Added'}</span>
                            )}
                          </label>
                          <input
                            type="text"
                            required={isRefRequired}
                            aria-invalid={isRefMissing}
                            placeholder={
                              p.method === 'Bank' || p.method === 'bank_transfer'
                                ? `Bank Name / Reference No. (${isRefRequired ? 'Required' : 'Optional'})`
                                : p.method === 'cheque'
                                ? `Cheque No. / Bank Name (${isRefRequired ? 'Required' : 'Optional'})`
                                : p.method === 'mpesa'
                                ? `M-Pesa / Mobile Receipt Code (${isRefRequired ? 'Required' : 'Optional'})`
                                : `Reference / M-Pesa Code / Auth # (${isRefRequired ? 'Required' : 'Optional'})`
                            }
                            value={p.reference || ''}
                            onChange={(e) => updatePaymentRow(idx, 'reference', e.target.value)}
                            className={`w-full bg-slate-900 border text-slate-200 px-3 py-1.5 rounded-lg text-xs font-mono focus:outline-none ${
                              isRefMissing
                                ? 'border-amber-500/80 focus:border-amber-400 placeholder-amber-300/50'
                                : 'border-slate-800 focus:border-sky-500'
                            }`}
                          />
                        </div>
                      );
                    })()}

                    {/* Optional Bank / Till Account link for Bank Transfers, Cheques, Cards, or M-Pesa Paybill/Till */}
                    {bankAccounts.length > 0 &&
                      (['Bank', 'cheque', 'upi', 'bank_transfer', 'credit_card'].includes(p.method) ||
                        (p.method === 'mpesa' &&
                          bankAccounts.some((b) => b.accountType === 'M-Pesa Paybill / Till'))) && (
                        <select
                          value={p.bankAccountId || ''}
                          onChange={(e) => updatePaymentRowBank(idx, e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 text-slate-200 px-3 py-1.5 rounded-lg text-xs focus:outline-none focus:border-sky-500 cursor-pointer"
                        >
                          <option value="">Bank / Till Account (Optional)</option>
                          {bankAccounts.map((acct) => (
                            <option key={acct.id} value={acct.id}>
                              {acct.name}
                              {acct.accountNumber ? ` (${acct.accountNumber})` : ''}
                            </option>
                          ))}
                        </select>
                      )}

                    {p.method === 'mpesa' && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          id={`btn-prompt-mpesa-row-${idx}`}
                          onClick={() => {
                            setMpesaPromptAmount(Number(p.amount) || grandTotal);
                            setMpesaActiveRowIndex(idx);
                            setIsDirectMpesaCheckout(false);
                            setShowMpesaPromptModal(true);
                          }}
                          className="flex-1 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white font-bold py-2 px-3 rounded-lg text-xs transition flex items-center justify-center gap-1.5 shadow-md shadow-emerald-950/40"
                        >
                          <Smartphone className="w-3.5 h-3.5 text-emerald-200" />
                          <span>Prompt Customer M-PESA Phone (STK Push)</span>
                        </button>
                        {p.reference && (
                          <span className="text-[10px] text-emerald-400 font-mono bg-emerald-950/60 border border-emerald-800/80 px-2 py-1.5 rounded-lg flex items-center gap-1 shrink-0 font-bold">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" /> STK Verified
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Discount during Payment & Link Payments */}
              {((discountsEnabled && txSettings.discountDuringPayment && (canApplyDiscounts || paymentDiscountAmount > 0)) || txSettings.linkPaymentsToInvoices) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-950 p-3 rounded-xl border border-slate-800 text-xs">
                  {discountsEnabled && txSettings.discountDuringPayment && (canApplyDiscounts || paymentDiscountAmount > 0) && (
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="text-[11px] text-amber-300 font-semibold block">
                          Discount During Payment ({symbol})
                        </label>
                        {!canApplyDiscounts && (
                          <button
                            type="button"
                            onClick={() => {
                              setPendingDiscountOverride(null);
                              setTempDiscountVal(0);
                              setAdminPinInput('');
                              setAdminAuthError('');
                              setShowAdminDiscountAuthModal(true);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-950/60 border border-amber-800/70 text-[10px] font-bold text-amber-300 hover:bg-amber-900/70 cursor-pointer"
                          >
                            <Lock className="w-2.5 h-2.5" />
                            <span>Owner PIN</span>
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        min={0}
                        disabled={!canApplyDiscounts}
                        value={paymentDiscountAmount === 0 ? '' : paymentDiscountAmount}
                        onChange={(e) => {
                          if (!canApplyDiscounts) return;
                          const num = Math.max(0, parseFloat(e.target.value) || 0);
                          const pctEquiv = afterDiscountAmount > 0 ? (num / afterDiscountAmount) * 100 : 0;
                          if (pctEquiv > 10 && !canGiveUnlimitedDiscounts) {
                            setPendingDiscountOverride({ kind: 'payment', mode: 'fixed', value: num });
                            setSupervisorDiscountMode('fixed');
                            setTempDiscountVal(num);
                            setAdminPinInput('');
                            setAdminAuthError('');
                            setShowAdminDiscountAuthModal(true);
                            return;
                          }
                          setPaymentDiscountAmount(num);
                        }}
                        placeholder={canApplyDiscounts ? '0' : 'Locked — Owner PIN'}
                        className="w-full bg-slate-900 border border-slate-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg px-2.5 py-1.5 text-xs font-mono text-amber-300 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  )}
                  {txSettings.linkPaymentsToInvoices && (
                    <div>
                      <label className="text-[11px] text-sky-300 font-semibold block mb-1">
                        Link Payment to Invoice # (Optional)
                      </label>
                      <input
                        type="text"
                        value={linkedInvoiceRef}
                        onChange={(e) => setLinkedInvoiceRef(e.target.value)}
                        placeholder="e.g. INV-20261120-104"
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Payment Math Summary + Credit Customer Requirement Guard */}
              {(() => {
                const cashAndDigitalPaid = paymentEntries.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
                const appliedDeposit = Math.min(availableCustomerDeposit, Math.max(0, Number(applyDepositAmount) || 0), grandTotal);
                const totalPaid = cashAndDigitalPaid + appliedDeposit;
                const balanceDue = grandTotal - totalPaid;
                const isCreditOrPartial =
                  paymentEntries.some((p) => p.method === 'credit') || balanceDue > 0;
                const needsCreditCustomerInfo =
                  isCreditOrPartial && isAnonymousOrMissingPhoneCustomer(selectedCustomer);
                const selectedIsNamedWithoutPhone =
                  selectedCustomer &&
                  selectedCustomer.id !== 'cust-1' &&
                  selectedCustomer.id !== 'cust-walkin' &&
                  !/^walk[-\s]?in(\s+customer)?$/i.test((selectedCustomer.name || '').trim());

                return (
                  <div className="space-y-3">
                    <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-xs space-y-1.5">
                      {appliedDeposit > 0 && (
                        <div className="flex justify-between text-emerald-300">
                          <span>Applied from Deposit Wallet:</span>
                          <span className="font-mono font-bold">{formatMoney(appliedDeposit, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-slate-400">
                        <span>{t('pos.totalPaidNow')}:</span>
                        <span className="font-mono font-bold text-slate-200">{formatMoney(totalPaid, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      </div>
                      {balanceDue > 0 ? (
                        <div className="flex justify-between text-amber-400 font-bold bg-amber-950/40 p-2 rounded-lg border border-amber-800/60">
                          <span>{t('pos.remainingBalance')}:</span>
                          <span className="font-mono">{formatMoney(balanceDue, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                      ) : balanceDue < 0 ? (
                        <div className="flex justify-between text-emerald-400 font-bold bg-emerald-950/40 p-2 rounded-lg border border-emerald-800/60">
                          <span>{t('pos.changeToReturn')}:</span>
                          <span className="font-mono">{formatMoney(Math.abs(balanceDue), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                      ) : (
                        <div className="flex justify-between text-emerald-400 font-semibold">
                          <span>{t('pos.status')}:</span>
                          <span>{t('pos.fullyPaid')}</span>
                        </div>
                      )}
                    </div>

                    {needsCreditCustomerInfo && (
                      <div
                        ref={creditCustomerSectionRef}
                        className="bg-amber-950/50 border-2 border-amber-500/70 rounded-xl p-3.5 space-y-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                            <div>
                              <div className="font-extrabold text-amber-200 text-xs">
                                Credit Customer Name &amp; Phone Required
                              </div>
                              <p className="text-[11px] text-amber-100/85 leading-snug mt-0.5">
                                {selectedIsNamedWithoutPhone
                                  ? `"${selectedCustomer.name}" does not have a phone number saved. Add their phone number or pick another customer before recording Credit.`
                                  : 'Credit or partial-payment sales cannot be saved under Walk-in Customer. Pick an existing customer or enter Customer Name & Phone below.'}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setCreditCustError('');
                              setShowCustomerPickerModal(true);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Pick Existing
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] font-semibold text-amber-200 block mb-1">
                              Customer Name *
                            </label>
                            <input
                              type="text"
                              value={
                                selectedIsNamedWithoutPhone && !creditCustName
                                  ? selectedCustomer.name
                                  : creditCustName
                              }
                              onChange={(e) => {
                                setCreditCustName(e.target.value);
                                setCreditCustError('');
                              }}
                              placeholder="e.g. Jane Wanjiku"
                              className="w-full bg-slate-900 border border-slate-700 text-white placeholder-slate-500 px-3 py-2 rounded-lg text-xs focus:outline-none focus:border-amber-400"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-amber-200 block mb-1">
                              Phone Number *
                            </label>
                            <input
                              type="tel"
                              value={creditCustPhone}
                              onChange={(e) => {
                                setCreditCustPhone(e.target.value);
                                setCreditCustError('');
                              }}
                              placeholder="e.g. 0712 345 678"
                              className="w-full bg-slate-900 border border-slate-700 text-white placeholder-slate-500 px-3 py-2 rounded-lg text-xs font-mono focus:outline-none focus:border-amber-400"
                            />
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={creditCustLocation}
                            onChange={(e) => setCreditCustLocation(e.target.value)}
                            placeholder="Optional location / estate / note..."
                            className="flex-1 bg-slate-900 border border-slate-700 text-slate-200 placeholder-slate-500 px-3 py-1.5 rounded-lg text-xs focus:outline-none focus:border-amber-400"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const res = resolveInlineCreditCustomer();
                              if ('error' in res) {
                                setCreditCustError(res.error);
                                return;
                              }
                              setPosNotice({
                                type: 'success',
                                message: `Customer "${res.customer.name}" (${res.customer.phone}) saved & selected for Credit.`,
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs whitespace-nowrap cursor-pointer"
                          >
                            Save &amp; Select Customer
                          </button>
                        </div>

                        {creditCustError && (
                          <div className="text-[11px] font-bold text-rose-300 bg-rose-950/70 border border-rose-700/70 rounded-lg px-2.5 py-1.5">
                            {creditCustError}
                          </div>
                        )}
                      </div>
                    )}

                    {isCreditOrPartial && (() => {
                      const defaultDays = getDefaultCreditDueDays();
                      const activeDueYmd =
                        dueDateInput || addDaysYmd(defaultDays, saleDate || undefined);
                      const preset7 = addDaysYmd(7, saleDate || undefined);
                      const preset14 = addDaysYmd(14, saleDate || undefined);
                      const preset30 = addDaysYmd(30, saleDate || undefined);
                      const duePreviewStatus = getDueDateStatus(activeDueYmd, dueTimeInput, Math.max(1, balanceDue));
                      return (
                        <div className="bg-slate-950 border border-sky-500/40 rounded-xl p-3.5 space-y-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2">
                              <Clock className="w-4 h-4 text-sky-400 shrink-0" />
                              <div>
                                <div className="font-bold text-slate-100">
                                  Payment Due Date &amp; Time Limit
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  Default store policy: +{defaultDays} Days from sale date
                                </div>
                              </div>
                            </div>
                            {duePreviewStatus.hasDueDate && (
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                  duePreviewStatus.isOverdue
                                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                    : duePreviewStatus.isDueToday
                                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                    : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                }`}
                              >
                                {duePreviewStatus.formattedDate} ({duePreviewStatus.badgeText})
                              </span>
                            )}
                          </div>

                          {/* Quick Select Presets */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {[
                              { label: '+7 Days', days: 7, ymd: preset7 },
                              { label: '+14 Days', days: 14, ymd: preset14 },
                              { label: '+30 Days', days: 30, ymd: preset30 },
                            ].map((preset) => {
                              const isSelectedPreset = activeDueYmd === preset.ymd;
                              return (
                                <button
                                  key={preset.days}
                                  type="button"
                                  onClick={() => {
                                    setDueDateInput(preset.ymd);
                                    setPaymentTermsInput(`Net ${preset.days} Days`);
                                  }}
                                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                                    isSelectedPreset
                                      ? 'bg-sky-600 border-sky-400 text-white shadow-sm'
                                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                                  }`}
                                >
                                  {preset.label}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => {
                                if (!dueDateInput) {
                                  setDueDateInput(activeDueYmd);
                                }
                                dueDateInputRef.current?.focus();
                                if (typeof (dueDateInputRef.current as any)?.showPicker === 'function') {
                                  try {
                                    (dueDateInputRef.current as any).showPicker();
                                  } catch {}
                                }
                              }}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                                activeDueYmd !== preset7 &&
                                activeDueYmd !== preset14 &&
                                activeDueYmd !== preset30
                                  ? 'bg-amber-600/25 border-amber-400 text-amber-200'
                                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                              }`}
                            >
                              Custom Date/Time
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="text-[11px] text-slate-400 font-semibold block mb-1">
                                Payment Due Date
                              </label>
                              <input
                                ref={dueDateInputRef}
                                type="date"
                                value={activeDueYmd}
                                onChange={(e) => setDueDateInput(e.target.value)}
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] text-slate-400 font-semibold block mb-1">
                                Payment Time Limit (Optional)
                              </label>
                              <div className="flex items-center gap-1.5">
                                <input
                                  ref={dueTimeInputRef}
                                  type="time"
                                  value={dueTimeInput}
                                  onChange={(e) => setDueTimeInput(e.target.value)}
                                  className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                                />
                                {dueTimeInput && (
                                  <button
                                    type="button"
                                    onClick={() => setDueTimeInput('')}
                                    className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-semibold cursor-pointer"
                                    title="Clear optional time limit"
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
                  </div>
                );
              })()}

              {/* Custom Mobile-Optimized Date Selector */}
              {renderMobileDateSelector()}

              {/* Billing Name, Customer PO Details, Due Date/Terms, Transport & Additional Fields */}
              {(txSettings.enableBillingPartyName ||
                txSettings.enableCustomerPoDetails ||
                txSettings.dueDatesPaymentTerms.enabled ||
                txSettings.transportationDetails.enabled ||
                txSettings.additionalFields.enabled) && (
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-3 text-xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Invoice &amp; Dispatch Details
                  </div>

                  {txSettings.enableBillingPartyName && (
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">
                        Billing Name of Party / Business
                      </label>
                      <input
                        type="text"
                        value={billingPartyName}
                        onChange={(e) => setBillingPartyName(e.target.value)}
                        placeholder={`Optional billing name (defaults to ${selectedCustomer.name})`}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  )}

                  {txSettings.enableCustomerPoDetails && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">Customer PO Number</label>
                        <input
                          type="text"
                          value={customerPoNumber}
                          onChange={(e) => setCustomerPoNumber(e.target.value)}
                          placeholder="e.g. LPO-9942"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">Customer PO Date</label>
                        <input
                          type="date"
                          value={customerPoDate}
                          onChange={(e) => setCustomerPoDate(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                        />
                      </div>
                    </div>
                  )}

                  {txSettings.dueDatesPaymentTerms.enabled &&
                    !(
                      paymentEntries.some((p) => p.method === 'credit') ||
                      paymentEntries.reduce((sum, p) => sum + (Number(p.amount) || 0), 0) +
                        Math.min(availableCustomerDeposit, Math.max(0, Number(applyDepositAmount) || 0), grandTotal) <
                        grandTotal
                    ) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">Payment Terms</label>
                        <input
                          type="text"
                          value={paymentTermsInput}
                          onChange={(e) => setPaymentTermsInput(e.target.value)}
                          placeholder="Net 14 Days"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">Invoice Due Date</label>
                        <input
                          type="date"
                          value={dueDateInput}
                          onChange={(e) => setDueDateInput(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                        />
                      </div>
                    </div>
                  )}

                  {txSettings.transportationDetails.enabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">Transport Mode</label>
                        <input
                          type="text"
                          value={transportMode}
                          onChange={(e) => setTransportMode(e.target.value)}
                          placeholder="Boda Boda / Matatu"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">
                          {txSettings.transportationDetails.driverLabel}
                        </label>
                        <input
                          type="text"
                          value={transportDriverName}
                          onChange={(e) => setTransportDriverName(e.target.value)}
                          placeholder="Driver name"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">
                          {txSettings.transportationDetails.vehicleLabel}
                        </label>
                        <input
                          type="text"
                          value={transportVehicleRef}
                          onChange={(e) => setTransportVehicleRef(e.target.value)}
                          placeholder="KMFZ 123X"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                        />
                      </div>
                    </div>
                  )}

                  {txSettings.additionalFields.enabled &&
                    txSettings.additionalFields.fields
                      .filter((f) => f.enabled)
                      .map((f) => (
                        <div key={f.id}>
                          <label className="text-[11px] text-slate-400 block mb-1">{f.label}</label>
                          <input
                            type="text"
                            value={additionalFieldsValues[f.id] ?? f.defaultValue ?? ''}
                            onChange={(e) =>
                              setAdditionalFieldsValues((prev) => ({
                                ...prev,
                                [f.id]: e.target.value,
                              }))
                            }
                            placeholder={`Enter ${f.label}...`}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                          />
                        </div>
                      ))}
                </div>
              )}

              {/* Notes */}
              <div>
                <label className="text-xs text-slate-400 block mb-1">Order Notes / Remark</label>
                <input
                  type="text"
                  placeholder="Optional order notes (e.g. Forgotten sale recorded retroactively)..."
                  value={saleNotes}
                  onChange={(e) => setSaleNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 px-3 py-2 rounded-xl text-xs focus:outline-none"
                />
              </div>

              {/* Automated Transaction Summary SMS Option */}
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-200">
                  <input
                    type="checkbox"
                    checked={autoSmsSummary}
                    onChange={(e) => {
                      setAutoSmsSummary(e.target.checked);
                      setAutoSmsEnabled(e.target.checked);
                    }}
                    className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-0"
                  />
                  <span className="flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Auto-send SMS transaction summary upon completion</span>
                  </span>
                </label>
                <span className="text-[10px] font-mono text-indigo-300">
                  {selectedCustomer.phone && selectedCustomer.phone !== 'N/A'
                    ? selectedCustomer.phone
                    : 'Customer phone required'}
                </span>
              </div>

              {/* Optional Tax / Fiscal Invoice Toggle */}
              {shopFeatures.enableTax && (
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-200">
                      <input
                        type="checkbox"
                        checked={isEtimsRequested}
                        onChange={(e) => setIsEtimsRequested(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-0"
                      />
                      <span className="flex items-center gap-1.5">
                        <ReceiptText className="w-3.5 h-3.5 text-amber-400" />
                        <span>Include Tax Invoice Details (Optional)</span>
                      </span>
                    </label>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isEtimsRequested
                          ? 'bg-amber-950/80 text-amber-300 border border-amber-800'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {isEtimsRequested ? 'Tax Invoice Active' : 'Standard Receipt'}
                    </span>
                  </div>

                  {isEtimsRequested ? (
                    <div className="pt-2 border-t border-slate-800/80 flex items-center gap-2">
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">Buyer Tax PIN (Optional):</span>
                      <input
                        type="text"
                        placeholder="Optional buyer Tax PIN"
                        value={customerKraPin}
                        onChange={(e) => setCustomerKraPin(e.target.value.toUpperCase())}
                        className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-amber-300 font-mono font-bold focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-500 pl-6 leading-tight">
                      Standard customer receipt. Optional sales tax / levy rules can be configured anytime in Settings.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="sticky bottom-0 z-20 shrink-0 p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-4 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 space-y-2">
              {(checkoutSubmitBlockReason || mpesaModalBlockReason) && (
                <div className="text-[11px] text-amber-300 bg-amber-950/40 border border-amber-800/70 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 font-medium truncate">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="truncate">{checkoutSubmitBlockReason || mpesaModalBlockReason}</span>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={Boolean(mpesaModalBlockReason)}
                  title={mpesaModalBlockReason || undefined}
                  onClick={() => {
                    setMpesaPromptAmount(grandTotal);
                    setMpesaActiveRowIndex(0);
                    setIsDirectMpesaCheckout(false);
                    setShowMpesaPromptModal(true);
                  }}
                  className="bg-emerald-600/20 hover:bg-emerald-600/35 disabled:opacity-40 disabled:cursor-not-allowed border border-emerald-500/50 text-emerald-300 font-bold px-3.5 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>{t('pos.mpesaStkPush')}</span>
                </button>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    onClick={() => {
                      setBackdatePinUnlocked(false);
                      setShowCheckoutModal(false);
                    }}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold px-4 py-2.5 rounded-xl text-xs transition cursor-pointer"
                  >
                    {t('pos.cancel')}
                  </button>
                  <button
                    id="btn-confirm-finalize-sale"
                    disabled={Boolean(checkoutSubmitBlockReason)}
                    title={checkoutSubmitBlockReason || undefined}
                    onClick={() => handleFinalizeSale()}
                    className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-emerald-600 text-white font-bold px-5 py-2.5 rounded-xl text-xs transition shadow-lg shadow-emerald-600/20 flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle className="w-4 h-4" /> {t('pos.completeSaleAndPrint')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1B: FAST SEARCHABLE CUSTOMER PICKER (1,000+ CUSTOMERS) */}
      <SearchableCustomerPickerModal
        isOpen={showCustomerPickerModal}
        onClose={() => setShowCustomerPickerModal(false)}
        customers={customers}
        selectedCustomerId={selectedCustomer.id}
        onSelectCustomer={(cust) => {
          setSelectedCustomer(cust);
          setCreditCustError('');
        }}
        onAddCustomer={onAddCustomer}
        canAddCustomer={hasWorkerPermission(currentUser, 'canViewManageCustomers')}
        title="Select Customer (POS Checkout)"
      />

      {/* MODAL 2: ADD NEW CUSTOMER */}
      {showAddCustomerModal && (
        <div className="fixed inset-0 z-[125] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 pb-24 sm:pb-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md max-h-[92dvh] overflow-y-auto shadow-2xl p-5 space-y-4 text-slate-100 my-auto">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-bold text-sm text-slate-200">Add New Customer</h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddCustomerModal(false);
                  setNewCustName('');
                  setNewCustPhone('');
                  setNewCustEmail('');
                  setCustPhonebookNotice('');
                }}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Hidden file input for contact import */}
            <input
              ref={posCustVcfInputRef}
              type="file"
              accept=".vcf,.vcard,.csv,.txt,text/vcard,text/csv,text/plain"
              onChange={handlePOSVcfUpload}
              className="hidden"
            />

            {/* Quick Phonebook Contact Picker Banner */}
            <div className="p-2.5 bg-sky-950/40 border border-sky-900/60 rounded-xl flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-300">
                In your phone contacts?
              </span>
              <button
                type="button"
                onClick={handlePickPhoneContactForPOS}
                className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-sm active:scale-95 cursor-pointer"
                title="Auto-fill name, phone, and email from device contacts file or phone book"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>📱 Pick from Phone Book / File</span>
              </button>
            </div>

            {custPhonebookNotice && (
              <div className="text-[11px] font-semibold text-emerald-400 bg-emerald-950/60 border border-emerald-900 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{custPhonebookNotice}</span>
              </div>
            )}

            <form onSubmit={handleCreateCustomerSubmit} className="space-y-3 text-xs">
              {duplicatePosCustomerMatch && (
                <div className="bg-amber-950/75 border border-amber-500/60 rounded-xl p-3 space-y-2 text-xs">
                  <div className="flex items-start gap-2 text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-bold text-amber-200">
                        Existing customer found ({duplicatePosCustomerMatch.matchReason})
                      </p>
                      <p className="text-[11px] text-amber-100/90">
                        <span className="font-semibold text-white">{duplicatePosCustomerMatch.existingRecord.name}</span>
                        {' • '}Phone: <span className="font-mono">{duplicatePosCustomerMatch.existingRecord.phone}</span>
                        {' • '}Balance Due: <span className="font-mono">{formatMoney(duplicatePosCustomerMatch.existingRecord.currentBalanceDue)}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectExistingPosCustomer(duplicatePosCustomerMatch.existingRecord)}
                    className="w-full py-1.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs transition cursor-pointer"
                  >
                    Select Existing Customer
                  </button>
                </div>
              )}

              <div>
                <label className="block text-slate-400 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. John Doe"
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Phone Number (For SMS / WhatsApp)</label>
                <input
                  type="text"
                  placeholder="e.g. +1 555-0199 or +254 700..."
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Email Address</label>
                <input
                  type="email"
                  placeholder="e.g. john@example.com"
                  value={newCustEmail}
                  onChange={(e) => setNewCustEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddCustomerModal(false);
                    setNewCustName('');
                    setNewCustPhone('');
                    setNewCustEmail('');
                    setCustPhonebookNotice('');
                  }}
                  className="bg-slate-800 text-slate-300 px-4 py-2 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={Boolean(duplicatePosCustomerMatch)}
                  className="bg-sky-600 hover:bg-sky-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold px-4 py-2 rounded-xl"
                >
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: BARCODE SCANNER CAMERA MODAL */}
      {enableBarcode && showScanner && (
        <BarcodeScannerModal
          onScan={handleBarcodeScan}
          onClose={() => setShowScanner(false)}
          sampleBarcodes={products.map((p) => ({ name: `${p.name} (${formatMoney(p.sellingPrice)})`, barcode: p.barcode }))}
          products={products}
          onSwitchToAiScanner={() => setShowAiReceiptScanner(true)}
          title="Quick Scan — QR Code Scanner"
          subtitle="Scan any product QR code to add it directly to the current transaction"
        />
      )}

      {/* MODAL: AI MULTIMODAL RECEIPT SCANNER */}
      {showAiReceiptScanner && (
        <AiReceiptScannerModal
          products={products}
          categories={categories}
          onAddItemsToReceipt={handleAddMultipleToCart}
          onAddNewProduct={handleAddNewProductFromAiReceipt}
          onBatchAddNewProducts={handleBatchAddNewProductsFromAiReceipt}
          onClose={() => setShowAiReceiptScanner(false)}
        />
      )}

      {/* MODAL: QUICK ADD NEW ITEM DIRECTLY FROM SALE / POS CHECKOUT */}
      {showQuickAddItemModal && (
        <AddEditProductModal
          isOpen={showQuickAddItemModal}
          onClose={() => {
            setShowQuickAddItemModal(false);
            setQuickAddInitialName('');
          }}
          draftStorageKey={quickAddDraftKey}
          products={products}
          categories={categories}
          suppliers={suppliers}
          currentUser={currentUser}
          activeStoreId={activeStoreId}
          businessType={businessType}
          businessTypes={businessTypes}
          customBusinessLines={customBusinessLines}
          initialName={quickAddInitialName}
          initialCategory={selectedCategory !== 'All' ? selectedCategory : undefined}
          showAddToCartOption={true}
          defaultAddToCart={true}
          allowStockEntryForNewItem={true}
          onSaveProduct={handleQuickAddProductSaved}
          onSelectExistingProduct={(existingProduct) => {
            setShowQuickAddItemModal(false);
            setQuickAddInitialName('');
            if (existingProduct.stockQuantity > 0) {
              handleClearSearch();
              handleAddMultipleToCart([{ product: existingProduct, quantity: 1 }]);
              setPosNotice({
                type: 'success',
                message: `Selected existing item "${existingProduct.name}" and added 1 unit to receipt cart!`,
              });
            } else {
              setSearchTerm(existingProduct.name);
              setDebouncedSearchTerm(existingProduct.name);
              setPosNotice({
                type: 'warning',
                message: `Selected existing item "${existingProduct.name}" (Stock: 0 — out of stock). Restock to sell.`,
              });
            }
            setTimeout(() => setPosNotice(null), 4000);
          }}
          onAddSupplier={onAddSupplier}
          onOpenCategoryManager={onOpenCategoryManager}
        />
      )}

      {/* MODAL 4: COMPLETED SALE RECEIPT PREVIEW */}
      {completedTx && (
        <ReceiptModal
          transaction={completedTx}
          storeName={resolvedStoreName}
          activeStoreId={activeStoreId}
          storeKraPin={storeKraPin}
          shopFeatures={shopFeatures}
          customers={customers}
          onOpenCustomerProfile={(custId, custName) => {
            setCompletedTx(null);
            executeNewSale();
            onOpenCustomerProfile?.(custId, custName);
          }}
          onClose={() => {
            setCompletedTx(null);
            executeNewSale();
          }}
        />
      )}

      {/* MODAL: CONFIRM START NEW SALE WHEN CART NOT EMPTY */}
      {showNewSaleConfirmModal && (
        <div className="fixed inset-0 z-[125] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 pb-24 sm:pb-4 overflow-y-auto">
          <div className="relative bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4 my-auto">
            <button
              type="button"
              onClick={() => setShowNewSaleConfirmModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
              aria-label="Close new sale dialog"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3 pr-8">
              <div className="p-3 bg-emerald-950 border border-emerald-800 text-emerald-400 rounded-xl shrink-0">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-100 text-base">Start New Sale?</h3>
                <p className="text-xs text-slate-400">Confirm clearing the current receipt</p>
              </div>
            </div>

            <p className="text-xs text-slate-300">
              You currently have <strong className="text-white">{cart.reduce((s, i) => s + i.quantity, 0)} item(s)</strong> in the cart with a subtotal of{' '}
              <strong className="text-emerald-400 font-mono">
                {formatMoney(subtotal, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
              .
            </p>
            <p className="text-[11px] text-slate-400">
              Starting a new sale will discard this cart and reset customer selection and discounts for the next transaction.
            </p>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowNewSaleConfirmModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-800 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold transition"
              >
                Keep Current Cart
              </button>
              <button
                type="button"
                id="btn-confirm-start-new-sale"
                onClick={executeNewSale}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-emerald-600/25 transition active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>Clear & Start New Sale</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: ADMIN DISCOUNT AUTHORIZATION PIN MODAL */}
      {showAdminDiscountAuthModal && (
        <div className="fixed inset-0 z-[125] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 pb-24 sm:pb-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-sm max-h-[92dvh] overflow-y-auto shadow-2xl text-slate-100 my-auto">
            <div className="p-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-400">
                <ShieldCheck className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm text-slate-100">Admin Discount Authorization</h3>
              </div>
              <button
                onClick={() => setShowAdminDiscountAuthModal(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleVerifyAdminPinForDiscount} className="p-5 space-y-4">
              <div className="bg-amber-950/30 border border-amber-900/50 p-3 rounded-xl text-xs text-amber-300 space-y-1">
                <p className="font-bold flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" /> Security Policy Enforcement:
                </p>
                <p className="text-[11px] text-slate-300">
                  {pendingDiscountOverride
                    ? 'Discounts above 10% require Supervisor PIN authorization from a role with Unlimited Discount permission.'
                    : 'Only authorized supervisors can override discount restrictions on sales. Please enter an authorized PIN.'}
                </p>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Select Store Administrator</label>
                <select
                  value={selectedAdminId}
                  onChange={(e) => setSelectedAdminId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none"
                >
                  {adminUsers.length === 0 ? (
                    <option value="usr-1">John Doe (Admin)</option>
                  ) : (
                    adminUsers.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.role})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Enter Admin 4-Digit Security PIN *</label>
                <input
                  type="password"
                  maxLength={6}
                  required
                  value={adminPinInput}
                  onChange={(e) => setAdminPinInput(e.target.value)}
                  placeholder="••••"
                  className="w-full bg-slate-950 border border-slate-800 text-center tracking-widest text-lg font-mono font-bold rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                />
                <p className="text-[10px] text-slate-500 mt-1 text-center">Manager or Admin authorization required</p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs text-slate-300 font-semibold">
                    Discount Type:
                  </label>
                  <div className="flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setSupervisorDiscountMode('fixed')}
                      className={`px-2 py-0.5 rounded font-bold transition flex items-center gap-1 ${
                        supervisorDiscountMode === 'fixed' ? 'bg-amber-500 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Banknote className="w-3 h-3" />
                      <span>Manual {symbol}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSupervisorDiscountMode('percentage')}
                      className={`px-2 py-0.5 rounded font-bold transition flex items-center gap-1 ${
                        supervisorDiscountMode === 'percentage' ? 'bg-amber-500 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Percent className="w-3 h-3" />
                      <span>Percentage %</span>
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-mono font-bold">
                    {supervisorDiscountMode === 'fixed' ? symbol : '%'}
                  </span>
                  <input
                    type="number"
                    min="1"
                    max={supervisorDiscountMode === 'percentage' ? 100 : itemsSubtotal}
                    value={tempDiscountVal === 0 ? '' : (tempDiscountVal || '')}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setTempDiscountVal(e.target.value === '' ? ('' as any) : Math.max(0, parseFloat(e.target.value) || 0))}
                    placeholder={supervisorDiscountMode === 'fixed' ? 'e.g. 200' : 'e.g. 10'}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-12 pr-3 py-2 text-xs font-mono font-bold text-amber-300 focus:outline-none focus:border-amber-400"
                  />
                </div>

                {/* Preset Chips */}
                <div className="flex items-center gap-1.5 flex-wrap mt-2">
                  <span className="text-[10px] text-slate-500 font-medium">Quick Presets:</span>
                  {supervisorDiscountMode === 'fixed' ? (
                    [50, 100, 200, 500, 1000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setTempDiscountVal(amt)}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono transition border ${
                          tempDiscountVal === amt
                            ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                            : 'bg-slate-950 hover:bg-amber-950 border-slate-800 hover:border-amber-700 text-slate-300 hover:text-amber-300'
                        }`}
                      >
                        -{formatMoney(amt)}
                      </button>
                    ))
                  ) : (
                    [5, 10, 15, 20, 25].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setTempDiscountVal(pct)}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono transition border ${
                          tempDiscountVal === pct
                            ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                            : 'bg-slate-950 hover:bg-amber-950 border-slate-800 hover:border-amber-700 text-slate-300 hover:text-amber-300'
                        }`}
                      >
                        {pct}% off
                      </button>
                    ))
                  )}
                </div>

                {/* Live Preview Box */}
                <div className="bg-slate-950/80 p-2.5 rounded-xl border border-slate-800 mt-3 space-y-1 text-[11px] font-mono">
                  <div className="flex justify-between text-slate-400">
                    <span>Items Subtotal:</span>
                    <span>{formatMoney(itemsSubtotal, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between text-amber-400 font-bold">
                    <span>
                      Authorized Discount {supervisorDiscountMode === 'fixed' ? `(Manual ${symbol})` : `(${tempDiscountVal}%)`}:
                    </span>
                    <span>
                      -{formatMoney(
                        supervisorDiscountMode === 'percentage'
                          ? Math.round((tempDiscountVal / 100) * itemsSubtotal)
                          : tempDiscountVal,
                        { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between text-white font-extrabold border-t border-slate-800 pt-1">
                    <span>Payable Total:</span>
                    <span className="text-sky-400">
                      {formatMoney(
                        Math.max(
                          0,
                          itemsSubtotal -
                            (supervisorDiscountMode === 'percentage'
                              ? Math.round((tempDiscountVal / 100) * itemsSubtotal)
                              : tempDiscountVal)
                        ),
                        { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {adminAuthError && (
                <div className="bg-rose-950/60 border border-rose-800 text-rose-300 text-xs p-2.5 rounded-xl font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{adminAuthError}</span>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdminDiscountAuthModal(false)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-2.5 rounded-xl text-xs transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-amber-600 hover:bg-amber-500 text-white font-bold py-2.5 rounded-xl text-xs transition shadow-lg shadow-amber-600/30 flex items-center justify-center gap-1"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Authorize Discount</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: M-PESA EXPRESS STK PUSH PROMPT MODAL */}
      <MpesaPromptModal
        isOpen={showMpesaPromptModal}
        onClose={() => setShowMpesaPromptModal(false)}
        amount={mpesaPromptAmount || grandTotal}
        initialPhone={
          selectedCustomer.phone && selectedCustomer.phone !== 'N/A' ? selectedCustomer.phone : ''
        }
        customerName={selectedCustomer.name}
        accountReference={`POS-${cart.length > 0 ? (cart[0].product.sku || 'ITEM').slice(0, 8) : 'SALE'}`}
        storeId={activeStoreId}
        onPaymentSuccess={handleMpesaPromptSuccess}
        onAutoFinalizeSale={isDirectMpesaCheckout ? handleMpesaDirectFinalize : undefined}
      />

      {/* MODAL 6: AUTOMATED TRANSACTION SUMMARY SMS DELIVERY LOGS */}
      <SmsDeliveryLogsModal
        isOpen={showSmsLogsModal}
        onClose={() => setShowSmsLogsModal(false)}
      />

      {/* MODAL 7: KRA TURNOVER TAX (TOT) & E-TIMS COMPLIANCE CENTER */}
      {showKraTotModal && (
        <div className="fixed inset-0 z-[125] bg-slate-950/85 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-6 overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl w-full max-w-5xl shadow-2xl p-4 sm:p-6 pb-32 sm:pb-6 space-y-4 h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] overflow-y-auto text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 font-bold flex items-center justify-center text-xs">
                  TAX
                </span>
                <h3 className="font-extrabold text-base text-white">
                  Sales Tax &amp; Levy Summary Center
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowKraTotModal(false)}
                className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <KraTotComplianceCenter
              transactions={transactions || []}
              customerReturns={customerReturns}
              storeName={resolvedStoreName}
              storeKraPin={storeKraPin}
              activeStoreId={activeStoreId}
              onClose={() => setShowKraTotModal(false)}
            />
          </div>
        </div>
      )}

      {/* SALES REP MODAL */}
      {showRepModal && (
        <div className="fixed inset-0 z-[125] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 pb-24 sm:pb-4 overflow-y-auto animate-fadeIn">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-sm max-h-[90dvh] overflow-y-auto p-5 shadow-2xl space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="font-extrabold text-sm text-slate-100 flex items-center gap-2">
                <User className="w-4 h-4 text-sky-400" /> Select Attributing Sales Rep
              </h4>
              <button
                type="button"
                onClick={() => setShowRepModal(false)}
                className="p-1 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {allUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setSelectedSalesRepId(u.id);
                    setShowRepModal(false);
                  }}
                  className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition ${
                    selectedSalesRepId === u.id
                      ? 'bg-sky-950/60 border-sky-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div>
                    <div className="font-bold text-xs">{u.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{u.role}</div>
                  </div>
                  {selectedSalesRepId === u.id && (
                    <span className="text-xs bg-sky-600 text-white font-bold px-2 py-0.5 rounded-full">Active</span>
                  )}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowRepModal(false)}
              className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold py-2.5 rounded-xl text-xs transition"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* BELOW BUYING PRICE PROTECTION PIN OVERRIDE MODAL */}
      {showBelowCostOverrideModal && (
        <div className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-rose-500/40 rounded-2xl w-full max-w-sm p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-extrabold text-sm text-white">Below Buying Price Protected</h4>
                  <p className="text-[11px] text-slate-400">
                    {belowCostCartItems.length} item(s) priced below buying cost
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBelowCostOverrideModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1.5 max-h-36 overflow-y-auto text-xs">
              {belowCostCartItems.map((it) => {
                const netPrice = it.unitPrice - (it.discount || 0);
                return (
                  <div key={it.product.id} className="flex items-center justify-between gap-2">
                    <span className="text-slate-200 font-semibold truncate">{it.product.name}</span>
                    <span className="font-mono text-[11px] text-rose-300 shrink-0">
                      {formatMoney(netPrice)} &lt; Cost {formatMoney(it.product.costPrice || 0)}
                    </span>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleanPin = belowCostPinInput.trim();
                const cleanMasterPin = String(masterPin || '').trim();
                const isMasterMatch = Boolean(cleanMasterPin && cleanPin === cleanMasterPin);
                const matchedApprover = allUsers.find(
                  (u) =>
                    (isShopOwnerRole(u) || u.role === 'Manager' || canApplyDiscountsPermission(u)) &&
                    String(u.pin || '').trim() === cleanPin &&
                    cleanPin.length > 0
                );
                if (!isMasterMatch && !matchedApprover) {
                  setBelowCostPinError('Invalid Owner or Manager Security PIN.');
                  return;
                }
                const authLabel = matchedApprover
                  ? `${matchedApprover.name} (${matchedApprover.role})`
                  : 'Owner PIN';
                setBelowCostOverrideAuthorizedBy(authLabel);
                setShowBelowCostOverrideModal(false);
                setBelowCostPinInput('');
                setBelowCostPinError('');
                handleFinalizeSale(pendingBelowCostPayments, true);
              }}
              className="space-y-3"
            >
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Enter Admin / Manager PIN to Authorize Sale
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  value={belowCostPinInput}
                  onChange={(e) => {
                    setBelowCostPinInput(e.target.value);
                    setBelowCostPinError('');
                  }}
                  placeholder="Enter 4-digit PIN"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-rose-500"
                />
                {belowCostPinError && (
                  <p className="text-[11px] text-rose-400 font-semibold mt-1">{belowCostPinError}</p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBelowCostOverrideModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                >
                  Adjust Prices
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  Authorize Sale
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* OWNER PIN MODAL: UNLOCK / RESET SALE DATE / BACKDATE MODE */}
      {showBackdatePinModal && (
        <div className="fixed inset-0 z-[143] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/50 rounded-2xl w-full max-w-sm p-5 shadow-2xl space-y-4 text-slate-100">
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-white">Owner PIN Required</h4>
                  <p className="text-[11px] text-slate-400">Unlock Sale Date / Backdate Mode for this sale only</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowBackdatePinModal(false);
                  setBackdatePinInput('');
                  setBackdatePinError('');
                }}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleanPin = backdatePinInput.trim();
                const cleanMasterPin = String(masterPin || '').trim();
                const isMasterPinMatch = Boolean(cleanMasterPin && cleanPin === cleanMasterPin);
                const matchedOwnerUser = allUsers.find(
                  (u) => isShopOwnerRole(u) && String(u.pin || '').trim() === cleanPin && cleanPin.length > 0
                );
                if (!isMasterPinMatch && !matchedOwnerUser) {
                  setBackdatePinError('Invalid Owner PIN. Only the store owner can unlock or change backdate mode.');
                  return;
                }
                const todayLocalDate = getLocalDateString();
                // Temporary checkout-only unlock — clears stale PIN/date locks without dropping currentUser or elevating role
                setBackdatePinUnlocked(true);
                setSaleDate(todayLocalDate);
                setShowBackdatePinModal(false);
                setBackdatePinInput('');
                setBackdatePinError('');
                setAdminAuthError('');
                setBelowCostPinError('');
                setCreditCustError('');
                setPendingDiscountOverride(null);
                setPendingBelowCostPayments(undefined);
                setPendingZeroPricePayments(undefined);
                setShowAdminDiscountAuthModal(false);
                setPosNotice({
                  type: 'success',
                  message: `Sale date unlocked and reset to Today (${todayLocalDate}) for this sale.`,
                });
              }}
              className="space-y-3"
            >
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Enter Owner Security PIN *
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  required
                  value={backdatePinInput}
                  onChange={(e) => {
                    setBackdatePinInput(e.target.value);
                    setBackdatePinError('');
                  }}
                  placeholder="••••"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-center tracking-widest text-lg font-mono font-bold text-white focus:outline-none focus:border-amber-400"
                />
                {backdatePinError && (
                  <p className="text-[11px] text-rose-400 font-semibold mt-1">{backdatePinError}</p>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowBackdatePinModal(false);
                    setBackdatePinInput('');
                    setBackdatePinError('');
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Unlock Date</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* KSH 0 SELLING PRICE CONFIRMATION WARNING MODAL */}
      {showZeroPriceWarningModal && (
        <div className="fixed inset-0 z-[142] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/60 rounded-2xl w-full max-w-md p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-sm text-white">Item Price is {symbol} 0</h4>
                  <p className="text-[11px] text-amber-200/85">
                    Item price is {symbol} 0 — confirm free/warranty item or enter selling price
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowZeroPriceWarningModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                aria-label="Close zero price warning"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2.5 max-h-56 overflow-y-auto text-xs">
              {zeroPriceCartItems.map((it) => {
                const lineKey = getCartLineKey(it);
                const draftVal = zeroPriceDraftInputs[lineKey] ?? String(Number(it.unitPrice) || 0);
                return (
                  <div
                    key={lineKey}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800/70 last:border-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{it.product.name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        Qty: {it.quantity} • Current Price: {formatMoney(Math.max(0, (Number(it.unitPrice) || 0) - (Number(it.discount) || 0)))}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] text-slate-400 font-mono">{symbol}</span>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={draftVal}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          setZeroPriceDraftInputs((prev) => ({
                            ...prev,
                            [lineKey]: e.target.value,
                          }))
                        }
                        placeholder="Enter price"
                        className="w-24 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono font-bold text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const updatesByLineKey = new Map<string, number>();
                  let addedAmount = 0;
                  zeroPriceCartItems.forEach((it) => {
                    const lineKey = getCartLineKey(it);
                    const parsed = Math.max(0, parseFloat(zeroPriceDraftInputs[lineKey] ?? '') || 0);
                    if (parsed > 0) {
                      updatesByLineKey.set(lineKey, parsed);
                      const oldNet = Math.max(0, (Number(it.unitPrice) || 0) - (Number(it.discount) || 0));
                      addedAmount += Math.max(0, parsed - oldNet) * it.quantity;
                    }
                  });
                  const updatedAnyPrice = updatesByLineKey.size > 0;
                  if (updatedAnyPrice) {
                    setCart((prev) =>
                      prev.map((item) => {
                        const lineKey = getCartLineKey(item);
                        const nextPrice = updatesByLineKey.get(lineKey);
                        if (nextPrice === undefined) return item;
                        const safeDiscount =
                          item.discount >= nextPrice ? 0 : item.discount;
                        return {
                          ...item,
                          lineId: makeCartLineId(item.product.id, nextPrice),
                          unitPrice: nextPrice,
                          discount: safeDiscount,
                          total: (nextPrice - safeDiscount) * item.quantity,
                        };
                      })
                    );
                  }
                  if (updatedAnyPrice && paymentEntries.length === 1 && paymentEntries[0].method !== 'credit' && paymentEntries[0].method !== 'wallet') {
                    const nextProjectedTotal = Math.max(0, grandTotal + addedAmount);
                    setPaymentEntries([{ ...paymentEntries[0], amount: nextProjectedTotal }]);
                  }
                  setShowZeroPriceWarningModal(false);
                  if (!updatedAnyPrice) {
                    setShowCheckoutModal(false);
                    setMobileTab('cart');
                    setPosNotice({
                      type: 'info',
                      message: 'Enter a selling price for your KSh 0 cart item before completing checkout.',
                    });
                  }
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
              >
                Enter / Apply Selling Price
              </button>
              <button
                type="button"
                onClick={() => {
                  const savedPayments = pendingZeroPricePayments;
                  setShowZeroPriceWarningModal(false);
                  setPendingZeroPricePayments(undefined);
                  handleFinalizeSale(savedPayments, false, true);
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                Confirm Free / Warranty Item
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INLINE QUICK ONE-TIME SALE PRICE / GRAND TOTAL OVERRIDE MODAL */}
      {priceOverrideModal && (() => {
        const parsedVal = parseFloat(priceOverrideModal.inputValue);
        const isValid = Number.isFinite(parsedVal) && parsedVal >= 0;
        const diff = isValid ? Number((parsedVal - priceOverrideModal.originalPrice).toFixed(2)) : 0;
        const isSplitMode = Boolean(priceOverrideModal.isSplit);
        const targetProduct = priceOverrideModal.mode === 'item' ? priceOverrideModal.product : undefined;
        const totalProductStock = targetProduct ? Math.max(0, Number(targetProduct.stockQuantity) || 0) : 1;
        const otherLinesQty = targetProduct
          ? getTotalQtyForProduct(
              cart,
              targetProduct.id,
              isSplitMode ? undefined : priceOverrideModal.lineKey
            )
          : 0;
        const remainingForSplit = targetProduct
          ? Math.max(0, totalProductStock - getTotalQtyForProduct(cart, targetProduct.id))
          : 0;
        const maxStock = targetProduct
          ? Math.max(1, totalProductStock - otherLinesQty)
          : 1;
        const safeQty = Math.max(1, Math.min(maxStock, Math.floor(priceOverrideModal.quantity || 1)));
        const lineSubtotal = isValid ? Number((parsedVal * safeQty).toFixed(2)) : 0;

        const submitOverride = () => {
          if (!isValid) return;
          if (
            !canLowerPriceBelowSelling &&
            priceOverrideModal.originalPrice > 0 &&
            parsedVal < priceOverrideModal.originalPrice - 0.01
          ) {
            setPriceOverrideModal(null);
            setPosNotice({
              type: 'info',
              message:
                priceOverrideModal.mode === 'grand_total'
                  ? `Lowering total below ${formatMoney(priceOverrideModal.originalPrice)} requires Owner PIN.`
                  : `Lowering price below ${formatMoney(priceOverrideModal.originalPrice)} requires Owner PIN.`,
            });
            setPendingDiscountOverride(null);
            setTempDiscountVal(0);
            setAdminPinInput('');
            setAdminAuthError('');
            setShowAdminDiscountAuthModal(true);
            return;
          }
          if (priceOverrideModal.mode === 'grand_total') {
            handleApplyGrandTotalOverride(parsedVal);
          } else if (priceOverrideModal.product) {
            handleApplyOneTimeItemPrice(priceOverrideModal.product, parsedVal, safeQty, {
              lineKey: isSplitMode ? undefined : priceOverrideModal.lineKey,
              forceSplit: isSplitMode,
            });
          }
          setPriceOverrideModal(null);
        };

        return (
          <div
            className="fixed inset-0 z-[200] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setPriceOverrideModal(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-xs shadow-2xl p-4 space-y-3 text-slate-100"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-white truncate">
                    {priceOverrideModal.mode === 'grand_total'
                      ? 'Adjust Grand Total'
                      : isSplitMode
                      ? `Add Split Price (${symbol})`
                      : `Unit Sale Price (${symbol})`}
                  </h4>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    {priceOverrideModal.mode === 'grand_total'
                      ? `${cart.length} item${cart.length === 1 ? '' : 's'} in this sale`
                      : priceOverrideModal.product?.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPriceOverrideModal(null)}
                  className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
                  aria-label="Close price adjustment"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {priceOverrideModal.mode === 'item' && priceOverrideModal.product && (
                <div className="flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2">
                  <div>
                    <div className="text-[11px] font-bold text-slate-200">Quantity</div>
                    {canViewStockQty && (
                      <div className="text-[10px] text-slate-400 font-mono">
                        {otherLinesQty > 0
                          ? `${Math.max(0, totalProductStock - otherLinesQty)} ${priceOverrideModal.product.unit} left (${totalProductStock} total)`
                          : `${priceOverrideModal.product.stockQuantity} ${priceOverrideModal.product.unit} available`}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safeQty <= 1}
                      onClick={() =>
                        setPriceOverrideModal((prev) =>
                          prev ? { ...prev, quantity: Math.max(1, safeQty - 1) } : null
                        )
                      }
                      className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white flex items-center justify-center cursor-pointer"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-7 text-center font-mono font-extrabold text-sm text-white tabular-nums">
                      {safeQty}
                    </span>
                    <button
                      type="button"
                      disabled={safeQty >= maxStock}
                      onClick={() =>
                        setPriceOverrideModal((prev) =>
                          prev ? { ...prev, quantity: Math.min(maxStock, safeQty + 1) } : null
                        )
                      }
                      className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white flex items-center justify-center cursor-pointer"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">
                    {priceOverrideModal.mode === 'grand_total' ? 'Current Total:' : 'Catalog Price:'}{' '}
                    <strong className="font-mono text-slate-200">
                      {formatMoney(priceOverrideModal.originalPrice)}
                    </strong>
                  </span>
                  {isValid && Math.abs(diff) > 0.01 && (
                    <span
                      className={`font-mono font-bold ${
                        diff > 0 ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {diff > 0 ? '+' : ''}
                      {formatMoney(diff)}
                    </span>
                  )}
                </div>

                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    {symbol}
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    autoFocus
                    aria-label={priceOverrideModal.mode === 'grand_total' ? 'Grand Total' : `Unit Sale Price (${symbol})`}
                    value={priceOverrideModal.inputValue}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setPriceOverrideModal((prev) =>
                        prev ? { ...prev, inputValue: e.target.value } : null
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        submitOverride();
                      } else if (e.key === 'Escape') {
                        setPriceOverrideModal(null);
                      }
                    }}
                    placeholder={String(priceOverrideModal.originalPrice)}
                    className="w-full bg-slate-950 border border-sky-500/70 rounded-xl pl-10 pr-3 py-2.5 text-base font-mono font-extrabold text-white focus:outline-none focus:border-sky-400"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="text-sky-300/90 font-medium">
                    {isSplitMode
                      ? 'Adds a separate receipt line — existing line untouched.'
                      : 'This sale only — catalog unchanged.'}
                  </span>
                  {priceOverrideModal.mode === 'item' && isValid && (
                    <span className="font-mono font-bold text-emerald-400 shrink-0">
                      Total: {formatMoney(lineSubtotal)}
                    </span>
                  )}
                </div>
              </div>

              {priceOverrideModal.mode === 'item' &&
                priceOverrideModal.product &&
                priceOverrideModal.isInCart &&
                !isSplitMode && (
                  <button
                    type="button"
                    disabled={remainingForSplit <= 0}
                    onClick={() =>
                      setPriceOverrideModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              isSplit: true,
                              lineKey: undefined,
                              inputValue: '',
                              quantity: Math.min(1, Math.max(1, remainingForSplit)),
                            }
                          : null
                      )
                    }
                    className="w-full py-1.5 px-3 rounded-xl bg-slate-950 hover:bg-sky-950/60 disabled:opacity-40 border border-dashed border-sky-500/60 text-sky-300 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
                    title={
                      remainingForSplit > 0
                        ? `Add another batch of ${priceOverrideModal.product.name} at a different unit price`
                        : 'Reduce the existing line quantity first to free up stock for another price'
                    }
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {remainingForSplit > 0
                        ? `Split / Add at another price (${remainingForSplit} left)`
                        : 'Split / Add at another price (0 stock left)'}
                    </span>
                  </button>
                )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPriceOverrideModal(null)}
                  className="flex-1 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!isValid || (isSplitMode && remainingForSplit <= 0)}
                  onClick={submitOverride}
                  className="flex-1 py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer"
                >
                  {priceOverrideModal.mode === 'grand_total'
                    ? 'Apply Total'
                    : isSplitMode
                    ? 'Add Split Line'
                    : priceOverrideModal.isInCart && priceOverrideModal.lineKey
                    ? 'Update Line'
                    : priceOverrideModal.isInCart
                    ? 'Update / Add Line'
                    : 'Add to Cart'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
