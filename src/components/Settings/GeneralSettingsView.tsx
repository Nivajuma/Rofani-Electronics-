import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Search,
  Info,
  Check,
  Globe,
  Shield,
  Building2,
  Truck,
  FileText,
  ChevronRight,
  X,
  GitBranch
} from 'lucide-react';
import { safeGetJSON, safeSetJSON } from '../../utils/safeStorage';
import { useI18n } from '../../utils/i18n';

interface GeneralSettingsViewProps {
  onBack: () => void;
  activeStoreId?: string;
  isShopOwner?: boolean;
  onOpenStoreManager?: () => void;
  onOpenCloudSync?: () => void;
  onOpenDataManagement?: () => void;
  onTriggerSync?: (options?: { manual?: boolean }) => Promise<any> | void;
  onExportFullBackup?: () => void;
  onOpenEmailBackup?: () => void;
  displayTheme?: 'light' | 'dark' | 'contrast';
  onChangeDisplayTheme?: (theme: 'light' | 'dark' | 'contrast') => void;
  requirePinOnStartup?: boolean;
  onToggleRequirePinOnStartup?: (require: boolean) => void;
  masterPin?: string;
  onUpdateMasterPin?: (newPin: string) => void;
  onOpenMultiBranch?: () => void;
  isMultiBranch?: boolean;
  businessGroupName?: string;
  branchCount?: number;
}

export interface GeneralSettingsState {
  appLanguage: string;
  businessCurrency: string;
  decimalPlaces: number;
  dateFormat: string;
  showUnsavedWarning: boolean;
  appTheme: string;
  passcodeFingerprint: boolean;
  multifirmSettings: boolean;
  stockTransferStores: boolean;
  backupSettings: boolean;
  estimateQuotation: boolean;
  proformaInvoice: boolean;
  otherIncome: boolean;
  salePurchaseOrder: boolean;
  fixedAssets: boolean;
  deliveryNote: boolean;
  goodsReturnOnDeliveryNote: boolean;
  printAmountOnNote: boolean;
}

export const GENERAL_SETTINGS_DEFAULT: GeneralSettingsState = {
  appLanguage: 'English',
  businessCurrency: 'KSh',
  decimalPlaces: 2,
  dateFormat: 'dd/MM/yyyy',
  showUnsavedWarning: true,
  appTheme: 'Dark Mode Pro',
  passcodeFingerprint: false,
  multifirmSettings: false,
  stockTransferStores: false,
  backupSettings: false,
  estimateQuotation: true,
  proformaInvoice: false,
  otherIncome: false,
  salePurchaseOrder: true,
  fixedAssets: false,
  deliveryNote: true,
  goodsReturnOnDeliveryNote: true,
  printAmountOnNote: false,
};

const DISPLAY_THEME_TO_APP_THEME: Record<'light' | 'dark' | 'contrast', string> = {
  light: 'Modern',
  dark: 'Dark Mode Pro',
  contrast: 'Executive Blue',
};

const APP_THEME_TO_DISPLAY_THEME: Record<string, 'light' | 'dark' | 'contrast'> = {
  Modern: 'light',
  'Dark Mode Pro': 'dark',
  'Executive Blue': 'contrast',
};

export const GeneralSettingsView: React.FC<GeneralSettingsViewProps> = ({
  onBack,
  activeStoreId,
  isShopOwner = true,
  onOpenStoreManager,
  displayTheme,
  onChangeDisplayTheme,
  requirePinOnStartup,
  onOpenMultiBranch,
  isMultiBranch = false,
  businessGroupName,
  branchCount = 1,
}) => {
  const { dir } = useI18n();
  const cleanStoreId = (activeStoreId || '').trim();
  const generalStorageKey =
    !cleanStoreId || cleanStoreId === 'default' || cleanStoreId === 'store-main' || cleanStoreId === 'rofani-pos'
      ? 'rofani_general_settings_v1'
      : `rofani_general_settings_${cleanStoreId}`;
  const [searchQuery, setSearchQuery] = useState('');
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const [settings, setSettings] = useState<GeneralSettingsState>(() => {
    const saved = safeGetJSON<GeneralSettingsState>(generalStorageKey, GENERAL_SETTINGS_DEFAULT);
    return {
      ...GENERAL_SETTINGS_DEFAULT,
      ...saved,
      ...(displayTheme ? { appTheme: DISPLAY_THEME_TO_APP_THEME[displayTheme] || saved.appTheme } : {}),
      ...(typeof requirePinOnStartup === 'boolean' ? { passcodeFingerprint: requirePinOnStartup } : {}),
    };
  });

  useEffect(() => {
    const saved = safeGetJSON<GeneralSettingsState>(generalStorageKey, GENERAL_SETTINGS_DEFAULT);
    setSettings({
      ...GENERAL_SETTINGS_DEFAULT,
      ...saved,
      ...(displayTheme ? { appTheme: DISPLAY_THEME_TO_APP_THEME[displayTheme] || saved.appTheme } : {}),
      ...(typeof requirePinOnStartup === 'boolean' ? { passcodeFingerprint: requirePinOnStartup } : {}),
    });
  }, [generalStorageKey]);

  // Keep synced with App-level theme and startup PIN settings when props change
  useEffect(() => {
    if (displayTheme) {
      const mapped = DISPLAY_THEME_TO_APP_THEME[displayTheme];
      if (mapped && settings.appTheme !== mapped) {
        setSettings((prev) => ({ ...prev, appTheme: mapped }));
      }
    }
  }, [displayTheme, settings.appTheme]);

  useEffect(() => {
    if (typeof requirePinOnStartup === 'boolean' && settings.passcodeFingerprint !== requirePinOnStartup) {
      setSettings((prev) => ({ ...prev, passcodeFingerprint: requirePinOnStartup }));
    }
  }, [requirePinOnStartup, settings.passcodeFingerprint]);

  useEffect(() => {
    safeSetJSON(generalStorageKey, settings);
  }, [settings, generalStorageKey]);

  const triggerToast = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 3200);
  };

  const updateSetting = <K extends keyof GeneralSettingsState>(key: K, value: GeneralSettingsState[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));

    if (key === 'appTheme' && typeof value === 'string' && onChangeDisplayTheme) {
      const mappedTheme = APP_THEME_TO_DISPLAY_THEME[value] || 'dark';
      onChangeDisplayTheme(mappedTheme);
    }

    triggerToast('Formatting & document settings updated!');
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchesSearch = (...terms: string[]) => {
    if (!normalizedQuery) return true;
    return terms.some((t) => t.toLowerCase().includes(normalizedQuery));
  };

  const showAppPrefs = matchesSearch(
    'application preferences',
    'decimal places',
    'date format',
    'unsaved changes',
    'app theme',
    'modern',
    'dark mode'
  );
  const showMultifirm = matchesSearch('multifirm', 'companies', 'branches', 'outlets', 'store manager');
  const showLogistics = matchesSearch('inter-store', 'logistics', 'stock transfer', 'dispatch', 'stores');
  const showDocFeatures = matchesSearch(
    'document',
    'transactions',
    'estimate',
    'quotation',
    'proforma',
    'invoice',
    'other income',
    'sale',
    'purchase order',
    'fixed assets',
    'delivery note',
    'goods return',
    'print amount'
  );

  const anySectionVisible =
    showAppPrefs || showMultifirm || showLogistics || showDocFeatures;

  return (
    <div dir={dir} className="min-h-screen bg-slate-950 text-slate-100 pb-28 font-sans">
      {/* 1. Header Navigation */}
      <div dir="ltr" className="sticky top-0 z-30 bg-slate-900 text-white shadow-md px-4 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition cursor-pointer"
            title="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-bold text-base sm:text-lg tracking-tight">Formatting &amp; Document Modules</h1>
            <p className="text-[10px] text-slate-400">Decimals, Date Format, Inter-Store Transfers &amp; Quotations/Notes</p>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative w-44 sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search general settings..."
            className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Success Toast */}
      {successToast && (
        <div className="max-w-3xl mx-auto px-4 mt-3">
          <div className="bg-emerald-900/90 border border-emerald-500/50 text-emerald-200 text-xs p-3 rounded-xl flex items-center gap-2 font-medium shadow-lg animate-fade-in">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successToast}</span>
          </div>
        </div>
      )}

      {/* Main Content Layout */}
      <div className="max-w-3xl mx-auto px-4 py-5 space-y-5 text-xs">
        {!isShopOwner ? (
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-6 text-center space-y-3 shadow-lg">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center mx-auto">
              <Shield className="w-5 h-5" />
            </div>
            <h2 className="text-sm font-extrabold text-white">Shop Owner Access Required</h2>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              General settings, register PIN security, company outlets, and backup preferences are restricted to the Shop Owner.
            </p>
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition cursor-pointer"
            >
              Back
            </button>
          </div>
        ) : (
          <>
        {!anySectionVisible && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
            <p className="text-slate-300 font-semibold">
              No general settings matched &ldquo;{searchQuery}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-xs transition cursor-pointer"
            >
              Show All General Settings
            </button>
          </div>
        )}

        {/* Section 1: Application */}
        {showAppPrefs && (
          <div className="bg-slate-900 rounded-2xl shadow-sm border border-slate-800 overflow-hidden">
            <div className="px-5 py-3 bg-slate-900/90 border-b border-slate-800 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center gap-2">
              <Globe className="w-4 h-4 text-blue-400" />
              <span>Section 1: Application Preferences</span>
            </div>
            <div className="divide-y divide-slate-800">

              {/* Decimal Places */}
              {matchesSearch('decimal places', 'precision', 'application preferences') && (
                <div className="p-4 flex items-center justify-between hover:bg-slate-800/60 transition">
                  <div className="space-y-0.5 flex-1 pr-4">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <span>Decimal Places</span>
                      <span title="Number of decimal digits for currency and quantity precision"><Info className="w-3.5 h-3.5 text-slate-400" /></span>
                    </div>
                    <div className="text-[11px] text-slate-400">Currency & quantity precision format</div>
                  </div>
                  <div className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1 font-bold text-slate-100">
                    <button
                      type="button"
                      onClick={() => updateSetting('decimalPlaces', Math.max(0, settings.decimalPlaces - 1))}
                      className="w-5 h-5 bg-slate-800 rounded-lg shadow-sm flex items-center justify-center hover:bg-slate-700 transition cursor-pointer text-slate-200"
                    >
                      -
                    </button>
                    <span className="w-4 text-center">{settings.decimalPlaces}</span>
                    <button
                      type="button"
                      onClick={() => updateSetting('decimalPlaces', Math.min(4, settings.decimalPlaces + 1))}
                      className="w-5 h-5 bg-slate-800 rounded-lg shadow-sm flex items-center justify-center hover:bg-slate-700 transition cursor-pointer text-slate-200"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              {/* Date Format */}
              {matchesSearch('date format', 'layout', 'application preferences') && (
                <div className="p-4 flex items-center justify-between hover:bg-slate-800/60 transition">
                  <div className="space-y-0.5 flex-1 pr-4">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <span>Date Format</span>
                      <span title="Date display format across reports and invoices"><Info className="w-3.5 h-3.5 text-slate-400" /></span>
                    </div>
                    <div className="text-[11px] text-slate-400">Transaction & report date layout</div>
                  </div>
                  <select
                    value={settings.dateFormat}
                    onChange={(e) => updateSetting('dateFormat', e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 font-semibold text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="dd/MM/yyyy">dd/MM/yyyy (31/12/2026)</option>
                    <option value="MM/dd/yyyy">MM/dd/yyyy (12/31/2026)</option>
                    <option value="yyyy-MM-dd">yyyy-MM-dd (2026-12-31)</option>
                  </select>
                </div>
              )}

              {/* Show warning for unsaved changes */}
              {matchesSearch('unsaved changes', 'warning', 'application preferences') && (
                <div className="p-4 flex items-center justify-between hover:bg-slate-800/60 transition">
                  <div className="space-y-0.5 flex-1 pr-4">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <span>Show warning for unsaved changes</span>
                      <span title="Alert cashiers before navigating away from active uncompleted sale"><Info className="w-3.5 h-3.5 text-slate-400" /></span>
                    </div>
                    <div className="text-[11px] text-slate-400">Alert cashiers before losing draft transactions</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.showUnsavedWarning}
                      onChange={(e) => updateSetting('showUnsavedWarning', e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                  </label>
                </div>
              )}

              {/* Change App Theme */}
              {matchesSearch('app theme', 'modern', 'dark mode', 'executive blue', 'application preferences') && (
                <div className="p-4 flex items-center justify-between hover:bg-slate-800/60 transition">
                  <div className="space-y-0.5 flex-1 pr-4">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <span>Change App Theme</span>
                      <span title="Select visual skin and color profile"><Info className="w-3.5 h-3.5 text-slate-400" /></span>
                    </div>
                    <div className="text-[11px] text-slate-400">UI styling and visual appearance</div>
                  </div>
                  <select
                    value={settings.appTheme}
                    onChange={(e) => updateSetting('appTheme', e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 font-semibold text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Modern">Modern Light</option>
                    <option value="Dark Mode Pro">Dark Mode Pro (Active)</option>
                    <option value="Executive Blue">Executive Blue</option>
                  </select>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Section 3: Multifirm */}
        {showMultifirm && (
          <div className="bg-slate-900 rounded-2xl shadow-sm border border-slate-800 overflow-hidden">
            <div className="px-5 py-3 bg-slate-900/90 border-b border-slate-800 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center gap-2">
              <Building2 className="w-4 h-4 text-indigo-400" />
              <span>Section 3: Multifirm & Companies</span>
            </div>
            <div className="divide-y divide-slate-800">
              {onOpenMultiBranch && (
                <button
                  type="button"
                  onClick={onOpenMultiBranch}
                  className="w-full p-4 flex items-center justify-between hover:bg-slate-800/60 transition text-left cursor-pointer"
                >
                  <div className="flex items-start gap-3 pr-4">
                    <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
                      <GitBranch className="w-4 h-4" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-100 flex items-center gap-2 flex-wrap">
                        <span>{isMultiBranch ? (businessGroupName || 'Multi-Branch Business Group') : 'Run more than one shop?'}</span>
                        {isMultiBranch && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            {branchCount} {branchCount === 1 ? 'Branch' : 'Branches'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {isMultiBranch
                          ? 'Switch branches, view combined profit reports & assign staff across shops'
                          : 'Upgrade to Multi-Branch Business Group while keeping your current shop untouched'}
                      </div>
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-slate-800 text-slate-400 flex items-center justify-center shrink-0">
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (onOpenStoreManager) {
                    onOpenStoreManager();
                  } else if (onOpenMultiBranch) {
                    onOpenMultiBranch();
                  } else {
                    triggerToast('⚠️ Store Manager is unavailable in this view.');
                  }
                }}
                className="w-full p-4 flex items-center justify-between hover:bg-slate-800/60 transition text-left cursor-pointer"
              >
                <div className="space-y-0.5 pr-4">
                  <div className="font-bold text-slate-100 flex items-center gap-1.5">
                    <span>Multifirm Settings</span>
                    <span title="Manage multiple store branches and distinct company ledgers"><Info className="w-3.5 h-3.5 text-slate-400" /></span>
                  </div>
                  <div className="text-[11px] text-slate-400">Configure multi-branch or multi-company accounts</div>
                </div>
                <div className="w-8 h-8 rounded-lg bg-slate-800 text-slate-400 flex items-center justify-center shrink-0">
                  <ChevronRight className="w-4 h-4" />
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Section 4: Stock Transfer Between Stores */}
        {showLogistics && (
          <div className="bg-slate-900 rounded-2xl shadow-sm border border-slate-800 overflow-hidden">
            <div className="px-5 py-3 bg-slate-900/90 border-b border-slate-800 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-400" />
              <span>Section 4: Inter-Store Logistics</span>
            </div>
            <div className="p-4 flex items-center justify-between hover:bg-slate-800/60 transition">
              <div className="space-y-0.5 flex-1 pr-4">
                <div className="font-bold text-slate-100 flex items-center gap-1.5">
                  <span>Store management & Stock transfer</span>
                  <span title="Enable inventory dispatches and stock transfers between store branches"><Info className="w-3.5 h-3.5 text-slate-400" /></span>
                </div>
                <div className="text-[11px] text-slate-400">Enable inter-store stock transfers & dispatches</div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.stockTransferStores}
                  onChange={(e) => updateSetting('stockTransferStores', e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
              </label>
            </div>
          </div>
        )}

        {/* Section 6: More Transactions (Document Features) */}
        {showDocFeatures && (
          <div className="bg-slate-900 rounded-2xl shadow-sm border border-slate-800 overflow-hidden">
            <div className="px-5 py-3 bg-slate-900/90 border-b border-slate-800 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center gap-2">
              <FileText className="w-4 h-4 text-sky-400" />
              <span>Section 6: Document Features & Transactions</span>
            </div>
            <div className="divide-y divide-slate-800">
              {/* Estimate/Quotation */}
              {matchesSearch('estimate', 'quotation', 'document', 'transactions') && (
                <div className="p-4 flex items-center justify-between hover:bg-slate-800/60 transition">
                  <div className="space-y-0.5 flex-1 pr-4">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <span>Estimate / Quotation</span>
                      <span title="Enable generating pro-forma price estimates for customers"><Info className="w-3.5 h-3.5 text-slate-400" /></span>
                    </div>
                    <div className="text-[11px] text-slate-400">Enable generating pro-forma price estimates</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.estimateQuotation}
                      onChange={(e) => updateSetting('estimateQuotation', e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-600"></div>
                  </label>
                </div>
              )}

              {/* Proforma Invoice */}
              {matchesSearch('proforma invoice', 'document', 'transactions') && (
                <div className="p-4 flex items-center justify-between hover:bg-slate-800/60 transition">
                  <div className="space-y-0.5 flex-1 pr-4">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <span>Proforma Invoice</span>
                      <span title="Enable formal proforma invoice generation before final sale"><Info className="w-3.5 h-3.5 text-slate-400" /></span>
                    </div>
                    <div className="text-[11px] text-slate-400">Enable formal proforma invoice generation</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.proformaInvoice}
                      onChange={(e) => updateSetting('proformaInvoice', e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-600"></div>
                  </label>
                </div>
              )}

              {/* Other Income */}
              {matchesSearch('other income', 'document', 'transactions') && (
                <div className="p-4 flex items-center justify-between hover:bg-slate-800/60 transition">
                  <div className="space-y-0.5 flex-1 pr-4">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <span>Other Income</span>
                      <span title="Track non-retail income sources like rent, service fees, and commissions"><Info className="w-3.5 h-3.5 text-slate-400" /></span>
                    </div>
                    <div className="text-[11px] text-slate-400">Track non-retail income sources (rent, services)</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.otherIncome}
                      onChange={(e) => updateSetting('otherIncome', e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-600"></div>
                  </label>
                </div>
              )}

              {/* Sale/Purchase Order */}
              {matchesSearch('sale', 'purchase order', 'document', 'transactions') && (
                <div className="p-4 flex items-center justify-between hover:bg-slate-800/60 transition">
                  <div className="space-y-0.5 flex-1 pr-4">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <span>Sale / Purchase Order</span>
                      <span title="Enable creation and tracking of SOs and POs"><Info className="w-3.5 h-3.5 text-slate-400" /></span>
                    </div>
                    <div className="text-[11px] text-slate-400">Enable creation and tracking of SOs and POs</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.salePurchaseOrder}
                      onChange={(e) => updateSetting('salePurchaseOrder', e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-600"></div>
                  </label>
                </div>
              )}

              {/* Fixed Assets (FA) */}
              {matchesSearch('fixed assets', 'depreciation', 'document', 'transactions') && (
                <div className="p-4 flex items-center justify-between hover:bg-slate-800/60 transition">
                  <div className="space-y-0.5 flex-1 pr-4">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <span>Fixed Assets (FA)</span>
                      <span title="Enable tracking shop equipment, computers, and asset depreciation"><Info className="w-3.5 h-3.5 text-slate-400" /></span>
                    </div>
                    <div className="text-[11px] text-slate-400">Track equipment, computers & asset depreciation</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.fixedAssets}
                      onChange={(e) => updateSetting('fixedAssets', e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-600"></div>
                  </label>
                </div>
              )}

              {/* Delivery Note */}
              {matchesSearch('delivery note', 'dispatch', 'document', 'transactions') && (
                <div className="p-4 flex items-center justify-between hover:bg-slate-800/60 transition">
                  <div className="space-y-0.5 flex-1 pr-4">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <span>Delivery Note</span>
                      <span title="Enable delivery note creation during dispatch"><Info className="w-3.5 h-3.5 text-slate-400" /></span>
                    </div>
                    <div className="text-[11px] text-slate-400">Enable delivery note creation during dispatch</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.deliveryNote}
                      onChange={(e) => updateSetting('deliveryNote', e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-600"></div>
                  </label>
                </div>
              )}

              {/* Goods Return on Delivery Note */}
              {matchesSearch('goods return', 'delivery note', 'document', 'transactions') && (
                <div className="p-4 flex items-center justify-between hover:bg-slate-800/60 transition">
                  <div className="space-y-0.5 flex-1 pr-4">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <span>Goods Return on Delivery Note</span>
                      <span title="Allow immediate returns against delivery notes"><Info className="w-3.5 h-3.5 text-slate-400" /></span>
                    </div>
                    <div className="text-[11px] text-slate-400">Allow immediate returns against delivery notes</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.goodsReturnOnDeliveryNote}
                      onChange={(e) => updateSetting('goodsReturnOnDeliveryNote', e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-600"></div>
                  </label>
                </div>
              )}

              {/* Print Amount on Note */}
              {matchesSearch('print amount', 'notes', 'document', 'transactions') && (
                <div className="p-4 flex items-center justify-between hover:bg-slate-800/60 transition">
                  <div className="space-y-0.5 flex-1 pr-4">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <span>Print Amount on Note</span>
                      <span title="Toggle printing item monetary values on delivery/dispatch notes"><Info className="w-3.5 h-3.5 text-slate-400" /></span>
                    </div>
                    <div className="text-[11px] text-slate-400">Toggle printing item monetary values on notes</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.printAmountOnNote}
                      onChange={(e) => updateSetting('printAmountOnNote', e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-600"></div>
                  </label>
                </div>
              )}
            </div>
          </div>
        )}
          </>
        )}

      </div>
    </div>
  );
};

