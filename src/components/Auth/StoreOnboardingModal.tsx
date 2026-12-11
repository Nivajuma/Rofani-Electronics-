import React, { useState, useEffect } from 'react';
import {
  Store,
  Phone,
  Smartphone,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  LogOut,
  Gift,
  Briefcase,
  Check,
  Globe,
  Sliders,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { signOutFromCloud } from '../../lib/firebase';
import { lookupReferralCode, normalizeReferralCode } from '../../lib/cloudSync';
import { BusinessTypeId, ReferralCodeLookup, ShopFeaturesConfig } from '../../types';
import { BUSINESS_TYPES, DEFAULT_BUSINESS_TYPE } from '../../utils/businessTypes';
import { DEFAULT_SHOP_FEATURES, SHOP_FEATURE_CATALOG, normalizeShopFeatures } from '../../utils/shopFeatures';
import { AppLanguageCode, SUPPORTED_LANGUAGES, useI18n } from '../../utils/i18n';
import { StoreCurrencyCode, STORE_CURRENCIES, useCurrency } from '../../utils/currency';

interface StoreOnboardingModalProps {
  userEmail: string;
  userDisplayName?: string;
  initialReferralCode?: string;
  onCreateStore: (data: {
    storeName: string;
    businessType: BusinessTypeId;
    businessTypes?: BusinessTypeId[];
    customBusinessLines?: string[];
    language?: AppLanguageCode;
    currency?: StoreCurrencyCode;
    phone: string;
    kraPin: string;
    mpesaShortcode: string;
    mpesaShortcodeType: 'till' | 'paybill';
    referralCode?: string;
    features?: ShopFeaturesConfig;
  }) => Promise<void>;
}

export const StoreOnboardingModal: React.FC<StoreOnboardingModalProps> = ({
  userEmail,
  userDisplayName,
  initialReferralCode = '',
  onCreateStore,
}) => {
  const { lang, dir, t, setLanguage } = useI18n();
  const { currency, setCurrency } = useCurrency();
  const [storeName, setStoreName] = useState(
    userDisplayName ? `${userDisplayName}'s Shop` : ''
  );
  const [businessTypes, setBusinessTypes] = useState<BusinessTypeId[]>([DEFAULT_BUSINESS_TYPE]);
  const [customBusinessLines, setCustomBusinessLines] = useState<string[]>([]);
  const [customLineInput, setCustomLineInput] = useState('');
  const [phone, setPhone] = useState('');
  const [mpesaShortcodeType, setMpesaShortcodeType] = useState<'till' | 'paybill'>('till');
  const [mpesaShortcode, setMpesaShortcode] = useState('');
  const [referralCode, setReferralCode] = useState(normalizeReferralCode(initialReferralCode));
  const [matchedReferrer, setMatchedReferrer] = useState<ReferralCodeLookup | null>(null);
  const [referralCheckStatus, setReferralCheckStatus] = useState<'idle' | 'checking' | 'valid' | 'invalid'>('idle');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showStarterFeatures, setShowStarterFeatures] = useState(false);
  const [starterFeatures, setStarterFeatures] = useState<ShopFeaturesConfig>({
    ...DEFAULT_SHOP_FEATURES,
  });
  const [userTouchedExpiry, setUserTouchedExpiry] = useState(false);

  useEffect(() => {
    const anySuggestsExpiry = BUSINESS_TYPES.some(
      (b) => businessTypes.includes(b.id) && b.suggestExpiryTracking
    );
    if (!userTouchedExpiry) {
      setStarterFeatures((prev) => ({
        ...prev,
        enableExpiryManagement: anySuggestsExpiry,
      }));
    }
  }, [businessTypes, userTouchedExpiry]);

  useEffect(() => {
    const clean = normalizeReferralCode(referralCode);
    if (!clean || clean.length < 4) {
      setMatchedReferrer(null);
      setReferralCheckStatus('idle');
      return;
    }

    let cancelled = false;
    setReferralCheckStatus('checking');
    const timer = setTimeout(() => {
      lookupReferralCode(clean)
        .then((res) => {
          if (cancelled) return;
          if (res) {
            setMatchedReferrer(res);
            setReferralCheckStatus('valid');
          } else {
            setMatchedReferrer(null);
            setReferralCheckStatus('invalid');
          }
        })
        .catch(() => {
          if (!cancelled) {
            setMatchedReferrer(null);
            setReferralCheckStatus('idle');
          }
        });
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [referralCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!storeName.trim()) {
      setErrorMsg('Please enter your Store Name.');
      return;
    }
    if (!phone.trim() || phone.trim().length < 9) {
      setErrorMsg('Please enter a valid business Phone Number (e.g. 0712345678).');
      return;
    }

    setIsSubmitting(true);
    try {
      await onCreateStore({
        storeName: storeName.trim(),
        businessType: businessTypes[0] || DEFAULT_BUSINESS_TYPE,
        businessTypes,
        customBusinessLines,
        language: lang,
        currency,
        phone: phone.trim(),
        kraPin: '',
        mpesaShortcode: mpesaShortcode.trim(),
        mpesaShortcodeType,
        referralCode: referralCode.trim() ? normalizeReferralCode(referralCode) : undefined,
        features: normalizeShopFeatures(starterFeatures),
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not create your store profile. Please try again.');
      setIsSubmitting(false);
    }
  };

  const hasValidReferral = referralCheckStatus === 'valid' && Boolean(matchedReferrer);
  const selectedBusinessConfigs = BUSINESS_TYPES.filter((bt) => businessTypes.includes(bt.id));
  const anySuggestsExpiry = selectedBusinessConfigs.some((bt) => bt.suggestExpiryTracking);

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-100 flex items-center justify-center p-4 sm:p-6 font-sans">
      <div
        dir={dir}
        className="w-full max-w-2xl bg-[#1e293b] border border-slate-700/80 rounded-3xl p-5 sm:p-7 shadow-2xl space-y-5 max-h-[94vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-700/70 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-white tracking-tight">
                {t('onboarding.setupTitle')}
              </h1>
              <p className="text-[11px] text-slate-400 truncate max-w-[240px] sm:max-w-xs">
                Signed in as <span className="text-sky-300 font-semibold">{userEmail}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => signOutFromCloud()}
            className="px-2.5 py-1.5 rounded-xl bg-[#0f172a] hover:bg-slate-900 border border-slate-700 text-slate-300 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Switch
          </button>
        </div>

        <div
          className={`rounded-2xl p-3.5 flex items-start gap-2.5 text-xs border ${
            hasValidReferral
              ? 'bg-amber-500/10 border-amber-400/40 text-amber-100'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
          }`}
        >
          {hasValidReferral ? (
            <Gift className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          ) : (
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          )}
          <div>
            <p className="font-bold text-white">
              {hasValidReferral
                ? `22-Day Free Trial Unlocked (Referred by ${matchedReferrer?.storeName})!`
                : '7-Day Free Trial Activated Automatically'}
            </p>
            <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
              {hasValidReferral
                ? `Your fellow merchant gave you +15 bonus days on top of the standard 7-day free trial — enjoy fast sales, stock tracking, M-Pesa options, multi-shop support & local/email backups!`
                : 'Your private workspace includes fast sales, live stock tracking, M-Pesa options, multi-shop support, and automatic local & email backups.'}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl p-3 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="bg-[#0f172a]/70 border border-slate-700/70 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center gap-2 min-w-0">
                <Globe className="w-4 h-4 text-sky-400 shrink-0" />
                <label
                  htmlFor="onboarding-language-select"
                  className="block font-semibold text-slate-200 truncate"
                >
                  {t('onboarding.languageLabel')}
                </label>
              </div>
              <select
                id="onboarding-language-select"
                value={lang}
                onChange={(e) => setLanguage(e.target.value as AppLanguageCode)}
                className="w-full bg-[#1e293b] border border-slate-600 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeName} ({opt.label})
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-[#0f172a]/70 border border-slate-700/70 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-4 h-4 rounded bg-amber-500/20 text-amber-300 font-bold text-[10px] inline-flex items-center justify-center shrink-0">
                  ¤
                </span>
                <label
                  htmlFor="onboarding-currency-select"
                  className="block font-semibold text-slate-200 truncate"
                >
                  Store Currency
                </label>
              </div>
              <select
                id="onboarding-currency-select"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as StoreCurrencyCode)}
                className="w-full bg-[#1e293b] border border-slate-600 rounded-xl px-3 py-2 text-xs font-semibold text-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
              >
                {STORE_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) — {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-slate-300 font-semibold mb-1.5">
                Store / Business Name <span className="text-rose-400">*</span>
              </label>
              <div className="relative">
                <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="e.g. Kamau Smart Electronics"
                  className="w-full bg-[#0f172a] border border-slate-700 rounded-xl pl-10 pr-3.5 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1.5">
                Business Phone Number <span className="text-rose-400">*</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="tel"
                  required
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0712 345 678"
                  className="w-full bg-[#0f172a] border border-slate-700 rounded-xl pl-10 pr-3.5 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>
          </div>

          {/* Business Type Card Grid Picker (Select One or Many + Custom Line) */}
          <div className="bg-[#0f172a]/70 border border-slate-700/70 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Briefcase className="w-4 h-4 text-sky-400" />
                <span>Business Lines (Select One or Many)</span>
              </label>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/30 text-sky-300">
                {businessTypes.length + customBusinessLines.length} selected
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {BUSINESS_TYPES.map((bt) => {
                const isSelected = businessTypes.includes(bt.id);
                return (
                  <label
                    key={bt.id}
                    className={`text-left p-2.5 rounded-xl border transition cursor-pointer flex items-start gap-2.5 select-none ${
                      isSelected
                        ? 'bg-sky-500/15 border-sky-400 text-white shadow-sm'
                        : 'bg-[#1e293b]/80 border-slate-700/80 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => {
                        if (isSelected) {
                          if (businessTypes.length <= 1) return;
                          setBusinessTypes((prev) => prev.filter((id) => id !== bt.id));
                        } else {
                          setBusinessTypes((prev) => [...prev, bt.id]);
                        }
                      }}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={`w-4 h-4 mt-0.5 rounded border flex items-center justify-center shrink-0 transition ${
                        isSelected
                          ? 'bg-sky-500 border-sky-400 text-slate-950'
                          : 'bg-slate-900 border-slate-600 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                    <span className="text-lg leading-none mt-0.5 shrink-0">{bt.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-xs text-white block leading-snug">
                        {bt.label}
                      </span>
                      <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                        {bt.subtitle}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={customLineInput}
                onChange={(e) => setCustomLineInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const clean = customLineInput.trim().slice(0, 60);
                    if (clean && !customBusinessLines.some((l) => l.toLowerCase() === clean.toLowerCase())) {
                      setCustomBusinessLines((prev) => [...prev, clean]);
                      setCustomLineInput('');
                    }
                  }
                }}
                placeholder="+ Custom Business Line (e.g. Cosmetics, Spare Parts...)"
                className="flex-1 bg-[#1e293b] border border-slate-700 focus:border-sky-400 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = customLineInput.trim().slice(0, 60);
                  if (clean && !customBusinessLines.some((l) => l.toLowerCase() === clean.toLowerCase())) {
                    setCustomBusinessLines((prev) => [...prev, clean]);
                    setCustomLineInput('');
                  }
                }}
                className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer shrink-0"
              >
                + Add
              </button>
            </div>
            {customBusinessLines.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {customBusinessLines.map((line) => (
                  <span
                    key={line}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/15 border border-indigo-500/35 text-indigo-200 text-[11px] font-semibold"
                  >
                    <span>🏷️ {line}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomBusinessLines((prev) => prev.filter((l) => l !== line))
                      }
                      className="text-indigo-300 hover:text-white cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            {anySuggestsExpiry && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2 text-[11px] text-amber-200">
                Expiry Date Alerts will be enabled automatically so you get warnings on expiring stock.
              </div>
            )}
          </div>

          {/* Starter Shop Features & Modules (Optional) */}
          <div className="bg-[#0f172a]/70 border border-slate-700/70 rounded-2xl p-3.5 space-y-3">
            <button
              type="button"
              onClick={() => setShowStarterFeatures((v) => !v)}
              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Sliders className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <span className="font-semibold text-slate-200 block">
                    Customize Shop Features (Optional)
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Choose Tax, Wholesale Pricing, Expiry Tracking, Images, Scanner &amp; Receipts — change anytime in Settings
                  </span>
                </div>
              </div>
              {showStarterFeatures ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>

            {showStarterFeatures && (
              <div className="space-y-2.5 pt-2 border-t border-slate-700/70">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SHOP_FEATURE_CATALOG.filter((f) => f.onboardingFeatured).map((feat) => {
                    const enabled = Boolean(starterFeatures[feat.key]);
                    return (
                      <div
                        key={feat.key}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                          enabled
                            ? 'bg-emerald-500/10 border-emerald-500/40'
                            : 'bg-[#1e293b]/70 border-slate-700/80'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[11px] text-white truncate">
                            {feat.title}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            Default: {feat.defaultLabel}
                          </div>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={() => {
                              if (feat.key === 'enableExpiryManagement') {
                                setUserTouchedExpiry(true);
                              }
                              setStarterFeatures((prev) => ({
                                ...prev,
                                [feat.key]: !prev[feat.key],
                              }));
                            }}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-slate-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                        </label>
                      </div>
                    );
                  })}
                </div>

                {starterFeatures.enableTax && (
                  <div className="bg-[#1e293b] border border-amber-500/40 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-amber-300">Tax Rate %:</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        value={starterFeatures.taxRatePercent}
                        onChange={(e) =>
                          setStarterFeatures((prev) => ({
                            ...prev,
                            taxRatePercent: Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)),
                          }))
                        }
                        className="w-16 bg-[#0f172a] border border-slate-700 rounded-lg px-2 py-1 font-mono font-bold text-amber-300"
                      />
                    </div>
                    <div className="inline-flex bg-[#0f172a] border border-slate-700 rounded-lg p-0.5">
                      {(['inclusive', 'exclusive'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            setStarterFeatures((prev) => ({ ...prev, taxPricingMode: m }))
                          }
                          className={`px-2 py-0.5 rounded text-[10px] font-bold capitalize cursor-pointer ${
                            starterFeatures.taxPricingMode === m
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-400'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Referral Code (Optional) */}
          <div className="bg-[#0f172a]/70 border border-slate-700/70 rounded-2xl p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Gift className="w-4 h-4 text-amber-400" />
                Referral Code (Optional)
              </label>
              {referralCheckStatus === 'checking' && (
                <span className="text-[10px] text-sky-400 font-semibold">Checking code...</span>
              )}
              {hasValidReferral && (
                <span className="text-[10px] text-emerald-300 font-bold">
                  +15 Days Bonus Verified
                </span>
              )}
              {referralCheckStatus === 'invalid' && (
                <span className="text-[10px] text-amber-300 font-semibold">
                  Code not found (check spelling)
                </span>
              )}
            </div>
            <input
              type="text"
              value={referralCode}
              onChange={(e) => setReferralCode(normalizeReferralCode(e.target.value))}
              placeholder="Enter friend's code (e.g. ROFANI-NIVA78) for 22 Days Free"
              className="w-full bg-[#1e293b] border border-slate-700 rounded-xl px-3.5 py-2.5 text-white font-mono uppercase placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <div className="bg-[#0f172a]/70 border border-slate-700/70 rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-emerald-400" />
                M-Pesa Receiving Details (Optional)
              </span>
              <div className="inline-flex bg-[#1e293b] border border-slate-700 rounded-lg p-0.5">
                {(['till', 'paybill'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setMpesaShortcodeType(type)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold uppercase cursor-pointer transition ${
                      mpesaShortcodeType === type
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              value={mpesaShortcode}
              onChange={(e) => setMpesaShortcode(e.target.value)}
              placeholder={
                mpesaShortcodeType === 'till'
                  ? 'Your Buy Goods Till Number (e.g. 5428109)'
                  : 'Your M-Pesa Paybill Number (e.g. 247247)'
              }
              className="w-full bg-[#1e293b] border border-slate-700 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 px-4 rounded-2xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 transition cursor-pointer"
          >
            {isSubmitting ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            <span>
              {isSubmitting
                ? 'Creating Private Store...'
                : hasValidReferral
                ? 'Launch My Store (22-Day Referral Trial)'
                : 'Launch My Store (7-Day Free Trial)'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};
