import React from 'react';
import {
  Monitor,
  ShoppingBag,
  Package,
  LayoutDashboard,
  Settings,
  Menu,
  Bell,
  Cloud,
  AlertTriangle,
  Store,
  GitBranch,
  ChevronDown,
  Check,
  ArrowLeft,
  RefreshCw,
  Lock
} from 'lucide-react';
import { StoreSubscriptionProfile, User } from '../types';
import { TabKey, isShopOwnerRole, hasRole } from '../utils/permissions';
import { OfflineSyncBanner } from './Network/OfflineSyncBanner';
import { SyncRetryResult, useNetworkStatus } from '../utils/offlineSync';
import { isLegacyRofaniStoreBrand } from '../lib/cloudSync';
import { getEffectiveBranchStatus } from '../utils/branchLicensing';
import { useI18n } from '../utils/i18n';
import { PWAInstallButton } from './Common/PWAInstallButton';

interface PhoneDeviceFrameProps {
  children: React.ReactNode;
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  onBack?: () => void;
  onSelectStockAlertFilter?: () => void;
  phoneOrientation: 'portrait' | 'landscape';
  phoneModel: 'iphone15pro' | 'galaxyS24' | 'pixel8';
  onToggleOrientation: () => void;
  onChangeModel: (model: 'iphone15pro' | 'galaxyS24' | 'pixel8') => void;
  onSwitchToComputer: () => void;
  currentUser: User;
  storeName?: string;
  todaySales: number;
  lowStockCount: number;
  onLockTerminal: () => void;
  onOpenStaffModal: () => void;
  onNewSale?: () => void;
  onOpenCloudSync?: () => void;
  onOpenStockAlerts?: () => void;
  cloudSyncStatus?: 'synced' | 'syncing' | 'offline' | 'error' | 'quota_exceeded';
  onTriggerSync?: (options?: { manual?: boolean }) => Promise<SyncRetryResult | void> | void;
  conflictCount?: number;
  onOpenConflictAssistant?: () => void;
  hideBottomNav?: boolean;
  quickToolsBar?: React.ReactNode;
  topDemoBanner?: React.ReactNode;
  topUpdateBanner?: React.ReactNode;
  groupBranches?: StoreSubscriptionProfile[];
  activeBranchStoreId?: string;
  activeStoreId?: string;
  lastSyncedTime?: string | null;
  onSwitchBranch?: (targetStoreId: string) => void;
  onOpenMultiBranch?: () => void;
  onManualRefresh?: () => Promise<any> | void;
  isManualRefreshing?: boolean;
  onOpenInstallModal?: () => void;
}

export const PhoneDeviceFrame: React.FC<PhoneDeviceFrameProps> = ({
  children,
  activeTab,
  onSelectTab,
  onBack,
  onSelectStockAlertFilter,
  phoneOrientation,
  phoneModel,
  onSwitchToComputer,
  currentUser,
  storeName = 'Rofani POS',
  lowStockCount,
  onLockTerminal,
  onOpenStaffModal: _onOpenStaffModal,
  onNewSale,
  onOpenCloudSync,
  onOpenStockAlerts,
  cloudSyncStatus = 'synced',
  onTriggerSync,
  conflictCount = 0,
  onOpenConflictAssistant,
  hideBottomNav = false,
  quickToolsBar,
  topDemoBanner,
  topUpdateBanner,
  groupBranches = [],
  activeBranchStoreId,
  activeStoreId,
  lastSyncedTime = null,
  onSwitchBranch,
  onOpenMultiBranch,
  onManualRefresh,
  isManualRefreshing = false,
  onOpenInstallModal,
}) => {
  const { dir, t } = useI18n();
  const { pendingCount } = useNetworkStatus();
  const [showBranchMenu, setShowBranchMenu] = React.useState(false);
  const isLandscape = phoneOrientation === 'landscape';
  const isShopOwner = isShopOwnerRole(currentUser);
  const canManageBranches = isShopOwner;
  const resolvedStoreId = activeStoreId || activeBranchStoreId || 'local';
  const resolvedWorkerId = currentUser?.id || 'guest';
  const syncMetaTitle = `Store: ${resolvedStoreId} • Worker: ${resolvedWorkerId}/${currentUser?.role || 'Staff'} • Last Sync: ${lastSyncedTime || 'Not yet'} • Queue: ${pendingCount}`;

  const getFrameDimensions = () => {
    if (phoneModel === 'galaxyS24') {
      return isLandscape
        ? 'w-full sm:w-[840px] sm:max-w-[96vw] flex-1 min-h-0 sm:flex-none sm:h-[400px] sm:max-h-[90dvh]'
        : 'w-full sm:w-[400px] sm:max-w-[96vw] flex-1 min-h-0 sm:flex-none sm:h-[820px] sm:max-h-[94dvh]';
    }
    if (phoneModel === 'pixel8') {
      return isLandscape
        ? 'w-full sm:w-[820px] sm:max-w-[96vw] flex-1 min-h-0 sm:flex-none sm:h-[390px] sm:max-h-[90dvh]'
        : 'w-full sm:w-[390px] sm:max-w-[96vw] flex-1 min-h-0 sm:flex-none sm:h-[800px] sm:max-h-[94dvh]';
    }
    // Default iPhone 15 Pro
    return isLandscape
      ? 'w-full sm:w-[860px] sm:max-w-[96vw] flex-1 min-h-0 sm:flex-none sm:h-[420px] sm:max-h-[90dvh]'
      : 'w-full sm:w-[420px] sm:max-w-[96vw] flex-1 min-h-0 sm:flex-none sm:h-[850px] sm:max-h-[94dvh]';
  };

  const syncDotClass =
    cloudSyncStatus === 'quota_exceeded'
      ? 'bg-amber-400'
      : cloudSyncStatus === 'offline'
      ? 'bg-slate-400'
      : cloudSyncStatus === 'error'
      ? 'bg-rose-400'
      : cloudSyncStatus === 'syncing'
      ? 'bg-sky-400 animate-pulse'
      : 'bg-emerald-400';

  const normalizedCustomStore =
    storeName && !isLegacyRofaniStoreBrand(storeName)
      ? storeName.trim()
      : '';

  const handleHeaderSellClick = () => {
    if (activeTab !== 'pos') {
      onSelectTab('pos');
    } else if (onNewSale) {
      onNewSale();
    } else {
      onSelectTab('pos');
    }
  };

  return (
    <div className="min-h-dvh h-dvh sm:h-auto sm:min-h-dvh bg-slate-900 sm:bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-0 sm:pb-4 overflow-hidden sm:overflow-x-hidden selection:bg-blue-600 selection:text-white relative print-unlock-overflow">
      {topDemoBanner && (
        <div className="w-full shrink-0 sm:mb-3 z-40">
          {topDemoBanner}
        </div>
      )}
      {/* SMARTPHONE DEVICE CONTAINER FRAME */}
      <div
        className={`relative transition-all duration-300 ease-in-out bg-slate-900 border-0 sm:border-[12px] border-slate-800 rounded-none sm:rounded-[52px] shadow-2xl shadow-blue-900/30 overflow-hidden flex flex-col print-unlock-overflow ${getFrameDimensions()}`}
        style={{
          boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.8), inset 0 0 0 2px rgba(255, 255, 255, 0.08)'
        }}
      >
        {/* SINGLE COMPACT STICKY MOBILE HEADER (2 slim non-colliding rows) */}
        <header dir="ltr" className="print:hidden sticky top-0 bg-slate-900 border-b border-slate-800 shrink-0 z-30">
          {/* Primary Row: Back, truncated Rofani POS title, Sell, and Sync */}
          <div className="px-3 py-1.5 flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              {activeTab !== 'pos' && (
                <button
                  type="button"
                  onClick={() => (onBack ? onBack() : onSelectTab('pos'))}
                  className="h-7 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 hover:text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer transition active:scale-95"
                  aria-label="Back to previous screen"
                  title="Go Back"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>{t('nav.back')}</span>
                </button>
              )}
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-slate-800 border border-slate-700/80 flex items-center justify-center text-sky-400 shrink-0">
                <Store className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1 relative">
                <h1 className="text-xs sm:text-[13px] font-bold text-white truncate leading-tight">
                  Rofani POS
                </h1>
                {canManageBranches && groupBranches.length > 1 && onSwitchBranch ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowBranchMenu((prev) => !prev)}
                      className="mt-0.5 inline-flex items-center gap-1 max-w-full px-1.5 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-semibold text-sky-300 cursor-pointer"
                      title="Switch active branch"
                    >
                      <GitBranch className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">{normalizedCustomStore || 'Main Branch'}</span>
                      <ChevronDown className="w-2.5 h-2.5 shrink-0" />
                    </button>
                    {showBranchMenu && (
                      <div className="absolute left-0 top-full mt-1.5 w-60 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-1.5 z-50 space-y-1">
                        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Switch Branch ({groupBranches.length})
                        </div>
                        <div className="max-h-48 overflow-y-auto space-y-1">
                          {groupBranches.map((br) => {
                            const isCurrent = br.id === activeBranchStoreId;
                            const eff = getEffectiveBranchStatus(br);
                            return (
                              <button
                                key={br.id}
                                type="button"
                                onClick={() => {
                                  setShowBranchMenu(false);
                                  onSwitchBranch(br.id);
                                }}
                                className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer transition ${
                                  isCurrent
                                    ? 'bg-sky-600/25 border border-sky-500/40 text-white font-bold'
                                    : 'hover:bg-slate-800 text-slate-200'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="truncate">{br.branchName || br.storeName}</div>
                                  <div className="text-[10px] text-slate-400 capitalize">{eff}</div>
                                </div>
                                {isCurrent && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                        {onOpenMultiBranch && canManageBranches && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowBranchMenu(false);
                              onOpenMultiBranch();
                            }}
                            className="w-full mt-1 pt-1.5 border-t border-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-sky-400 hover:text-sky-300 flex items-center gap-1.5 cursor-pointer"
                          >
                            <GitBranch className="w-3 h-3" />
                            <span>Manage Branches &amp; Group Report</span>
                          </button>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  normalizedCustomStore && (
                    <p className="text-[10px] text-slate-400 truncate leading-tight">
                      {normalizedCustomStore}
                    </p>
                  )
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
              <button
                type="button"
                id="btn-mobile-header-sell"
                onClick={handleHeaderSellClick}
                className="h-7 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-semibold text-xs px-2.5 rounded-full flex items-center gap-1 shrink-0 shadow-sm transition cursor-pointer whitespace-nowrap"
                title="Open POS Register / New Sale"
                aria-label="Sell — Open POS Register"
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span>{t('header.sell')}</span>
              </button>

              {(onManualRefresh || onTriggerSync) && (
                <button
                  type="button"
                  id="btn-mobile-manual-refresh"
                  onClick={() => {
                    if (onManualRefresh) {
                      void onManualRefresh();
                    } else if (onTriggerSync) {
                      void onTriggerSync({ manual: true });
                    }
                  }}
                  disabled={isManualRefreshing}
                  className={`h-7 px-2 rounded-xl border text-[11px] font-bold transition flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                    pendingCount > 0
                      ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/60 text-amber-200'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700/80 text-sky-300 hover:text-white'
                  }`}
                  title={`${
                    pendingCount > 0
                      ? `Sync ${pendingCount} queued offline record(s) and pull latest catalog, settings & photos`
                      : 'Pull latest catalog, settings & photos from Cloud and sync offline queue'
                  }\n${syncMetaTitle}`}
                  aria-label={pendingCount > 0 ? `Sync Queue (${pendingCount})` : 'Sync Now'}
                >
                  <RefreshCw className={`w-3 h-3 shrink-0 ${isManualRefreshing ? 'animate-spin text-emerald-400' : ''}`} />
                  <span>
                    {isManualRefreshing
                      ? 'Syncing...'
                      : pendingCount > 0
                      ? `Sync Queue (${pendingCount})`
                      : 'Sync Now'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Secondary Compact Utility Row: Cloud Status, Install, Alerts, Lock & Owner Settings */}
          <div className="px-2.5 py-1 bg-slate-950/85 border-t border-slate-800/80 flex items-center justify-between gap-1.5 flex-nowrap overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-1 shrink-0 flex-nowrap">
              {(onOpenCloudSync || onManualRefresh || onTriggerSync) && (
                <button
                  type="button"
                  id="btn-mobile-cloud-status"
                  onClick={() => {
                    if (isShopOwner && onOpenCloudSync) {
                      onOpenCloudSync();
                    } else if (onManualRefresh) {
                      void onManualRefresh();
                    } else if (onTriggerSync) {
                      void onTriggerSync({ manual: true });
                    }
                  }}
                  className="h-6 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700/70 text-[10px] font-bold text-slate-200 hover:text-white transition inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
                  title={`${
                    cloudSyncStatus === 'quota_exceeded'
                      ? 'Firestore Daily Quota Reached: Serving from Local Cache Mode'
                      : cloudSyncStatus === 'offline'
                      ? 'Offline: Serving from Local Cache Mode'
                      : cloudSyncStatus === 'error'
                      ? 'Last cloud sync had an error — tap to retry'
                      : isShopOwner
                      ? 'Live Cloud Sync & Multi-Device Share'
                      : 'Cloud Sync Status — tap to Sync Now'
                  }\n${syncMetaTitle}`}
                  aria-label="Cloud Sync Status"
                >
                  <Cloud
                    className={`w-3 h-3 shrink-0 ${
                      cloudSyncStatus === 'quota_exceeded'
                        ? 'text-amber-400'
                        : cloudSyncStatus === 'offline'
                        ? 'text-slate-400'
                        : cloudSyncStatus === 'error'
                        ? 'text-rose-400'
                        : 'text-sky-400'
                    }`}
                  />
                  <span>
                    {cloudSyncStatus === 'quota_exceeded'
                      ? 'Local Cache'
                      : cloudSyncStatus === 'offline'
                      ? 'Offline'
                      : cloudSyncStatus === 'error'
                      ? 'Sync Issue'
                      : cloudSyncStatus === 'syncing'
                      ? 'Syncing...'
                      : 'Live Cloud'}
                  </span>
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${syncDotClass}`} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0 flex-nowrap">
              <PWAInstallButton compact onOpenInstallModal={onOpenInstallModal} />

              <button
                type="button"
                onClick={() => {
                  if (onOpenStockAlerts) {
                    onOpenStockAlerts();
                  } else {
                    onSelectTab('inventory');
                    if (onSelectStockAlertFilter) onSelectStockAlertFilter();
                  }
                }}
                className="h-6 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700/70 text-slate-300 hover:text-white transition inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer text-[10px] font-bold"
                title="Stock Alert Notifications"
                aria-label="Stock Alert Notifications"
              >
                <Bell className={`w-3 h-3 shrink-0 ${lowStockCount > 0 ? 'text-amber-400' : 'text-slate-300'}`} />
                <span>Alerts</span>
                {lowStockCount > 0 && (
                  <span className="min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-500 text-white text-[9px] font-bold font-mono tabular-nums inline-flex items-center justify-center">
                    {lowStockCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                id="btn-mobile-header-lock"
                onClick={onLockTerminal}
                className="h-6 w-6 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-300 hover:text-amber-200 transition flex items-center justify-center shrink-0 cursor-pointer"
                title="Lock Terminal / Switch Staff PIN / Log Out"
                aria-label="Lock Terminal / Switch Staff PIN"
              >
                <Lock className="w-3.5 h-3.5 text-amber-300" />
              </button>

              {isShopOwner && (
                <button
                  type="button"
                  onClick={() => onSelectTab('settings')}
                  className="h-6 w-6 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700/70 text-slate-300 hover:text-white transition flex items-center justify-center shrink-0 cursor-pointer"
                  title="Settings"
                  aria-label="Settings"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-300" />
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Firestore Quota Notice for Mobile Workers */}
        {cloudSyncStatus === 'quota_exceeded' && onOpenCloudSync && (
          <div
            onClick={onOpenCloudSync}
            className="print:hidden bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1.5 text-[11px] font-bold flex items-center justify-between shrink-0 cursor-pointer shadow-sm transition"
            title="Click to view Local Cache & Cloud Quota details"
          >
            <span className="flex items-center gap-1.5 truncate">
              <AlertTriangle className="w-3.5 h-3.5 text-slate-950 shrink-0" />
              <span className="truncate">Local Cache Mode Active (Daily Cloud Quota)</span>
            </span>
            <span className="text-[10px] underline ml-1 shrink-0 font-black">Details</span>
          </div>
        )}

        {/* Non-Intrusive App Update Banner */}
        {topUpdateBanner && (
          <div className="print:hidden bg-slate-950 px-3 pt-1.5 shrink-0 z-20">
            {topUpdateBanner}
          </div>
        )}

        {/* Sticky Offline Notification Banner (only renders space when offline/pending) */}
        <div className="print:hidden empty:hidden bg-slate-950 px-3 pt-1.5 shrink-0 z-20">
          <OfflineSyncBanner
            compact
            onTriggerSync={onTriggerSync}
            onOpenCloudSync={onOpenCloudSync}
            conflictCount={conflictCount}
            onOpenConflictAssistant={onOpenConflictAssistant}
          />
        </div>

        {/* MOBILE MAIN VIEWPORT CONTENT CONTAINER */}
        <div
          dir={dir}
          className={`flex-1 min-h-0 overflow-y-auto bg-[#0f172a] text-slate-100 px-3 pt-1.5 sm:px-4 sm:pt-2 scrollbar-thin scrollbar-thumb-slate-800 print-unlock-overflow ${
            hideBottomNav ? 'pb-6' : 'pb-28'
          }`}
        >
          {children}
        </div>

        {/* FLOATING QUICK TOOLS & MAKE SALE BAR */}
        {!hideBottomNav && <div className="print:hidden">{quickToolsBar}</div>}

        {/* PORTAL ROOT FOR POS FLOATING CART PILL & SLIDE-UP DRAWER */}
        <div id="phone-frame-overlay-root" className="print:hidden pointer-events-none absolute inset-0 z-[105]" />

        {/* TOUCH-OPTIMIZED 5-TAB DARK MOBILE BOTTOM NAVIGATION BAR */}
        {!hideBottomNav && (
        <nav
          dir="ltr"
          aria-label="Mobile Bottom Navigation"
          className={`print:hidden absolute bottom-0 left-0 right-0 z-50 min-h-16 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 px-1 pt-1 pb-safe grid ${
            isShopOwner ? 'grid-cols-5' : 'grid-cols-4'
          } items-center shrink-0`}
        >
          <button
            type="button"
            onClick={() => onSelectTab('pos')}
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition cursor-pointer ${
              activeTab === 'pos' ? 'text-[#38bdf8] font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShoppingBag className="w-5 h-5 mb-0.5" />
            <span className="text-[9px] font-bold tracking-tight whitespace-nowrap truncate max-w-full px-0.5">{t('nav.home')}</span>
          </button>

          {isShopOwner && (
            <button
              type="button"
              onClick={() => onSelectTab('reports')}
              className={`min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition cursor-pointer ${
                activeTab === 'reports' ? 'text-[#38bdf8] font-bold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutDashboard className="w-5 h-5 mb-0.5" />
              <span className="text-[9px] font-bold tracking-tight whitespace-nowrap truncate max-w-full px-0.5">{t('nav.dashboard')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelectTab('inventory')}
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition cursor-pointer ${
              activeTab === 'inventory' ? 'text-[#38bdf8] font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Package className="w-5 h-5 mb-0.5" />
            <span className="text-[9px] font-bold tracking-tight whitespace-nowrap truncate max-w-full px-0.5">{t('nav.items')}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('menu' as any)}
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition cursor-pointer ${
              activeTab === ('menu' as any) ? 'text-[#38bdf8] font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Menu className="w-5 h-5 mb-0.5" />
            <span className="text-[9px] font-bold tracking-tight whitespace-nowrap truncate max-w-full px-0.5">{t('nav.menu')}</span>
          </button>

          <button
            type="button"
            id="btn-phone-bottom-nav-switch-mode"
            onClick={onSwitchToComputer}
            className="min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition text-slate-300 hover:text-[#38bdf8] cursor-pointer"
            title="Switch to Desktop / Wide Layout"
          >
            <Monitor className="w-5 h-5 mb-0.5 text-[#38bdf8]" />
            <span className="text-[9px] font-bold tracking-tight whitespace-nowrap truncate max-w-full px-0.5">{t('nav.desktopView')}</span>
          </button>
        </nav>
        )}
      </div>

      {/* FLOATING QUICK-SWITCH BUTTON ON DESKTOP SIMULATOR VIEWPORTS */}
      <div className="print:hidden hidden sm:block fixed bottom-5 right-5 z-50">
        <button
          type="button"
          id="btn-floating-switch-to-computer"
          onClick={onSwitchToComputer}
          className="px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-black rounded-full shadow-2xl shadow-blue-900/80 border border-blue-400/50 flex items-center gap-2 transition-all transform active:scale-95 hover:scale-105 cursor-pointer ring-2 ring-blue-500/40"
          title="Switch to Desktop Version"
        >
          <Monitor className="w-4 h-4 text-blue-100" />
          <span>Switch to Desktop</span>
        </button>
      </div>
    </div>
  );
};
