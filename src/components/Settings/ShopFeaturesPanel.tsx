import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sliders,
  Search,
  Save,
  RotateCcw,
  Check,
  Percent,
  ReceiptText,
  Upload,
  Trash2,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from 'lucide-react';
import { ShopFeaturesConfig } from '../../types';
import {
  DEFAULT_SHOP_FEATURES,
  SHOP_FEATURE_CATALOG,
  ShopFeatureDefinition,
  loadShopFeatures,
  normalizeShopFeatures,
} from '../../utils/shopFeatures';
import { optimizeImageFile } from '../../utils/imageOptimizer';

interface ShopFeaturesPanelProps {
  activeStoreId?: string;
  activeStoreName?: string;
  initialFeatures?: ShopFeaturesConfig;
  externalSearchQuery?: string;
  onSaveFeatures: (next: ShopFeaturesConfig) => Promise<void> | void;
  onNotify?: (msg: string) => void;
  defaultExpanded?: boolean;
  externalExpanded?: boolean | null;
}

export const ShopFeaturesPanel: React.FC<ShopFeaturesPanelProps> = ({
  activeStoreId,
  activeStoreName,
  initialFeatures,
  externalSearchQuery = '',
  onSaveFeatures,
  onNotify,
  defaultExpanded = true,
  externalExpanded = null,
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  useEffect(() => {
    if (externalExpanded !== null && externalExpanded !== undefined) {
      setIsExpanded(externalExpanded);
    }
  }, [externalExpanded]);
  const [localSearch, setLocalSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<
    'All' | ShopFeatureDefinition['category']
  >('All');

  const resolvedSaved = useMemo(
    () =>
      initialFeatures
        ? normalizeShopFeatures(initialFeatures)
        : loadShopFeatures(activeStoreId),
    [initialFeatures, activeStoreId]
  );

  const [draft, setDraft] = useState<ShopFeaturesConfig>(resolvedSaved);
  const [isSaving, setIsSaving] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(resolvedSaved);
  }, [resolvedSaved]);

  const effectiveQuery = (localSearch || externalSearchQuery || '').trim().toLowerCase();

  useEffect(() => {
    if (effectiveQuery) {
      setIsExpanded(true);
    }
  }, [effectiveQuery]);

  const isDirty = useMemo(() => {
    const keys: (keyof ShopFeaturesConfig)[] = [
      'enableTax',
      'taxRatePercent',
      'taxPricingMode',
      'enableWholesalePricing',
      'enableExpiryManagement',
      'enableProductImages',
      'enableBarcodeScanner',
      'enableReceiptAndPrinter',
      'receiptShopLogoUrl',
      'allowSellBelowBuyingPrice',
      'enableAutoMarkupPercent',
      'autoMarkupPercent',
      'enableDiscounts',
      'enableInactivityLock',
      'enableCartDraftCache',
      'enableAdvancedInventoryAiTools',
    ];
    return keys.some((k) => (draft[k] ?? '') !== (resolvedSaved[k] ?? ''));
  }, [draft, resolvedSaved]);

  const enabledCount = useMemo(
    () => SHOP_FEATURE_CATALOG.filter((item) => Boolean(draft[item.key])).length,
    [draft]
  );

  const filteredCatalog = useMemo(() => {
    return SHOP_FEATURE_CATALOG.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) {
        return false;
      }
      if (!effectiveQuery) return true;
      return (
        item.title.toLowerCase().includes(effectiveQuery) ||
        item.description.toLowerCase().includes(effectiveQuery) ||
        item.category.toLowerCase().includes(effectiveQuery) ||
        item.keywords.some((k) => k.includes(effectiveQuery))
      );
    });
  }, [categoryFilter, effectiveQuery]);

  const handleToggle = (key: ShopFeatureDefinition['key']) => {
    setDraft((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleUploadReceiptLogo = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    try {
      const optimized = await optimizeImageFile(file, 320, 0.78);
      setDraft((prev) => ({
        ...prev,
        receiptShopLogoUrl: optimized,
      }));
    } catch {
      setLogoError('Could not process that logo image. Please try a PNG or JPG.');
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const normalized = normalizeShopFeatures(draft);
      await onSaveFeatures(normalized);
      setDraft(normalized);
      onNotify?.('Shop features & modules saved for your store!');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setDraft({
      ...DEFAULT_SHOP_FEATURES,
      receiptShopLogoUrl: draft.receiptShopLogoUrl || '',
    });
  };

  const categories: ('All' | ShopFeatureDefinition['category'])[] = [
    'All',
    'Tax & Receipts',
    'Pricing & Catalog',
    'Guards & Security',
    'Advanced Tools',
  ];

  return (
    <div
      id="shop-features-panel"
      className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
            <Sliders className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-sm text-white">
                Customize Shop Features &amp; Modules
              </h3>
              <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-mono font-bold text-emerald-300">
                {enabledCount} / {SHOP_FEATURE_CATALOG.length} Active
              </span>
              {isDirty && (
                <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-[10px] font-bold text-amber-300">
                  Unsaved Changes
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Owner-only self-service switches for{' '}
              <span className="text-slate-200 font-semibold">
                {activeStoreName || 'your shop'}
              </span>
              . Turn off modules you do not need for a faster, cleaner POS.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {isExpanded && (
            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
              title="Reset toggles to recommended clean POS defaults"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Defaults</span>
            </button>
          )}

          <button
            type="button"
            id="btn-save-shop-features"
            onClick={handleSave}
            disabled={isSaving || !isDirty}
            className={`px-4 py-2 rounded-xl font-extrabold text-xs inline-flex items-center gap-1.5 transition cursor-pointer ${
              isDirty
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25'
                : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-default'
            }`}
          >
            {isDirty ? (
              <Save className="w-3.5 h-3.5" />
            ) : (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span>{isSaving ? 'Saving...' : isDirty ? 'Save Changes' : 'Saved'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 cursor-pointer transition"
            aria-label={isExpanded ? 'Collapse shop features' : 'Expand shop features'}
          >
            {isExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="space-y-4">
          {/* Search & Category Filter Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Search shop features (e.g. Tax, Wholesale, Expiry, Logo)..."
                className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-sky-600 text-white border-sky-500'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Feature Cards Grid */}
          {filteredCatalog.length === 0 ? (
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
              No shop features matched &ldquo;{effectiveQuery}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredCatalog.map((item) => {
                const enabled = Boolean(draft[item.key]);
                return (
                  <div
                    key={item.key}
                    className={`rounded-xl border p-3.5 transition flex flex-col justify-between gap-3 ${
                      enabled
                        ? 'bg-slate-800/85 border-emerald-500/40'
                        : 'bg-slate-950/80 border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-xs text-white">
                            {item.title}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-400">
                            Default: {item.defaultLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          {item.description}
                        </p>
                      </div>

                      <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
                        <input
                          id={`toggle-feature-${item.key}`}
                          type="checkbox"
                          checked={enabled}
                          onChange={() => handleToggle(item.key)}
                          className="sr-only peer"
                        />
                        <div className="w-10 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                      </label>
                    </div>

                    {/* Inline Sub-Config: TAX Rate & Inclusive / Exclusive */}
                    {item.key === 'enableTax' && draft.enableTax && (
                      <div className="pt-2.5 border-t border-slate-700/70 space-y-2.5 text-[11px]">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block font-semibold text-amber-300 mb-1 flex items-center gap-1">
                              <Percent className="w-3 h-3" />
                              <span>Default Tax Rate (%)</span>
                            </label>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step="0.5"
                                value={draft.taxRatePercent}
                                onChange={(e) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    taxRatePercent: Math.max(
                                      0,
                                      Math.min(100, parseFloat(e.target.value) || 0)
                                    ),
                                  }))
                                }
                                className="w-24 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-amber-300 focus:outline-none focus:border-amber-500"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft((prev) => ({ ...prev, taxRatePercent: 16 }))
                                }
                                className={`px-2 py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
                                  draft.taxRatePercent === 16
                                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                                    : 'bg-slate-900 text-slate-400 border-slate-700'
                                }`}
                              >
                                16% VAT
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-300 mb-1">
                              Tax Calculation Mode
                            </label>
                            <div className="grid grid-cols-2 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-700">
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    taxPricingMode: 'inclusive',
                                  }))
                                }
                                className={`py-1 px-2 rounded text-[10px] font-bold cursor-pointer transition ${
                                  draft.taxPricingMode === 'inclusive'
                                    ? 'bg-emerald-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                Inclusive
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    taxPricingMode: 'exclusive',
                                  }))
                                }
                                className={`py-1 px-2 rounded text-[10px] font-bold cursor-pointer transition ${
                                  draft.taxPricingMode === 'exclusive'
                                    ? 'bg-amber-600 text-white'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                Exclusive (+Tax)
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Inline Sub-Config: Auto Markup % */}
                    {item.key === 'enableAutoMarkupPercent' &&
                      draft.enableAutoMarkupPercent && (
                        <div className="pt-2.5 border-t border-slate-700/70 flex items-center justify-between gap-3 text-[11px]">
                          <div className="flex items-center gap-1.5 text-sky-300 font-semibold">
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>Default Profit Markup (%):</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={500}
                              step="1"
                              value={draft.autoMarkupPercent}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  autoMarkupPercent: Math.max(
                                    0,
                                    Math.min(500, parseFloat(e.target.value) || 0)
                                  ),
                                }))
                              }
                              className="w-20 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-mono font-bold text-sky-300 text-right focus:outline-none focus:border-sky-500"
                            />
                            <span className="text-slate-400 font-mono">%</span>
                          </div>
                        </div>
                      )}

                    {/* Inline Sub-Config: Shop Receipt Logo Uploader */}
                    {item.key === 'enableReceiptAndPrinter' &&
                      draft.enableReceiptAndPrinter && (
                        <div className="pt-2.5 border-t border-slate-700/70 space-y-2 text-[11px]">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                              <ReceiptText className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Custom Shop Receipt Logo (Optional)</span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <input
                                ref={logoInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handleUploadReceiptLogo}
                                className="hidden"
                              />
                              <button
                                type="button"
                                onClick={() => logoInputRef.current?.click()}
                                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Upload className="w-3 h-3" />
                                <span>
                                  {draft.receiptShopLogoUrl ? 'Change Logo' : 'Upload Logo'}
                                </span>
                              </button>
                              {draft.receiptShopLogoUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraft((prev) => ({
                                      ...prev,
                                      receiptShopLogoUrl: '',
                                    }))
                                  }
                                  className="p-1 rounded-lg bg-rose-950/60 hover:bg-rose-900 border border-rose-700/60 text-rose-300 cursor-pointer"
                                  title="Remove receipt logo"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {draft.receiptShopLogoUrl ? (
                            <div className="flex items-center gap-2.5 bg-slate-950 border border-slate-800 rounded-lg p-2">
                              <img
                                src={draft.receiptShopLogoUrl}
                                alt="Receipt Logo Preview"
                                className="w-10 h-10 rounded-md object-contain bg-white p-0.5 shrink-0"
                              />
                              <span className="text-[10px] text-slate-400">
                                Printed at the top of thermal/PDF customer receipts.
                              </span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 text-[10px] text-slate-400">
                              <ImageIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <span>No logo uploaded — receipts display your shop name header.</span>
                            </div>
                          )}

                          {logoError && (
                            <p className="text-[10px] text-rose-400 font-semibold">{logoError}</p>
                          )}
                        </div>
                      )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Bottom Save Bar when modified */}
          {isDirty && (
            <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <span className="text-xs text-emerald-200 font-medium">
                You have unsaved feature changes for <strong className="text-white">{activeStoreName || 'your shop'}</strong>. Save to apply across Sell, Stock, Receipts &amp; Reports.
              </span>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-lg shadow-emerald-600/25"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
