import React, { useState } from 'react';
import {
  ShoppingBag,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  DollarSign,
  Globe,
  FileText,
  Landmark,
  Wallet,
  Receipt,
  FileCheck,
  Cloud,
  Building2,
  Database,
  Wrench,
  Award,
  TrendingUp,
  Settings,
  Bell,
  Store,
  Mail,
  X,
  HelpCircle,
  Star,
  Headphones,
  BookOpen,
  LifeBuoy,
  Share2,
  Check,
  Copy,
  RefreshCw,
  ShieldCheck,
  Lock,
  LogOut,
  Plus,
  Gift,
  MessageCircle,
  Video,
  Megaphone,
  RotateCcw,
  ExternalLink,
  Info,
  QrCode,
  Lightbulb,
  CreditCard,
  GitBranch,
  Play,
  Archive,
  Download,
  FileSpreadsheet,
  HardDriveDownload,
  Trash2,
  Upload,
  Calculator,
  Send,
  Package,
  Truck,
  ClipboardList,
  Tag,
  UserCheck,
  Users,
  ShieldAlert,
  Sparkles,
  HardDrive,
  Smartphone,
  ArrowLeft,
} from 'lucide-react';
import {
  TabKey,
  hasTabPermission,
  hasWorkerPermission,
  canEditInventory,
  canManageStaff,
  hasRole,
  isShopOwnerRole,
  canViewOwnSalesPermission,
  canViewTodayShiftTotalPermission,
  canViewAllSalesPermission,
  canViewFinancialReportsPermission,
  canViewBankAndTillStatementPermission,
  canManageExpensesPermission,
  canAddDailyExpensePermission,
  canViewOwnExpensesPermission,
  canViewAllExpensesPermission,
  canEditOrDeleteExpensesPermission,
  canUserAccessTab,
} from '../../utils/permissions';
import {
  BankAccount,
  CashTransaction,
  ClosedFinancialYear,
  Customer,
  Expense,
  Product,
  PurchaseOrder,
  RecycleBinEntry,
  StoreSubscriptionProfile,
  Supplier,
  Transaction,
  User,
} from '../../types';
import {
  generateStoreReferralCode,
  syncAllWorkersToCloudAccess,
  getRepairResyncCooldownInfo,
  RepairResyncProgress,
  RepairResyncResult,
} from '../../lib/cloudSync';
import {
  buildWorkerInviteUrl,
  buildWorkerInviteWhatsAppHref,
} from '../../utils/staffInvite';
import { isClientDemoScope, isUnauthenticatedScope } from '../../utils/tenantScope';
import { CustomerCareSupportCard } from './CustomerCareSupportCard';
import { PromoFlyerGeneratorCard } from './PromoFlyerGeneratorCard';
import {
  ROFANI_MASTER_KRA_PIN,
  SUPPORT_EMAIL,
  SUPPORT_PHONE_PRIMARY,
  SUPPORT_PHONE_SECONDARY,
  SUPPORT_WHATSAPP_NUMBER,
} from '../../utils/supportConfig';
import { useExportShareLock } from '../../utils/useExportShareLock';
import { DownProgressLabel } from './ExportShareBar';
import { APP_VERSION_TAG, APP_BUILD_ID } from '../../utils/appVersion';
import { getBackupSettings, saveBackupSettings, BackupSettings } from '../../lib/gmailService';
import {
  formatLastBackupTimestamp,
  getLastBackupMeta,
  LastBackupMeta,
  triggerBrowserDownload,
} from '../../utils/storeBackup';
import { buildProductsCatalogCSV } from '../../utils/dataVerification';
import { getActiveStoreCurrency } from '../../utils/currency';
import {
  CloseFinancialYearModal,
  MenuRestoreBackupModal,
  QuotationDeliveryNoteModal,
  RecycleBinModal,
  VerifyDataModal,
} from './MenuSafetyUtilitiesModals';
import { CalculatorConverterSuiteModal } from '../Tools/CalculatorConverterSuiteModal';
import { StorageAnalyzerTab } from '../Settings/StorageAnalyzerTab';
import { useNetworkStatus } from '../../utils/offlineSync';

export interface AppMenuViewProps {
  onSelectTab: (tab: TabKey) => void;
  onBack?: () => void;
  onOpenCloudSync?: () => void;
  onRepairResync?: (onProgress?: (progress: RepairResyncProgress) => void) => Promise<RepairResyncResult>;
  onOpenStoreManager?: () => void;
  onOpenInstallModal?: () => void;
  onOpenEmailBackup?: () => void;
  onToggleAutoBackup?: (enabled: boolean, recipientEmail: string, scheduledTime: string) => Promise<void> | void;
  onDownloadBackupPhone?: () => void;
  onRestoreBackupFile?: () => void;
  onRestoreBackupPayload?: (payload: any, options?: { mode?: 'merge' | 'replace' }) => void;
  onOpenZeroTransactionsReset?: () => void;
  onOpenWhatsAppTemplates?: () => void;
  onOpenBulkSms?: () => void;
  onOpenStockAlerts?: () => void;
  onOpenAiAssistant?: () => void;
  onOpenBarcodePrinter?: () => void;
  onTriggerSync?: (options?: { manual?: boolean }) => Promise<any> | void;
  onManualRefresh?: () => Promise<any> | void;
  isManualRefreshing?: boolean;
  onSwitchToComputer?: () => void;
  lowStockCount: number;
  storeName?: string;
  activeStoreId?: string;
  lastSyncedTime?: string | null;
  lastSyncError?: string | null;
  lastSyncDocCount?: number | null;
  currentUser?: User;
  allUsers?: User[];
  masterPin?: string;
  cloudSyncStatus?: 'synced' | 'syncing' | 'offline' | 'error' | 'quota_exceeded';
  inPhoneFrame?: boolean;
  isOwnerAccount?: boolean;
  storeProfile?: StoreSubscriptionProfile | null;
  onOpenPlansPricing?: () => void;
  onOpenSuperAdmin?: () => void;
  onOpenAboutUs?: () => void;
  onOpenShopQrShare?: () => void;
  onOpenDigitalBusinessCard?: () => void;
  onOpenSuggestFeature?: () => void;
  onSignOutCloud?: () => Promise<void> | void;
  onLockTerminal?: () => void;
  onSwitchToOwnerPin?: () => void;
  cloudUserEmail?: string | null;
  onOpenMultiBranch?: () => void;
  isMultiBranch?: boolean;
  businessGroupName?: string;
  branchCount?: number;
  isClientDemoMode?: boolean;
  onStartClientDemo?: () => void;
  onExitClientDemo?: () => void;
  // Navigation shortcuts for My Business & Cash & Bank
  onNavigateReports?: (reportId?: string) => void;
  onNavigatePurchasing?: (subTab: 'pos_list' | 'purchase_bills' | 'payment_out' | 'purchase_returns' | 'suppliers') => void;
  onNavigateContacts?: (subView: 'directory' | 'sales_partial' | 'deposits' | 'returns' | 'complaints') => void;
  onNavigateCashbook?: (tab?: 'ledger' | 'loans' | 'payables' | 'denominations' | 'balancesheet') => void;
  onOpenImportItems?: () => void;
  // Live Store Data for Verification, CSV Export, Recycle Bin & Close FY
  products?: Product[];
  transactions?: Transaction[];
  expenses?: Expense[];
  cashTransactions?: CashTransaction[];
  bankAccounts?: BankAccount[];
  purchaseOrders?: PurchaseOrder[];
  customers?: Customer[];
  suppliers?: Supplier[];
  onAddCustomer?: (customer: Customer) => void;
  recycleBin?: RecycleBinEntry[];
  closedFinancialYears?: ClosedFinancialYear[];
  onRestoreFromRecycleBin?: (entry: RecycleBinEntry) => void;
  onPermanentDeleteFromRecycleBin?: (entryId: string) => void;
  onEmptyRecycleBin?: () => void;
  onAutoFixReconcileData?: () => Promise<{ fixedProducts: number; fixedSales: number; fixedParties: number }>;
  onCloseFinancialYear?: (closure: ClosedFinancialYear, options: { carryForwardBalances: boolean }) => Promise<void>;
  // Live badge counts & Storage Analyzer parity with slide-out drawer
  storesCount?: number;
  pendingPurchaseOrdersCount?: number;
  pendingOnlineOrdersCount?: number;
  creditCustomersCount?: number;
  auditLogsCount?: number;
  offersCount?: number;
  stockAuditsCount?: number;
  badStockCount?: number;
  onOpenStorageAnalyzer?: () => void;
}

type InfoModalType =
  | null
  | 'plans'
  | 'customer_care'
  | 'share_app'
  | 'rate_app'
  | 'privacy';

export const AppMenuView: React.FC<AppMenuViewProps> = ({
  onSelectTab,
  onBack,
  onOpenCloudSync,
  onOpenStoreManager,
  onOpenEmailBackup,
  onToggleAutoBackup,
  onDownloadBackupPhone,
  onRestoreBackupFile,
  onRestoreBackupPayload,
  onOpenZeroTransactionsReset,
  onOpenWhatsAppTemplates,
  onOpenBulkSms,
  onOpenStockAlerts,
  onOpenAiAssistant,
  onOpenBarcodePrinter,
  onTriggerSync,
  onManualRefresh,
  onRepairResync,
  isManualRefreshing = false,
  lowStockCount,
  storeName = 'Rofani POS',
  activeStoreId = '',
  lastSyncedTime = null,
  lastSyncError = null,
  lastSyncDocCount = null,
  currentUser,
  allUsers = [],
  masterPin = '',
  cloudSyncStatus = 'synced',
  inPhoneFrame = false,
  isOwnerAccount = false,
  storeProfile = null,
  onOpenPlansPricing,
  onOpenSuperAdmin,
  onOpenAboutUs,
  onOpenShopQrShare,
  onOpenDigitalBusinessCard,
  onOpenSuggestFeature,
  onSignOutCloud,
  onLockTerminal,
  onSwitchToOwnerPin,
  cloudUserEmail = null,
  onOpenMultiBranch,
  isMultiBranch = false,
  businessGroupName,
  branchCount = 1,
  isClientDemoMode = false,
  onStartClientDemo,
  onExitClientDemo,
  onNavigateReports,
  onNavigatePurchasing,
  onNavigateContacts,
  onNavigateCashbook,
  onOpenImportItems,
  products = [],
  transactions = [],
  expenses = [],
  cashTransactions = [],
  bankAccounts = [],
  purchaseOrders = [],
  customers = [],
  suppliers = [],
  onAddCustomer,
  recycleBin = [],
  closedFinancialYears = [],
  onRestoreFromRecycleBin,
  onPermanentDeleteFromRecycleBin,
  onEmptyRecycleBin,
  onAutoFixReconcileData,
  onCloseFinancialYear,
  onSwitchToComputer,
  storesCount,
  pendingPurchaseOrdersCount,
  pendingOnlineOrdersCount,
  creditCustomersCount,
  auditLogsCount,
  offersCount = 0,
  stockAuditsCount = 0,
  badStockCount = 0,
  onOpenStorageAnalyzer,
}) => {
  const [accordions, setAccordions] = useState<Record<string, boolean>>({
    sale: true,
    purchase: true,
    cashBank: true,
    backup: true,
    utilities: true,
    grow: false,
    help: false,
  });

  const [activeModal, setActiveModal] = useState<InfoModalType>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const { pendingCount, isOnline } = useNetworkStatus();
  const isSyncBusy = Boolean(isManualSyncing || isManualRefreshing);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const { isBusy: isExportBusy, isActionActive, runLockedAction } = useExportShareLock();

  const [lastBackupMeta, setLastBackupMeta] = useState<LastBackupMeta | null>(() => getLastBackupMeta());
  const [backupSettings, setBackupSettings] = useState<BackupSettings>(() => getBackupSettings());
  const [showVerifyDataModal, setShowVerifyDataModal] = useState(false);
  const [showRecycleBinModal, setShowRecycleBinModal] = useState(false);
  const [showCloseYearModal, setShowCloseYearModal] = useState(false);
  const [showDirectRestoreModal, setShowDirectRestoreModal] = useState(false);
  const [showCalculatorModal, setShowCalculatorModal] = useState(false);
  const [showStorageAnalyzerModal, setShowStorageAnalyzerModal] = useState(false);
  const [commercialDocMode, setCommercialDocMode] = useState<'quotation' | 'delivery_note' | null>(null);

  React.useEffect(() => {
    const refreshBackupMeta = () => setLastBackupMeta(getLastBackupMeta());
    const refreshBackupCfg = () => setBackupSettings(getBackupSettings());
    window.addEventListener('rofani:backup-recorded', refreshBackupMeta);
    window.addEventListener('rofani:backup-settings-updated', refreshBackupCfg);
    window.addEventListener('rofani:backup-email-sent', refreshBackupMeta);
    return () => {
      window.removeEventListener('rofani:backup-recorded', refreshBackupMeta);
      window.removeEventListener('rofani:backup-settings-updated', refreshBackupCfg);
      window.removeEventListener('rofani:backup-email-sent', refreshBackupMeta);
    };
  }, []);

  const activeRecycleBinCount = React.useMemo(() => {
    const now = Date.now();
    return recycleBin.filter((e) => {
      const expMs = Date.parse(e.expiresAt || '');
      return !Number.isFinite(expMs) || expMs > now;
    }).length;
  }, [recycleBin]);

  const publicAppUrl = 'https://rofani-electronics.vercel.app/';

  const hasAvailableReferralCode = Boolean(
    storeProfile?.referralCode?.trim() || storeProfile?.id?.trim()
  );

  const merchantReferralCode =
    storeProfile?.referralCode?.trim() ||
    (storeProfile?.id
      ? generateStoreReferralCode(storeProfile.storeName || storeName, storeProfile.id)
      : 'ROFANI-SHOP01');

  const referralInviteUrl = hasAvailableReferralCode
    ? `${publicAppUrl}?ref=${encodeURIComponent(merchantReferralCode)}`
    : publicAppUrl;

  const resolvedWorkerStoreId = (storeProfile?.id || activeStoreId || '').trim();
  const resolvedWorkerStoreName = (storeProfile?.storeName || storeName || 'Rofani Shop').trim() || 'Rofani Shop';
  const canShareWorkerInvite =
    Boolean(resolvedWorkerStoreId) &&
    !isClientDemoMode &&
    !isClientDemoScope(resolvedWorkerStoreId) &&
    !isUnauthenticatedScope(resolvedWorkerStoreId);
  const workerAccessInviteUrl = canShareWorkerInvite
    ? buildWorkerInviteUrl({
        storeId: resolvedWorkerStoreId,
        storeName: resolvedWorkerStoreName,
      })
    : '';
  const workerAccessWhatsAppHref = canShareWorkerInvite
    ? buildWorkerInviteWhatsAppHref({
        storeName: resolvedWorkerStoreName,
        inviteUrl: workerAccessInviteUrl,
      })
    : '';

  const buildStandardPromoCaption = () => {
    const referralLine = hasAvailableReferralCode
      ? `🎁 Use my Referral Code: ${merchantReferralCode} for a 22-Day Free Trial (+15 extra bonus days!)\n`
      : '🎁 Start with a 7-Day Free Trial today!\n';
    return (
      `Run your shop smarter with Rofani POS! Fast counter sales, live stock tracking, M-Pesa Till & STK options, multi-shop support, and automatic local & email backups.\n\n` +
      referralLine +
      `🔗 Open App: ${referralInviteUrl}\n\n` +
      `📞 Support & Onboarding:\n` +
      `WhatsApp: ${SUPPORT_WHATSAPP_NUMBER}\n` +
      `Call: ${SUPPORT_PHONE_PRIMARY} / ${SUPPORT_PHONE_SECONDARY}\n` +
      `Email: ${SUPPORT_EMAIL}`
    );
  };

  const buildTikTokPromoCaption = () => {
    const referralShort = hasAvailableReferralCode
      ? `Use code ${merchantReferralCode} for 22 Days Free! `
      : 'Start with a 7-Day Free Trial! ';
    return (
      `Upgrade your shop with Rofani POS — fast sales, live stock tracking, M-Pesa options, multi-shop support & daily backups! ${referralShort}` +
      `Link: ${referralInviteUrl} | WhatsApp: ${SUPPORT_WHATSAPP_NUMBER} | Call: ${SUPPORT_PHONE_PRIMARY} / ${SUPPORT_PHONE_SECONDARY} | ${SUPPORT_EMAIL} ` +
      `#RofaniPOS #BiasharaKenya #ShopManagement #POSApp`
    );
  };

  const [socialCaption, setSocialCaption] = useState<string>(() => buildStandardPromoCaption());
  const [socialNotice, setSocialNotice] = useState<string | null>(null);

  const openShareAppModal = () => {
    setSocialCaption(buildStandardPromoCaption());
    setSocialNotice(null);
    setActiveModal('share_app');
  };

  const showSocialHelperNotice = (msg: string) => {
    setSocialNotice(msg);
    setTimeout(() => {
      setSocialNotice((curr) => (curr === msg ? null : curr));
    }, 4500);
  };

  const copyTextSafe = (text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  };

  const toggleAccordion = (key: string) => {
    setAccordions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const showToast = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 4000);
  };

  const handleManualSync = async () => {
    if (isSyncBusy) return;
    if (onManualRefresh) {
      try {
        setIsManualSyncing(true);
        const result = await onManualRefresh();
        if (result && typeof result === 'object' && typeof result.cooldownRemainingSec === 'number') {
          showToast(
            `Recently synced — please wait ${result.cooldownRemainingSec}s before running another manual sync.`
          );
        } else if (result && typeof result === 'object' && typeof result.remainingCount === 'number' && result.remainingCount > 0) {
          showToast(
            `Synced catalog & ${result.syncedCount || 0} queued sale(s); ${result.remainingCount} queued record(s) still waiting.`
          );
        } else {
          showToast('Store synced — latest catalog, settings & photos loaded and offline sales retried.');
        }
      } catch {
        if (isShopOwner && onOpenCloudSync) onOpenCloudSync();
        else showToast('Could not complete cloud sync right now. Offline records stay safe on this device.');
      } finally {
        setIsManualSyncing(false);
      }
      return;
    }
    if (onTriggerSync) {
      try {
        setIsManualSyncing(true);
        await onTriggerSync({ manual: true });
        showToast('Cloud sync complete. All device records are up to date.');
      } catch {
        if (isShopOwner && onOpenCloudSync) onOpenCloudSync();
      } finally {
        setIsManualSyncing(false);
      }
    } else if (isShopOwner && onOpenCloudSync) {
      onOpenCloudSync();
    }
  };

  const handleCopyShareInstructions = () => {
    const workerNote = `\n\nWorker Sign-In: Open link, sign in with your store PIN or Google account, and tap Cloud Sync to stay synced across devices.`;
    copyTextSafe(`${socialCaption.trim() || buildStandardPromoCaption()}${workerNote}`);
    setCopiedShareLink(true);
    showSocialHelperNotice('Promo caption, link & invite guide copied to clipboard!');
    setTimeout(() => setCopiedShareLink(false), 2500);
  };

  const handleShareInviteNative = () =>
    runLockedAction(
      'share',
      async () => {
        const textToShare = socialCaption.trim() || buildStandardPromoCaption();
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          try {
            await navigator.share({
              title: hasAvailableReferralCode
                ? 'Rofani POS — 22-Day Referral Trial'
                : 'Rofani POS — 7-Day Free Trial',
              text: textToShare,
              url: referralInviteUrl,
            });
            showSocialHelperNotice('Shared successfully!');
            return;
          } catch {
            // Fallback to clipboard copy
          }
        }
        copyTextSafe(textToShare);
        setCopiedShareLink(true);
        showSocialHelperNotice('Promo caption & link copied—ready to paste anywhere!');
        setTimeout(() => setCopiedShareLink(false), 2500);
      },
      { deferMs: 0 }
    );

  const handleFacebookShareClick = () => {
    const textToCopy = socialCaption.trim() || buildStandardPromoCaption();
    copyTextSafe(textToCopy);
    showSocialHelperNotice('Promo caption copied—paste it into your Facebook post!');
  };

  const handleTikTokShareClick = () => {
    const current = socialCaption.trim();
    const hasHashtags = /#RofaniPOS/i.test(current);
    const tikTokText = hasHashtags
      ? current
      : `${current ? `${current}\n\n` : `${buildTikTokPromoCaption()}\n\n`}#RofaniPOS #BiasharaKenya #ShopManagement #POSApp`;
    copyTextSafe(tikTokText);
    showSocialHelperNotice('Caption copied—paste it when uploading your TikTok video or photo!');
  };

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    socialCaption.trim() || buildStandardPromoCaption()
  )}`;
  const handleWhatsAppShare = () =>
    runLockedAction(
      'whatsapp',
      () => {
        const a = document.createElement('a');
        a.href = whatsappShareUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      },
      { deferMs: 0 }
    );
  const facebookShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    referralInviteUrl
  )}&quote=${encodeURIComponent(socialCaption.trim() || buildStandardPromoCaption())}`;
  const tiktokShareUrl = 'https://www.tiktok.com/';

  const displayName = storeName || 'Rofani POS';
  const isShopOwner = isShopOwnerRole(currentUser);
  const isSuperAdmin = Boolean(isOwnerAccount && isShopOwner);
  const canManageBranches = Boolean(
    (onOpenMultiBranch || onOpenStoreManager) && isShopOwner
  );
  const allowTab = (tab: TabKey) => !currentUser || hasTabPermission(currentUser, tab);
  const canInventoryRow = allowTab('inventory');
  const canStocktakeRow = allowTab('stocktake');
  const canOnlineOrdersRow = allowTab('onlineorders');
  const canMySalesRow =
    !currentUser ||
    canViewOwnSalesPermission(currentUser) ||
    canViewTodayShiftTotalPermission(currentUser) ||
    canViewAllSalesPermission(currentUser);
  const canSaleSection = allowTab('pos') || canMySalesRow || canUserAccessTab(currentUser, 'reports', isShopOwner);
  const canPurchaseSection = allowTab('purchasing');
  const canExpensesRow =
    !currentUser ||
    isShopOwner ||
    canManageExpensesPermission(currentUser) ||
    canAddDailyExpensePermission(currentUser) ||
    canViewOwnExpensesPermission(currentUser) ||
    canViewAllExpensesPermission(currentUser) ||
    canEditOrDeleteExpensesPermission(currentUser);
  const expenseAccessScopeLabel =
    !currentUser || isShopOwner || canViewAllExpensesPermission(currentUser) || canEditOrDeleteExpensesPermission(currentUser)
      ? 'All'
      : canViewOwnExpensesPermission(currentUser)
      ? 'Own'
      : 'Add Only';
  const canOnlineStoreRow = allowTab('onlinestore');
  const canReportsRow =
    !currentUser ||
    isShopOwner ||
    canViewFinancialReportsPermission(currentUser) ||
    canViewAllSalesPermission(currentUser);
  const canWorkersLoansRow =
    allowTab('attendance') || (currentUser ? canManageStaff(currentUser) : false);
  const canContactsRow = allowTab('contacts');
  const canAuditLogsRow = isShopOwner && allowTab('auditlogs');
  const canSettingsRow = isShopOwner && allowTab('settings');
  const canPrintQrLabels =
    isShopOwner || (currentUser ? hasWorkerPermission(currentUser, 'canGenerateBarcode') : false);
  const hasMyBusinessItems =
    canSaleSection ||
    canInventoryRow ||
    canPurchaseSection ||
    canStocktakeRow ||
    canOnlineOrdersRow ||
    canExpensesRow ||
    canOnlineStoreRow;
  const canCashBankSection =
    !currentUser || isShopOwner || canViewBankAndTillStatementPermission(currentUser);
  const hasFinanceStaffSection =
    canCashBankSection ||
    canExpensesRow ||
    canWorkersLoansRow ||
    canContactsRow ||
    canReportsRow ||
    canAuditLogsRow;
  const canUseInventoryTools =
    isShopOwner ||
    (currentUser
      ? canEditInventory(currentUser) || hasWorkerPermission(currentUser, 'canGenerateBarcode')
      : false);
  const canUseContactsMessaging = isShopOwner || allowTab('contacts');
  const hasImportantUtilitiesItems =
    isShopOwner || canManageBranches || canUseInventoryTools || canUseContactsMessaging || canSettingsRow;

  const resolvedPendingPoCount =
    pendingPurchaseOrdersCount ?? purchaseOrders.filter((p) => p.status === 'Pending').length;
  const resolvedPendingOrdersCount = pendingOnlineOrdersCount ?? 0;
  const resolvedCreditCustomersCount =
    creditCustomersCount ?? customers.filter((c) => (c.currentBalanceDue || 0) > 0).length;
  const resolvedAuditLogsCount = auditLogsCount ?? 0;

  const syncDotClass =
    cloudSyncStatus === 'quota_exceeded'
      ? 'bg-amber-400'
      : cloudSyncStatus === 'error'
      ? 'bg-rose-400'
      : cloudSyncStatus === 'offline'
      ? 'bg-slate-400'
      : cloudSyncStatus === 'syncing' || isManualSyncing
      ? 'bg-sky-400 animate-pulse'
      : 'bg-emerald-400';

  const resolvedStoreIdLabel = activeStoreId || 'local';
  const shortStoreId =
    resolvedStoreIdLabel.length > 14
      ? `${resolvedStoreIdLabel.slice(0, 6)}…${resolvedStoreIdLabel.slice(-4)}`
      : resolvedStoreIdLabel;
  const workerIdLabel = currentUser?.id || 'guest';
  const shortWorkerId =
    workerIdLabel.length > 12 ? `${workerIdLabel.slice(0, 10)}…` : workerIdLabel;
  const roleLabel = currentUser?.role || 'Staff';
  const lastSyncLabel = lastSyncedTime || 'Not yet';
  const lastErrLabel = lastSyncError ? lastSyncError : 'none';
  const lastDocsLabel = typeof lastSyncDocCount === 'number' ? String(lastSyncDocCount) : '—';
  const syncMetaTitle = `Store: ${resolvedStoreIdLabel} • Worker: ${workerIdLabel}/${roleLabel} • Last Sync: ${lastSyncLabel} • Docs: ${lastDocsLabel} • Queue: ${pendingCount} • Error: ${lastErrLabel}`;

  const [isRepairRunning, setIsRepairRunning] = useState(false);
  const [confirmMenuRepair, setConfirmMenuRepair] = useState(false);
  const [repairLabel, setRepairLabel] = useState<string | null>(null);
  const [repairBump, setRepairBump] = useState(0);
  const repairCooldown = React.useMemo(
    () => getRepairResyncCooldownInfo(activeStoreId || undefined),
    [activeStoreId, repairBump]
  );

  const handleRunMenuRepair = async () => {
    if (!onRepairResync || isRepairRunning) return;
    setConfirmMenuRepair(false);
    setIsRepairRunning(true);
    setRepairLabel('Starting batched repair...');
    try {
      const res = await onRepairResync((prog) => {
        setRepairLabel(`${prog.label} (${prog.percent}%)`);
      });
      setRepairBump((n) => n + 1);
      if (res.rateLimited) {
        setRepairLabel(`Cooldown active (~${res.cooldownInfo.remainingHours}h left)`);
      } else {
        setRepairLabel(
          `Done: ${res.counts.products} items · ${res.counts.transactions} sales · ${res.counts.cashTransactions} cash`
        );
      }
    } catch {
      setRepairLabel('Repair failed — offline queue untouched.');
    } finally {
      setIsRepairRunning(false);
    }
  };

  return (
    <div className="w-full min-h-full flex-1 flex flex-col bg-[#0f172a] text-slate-100 pb-28 font-sans">
      {/* 1. Single Compact Top Mobile Header (skipped when PhoneDeviceFrame renders it above) */}
      {!inPhoneFrame && (
        <header dir="ltr" className="sticky top-0 z-20 bg-[#0f172a]/95 backdrop-blur-md border-b border-slate-800 mb-3">
          <div className="py-2 px-3 flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => (onBack ? onBack() : onSelectTab('pos'))}
                className="h-8 px-2.5 rounded-xl bg-[#1e293b] hover:bg-slate-800 border border-slate-700/80 text-slate-100 hover:text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer transition active:scale-95"
                aria-label="Back to previous screen"
                title="Go Back"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>Back</span>
              </button>
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#1e293b] border border-slate-700/80 flex items-center justify-center text-sky-400 shrink-0">
                <Store className="w-4 h-4" />
              </div>
              <h1 className="text-xs sm:text-sm font-bold text-white truncate leading-tight min-w-0 flex-1">
                {displayName}
              </h1>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 flex-nowrap pr-0.5">
              <button
                type="button"
                id="btn-menu-header-sync-now"
                onClick={() => void handleManualSync()}
                disabled={isSyncBusy}
                className={`h-8 px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer transition disabled:opacity-60 ${
                  pendingCount > 0
                    ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/60 text-amber-200'
                    : 'bg-[#1e293b] hover:bg-slate-800 border-slate-700/80 text-sky-300 hover:text-white'
                }`}
                title={`Force-pull latest catalog, settings & photos and retry pending offline sales\n${syncMetaTitle}`}
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isSyncBusy ? 'animate-spin text-emerald-400' : ''}`} />
                <span>
                  {isSyncBusy ? 'Syncing...' : pendingCount > 0 ? `Sync Queue (${pendingCount})` : 'Sync Now'}
                </span>
              </button>

              <div className="hidden md:flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (isShopOwner && onOpenCloudSync) onOpenCloudSync();
                    else void handleManualSync();
                  }}
                  className="w-8 h-8 rounded-xl bg-[#1e293b] hover:bg-slate-800 border border-slate-700/70 text-slate-300 hover:text-white transition relative flex items-center justify-center shrink-0 cursor-pointer"
                  title={
                    cloudSyncStatus === 'quota_exceeded'
                      ? 'Local Cache Mode (Daily Cloud Quota Reached)'
                      : cloudSyncStatus === 'offline'
                      ? 'Local Cache Mode (Offline)'
                      : cloudSyncStatus === 'error'
                      ? 'Sync Issue — Tap to retry'
                      : 'Live Cloud Sync Active'
                  }
                  aria-label="Cloud Sync Status"
                >
                  <Cloud
                    className={`w-4 h-4 ${
                      cloudSyncStatus === 'quota_exceeded'
                        ? 'text-amber-400'
                        : cloudSyncStatus === 'offline'
                        ? 'text-slate-400'
                        : cloudSyncStatus === 'error'
                        ? 'text-rose-400'
                        : 'text-sky-400'
                    }`}
                  />
                  <span className={`w-2 h-2 rounded-full absolute top-1 right-1 ${syncDotClass}`} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (onOpenStockAlerts) onOpenStockAlerts();
                    else onSelectTab('inventory');
                  }}
                  className="w-8 h-8 rounded-xl bg-[#1e293b] hover:bg-slate-800 border border-slate-700/70 text-slate-300 hover:text-white transition relative flex items-center justify-center shrink-0 overflow-visible cursor-pointer"
                  title="Stock Alert Notifications"
                  aria-label="Stock Alert Notifications"
                >
                  <Bell className={`w-4 h-4 ${lowStockCount > 0 ? 'text-amber-400' : 'text-slate-300'}`} />
                  {lowStockCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold font-mono tabular-nums flex items-center justify-center ring-2 ring-[#0f172a]">
                      {lowStockCount}
                    </span>
                  )}
                </button>

                {isShopOwner && (
                  <button
                    type="button"
                    onClick={() => onSelectTab('settings')}
                    className="w-8 h-8 rounded-xl bg-[#1e293b] hover:bg-slate-800 border border-slate-700/70 text-slate-300 hover:text-white transition flex items-center justify-center shrink-0 cursor-pointer"
                    title="Settings"
                    aria-label="Settings"
                  >
                    <Settings className="w-4 h-4 text-slate-300" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Secondary Utility Strip on < 768px so nothing collides with Store Title */}
          <div className="md:hidden px-3 py-1.5 bg-slate-950/80 border-t border-slate-800/80 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                if (isShopOwner && onOpenCloudSync) onOpenCloudSync();
                else void handleManualSync();
              }}
              className="h-7 px-2.5 rounded-lg bg-[#1e293b] hover:bg-slate-800 border border-slate-700/70 text-[11px] font-bold text-slate-200 hover:text-white transition inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
              aria-label="Cloud Sync Status"
            >
              <Cloud
                className={`w-3.5 h-3.5 shrink-0 ${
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
                  : 'Live Cloud'}
              </span>
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${syncDotClass}`} />
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (onOpenStockAlerts) onOpenStockAlerts();
                  else onSelectTab('inventory');
                }}
                className="h-7 px-2.5 rounded-lg bg-[#1e293b] hover:bg-slate-800 border border-slate-700/70 text-slate-200 hover:text-white transition inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer text-[11px] font-bold"
                title="Stock Alert Notifications"
                aria-label="Stock Alert Notifications"
              >
                <Bell className={`w-3.5 h-3.5 shrink-0 ${lowStockCount > 0 ? 'text-amber-400' : 'text-slate-300'}`} />
                <span>Alerts</span>
                {lowStockCount > 0 && (
                  <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold font-mono tabular-nums inline-flex items-center justify-center">
                    {lowStockCount}
                  </span>
                )}
              </button>

              {onLockTerminal && (
                <button
                  type="button"
                  onClick={onLockTerminal}
                  className="h-7 w-7 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-300 hover:text-amber-200 transition flex items-center justify-center shrink-0 cursor-pointer"
                  title="Lock Terminal / Switch Staff PIN"
                  aria-label="Lock Terminal / Switch Staff PIN"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-300" />
                </button>
              )}

              {isShopOwner && (
                <button
                  type="button"
                  onClick={() => onSelectTab('settings')}
                  className="h-7 px-2.5 rounded-lg bg-[#1e293b] hover:bg-slate-800 border border-slate-700/70 text-slate-200 hover:text-white transition inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer text-[11px] font-bold"
                  title="Settings"
                  aria-label="Settings"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  <span>Settings</span>
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      {/* Inline Dark Toast Notice */}
      {statusNotice && (
        <div className={`max-w-xl mx-auto mb-3 ${inPhoneFrame ? '' : 'px-3 sm:px-4'}`}>
          <div className="bg-[#1e293b] border border-sky-500/40 text-sky-200 px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-xs">
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-slate-400 hover:text-white p-1 cursor-pointer"
              aria-label="Dismiss notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Scrollable Grouped Dark Cards */}
      <div className={`max-w-xl mx-auto ${inPhoneFrame ? 'pb-28' : 'px-3 sm:px-4 pb-28'} space-y-3 text-xs`}>
        {/* Quick Session Controls: Lock / Switch Staff PIN & Log Out */}
        {(onLockTerminal || onSignOutCloud) && (
          <section className="grid grid-cols-2 gap-2">
            {onLockTerminal && (
              <button
                type="button"
                id="btn-menu-lock-switch-pin"
                onClick={onLockTerminal}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 hover:text-amber-100 text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">Lock / Switch Staff PIN</span>
              </button>
            )}
            {onSignOutCloud && (
              <button
                type="button"
                id="btn-menu-quick-logout"
                onClick={() => onSignOutCloud()}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/40 text-rose-200 hover:text-rose-100 text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                <span className="truncate">Log Out</span>
              </button>
            )}
          </section>
        )}

        {/* Top Store Header & Quick Backup Card */}
        <section className="bg-[#1e293b] rounded-2xl border border-slate-700/80 p-3.5 space-y-3 shadow-lg shadow-slate-950/30">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
                <Store className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Active Store / Branch
                </div>
                <div className="text-sm font-extrabold text-white truncate">
                  {displayName}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {canManageBranches && (
                <button
                  type="button"
                  onClick={() => {
                    if (isMultiBranch && onOpenMultiBranch) onOpenMultiBranch();
                    else if (onOpenStoreManager) onOpenStoreManager();
                    else onSelectTab('settings');
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-sky-300 inline-flex items-center gap-1 cursor-pointer transition"
                  title="Manage Stores & Branches"
                >
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden xs:inline">Switch Store</span>
                  <span className="xs:hidden">Stores</span>
                </button>
              )}
              {isShopOwner && (
                <button
                  type="button"
                  onClick={() => onSelectTab('settings')}
                  className="w-8 h-8 rounded-xl bg-[#0f172a] hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition"
                  title="Store Settings"
                  aria-label="Store Settings"
                >
                  <Settings className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="bg-[#0f172a]/90 border border-slate-700/80 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative w-8 h-8 rounded-xl bg-[#1e293b] border border-slate-700 flex items-center justify-center shrink-0">
                <Cloud
                  className={`w-4 h-4 ${
                    cloudSyncStatus === 'quota_exceeded'
                      ? 'text-amber-400'
                      : cloudSyncStatus === 'offline' || !isOnline
                      ? 'text-slate-400'
                      : cloudSyncStatus === 'error'
                      ? 'text-rose-400'
                      : 'text-sky-400'
                  }`}
                />
                <span className={`w-2 h-2 rounded-full absolute top-1 right-1 ${syncDotClass}`} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] text-slate-400 font-semibold uppercase tracking-wide flex items-center gap-1.5">
                  <span>Cloud Sync</span>
                  {pendingCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 font-mono text-[9px] font-bold">
                      {pendingCount} Queued
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-bold text-slate-200 truncate">
                  {pendingCount > 0
                    ? `${pendingCount} offline sale / record(s) waiting to sync`
                    : !isOnline
                    ? 'Offline — queued sales saved locally'
                    : 'Pull catalog, settings & photos + retry queue'}
                </div>
                <div
                  className="text-[9.5px] font-mono text-slate-400 truncate mt-0.5 tabular-nums"
                  title={syncMetaTitle}
                >
                  Store: {shortStoreId} · {shortWorkerId}/{roleLabel} · Sync: {lastSyncLabel} · Docs: {lastDocsLabel} · Q:{pendingCount}
                </div>
                {lastSyncError && (
                  <div
                    className="text-[9.5px] font-mono text-amber-300 truncate mt-0.5"
                    title={lastSyncError}
                  >
                    Err: {lastSyncError}
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              id="btn-menu-sync-now"
              onClick={() => void handleManualSync()}
              disabled={isSyncBusy}
              className={`px-3.5 py-2 rounded-xl font-extrabold text-[11px] inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap shadow-sm cursor-pointer transition active:scale-95 disabled:opacity-60 ${
                pendingCount > 0
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  : 'bg-sky-600 hover:bg-sky-500 text-white'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncBusy ? 'animate-spin' : ''}`} />
              <span>
                {isSyncBusy ? 'Syncing...' : pendingCount > 0 ? `Sync Queue (${pendingCount})` : 'Sync Now'}
              </span>
            </button>
          </div>

          {onRepairResync && (
            <div className="bg-[#0f172a]/85 border border-emerald-500/30 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] text-emerald-300 font-bold uppercase tracking-wide">
                  Missing History / Cash-in-Hand Fix
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {repairLabel
                    ? repairLabel
                    : repairCooldown.isOnCooldown
                    ? `Repaired recently • next allowed in ~${repairCooldown.remainingHours}h`
                    : 'Batched 50-doc sync (keeps offline queue safe)'}
                </div>
              </div>
              {!confirmMenuRepair ? (
                <button
                  type="button"
                  onClick={() => setConfirmMenuRepair(true)}
                  disabled={isRepairRunning || repairCooldown.isOnCooldown || isSyncBusy}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 font-bold text-[10px] shrink-0 whitespace-nowrap disabled:opacity-50 cursor-pointer"
                >
                  {isRepairRunning
                    ? 'Repairing...'
                    : repairCooldown.isOnCooldown
                    ? `Wait ${repairCooldown.remainingHours}h`
                    : 'Repair / Full Resync (Once)'}
                </button>
              ) : (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleRunMenuRepair()}
                    className="px-2 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-[10px] cursor-pointer"
                  >
                    Run
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmMenuRepair(false)}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[10px] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}

          {isShopOwner && (
            <div className="bg-[#0f172a]/85 border border-slate-700/70 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="text-[10px] text-slate-400 font-semibold uppercase tracking-wide">
                  Last Store Backup
                </div>
                <div className="text-[11px] font-bold text-slate-200 truncate">
                  {formatLastBackupTimestamp(lastBackupMeta?.timestamp)}
                </div>
              </div>
              <button
                type="button"
                id="btn-menu-quick-backup-now"
                onClick={() => {
                  if (onDownloadBackupPhone) {
                    onDownloadBackupPhone();
                    setLastBackupMeta(getLastBackupMeta());
                    showToast('Store backup (.json) saved to your device.');
                  } else {
                    onSelectTab('settings');
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-extrabold text-[11px] inline-flex items-center gap-1.5 shrink-0 shadow-sm cursor-pointer transition"
              >
                <HardDriveDownload className="w-3.5 h-3.5" />
                <span>Back up now</span>
              </button>
            </div>
          )}
        </section>

        {/* Instant Mobile Quick Actions: Make Sale & Print QR Labels side-by-side */}
        {(allowTab('pos') || canPrintQrLabels) && (
          <div className={`grid gap-2.5 ${allowTab('pos') && canPrintQrLabels ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {allowTab('pos') && (
              <button
                type="button"
                id="btn-menu-make-sale-shortcut"
                onClick={() => onSelectTab('pos')}
                className="w-full min-h-[60px] bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 active:scale-[0.99] text-white rounded-2xl px-3 py-3 flex items-center justify-between gap-2 shadow-lg shadow-emerald-950/40 border border-emerald-400/30 transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <Plus className="w-4 h-4 text-white" />
                  </div>
                  <div className="text-left min-w-0">
                    <div className="text-[13px] font-extrabold tracking-tight leading-tight">Make Sale</div>
                    <div className="text-[10px] text-emerald-100/90 font-medium leading-tight">
                      POS &amp; M-Pesa
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-white/90 shrink-0" />
              </button>
            )}

            {canPrintQrLabels && (
              <button
                type="button"
                id="btn-menu-print-qr-labels"
                onClick={() => {
                  if (onOpenBarcodePrinter) onOpenBarcodePrinter();
                  else onSelectTab('inventory');
                }}
                className="w-full min-h-[60px] bg-[#1e293b] hover:bg-slate-800 active:scale-[0.99] text-slate-100 rounded-2xl px-3 py-3 flex items-center justify-between gap-2 shadow-lg shadow-slate-950/30 border border-sky-500/40 transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
                    <QrCode className="w-4 h-4 text-sky-400" />
                  </div>
                  <div className="text-left min-w-0">
                    <div className="text-[13px] font-extrabold tracking-tight text-white leading-tight">Print QR Labels</div>
                    <div className="text-[10px] text-sky-300/90 font-medium leading-tight">
                      Scan &amp; Batch Print
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-sky-400/90 shrink-0" />
              </button>
            )}
          </div>
        )}

        {/* Card 1: Operations & My Business */}
        {hasMyBusinessItems && (
        <section className="bg-[#1e293b] rounded-2xl border border-slate-700/70 overflow-hidden divide-y divide-slate-700/70">
          <div className="px-4 py-3 text-xs font-bold text-slate-300 tracking-wide">
            Operations &amp; My Business
          </div>

          {/* Sale Accordion */}
          {canSaleSection && (
          <div>
            <button
              type="button"
              onClick={() => toggleAccordion('sale')}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <ShoppingBag className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white">Sale</span>
              </div>
              {accordions.sale ? (
                <ChevronUp className="w-4 h-4 text-[#38bdf8] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>
            {accordions.sale && (
              <div className="bg-[#0f172a]/70 border-t border-slate-700/60 divide-y divide-slate-800/80 pl-11 pr-4">
                {canMySalesRow && (
                  <button
                    type="button"
                    onClick={() => onSelectTab('mysales')}
                    className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-emerald-300 hover:text-emerald-200 transition cursor-pointer"
                  >
                    <span className="font-semibold">My Sales / Own Receipts</span>
                    <ChevronRight className="w-4 h-4 text-emerald-400" />
                  </button>
                )}
                {canReportsRow && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onNavigateReports) onNavigateReports('sale_report');
                      else onSelectTab('reports');
                    }}
                    className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                  >
                    <span className="font-medium">Sale Invoice</span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </button>
                )}
                {allowTab('contacts') && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (onNavigateContacts) onNavigateContacts('deposits');
                        else onSelectTab('contacts');
                      }}
                      className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                    >
                      <span className="font-medium">Payment-In</span>
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (onNavigateContacts) onNavigateContacts('returns');
                        else onSelectTab('contacts');
                      }}
                      className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                    >
                      <span className="font-medium">Sale Return (Credit Note)</span>
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </button>
                  </>
                )}
                {allowTab('pos') && (
                  <>
                    <button
                      type="button"
                      onClick={() => setCommercialDocMode('quotation')}
                      className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                    >
                      <span className="font-medium">Estimate / Quotation</span>
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommercialDocMode('delivery_note')}
                      className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                    >
                      <span className="font-medium">Delivery Note</span>
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectTab('pos')}
                      className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-emerald-300 hover:text-emerald-200 transition cursor-pointer"
                    >
                      <span className="font-semibold">Mobile POS</span>
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          )}

          {/* Purchase & Expenses Accordion */}
          {(canPurchaseSection || canExpensesRow) && (
          <div>
            <button
              type="button"
              onClick={() => toggleAccordion('purchase')}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <Receipt className="w-4 h-4 text-amber-400 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white">Purchase &amp; Expenses</span>
              </div>
              {accordions.purchase ? (
                <ChevronUp className="w-4 h-4 text-[#38bdf8] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>
            {accordions.purchase && (
              <div className="bg-[#0f172a]/70 border-t border-slate-700/60 divide-y divide-slate-800/80 pl-11 pr-4">
                {canPurchaseSection && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (onNavigatePurchasing) onNavigatePurchasing('purchase_bills');
                        else onSelectTab('purchasing');
                      }}
                      className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                    >
                      <span className="font-medium">Stock-In / Purchase Bill</span>
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (onNavigatePurchasing) onNavigatePurchasing('pos_list');
                        else onSelectTab('purchasing');
                      }}
                      className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                    >
                      <span className="font-medium">Purchase Order</span>
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (onNavigatePurchasing) onNavigatePurchasing('payment_out');
                        else onSelectTab('purchasing');
                      }}
                      className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                    >
                      <span className="font-medium">Payment-Out</span>
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </button>
                  </>
                )}
                {canExpensesRow && (
                  <button
                    type="button"
                    id="btn-menu-purchase-expenses-item"
                    onClick={() => onSelectTab('expenses')}
                    className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                  >
                    <span className="font-medium flex items-center gap-2">
                      <span>Expenses</span>
                      {!isShopOwner && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-700/60 text-amber-300">
                          {expenseAccessScopeLabel}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </button>
                )}
              </div>
            )}
          </div>
          )}

          {/* Direct Operations Rows (100% Parity with Slide-Out Drawer) */}
          {canInventoryRow && (
            <button
              type="button"
              id="btn-menu-stock-inventory"
              onClick={() => onSelectTab('inventory')}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <Package className="w-4 h-4 text-sky-400 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white">Stock &amp; Inventory</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {lowStockCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/90 text-white text-[10px] font-bold font-mono tabular-nums">
                    {lowStockCount}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
            </button>
          )}

          {canPurchaseSection && (
            <button
              type="button"
              id="btn-menu-purchasing-suppliers"
              onClick={() => onSelectTab('purchasing')}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <Truck className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white">Purchasing &amp; Suppliers</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {resolvedPendingPoCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold font-mono tabular-nums">
                    {resolvedPendingPoCount}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
            </button>
          )}

          {canStocktakeRow && (
            <button
              type="button"
              id="btn-menu-physical-audit"
              onClick={() => onSelectTab('stocktake')}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <ClipboardList className="w-4 h-4 text-sky-300 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white">Physical Audit</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          )}

          {canOnlineOrdersRow && (
            <button
              type="button"
              id="btn-menu-orders-deals"
              onClick={() => onSelectTab('onlineorders')}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <Tag className="w-4 h-4 text-amber-400 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white">Orders &amp; Deals</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {resolvedPendingOrdersCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold font-mono tabular-nums">
                    {resolvedPendingOrdersCount}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
            </button>
          )}

          {/* My Online Store */}
          {canOnlineStoreRow && (
          <button
            type="button"
            onClick={() => onSelectTab('onlinestore')}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <Globe className="w-4 h-4 text-sky-400 shrink-0" strokeWidth={1.75} />
              <span className="text-[13px] font-semibold text-white">My Online Store</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
          )}
        </section>
        )}

        {/* Card 2: Finance, Staff & Reports (Cash & Bank + Staff & CRM + Audit) */}
        {hasFinanceStaffSection && (
        <section className="bg-[#1e293b] rounded-2xl border border-slate-700/70 overflow-hidden divide-y divide-slate-700/70">
          <button
            type="button"
            onClick={() => toggleAccordion('cashBank')}
            className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
          >
            <span className="text-xs font-bold text-slate-300 tracking-wide">
              Finance, Staff &amp; Cash Bank
            </span>
            {accordions.cashBank ? (
              <ChevronUp className="w-4 h-4 text-[#38bdf8] shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </button>

          {accordions.cashBank && (
            <div className="divide-y divide-slate-700/70">
              {canCashBankSection && (
                <>
                  <button
                    type="button"
                    id="btn-menu-cash-in-out"
                    onClick={() => onSelectTab('cashmanagement')}
                    className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <Landmark className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
                      <span className="text-[13px] font-semibold text-white">Cash In &amp; Out</span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectTab('cashinhand')}
                    className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <Wallet className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
                      <span className="text-[13px] font-semibold text-white">Cash In-Hand</span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>

                  {isShopOwner && (
                  <button
                    type="button"
                    onClick={() => onSelectTab('bankaccounts')}
                    className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <Landmark className="w-4 h-4 text-sky-400 shrink-0" strokeWidth={1.75} />
                      <span className="text-[13px] font-semibold text-white">Bank Accounts</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {bankAccounts.length > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/30 text-[10px] font-bold text-sky-300 font-mono">
                          {bankAccounts.length}
                        </span>
                      )}
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </div>
                  </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (onNavigateCashbook) onNavigateCashbook('ledger');
                      else onSelectTab('cashmanagement');
                    }}
                    className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <FileCheck className="w-4 h-4 text-slate-300 shrink-0" strokeWidth={1.75} />
                      <span className="text-[13px] font-semibold text-white">Cashflow Ledger</span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                </>
              )}

              {canExpensesRow && (
                <button
                  type="button"
                  id="btn-menu-expenses-shortcut"
                  onClick={() => onSelectTab('expenses')}
                  className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3.5">
                    <DollarSign className="w-4 h-4 text-amber-400 shrink-0" strokeWidth={1.75} />
                    <span className="text-[13px] font-semibold text-white">Expenses</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              )}

              {canWorkersLoansRow && (
                <button
                  type="button"
                  id="btn-menu-workers-loans"
                  onClick={() => onSelectTab('attendance')}
                  className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3.5">
                    <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
                    <span className="text-[13px] font-semibold text-white">Workers &amp; Loans</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              )}

              {canContactsRow && (
                <button
                  type="button"
                  id="btn-menu-contacts-crm"
                  onClick={() => {
                    if (onNavigateContacts) onNavigateContacts('directory');
                    else onSelectTab('contacts');
                  }}
                  className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3.5">
                    <Users className="w-4 h-4 text-sky-400 shrink-0" strokeWidth={1.75} />
                    <span className="text-[13px] font-semibold text-white">Contacts &amp; CRM</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {resolvedCreditCustomersCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/90 text-white text-[10px] font-bold font-mono tabular-nums">
                        {resolvedCreditCustomersCount}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </div>
                </button>
              )}

              {canReportsRow && (
                <button
                  type="button"
                  onClick={() => onSelectTab('reports')}
                  className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3.5">
                    <FileText className="w-4 h-4 text-indigo-400 shrink-0" strokeWidth={1.75} />
                    <span className="text-[13px] font-semibold text-white">Reports</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              )}

              {canAuditLogsRow && (
                <button
                  type="button"
                  id="btn-menu-audit-trail"
                  onClick={() => onSelectTab('auditlogs')}
                  className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3.5">
                    <ShieldAlert className="w-4 h-4 text-purple-400 shrink-0" strokeWidth={1.75} />
                    <span className="text-[13px] font-semibold text-white">Audit Trail</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {resolvedAuditLogsCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300 font-mono tabular-nums">
                        {resolvedAuditLogsCount}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </div>
                </button>
              )}
            </div>
          )}
        </section>
        )}

        {/* Card 3: Storefront, AI & Growth */}
        <section className="bg-[#1e293b] rounded-2xl border border-slate-700/70 overflow-hidden divide-y divide-slate-700/70">
          <div className="px-4 py-3 text-xs font-bold text-slate-300 tracking-wide">
            Storefront, AI &amp; Growth
          </div>

          <button
            type="button"
            id="btn-menu-ai-worker-copilot"
            onClick={() => {
              if (onOpenAiAssistant) onOpenAiAssistant();
              else showToast('AI Worker Co-Pilot is available for store guidance.');
            }}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" strokeWidth={1.75} />
              <span className="text-[13px] font-semibold text-white">AI Worker Co-Pilot</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {isShopOwner && (
            <button
              type="button"
              id="btn-menu-share-menu-hub"
              onClick={openShareAppModal}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <Share2 className="w-4 h-4 text-sky-400 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white">Share &amp; Menu Hub</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          )}
        </section>

        {/* Card 4: Data & Store Settings + Important Utilities */}
        {hasImportantUtilitiesItems && (
        <section className="bg-[#1e293b] rounded-2xl border border-slate-700/70 overflow-hidden divide-y divide-slate-700/70">
          <div className="px-4 py-3 text-xs font-bold text-slate-300 tracking-wide">
            Data &amp; Store Settings &middot; Utilities
          </div>

          {canSettingsRow && (
            <>
              <button
                type="button"
                id="btn-menu-data-store-settings"
                onClick={() => onSelectTab('settings')}
                className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Database className="w-4 h-4 text-sky-400 shrink-0" strokeWidth={1.75} />
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-white truncate">
                      Data &amp; Store Settings
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      Store Settings, Business Type, Tax &amp; Staff PINs
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                id="btn-menu-store-settings-direct"
                onClick={() => onSelectTab('settings')}
                className="w-full min-h-[50px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <Settings className="w-4 h-4 text-slate-300 shrink-0" strokeWidth={1.75} />
                  <span className="text-[13px] font-semibold text-white">Store Settings</span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                id="btn-menu-storage-analyzer"
                onClick={() => setShowStorageAnalyzerModal(true)}
                className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <HardDrive className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-white truncate">
                      Store Storage Analyzer
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      Inspect cache, IndexedDB &amp; optimize browser storage
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </>
          )}

          {isShopOwner && (
          <button
            type="button"
            onClick={() => {
              if (onOpenCloudSync) onOpenCloudSync();
              else handleManualSync();
            }}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <Cloud className="w-4 h-4 text-slate-300 shrink-0" strokeWidth={1.75} />
              <span className="text-[13px] font-semibold text-white">Sync &amp; Share</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
          )}

          {canManageBranches && (
          <button
            type="button"
            id="btn-menu-multi-branch"
            onClick={() => {
              if (onOpenMultiBranch) onOpenMultiBranch();
              else if (onOpenStoreManager) onOpenStoreManager();
              else onSelectTab('settings');
            }}
            className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between bg-sky-950/20 hover:bg-sky-950/40 transition text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0 pr-2">
              <GitBranch className="w-4 h-4 text-sky-400 shrink-0" strokeWidth={1.75} />
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-white truncate">
                  {isMultiBranch ? (businessGroupName || 'Multi-Branch Group') : 'Run more than one shop?'}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {isMultiBranch
                    ? `${branchCount} ${branchCount === 1 ? 'branch' : 'branches'} • Switch & combined report`
                    : 'Upgrade to Multi-Branch (keep current shop intact)'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/30 text-[10px] font-bold text-sky-300">
                {isMultiBranch ? `${branchCount} Branches` : 'Multi-Branch'}
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </div>
          </button>
          )}

          {canManageBranches && (
          <button
            type="button"
            onClick={() => {
              if (onOpenStoreManager) onOpenStoreManager();
              else onSelectTab('settings');
            }}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <Building2 className="w-4 h-4 text-indigo-400 shrink-0" strokeWidth={1.75} />
              <span className="text-[13px] font-semibold text-white">Multi-Store Switch / Branches</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {typeof storesCount === 'number' && storesCount > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300 font-mono">
                  {storesCount}
                </span>
              )}
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </div>
          </button>
          )}

          {/* Backup / Restore Accordion */}
          {isShopOwner && (
          <div>
            <button
              type="button"
              onClick={() => toggleAccordion('backup')}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <Database className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white">Backup / Restore</span>
              </div>
              {accordions.backup ? (
                <ChevronUp className="w-4 h-4 text-[#38bdf8] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>
            {accordions.backup && (
              <div className="bg-[#0f172a]/70 border-t border-slate-700/60 divide-y divide-slate-800/80 pl-11 pr-4">
                <div className="min-h-[48px] py-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenEmailBackup) onOpenEmailBackup();
                      else onSelectTab('settings');
                    }}
                    className="flex-1 text-left flex items-center gap-2 text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-medium truncate">Auto Backup</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {backupSettings.enabled
                          ? `Daily ${String(backupSettings.scheduledHour ?? 21).padStart(2, '0')}:00 EAT to ${backupSettings.recipientEmail || 'email'}`
                          : 'Off — tap switch to enable daily backup'}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={backupSettings.enabled}
                    aria-label="Toggle Auto Backup"
                    onClick={() => {
                      const nextEnabled = !backupSettings.enabled;
                      const updated = saveBackupSettings({ enabled: nextEnabled });
                      setBackupSettings(updated);
                      const fallbackEmail =
                        (updated.recipientEmail || storeProfile?.backupEmail || cloudUserEmail || '').trim();
                      const scheduleStr = `${String(updated.scheduledHour ?? 21).padStart(2, '0')}:00 EAT`;
                      if (onToggleAutoBackup) {
                        Promise.resolve(onToggleAutoBackup(nextEnabled, fallbackEmail, scheduleStr)).catch(() => {});
                      }
                      showToast(
                        nextEnabled
                          ? `Daily Auto Backup enabled (${scheduleStr}).`
                          : 'Daily Auto Backup turned off.'
                      );
                    }}
                    className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                      backupSettings.enabled ? 'bg-emerald-500' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                        backupSettings.enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (onDownloadBackupPhone) {
                      onDownloadBackupPhone();
                      setLastBackupMeta(getLastBackupMeta());
                    } else {
                      onSelectTab('settings');
                    }
                  }}
                  className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                >
                  <span className="font-medium flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    Backup to Phone (.JSON)
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (onOpenEmailBackup) onOpenEmailBackup();
                    else onSelectTab('settings');
                  }}
                  className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                >
                  <div className="min-w-0 text-left">
                    <span className="font-medium flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="truncate">Backup to Email</span>
                    </span>
                    {backupSettings.recipientEmail && (
                      <div className="text-[10px] text-slate-400 pl-5 truncate">
                        {backupSettings.recipientEmail}
                      </div>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (onRestoreBackupPayload) {
                      setShowDirectRestoreModal(true);
                    } else if (onRestoreBackupFile) {
                      onRestoreBackupFile();
                    } else {
                      onSelectTab('settings');
                    }
                  }}
                  className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                >
                  <span className="font-medium flex items-center gap-2">
                    <Upload className="w-3.5 h-3.5 text-amber-400" />
                    Restore Backup
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>

                <button
                  type="button"
                  onClick={() => void handleManualSync()}
                  disabled={isSyncBusy}
                  className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer disabled:opacity-60"
                >
                  <span className="font-medium flex items-center gap-2">
                    <Cloud className={`w-3.5 h-3.5 text-sky-400 ${isSyncBusy ? 'animate-spin' : ''}`} />
                    {isSyncBusy ? 'Syncing Store...' : pendingCount > 0 ? `Sync Queue (${pendingCount})` : 'Sync Now (Cloud Firestore)'}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (onOpenZeroTransactionsReset) onOpenZeroTransactionsReset();
                    else onSelectTab('settings');
                  }}
                  className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-rose-200 hover:text-rose-300 transition cursor-pointer"
                >
                  <span className="font-medium flex items-center gap-2">
                    <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
                    Zero Transactions &amp; Reset Stock (0)
                  </span>
                  <ChevronRight className="w-4 h-4 text-rose-400/70" />
                </button>
              </div>
            )}
          </div>
          )}

          {/* Utilities Accordion */}
          {(canUseInventoryTools || canUseContactsMessaging) && (
          <div>
            <button
              type="button"
              onClick={() => toggleAccordion('utilities')}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <Wrench className="w-4 h-4 text-sky-400 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white">Utilities</span>
              </div>
              {accordions.utilities ? (
                <ChevronUp className="w-4 h-4 text-[#38bdf8] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>
            {accordions.utilities && (
              <div className="bg-[#0f172a]/70 border-t border-slate-700/60 divide-y divide-slate-800/80 pl-11 pr-4">
                {isShopOwner && (
                  <button
                    type="button"
                    onClick={() => setShowVerifyDataModal(true)}
                    className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                  >
                    <span className="font-medium flex items-center gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
                      Verify My Data
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </button>
                )}

                {(isShopOwner || (currentUser ? canEditInventory(currentUser) : false)) && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenImportItems) onOpenImportItems();
                        else onSelectTab('inventory');
                      }}
                      className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                    >
                      <span className="font-medium flex items-center gap-2">
                        <Upload className="w-3.5 h-3.5 text-emerald-400" />
                        Import Items
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </button>

                    {isShopOwner && (
                      <button
                        type="button"
                        onClick={() => {
                          const curr = getActiveStoreCurrency();
                          const csv = buildProductsCatalogCSV({
                            products,
                            suppliers,
                            currency: curr,
                          });
                          const fileName = `Rofani_Items_${new Date().toISOString().slice(0, 10)}.csv`;
                          triggerBrowserDownload(csv, fileName, 'text/csv;charset=utf-8');
                          showToast(`Exported ${products.length} item(s) to ${fileName}.`);
                        }}
                        className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                      >
                        <span className="font-medium flex items-center gap-2">
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                          Export Items (CSV)
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-500" />
                      </button>
                    )}
                  </>
                )}

                {isShopOwner && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowRecycleBinModal(true)}
                      className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                    >
                      <span className="font-medium flex items-center gap-2">
                        <Trash2 className="w-3.5 h-3.5 text-amber-400" />
                        Recycle Bin (30 Days)
                      </span>
                      <div className="flex items-center gap-1.5">
                        {activeRecycleBinCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold font-mono">
                            {activeRecycleBinCount}
                          </span>
                        )}
                        <ChevronRight className="w-4 h-4 text-slate-500" />
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowCloseYearModal(true)}
                      className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                    >
                      <span className="font-medium flex items-center gap-2">
                        <Archive className="w-3.5 h-3.5 text-indigo-400" />
                        Close Financial Year
                      </span>
                      <div className="flex items-center gap-1.5">
                        {closedFinancialYears.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 text-[10px] font-bold font-mono">
                            {closedFinancialYears.length}
                          </span>
                        )}
                        <ChevronRight className="w-4 h-4 text-slate-500" />
                      </div>
                    </button>
                  </>
                )}

                {(isShopOwner || hasWorkerPermission(currentUser, 'canGenerateBarcode')) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenBarcodePrinter) onOpenBarcodePrinter();
                      else onSelectTab('inventory');
                    }}
                    className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                  >
                    <span className="font-medium flex items-center gap-2">
                      <QrCode className="w-3.5 h-3.5 text-slate-300" />
                      QR Generator
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </button>
                )}

                {(isShopOwner || (currentUser ? canEditInventory(currentUser) : false)) && (
                  <button
                    type="button"
                    onClick={() => onSelectTab('inventory')}
                    className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                  >
                    <span className="font-medium">Bulk Price Update</span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </button>
                )}

                {canUseContactsMessaging && (
                  <button
                    type="button"
                    id="btn-menu-bulk-customer-sms"
                    onClick={() => {
                      if (onOpenBulkSms) onOpenBulkSms();
                      else onSelectTab('contacts');
                    }}
                    className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-sky-300 hover:text-sky-200 transition cursor-pointer"
                  >
                    <span className="font-semibold flex items-center gap-2">
                      <Send className="w-3.5 h-3.5 text-sky-400" />
                      Bulk Customer SMS &amp; Promo
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-[10px] font-bold text-sky-300">
                        SMS / WA
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  id="btn-menu-calculator-tools"
                  onClick={() => setShowCalculatorModal(true)}
                  className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                >
                  <span className="font-medium flex items-center gap-2">
                    <Calculator className="w-3.5 h-3.5 text-sky-400" />
                    Calculator &amp; Tools
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
              </div>
            )}
          </div>
          )}
        </section>
        )}

        {/* Card 4: Others */}
        <section className="bg-[#1e293b] rounded-2xl border border-slate-700/70 overflow-hidden divide-y divide-slate-700/70">
          <div className="px-4 py-3 text-xs font-bold text-slate-300 tracking-wide">
            Others
          </div>

          {isShopOwner && (
          <button
            type="button"
            onClick={() => {
              if (onOpenPlansPricing) {
                onOpenPlansPricing();
              } else {
                setActiveModal('plans');
              }
            }}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <Award className="w-4 h-4 text-amber-400 shrink-0" strokeWidth={1.75} />
              <span className="text-[13px] font-semibold text-white truncate">Plans &amp; Pricing</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {(() => {
                if (isOwnerAccount) {
                  return (
                    <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/30 text-[10px] font-bold text-sky-300">
                      Owner
                    </span>
                  );
                }
                if (storeProfile) {
                  const expMs = storeProfile.expiresAt ? Date.parse(storeProfile.expiresAt) : 0;
                  const daysLeft = expMs > 0 ? Math.max(0, Math.ceil((expMs - Date.now()) / 86400000)) : 0;
                  const isExpired = storeProfile.subscriptionStatus === 'expired' || (expMs > 0 && expMs <= Date.now());
                  return (
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                        isExpired
                          ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                          : storeProfile.planType === 'trial'
                          ? 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                          : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      }`}
                    >
                      {isExpired
                        ? 'Expired'
                        : storeProfile.planType === 'trial'
                        ? `Trial · ${daysLeft}d`
                        : storeProfile.planType === 'annual'
                        ? '12 Months'
                        : storeProfile.planType === 'biannual'
                        ? '6 Months'
                        : storeProfile.planType === 'quarterly'
                        ? '3 Months'
                        : '30 Days'}
                    </span>
                  );
                }
                return null;
              })()}
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </div>
          </button>
          )}

          {isShopOwner && (
          <button
            type="button"
            onClick={openShareAppModal}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <Megaphone className="w-4 h-4 text-sky-400 shrink-0" strokeWidth={1.75} />
              <span className="text-[13px] font-semibold text-white truncate">
                Share App &amp; Social Media
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                WhatsApp · FB · TikTok
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </div>
          </button>
          )}

          {isShopOwner && onOpenShopQrShare && (
            <button
              type="button"
              onClick={onOpenShopQrShare}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <QrCode className="w-4 h-4 text-sky-400 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white truncate">
                  Shop QR &amp; Share Link
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/30 text-[10px] font-bold text-sky-300">
                  QR Badge
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
            </button>
          )}

          {isShopOwner && onOpenDigitalBusinessCard && (
            <button
              type="button"
              id="btn-menu-digital-business-card"
              onClick={onOpenDigitalBusinessCard}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <CreditCard className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white truncate">
                  Digital Business Card
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                  QR + Card
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
            </button>
          )}

          {isSuperAdmin && onOpenSuperAdmin && (
            <button
              type="button"
              id="btn-menu-super-admin-subscribers"
              onClick={onOpenSuperAdmin}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between bg-sky-950/25 hover:bg-sky-950/45 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <ShieldCheck className="w-4 h-4 text-[#38bdf8] shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white truncate">
                  Manage Subscribers
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-500/40 text-[10px] font-extrabold text-sky-300 uppercase">
                  Super Admin
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
            </button>
          )}

          <button
            type="button"
            id="btn-menu-about-us"
            onClick={() => {
              if (onOpenAboutUs) onOpenAboutUs();
              else onSelectTab('about');
            }}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <Info className="w-4 h-4 text-orange-400 shrink-0" strokeWidth={1.75} />
              <span className="text-[13px] font-semibold text-white truncate">About Us &amp; Why Choose Us</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {isShopOwner && (onStartClientDemo || onExitClientDemo) && (
            <button
              type="button"
              id="btn-menu-live-client-demo"
              onClick={() => {
                if (isClientDemoMode && onExitClientDemo) {
                  onExitClientDemo();
                } else if (onStartClientDemo) {
                  onStartClientDemo();
                }
              }}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Play className="w-4 h-4 text-emerald-400 fill-current shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white truncate">
                  {isClientDemoMode ? 'Exit Live Client Demo' : 'Live Client Demo Sandbox'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                  {isClientDemoMode ? 'Active' : 'Pitch Mode'}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
            </button>
          )}

          {/* Grow Your Business Accordion */}
          {isShopOwner && (
          <div>
            <button
              type="button"
              onClick={() => toggleAccordion('grow')}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <TrendingUp className="w-4 h-4 text-slate-300 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white">Grow Your Business</span>
              </div>
              {accordions.grow ? (
                <ChevronUp className="w-4 h-4 text-[#38bdf8] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>
            {accordions.grow && (
              <div className="bg-[#0f172a]/70 border-t border-slate-700/60 divide-y divide-slate-800/80 pl-11 pr-4">
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenWhatsAppTemplates) onOpenWhatsAppTemplates();
                    else onSelectTab('reports');
                  }}
                  className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-emerald-300 hover:text-emerald-200 transition cursor-pointer"
                >
                  <span className="font-semibold flex items-center gap-2">
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                    WhatsApp Share Templates
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenBulkSms) onOpenBulkSms();
                    else onSelectTab('contacts');
                  }}
                  className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-sky-300 hover:text-sky-200 transition cursor-pointer"
                >
                  <span className="font-semibold flex items-center gap-2">
                    <Send className="w-3.5 h-3.5 text-sky-400" />
                    Bulk Customer SMS &amp; Promo
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onNavigateContacts) onNavigateContacts('directory');
                    else onSelectTab('contacts');
                  }}
                  className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                >
                  <span className="font-medium">Customer Loyalty</span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
                <button
                  type="button"
                  onClick={openShareAppModal}
                  className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-sky-300 hover:text-sky-200 transition cursor-pointer"
                >
                  <span className="font-semibold flex items-center gap-2">
                    <Megaphone className="w-3.5 h-3.5 text-sky-400" />
                    Share on Social Media
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
                {canShareWorkerInvite && isShopOwner && (
                  <button
                    type="button"
                    id="btn-menu-share-worker-access-link"
                    onClick={openShareAppModal}
                    className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-emerald-300 hover:text-emerald-200 transition cursor-pointer"
                  >
                    <span className="font-semibold flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-emerald-400" />
                      Share Worker / Cashier Access Link
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </button>
                )}
                {onOpenDigitalBusinessCard && (
                  <button
                    type="button"
                    onClick={onOpenDigitalBusinessCard}
                    className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-emerald-300 hover:text-emerald-200 transition cursor-pointer"
                  >
                    <span className="font-semibold flex items-center gap-2">
                      <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
                      Digital Business Card (QR)
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </button>
                )}
              </div>
            )}
          </div>
          )}

          {isShopOwner && (
          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <Settings className="w-4 h-4 text-slate-300 shrink-0" strokeWidth={1.75} />
              <span className="text-[13px] font-semibold text-white">Settings</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
          )}

          {/* Help & Support Accordion */}
          <div>
            <button
              type="button"
              onClick={() => toggleAccordion('help')}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <HelpCircle className="w-4 h-4 text-slate-300 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white">Help & Support</span>
              </div>
              {accordions.help ? (
                <ChevronUp className="w-4 h-4 text-[#38bdf8] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>
            {accordions.help && (
              <div className="bg-[#0f172a]/70 border-t border-slate-700/60 divide-y divide-slate-800/80 pl-11 pr-4">
                <button
                  type="button"
                  onClick={() => setActiveModal('customer_care')}
                  className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                >
                  <span className="font-medium flex items-center gap-2.5">
                    <Headphones className="w-3.5 h-3.5 text-slate-400" />
                    Customer Care
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenAiAssistant) {
                      onOpenAiAssistant();
                    } else {
                      showToast('Quick-Start Guide: Use Home for POS checkout and Items for stock lookup.');
                    }
                  }}
                  className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                >
                  <span className="font-medium flex items-center gap-2.5">
                    <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                    Tutorials
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
                {isShopOwner && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenCloudSync) onOpenCloudSync();
                        else handleManualSync();
                      }}
                      className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                    >
                      <span className="font-medium flex items-center gap-2.5">
                        <LifeBuoy className="w-3.5 h-3.5 text-slate-400" />
                        Remote Support
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </button>
                    <button
                      type="button"
                      onClick={openShareAppModal}
                      className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-slate-200 hover:text-[#38bdf8] transition cursor-pointer"
                    >
                      <span className="font-medium flex items-center gap-2.5">
                        <Share2 className="w-3.5 h-3.5 text-slate-400" />
                        Share App Details &amp; Social Media
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  id="btn-help-about-us"
                  onClick={() => {
                    if (onOpenAboutUs) onOpenAboutUs();
                    else onSelectTab('about');
                  }}
                  className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-orange-300 hover:text-orange-200 transition cursor-pointer"
                >
                  <span className="font-semibold flex items-center gap-2.5">
                    <Info className="w-3.5 h-3.5 text-orange-400" />
                    About Us &amp; Why Choose Us
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
                {isShopOwner && onOpenSuggestFeature && (
                  <button
                    type="button"
                    id="btn-help-suggest-feature"
                    onClick={onOpenSuggestFeature}
                    className="w-full min-h-[44px] py-2.5 flex items-center justify-between text-sky-300 hover:text-sky-200 transition cursor-pointer"
                  >
                    <span className="font-semibold flex items-center gap-2.5">
                      <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                      Suggest a Special Feature
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  </button>
                )}
                <div className="py-3 pr-1">
                  <CustomerCareSupportCard compact title="Quick Support Desk" />
                </div>
              </div>
            )}
          </div>

          {isShopOwner && onOpenSuggestFeature && (
            <button
              type="button"
              id="btn-menu-suggest-feature"
              onClick={onOpenSuggestFeature}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Lightbulb className="w-4 h-4 text-amber-400 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white truncate">
                  Suggest a Feature
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/30 text-[10px] font-bold text-sky-300">
                  Custom Idea
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setRatingSubmitted(false);
              setActiveModal('rate_app');
            }}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <Star className="w-4 h-4 text-slate-300 shrink-0" strokeWidth={1.75} />
              <span className="text-[13px] font-semibold text-white">Rate this app</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
        </section>

        {/* 3. Account & App Version Cards */}
        {!isShopOwner && onSwitchToOwnerPin && (
          <section className="bg-amber-950/40 rounded-2xl border border-amber-500/40 px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-amber-200 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Owner / Admin Locked</span>
              </div>
              <div className="text-[11px] text-amber-100/80 mt-0.5">
                Enter Owner PIN to unlock reports, cash balances, and expenses without losing offline data.
              </div>
            </div>
            <button
              type="button"
              onClick={onSwitchToOwnerPin}
              className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shrink-0 cursor-pointer transition shadow-sm"
            >
              Switch to Owner PIN
            </button>
          </section>
        )}

        {cloudUserEmail && onSignOutCloud && (
          <section className="bg-[#1e293b] rounded-2xl border border-slate-700/70 px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] text-slate-400">Cloud Account</div>
              <div className="text-xs font-semibold text-white truncate">{cloudUserEmail}</div>
            </div>
            <button
              type="button"
              onClick={() => onSignOutCloud()}
              className="px-3 py-1.5 rounded-xl bg-[#0f172a] hover:bg-slate-900 border border-slate-700 text-rose-300 hover:text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </section>
        )}

        {onSwitchToComputer && (
          <section className="bg-[#1e293b] rounded-2xl border border-slate-700/70 overflow-hidden">
            <button
              type="button"
              id="btn-menu-switch-computer-view"
              onClick={onSwitchToComputer}
              className="w-full min-h-[50px] px-4 py-3 flex items-center justify-between hover:bg-slate-800/70 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <Smartphone className="w-4 h-4 text-sky-400 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] font-semibold text-white">Switch to Computer View</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          </section>
        )}

        <section className="bg-[#1e293b] rounded-2xl border border-slate-700/70 px-4 py-3.5 flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-slate-200">App Version</span>
          <div className="flex flex-col items-end">
            <span className="text-[13px] font-mono tabular-nums font-bold text-[#38bdf8]">{APP_VERSION_TAG}</span>
            {APP_BUILD_ID && (
              <span className="text-[10px] font-mono tabular-nums text-slate-400">
                Build {APP_BUILD_ID}
              </span>
            )}
          </div>
        </section>

        <div className="pt-2 pb-6 flex flex-col items-center text-center space-y-3">
          <button
            type="button"
            onClick={() => setActiveModal('privacy')}
            className="text-xs text-slate-400 hover:text-white underline underline-offset-4 transition cursor-pointer"
          >
            Privacy Policy
          </button>

          <div className="pt-2 flex flex-col items-center space-y-1.5">
            <div className="w-10 h-10 rounded-2xl bg-[#1e293b] border border-slate-700/80 flex items-center justify-center text-[#38bdf8] font-black text-base">
              R
            </div>
            <div className="text-sm font-bold text-white tracking-tight">
              Rofani POS
            </div>
            <p className="text-[11px] text-slate-400 italic">
              Crafted for Modern Retail &amp; Wholesale Businesses
            </p>
          </div>
        </div>
      </div>

      {/* Dark Interactive Modals for Menu Utilities */}
      {activeModal && (
        <div
          className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#1e293b] border border-slate-700 rounded-2xl p-5 pb-28 sm:pb-5 text-slate-100 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {activeModal === 'plans' && (
              <>
                <div className="flex items-center justify-between border-b border-slate-700/70 pb-3">
                  <div className="flex items-center gap-2.5">
                    <Award className="w-5 h-5 text-amber-400" />
                    <h3 className="text-base font-bold text-white">Plans &amp; Pricing</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="bg-[#0f172a] border border-slate-700/70 rounded-xl p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white text-sm">Rofani POS Enterprise</span>
                    <span className="text-[#38bdf8] font-mono font-bold">Active License</span>
                  </div>
                  <p className="text-slate-400 leading-relaxed">
                    Includes fast POS sales, live stock tracking, M-Pesa STK Push &amp; Till/Paybill options, multi-shop support, local &amp; email backups, unlimited SKUs, and worker PIN access control — starting with a 7-day free trial.
                  </p>
                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Rofani POS Official KRA PIN</span>
                    <span className="font-mono font-bold text-sky-300">{ROFANI_MASTER_KRA_PIN}</span>
                  </div>
                </div>
                <CustomerCareSupportCard compact title="Billing & Plan Support" />
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="w-full py-2.5 rounded-xl bg-[#38bdf8] hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer transition"
                >
                  Done
                </button>
              </>
            )}

            {activeModal === 'customer_care' && (
              <>
                <div className="flex items-center justify-between border-b border-slate-700/70 pb-3">
                  <div className="flex items-center gap-2.5">
                    <Headphones className="w-5 h-5 text-[#38bdf8]" />
                    <h3 className="text-base font-bold text-white">Customer Care</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-3 text-xs">
                  <p className="text-slate-300">
                    Need help with inventory setup, M-Pesa Daraja keys, or multi-device sync? Contact Rofani POS technical support:
                  </p>
                  <CustomerCareSupportCard />
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs cursor-pointer transition"
                >
                  Close
                </button>
              </>
            )}

            {activeModal === 'share_app' && (
              <>
                <div className="flex items-center justify-between border-b border-slate-700/70 pb-3">
                  <div className="flex items-center gap-2.5">
                    <Share2 className="w-5 h-5 text-[#38bdf8]" />
                    <div>
                      <h3 className="text-base font-bold text-white leading-tight">
                        Share App Details
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Advertise Rofani POS &amp; share your invite link
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                    aria-label="Close Share App Details"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  {/* Referral Code & +30d Bonus Card */}
                  {hasAvailableReferralCode && (
                    <div className="bg-gradient-to-br from-[#0f172a] to-[#16233b] border border-amber-500/40 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
                          <Gift className="w-4 h-4 text-amber-400" />
                          Your Store Referral Code
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-200 text-[10px] font-bold tabular-nums">
                          {storeProfile?.referralCount || 0} Joined
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 bg-[#1e293b] border border-slate-700 rounded-lg px-3 py-2">
                        <span className="font-mono font-extrabold text-sm text-white tracking-wider">
                          {merchantReferralCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            copyTextSafe(merchantReferralCode);
                            showSocialHelperNotice(`Referral code ${merchantReferralCode} copied!`);
                          }}
                          className="text-[11px] font-bold text-[#38bdf8] hover:text-sky-300 cursor-pointer"
                        >
                          Copy Code
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        Invite fellow shop owners: they get <strong className="text-emerald-300">22 Days Free</strong> and you automatically get <strong className="text-amber-300">+30 Days Free (+1 Month)</strong>!
                      </p>
                    </div>
                  )}

                  {/* Worker / Cashier Direct Store Access Link Card */}
                  {canShareWorkerInvite && isShopOwner && (
                    <div className="bg-gradient-to-br from-[#0f172a] to-[#122638] border border-sky-500/40 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-sky-300">
                          <Users className="w-4 h-4 text-sky-400" />
                          Share Worker / Cashier Access Link
                        </span>
                        <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-200 text-[10px] font-bold">
                          Staff Join Link
                        </span>
                      </div>
                      <div className="bg-[#1e293b] border border-slate-700 rounded-lg px-3 py-2 font-mono text-[11px] text-sky-300 break-all">
                        {workerAccessInviteUrl}
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        Workers open this link to sign in directly to <strong className="text-white">{resolvedWorkerStoreName}</strong> using their authorized Gmail or 4-digit Staff PIN (hides trial plans &amp; owner billing).
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            copyTextSafe(workerAccessInviteUrl);
                            showSocialHelperNotice('Worker / Cashier access link copied! Share it with your staff.');
                          }}
                          className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                        >
                          <Copy className="w-3.5 h-3.5 text-sky-400" />
                          <span>Copy Worker Link</span>
                        </button>
                        <a
                          href={workerAccessWhatsAppHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {}}
                          className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] inline-flex items-center justify-center gap-1.5 transition"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Share via WhatsApp</span>
                        </a>
                      </div>
                    </div>
                  )}

                  {onOpenDigitalBusinessCard && (
                    <button
                      type="button"
                      id="btn-share-modal-business-card"
                      onClick={() => {
                        setActiveModal(null);
                        onOpenDigitalBusinessCard();
                      }}
                      className="w-full bg-slate-900 hover:bg-slate-800/90 border border-sky-500/40 rounded-2xl p-3 flex items-center justify-between gap-3 text-left transition cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
                          <CreditCard className="w-4 h-4 text-sky-400" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">
                            Digital Business Card Creator
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            Custom photo, contacts, scannable QR &amp; shareable card
                          </div>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-[10px] font-bold shrink-0">
                        Open
                      </span>
                    </button>
                  )}

                  {/* Share on Social Media Hub */}
                  <div className="bg-slate-900 border border-slate-700/80 rounded-2xl p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Megaphone className="w-4 h-4 text-sky-400 shrink-0" />
                        <span className="font-bold text-white text-xs sm:text-sm">
                          Share on Social Media
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSocialCaption(buildStandardPromoCaption())}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-semibold text-slate-200 cursor-pointer transition"
                        >
                          Standard Pitch
                        </button>
                        <button
                          type="button"
                          onClick={() => setSocialCaption(buildTikTokPromoCaption())}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-semibold text-pink-300 cursor-pointer transition"
                        >
                          TikTok + #Tags
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSocialCaption(buildStandardPromoCaption());
                            setSocialNotice(null);
                          }}
                          title="Reset promo caption"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 cursor-pointer transition"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Built-in HTML5 Canvas Rofani POS Promo Flyer Generator */}
                    <PromoFlyerGeneratorCard
                      referralCode={merchantReferralCode}
                      hasReferralCode={hasAvailableReferralCode}
                      inviteUrl={referralInviteUrl}
                      promoCaption={socialCaption.trim() || buildStandardPromoCaption()}
                      onNotify={showSocialHelperNotice}
                    />

                    {/* Editable Caption Preview Box */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Editable Promo Caption Preview</span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {socialCaption.length} chars
                        </span>
                      </div>
                      <textarea
                        rows={6}
                        value={socialCaption}
                        onChange={(e) => setSocialCaption(e.target.value)}
                        placeholder="Customize your Rofani POS promo message or add a seasonal note..."
                        className="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-sm text-slate-100 placeholder-slate-400 leading-relaxed focus:outline-none focus:ring-2 focus:ring-sky-500 resize-y"
                      />
                    </div>

                    {socialNotice && (
                      <div className="bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 rounded-xl px-3 py-2 text-[11px] font-semibold flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{socialNotice}</span>
                      </div>
                    )}

                    {/* Dedicated Social Platform Buttons */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleWhatsAppShare}
                        disabled={isExportBusy}
                        aria-busy={isActionActive('whatsapp')}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer disabled:cursor-not-allowed"
                      >
                        {isActionActive('whatsapp') ? (
                          <DownProgressLabel text="Sharing..." />
                        ) : (
                          <>
                            <MessageCircle className="w-4 h-4 shrink-0" />
                            <span>WhatsApp</span>
                            <ExternalLink className="w-3 h-3 opacity-80 shrink-0" />
                          </>
                        )}
                      </button>

                      <a
                        href={facebookShareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={handleFacebookShareClick}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition"
                      >
                        <Globe className="w-4 h-4 shrink-0" />
                        <span>Facebook</span>
                        <ExternalLink className="w-3 h-3 opacity-80 shrink-0" />
                      </a>

                      <a
                        href={tiktokShareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={handleTikTokShareClick}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-pink-500/50 text-pink-200 font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition"
                      >
                        <Video className="w-4 h-4 text-pink-400 shrink-0" />
                        <span>TikTok</span>
                        <ExternalLink className="w-3 h-3 opacity-80 shrink-0" />
                      </a>

                      <button
                        type="button"
                        onClick={handleShareInviteNative}
                        disabled={isExportBusy}
                        aria-busy={isActionActive('share')}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:cursor-not-allowed transition"
                      >
                        {isActionActive('share') ? (
                          <DownProgressLabel text="Sharing..." />
                        ) : (
                          <>
                            <Share2 className="w-4 h-4 shrink-0" />
                            <span>Copy / Share Anywhere</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="bg-[#0f172a] border border-slate-700/70 rounded-xl p-3 space-y-1.5">
                    <div className="text-slate-400">App &amp; Invite Link</div>
                    <div className="font-mono text-[#38bdf8] break-all">{referralInviteUrl}</div>
                  </div>

                  <div className="bg-[#0f172a] border border-slate-700/70 rounded-xl p-3 space-y-1 text-slate-300">
                    <div className="font-semibold text-white">Store &amp; Staff Sign-In Instructions</div>
                    <p className="text-slate-400 leading-relaxed">
                      1. Open the link in Chrome or Safari on your mobile phone.
                      <br />
                      2. Shop owners: Sign in with Google
                      {hasAvailableReferralCode ? (
                        <>
                          {' '}and enter referral code{' '}
                          <span className="font-mono text-amber-300">{merchantReferralCode}</span> for 22 days free.
                        </>
                      ) : (
                        ' to start your 7-day free trial.'
                      )}
                      <br />
                      3. Cashiers/staff: Sign in with the store Google account and enter your assigned worker PIN.
                    </p>
                  </div>
                  <CustomerCareSupportCard compact title="Onboarding & Referral Support" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleShareInviteNative}
                    disabled={isExportBusy}
                    aria-busy={isActionActive('share')}
                    className="w-full py-2.5 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition"
                  >
                    {isActionActive('share') ? (
                      <DownProgressLabel text="Sharing..." />
                    ) : (
                      <>
                        <Share2 className="w-4 h-4" />
                        <span>Share Invite Link</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyShareInstructions}
                    className="w-full py-2.5 px-3 rounded-xl bg-[#38bdf8] hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
                  >
                    {copiedShareLink ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Copied Link &amp; Code</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copy Link &amp; Guide</span>
                      </>
                    )}
                  </button>
                </div>
              </>
            )}

            {activeModal === 'rate_app' && (
              <>
                <div className="flex items-center justify-between border-b border-slate-700/70 pb-3">
                  <div className="flex items-center gap-2.5">
                    <Star className="w-5 h-5 text-amber-400 fill-amber-400" />
                    <h3 className="text-base font-bold text-white">Rate Rofani POS</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {ratingSubmitted ? (
                  <div className="bg-[#0f172a] border border-emerald-500/40 rounded-xl p-4 text-center space-y-2">
                    <Check className="w-7 h-7 text-emerald-400 mx-auto" />
                    <p className="text-sm font-bold text-white">Thank you for your feedback!</p>
                    <p className="text-xs text-slate-400">
                      Your {ratingStars}-star rating helps improve Rofani POS.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-center gap-2 py-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRatingStars(star)}
                          className="p-1.5 cursor-pointer transition transform hover:scale-110"
                          aria-label={`Rate ${star} stars`}
                        >
                          <Star
                            className={`w-7 h-7 ${
                              star <= ratingStars
                                ? 'text-amber-400 fill-amber-400'
                                : 'text-slate-600'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={3}
                      value={ratingComment}
                      onChange={(e) => setRatingComment(e.target.value)}
                      placeholder="Share suggestions or feedback..."
                      className="w-full bg-[#0f172a] border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#38bdf8]"
                    />
                    <button
                      type="button"
                      onClick={() => setRatingSubmitted(true)}
                      className="w-full py-2.5 rounded-xl bg-[#38bdf8] hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer transition"
                    >
                      Submit Feedback
                    </button>
                  </div>
                )}
              </>
            )}

            {activeModal === 'privacy' && (
              <>
                <div className="flex items-center justify-between border-b border-slate-700/70 pb-3">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-5 h-5 text-emerald-400" />
                    <h3 className="text-base font-bold text-white">Privacy Policy</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="bg-[#0f172a] border border-slate-700/70 rounded-xl p-3.5 text-xs text-slate-300 space-y-2 leading-relaxed">
                  <p>
                    Rofani POS stores catalog items, transactions, and customer balances locally for offline continuity and syncs strictly to your authenticated Firebase Firestore workspace.
                  </p>
                  <p className="text-slate-400">
                    Access is protected by authenticated Google sign-in and staff terminal PIN permissions. For data privacy inquiries or workspace deletion requests, contact our support desk below.
                  </p>
                </div>
                <CustomerCareSupportCard compact title="Data & Privacy Support" />
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs cursor-pointer transition"
                >
                  Close
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Safety & Utility Interactive Modals */}
      <VerifyDataModal
        isOpen={showVerifyDataModal}
        onClose={() => setShowVerifyDataModal(false)}
        storeName={displayName}
        products={products}
        transactions={transactions}
        expenses={expenses}
        cashTransactions={cashTransactions}
        bankAccounts={bankAccounts}
        purchaseOrders={purchaseOrders}
        customers={customers}
        suppliers={suppliers}
        onAutoFixReconcile={async () => {
          if (onAutoFixReconcileData) {
            return onAutoFixReconcileData();
          }
          return { fixedProducts: 0, fixedSales: 0, fixedParties: 0 };
        }}
      />

      <RecycleBinModal
        isOpen={showRecycleBinModal}
        onClose={() => setShowRecycleBinModal(false)}
        entries={recycleBin}
        onRestoreEntry={(entry) => {
          if (onRestoreFromRecycleBin) {
            onRestoreFromRecycleBin(entry);
            showToast(`Restored "${entry.title}" back to your store.`);
          }
        }}
        onDeletePermanent={(entryId) => {
          if (onPermanentDeleteFromRecycleBin) {
            onPermanentDeleteFromRecycleBin(entryId);
            showToast('Item permanently removed from Recycle Bin.');
          }
        }}
        onEmptyBin={() => {
          if (onEmptyRecycleBin) {
            onEmptyRecycleBin();
            showToast('Recycle Bin emptied.');
          }
        }}
      />

      <CloseFinancialYearModal
        isOpen={showCloseYearModal}
        onClose={() => setShowCloseYearModal(false)}
        storeName={displayName}
        currentUser={
          currentUser || {
            id: 'usr-admin',
            name: 'Admin',
            role: 'Admin',
            email: cloudUserEmail || '',
            pin: masterPin || '',
            status: 'active',
          }
        }
        allUsers={allUsers}
        masterPin={masterPin}
        products={products}
        transactions={transactions}
        expenses={expenses}
        cashTransactions={cashTransactions}
        bankAccounts={bankAccounts}
        purchaseOrders={purchaseOrders}
        customers={customers}
        suppliers={suppliers}
        closedYears={closedFinancialYears}
        onConfirmCloseFinancialYear={async (closure, opts) => {
          if (onCloseFinancialYear) {
            await onCloseFinancialYear(closure, opts);
          }
        }}
      />

      <MenuRestoreBackupModal
        isOpen={showDirectRestoreModal}
        onClose={() => setShowDirectRestoreModal(false)}
        storeName={displayName}
        allUsers={allUsers}
        masterPin={masterPin}
        onRestoreBackupPayload={(payload, options) => {
          if (onRestoreBackupPayload) {
            onRestoreBackupPayload(payload, options);
            showToast(`Backup restored into ${displayName}!`);
          }
        }}
      />

      <QuotationDeliveryNoteModal
        isOpen={commercialDocMode !== null}
        initialMode={commercialDocMode || 'quotation'}
        onClose={() => setCommercialDocMode(null)}
        storeName={displayName}
        storeId={activeStoreId || storeProfile?.id || 'default'}
        currentUser={
          currentUser || {
            id: 'usr-admin',
            name: 'Admin',
            role: 'Admin',
            email: cloudUserEmail || '',
            pin: masterPin || '',
            status: 'active',
          }
        }
        products={products}
        customers={customers}
        onAddCustomer={onAddCustomer}
        onConvertToSale={() => onSelectTab('pos')}
      />

      <CalculatorConverterSuiteModal
        isOpen={showCalculatorModal}
        onClose={() => setShowCalculatorModal(false)}
        onUseInPos={() => {
          setShowCalculatorModal(false);
          onSelectTab('pos');
        }}
      />

      {/* Store Storage Analyzer Modal (Direct from MENU tab) */}
      {showStorageAnalyzerModal && (
        <div
          className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 pb-24 sm:pb-4"
          onClick={() => setShowStorageAnalyzerModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Store Storage Analyzer"
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <StorageAnalyzerTab
              activeStoreId={activeStoreId || storeProfile?.id || 'default'}
              storeName={displayName}
              counts={{
                products: products.length,
                sales: transactions.length,
                customers: customers.length,
                suppliers: suppliers.length,
                expenses: expenses.length,
                staff: allUsers.length,
                offers: offersCount,
                stockAudits: stockAuditsCount,
                badStock: badStockCount,
              }}
              onClose={() => {
                setShowStorageAnalyzerModal(false);
                if (onOpenStorageAnalyzer) {
                  // Already handled locally; keep callback optional for external telemetry/hooks
                }
              }}
              isSuperAdmin={isSuperAdmin}
            />
          </div>
        </div>
      )}
    </div>
  );
};
