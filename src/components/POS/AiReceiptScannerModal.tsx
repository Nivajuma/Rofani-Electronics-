import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Camera,
  X,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ShoppingBag,
  Plus,
  Minus,
  Check,
  Zap,
  Image as ImageIcon,
  Loader2,
  Scan,
  Tag,
  PackagePlus,
  Edit2,
  Save,
  Boxes,
  Barcode,
  Trash2,
  Layers,
  ArrowRight
} from 'lucide-react';
import { Product } from '../../types';
import { optimizeImageFile, optimizeImageDataUrl, captureResizedVideoFrame } from '../../utils/imageOptimizer';
import {
  formatFriendlyAiError,
  isRateLimitTextOrStatus,
  parseAiHttpResponse,
  RATE_LIMIT_SCANNER_MESSAGE,
} from '../../utils/aiErrorHandling';
import { getSharedAudioContext } from '../../utils/uiFeedback';
import { loadCachedProductsFromIDB } from '../../utils/receiptMatcher';
import { findDuplicateProduct } from '../../utils/deduplicate';
import { useCurrency } from '../../utils/currency';

export interface ScannedNewItem {
  id: string;
  detectedName: string;
  quantity: number;
  suggestedPriceKSh: number;
  suggestedCostKSh: number;
  category: string;
  subcategory?: string;
  sizeCapacity?: string;
  unit: string;
  suggestedSku: string;
  suggestedBarcode: string;
  description: string;
  imageUrl?: string;
  selected: boolean;
  isEditing: boolean;
  stockToAdd: number;
  isAdded: boolean;
}

interface DetectedItem {
  product: Product;
  quantity: number;
  confidence: number;
  selected: boolean;
}

interface AiReceiptScannerModalProps {
  products: Product[];
  categories?: any[];
  onAddItemsToReceipt: (itemsToAdd: { product: Product; quantity: number }[]) => void;
  onAddNewProduct?: (product: Product, andAddToCart?: boolean, quantity?: number) => void;
  onBatchAddNewProducts?: (newProducts: { product: Product; quantity: number }[], andAddToCart?: boolean) => void;
  onClose: () => void;
}

export const AiReceiptScannerModal: React.FC<AiReceiptScannerModalProps> = ({
  products,
  categories = [],
  onAddItemsToReceipt,
  onAddNewProduct,
  onBatchAddNewProducts,
  onClose,
}) => {
  const { symbol, formatMoney } = useCurrency();
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [detectedItems, setDetectedItems] = useState<DetectedItem[]>([]);
  const [scannedNewItems, setScannedNewItems] = useState<ScannedNewItem[]>([]);
  const [summaryNote, setSummaryNote] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [autoAddDirectly, setAutoAddDirectly] = useState(true);
  const [addedSuccessMessage, setAddedSuccessMessage] = useState<string | null>(null);
  const [showManualNewItemForm, setShowManualNewItemForm] = useState(false);

  // Manual new item state
  const [manualName, setManualName] = useState('');
  const [manualPrice, setManualPrice] = useState<number>(1000);
  const [manualCost, setManualCost] = useState<number>(700);
  const [manualCategory, setManualCategory] = useState<string>('Electronics');
  const [manualQty, setManualQty] = useState<number>(1);
  const [manualStock, setManualStock] = useState<number>(10);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scanInFlightRef = useRef(false);
  const scanAbortControllerRef = useRef<AbortController | null>(null);
  const scanCancelledRef = useRef(false);
  const scanRunIdRef = useRef(0);
  const autoCloseTimerRef = useRef<number | null>(null);
  const lastScanTapRef = useRef(0);
  const isMountedRef = useRef(true);

  const abortActiveScan = () => {
    scanCancelledRef.current = true;
    scanRunIdRef.current += 1;
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
    const ctrl = scanAbortControllerRef.current;
    scanAbortControllerRef.current = null;
    if (ctrl) {
      try {
        ctrl.abort();
      } catch {}
    }
    scanInFlightRef.current = false;
    if (isMountedRef.current) {
      setIsAnalyzing(false);
    }
  };

  const handleCloseModal = () => {
    abortActiveScan();
    stopCamera();
    onClose();
  };

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setTimeout(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownSeconds]);

  // Unique category names list for category dropdowns
  const availableCategories = React.useMemo(() => {
    const set = new Set<string>();
    categories.forEach((c) => {
      const name = typeof c === 'string' ? c : c.name;
      if (name) set.add(name);
    });
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    // Add default fallbacks if empty
    ['Electronics', 'Clothing & Boutique', 'Mobile Accessories', 'Footwear', 'Beauty & Cosmetics', 'Groceries'].forEach(
      (cat) => set.add(cat)
    );
    return Array.from(set);
  }, [categories, products]);

  // Audio register confirmation chime & haptic feedback
  const triggerAudioFeedback = () => {
    try {
      const ctx = getSharedAudioContext();
      if (ctx) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1046, ctx.currentTime); // C6 bell tone
        gain.gain.setValueAtTime(0.25, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
      }
    } catch (_) {}

    if ('vibrate' in navigator) {
      try {
        navigator.vibrate([100, 50, 100]);
      } catch (_) {}
    }
  };

  // Start phone camera feed
  const startCamera = async () => {
    try {
      setCameraError(null);
      stopCamera();

      if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('DEVICE_UNSUPPORTED');
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode,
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

      if (!isMountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current?.play().catch(() => {});
        };
        await videoRef.current.play().catch(() => {});
        if (isMountedRef.current) {
          setCameraActive(true);
        }
      }
    } catch (err: any) {
      if (!isMountedRef.current) return;
      console.warn('Camera stream error:', err);
      setCameraActive(false);
      let msg = 'Could not access phone camera for AI scan. Please pick from photo gallery.';
      const errName = err?.name || '';
      const errMsg = String(err?.message || '');

      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || errMsg.toLowerCase().includes('denied')) {
        msg = 'Camera permission was denied. Please allow camera access in browser site settings or pick from gallery.';
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError' || errMsg.toLowerCase().includes('not found')) {
        msg = 'No camera or video capture hardware found on this system. Please upload a receipt photo from gallery.';
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        msg = 'Camera is currently in use by another app or browser tab. Please close other camera apps and retry.';
      } else if (errMsg === 'DEVICE_UNSUPPORTED' || errName === 'TypeError') {
        msg = 'Camera streaming is not supported on this device/browser. Please pick an image from your gallery.';
      }
      setCameraError(msg);
    }
  };

  // Stop camera stream
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    isMountedRef.current = true;
    startCamera();
    return () => {
      isMountedRef.current = false;
      abortActiveScan();
      stopCamera();
    };
  }, [facingMode]);

  // Capture frame from video stream
  const handleCaptureFromCamera = () => {
    if (!videoRef.current) return;
    try {
      const base64 = captureResizedVideoFrame(videoRef.current, 1024, 0.75);
      if (!base64) {
        setScanError('Camera is still focusing/loading. Please wait a second and tap capture again.');
        return;
      }
      setCapturedImage(base64);
      analyzeImageWithAi(base64);
    } catch (err) {
      console.error('Frame capture error:', err);
    }
  };

  // Handle uploaded/picked photo
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const optimized = await optimizeImageFile(file, 1024, 0.75);
      if (optimized) {
        setCapturedImage(optimized);
        analyzeImageWithAi(optimized);
        return;
      }
    } catch (_) {
      // Fallback to direct read if canvas optimization fails
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        const compressed = await optimizeImageDataUrl(base64, 1024, 0.75);
        setCapturedImage(compressed);
        analyzeImageWithAi(compressed);
      }
    };
    reader.readAsDataURL(file);
  };

  // Call Gemini multimodal vision endpoint to identify items and match local catalog (0 Firestore reads/writes)
  const analyzeImageWithAi = async (base64Image: string) => {
    const now = Date.now();
    if (!base64Image) return;
    if (scanInFlightRef.current || isAnalyzing) {
      setScanError('Scan already in progress. Please wait or tap Cancel Scan.');
      return;
    }
    if (cooldownSeconds > 0) {
      setScanError(`Please wait ${cooldownSeconds}s before scanning again.`);
      return;
    }
    if (now - lastScanTapRef.current < 800) return;

    lastScanTapRef.current = now;
    const runId = ++scanRunIdRef.current;
    scanCancelledRef.current = false;
    scanInFlightRef.current = true;
    setIsAnalyzing(true);
    setDetectedItems([]);
    setScannedNewItems([]);
    setSummaryNote(null);
    setScanError(null);
    setAddedSuccessMessage(null);

    const controller = new AbortController();
    scanAbortControllerRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30000);

    try {
      // Read ONLY local in-memory + IndexedDB product cache (0 Firestore reads)
      const idbProducts = await loadCachedProductsFromIDB();
      if (!isMountedRef.current || scanCancelledRef.current || scanRunIdRef.current !== runId) return;
      const localPoolMap = new Map<string, Product>();
      for (const p of products) {
        if (p?.id) localPoolMap.set(p.id, p);
      }
      for (const p of idbProducts) {
        if (p?.id && !localPoolMap.has(p.id)) localPoolMap.set(p.id, p);
      }
      const localCatalog = Array.from(localPoolMap.values());

      const payload = {
        imageBase64: base64Image,
        storeCategories: availableCategories,
        productsCatalog: localCatalog.map((p) => ({
          id: p.id,
          name: p.name,
          sku: p.sku,
          barcode: p.barcode,
          sellingPrice: p.sellingPrice,
          category: p.category,
          stockQuantity: p.stockQuantity,
          unit: p.unit,
        })),
      };

      const res = await fetch('/api/ai/scan-receipt-items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!isMountedRef.current || scanCancelledRef.current || scanRunIdRef.current !== runId) return;

      const parsed = await parseAiHttpResponse<any>(
        res,
        `Server returned HTTP ${res.status}`,
        RATE_LIMIT_SCANNER_MESSAGE
      );
      if (!isMountedRef.current || scanCancelledRef.current || scanRunIdRef.current !== runId) return;
      if (!parsed.ok || !parsed.data) {
        if (parsed.isRateLimited) {
          setCooldownSeconds(5);
        }
        throw new Error(parsed.errorMessage);
      }
      const data = parsed.data;

      const rawMatches: any[] = data.matchedItems || [];
      const rawUnmatched: any[] = data.unmatchedItems || [];

      // 1. Link matched items with existing local IndexedDB/in-memory product catalog (0 Firestore reads)
      const matchedWithProducts: DetectedItem[] = [];
      rawMatches.forEach((m) => {
        const prod = localCatalog.find((p) => p.id === m.productId);
        if (prod) {
          matchedWithProducts.push({
            product: prod,
            quantity: Math.max(1, m.quantity || 1),
            confidence: m.confidence || 0.85,
            selected: true,
          });
        }
      });

      // 2. Parse unmatched items as new items ready to be added into inventory & receipt
      const newItemsParsed: ScannedNewItem[] = rawUnmatched
        .filter((u: any) => (u?.detectedName || u?.name || '').trim().length > 0)
        .map((u: any, idx: number) => {
          const parsedPrice = Number(u.suggestedPriceKSh);
          const estPrice = Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.round(parsedPrice) : 0;
          const parsedCost = Number(u.suggestedCostKSh);
          const estCost = Number.isFinite(parsedCost) && parsedCost > 0
            ? Math.round(parsedCost)
            : (estPrice > 0 ? Math.round(estPrice * 0.72) : 0);
          const detectedQty = Math.max(1, Number(u.quantity) || 1);
          const category = (u.category && String(u.category).trim()) || availableCategories[0] || 'Electronics';
          const catPrefix = category.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'GEN');
          const sku = (u.suggestedSku || `ROF-${catPrefix}-${Math.floor(1000 + Math.random() * 9000)}`).toUpperCase();
          const barcode = (u.suggestedBarcode || `${Math.floor(6164000000000 + Math.random() * 900000000000)}`).replace(/[^0-9A-Za-z\-]/g, '');

          const cleanName = (u.detectedName || u.name || '').trim();
          const cleanDesc = (u.description || '').trim() || `${cleanName} (${category} - ${u.subcategory || 'General'}).`;

          return {
            id: `new_scanned_${Date.now()}_${idx}`,
            detectedName: cleanName,
            quantity: detectedQty,
            suggestedPriceKSh: estPrice,
            suggestedCostKSh: estCost,
            category,
            subcategory: u.subcategory || 'General',
            sizeCapacity: u.sizeCapacity || 'Standard',
            unit: u.unit || 'pcs',
            suggestedSku: sku,
            suggestedBarcode: barcode,
            description: cleanDesc,
            imageUrl: base64Image || capturedImage || '',
            selected: true,
            isEditing: false,
            stockToAdd: Math.max(detectedQty * 5, 10),
            isAdded: false,
          };
        });

      setDetectedItems(matchedWithProducts);
      setScannedNewItems(newItemsParsed);
      setSummaryNote(data.summaryNote || null);

      // If user enabled "Auto-Add Directly to Receipt" and items were found:
      if (autoAddDirectly && matchedWithProducts.length > 0) {
        triggerAudioFeedback();
        const itemsToAdd = matchedWithProducts.map((i) => ({
          product: i.product,
          quantity: i.quantity,
        }));
        onAddItemsToReceipt(itemsToAdd);

        const totalQty = itemsToAdd.reduce((sum, item) => sum + item.quantity, 0);

        if (newItemsParsed.length === 0) {
          // No new items to review, celebrate and close smoothly
          setAddedSuccessMessage(`Added ${totalQty} item(s) directly to sales receipt! Closing...`);
          autoCloseTimerRef.current = window.setTimeout(() => {
            autoCloseTimerRef.current = null;
            if (isMountedRef.current) {
              handleCloseModal();
            }
          }, 1200);
        } else {
          // There are also NEW items that need adding! Keep modal open and notify
          setAddedSuccessMessage(`Added ${totalQty} matched item(s) to receipt. ⚡ Review & add the ${newItemsParsed.length} new item(s) below!`);
        }
      }
    } catch (err: any) {
      if (
        !isMountedRef.current ||
        scanCancelledRef.current ||
        scanRunIdRef.current !== runId ||
        (err?.name === 'AbortError' && !timedOut)
      ) {
        return;
      }
      const msg = String(err?.message || '');
      if (isRateLimitTextOrStatus(undefined, msg)) {
        setCooldownSeconds(5);
        setScanError(RATE_LIMIT_SCANNER_MESSAGE);
      } else if (err?.name === 'AbortError' && timedOut) {
        setScanError('AI receipt scan timed out. Tap Retry or enter items manually.');
      } else {
        setScanError(
          formatFriendlyAiError(
            err,
            'Could not identify items. Please ensure good lighting and try again.',
            undefined,
            RATE_LIMIT_SCANNER_MESSAGE
          )
        );
      }
      console.warn('AI receipt scan notice:', msg || err);
    } finally {
      window.clearTimeout(timeoutId);
      if (scanAbortControllerRef.current === controller) {
        scanAbortControllerRef.current = null;
        scanInFlightRef.current = false;
        if (isMountedRef.current) {
          setIsAnalyzing(false);
        }
      }
    }
  };

  // Convert a ScannedNewItem into a complete Product entity
  const buildProductFromScanned = (item: ScannedNewItem): Product => {
    const timestamp = new Date().toISOString();
    let cleanName = (item.detectedName || '').trim();
    if (!cleanName || /^scanned\s*item/i.test(cleanName) || /^unknown\s*product/i.test(cleanName)) {
      cleanName = `${item.category || 'General'} Item #${item.suggestedSku?.slice(-4) || Math.floor(100 + Math.random() * 900)}`;
    }

    let cleanDesc = (item.description || '').trim();
    if (!cleanDesc || cleanDesc.toLowerCase() === cleanName.toLowerCase()) {
      cleanDesc = `${cleanName} (${item.category || 'General'}). Scanned from photo on ${new Date().toLocaleDateString()}.`;
    }

    const assignedImage = item.imageUrl || capturedImage || '';

    return {
      id: `prod_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
      name: cleanName,
      sku: item.suggestedSku?.trim() || `ROF-NEW-${Math.floor(1000 + Math.random() * 9000)}`,
      barcode: item.suggestedBarcode?.trim() || `${Math.floor(6164000000000 + Math.random() * 900000000000)}`,
      category: item.category || 'General',
      subcategory: item.subcategory || 'General',
      sizeCapacity: item.sizeCapacity || 'Standard',
      description: cleanDesc,
      costPrice: Math.max(0, item.suggestedCostKSh || 0),
      sellingPrice: Math.max(1, item.suggestedPriceKSh || 100),
      stockQuantity: Math.max(1, item.stockToAdd || item.quantity * 5 || 10),
      minStockAlert: 3,
      unit: item.unit || 'pcs',
      supplierId: 'direct_wholesale',
      supplierName: 'Direct Wholesale',
      imageUrl: assignedImage,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  };

  // Add a single new item to catalog and optionally to receipt cart
  const handleAddNewItem = (itemId: string, andAddToCart: boolean = true) => {
    const targetItem = scannedNewItems.find((i) => i.id === itemId);
    if (!targetItem || targetItem.isAdded) return;

    triggerAudioFeedback();
    const newProduct = buildProductFromScanned(targetItem);
    const existingMatch = findDuplicateProduct(newProduct, products);

    if (existingMatch) {
      const existing = existingMatch.existingProduct;
      if (andAddToCart && existing.stockQuantity > 0) {
        onAddItemsToReceipt([{ product: existing, quantity: targetItem.quantity }]);
      }
      setScannedNewItems((prev) =>
        prev.map((i) => (i.id === itemId ? { ...i, isAdded: true, isEditing: false } : i))
      );
      setAddedSuccessMessage(
        existing.stockQuantity > 0 && andAddToCart
          ? `Matched existing item "${existing.name}" (${existingMatch.matchReason}) — added to sales receipt instead of creating a duplicate!`
          : `Blocked duplicate: "${existing.name}" already exists in store inventory (${existingMatch.matchReason}).`
      );
      return;
    }

    if (onAddNewProduct) {
      onAddNewProduct(newProduct, andAddToCart, targetItem.quantity);
    } else if (andAddToCart) {
      onAddItemsToReceipt([{ product: newProduct, quantity: targetItem.quantity }]);
    }

    setScannedNewItems((prev) =>
      prev.map((i) => (i.id === itemId ? { ...i, isAdded: true, isEditing: false } : i))
    );

    setAddedSuccessMessage(
      `✨ Added "${newProduct.name}" to store inventory${andAddToCart ? ' & sales receipt' : ''}!`
    );
  };

  // Add ALL selected new items to catalog and optionally to receipt cart
  const handleBatchAddAllNewItems = (andAddToCart: boolean = true) => {
    const pendingNewItems = scannedNewItems.filter((i) => i.selected && !i.isAdded);
    if (pendingNewItems.length === 0) return;

    triggerAudioFeedback();
    const preparedProducts = pendingNewItems.map((item) => ({
      product: buildProductFromScanned(item),
      quantity: item.quantity,
    }));

    const uniqueNewProducts: { product: Product; quantity: number }[] = [];
    const matchedExistingForCart: { product: Product; quantity: number }[] = [];
    let skippedDupCount = 0;
    const acceptedCatalog: Product[] = [...products];

    preparedProducts.forEach((entry) => {
      const dup = findDuplicateProduct(entry.product, acceptedCatalog);
      if (dup) {
        skippedDupCount += 1;
        if (andAddToCart && dup.existingProduct.stockQuantity > 0) {
          matchedExistingForCart.push({ product: dup.existingProduct, quantity: entry.quantity });
        }
      } else {
        acceptedCatalog.push(entry.product);
        uniqueNewProducts.push(entry);
      }
    });

    if (uniqueNewProducts.length > 0) {
      if (onBatchAddNewProducts) {
        onBatchAddNewProducts(uniqueNewProducts, andAddToCart);
      } else if (onAddNewProduct) {
        uniqueNewProducts.forEach(({ product, quantity }) => {
          onAddNewProduct(product, andAddToCart, quantity);
        });
      } else if (andAddToCart) {
        onAddItemsToReceipt(uniqueNewProducts);
      }
    }

    if (andAddToCart && matchedExistingForCart.length > 0 && !onBatchAddNewProducts) {
      onAddItemsToReceipt(matchedExistingForCart);
    } else if (andAddToCart && matchedExistingForCart.length > 0 && uniqueNewProducts.length === 0) {
      onAddItemsToReceipt(matchedExistingForCart);
    }

    const addedIds = new Set(pendingNewItems.map((i) => i.id));
    setScannedNewItems((prev) =>
      prev.map((i) => (addedIds.has(i.id) ? { ...i, isAdded: true, isEditing: false } : i))
    );

    if (skippedDupCount > 0 && uniqueNewProducts.length === 0) {
      setAddedSuccessMessage(
        `Blocked ${skippedDupCount} duplicate item(s) already in store catalog.${andAddToCart && matchedExistingForCart.length > 0 ? ` Added ${matchedExistingForCart.length} existing item(s) to receipt.` : ''}`
      );
    } else if (skippedDupCount > 0) {
      setAddedSuccessMessage(
        `✨ Added ${uniqueNewProducts.length} new product(s); skipped ${skippedDupCount} duplicate(s) already in store.`
      );
    } else {
      setAddedSuccessMessage(
        `✨ Added ${uniqueNewProducts.length} new product(s) to store catalog${andAddToCart ? ' & sales receipt' : ''}!`
      );
    }
  };

  // Toggle selection of a detected matched catalog item
  const toggleItemSelection = (index: number) => {
    setDetectedItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, selected: !item.selected } : item))
    );
  };

  // Adjust detected matched quantity
  const updateMatchedQuantity = (index: number, delta: number) => {
    setDetectedItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const newQty = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQty };
      })
    );
  };

  // Update fields on a scanned new item
  const updateScannedNewItem = (id: string, updates: Partial<ScannedNewItem>) => {
    setScannedNewItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, ...updates } : i))
    );
  };

  // Remove a scanned new item from the list
  const removeScannedNewItem = (id: string) => {
    setScannedNewItems((prev) => prev.filter((i) => i.id !== id));
  };

  // Manual addition of an item that was missed on the receipt
  const handleAddManualCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;

    const catPrefix = manualCategory.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'GEN');
    const cleanManualName = manualName.trim();
    const newItem: ScannedNewItem = {
      id: `manual_${Date.now()}`,
      detectedName: cleanManualName,
      quantity: Math.max(1, manualQty),
      suggestedPriceKSh: Math.max(1, manualPrice),
      suggestedCostKSh: Math.max(0, manualCost),
      category: manualCategory,
      unit: 'pcs',
      suggestedSku: `ROF-${catPrefix}-${Math.floor(1000 + Math.random() * 9000)}`,
      suggestedBarcode: `${Math.floor(6164000000000 + Math.random() * 900000000000)}`,
      description: `${cleanManualName} (${manualCategory}). Manually entered item on ${new Date().toLocaleDateString()}.`,
      imageUrl: capturedImage || '',
      selected: true,
      isEditing: false,
      stockToAdd: Math.max(manualStock, manualQty),
      isAdded: false,
    };

    setScannedNewItems((prev) => [newItem, ...prev]);
    setManualName('');
    setManualPrice(1000);
    setManualCost(700);
    setManualQty(1);
    setManualStock(10);
    setShowManualNewItemForm(false);
  };

  // Manual Add All Selected Matched Items to Receipt
  const handleConfirmAddSelectedMatched = () => {
    const selected = detectedItems.filter((i) => i.selected);
    if (selected.length === 0) return;

    triggerAudioFeedback();
    const itemsToAdd = selected.map((i) => ({
      product: i.product,
      quantity: i.quantity,
    }));

    onAddItemsToReceipt(itemsToAdd);
    const totalQty = itemsToAdd.reduce((sum, item) => sum + item.quantity, 0);
    setAddedSuccessMessage(`Added ${totalQty} item(s) to sales receipt!`);
  };

  // Reset to take another photo
  const handleRetake = () => {
    setCapturedImage(null);
    setDetectedItems([]);
    setScannedNewItems([]);
    setSummaryNote(null);
    setScanError(null);
    setAddedSuccessMessage(null);
    setShowManualNewItemForm(false);
    startCamera();
  };

  const selectedMatchedCount = detectedItems.filter((i) => i.selected).length;
  const totalAmountMatchedSelected = detectedItems
    .filter((i) => i.selected)
    .reduce((sum, i) => sum + i.product.sellingPrice * i.quantity, 0);

  const pendingNewItems = scannedNewItems.filter((i) => !i.isAdded);
  const selectedPendingNewCount = pendingNewItems.filter((i) => i.selected).length;

  return (
    <div className="fixed inset-0 z-[125] bg-slate-950/85 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
      <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden text-slate-100 flex flex-col h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[94dvh]">
        {/* Header */}
        <div className="sticky top-0 z-20 flex items-center justify-between p-3.5 sm:p-4 border-b border-slate-800 bg-slate-950/95 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center border border-purple-500/30">
              <Sparkles className="w-4 h-4 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="font-bold text-slate-100 text-sm">AI Receipt & Item Scanner</h3>
                <span className="bg-purple-950 border border-purple-800 text-purple-300 text-[10px] font-mono px-1.5 py-0.2 rounded font-bold">
                  Gemini Vision
                </span>
              </div>
              <p className="text-[10px] text-slate-400">
                Scan receipts, bills, invoices or counter goods • Auto-adds existing & brand new items
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {!capturedImage && (
              <button
                type="button"
                onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
                title="Switch Camera (Back/Front)"
                className="p-2 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleCloseModal}
              className="p-2 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-3.5 sm:p-4 pb-32 sm:pb-4 space-y-3.5 overflow-y-auto flex-1 min-h-0">
          {/* Viewport: Live Camera or Captured Image */}
          {!capturedImage ? (
            <div className="relative bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 aspect-[4/3] flex items-center justify-center shadow-inner">
              <video
                ref={videoRef}
                playsInline
                autoPlay
                muted
                className="w-full h-full object-cover"
              />

              {/* Reticle & AI Scanning Beam */}
              {cameraActive && (
                <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-purple-300 bg-slate-950/85 px-2.5 py-1 rounded-full border border-purple-500/40 flex items-center gap-1.5 shadow-sm">
                      <Sparkles className="w-3 h-3 text-amber-300 animate-spin" />
                      Hold over paper receipt, order list or counter goods
                    </span>
                    <span className="text-[10px] text-slate-400 bg-slate-950/85 px-2 py-0.5 rounded border border-slate-800 font-mono">
                      {facingMode === 'environment' ? 'Rear Camera' : 'Front Camera'}
                    </span>
                  </div>

                  {/* Center reticle */}
                  <div className="relative w-[85%] max-w-[340px] h-40 mx-auto border-2 border-dashed border-purple-500/50 rounded-2xl bg-purple-950/10 flex items-center justify-center">
                    <div className="absolute inset-x-4 top-1/2 h-0.5 bg-gradient-to-r from-transparent via-purple-400 to-transparent shadow-[0_0_12px_rgba(168,85,247,0.9)] animate-pulse" />
                  </div>

                  <div className="text-center">
                    <span className="text-[10px] text-slate-300 bg-slate-950/85 px-3 py-1 rounded-lg border border-slate-800">
                      💡 Supports multiple items, supplier receipts, price tags & handwritten lists
                    </span>
                  </div>
                </div>
              )}

              {/* Camera Error Notice */}
              {cameraError && (
                <div className="absolute inset-0 bg-slate-950 p-4 text-center flex flex-col items-center justify-center space-y-2 z-10">
                  <AlertCircle className="w-8 h-8 text-amber-400" />
                  <p className="text-xs font-bold text-slate-100">Camera Feed Notice</p>
                  <p className="text-[11px] text-slate-400 max-w-xs">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-1.5 shadow-sm mt-2 cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" /> Pick Receipt Photo from Gallery
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="relative bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 aspect-[16/9] flex items-center justify-center shadow-inner">
              <img
                src={capturedImage}
                alt="Captured receipt / items"
                className="w-full h-full object-cover"
              />
              {isAnalyzing && (
                <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-center p-4">
                  <Loader2 className="w-8 h-8 text-purple-400 animate-spin" />
                  <p className="text-xs font-bold text-white">Gemini AI is reading receipt & items...</p>
                  <p className="text-[11px] text-slate-400">Checking local cache only (0 Firestore reads)</p>
                  <button
                    type="button"
                    onClick={abortActiveScan}
                    className="mt-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs cursor-pointer transition"
                  >
                    Cancel Scan
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Quick Capture Buttons */}
          {!capturedImage && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isAnalyzing || cooldownSeconds > 0}
                onClick={handleCaptureFromCamera}
                className="flex-1 bg-gradient-to-r from-purple-600 via-indigo-600 to-sky-600 hover:from-purple-500 hover:to-sky-500 active:scale-95 disabled:opacity-50 text-white font-extrabold py-3 px-4 rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-purple-600/30 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>
                  {cooldownSeconds > 0
                    ? `Please wait (${cooldownSeconds}s)...`
                    : '📸 Snap & Scan Receipt with AI'}
                </span>
              </button>

              <button
                type="button"
                disabled={isAnalyzing || cooldownSeconds > 0}
                onClick={() => fileInputRef.current?.click()}
                title="Choose receipt image from phone gallery"
                className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 hover:text-white p-3 rounded-xl border border-slate-700 transition shrink-0 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
              </button>
              <input
                type="file"
                accept="image/*"
                ref={fileInputRef}
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          )}

          {/* Direct Auto-Add Toggle */}
          <div className="flex items-center justify-between bg-slate-950/60 p-2.5 rounded-xl border border-slate-800 text-xs">
            <div className="flex items-center gap-2">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span className="font-semibold text-slate-300">Auto-Add Matched Items to Receipt</span>
            </div>
            <button
              type="button"
              onClick={() => setAutoAddDirectly(!autoAddDirectly)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                autoAddDirectly
                  ? 'bg-purple-950 text-purple-300 border-purple-800 font-extrabold'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
            >
              {autoAddDirectly ? 'Auto-Add: ON' : 'Review First: ON'}
            </button>
          </div>

          {/* Success Banner */}
          {addedSuccessMessage && (
            <div className="bg-emerald-950/80 border border-emerald-500/60 text-emerald-200 text-xs p-3 rounded-xl flex items-center gap-2 font-bold animate-in fade-in duration-200">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <span className="flex-1">{addedSuccessMessage}</span>
            </div>
          )}

          {/* Results Section */}
          {capturedImage && !isAnalyzing && (
            <div className="space-y-4 pt-1">
              {/* Error Notice */}
              {scanError && (
                <div className="bg-rose-950/85 border border-rose-500/60 p-3 rounded-xl text-xs text-rose-200 flex items-start justify-between gap-2.5 shadow-sm">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 min-w-0">
                      <p className="font-bold text-rose-100">AI Receipt Scan Notice</p>
                      <p className="text-[11px] leading-relaxed text-rose-200/90">{scanError}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isAnalyzing || cooldownSeconds > 0}
                    onClick={() => analyzeImageWithAi(capturedImage)}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-100 font-bold text-[11px] disabled:opacity-50 shrink-0 transition cursor-pointer"
                  >
                    {cooldownSeconds > 0 ? `Retry in ${cooldownSeconds}s` : 'Retry'}
                  </button>
                </div>
              )}

              {/* Summary note */}
              {summaryNote && (
                <div className="bg-slate-950/70 border border-slate-800 p-2.5 rounded-xl text-xs text-slate-300 flex items-start gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                  <p className="text-[11px] leading-relaxed">{summaryNote}</p>
                </div>
              )}

              {/* SECTION 1: NEW ITEMS DETECTED (READY TO ADD TO STORE & RECEIPT) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                      <PackagePlus className="w-3.5 h-3.5" />
                    </span>
                    <div>
                      <h4 className="font-bold text-xs text-slate-100 flex items-center gap-1.5">
                        <span>New Items Detected from Receipt</span>
                        <span className="bg-emerald-950 border border-emerald-800 text-emerald-300 text-[10px] font-mono px-1.5 py-0.2 rounded font-bold">
                          {scannedNewItems.length}
                        </span>
                      </h4>
                      <p className="text-[10px] text-slate-400">
                        Items found on receipt that aren't in catalog yet. Tap to add them into store inventory & receipt!
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowManualNewItemForm(!showManualNewItemForm)}
                    className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 bg-slate-800/80 hover:bg-slate-800 px-2 py-1 rounded-lg border border-slate-700 transition flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Manual Add</span>
                  </button>
                </div>

                {/* Manual Add Custom Product Form Drawer */}
                {showManualNewItemForm && (
                  <form
                    onSubmit={handleAddManualCustomItem}
                    className="p-3 bg-slate-950 border border-sky-500/40 rounded-2xl space-y-2.5 animate-in fade-in duration-150"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-sky-300 border-b border-slate-800 pb-1.5">
                      <span>Add Unmatched Item from Receipt</span>
                      <button
                        type="button"
                        onClick={() => setShowManualNewItemForm(false)}
                        className="text-slate-400 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">Item Name *</label>
                        <input
                          type="text"
                          required
                          value={manualName}
                          onChange={(e) => setManualName(e.target.value)}
                          placeholder="e.g. Type-C Fast Cable 2m"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">Category</label>
                        <select
                          value={manualCategory}
                          onChange={(e) => setManualCategory(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                        >
                          {availableCategories.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">Sell Price ({symbol})</label>
                          <input
                            type="number"
                            min="1"
                            value={manualPrice}
                            onChange={(e) => setManualPrice(Number(e.target.value))}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-emerald-400 font-mono font-bold"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">Cost Price ({symbol})</label>
                          <input
                            type="number"
                            min="0"
                            value={manualCost}
                            onChange={(e) => setManualCost(Number(e.target.value))}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-300 font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">Receipt Qty</label>
                          <input
                            type="number"
                            min="1"
                            value={manualQty}
                            onChange={(e) => setManualQty(Number(e.target.value))}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">Initial Stock</label>
                          <input
                            type="number"
                            min="1"
                            value={manualStock}
                            onChange={(e) => setManualStock(Number(e.target.value))}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        className="bg-sky-600 hover:bg-sky-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs transition flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Item to List</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Scanned New Items List */}
                {scannedNewItems.length === 0 ? (
                  <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-3 text-center text-xs text-slate-500">
                    No new unmatched items detected. All items on receipt matched existing catalog products!
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {scannedNewItems.map((item) => {
                      const profitMargin =
                        item.suggestedPriceKSh > 0
                          ? Math.round(
                              ((item.suggestedPriceKSh - item.suggestedCostKSh) / item.suggestedPriceKSh) * 100
                            )
                          : 0;

                      return (
                        <div
                          key={item.id}
                          className={`p-3 rounded-xl border transition ${
                            item.isAdded
                              ? 'bg-emerald-950/20 border-emerald-800/40 text-emerald-300'
                              : item.isEditing
                              ? 'bg-slate-950 border-purple-500/60 shadow-lg'
                              : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          {/* Normal View */}
                          {!item.isEditing ? (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <div className="flex items-start gap-2.5 min-w-0">
                                {!item.isAdded ? (
                                  <input
                                    type="checkbox"
                                    checked={item.selected}
                                    onChange={(e) =>
                                      updateScannedNewItem(item.id, { selected: e.target.checked })
                                    }
                                    className="w-4 h-4 mt-0.5 rounded text-purple-600 focus:ring-0 cursor-pointer shrink-0"
                                  />
                                ) : (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                                )}

                                {/* Scanned Image Thumbnail */}
                                {(item.imageUrl || capturedImage) && (
                                  <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-slate-700 bg-slate-900 shrink-0">
                                    <img
                                      src={item.imageUrl || capturedImage!}
                                      alt={item.detectedName}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                )}

                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-bold text-xs text-white truncate max-w-xs">
                                      {item.detectedName}
                                    </span>
                                    <span className="bg-slate-800 text-slate-300 text-[9px] px-1.5 py-0.2 rounded border border-slate-700">
                                      {item.category}
                                    </span>
                                    {item.isAdded && (
                                      <span className="bg-emerald-950 border border-emerald-800 text-emerald-300 text-[9px] font-bold px-1.5 py-0.2 rounded">
                                        ✓ Added to Store
                                      </span>
                                    )}
                                  </div>

                                  {/* Distinct Description Field */}
                                  {item.description && (
                                    <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5 font-normal">
                                      {item.description}
                                    </p>
                                  )}

                                  <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400 font-mono flex-wrap">
                                    <span className="text-emerald-400 font-bold">
                                      Sell: {formatMoney(item.suggestedPriceKSh)}
                                    </span>
                                    <span>•</span>
                                    <span>Cost: {formatMoney(item.suggestedCostKSh)}</span>
                                    <span>•</span>
                                    <span className="text-amber-300 font-sans text-[10px]">
                                      {profitMargin}% margin
                                    </span>
                                    <span>•</span>
                                    <span className="text-slate-300 font-sans text-[10px]">
                                      Receipt: <b>{item.quantity}x</b>
                                    </span>
                                    <span>•</span>
                                    <span className="text-slate-400 font-sans text-[10px]">
                                      Stock: <b>{item.stockToAdd}</b>
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Action Buttons */}
                              <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                                {!item.isAdded ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => updateScannedNewItem(item.id, { isEditing: true })}
                                      title="Edit item details (Price, Name, Barcode)"
                                      className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleAddNewItem(item.id, false)}
                                      title="Save to catalog inventory only without adding to sales receipt"
                                      className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-[11px] font-semibold px-2 py-1.5 rounded-lg border border-slate-700 transition cursor-pointer flex items-center gap-1"
                                    >
                                      <Boxes className="w-3 h-3 text-sky-400" />
                                      <span className="hidden xs:inline">Catalog Only</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleAddNewItem(item.id, true)}
                                      title="Add to Store Catalog AND add to current receipt cart"
                                      className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg transition shadow-sm flex items-center gap-1 cursor-pointer active:scale-95"
                                    >
                                      <ShoppingBag className="w-3 h-3 text-emerald-200" />
                                      <span>Add to Cart</span>
                                    </button>
                                  </>
                                ) : (
                                  <div className="flex items-center gap-1 text-[11px] text-emerald-400 font-bold bg-emerald-950/60 px-2 py-1 rounded-lg border border-emerald-800/60">
                                    <Check className="w-3 h-3" />
                                    <span>Saved</span>
                                  </div>
                                )}

                                <button
                                  type="button"
                                  onClick={() => removeScannedNewItem(item.id)}
                                  title="Dismiss item"
                                  className="p-1.5 hover:bg-red-950/50 text-slate-500 hover:text-red-400 rounded-lg transition cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            /* Inline Edit Mode */
                            <div className="space-y-2 text-xs">
                              <div className="flex items-center justify-between border-b border-slate-800 pb-1">
                                <span className="font-bold text-purple-300 text-[11px]">Edit New Product Details</span>
                                <button
                                  type="button"
                                  onClick={() => updateScannedNewItem(item.id, { isEditing: false })}
                                  className="text-slate-400 hover:text-white"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div>
                                  <label className="text-[10px] text-slate-400 block mb-0.5">Item Name</label>
                                  <input
                                    type="text"
                                    value={item.detectedName}
                                    onChange={(e) =>
                                      updateScannedNewItem(item.id, { detectedName: e.target.value })
                                    }
                                    placeholder="Product name (e.g. Oraimo Power Bank 20000mAh)"
                                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-purple-500"
                                  />
                                </div>

                                <div>
                                  <label className="text-[10px] text-slate-400 block mb-0.5">Category</label>
                                  <select
                                    value={item.category}
                                    onChange={(e) =>
                                      updateScannedNewItem(item.id, { category: e.target.value })
                                    }
                                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-purple-500"
                                  >
                                    {availableCategories.map((c) => (
                                      <option key={c} value={c}>
                                        {c}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div className="sm:col-span-2">
                                  <label className="text-[10px] text-slate-400 block mb-0.5">Description / Specifications</label>
                                  <input
                                    type="text"
                                    value={item.description}
                                    onChange={(e) =>
                                      updateScannedNewItem(item.id, { description: e.target.value })
                                    }
                                    placeholder="Specifications, size, color, or item details..."
                                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:border-purple-500"
                                  />
                                </div>

                                <div className="grid grid-cols-2 gap-1.5">
                                  <div>
                                    <label className="text-[10px] text-slate-400 block mb-0.5">Sell Price ({symbol})</label>
                                    <input
                                      type="number"
                                      min="1"
                                      value={item.suggestedPriceKSh}
                                      onChange={(e) =>
                                        updateScannedNewItem(item.id, {
                                          suggestedPriceKSh: Number(e.target.value),
                                        })
                                      }
                                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-emerald-400 font-mono font-bold"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] text-slate-400 block mb-0.5">Cost Price ({symbol})</label>
                                    <input
                                      type="number"
                                      min="0"
                                      value={item.suggestedCostKSh}
                                      onChange={(e) =>
                                        updateScannedNewItem(item.id, {
                                          suggestedCostKSh: Number(e.target.value),
                                        })
                                      }
                                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-300 font-mono"
                                    />
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 gap-1.5">
                                  <div>
                                    <label className="text-[10px] text-slate-400 block mb-0.5">Receipt Qty</label>
                                    <input
                                      type="number"
                                      min="1"
                                      value={item.quantity}
                                      onChange={(e) =>
                                        updateScannedNewItem(item.id, {
                                          quantity: Number(e.target.value),
                                        })
                                      }
                                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-mono"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] text-slate-400 block mb-0.5">Stock to Add</label>
                                    <input
                                      type="number"
                                      min="1"
                                      value={item.stockToAdd}
                                      onChange={(e) =>
                                        updateScannedNewItem(item.id, {
                                          stockToAdd: Number(e.target.value),
                                        })
                                      }
                                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-mono"
                                    />
                                  </div>
                                </div>
                              </div>

                              <div className="flex justify-end gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => updateScannedNewItem(item.id, { isEditing: false })}
                                  className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-3 py-1 rounded-lg text-xs transition flex items-center gap-1 cursor-pointer"
                                >
                                  <Save className="w-3.5 h-3.5" /> Done Editing
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Batch Action Buttons for New Items */}
                {pendingNewItems.length > 0 && (
                  <div className="p-2.5 bg-gradient-to-r from-emerald-950/60 to-purple-950/60 rounded-xl border border-emerald-500/40 flex flex-col sm:flex-row items-center justify-between gap-2">
                    <div className="text-[11px] text-slate-300 font-semibold text-center sm:text-left">
                      <span>{selectedPendingNewCount} of {pendingNewItems.length} new items selected</span>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => handleBatchAddAllNewItems(false)}
                        disabled={selectedPendingNewCount === 0}
                        className="flex-1 sm:flex-initial bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-bold px-3 py-2 rounded-xl border border-slate-700 transition flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Boxes className="w-3.5 h-3.5 text-sky-400" />
                        <span>All to Catalog Only</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleBatchAddAllNewItems(true)}
                        disabled={selectedPendingNewCount === 0}
                        className="flex-1 sm:flex-initial bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 hover:from-emerald-500 hover:to-indigo-500 disabled:opacity-50 active:scale-95 text-white text-xs font-black px-4 py-2 rounded-xl transition shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                        <span>✨ Add All New Items to Catalog & Receipt</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* SECTION 2: MATCHED CATALOG ITEMS */}
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between text-xs text-slate-300 font-semibold px-1">
                  <span className="flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-purple-400" />
                    <span>Existing Catalog Matches ({detectedItems.length})</span>
                  </span>
                  <span>Total: {formatMoney(totalAmountMatchedSelected)}</span>
                </div>

                {detectedItems.length === 0 ? (
                  <div className="p-3 bg-slate-950/40 rounded-xl border border-slate-800 text-[11px] text-slate-500 text-center">
                    No existing catalog products matched this receipt. Add items using the new items section above!
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {detectedItems.map((item, idx) => (
                      <div
                        key={item.product.id + idx}
                        onClick={() => toggleItemSelection(idx)}
                        className={`p-2 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${
                          item.selected
                            ? 'bg-purple-950/30 border-purple-500/40 text-white'
                            : 'bg-slate-950/40 border-slate-800 text-slate-400 opacity-60'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={() => toggleItemSelection(idx)}
                            onClick={(e) => e.stopPropagation()}
                            className="w-4 h-4 rounded text-purple-600 focus:ring-0 cursor-pointer shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-xs truncate">{item.product.name}</p>
                            <p className="text-[10px] text-slate-400 font-mono">
                              {formatMoney(item.product.sellingPrice)} • {item.product.category}
                            </p>
                          </div>
                        </div>

                        {/* Quantity Counter */}
                        <div
                          className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-lg p-0.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => updateMatchedQuantity(idx, -1)}
                            className="p-1 hover:bg-slate-800 text-slate-400 hover:text-white rounded"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-5 text-center font-mono font-bold text-xs text-white">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateMatchedQuantity(idx, 1)}
                            className="p-1 hover:bg-slate-800 text-slate-400 hover:text-white rounded"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Matched Items Action Button */}
                {detectedItems.length > 0 && (
                  <button
                    type="button"
                    disabled={selectedMatchedCount === 0}
                    onClick={handleConfirmAddSelectedMatched}
                    className="w-full bg-purple-600 hover:bg-purple-500 active:scale-95 disabled:opacity-50 text-white font-extrabold py-2 px-3 rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-md shadow-purple-600/30 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Add {selectedMatchedCount} Matched Catalog Items to Receipt</span>
                  </button>
                )}
              </div>

              {/* Bottom Footer Actions */}
              <div className="flex gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={handleRetake}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold px-3 py-2 rounded-xl text-xs transition flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retake Photo
                </button>

                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold py-2 px-3 rounded-xl text-xs transition cursor-pointer text-center"
                >
                  Done / Close
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
