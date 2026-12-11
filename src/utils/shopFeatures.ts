import { useEffect, useState } from 'react';
import { ShopFeaturesConfig } from '../types';
import { safeGetJSON, safeSetJSON } from './safeStorage';
import { OWNER_PRIMARY_STORE_ID, getActiveTenantStoreId } from './tenantScope';
import {
  loadItemSettings,
  saveItemSettingsLocal,
} from './itemSettings';
import {
  loadShopProtectionSettings,
  saveShopProtectionSettingsLocal,
} from './shopProtectionSettings';
import {
  loadTransactionSettings,
  saveTransactionSettingsLocal,
} from './transactionSettings';
import {
  PRINT_AND_TAX_SETTINGS_DEFAULT,
  PrintAndTaxSettingsState,
} from '../components/Settings/PrintAndTaxSettingsView';

export type { ShopFeaturesConfig };

export const SHOP_FEATURES_UPDATED_EVENT = 'rofani:shop-features-updated';

export const DEFAULT_SHOP_FEATURES: ShopFeaturesConfig = {
  enableTax: false,
  taxRatePercent: 16,
  taxPricingMode: 'inclusive',
  enableWholesalePricing: false,
  enableExpiryManagement: false,
  enableProductImages: true,
  enableBarcodeScanner: true,
  enableReceiptAndPrinter: true,
  receiptShopLogoUrl: '',
  allowSellBelowBuyingPrice: false,
  enableAutoMarkupPercent: false,
  autoMarkupPercent: 25,
  enableDiscounts: true,
  enableInactivityLock: false,
  enableCartDraftCache: true,
  enableAdvancedInventoryAiTools: false,
};

export interface ShopFeatureDefinition {
  key: keyof Omit<
    ShopFeaturesConfig,
    'taxRatePercent' | 'taxPricingMode' | 'receiptShopLogoUrl' | 'autoMarkupPercent' | 'updatedAt'
  >;
  title: string;
  category: 'Tax & Receipts' | 'Pricing & Catalog' | 'Guards & Security' | 'Advanced Tools';
  description: string;
  defaultLabel: 'ON' | 'OFF';
  keywords: string[];
  onboardingFeatured?: boolean;
}

export const SHOP_FEATURE_CATALOG: ShopFeatureDefinition[] = [
  {
    key: 'enableTax',
    title: 'Enable TAX Feature',
    category: 'Tax & Receipts',
    description:
      'Set your default Tax Rate % (e.g. 16% VAT) and Inclusive/Exclusive mode across Sell checkout, receipts, and Tax Reports. Turn OFF for a tax-free POS.',
    defaultLabel: 'OFF',
    keywords: ['tax', 'vat', 'kra', 'tot', 'etims', 'levy', 'inclusive', 'exclusive', 'rate'],
    onboardingFeatured: true,
  },
  {
    key: 'enableWholesalePricing',
    title: 'Enable Wholesale & Retail Pricing',
    category: 'Pricing & Catalog',
    description:
      'Show the Retail / Wholesale price switcher on the Sell screen and Wholesale Price fields when adding or editing items.',
    defaultLabel: 'OFF',
    keywords: ['wholesale', 'retail', 'bulk', 'tier', 'price', 'pricing'],
    onboardingFeatured: true,
  },
  {
    key: 'enableExpiryManagement',
    title: 'Manage Products With Expiries',
    category: 'Pricing & Catalog',
    description:
      'Show expiry date fields on items and automatic expired/near-expiry warnings in Stock & Sell checkout (ideal for pharmacy, cosmetics, or food).',
    defaultLabel: 'OFF',
    keywords: ['expiry', 'expiration', 'batch', 'perishable', 'pharmacy', 'shelf life'],
    onboardingFeatured: true,
  },
  {
    key: 'enableProductImages',
    title: 'Manage Products With Images',
    category: 'Pricing & Catalog',
    description:
      'Display item photos/thumbnails in your catalog and Sell list, and show photo upload & camera controls when adding items.',
    defaultLabel: 'ON',
    keywords: ['images', 'photos', 'pictures', 'thumbnails', 'camera', 'gallery'],
    onboardingFeatured: true,
  },
  {
    key: 'enableBarcodeScanner',
    title: 'Enable Barcode & Scanner',
    category: 'Pricing & Catalog',
    description:
      'Enable camera & hardware barcode scanning at Sell checkout, SKU barcode lookup, and QR/barcode label printing.',
    defaultLabel: 'ON',
    keywords: ['barcode', 'qr', 'scanner', 'scan', 'camera', 'label', 'print'],
    onboardingFeatured: true,
  },
  {
    key: 'enableReceiptAndPrinter',
    title: 'Enable Receipt Mode & Printer',
    category: 'Tax & Receipts',
    description:
      'Open receipt preview/print/PDF after every sale and attach your custom Shop Receipt Logo.',
    defaultLabel: 'ON',
    keywords: ['receipt', 'printer', 'print', 'thermal', 'logo', 'pdf', 'invoice'],
    onboardingFeatured: true,
  },
  {
    key: 'allowSellBelowBuyingPrice',
    title: 'Allow Selling Below Buying Price',
    category: 'Guards & Security',
    description:
      'When OFF (recommended), warns and requires manager authorization before selling or saving an item below its cost/buying price.',
    defaultLabel: 'OFF',
    keywords: ['buying price', 'cost', 'loss', 'below cost', 'margin', 'guard', 'protection'],
  },
  {
    key: 'enableAutoMarkupPercent',
    title: 'Auto-Set Selling Price Markup %',
    category: 'Pricing & Catalog',
    description:
      'Automatically calculate item selling price from Cost Price using your chosen default markup percentage when adding or restocking.',
    defaultLabel: 'OFF',
    keywords: ['markup', 'margin', 'profit', 'auto price', 'selling price', 'percentage'],
  },
  {
    key: 'enableDiscounts',
    title: 'Enable Item & Cart % Discounts',
    category: 'Guards & Security',
    description:
      'Show item-level and cart-level % / amount discount controls during checkout.',
    defaultLabel: 'ON',
    keywords: ['discount', 'promo', 'savings', 'markdown', 'percentage', 'off'],
    onboardingFeatured: true,
  },
  {
    key: 'enableInactivityLock',
    title: 'Enable Inactivity Lock',
    category: 'Guards & Security',
    description:
      'Automatically lock the POS register after idle inactivity and require a PIN or password to unlock.',
    defaultLabel: 'OFF',
    keywords: ['lock', 'inactivity', 'idle', 'pin', 'security', 'timeout', 'screen lock'],
  },
  {
    key: 'enableCartDraftCache',
    title: 'Enable Cart Draft Cache',
    category: 'Guards & Security',
    description:
      'Keep unfinished Sell carts, search text, and sale inputs safely saved in local storage across accidental page refreshes or view switches.',
    defaultLabel: 'ON',
    keywords: ['cart', 'draft', 'cache', 'persist', 'refresh', 'autosave'],
  },
  {
    key: 'enableAdvancedInventoryAiTools',
    title: 'Advanced Inventory & AI Tools',
    category: 'Advanced Tools',
    description:
      'Show advanced tools inside Stock & Inventory: Inventory Auditor, Predictive Restock, Density Heatmap, Excel Grid, Fix Repeated Photos, and Auto Delete Duplicates.',
    defaultLabel: 'OFF',
    keywords: [
      'auditor',
      'predictive',
      'restock',
      'heatmap',
      'excel',
      'duplicates',
      'photos',
      'ai',
      'advanced',
    ],
    onboardingFeatured: true,
  },
];

function isDefaultOrPrimaryShopFeatureStore(storeId?: string): boolean {
  const cleanStore = (storeId || '').trim();
  if (!cleanStore || cleanStore === 'default' || cleanStore === 'store-main' || cleanStore === OWNER_PRIMARY_STORE_ID) {
    return true;
  }
  return getActiveTenantStoreId() === OWNER_PRIMARY_STORE_ID && !cleanStore.includes('_br_');
}

export function getShopFeaturesStorageKey(storeId?: string): string {
  const cleanStore = (storeId || 'default').trim() || 'default';
  if (isDefaultOrPrimaryShopFeatureStore(cleanStore)) {
    return `rofani_shop_features_${OWNER_PRIMARY_STORE_ID}`;
  }
  return `rofani_shop_features_${cleanStore}`;
}

export function getPrintAndTaxStorageKey(storeId?: string): string {
  const cleanStore = (storeId || '').trim();
  if (isDefaultOrPrimaryShopFeatureStore(cleanStore)) {
    return 'printAndTaxSettings';
  }
  return `printAndTaxSettings_${cleanStore}`;
}

export function normalizeShopFeatures(raw: any): ShopFeaturesConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SHOP_FEATURES };
  }

  const parsedTaxRate = Number(raw.taxRatePercent);
  const taxRatePercent =
    Number.isFinite(parsedTaxRate) && parsedTaxRate >= 0 && parsedTaxRate <= 100
      ? Number(parsedTaxRate.toFixed(2))
      : DEFAULT_SHOP_FEATURES.taxRatePercent;

  const parsedAutoMarkup = Number(raw.autoMarkupPercent);
  const autoMarkupPercent =
    Number.isFinite(parsedAutoMarkup) && parsedAutoMarkup >= 0 && parsedAutoMarkup <= 1000
      ? Number(parsedAutoMarkup.toFixed(2))
      : DEFAULT_SHOP_FEATURES.autoMarkupPercent;

  return {
    enableTax:
      typeof raw.enableTax === 'boolean' ? raw.enableTax : DEFAULT_SHOP_FEATURES.enableTax,
    taxRatePercent,
    taxPricingMode:
      raw.taxPricingMode === 'exclusive' || raw.taxPricingMode === 'inclusive'
        ? raw.taxPricingMode
        : DEFAULT_SHOP_FEATURES.taxPricingMode,
    enableWholesalePricing:
      typeof raw.enableWholesalePricing === 'boolean'
        ? raw.enableWholesalePricing
        : DEFAULT_SHOP_FEATURES.enableWholesalePricing,
    enableExpiryManagement:
      typeof raw.enableExpiryManagement === 'boolean'
        ? raw.enableExpiryManagement
        : DEFAULT_SHOP_FEATURES.enableExpiryManagement,
    enableProductImages:
      typeof raw.enableProductImages === 'boolean'
        ? raw.enableProductImages
        : DEFAULT_SHOP_FEATURES.enableProductImages,
    enableBarcodeScanner:
      typeof raw.enableBarcodeScanner === 'boolean'
        ? raw.enableBarcodeScanner
        : DEFAULT_SHOP_FEATURES.enableBarcodeScanner,
    enableReceiptAndPrinter:
      typeof raw.enableReceiptAndPrinter === 'boolean'
        ? raw.enableReceiptAndPrinter
        : DEFAULT_SHOP_FEATURES.enableReceiptAndPrinter,
    receiptShopLogoUrl:
      typeof raw.receiptShopLogoUrl === 'string' ? raw.receiptShopLogoUrl.trim() : '',
    allowSellBelowBuyingPrice:
      typeof raw.allowSellBelowBuyingPrice === 'boolean'
        ? raw.allowSellBelowBuyingPrice
        : DEFAULT_SHOP_FEATURES.allowSellBelowBuyingPrice,
    enableAutoMarkupPercent:
      typeof raw.enableAutoMarkupPercent === 'boolean'
        ? raw.enableAutoMarkupPercent
        : DEFAULT_SHOP_FEATURES.enableAutoMarkupPercent,
    autoMarkupPercent,
    enableDiscounts:
      typeof raw.enableDiscounts === 'boolean'
        ? raw.enableDiscounts
        : DEFAULT_SHOP_FEATURES.enableDiscounts,
    enableInactivityLock:
      typeof raw.enableInactivityLock === 'boolean'
        ? raw.enableInactivityLock
        : DEFAULT_SHOP_FEATURES.enableInactivityLock,
    enableCartDraftCache:
      typeof raw.enableCartDraftCache === 'boolean'
        ? raw.enableCartDraftCache
        : DEFAULT_SHOP_FEATURES.enableCartDraftCache,
    enableAdvancedInventoryAiTools:
      typeof raw.enableAdvancedInventoryAiTools === 'boolean'
        ? raw.enableAdvancedInventoryAiTools
        : DEFAULT_SHOP_FEATURES.enableAdvancedInventoryAiTools,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function loadShopFeatures(storeId?: string): ShopFeaturesConfig {
  const key = getShopFeaturesStorageKey(storeId);
  const stored = safeGetJSON<any>(key, null);
  if (stored && typeof stored === 'object') {
    return normalizeShopFeatures(stored);
  }

  // Backward-compatible hydration for existing stores without a dedicated features object yet
  const cleanStore = (storeId || '').trim();
  const hasPerStoreControls =
    cleanStore &&
    safeGetJSON<any>(`rofani_shop_controls_${cleanStore}`, null) !== null;
  const hasPerStoreItemSettings =
    cleanStore &&
    safeGetJSON<any>(`rofani_item_settings_${cleanStore}`, null) !== null;
  const hasPerStoreTxSettings =
    cleanStore &&
    safeGetJSON<any>(`rofani_transaction_settings_${cleanStore}`, null) !== null;

  if (!hasPerStoreControls && !hasPerStoreItemSettings && !hasPerStoreTxSettings) {
    return { ...DEFAULT_SHOP_FEATURES };
  }

  const itemCfg = loadItemSettings(storeId);
  const shopControls = loadShopProtectionSettings(storeId);
  const txCfg = loadTransactionSettings(storeId);
  const taxModeKey = isDefaultOrPrimaryShopFeatureStore(storeId)
    ? 'rofani_settings_tax_mode'
    : `rofani_settings_tax_mode_${cleanStore}`;
  const legacyTaxMode = safeGetJSON<'none' | 'tot' | 'vat'>(taxModeKey, 'none');
  const printTax = safeGetJSON<PrintAndTaxSettingsState>(
    getPrintAndTaxStorageKey(storeId),
    PRINT_AND_TAX_SETTINGS_DEFAULT
  );

  const taxActive = Boolean(
    txCfg.enableTransactionWiseTax ||
      (legacyTaxMode && legacyTaxMode !== 'none') ||
      printTax.enableVat ||
      printTax.enableKraTot
  );

  return normalizeShopFeatures({
    ...DEFAULT_SHOP_FEATURES,
    enableTax: taxActive,
    taxRatePercent:
      printTax.enableVat && Number(printTax.vatRate) > 0
        ? Number(printTax.vatRate)
        : legacyTaxMode === 'tot' || printTax.enableKraTot
        ? 1.5
        : DEFAULT_SHOP_FEATURES.taxRatePercent,
    taxPricingMode:
      printTax.taxCalculationType === 'exclusive' ? 'exclusive' : 'inclusive',
    enableWholesalePricing: hasPerStoreItemSettings ? Boolean(itemCfg.wholesalePrice) : false,
    enableExpiryManagement: Boolean(itemCfg.trackExpiryDate),
    enableProductImages: itemCfg.enableProductImages,
    enableBarcodeScanner: Boolean(itemCfg.barcodeScanning && txCfg.enableBarcodeScanning),
    allowSellBelowBuyingPrice: Boolean(
      shopControls.canSellBelowBuyingPrice || itemCfg.canSellBelowBuyingPrice
    ),
    enableDiscounts: Boolean(txCfg.enableTransactionWiseDiscount || itemCfg.itemWiseDiscount),
    enableInactivityLock: Boolean(shopControls.enableInactivityLock),
    enableCartDraftCache: Boolean(shopControls.enableCacheOnCart && itemCfg.enableCacheOnCart),
  });
}

export function saveShopFeaturesLocal(
  features: ShopFeaturesConfig,
  storeId?: string
): ShopFeaturesConfig {
  const normalized = normalizeShopFeatures({
    ...features,
    updatedAt: new Date().toISOString(),
  });
  const key = getShopFeaturesStorageKey(storeId);
  safeSetJSON(key, normalized);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SHOP_FEATURES_UPDATED_EVENT, {
        detail: { storeId: storeId || 'default', features: normalized },
      })
    );
  }
  return normalized;
}

/**
 * Persists ShopFeaturesConfig locally and synchronizes derived granular flags
 * (Item Settings, Shop Controls, Transaction Settings, Print & Tax Settings)
 * so every screen reflects updates immediately.
 */
export function syncShopFeaturesToModuleSettings(
  features: ShopFeaturesConfig,
  storeId?: string
): ShopFeaturesConfig {
  const normalized = saveShopFeaturesLocal(features, storeId);

  // 1. Sync Item Settings
  const curItem = loadItemSettings(storeId);
  saveItemSettingsLocal(
    {
      ...curItem,
      enableProductImages: normalized.enableProductImages,
      barcodeScanning: normalized.enableBarcodeScanner,
      trackExpiryDate: normalized.enableExpiryManagement,
      enableExpiryDate: normalized.enableExpiryManagement,
      wholesalePrice: normalized.enableWholesalePricing,
      canSellBelowBuyingPrice: normalized.allowSellBelowBuyingPrice,
      itemWiseDiscount: normalized.enableDiscounts,
      enableCacheOnCart: normalized.enableCartDraftCache,
      itemWiseTax: normalized.enableTax,
    },
    storeId
  );

  // 2. Sync Shop Controls
  const curControls = loadShopProtectionSettings(storeId);
  saveShopProtectionSettingsLocal(
    {
      ...curControls,
      enableCacheOnCart: normalized.enableCartDraftCache,
      canSellBelowBuyingPrice: normalized.allowSellBelowBuyingPrice,
      enableExpiryAlerts: normalized.enableExpiryManagement,
      enableInactivityLock: normalized.enableInactivityLock,
    },
    storeId
  );

  // 3. Sync Transaction Settings
  const curTx = loadTransactionSettings(storeId);
  saveTransactionSettingsLocal(
    {
      ...curTx,
      enableBarcodeScanning: normalized.enableBarcodeScanner,
      enableTransactionWiseTax: normalized.enableTax,
      enableTransactionWiseDiscount: normalized.enableDiscounts,
    },
    storeId
  );

  // 4. Sync Print & Tax store-scoped flags
  const printTaxKey = getPrintAndTaxStorageKey(storeId);
  const curPrintTax = safeGetJSON<PrintAndTaxSettingsState>(
    printTaxKey,
    PRINT_AND_TAX_SETTINGS_DEFAULT
  );
  const nextPrintTax: PrintAndTaxSettingsState = {
    ...curPrintTax,
    enableVat: normalized.enableTax,
    enableKraTot: false,
    vatRate: normalized.taxRatePercent,
    taxCalculationType: normalized.taxPricingMode,
    showTaxBreakdown: normalized.enableTax,
    showStoreLogo: normalized.enableReceiptAndPrinter,
  };
  safeSetJSON(printTaxKey, nextPrintTax);
  const cleanStore = (storeId || '').trim();
  if (isDefaultOrPrimaryShopFeatureStore(storeId)) {
    safeSetJSON('rofani_settings_enable_vat', normalized.enableTax);
    safeSetJSON('rofani_settings_tax_mode', normalized.enableTax ? 'vat' : 'none');
  } else if (cleanStore) {
    safeSetJSON(`rofani_settings_enable_vat_${cleanStore}`, normalized.enableTax);
    safeSetJSON(`rofani_settings_tax_mode_${cleanStore}`, normalized.enableTax ? 'vat' : 'none');
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('rofani:transaction-settings-updated', {
        detail: { storeId: storeId || 'default' },
      })
    );
  }

  return normalized;
}

export function useShopFeatures(
  storeId?: string
): [ShopFeaturesConfig, (next: ShopFeaturesConfig) => void] {
  const [features, setFeatures] = useState<ShopFeaturesConfig>(() =>
    loadShopFeatures(storeId)
  );

  useEffect(() => {
    setFeatures(loadShopFeatures(storeId));
  }, [storeId]);

  useEffect(() => {
    const syncHandler = (ev: Event) => {
      const custom = ev as CustomEvent<{
        storeId?: string;
        features?: ShopFeaturesConfig;
      }>;
      if (custom?.detail?.features) {
        if (!storeId || !custom.detail.storeId || custom.detail.storeId === storeId) {
          setFeatures(normalizeShopFeatures(custom.detail.features));
          return;
        }
      }
      setFeatures(loadShopFeatures(storeId));
    };

    window.addEventListener(SHOP_FEATURES_UPDATED_EVENT, syncHandler);
    window.addEventListener('storage', syncHandler);
    return () => {
      window.removeEventListener(SHOP_FEATURES_UPDATED_EVENT, syncHandler);
      window.removeEventListener('storage', syncHandler);
    };
  }, [storeId]);

  const updateFeatures = (next: ShopFeaturesConfig) => {
    const saved = syncShopFeaturesToModuleSettings(next, storeId);
    setFeatures(saved);
  };

  return [features, updateFeatures];
}
