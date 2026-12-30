import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Database,
  Download,
  Upload,
  RefreshCw,
  Trash2,
  FileSpreadsheet,
  Check,
  CheckCircle2,
  AlertTriangle,
  HardDrive,
  Clock,
  ShieldCheck,
  Receipt,
  Sparkles,
  Cloud,
  Share2,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  Mail,
  RotateCcw,
  History,
  BatteryCharging,
  Wifi,
  Send,
  X
} from 'lucide-react';
import {
  Product,
  Customer,
  Supplier,
  Transaction,
  Expense,
  AttendanceRecord,
  User,
  StoreLocation,
  BusinessTypeId,
  ShopFeaturesConfig,
  StoreSubscriptionProfile,
  PurchaseOrder,
  PurchaseReturnRecord,
  CashTransaction,
  OnlineOrder,
  OfferDeal,
  StockCountAudit,
  BadStockRecord,
  WorkerLoan,
  FinancingFacility,
} from '../../types';
import { DEFAULT_BUSINESS_TYPE } from '../../utils/businessTypes';
import { detectDuplicateProducts, deduplicateProducts } from '../../utils/deduplicate';
import { DataSnapshotModal } from './DataSnapshotModal';
import { DailyEmailBackupModal } from './DailyEmailBackupModal';
import {
  getBackupSettings,
  saveBackupSettings,
  buildAndDispatchStoreBackup,
} from '../../lib/gmailService';
import { CameraPermissionsCard } from './CameraPermissionsCard';
import { SettingsDashboardView } from './SettingsDashboardView';
import { CompanyCustomizationPayload } from './CompanyOnlineStoreSettingsCard';
import { isShopOwnerRole } from '../../utils/permissions';
import {
  safeGetJSON,
  safeSetJSON,
  getLocalStorageUsageStats,
  clearTransientLocalCaches,
  STORAGE_QUOTA_WARNING_EVENT,
  STORAGE_USAGE_UPDATED_EVENT,
} from '../../utils/safeStorage';
import { findRecoverableBackups, protectLargestBackup } from '../../utils/backupRecovery';
import { saveToIDB } from '../../utils/idbStorage';
import { resolveTenantStorageKey } from '../../utils/tenantScope';
import {
  getScopedSettingKey,
  isPlaceholderStoreName,
  loadUnifiedStoreSettings,
  saveUnifiedStoreSettingsLocal,
} from '../../utils/storeSettings';
import { APP_BUILD_ID, APP_VERSION_TAG } from '../../utils/appVersion';
import {
  firebaseConfig,
  isSuperAdminEmail,
  MANAGED_FIREBASE_PROJECT_ID,
  MANAGED_FIRESTORE_DATABASE_ID,
} from '../../lib/firebase';
import {
  getIsOnline,
  useAggressiveAutoSync,
  useNetworkStatus,
  useSyncHistory,
  addSyncHistoryEntry,
  MANUAL_RETRY_COOLDOWN_MS,
  SyncHistoryEntry,
} from '../../utils/offlineSync';
import { playBackupSuccessSound, playButtonSound } from '../../utils/uiFeedback';
import {
  batchSaveProductsToCloud,
  batchSaveTransactionsToCloud,
  batchSaveCustomersToCloud,
  batchSaveSuppliersToCloud,
  batchSaveExpensesToCloud,
  bulkUploadUsersToCloud,
  filterChangedRecordsSinceCursor,
  getDeltaCursor,
  getLastCatalogSync,
  fetchProductsFromCloud,
  fetchTransactionsFromCloud,
  getRepairResyncCooldownInfo,
  RepairResyncProgress,
  RepairResyncResult,
  isLegacyRofaniStoreBrand,
} from '../../lib/cloudSync';
import {
  LastBackupMeta,
  ParsedBackupPreview,
  getLastBackupMeta,
  recordLastBackupMeta,
  formatLastBackupTimestamp,
  formatBackupMethodLabel,
  getStoreBackupFileName,
  getLocalBackupDateString,
  buildCompleteStoreBackupPayload,
  buildHumanReadableStoreSummaryCSV,
  triggerBrowserDownload,
  canUseNativeFileShare,
  shareOrEmailStoreBackup,
  parseStoreBackupFile,
} from '../../utils/storeBackup';
import { useCurrency } from '../../utils/currency';
import { useExportShareLock, downloadBlobFile } from '../../utils/useExportShareLock';
import { DownProgressLabel } from '../Common/ExportShareBar';

interface DataManagementViewProps {
  products: Product[];
  categories: any[];
  customers: Customer[];
  suppliers: Supplier[];
  transactions: Transaction[];
  expenses: Expense[];
  attendanceRecords: AttendanceRecord[];
  allUsers: User[];
  onAddUser?: (newUser: User) => void;
  onUpdateUser?: (
    updatedUser: User,
    options?: { immediate?: boolean }
  ) => void | Promise<'saved' | 'queued' | 'error'>;
  onDeleteUser?: (userId: string) => void;
  stores?: StoreLocation[];
  activeStoreId?: string | null;
  activeStoreName?: string;
  accountEmail?: string;
  onOpenStoreManager?: () => void;
  onImportData: (data: any, options?: { mode?: 'merge' | 'replace' }) => void;
  onDeduplicateProducts?: () => Promise<{ removedProductsCount: number; mergedStockUnitsTotal: number } | void> | { removedProductsCount: number; mergedStockUnitsTotal: number } | void;
  onResetSampleData: () => void;
  onClearTransactions: () => Promise<void> | void;
  onClearExpenses: () => Promise<void> | void;
  displayTheme?: 'light' | 'dark' | 'contrast';
  onChangeDisplayTheme?: (theme: 'light' | 'dark' | 'contrast') => void;
  fontScale?: 'normal' | 'large';
  onChangeFontScale?: (scale: 'normal' | 'large') => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  onOpenCloudSync?: () => void;
  onTriggerSync?: (options?: { manual?: boolean }) => Promise<any> | void;
  onPullFromCloud?: () => Promise<any>;
  onFullResync?: () => Promise<any>;
  onRepairResync?: (onProgress?: (progress: RepairResyncProgress) => void) => Promise<RepairResyncResult>;
  onEmergencyRestore?: (sourceKey?: string) => Promise<boolean> | boolean;
  deviceFormat?: 'computer' | 'phone';
  onChangeDeviceFormat?: (format: 'computer' | 'phone') => void;
  requirePinOnStartup?: boolean;
  onToggleRequirePinOnStartup?: (require: boolean) => void;
  masterPin?: string;
  onUpdateMasterPin?: (newPin: string) => void;
  onLockNow?: () => void;
  onOpenAuditLogs?: () => void;
  onOpenCategoryManager?: () => void;
  onOpenExpenseCategoryManager?: () => void;
  lastSyncedTime?: string | null;
  lastSyncError?: string | null;
  lastSyncDocCount?: number | null;
  pendingQueueCount?: number;
  onCloudSyncSuccess?: () => void;
  onCloudSyncError?: () => void;
  storeKraPin?: string;
  onUpdateStoreKraPin?: (kraPin: string) => Promise<void> | void;
  onUpdateStoreName?: (storeName: string) => void;
  storePhoneValue?: string;
  onUpdateStorePhone?: (phone: string) => Promise<void> | void;
  paybillTillNumber?: string;
  onUpdatePaybillTillNumber?: (paybill: string) => Promise<void> | void;
  onSaveStoreIdentity?: (params: {
    storeName: string;
    phone: string;
    paybillTillNumber: string;
    kraPin: string;
  }) => Promise<{ syncedToCloud: boolean; queuedOffline: boolean } | void> | void;
  onRefreshStoreSettings?: (force?: boolean) => Promise<void> | void;
  onSwitchToBlankPos?: (options?: { alsoClearSalesAndExpenses?: boolean }) => Promise<void> | void;
  onZeroTransactionsAndResetStock?: () => Promise<void> | void;
  openZeroResetSignal?: number;
  openStorageAnalyzerSignal?: number;
  onOpenShopQrShare?: () => void;
  onPreview9PmSummary?: () => void;
  confirmedBackupEmail?: string;
  backupEmailConfirmed?: boolean;
  onConfirmBackupEmail?: (
    email: string,
    autoBackupEnabled?: boolean,
    scheduledTime?: string
  ) => Promise<void> | void;
  ownerDisplayName?: string;
  ownerPhone?: string;
  isMultiBranch?: boolean;
  businessGroupName?: string;
  branchCount?: number;
  onOpenMultiBranch?: () => void;
  biometricUnlockEnabled?: boolean;
  onToggleBiometricUnlock?: (enabled: boolean) => Promise<void> | void;
  onChangePasswordOrPin?: (params: { currentPin: string; newPin: string }) => Promise<void> | void;
  businessType?: BusinessTypeId;
  businessTypes?: BusinessTypeId[];
  customBusinessLines?: string[];
  onUpdateBusinessType?: (businessType: BusinessTypeId) => Promise<void> | void;
  onUpdateBusinessTypes?: (
    businessTypes: BusinessTypeId[],
    customBusinessLines?: string[]
  ) => Promise<void> | void;
  onLoadRecommendedCategories?: (
    businessTypes: BusinessTypeId | BusinessTypeId[],
    customBusinessLines?: string[]
  ) => { addedCategoriesCount: number; addedSubcategoriesCount: number } | void;
  currentUser?: User;
  isShopOwner?: boolean;
  isSuperAdmin?: boolean;
  storeProfile?: StoreSubscriptionProfile | null;
  isClientDemoMode?: boolean;
  storeFeatures?: ShopFeaturesConfig;
  onUpdateShopFeatures?: (features: ShopFeaturesConfig) => Promise<void> | void;
  onUpdateCompanySettings?: (payload: CompanyCustomizationPayload) => Promise<void> | void;
  onDeleteThisShop?: (storeId: string) => Promise<void> | void;
  offersCount?: number;
  stockAuditsCount?: number;
  badStockCount?: number;
  purchaseOrders?: PurchaseOrder[];
  purchaseReturns?: PurchaseReturnRecord[];
  cashTransactions?: CashTransaction[];
  onlineOrders?: OnlineOrder[];
  offers?: OfferDeal[];
  stockAudits?: StockCountAudit[];
  badStockRecords?: BadStockRecord[];
  workerLoans?: WorkerLoan[];
  financingFacilities?: FinancingFacility[];
}

export const DataManagementView: React.FC<DataManagementViewProps> = ({
  products,
  categories,
  customers,
  suppliers,
  transactions,
  expenses,
  attendanceRecords,
  allUsers,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  onImportData,
  onDeduplicateProducts,
  onResetSampleData,
  onClearTransactions,
  onClearExpenses,
  displayTheme = 'light',
  onChangeDisplayTheme,
  fontScale = 'normal',
  onChangeFontScale,
  isSidebarCollapsed = false,
  onToggleSidebar,
  onOpenCloudSync,
  onTriggerSync,
  onPullFromCloud,
  onFullResync,
  onRepairResync,
  deviceFormat = 'computer',
  onChangeDeviceFormat,
  requirePinOnStartup = true,
  onToggleRequirePinOnStartup,
  masterPin = '',
  onUpdateMasterPin,
  onLockNow,
  onOpenAuditLogs,
  stores = [],
  activeStoreId = null,
  activeStoreName = 'Rofani POS',
  accountEmail = '',
  onOpenStoreManager,
  onEmergencyRestore,
  onOpenCategoryManager,
  onOpenExpenseCategoryManager,
  lastSyncedTime = null,
  lastSyncError = null,
  lastSyncDocCount = null,
  pendingQueueCount = 0,
  onCloudSyncSuccess,
  onCloudSyncError,
  storeKraPin,
  onUpdateStoreKraPin,
  onUpdateStoreName,
  storePhoneValue,
  onUpdateStorePhone,
  paybillTillNumber: paybillTillNumberProp,
  onUpdatePaybillTillNumber,
  onSaveStoreIdentity,
  onRefreshStoreSettings,
  onSwitchToBlankPos,
  onZeroTransactionsAndResetStock,
  openZeroResetSignal = 0,
  openStorageAnalyzerSignal = 0,
  onOpenShopQrShare,
  onPreview9PmSummary,
  confirmedBackupEmail = '',
  backupEmailConfirmed = false,
  onConfirmBackupEmail,
  ownerDisplayName = '',
  ownerPhone = '',
  isMultiBranch = false,
  businessGroupName = '',
  branchCount = 1,
  onOpenMultiBranch,
  biometricUnlockEnabled = false,
  onToggleBiometricUnlock,
  onChangePasswordOrPin,
  businessType = DEFAULT_BUSINESS_TYPE,
  businessTypes,
  customBusinessLines = [],
  onUpdateBusinessType,
  onUpdateBusinessTypes,
  onLoadRecommendedCategories,
  currentUser,
  isShopOwner,
  isSuperAdmin = false,
  storeProfile = null,
  isClientDemoMode = false,
  storeFeatures,
  onUpdateShopFeatures,
  onUpdateCompanySettings,
  onDeleteThisShop,
  offersCount = 0,
  stockAuditsCount = 0,
  badStockCount = 0,
  purchaseOrders = [],
  purchaseReturns = [],
  cashTransactions = [],
  onlineOrders = [],
  offers = [],
  stockAudits = [],
  badStockRecords = [],
  workerLoans = [],
  financingFacilities = [],
}) => {
  const canManageShop = isShopOwner ?? (currentUser ? isShopOwnerRole(currentUser) : false);
  const resolvedStoreScopeId = (activeStoreId || storeProfile?.id || '').trim() || 'active-store';
  const scopedSettingKey = (base: string) =>
    getScopedSettingKey(base, resolvedStoreScopeId);
  const { currency } = useCurrency();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [aggressiveAutoSync, setAggressiveAutoSync] = useAggressiveAutoSync();
  const { pendingCount } = useNetworkStatus();
  const { history: syncHistory, clearHistory: clearCloudSyncHistory } = useSyncHistory();
  const [showSyncHistoryModal, setShowSyncHistoryModal] = useState(false);
  const [syncHistoryFilter, setSyncHistoryFilter] = useState<'all' | 'success' | 'failed'>('all');
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ label: string; percent: number } | null>(null);
  const [cloudSyncFeedback, setCloudSyncFeedback] = useState<{
    type: 'success' | 'error' | 'warning';
    title: string;
    details: string;
    timestamp: string;
  } | null>(null);
  const restoreFileInputRef = useRef<HTMLInputElement | null>(null);
  const [lastBackupMeta, setLastBackupMeta] = useState<LastBackupMeta | null>(() => getLastBackupMeta());
  const [showShareEmailModal, setShowShareEmailModal] = useState(false);
  const [backupEmailInput, setBackupEmailInput] = useState<string>(() => {
    const saved = safeGetJSON<string>('rofani_pos_backup_email', '', (v) => typeof v === 'string');
    const gmailCfg = getBackupSettings();
    const raw =
      (typeof confirmedBackupEmail === 'string' && confirmedBackupEmail) ||
      saved ||
      (typeof gmailCfg.recipientEmail === 'string' && gmailCfg.recipientEmail) ||
      (typeof accountEmail === 'string' && accountEmail) ||
      '';
    return String(raw).trim();
  });
  const [isEditingShareEmail, setIsEditingShareEmail] = useState(false);
  const { isBusy: isExportBusy, isActionActive, runLockedAction } = useExportShareLock();
  const isSharingBackup = isActionActive('share-backup') || isActionActive('email-backup');
  const [shareFeedback, setShareFeedback] = useState<{ type: 'success' | 'info' | 'error'; message: string } | null>(null);
  const [pendingRestorePreview, setPendingRestorePreview] = useState<ParsedBackupPreview | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [restorePinInput, setRestorePinInput] = useState('');
  const [showRestorePin, setShowRestorePin] = useState(false);
  const [restorePinError, setRestorePinError] = useState<string | null>(null);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);

  const [backupSettingsState, setBackupSettingsState] = useState(() => getBackupSettings());
  const savedGmailSettings = backupSettingsState;
  const savedLocalEmail = safeGetJSON<string>('rofani_pos_backup_email', '', (v) => typeof v === 'string');
  const savedCfgRecipient =
    typeof savedGmailSettings.recipientEmail === 'string'
      ? savedGmailSettings.recipientEmail.trim()
      : '';
  const knownConfirmedEmail = String(
    (backupEmailConfirmed && typeof confirmedBackupEmail === 'string' ? confirmedBackupEmail : '') ||
      (typeof confirmedBackupEmail === 'string' && confirmedBackupEmail ? confirmedBackupEmail : '') ||
      savedLocalEmail ||
      (savedGmailSettings.recipientEmailConfirmed ||
      (savedGmailSettings.enabled && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(savedCfgRecipient))
        ? savedCfgRecipient
        : '') ||
      (typeof accountEmail === 'string' ? accountEmail : '') ||
      ''
  ).trim();

  useEffect(() => {
    const preferred = String(
      (typeof confirmedBackupEmail === 'string' && confirmedBackupEmail) ||
        knownConfirmedEmail ||
        (typeof accountEmail === 'string' ? accountEmail : '') ||
        ''
    ).trim();
    if (preferred && !backupEmailInput.trim()) {
      setBackupEmailInput(preferred);
    }
  }, [accountEmail, confirmedBackupEmail]);

  useEffect(() => {
    const refreshBackupSettings = () => setBackupSettingsState(getBackupSettings());
    window.addEventListener('rofani:backup-settings-updated', refreshBackupSettings);
    const onBackupRecorded = (e: Event) => {
      const detail = (e as CustomEvent<LastBackupMeta>).detail;
      setLastBackupMeta(detail || getLastBackupMeta());
      refreshBackupSettings();
    };
    window.addEventListener('rofani:backup-recorded', onBackupRecorded);
    return () => {
      window.removeEventListener('rofani:backup-recorded', onBackupRecorded);
      window.removeEventListener('rofani:backup-settings-updated', refreshBackupSettings);
    };
  }, []);

  const handleToggleAggressiveAutoSync = () => {
    const nextVal = !aggressiveAutoSync;
    setAggressiveAutoSync(nextVal);
    playButtonSound('tap');
    triggerNotify(
      nextVal
        ? 'Aggressive Auto-Sync enabled — queued changes will upload automatically as soon as connectivity returns.'
        : 'Battery & Mobile Data Saver enabled — automatic reconnect sync paused until you tap "Retry All Pending Syncs".'
    );
  };

  const lastCloudPushAtRef = useRef<number>(0);

  const handleUploadLocalDataToCloud = async () => {
    const nowPushMs = Date.now();
    if (lastCloudPushAtRef.current > 0 && nowPushMs - lastCloudPushAtRef.current < MANUAL_RETRY_COOLDOWN_MS) {
      const waitSec = Math.max(1, Math.ceil((MANUAL_RETRY_COOLDOWN_MS - (nowPushMs - lastCloudPushAtRef.current)) / 1000));
      setCloudSyncFeedback({
        type: 'warning',
        title: 'Sync Cooldown Active',
        details: `Please wait ${waitSec}s before uploading again to prevent duplicate Firestore writes.`,
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }
    if (!getIsOnline()) {
      const offlineMsg = 'Your internet connection appears offline. Local changes are safely stored on this device. Reconnect and click "Sync Local Data to Cloud".';
      addSyncHistoryEntry({
        operation: 'full_upload',
        status: 'failed',
        syncedCount: 0,
        failedCount: 1,
        summary: 'Manual Cloud Upload skipped — device offline',
        errorDetails: offlineMsg,
      });
      setCloudSyncFeedback({
        type: 'error',
        title: 'Sync Did Not Run — Device Offline',
        details: offlineMsg,
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }

    lastCloudPushAtRef.current = nowPushMs;
    setIsCloudSyncing(true);
    setErrorMessage(null);
    setCloudSyncFeedback(null);
    setUploadProgress({
      label: 'Checking for changed records to upload...',
      percent: 5,
    });

    try {
      const productsCursor = getLastCatalogSync() || getDeltaCursor(activeStoreId || '', 'products');
      const salesCursor = activeStoreId ? getDeltaCursor(activeStoreId, 'transactions') : null;
      const customersCursor = activeStoreId ? getDeltaCursor(activeStoreId, 'customers') : null;
      const suppliersCursor = activeStoreId ? getDeltaCursor(activeStoreId, 'suppliers') : null;
      const expensesCursor = activeStoreId ? getDeltaCursor(activeStoreId, 'expenses') : null;
      const usersCursor = activeStoreId ? getDeltaCursor(activeStoreId, 'users') : null;

      const changedProducts = filterChangedRecordsSinceCursor(products, productsCursor);
      const changedUsers = filterChangedRecordsSinceCursor(allUsers || [], usersCursor);
      const changedSales = filterChangedRecordsSinceCursor(transactions, salesCursor).slice(0, 200);
      const changedCustomers = filterChangedRecordsSinceCursor(customers, customersCursor).slice(0, 200);
      const changedSuppliers = filterChangedRecordsSinceCursor(suppliers, suppliersCursor);
      const changedExpenses = filterChangedRecordsSinceCursor(expenses, expensesCursor).slice(0, 100);

      const targetSid = activeStoreId || undefined;
      let prodCount = 0;
      if (changedProducts.length > 0) {
        prodCount = await batchSaveProductsToCloud(
          changedProducts,
          (uploaded, total, batch, totalBatches) => {
            const pct = Math.min(55, 5 + Math.round((uploaded / Math.max(total, 1)) * 50));
            setUploadProgress({
              label: `Step 1/5: Products batch ${batch}/${totalBatches} (${uploaded}/${total} changed items)`,
              percent: pct,
            });
          },
          targetSid
        );
      }

      let usersCount = 0;
      if (changedUsers.length > 0) {
        setUploadProgress({
          label: `Step 2/5: Syncing ${changedUsers.length} changed staff user(s)...`,
          percent: 60,
        });
        usersCount = await bulkUploadUsersToCloud(changedUsers, targetSid);
      }

      let salesCount = 0;
      if (changedSales.length > 0) {
        setUploadProgress({
          label: `Step 3/5: Batch uploading ${changedSales.length} changed sale(s)...`,
          percent: 68,
        });
        salesCount = await batchSaveTransactionsToCloud(
          changedSales,
          (uploaded, total, batch, totalBatches) => {
            setUploadProgress({
              label: `Step 3/5: Sales batch ${batch}/${totalBatches} (${uploaded}/${total})`,
              percent: 68 + Math.round((uploaded / Math.max(total, 1)) * 12),
            });
          },
          targetSid
        );
      }

      let customersCount = 0;
      if (changedCustomers.length > 0) {
        setUploadProgress({
          label: `Step 4/5: Batch uploading ${changedCustomers.length} changed customer(s)...`,
          percent: 82,
        });
        customersCount = await batchSaveCustomersToCloud(changedCustomers, undefined, targetSid);
      }

      let suppliersCount = 0;
      if (changedSuppliers.length > 0) {
        suppliersCount = await batchSaveSuppliersToCloud(changedSuppliers, undefined, targetSid);
      }

      let expensesCount = 0;
      if (changedExpenses.length > 0) {
        setUploadProgress({
          label: `Step 5/5: Batch uploading ${changedExpenses.length} changed expense(s)...`,
          percent: 92,
        });
        expensesCount = await batchSaveExpensesToCloud(changedExpenses, undefined, targetSid);
      }

      const nowTime = new Date().toLocaleTimeString();
      const summaryParts: string[] = [];
      if (prodCount > 0) summaryParts.push(`${prodCount} products`);
      if (usersCount > 0) summaryParts.push(`${usersCount} staff`);
      if (salesCount > 0) summaryParts.push(`${salesCount} sales`);
      if (customersCount > 0) summaryParts.push(`${customersCount} customers`);
      if (suppliersCount > 0) summaryParts.push(`${suppliersCount} suppliers`);
      if (expensesCount > 0) summaryParts.push(`${expensesCount} expenses`);

      const totalUploaded = prodCount + usersCount + salesCount + customersCount + suppliersCount + expensesCount;
      const summaryMsg =
        totalUploaded > 0
          ? `Successfully synced ${summaryParts.join(', ')} to Cloud Firestore (skipped unchanged items).`
          : 'All local records are already synced with Cloud Firestore — 0 duplicate writes performed.';
      addSyncHistoryEntry({
        operation: 'full_upload',
        status: 'success',
        syncedCount: totalUploaded,
        failedCount: 0,
        summary: summaryMsg,
      });
      setCloudSyncFeedback({
        type: 'success',
        title: totalUploaded > 0 ? 'Changed Records Synced' : 'Already Up to Date',
        details: summaryMsg,
        timestamp: nowTime,
      });
      triggerNotify(summaryMsg);
      if (onCloudSyncSuccess) onCloudSyncSuccess();
    } catch (err: any) {
      if (onCloudSyncError) onCloudSyncError();
      const errMsg = err?.message || 'Failed to sync local data to cloud. Check network connection and retry.';
      addSyncHistoryEntry({
        operation: 'full_upload',
        status: 'failed',
        syncedCount: 0,
        failedCount: 1,
        summary: 'Manual full upload to Cloud Firestore failed',
        errorDetails: errMsg,
      });
      setCloudSyncFeedback({
        type: 'error',
        title: 'Cloud Sync Failed or Timed Out',
        details: errMsg,
        timestamp: new Date().toLocaleTimeString(),
      });
      setErrorMessage(errMsg);
    } finally {
      setUploadProgress(null);
      setIsCloudSyncing(false);
    }
  };

  const [isPullingData, setIsPullingData] = useState(false);
  const [confirmFullResync, setConfirmFullResync] = useState(false);
  const [confirmRepairResync, setConfirmRepairResync] = useState(false);
  const [isRepairingResync, setIsRepairingResync] = useState(false);
  const [repairCooldownBump, setRepairCooldownBump] = useState(0);
  const repairCooldown = useMemo(
    () => getRepairResyncCooldownInfo(activeStoreId || undefined),
    [activeStoreId, repairCooldownBump]
  );

  const handleRepairResyncFromCloud = async () => {
    if (!onRepairResync) return;
    if (!getIsOnline()) {
      setCloudSyncFeedback({
        type: 'error',
        title: 'Repair Did Not Run — Device Offline',
        details: 'Reconnect to Wi-Fi/mobile data before running Repair / Full Resync (Once).',
        timestamp: new Date().toLocaleTimeString(),
      });
      setConfirmRepairResync(false);
      return;
    }
    setConfirmRepairResync(false);
    setIsRepairingResync(true);
    setErrorMessage(null);
    setCloudSyncFeedback(null);
    setUploadProgress({ label: 'Starting batched Repair / Full Resync (keeps offline queue safe)...', percent: 4 });
    try {
      const res = await onRepairResync((prog) => {
        setUploadProgress({ label: prog.label, percent: prog.percent });
      });
      setRepairCooldownBump((n) => n + 1);
      const nowTime = new Date().toLocaleTimeString();
      if (res.rateLimited) {
        setCloudSyncFeedback({
          type: 'warning',
          title: 'Repair Already Run Recently',
          details: `Rate-limited to protect quota. Next run available in ~${res.cooldownInfo.remainingHours}h.`,
          timestamp: nowTime,
        });
      } else if (res.errors.length > 0 && res.totalDocsRead === 0) {
        setCloudSyncFeedback({
          type: 'error',
          title: 'Repair Incomplete',
          details: res.errors[0],
          timestamp: nowTime,
        });
        if (onCloudSyncError) onCloudSyncError();
      } else {
        const msg = `Batched repair synced ${res.counts.products} items, ${res.counts.transactions} sales (30d), ${res.counts.expenses} expenses & ${res.counts.cashTransactions} cash entries (${res.totalDocsRead} reads). Offline queue untouched.`;
        setCloudSyncFeedback({
          type: res.errors.length > 0 ? 'warning' : 'success',
          title: res.errors.length > 0 ? 'Repair Partially Completed' : 'Repair / Full Resync Complete',
          details: res.errors.length > 0 ? `${msg} Note: ${res.errors[0]}` : msg,
          timestamp: nowTime,
        });
        triggerNotify(msg);
        if (onCloudSyncSuccess) onCloudSyncSuccess();
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Repair / Full Resync failed. Local records and offline queue remain safe.');
      if (onCloudSyncError) onCloudSyncError();
    } finally {
      setUploadProgress(null);
      setIsRepairingResync(false);
    }
  };

  const handleFullResyncDataFromCloud = async () => {
    if (!onFullResync) return;
    if (!getIsOnline()) {
      setCloudSyncFeedback({
        type: 'error',
        title: 'Full Re-Sync Did Not Run — Device Offline',
        details: 'Your internet connection appears offline. Reconnect before running a full catalog re-sync.',
        timestamp: new Date().toLocaleTimeString(),
      });
      setConfirmFullResync(false);
      return;
    }
    setConfirmFullResync(false);
    setIsPullingData(true);
    setErrorMessage(null);
    setCloudSyncFeedback(null);
    setUploadProgress({
      label: 'Running Full Re-Sync of catalog and store records from Cloud Firestore...',
      percent: 45,
    });
    try {
      const stats = await onFullResync();
      const nowTime = new Date().toLocaleTimeString();
      const msg = `Full Re-Sync complete: ${stats?.productsCount || 0} products, ${stats?.salesCount || 0} sales, ${stats?.customersCount || 0} customers, ${stats?.suppliersCount || 0} suppliers, and ${stats?.expensesCount || 0} expenses merged. Delta cursors reset.`;
      setCloudSyncFeedback({
        type: 'success',
        title: 'Full Re-Sync Completed',
        details: msg,
        timestamp: nowTime,
      });
      triggerNotify(msg);
      if (onCloudSyncSuccess) onCloudSyncSuccess();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Full Re-Sync failed. Your local records remain safe.');
      if (onCloudSyncError) onCloudSyncError();
    } finally {
      setUploadProgress(null);
      setIsPullingData(false);
    }
  };

  const handlePullDataFromCloud = async () => {
    if (!getIsOnline()) {
      setCloudSyncFeedback({
        type: 'error',
        title: 'Pull Did Not Run — Device Offline',
        details: 'Your internet connection appears offline. Reconnect and click "Pull / Restore from Cloud".',
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }

    setIsPullingData(true);
    setErrorMessage(null);
    setCloudSyncFeedback(null);
    setUploadProgress({
      label: 'Saving pre-pull local snapshot & downloading from Cloud Firestore...',
      percent: 45,
    });
    try {
      // Save full-store pre-pull snapshot locally before any cloud pull
      try {
        const totalLocalRecords =
          products.length + transactions.length + expenses.length + customers.length + allUsers.length;
        if (totalLocalRecords > 0 || suppliers.length > 0) {
          protectLargestBackup(products, transactions, customers, suppliers, expenses, allUsers);
          const prePullSnapshot = {
            timestamp: Date.now(),
            storeId: activeStoreId || resolvedStoreScopeId || 'default',
            productsCount: products.length,
            salesCount: transactions.length,
            expensesCount: expenses.length,
            customersCount: customers.length,
            staffCount: allUsers.length,
            products,
            sales: transactions,
            transactions,
            expenses,
            customers,
            staff: allUsers,
            allUsers,
            suppliers,
          };
          safeSetJSON('rofani_pos_pre_pull_backup', prePullSnapshot);
          saveToIDB(resolveTenantStorageKey('rofani_pos_pre_pull_backup'), prePullSnapshot).catch(() => {});
        }
      } catch {}

      if (onPullFromCloud) {
        const stats = await onPullFromCloud();
        const nowTime = new Date().toLocaleTimeString();
        const totalPulled =
          (stats?.productsCount || 0) +
          (stats?.salesCount || 0) +
          (stats?.customersCount || 0) +
          (stats?.suppliersCount || 0) +
          (stats?.expensesCount || 0) +
          (stats?.usersCount || 0);
        if (stats && totalPulled > 0) {
          const msg = `Pulled & safely merged ${stats.productsCount || 0} products, ${stats.salesCount || 0} sales, ${stats.customersCount || 0} customers, ${stats.suppliersCount || 0} suppliers, and ${stats.expensesCount || 0} expenses. All local records preserved.`;
          setCloudSyncFeedback({
            type: 'success',
            title: 'Cloud Pull Confirmed & Merged',
            details: msg,
            timestamp: nowTime,
          });
          triggerNotify(msg);
        } else {
          const msg = 'Cloud database returned 0 items. Pre-pull guard kept all local store records untouched. Click "Sync Local Data to Cloud" to upload your local data.';
          setCloudSyncFeedback({
            type: 'warning',
            title: 'Cloud Database Empty (0 Items) — Local Records Safe',
            details: msg,
            timestamp: nowTime,
          });
          setErrorMessage(msg);
        }
      } else {
        const prods = await fetchProductsFromCloud();
        const txs = await fetchTransactionsFromCloud();
        const nowTime = new Date().toLocaleTimeString();
        if (prods.length === 0 && txs.length === 0) {
          const msg = 'Cloud database returned 0 items. Local store records remain protected. Click "Sync Local Data to Cloud" to upload your local inventory catalog first.';
          setCloudSyncFeedback({
            type: 'warning',
            title: 'Cloud Database Empty (0 Items) — Local Records Safe',
            details: msg,
            timestamp: nowTime,
          });
          setErrorMessage(msg);
        } else {
          const msg = `Retrieved and safely merged ${prods.length} products and ${txs.length} transactions from Cloud Firestore!`;
          setCloudSyncFeedback({
            type: 'success',
            title: 'Cloud Pull Confirmed & Merged',
            details: msg,
            timestamp: nowTime,
          });
          triggerNotify(msg);
          if (onImportData) {
            onImportData({
              ...(prods.length >= products.length && prods.length > 0 ? { products: prods } : {}),
              ...(txs.length >= transactions.length && txs.length > 0 ? { transactions: txs } : {}),
            });
          }
        }
      }
    } catch (err: any) {
      if (onCloudSyncError) onCloudSyncError();
      const errMsg = err?.message || 'Failed to pull data from Cloud Firestore.';
      setCloudSyncFeedback({
        type: 'error',
        title: 'Failed to Pull from Cloud',
        details: errMsg,
        timestamp: new Date().toLocaleTimeString(),
      });
      setErrorMessage(errMsg);
    } finally {
      setUploadProgress(null);
      setIsPullingData(false);
    }
  };

  const [openDataSectionSignal, setOpenDataSectionSignal] = useState(0);

  // Business settings state hydrated from unified storeSettings + cloud profile (never clobbering non-empty values on mount)
  const initialUnifiedSettings = useMemo(
    () => loadUnifiedStoreSettings(resolvedStoreScopeId, storeProfile, stores[0]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [resolvedStoreScopeId]
  );

  const storeNameStorageKey = scopedSettingKey('retail_pos_store_name');
  const [storeName, setStoreName] = useState(() => {
    const candidate =
      (activeStoreName && !isPlaceholderStoreName(activeStoreName) ? activeStoreName : '') ||
      initialUnifiedSettings.storeName ||
      activeStoreName ||
      'Rofani POS';
    return isLegacyRofaniStoreBrand(candidate) ? 'Rofani POS' : candidate;
  });
  useEffect(() => {
    const unified = loadUnifiedStoreSettings(resolvedStoreScopeId, storeProfile, stores[0]);
    const incoming =
      (activeStoreName && !isPlaceholderStoreName(activeStoreName) ? activeStoreName.trim() : '') ||
      unified.storeName ||
      (activeStoreName ? activeStoreName.trim() : '');
    if (incoming) {
      const normalized = isLegacyRofaniStoreBrand(incoming) ? 'Rofani POS' : incoming;
      setStoreName((prev) => {
        if (isPlaceholderStoreName(normalized) && prev && !isPlaceholderStoreName(prev)) {
          return prev;
        }
        return normalized;
      });
    }
  }, [activeStoreName, resolvedStoreScopeId, storeProfile?.storeName, storeProfile?.storeSettings?.storeName, stores]);

  const showInternalStorePath = Boolean(isSuperAdmin || isSuperAdminEmail(accountEmail));
  const kraPinStorageKey = scopedSettingKey('retail_pos_kra_pin');
  const [kraPin, setKraPin] = useState(() =>
    ((storeKraPin && storeKraPin.trim()) || initialUnifiedSettings.kraPin || '').toUpperCase()
  );
  useEffect(() => {
    const unified = loadUnifiedStoreSettings(resolvedStoreScopeId, storeProfile, stores[0]);
    const nextPin = ((storeKraPin && storeKraPin.trim()) || unified.kraPin || '').toUpperCase();
    if (nextPin) {
      setKraPin(nextPin);
    }
  }, [storeKraPin, kraPinStorageKey, resolvedStoreScopeId, storeProfile?.kraPin, storeProfile?.storeSettings?.kraPin, stores]);

  const storePhoneStorageKey = scopedSettingKey('retail_pos_store_phone');
  const [storePhone, setStorePhone] = useState(() =>
    (storePhoneValue || storeProfile?.phone || ownerPhone || initialUnifiedSettings.phone || '').trim()
  );
  useEffect(() => {
    const unified = loadUnifiedStoreSettings(resolvedStoreScopeId, storeProfile, stores[0]);
    const nextPhone = (
      storePhoneValue ||
      storeProfile?.phone ||
      storeProfile?.storeSettings?.phone ||
      ownerPhone ||
      unified.phone ||
      ''
    ).trim();
    if (nextPhone) {
      setStorePhone(nextPhone);
    }
  }, [storePhoneValue, storeProfile?.phone, storeProfile?.storeSettings?.phone, ownerPhone, storePhoneStorageKey, resolvedStoreScopeId, stores]);

  const paybillStorageKey = scopedSettingKey('retail_pos_store_paybill');
  const [paybillTillNumber, setPaybillTillNumber] = useState(() =>
    (paybillTillNumberProp || initialUnifiedSettings.paybillTillNumber || '').trim()
  );
  useEffect(() => {
    const unified = loadUnifiedStoreSettings(resolvedStoreScopeId, storeProfile, stores[0]);
    const nextPaybill = (paybillTillNumberProp || unified.paybillTillNumber || '').trim();
    if (nextPaybill) {
      setPaybillTillNumber(nextPaybill);
    }
  }, [paybillTillNumberProp, paybillStorageKey, resolvedStoreScopeId, storeProfile?.mpesaShortcode, storeProfile?.storeSettings?.paybillTillNumber, stores]);

  const kraTaxRateStorageKey = scopedSettingKey('retail_pos_kra_tax_rate');
  const [kraTaxRate, setKraTaxRate] = useState(() =>
    safeGetJSON<number>(kraTaxRateStorageKey, 1.5, (val) => typeof val === 'number')
  );
  useEffect(() => {
    if (typeof kraTaxRate === 'number' && Number.isFinite(kraTaxRate)) {
      safeSetJSON(kraTaxRateStorageKey, kraTaxRate);
    }
  }, [kraTaxRate, kraTaxRateStorageKey]);



  // Confirm dialogs state (Owner / Super Admin PIN protected)
  const [confirmModal, setConfirmModal] = useState<'reset' | 'clear_tx' | 'clear_exp' | 'blank_pos' | null>(null);
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [confirmPinError, setConfirmPinError] = useState<string | null>(null);
  const [confirmModalBackupDownloaded, setConfirmModalBackupDownloaded] = useState(false);
  const [blankPosClearSales, setBlankPosClearSales] = useState(false);
  const [isSwitchingBlankPos, setIsSwitchingBlankPos] = useState(false);
  const [showZeroResetModal, setShowZeroResetModal] = useState(false);
  const [zeroResetBackupDownloaded, setZeroResetBackupDownloaded] = useState(false);
  const [zeroResetPinInput, setZeroResetPinInput] = useState('');
  const [showZeroResetPin, setShowZeroResetPin] = useState(false);
  const [zeroResetPinError, setZeroResetPinError] = useState<string | null>(null);
  const [isZeroResetting, setIsZeroResetting] = useState(false);
  const [lastDownloadedSnapshot, setLastDownloadedSnapshot] = useState<{
    fileName: string;
    sizeKb: number;
    productsCount: number;
    salesCount: number;
    customersCount: number;
    timestamp: string;
  } | null>(null);

  // Real-time localStorage health state
  const [storageRefreshNonce, setStorageRefreshNonce] = useState(0);
  const [storageCleanupNotice, setStorageCleanupNotice] = useState<string | null>(null);

  useEffect(() => {
    const bumpStorage = () => setStorageRefreshNonce((n) => n + 1);
    window.addEventListener('storage', bumpStorage);
    window.addEventListener(STORAGE_QUOTA_WARNING_EVENT, bumpStorage);
    window.addEventListener(STORAGE_USAGE_UPDATED_EVENT, bumpStorage);
    return () => {
      window.removeEventListener('storage', bumpStorage);
      window.removeEventListener(STORAGE_QUOTA_WARNING_EVENT, bumpStorage);
      window.removeEventListener(STORAGE_USAGE_UPDATED_EVENT, bumpStorage);
    };
  }, []);

  const storageStats = useMemo(
    () => getLocalStorageUsageStats(),
    [
      storageRefreshNonce,
      products.length,
      transactions.length,
      expenses.length,
      customers.length,
      suppliers.length,
    ]
  );

  useEffect(() => {
    if (openZeroResetSignal > 0) {
      setOpenDataSectionSignal((n) => n + 1);
      setZeroResetBackupDownloaded(false);
      setZeroResetPinInput('');
      setShowZeroResetPin(false);
      setZeroResetPinError(null);
      setShowZeroResetModal(true);
    }
  }, [openZeroResetSignal]);

  // Hardened Delete This Shop Modal state
  const [showDeleteShopModal, setShowDeleteShopModal] = useState(false);
  const [deleteShopAuthInput, setDeleteShopAuthInput] = useState('');
  const [showDeleteShopAuth, setShowDeleteShopAuth] = useState(false);
  const [deleteShopPhraseInput, setDeleteShopPhraseInput] = useState('');
  const [deleteShopBackupDownloaded, setDeleteShopBackupDownloaded] = useState(false);
  const [deleteShopError, setDeleteShopError] = useState<string | null>(null);
  const [isDeletingShop, setIsDeletingShop] = useState(false);

  const verifyOwnerOrSuperAdminPin = (enteredPin: string): boolean => {
    const clean = enteredPin.trim();
    if (!clean) return false;
    const activeMaster = (masterPin || '').trim();
    if (activeMaster && clean === activeMaster) return true;
    return (allUsers || []).some(
      (u) =>
        u.status !== 'inactive' &&
        (u.role === 'Admin' || (u.roles || []).includes('Admin')) &&
        String(u.pin || '').trim() === clean
    );
  };

  // Full Data Snapshot Modal state
  const [showSnapshotModal, setShowSnapshotModal] = useState(false);
  const [showEmailBackupModal, setShowEmailBackupModal] = useState(false);

  const triggerNotify = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 4500);
  };

  const resolvedStoreName = (activeStoreName || storeName || 'Rofani POS').trim();
  const resolvedStoreId = (activeStoreId || '').trim() || 'active-store';
  const nativeFileShareSupported = canUseNativeFileShare();

  const buildActiveStoreSnapshot = () =>
    buildCompleteStoreBackupPayload({
      storeId: resolvedStoreId,
      accountEmail,
      storeName: resolvedStoreName,
      storeSettingsOverrides: {
        storeName: resolvedStoreName,
        kraPin,
        phone: storePhone,
        paybillTillNumber,
        kraTaxRate,
      },
      products,
      categories,
      transactions,
      customers,
      suppliers,
      expenses,
      attendanceRecords,
      allUsers,
      stores,
      purchaseOrders,
      purchaseReturns,
      cashTransactions,
      onlineOrders,
      offers,
      stockAudits,
      badStockRecords,
      workerLoans,
      financingFacilities,
    });

  // 1. Export entire active store database to timestamped JSON
  const handleExportFullDatabaseJSON = () =>
    runLockedAction('backup-json', () => {
      const fullBackup = buildActiveStoreSnapshot();
      const fileName = getStoreBackupFileName(resolvedStoreName, 'json', 'RofaniPOS_Backup');
      const jsonString = JSON.stringify(fullBackup, null, 2);
      const sizeKb = Math.max(1, Math.round(new Blob([jsonString]).size / 1024));
      const nowIso = new Date().toISOString();

      triggerBrowserDownload(jsonString, fileName, 'application/json');
      const meta = recordLastBackupMeta({
        timestamp: nowIso,
        method: 'local_download',
        fileName,
        productsCount: fullBackup.summary.totalProducts,
        categoriesCount: fullBackup.summary.totalCategories,
        salesCount: fullBackup.summary.totalTransactions,
        customersCount: fullBackup.summary.totalCustomers,
        storeId: resolvedStoreId,
        storeName: resolvedStoreName,
      });
      setLastBackupMeta(meta);
      setLastDownloadedSnapshot({
        fileName,
        sizeKb,
        productsCount: fullBackup.summary.totalProducts,
        salesCount: fullBackup.summary.totalTransactions,
        customersCount: fullBackup.summary.totalCustomers,
        timestamp: nowIso,
      });

      playBackupSuccessSound();
      triggerNotify(`✅ Backup downloaded: ${fileName} (${sizeKb} KB)`);
    });

  // 1b. Export human-readable CSV summary (Store Overview + Products + Sales)
  const handleExportStoreSummaryCSV = () =>
    runLockedAction('summary-csv', () => {
      const fullBackup = buildActiveStoreSnapshot();
      const fileName = getStoreBackupFileName(resolvedStoreName, 'csv', 'RofaniPOS_Summary');
      const csvContent = buildHumanReadableStoreSummaryCSV(fullBackup);

      triggerBrowserDownload(csvContent, fileName, 'text/csv;charset=utf-8;');
      const meta = recordLastBackupMeta({
        timestamp: new Date().toISOString(),
        method: 'csv_summary',
        fileName,
        productsCount: fullBackup.summary.totalProducts,
        categoriesCount: fullBackup.summary.totalCategories,
        salesCount: fullBackup.summary.totalTransactions,
        customersCount: fullBackup.summary.totalCustomers,
        storeId: resolvedStoreId,
        storeName: resolvedStoreName,
      });
      setLastBackupMeta(meta);

      playBackupSuccessSound();
      triggerNotify(`✅ Store CSV summary saved to Downloads (${fileName})!`);
    });

  // 1c. Share or Send Backup Email (tries /api/backup/email first when emailing, falls back to .json download + Gmail draft)
  const handleExecuteShareOrEmailBackup = (preferNativeShare = true) =>
    runLockedAction(
      preferNativeShare ? 'share-backup' : 'email-backup',
      async () => {
        const trimmedEmail = backupEmailInput.trim();
        if (!preferNativeShare && (!trimmedEmail || !trimmedEmail.includes('@'))) {
          setShareFeedback({
            type: 'error',
            message: 'Please enter a valid email address before sending your backup.',
          });
          return;
        }

        if (trimmedEmail && trimmedEmail.includes('@')) {
          safeSetJSON('rofani_pos_backup_email', trimmedEmail);
          saveBackupSettings({ recipientEmail: trimmedEmail, recipientEmailConfirmed: true });
          setIsEditingShareEmail(false);
          if (onConfirmBackupEmail) {
            Promise.resolve(onConfirmBackupEmail(trimmedEmail, undefined, '21:00 EAT')).catch(() => {});
          }
        }

        setShareFeedback(null);
        try {
          const targetRecipient = trimmedEmail || accountEmail || 'nivajuma@gmail.com';
          if (!preferNativeShare) {
            setShareFeedback({
              type: 'info',
              message: `Sending backup (.json + .csv) to ${targetRecipient} via server email...`,
            });
            const serverRes = await buildAndDispatchStoreBackup({
              recipientEmail: targetRecipient,
              products,
              transactions,
              customers,
              suppliers,
              expenses,
              cashTransactions,
              allUsers,
              storeName: resolvedStoreName,
              storeId: resolvedStoreId,
            });
            if (serverRes.success) {
              const fileName = getStoreBackupFileName(resolvedStoreName, 'json', 'RofaniPOS_Backup');
              const meta = recordLastBackupMeta({
                timestamp: serverRes.sentAt || new Date().toISOString(),
                method: 'gmail_api',
                fileName,
                recipientEmail: targetRecipient,
                productsCount: products.length,
                categoriesCount: categories.length,
                salesCount: transactions.length,
                customersCount: customers.length,
                storeId: resolvedStoreId,
                storeName: resolvedStoreName,
              });
              setLastBackupMeta(meta);
              playBackupSuccessSound();
              setShareFeedback({
                type: 'success',
                message: `✅ Backup (.json + .csv) emailed directly to ${targetRecipient}!`,
              });
              triggerNotify(`✅ Backup emailed directly to ${targetRecipient}!`);
              return;
            }

            const payload = buildActiveStoreSnapshot();
            const result = await shareOrEmailStoreBackup({
              payload,
              recipientEmail: targetRecipient,
              preferNativeShare: false,
            });
            setLastBackupMeta(getLastBackupMeta());
            playBackupSuccessSound();
            const cleanReason = String(serverRes.error || 'mailer unconfigured')
              .trim()
              .replace(/\.+$/, '');
            setShareFeedback({
              type: 'error',
              message: `Direct server email not sent (${cleanReason}). Saved ${result.fileName} to Downloads & opened your email draft — attach "${result.fileName}" before tapping Send.`,
            });
            triggerNotify(`Saved ${result.fileName} to Downloads & opened email draft fallback.`);
            return;
          }

          const payload = buildActiveStoreSnapshot();
          const result = await shareOrEmailStoreBackup({
            payload,
            recipientEmail: targetRecipient,
            preferNativeShare,
          });

          if (result.outcome === 'web_share') {
            setLastBackupMeta(getLastBackupMeta());
            playBackupSuccessSound();
            setShareFeedback({
              type: 'success',
              message: `✅ Backup file (${result.fileName}) shared successfully!`,
            });
            triggerNotify(`✅ Backup shared (${result.fileName})!`);
          } else if (result.outcome === 'mailto_fallback') {
            setLastBackupMeta(getLastBackupMeta());
            playBackupSuccessSound();
            setShareFeedback({
              type: 'success',
              message: `✅ Backup saved to Downloads (${result.fileName}) and your email draft was opened. Tap Attach and select "${result.fileName}" before sending.`,
            });
            triggerNotify(`✅ Email draft opened & ${result.fileName} saved to Downloads!`);
          } else {
            setShareFeedback({
              type: 'info',
              message: 'Share sheet closed — no changes were made.',
            });
          }
        } catch (err: any) {
          setShareFeedback({
            type: 'error',
            message: err?.message || 'Could not share or prepare email backup.',
          });
        }
      },
      { deferMs: 0 }
    );

  // 2. Export Products as CSV
  const handleExportProductsCSV = () =>
    runLockedAction('products-csv', () => {
      let csv = `ID,Name,Category,SKU,Barcode,CostPrice(${currency}),SellingPrice(${currency}),StockQuantity,Unit,Supplier\n`;
      products.forEach((p) => {
        csv += `"${p.id}","${p.name.replace(/"/g, '""')}","${p.category}","${p.sku || ''}","${p.barcode || ''}",${p.costPrice},${p.sellingPrice},${p.stockQuantity},"${p.unit}","${p.supplierId || ''}"\n`;
      });

      downloadBlobFile(csv, `Rofani_Products_Inventory_${getLocalBackupDateString()}.csv`);
      triggerNotify('Products CSV export generated successfully!');
    });

  // 3. Export Sales Transactions CSV
  const handleExportTransactionsCSV = () =>
    runLockedAction('transactions-csv', () => {
      let csv = `ReceiptNumber,Date,Customer,ItemsCount,Subtotal(${currency}),Discount(${currency}),GrandTotal(${currency}),AmountPaid(${currency}),BalanceDue(${currency}),Status,PaymentMethods\n`;
      transactions.forEach((tx) => {
        const pm = tx.payments.map((p) => `${p.method}:${p.amount}`).join(';');
        csv += `"${tx.receiptNumber}","${tx.date}","${tx.customerName || 'Walk-in'}",${tx.items.length},${tx.subtotal},${tx.discountTotal},${tx.grandTotal},${tx.amountPaid},${tx.balanceDue},"${tx.paymentStatus}","${pm}"\n`;
      });

      downloadBlobFile(csv, `Rofani_Sales_Transactions_${getLocalBackupDateString()}.csv`);
      triggerNotify('Sales Transactions CSV export generated successfully!');
    });

  // 4. Import / Restore JSON Backup (Opens Admin PIN-Protected Preview Modal)
  const handleImportJSONFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const preview = parseStoreBackupFile(String(event.target?.result || ''), file.name);
        setRestoreMode('merge');
        setRestorePinInput('');
        setShowRestorePin(false);
        setRestorePinError(null);
        setPendingRestorePreview(preview);
        setErrorMessage(null);
      } catch (err: any) {
        setErrorMessage(err?.message || 'Failed to parse JSON backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmPinProtectedRestore = () => {
    if (!pendingRestorePreview) return;
    const enteredPin = restorePinInput.trim();
    if (!enteredPin) {
      setRestorePinError('Enter your Admin PIN to authorize restoring this backup.');
      return;
    }

    const activeMaster = (masterPin || '').trim();
    const isMasterValid = Boolean(activeMaster) && enteredPin === activeMaster;
    const isAdminWorkerPinValid = (allUsers || []).some(
      (u) =>
        u.status !== 'inactive' &&
        (u.role === 'Admin' || u.role === 'Manager' || (u.roles || []).includes('Admin')) &&
        String(u.pin || '').trim() === enteredPin
    );

    if (!isMasterValid && !isAdminWorkerPinValid) {
      setRestorePinError('Incorrect Admin PIN. Please enter the Store Master PIN or an Admin PIN.');
      return;
    }

    setIsRestoringBackup(true);
    try {
      const { importPayload } = pendingRestorePreview;
      onImportData(importPayload, { mode: restoreMode });

      if (importPayload.storeInfo) {
        const si: any = importPayload.storeInfo;
        const importedName = si.storeName || si.name;
        if (importedName) setStoreName(importedName);
        if (typeof si.kraPin === 'string') setKraPin(si.kraPin);
        if (typeof si.phone === 'string') setStorePhone(si.phone);
        if (typeof si.paybillTillNumber === 'string') setPaybillTillNumber(si.paybillTillNumber);
        if (typeof si.kraTaxRate === 'number') setKraTaxRate(si.kraTaxRate);
        saveUnifiedStoreSettingsLocal(resolvedStoreScopeId, {
          ...(importedName ? { storeName: importedName } : {}),
          ...(typeof si.kraPin === 'string' ? { kraPin: si.kraPin } : {}),
          ...(typeof si.phone === 'string' ? { phone: si.phone } : {}),
          ...(typeof si.paybillTillNumber === 'string' ? { paybillTillNumber: si.paybillTillNumber } : {}),
        });
      }

      const restoredParts: string[] = [];
      if (pendingRestorePreview.productsCount > 0) restoredParts.push(`${pendingRestorePreview.productsCount} products`);
      if (pendingRestorePreview.categoriesCount > 0) restoredParts.push(`${pendingRestorePreview.categoriesCount} categories`);
      if (pendingRestorePreview.salesCount > 0) restoredParts.push(`${pendingRestorePreview.salesCount} sales`);
      if (pendingRestorePreview.customersCount > 0) restoredParts.push(`${pendingRestorePreview.customersCount} customers`);

      playBackupSuccessSound();
      triggerNotify(
        `✅ ${restoreMode === 'replace' ? 'Restored' : 'Safely merged'} ${restoredParts.join(', ') || 'store records'} into ${resolvedStoreName}!`
      );
      setPendingRestorePreview(null);
      setRestorePinInput('');
      setRestorePinError(null);
    } catch (err: any) {
      setRestorePinError(err?.message || 'Restore failed. Please check the backup file and try again.');
    } finally {
      setIsRestoringBackup(false);
    }
  };



  const handleConfirmDeleteThisShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageShop || isClientDemoMode || !onDeleteThisShop) return;

    const authEntered = deleteShopAuthInput.trim();
    const phraseEntered = deleteShopPhraseInput.trim().toUpperCase();
    const cleanOwnerEmail = (accountEmail || '').trim().toLowerCase();

    const matchesPin = verifyOwnerOrSuperAdminPin(authEntered);
    const matchesEmail = Boolean(cleanOwnerEmail && authEntered.toLowerCase() === cleanOwnerEmail);

    if (!matchesPin && !matchesEmail) {
      setDeleteShopError(
        cleanOwnerEmail
          ? `Enter your Owner / Super Admin PIN or exact owner email (${accountEmail}) to verify deletion.`
          : 'Enter your Owner / Super Admin PIN to verify deletion.'
      );
      return;
    }

    if (phraseEntered !== 'DELETE THIS SHOP') {
      setDeleteShopError('Type DELETE THIS SHOP in the confirmation box to proceed.');
      return;
    }

    setIsDeletingShop(true);
    setDeleteShopError(null);
    try {
      await onDeleteThisShop(resolvedStoreId);
      setShowDeleteShopModal(false);
    } catch (err: any) {
      setDeleteShopError(err?.message || 'Failed to delete this store. Please try again.');
    } finally {
      setIsDeletingShop(false);
    }
  };

  // Calculate system storage metrics
  const totalDbRecords =
    products.length +
    categories.length +
    customers.length +
    suppliers.length +
    transactions.length +
    expenses.length +
    attendanceRecords.length;

  const estimatedStorageKb = Math.round(
    JSON.stringify({ products, transactions, customers, suppliers, expenses, attendanceRecords }).length / 1024
  );

  const dataSyncSectionContent = (
    <div id="data-management-section" className="space-y-5">
      {/* Success / Error Toast Alerts (Fixed Floating Toast + Inline Banner) */}
      {successMessage && (
        <>
          <div
            role="status"
            aria-live="polite"
            className="bg-emerald-900/70 border border-emerald-500/60 text-emerald-100 text-xs p-3.5 rounded-xl flex items-center gap-2 font-semibold shadow-lg"
          >
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <div className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-[140] bg-emerald-950 border border-emerald-400/70 text-emerald-100 px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2.5 text-xs font-bold max-w-[92vw] animate-in fade-in slide-in-from-bottom-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMessage}</span>
          </div>
        </>
      )}

      {errorMessage && (
        <div className="bg-rose-900/60 border border-rose-500/50 text-rose-200 text-xs p-3.5 rounded-xl flex items-center justify-between font-medium">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-400 hover:text-white text-xs cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Real-Time Cloud Synchronization & Database ID Card */}
      <div className="bg-gradient-to-r from-sky-900/90 via-blue-900/90 to-indigo-900/90 border border-sky-500/40 rounded-2xl p-5 text-white shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 bg-sky-500/20 text-sky-300 rounded-xl flex items-center justify-center border border-sky-400/40 shrink-0">
            <Cloud className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-base text-white">Live Multi-Phone Cloud Synchronization</h3>
              <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] px-2 py-0.5 rounded-full font-mono font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Firebase Realtime Active
              </span>
            </div>
            <p className="text-xs text-sky-200 mt-1 max-w-2xl">
              All inventory, prices, sales, and stock counts automatically sync in real-time across every worker&apos;s phone or computer. Share the app URL or QR code with staff to keep everyone in sync.
            </p>
            {isSuperAdmin && (
              <div className="mt-2 inline-flex flex-wrap items-center gap-2 bg-slate-950/60 border border-sky-400/25 rounded-xl px-2.5 py-1 text-[10px] font-mono text-sky-200">
                <Database className="w-3 h-3 text-emerald-400 shrink-0" />
                <span>Project: <strong className="text-white">{firebaseConfig.projectId || MANAGED_FIREBASE_PROJECT_ID}</strong></span>
                <span className="text-slate-500">|</span>
                <span>Database ID: <strong className="text-emerald-300 select-all">{firebaseConfig.firestoreDatabaseId || MANAGED_FIRESTORE_DATABASE_ID}</strong></span>
              </div>
            )}
          </div>
        </div>

        {onOpenCloudSync && (
          <button
            type="button"
            onClick={onOpenCloudSync}
            className="px-4 py-2.5 bg-sky-500 hover:bg-sky-400 active:scale-95 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-2 shadow-md transition shrink-0 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>Open Sync &amp; Share Hub</span>
          </button>
        )}
      </div>

      {/* Cloud Firestore Upload / Pull, Sync History & Aggressive Auto-Sync */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-white shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 bg-sky-500/20 text-sky-400 rounded-xl flex items-center justify-center border border-sky-400/30 shrink-0">
              <Upload className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-sm text-slate-100">Upload &amp; Pull Cloud Firestore</h3>
                {lastSyncedTime && (
                  <span className="inline-flex items-center gap-1 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono px-2 py-0.5 rounded-full">
                    <Clock className="w-3 h-3" /> Last synced: {lastSyncedTime}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Push all {products.length} products, sales, customers, suppliers, and expenses into Cloud Firestore or safely pull updates with pre-pull snapshot protection.
              </p>
              <div className="mt-1.5 text-[10px] font-mono text-slate-400 break-all leading-relaxed">
                Store: {activeStoreId ? (activeStoreId.length > 14 ? `${activeStoreId.slice(0, 12)}…` : activeStoreId) : '—'}
                {' · '}Docs: {typeof lastSyncDocCount === 'number' ? lastSyncDocCount : '—'}
                {' · '}Q:{pendingQueueCount}
                {' · '}Err:{' '}
                <span className={lastSyncError ? 'text-amber-300 font-semibold' : 'text-emerald-400'}>
                  {lastSyncError || 'none'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handlePullDataFromCloud}
              disabled={isPullingData || isCloudSyncing}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-100 font-bold rounded-xl text-xs flex items-center gap-2 border border-slate-700 shadow-md transition shrink-0 disabled:opacity-50 cursor-pointer"
              title="Incremental delta sync: only fetches records updated since lastSyncAt"
            >
              <Download className={`w-4 h-4 ${isPullingData ? 'animate-spin' : ''}`} />
              <span>{isPullingData ? 'Syncing Updates...' : 'Pull Updates (Delta)'}</span>
            </button>
            {onRepairResync && !confirmRepairResync && (
              <button
                type="button"
                onClick={() => setConfirmRepairResync(true)}
                disabled={isPullingData || isCloudSyncing || isRepairingResync || repairCooldown.isOnCooldown}
                className="px-3.5 py-2.5 bg-emerald-500/15 hover:bg-emerald-500/25 active:scale-95 text-emerald-300 font-bold rounded-xl text-xs flex items-center gap-1.5 border border-emerald-500/40 shadow-md transition shrink-0 disabled:opacity-50 cursor-pointer"
                title={
                  repairCooldown.isOnCooldown
                    ? `Already repaired today. Next allowed in ~${repairCooldown.remainingHours}h.`
                    : 'One-time batched repair for Cash-in-Hand, 30-day sales history & stock quantities (never wipes offline queue).'
                }
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {isRepairingResync
                    ? 'Repairing...'
                    : repairCooldown.isOnCooldown
                    ? `Repaired (${repairCooldown.remainingHours}h)`
                    : 'Repair / Full Resync (Once)'}
                </span>
              </button>
            )}
            {onRepairResync && confirmRepairResync && (
              <div className="flex items-center gap-1.5 bg-emerald-950/70 border border-emerald-500/50 rounded-xl px-2.5 py-1.5">
                <span className="text-[10px] font-bold text-emerald-200 whitespace-nowrap">
                  Batched repair (keeps queue)?
                </span>
                <button
                  type="button"
                  onClick={handleRepairResyncFromCloud}
                  disabled={isRepairingResync}
                  className="px-2 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[10px] rounded-lg cursor-pointer"
                >
                  Run Once
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRepairResync(false)}
                  className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[10px] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
            {onFullResync && !confirmFullResync && (
              <button
                type="button"
                onClick={() => setConfirmFullResync(true)}
                disabled={isPullingData || isCloudSyncing || isRepairingResync}
                className="px-3.5 py-2.5 bg-amber-500/15 hover:bg-amber-500/25 active:scale-95 text-amber-300 font-bold rounded-xl text-xs flex items-center gap-1.5 border border-amber-500/40 shadow-md transition shrink-0 disabled:opacity-50 cursor-pointer"
                title="Re-downloads the entire catalog from Firestore (uses more reads). Use only if items look out of sync."
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Full Re-Sync</span>
              </button>
            )}
            {onFullResync && confirmFullResync && (
              <div className="flex items-center gap-1.5 bg-amber-950/70 border border-amber-500/50 rounded-xl px-2.5 py-1.5">
                <span className="text-[10px] font-bold text-amber-200 whitespace-nowrap">
                  Re-read all items?
                </span>
                <button
                  type="button"
                  onClick={handleFullResyncDataFromCloud}
                  disabled={isPullingData || isCloudSyncing}
                  className="px-2 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] rounded-lg cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmFullResync(false)}
                  className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[10px] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={handleUploadLocalDataToCloud}
              disabled={isCloudSyncing || isPullingData}
              className="px-4 py-2.5 bg-sky-500 hover:bg-sky-400 active:scale-95 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-2 shadow-md transition shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <Upload className={`w-4 h-4 ${isCloudSyncing ? 'animate-spin' : ''}`} />
              <span>{isCloudSyncing ? 'Uploading to Cloud...' : 'Sync Local Data to Cloud'}</span>
            </button>
          </div>
        </div>

        {/* Live Upload/Pull Progress Bar */}
        {uploadProgress && (
          <div className="bg-sky-950/70 border border-sky-500/50 text-sky-100 text-xs p-3.5 rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold min-w-0">
                <RefreshCw className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
                <span className="truncate">{uploadProgress.label}</span>
              </div>
              <span className="font-mono font-bold text-sky-300 shrink-0">{uploadProgress.percent}%</span>
            </div>
            <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-sky-800/60">
              <div
                className="bg-sky-400 h-full transition-all duration-300 rounded-full"
                style={{ width: `${Math.max(4, uploadProgress.percent)}%` }}
              />
            </div>
          </div>
        )}

        {/* Inline Sync Confirmation / Error Card right inside the Sync section */}
        {cloudSyncFeedback && (
          <div
            role="status"
            aria-live="polite"
            className={`text-xs p-3.5 rounded-xl border flex items-start gap-2.5 ${
              cloudSyncFeedback.type === 'success'
                ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-100'
                : cloudSyncFeedback.type === 'warning'
                ? 'bg-amber-950/70 border-amber-500/60 text-amber-100'
                : 'bg-rose-950/70 border-rose-500/60 text-rose-100'
            }`}
          >
            {cloudSyncFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  cloudSyncFeedback.type === 'warning' ? 'text-amber-400' : 'text-rose-400'
                }`}
              />
            )}
            <div className="flex-1 min-w-0 space-y-0.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-extrabold">{cloudSyncFeedback.title}</span>
                <span className="text-[10px] font-mono opacity-80">{cloudSyncFeedback.timestamp}</span>
              </div>
              <p className="text-[11px] leading-relaxed opacity-95">{cloudSyncFeedback.details}</p>
            </div>
          </div>
        )}

        {/* Cloud Sync History & Reliability Overview Strip */}
        {(() => {
          const successOps = syncHistory.filter((e) => e.status === 'success').length;
          const failedOps = syncHistory.filter((e) => e.status !== 'success').length;
          const latestEntry: SyncHistoryEntry | undefined = syncHistory[0];

          return (
            <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/35 flex items-center justify-center shrink-0">
                  <History className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-bold text-sm text-slate-100">Cloud Sync History &amp; Reliability Log</h4>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      {successOps} Succeeded
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                        failedOps > 0
                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {failedOps} Failed
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 truncate">
                    {latestEntry
                      ? `Latest (${new Date(latestEntry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}): ${latestEntry.summary}`
                      : 'No sync events recorded yet. Operations will appear here automatically as sales and edits sync.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                id="btn-open-cloud-sync-history"
                onClick={() => setShowSyncHistoryModal(true)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-sky-300 hover:text-white border border-sky-500/40 rounded-xl text-xs font-bold flex items-center gap-2 transition shrink-0 cursor-pointer self-end sm:self-center"
              >
                <History className="w-4 h-4" />
                <span>View Sync History ({syncHistory.length})</span>
              </button>
            </div>
          );
        })()}

        {/* Aggressive Auto-Sync Toggle (Battery & Mobile Data Optimization) */}
        <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                aggressiveAutoSync
                  ? 'bg-sky-500/15 text-sky-400 border-sky-500/40'
                  : 'bg-amber-500/15 text-amber-400 border-amber-500/40'
              }`}
            >
              {aggressiveAutoSync ? (
                <Wifi className="w-5 h-5" />
              ) : (
                <BatteryCharging className="w-5 h-5" />
              )}
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-bold text-sm text-slate-100">Aggressive Auto-Sync on Connection</h4>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wide ${
                    aggressiveAutoSync
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                  }`}
                >
                  {aggressiveAutoSync ? 'Enabled (Instant Sync)' : 'Paused (Battery & Data Saver)'}
                </span>
                {!aggressiveAutoSync && pendingCount > 0 && (
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-orange-500 text-slate-950">
                    {pendingCount} Pending
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
                {aggressiveAutoSync
                  ? 'Automatically flushes queued offline sales, edits, and inventory updates to Cloud Firestore the moment internet connectivity is detected or restored.'
                  : 'Saves mobile data and battery life by holding offline queue uploads until you manually tap "Retry All Pending Syncs" or "Sync Local Data to Cloud".'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
            <span className="text-xs font-bold text-slate-300">
              {aggressiveAutoSync ? 'Auto-Sync ON' : 'Data Saver ON'}
            </span>
            <button
              type="button"
              id="toggle-aggressive-auto-sync"
              role="switch"
              aria-checked={aggressiveAutoSync}
              aria-label="Toggle Aggressive Auto-Sync"
              onClick={handleToggleAggressiveAutoSync}
              className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 focus:ring-offset-slate-900 ${
                aggressiveAutoSync ? 'bg-sky-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                  aggressiveAutoSync ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* EMERGENCY RECOVERY CARD */}
      {(() => {
        const backups = findRecoverableBackups();
        if (backups.length === 0) return null;
        const largest = backups[0];
        const hasMoreThanCurrent = largest.productsCount > products.length;

        return (
          <div
            className={`rounded-2xl p-5 border-2 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-all ${
              hasMoreThanCurrent
                ? 'bg-gradient-to-r from-amber-950/80 via-slate-900 to-amber-950/80 border-amber-500 text-amber-100'
                : 'bg-slate-900 border-slate-800 text-slate-200'
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-inner ${
                  hasMoreThanCurrent
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-400/50'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}
              >
                <History className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-extrabold text-sm text-white">Emergency Catalog Rollback &amp; Snapshots</h4>
                  {hasMoreThanCurrent ? (
                    <span className="bg-amber-500 text-slate-950 text-[10px] px-2.5 py-0.5 rounded-full font-black uppercase tracking-wide animate-pulse">
                      {largest.productsCount} Items Recoverable
                    </span>
                  ) : (
                    <span className="bg-slate-800 text-slate-300 text-[10px] px-2 py-0.5 rounded-full font-mono">
                      {backups.length} Snapshots Available
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                  {hasMoreThanCurrent
                    ? `Found emergency snapshot "${largest.label}" containing ${largest.productsCount} products and ${largest.salesCount} sales from ${largest.formattedDate}. If pulling from cloud truncated your catalog to ${products.length} items, click below to restore your full catalog instantly.`
                    : `Saved local snapshots detected in browser storage. Current inventory has ${products.length} items.`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                id="btn-restore-largest-snapshot"
                onClick={async () => {
                  if (onEmergencyRestore) {
                    const ok = await onEmergencyRestore(largest.key);
                    if (ok) {
                      triggerNotify(`✨ Restored ${largest.productsCount} products from ${largest.label}!`);
                    }
                  }
                }}
                className={`px-4 py-2.5 rounded-xl font-black text-xs flex items-center gap-2 shadow-md transition shrink-0 cursor-pointer ${
                  hasMoreThanCurrent
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 active:scale-95 shadow-amber-500/20'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 active:scale-95'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restore {largest.productsCount} Items Snapshot</span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* UNIFIED LOCAL DEVICE, EMAIL, EXPORT & RESTORE CENTER */}
      <div
        id="local-email-backup-center"
        className="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-slate-100 shadow-xl space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-base text-white">Local Device, Email &amp; Export Backup Center</h3>
                <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-slate-800 text-sky-300 border border-slate-700">
                  Store: {resolvedStoreName}
                </span>
                <span
                  className="bg-slate-800 border border-slate-700 text-slate-300 text-[10px] px-2 py-0.5 rounded-full font-mono font-semibold"
                  title={APP_BUILD_ID ? `Build ${APP_BUILD_ID}` : APP_VERSION_TAG}
                >
                  {APP_VERSION_TAG}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Package your complete store snapshot (~{estimatedStorageKb} KB) into <code className="text-slate-300">{getStoreBackupFileName(resolvedStoreName, 'json')}</code>, export CSV spreadsheets, or restore with PIN protection.
              </p>
            </div>
          </div>

          <div
            className={`px-3 py-2 rounded-xl border text-xs font-mono flex items-center gap-2 shrink-0 ${
              lastBackupMeta
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                : 'bg-slate-800/80 border-slate-700 text-slate-300'
            }`}
          >
            <Clock className={`w-4 h-4 shrink-0 ${lastBackupMeta ? 'text-emerald-400' : 'text-amber-400'}`} />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Last Backup Date &amp; Time
              </div>
              <div className="font-bold text-xs">
                {lastBackupMeta
                  ? `${formatLastBackupTimestamp(lastBackupMeta.timestamp)} • ${formatBackupMethodLabel(lastBackupMeta.method)}`
                  : 'No backup created yet'}
              </div>
            </div>
          </div>
        </div>

        {/* Store Scope Snapshot Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Products</div>
            <div className="text-base font-black font-mono text-sky-400 mt-0.5">{products.length}</div>
          </div>
          <div className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Categories</div>
            <div className="text-base font-black font-mono text-indigo-400 mt-0.5">{categories.length}</div>
          </div>
          <div className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Sales Receipts</div>
            <div className="text-base font-black font-mono text-emerald-400 mt-0.5">{transactions.length}</div>
          </div>
          <div className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Customers</div>
            <div className="text-base font-black font-mono text-purple-400 mt-0.5">{customers.length}</div>
          </div>
          <div className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-3 col-span-2 sm:col-span-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {showInternalStorePath ? 'Store Scope' : 'Active Shop'}
            </div>
            {showInternalStorePath ? (
              <div className="text-xs font-mono font-bold text-slate-200 mt-1 truncate" title={`stores/${resolvedStoreId}`}>
                stores/{resolvedStoreId.slice(0, 12)}{resolvedStoreId.length > 12 ? '…' : ''}
              </div>
            ) : (
              <div className="text-xs font-bold text-slate-200 mt-1 truncate" title={resolvedStoreName}>
                {resolvedStoreName}
              </div>
            )}
          </div>
        </div>

        {/* Hidden file input shared by Restore from File button */}
        <input
          ref={restoreFileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportJSONFile}
          className="hidden"
        />

        {/* 4 Core Actions: Auto Backup, Backup to Phone, Backup to E-mail, Restore Backup */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {canManageShop && (
            <button
              type="button"
              id="btn-auto-backup-config"
              onClick={() => setShowEmailBackupModal(true)}
              className="bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white p-4 rounded-xl border border-indigo-400/50 shadow-lg shadow-indigo-950/50 transition text-left space-y-1.5 cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <div className="p-2 rounded-lg bg-white/15">
                  <Clock className="w-5 h-5 text-white group-hover:scale-105 transition" />
                </div>
                <span
                  className={`text-[10px] font-black font-mono px-2 py-0.5 rounded-full ${
                    backupSettingsState.enabled
                      ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                      : 'bg-slate-950/40 text-indigo-100'
                  }`}
                >
                  {backupSettingsState.enabled ? 'ACTIVE 9 PM' : 'SCHEDULE'}
                </span>
              </div>
              <div className="font-extrabold text-sm text-white">Auto Backup</div>
              <div className="text-[11px] text-indigo-100/90 truncate">
                {backupSettingsState.enabled && knownConfirmedEmail
                  ? `Scheduled daily → ${knownConfirmedEmail}`
                  : 'Schedule automatic daily backups'}
              </div>
            </button>
          )}

          {canManageShop && (
            <button
              type="button"
              id="btn-download-backup-phone"
              data-feedback="backup"
              disabled={isExportBusy}
              aria-busy={isActionActive('backup-json')}
              onClick={handleExportFullDatabaseJSON}
              className="bg-emerald-600 hover:bg-emerald-500 active:scale-95 disabled:opacity-60 text-white p-4 rounded-xl border border-emerald-400/50 shadow-lg shadow-emerald-950/50 transition text-left space-y-1.5 cursor-pointer disabled:cursor-not-allowed group"
            >
              <div className="flex items-center justify-between">
                <div className="p-2 rounded-lg bg-white/15">
                  <Download className="w-5 h-5 text-white group-hover:translate-y-0.5 transition" />
                </div>
                <span className="text-[10px] font-black font-mono bg-slate-950/40 px-2 py-0.5 rounded-full text-emerald-100">
                  .JSON FILE
                </span>
              </div>
              <div className="font-extrabold text-sm text-white">
                {isActionActive('backup-json') ? <DownProgressLabel text="JSON..." /> : 'Backup to Phone'}
              </div>
              <div className="text-[11px] text-emerald-100/90">
                Save complete store backup directly to Downloads (~{estimatedStorageKb} KB)
              </div>
            </button>
          )}

          {canManageShop && (
            <button
              type="button"
              id="btn-email-backup-copy"
              data-feedback="backup"
              onClick={() => {
                setShareFeedback(null);
                const preferred = (confirmedBackupEmail || knownConfirmedEmail || accountEmail || '').trim();
                if (preferred) {
                  setBackupEmailInput(preferred);
                }
                setIsEditingShareEmail(false);
                setShowShareEmailModal(true);
              }}
              className="bg-sky-600 hover:bg-sky-500 active:scale-95 text-white p-4 rounded-xl border border-sky-400/50 shadow-lg shadow-sky-950/50 transition text-left space-y-1.5 cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <div className="p-2 rounded-lg bg-white/15">
                  <Mail className="w-5 h-5 text-white group-hover:scale-105 transition" />
                </div>
                <span className="text-[10px] font-black font-mono bg-slate-950/40 px-2 py-0.5 rounded-full text-sky-100">
                  {nativeFileShareSupported ? 'GMAIL / SHARE' : 'EMAIL DRAFT'}
                </span>
              </div>
              <div className="font-extrabold text-sm text-white">Backup to E-mail</div>
              <div className="text-[11px] text-sky-100/90 truncate">
                {knownConfirmedEmail
                  ? `Saved: ${knownConfirmedEmail}`
                  : 'Send backup file to Gmail, Yahoo, or WhatsApp'}
              </div>
            </button>
          )}

          {canManageShop && (
            <button
              type="button"
              id="btn-restore-from-file"
              onClick={() => restoreFileInputRef.current?.click()}
              className="bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-100 p-4 rounded-xl border border-slate-700 shadow-lg transition text-left space-y-1.5 cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <div className="p-2 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  <Upload className="w-5 h-5 group-hover:-translate-y-0.5 transition" />
                </div>
                <span className="text-[10px] font-black font-mono bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 rounded-full text-amber-300 flex items-center gap-1">
                  <Lock className="w-2.5 h-2.5" /> PIN GUARD
                </span>
              </div>
              <div className="font-extrabold text-sm text-white">Restore Backup</div>
              <div className="text-[11px] text-slate-300">
                Upload a saved .json backup, preview counts, and restore with Admin PIN
              </div>
            </button>
          )}
        </div>

        {/* Downloaded .json Snapshot Confirmation Banner */}
        {lastDownloadedSnapshot && (
          <div
            role="status"
            aria-live="polite"
            className="bg-emerald-950/60 border border-emerald-500/45 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="font-bold text-emerald-200">
                  JSON Backup Downloaded Safely to Device ({lastDownloadedSnapshot.sizeKb} KB)
                </div>
                <div className="text-[11px] text-emerald-100/90 font-mono truncate mt-0.5" title={lastDownloadedSnapshot.fileName}>
                  {lastDownloadedSnapshot.fileName}
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Snapshot verified: {lastDownloadedSnapshot.productsCount} products · {lastDownloadedSnapshot.salesCount} sales · {lastDownloadedSnapshot.customersCount} customers
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLastDownloadedSnapshot(null)}
              className="px-2.5 py-1 rounded-lg bg-emerald-900/60 hover:bg-emerald-800/70 text-emerald-200 text-[11px] font-bold self-end sm:self-center shrink-0 cursor-pointer transition"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Spreadsheets, Encrypted Snapshot & Audit Log Exports */}
        <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportStoreSummaryCSV}
              disabled={isExportBusy}
              aria-busy={isActionActive('summary-csv')}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:cursor-not-allowed"
            >
              {isActionActive('summary-csv') ? (
                <DownProgressLabel text="Excel..." />
              ) : (
                <>
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                  <span>Summary CSV</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isExportBusy}
              aria-busy={isActionActive('products-csv')}
              onClick={handleExportProductsCSV}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:cursor-not-allowed"
            >
              {isActionActive('products-csv') ? (
                <DownProgressLabel text="Excel..." />
              ) : (
                <>
                  <FileSpreadsheet className="w-4 h-4 text-sky-400" />
                  <span>Products CSV ({products.length})</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isExportBusy}
              aria-busy={isActionActive('transactions-csv')}
              onClick={handleExportTransactionsCSV}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:cursor-not-allowed"
            >
              {isActionActive('transactions-csv') ? (
                <DownProgressLabel text="Excel..." />
              ) : (
                <>
                  <Receipt className="w-4 h-4 text-amber-400" />
                  <span>Sales CSV ({transactions.length})</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageShop && (
              <button
                type="button"
                id="btn-open-full-data-snapshot"
                data-feedback="backup"
                onClick={() => setShowSnapshotModal(true)}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer"
              >
                <Lock className="w-4 h-4 text-indigo-400" />
                <span>AES-256 Encrypted Snapshot</span>
              </button>
            )}

            {onOpenAuditLogs && (
              <button
                type="button"
                onClick={onOpenAuditLogs}
                className="px-3.5 py-2 bg-purple-950/60 hover:bg-purple-900/60 text-purple-200 border border-purple-500/40 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-purple-300" />
                <span>Worker Audit Logs</span>
              </button>
            )}

            {canManageShop && onZeroTransactionsAndResetStock && (
              <button
                type="button"
                id="btn-zero-transactions-reset-stock-center"
                onClick={() => {
                  setZeroResetBackupDownloaded(false);
                  setZeroResetPinInput('');
                  setShowZeroResetPin(false);
                  setZeroResetPinError(null);
                  setShowZeroResetModal(true);
                }}
                className="px-3.5 py-2 bg-rose-950/60 hover:bg-rose-900/60 text-rose-200 border border-rose-500/40 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-rose-400" />
                <span>Zero Transactions &amp; Reset Stock (0)</span>
              </button>
            )}
          </div>
        </div>

        {/* Owner-Only Drag & Drop JSON Restore Dropzone */}
        {canManageShop && (
          <div className="border-2 border-dashed border-slate-700 hover:border-sky-500 bg-slate-950/70 hover:bg-slate-800/60 rounded-2xl p-4 text-center transition cursor-pointer relative">
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleImportJSONFile}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
              <div className="w-9 h-9 bg-sky-500/20 text-sky-400 border border-sky-500/30 rounded-full flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4" />
              </div>
              <div className="text-left">
                <span className="font-bold text-xs text-white block">
                  Drag &amp; Drop or Tap to Restore a Rofani POS .json Backup
                </span>
                <span className="text-[11px] text-slate-400">
                  Admin PIN required • Scoped safely to {showInternalStorePath ? `stores/${resolvedStoreId}` : resolvedStoreName}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Storage Health & Usage Indicator Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-sky-400 shrink-0" />
            <div>
              <h3 className="font-bold text-sm text-slate-100">Local Storage Health &amp; Space Utilization</h3>
              <p className="text-[11px] text-slate-400">
                {storageStats.totalKeys} active keys • Full records mirrored to IndexedDB
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`text-xs font-mono font-bold px-3 py-1 rounded-full border ${
                storageStats.isCritical
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/45'
                  : storageStats.nearCapacity
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/45'
                  : 'bg-sky-500/15 text-sky-300 border-sky-500/35'
              }`}
            >
              {storageStats.usedKb.toLocaleString()} KB / {storageStats.maxKb.toLocaleString()} KB ({storageStats.percentUsed.toFixed(1)}%)
            </span>
            <button
              type="button"
              onClick={() => {
                setStorageRefreshNonce((n) => n + 1);
                setStorageCleanupNotice(null);
              }}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
              title="Refresh local storage metrics"
              aria-label="Refresh local storage metrics"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="w-full bg-slate-950 rounded-full h-3 overflow-hidden border border-slate-800">
            <div
              className={`h-full transition-all duration-500 rounded-full ${
                storageStats.isCritical
                  ? 'bg-rose-500'
                  : storageStats.nearCapacity
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${storageStats.usedKb > 0 ? Math.max(3, storageStats.percentUsed) : 0}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>0 KB</span>
            <span>5 MB ({storageStats.maxKb.toLocaleString()} KB)</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span>Rolling Sales Archive • Active (Max 5,000 txs)</span>
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              {transactions.length.toLocaleString()} / 5,000 active txs
            </span>
          </div>
        </div>

        {(storageStats.nearCapacity || storageStats.quotaWarningActive) && (
          <div
            className={`rounded-xl p-3.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
              storageStats.isCritical
                ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                : 'bg-amber-950/50 border-amber-500/45 text-amber-200'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <div>
                <div className="font-bold text-white">
                  {storageStats.quotaWarningActive || storageStats.isCritical
                    ? 'Local Storage Capacity Reached — Cleanup Recommended'
                    : 'Local Storage Nearing Capacity'}
                </div>
                <p className="text-[11px] opacity-90 mt-0.5 leading-relaxed">
                  Your sales and inventory remain safely persisted in IndexedDB, but freeing temporary browser caches keeps instant sync and drafts fast.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const res = clearTransientLocalCaches();
                setStorageRefreshNonce((n) => n + 1);
                setStorageCleanupNotice(
                  res.clearedCount > 0 || res.freedKb > 0
                    ? `Freed ${res.freedKb} KB across ${res.clearedCount || 'temporary'} cache entries. Business records untouched.`
                    : 'Temporary caches trimmed. Export a backup if your store has grown past local browser limits.'
                );
              }}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs shrink-0 transition cursor-pointer"
            >
              Clean Temp Caches Now
            </button>
          </div>
        )}

        {storageCleanupNotice && (
          <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{storageCleanupNotice}</span>
            </span>
            <button
              type="button"
              onClick={() => setStorageCleanupNotice(null)}
              className="text-emerald-300 hover:text-white text-[11px] font-bold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-1">
          {storageStats.breakdown.slice(0, 4).map((item) => (
            <div key={item.key} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1">
              <div className="text-[10px] font-mono text-slate-400 truncate" title={item.key}>{item.key}</div>
              <div className="text-xs font-bold text-slate-100 font-mono">{item.sizeKb} KB</div>
            </div>
          ))}
        </div>
      </div>

      {/* Dark-Mode Data Purge & Reset Actions (Shop Owner Only) */}
      {canManageShop ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-slate-300" />
              <h3 className="font-bold text-sm text-white">Data Purge &amp; Reset Actions</h3>
            </div>
            <span className="text-xs font-semibold text-rose-300 bg-rose-500/15 border border-rose-500/35 px-2.5 py-1 rounded-lg">
              Admin Caution Area
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {onZeroTransactionsAndResetStock && (
              <button
                type="button"
                id="btn-zero-transactions-reset-stock"
                onClick={() => {
                  setZeroResetBackupDownloaded(false);
                  setZeroResetPinInput('');
                  setShowZeroResetPin(false);
                  setZeroResetPinError(null);
                  setShowZeroResetModal(true);
                }}
                className="bg-rose-950/50 hover:bg-rose-900/50 border border-rose-500/40 text-rose-100 p-3.5 rounded-xl transition text-left space-y-1 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 font-bold text-xs text-rose-300">
                  <RotateCcw className="w-4 h-4 text-rose-400" /> Zero Transactions &amp; Reset Stock (0)
                </div>
                <div className="text-[10px] text-slate-300">
                  Clear sales, expenses &amp; balances; set stock to 0 (keeps items)
                </div>
              </button>
            )}

            {onSwitchToBlankPos && (
              <button
                type="button"
                id="btn-switch-clean-rofani-pos"
                onClick={() => {
                  setBlankPosClearSales(false);
                  setConfirmModalBackupDownloaded(false);
                  setConfirmPinInput('');
                  setShowConfirmPin(false);
                  setConfirmPinError(null);
                  setConfirmModal('blank_pos');
                }}
                className="bg-sky-950/50 hover:bg-sky-900/50 border border-sky-500/35 text-sky-100 p-3.5 rounded-xl transition text-left space-y-1 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 font-bold text-xs text-sky-300">
                  <Sparkles className="w-4 h-4 text-sky-400" /> Clean Rofani POS
                </div>
                <div className="text-[10px] text-slate-300">
                  Remove shop name &amp; clear all {products.length} inventory items
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={async () => {
                const preview = deduplicateProducts(products);
                if (preview.removedProductsCount <= 0) {
                  triggerNotify('✨ No repeated or duplicate items found in catalog!');
                  return;
                }
                if (onDeduplicateProducts) {
                  const res = await onDeduplicateProducts();
                  const hasCounts = res !== undefined && typeof res === 'object' && res !== null;
                  const removed = hasCounts ? res.removedProductsCount : preview.removedProductsCount;
                  const mergedStock = hasCounts ? res.mergedStockUnitsTotal : preview.mergedStockUnitsTotal;
                  if (removed > 0) {
                    triggerNotify(`✨ Auto-deleted ${removed} repeated items & merged ${mergedStock} stock units into unique catalog items!`);
                  } else {
                    triggerNotify('✨ No repeated or duplicate items found in catalog!');
                  }
                } else {
                  onImportData({ products: preview.cleanedProducts }, { mode: 'replace' });
                  triggerNotify(`✨ Auto-deleted ${preview.removedProductsCount} repeated items & merged ${preview.mergedStockUnitsTotal} stock units into unique catalog items!`);
                }
              }}
              className="bg-indigo-950/50 hover:bg-indigo-900/50 border border-indigo-500/35 text-indigo-100 p-3.5 rounded-xl transition text-left space-y-1 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-xs text-indigo-300">
                  <Sparkles className="w-4 h-4 text-indigo-400" /> Auto Delete Duplicates
                </div>
                {detectDuplicateProducts(products).length > 0 && (
                  <span className="bg-indigo-500 text-white font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                    {detectDuplicateProducts(products).length}
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-300">Merge duplicate stock &amp; remove repeated SKUs</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setConfirmModalBackupDownloaded(false);
                setConfirmPinInput('');
                setShowConfirmPin(false);
                setConfirmPinError(null);
                setConfirmModal('reset');
              }}
              className="bg-amber-950/40 hover:bg-amber-900/40 border border-amber-500/35 text-amber-100 p-3.5 rounded-xl transition text-left space-y-1 cursor-pointer"
            >
              <div className="flex items-center gap-1.5 font-bold text-xs text-amber-300">
                <RefreshCw className="w-4 h-4 text-amber-400" /> Reset Sample Data
              </div>
              <div className="text-[10px] text-slate-300">Restore default Kenyan store items</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setConfirmModalBackupDownloaded(false);
                setConfirmPinInput('');
                setShowConfirmPin(false);
                setConfirmPinError(null);
                setConfirmModal('clear_tx');
              }}
              className="bg-rose-950/40 hover:bg-rose-900/40 border border-rose-500/35 text-rose-100 p-3.5 rounded-xl transition text-left space-y-1 cursor-pointer"
            >
              <div className="flex items-center gap-1.5 font-bold text-xs text-rose-300">
                <Trash2 className="w-4 h-4 text-rose-400" /> Clear Sales History
              </div>
              <div className="text-[10px] text-slate-300">Purge {transactions.length} receipt records</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setConfirmModalBackupDownloaded(false);
                setConfirmPinInput('');
                setShowConfirmPin(false);
                setConfirmPinError(null);
                setConfirmModal('clear_exp');
              }}
              className="bg-rose-950/40 hover:bg-rose-900/40 border border-rose-500/35 text-rose-100 p-3.5 rounded-xl transition text-left space-y-1 cursor-pointer"
            >
              <div className="flex items-center gap-1.5 font-bold text-xs text-rose-300">
                <Trash2 className="w-4 h-4 text-rose-400" /> Clear Expense Logs
              </div>
              <div className="text-[10px] text-slate-300">Purge {expenses.length} operating expenses</div>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex items-start gap-3 text-xs text-slate-300">
          <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-bold text-white text-sm">Backup Restore, Data Purge &amp; Delete Shop Locked</h3>
            <p className="text-slate-400 mt-1">
              Destructive data tools, JSON file restore, and email backup destination settings are strictly reserved for the Shop Owner.
            </p>
          </div>
        </div>
      )}

      {/* Danger Zone: Delete This Shop (Strictly Owner-Only, Blocked in Client Demo Mode) */}
      {canManageShop && onDeleteThisShop && (
        <div className="bg-slate-900 border border-rose-500/40 rounded-2xl p-5 shadow-xl space-y-3 text-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-extrabold text-sm text-white">Danger Zone — Delete This Shop</h3>
                  {showInternalStorePath && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-rose-950/70 border border-rose-500/40 text-rose-300">
                      stores/{resolvedStoreId}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Permanently erase all inventory, sales, expenses, staff &amp; cloud settings for{' '}
                  <strong className="text-slate-200">{resolvedStoreName}</strong> only. Other stores are unaffected.
                </p>
              </div>
            </div>

            {isClientDemoMode ? (
              <span className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-bold shrink-0">
                Blocked in Client Demo mode — Exit Demo first to manage a live store
              </span>
            ) : (
              <button
                type="button"
                id="btn-open-delete-this-shop"
                onClick={() => {
                  setDeleteShopAuthInput('');
                  setDeleteShopPhraseInput('');
                  setDeleteShopBackupDownloaded(false);
                  setDeleteShopError(null);
                  setShowDeleteShopModal(true);
                }}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-extrabold rounded-xl text-xs flex items-center gap-2 shadow-lg shadow-rose-900/30 transition cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete This Shop...</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div>
      <SettingsDashboardView
        products={products}
        categories={categories}
        customers={customers}
        suppliers={suppliers}
        transactions={transactions}
        expenses={expenses}
        attendanceRecords={attendanceRecords}
        allUsers={allUsers}
        onAddUser={onAddUser}
        onUpdateUser={onUpdateUser}
        onDeleteUser={onDeleteUser}
        stores={stores}
        activeStoreId={resolvedStoreId}
        activeStoreName={resolvedStoreName}
        onOpenStoreManager={onOpenStoreManager}
        onImportData={onImportData}
        displayTheme={displayTheme}
        onChangeDisplayTheme={onChangeDisplayTheme}
        fontScale={fontScale}
        onChangeFontScale={onChangeFontScale}
        isSidebarCollapsed={isSidebarCollapsed}
        onToggleSidebar={onToggleSidebar}
        onOpenCloudSync={onOpenCloudSync}
        onTriggerSync={onTriggerSync}
        onOpenDataManagement={() => {
          setOpenDataSectionSignal((n) => n + 1);
          setTimeout(() => {
            const el =
              document.getElementById('data-management-section') ||
              document.getElementById('local-email-backup-center');
            if (el) {
              el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }, 80);
        }}
        onExportFullBackup={canManageShop ? handleExportFullDatabaseJSON : undefined}
        onOpenEmailBackup={
          canManageShop
            ? () => {
                setShareFeedback(null);
                setShowShareEmailModal(true);
              }
            : undefined
        }
        storeKraPin={kraPin}
        onUpdateStoreKraPin={async (nextPin) => {
          const cleanPin = nextPin.trim().toUpperCase();
          setKraPin(cleanPin);
          saveUnifiedStoreSettingsLocal(
            resolvedStoreScopeId,
            { kraPin: cleanPin },
            { allowClearKeys: ['kraPin'] }
          );
          if (onUpdateStoreKraPin) {
            await onUpdateStoreKraPin(cleanPin);
          }
        }}
        onUpdateStoreName={(nextName) => {
          setStoreName(nextName);
          saveUnifiedStoreSettingsLocal(resolvedStoreScopeId, { storeName: nextName });
          onUpdateStoreName?.(nextName);
        }}
        storePhoneValue={storePhone}
        onUpdateStorePhone={async (nextPhone) => {
          setStorePhone(nextPhone);
          saveUnifiedStoreSettingsLocal(
            resolvedStoreScopeId,
            { phone: nextPhone },
            { allowClearKeys: ['phone'] }
          );
          if (onUpdateStorePhone) {
            await onUpdateStorePhone(nextPhone);
          }
        }}
        paybillTillNumber={paybillTillNumber}
        onUpdatePaybillTillNumber={async (nextPaybill) => {
          setPaybillTillNumber(nextPaybill);
          saveUnifiedStoreSettingsLocal(
            resolvedStoreScopeId,
            {
              paybillTillNumber: nextPaybill,
              tillNumber: nextPaybill,
              mpesaTill: nextPaybill,
            },
            { allowClearKeys: ['paybillTillNumber', 'tillNumber', 'mpesaTill'] }
          );
          if (onUpdatePaybillTillNumber) {
            await onUpdatePaybillTillNumber(nextPaybill);
          }
        }}
        onSaveStoreIdentity={
          onSaveStoreIdentity
            ? async (params) => {
                setStoreName(params.storeName);
                setStorePhone(params.phone);
                setPaybillTillNumber(params.paybillTillNumber);
                setKraPin(params.kraPin.toUpperCase());
                return onSaveStoreIdentity(params);
              }
            : undefined
        }
        onRefreshStoreSettings={onRefreshStoreSettings}
        onOpenShopQrShare={onOpenShopQrShare}
        onPreview9PmSummary={onPreview9PmSummary}
        deviceFormat={deviceFormat}
        onChangeDeviceFormat={onChangeDeviceFormat}
        requirePinOnStartup={requirePinOnStartup}
        onToggleRequirePinOnStartup={onToggleRequirePinOnStartup}
        masterPin={masterPin}
        onUpdateMasterPin={onUpdateMasterPin}
        onLockNow={onLockNow}
        onOpenAuditLogs={onOpenAuditLogs}
        onOpenCategoryManager={onOpenCategoryManager}
        onOpenExpenseCategoryManager={onOpenExpenseCategoryManager}
        accountEmail={accountEmail}
        ownerPhone={ownerPhone || storePhone}
        ownerDisplayName={ownerDisplayName}
        isMultiBranch={isMultiBranch}
        businessGroupName={businessGroupName}
        branchCount={branchCount}
        onOpenMultiBranch={onOpenMultiBranch}
        biometricUnlockEnabled={biometricUnlockEnabled}
        onToggleBiometricUnlock={onToggleBiometricUnlock}
        onChangePasswordOrPin={onChangePasswordOrPin}
        businessType={businessType}
        businessTypes={businessTypes}
        customBusinessLines={customBusinessLines}
        onUpdateBusinessType={onUpdateBusinessType}
        onUpdateBusinessTypes={onUpdateBusinessTypes}
        onLoadRecommendedCategories={onLoadRecommendedCategories}
        currentUser={currentUser}
        isShopOwner={canManageShop}
        isSuperAdmin={isSuperAdmin}
        storeProfile={storeProfile}
        confirmedBackupEmail={confirmedBackupEmail}
        onConfirmBackupEmail={onConfirmBackupEmail}
        storeFeatures={storeFeatures}
        onUpdateShopFeatures={onUpdateShopFeatures}
        onUpdateCompanySettings={onUpdateCompanySettings}
        offersCount={offersCount}
        stockAuditsCount={stockAuditsCount}
        badStockCount={badStockCount}
        cameraPermissionsSlot={<CameraPermissionsCard />}
        dataSyncSection={canManageShop ? dataSyncSectionContent : undefined}
        dataSyncSectionBadge={`${totalDbRecords} Records`}
        openDataSectionSignal={openDataSectionSignal}
        openStorageAnalyzerSignal={openStorageAnalyzerSignal}
      />

      {/* Confirmation Modal (Owner / Super Admin PIN Protected) */}
      {confirmModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[135] flex items-center justify-center p-4 pb-28 sm:pb-4 overflow-y-auto">
          <div className="relative bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-md w-full shadow-2xl text-slate-100 space-y-4 my-auto max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                setConfirmModal(null);
                setConfirmPinInput('');
                setConfirmPinError(null);
              }}
              className="absolute top-3.5 right-3.5 p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
              aria-label="Close confirmation dialog"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3 pr-8">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                confirmModal === 'blank_pos'
                  ? 'bg-sky-500/20 text-sky-400 border-sky-500/30'
                  : 'bg-rose-500/20 text-rose-400 border-rose-500/30'
              }`}>
                {confirmModal === 'blank_pos' ? (
                  <Sparkles className="w-5 h-5" />
                ) : (
                  <AlertTriangle className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="font-bold text-base text-white">
                  {confirmModal === 'blank_pos' && 'Switch to Clean Rofani POS?'}
                  {confirmModal === 'reset' && 'Reset to Default Sample Database?'}
                  {confirmModal === 'clear_tx' && 'Purge All Sales Receipts?'}
                  {confirmModal === 'clear_exp' && 'Purge All Expense Records?'}
                </h3>
                <p className="text-xs text-slate-400">
                  {confirmModal === 'blank_pos'
                    ? 'Start fresh with no custom shop name and 0 inventory items.'
                    : 'This action cannot be undone without a backup file.'}
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-300 leading-relaxed bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2.5">
              {confirmModal === 'blank_pos' && (
                <>
                  <p>
                    This will remove the custom shop name (reverting headers &amp; receipts to plain{' '}
                    <strong className="text-white">Rofani POS</strong>) and permanently delete all{' '}
                    <strong className="text-sky-300">{products.length} inventory item(s)</strong> from this device and Cloud Sync so you can start cleanly from 0 items.
                  </p>
                  <label className="flex items-center gap-2 pt-1 cursor-pointer select-none text-slate-200 font-medium">
                    <input
                      type="checkbox"
                      checked={blankPosClearSales}
                      onChange={(e) => setBlankPosClearSales(e.target.checked)}
                      className="rounded border-slate-600 bg-slate-800 text-sky-500 focus:ring-sky-500"
                    />
                    <span>
                      Also clear sales receipts ({transactions.length}) &amp; expenses ({expenses.length})
                    </span>
                  </label>
                </>
              )}
              {confirmModal === 'reset' &&
                'This will replace your current store inventory, transactions, customers, and expenses with the default Rofani POS retail & wholesale sample dataset.'}
              {confirmModal === 'clear_tx' &&
                `Are you sure you want to delete all ${transactions.length} sales transactions? Your inventory product stock counts will remain intact.`}
              {confirmModal === 'clear_exp' &&
                `Are you sure you want to clear all ${expenses.length} recorded operating expenses?`}
            </div>

            {/* Recommended Backup Snapshot Action Before Reset */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <div className="min-w-0">
                <div className="font-bold text-slate-200">Recommended: Export a .json backup first</div>
                <div className="text-[11px] text-slate-400 truncate">
                  {confirmModalBackupDownloaded
                    ? `✓ Saved ${lastDownloadedSnapshot?.fileName || getStoreBackupFileName(resolvedStoreName, 'json', 'RofaniPOS_Backup')}`
                    : 'Save a full device snapshot before running this reset.'}
                </div>
              </div>
              <button
                type="button"
                disabled={isSwitchingBlankPos}
                onClick={() => {
                  handleExportFullDatabaseJSON();
                  setConfirmModalBackupDownloaded(true);
                }}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0 disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{confirmModalBackupDownloaded ? 'Downloaded ✓' : 'Download Backup JSON First'}</span>
              </button>
            </div>

            {/* Owner / Super Admin PIN Gate */}
            <div className="space-y-1.5 bg-slate-950 border border-slate-800 rounded-xl p-3.5">
              <label className="block text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Enter Owner / Super Admin PIN to Authorize</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  type={showConfirmPin ? 'text' : 'password'}
                  inputMode="numeric"
                  value={confirmPinInput}
                  onChange={(e) => {
                    setConfirmPinInput(e.target.value);
                    if (confirmPinError) setConfirmPinError(null);
                  }}
                  placeholder="Enter Owner / Admin PIN"
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono tracking-widest placeholder:text-slate-500/70 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPin((v) => !v)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
                  aria-label="Toggle PIN visibility"
                >
                  {showConfirmPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {confirmPinError && (
                <p className="text-[11px] text-rose-400 font-semibold mt-1">{confirmPinError}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isSwitchingBlankPos}
                onClick={() => {
                  setConfirmModal(null);
                  setConfirmPinInput('');
                  setConfirmPinError(null);
                }}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSwitchingBlankPos || !confirmPinInput.trim()}
                onClick={async () => {
                  if (!verifyOwnerOrSuperAdminPin(confirmPinInput)) {
                    setConfirmPinError('Incorrect Owner / Super Admin PIN. Please try again.');
                    return;
                  }
                  setConfirmPinError(null);
                  if (confirmModal === 'blank_pos' && onSwitchToBlankPos) {
                    setIsSwitchingBlankPos(true);
                    try {
                      await onSwitchToBlankPos({ alsoClearSalesAndExpenses: blankPosClearSales });
                      setStoreName('Rofani POS');
                      triggerNotify('✅ Switched to Clean Rofani POS (no shop name & 0 inventory)!');
                      setConfirmModal(null);
                      setConfirmPinInput('');
                    } finally {
                      setIsSwitchingBlankPos(false);
                    }
                    return;
                  }
                  if (confirmModal === 'reset') {
                    onResetSampleData();
                    triggerNotify('Sample database restored successfully!');
                  } else if (confirmModal === 'clear_tx') {
                    await onClearTransactions();
                    triggerNotify('Sales history purged!');
                  } else if (confirmModal === 'clear_exp') {
                    await onClearExpenses();
                    triggerNotify('Expense logs purged!');
                  }
                  setConfirmModal(null);
                  setConfirmPinInput('');
                }}
                className={`px-4 py-2 text-white rounded-xl text-xs font-bold shadow-md transition disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed ${
                  confirmModal === 'blank_pos'
                    ? 'bg-sky-600 hover:bg-sky-500 shadow-sky-600/30'
                    : 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/30'
                }`}
              >
                {isSwitchingBlankPos
                  ? 'Switching...'
                  : confirmModal === 'blank_pos'
                  ? 'Yes, Switch to Clean Rofani POS'
                  : 'Yes, Proceed'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ZERO TRANSACTIONS & RESET STOCK (0) CONFIRMATION MODAL */}
      {showZeroResetModal && canManageShop && onZeroTransactionsAndResetStock && (
        <div
          className="fixed inset-0 z-[135] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 pb-28 sm:pb-4 overflow-y-auto"
          onClick={() => !isZeroResetting && setShowZeroResetModal(false)}
        >
          <div
            className="relative bg-slate-900 border border-rose-500/45 rounded-2xl p-6 max-w-lg w-full shadow-2xl text-slate-100 space-y-4 my-auto max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={isZeroResetting}
              onClick={() => setShowZeroResetModal(false)}
              className="absolute top-3.5 right-3.5 p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer disabled:opacity-50"
              aria-label="Close Zero Transactions Modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3 pr-8">
              <div className="w-11 h-11 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-400 flex items-center justify-center shrink-0">
                <RotateCcw className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-white">
                  Zero Transactions &amp; Reset Stock (0)?
                </h3>
                <p className="text-xs text-rose-300 font-semibold mt-0.5">
                  Active Store:{' '}
                  {showInternalStorePath ? (
                    <code className="text-rose-200">stores/{resolvedStoreId}</code>
                  ) : (
                    <strong className="text-rose-200">{resolvedStoreName}</strong>
                  )}
                </p>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs space-y-2.5">
              <div className="font-bold text-slate-200">What will be cleared / set to 0:</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono">
                <div className="bg-slate-900 rounded-lg p-2 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Sales</div>
                  <div className="font-bold text-rose-300">{transactions.length} &rarr; 0</div>
                </div>
                <div className="bg-slate-900 rounded-lg p-2 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Expenses</div>
                  <div className="font-bold text-rose-300">{expenses.length} &rarr; 0</div>
                </div>
                <div className="bg-slate-900 rounded-lg p-2 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Stock-Ins / POs</div>
                  <div className="font-bold text-rose-300">{purchaseOrders.length + purchaseReturns.length} &rarr; 0</div>
                </div>
                <div className="bg-slate-900 rounded-lg p-2 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Cashflow &amp; Loans</div>
                  <div className="font-bold text-rose-300">
                    {cashTransactions.length + financingFacilities.length + workerLoans.length} &rarr; 0
                  </div>
                </div>
                <div className="bg-slate-900 rounded-lg p-2 border border-slate-800 col-span-2 sm:col-span-2">
                  <div className="text-[10px] text-slate-400">Denomination Counter &amp; Stock</div>
                  <div className="font-bold text-amber-300">{products.length} items stock &rarr; 0 • KSh 0.00</div>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-800 text-[11px] text-emerald-300 leading-relaxed">
                <strong className="text-emerald-200">Preserved Intact:</strong> {products.length} catalog products (names, QR codes/SKUs, prices &amp; photos), {customers.length} customers, {suppliers.length} suppliers, {allUsers.length} staff &amp; store settings.
              </div>
            </div>

            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <div className="min-w-0">
                <div className="font-bold text-slate-200">Recommended: Export a .json backup first</div>
                <div className="text-[11px] text-slate-400 truncate">
                  {zeroResetBackupDownloaded
                    ? `✓ Saved ${lastDownloadedSnapshot?.fileName || getStoreBackupFileName(resolvedStoreName, 'json', 'RofaniPOS_Backup')}`
                    : 'Keep a snapshot of your current records before resetting balances to 0.'}
                </div>
              </div>
              <button
                type="button"
                disabled={isZeroResetting}
                onClick={() => {
                  handleExportFullDatabaseJSON();
                  setZeroResetBackupDownloaded(true);
                }}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0 disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{zeroResetBackupDownloaded ? 'Downloaded ✓' : 'Download Backup JSON First'}</span>
              </button>
            </div>

            {/* Owner / Super Admin PIN Gate */}
            <div className="space-y-1.5 bg-slate-950 border border-slate-800 rounded-xl p-3.5">
              <label className="block text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Enter Owner / Super Admin PIN to Authorize Reset</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  type={showZeroResetPin ? 'text' : 'password'}
                  inputMode="numeric"
                  value={zeroResetPinInput}
                  onChange={(e) => {
                    setZeroResetPinInput(e.target.value);
                    if (zeroResetPinError) setZeroResetPinError(null);
                  }}
                  placeholder="Enter Owner / Admin PIN"
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono tracking-widest placeholder:text-slate-500/70 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
                <button
                  type="button"
                  onClick={() => setShowZeroResetPin((v) => !v)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
                  aria-label="Toggle PIN visibility"
                >
                  {showZeroResetPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {zeroResetPinError && (
                <p className="text-[11px] text-rose-400 font-semibold mt-1">{zeroResetPinError}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                disabled={isZeroResetting}
                onClick={() => setShowZeroResetModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isZeroResetting || !zeroResetPinInput.trim()}
                onClick={async () => {
                  if (!verifyOwnerOrSuperAdminPin(zeroResetPinInput)) {
                    setZeroResetPinError('Incorrect Owner / Super Admin PIN. Please try again.');
                    return;
                  }
                  setZeroResetPinError(null);
                  setIsZeroResetting(true);
                  try {
                    await onZeroTransactionsAndResetStock();
                    setShowZeroResetModal(false);
                    setZeroResetPinInput('');
                    triggerNotify('✅ All transactions, expenses & balances cleared and product stock reset to 0! Catalog items & settings preserved.');
                  } catch (err: any) {
                    setErrorMessage(err?.message || 'Failed to zero transactions and reset stock.');
                  } finally {
                    setIsZeroResetting(false);
                  }
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-600/30 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isZeroResetting ? 'Zeroing Store...' : 'Yes, Zero Transactions & Reset Stock to 0'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HARDENED DELETE THIS SHOP MODAL (Owner-Only + Two-Step Confirmation) */}
      {showDeleteShopModal && canManageShop && !isClientDemoMode && onDeleteThisShop && (
        <div
          className="fixed inset-0 z-[140] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4 pb-28 sm:pb-4 overflow-y-auto"
          onClick={() => !isDeletingShop && setShowDeleteShopModal(false)}
        >
          <div
            className="relative bg-slate-900 border border-rose-500/50 rounded-2xl p-6 max-w-lg w-full shadow-2xl text-slate-100 space-y-4 my-auto max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={isDeletingShop}
              onClick={() => setShowDeleteShopModal(false)}
              className="absolute top-3.5 right-3.5 p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer disabled:opacity-50"
              aria-label="Close Delete Store Modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3 pr-8">
              <div className="w-11 h-11 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-white">
                  Delete This Shop (Erase All Shop Data)
                </h3>
                <p className="text-xs text-rose-300 font-semibold mt-0.5">
                  Permanent action scoped strictly to{' '}
                  {showInternalStorePath ? (
                    <code className="text-rose-200">stores/{resolvedStoreId}</code>
                  ) : (
                    <strong className="text-rose-200">{resolvedStoreName}</strong>
                  )}
                </p>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Shop Name:</span>
                <span className="font-bold text-white">{resolvedStoreName}</span>
              </div>
              {showInternalStorePath && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Cloud Tenant Path:</span>
                  <span className="font-mono text-rose-300">stores/{resolvedStoreId}</span>
                </div>
              )}
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 pt-2 border-t border-slate-800 text-center font-mono">
                <div className="bg-slate-900 rounded-lg p-1.5 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase">Items</div>
                  <div className="font-bold text-white">{products.length}</div>
                </div>
                <div className="bg-slate-900 rounded-lg p-1.5 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase">Sales</div>
                  <div className="font-bold text-white">{transactions.length}</div>
                </div>
                <div className="bg-slate-900 rounded-lg p-1.5 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase">Expenses</div>
                  <div className="font-bold text-white">{expenses.length}</div>
                </div>
                <div className="bg-slate-900 rounded-lg p-1.5 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase">Clients</div>
                  <div className="font-bold text-white">{customers.length}</div>
                </div>
                <div className="bg-slate-900 rounded-lg p-1.5 border border-slate-800 col-span-3 sm:col-span-1">
                  <div className="text-[9px] text-slate-400 uppercase">Staff</div>
                  <div className="font-bold text-white">{allUsers.length}</div>
                </div>
              </div>
            </div>

            {/* Embedded Download Backup First Action */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <div className="min-w-0">
                <div className="font-bold text-slate-200">Recommended: Download a full .json backup first</div>
                <div className="text-[11px] text-slate-400 truncate">
                  {deleteShopBackupDownloaded
                    ? `✓ Saved ${lastDownloadedSnapshot?.fileName || getStoreBackupFileName(resolvedStoreName, 'json', 'RofaniPOS_Backup')}`
                    : 'Save a copy of your store records before permanently erasing them.'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  handleExportFullDatabaseJSON();
                  setDeleteShopBackupDownloaded(true);
                }}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{deleteShopBackupDownloaded ? 'Downloaded ✓' : 'Download Backup JSON First'}</span>
              </button>
            </div>

            <form onSubmit={handleConfirmDeleteThisShop} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  Step 1 — Verify Owner / Super Admin PIN{accountEmail ? ` (or ${accountEmail})` : ''}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type={showDeleteShopAuth ? 'text' : 'password'}
                    value={deleteShopAuthInput}
                    onChange={(e) => {
                      setDeleteShopAuthInput(e.target.value);
                      if (deleteShopError) setDeleteShopError(null);
                    }}
                    placeholder={accountEmail ? `Enter Owner / Admin PIN or ${accountEmail}` : 'Enter Owner / Admin PIN'}
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono placeholder:text-slate-500/70 focus:outline-none focus:border-rose-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowDeleteShopAuth((v) => !v)}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
                    aria-label="Toggle verification visibility"
                  >
                    {showDeleteShopAuth ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  Step 2 — Type <code className="text-rose-300">DELETE THIS SHOP</code> to confirm permanent erasure
                </label>
                <input
                  type="text"
                  value={deleteShopPhraseInput}
                  onChange={(e) => {
                    setDeleteShopPhraseInput(e.target.value);
                    if (deleteShopError) setDeleteShopError(null);
                  }}
                  placeholder="DELETE THIS SHOP"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono uppercase placeholder:text-slate-500/70 focus:outline-none focus:border-rose-500"
                />
              </div>

              {deleteShopError && (
                <div className="p-2.5 rounded-xl bg-rose-950/70 border border-rose-500/50 text-rose-200 font-semibold">
                  {deleteShopError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={isDeletingShop}
                  onClick={() => setShowDeleteShopModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-bold transition cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isDeletingShop ||
                    !deleteShopAuthInput.trim() ||
                    deleteShopPhraseInput.trim().toUpperCase() !== 'DELETE THIS SHOP'
                  }
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-45 text-white font-extrabold rounded-xl shadow-lg shadow-rose-900/30 transition cursor-pointer disabled:cursor-not-allowed"
                >
                  {isDeletingShop
                    ? 'Deleting Store...'
                    : showInternalStorePath
                    ? `Permanently Delete stores/${resolvedStoreId}`
                    : `Permanently Delete ${resolvedStoreName}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULL DATA SNAPSHOT MODAL */}
      <DataSnapshotModal
        isOpen={showSnapshotModal}
        onClose={() => setShowSnapshotModal(false)}
        products={products}
        transactions={transactions}
        customers={customers}
        suppliers={suppliers}
        expenses={expenses}
        attendanceRecords={attendanceRecords}
        allUsers={allUsers}
        stores={stores}
        storeName={resolvedStoreName}
        masterPin={masterPin}
        onRestoreSnapshot={onImportData}
      />

      {/* DAILY AUTOMATIC EMAIL BACKUP MODAL */}
      <DailyEmailBackupModal
        isOpen={showEmailBackupModal}
        onClose={() => setShowEmailBackupModal(false)}
        products={products}
        transactions={transactions}
        customers={customers}
        suppliers={suppliers}
        expenses={expenses}
        allUsers={allUsers}
        storeId={(activeStoreId || storeProfile?.id || '').trim()}
        storeName={resolvedStoreName}
        accountEmail={accountEmail}
        confirmedBackupEmail={confirmedBackupEmail}
        backupEmailConfirmed={backupEmailConfirmed}
        onConfirmBackupEmail={onConfirmBackupEmail}
      />

      {/* ONE-TAP EMAIL & SHARE BACKUP MODAL */}
      {showShareEmailModal && (
        <div
          className="fixed inset-0 z-[135] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 pb-28 sm:pb-4 overflow-y-auto"
          onClick={() => setShowShareEmailModal(false)}
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-slate-100 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:p-5 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-400 border border-sky-500/40 flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-white">Email or Share Store Backup</h3>
                  <p className="text-xs text-slate-400">
                    Attach {getStoreBackupFileName(resolvedStoreName, 'json')} to Gmail, Yahoo, or WhatsApp
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowShareEmailModal(false)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
                aria-label="Close Email Backup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {shareFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs font-medium flex items-start gap-2 ${
                    shareFeedback.type === 'success'
                      ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                      : shareFeedback.type === 'error'
                      ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                      : 'bg-sky-950/60 border-sky-500/50 text-sky-200'
                  }`}
                >
                  {shareFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{shareFeedback.message}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-slate-300">
                    Destination Email Address
                  </label>
                  {knownConfirmedEmail && backupEmailInput.trim().toLowerCase() === knownConfirmedEmail.toLowerCase() && !isEditingShareEmail && (
                    <span className="text-[11px] font-semibold text-emerald-400 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Confirmed &amp; Remembered
                    </span>
                  )}
                </div>

                {knownConfirmedEmail && backupEmailInput.trim().toLowerCase() === knownConfirmedEmail.toLowerCase() && !isEditingShareEmail ? (
                  <div className="flex items-center justify-between gap-2 bg-slate-950 border border-emerald-500/35 rounded-xl px-3.5 py-2.5">
                    <span className="text-xs text-white font-mono font-semibold truncate">
                      {backupEmailInput.trim()}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsEditingShareEmail(true)}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-sky-300 text-[11px] font-bold rounded-lg border border-slate-700 transition shrink-0 cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={backupEmailInput}
                      onChange={(e) => setBackupEmailInput(e.target.value)}
                      placeholder="Enter your email (e.g. shopowner@gmail.com)"
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = backupEmailInput.trim();
                        if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
                          setShareFeedback({
                            type: 'error',
                            message: 'Please enter a valid email address.',
                          });
                          return;
                        }
                        safeSetJSON('rofani_pos_backup_email', clean);
                        saveBackupSettings({ recipientEmail: clean, recipientEmailConfirmed: true });
                        setIsEditingShareEmail(false);
                        setShareFeedback({
                          type: 'success',
                          message: `Backup email confirmed & remembered (${clean}).`,
                        });
                        if (onConfirmBackupEmail) {
                          Promise.resolve(onConfirmBackupEmail(clean)).catch(() => {});
                        }
                      }}
                      className="px-3 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl transition cursor-pointer whitespace-nowrap"
                    >
                      Save &amp; Confirm
                    </button>
                  </div>
                )}
                <p className="text-[11px] text-slate-400">
                  Saved per store so you never have to re-confirm it on future backups.
                </p>
              </div>

              <div className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between text-slate-300">
                  <span className="font-semibold">Included Store Snapshot:</span>
                  <span className="font-mono text-[11px] text-sky-300">{resolvedStoreName}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-400 font-mono pt-1">
                  <span>• Products: <b className="text-white">{products.length}</b></span>
                  <span>• Categories: <b className="text-white">{categories.length}</b></span>
                  <span>• Sales Receipts: <b className="text-white">{transactions.length}</b></span>
                  <span>• Customers: <b className="text-white">{customers.length}</b></span>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                {nativeFileShareSupported && (
                  <button
                    type="button"
                    disabled={isExportBusy || isSharingBackup}
                    aria-busy={isActionActive('share-backup')}
                    onClick={() => handleExecuteShareOrEmailBackup(true)}
                    className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    {isActionActive('share-backup') ? (
                      <DownProgressLabel text="Sharing..." />
                    ) : (
                      <>
                        <Share2 className="w-4 h-4" />
                        <span>Share Backup File (Gmail / Yahoo / WhatsApp)</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  disabled={isExportBusy || isSharingBackup}
                  aria-busy={isActionActive('email-backup')}
                  onClick={() => handleExecuteShareOrEmailBackup(false)}
                  className="w-full py-3 px-4 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-extrabold rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg transition cursor-pointer disabled:cursor-not-allowed"
                >
                  {isActionActive('email-backup') ? (
                    <DownProgressLabel text="Sending..." />
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Send Backup Email Now</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowShareEmailModal(false);
                    setShowEmailBackupModal(true);
                  }}
                  className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs border border-slate-700 flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5 text-sky-400" />
                  <span>Open Scheduled Daily Auto-Backup</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADMIN PIN-PROTECTED RESTORE PREVIEW MODAL */}
      {pendingRestorePreview && (
        <div
          className="fixed inset-0 z-[136] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4 pb-28 sm:pb-4 overflow-y-auto"
          onClick={() => setPendingRestorePreview(null)}
        >
          <div
            className="bg-slate-900 border border-amber-500/50 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-slate-100 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:p-5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-white">Preview &amp; Authorize Store Restore</h3>
                  <p className="text-xs text-slate-400 truncate max-w-[260px]">
                    {pendingRestorePreview.fileName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingRestorePreview(null)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
                aria-label="Cancel Restore"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Source Metadata */}
              <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Backup Store:</span>
                  <span className="font-bold text-white">{pendingRestorePreview.sourceStoreName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Exported On:</span>
                  <span className="font-mono text-slate-200">
                    {pendingRestorePreview.exportedAt
                      ? formatLastBackupTimestamp(pendingRestorePreview.exportedAt)
                      : 'Unknown date'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Target Store:</span>
                  {showInternalStorePath ? (
                    <span className="font-mono text-sky-300">stores/{resolvedStoreId}</span>
                  ) : (
                    <span className="font-bold text-sky-300">{resolvedStoreName}</span>
                  )}
                </div>
              </div>

              {/* Record Counts Preview */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Products</div>
                  <div className="text-base font-black font-mono text-sky-400">
                    {pendingRestorePreview.productsCount}
                  </div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Categories</div>
                  <div className="text-base font-black font-mono text-indigo-400">
                    {pendingRestorePreview.categoriesCount}
                  </div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Sales</div>
                  <div className="text-base font-black font-mono text-emerald-400">
                    {pendingRestorePreview.salesCount}
                  </div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Customers</div>
                  <div className="text-base font-black font-mono text-purple-400">
                    {pendingRestorePreview.customersCount}
                  </div>
                </div>
              </div>

              {/* Restore Mode Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-300">Restore Strategy</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRestoreMode('merge')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      restoreMode === 'merge'
                        ? 'bg-emerald-950/60 border-emerald-500 text-white'
                        : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <div className="font-bold text-xs">Merge Safely (Recommended)</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Adds &amp; updates backup records while keeping existing store items
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestoreMode('replace')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      restoreMode === 'replace'
                        ? 'bg-amber-950/60 border-amber-500 text-white'
                        : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <div className="font-bold text-xs">Full Store Restore</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Replaces current lists with exact snapshot from this backup file
                    </div>
                  </button>
                </div>
              </div>

              {/* Admin PIN Verification */}
              <div className="space-y-1.5 bg-slate-950 border border-slate-800 rounded-xl p-3.5">
                <label className="block text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Enter Admin PIN to Confirm Restore</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type={showRestorePin ? 'text' : 'password'}
                    inputMode="numeric"
                    value={restorePinInput}
                    onChange={(e) => {
                      setRestorePinInput(e.target.value);
                      if (restorePinError) setRestorePinError(null);
                    }}
                    placeholder="Enter 4-digit Admin PIN"
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRestorePin((v) => !v)}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
                    aria-label="Toggle PIN visibility"
                  >
                    {showRestorePin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {restorePinError && (
                  <p className="text-[11px] text-rose-400 font-semibold mt-1">{restorePinError}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingRestorePreview(null)}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isRestoringBackup}
                  onClick={handleConfirmPinProtectedRestore}
                  className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-black rounded-xl shadow-lg transition flex items-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isRestoringBackup ? 'Restoring...' : 'Authorize & Restore Backup'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CLOUD SYNC HISTORY & RELIABILITY MODAL */}
      {showSyncHistoryModal && (() => {
        const totalOps = syncHistory.length;
        const successOps = syncHistory.filter((e) => e.status === 'success').length;
        const failedOps = syncHistory.filter((e) => e.status !== 'success').length;
        const reliabilityPct = totalOps > 0 ? Math.round((successOps / totalOps) * 100) : 100;

        const visibleEntries = syncHistory.filter((e) => {
          if (syncHistoryFilter === 'success') return e.status === 'success';
          if (syncHistoryFilter === 'failed') return e.status !== 'success';
          return true;
        });

        const getOpLabel = (op: SyncHistoryEntry['operation']) => {
          switch (op) {
            case 'realtime_sale':
              return 'Live Sale Sync';
            case 'queue_flush':
              return 'Offline Queue Sync';
            case 'full_upload':
              return 'Full Cloud Upload';
            case 'cloud_pull':
              return 'Cloud Pull / Restore';
            default:
              return 'Cloud Sync';
          }
        };

        return (
          <div
            className="fixed inset-0 z-[130] bg-slate-950/85 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 pb-28 sm:pb-4 overflow-y-auto"
            onClick={() => setShowSyncHistoryModal(false)}
          >
            <div
              className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[88vh] my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="p-4 sm:p-5 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-400 flex items-center justify-center shrink-0">
                    <History className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-base text-white truncate">
                      Cloud Sync History &amp; Reliability
                    </h3>
                    <p className="text-xs text-slate-400">
                      Recent successful Firestore syncs and failed attempts
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSyncHistoryModal(false)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer shrink-0"
                  aria-label="Close Sync History"
                >
                  <span className="text-xs font-bold px-1">✕</span>
                </button>
              </div>

              {/* KPI Summary Strip */}
              <div className="grid grid-cols-3 gap-2.5 p-4 bg-slate-950/40 border-b border-slate-800">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Successful Syncs
                  </div>
                  <div className="text-lg font-black font-mono tabular-nums text-emerald-400 mt-0.5">
                    {successOps}
                  </div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Failed / Partial
                  </div>
                  <div className={`text-lg font-black font-mono tabular-nums mt-0.5 ${failedOps > 0 ? 'text-rose-400' : 'text-slate-300'}`}>
                    {failedOps}
                  </div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Sync Reliability
                  </div>
                  <div className={`text-lg font-black font-mono tabular-nums mt-0.5 ${
                    reliabilityPct >= 90 ? 'text-sky-400' : reliabilityPct >= 60 ? 'text-amber-400' : 'text-rose-400'
                  }`}>
                    {totalOps > 0 ? `${reliabilityPct}%` : '—'}
                  </div>
                </div>
              </div>

              {/* Filter Tabs & Quick Actions */}
              <div className="px-4 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-900">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSyncHistoryFilter('all')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      syncHistoryFilter === 'all'
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    All ({totalOps})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSyncHistoryFilter('success')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      syncHistoryFilter === 'success'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    Succeeded ({successOps})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSyncHistoryFilter('failed')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      syncHistoryFilter === 'failed'
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    Failed ({failedOps})
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {onTriggerSync && (
                    <button
                      type="button"
                      onClick={() => Promise.resolve(onTriggerSync({ manual: true })).catch(() => {})}
                      className="px-2.5 py-1 bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Run Sync Now</span>
                    </button>
                  )}
                  {totalOps > 0 && (
                    <button
                      type="button"
                      onClick={clearCloudSyncHistory}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-700/60 text-slate-300 hover:text-rose-300 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Chronological Log List */}
              <div className="p-4 overflow-y-auto flex-1 space-y-2.5 text-xs">
                {visibleEntries.length === 0 ? (
                  <div className="py-10 text-center space-y-2 border-2 border-dashed border-slate-800 rounded-2xl text-slate-400">
                    <Cloud className="w-8 h-8 text-slate-600 mx-auto" />
                    <p className="font-bold text-slate-200">No matching sync logs yet</p>
                    <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                      Cloud uploads, pulls, live POS sales, and offline queue retries will automatically appear here with full status details.
                    </p>
                  </div>
                ) : (
                  visibleEntries.map((entry) => {
                    const isOk = entry.status === 'success';
                    const isPartial = entry.status === 'partial';
                    return (
                      <div
                        key={entry.id}
                        className={`p-3 rounded-xl border space-y-1.5 ${
                          isOk
                            ? 'bg-slate-950/80 border-emerald-500/30'
                            : isPartial
                            ? 'bg-amber-950/25 border-amber-500/40'
                            : 'bg-rose-950/25 border-rose-500/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            {isOk ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                              <AlertTriangle
                                className={`w-4 h-4 shrink-0 ${
                                  isPartial ? 'text-amber-400' : 'text-rose-400'
                                }`}
                              />
                            )}
                            <span className="font-bold text-slate-100">{getOpLabel(entry.operation)}</span>
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                                isOk
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                                  : isPartial
                                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                                  : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                              }`}
                            >
                              {isOk ? 'Success' : isPartial ? 'Partial' : 'Failed'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 font-mono text-[10px] text-slate-400">
                            {entry.syncedCount > 0 && (
                              <span className="text-emerald-400 font-bold">+{entry.syncedCount} synced</span>
                            )}
                            {entry.failedCount > 0 && (
                              <span className="text-rose-400 font-bold">{entry.failedCount} failed</span>
                            )}
                            <span>
                              {new Date(entry.timestamp).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>

                        <p className="text-slate-200 leading-snug">{entry.summary}</p>

                        {entry.errorDetails && (
                          <div className="bg-slate-950 border border-rose-900/60 text-rose-300 px-2.5 py-1.5 rounded-lg font-mono text-[11px] break-words">
                            {entry.errorDetails}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-3.5 border-t border-slate-800 bg-slate-950/70 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowSyncHistoryModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold cursor-pointer transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
