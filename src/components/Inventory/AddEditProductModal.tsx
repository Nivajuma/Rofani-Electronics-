import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Plus,
  AlertTriangle,
  AlertCircle,
  Sparkles,
  X,
  Layers,
  Download,
  Camera,
  Upload,
  Loader2,
  Image as ImageIcon,
  Building2,
  RefreshCw,
  Video,
  VideoOff,
  Percent,
  ZoomIn,
  Check,
  Smartphone,
  ShieldAlert,
  QrCode,
  Calendar,
  Trash2,
  ShoppingCart,
} from 'lucide-react';
import { Product, Supplier, User, BusinessTypeId } from '../../types';
import { DEFAULT_BUSINESS_TYPE, getCombinedBusinessTypeExperience } from '../../utils/businessTypes';
import { generateAutoBarcode, printBarcodeLabels, printBatchBarcodes } from '../../utils/barcode';
import {
  hasWorkerPermission,
  canViewGrossProfit,
  canEditCostPrices,
  isShopOwnerRole,
  canViewBuyingPricesPermission,
} from '../../utils/permissions';
import { ImageGeneratorModal } from './ImageGeneratorModal';
import {
  optimizeImageFile,
  optimizeProductPhotoForCloud,
  compressVideoFrameForCloud,
  compressImageDataUrlForCloud,
  captureResizedVideoFrame,
} from '../../utils/imageOptimizer';
import {
  formatFriendlyAiError,
  isRateLimitTextOrStatus,
  parseAiHttpResponse,
  RATE_LIMIT_SCANNER_MESSAGE,
} from '../../utils/aiErrorHandling';
import { useItemSettings } from '../../utils/itemSettings';
import { useShopFeatures } from '../../utils/shopFeatures';
import { findConflictingProductWithImage } from '../../utils/productImages';
import { safeGetJSON, safeSetJSON, safeRemove } from '../../utils/safeStorage';
import { useI18n } from '../../utils/i18n';
import { useCurrency } from '../../utils/currency';
import { useExportShareLock } from '../../utils/useExportShareLock';
import { DownProgressLabel } from '../Common/ExportShareBar';
import {
  findDuplicateProduct,
  findDuplicateSupplier,
  normalizeCodeForMatch,
  normalizeMatchText,
} from '../../utils/deduplicate';
import {
  CostUpdateMode,
  ReceiptCatalogMatch,
  RestockOptions,
  computeUpdatedBuyingPrice,
  loadCachedProductsFromIDB,
  matchReceiptLineToProduct,
} from '../../utils/receiptMatcher';

interface AddEditProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  categories: any[];
  suppliers: Supplier[];
  currentUser: User;
  activeStoreId?: string;
  businessType?: BusinessTypeId;
  businessTypes?: BusinessTypeId[];
  customBusinessLines?: string[];
  initialProduct?: Partial<Product> | null;
  initialName?: string;
  initialCostPrice?: number;
  initialBarcode?: string;
  initialCategory?: string;
  initialSubcategory?: string;
  defaultSupplierId?: string;
  showAddToCartOption?: boolean;
  defaultAddToCart?: boolean;
  allowStockEntryForNewItem?: boolean;
  onSaveProduct: (product: Product, options?: { addToCart: boolean }) => void;
  onAddSupplier?: (supplier: Supplier) => void;
  onAddRestock?: (
    productId: string,
    quantityAdded: number,
    unitCost: number,
    supplierName: string,
    batchNo: string,
    notes: string,
    options?: RestockOptions
  ) => void;
  onOpenCategoryManager?: () => void;
  onSelectExistingProduct?: (existingProduct: Product) => void;
  closeOnSelectExisting?: boolean;
  draftStorageKey?: string;
}

interface QuickAddProductModalDraft {
  editingProduct: Partial<Product>;
  isCustomCategoryInput: boolean;
  customCategoryName: string;
  isCustomSubcategoryInput: boolean;
  customSubcategoryName: string;
  isCustomSupplierInput: boolean;
  customSupplierName: string;
  addToCartAfterSave: boolean;
  updatedAt: number;
}

export const AddEditProductModal: React.FC<AddEditProductModalProps> = ({
  isOpen,
  onClose,
  products,
  categories,
  suppliers,
  currentUser,
  activeStoreId,
  businessType = DEFAULT_BUSINESS_TYPE,
  businessTypes,
  customBusinessLines = [],
  initialProduct = null,
  initialName = '',
  initialCostPrice,
  initialBarcode,
  initialCategory,
  initialSubcategory,
  defaultSupplierId,
  showAddToCartOption = false,
  defaultAddToCart = false,
  allowStockEntryForNewItem = false,
  onSaveProduct,
  onAddSupplier,
  onAddRestock,
  onOpenCategoryManager,
  onSelectExistingProduct,
  closeOnSelectExisting = true,
  draftStorageKey,
}) => {
  const { dir, t } = useI18n();
  const { formatMoney, symbol } = useCurrency();
  const { isBusy: isExportBusy, isActionActive, runLockedAction } = useExportShareLock();
  const combinedBusinessExp = getCombinedBusinessTypeExperience(
    businessTypes,
    customBusinessLines,
    businessType
  );
  const [itemSettings] = useItemSettings(activeStoreId);
  const [shopFeatures] = useShopFeatures(activeStoreId);

  const showImageUI = shopFeatures.enableProductImages;
  const showBarcodeUI = shopFeatures.enableBarcodeScanner;
  const showExpiryUI = shopFeatures.enableExpiryManagement;
  const showWholesaleUI = shopFeatures.enableWholesalePricing;
  const showTaxUI = shopFeatures.enableTax;
  const autoZeroMargin = itemSettings.autoSetSellingPriceZeroMargin;
  const autoMarkupEnabled = !autoZeroMargin && shopFeatures.enableAutoMarkupPercent;
  const configuredDefaultMargin = autoZeroMargin
    ? 0
    : autoMarkupEnabled
    ? Math.max(0, Number(shopFeatures.autoMarkupPercent) || 0)
    : 30;
  const canSellBelowCost = shopFeatures.allowSellBelowBuyingPrice;

  const consolidatedCategories = React.useMemo(() => {
    const categoryMap = new Map<string, Set<string>>();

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

  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [addToCartAfterSave, setAddToCartAfterSave] = useState<boolean>(defaultAddToCart);
  const [productFormError, setProductFormError] = useState<string | null>(null);
  const [categoryDupNotice, setCategoryDupNotice] = useState<string | null>(null);
  const [subcategoryDupNotice, setSubcategoryDupNotice] = useState<string | null>(null);
  const [supplierDupNotice, setSupplierDupNotice] = useState<string | null>(null);
  const formScrollRef = useRef<HTMLDivElement>(null);

  const [isCustomCategoryInput, setIsCustomCategoryInput] = useState(false);
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [isCustomSubcategoryInput, setIsCustomSubcategoryInput] = useState(false);
  const [customSubcategoryName, setCustomSubcategoryName] = useState('');
  const [isCustomSupplierInput, setIsCustomSupplierInput] = useState(false);
  const [customSupplierName, setCustomSupplierName] = useState('');

  // Image / AI Scan / Camera States
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const photoCameraInputRef = useRef<HTMLInputElement>(null);
  const modalAiCameraInputRef = useRef<HTMLInputElement>(null);
  const modalAiGalleryInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isAiIdentifying, setIsAiIdentifying] = useState(false);
  const [aiIdentifyResult, setAiIdentifyResult] = useState<string | null>(null);
  const [aiIdentifyError, setAiIdentifyError] = useState<string | null>(null);
  const [aiCooldownSeconds, setAiCooldownSeconds] = useState<number>(0);
  const aiScanInFlightRef = useRef<boolean>(false);
  const aiScanAbortControllerRef = useRef<AbortController | null>(null);
  const aiScanCancelledRef = useRef<boolean>(false);
  const aiScanRunIdRef = useRef<number>(0);
  const isModalMountedRef = useRef<boolean>(true);
  const lastAiScanTapRef = useRef<number>(0);
  const lastFailedScanRef = useRef<{
    visionImageDataUrl: string;
    thumbnailDataUrl: string;
    sourceFileName?: string;
  } | null>(null);

  const abortActiveAiScan = (reason: 'user' | 'close' | 'unmount' = 'user') => {
    aiScanCancelledRef.current = true;
    aiScanRunIdRef.current += 1;
    const ctrl = aiScanAbortControllerRef.current;
    aiScanAbortControllerRef.current = null;
    if (ctrl) {
      try {
        ctrl.abort();
      } catch {}
    }
    aiScanInFlightRef.current = false;
    if (isModalMountedRef.current && reason !== 'unmount') {
      setIsAiIdentifying(false);
    }
  };

  const [aiToastDismissed, setAiToastDismissed] = useState(false);
  const [aiRestockQty, setAiRestockQty] = useState('');
  const [aiRestockUnitCost, setAiRestockUnitCost] = useState('');
  const [aiRestockCostMode, setAiRestockCostMode] = useState<CostUpdateMode>('weighted');
  const [aiRestockSupplierRef, setAiRestockSupplierRef] = useState('');
  const [aiRestockReceiptRef, setAiRestockReceiptRef] = useState('');
  const [aiLineActionMode, setAiLineActionMode] = useState<'restock' | 'new'>('new');

  const canSeeBuyingPrices =
    isShopOwnerRole(currentUser) || canViewBuyingPricesPermission(currentUser);

  const [aiModalReview, setAiModalReview] = useState<{
    name: string;
    category: string;
    subcategory: string;
    barcode: string;
    sku: string;
    unit: string;
    costPrice: string;
    sellingPrice: string;
    qty: string;
    applyQty: boolean;
    notes: string;
    attachThumbnail: boolean;
    thumbnailDataUrl: string;
    clarityWarning?: string;
    existingMatchName?: string;
    lineItems: Array<{
      name: string;
      qty: number;
      unitCost: number;
      skuHint: string;
      barcode?: string;
      unit?: string;
      category?: string;
      suggestedPriceKSh?: number;
      match?: ReceiptCatalogMatch | null;
      restocked?: boolean;
    }>;
    selectedLineIndex: number;
  } | null>(null);

  // Detect mobile/touch PWA devices where desktop getUserMedia webcams are unavailable or unnecessary
  const [canShowWebcamButton, setCanShowWebcamButton] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    const hasMedia = Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');
    if (!hasMedia) return false;
    const ua = navigator.userAgent || '';
    const isMobileUa = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile|BlackBerry/i.test(ua);
    const isCoarsePointer =
      typeof window.matchMedia === 'function' &&
      (window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(hover: none)').matches);
    const isTouchStandalone =
      (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any)?.standalone === true) &&
      (navigator.maxTouchPoints || 0) > 0;
    return !isMobileUa && !isCoarsePointer && !isTouchStandalone;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    const evaluateWebcamSupport = () => {
      const hasMedia = Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');
      if (!hasMedia) {
        setCanShowWebcamButton(false);
        return;
      }
      const ua = navigator.userAgent || '';
      const isMobileUa = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile|BlackBerry/i.test(ua);
      const isCoarsePointer =
        typeof window.matchMedia === 'function' &&
        (window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(hover: none)').matches);
      const isTouchStandalone =
        (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any)?.standalone === true) &&
        (navigator.maxTouchPoints || 0) > 0;
      setCanShowWebcamButton(!isMobileUa && !isCoarsePointer && !isTouchStandalone);
    };
    evaluateWebcamSupport();
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;
    if (mq?.addEventListener) {
      mq.addEventListener('change', evaluateWebcamSupport);
      return () => mq.removeEventListener('change', evaluateWebcamSupport);
    }
    return undefined;
  }, []);

  const [isDragOverPhoto, setIsDragOverPhoto] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
  const [showImageStudioModal, setShowImageStudioModal] = useState(false);

  // Live Camera Modal
  const [showLiveCameraModal, setShowLiveCameraModal] = useState(false);
  const [liveCameraMode, setLiveCameraMode] = useState<'photo' | 'ai'>('photo');
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraStreamError, setCameraStreamError] = useState<string | null>(null);

  // On-the-fly New Supplier Modal
  const [showAddSupplierModal, setShowAddSupplierModal] = useState(false);
  const [newSupName, setNewSupName] = useState('');
  const [newSupContact, setNewSupContact] = useState('');
  const [newSupPhone, setNewSupPhone] = useState('');
  const [newSupEmail, setNewSupEmail] = useState('');
  const [newSupAddress, setNewSupAddress] = useState('');

  useEffect(() => {
    if (aiCooldownSeconds <= 0) return;
    const timer = window.setTimeout(() => {
      setAiCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [aiCooldownSeconds]);

  const latestQuickAddDraftRef = useRef<QuickAddProductModalDraft | null>(null);
  const skipDraftSyncOnOpenRef = useRef<boolean>(false);

  const handleExplicitClose = () => {
    abortActiveAiScan('close');
    if (draftStorageKey) {
      safeRemove(draftStorageKey);
    }
    latestQuickAddDraftRef.current = null;
    onClose();
  };

  // Initialize form product whenever modal opens (restoring unsaved quick-add draft if present)
  useEffect(() => {
    if (!isOpen) return;

    setShowAddSupplierModal(false);
    setShowLiveCameraModal(false);
    setLiveCameraMode('photo');
    setShowImageStudioModal(false);
    setPhotoNotice(null);
    setPhotoError(null);
    setAiModalReview(null);
    setAiIdentifyError(null);
    setAiIdentifyResult(null);
    setProductFormError(null);
    setCategoryDupNotice(null);
    setSubcategoryDupNotice(null);
    setSupplierDupNotice(null);

    const savedDraft =
      draftStorageKey && !initialProduct
        ? safeGetJSON<QuickAddProductModalDraft | null>(
            draftStorageKey,
            null,
            (v) => Boolean(v && typeof v === 'object' && v.editingProduct && typeof v.editingProduct === 'object')
          )
        : null;

    if (savedDraft) {
      skipDraftSyncOnOpenRef.current = true;
      setIsCustomCategoryInput(Boolean(savedDraft.isCustomCategoryInput));
      setCustomCategoryName(savedDraft.customCategoryName || '');
      setIsCustomSubcategoryInput(Boolean(savedDraft.isCustomSubcategoryInput));
      setCustomSubcategoryName(savedDraft.customSubcategoryName || '');
      setIsCustomSupplierInput(Boolean(savedDraft.isCustomSupplierInput));
      setCustomSupplierName(savedDraft.customSupplierName || '');
      setAddToCartAfterSave(
        typeof savedDraft.addToCartAfterSave === 'boolean' ? savedDraft.addToCartAfterSave : defaultAddToCart
      );
      setEditingProduct(savedDraft.editingProduct);
      return;
    }

    setIsCustomCategoryInput(false);
    setCustomCategoryName('');
    setIsCustomSubcategoryInput(false);
    setCustomSubcategoryName('');
    setIsCustomSupplierInput(false);
    setCustomSupplierName('');
    setAddToCartAfterSave(defaultAddToCart);

    if (initialProduct) {
      setEditingProduct({
        ...initialProduct,
        name: initialProduct.name ?? initialName ?? '',
        costPrice:
          initialProduct.costPrice === 0 || (initialProduct.costPrice as any) === '0'
            ? ('' as any)
            : initialProduct.costPrice,
        sellingPrice:
          initialProduct.sellingPrice === 0 || (initialProduct.sellingPrice as any) === '0'
            ? ('' as any)
            : initialProduct.sellingPrice,
        wholesalePrice:
          initialProduct.wholesalePrice === 0 || (initialProduct.wholesalePrice as any) === '0'
            ? ('' as any)
            : initialProduct.wholesalePrice,
        profitMargin:
          initialProduct.profitMargin !== undefined
            ? initialProduct.profitMargin
            : initialProduct.costPrice && initialProduct.costPrice > 0 && initialProduct.sellingPrice
            ? Math.round(((initialProduct.sellingPrice - initialProduct.costPrice) / initialProduct.costPrice) * 100)
            : configuredDefaultMargin,
        stockQuantity:
          initialProduct.stockQuantity === 0 || (initialProduct.stockQuantity as any) === '0'
            ? ('' as any)
            : initialProduct.stockQuantity,
        minStockAlert:
          initialProduct.minStockAlert === 0 || (initialProduct.minStockAlert as any) === '0'
            ? ('' as any)
            : initialProduct.minStockAlert,
      });
    } else {
      const autoCode = initialBarcode?.trim() || generateAutoBarcode();
      const defaultCat = initialCategory || consolidatedCategories[0]?.name || 'General';
      const defaultSub =
        initialSubcategory ||
        consolidatedCategories.find((c) => c.name === defaultCat)?.subcategories[0] ||
        'General';
      const activeSup = suppliers.find((s) => s.id === defaultSupplierId) || suppliers[0];
      const prefillCost =
        typeof initialCostPrice === 'number' && Number.isFinite(initialCostPrice) && initialCostPrice > 0
          ? initialCostPrice
          : 0;
      const prefillSelling =
        prefillCost > 0 && autoZeroMargin
          ? prefillCost
          : prefillCost > 0 && autoMarkupEnabled
          ? Math.round(prefillCost * (1 + configuredDefaultMargin / 100))
          : ('' as any);

      setEditingProduct({
        id: `prod-${Date.now()}`,
        name: initialName.trim(),
        sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
        barcode: autoCode,
        category: defaultCat,
        subcategory: defaultSub,
        sizeCapacity: '',
        description: '',
        costPrice: prefillCost > 0 ? prefillCost : ('' as any),
        sellingPrice: prefillSelling,
        wholesalePrice: '' as any,
        profitMargin: configuredDefaultMargin,
        stockQuantity: '' as any,
        minStockAlert: '' as any,
        unit: combinedBusinessExp.defaultUnit || 'pcs',
        supplierId: activeSup?.id || '',
        supplierName: activeSup?.name || 'Direct Wholesale',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
  }, [isOpen, initialProduct, initialName, initialCostPrice, initialBarcode, initialCategory, initialSubcategory, defaultSupplierId, defaultAddToCart, draftStorageKey]);

  // Auto-save unsaved quick-add form draft per store across refreshes & view switches
  useEffect(() => {
    if (!isOpen || !draftStorageKey || initialProduct || !editingProduct) return;
    if (skipDraftSyncOnOpenRef.current) {
      skipDraftSyncOnOpenRef.current = false;
    }
    const payload: QuickAddProductModalDraft = {
      editingProduct,
      isCustomCategoryInput,
      customCategoryName,
      isCustomSubcategoryInput,
      customSubcategoryName,
      isCustomSupplierInput,
      customSupplierName,
      addToCartAfterSave,
      updatedAt: Date.now(),
    };
    latestQuickAddDraftRef.current = payload;
    safeSetJSON(draftStorageKey, payload);
  }, [
    isOpen,
    draftStorageKey,
    initialProduct,
    editingProduct,
    isCustomCategoryInput,
    customCategoryName,
    isCustomSubcategoryInput,
    customSubcategoryName,
    isCustomSupplierInput,
    customSupplierName,
    addToCartAfterSave,
  ]);

  // Flush quick-add draft on sleep/pagehide/beforeunload
  useEffect(() => {
    if (!isOpen || !draftStorageKey || initialProduct) return;
    const flushQuickAddDraft = () => {
      if (latestQuickAddDraftRef.current) {
        try {
          safeSetJSON(draftStorageKey, {
            ...latestQuickAddDraftRef.current,
            updatedAt: Date.now(),
          });
        } catch {}
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flushQuickAddDraft();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', flushQuickAddDraft);
    window.addEventListener('beforeunload', flushQuickAddDraft);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', flushQuickAddDraft);
      window.removeEventListener('beforeunload', flushQuickAddDraft);
    };
  }, [isOpen, draftStorageKey, initialProduct]);

  // Stop live camera stream on unmount or close
  const stopLiveCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (_) {}
      });
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setShowLiveCameraModal(false);
    setCameraStreamError(null);
  };

  useEffect(() => {
    isModalMountedRef.current = true;
    return () => {
      isModalMountedRef.current = false;
      abortActiveAiScan('unmount');
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      abortActiveAiScan('close');
      stopLiveCamera();
    }
  }, [isOpen]);

  useEffect(() => {
    if (showLiveCameraModal && videoRef.current && mediaStreamRef.current) {
      if (videoRef.current.srcObject !== mediaStreamRef.current) {
        videoRef.current.srcObject = mediaStreamRef.current;
        videoRef.current.play().catch(() => {});
      }
    }
  }, [showLiveCameraModal]);

  const startLiveCamera = async (
    facing: 'environment' | 'user' = 'environment',
    mode: 'photo' | 'ai' = 'photo'
  ) => {
    setCameraStreamError(null);
    setLiveCameraMode(mode);
    if (mode === 'photo') {
      setPhotoError(null);
      setPhotoNotice(null);
    }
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
      let friendlyMessage =
        'Unable to access live camera stream. Please allow Camera in your browser site settings or use Phone Gallery / Browse below.';
      const errorName = err?.name || '';
      const errorMessage = String(err?.message || '');

      if (
        errorName === 'NotAllowedError' ||
        errorName === 'PermissionDeniedError' ||
        errorMessage.toLowerCase().includes('denied') ||
        errorMessage.toLowerCase().includes('permission')
      ) {
        friendlyMessage =
          'Camera permission was denied or blocked in your browser. Open your browser Site Settings (tap the lock/tune icon beside the URL), set Camera to "Allow", then tap Retry Camera — or use Phone Gallery / Browse below.';
      } else if (
        errorName === 'NotFoundError' ||
        errorName === 'DevicesNotFoundError' ||
        errorMessage.toLowerCase().includes('not found')
      ) {
        friendlyMessage =
          'No camera hardware was detected on this device. You can attach a photo right away using Phone Gallery or Browse.';
      } else if (errorName === 'NotReadableError' || errorName === 'TrackStartError') {
        friendlyMessage =
          'Camera is currently in use by another app or browser tab. Close other camera apps and tap Retry Camera, or use Phone Gallery / Browse.';
      } else if (errorMessage === 'DEVICE_UNSUPPORTED' || errorName === 'TypeError') {
        friendlyMessage =
          'Live browser camera stream is not supported on this connection or browser. Use Phone Gallery / Browse or Device Camera below to attach a photo.';
      } else if (errorName === 'SecurityError') {
        friendlyMessage =
          'Camera access is blocked by browser or embedded frame permissions. Allow Camera in browser Site Settings or use Phone Gallery / Browse below.';
      } else if (err?.message) {
        friendlyMessage = `Camera error: ${err.message}. Allow Camera in browser site settings or use Phone Gallery / Browse below.`;
      }

      setCameraStreamError(friendlyMessage);
    }
  };

  const toggleCameraFacing = () => {
    const nextFacing = cameraFacingMode === 'environment' ? 'user' : 'environment';
    setCameraFacingMode(nextFacing);
    startLiveCamera(nextFacing, liveCameraMode);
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

  const sanitizeDetectedCode = (raw: unknown): string => {
    const cleaned = String(raw ?? '')
      .replace(/[^0-9A-Za-z\-_]/g, '')
      .trim();
    if (!cleaned) return '';
    if (
      /^(n\/?a|none|null|undefined|unknown|auto|auto[-_]?gen|auto[-_]?sku|placeholder|sample|tbd|not[-_]?visible|no[-_]?barcode|no[-_]?sku|sku|barcode|0+|-+|_+)$/i.test(
        cleaned
      )
    ) {
      return '';
    }
    return cleaned;
  };

  const runModalAiScanFromDataUrl = async (
    visionImageDataUrl: string,
    thumbnailDataUrl: string,
    sourceFileName?: string
  ) => {
    const now = Date.now();
    if (!visionImageDataUrl) return;
    if (aiScanInFlightRef.current) {
      setAiToastDismissed(false);
      setAiIdentifyError('Scan already in progress. Please wait or tap Cancel Scan.');
      return;
    }
    if (aiCooldownSeconds > 0) {
      setAiToastDismissed(false);
      setAiIdentifyError(`Please wait ${aiCooldownSeconds}s before scanning again.`);
      return;
    }
    if (now - lastAiScanTapRef.current < 800) return;

    lastAiScanTapRef.current = now;
    const runId = ++aiScanRunIdRef.current;
    aiScanCancelledRef.current = false;
    setAiIdentifyError(null);
    setAiToastDismissed(false);
    setAiIdentifyResult(null);
    // Clear any prior review card immediately so stale items never persist during a new receipt scan
    setAiModalReview(null);
    lastFailedScanRef.current = {
      visionImageDataUrl,
      thumbnailDataUrl,
      sourceFileName,
    };

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setAiIdentifyError(
        'You appear to be offline. Receipt AI scanning requires an internet connection—reconnect and tap Retry, or enter details manually.'
      );
      return;
    }

    aiScanInFlightRef.current = true;
    setIsAiIdentifying(true);

    const controller = new AbortController();
    aiScanAbortControllerRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 45000);

    try {
      const storeCategories = Array.from(
        new Set([
          ...(consolidatedCategories || []).map((c) => c.name),
          ...(products || []).map((p) => p.category).filter(Boolean),
        ])
      );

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

      if (!isModalMountedRef.current || aiScanCancelledRef.current || aiScanRunIdRef.current !== runId) {
        return;
      }

      const parsed = await parseAiHttpResponse<any>(
        response,
        'Could not scan receipt/photo with AI. Ensure clear lighting or fill in the item fields manually.',
        RATE_LIMIT_SCANNER_MESSAGE
      );
      if (!isModalMountedRef.current || aiScanCancelledRef.current || aiScanRunIdRef.current !== runId) {
        return;
      }
      if (!parsed.ok || !parsed.data) {
        if (parsed.isRateLimited) {
          setAiCooldownSeconds(5);
        }
        setAiIdentifyError(parsed.errorMessage);
        setAiToastDismissed(false);
        return;
      }

      const data = parsed.data;
      lastFailedScanRef.current = null;

      // Merge tenant-scoped IndexedDB cached products with in-memory products (0 Firestore reads)
      const idbProducts = await loadCachedProductsFromIDB(activeStoreId);
      if (!isModalMountedRef.current || aiScanCancelledRef.current || aiScanRunIdRef.current !== runId) {
        return;
      }
      const catalogPoolMap = new Map<string, Product>();
      for (const p of Array.isArray(products) ? products : []) {
        if (p?.id) catalogPoolMap.set(p.id, p);
      }
      for (const p of idbProducts) {
        if (p?.id && !catalogPoolMap.has(p.id)) catalogPoolMap.set(p.id, p);
      }
      const localCatalogPool = Array.from(catalogPoolMap.values());

      const rawLineItems = Array.isArray(data.lineItems) ? data.lineItems : [];
      const fallbackTopName = String(data.suggestedName || data.name || '').trim();
      const normalizedSourceItems =
        rawLineItems.length > 0
          ? rawLineItems
          : fallbackTopName
          ? [
              {
                name: fallbackTopName,
                qty: 1,
                unitCost: Number(data.suggestedCostKSh) || 0,
                skuHint: data.suggestedSku || '',
                barcode: data.suggestedBarcode || '',
                unit: data.suggestedUnit || data.unit || 'pcs',
                category: data.suggestedCategory || data.category || '',
                suggestedPriceKSh: Number(data.suggestedPriceKSh) || 0,
              },
            ]
          : [];

      const lineItems = normalizedSourceItems
        .map((item: any) => {
          const itemName = String(item?.name || '').trim();
          if (!itemName) return null;
          const qtyRaw = Number(item?.qty);
          const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.round(qtyRaw * 100) / 100 : 1;
          const unitCostRaw = Number(item?.unitCost);
          const unitCost =
            Number.isFinite(unitCostRaw) && unitCostRaw > 0 ? Math.round(unitCostRaw * 100) / 100 : 0;
          const spRaw = Number(item?.suggestedPriceKSh);
          const suggestedPriceKSh =
            Number.isFinite(spRaw) && spRaw > 0 ? Math.round(spRaw * 100) / 100 : 0;
          const skuHint = sanitizeDetectedCode(item?.skuHint);
          const barcode = sanitizeDetectedCode(item?.barcode);
          const match = matchReceiptLineToProduct(
            { name: itemName, skuHint, barcode },
            localCatalogPool
          );
          return {
            name: itemName,
            qty,
            unitCost,
            skuHint,
            barcode,
            unit: item?.unit ? normalizeAiUnit(item.unit) : undefined,
            category: item?.category ? String(item.category).trim() : undefined,
            suggestedPriceKSh,
            match,
            restocked: false,
          };
        })
        .filter(Boolean) as Array<{
        name: string;
        qty: number;
        unitCost: number;
        skuHint: string;
        barcode?: string;
        unit?: string;
        category?: string;
        suggestedPriceKSh?: number;
        match?: ReceiptCatalogMatch | null;
        restocked?: boolean;
      }>;

      const firstItem = lineItems[0];

      const matchedCatRaw = String(firstItem?.category || data.suggestedCategory || data.category || '').trim();
      const matchedCat =
        storeCategories.find((c) => c.toLowerCase() === matchedCatRaw.toLowerCase()) ||
        matchedCatRaw ||
        editingProduct?.category ||
        storeCategories[0] ||
        'Electronics';

      const matchedProductObj =
        firstItem?.match?.product ||
        (data.matchedProductId ? localCatalogPool.find((p) => p.id === data.matchedProductId) : undefined);

      // Ensure first line item carries explicit backend match if local similarity missed it
      if (firstItem && !firstItem.match && matchedProductObj) {
        firstItem.match = {
          product: matchedProductObj,
          matchReason: 'Name & Brand Match',
          score: 0.9,
        };
      }

      const parsedPrice = Number(
        firstItem?.suggestedPriceKSh && firstItem.suggestedPriceKSh > 0
          ? firstItem.suggestedPriceKSh
          : data.suggestedPriceKSh
      );
      const parsedCost = Number(
        firstItem?.unitCost && firstItem.unitCost > 0 ? firstItem.unitCost : data.suggestedCostKSh
      );
      const isNewItem = !editingProduct?.id || editingProduct.id.startsWith('new-');
      const defaultSupplierObj =
        suppliers.find((s) => s.id === (editingProduct?.supplierId || defaultSupplierId)) || null;
      const defaultReceiptRef = `RCPT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(
        100 + Math.random() * 900
      )}`;

      setAiRestockSupplierRef(
        matchedProductObj?.supplierName || defaultSupplierObj?.name || 'Supplier Receipt'
      );
      setAiRestockReceiptRef(defaultReceiptRef);

      if (firstItem?.match) {
        const curCost = Number(firstItem.match.product.costPrice ?? firstItem.match.product.buyingPrice ?? 0) || 0;
        const rcptCost = firstItem.unitCost > 0 ? firstItem.unitCost : 0;
        setAiLineActionMode('restock');
        setAiRestockQty(String(firstItem.qty > 0 ? firstItem.qty : 1));
        setAiRestockUnitCost(rcptCost > 0 ? String(Math.round(rcptCost)) : curCost > 0 ? String(Math.round(curCost)) : '');
        setAiRestockCostMode(curCost > 0 && rcptCost > 0 ? 'weighted' : rcptCost > 0 ? 'replace' : 'keep');
      } else {
        setAiLineActionMode('new');
        setAiRestockQty(firstItem && firstItem.qty > 0 ? String(firstItem.qty) : '1');
        setAiRestockUnitCost(Number.isFinite(parsedCost) && parsedCost > 0 ? String(Math.round(parsedCost)) : '');
        setAiRestockCostMode('weighted');
      }

      setAiModalReview({
        name: String(firstItem?.name || data.suggestedName || data.name || '').trim(),
        category: matchedCat,
        subcategory: String(data.subcategory || '').trim() || editingProduct?.subcategory || 'General',
        barcode: sanitizeDetectedCode(firstItem?.barcode || data.suggestedBarcode),
        sku: sanitizeDetectedCode(firstItem?.skuHint || data.suggestedSku),
        unit: normalizeAiUnit(firstItem?.unit || data.suggestedUnit || data.unit || editingProduct?.unit),
        costPrice: Number.isFinite(parsedCost) && parsedCost > 0 ? String(Math.round(parsedCost)) : '',
        sellingPrice: Number.isFinite(parsedPrice) && parsedPrice > 0 ? String(Math.round(parsedPrice)) : '',
        qty: firstItem && firstItem.qty > 0 ? String(firstItem.qty) : '',
        applyQty: Boolean(firstItem && firstItem.qty > 0 && isNewItem),
        notes: String(data.suggestedNotes || data.description || '').trim(),
        attachThumbnail: Boolean(thumbnailDataUrl && thumbnailDataUrl.length < 350000),
        thumbnailDataUrl: thumbnailDataUrl || '',
        clarityWarning: data.isUnclearImage
          ? String(data.clarityMessage || '').trim() ||
            'Photo looks blurry or obscured. Review or edit the fields below before applying, or retake a clearer photo.'
          : undefined,
        existingMatchName: matchedProductObj?.name,
        lineItems,
        selectedLineIndex: 0,
      });
    } catch (err: any) {
      // User cancelled, closed camera/modal, or unmounted — stop cleanly with no error or retry prompt.
      if (
        !isModalMountedRef.current ||
        aiScanCancelledRef.current ||
        aiScanRunIdRef.current !== runId ||
        (err?.name === 'AbortError' && !timedOut)
      ) {
        return;
      }
      const msg = String(err?.message || '');
      const hitRateLimit = isRateLimitTextOrStatus(undefined, msg);
      if (hitRateLimit) {
        setAiCooldownSeconds(5);
      }
      const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      setAiToastDismissed(false);
      setAiIdentifyError(
        isOfflineNow
          ? 'Connection lost while scanning receipt. Reconnect and tap Retry, or enter details manually.'
          : hitRateLimit
          ? RATE_LIMIT_SCANNER_MESSAGE
          : err?.name === 'AbortError' && timedOut
          ? 'AI receipt scan timed out. Tap Retry or enter item details manually.'
          : formatFriendlyAiError(
              err,
              'Unable to scan photo right now. Check your connection or enter item details manually.',
              undefined,
              RATE_LIMIT_SCANNER_MESSAGE
            )
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (aiScanAbortControllerRef.current === controller) {
        aiScanAbortControllerRef.current = null;
        aiScanInFlightRef.current = false;
        if (isModalMountedRef.current) {
          setIsAiIdentifying(false);
        }
      }
    }
  };

  const handleRetryFailedAiScan = () => {
    if (aiScanInFlightRef.current || isAiIdentifying) {
      setAiToastDismissed(false);
      setAiIdentifyError('Scan already in progress. Please wait or tap Cancel Scan.');
      return;
    }
    if (aiCooldownSeconds > 0) return;
    const last = lastFailedScanRef.current;
    if (!last) return;
    runModalAiScanFromDataUrl(last.visionImageDataUrl, last.thumbnailDataUrl, last.sourceFileName);
  };

  const readFileAsDataUrlFallback = (file: File): Promise<string> =>
    new Promise((resolve) => {
      try {
        const reader = new FileReader();
        reader.onload = () => {
          const res = typeof reader.result === 'string' ? reader.result : '';
          resolve(res);
        };
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      } catch {
        resolve('');
      }
    });

  // Pure local photo processing for Product Photo (Live Camera, Phone Gallery, Browse, Drop, Paste)
  // Never invokes AI analysis or requires internet connectivity.
  const processImageFile = async (file: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/') && !file.name.match(/\.(jpg|jpeg|png|webp|gif|heic|heif|bmp|svg|avif)$/i)) {
      setPhotoError('Please select a valid image file (JPG, PNG, WEBP, GIF, HEIC).');
      setPhotoNotice(null);
      return;
    }

    setIsUploadingPhoto(true);
    setPhotoError(null);
    setPhotoNotice(null);

    try {
      let localDataUrl = await optimizeProductPhotoForCloud(file);
      if ((!localDataUrl || localDataUrl.length < 50) && file.size <= 900 * 1024) {
        const rawFallback = await readFileAsDataUrlFallback(file);
        localDataUrl = await compressImageDataUrlForCloud(rawFallback);
      }

      if (!localDataUrl || localDataUrl.length < 50) {
        throw new Error('Image could not be processed');
      }

      setEditingProduct((prev) => (prev ? { ...prev, imageUrl: localDataUrl } : prev));
      setIsUploadingPhoto(false);
      setPhotoNotice('Photo attached — syncs across devices when you tap Save Item.');
    } catch {
      setIsUploadingPhoto(false);
      setPhotoError('Could not read this image file. Please choose a JPG, PNG, or WEBP photo.');
    }
  };

  const handlePhotoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processImageFile(file);
    }
    e.target.value = '';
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
    setAiToastDismissed(false);
    setAiIdentifyResult(null);

    try {
      // Compress receipt/product photos client-side to max 1600px JPEG for crisp OCR and fast Gemini uploads
      let [visionDataUrl, thumbnailDataUrl] = await Promise.all([
        optimizeImageFile(file, 1600, 0.82),
        optimizeImageFile(file, 300, 0.7),
      ]);

      // Secondary safeguard for ultra-dense thermal receipts exceeding ~3.5MB base64
      if (visionDataUrl && visionDataUrl.length > 3500000) {
        visionDataUrl = await optimizeImageFile(file, 1400, 0.72);
      }

      if (!visionDataUrl || visionDataUrl.length < 50) {
        throw new Error('Could not read the selected photo.');
      }

      await runModalAiScanFromDataUrl(visionDataUrl, thumbnailDataUrl || '', file.name);
    } catch (err) {
      setIsAiIdentifying(false);
      setAiToastDismissed(false);
      setAiIdentifyError('Could not process this image file. Please try taking a clearer photo or tap Retry.');
    }
  };

  useEffect(() => {
    if (!isOpen) return;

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
  }, [isOpen]);

  const captureLiveCameraSnap = () => {
    if (!videoRef.current) return;
    const activeMode = liveCameraMode;
    const visionSnap =
      activeMode === 'ai'
        ? captureResizedVideoFrame(videoRef.current, 1600, 0.82)
        : '';
    const thumbSnap = compressVideoFrameForCloud(videoRef.current);
    const dataUrl = activeMode === 'ai' ? visionSnap || thumbSnap : thumbSnap;
    if (!dataUrl) {
      setCameraStreamError('Camera is still focusing/loading. Please wait a second and tap capture again.');
      return;
    }

    stopLiveCamera();
    if (dataUrl.length > 100) {
      if (activeMode === 'ai') {
        void runModalAiScanFromDataUrl(dataUrl, thumbSnap, `Camera_Product_${Date.now()}`);
      } else {
        setEditingProduct((prev) => (prev ? { ...prev, imageUrl: dataUrl } : prev));
        setPhotoError(null);
        setPhotoNotice('Live camera photo attached — syncs across devices when you tap Save Item.');
      }
    }
  };

  const handleClearPhotoAndMemory = () => {
    abortActiveAiScan('user');
    if (galleryInputRef.current) galleryInputRef.current.value = '';
    if (photoCameraInputRef.current) photoCameraInputRef.current.value = '';
    setEditingProduct((prev) => (prev ? { ...prev, imageUrl: '' } : null));
    setPhotoNotice(null);
    setPhotoError(null);
    setAiIdentifyResult(null);
    setAiIdentifyError(null);
    setIsAiIdentifying(false);
    setIsUploadingPhoto(false);
  };

  const handleSelectAiLineItem = (idx: number) => {
    const selectedItem = aiModalReview?.lineItems[idx];
    if (selectedItem?.match) {
      const curCost =
        Number(selectedItem.match.product.costPrice ?? selectedItem.match.product.buyingPrice ?? 0) || 0;
      const rcptCost = selectedItem.unitCost > 0 ? selectedItem.unitCost : 0;
      setAiLineActionMode('restock');
      setAiRestockQty(String(selectedItem.qty > 0 ? selectedItem.qty : 1));
      setAiRestockUnitCost(
        rcptCost > 0 ? String(Math.round(rcptCost)) : curCost > 0 ? String(Math.round(curCost)) : ''
      );
      setAiRestockCostMode(curCost > 0 && rcptCost > 0 ? 'weighted' : rcptCost > 0 ? 'replace' : 'keep');
      if (selectedItem.match.product.supplierName) {
        setAiRestockSupplierRef(selectedItem.match.product.supplierName);
      }
    } else {
      setAiLineActionMode('new');
    }

    setAiModalReview((prev) => {
      if (!prev || !prev.lineItems[idx]) return prev;
      const item = prev.lineItems[idx];
      const matchedCat = item.category
        ? consolidatedCategories.find((c) => c.name.toLowerCase() === item.category!.toLowerCase())?.name ||
          item.category
        : prev.category;
      return {
        ...prev,
        selectedLineIndex: idx,
        existingMatchName: item.match?.product?.name,
        name: item.name || '',
        category: matchedCat,
        unit: item.unit ? normalizeAiUnit(item.unit) : prev.unit,
        costPrice: item.unitCost > 0 ? String(Math.round(item.unitCost)) : '',
        sellingPrice:
          item.suggestedPriceKSh && item.suggestedPriceKSh > 0
            ? String(Math.round(item.suggestedPriceKSh))
            : '',
        qty: item.qty > 0 ? String(item.qty) : '',
        sku: sanitizeDetectedCode(item.skuHint),
        barcode: sanitizeDetectedCode(item.barcode),
      };
    });
  };

  const handleRestockMatchedAiLine = () => {
    if (!aiModalReview) return;
    const activeLine = aiModalReview.lineItems[aiModalReview.selectedLineIndex];
    const match = activeLine?.match;
    if (!match) return;

    const latestProd = products.find((p) => p.id === match.product.id) || match.product;
    const qtyToAdd = Math.max(0, Number(aiRestockQty) || 0);
    if (qtyToAdd <= 0) {
      setAiToastDismissed(false);
      setAiIdentifyError('Enter a valid positive quantity to restock.');
      return;
    }

    const currentStock = Math.max(0, Number(latestProd.stockQuantity ?? latestProd.stock ?? 0) || 0);
    const currentBp = Math.max(0, Number(latestProd.costPrice ?? latestProd.buyingPrice ?? 0) || 0);
    const enteredUnitCost = Math.max(0, Number(aiRestockUnitCost) || 0);
    const nextBp = computeUpdatedBuyingPrice(
      currentStock,
      currentBp,
      qtyToAdd,
      enteredUnitCost,
      aiRestockCostMode
    );
    const nextBal = currentStock + qtyToAdd;
    const supplierLabel = aiRestockSupplierRef.trim() || latestProd.supplierName || 'Supplier Receipt';
    const receiptRef = aiRestockReceiptRef.trim() || `RCPT-${Date.now().toString().slice(-6)}`;
    const matchedSup = suppliers.find((s) => s.name.toLowerCase() === supplierLabel.toLowerCase());
    const notesText = `AI Receipt Restock IN (${match.matchReason}) · Ref: ${receiptRef}`;

    if (onAddRestock) {
      onAddRestock(
        latestProd.id,
        qtyToAdd,
        enteredUnitCost > 0 ? enteredUnitCost : currentBp,
        supplierLabel,
        receiptRef,
        notesText,
        {
          costUpdateMode: aiRestockCostMode,
          supplierId: matchedSup?.id || latestProd.supplierId,
          receiptRef,
        }
      );
    } else {
      // Safe fallback that updates the existing product without creating a duplicate
      onSaveProduct({
        ...latestProd,
        stockQuantity: nextBal,
        stock: nextBal,
        costPrice: nextBp,
        supplierName: supplierLabel || latestProd.supplierName,
        updatedAt: new Date().toISOString(),
      });
    }

    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const syncHint = isOffline
      ? ' Saved locally & queued in offline sync queue.'
      : ' Saved locally (syncs with cloud queue).';

    setAiIdentifyError(null);
    setAiToastDismissed(true);
    setAiIdentifyResult(
      `Restocked IN +${qtyToAdd} ${latestProd.unit || 'pcs'} to "${latestProd.name}" (BAL ${currentStock} → ${nextBal}).${syncHint}`
    );

    const hasMoreLines = aiModalReview.lineItems.length > 1;
    if (hasMoreLines) {
      const updatedLines = aiModalReview.lineItems.map((line, i) =>
        i === aiModalReview.selectedLineIndex
          ? {
              ...line,
              restocked: true,
              match: line.match
                ? {
                    ...line.match,
                    product: {
                      ...latestProd,
                      stockQuantity: nextBal,
                      stock: nextBal,
                      costPrice: nextBp,
                    },
                  }
                : null,
            }
          : line
      );
      const nextPendingIdx = updatedLines.findIndex((l, i) => i !== aiModalReview.selectedLineIndex && !l.restocked);
      setAiModalReview((prev) => (prev ? { ...prev, lineItems: updatedLines } : prev));
      if (nextPendingIdx >= 0) {
        const nextLine = updatedLines[nextPendingIdx];
        if (nextLine.match) {
          const nCost = Number(nextLine.match.product.costPrice ?? nextLine.match.product.buyingPrice ?? 0) || 0;
          const nRcpt = nextLine.unitCost > 0 ? nextLine.unitCost : 0;
          setAiLineActionMode('restock');
          setAiRestockQty(String(nextLine.qty > 0 ? nextLine.qty : 1));
          setAiRestockUnitCost(nRcpt > 0 ? String(Math.round(nRcpt)) : nCost > 0 ? String(Math.round(nCost)) : '');
          setAiRestockCostMode(nCost > 0 && nRcpt > 0 ? 'weighted' : nRcpt > 0 ? 'replace' : 'keep');
        } else {
          setAiLineActionMode('new');
        }
        setAiModalReview((prev) =>
          prev
            ? {
                ...prev,
                lineItems: updatedLines,
                selectedLineIndex: nextPendingIdx,
                existingMatchName: nextLine.match?.product?.name,
                name: nextLine.name || '',
                unit: nextLine.unit ? normalizeAiUnit(nextLine.unit) : prev.unit,
                costPrice: nextLine.unitCost > 0 ? String(Math.round(nextLine.unitCost)) : '',
                sellingPrice:
                  nextLine.suggestedPriceKSh && nextLine.suggestedPriceKSh > 0
                    ? String(Math.round(nextLine.suggestedPriceKSh))
                    : '',
                qty: nextLine.qty > 0 ? String(nextLine.qty) : '',
                sku: sanitizeDetectedCode(nextLine.skuHint),
                barcode: sanitizeDetectedCode(nextLine.barcode),
              }
            : prev
        );
      } else {
        setAiModalReview(null);
      }
    } else {
      setAiModalReview(null);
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
    const parsedQty = parseFloat(aiModalReview.qty);
    const hasCost = Number.isFinite(parsedCost) && parsedCost > 0;
    const hasSelling = Number.isFinite(parsedSelling) && parsedSelling > 0;
    const hasQty = aiModalReview.applyQty && Number.isFinite(parsedQty) && parsedQty > 0;
    const cleanBarcode = sanitizeDetectedCode(aiModalReview.barcode);
    const cleanSku = sanitizeDetectedCode(aiModalReview.sku);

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
        // Keep barcode / QR Item Code unchanged (or blank) when not genuinely detected — never write placeholders
        barcode: cleanBarcode || prev.barcode || '',
        sku: cleanSku || prev.sku || '',
        costPrice: nextCost,
        sellingPrice: nextSelling,
        profitMargin: nextMargin,
        stockQuantity: hasQty ? parsedQty : prev.stockQuantity,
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
    setAiToastDismissed(true);
    setAiIdentifyResult(`Applied verified AI details for "${appliedLabel}" to the form.`);
  };

  const handleSaveNewSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupName.trim()) return;

    const dupSup = findDuplicateSupplier(
      { name: newSupName, phone: newSupPhone },
      suppliers
    );
    if (dupSup) {
      setSupplierDupNotice(
        `Duplicate supplier blocked: "${dupSup.existingRecord.name}" (${dupSup.matchReason}). Select the existing supplier instead.`
      );
      return;
    }
    setSupplierDupNotice(null);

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

    setIsCustomSupplierInput(false);
    setCustomSupplierName('');
    setNewSupName('');
    setNewSupContact('');
    setNewSupPhone('');
    setNewSupEmail('');
    setNewSupAddress('');
    setShowAddSupplierModal(false);
  };

  const handleGenerateBarcodeInForm = () => {
    if (editingProduct) {
      setEditingProduct({
        ...editingProduct,
        barcode: generateAutoBarcode(),
      });
    }
  };

  const matchedExistingCatalogProduct = React.useMemo(() => {
    const editId = String(editingProduct?.id || '').trim();
    const initId = String(initialProduct?.id || '').trim();
    if (!editId && !initId) return null;
    return (
      products.find((p) => {
        const pid = String(p.id || '').trim();
        return pid && (pid === editId || (initId && pid === initId));
      }) || null
    );
  }, [editingProduct?.id, initialProduct?.id, products]);

  const isNewItem = !matchedExistingCatalogProduct;

  const excludedProductIds = React.useMemo(() => {
    return Array.from(
      new Set(
        [editingProduct?.id, initialProduct?.id, matchedExistingCatalogProduct?.id]
          .map((id) => String(id || '').trim())
          .filter(Boolean)
      )
    );
  }, [editingProduct?.id, initialProduct?.id, matchedExistingCatalogProduct?.id]);

  const checkProductDuplicate = React.useCallback(
    (target: Partial<Product> | null) => {
      if (!target) return null;

      if (!matchedExistingCatalogProduct) {
        return findDuplicateProduct(
          {
            id: target.id,
            name: target.name,
            sku: target.sku,
            barcode: target.barcode,
            qrCode: (target as any).qrCode,
          },
          products,
          excludedProductIds
        );
      }

      const nameChanged =
        normalizeMatchText(target.name) !== normalizeMatchText(matchedExistingCatalogProduct.name);
      const skuChanged =
        normalizeCodeForMatch(target.sku) !== normalizeCodeForMatch(matchedExistingCatalogProduct.sku);
      const barcodeChanged =
        normalizeCodeForMatch(target.barcode) !== normalizeCodeForMatch(matchedExistingCatalogProduct.barcode);
      const qrChanged =
        normalizeCodeForMatch((target as any).qrCode) !==
        normalizeCodeForMatch((matchedExistingCatalogProduct as any).qrCode);

      if (!nameChanged && !skuChanged && !barcodeChanged && !qrChanged) {
        return null;
      }

      return findDuplicateProduct(
        {
          id: matchedExistingCatalogProduct.id,
          name: nameChanged ? target.name : '',
          sku: skuChanged ? target.sku : '',
          barcode: barcodeChanged ? target.barcode : '',
          qrCode: qrChanged ? (target as any).qrCode : '',
        },
        products,
        excludedProductIds
      );
    },
    [matchedExistingCatalogProduct, products, excludedProductIds]
  );

  const duplicateProductMatch = React.useMemo(() => {
    return checkProductDuplicate(editingProduct);
  }, [checkProductDuplicate, editingProduct]);

  const duplicateSupplierModalMatch = React.useMemo(() => {
    if (!showAddSupplierModal) return null;
    return findDuplicateSupplier(
      { name: newSupName, phone: newSupPhone },
      suppliers
    );
  }, [showAddSupplierModal, newSupName, newSupPhone, suppliers]);

  const liveCustomCategoryMatch = React.useMemo(() => {
    if (!isCustomCategoryInput) return null;
    const norm = normalizeMatchText(customCategoryName);
    if (!norm) return null;
    return consolidatedCategories.find((c) => normalizeMatchText(c.name) === norm) || null;
  }, [isCustomCategoryInput, customCategoryName, consolidatedCategories]);

  const liveCustomSubcategoryMatch = React.useMemo(() => {
    if (!isCustomSubcategoryInput) return null;
    const norm = normalizeMatchText(customSubcategoryName);
    if (!norm) return null;
    const activeCatObj = consolidatedCategories.find(
      (c) => normalizeMatchText(c.name) === normalizeMatchText(editingProduct?.category)
    );
    const subs = activeCatObj?.subcategories || ['General'];
    return subs.find((s) => normalizeMatchText(s) === norm) || null;
  }, [isCustomSubcategoryInput, customSubcategoryName, editingProduct?.category, consolidatedCategories]);

  const handleSelectExistingItemFromAlert = (existingProd: Product) => {
    if (onSelectExistingProduct) {
      if (draftStorageKey) {
        safeRemove(draftStorageKey);
      }
      latestQuickAddDraftRef.current = null;
      setProductFormError(null);
      setCategoryDupNotice(null);
      setSubcategoryDupNotice(null);
      setIsCustomCategoryInput(false);
      setCustomCategoryName('');
      setIsCustomSubcategoryInput(false);
      setCustomSubcategoryName('');
      onSelectExistingProduct(existingProd);
      if (closeOnSelectExisting) {
        onClose();
      } else {
        formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    setProductFormError(null);
    setCategoryDupNotice(null);
    setSubcategoryDupNotice(null);
    setIsCustomCategoryInput(false);
    setCustomCategoryName('');
    setIsCustomSubcategoryInput(false);
    setCustomSubcategoryName('');
    setEditingProduct({
      ...existingProd,
      costPrice:
        existingProd.costPrice === 0 || (existingProd.costPrice as any) === '0'
          ? ('' as any)
          : existingProd.costPrice,
      sellingPrice:
        existingProd.sellingPrice === 0 || (existingProd.sellingPrice as any) === '0'
          ? ('' as any)
          : existingProd.sellingPrice,
      profitMargin:
        existingProd.profitMargin !== undefined
          ? existingProd.profitMargin
          : existingProd.costPrice && existingProd.costPrice > 0 && existingProd.sellingPrice
          ? Math.round(((existingProd.sellingPrice - existingProd.costPrice) / existingProd.costPrice) * 100)
          : autoZeroMargin
          ? 0
          : 30,
      stockQuantity:
        existingProd.stockQuantity === 0 || (existingProd.stockQuantity as any) === '0'
          ? ('' as any)
          : existingProd.stockQuantity,
      minStockAlert:
        existingProd.minStockAlert === 0 || (existingProd.minStockAlert as any) === '0'
          ? ('' as any)
          : existingProd.minStockAlert,
    });
  };

  const resolveDuplicateCategoryInput = (silentIfUnique = false): boolean => {
    const trimmed = customCategoryName.trim().replace(/\s+/g, ' ');
    if (!trimmed) return false;
    const matched = consolidatedCategories.find(
      (c) => normalizeMatchText(c.name) === normalizeMatchText(trimmed)
    );
    if (matched) {
      setIsCustomCategoryInput(false);
      setCustomCategoryName('');
      setEditingProduct((prev) =>
        prev
          ? {
              ...prev,
              category: matched.name,
              subcategory: matched.subcategories[0] || 'General',
            }
          : prev
      );
      setCategoryDupNotice(`Category already exists — selected "${matched.name}".`);
      return true;
    }
    if (!silentIfUnique) {
      setCategoryDupNotice(null);
      setIsCustomCategoryInput(false);
      setCustomCategoryName('');
      setEditingProduct((prev) => (prev ? { ...prev, category: trimmed } : prev));
    }
    return false;
  };

  const resolveDuplicateSubcategoryInput = (silentIfUnique = false): boolean => {
    const trimmed = customSubcategoryName.trim().replace(/\s+/g, ' ');
    if (!trimmed) return false;
    const activeCatObj = consolidatedCategories.find(
      (c) => normalizeMatchText(c.name) === normalizeMatchText(editingProduct?.category)
    );
    const subs = activeCatObj?.subcategories || ['General'];
    const matchedSub = subs.find((s) => normalizeMatchText(s) === normalizeMatchText(trimmed));
    if (matchedSub) {
      setIsCustomSubcategoryInput(false);
      setCustomSubcategoryName('');
      setEditingProduct((prev) => (prev ? { ...prev, subcategory: matchedSub } : prev));
      setSubcategoryDupNotice(`Subcategory already exists — selected "${matchedSub}".`);
      return true;
    }
    if (!silentIfUnique) {
      setSubcategoryDupNotice(null);
      setIsCustomSubcategoryInput(false);
      setCustomSubcategoryName('');
      setEditingProduct((prev) => (prev ? { ...prev, subcategory: trimmed } : prev));
    }
    return false;
  };

  const handleSubmitProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || !editingProduct.name?.trim()) {
      setProductFormError('Please enter a product or item name before saving.');
      return;
    }

    // Strict duplicate check on custom Category / Subcategory before saving
    if (isCustomCategoryInput && customCategoryName.trim()) {
      const wasDuplicateCat = resolveDuplicateCategoryInput(true);
      if (wasDuplicateCat) {
        setProductFormError('Category already exists — selected the existing category for you. Review and tap Save Item.');
        formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }

    if (isCustomSubcategoryInput && customSubcategoryName.trim()) {
      const wasDuplicateSub = resolveDuplicateSubcategoryInput(true);
      if (wasDuplicateSub) {
        setProductFormError('Subcategory already exists — selected the existing subcategory for you. Review and tap Save Item.');
        formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }

    // Strict duplicate item guard (checks normalized Item Name, SKU, and QR/Barcode against OTHER items)
    const dupCheck = checkProductDuplicate(editingProduct);
    if (dupCheck) {
      const existing = dupCheck.existingProduct;
      setProductFormError(
        `Duplicate Item Blocked (${dupCheck.matchReason}): "${existing.name}" already exists in this store (Stock: ${existing.stockQuantity} ${existing.unit || 'pcs'}, Price: ${formatMoney(existing.sellingPrice)}).`
      );
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const finalCat =
      isCustomCategoryInput && customCategoryName.trim()
        ? customCategoryName.trim().replace(/\s+/g, ' ')
        : editingProduct.category || 'General';

    const finalSub =
      isCustomSubcategoryInput && customSubcategoryName.trim()
        ? customSubcategoryName.trim().replace(/\s+/g, ' ')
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
      const existing = suppliers.find((s) => s.name.toLowerCase().trim() === supName.toLowerCase().trim());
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
      }
    } else if (!finalSupplierId && suppliers.length > 0) {
      finalSupplierId = suppliers[0].id;
      finalSupplierName = suppliers[0].name;
    }

    const cleanProdName = (editingProduct.name || '').trim();
    const finalProdName =
      !cleanProdName || /^scanned\s*item$/i.test(cleanProdName) || /^unknown\s*product$/i.test(cleanProdName)
        ? `${finalCat} Item #${editingProduct.sku?.slice(-4) || '101'}`
        : cleanProdName;

    const cleanProdDesc = (editingProduct.description || '').trim();
    const finalProdDesc =
      !cleanProdDesc || cleanProdDesc.toLowerCase() === finalProdName.toLowerCase()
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
    const safeDefaultMargin = configuredDefaultMargin;
    const computedMargin =
      finalCost > 0 && finalSelling > 0
        ? Math.round(((finalSelling - finalCost) / finalCost) * 100)
        : Number.isFinite(parsedMarginNum)
        ? parsedMarginNum
        : safeDefaultMargin;

    const finalWholesale = showWholesaleUI
      ? parseNum(editingProduct.wholesalePrice, 0)
      : Number(editingProduct.wholesalePrice) || 0;

    const enteredStock = parseIntNum(editingProduct.stockQuantity, 0);
    const finalStock =
      showAddToCartOption && addToCartAfterSave && isNewItem && enteredStock <= 0
        ? 1
        : enteredStock;

    const nowIso = new Date().toISOString();
    const prodToSave: Product = {
      ...(editingProduct as Product),
      id: editingProduct.id || `prod-${Date.now()}`,
      barcode: editingProduct.barcode || editingProduct.sku || generateAutoBarcode(),
      name: finalProdName,
      description: finalProdDesc,
      category: finalCat,
      subcategory: finalSub,
      supplierId: finalSupplierId,
      supplierName: finalSupplierName,
      costPrice: finalCost,
      sellingPrice: finalSelling,
      wholesalePrice: finalWholesale > 0 ? finalWholesale : undefined,
      profitMargin: computedMargin,
      stockQuantity: finalStock,
      minStockAlert: parseIntNum(editingProduct.minStockAlert, 0),
      expiryDate: showExpiryUI && editingProduct.expiryDate ? editingProduct.expiryDate.trim() : undefined,
      imageUrl: showImageUI ? editingProduct.imageUrl || '' : '',
      createdAt: editingProduct.createdAt || nowIso,
      updatedAt: nowIso,
    };

    if (draftStorageKey) {
      safeRemove(draftStorageKey);
    }
    latestQuickAddDraftRef.current = null;
    onSaveProduct(prodToSave, {
      addToCart: showAddToCartOption ? addToCartAfterSave : false,
    });
    onClose();
  };

  if (!isOpen || !editingProduct) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-[2000] bg-slate-950/90 flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            handleExplicitClose();
          }
        }}
      >
        <div
          dir={dir}
          className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-2xl w-full max-w-2xl h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden text-slate-100 my-auto relative z-[2010]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="sticky top-0 z-20 flex items-center justify-between p-4 border-b border-slate-800 bg-slate-950/95 backdrop-blur-md shrink-0">
            <div>
              <h3 className="font-bold text-slate-200 text-base">
                {isNewItem ? t('inventory.addNewInventoryItem') : t('inventory.editItemDetails')}
              </h3>
              <p className="text-[11px] text-slate-400">
                {showAddToCartOption
                  ? 'Add missing item to store inventory and active checkout cart'
                  : 'Use phone camera or enter product details manually'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleExplicitClose();
                }}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
                title="Close Modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmitProduct} className="flex flex-col flex-1 overflow-hidden min-h-0">
            <div ref={formScrollRef} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 pb-32 sm:pb-6 space-y-4 text-xs">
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

              {duplicateProductMatch && (
                <div className="bg-amber-950/90 border border-amber-500/70 rounded-xl p-3.5 text-xs text-amber-100 space-y-2 shadow-lg">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1 min-w-0">
                        <div className="font-bold text-amber-200">
                          Existing Item Found ({duplicateProductMatch.matchReason}) — Duplicate Save Blocked
                        </div>
                        <div className="text-[11px] text-slate-200 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>
                            Name: <strong className="text-white">{duplicateProductMatch.existingProduct.name}</strong>
                          </span>
                          <span>
                            Stock:{' '}
                            <strong className="text-emerald-300 font-mono">
                              {duplicateProductMatch.existingProduct.stockQuantity}{' '}
                              {duplicateProductMatch.existingProduct.unit || 'pcs'}
                            </strong>
                          </span>
                          <span>
                            Price:{' '}
                            <strong className="text-sky-300 font-mono">
                              {formatMoney(duplicateProductMatch.existingProduct.sellingPrice)}
                            </strong>
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectExistingItemFromAlert(duplicateProductMatch.existingProduct)}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] shrink-0 transition cursor-pointer shadow-sm"
                    >
                      Select / View Existing Item
                    </button>
                  </div>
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
                      Snap packaging or upload a photo to extract item name, category, QR/SKU code, unit &amp; notes for review before applying.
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
                    {canShowWebcamButton && (
                      <button
                        type="button"
                        disabled={isAiIdentifying || aiCooldownSeconds > 0}
                        onClick={() => startLiveCamera('environment', 'ai')}
                        className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 disabled:opacity-50 rounded-xl px-2.5 py-2 flex items-center gap-1 text-xs font-semibold whitespace-nowrap cursor-pointer transition"
                        title="Open live camera viewfinder with AI extraction"
                      >
                        <Video className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                        <span>Webcam</span>
                      </button>
                    )}
                  </div>
                </div>

                {isAiIdentifying && (
                  <div className="bg-blue-950/60 border border-blue-500/40 rounded-xl px-3 py-2.5 text-xs text-blue-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Loader2 className="w-4 h-4 animate-spin text-blue-400 shrink-0" />
                      <span className="font-semibold">Scanning item with AI (local cache check, 0 Firestore reads)...</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => abortActiveAiScan('user')}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-[11px] shrink-0 cursor-pointer transition"
                    >
                      Cancel Scan
                    </button>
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

                    {aiModalReview.lineItems.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-200">
                            {aiModalReview.lineItems.length > 1
                              ? `Detected Receipt Line Items (${aiModalReview.lineItems.length}) — tap one to load`
                              : 'Detected Line Item (tap to reload)'}
                          </span>
                          <span className="text-[10px] font-mono text-sky-400">
                            #{aiModalReview.selectedLineIndex + 1} of {aiModalReview.lineItems.length}
                          </span>
                        </div>
                        <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                          {aiModalReview.lineItems.map((line, idx) => {
                            const isSelected = idx === aiModalReview.selectedLineIndex;
                            const lineMatch = line.match?.product;
                            return (
                              <button
                                key={`${line.name}-${idx}`}
                                type="button"
                                onClick={() => handleSelectAiLineItem(idx)}
                                className={`w-full text-left rounded-lg px-2.5 py-2 border transition cursor-pointer flex items-center justify-between gap-2 ${
                                  line.restocked
                                    ? 'bg-emerald-950/35 border-emerald-700/50 text-emerald-200'
                                    : isSelected
                                    ? 'bg-blue-950/70 border-blue-500 text-white'
                                    : 'bg-slate-950 border-slate-800 hover:border-slate-600 text-slate-300'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs font-semibold truncate">{line.name}</span>
                                    {line.restocked ? (
                                      <span className="text-[10px] font-bold text-emerald-400">
                                        Restocked ✓
                                      </span>
                                    ) : lineMatch ? (
                                      <span className="text-[10px] font-semibold text-emerald-300">
                                        Matched · BAL {Number(lineMatch.stockQuantity ?? lineMatch.stock ?? 0) || 0}
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-400 flex flex-wrap items-center gap-x-2">
                                    <span>Qty: {line.qty}</span>
                                    {canSeeBuyingPrices && (
                                      <span>
                                        Cost: {line.unitCost > 0 ? `${symbol} ${line.unitCost}` : '—'}
                                      </span>
                                    )}
                                    {line.skuHint && <span>SKU: {line.skuHint}</span>}
                                  </div>
                                </div>
                                {isSelected ? (
                                  <Check className="w-4 h-4 text-blue-400 shrink-0" />
                                ) : (
                                  <span className="text-[10px] font-semibold text-sky-400 shrink-0">
                                    Select
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Matched Existing Item Banner (Default: Restock Existing instead of creating duplicates) */}
                    {(() => {
                      const activeLine = aiModalReview.lineItems[aiModalReview.selectedLineIndex];
                      const activeMatch = activeLine?.match;
                      if (!activeMatch) return null;
                      const matchedProd = products.find((p) => p.id === activeMatch.product.id) || activeMatch.product;
                      const curBal = Math.max(0, Number(matchedProd.stockQuantity ?? matchedProd.stock ?? 0) || 0);
                      const curBp = Math.max(0, Number(matchedProd.costPrice ?? matchedProd.buyingPrice ?? 0) || 0);
                      const addQtyNum = Math.max(0, Number(aiRestockQty) || 0);
                      const rcptCostNum = Math.max(0, Number(aiRestockUnitCost) || 0);
                      const projectedBal = curBal + addQtyNum;
                      const projectedBp = computeUpdatedBuyingPrice(
                        curBal,
                        curBp,
                        addQtyNum,
                        rcptCostNum,
                        aiRestockCostMode
                      );

                      return (
                        <div className="bg-emerald-950/45 border border-emerald-500/50 rounded-xl p-3 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                                <Layers className="w-3.5 h-3.5 shrink-0" />
                                <span>Matched Existing Item</span>
                                <span className="text-[10px] font-normal text-emerald-200/80">
                                  ({activeMatch.matchReason})
                                </span>
                              </div>
                              <div className="text-xs font-semibold text-white truncate mt-0.5">
                                {matchedProd.name}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums">
                              <span className="text-amber-300 font-bold">
                                BAL {curBal} {matchedProd.unit || 'pcs'}
                              </span>
                              {canSeeBuyingPrices && (
                                <span className="text-sky-300 font-bold">
                                  BP {formatMoney(curBp)}
                                </span>
                              )}
                              <span className="text-emerald-300 font-bold">
                                Receipt: +{activeLine.qty}
                                {canSeeBuyingPrices && activeLine.unitCost > 0
                                  ? ` @ ${formatMoney(activeLine.unitCost)}`
                                  : ''}
                              </span>
                            </div>
                          </div>

                          {aiLineActionMode === 'restock' ? (
                            <div className="space-y-2.5">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                                    Receipt Qty to Add (IN)
                                  </label>
                                  <input
                                    type="number"
                                    min="0.01"
                                    step="any"
                                    value={aiRestockQty}
                                    onChange={(e) => setAiRestockQty(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
                                  />
                                </div>

                                {canSeeBuyingPrices && (
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                                      Receipt Unit Cost / BP ({symbol})
                                    </label>
                                    <input
                                      type="number"
                                      min="0"
                                      value={aiRestockUnitCost}
                                      onChange={(e) => setAiRestockUnitCost(e.target.value)}
                                      placeholder={curBp > 0 ? String(curBp) : '0'}
                                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500"
                                    />
                                  </div>
                                )}

                                {canSeeBuyingPrices && (
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                                      Buying Price (BP) Update
                                    </label>
                                    <select
                                      value={aiRestockCostMode}
                                      onChange={(e) => setAiRestockCostMode(e.target.value as CostUpdateMode)}
                                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                                    >
                                      <option value="weighted">Weighted Average Cost</option>
                                      <option value="keep">Keep Current BP ({formatMoney(curBp)})</option>
                                      <option value="replace">Use Receipt Unit Cost</option>
                                    </select>
                                  </div>
                                )}

                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                                    Supplier Name
                                  </label>
                                  <input
                                    type="text"
                                    value={aiRestockSupplierRef}
                                    onChange={(e) => setAiRestockSupplierRef(e.target.value)}
                                    placeholder="Supplier from receipt"
                                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                                  />
                                </div>

                                <div className={canSeeBuyingPrices ? 'sm:col-span-2' : ''}>
                                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                                    Receipt Reference / Batch No.
                                  </label>
                                  <input
                                    type="text"
                                    value={aiRestockReceiptRef}
                                    onChange={(e) => setAiRestockReceiptRef(e.target.value)}
                                    placeholder="e.g. RCPT-2026-001"
                                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                                  />
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-2 font-mono tabular-nums">
                                <span>
                                  New BAL: <strong className="text-emerald-400">{projectedBal} {matchedProd.unit || 'pcs'}</strong>
                                </span>
                                {canSeeBuyingPrices && (
                                  <span>
                                    New BP: <strong className="text-sky-300">{formatMoney(projectedBp)}</strong>
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setAiLineActionMode('new')}
                                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer transition"
                                >
                                  Create as New Item
                                </button>
                                <button
                                  type="button"
                                  onClick={handleRestockMatchedAiLine}
                                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Restock Existing (+{addQtyNum})</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-200">
                              <span>Creating as a separate new catalog item (variant / pack size).</span>
                              <button
                                type="button"
                                onClick={() => setAiLineActionMode('restock')}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/50 text-emerald-200 font-bold cursor-pointer transition"
                              >
                                Switch back to Restock Existing
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {(!aiModalReview.lineItems[aiModalReview.selectedLineIndex]?.match ||
                      aiLineActionMode === 'new') && (
                    <>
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
                          QR Code / Item Code (if visible)
                        </label>
                        <input
                          type="text"
                          value={aiModalReview.barcode}
                          placeholder="Leave blank to keep existing"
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
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Detected Qty
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={aiModalReview.qty}
                          placeholder="Optional"
                          onChange={(e) =>
                            setAiModalReview((prev) => (prev ? { ...prev, qty: e.target.value } : prev))
                          }
                          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-blue-500"
                        />
                      </div>

                      <div className="flex items-end pb-1">
                        <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={aiModalReview.applyQty}
                            onChange={(e) =>
                              setAiModalReview((prev) =>
                                prev ? { ...prev, applyQty: e.target.checked } : prev
                              )
                            }
                            className="rounded border-slate-600 bg-slate-950 text-blue-500"
                          />
                          <span>Apply qty to stock count</span>
                        </label>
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
                        <span>Apply to Form</span>
                      </button>
                    </div>
                    </>
                    )}
                  </div>
                )}
              </div>

              {/* Business-Type Contextual Tip Banner */}
              <div className="bg-slate-950/90 border border-sky-500/25 rounded-xl px-3.5 py-2.5 flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {combinedBusinessExp.configs.map((cfg) => (
                    <span
                      key={cfg.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/30 text-sky-300 font-bold shrink-0"
                    >
                      <span>{cfg.emoji}</span>
                      <span>{cfg.shortLabel}</span>
                    </span>
                  ))}
                  {combinedBusinessExp.customLines.map((line) => (
                    <span
                      key={line}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 font-bold shrink-0"
                    >
                      <span>🏷️ {line}</span>
                    </span>
                  ))}
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {combinedBusinessExp.combinedBanner}
                </p>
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
                    placeholder={combinedBusinessExp.namePlaceholder}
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
                          setCategoryDupNotice(null);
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
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          required
                          placeholder="e.g. Groceries, Dairy, Beverages, Stationery..."
                          value={customCategoryName}
                          onChange={(e) => {
                            setCustomCategoryName(e.target.value);
                            setCategoryDupNotice(null);
                            setEditingProduct({
                              ...editingProduct,
                              category: e.target.value,
                            });
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              resolveDuplicateCategoryInput(false);
                            }
                          }}
                          onBlur={() => {
                            if (liveCustomCategoryMatch) {
                              resolveDuplicateCategoryInput(true);
                            }
                          }}
                          className={`flex-1 bg-slate-950 border-2 rounded-xl px-3 py-2 text-slate-100 font-bold text-xs focus:outline-none ${
                            liveCustomCategoryMatch ? 'border-amber-500' : 'border-sky-500'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => resolveDuplicateCategoryInput(false)}
                          className="px-2.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px] shrink-0 cursor-pointer transition"
                        >
                          Use
                        </button>
                      </div>
                      {liveCustomCategoryMatch && (
                        <div className="text-[11px] text-amber-300 bg-amber-950/60 border border-amber-500/40 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
                          <span>Category already exists (&ldquo;{liveCustomCategoryMatch.name}&rdquo;)</span>
                          <button
                            type="button"
                            onClick={() => resolveDuplicateCategoryInput(true)}
                            className="text-amber-200 underline font-bold cursor-pointer shrink-0"
                          >
                            Select Existing
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <select
                      value={editingProduct.category || ''}
                      onChange={(e) => {
                        setCategoryDupNotice(null);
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
                          subcategory: catObj?.subcategories[0] || 'General',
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
                  {categoryDupNotice && (
                    <p className="text-[11px] text-amber-300 font-semibold mt-1">{categoryDupNotice}</p>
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
                        setSubcategoryDupNotice(null);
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
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder={combinedBusinessExp.subcategoryPlaceholder}
                          value={customSubcategoryName}
                          onChange={(e) => {
                            setCustomSubcategoryName(e.target.value);
                            setSubcategoryDupNotice(null);
                            setEditingProduct({
                              ...editingProduct,
                              subcategory: e.target.value,
                            });
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              resolveDuplicateSubcategoryInput(false);
                            }
                          }}
                          onBlur={() => {
                            if (liveCustomSubcategoryMatch) {
                              resolveDuplicateSubcategoryInput(true);
                            }
                          }}
                          className={`flex-1 bg-slate-950 border-2 rounded-xl px-3 py-2 text-slate-100 font-bold text-xs focus:outline-none ${
                            liveCustomSubcategoryMatch ? 'border-amber-500' : 'border-sky-500'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => resolveDuplicateSubcategoryInput(false)}
                          className="px-2.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px] shrink-0 cursor-pointer transition"
                        >
                          Use
                        </button>
                      </div>
                      {liveCustomSubcategoryMatch && (
                        <div className="text-[11px] text-amber-300 bg-amber-950/60 border border-amber-500/40 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
                          <span>Subcategory already exists (&ldquo;{liveCustomSubcategoryMatch}&rdquo;)</span>
                          <button
                            type="button"
                            onClick={() => resolveDuplicateSubcategoryInput(true)}
                            className="text-amber-200 underline font-bold cursor-pointer shrink-0"
                          >
                            Select Existing
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <select
                      value={editingProduct.subcategory || ''}
                      onChange={(e) => {
                        setSubcategoryDupNotice(null);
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
                  {subcategoryDupNotice && (
                    <p className="text-[11px] text-amber-300 font-semibold mt-1">{subcategoryDupNotice}</p>
                  )}
                </div>

                {/* Size / Capacity / Business Variant */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    {combinedBusinessExp.variantLabel}{' '}
                    <span className="text-slate-500 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder={combinedBusinessExp.variantPlaceholder}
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

                {/* Cost Price (shown for Owner/Super-Admin or workers with View Buying Prices enabled) */}
                {Boolean(currentUser && canEditCostPrices(currentUser)) && (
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
                      const margin = autoZeroMargin
                        ? 0
                        : autoMarkupEnabled
                        ? configuredDefaultMargin
                        : Number.isFinite(rawMargin)
                        ? rawMargin
                        : configuredDefaultMargin;
                      const newSelling =
                        typeof validCost === 'number' && validCost > 0
                          ? autoZeroMargin
                            ? validCost
                            : Math.round(validCost * (1 + margin / 100))
                          : editingProduct.sellingPrice;
                      setEditingProduct((prev) =>
                        prev
                          ? {
                              ...prev,
                              costPrice: val as any,
                              sellingPrice: newSelling,
                              profitMargin: autoZeroMargin
                                ? 0
                                : autoMarkupEnabled
                                ? configuredDefaultMargin
                                : prev.profitMargin,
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
                        const margin = autoZeroMargin
                          ? 0
                          : autoMarkupEnabled
                          ? configuredDefaultMargin
                          : Number.isFinite(rawMargin)
                          ? rawMargin
                          : configuredDefaultMargin;
                        const newSelling =
                          typeof validCost === 'number' && validCost > 0
                            ? autoZeroMargin
                              ? validCost
                              : Math.round(validCost * (1 + margin / 100))
                            : editingProduct.sellingPrice;
                        setEditingProduct((prev) =>
                          prev
                            ? {
                                ...prev,
                                costPrice: validCost,
                                sellingPrice: newSelling,
                                profitMargin: autoZeroMargin
                                  ? 0
                                  : autoMarkupEnabled
                                  ? configuredDefaultMargin
                                  : prev.profitMargin,
                              }
                            : prev
                        );
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-sky-500"
                  />
                </div>
                )}

                {/* Profit Margin (%) Calculator Widget */}
                {Boolean(currentUser && canViewGrossProfit(currentUser)) && (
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
                            const newSelling =
                              cost > 0 ? Math.round(cost * (1 + m / 100)) : editingProduct.sellingPrice || 0;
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
                        placeholder={String(configuredDefaultMargin)}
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
                          const newSelling =
                            cost > 0
                              ? Math.round(cost * (1 + (isNaN(marginNum) ? 0 : marginNum) / 100))
                              : editingProduct.sellingPrice || 0;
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
                          {editingProduct.profitMargin !== undefined &&
                          editingProduct.profitMargin !== null &&
                          (editingProduct.profitMargin as any) !== ''
                            ? editingProduct.profitMargin
                            : configuredDefaultMargin}
                          %
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
                )}

                {/* Selling Price */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    {showWholesaleUI ? `Retail Selling Price (${symbol})` : `Selling Price (${symbol})`}
                  </label>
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
                      const fallbackMargin = Number.isFinite(existingMargin) ? existingMargin : configuredDefaultMargin;
                      const newMargin = cost > 0 ? Math.round(((sellingNum - cost) / cost) * 100) : fallbackMargin;
                      setEditingProduct((prev) =>
                        prev ? { ...prev, sellingPrice: val as any, profitMargin: newMargin } : prev
                      );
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
                        const fallbackMargin = Number.isFinite(existingMargin) ? existingMargin : configuredDefaultMargin;
                        const newMargin =
                          cost > 0 && typeof validSelling === 'number'
                            ? Math.round(((validSelling - cost) / cost) * 100)
                            : fallbackMargin;
                        setEditingProduct((prev) =>
                          prev ? { ...prev, sellingPrice: validSelling, profitMargin: newMargin } : prev
                        );
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono font-bold text-sky-400 focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* Wholesale Price (only when Wholesale & Retail Pricing is enabled) */}
                {showWholesaleUI && (
                  <div>
                    <label className="block text-amber-300 font-semibold mb-1">
                      Wholesale Price ({symbol}) <span className="text-[10px] text-slate-500 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="number"
                      step="1"
                      placeholder="0"
                      value={
                        editingProduct.wholesalePrice === null ||
                        editingProduct.wholesalePrice === undefined ||
                        editingProduct.wholesalePrice === 0 ||
                        (editingProduct.wholesalePrice as any) === '0' ||
                        (editingProduct.wholesalePrice as any) === ''
                          ? ''
                          : editingProduct.wholesalePrice
                      }
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        let val = e.target.value;
                        if (val === '') {
                          setEditingProduct((prev) => (prev ? { ...prev, wholesalePrice: '' as any } : prev));
                          return;
                        }
                        val = val.replace(/^0+(?=\d)/, '');
                        setEditingProduct((prev) => (prev ? { ...prev, wholesalePrice: val as any } : prev));
                      }}
                      onBlur={(e) => {
                        const val = String(e.target.value).trim();
                        if (val === '' || val === '0') {
                          setEditingProduct((prev) => (prev ? { ...prev, wholesalePrice: '' as any } : prev));
                        } else {
                          const parsed = parseFloat(val);
                          setEditingProduct((prev) =>
                            prev ? { ...prev, wholesalePrice: isNaN(parsed) || parsed === 0 ? ('' as any) : Math.max(0, parsed) } : prev
                          );
                        }
                      }}
                      className="w-full bg-slate-950 border border-amber-800/60 rounded-xl px-3 py-2 font-mono font-bold text-amber-300 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                )}

                {Boolean(currentUser && canViewGrossProfit(currentUser)) && (() => {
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
                              : `Blocked by Shop Guard: Buying cost (${formatMoney(previewCost)}) is higher than selling price (${formatMoney(previewSell)}). Increase selling price or lower buying cost before saving.`}
                          </span>
                        </div>
                      )}
                      {autoZeroMargin && (
                        <div className="sm:col-span-2 bg-indigo-950/60 border border-indigo-500/40 rounded-xl px-3 py-2 text-[11px] text-indigo-200 flex items-center gap-2">
                          <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                          <span>Auto 0% Margin is ON: Changing Cost Price automatically sets Selling Price equal to Buying Price (0% margin).</span>
                        </div>
                      )}
                      {autoMarkupEnabled && (
                        <div className="sm:col-span-2 bg-emerald-950/50 border border-emerald-500/40 rounded-xl px-3 py-2 text-[11px] text-emerald-200 flex items-center gap-2">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>Auto Markup (+{configuredDefaultMargin}%) is ON: Changing Cost Price automatically updates Selling Price with your configured store markup.</span>
                        </div>
                      )}
                    </>
                  );
                })()}

                {/* Stock Quantity */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-slate-300 font-semibold">Stock Quantity</label>
                    {!hasWorkerPermission(currentUser, 'canCountUpdateStockBalance') &&
                      !(allowStockEntryForNewItem && isNewItem) && (
                        <span className="text-[10px] text-amber-400 font-mono">Count/Update Restricted</span>
                      )}
                  </div>
                  <input
                    type="number"
                    step="1"
                    placeholder="0"
                    disabled={
                      !hasWorkerPermission(currentUser, 'canCountUpdateStockBalance') &&
                      !(allowStockEntryForNewItem && isNewItem)
                    }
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
                          prev
                            ? { ...prev, minStockAlert: isNaN(parsed) || parsed === 0 ? ('' as any) : Math.max(0, parsed) }
                            : prev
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
                    <span className="text-[10px] text-slate-400 font-mono">{combinedBusinessExp.unitHint}</span>
                  </div>
                  <select
                    value={editingProduct.unit || combinedBusinessExp.defaultUnit || 'pcs'}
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

                {/* Optional Expiry Date (shown only when enabled in Item Settings) */}
                {showExpiryUI && (
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1 gap-2 flex-wrap">
                      <label className="text-slate-300 font-semibold flex items-center gap-1.5 flex-wrap">
                        <Calendar className="w-3.5 h-3.5 text-amber-400" />
                        <span>Expiry Date</span>
                        {combinedBusinessExp.suggestExpiryTracking ? (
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
                        combinedBusinessExp.suggestExpiryTracking && !editingProduct.expiryDate
                          ? 'border-amber-500/50'
                          : 'border-slate-800'
                      }`}
                    />
                    {combinedBusinessExp.suggestExpiryTracking && !editingProduct.expiryDate && (
                      <p className="text-[10px] text-amber-300/90 mt-1">
                        Tip: Enter an expiry date to receive automatic near-expiry and expired batch warnings at checkout and in Inventory.
                      </p>
                    )}
                  </div>
                )}

                {/* Tax Classification Selector (shown when TAX feature is enabled) */}
                {showTaxUI && (
                  <div className="sm:col-span-2 bg-slate-950/80 border border-slate-800 p-3.5 rounded-2xl space-y-2">
                    <label className="block text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <Percent className="w-3.5 h-3.5 text-amber-400" />
                      <span>Tax Classification (Optional)</span>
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
                )}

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
                        {suppliers.length === 0 && (
                          <option value="">Direct Wholesale</option>
                        )}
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

                {/* Product Image Section */}
                {showImageUI && (
                  <div className="sm:col-span-2 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-slate-200 font-bold text-xs">Product Photo</label>
                      <span className="text-[10px] text-slate-400">
                        Supports JPG, PNG, WEBP, Camera snap, URL or Ctrl+V paste
                      </span>
                    </div>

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
                                  title: editingProduct.name || 'Product Photo Preview',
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
                                  title: editingProduct.name || 'Product Photo Preview',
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

                        <div className="flex-1 w-full space-y-2.5">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                startLiveCamera('environment', 'photo');
                              }}
                              title="Capture a direct product photo using Live Camera (no AI scan, works offline)"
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

                          {photoError && (
                            <div className="bg-rose-950/80 border border-rose-500/50 rounded-xl px-3 py-2 text-[11px] text-rose-200 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                                <span>{photoError}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setPhotoError(null)}
                                className="text-rose-300 hover:text-white p-0.5 shrink-0 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          )}

                          {photoNotice && !photoError && (
                            <div className="bg-emerald-950/70 border border-emerald-500/40 rounded-xl px-3 py-2 text-[11px] text-emerald-200 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                <span>{photoNotice}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setPhotoNotice(null)}
                                className="text-emerald-300 hover:text-white p-0.5 shrink-0 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          )}

                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span>Image URL or drop / paste photo here:</span>
                            </div>
                            <div className="relative">
                              <input
                                type="text"
                                placeholder="https://images.unsplash.com/photo-..."
                                value={editingProduct.imageUrl || ''}
                                onChange={(e) => {
                                  setPhotoNotice(null);
                                  setPhotoError(null);
                                  setEditingProduct((prev) => (prev ? { ...prev, imageUrl: e.target.value } : prev));
                                }}
                                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 text-xs focus:outline-none focus:border-sky-500 font-mono"
                              />
                              {editingProduct.imageUrl && (
                                <button
                                  type="button"
                                  onClick={handleClearPhotoAndMemory}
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

                {/* Bulk QR Code Image Generator & PDF Label Download Integration */}
                {showBarcodeUI && (
                  <div className="sm:col-span-2 bg-slate-950/90 border border-sky-900/60 rounded-2xl p-4 space-y-3 shadow-lg">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <div className="p-2 bg-sky-950/80 text-sky-400 rounded-xl border border-sky-800/80">
                          <QrCode className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="font-bold text-slate-200 text-xs">QR Code &amp; PDF Label Generator</h4>
                          <p className="text-[11px] text-slate-400">Instantly generate QR codes and download printable PDF sheets for this product or newly added stock</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isExportBusy}
                          aria-busy={isActionActive('label-pdf')}
                          onClick={() => {
                            void runLockedAction('label-pdf', () => {
                              const code = editingProduct.barcode || editingProduct.sku || generateAutoBarcode();
                              if (!editingProduct.sku && !editingProduct.barcode) {
                                setEditingProduct((prev) => (prev ? { ...prev, sku: code, barcode: code } : prev));
                              }
                              printBatchBarcodes(
                                [{ name: editingProduct.name || 'New Product', price: editingProduct.sellingPrice || 0, barcode: code, sku: editingProduct.sku, count: 1 }],
                                `${editingProduct.name || 'Product'} QR Label`,
                                true,
                                safeGetJSON<string>('retail_pos_print_format_id', 'a4_40')
                              );
                            });
                          }}
                          className="bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition shadow-sm cursor-pointer disabled:cursor-not-allowed"
                          title="Download printable PDF QR label for this item"
                        >
                          {isActionActive('label-pdf') ? (
                            <DownProgressLabel text="PDF..." />
                          ) : (
                            <>
                              <Download className="w-3.5 h-3.5" /> Download QR PDF
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isExportBusy}
                          aria-busy={isActionActive('bulk-label-pdf')}
                          onClick={() => {
                            void runLockedAction('bulk-label-pdf', () => {
                              const batchData = products.slice(0, 20).map((p) => ({
                                name: p.name,
                                price: p.sellingPrice,
                                barcode: p.barcode || p.sku || p.id,
                                sku: p.sku,
                                count: 1,
                              }));
                              printBatchBarcodes(
                                batchData,
                                `Inventory Bulk QR Labels (${products.length} Items)`,
                                true,
                                safeGetJSON<string>('retail_pos_print_format_id', 'a4_40')
                              );
                            });
                          }}
                          className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 border border-slate-700 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition shadow-sm cursor-pointer disabled:cursor-not-allowed"
                          title="Print bulk QR PDF sheets for recent inventory products"
                        >
                          {isActionActive('bulk-label-pdf') ? (
                            <DownProgressLabel text="PDF..." />
                          ) : (
                            <>
                              <Layers className="w-3.5 h-3.5 text-sky-400" /> Bulk QR Sheet
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 bg-slate-900/80 px-3 py-2 rounded-xl border border-slate-800 font-mono">
                      <span>QR / SKU: <strong className="text-sky-300">{editingProduct.barcode || editingProduct.sku || 'Will auto-generate on save'}</strong></span>
                      <span>Retail Price: <strong className="text-emerald-400">{formatMoney(editingProduct.sellingPrice || 0)}</strong></span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="sticky bottom-0 z-20 p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-4 border-t border-slate-800 bg-slate-950/95 backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              {showAddToCartOption ? (
                <label className="flex items-center gap-2 text-xs font-bold text-emerald-300 cursor-pointer select-none bg-emerald-950/60 hover:bg-emerald-950/80 border border-emerald-500/40 px-3 py-2 rounded-xl transition">
                  <input
                    type="checkbox"
                    checked={addToCartAfterSave}
                    onChange={(e) => setAddToCartAfterSave(e.target.checked)}
                    className="w-4 h-4 rounded border-emerald-500/60 bg-slate-950 text-emerald-500 focus:ring-emerald-500 cursor-pointer shrink-0"
                  />
                  <ShoppingCart className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Add to current sale cart after saving</span>
                </label>
              ) : (
                <div />
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleExplicitClose}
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
            </div>
          </form>
        </div>
      </div>

      {/* MODAL: AI PRODUCT IMAGE STUDIO */}
      {showImageUI && (
        <ImageGeneratorModal
          isOpen={showImageStudioModal}
          onClose={() => setShowImageStudioModal(false)}
          product={editingProduct as Product}
          allProducts={products}
          onApplyImage={async (_, imgUrl) => {
            const compact = await compressImageDataUrlForCloud(imgUrl).catch(() => imgUrl);
            setEditingProduct((prev) => (prev ? { ...prev, imageUrl: compact } : prev));
          }}
          onBulkApplyImages={(imageMap) => {
            products.forEach((p) => {
              if (imageMap[p.id]) {
                onSaveProduct({ ...p, imageUrl: imageMap[p.id] }, { addToCart: false });
              }
            });
          }}
        />
      )}

      {/* MODAL: ADD NEW SUPPLIER ON THE FLY */}
      {showAddSupplierModal && (
        <div
          className="fixed inset-0 z-[3000] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 pb-24 sm:pb-4 overflow-y-auto animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowAddSupplierModal(false);
            }
          }}
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md max-h-[92dvh] overflow-y-auto shadow-2xl text-slate-100 p-5 pb-32 sm:pb-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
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
              {(supplierDupNotice || duplicateSupplierModalMatch) && (
                <div className="bg-amber-950/90 border border-amber-500/70 rounded-xl p-3 text-xs text-amber-100 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-bold text-amber-200">
                        {duplicateSupplierModalMatch
                          ? `Existing Supplier Found (${duplicateSupplierModalMatch.matchReason})`
                          : 'Duplicate Supplier'}
                      </div>
                      <p className="text-[11px] text-slate-200">
                        {duplicateSupplierModalMatch
                          ? `${duplicateSupplierModalMatch.existingRecord.name} • Phone: ${duplicateSupplierModalMatch.existingRecord.phone || 'N/A'}`
                          : supplierDupNotice}
                      </p>
                    </div>
                    {duplicateSupplierModalMatch && (
                      <button
                        type="button"
                        onClick={() => {
                          const existing = duplicateSupplierModalMatch.existingRecord;
                          setEditingProduct((prev) =>
                            prev ? { ...prev, supplierId: existing.id, supplierName: existing.name } : prev
                          );
                          setShowAddSupplierModal(false);
                          setSupplierDupNotice(null);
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
                    setSupplierDupNotice(null);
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

      {/* MODAL: LIVE CAMERA (Direct Photo Capture OR AI Vision Scanner) */}
      {showLiveCameraModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
            <div
              className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col relative z-[10000]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-800/80 flex items-center justify-between bg-slate-950/50">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                    <Camera className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      {liveCameraMode === 'photo' ? 'Live Camera — Product Photo' : 'Live WebCam AI Vision'}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {liveCameraMode === 'photo'
                        ? 'Direct photo capture — no AI analysis, works offline'
                        : 'Instant scan frame — zero device RAM pressure'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={stopLiveCamera}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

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
                      <div>3. Tap Retry Camera below, or pick a photo directly from Phone Gallery / Browse.</div>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          startLiveCamera(cameraFacingMode, liveCameraMode);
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
                          const mode = liveCameraMode;
                          stopLiveCamera();
                          if (mode === 'ai') {
                            modalAiGalleryInputRef.current?.click();
                          } else {
                            galleryInputRef.current?.click();
                          }
                        }}
                        className="bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs px-3.5 py-2 rounded-xl transition shadow flex items-center gap-1.5 cursor-pointer"
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        Phone Gallery / Browse
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const mode = liveCameraMode;
                          stopLiveCamera();
                          if (mode === 'ai') {
                            modalAiCameraInputRef.current?.click();
                          } else {
                            photoCameraInputRef.current?.click();
                          }
                        }}
                        className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs px-3 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 text-emerald-400" />
                        Device Camera
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                    <div className="absolute inset-0 pointer-events-none border-2 border-emerald-500/40 rounded-2xl m-6 flex items-center justify-center">
                      <div className="w-full max-w-[200px] aspect-square border-2 border-dashed border-emerald-400/70 rounded-xl flex items-center justify-center">
                        {liveCameraMode === 'ai' ? (
                          <Sparkles className="w-6 h-6 text-emerald-400/60 animate-ping" />
                        ) : (
                          <Camera className="w-6 h-6 text-emerald-400/50" />
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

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
                  {liveCameraMode === 'photo' ? (
                    <>
                      <Camera className="w-4 h-4 text-emerald-100" />
                      <span>Capture Photo</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-emerald-200 animate-bounce" />
                      <span>Snap &amp; AI Auto-Scan Product</span>
                    </>
                  )}
                </button>

                {liveCameraMode === 'photo' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      stopLiveCamera();
                      photoCameraInputRef.current?.click();
                    }}
                    title="Open phone camera app directly"
                    className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 p-3 rounded-2xl transition text-xs font-bold cursor-pointer hidden sm:flex items-center gap-1.5"
                  >
                    <Smartphone className="w-4 h-4 text-sky-400" />
                    <span>Phone Cam</span>
                  </button>
                )}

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

      {/* Hidden File Inputs */}
      <input
        type="file"
        ref={galleryInputRef}
        accept="image/*"
        className="hidden"
        onChange={handlePhotoSelected}
      />
      <input
        type="file"
        ref={photoCameraInputRef}
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handlePhotoSelected}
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

      {/* Explicit Floating AI Error / Offline / Retry Toast */}
      {aiIdentifyError && !isAiIdentifying && !aiToastDismissed &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="alert"
            className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[320] w-[calc(100%-2rem)] max-w-md bg-slate-900 border border-rose-500/60 text-rose-100 rounded-2xl p-3.5 shadow-2xl flex items-start gap-3 text-xs"
          >
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0 space-y-2">
              <p className="leading-relaxed break-words">{aiIdentifyError}</p>
              {lastFailedScanRef.current && (
                <button
                  type="button"
                  onClick={handleRetryFailedAiScan}
                  disabled={aiCooldownSeconds > 0 || isAiIdentifying}
                  className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{aiCooldownSeconds > 0 ? `Retry in ${aiCooldownSeconds}s` : 'Retry Scan'}</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setAiToastDismissed(true)}
              aria-label="Dismiss scan error toast"
              className="text-slate-400 hover:text-white p-0.5 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>,
          document.body
        )}
    </>
  );
};
